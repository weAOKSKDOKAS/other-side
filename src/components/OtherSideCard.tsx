import { useState } from 'react';
import type { CardClaimView, CardSection } from '../engine/stockView';
import { useTranslation } from '../i18n';
import { EvidenceButton } from './EvidenceButton';

interface OtherSideCardProps {
  card: Record<CardSection, CardClaimView[]>;
  onOpenEvidence?: (factId: string, trigger: HTMLButtonElement) => void;
}

const SECTION_ORDER: CardSection[] = ['observed', 'interpretation', 'unknown'];

const SECTION_CAPS: Record<CardSection, number> = {
  observed: 3,
  interpretation: 2,
  unknown: 2,
};

const TONE_CLASS: Record<string, string> = {
  buy: 'text-buy',
  sell: 'text-sell',
  neutral: '',
};

export function OtherSideCard({ card, onOpenEvidence }: OtherSideCardProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState<Record<CardSection, boolean>>({
    observed: false,
    interpretation: false,
    unknown: false,
  });
  const total = SECTION_ORDER.reduce((sum, section) => sum + card[section].length, 0);

  const sections = SECTION_ORDER.map((section) => {
    const claims = card[section];
    const visible = expanded[section] ? claims : claims.slice(0, SECTION_CAPS[section]);
    return { section, claims, visible, hiddenCount: claims.length - visible.length };
  });
  const footerCaveats = [...new Set(sections.flatMap((entry) => entry.visible.flatMap((claim) => claim.caveats)))];

  return (
    <article aria-labelledby="otherside-card-title" className="rounded-xl bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="otherside-card-title" className="text-sm font-semibold">
          {t('stock.cardTitle')}
        </h2>
        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-muted">
          {t('stock.ruleBasedBadge')}
        </span>
      </div>
      {total === 0 ? (
        <p className="mt-4 text-sm text-muted">{t('stock.cardEmpty')}</p>
      ) : (
        <div className="mt-3 space-y-5">
          {sections.map(({ section, claims, visible, hiddenCount }) =>
            claims.length === 0 ? null : (
              <section key={section} aria-label={t(`stock.section.${section}`)}>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {t(`stock.section.${section}`)}
                </h3>
                <ul className="mt-2 space-y-3">
                  {visible.map((claim) => (
                    <li key={claim.claimId} className="rounded-lg bg-navy/60 p-3">
                      <p className="text-sm leading-relaxed text-ink">
                        {claim.parts.map((part, index) =>
                          part.kind === 'value' ? (
                            <EvidenceButton
                              key={`${claim.claimId}-${index}`}
                              factId={part.factId ?? ''}
                              className={TONE_CLASS[part.tone ?? 'neutral']}
                              onActivate={onOpenEvidence}
                            >
                              {part.text}
                            </EvidenceButton>
                          ) : (
                            <span key={`${claim.claimId}-${index}`}>{part.text}</span>
                          ),
                        )}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <StrengthChip strength={claim.strength} />
                        <span className="text-xs text-muted">{claim.reason}</span>
                      </div>
                    </li>
                  ))}
                </ul>
                {hiddenCount > 0 ? (
                  <button
                    type="button"
                    className="mt-2 text-xs font-semibold text-brand"
                    onClick={() => setExpanded((prev) => ({ ...prev, [section]: true }))}
                  >
                    {t('stock.showAll', { count: String(hiddenCount) })}
                  </button>
                ) : null}
              </section>
            ),
          )}
        </div>
      )}
      {footerCaveats.length > 0 ? (
        <footer className="mt-4 space-y-1 border-t border-white/5 pt-3">
          {footerCaveats.map((caveat) => (
            <p key={caveat} className="text-[11px] leading-snug text-muted/80">
              {caveat}
            </p>
          ))}
        </footer>
      ) : null}
    </article>
  );
}

const STRENGTH_STYLE: Record<CardClaimView['strength'], string> = {
  Strong: 'border-buy/50 text-buy',
  Moderate: 'border-brand/50 text-brand',
  Weak: 'border-muted/50 text-muted',
  'Not enough data': 'border-sell/50 text-sell',
};

function StrengthChip({ strength }: { strength: CardClaimView['strength'] }) {
  const { t } = useTranslation();
  return (
    <span
      className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-none ${STRENGTH_STYLE[strength]}`}
    >
      {t(`stock.strength.${strength}`)}
    </span>
  );
}
