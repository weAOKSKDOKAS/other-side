// Price loading for the portfolio analytics layer. Each owned holding resolves
// to exactly one price source, decided by the registry, never by availability:
//   sample instruments    their own /data fixture, and never a provider call
//   verified instruments  the server provider adapter through their explicit
//                         provider symbol (SINI looks up SINI.JK)
//   provider-only symbols the server provider adapter through their symbol
// The benchmark follows the same basis rule: a purely fictional portfolio gets
// the fictional SMPLIDX fixture, a purely real portfolio gets ^JKSE. A mixed
// portfolio gets no benchmark at all because the analytics engine refuses to
// sum the two price sources anyway.

import { useEffect, useMemo, useRef, useState } from 'react';
import { findInstrument } from './instruments';
import { fetchProviderHistory, type HistoryRange } from './providerClient';
import { validatePricesDocument, type PricesDocument } from './schemas';
import {
  buildPortfolioAnalytics,
  providerSeries,
  sampleSeries,
  type PortfolioAnalyticsResult,
  type PriceSeries,
} from '../engine/portfolio';
import { useContextStore } from '../store/contextStore';

export const SAMPLE_BENCHMARK_SYMBOL = 'SMPLIDX';
export const REAL_BENCHMARK_SYMBOL = '^JKSE';

// 3/5/7-session changes need at most 8 aligned closes; one month of daily bars
// covers that plus the value chart without pulling a year of provider data.
const HISTORY_RANGE: HistoryRange = '1mo';

export interface PortfolioPriceFailure {
  symbol: string;
  code: string;
  message: string;
}

export interface PortfolioPricesState {
  status: 'loading' | 'ready';
  seriesBySymbol: ReadonlyMap<string, PriceSeries>;
  benchmark: { symbol: string; series: PriceSeries } | null;
  failures: readonly PortfolioPriceFailure[];
}

type PriceSource =
  | { kind: 'sample-fixture'; symbol: string }
  | { kind: 'provider'; symbol: string; providerSymbol: string }
  | { kind: 'none'; symbol: string };

// SMPA, SMPB and SMPC are fictional: they resolve to their fixture and have no
// provider symbol in the registry, so this function can never route them to the
// provider adapter.
function priceSource(symbol: string, providerSymbols: ReadonlySet<string>): PriceSource {
  const instrument = findInstrument(symbol);
  if (instrument !== null) {
    if (instrument.dataMode === 'sample') return { kind: 'sample-fixture', symbol: instrument.ticker };
    if (instrument.providerSymbol !== null) {
      return { kind: 'provider', symbol: instrument.ticker, providerSymbol: instrument.providerSymbol };
    }
    return { kind: 'none', symbol: instrument.ticker };
  }
  if (providerSymbols.has(symbol)) return { kind: 'provider', symbol, providerSymbol: symbol };
  return { kind: 'none', symbol };
}

const fixtureCache = new Map<string, Promise<PriceSeries>>();

async function loadFixtureSeries(symbol: string): Promise<PriceSeries> {
  const cached = fixtureCache.get(symbol);
  if (cached !== undefined) return cached;
  const promise = (async () => {
    const response = await fetch(`/data/${encodeURIComponent(symbol.toLowerCase())}/prices.json`);
    if (!response.ok) throw new Error(`fetch failed: ${symbol} prices.json (${response.status})`);
    const raw: unknown = await response.json();
    if (!validatePricesDocument(raw)) throw new Error(`prices.json failed schema validation for ${symbol}`);
    const document = raw as PricesDocument;
    if (document.symbol !== symbol) throw new Error(`prices symbol mismatch for ${symbol}`);
    return sampleSeries(document);
  })();
  promise.catch(() => fixtureCache.delete(symbol));
  fixtureCache.set(symbol, promise);
  return promise;
}

interface ResolvedPrices {
  seriesBySymbol: Map<string, PriceSeries>;
  benchmark: { symbol: string; series: PriceSeries } | null;
  failures: PortfolioPriceFailure[];
}

