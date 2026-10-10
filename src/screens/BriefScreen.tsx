import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BriefingPreview } from '../components/BriefingPreview';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { ExploreLauncher } from '../components/ExploreLauncher';
import { Icon } from '../components/Icon';
import { InstrumentCard } from '../components/InstrumentCard';
import { ProviderEntryCard } from '../components/ProviderEntryCard';
import { ReplayRadar } from '../components/ReplayRadar';
import { StateBlock } from '../components/StateBlock';
import { findInstrument } from '../data/instruments';
import { usePublicData } from '../data/publicData';
import { briefMorningDates, resolveBrief } from '../engine/brief';
import { buildEvidenceView, type EvidenceView } from '../engine/evidence';
import type { FactsContext, FactsData } from '../engine/facts';
import { sessionAvailableAt } from '../engine/predicates';
import { buildStockView, type StockView } from '../engine/stockView';
import { WHAT_IF_PREFIX, whatIfBrokerCode } from '../engine/whatIf';
import { formatSessionDate, useTranslation } from '../i18n';
import { useContextStore, type PortfolioEntry } from '../store/contextStore';

type BriefLayer =
  | { kind: 'preview'; trigger: HTMLButtonElement | null }
  | { kind: 'evidence'; factId: string; trigger: HTMLButtonElement | null; fallback: HTMLElement | null };

