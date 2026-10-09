import { useMemo, useState } from 'react';
import { usePublicData } from '../data/publicData';
import { buildApprovedClaims } from '../ai/claims';
import { validateModelResponse, type ValidationResult } from '../ai/validate';
import { buildFacts } from '../engine/facts';
import { sessionAvailableAt } from '../engine/predicates';
import { useTranslation } from '../i18n';
import { useContextStore } from '../store/contextStore';

const VALIDATOR_SESSION = '2026-08-24';
const VALIDATOR_REQUEST_ID = 'method-validator-demo';
const WRONG_CLAIM_ID = 'CL-OBS-C99';

interface ValidatorOutcome {
  rejected: ValidationResult;
  accepted: ValidationResult;
  claimId: string;
}

export function MethodScreen() {
  const { t } = useTranslation();
  const locale = useContextStore((state) => state.locale);
  const state = usePublicData('SINI');
  const [outcome, setOutcome] = useState<ValidatorOutcome | null>(null);

  const cards = [
    { title: t('method.sourceTitle'), body: t('method.sourceBody') },
    { title: t('method.limitsTitle'), body: t('method.limitsBody') },
    { title: t('method.groupsTitle'), body: t('method.groupsBody') },
    { title: t('method.replayTitle'), body: t('method.replayBody') },
    { title: t('method.codeTitle'), body: t('method.codeBody') },
    { title: t('method.priceTitle'), body: t('method.priceBody') },
    { title: t('method.costTitle'), body: t('method.costBody') },
    { title: t('method.risksTitle'), body: t('method.risksBody'), pre: true },
    { title: t('method.pilotTitle'), body: t('method.pilotBody') },
  ];

  const ready = state.status === 'ready';

  const runValidator = () => {
    if (state.status !== 'ready') return;
    const data = state.data;
    const context = {
      ticker: 'SINI',
      sessionDate: VALIDATOR_SESSION,
      cutoffAt: sessionAvailableAt(VALIDATOR_SESSION),
      periodStart: data.defaultWindow.start,
      periodEnd: data.defaultWindow.end,
      scenario: 'default',
      locale,
      dataVersion: data.versions.data,
      taxonomyVersion: data.versions.taxonomy,
      claimVersion: data.versions.claims,
    };
    const document = buildFacts(context, data);
    const approved = buildApprovedClaims(context, document);
    const cleanClaim = approved.claims.find((claim) => claim.available);
    if (!cleanClaim) return;

    const envelope = (claimId: string): unknown => ({
      contextKey: approved.contextKey,
      requestId: VALIDATOR_REQUEST_ID,
      answer_kind: 'claims',
      claims: [{ claim_id: claimId, wording_variant: 'short' }],
      follow_up_ids: [],
    });

    const rejected = validateModelResponse({
      response: envelope(WRONG_CLAIM_ID),
      expectedContextKey: approved.contextKey,
      latestRequestId: VALIDATOR_REQUEST_ID,
      approved,
      cutoffAt: context.cutoffAt,
    });
    const accepted = validateModelResponse({
      response: envelope(cleanClaim.claim_id),
      expectedContextKey: approved.contextKey,
      latestRequestId: VALIDATOR_REQUEST_ID,
      approved,
      cutoffAt: context.cutoffAt,
    });
    setOutcome({ rejected, accepted, claimId: cleanClaim.claim_id });
  };

  const validatorDate = useMemo(
    () => (ready ? formatValidatorDate(VALIDATOR_SESSION, locale) : ''),
    [ready, locale],
  );

  return (
    <section aria-labelledby="method-title">
      <h1 id="method-title" className="text-xl font-semibold">
        {t('method.title')}
      </h1>
      <div className="mt-6 space-y-4">
        {cards.map((card) => (
          <article key={card.title} className="rounded-xl bg-surface px-5 py-4">
            <h2 className="text-sm font-semibold text-ink">{card.title}</h2>
            <p className={`mt-2 text-sm leading-relaxed text-muted ${card.pre ? 'whitespace-pre-line' : ''}`}>
              {card.body}
            </p>
          </article>
        ))}

        <article aria-label={t('method.validatorTitle')} className="rounded-xl bg-surface px-5 py-4">
          <h2 className="text-sm font-semibold text-ink">{t('method.validatorTitle')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{t('method.validatorBody', { date: validatorDate })}</p>
          <button
            type="button"
            onClick={runValidator}
            disabled={!ready}
            className="mt-3 rounded-lg bg-brand px-3 py-1.5 text-sm font-semibold text-navy transition-opacity disabled:opacity-40"
          >
            {t('method.validatorButton')}
          </button>
          {outcome ? (
            <div className="mt-3 space-y-2 text-sm">
              <p className="flex flex-wrap items-baseline gap-2">
                <span className="font-semibold text-sell">{t('method.validatorRejected')}</span>
                {!outcome.rejected.ok ? (
                  <span className="text-xs text-muted">
                    {t('method.validatorReason', { reason: outcome.rejected.reason })}
                  </span>
                ) : null}
              </p>
              <p className="flex flex-wrap items-baseline gap-2">
                <span className="font-semibold text-buy">{t('method.validatorAccepted')}</span>
                <span className="text-xs text-muted">
                  {t('method.validatorCleanClaim', { id: outcome.claimId })}
                </span>
              </p>
            </div>
          ) : null}
        </article>
      </div>
    </section>
  );
}

function formatValidatorDate(isoDate: string, locale: 'en' | 'id'): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
