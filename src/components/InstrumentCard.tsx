import { lazy, Suspense, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { RenderedPart } from '../ai/claims';
import type { BrokerGroup } from '../data/schemas';
import type { Instrument } from '../data/instruments';
import { buildBrokerSeries, MAX_VISIBLE_BROKER_LINES } from '../engine/brokerSeries';
import type { FactsContext, FactsData } from '../engine/facts';
import type { CardClaimView, ChangedStripView, EventView, StockView } from '../engine/stockView';
import { formatSessionDate, useTranslation } from '../i18n';
import type { PortfolioEntry } from '../store/contextStore';
import { BrokerFlowChart as BrokerFlowChartSync } from './charts/BrokerFlowChart';
import { GroupNetChart as GroupNetChartSync } from './charts/GroupNetChart';
import { DataModeChip } from './DataModeChip';
import { EvidenceButton } from './EvidenceButton';
import { Icon } from './Icon';
import { Tabs, type TabSpec } from './TabList';

// Same lazy/sync split the stock screen uses, so the charts stay in their own
// chunk in the browser and still render during server-side tests.
const GroupNetChart = import.meta.env.SSR
  ? GroupNetChartSync
  : lazy(() => import('./charts/GroupNetChart').then((m) => ({ default: m.GroupNetChart })));
const BrokerFlowChart = import.meta.env.SSR
  ? BrokerFlowChartSync
  : lazy(() => import('./charts/BrokerFlowChart').then((m) => ({ default: m.BrokerFlowChart })));

const TONE_CLASS: Record<string, string> = {
  buy: 'font-semibold text-buy',
  sell: 'font-semibold text-sell',
  neutral: '',
};

const NUM_CELL = 'inline-block w-16 shrink-0 text-right tabular-nums';

interface InstrumentCardProps {
  instrument: Instrument;
  entry: PortfolioEntry;
  // The session this card actually analysed, after the replay cutoff. Shown as
  // the analysis date so no card can look fresher than the data behind it.
  analysisDate: string | null;
  view: StockView | null;
  context: FactsContext | null;
  data: FactsData | null;
  onOpenEvidence: (factId: string, trigger: HTMLButtonElement) => void;
}

export function InstrumentCard({
  instrument,
  entry,
  analysisDate,
  view,
  context,
  data,
  onOpenEvidence,
}: InstrumentCardProps) {
  const { t, locale } = useTranslation();
  const idPrefix = `card-${instrument.ticker.toLowerCase()}`;

  const headline: CardClaimView | null = view?.card.observed[0] ?? null;
  const interpretation: CardClaimView | null = view?.card.interpretation[0] ?? null;

  const tabs: TabSpec[] =
    view === null || context === null || data === null
      ? []
      : [
          {
            id: 'overview',
            label: t('card.tabOverview'),
            content: (
              <OverviewTab view={view} locale={locale} onOpenEvidence={onOpenEvidence} />
            ),
          },
          {
            id: 'broker-flow',
            label: t('card.tabBrokerFlow'),
            content: (
              <BrokerFlowTab context={context} data={data} locale={locale} onOpenEvidence={onOpenEvidence} />
            ),
          },
          {
            id: 'events',
            label: t('card.tabEvents'),
            content: <EventsTab events={view.story} />,
          },
          {
            id: 'financials',
            label: t('card.tabFinancials'),
            content: (
              <p className="rounded-lg border border-dashed border-unknown/50 px-3 py-3 text-sm leading-relaxed text-muted">
                {t('card.financialsUnavailable')}
              </p>
            ),
          },
        ];

  return (
    <article aria-labelledby={`${idPrefix}-title`} className="card card-pad">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={`${idPrefix}-title`} className="text-base font-semibold tracking-tight tabular-nums">
              {instrument.ticker}
            </h3>
            <DataModeChip mode={instrument.dataMode} />
            <span className="chip chip-line">{entry.list === 'owned' ? t('portfolio.owned') : t('brief.watchlist')}</span>
          </div>
          <p className="mt-1 text-sm text-muted">{instrument.name[locale]}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="tabular-nums">
            {t('brief.analysisDate', {
              date: analysisDate === null ? t('stocks.fieldUnavailable') : formatSessionDate(analysisDate, locale),
            })}
          </span>
          {instrument.hasBrokerDataset ? (
            <Link to={`/stock/${instrument.ticker}`} className="btn btn-quiet px-3 py-1.5 text-xs">
              {t('card.openFull')}
            </Link>
          ) : null}
        </div>
      </div>

      {(entry.quantityShares !== null || entry.averagePrice !== null) && view !== null ? (
        <p className="note mt-2">
          {entry.quantityShares !== null
            ? `${t('card.quantityLabel')}: ${formatInt(entry.quantityShares, locale)}`
            : `${t('card.quantityLabel')}: ${t('card.notProvided')}`}
          {' · '}
          {entry.averagePrice !== null
            ? `${t('card.averagePriceLabel')}: Rp${formatInt(entry.averagePrice, locale)}`
            : `${t('card.averagePriceLabel')}: ${t('card.notProvided')}`}
          {' · '}
          {t('card.optional')}
        </p>
      ) : null}

      {view === null ? (
        <p className="mt-4 rounded-lg border border-dashed border-unknown/50 px-3 py-3 text-sm leading-relaxed text-muted">
          {t('card.unavailableAnalysis', { ticker: instrument.ticker })}
          {instrument.dataMode === 'sample' ? ` ${t('dataMode.sampleNote')}` : ''}
        </p>
      ) : (
        <>
          <div className="mt-4 border-l-2 border-brand/60 pl-3">
            {headline === null ? (
              <p className="text-sm text-muted">{t('card.noHeadline')}</p>
            ) : (
              <p className="text-base font-semibold leading-snug tracking-tight text-ink lg:text-lg">
                <ClaimParts parts={headline.parts} onOpenEvidence={onOpenEvidence} />
              </p>
            )}
            {interpretation !== null ? (
              <p className="mt-2 text-sm leading-relaxed text-muted">
                <span className="eyebrow mr-1.5">{t('card.interpretation')}</span>
                <ClaimParts parts={interpretation.parts} onOpenEvidence={onOpenEvidence} />
              </p>
            ) : null}
          </div>

          <div className="mt-4">
            <Tabs tabs={tabs} ariaLabel={t('card.tabsAria', { ticker: instrument.ticker })} idPrefix={idPrefix} />
          </div>

          <details className="mt-4 border-t border-line pt-3">
            <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-ink">
              <Icon name="expand" className="h-3.5 w-3.5" />
              {t('card.moreEvidence')}
            </summary>
            <div className="mt-3 space-y-3">
              <FactIdList
                label={t('preview.evidenceLabel')}
                factIds={[...new Set([...(headline?.parts ?? []), ...(interpretation?.parts ?? [])].flatMap((part) => (part.factId ? [part.factId] : [])))]}
                onOpenEvidence={onOpenEvidence}
              />
              <RawFlowRows view={view} locale={locale} onOpenEvidence={onOpenEvidence} />
              <Link to="/method" className="btn btn-ghost px-3 py-1.5 text-xs">
                {t('nav.howItWorks')}
              </Link>
            </div>
          </details>
        </>
      )}
    </article>
  );
}

function OverviewTab({
  view,
  locale,
  onOpenEvidence,
}: {
  view: StockView;
  locale: 'en' | 'id';
  onOpenEvidence: (factId: string, trigger: HTMLButtonElement) => void;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <div className="card-inset p-3">
        <p className="eyebrow">{t('stock.groupNetChartTitle')}</p>
        <Suspense fallback={<div className="h-64 w-full" aria-hidden="true" />}>
          <GroupNetChart points={view.cumulativePoints} locale={locale} />
        </Suspense>
      </div>
      <div className="mt-3">
        <ChangedSummary strip={view.changed} onOpenEvidence={onOpenEvidence} />
      </div>
      <p className="note mt-3">{t('card.streakDifference')}</p>
    </div>
  );
}

function BrokerFlowTab({
  context,
  data,
  locale,
  onOpenEvidence,
}: {
  context: FactsContext;
  data: FactsData;
  locale: 'en' | 'id';
  onOpenEvidence: (factId: string, trigger: HTMLButtonElement) => void;
}) {
  const { t } = useTranslation();
  // Built once per context to read the default selection, then rebuilt only when
  // the evaluator changes which brokers are on screen.
  const probe = useMemo(() => buildBrokerSeries(context, data, []), [context, data]);
  const [selected, setSelected] = useState<readonly string[] | null>(null);
  const codes = selected ?? probe?.defaultCodes ?? [];
  const series = useMemo(
    () => (codes.length === 0 ? probe : buildBrokerSeries(context, data, codes)),
    [codes, probe, context, data],
  );

  if (probe === null || series === null || probe.summaries.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-unknown/50 px-3 py-3 text-sm leading-relaxed text-muted">
        {t('card.brokerNone')}
      </p>
    );
  }

  const ranked = [...probe.summaries].sort(
    (a, b) => Math.abs(b.netLots) - Math.abs(a.netLots) || a.brokerCode.localeCompare(b.brokerCode),
  );
  const atLimit = codes.length >= MAX_VISIBLE_BROKER_LINES;

  const toggle = (code: string) =>
    setSelected((current) => {
      const active = current ?? probe?.defaultCodes ?? [];
      return active.includes(code)
        ? active.filter((entry) => entry !== code)
        : active.length >= MAX_VISIBLE_BROKER_LINES
          ? active
          : [...active, code];
    });

  return (
    <div>
      <div className="card-inset p-3">
        <p className="eyebrow">{t('stock.brokerFlowTitle')}</p>
        {codes.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">{t('card.brokerNone')}</p>
        ) : (
          <Suspense fallback={<div className="h-64 w-full" aria-hidden="true" />}>
            <BrokerFlowChart points={series.points} codes={codes} locale={locale} />
          </Suspense>
        )}
      </div>

      <div className="mt-3 space-y-1.5">
        <p className="note">{t('card.brokerNote')}</p>
        <p className="note">{t('card.brokerGap')}</p>
        <p className="note">{t('card.brokerScenario')}</p>
      </div>

      <div className="mt-4 border-t border-line pt-3">
        <p className="eyebrow">{t('card.brokerPick')}</p>
        <p className="note mt-1">
          {t('card.brokerDefaultRule', { count: String(MAX_VISIBLE_BROKER_LINES) })}{' '}
          {t('card.brokerLimit', { count: String(MAX_VISIBLE_BROKER_LINES) })}
        </p>
        <ul className="mt-2 divide-y divide-line">
          {ranked.map((summary) => {
            const checked = codes.includes(summary.brokerCode);
            return (
              <li key={summary.brokerCode} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 shrink-0 accent-[#F58220]"
                    checked={checked}
                    disabled={!checked && atLimit}
                    onChange={() => toggle(summary.brokerCode)}
                  />
                  <span className="font-semibold tabular-nums text-ink">{summary.brokerCode}</span>
                  <GroupChip group={summary.group} />
                </label>
                <span className="flex items-center gap-2">
                  <EvidenceButton factId={summary.factId} onActivate={onOpenEvidence}>
                    <span className={`${NUM_CELL} ${signedClass(summary.netLots)}`}>
                      {formatSigned(summary.netLots, locale)}
                    </span>
                    <span className="ml-1 text-xs text-muted">{t('stock.flowLotsUnit')}</span>
                  </EvidenceButton>
                  <span className="text-[11px] tabular-nums text-mutedSoft">
                    {t('card.brokerObserved', {
                      observed: String(summary.observedSessions),
                      captured: String(summary.capturedSessions),
                    })}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function EventsTab({ events }: { events: readonly EventView[] }) {
  const { t, locale } = useTranslation();
  if (events.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-unknown/50 px-3 py-3 text-sm leading-relaxed text-muted">
        {t('preview.noObservations')}
      </p>
    );
  }
  return (
    <div>
      <ol className="relative space-y-3 border-l border-line pl-4">
        {events.map((event) => (
          <li key={event.id} className="relative">
            <span aria-hidden="true" className="absolute -left-[1.35rem] top-1.5 h-2 w-2 rounded-full bg-brand" />
            <p className="text-[11px] tabular-nums text-mutedSoft">
              {formatSessionDate(event.publicationDate, locale)}
            </p>
            <p className="mt-0.5 text-sm leading-relaxed text-ink">{event.text}</p>
            <p className="mt-0.5 text-xs text-muted">
              <a
                href={event.sourceUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="underline decoration-dotted decoration-lineStrong underline-offset-4 hover:decoration-brand"
              >
                {event.sourceName}
              </a>
            </p>
          </li>
        ))}
      </ol>
      <p className="note mt-3">{t('card.eventsNote')}</p>
    </div>
  );
}

function ChangedSummary({
  strip,
  onOpenEvidence,
}: {
  strip: ChangedStripView | null;
  onOpenEvidence: (factId: string, trigger: HTMLButtonElement) => void;
}) {
  const { t, locale } = useTranslation();

  if (strip === null) {
    return <p className="text-sm text-muted">{t('changed.noPrevious')}</p>;
  }

  return (
    <div>
      <p className="text-xs text-muted">
        {t('changed.range', {
          from: formatSessionDate(strip.fromDate, locale),
          to: formatSessionDate(strip.toDate, locale),
        })}
      </p>
      <ul className="mt-2 divide-y divide-line">
        {strip.moves.map((move) => (
          <li key={move.group} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-1.5 text-sm">
            <GroupChip group={move.group} plain />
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
    </div>
  );
}

function RawFlowRows({
  view,
  locale,
  onOpenEvidence,
}: {
  view: StockView;
  locale: 'en' | 'id';
  onOpenEvidence: (factId: string, trigger: HTMLButtonElement) => void;
}) {
  const { t } = useTranslation();
  if (!view.flow.available) {
    return <p className="note">{t('states.unavailable')}</p>;
  }
  const columns: { label: string; entries: { brokerCode: string; netLots: number; factId: string }[] }[] = [
    { label: t('stock.flowTopBuyers'), entries: view.flow.topBuyers },
    { label: t('stock.flowTopSellers'), entries: view.flow.topSellers },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {columns.map((column) => (
        <div key={column.label}>
          <p className="eyebrow">{column.label}</p>
          <ul className="mt-1 divide-y divide-line">
            {column.entries.map((entry) => (
              <li key={entry.brokerCode} className="flex items-baseline justify-between gap-2 py-1 text-xs">
                <span className="font-semibold tabular-nums text-ink">{entry.brokerCode}</span>
                <EvidenceButton factId={entry.factId} onActivate={onOpenEvidence}>
                  <span className={`tabular-nums ${signedClass(entry.netLots)}`}>{formatSigned(entry.netLots, locale)}</span>
                  <span className="ml-1 text-muted">{t('stock.flowLotsUnit')}</span>
                </EvidenceButton>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="note sm:col-span-2">{t('stock.flowLotsNote')}</p>
    </div>
  );
}

function FactIdList({
  label,
  factIds,
  onOpenEvidence,
}: {
  label: string;
  factIds: readonly string[];
  onOpenEvidence: (factId: string, trigger: HTMLButtonElement) => void;
}) {
  if (factIds.length === 0) return null;
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
      <span className="eyebrow">{label}</span>
      {factIds.map((factId) => (
        <EvidenceButton key={factId} factId={factId} className="break-all text-muted" onActivate={onOpenEvidence}>
          {factId}
        </EvidenceButton>
      ))}
    </p>
  );
}

function ClaimParts({
  parts,
  onOpenEvidence,
}: {
  parts: readonly RenderedPart[];
  onOpenEvidence: (factId: string, trigger: HTMLButtonElement) => void;
}) {
  return (
    <>
      {parts.map((part, index) =>
        part.kind === 'value' && part.factId ? (
          <EvidenceButton
            key={index}
            factId={part.factId}
            className={TONE_CLASS[part.tone ?? 'neutral']}
            onActivate={onOpenEvidence}
          >
            {part.text}
          </EvidenceButton>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}

function GroupChip({ group, plain = false }: { group: BrokerGroup; plain?: boolean }) {
  const { t } = useTranslation();
  const label =
    group === 'app_facing'
      ? t('stock.groupApp')
      : group === 'institution_facing'
        ? t('stock.groupInstitution')
        : group === 'other_mixed'
          ? t('stock.groupOther')
          : t('stock.groupUnknown');
  if (group === 'unknown') return <span className="chip chip-unknown">{label}</span>;
  return plain ? <span className="font-medium text-ink">{label}</span> : <span className="text-xs text-muted">{label}</span>;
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
