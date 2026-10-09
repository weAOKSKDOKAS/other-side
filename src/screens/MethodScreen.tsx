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
const UNKNOWN_CLAIM_ID = 'CL-METHOD-DOES-NOT-EXIST';

interface ValidatorOutcome {
  wrong: ValidationResult;
  clean: ValidationResult;
  wrongClaimId: string;
  cleanClaimId: string;
  wrongIsUnknownId: boolean;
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
    const cleanClaim = approved.claims.find((claim) => claim.available) ?? null;
    const futureFactClaim =
      approved.claims.find((claim) => {
        if (claim.available) return false;
        return claim.facts.some((key) => {
          const fact = approved.facts.find((entry) => entry.key === key);
          return fact !== undefined && Date.parse(fact.available_at) > Date.parse(context.cutoffAt);
        });
      }) ?? null;
    const wrongClaimId = futureFactClaim !== null ? futureFactClaim.claim_id : UNKNOWN_CLAIM_ID;
    const cleanClaimId = cleanClaim !== null ? cleanClaim.claim_id : UNKNOWN_CLAIM_ID;

    const envelope = (claimId: string): unknown => ({
      contextKey: approved.contextKey,
      requestId: VALIDATOR_REQUEST_ID,
      answer_kind: 'claims',
      claims: [{ claim_id: claimId, wording_variant: 'short' }],
      follow_up_ids: [],
    });

    const wrong = validateModelResponse({
      response: envelope(wrongClaimId),
      expectedContextKey: approved.contextKey,
      latestRequestId: VALIDATOR_REQUEST_ID,
      approved,
      cutoffAt: context.cutoffAt,
    });
    const clean = validateModelResponse({
      response: envelope(cleanClaimId),
      expectedContextKey: approved.contextKey,
      latestRequestId: VALIDATOR_REQUEST_ID,
      approved,
      cutoffAt: context.cutoffAt,
    });
    setOutcome({
      wrong,
      clean,
      wrongClaimId,
      cleanClaimId,
      wrongIsUnknownId: futureFactClaim === null,
    });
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
                <span className={`font-semibold ${outcome.wrong.ok ? 'text-buy' : 'text-sell'}`}>
                  {t(outcome.wrong.ok ? 'method.validatorAccepted' : 'method.validatorRejected')}
                </span>
                <span className="text-xs text-muted">
                  {t(
                    outcome.wrongIsUnknownId ? 'method.validatorUnknownPlan' : 'method.validatorWrongPlan',
                    { id: outcome.wrongClaimId },
                  )}
                </span>
                {!outcome.wrong.ok ? (
                  <span className="text-xs text-muted">
                    {t('method.validatorReason', { reason: outcome.wrong.reason })}
                  </span>
                ) : null}
              </p>
              <p className="flex flex-wrap items-baseline gap-2">
                <span className={`font-semibold ${outcome.clean.ok ? 'text-buy' : 'text-sell'}`}>
                  {t(outcome.clean.ok ? 'method.validatorAccepted' : 'method.validatorRejected')}
                </span>
                {outcome.clean.ok ? (
                  <span className="text-xs text-muted">
                    {t('method.validatorCleanClaim', { id: outcome.cleanClaimId })}
                  </span>
                ) : (
                  <span className="text-xs text-muted">
                    {t('method.validatorReason', { reason: outcome.clean.reason })}
                  </span>
                )}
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
