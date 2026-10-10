// Replaceable market-data provider adapter.
//
// One interface, one Yahoo implementation behind it, so a broker or a licensed
// vendor can be swapped in without touching the app. Three rules matter here:
//
//   1. Every upstream value is validated before it leaves the server. A shape
//      we do not recognise becomes an honest error code, never a guess.
//   2. The adapter reports "connected" only after a real lookup succeeded. A
//      configured base URL is not a verified connection.
//   3. Current quotes are a separate surface from the historical broker replay.
//      Nothing in this file can reach public/data or the facts pipeline.
//
// No credential is read from a request. The base URL and the enable flag come
// from process.env like every other server setting.

export type QuoteErrorCode =
  | 'DISABLED'
  | 'BAD_SYMBOL'
  | 'UNAVAILABLE'
  | 'UNREACHABLE'
  | 'UPSTREAM_TIMEOUT';

export interface Quote {
  symbol: string;
  price: number | null;
  currency: string | null;
  // Provider timestamp, when the provider supplied one. Null means unknown.
  asOf: string | null;
  // Quote delay. Yahoo publishes no reliable delay field, and its
  // dataGranularity is a chart interval, not a delay, so the Yahoo adapter
  // always returns null and the UI says "not supplied".
  delay: string | null;
  exchangeName: string | null;
  source: string;
  fetchedAt: string;
}

export interface ProviderMatch {
  symbol: string;
  name: string | null;
  exchange: string | null;
  quoteType: string | null;
}

export interface QuoteAdapter {
  readonly id: string;
  quote(symbol: string, timeoutMs: number): Promise<Quote>;
  search(query: string, timeoutMs: number): Promise<ProviderMatch[]>;
}

export class QuoteError extends Error {
  readonly code: QuoteErrorCode;

  constructor(code: QuoteErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'QuoteError';
  }
}

const SYMBOL_RE = /^[A-Z0-9.\-^]{1,24}$/;
const MAX_MATCHES = 10;

function isValidSymbol(symbol: string): boolean {
  return SYMBOL_RE.test(symbol);
}

async function fetchJson(url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'other-side-prototype/1.0' },
    });
  } catch (error: unknown) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    throw new QuoteError(
      aborted ? 'UPSTREAM_TIMEOUT' : 'UNREACHABLE',
      aborted ? `provider timed out after ${timeoutMs}ms` : 'provider endpoint did not answer',
    );
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    throw new QuoteError(
      response.status === 404 ? 'UNAVAILABLE' : 'UNREACHABLE',
      `provider answered ${response.status}`,
    );
  }
  try {
    return (await response.json()) as unknown;
  } catch {
    throw new QuoteError('UNREACHABLE', 'provider answer was not valid JSON');
  }
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

