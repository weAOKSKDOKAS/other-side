// Current-holdings portfolio valuation over daily price closes.
//
// The model is deliberately narrow and says so on screen: today's owned
// quantities are held fixed across the window, so V(t) = sum(q_i x close_i(t))
// with no trades, cash, dividends, fees or rights subscriptions. Real provider
// bars and fictional sample fixtures are never summed together: a portfolio
// whose holdings draw on both sources is refused with an explanation instead.
//
// Watchlist entries never enter valuation. Missing closes stay unknown, never
// zero: a date without every close is not a common close.

import type { PricesDocument } from '../data/schemas';
import type { ProviderPriceHistory } from '../data/providerClient';

export type PriceBasis = 'provider-daily-unadjusted' | 'sample-fixture-daily';

export interface PriceBar {
  date: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number | null;
  volume: number | null;
}

// One symbol's daily closes plus provenance. `dataVersion` is the identity the
// context key uses, so a stale valuation can never attach to new prices.
export interface PriceSeries {
  symbol: string;
  currency: string | null;
  exchangeTimezone: string | null;
  exchangeName: string | null;
  source: string;
  fetchedAt: string;
  priceBasis: PriceBasis;
  dataVersion: string;
  bars: PriceBar[];
}

export function providerSeries(history: ProviderPriceHistory): PriceSeries {
  const end = history.bars[history.bars.length - 1]?.date ?? 'none';
  return {
    symbol: history.symbol,
    currency: history.currency,
    exchangeTimezone: history.exchangeTimezone,
    exchangeName: history.exchangeName,
    source: history.source,
    fetchedAt: history.fetchedAt,
    priceBasis: 'provider-daily-unadjusted',
    dataVersion: `provider-history-v1:${end}:${history.bars.length}`,
    bars: history.bars,
  };
}

export function sampleSeries(document: PricesDocument): PriceSeries {
  return {
    symbol: document.symbol,
    currency: document.currency,
    exchangeTimezone: document.exchangeTimezone,
    exchangeName: document.exchangeName,
    source: document.source,
    fetchedAt: `${document.version}`,
    priceBasis: 'sample-fixture-daily',
    dataVersion: document.version,
    bars: document.bars,
  };
}

export interface PortfolioHoldingInput {
  symbol: string;
  quantityShares: number | null;
}

export interface PortfolioAnalyticsInput {
  // Owned entries only; the caller filters watchlist out before calling.
  holdings: readonly PortfolioHoldingInput[];
  seriesBySymbol: ReadonlyMap<string, PriceSeries>;
  benchmark: { symbol: string; series: PriceSeries } | null;
  sessions: number;
}

export interface PortfolioHoldingResult {
  symbol: string;
  quantityShares: number;
  startClose: number;
  endClose: number;
  startValue: number;
  endValue: number;
  weightFraction: number;
  contributionFraction: number;
  priceChangeIdr: number;
}

export interface PortfolioAnalytics {
  currency: string;
  basis: 'real' | 'sample';
  sessions: number;
  startDate: string;
  endDate: string;
  commonCloses: number;
  startValue: number;
  endValue: number;
  returnFraction: number;
  benchmark: { symbol: string; startClose: number; endClose: number; returnFraction: number } | null;
  holdings: PortfolioHoldingResult[];
  dataVersion: string;
  valueSeries: { date: string; value: number }[];
}

export type PortfolioUnavailableCode =
  | 'no-owned'
  | 'missing-quantity'
  | 'missing-prices'
  | 'currency-mismatch'
  | 'mixed-sources'
  | 'insufficient-common-closes'
  | 'zero-denominator';

export interface PortfolioUnavailable {
  code: PortfolioUnavailableCode;
  // Symbols or counts the honest explanation names; never silently dropped.
  symbols: string[];
  detail: string;
  // Present on insufficient-common-closes so the localized explanation can
  // state how many closes were actually found.
  found?: number;
}

export type PortfolioAnalyticsResult =
  | { kind: 'ok'; analytics: PortfolioAnalytics }
  | { kind: 'unavailable'; reason: PortfolioUnavailable };

const SUPPORTED_CURRENCY = 'IDR';