export function BriefScreen() {
  const { t, locale } = useTranslation();
  const navigate = useNavigate();
  const ticker = useContextStore((state) => state.ticker);
  const scenario = useContextStore((state) => state.scenario);
  const briefDate = useContextStore((state) => state.briefDate);
  const portfolio = useContextStore((state) => state.portfolio);
  const setBriefDate = useContextStore((state) => state.setBriefDate);
  const selectSession = useContextStore((state) => state.selectSession);
  const setScenario = useContextStore((state) => state.setScenario);
  const setViewSnapshot = useContextStore((state) => state.setViewSnapshot);
  const state = usePublicData(ticker);

  const mornings = useMemo(
    () => (state.status === 'ready' ? briefMorningDates(state.data.sessions) : []),
    [state],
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
    () => (state.status === 'ready' && selectedMorning !== null ? resolveBrief(state.data.sessions, selectedMorning) : null),
    [state, selectedMorning],
  );

  useEffect(() => {
    setViewSnapshot('/', resolution?.snapshot ?? null);
  }, [resolution, setViewSnapshot]);

  const factsContext = useMemo<FactsContext | null>(() => {
    if (state.status !== 'ready' || resolution?.snapshot == null) return null;
    const whatIfCode = whatIfBrokerCode(scenario);
    return {
      ticker,
      sessionDate: resolution.snapshot,
      cutoffAt: sessionAvailableAt(resolution.snapshot),
      periodStart: state.data.defaultWindow.start,
      periodEnd: state.data.defaultWindow.end,
      scenario,
      ...(whatIfCode !== null ? { unknownBrokerCodes: [whatIfCode] as const } : {}),
      locale,
      dataVersion: state.data.versions.data,
      taxonomyVersion: state.data.versions.taxonomy,
      claimVersion: state.data.versions.claims,
    };
  }, [state, resolution, ticker, scenario, locale]);

  const stockView = useMemo(() => {
    if (factsContext === null || state.status !== 'ready') return null;
    return buildStockView(factsContext, state.data);
  }, [factsContext, state]);
  const changed = stockView?.changed ?? null;

  // One stack, topmost layer mounted: opening evidence from the preview swaps
  // the preview out instead of stacking two focus traps, and closing the drawer
  // brings the preview back with focus on its own close control.
  const [layers, setLayers] = useState<BriefLayer[]>([]);
  const top = layers.length > 0 ? (layers[layers.length - 1] ?? null) : null;
  const previewLayer = top?.kind === 'preview' ? top : null;
  const evidenceLayer = top?.kind === 'evidence' ? top : null;

  useEffect(() => {
    setLayers([]);
  }, [selectedMorning, scenario]);

  const evidenceFactId = evidenceLayer?.factId ?? null;
  const evidenceView: EvidenceView | null = useMemo(
    () =>
      evidenceFactId !== null && factsContext !== null && state.status === 'ready'
        ? buildEvidenceView(evidenceFactId, factsContext, state.data, locale)
        : null,
    [evidenceFactId, factsContext, state, locale],
  );

  const popLayer = () => setLayers((prev) => prev.slice(0, -1));
  const openEvidence = (factId: string, trigger: HTMLButtonElement, fallback: HTMLElement | null = null) =>
    setLayers((prev) => [...prev, { kind: 'evidence', factId, trigger, fallback }]);
  const openPreview = (trigger: HTMLButtonElement) =>
    setLayers((prev) => [...prev, { kind: 'preview', trigger }]);

  const openStock = () => {
    if (resolution?.snapshot == null) return;
    selectSession(resolution.snapshot);
    navigate(`/stock/${ticker}`);
  };

  const owned = portfolio.filter((entry) => entry.list === 'owned');
  const watchlist = portfolio.filter((entry) => entry.list === 'watchlist');

  if (state.status === 'error') {
    return (
      <section aria-labelledby="brief-title">
        <h1 id="brief-title" className="text-2xl font-semibold tracking-tight">
          {t('brief.heading')}
        </h1>
        <div className="mt-6">
          <StateBlock title={t('states.error')} body={state.message} />
        </div>
      </section>
    );
  }

  if (state.status === 'loading' || resolution === null) {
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
            <h1 id="brief-title" className="mt-1 text-2xl font-semibold tracking-tight lg:text-[2rem] lg:leading-tight">
              {t('brief.heading')}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{t('brief.subheading')}</p>
            <p className="mt-2 text-xs text-mutedSoft">
              {resolution.snapshot !== null
                ? `${t('scrubber.replayRule', { date: formatSessionDate(resolution.snapshot, locale) })} · ${formatSessionDate(selectedMorning ?? '', locale)}`
                : t('brief.noSnapshot')}
            </p>
          </div>
          <div className="w-full max-w-[15rem]">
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

      <BriefSection
        id="brief-owned"
        heading={t('brief.yourPortfolio')}
        entries={owned}
        emptyText={t('brief.emptyPortfolio')}
        datasetTicker={ticker}
        analysisDate={resolution.snapshot}
        view={stockView}
        context={factsContext}
        data={state.status === 'ready' ? state.data : null}
        onOpenEvidence={openEvidence}
      />

      <BriefSection
        id="brief-watchlist"
        heading={t('brief.watchlist')}
        entries={watchlist}
        emptyText={t('brief.emptyWatchlist')}
        datasetTicker={ticker}
        analysisDate={resolution.snapshot}
        view={stockView}
        context={factsContext}
        data={state.status === 'ready' ? state.data : null}
        onOpenEvidence={openEvidence}
      />

      <section aria-labelledby="brief-secondary" className="card card-pad">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="brief-secondary" className="text-base font-semibold tracking-tight">
              {t('brief.secondary')}
            </h2>
            <p className="note mt-1">{t('brief.secondaryHint')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={(event) => openPreview(event.currentTarget)}
              disabled={resolution.snapshot === null || stockView === null}
              className="btn btn-quiet"
            >
              <Icon name="mail" className="h-3.5 w-3.5" />
              {t('preview.button')}
            </button>
            <button
              type="button"
              onClick={openStock}
              disabled={resolution.snapshot === null}
              className="btn btn-primary"
            >
              {t('brief.open')} {ticker}
            </button>
          </div>
        </div>
        <div className="mt-4">
          <ExploreLauncher variant="compact" />
        </div>
      </section>

      {stockView ? (
        <ReplayRadar approved={stockView.approved} variant="brief" onOpenEvidence={openEvidence} />
      ) : null}

      {previewLayer && stockView && resolution.snapshot !== null && selectedMorning !== null ? (
        <BriefingPreview
          ticker={ticker}
          morning={selectedMorning}
          snapshot={resolution.snapshot}
          marketClosed={resolution.marketClosedToday}
          gaps={resolution.gaps}
          changed={changed}
          approved={stockView.approved}
          trigger={previewLayer.trigger}
          onClose={popLayer}
          onOpenEvidence={(factId, trigger) => openEvidence(factId, trigger, previewLayer.trigger)}
        />
      ) : null}

      {evidenceLayer && evidenceView ? (
        <EvidenceDrawer
          view={evidenceView}
          cutoffAt={factsContext !== null ? factsContext.cutoffAt : ''}
          trigger={evidenceLayer.trigger}
          fallbackTrigger={evidenceLayer.fallback}
          onClose={popLayer}
          onAssumeBroker={(code) => setScenario(`${WHAT_IF_PREFIX}${code}`)}
        />
      ) : null}
    </section>
  );
}

function BriefSection({
  id,
  heading,
  entries,
  emptyText,
  datasetTicker,
  analysisDate,
  view,
  context,
  data,
  onOpenEvidence,
}: {
  id: string;
  heading: string;
  entries: PortfolioEntry[];
  emptyText: string;
  datasetTicker: string;
  analysisDate: string | null;
  view: StockView | null;
  context: FactsContext | null;
  data: FactsData | null;
  onOpenEvidence: (factId: string, trigger: HTMLButtonElement, fallback?: HTMLElement | null) => void;
}) {
  const { t } = useTranslation();

  return (
    <section aria-labelledby={id}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
        <h2 id={id} className="text-lg font-semibold tracking-tight lg:text-xl">
          {heading}
        </h2>
        <span className="chip chip-line tabular-nums">
          {t('portfolio.entriesCount', { count: String(entries.length) })}
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="mt-2 rounded-xl border border-dashed border-line bg-surfaceAlt p-4">
          <p className="text-sm text-muted">{emptyText}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/portfolio" className="btn btn-primary">
              <Icon name="plus" className="h-3.5 w-3.5" />
              {t('brief.addStock')}
            </Link>
            <Link to="/stocks" className="btn btn-quiet">
              {t('nav.stocks')}
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-2 space-y-4">
          {entries.map((entry) => {
            const instrument = findInstrument(entry.ticker);
            if (instrument === null) {
              return <ProviderEntryCard key={entry.ticker} entry={entry} />;
            }
            const hasDataset = instrument.hasBrokerDataset && instrument.ticker === datasetTicker;
            return (
              <InstrumentCard
                key={entry.ticker}
                instrument={instrument}
                entry={entry}
                analysisDate={hasDataset ? analysisDate : null}
                view={hasDataset ? view : null}
                context={hasDataset ? context : null}
                data={hasDataset ? data : null}
                onOpenEvidence={onOpenEvidence}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