// Yahoo answers a quote with its chart envelope. Only meta is used: the app
// never mixes a current price into a historical broker series.
function parseChartQuote(symbol: string, payload: unknown, source: string): Quote {
  const chart = (payload as { chart?: { result?: unknown[]; error?: unknown } })?.chart;
  if (chart?.error) {
    throw new QuoteError('UNAVAILABLE', 'provider returned an error payload');
  }
  const result = Array.isArray(chart?.result) ? chart?.result : null;
  const first = result?.[0] as { meta?: Record<string, unknown> } | undefined;
  const meta = first?.meta;
  if (typeof meta !== 'object' || meta === null) {
    throw new QuoteError('UNAVAILABLE', 'provider answer had no meta block');
  }
  const price = asNumber(meta.regularMarketPrice);
  const seconds = asNumber(meta.regularMarketTime);
  if (price === null && seconds === null) {
    throw new QuoteError('UNAVAILABLE', 'provider supplied neither a price nor a timestamp');
  }
  const providerSymbol = asText(meta.symbol);
  if (providerSymbol !== null && providerSymbol.toUpperCase() !== symbol.toUpperCase()) {
    throw new QuoteError('UNAVAILABLE', 'provider answered for a different symbol');
  }
  let asOf: string | null = null;
  if (seconds !== null) {
    const parsed = new Date(seconds * 1000);
    asOf = Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  return {
    symbol,
    price,
    currency: asText(meta.currency),
    asOf,
    // dataGranularity is the chart interval (for example "1d"), never a quote
    // delay, so it is not reported as one.
    delay: null,
    exchangeName: asText(meta.exchangeName) ?? asText(meta.fullExchangeName),
    source,
    fetchedAt: new Date().toISOString(),
  };
}

function parseSearchMatches(payload: unknown): ProviderMatch[] {
  const quotes = (payload as { quotes?: unknown })?.quotes;
  if (!Array.isArray(quotes)) return [];
  const matches: ProviderMatch[] = [];
  for (const entry of quotes) {
    if (typeof entry !== 'object' || entry === null) continue;
    const record = entry as Record<string, unknown>;
    const symbol = asText(record.symbol);
    if (symbol === null || !isValidSymbol(symbol)) continue;
    matches.push({
      symbol,
      name: asText(record.longname) ?? asText(record.shortname),
      exchange: asText(record.exchDisp) ?? asText(record.exchange),
      quoteType: asText(record.quoteType),
    });
    if (matches.length >= MAX_MATCHES) break;
  }
  return matches;
}

export interface YahooAdapterOptions {
  chartBaseUrl: string;
  searchBaseUrl: string;
}

export function createYahooAdapter(options: YahooAdapterOptions): QuoteAdapter {
  const id = 'yahoo-finance';
  return {
    id,
    async quote(symbol, timeoutMs) {
      const normalized = symbol.trim().toUpperCase();
      if (!isValidSymbol(normalized)) {
        throw new QuoteError('BAD_SYMBOL', 'symbol must be at most 24 characters of A-Z, 0-9, ., - or ^');
      }
      const url = `${options.chartBaseUrl}/v8/finance/chart/${encodeURIComponent(normalized)}?interval=1d&range=1d`;
      const payload = await fetchJson(url, timeoutMs);
      return parseChartQuote(normalized, payload, id);
    },
    async search(query, timeoutMs) {
      const normalized = query.trim();
      if (normalized === '' || normalized.length > 64) {
        throw new QuoteError('BAD_SYMBOL', 'search query must be 1 to 64 characters');
      }
      const url = `${options.searchBaseUrl}/v1/finance/search?q=${encodeURIComponent(normalized)}&quotesCount=${MAX_MATCHES}&newsCount=0`;
      const payload = await fetchJson(url, timeoutMs);
      return parseSearchMatches(payload);
    },
  };
}

// Tracks whether this deployment has actually reached the provider. The status
// the UI shows comes from here, never from configuration alone.
export interface ProviderStatus {
  adapter: string | null;
  enabled: boolean;
  connected: boolean;
  checkedAt: string | null;
  lastError: { code: QuoteErrorCode; message: string } | null;
}

export function createProviderTracker(adapter: QuoteAdapter | null) {
  let checkedAt: string | null = null;
  let lastError: ProviderStatus['lastError'] = null;

  return {
    status(): ProviderStatus {
      return {
        adapter: adapter?.id ?? null,
        enabled: adapter !== null,
        connected: adapter !== null && checkedAt !== null && lastError === null,
        checkedAt,
        lastError,
      };
    },
    async quote(symbol: string, timeoutMs: number): Promise<Quote> {
      if (adapter === null) throw new QuoteError('DISABLED', 'no provider adapter is configured on this deployment');
      try {
        const quote = await adapter.quote(symbol, timeoutMs);
        checkedAt = quote.fetchedAt;
        lastError = null;
        return quote;
      } catch (error: unknown) {
        if (error instanceof QuoteError) {
          checkedAt = new Date().toISOString();
          lastError = { code: error.code, message: error.message };
        }
        throw error;
      }
    },
    async search(query: string, timeoutMs: number): Promise<ProviderMatch[]> {
      if (adapter === null) throw new QuoteError('DISABLED', 'no provider adapter is configured on this deployment');
      return adapter.search(query, timeoutMs);
    },
  };
}

export type ProviderTracker = ReturnType<typeof createProviderTracker>;

export function createQuoteAdapterFromEnv(env: Record<string, string | undefined>): QuoteAdapter | null {
  if (env.QUOTE_ENABLED !== 'true') return null;
  return createYahooAdapter({
    chartBaseUrl: (env.QUOTE_CHART_BASE_URL ?? 'https://query1.finance.yahoo.com').replace(/\/+$/, ''),
    searchBaseUrl: (env.QUOTE_SEARCH_BASE_URL ?? 'https://query2.finance.yahoo.com').replace(/\/+$/, ''),
  });
}
