// The prototype's instrument registry. One source of truth for the name and
// metadata of every ticker the app can show, so a ticker never carries two
// different company names on two different screens.
//
// Three data modes are kept explicit and never blended:
//   verified  reviewed historical broker rows under public/data/<ticker>
//   sample    fictional fixture, labelled everywhere, no broker rows or events
//   provider  a live quote from the server adapter, shown with its own
//             timestamp and never merged into the historical replay snapshot

export type DataMode = 'verified' | 'sample' | 'provider';

export interface Instrument {
  ticker: string;
  name: { en: string; id: string };
  exchange: { en: string; id: string };
  currency: string;
  dataMode: DataMode;
  // Only a verified instrument has reviewed rows, sessions and events to load.
  hasBrokerDataset: boolean;
  // Symbol the provider adapter would look up, when a lookup makes sense at all.
  providerSymbol: string | null;
  // Last session of the reviewed dataset, when one exists.
  verifiedThrough: string | null;
}

export const INSTRUMENTS: readonly Instrument[] = [
  {
    ticker: 'SINI',
    name: { en: 'PT Singaraja Putra', id: 'PT Singaraja Putra' },
    exchange: { en: 'Indonesia Stock Exchange', id: 'Bursa Efek Indonesia' },
    currency: 'IDR',
    dataMode: 'verified',
    hasBrokerDataset: true,
    providerSymbol: 'SINI.JK',
    verifiedThrough: '2026-09-23',
  },
  {
    ticker: 'SMPA',
    name: { en: 'Sampel Prima Abadi (fictional)', id: 'Sampel Prima Abadi (fiktif)' },
    exchange: { en: 'Not listed (sample fixture)', id: 'Tidak tercatat (data sampel)' },
    currency: 'IDR',
    dataMode: 'sample',
    hasBrokerDataset: false,
    providerSymbol: null,
    verifiedThrough: null,
  },
  {
    ticker: 'SMPB',
    name: { en: 'Sampel Buana Lestari (fictional)', id: 'Sampel Buana Lestari (fiktif)' },
    exchange: { en: 'Not listed (sample fixture)', id: 'Tidak tercatat (data sampel)' },
    currency: 'IDR',
    dataMode: 'sample',
    hasBrokerDataset: false,
    providerSymbol: null,
    verifiedThrough: null,
  },
  {
    ticker: 'SMPC',
    name: { en: 'Sampel Cipta Mineral (fictional)', id: 'Sampel Cipta Mineral (fiktif)' },
    exchange: { en: 'Not listed (sample fixture)', id: 'Tidak tercatat (data sampel)' },
    currency: 'IDR',
    dataMode: 'sample',
    hasBrokerDataset: false,
    providerSymbol: null,
    verifiedThrough: null,
  },
];

const BY_TICKER = new Map(INSTRUMENTS.map((instrument) => [instrument.ticker, instrument]));

export function findInstrument(ticker: string): Instrument | null {
  return BY_TICKER.get(ticker.trim().toUpperCase()) ?? null;
}

export function instrumentName(ticker: string, locale: 'en' | 'id', fallback: string): string {
  return findInstrument(ticker)?.name[locale] ?? fallback;
}

export function instrumentExchange(instrument: Instrument, locale: 'en' | 'id'): string {
  return instrument.exchange[locale];
}

// The sample portfolio is an explicit, labelled action. It always contains the
// one verified case plus the fictional fixtures, so an evaluator can see all
// three data modes side by side without any real holding being invented.
export const SAMPLE_PORTFOLIO: readonly { ticker: string; list: 'owned' | 'watchlist' }[] = [
  { ticker: 'SINI', list: 'owned' },
  { ticker: 'SMPA', list: 'owned' },
  { ticker: 'SMPB', list: 'watchlist' },
  { ticker: 'SMPC', list: 'watchlist' },
];
