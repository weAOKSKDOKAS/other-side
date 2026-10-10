import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DataModeChip } from '../components/DataModeChip';
import { Icon } from '../components/Icon';
import { ProviderPanel } from '../components/ProviderPanel';
import { StateBlock } from '../components/StateBlock';
import { INSTRUMENTS, instrumentExchange, instrumentNameText, type Instrument } from '../data/instruments';
import { usePublicData } from '../data/publicData';
import { formatSessionDate, useTranslation } from '../i18n';
import { useContextStore } from '../store/contextStore';

type FilterId = 'verified' | 'sample' | 'broker' | 'actions' | 'financials' | 'liquidity';

interface InstrumentCoverage {
  captured: number;
  expected: number;
  events: number;
  through: string | null;
}

// Everything the feed can say about an instrument comes from the reviewed
// dataset or from the registry. A field nobody has is reported unavailable
// rather than scored as a failure.
export function StocksScreen() {
  const { t, locale } = useTranslation();
  const dataState = usePublicData('SINI');
  const portfolio = useContextStore((store) => store.portfolio);
  const addHolding = useContextStore((store) => store.addHolding);

  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<readonly FilterId[]>([]);

  const coverage: InstrumentCoverage | null = useMemo(() => {
    if (dataState.status !== 'ready') return null;
    const { start, end } = dataState.data.defaultWindow;
    // Counted inside the reviewed window only: the manifest also carries the
    // quarantined 13 Aug session and dates after the window, and folding those
    // in would state coverage the dataset never claimed.
    const inWindow = dataState.data.sessions.filter((session) => session.date >= start && session.date <= end);
    const expected = inWindow.filter(
      (session) => session.status === 'captured' || session.status === 'missing' || session.status === 'excluded',
    ).length;
    const captured = inWindow.filter((session) => session.status === 'captured').length;
    return {
      captured,
      expected,
      events: dataState.data.events.length,
      through: end,
    };
  }, [dataState]);

  const tracked = new Set(portfolio.map((entry) => entry.ticker));
  const normalizedQuery = query.trim().toLowerCase();

  const results = useMemo(() => {
    return INSTRUMENTS.filter((instrument) => {
      if (
        normalizedQuery !== '' &&
        !instrument.ticker.toLowerCase().includes(normalizedQuery) &&
        !instrumentNameText(instrument.name, locale).toLowerCase().includes(normalizedQuery)
      ) {
        return false;
      }
      for (const filter of filters) {
        if (!matchesFilter(instrument, filter, coverage)) return false;
      }
      return true;
    });
  }, [normalizedQuery, locale, filters, coverage]);

  const toggleFilter = (id: FilterId) =>
    setFilters((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]));

  const filterSpecs: { id: FilterId; label: string; unavailableForAll: boolean }[] = [
    { id: 'verified', label: t('stocks.filterVerified'), unavailableForAll: false },
    { id: 'sample', label: t('stocks.filterSample'), unavailableForAll: false },
    { id: 'broker', label: t('stocks.filterBrokerActivity'), unavailableForAll: false },
    { id: 'actions', label: t('stocks.filterCorporateActions'), unavailableForAll: false },
    { id: 'financials', label: t('stocks.filterFinancials'), unavailableForAll: true },
    { id: 'liquidity', label: t('stocks.filterLiquidity'), unavailableForAll: true },
  ];

  return (
    <section aria-labelledby="stocks-title" className="space-y-4">
      <header id="stocks-header" className="card card-pad">
        <h1 id="stocks-title" className="text-2xl font-semibold tracking-tight lg:text-[2rem] lg:leading-tight">
          {t('stocks.title')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{t('stocks.intro')}</p>
        <p className="note mt-2">{t('stocks.scopeNote', { count: String(INSTRUMENTS.length) })}</p>
        <p className="note mt-1.5">{t('stocks.noScores')}</p>

        <div className="mt-5 border-t border-line pt-4">
          <label htmlFor="stocks-search" className="eyebrow">
            {t('stocks.search')}
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-mutedSoft">
              <Icon name="search" />
            </span>
            <input
              id="stocks-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="field min-w-0 flex-1"
              autoComplete="off"
            />
          </div>
        </div>

        <fieldset className="mt-4 border-t border-line pt-4">
          <legend className="eyebrow">{t('stocks.filters')}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {filterSpecs.map((spec) => {
              const active = filters.includes(spec.id);
              return (
                <button
                  key={spec.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleFilter(spec.id)}
                  title={spec.unavailableForAll ? t('stocks.matchFieldUnavailable', { field: spec.label }) : undefined}
                  className={active ? 'chip chip-brand' : 'chip chip-line'}
                >
                  <span aria-hidden="true">{active ? '✓' : '○'}</span>
                  {spec.label}
                </button>
              );
            })}
          </div>
          <p className="note mt-2">
            {t('stocks.matchFieldUnavailable', { field: `${t('stocks.filterFinancials')} · ${t('stocks.filterLiquidity')}` })}
          </p>
        </fieldset>
      </header>

      {dataState.status === 'error' ? <StateBlock title={t('states.error')} body={dataState.message} /> : null}
      {dataState.status === 'loading' ? <StateBlock title={t('states.loading')} /> : null}

      {results.length === 0 ? (
        <div className="card card-pad">
          <p className="text-sm text-muted">{t('stocks.noResults')}</p>
        </div>
      ) : (
        <ul className="space-y-4">
          {results.map((instrument) => (
            <li key={instrument.ticker}>
              <StockRow
                instrument={instrument}
                // Only the verified instrument owns the loaded dataset in this
                // screen. Sample fixtures describe their own synthetic rows and
                // must never display coverage counted from SINI's capture.
                coverage={instrument.dataMode === 'verified' ? coverage : null}
                tracked={tracked.has(instrument.ticker)}
                matchedBySearch={normalizedQuery !== ''}
                onAdd={() => addHolding(instrument.ticker, 'watchlist')}
              />
            </li>
          ))}
        </ul>
      )}

      <ProviderPanel defaultSymbol={INSTRUMENTS[0]?.providerSymbol ?? ''} />
    </section>
  );
}

