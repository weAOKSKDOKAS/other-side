import { useMemo, useState } from 'react';
import { ExploreLauncher } from '../components/ExploreLauncher';
import { usePublicData } from '../data/publicData';
import { buildApprovedClaims } from '../ai/claims';
import { validateModelResponse, type ValidationResult } from '../ai/validate';
import type { Locale } from '../engine/context';
import { buildFacts } from '../engine/facts';
import { sessionAvailableAt } from '../engine/predicates';
import { intlLocale, useTranslation } from '../i18n';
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
      <header>
        <p className="eyebrow">{t('app.pill')}</p>
        <h1 id="method-title" className="mt-1 text-2xl font-semibold tracking-tight lg:text-[2rem] lg:leading-tight">
          {t('method.title')}
        </h1>
      </header>
      <div className="mt-5">
        <ExploreLauncher />
      </div>
      <div className="mt-4 grid items-start gap-4 md:grid-cols-2">
        {cards.map((card) => (
          <article key={card.title} className="card card-pad">
            <h2 className="text-sm font-semibold tracking-tight text-ink">{card.title}</h2>
            <p className={`mt-2 text-sm leading-relaxed text-muted ${card.pre ? 'whitespace-pre-line' : ''}`}>
              {card.body}
            </p>
          </article>
        ))}

        <article
          aria-label={t('method.validatorTitle')}
          className="card card-pad border-l-4 border-l-brand md:col-span-2"
        >
          <h2 className="text-base font-semibold tracking-tight text-ink">{t('method.validatorTitle')}</h2>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted">
            {t('method.validatorBody', { date: validatorDate })}
          </p>
          <button type="button" onClick={runValidator} disabled={!ready} className="btn btn-primary mt-4">
            <span aria-hidden="true">▶</span>
            {t('method.validatorButton')}
          </button>
          {outcome ? (
            <div className="mt-4 space-y-2">
              <div
                className={`card-inset flex flex-wrap items-baseline gap-x-3 gap-y-1 border-l-2 p-3 ${
                  outcome.wrong.ok ? 'border-l-buy' : 'border-l-sell'
                }`}
              >
                <span className={`chip ${outcome.wrong.ok ? 'chip-buy' : 'chip-sell'}`}>
                  <span aria-hidden="true">{outcome.wrong.ok ? '✓' : '✕'}</span>
                  {t(outcome.wrong.ok ? 'method.validatorAccepted' : 'method.validatorRejected')}
                </span>
                <span className="text-xs text-muted">
                  {t(outcome.wrongIsUnknownId ? 'method.validatorUnknownPlan' : 'method.validatorWrongPlan', {
                    id: outcome.wrongClaimId,
                  })}
                </span>
                {!outcome.wrong.ok ? (
                  <span className="text-xs text-muted">
                    {t('method.validatorReason', { reason: outcome.wrong.reason })}
                  </span>
                ) : null}
              </div>
              <div
                className={`card-inset flex flex-wrap items-baseline gap-x-3 gap-y-1 border-l-2 p-3 ${
                  outcome.clean.ok ? 'border-l-buy' : 'border-l-sell'
                }`}
              >
                <span className={`chip ${outcome.clean.ok ? 'chip-buy' : 'chip-sell'}`}>
                  <span aria-hidden="true">{outcome.clean.ok ? '✓' : '✕'}</span>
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
              </div>
            </div>
          ) : null}
        </article>
      </div>
    </section>
  );
}

function formatValidatorDate(isoDate: string, locale: Locale): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
