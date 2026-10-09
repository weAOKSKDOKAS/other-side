import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { EvidenceButton } from '../components/EvidenceButton';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { OtherSideCard } from '../components/OtherSideCard';
import { SessionScrubber } from '../components/SessionScrubber';
import { ThesisChips } from '../components/ThesisChips';
import { TradeContextSheet } from '../components/TradeContextSheet';
import { WhatIfPanel } from '../components/WhatIfPanel';
import { GroupNetChart as GroupNetChartSync } from '../components/charts/GroupNetChart';
import { ProxyChart as ProxyChartSync } from '../components/charts/ProxyChart';
import { StateBlock } from '../components/StateBlock';
import { usePublicData } from '../data/publicData';
import { buildEvidenceView, type EvidenceView } from '../engine/evidence';
import type { FactsContext } from '../engine/facts';
import { sessionAvailableAt } from '../engine/predicates';
import {
  buildStockView,
  type ChangedStripView,
  type EventView,
  type RankingEntryView,
  type StockView,
} from '../engine/stockView';
import { buildSessionTimeline } from '../engine/timeline';
import { buildTradeContext, type TradeContextView } from '../engine/tradeContext';
import { WHAT_IF_PREFIX, buildWhatIfView, whatIfBrokerCode, type WhatIfView } from '../engine/whatIf';
import { formatSessionDate, useTranslation } from '../i18n';
import { useContextStore } from '../store/contextStore';

// Recharts is the heavy part of the screen: lazy-load it in the browser so the
// initial chunk stays small, but keep a sync import for SSR/tests where a
// thrown lazy promise cannot be awaited (renderToStaticMarkup).
const ProxyChart = import.meta.env.SSR
  ? ProxyChartSync
  : lazy(() => import('../components/charts/ProxyChart').then((m) => ({ default: m.ProxyChart })));
const GroupNetChart = import.meta.env.SSR
  ? GroupNetChartSync
  : lazy(() => import('../components/charts/GroupNetChart').then((m) => ({ default: m.GroupNetChart })));

type PanelKey = 'story' | 'health' | 'flow';
type FlowGroupKey = StockView['flow']['groups'][number]['group'];

