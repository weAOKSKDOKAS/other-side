import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EvidenceButton } from '../components/EvidenceButton';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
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

export function BriefScreen() {
  const { t, locale } = useTranslation();
  const navigate = useNavigate();
  const ticker = useContextStore((state) => state.ticker);
  const scenario = useContextStore((state) => state.scenario);
  const briefDate = useContextStore((state) => state.briefDate);
  const setBriefDate = useContextStore((state) => state.setBriefDate);
  const selectSession = useContextStore((state) => state.selectSession);
  const setScenario = useContextStore((state) => state.setScenario);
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

  const changed = useMemo(() => {
    if (factsContext === null || state.status !== 'ready') return null;
    return buildStockView(factsContext, state.data).changed;
  }, [factsContext, state]);

  const [evidenceRequest, setEvidenceRequest] = useState<{
    factId: string;
    trigger: HTMLButtonElement | null;
  } | null>(null);

  useEffect(() => {
    setEvidenceRequest(null);
  }, [selectedMorning, scenario]);

  const evidenceView: EvidenceView | null = useMemo(
    () =>
      evidenceRequest !== null && factsContext !== null && state.status === 'ready'
        ? buildEvidenceView(evidenceRequest.factId, factsContext, state.data, locale)
        : null,
    [evidenceRequest, factsContext, state, locale],
  );

  const openStock = () => {
    if (resolution?.snapshot == null) return;
    selectSession(resolution.snapshot);
    navigate(`/stock/${ticker}`);
  };

  if (state.status === 'error') {
    return (
      <section aria-labelledby="brief-title">
        <h1 id="brief-title" className="text-xl font-semibold">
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
        <h1 id="brief-title" className="text-xl font-semibold">
          {t('brief.title')}
        </h1>
        <div className="mt-6">
          <StateBlock title={t('states.loading')} />
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="brief-title">
      <h1 id="brief-title" className="text-xl font-semibold">
        {t('brief.title')}
      </h1>

      <div className="mt-4">
        <label htmlFor="brief-date" className="text-xs font-semibold uppercase tracking-wide text-muted">
          {t('brief.dateLabel')}
        </label>
        <select
          id="brief-date"
          value={selectedMorning ?? ''}
          onChange={(event) => setBriefDate(event.target.value)}
          className="mt-1 block w-full max-w-xs rounded-lg border border-white/15 bg-surface px-3 py-2 text-sm text-ink"
        >
          {mornings.map((morning) => (
            <option key={morning} value={morning}>
              {formatSessionDate(morning, locale)}
            </option>
          ))}
        </select>
      </div>

      {resolution.marketClosedToday ? (
        <p className="mt-4 rounded-lg border border-white/15 bg-surface px-3 py-2 text-sm text-muted">
          {t('brief.marketClosed')}
        </p>
      ) : null}

      {resolution.gaps.length > 0 && resolution.snapshot !== null ? (
        <p className="mt-4 rounded-lg border border-dashed border-slate-500/60 px-3 py-2 text-xs leading-relaxed text-muted">
          {t('brief.gapNote', {
            gap: resolution.gaps.map((gap) => formatSessionDate(gap, locale)).join(', '),
            snapshot: formatSessionDate(resolution.snapshot, locale),
          })}
        </p>
      ) : null}

      <div className="mt-6 grid items-start gap-4 md:grid-cols-3">
        <article aria-label={ticker} className="rounded-xl bg-surface p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">
              {ticker} · {t('stock.companyName')}
            </h2>
            <button
              type="button"
              onClick={openStock}
              disabled={resolution.snapshot === null}
              className="rounded-lg bg-brand px-3 py-1 text-xs font-semibold text-navy transition-opacity disabled:opacity-40"
            >
              {t('brief.open')}
            </button>
          </div>
          {resolution.snapshot === null ? (
            <p className="mt-2 text-sm text-muted">{t('brief.noSnapshot')}</p>
          ) : (
            <ChangedSummary strip={changed} onOpenEvidence={(factId, trigger) => setEvidenceRequest({ factId, trigger })} />
          )}
        </article>

        {[1, 2].map((slot) => (
          <article key={slot} aria-label={t('brief.slotLabel', { number: String(slot + 1) })} className="rounded-xl bg-surface p-4">
            <h2 className="text-sm font-semibold text-muted">{t('brief.slotLabel', { number: String(slot + 1) })}</h2>
            <p className="mt-2 text-sm text-muted">{t('brief.slotAwaiting')}</p>
          </article>
        ))}
      </div>

      {evidenceView && evidenceRequest ? (
        <EvidenceDrawer
          view={evidenceView}
          cutoffAt={factsContext !== null ? factsContext.cutoffAt : ''}
          trigger={evidenceRequest.trigger}
          onClose={() => setEvidenceRequest(null)}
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
    return <p className="mt-2 text-sm text-muted">{t('changed.noPrevious')}</p>;
  }

  return (
    <div className="mt-2">
      <p className="text-xs text-muted">
        {t('changed.range', {
          from: formatSessionDate(strip.fromDate, locale),
          to: formatSessionDate(strip.toDate, locale),
        })}
      </p>
      <ul className="mt-2 space-y-1">
        {strip.moves.map((move) => (
          <li key={move.group} className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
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
    </div>
  );
}

function GroupLabel({ group }: { group: BrokerGroup }) {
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
        : 'stock.groupOther';
  return <span className="text-ink">{t(key)}</span>;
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
