import { buildApprovedClaims, type ApprovedClaim } from '../ai/claims';
import type { BrokerSide, EvidenceStrength, NormalizedBrokerRow } from '../data/schemas';
import { buildFacts, type Fact, type FactsContext, type FactsData, type FactKey, type FactPeriod, type FactType } from './facts';
import { pickText } from './facts';
import type { Locale } from './context';
import { buildBrokerSeries } from './brokerSeries';

export interface EvidenceRowView {
  id: string;
  date: string;
  side: BrokerSide;
  rank: number;
  brokerCode: string;
  netLots: number;
  netValueIdr: number;
  sourceAveragePrice: number | null;
  rawLabel: string;
}

export interface EvidenceClaimView {
  claimId: string;
  wording: string;
  caveats: string[];
  strength: EvidenceStrength;
  reason: string;
}

export interface EvidenceExclusionView {
  date: string;
  status: string;
  reason: string;
}

export interface ParsedTotals {
  kind: 'sums';
  lots: number;
  valueIdr: number;
}

export interface EvidenceView {
  factId: string;
  factKey: FactKey;
  factType: FactType;
  period: FactPeriod | null;
  approximate: string;
  strength: EvidenceStrength;
  strengthReason: string;
  coverageNote: string;
  rows: EvidenceRowView[];
  parsedTotals: ParsedTotals | null;
  claims: EvidenceClaimView[];
  exclusions: EvidenceExclusionView[];
}

const STRENGTH_RANK: Record<EvidenceStrength, number> = {
  Strong: 3,
  Moderate: 2,
  Weak: 1,
  'Not enough data': 0,
};

export function buildEvidenceView(
  factId: string,
  context: FactsContext,
  data: FactsData,
  locale: Locale,
): EvidenceView | null {
  const document = buildFacts(context, data);
  // Per-broker series facts live outside the fixed 28 reviewed facts, so the
  // drawer resolves them from the same window and cutoff on demand.
  const fact =
    document.facts.find((entry) => entry.fact_id === factId) ??
    buildBrokerSeries(context, data, [])?.facts.find((entry) => entry.fact_id === factId) ??
    null;
  if (!fact) return null;

  const rowsById = new Map<string, NormalizedBrokerRow>(data.rows.map((row) => [row.id, row]));
  const sourceRows: NormalizedBrokerRow[] = [];
  for (const rowId of fact.source_row_ids) {
    const row = rowsById.get(rowId);
    if (row) sourceRows.push(row);
  }
  const rows = sourceRows.map(toRowView);

  const parsedTotals = computeParsedTotals(fact, sourceRows);

  const approved = buildApprovedClaims(context, document);
  const factsByKey = new Map(document.facts.map((entry) => [entry.key, entry]));
  const claims: EvidenceClaimView[] = approved.claims
    .filter((claim) => claim.available && claim.facts.includes(fact.key))
    .map((claim) => toClaimView(claim, factsByKey, locale));

  const period = fact.period;
  const exclusions: EvidenceExclusionView[] = period
    ? data.sessions
        .filter(
          (session) =>
            (session.status === 'excluded' || session.status === 'missing') &&
            session.date >= period.start &&
            session.date <= period.end,
        )
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((session) => ({ date: session.date, status: session.status, reason: session.reason }))
    : [];

  return {
    factId: fact.fact_id,
    factKey: fact.key,
    factType: fact.type,
    period: fact.period,
    approximate: pickText(fact.approximate, locale),
    strength: fact.evidence.strength,
    strengthReason: pickText(fact.evidence.reason, locale),
    coverageNote: pickText(fact.coverage_note, locale),
    rows,
    parsedTotals,
    claims,
    exclusions,
  };
}

function computeParsedTotals(fact: Fact, sourceRows: readonly NormalizedBrokerRow[]): ParsedTotals | null {
  if (sourceRows.length === 0 || !fact.period) return null;

  let lotsTotal = 0;
  let valueTotal = 0;
  for (const row of sourceRows) {
    const sign = row.side === 'buy' ? 1 : -1;
    lotsTotal += sign * row.netLots;
    valueTotal += sign * row.netValueIdr;
    if (!Number.isSafeInteger(lotsTotal) || !Number.isSafeInteger(valueTotal)) return null;
  }
  return { kind: 'sums', lots: lotsTotal, valueIdr: valueTotal };
}

function toRowView(row: NormalizedBrokerRow): EvidenceRowView {
  const raw = row.source;
  const rawLabel = [raw.rawLots, raw.rawValueIdr, raw.rawAveragePrice].filter((part) => part !== undefined).join(' · ');
  return {
    id: row.id,
    date: row.date,
    side: row.side,
    rank: row.rank,
    brokerCode: row.brokerCode,
    netLots: row.netLots,
    netValueIdr: row.netValueIdr,
    sourceAveragePrice: row.sourceAveragePrice ?? null,
    rawLabel,
  };
}

function toClaimView(
  claim: ApprovedClaim,
  factsByKey: ReadonlyMap<string, Fact>,
  locale: Locale,
): EvidenceClaimView {
  const deps = claim.facts.map((key) => factsByKey.get(key)).filter((fact): fact is Fact => Boolean(fact));
  const weakest = deps.reduce<Fact | undefined>(
    (current, fact) =>
      current && STRENGTH_RANK[current.evidence.strength] <= STRENGTH_RANK[fact.evidence.strength] ? current : fact,
    undefined,
  );
  return {
    claimId: claim.claim_id,
    wording: pickText(claim.wording.explained, locale),
    caveats: claim.caveats.map((caveat) => pickText(caveat, locale)),
    strength: weakest?.evidence.strength ?? 'Not enough data',
    reason: weakest ? pickText(weakest.evidence.reason, locale) : '',
  };
}
