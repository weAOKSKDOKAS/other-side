import type { ApprovedClaim, RenderedPart } from '../ai/claims';
import type { BrokerGroup } from '../data/schemas';
import type { Fact } from '../engine/facts';
import type { RadarStatus } from '../engine/radar';
import { formatSessionDate, formatShortDate, useTranslation, type MessageKey } from '../i18n';
import { EvidenceButton } from './EvidenceButton';

type OpenEvidence = (factId: string, trigger: HTMLButtonElement) => void;

const STATUS_CHIP: Record<RadarStatus, { className: string; glyph: string; labelKey: MessageKey }> = {
  observed: { className: 'chip-buy', glyph: '✓', labelKey: 'status.observed' },
  'not-observed': { className: 'chip-line', glyph: '✕', labelKey: 'status.notObserved' },
  'not-enough-data': { className: 'chip-unknown', glyph: '?', labelKey: 'status.notEnough' },
  unavailable: { className: 'chip-unknown', glyph: '○', labelKey: 'status.unavailable' },
};

const TONE_CLASS: Record<string, string> = {
  buy: 'font-semibold text-buy',
  sell: 'font-semibold text-sell',
  neutral: '',
};

export function StatusChip({ status }: { status: RadarStatus }) {
  const { t } = useTranslation();
  const spec = STATUS_CHIP[status];
  return (
    <span className={`chip shrink-0 ${spec.className}`}>
      <span aria-hidden="true">{spec.glyph}</span>
      {t(spec.labelKey)}
    </span>
  );
}

export function FactPeriodLabel({ fact, onOpenEvidence }: { fact: Fact; onOpenEvidence?: OpenEvidence }) {
  const { locale } = useTranslation();
  const { start, end } = fact.period;
  const text =
    start === end
      ? formatSessionDate(start, locale)
      : `${formatShortDate(start, locale)} → ${formatShortDate(end, locale)}`;
  if (!onOpenEvidence) return <span className="text-xs font-medium text-muted">{text}</span>;
  return (
    <EvidenceButton factId={fact.fact_id} className="text-xs font-medium text-muted" onActivate={onOpenEvidence}>
      {text}
    </EvidenceButton>
  );
}

// Approved wording only: the claim is rendered from its own reviewed parts, and
// every value slot keeps the evidence link it was built with.
export function ClaimSentence({ claim, onOpenEvidence }: { claim: ApprovedClaim; onOpenEvidence: OpenEvidence }) {
  const { locale } = useTranslation();
  const parts: RenderedPart[] | null = claim.parts.explained[locale];
  if (!parts) return <>{claim.wording.explained[locale]}</>;
  return (
    <>
      {parts.map((part, index) =>
        part.kind === 'value' && part.factId ? (
          <EvidenceButton
            key={index}
            factId={part.factId}
            className={TONE_CLASS[part.tone ?? 'neutral']}
            onActivate={onOpenEvidence}
          >
            {part.text}
          </EvidenceButton>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}

export function FactReason({ fact }: { fact: Fact }) {
  const { locale } = useTranslation();
  const text = fact.available
    ? fact.evidence.reason[locale]
    : (fact.unavailable_reason ?? fact.coverage_note)[locale];
  return <p className="mt-1.5 text-xs leading-relaxed text-muted">{text}</p>;
}

export function StreakComparison({ fact, onOpenEvidence }: { fact: Fact; onOpenEvidence: OpenEvidence }) {
  const { t, locale } = useTranslation();
  const value = fact.value;
  if (value?.kind !== 'streak' || !value.comparison) return null;
  const comparison = value.comparison;
  return (
    <p className="mt-1.5 text-xs leading-relaxed text-muted">
      {t('radar.comparisonLabel', { date: formatShortDate(comparison.date, locale) })}{' '}
      <EvidenceButton
        factId={fact.fact_id}
        className={`font-semibold tabular-nums ${comparison.candidateValue < 0 ? 'text-sell' : 'text-buy'}`}
        onActivate={onOpenEvidence}
      >
        {t(groupKey(comparison.candidateGroup))} {formatSigned(comparison.candidateValue, locale)}
      </EvidenceButton>{' '}
      {t('radar.versus')}{' '}
      <EvidenceButton
        factId={fact.fact_id}
        className={`font-semibold tabular-nums ${comparison.otherValue < 0 ? 'text-sell' : 'text-buy'}`}
        onActivate={onOpenEvidence}
      >
        {t(groupKey(comparison.otherGroup))} {formatSigned(comparison.otherValue, locale)}
      </EvidenceButton>{' '}
      {t('stock.flowLotsUnit')}
    </p>
  );
}

export function CaveatList({ caveats }: { caveats: readonly string[] }) {
  if (caveats.length === 0) return null;
  return (
    <ul className="mt-2 space-y-0.5">
      {caveats.map((caveat) => (
        <li key={caveat} className="note">
          {caveat}
        </li>
      ))}
    </ul>
  );
}

function groupKey(group: BrokerGroup | 'residual'): MessageKey {
  switch (group) {
    case 'institution_facing':
      return 'stock.groupInstitution';
    case 'app_facing':
      return 'stock.groupApp';
    case 'other_mixed':
      return 'stock.groupOther';
    case 'unknown':
      return 'stock.groupUnknown';
    default:
      return 'stock.groupResidual';
  }
}

function formatSigned(value: number, locale: 'en' | 'id'): string {
  const grouped = new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-GB', { maximumFractionDigits: 0 }).format(
    Math.abs(value),
  );
  return value < 0 ? `−${grouped}` : `+${grouped}`;
}
