import { useState } from 'react';
import { useTranslation, formatShortDate, type MessageKey } from '../i18n';
import type { WhatIfClaimReason, WhatIfView } from '../engine/whatIf';

interface WhatIfPanelProps {
  view: WhatIfView;
  onReset: () => void;
}

export function WhatIfPanel({ view, onReset }: WhatIfPanelProps) {
  const { t, locale } = useTranslation();
  const [showSurvived, setShowSurvived] = useState(false);
  const activeLocale = locale === 'id' ? 'id' : 'en';

  const formatInt = (value: number) =>
    new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-GB', { maximumFractionDigits: 0 }).format(value);

  const formatSigned = (value: number) => {
    const sign = value > 0 ? '+' : value < 0 ? '−' : '';
    return `${sign}${formatInt(Math.abs(value))}`;
  };

  const changedGroups = view.groups.filter((row) => row.direction !== 'unchanged');

  return (
    <section aria-label={t('whatIf.groupTotalsTitle')} className="mt-4 rounded-xl border border-brand/40 bg-surface p-4">
      <p className="inline-block rounded bg-brand/15 px-2 py-0.5 text-xs font-semibold text-brand">
        {t('whatIf.badge', { code: view.brokerCode })}
      </p>
      <h2 className="mt-2 text-sm font-semibold">{t('whatIf.groupTotalsTitle')}</h2>

      {view.groups.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{t('states.unavailable')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="mt-2 w-full min-w-[420px] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-1 pr-3 font-semibold">{t('whatIf.groupColumn')}</th>
                <th className="py-1 pr-3 text-right font-semibold">{t('whatIf.before')}</th>
                <th className="py-1 text-right font-semibold">{t('whatIf.after')}</th>
              </tr>
            </thead>
            <tbody>
              {view.groups.map((row) => (
                <tr key={row.group} className="border-t border-white/5">
                  <td className="py-1.5 pr-3">
                    <GroupName group={row.group} />
                  </td>
                  <td className={`py-1.5 pr-3 text-right tabular-nums ${signedClass(row.before)}`}>
                    {formatSigned(row.before)}
                  </td>
                  <td className={`py-1.5 text-right tabular-nums ${signedClass(row.after)}`}>{formatSigned(row.after)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {changedGroups.length > 0 ? (
        <ul className="mt-2 space-y-0.5 text-xs text-muted">
          {changedGroups.map((row) => (
            <li key={row.group}>
              <GroupName group={row.group} />: {t(`whatIf.direction.${row.direction}`)}
            </li>
          ))}
        </ul>
      ) : null}

      <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">{t('whatIf.changedTitle')}</h3>
      {view.changed.length === 0 ? (
        <p className="mt-1 text-sm text-muted">{t('whatIf.noClaimChanges')}</p>
      ) : (
        <ul className="mt-1 space-y-2 text-sm">
          {view.changed.map((change, index) => (
            <li key={index} className="rounded-lg bg-navy/60 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                {change.change === 'now_available'
                  ? t('whatIf.nowAvailable')
                  : change.change === 'no_longer_available'
                    ? t('whatIf.noLongerAvailable')
                    : t('whatIf.wordingChanged')}
              </p>
              {change.change === 'wording_changed' ? (
                <>
                  <p className="mt-1 leading-relaxed text-ink">
                    <span className="text-muted">{t('whatIf.before')}: </span>
                    {change.before ? change.before[activeLocale] : null}
                  </p>
                  <p className="mt-1 leading-relaxed text-ink">
                    <span className="text-muted">{t('whatIf.after')}: </span>
                    {change.after ? change.after[activeLocale] : null}
                  </p>
                </>
              ) : (
                <p className="mt-1 leading-relaxed text-ink">
                  {change.change === 'now_available'
                    ? change.after
                      ? change.after[activeLocale]
                      : null
                    : change.before
                      ? change.before[activeLocale]
                      : null}
                </p>
              )}
              {change.reason ? (
                <p className="mt-1 text-xs leading-snug text-muted">
                  <span className="font-semibold">{t('whatIf.reasonLabel')}: </span>
                  <ReasonText reason={change.reason} />
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">{t('whatIf.survivedTitle')}</h3>
      {view.survived.length === 0 ? (
        <p className="mt-1 text-sm text-muted">{t('whatIf.noClaimChanges')}</p>
      ) : (
        <div className="mt-1">
          <p className="text-sm text-ink">{t('whatIf.survivedCount', { count: String(view.survived.length) })}</p>
          <button
            type="button"
            onClick={() => setShowSurvived((value) => !value)}
            className="mt-1 rounded-lg border border-white/15 bg-navy/60 px-3 py-1 text-xs font-semibold text-ink transition-colors hover:bg-white/5"
          >
            {showSurvived ? t('whatIf.hide') : t('whatIf.show')}
          </button>
          {showSurvived ? (
            <ul className="mt-2 space-y-1.5 text-sm">
              {view.survived.map((sentence, index) => (
                <li key={index} className="leading-relaxed text-ink">
                  {sentence[activeLocale]}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}

      <p className="mt-4 text-[11px] leading-snug text-muted/80">{t('whatIf.rowsNote', { code: view.brokerCode })}</p>

      <button
        type="button"
        onClick={onReset}
        className="mt-3 rounded-lg border border-white/15 bg-navy/60 px-3 py-1.5 text-sm font-semibold text-ink transition-colors hover:bg-white/5"
      >
        {t('whatIf.reset')}
      </button>
    </section>
  );
}

function ReasonText({ reason }: { reason: WhatIfClaimReason }) {
  const { t, locale } = useTranslation();
  const activeLocale = locale === 'id' ? 'id' : 'en';

  const formatInt = (value: number) =>
    new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-GB', { maximumFractionDigits: 0 }).format(value);

  const formatSigned = (value: number) => {
    const sign = value > 0 ? '+' : value < 0 ? '−' : '';
    return `${sign}${formatInt(Math.abs(value))}`;
  };

  if (reason.kind === 'text') return <>{reason.text[activeLocale]}</>;
  if (reason.kind === 'streak_break') {
    return (
      <>
        {t('whatIf.reasonStreakBreak', {
          group: t(groupLabelKey(reason.group)),
          date: formatShortDate(reason.date, locale),
          before: formatSigned(reason.before),
          after: formatSigned(reason.after),
          code: reason.brokerCode,
        })}
      </>
    );
  }
  return (
    <>
      {t('whatIf.reasonStreakNotLargest', {
        group: t(groupLabelKey(reason.group)),
        date: formatShortDate(reason.date, locale),
        code: reason.brokerCode,
      })}
    </>
  );
}

function groupLabelKey(group: string): MessageKey {
  const key =
    group === 'app_facing'
      ? 'stock.groupApp'
      : group === 'institution_facing'
        ? 'stock.groupInstitution'
        : group === 'other_mixed'
          ? 'stock.groupOther'
          : group === 'unknown'
            ? 'stock.groupUnknown'
            : 'stock.groupResidual';
  return key as MessageKey;
}

function GroupName({ group }: { group: string }) {
  const { t } = useTranslation();
  if (group === 'unknown') {
    return (
      <span className="rounded border border-dashed border-slate-500/60 px-1.5 py-0.5 text-xs text-muted">
        {t(groupLabelKey(group))}
      </span>
    );
  }
  return <span className={group === 'residual' ? 'text-muted' : 'text-ink'}>{t(groupLabelKey(group))}</span>;
}

function signedClass(value: number): string {
  if (value > 0) return 'font-semibold text-buy';
  if (value < 0) return 'font-semibold text-sell';
  return 'font-semibold text-muted';
}
