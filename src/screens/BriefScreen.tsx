import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { RenderedPart } from '../ai/claims';
import { BriefingPreview } from '../components/BriefingPreview';
import { DataModeChip } from '../components/DataModeChip';
import { EvidenceButton } from '../components/EvidenceButton';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { Icon } from '../components/Icon';
import { InstrumentCard } from '../components/InstrumentCard';
import { ProviderEntryCard } from '../components/ProviderEntryCard';
import { StateBlock } from '../components/StateBlock';
import { findInstrument } from '../data/instruments';
import { usePublicData, type PublicData } from '../data/publicData';
import { briefMorningDates, resolveBrief, type BriefResolution } from '../engine/brief';
import type { Locale } from '../engine/context';
import { buildEvidenceView, type EvidenceView } from '../engine/evidence';
import type { FactsContext } from '../engine/facts';
import { sessionAvailableAt } from '../engine/predicates';
import { buildStockView } from '../engine/stockView';
import { WHAT_IF_PREFIX, whatIfBrokerCode } from '../engine/whatIf';
import { formatSessionDate, useTranslation } from '../i18n';
import { useContextStore, type PortfolioEntry } from '../store/contextStore';

// The briefing calendar (mornings, holidays, gaps) is market level and shared by
// every dataset in this prototype, so it is anchored to the verified case instead
// of the last visited stock, which Brief no longer follows.
const CALENDAR_TICKER = 'SINI';

type BriefLayer =
  | { kind: 'preview'; ticker: string; trigger: HTMLButtonElement | null }
  | {
      kind: 'evidence';
      ticker: string;
      sessionDate: string;
      factId: string;
      trigger: HTMLButtonElement | null;
      fallback: HTMLElement | null;
    };

type OpenBriefEvidence = (
  ticker: string,
  sessionDate: string,
  factId: string,
  trigger: HTMLButtonElement,
  fallback?: HTMLElement | null,
) => void;

