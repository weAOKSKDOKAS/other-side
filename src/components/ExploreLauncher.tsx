import { useNavigate } from 'react-router-dom';
import { formatSessionDate, useTranslation } from '../i18n';
import { useContextStore } from '../store/contextStore';

// The two pinned starting points the evaluator is walked through: the snapshot
// where the positive streak passes and the main-buyer streak does not, and the
// last captured session used for the thesis and assumption shortcuts.
const CLAIM_CHECK_SESSION = '2026-08-24';
const THESIS_SESSION = '2026-09-23';

export function ExploreLauncher() {
  const { t, locale } = useTranslation();
  const navigate = useNavigate();
  const ticker = useContextStore((state) => state.ticker);
  const demoMode = useContextStore((state) => state.demoMode);
  const setDemoMode = useContextStore((state) => state.setDemoMode);
  const setCoachStep = useContextStore((state) => state.setCoachStep);
  const selectSession = useContextStore((state) => state.selectSession);
  const setScenario = useContextStore((state) => state.setScenario);
  const requestControlFocus = useContextStore((state) => state.requestControlFocus);

  const startTour = () => {
    setDemoMode(true);
    setCoachStep(0);
  };

  const openStock = (sessionDate: string, selector: string, panel: 'flow' | null = null) => {
    // Hide the coach first so its step effect cannot re-pin another context
    // over the shortcut the evaluator just chose.
    setCoachStep(-1);
    setScenario('default');
    selectSession(sessionDate);
    requestControlFocus(selector, panel);
    navigate(`/stock/${ticker}`);
  };

  const target = (sessionDate: string) =>
    t('explore.target', { ticker, date: formatSessionDate(sessionDate, locale) });

  return (
    <section aria-label={t('explore.title')} className="card card-pad">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold tracking-tight">{t('explore.title')}</h2>
        <span className="chip chip-line">
          <span aria-hidden="true">◷</span>
          {t('badge.historical')}
        </span>
      </div>
      <p className="mt-1 text-sm text-muted">{t('explore.intro')}</p>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <Action
          icon="▶"
          label={demoMode ? t('explore.restartTour') : t('explore.tour')}
          hint={t('explore.tourHint')}
          onClick={startTour}
        />
        <Action
          icon="✓"
          label={t('explore.claim')}
          hint={target(CLAIM_CHECK_SESSION)}
          onClick={() => openStock(CLAIM_CHECK_SESSION, '[data-claim-check="C12"]')}
        />
        <Action
          icon="⚖"
          label={t('explore.thesis')}
          hint={target(THESIS_SESSION)}
          onClick={() => openStock(THESIS_SESSION, '#thesis-ask')}
        />
        <Action
          icon="⚙"
          label={t('explore.assumption')}
          hint={target(THESIS_SESSION)}
          onClick={() => openStock(THESIS_SESSION, '[data-assume-broker]', 'flow')}
        />
      </div>
    </section>
  );
}

function Action({
  icon,
  label,
  hint,
  onClick,
}: {
  icon: string;
  label: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="card-inset flex flex-col items-start gap-1 p-3 text-left transition-colors hover:border-brand/60 hover:bg-brand/5"
    >
      <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
        <span aria-hidden="true" className="text-brandDeep">
          {icon}
        </span>
        {label}
      </span>
      <span className="text-xs leading-snug text-muted">{hint}</span>
    </button>
  );
}
