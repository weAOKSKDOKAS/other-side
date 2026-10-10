export type Locale = 'en' | 'id' | 'zh-CN';

export interface AnalyticalContext {
  ticker: string;
  selectedSessionDate: string | null;
  cutoffAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  scenario: string;
  locale: Locale;
  dataVersion: string;
  taxonomyVersion: string;
  claimVersion: string;
}

export const UNAVAILABLE = 'unavailable';

const NONE = 'none';
const SEP = '|';

export function computeContextKey(context: AnalyticalContext): string {
  return [
    context.ticker,
    context.selectedSessionDate ?? NONE,
    context.cutoffAt ?? NONE,
    `${context.periodStart ?? NONE}..${context.periodEnd ?? NONE}`,
    context.scenario,
    context.locale,
    context.dataVersion,
    context.taxonomyVersion,
    context.claimVersion,
  ].join(SEP);
}

export interface ContextualResponse {
  contextKey: string;
  requestId: string;
}

export function createRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function isCurrentResponse(
  expectedContextKey: string,
  latestRequestId: string,
  response: ContextualResponse,
): boolean {
  return response.contextKey === expectedContextKey && response.requestId === latestRequestId;
}
