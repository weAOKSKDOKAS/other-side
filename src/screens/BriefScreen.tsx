import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EvidenceButton } from '../components/EvidenceButton';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { ExploreLauncher } from '../components/ExploreLauncher';
import { Icon } from '../components/Icon';
import { BriefingPreview } from '../components/BriefingPreview';
import { ReplayRadar } from '../components/ReplayRadar';
import { StateBlock } from '../components/StateBlock';
import { usePublicData } from '../data/publicData';
import { briefMorningDates, resolveBrief } from '../engine/brief';
import type { BrokerGroup } from '../data/schemas';
import { buildEvidenceView, type EvidenceView } from '../engine/evidence';
import type { FactsContext } from '../engine/facts';
import { sessionAvailableAt } from '../engine/predicates';
import { buildStockView, type ChangedStripView } from '../engine/stockView';
import { WHAT_IF_PREFIX, whatIfBrokerCode } from '../engine/whatIf';
import { formatSessionDate, useTranslation } from '../i18n';
import { useContextStore } from '../store/contextStore';

const NUM_CELL = 'inline-block w-16 shrink-0 text-right tabular-nums';

type BriefLayer =
  | { kind: 'preview'; trigger: HTMLButtonElement | null }
  | { kind: 'evidence'; factId: string; trigger: HTMLButtonElement | null; fallback: HTMLElement | null };

export function BriefScreen() {
  const { t, locale } = useTranslation();
  const navigate = useNavigate();
  const ticker = useContextStore((state) => state.ticker);
  const scenario = useContextStore((state) => state.scenario);
  const briefDate = useContextStore((state) => state.briefDate);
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

  if (state.status === 'error') {
    return (
      <section aria-labelledby="brief-title">
        <h1 id="brief-title" className="text-2xl font-semibold tracking-tight">
          {t('brief.title')}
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
          {t('brief.title')}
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
              {formatSessionDate(selectedMorning ?? '', locale)}
            </h1>
            <p className="mt-2 text-sm text-muted">
              {resolution.snapshot !== null
                ? t('scrubber.replayRule', { date: formatSessionDate(resolution.snapshot, locale) })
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

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <span className="eyebrow mr-1">{t('brief.nextActions')}</span>
          <button
            type="button"
            onClick={openStock}
            disabled={resolution.snapshot === null}
            className="btn btn-primary"
          >
            {t('brief.open')} {ticker}
          </button>
          <button
            type="button"
            onClick={(event) => openPreview(event.currentTarget)}
            disabled={resolution.snapshot === null || stockView === null}
            className="btn btn-quiet"
          >
            <Icon name="mail" className="h-3.5 w-3.5" />
            {t('preview.button')}
          </button>
          <Link to="/method" className="btn btn-quiet">
            {t('nav.method')}
          </Link>
        </div>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <article aria-label={ticker} className="card card-pad lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight">
              {ticker} · {t('stock.companyName')}
            </h2>
            <span className="chip chip-buy">
              <span aria-hidden="true">✓</span>
              {t('brief.verifiedCase')}
            </span>
          </div>
          {resolution.snapshot === null ? (
            <p className="mt-3 text-sm text-muted">{t('brief.noSnapshot')}</p>
          ) : (
            <ChangedSummary strip={changed} onOpenEvidence={openEvidence} />
          )}
        </article>

        <div className="space-y-4">
          {[1, 2].map((slot) => (
            <article
              key={slot}
              aria-label={t('brief.slotLabel', { number: String(slot + 1) })}
              className="rounded-xl border border-dashed border-line bg-surfaceAlt p-4"
            >
              <h2 className="text-sm font-semibold text-muted">
                {t('brief.slotLabel', { number: String(slot + 1) })}
              </h2>
              <p className="mt-2 text-sm text-mutedSoft">{t('brief.slotAwaiting')}</p>
            </article>
          ))}
        </div>
      </div>

      <ExploreLauncher />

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

function ChangedSummary({
  strip,
  onOpenEvidence,
}: {
  strip: ChangedStripView | null;
  onOpenEvidence: (factId: string, trigger: HTMLButtonElement) => void;
}) {
  const { t, locale } = useTranslation();

  if (strip === null) {
    return <p className="mt-3 text-sm text-muted">{t('changed.noPrevious')}</p>;
  }

  return (
    <div className="mt-3">
      <p className="text-xs text-muted">
        {t('changed.range', {
          from: formatSessionDate(strip.fromDate, locale),
          to: formatSessionDate(strip.toDate, locale),
        })}
      </p>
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
    </div>
  );
}

function GroupLabel({ group }: { group: BrokerGroup }) {
  const { t } = useTranslation();
  if (group === 'unknown') {
    return <span className="chip chip-unknown">{t('stock.groupUnknown')}</span>;
  }
  const key =
    group === 'app_facing'
      ? 'stock.groupApp'
      : group === 'institution_facing'
        ? 'stock.groupInstitution'
        : 'stock.groupOther';
  return <span className="font-medium text-ink">{t(key)}</span>;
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
