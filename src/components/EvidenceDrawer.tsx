import { useEffect, useRef, useState } from 'react';
import type { EvidenceStrength } from '../data/schemas';
import type { EvidenceView } from '../engine/evidence';
import { formatSessionDate, useTranslation } from '../i18n';

interface EvidenceDrawerProps {
  view: EvidenceView;
  cutoffAt: string;
  trigger: HTMLButtonElement | null;
  onClose: () => void;
  initialTab?: TabKey;
  onAssumeBroker?: (code: string) => void;
}

type TabKey = 'summary' | 'rows' | 'method';

export function EvidenceDrawer({
  view,
  cutoffAt,
  trigger,
  onClose,
  initialTab = 'summary',
  onAssumeBroker,
}: EvidenceDrawerProps) {
  const { t, locale } = useTranslation();
  const [tab, setTab] = useState<TabKey>(initialTab);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const panelFocusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      );
      const coach = document.querySelector<HTMLElement>('[data-demo-coach]');
      const coachButtons = coach ? Array.from(coach.querySelectorAll<HTMLElement>('button')) : [];
      if (coachButtons.length > 0) {
        const focusable = [...panelFocusable, ...coachButtons];
        const index = focusable.indexOf(document.activeElement as HTMLElement);
        event.preventDefault();
        const next = event.shiftKey
          ? index <= 0
            ? focusable[focusable.length - 1]
            : focusable[index - 1]
          : index === -1 || index === focusable.length - 1
            ? focusable[0]
            : focusable[index + 1];
        next?.focus();
        return;
      }
      if (panelFocusable.length === 0) return;
      const first = panelFocusable[0]!;
      const last = panelFocusable[panelFocusable.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !panelRef.current.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !panelRef.current.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (trigger && document.contains(trigger)) trigger.focus();
    };
  }, [onClose, trigger]);

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'summary', label: t('evidence.tabSummary') },
    { key: 'rows', label: t('evidence.tabRows') },
    { key: 'method', label: t('evidence.tabMethod') },
  ];

  const formatInt = (value: number) =>
    new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-GB', { maximumFractionDigits: 0 }).format(value);

  const cutoffText = new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(cutoffAt));

  return (
    <div className="fixed inset-0 z-50" role="presentation">
      <div className="absolute inset-0 bg-black/60" aria-hidden="true" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${t('evidence.title')} · ${view.factId}`}
        className="absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col overflow-hidden rounded-t-2xl border-t border-white/10 bg-surface md:inset-y-0 md:left-auto md:max-h-none md:w-full md:max-w-md md:rounded-none md:border-l md:border-t-0"
      >
        <header className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{t('evidence.title')}</h2>
            <p className="break-all text-xs text-muted">{view.factId}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t('evidence.close')}
            className="rounded-lg px-3 py-1.5 text-sm font-semibold text-muted transition-colors hover:bg-white/5 hover:text-ink"
          >
            ✕
          </button>
        </header>

        <nav className="flex gap-1 px-4 pt-2" role="tablist" aria-label={t('evidence.title')}>
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => setTab(item.key)}
              className={`rounded-t-lg px-3 py-2 text-sm font-semibold ${
                tab === item.key ? 'bg-navy/60 text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto px-4 pb-6 pt-3">
          {tab === 'summary' ? (
            <div role="tabpanel" aria-label={t('evidence.tabSummary')}>
              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {t('evidence.summary.claimsLabel')}
                </h3>
                {view.claims.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{t('evidence.summary.noClaims')}</p>
                ) : (
                  <ul className="mt-2 space-y-3">
                    {view.claims.map((claim) => (
                      <li key={claim.claimId} className="rounded-lg bg-navy/60 p-3">
                        <p className="text-sm leading-relaxed text-ink">{claim.wording}</p>
                        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          <StrengthChip strength={claim.strength} />
                          <span className="text-muted">{claim.reason}</span>
                        </p>
                        {claim.caveats.length > 0 ? (
                          <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-muted">
                            {claim.caveats.map((caveat, index) => (
                              <li key={index}>{caveat}</li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <dl className="mt-4 space-y-3 text-sm">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t('evidence.summary.factIdLabel')}
                  </dt>
                  <dd className="mt-0.5 break-all text-ink">{view.factId}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t('evidence.summary.approxLabel')}
                  </dt>
                  <dd className="mt-0.5 text-ink">{view.approximate}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t('evidence.summary.parsedLabel')}
                  </dt>
                  <dd className="mt-0.5 text-ink">
                    {view.parsedTotals === null ? (
                      t('evidence.summary.notAvailable')
                    ) : (
                      <>
                        {t('evidence.summary.lots', { value: formatInt(view.parsedTotals.lots) })} ·{' '}
                        {t('evidence.summary.value', { value: formatInt(view.parsedTotals.valueIdr) })}
                      </>
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          ) : null}

          {tab === 'rows' ? (
            <div role="tabpanel" aria-label={t('evidence.tabRows')}>
              {view.rows.length === 0 ? (
                <p className="text-sm text-muted">{t('evidence.rows.noRows')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-xs">
                    <thead>
                      <tr className="text-muted">
                        <th className="py-1 pr-3 font-semibold">{t('evidence.rows.date')}</th>
                        <th className="py-1 pr-3 font-semibold">{t('evidence.rows.side')}</th>
                        <th className="py-1 pr-3 font-semibold">{t('evidence.rows.rank')}</th>
                        <th className="py-1 pr-3 font-semibold">{t('evidence.rows.broker')}</th>
                        <th className="py-1 pr-3 text-right font-semibold">{t('evidence.rows.netLots')}</th>
                        <th className="py-1 pr-3 text-right font-semibold">{t('evidence.rows.netValue')}</th>
                        <th className="py-1 pr-3 text-right font-semibold">{t('evidence.rows.sourceAvg')}</th>
                        <th className="py-1 pr-3 font-semibold">{t('evidence.rows.rawLabel')}</th>
                        <th className="py-1 font-semibold">{t('evidence.rows.rowId')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {view.rows.map((row) => (
                        <tr key={row.id} className="border-t border-white/5 align-top text-ink">
                          <td className="py-1.5 pr-3 whitespace-nowrap">{formatSessionDate(row.date, locale)}</td>
                          <td className="py-1.5 pr-3">
                            <span
                              className={
                                row.side === 'buy'
                                  ? 'font-semibold text-buy'
                                  : 'font-semibold text-sell'
                              }
                            >
                              {row.side === 'buy' ? t('evidence.rows.buy') : t('evidence.rows.sell')}
                            </span>
                          </td>
                          <td className="py-1.5 pr-3">{row.rank}</td>
                          <td className="py-1.5 pr-3 font-medium">
                            {row.brokerCode}
                            {onAssumeBroker ? (
                              <button
                                type="button"
                                aria-label={t('whatIf.assumeAria', { code: row.brokerCode })}
                                title={t('whatIf.assumeAria', { code: row.brokerCode })}
                                onClick={() => onAssumeBroker(row.brokerCode)}
                                className="ml-1.5 rounded-full border border-dashed border-slate-500/60 px-1.5 text-[11px] font-semibold text-muted transition-colors hover:border-brand hover:text-brand"
                              >
                                {t('whatIf.assumeLabel')}
                              </button>
                            ) : null}
                          </td>
                          <td className={`py-1.5 pr-3 text-right tabular-nums ${row.netLots > 0 ? 'text-buy' : row.netLots < 0 ? 'text-sell' : ''}`}>
                            {row.netLots > 0 ? '+' : ''}
                            {formatInt(row.netLots)}
                          </td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">
                            {formatInt(row.netValueIdr)}
                          </td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">
                            {row.sourceAveragePrice !== null ? formatInt(row.sourceAveragePrice) : '—'}
                          </td>
                          <td className="py-1.5 pr-3 text-muted">{row.rawLabel}</td>
                          <td className="py-1.5 break-all text-muted">{row.id}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-3 text-[11px] leading-snug text-muted/80">{t('evidence.rows.unknownNote')}</p>
            </div>
          ) : null}

          {tab === 'method' ? (
            <div role="tabpanel" aria-label={t('evidence.tabMethod')}>
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t('evidence.method.formulaLabel')}
                  </dt>
                  <dd className="mt-0.5 leading-relaxed text-ink">{t(`evidence.method.formula.${view.factType}`)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t('evidence.method.periodLabel')}
                  </dt>
                  <dd className="mt-0.5 text-ink">
                    {view.period
                      ? `${formatSessionDate(view.period.start, locale)} → ${formatSessionDate(view.period.end, locale)}`
                      : t('evidence.summary.notAvailable')}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t('evidence.method.cutoffLabel')}
                  </dt>
                  <dd className="mt-0.5 text-ink">{cutoffText}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t('evidence.method.coverageLabel')}
                  </dt>
                  <dd className="mt-0.5 leading-relaxed text-ink">{view.coverageNote}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t('evidence.method.exclusionsLabel')}
                  </dt>
                  <dd className="mt-0.5">
                    {view.exclusions.length === 0 ? (
                      <span className="text-ink">{t('evidence.method.noExclusions')}</span>
                    ) : (
                      <ul className="space-y-1">
                        {view.exclusions.map((exclusion) => (
                          <li key={exclusion.date} className="text-ink">
                            {formatSessionDate(exclusion.date, locale)}:{' '}
                            <span className="font-semibold">
                              {exclusion.status === 'excluded'
                                ? t('evidence.method.excluded')
                                : t('evidence.method.missing')}
                            </span>{' '}
                            · <span className="text-muted">{exclusion.reason}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function StrengthChip({ strength }: { strength: EvidenceStrength }) {
  const { t } = useTranslation();
  const tone =
    strength === 'Strong'
      ? 'bg-buy/15 text-buy'
      : strength === 'Moderate'
        ? 'bg-brand/15 text-brand'
        : strength === 'Weak'
          ? 'bg-sell/15 text-sell'
          : 'bg-white/10 text-muted';
  return (
    <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${tone}`}>
      {t(`stock.strength.${strength}`)}
    </span>
  );
}