export function BriefScreen() {
  const { t, locale } = useTranslation();
  const scenario = useContextStore((state) => state.scenario);
  const briefDate = useContextStore((state) => state.briefDate);
  const portfolio = useContextStore((state) => state.portfolio);
  const setBriefDate = useContextStore((state) => state.setBriefDate);
  const setScenario = useContextStore((state) => state.setScenario);
  const setViewSnapshot = useContextStore((state) => state.setViewSnapshot);
  const calendar = usePublicData(CALENDAR_TICKER);

  const mornings = useMemo(
    () => (calendar.status === 'ready' ? briefMorningDates(calendar.data.sessions) : []),
    [calendar],
  );

  const selectedMorning = useMemo(() => {
    if (mornings.length === 0) return null;
    return briefDate !== null && mornings.includes(briefDate)
      ? briefDate
      : mornings[mornings.length - 1]!;
  }, [mornings, briefDate]);

  useEffect(() => {
    if (selectedMorning !== null && selectedMorning !== briefDate) {
      setBriefDate(selectedMorning);
    }
  }, [selectedMorning, briefDate, setBriefDate]);

  const resolution = useMemo(
    () =>
      calendar.status === 'ready' && selectedMorning !== null
        ? resolveBrief(calendar.data.sessions, selectedMorning)
        : null,
    [calendar, selectedMorning],
  );

  useEffect(() => {
    setViewSnapshot('/', resolution?.snapshot ?? null);
  }, [resolution, setViewSnapshot]);

  const owned = portfolio.filter((entry) => entry.list === 'owned');
  const watchlist = portfolio.filter((entry) => entry.list === 'watchlist');

  // Derived selections: an explicit choice only survives while its entry exists,
  // otherwise the first entry takes over, so panels stay valid after removals.
  const [ownedChoice, setOwnedChoice] = useState<string | null>(null);
  const [watchChoice, setWatchChoice] = useState<string | null>(null);
  const selectedOwned =
    ownedChoice !== null && owned.some((entry) => entry.ticker === ownedChoice)
      ? ownedChoice
      : owned[0]?.ticker ?? null;
  const selectedWatch =
    watchChoice !== null && watchlist.some((entry) => entry.ticker === watchChoice)
      ? watchChoice
      : watchlist[0]?.ticker ?? null;

  // One stack, topmost layer mounted: opening evidence from the preview swaps
  // the preview out instead of stacking two focus traps, and closing the drawer
  // brings the preview back. Evidence layers carry their instrument and session
  // so the drawer rebuilds the exact facts context the panel used.
  const [layers, setLayers] = useState<BriefLayer[]>([]);
  const top = layers.length > 0 ? (layers[layers.length - 1] ?? null) : null;
  const previewLayer = top?.kind === 'preview' ? top : null;
  const evidenceLayer = top?.kind === 'evidence' ? top : null;

  useEffect(() => {
    setLayers([]);
  }, [selectedMorning, scenario, selectedOwned, selectedWatch]);

  const popLayer = () => setLayers((prev) => prev.slice(0, -1));
  const openEvidence: OpenBriefEvidence = (ticker, sessionDate, factId, trigger, fallback = null) =>
    setLayers((prev) => [...prev, { kind: 'evidence', ticker, sessionDate, factId, trigger, fallback }]);
  const openPreview = (ticker: string, trigger: HTMLButtonElement) =>
    setLayers((prev) => [...prev, { kind: 'preview', ticker, trigger }]);

  const evidenceState = usePublicData(evidenceLayer?.ticker ?? null);
  const evidenceContext = useMemo<FactsContext | null>(() => {
    if (evidenceLayer === null || evidenceState.status !== 'ready') return null;
    return briefContext(evidenceState.data, evidenceLayer.ticker, evidenceLayer.sessionDate, scenario, locale);
  }, [evidenceLayer, evidenceState, scenario, locale]);
  const evidenceView: EvidenceView | null = useMemo(
    () =>
      evidenceLayer !== null && evidenceContext !== null && evidenceState.status === 'ready'
        ? buildEvidenceView(evidenceLayer.factId, evidenceContext, evidenceState.data, locale)
        : null,
    [evidenceLayer, evidenceContext, evidenceState, locale],
  );

  // The overflow preview analyses the instrument on screen: the selected holding
  // when it has a dataset, otherwise the selected watchlist stock.
  const previewTicker = useMemo(() => {
    for (const candidate of [selectedOwned, selectedWatch]) {
      if (candidate !== null && findInstrument(candidate)?.hasBrokerDataset) return candidate;
    }
    return null;
  }, [selectedOwned, selectedWatch]);
  const moreRef = useRef<HTMLDetailsElement>(null);

  const ownedEntry = selectedOwned !== null ? (owned.find((entry) => entry.ticker === selectedOwned) ?? null) : null;
  const watchEntry =
    selectedWatch !== null ? (watchlist.find((entry) => entry.ticker === selectedWatch) ?? null) : null;

  if (calendar.status === 'error') {
    return (
      <section aria-labelledby="brief-title">
        <h1 id="brief-title" className="text-2xl font-semibold tracking-tight">
          {t('brief.heading')}
        </h1>
        <div className="mt-6">
          <StateBlock title={t('states.error')} body={calendar.message} />
        </div>
      </section>
    );
  }

  if (calendar.status === 'loading' || resolution === null) {
    return (
      <section aria-labelledby="brief-title">
        <h1 id="brief-title" className="text-2xl font-semibold tracking-tight">
          {t('brief.heading')}
        </h1>
        <div className="mt-6">
          <StateBlock title={t('states.loading')} />
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="brief-title" className="space-y-4">
      <header id="brief-header" className="card card-pad">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="eyebrow">{t('brief.title')}</p>
            <div className="mt-1 flex items-center gap-2.5">
              <span aria-hidden="true" className="h-6 w-1 shrink-0 rounded-full bg-brand" />
              <h1 id="brief-title" className="text-2xl font-semibold tracking-tight lg:text-[2rem] lg:leading-tight">
                {t('brief.heading')}
              </h1>
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{t('brief.subheading')}</p>
            <p className="mt-2 text-xs text-mutedSoft">
              {resolution.snapshot !== null && selectedMorning !== null
                ? `${t('scrubber.replayRule', { date: formatSessionDate(resolution.snapshot, locale) })} · ${t('badge.replayShort', { date: formatSessionDate(selectedMorning, locale) })}`
                : t('brief.noSnapshot')}
            </p>
          </div>
          <div className="flex shrink-0 items-start gap-2">
            <details className="relative">
              <summary className="btn btn-quiet cursor-pointer gap-1.5 px-3 py-2 text-sm">
                <Icon name="expand" className="h-3.5 w-3.5" />
                {t('brief.historyLabel')}
              </summary>
              <div className="absolute right-0 z-20 mt-2 w-64 rounded-xl border border-line bg-surface p-3 shadow-lift">
                <label htmlFor="brief-date" className="eyebrow">
                  {t('brief.dateLabel')}
                </label>
                <select
                  id="brief-date"
                  value={selectedMorning ?? ''}
                  onChange={(event) => setBriefDate(event.target.value)}
                  className="field mt-1.5"
                >
                  {mornings.map((morning) => (
                    <option key={morning} value={morning}>
                      {formatSessionDate(morning, locale)}
                    </option>
                  ))}
                </select>
              </div>
            </details>
            <details ref={moreRef} className="relative">
              <summary aria-label={t('nav.more')} className="btn btn-quiet cursor-pointer px-2.5">
                <Icon name="more" className="h-4 w-4" />
              </summary>
              <div className="absolute right-0 z-20 mt-2 w-56 rounded-xl border border-line bg-surface p-1 shadow-lift">
                <button
                  type="button"
                  onClick={(event) => {
                    if (previewTicker === null) return;
                    moreRef.current?.removeAttribute('open');
                    openPreview(previewTicker, event.currentTarget);
                  }}
                  disabled={previewTicker === null}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:text-muted"
                >
                  <Icon name="mail" className="h-3.5 w-3.5 shrink-0" />
                  {t('preview.button')}
                </button>
              </div>
            </details>
          </div>
        </div>

        {resolution.marketClosedToday ? (
          <p className="mt-4 rounded-lg border border-brand/35 bg-brand/10 px-3 py-2 text-sm font-medium text-brandDeep">
            {t('brief.marketClosed')}
          </p>
        ) : null}

        {resolution.gaps.length > 0 && resolution.snapshot !== null ? (
          <p className="mt-3 rounded-lg border border-dashed border-unknown/50 px-3 py-2 text-xs leading-relaxed text-muted">
            {t('brief.gapNote', {
              gap: resolution.gaps.map((gap) => formatSessionDate(gap, locale)).join(', '),
              snapshot: formatSessionDate(resolution.snapshot, locale),
            })}
          </p>
        ) : null}
      </header>

      <section aria-labelledby="brief-owned">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2 id="brief-owned" className="text-lg font-semibold tracking-tight lg:text-xl">
            {t('brief.yourPortfolio')}
          </h2>
          <span className="chip chip-line tabular-nums">
            {t('portfolio.entriesCount', { count: String(owned.length) })}
          </span>
        </div>

        {owned.length === 0 ? (
          <div className="card-inset mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 p-3">
            <p className="min-w-0 text-sm text-muted">{t('brief.emptyPortfolio')}</p>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link to="/portfolio" className="btn btn-primary px-3 py-1.5 text-xs">
                <Icon name="plus" className="h-3.5 w-3.5" />
                {t('brief.addStock')}
              </Link>
              <Link to="/stocks" className="btn btn-quiet px-3 py-1.5 text-xs">
                {t('nav.stocks')}
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-2 space-y-4">
            <div className="card card-pad">
              <p className="eyebrow">{t('brief.latestChanges')}</p>
              <ul className="mt-1 divide-y divide-line">
                {owned.map((entry) => (
                  <BriefCompactRow
                    key={entry.ticker}
                    ticker={entry.ticker}
                    morning={selectedMorning}
                    onOpenEvidence={openEvidence}
                  />
                ))}
              </ul>
              {owned.length > 1 && selectedOwned !== null ? (
                <div className="mt-3 max-w-xs">
                  <label htmlFor="brief-owned-select" className="eyebrow">
                    {t('brief.selectHolding')}
                  </label>
                  <select
                    id="brief-owned-select"
                    value={selectedOwned}
                    onChange={(event) => setOwnedChoice(event.target.value)}
                    className="field mt-1.5"
                  >
                    {owned.map((entry) => (
                      <option key={entry.ticker} value={entry.ticker}>
                        {entry.ticker}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
            {ownedEntry !== null ? (
              <AnalysisPanel entry={ownedEntry} morning={selectedMorning} onOpenEvidence={openEvidence} />
            ) : null}
          </div>
        )}
      </section>

      <section aria-labelledby="brief-watchlist">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2 id="brief-watchlist" className="text-lg font-semibold tracking-tight lg:text-xl">
            {t('brief.watchlist')}
          </h2>
          <span className="chip chip-line tabular-nums">
            {t('portfolio.entriesCount', { count: String(watchlist.length) })}
          </span>
        </div>

        {watchlist.length === 0 ? (
          <div className="card-inset mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 p-3">
            <p className="min-w-0 text-sm text-muted">{t('brief.emptyWatchlist')}</p>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link to="/portfolio" className="btn btn-primary px-3 py-1.5 text-xs">
                <Icon name="plus" className="h-3.5 w-3.5" />
                {t('brief.addStock')}
              </Link>
              <Link to="/stocks" className="btn btn-quiet px-3 py-1.5 text-xs">
                {t('nav.stocks')}
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-2 space-y-3">
            {watchlist.length > 1 && selectedWatch !== null ? (
              <div className="max-w-xs">
                <label htmlFor="brief-watch-select" className="eyebrow">
                  {t('brief.selectWatch')}
                </label>
                <select
                  id="brief-watch-select"
                  value={selectedWatch}
                  onChange={(event) => setWatchChoice(event.target.value)}
                  className="field mt-1.5"
                >
                  {watchlist.map((entry) => (
                    <option key={entry.ticker} value={entry.ticker}>
                      {entry.ticker}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            {watchEntry !== null ? (
              <AnalysisPanel entry={watchEntry} morning={selectedMorning} onOpenEvidence={openEvidence} />
            ) : null}
          </div>
        )}
      </section>

      {previewLayer !== null ? (
        <PreviewLayer
          ticker={previewLayer.ticker}
          morning={selectedMorning}
          trigger={previewLayer.trigger}
          onClose={popLayer}
          onOpenEvidence={openEvidence}
        />
      ) : null}

      {evidenceLayer !== null && evidenceView !== null && evidenceContext !== null ? (
        <EvidenceDrawer
          view={evidenceView}
          cutoffAt={evidenceContext.cutoffAt}
          trigger={evidenceLayer.trigger}
          fallbackTrigger={evidenceLayer.fallback}
          onClose={popLayer}
          onAssumeBroker={(code) => setScenario(`${WHAT_IF_PREFIX}${code}`)}
        />
      ) : null}
    </section>
  );
}

// Every panel resolves its own facts context from its own dataset, so a sample
// instrument never borrows the verified case's session, cutoff or versions.
function briefContext(
  data: PublicData,
  ticker: string,
  sessionDate: string,
  scenario: string,
  locale: Locale,
): FactsContext {
  const whatIfCode = whatIfBrokerCode(scenario);
  return {
    ticker,
    sessionDate,
    cutoffAt: sessionAvailableAt(sessionDate),
    periodStart: data.defaultWindow.start,
    periodEnd: data.defaultWindow.end,
    scenario,
    ...(whatIfCode !== null ? { unknownBrokerCodes: [whatIfCode] as const } : {}),
    locale,
    dataVersion: data.versions.data,
    taxonomyVersion: data.versions.taxonomy,
    claimVersion: data.versions.claims,
  };
}

function useInstrumentBrief(ticker: string, morning: string | null) {
  const { locale } = useTranslation();
  const scenario = useContextStore((state) => state.scenario);
  const instrument = findInstrument(ticker);
  const hasDataset = instrument?.hasBrokerDataset ?? false;
  // Instruments without a reviewed dataset (SMPC, provider-only symbols) never
  // start a fetch, so the expected case stays an honest unavailable state
  // instead of surfacing a 404 or parse message.
  const state = usePublicData(hasDataset ? ticker : null);

  const resolution = useMemo<BriefResolution | null>(
    () => (hasDataset && state.status === 'ready' && morning !== null ? resolveBrief(state.data.sessions, morning) : null),
    [hasDataset, state, morning],
  );
  const context = useMemo<FactsContext | null>(
    () =>
      hasDataset && state.status === 'ready' && resolution !== null && resolution.snapshot !== null
        ? briefContext(state.data, ticker, resolution.snapshot, scenario, locale)
        : null,
    [hasDataset, state, resolution, ticker, scenario, locale],
  );
  const view = useMemo(
    () => (context !== null && state.status === 'ready' ? buildStockView(context, state.data) : null),
    [context, state],
  );

  return {
    instrument,
    status: state.status,
    message: state.status === 'error' ? state.message : null,
    resolution,
    context,
    view,
    data: state.status === 'ready' ? state.data : null,
  };
}

function BriefCompactRow({
  ticker,
  morning,
  onOpenEvidence,
}: {
  ticker: string;
  morning: string | null;
  onOpenEvidence: OpenBriefEvidence;
}) {
  const { t, locale } = useTranslation();
  const brief = useInstrumentBrief(ticker, morning);
  const snapshot = brief.resolution?.snapshot ?? null;
  // The leading "What changed" sentence is the approved C25 directional
  // comparison (CL-OBS-C25-MOVE) naming the group and both dates, so a summary
  // row describes an actual change instead of repeating a cumulative window
  // total. It is looked up by id because it opts out of the card excerpt.
  const comparison =
    brief.view?.approved.claims.find((claim) => claim.claim_id === 'CL-OBS-C25-MOVE' && claim.available) ?? null;
  const comparisonParts = comparison?.parts.short[locale] ?? null;
  const headline = brief.view?.card.observed[0] ?? null;

  return (
    <li className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5">
      <span className="shrink-0 font-semibold tracking-tight tabular-nums text-ink">{ticker}</span>
      {brief.instrument !== null ? <DataModeChip mode={brief.instrument.dataMode} /> : <DataModeChip mode="provider" />}
      <span className="min-w-0 flex-1 text-sm leading-relaxed text-muted">
        {comparisonParts !== null && snapshot !== null ? (
          <ClaimText
            parts={comparisonParts}
            onOpenEvidence={(factId, trigger) => onOpenEvidence(ticker, snapshot, factId, trigger)}
          />
        ) : headline !== null && snapshot !== null ? (
          <ClaimText
            parts={headline.parts}
            onOpenEvidence={(factId, trigger) => onOpenEvidence(ticker, snapshot, factId, trigger)}
          />
        ) : brief.instrument === null ? (
          t('portfolio.providerNote')
        ) : !brief.instrument.hasBrokerDataset ? (
          t('card.unavailableAnalysis', { ticker })
        ) : brief.status === 'loading' ? (
          t('states.loading')
        ) : brief.status === 'error' ? (
          t('states.error')
        ) : (
          t('card.unavailableAnalysis', { ticker })
        )}
      </span>
    </li>
  );
}

function AnalysisPanel({
  entry,
  morning,
  onOpenEvidence,
}: {
  entry: PortfolioEntry;
  morning: string | null;
  onOpenEvidence: OpenBriefEvidence;
}) {
  const { t } = useTranslation();
  const brief = useInstrumentBrief(entry.ticker, morning);

  if (brief.instrument === null) return <ProviderEntryCard entry={entry} />;
  if (!brief.instrument.hasBrokerDataset) {
    // A registry instrument without a reviewed dataset (SMPC) keeps its named,
    // provenance-carrying card and an honest translated state; no fetch was
    // ever started, so no raw error text can leak here.
    return (
      <InstrumentCard
        instrument={brief.instrument}
        entry={entry}
        analysisDate={null}
        view={null}
        context={null}
        data={null}
        onOpenEvidence={() => {}}
      />
    );
  }
  if (brief.status === 'loading') {
    return (
      <div className="card card-pad">
        <p className="text-sm text-muted">{t('states.loading')}</p>
      </div>
    );
  }
  if (brief.status === 'error') {
    return <StateBlock title={t('states.error')} body={brief.message ?? ''} />;
  }

  const sessionDate = brief.resolution?.snapshot ?? null;
  return (
    <InstrumentCard
      instrument={brief.instrument}
      entry={entry}
      analysisDate={sessionDate}
      view={brief.view}
      context={brief.context}
      data={brief.data}
      onOpenEvidence={(factId, trigger) => {
        if (sessionDate !== null) onOpenEvidence(entry.ticker, sessionDate, factId, trigger);
      }}
    />
  );
}

function PreviewLayer({
  ticker,
  morning,
  trigger,
  onClose,
  onOpenEvidence,
}: {
  ticker: string;
  morning: string | null;
  trigger: HTMLButtonElement | null;
  onClose: () => void;
  onOpenEvidence: OpenBriefEvidence;
}) {
  const brief = useInstrumentBrief(ticker, morning);
  if (morning === null || brief.resolution === null || brief.resolution.snapshot === null) return null;
  if (brief.context === null || brief.view === null) return null;
  const snapshot = brief.resolution.snapshot;
  return (
    <BriefingPreview
      ticker={ticker}
      morning={morning}
      snapshot={snapshot}
      marketClosed={brief.resolution.marketClosedToday}
      gaps={brief.resolution.gaps}
      changed={brief.view.changed}
      approved={brief.view.approved}
      trigger={trigger}
      onClose={onClose}
      onOpenEvidence={(factId, evidenceTrigger) =>
        onOpenEvidence(ticker, snapshot, factId, evidenceTrigger, trigger)
      }
    />
  );
}

const TONE_CLASS: Record<string, string> = {
  buy: 'font-semibold text-buy',
  sell: 'font-semibold text-sell',
  neutral: '',
};

function ClaimText({
  parts,
  onOpenEvidence,
}: {
  parts: RenderedPart[];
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
