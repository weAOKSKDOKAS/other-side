import { Link, NavLink, Outlet } from 'react-router-dom';
import { useContextStore } from '../store/contextStore';
import { formatSessionDate, useTranslation } from '../i18n';
import { DemoCoach } from './DemoCoach';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm transition-colors ${isActive ? 'font-semibold text-brand' : 'text-muted hover:text-ink'}`;

const mobileNavLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex h-full flex-col items-center justify-center gap-1 text-xs transition-colors ${
    isActive ? 'font-semibold text-brand' : 'text-muted'
  }`;

export function AppShell() {
  const { t, locale } = useTranslation();
  const setLocale = useContextStore((state) => state.setLocale);
  const ticker = useContextStore((state) => state.ticker);
  const demoMode = useContextStore((state) => state.demoMode);
  const dataThrough = useContextStore((state) => state.dataThrough);
  const selectedSessionDate = useContextStore((state) => state.selectedSessionDate);

  return (
    <div className="flex min-h-screen flex-col bg-navy text-ink">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-navy/95 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4">
          <Link to="/" className="text-base font-semibold tracking-tight">
            {t('app.wordmark')}
          </Link>
          <span className="rounded-full border border-white/15 px-2.5 py-1 text-[11px] leading-none text-muted">
            {t('app.pill')}
          </span>
          {selectedSessionDate ? (
            <>
              <span className="hidden text-xs text-muted min-[480px]:inline">
                {t('badge.historical')}
                {' · '}
                {t('badge.dataThrough', { date: formatSessionDate(selectedSessionDate, locale) })}
              </span>
              <span className="text-xs text-muted min-[480px]:hidden">
                {t('badge.replayShort', { date: formatSessionDate(selectedSessionDate, locale) })}
              </span>
            </>
          ) : (
            <span className="hidden text-xs text-muted min-[480px]:inline">
              {t('badge.historical')}
              {' · '}
              {dataThrough
                ? t('badge.dataThrough', { date: formatSessionDate(dataThrough, locale) })
                : t('badge.dataThroughPending')}
            </span>
          )}
          <div className="ml-auto flex items-center gap-4">
            <div role="group" aria-label={t('locale.label')} className="flex items-center gap-1">
              {(['en', 'id'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={locale === code}
                  onClick={() => setLocale(code)}
                  className={`rounded px-2 py-1 text-xs font-semibold transition-colors ${
                    locale === code
                      ? 'bg-brand/15 text-brand'
                      : 'text-muted hover:bg-white/5 hover:text-ink'
                  }`}
                >
                  {t(`locale.${code}`)}
                </button>
              ))}
            </div>
            <nav aria-label="Primary" className="hidden items-center gap-5 md:flex">
              <NavLink to="/" end className={navLinkClass}>
                {t('nav.brief')}
              </NavLink>
              <NavLink to={`/stock/${ticker}`} className={navLinkClass}>
                {t('nav.stock')}
              </NavLink>
              <NavLink to="/method" className={navLinkClass}>
                {t('nav.method')}
              </NavLink>
              <NavLink to="/import" className={navLinkClass}>
                {t('nav.import')}
              </NavLink>
            </nav>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 md:pb-10">
        <Outlet />
      </main>

      <footer className="hidden border-t border-white/10 pb-6 pt-4 md:block">
        <p className="mx-auto w-full max-w-6xl px-4 text-xs text-muted">{t('footer.line')}</p>
      </footer>

      <nav
        aria-label={t('nav.mobileNavAria')}
        className="fixed inset-x-0 bottom-0 z-20 grid h-16 grid-cols-3 border-t border-white/10 bg-surface md:hidden"
      >
        <NavLink to="/" end className={mobileNavLinkClass}>
          <span aria-hidden="true">◫</span>
          {t('nav.brief')}
        </NavLink>
        <NavLink to={`/stock/${ticker}`} className={mobileNavLinkClass}>
          <span aria-hidden="true">▦</span>
          {t('nav.stock')}
        </NavLink>
        <NavLink to="/method" className={mobileNavLinkClass}>
          <span aria-hidden="true">≣</span>
          {t('nav.method')}
        </NavLink>
      </nav>

      {demoMode ? <DemoCoach /> : null}
    </div>
  );
}