function matchesFilter(instrument: Instrument, filter: FilterId, coverage: InstrumentCoverage | null): boolean {
  switch (filter) {
    case 'verified':
      return instrument.dataMode === 'verified';
    case 'sample':
      return instrument.dataMode === 'sample';
    case 'broker':
    case 'actions':
      // Outside the verified dataset the coverage counts are SINI's, so the
      // honest signal is simply whether the instrument ships its own dataset.
      return coverage !== null ? (filter === 'broker' ? coverage.captured > 0 : coverage.events > 0) : instrument.hasBrokerDataset;
    case 'financials':
    case 'liquidity':
      // No reviewed financial or liquidity input exists in this prototype, so the
      // honest answer for every instrument is unavailable, never a silent pass.
      return false;
  }
}

function StockRow({
  instrument,
  coverage,
  tracked,
  matchedBySearch,
  onAdd,
}: {
  instrument: Instrument;
  coverage: InstrumentCoverage | null;
  tracked: boolean;
  matchedBySearch: boolean;
  onAdd: () => void;
}) {
  const { t, locale } = useTranslation();
  const sampleWithDataset = instrument.dataMode === 'sample' && instrument.hasBrokerDataset;

  const fields: { label: string; available: boolean; detail: string }[] = [
    {
      label: t('stocks.filterBrokerActivity'),
      available: coverage !== null || sampleWithDataset,
      detail:
        coverage !== null
          ? t('stocks.matchBroker', { count: String(coverage.captured) })
          : sampleWithDataset
            ? t('stocks.matchSampleFixture')
            : t('stocks.fieldUnavailable'),
    },
    {
      label: t('stocks.filterCorporateActions'),
      available: coverage !== null ? coverage.events > 0 : sampleWithDataset,
      detail:
        coverage !== null && coverage.events > 0
          ? t('stocks.matchEvents', { count: String(coverage.events) })
          : sampleWithDataset
            ? t('stocks.matchSampleEvents')
            : t('stocks.fieldUnavailable'),
    },
    { label: t('stocks.filterFinancials'), available: false, detail: t('stocks.fieldUnavailable') },
    { label: t('stocks.filterLiquidity'), available: false, detail: t('stocks.fieldUnavailable') },
  ];

  const reasons: string[] = [];
  if (matchedBySearch) reasons.push(t('stocks.matchSearch'));
  if (coverage !== null) reasons.push(t('stocks.matchBroker', { count: String(coverage.captured) }));
  if (coverage !== null && coverage.events > 0) reasons.push(t('stocks.matchEvents', { count: String(coverage.events) }));
  if (sampleWithDataset) reasons.push(t('stocks.matchSampleFixture'));
  else if (instrument.dataMode === 'sample') reasons.push(t('stocks.matchSample'));

  return (
    <article aria-label={instrument.ticker} className="card card-pad">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight tabular-nums">{instrument.ticker}</h2>
            <DataModeChip mode={instrument.dataMode} />
          </div>
          <p className="mt-1 text-sm text-muted">{instrumentNameText(instrument.name, locale)}</p>
          <p className="mt-0.5 text-xs text-mutedSoft">{instrumentExchange(instrument, locale)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {instrument.hasBrokerDataset ? (
            <Link to={`/stock/${instrument.ticker}`} className="btn btn-quiet px-3 py-1.5 text-xs">
              {t('card.openFull')}
            </Link>
          ) : null}
          {tracked ? (
            <span className="chip chip-line">
              <Icon name="check" className="h-3.5 w-3.5" />
              {t('portfolio.added')}
            </span>
          ) : (
            <button type="button" className="btn btn-primary px-3 py-1.5 text-xs" onClick={onAdd}>
              <Icon name="plus" className="h-3.5 w-3.5" />
              {t('portfolio.add')}
            </button>
          )}
        </div>
      </div>

      {coverage !== null ? (
        <div className="mt-4 card-inset p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="eyebrow">{t('stocks.coverage')}</span>
            <span className="text-xs tabular-nums text-muted">
              {t('stocks.coverageValue', { captured: String(coverage.captured), expected: String(coverage.expected) })}
            </span>
          </div>
          <div
            role="img"
            aria-label={t('stocks.coverageValue', { captured: String(coverage.captured), expected: String(coverage.expected) })}
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-line"
          >
            <div
              className="h-full rounded-full bg-buy"
              style={{ width: `${coverage.expected === 0 ? 0 : Math.round((coverage.captured / coverage.expected) * 100)}%` }}
            />
          </div>
          <p className="note mt-2">
            {t('dataMode.verifiedNote', { date: formatSessionDate(coverage.through ?? instrument.verifiedThrough ?? '', locale) })}
          </p>
        </div>
      ) : (
        <p className="mt-4 rounded-lg border border-dashed border-unknown/50 px-3 py-2 text-xs leading-relaxed text-muted">
          {sampleWithDataset ? t('dataMode.sampleDatasetNote') : t('dataMode.sampleNote')}
        </p>
      )}

      <dl className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {fields.map((field) => (
          <div key={field.label} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line pb-1.5">
            <dt className="text-xs text-muted">{field.label}</dt>
            <dd className="text-xs">
              <span className={field.available ? 'font-semibold text-buy' : 'font-medium text-mutedSoft'}>
                {field.available ? t('stocks.fieldAvailable') : t('stocks.fieldUnavailable')}
              </span>
              <span className="ml-2 text-mutedSoft">{field.detail}</span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 border-t border-line pt-3">
        <p className="eyebrow">{t('stocks.whyMatch')}</p>
        {reasons.length === 0 ? (
          <p className="mt-1.5 text-sm text-muted">{t('stocks.noResults')}</p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {reasons.map((reason) => (
              <li key={reason} className="flex items-start gap-2 text-sm text-muted">
                <span aria-hidden="true" className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-lineStrong" />
                {reason}
              </li>
            ))}
          </ul>
        )}
        <p className="note mt-3">
          {t('stocks.source')}:{' '}
          {instrument.dataMode === 'sample' ? t('stocks.sourceSample') : t('stocks.sourceVerified')}
          {' · '}
          {t('stocks.analysisDate')}:{' '}
          {coverage?.through !== null && coverage?.through !== undefined
            ? formatSessionDate(coverage.through, locale)
            : sampleWithDataset && instrument.verifiedThrough !== null
              ? formatSessionDate(instrument.verifiedThrough, locale)
              : t('stocks.fieldUnavailable')}
        </p>
      </div>
    </article>
  );
}
