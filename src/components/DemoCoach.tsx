import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation, type MessageKey } from '../i18n';
import { useContextStore } from '../store/contextStore';

const STEP_COUNT = 9;

interface CoachStepSpec {
  path: string;
  sessionDate: string;
  scenario: string;
  briefDate: string | null;
}

const STEPS: readonly CoachStepSpec[] = [
  { path: '/', sessionDate: '2026-08-24', scenario: 'default', briefDate: '2026-08-25' },
  { path: '/stock/SINI', sessionDate: '2026-08-24', scenario: 'default', briefDate: null },
  { path: '/stock/SINI', sessionDate: '2026-08-24', scenario: 'default', briefDate: null },
  { path: '/stock/SINI', sessionDate: '2026-09-23', scenario: 'default', briefDate: null },
  { path: '/stock/SINI', sessionDate: '2026-09-23', scenario: 'default', briefDate: null },
  { path: '/stock/SINI', sessionDate: '2026-09-23', scenario: 'default', briefDate: null },
  { path: '/stock/SINI', sessionDate: '2026-09-23', scenario: 'unknown-broker:TP', briefDate: null },
  { path: '/stock/SINI', sessionDate: '2026-09-23', scenario: 'default', briefDate: null },
  { path: '/method', sessionDate: '2026-09-23', scenario: 'default', briefDate: null },
];

const TOP_LEFT_STEPS = new Set([2, 5, 6, 7]);

function stepKey(index: number): MessageKey {
  return `demo.step${index + 1}` as MessageKey;
}

export function DemoCoach() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const demoMode = useContextStore((state) => state.demoMode);
  const coachStep = useContextStore((state) => state.coachStep);
  const setCoachStep = useContextStore((state) => state.setCoachStep);
  const selectSession = useContextStore((state) => state.selectSession);
  const setScenario = useContextStore((state) => state.setScenario);
  const setBriefDate = useContextStore((state) => state.setBriefDate);
  const dockTopLeft = TOP_LEFT_STEPS.has(coachStep);
  const [dockTop, setDockTop] = useState<number | null>(null);

  useEffect(() => {
    if (!demoMode || !dockTopLeft) return;
    let raf2 = 0;
    const measure = () => {
      const title = document.getElementById('stock-title');
      const headerEl = title?.closest('header') ?? null;
      setDockTop(headerEl ? Math.max(64, Math.ceil(headerEl.getBoundingClientRect().bottom) + 8) : null);
    };
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(measure);
    });
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.removeEventListener('resize', measure);
    };
  }, [demoMode, dockTopLeft, coachStep]);

  useEffect(() => {
    if (!demoMode || coachStep < 0 || coachStep >= STEP_COUNT) return;
    const spec = STEPS[coachStep];
    if (!spec) return;
    navigate(spec.path, { replace: true });
    selectSession(spec.sessionDate);
    setScenario(spec.scenario);
    setBriefDate(spec.briefDate);
  }, [demoMode, coachStep, navigate, selectSession, setScenario, setBriefDate]);

  useEffect(() => {
    if (!demoMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (document.querySelector('[role="dialog"]') !== null) return;
      setCoachStep(-1);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [demoMode, setCoachStep]);

  if (!demoMode || coachStep < 0 || coachStep >= STEP_COUNT) return null;

  const spec = STEPS[coachStep];
  if (!spec) return null;
  const key = stepKey(coachStep);
  const isLast = coachStep === STEP_COUNT - 1;

  return (
    <aside
      aria-label={t('demo.title')}
      data-demo-coach={coachStep + 1}
      style={dockTopLeft && dockTop !== null ? { top: dockTop } : undefined}
      className={`fixed z-50 w-[min(21rem,calc(100vw-2rem))] rounded-xl border border-white/15 bg-surface p-3 shadow-xl shadow-black/40 ${
        dockTopLeft ? 'left-4 top-16' : 'bottom-20 right-4 md:bottom-6'
      }`}
    >
      <div aria-live="polite">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
          {t('demo.stepCounter', { current: String(coachStep + 1), total: String(STEP_COUNT) })}
        </p>
        <h2 className="mt-1 text-sm font-semibold text-ink">{t(`${key}.title` as MessageKey)}</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">{t(`${key}.body` as MessageKey)}</p>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setCoachStep(coachStep - 1)}
          disabled={coachStep === 0}
          className="rounded-lg border border-white/15 px-2.5 py-1 text-xs font-semibold text-muted transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t('demo.back')}
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCoachStep(-1)}
            className="rounded-lg px-2.5 py-1 text-xs font-semibold text-muted transition-colors hover:text-ink"
          >
            {t('demo.hide')}
          </button>
          <button
            type="button"
            onClick={() => setCoachStep(isLast ? -1 : coachStep + 1)}
            className="rounded-lg bg-brand px-3 py-1 text-xs font-semibold text-navy transition-colors hover:opacity-90"
          >
            {isLast ? t('demo.done') : t('demo.next')}
          </button>
        </div>
      </div>
    </aside>
  );
}
