import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { ClaimCheck } from '../components/ClaimCheck';
import { EvidenceButton } from '../components/EvidenceButton';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { ExploreLauncher } from '../components/ExploreLauncher';
import { FocusView } from '../components/FocusView';
import { OtherSideCard } from '../components/OtherSideCard';
import { ReplayRadar } from '../components/ReplayRadar';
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
type FocusKind = 'card' | 'proxy' | 'group';

const NUM_CELL = 'inline-block w-16 shrink-0 text-right tabular-nums';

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
  const setViewSnapshot = useContextStore((state) => state.setViewSnapshot);
  const focusRequest = useContextStore((state) => state.focusRequest);
  const clearFocusRequest = useContextStore((state) => state.clearFocusRequest);
  const [requestedPanel, setRequestedPanel] = useState<PanelKey | null>(null);

  useEffect(() => {
    if (routeTicker) setTicker(routeTicker);
  }, [routeTicker, setTicker]);

  useEffect(() => {
    setViewSnapshot(`/stock/${ticker}`, selectedSessionDate);
  }, [ticker, selectedSessionDate, setViewSnapshot]);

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

  const [focus, setFocus] = useState<{ kind: FocusKind; trigger: HTMLButtonElement | null } | null>(null);

  useEffect(() => {
    setEvidenceRequest(null);
    setSimulate(null);
    setFocus(null);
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
      const fact = view?.approved.facts.find((entry) => entry.key === 'C09' && entry.available === true);
      setEvidenceRequest(fact?.fact_id ? { factId: fact.fact_id, trigger: null } : null);
      return;
    }
    setSimulate(null);
    setEvidenceRequest(null);
  }, [demoMode, coachStep, view]);

  // An Explore shortcut hands over a control to focus; the target can be a
  // render or two away because the session change rebuilds the view first.
  useEffect(() => {
    if (focusRequest === null) return;
    setEvidenceRequest(null);
    setSimulate(null);
    if (focusRequest.panel === 'flow') setRequestedPanel('flow');
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      const target = document.querySelector<HTMLElement>(focusRequest.selector);
      if (target) {
        window.clearInterval(timer);
        clearFocusRequest();
        target.scrollIntoView({ block: 'center' });
        target.focus({ preventScroll: true });
        return;
      }
      if (attempts >= 20) {
        window.clearInterval(timer);
        clearFocusRequest();
      }
    }, 75);
    return () => window.clearInterval(timer);
  }, [focusRequest, clearFocusRequest]);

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
        <h1 id="stock-title" className="text-2xl font-semibold tracking-tight">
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
        <h1 id="stock-title" className="text-2xl font-semibold tracking-tight">
          {t('stock.title')} · {ticker}
        </h1>
        <div className="mt-6">
          <StateBlock title={t('states.loading')} />
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="stock-title" className="space-y-4">
      <header id="stock-header" className="card card-pad">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="eyebrow">{t('stock.title')}</p>
            <h1 id="stock-title" className="mt-1 text-2xl font-semibold tracking-tight lg:text-[2rem] lg:leading-tight">
              {view.ticker} · {t('stock.companyName')}
            </h1>
            <p className="mt-2 text-sm text-muted">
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
          <SimulationActions onOpen={openSimulation} />
        </div>
      </header>

      {timeline ? (
        <SessionScrubber timeline={timeline} selectedDate={view.selectedSessionDate} onSelect={selectSession} />
      ) : null}

      <ChangedStrip strip={view.changed} onOpenEvidence={openEvidence} />

      {whatIfView && whatIfCode ? <WhatIfPanel view={whatIfView} onReset={resetWhatIf} /> : null}

      <ExploreLauncher />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Panel
            title={t('stock.proxyChartTitle')}
            onExpand={view.proxyPoints.length > 0 ? (trigger) => setFocus({ kind: 'proxy', trigger }) : undefined}
          >
            {view.proxyPoints.length > 0 ? (
              <Suspense fallback={<div className="h-48 w-full" aria-hidden="true" />}>
                <ProxyChart points={view.proxyPoints} selectedSessionDate={view.selectedSessionDate} locale={locale} />
              </Suspense>
            ) : (
              <StateBlock title={t('states.empty')} />
            )}
          </Panel>
          <Panel
            title={t('stock.groupNetChartTitle')}
            onExpand={view.cumulativePoints.length > 0 ? (trigger) => setFocus({ kind: 'group', trigger }) : undefined}
          >
            {view.cumulativePoints.length > 0 ? (
              <Suspense fallback={<div className="h-64 w-full" aria-hidden="true" />}>
                <GroupNetChart points={view.cumulativePoints} locale={locale} />
              </Suspense>
            ) : (
              <StateBlock title={t('states.empty')} />
            )}
          </Panel>
        </div>
        <OtherSideCard
          card={view.card}
          onOpenEvidence={openEvidence}
          onExpand={(trigger) => setFocus({ kind: 'card', trigger })}
        />
      </div>

      <ReplayRadar approved={view.approved} onOpenEvidence={openEvidence} />

      <ClaimCheck approved={view.approved} onOpenEvidence={openEvidence} />

      <ThesisChips approved={view.approved} onOpenEvidence={openEvidence} />

      <Panels
        view={view}
        requestedPanel={requestedPanel}
        onOpenEvidence={openEvidence}
        onAssumeBroker={assumeBroker}
      />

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

      {focus ? (
        <FocusView
          title={
            focus.kind === 'card'
              ? t('stock.cardTitle')
              : focus.kind === 'proxy'
                ? t('stock.proxyChartTitle')
                : t('stock.groupNetChartTitle')
          }
          meta={
            <>
              {t('stock.periodLabel')}: {formatSessionDate(view.effectiveWindow.start, locale)} →{' '}
              {formatSessionDate(view.effectiveWindow.end, locale)}
              {focus.kind === 'proxy'
                ? ' · ≈Rp'
                : focus.kind === 'group'
                  ? ` · ${t('stock.flowLotsUnit')}`
                  : ''}
            </>
          }
          caveats={
            focus.kind === 'proxy'
              ? [t('stock.proxyDisclaimer')]
              : focus.kind === 'group'
                ? [t('stock.flowLotsNote')]
                : undefined
          }
          trigger={focus.trigger}
          onClose={() => setFocus(null)}
        >
          {focus.kind === 'card' ? (
            <OtherSideCard
              card={view.card}
              titleId="otherside-card-title-focus"
              onOpenEvidence={(factId, trigger) => {
                setFocus(null);
                openEvidence(factId, trigger);
              }}
            />
          ) : focus.kind === 'proxy' ? (
            <Suspense fallback={<div className="h-[45vh] w-full" aria-hidden="true" />}>
              <ProxyChart
                points={view.proxyPoints}
                selectedSessionDate={view.selectedSessionDate}
                locale={locale}
                presentation
              />
            </Suspense>
          ) : (
            <Suspense fallback={<div className="h-[55vh] w-full" aria-hidden="true" />}>
              <GroupNetChart points={view.cumulativePoints} locale={locale} presentation />
            </Suspense>
          )}
        </FocusView>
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
    <section aria-label={t('changed.title')} className="card card-pad">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold tracking-tight">{t('changed.title')}</h2>
        {strip ? (
          <p className="text-xs text-muted">
            {t('changed.range', {
              from: formatSessionDate(strip.fromDate, locale),
              to: formatSessionDate(strip.toDate, locale),
            })}
          </p>
        ) : null}
      </div>
      {strip ? (
        <ul className="mt-3 divide-y divide-line">
          {strip.moves.map((move) => (
            <li key={move.group} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2 text-sm">
              <GroupLabel group={move.group} />
              <EvidenceButton factId={strip.factId} onActivate={onOpenEvidence}>
                <span className={`${NUM_CELL} ${signedClass(move.fromLots)}`}>{formatSigned(move.fromLots, locale)}</span>
                <span aria-hidden="true" className="mx-1.5 shrink-0 text-xs text-muted">
                  {move.toLots > move.fromLots ? '▲' : '▼'}
                </span>
                <span className={`${NUM_CELL} ${signedClass(move.toLots)}`}>{formatSigned(move.toLots, locale)}</span>
                <span className="ml-1.5 shrink-0 text-xs text-muted">{t('stock.flowLotsUnit')}</span>
              </EvidenceButton>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted">{t('changed.noPrevious')}</p>
      )}
    </section>
  );
}

function Panels({
  view,
  requestedPanel,
  onOpenEvidence,
  onAssumeBroker,
}: {
  view: StockView;
  requestedPanel: PanelKey | null;
  onOpenEvidence: (factId: string, trigger: HTMLButtonElement) => void;
  onAssumeBroker: (code: string) => void;
}) {
  const { t } = useTranslation();
  const [activePanel, setActivePanel] = useState<PanelKey>('story');

  useEffect(() => {
    if (requestedPanel !== null) setActivePanel(requestedPanel);
  }, [requestedPanel]);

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
    <div>
      <nav
        className="flex gap-1 rounded-xl border border-line bg-surfaceAlt p-1 md:hidden"
        role="tablist"
        aria-label={t('stock.panelsLabel')}
      >
        {panels.map((panel) => (
          <button
            key={panel.key}
            type="button"
            role="tab"
            aria-selected={activePanel === panel.key}
            onClick={() => setActivePanel(panel.key)}
            className={`flex-1 rounded-lg px-2 py-1.5 text-sm font-semibold transition-colors ${
              activePanel === panel.key ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink'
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
      <ul className="divide-y divide-line">
        {flow.groups.map((group) => (
          <li key={group.group} className="flex items-baseline justify-between gap-3 py-2 text-sm first:pt-0">
            <GroupLabel group={group.group} />
            <EvidenceButton
              factId={group.factId}
              className={`shrink-0 tabular-nums ${signedClass(group.lots)}`}
              onActivate={onOpenEvidence}
            >
              {formatSigned(group.lots, locale)} {t('stock.flowLotsUnit')}
            </EvidenceButton>
          </li>
        ))}
      </ul>
      <p className="note">{t('stock.flowLotsNote')}</p>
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
    return <span className="chip chip-unknown">{t('stock.groupUnknown')}</span>;
  }
  const key =
    group === 'app_facing'
      ? 'stock.groupApp'
      : group === 'institution_facing'
        ? 'stock.groupInstitution'
        : group === 'other_mixed'
          ? 'stock.groupOther'
          : 'stock.groupResidual';
  return <span className={group === 'residual' ? 'text-muted' : 'font-medium text-ink'}>{t(key)}</span>;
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
      <h3 className="eyebrow">{title}</h3>
      <ul className="mt-2 divide-y divide-line">
        {entries.map((entry) => (
          <li key={entry.brokerCode} className="flex items-baseline justify-between gap-3 py-2 text-sm first:pt-0">
            <span className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="font-semibold text-ink">{entry.brokerCode}</span>
              <button
                type="button"
                data-assume-broker={entry.brokerCode}
                aria-label={t('whatIf.assumeAria', { code: entry.brokerCode })}
                title={t('whatIf.assumeAria', { code: entry.brokerCode })}
                onClick={() => onAssumeBroker(entry.brokerCode)}
                className="chip border-dashed border-brand/50 bg-brand/5 text-brandDeep transition-colors hover:border-brand hover:bg-brand/15"
              >
                {t('whatIf.assumeLabel')}
              </button>
            </span>
            <EvidenceButton
              factId={entry.factId}
              className={`shrink-0 tabular-nums ${signedClass(entry.netLots)}`}
              onActivate={onOpenEvidence}
            >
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
        <li key={event.id} className="card-inset border-l-2 border-l-brand/70 p-3">
          <p className="eyebrow">{formatSessionDate(event.publicationDate, locale)}</p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink">{event.text}</p>
          <p className="mt-1.5 text-xs">
            <a
              href={event.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-brandDeep underline decoration-dotted underline-offset-4 hover:text-brand"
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
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
      {(['sell', 'buy'] as const).map((kind) => (
        <button
          key={kind}
          type="button"
          onClick={(event) => onOpen(kind, event.currentTarget)}
          className="btn btn-quiet"
        >
          <span aria-hidden="true" className={kind === 'sell' ? 'text-sell' : 'text-buy'}>
            {kind === 'sell' ? '↓' : '↑'}
          </span>
          {kind === 'sell' ? t('trade.openSell') : t('trade.openBuy')}
        </button>
      ))}
    </div>
  );
}

function Panel({
  title,
  children,
  onExpand,
}: {
  title: string;
  children: ReactNode;
  onExpand?: (trigger: HTMLButtonElement) => void;
}) {
  const { t } = useTranslation();
  return (
    <article
      aria-label={title}
      className="card card-pad [contain-intrinsic-size:auto_320px] [content-visibility:auto]"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        {onExpand ? (
          <button
            type="button"
            onClick={(event) => onExpand(event.currentTarget)}
            aria-label={`${t('focus.expand')} ${title}`}
            title={t('focus.expand')}
            className="btn btn-quiet shrink-0 px-2 py-1 text-xs"
          >
            <span aria-hidden="true">⤢</span>
          </button>
        ) : null}
      </div>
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