export function buildPortfolioAnalytics(input: PortfolioAnalyticsInput): PortfolioAnalyticsResult {
  if (input.holdings.length === 0) {
    return { kind: 'unavailable', reason: { code: 'no-owned', symbols: [], detail: 'no owned holdings' } };
  }

  const missingQuantity = input.holdings.filter((holding) => holding.quantityShares === null).map((h) => h.symbol);
  if (missingQuantity.length > 0) {
    return {
      kind: 'unavailable',
      reason: { code: 'missing-quantity', symbols: missingQuantity, detail: 'share quantity unknown' },
    };
  }

  const missingPrices = input.holdings.filter((holding) => !input.seriesBySymbol.has(holding.symbol)).map((h) => h.symbol);
  if (missingPrices.length > 0) {
    return {
      kind: 'unavailable',
      reason: { code: 'missing-prices', symbols: missingPrices, detail: 'price history not loaded' },
    };
  }

  const seriesList = input.holdings.map((holding) => input.seriesBySymbol.get(holding.symbol) as PriceSeries);

  const badCurrency = seriesList
    .filter((series) => series.currency !== SUPPORTED_CURRENCY)
    .map((series) => `${series.symbol}:${series.currency ?? 'unknown'}`);
  if (badCurrency.length > 0) {
    return {
      kind: 'unavailable',
      reason: {
        code: 'currency-mismatch',
        symbols: badCurrency,
        detail: 'only complete IDR portfolios are summed; no FX source exists',
      },
    };
  }

  const bases = new Set(seriesList.map((series) => series.priceBasis));
  const basis: 'real' | 'sample' = bases.has('provider-daily-unadjusted') ? 'real' : 'sample';
  if (bases.size > 1 || (input.benchmark !== null && input.benchmark.series.priceBasis !== seriesList[0]!.priceBasis)) {
    const mixed = seriesList.map((series) => `${series.symbol}:${series.priceBasis}`);
    if (input.benchmark !== null) mixed.push(`${input.benchmark.symbol}:${input.benchmark.series.priceBasis}`);
    return {
      kind: 'unavailable',
      reason: {
        code: 'mixed-sources',
        symbols: mixed,
        detail: 'real provider prices and fictional sample prices are never summed together',
      },
    };
  }

  // Common closes: dates where every owned holding has a close. The benchmark,
  // when present and of the same basis, shares the baseline by intersection.
  const closesBySymbol = seriesList.map((series) => {
    const closes = new Map<string, number>();
    for (const bar of series.bars) {
      if (bar.close !== null) closes.set(bar.date, bar.close);
    }
    return closes;
  });
  let commonDates = [...closesBySymbol[0]!.keys()].filter((date) =>
    closesBySymbol.every((closes) => closes.has(date)),
  );
  const benchmarkCloses = new Map<string, number>();
  if (input.benchmark !== null) {
    for (const bar of input.benchmark.series.bars) {
      if (bar.close !== null) benchmarkCloses.set(bar.date, bar.close);
    }
    commonDates = commonDates.filter((date) => benchmarkCloses.has(date));
  }
  commonDates.sort((a, b) => a.localeCompare(b));

  if (commonDates.length < input.sessions + 1) {
    return {
      kind: 'unavailable',
      reason: {
        code: 'insufficient-common-closes',
        symbols: [],
        detail: `${input.sessions}-session change needs ${input.sessions + 1} completed common closes, found ${commonDates.length}`,
        found: commonDates.length,
      },
    };
  }

  // The N-session change uses the last N+1 common closes; the full series
  // powers the value chart over the same shared baseline.
  const window = commonDates.slice(commonDates.length - (input.sessions + 1));
  const startDate = window[0]!;
  const endDate = window[window.length - 1]!;

  const holdings: PortfolioHoldingResult[] = input.holdings.map((holding, index) => {
    const quantity = holding.quantityShares as number;
    const closes = closesBySymbol[index]!;
    const startClose = closes.get(startDate)!;
    const endClose = closes.get(endDate)!;
    return {
      symbol: holding.symbol,
      quantityShares: quantity,
      startClose,
      endClose,
      startValue: quantity * startClose,
      endValue: quantity * endClose,
      weightFraction: 0,
      contributionFraction: 0,
      priceChangeIdr: quantity * (endClose - startClose),
    };
  });

  const startValue = holdings.reduce((sum, holding) => sum + holding.startValue, 0);
  const endValue = holdings.reduce((sum, holding) => sum + holding.endValue, 0);
  if (!Number.isFinite(startValue) || !Number.isFinite(endValue) || startValue <= 0 || endValue <= 0) {
    return {
      kind: 'unavailable',
      reason: { code: 'zero-denominator', symbols: [], detail: 'modelled value is zero or not finite' },
    };
  }

  for (const holding of holdings) {
    holding.weightFraction = holding.endValue / endValue;
    holding.contributionFraction = holding.priceChangeIdr / startValue;
  }

  const benchmark =
    input.benchmark !== null && benchmarkCloses.size > 0
      ? {
          symbol: input.benchmark.symbol,
          startClose: benchmarkCloses.get(startDate)!,
          endClose: benchmarkCloses.get(endDate)!,
          returnFraction: benchmarkCloses.get(endDate)! / benchmarkCloses.get(startDate)! - 1,
        }
      : null;

  const valueSeries = commonDates.map((date) => ({
    date,
    value: holdings.reduce((sum, holding, index) => sum + holding.quantityShares * (closesBySymbol[index]!.get(date) ?? 0), 0),
  }));

  const versionParts = input.holdings
    .map((holding) => `${holding.symbol}=${input.seriesBySymbol.get(holding.symbol)!.dataVersion}`)
    .sort();
  if (input.benchmark !== null) {
    versionParts.push(`${input.benchmark.symbol}=${input.benchmark.series.dataVersion}`);
  }

  return {
    kind: 'ok',
    analytics: {
      currency: SUPPORTED_CURRENCY,
      basis,
      sessions: input.sessions,
      startDate,
      endDate,
      commonCloses: commonDates.length,
      startValue,
      endValue,
      returnFraction: endValue / startValue - 1,
      benchmark,
      holdings,
      dataVersion: versionParts.join('|'),
      valueSeries,
    },
  };
}

// The largest holding by a comparator that never fabricates an ordering: ties
// resolve to the first owned symbol in input order, which is stable.
export function largestContribution(analytics: PortfolioAnalytics): PortfolioHoldingResult {
  return analytics.holdings.reduce((best, holding) =>
    Math.abs(holding.contributionFraction) > Math.abs(best.contributionFraction) ? holding : best,
  );
}

export function largestAllocation(analytics: PortfolioAnalytics): PortfolioHoldingResult {
  return analytics.holdings.reduce((best, holding) => (holding.weightFraction > best.weightFraction ? holding : best));
}