async function resolvePrices(
  ownedSymbols: readonly string[],
  providerSymbols: ReadonlySet<string>,
  liveEndpoint: string,
  demoToken: string,
): Promise<ResolvedPrices> {
  const seriesBySymbol = new Map<string, PriceSeries>();
  const failures: PortfolioPriceFailure[] = [];

  const sources = ownedSymbols.map((symbol) => priceSource(symbol, providerSymbols));
  const bases = new Set(sources.map((source) => (source.kind === 'sample-fixture' ? 'sample' : source.kind === 'provider' ? 'provider' : 'none')));
  const singleBasis = bases.size === 1 ? [...bases][0]! : null;

  const loads: Promise<void>[] = sources.map(async (source) => {
    if (source.kind === 'none') return;
    if (source.kind === 'sample-fixture') {
      try {
        seriesBySymbol.set(source.symbol, await loadFixtureSeries(source.symbol));
      } catch (error: unknown) {
        failures.push({
          symbol: source.symbol,
          code: 'SAMPLE_UNAVAILABLE',
          message: error instanceof Error ? error.message : String(error),
        });
      }
      return;
    }
    const result = await fetchProviderHistory(liveEndpoint, demoToken, source.providerSymbol, HISTORY_RANGE);
    if (result.ok) {
      seriesBySymbol.set(source.symbol, providerSeries(result.history));
      return;
    }
    failures.push({
      symbol: source.symbol,
      code: result.failure.kind === 'no-endpoint' ? 'NO_ENDPOINT' : result.failure.code,
      message: result.failure.kind === 'no-endpoint' ? 'no usable endpoint' : result.failure.message,
    });
  });

  // The benchmark is fetched only when every owned holding shares one basis,
  // so a fictional valuation can never sit beside ^JKSE and vice versa.
  if (singleBasis === 'sample') {
    loads.push(
      loadFixtureSeries(SAMPLE_BENCHMARK_SYMBOL)
        .then((series) => {
          seriesBySymbol.set(SAMPLE_BENCHMARK_SYMBOL, series);
        })
        .catch((error: unknown) => {
          failures.push({
            symbol: SAMPLE_BENCHMARK_SYMBOL,
            code: 'SAMPLE_UNAVAILABLE',
            message: error instanceof Error ? error.message : String(error),
          });
        }),
    );
  } else if (singleBasis === 'provider') {
    loads.push(
      fetchProviderHistory(liveEndpoint, demoToken, REAL_BENCHMARK_SYMBOL, HISTORY_RANGE).then((result) => {
        if (!result.ok) {
          failures.push({
            symbol: REAL_BENCHMARK_SYMBOL,
            code: result.failure.kind === 'no-endpoint' ? 'NO_ENDPOINT' : result.failure.code,
            message: result.failure.kind === 'no-endpoint' ? 'no usable endpoint' : result.failure.message,
          });
          return;
        }
        seriesBySymbol.set(REAL_BENCHMARK_SYMBOL, providerSeries(result.history));
      }),
    );
  }

  await Promise.all(loads);

  const benchmarkSymbol = singleBasis === 'sample' ? SAMPLE_BENCHMARK_SYMBOL : singleBasis === 'provider' ? REAL_BENCHMARK_SYMBOL : null;
  const benchmarkSeries = benchmarkSymbol !== null ? seriesBySymbol.get(benchmarkSymbol) : undefined;
  seriesBySymbol.delete(SAMPLE_BENCHMARK_SYMBOL);
  seriesBySymbol.delete(REAL_BENCHMARK_SYMBOL);
  const benchmark = benchmarkSymbol !== null && benchmarkSeries !== undefined ? { symbol: benchmarkSymbol, series: benchmarkSeries } : null;

  return { seriesBySymbol, benchmark, failures };
}

// Owns the whole price-loading lifecycle for the screens that need valuation:
// request IDs order every run, and an unmount or a changed portfolio, endpoint
// or token drops all in-flight answers at once.
export function usePortfolioPrices(): PortfolioPricesState {
  const portfolio = useContextStore((state) => state.portfolio);
  const providerInstruments = useContextStore((state) => state.providerInstruments);
  const liveEndpoint = useContextStore((state) => state.liveEndpoint);
  const demoToken = useContextStore((state) => state.demoToken);

  const ownedSymbols = useMemo(
    () => portfolio.filter((entry) => entry.list === 'owned').map((entry) => entry.ticker),
    [portfolio],
  );
  const ownedKey = ownedSymbols.join('|');
  const providerKey = useMemo(() => providerInstruments.map((instrument) => instrument.symbol).join('|'), [providerInstruments]);

  const requestId = useRef(0);
  const [state, setState] = useState<PortfolioPricesState>({
    status: 'loading',
    seriesBySymbol: new Map(),
    benchmark: null,
    failures: [],
  });

  useEffect(() => {
    const id = requestId.current + 1;
    requestId.current = id;
    let cancelled = false;
    setState({ status: 'loading', seriesBySymbol: new Map(), benchmark: null, failures: [] });
    const symbols = ownedKey === '' ? [] : ownedKey.split('|');
    const providerSymbols = new Set(providerKey === '' ? [] : providerKey.split('|'));
    void resolvePrices(symbols, providerSymbols, liveEndpoint, demoToken).then((resolved) => {
      if (cancelled || id !== requestId.current) return;
      setState({ status: 'ready', ...resolved });
    });
    return () => {
      cancelled = true;
    };
    // ownedKey and providerKey are the joined identity of the arrays above.
  }, [ownedKey, providerKey, liveEndpoint, demoToken]);

  return state;
}

export interface PortfolioAnalyticsState {
  prices: PortfolioPricesState;
  // Null only while prices are still loading; every completed load yields an
  // honest result, including the refusals with their explanation.
  result: PortfolioAnalyticsResult | null;
}

export function usePortfolioAnalytics(sessions: number): PortfolioAnalyticsState {
  const prices = usePortfolioPrices();
  const portfolio = useContextStore((state) => state.portfolio);

  const result = useMemo(() => {
    if (prices.status !== 'ready') return null;
    const holdings = portfolio
      .filter((entry) => entry.list === 'owned')
      .map((entry) => ({ symbol: entry.ticker, quantityShares: entry.quantityShares }));
    return buildPortfolioAnalytics({ holdings, seriesBySymbol: prices.seriesBySymbol, benchmark: prices.benchmark, sessions });
  }, [prices, portfolio, sessions]);

  return { prices, result };
}