export function StockScreen() {
  const { ticker: routeTicker } = useParams<{ ticker: string }>();
  const { t, locale } = useTranslation();
  const setTicker = useContextStore((state) => state.setTicker);
  const ticker = useContextStore((state) => state.ticker);
  const selectedSessionDate = useContextStore((state) => state.selectedSessionDate);
  const periodStart = useContextStore((state) => state.periodStart);
  const periodEnd = useContextStore((state) => state.periodEnd);
  const scenario = useContextStore((state) => state.scenario);
  const setScenario = useContextStore((state) => state.setScenario);
  const demoMode = useContextStore((state) => state.demoMode);
  const coachStep = useContextStore((state) => state.coachStep);
  const selectSession = useContextStore((state) => state.selectSession);
  const setPeriod = useContextStore((state) => state.setPeriod);

  useEffect(() => {
    if (routeTicker) setTicker(routeTicker);
  }, [routeTicker, setTicker]);

  const state = usePublicData(ticker);

  useEffect(() => {
    if (state.status === 'ready' && (periodStart === null || periodEnd === null)) {
      setPeriod(state.data.defaultWindow.start, state.data.defaultWindow.end);
    }
  }, [state, periodStart, periodEnd, setPeriod]);

  const capturedSessions = useMemo(() => {
    if (state.status !== 'ready') return [];
    return state.data.sessions
      .filter((session) => session.status === 'captured')
      .map((session) => session.date)
      .sort();
  }, [state]);

  const timeline = useMemo(
    () => (state.status === 'ready' ? buildSessionTimeline(state.data.sessions) : null),
    [state],
  );

  useEffect(() => {
    if (selectedSessionDate === null && capturedSessions.length > 0) {
      const last = capturedSessions[capturedSessions.length - 1];
      if (last) selectSession(last);
    }
  }, [selectedSessionDate, capturedSessions, selectSession]);

  const whatIfCode = whatIfBrokerCode(scenario);

  const factsContext = useMemo<FactsContext | null>(() => {
    if (state.status !== 'ready' || selectedSessionDate === null || periodStart === null || periodEnd === null) {
      return null;
    }
    return {
      ticker,
      sessionDate: selectedSessionDate,
      cutoffAt: sessionAvailableAt(selectedSessionDate),
      periodStart,
      periodEnd,
      scenario,
      ...(whatIfCode !== null ? { unknownBrokerCodes: [whatIfCode] as const } : {}),
      locale,
      dataVersion: state.data.versions.data,
      taxonomyVersion: state.data.versions.taxonomy,
      claimVersion: state.data.versions.claims,
    };
  }, [state, ticker, selectedSessionDate, periodStart, periodEnd, scenario, whatIfCode, locale]);

  const view = useMemo(
    () => (factsContext !== null && state.status === 'ready' ? buildStockView(factsContext, state.data) : null),
    [factsContext, state],
  );

  const [evidenceRequest, setEvidenceRequest] = useState<{
    factId: string;
    trigger: HTMLButtonElement | null;
  } | null>(null);

  const [simulate, setSimulate] = useState<{
    kind: 'sell' | 'buy';
    trigger: HTMLButtonElement | null;
  } | null>(null);

  useEffect(() => {
    setEvidenceRequest(null);
    setSimulate(null);
  }, [selectedSessionDate, scenario]);

  useEffect(() => {
    if (!demoMode) return;
    if (coachStep === 2 || coachStep === 7) {
      setSimulate({ kind: coachStep === 2 ? 'sell' : 'buy', trigger: null });
      setEvidenceRequest(null);
      return;
    }
    if (coachStep === 5) {
      setSimulate(null);
      const fact = view?.approved.facts.find((entry) => entry.key === 'C08' && entry.available === true);
      setEvidenceRequest(fact?.fact_id ? { factId: fact.fact_id, trigger: null } : null);
      return;
    }
    setSimulate(null);
    setEvidenceRequest(null);
  }, [demoMode, coachStep, view]);

  const whatIfView: WhatIfView | null = useMemo(() => {
    if (whatIfCode === null || factsContext === null || state.status !== 'ready') return null;
    return buildWhatIfView(whatIfCode, { ...factsContext, unknownBrokerCodes: [] }, state.data);
  }, [whatIfCode, factsContext, state]);

  const evidenceView: EvidenceView | null = useMemo(
    () =>
      evidenceRequest !== null && factsContext !== null && state.status === 'ready'
        ? buildEvidenceView(evidenceRequest.factId, factsContext, state.data, locale)
        : null,
    [evidenceRequest, factsContext, state, locale],
  );

  const tradeView: TradeContextView | null = useMemo(() => {
    if (simulate === null || factsContext === null || state.status !== 'ready') return null;
    return buildTradeContext(simulate.kind, factsContext, state.data);
  }, [simulate, factsContext, state]);

  const closeEvidence = () => setEvidenceRequest(null);
  const openEvidence = (factId: string, trigger: HTMLButtonElement) => setEvidenceRequest({ factId, trigger });
  const openSimulation = (kind: 'sell' | 'buy', trigger: HTMLButtonElement) => setSimulate({ kind, trigger });
  const assumeBroker = (code: string) => setScenario(`${WHAT_IF_PREFIX}${code}`);
  const resetWhatIf = () => setScenario('default');

  if (state.status === 'error') {
    return (
      <section aria-labelledby="stock-title">
        <h1 id="stock-title" className="text-xl font-semibold">
          {t('stock.title')} · {ticker}
        </h1>
        <div className="mt-6">
          <StateBlock title={t('states.error')} body={state.message} />
        </div>
      </section>
    );
  }

  if (state.status === 'loading' || view === null) {
    return (
      <section aria-labelledby="stock-title">
        <h1 id="stock-title" className="text-xl font-semibold">
          {t('stock.title')} · {ticker}
        </h1>
        <div className="mt-6">
          <StateBlock title={t('states.loading')} />
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="stock-title">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="stock-title" className="text-xl font-semibold">
            {view.ticker} · {t('stock.companyName')}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {view.headerProxy.display !== null && view.headerProxy.date !== null && view.headerProxy.factId ? (
              <EvidenceButton factId={view.headerProxy.factId} className="font-semibold text-ink" onActivate={openEvidence}>
                ≈Rp{formatInt(view.headerProxy.display, locale)} · {formatShortDate(view.headerProxy.date, locale)}
              </EvidenceButton>
            ) : (
              <span>—</span>
            )}{' '}
            <span className="text-xs">· {t('stock.proxyDisclaimer')}</span>
          </p>
          <p className="mt-1 text-xs text-muted">
            {t('stock.periodLabel')}: {formatSessionDate(view.effectiveWindow.start, locale)} →{' '}
            {formatSessionDate(view.effectiveWindow.end, locale)}
          </p>
        </div>
      </header>

      {timeline ? (
        <SessionScrubber timeline={timeline} selectedDate={view.selectedSessionDate} onSelect={selectSession} />
      ) : null}

      <ChangedStrip strip={view.changed} onOpenEvidence={openEvidence} />

      <SimulationActions onOpen={openSimulation} />

      {whatIfView && whatIfCode ? <WhatIfPanel view={whatIfView} onReset={resetWhatIf} /> : null}

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Panel title={t('stock.proxyChartTitle')}>
            {view.proxyPoints.length > 0 ? (
              <Suspense fallback={<div className="h-48 w-full" aria-hidden="true" />}>
                <ProxyChart points={view.proxyPoints} selectedSessionDate={view.selectedSessionDate} locale={locale} />
              </Suspense>
            ) : (
              <StateBlock title={t('states.empty')} />
            )}
          </Panel>
          <Panel title={t('stock.groupNetChartTitle')}>
            {view.cumulativePoints.length > 0 ? (
              <Suspense fallback={<div className="h-64 w-full" aria-hidden="true" />}>
                <GroupNetChart points={view.cumulativePoints} locale={locale} />
              </Suspense>
            ) : (
              <StateBlock title={t('states.empty')} />
            )}
          </Panel>
        </div>
        <OtherSideCard card={view.card} onOpenEvidence={openEvidence} />
      </div>

      <ThesisChips approved={view.approved} onOpenEvidence={openEvidence} />

      <Panels view={view} onOpenEvidence={openEvidence} onAssumeBroker={assumeBroker} />

      {evidenceView && evidenceRequest ? (
        <EvidenceDrawer
          view={evidenceView}
          cutoffAt={sessionAvailableAt(view.selectedSessionDate)}
          trigger={evidenceRequest.trigger}
          onClose={closeEvidence}
          onAssumeBroker={assumeBroker}
        />
      ) : null}

      {simulate && tradeView ? (
        <TradeContextSheet
          kind={simulate.kind}
          view={tradeView}
          trigger={simulate.trigger}
          onClose={() => setSimulate(null)}
          onOpenEvidence={openEvidence}
        />
      ) : null}
    </section>
  );
}

function ChangedStrip({
  strip,
  onOpenEvidence,
}: {
  strip: ChangedStripView | null;
  onOpenEvidence: (factId: string, trigger: HTMLButtonElement) => void;
}) {
  const { t, locale } = useTranslation();

  return (
    <section aria-label={t('changed.title')} className="mt-4 rounded-xl bg-surface p-4">
      <h2 className="text-sm font-semibold">{t('changed.title')}</h2>
      {strip ? (
        <>
          <p className="mt-1 text-xs text-muted">
            {t('changed.range', {
              from: formatSessionDate(strip.fromDate, locale),
              to: formatSessionDate(strip.toDate, locale),
            })}
          </p>
          <ul className="mt-2 space-y-1">
            {strip.moves.map((move) => (
              <li key={move.group} className="flex items-baseline justify-between gap-2 text-sm">
                <GroupLabel group={move.group} />
                <EvidenceButton factId={strip.factId} onActivate={onOpenEvidence}>
                  <span className={signedClass(move.fromLots)}>{formatSigned(move.fromLots, locale)}</span>
                  <span aria-hidden="true" className="mx-1 text-muted">
                    {move.toLots > move.fromLots ? '▲' : '▼'}
                  </span>
                  <span className={signedClass(move.toLots)}>{formatSigned(move.toLots, locale)}</span>
                  <span className="text-muted"> {t('stock.flowLotsUnit')}</span>
                </EvidenceButton>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-1 text-xs text-muted">{t('changed.noPrevious')}</p>
      )}
    </section>
  );
}

function Panels({
  view,
  onOpenEvidence,
  onAssumeBroker,
}: {
  view: StockView;
  onOpenEvidence: (factId: string, trigger: HTMLButtonElement) => void;
  onAssumeBroker: (code: string) => void;
}) {
  const { t } = useTranslation();
  const [activePanel, setActivePanel] = useState<PanelKey>('story');

  const panels: { key: PanelKey; label: string; content: ReactNode }[] = [
    { key: 'story', label: t('stock.storyTitle'), content: <EventList events={view.story} /> },
    { key: 'health', label: t('stock.healthTitle'), content: <EventList events={view.health} /> },
    {
      key: 'flow',
      label: t('stock.flowTitle'),
      content: <FlowPanel view={view} onOpenEvidence={onOpenEvidence} onAssumeBroker={onAssumeBroker} />,
    },
  ];

  return (
    <div className="mt-8">
      <nav className="flex gap-1 md:hidden" role="tablist" aria-label={t('stock.panelsLabel')}>
        {panels.map((panel) => (
          <button
            key={panel.key}
            type="button"
            role="tab"
            aria-selected={activePanel === panel.key}
            onClick={() => setActivePanel(panel.key)}
            className={`rounded-t-lg px-3 py-2 text-sm font-semibold ${
              activePanel === panel.key ? 'bg-surface text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            {panel.label}
          </button>
        ))}
      </nav>
      <div className="grid gap-4 md:grid-cols-3">
        {panels.map((panel) => (
          <section
            key={panel.key}
            role="tabpanel"
            aria-label={panel.label}
            className={activePanel === panel.key ? '' : 'hidden md:block'}
          >
            <Panel title={panel.label}>{panel.content}</Panel>
          </section>
        ))}
      </div>
    </div>
  );
}

function FlowPanel({
  view,
  onOpenEvidence,
  onAssumeBroker,
}: {
  view: StockView;
  onOpenEvidence: (factId: string, trigger: HTMLButtonElement) => void;
  onAssumeBroker: (code: string) => void;
}) {
  const { t, locale } = useTranslation();
  const flow = view.flow;

  if (!flow.available) {
    return <StateBlock title={t('states.unavailable')} />;
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {flow.groups.map((group) => (
          <li key={group.group} className="flex items-baseline justify-between gap-2 text-sm">
            <GroupLabel group={group.group} />
            <EvidenceButton factId={group.factId} className={signedClass(group.lots)} onActivate={onOpenEvidence}>
              {formatSigned(group.lots, locale)} {t('stock.flowLotsUnit')}
            </EvidenceButton>
          </li>
        ))}
      </ul>
      <p className="text-[11px] leading-snug text-muted/80">{t('stock.flowLotsNote')}</p>
      <RankingList
        title={t('stock.flowTopBuyers')}
        entries={flow.topBuyers}
        onOpenEvidence={onOpenEvidence}
        onAssumeBroker={onAssumeBroker}
      />
      <RankingList
        title={t('stock.flowTopSellers')}
        entries={flow.topSellers}
        onOpenEvidence={onOpenEvidence}
        onAssumeBroker={onAssumeBroker}
      />
    </div>
  );
}

function GroupLabel({ group }: { group: FlowGroupKey }) {
  const { t } = useTranslation();
  if (group === 'unknown') {
    return (
      <span className="rounded border border-dashed border-slate-500/60 px-1.5 py-0.5 text-xs text-muted">
        {t('stock.groupUnknown')}
      </span>
    );
  }
  const key =
    group === 'app_facing'
      ? 'stock.groupApp'
      : group === 'institution_facing'
        ? 'stock.groupInstitution'
        : group === 'other_mixed'
          ? 'stock.groupOther'
          : 'stock.groupResidual';
  return <span className={group === 'residual' ? 'text-muted' : 'text-ink'}>{t(key)}</span>;
}

function RankingList({
  title,
  entries,
  onOpenEvidence,
  onAssumeBroker,
}: {
  title: string;
  entries: RankingEntryView[];
  onOpenEvidence: (factId: string, trigger: HTMLButtonElement) => void;
  onAssumeBroker: (code: string) => void;
}) {
  const { t, locale } = useTranslation();

  if (entries.length === 0) return null;

  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
      <ul className="mt-2 space-y-1.5">
        {entries.map((entry) => (
          <li key={entry.brokerCode} className="flex items-baseline justify-between gap-2 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-ink">
              {entry.brokerCode}
              <button
                type="button"
                aria-label={t('whatIf.assumeAria', { code: entry.brokerCode })}
                title={t('whatIf.assumeAria', { code: entry.brokerCode })}
                onClick={() => onAssumeBroker(entry.brokerCode)}
                className="rounded-full border border-dashed border-slate-500/60 px-1.5 text-[11px] font-semibold text-muted transition-colors hover:border-brand hover:text-brand"
              >
                {t('whatIf.assumeLabel')}
              </button>
            </span>
            <EvidenceButton factId={entry.factId} className={signedClass(entry.netLots)} onActivate={onOpenEvidence}>
              {entry.netLots > 0 ? '+' : ''}
              {formatInt(entry.netLots, locale)} {t('stock.flowLotsUnit')}
            </EvidenceButton>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EventList({ events }: { events: EventView[] }) {
  const { t, locale } = useTranslation();

  if (events.length === 0) {
    return <p className="text-sm text-muted">{t('stock.nothingYet')}</p>;
  }

  return (
    <ul className="space-y-3">
      {events.map((event) => (
        <li key={event.id} className="rounded-lg bg-navy/60 p-3">
          <p className="text-xs text-muted">{formatSessionDate(event.publicationDate, locale)}</p>
          <p className="mt-1 text-sm leading-relaxed text-ink">{event.text}</p>
          <p className="mt-1 text-xs">
            <a
              href={event.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="text-brand underline decoration-dotted underline-offset-4"
            >
              {event.sourceName}
            </a>
          </p>
        </li>
      ))}
    </ul>
  );
}

function SimulationActions({ onOpen }: { onOpen: (kind: 'sell' | 'buy', trigger: HTMLButtonElement) => void }) {
  const { t } = useTranslation();
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {(['sell', 'buy'] as const).map((kind) => (
        <button
          key={kind}
          type="button"
          onClick={(event) => onOpen(kind, event.currentTarget)}
          className="rounded-lg border border-white/15 bg-surface px-3 py-1.5 text-sm font-semibold text-ink transition-colors hover:bg-white/5"
        >
          {kind === 'sell' ? t('trade.openSell') : t('trade.openBuy')}
        </button>
      ))}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article
      aria-label={title}
      className="rounded-xl bg-surface p-4 [contain-intrinsic-size:auto_320px] [content-visibility:auto]"
    >
      <h2 className="text-sm font-semibold">{title}</h2>
      <div className="mt-3">{children}</div>
    </article>
  );
}

function signedClass(value: number): string {
  if (value > 0) return 'font-semibold text-buy';
  if (value < 0) return 'font-semibold text-sell';
  return 'font-semibold text-muted';
}

function formatSigned(value: number, locale: 'en' | 'id'): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${formatInt(Math.abs(value), locale)}`;
}

function formatInt(value: number, locale: 'en' | 'id'): string {
  return new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-GB', { maximumFractionDigits: 0 }).format(value);
}

function formatShortDate(date: string, locale: 'en' | 'id'): string {
  return new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}
