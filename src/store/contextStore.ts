import { create } from 'zustand';
import {
  computeContextKey,
  UNAVAILABLE,
  type AnalyticalContext,
  type Locale,
} from '../engine/context';
import type { Manifest } from '../engine/manifest';

export interface ViewSnapshot {
  route: string;
  date: string | null;
}

export interface ControlFocusRequest {
  selector: string;
  panel: 'flow' | null;
  token: number;
}

export interface ContextStore extends AnalyticalContext {
  briefDate: string | null;
  demoMode: boolean;
  dataThrough: string | null;
  demoToken: string;
  liveEndpoint: string;
  coachStep: number;
  viewSnapshot: ViewSnapshot | null;
  focusRequest: ControlFocusRequest | null;
  contextKey: string;
  setLocale: (locale: Locale) => void;
  setTicker: (ticker: string) => void;
  selectSession: (date: string | null) => void;
  setCutoff: (cutoffAt: string | null) => void;
  setPeriod: (periodStart: string | null, periodEnd: string | null) => void;
  setScenario: (scenario: string) => void;
  setBriefDate: (date: string | null) => void;
  setDemoMode: (demoMode: boolean) => void;
  setDemoToken: (demoToken: string) => void;
  setLiveEndpoint: (liveEndpoint: string) => void;
  setCoachStep: (coachStep: number) => void;
  setViewSnapshot: (route: string, date: string | null) => void;
  requestControlFocus: (selector: string, panel?: 'flow' | null) => void;
  clearFocusRequest: () => void;
  applyManifest: (manifest: Manifest | null) => void;
}

export const initialAnalyticalContext: AnalyticalContext = {
  ticker: 'SINI',
  selectedSessionDate: null,
  cutoffAt: null,
  periodStart: null,
  periodEnd: null,
  scenario: 'default',
  locale: 'en',
  dataVersion: UNAVAILABLE,
  taxonomyVersion: UNAVAILABLE,
  claimVersion: UNAVAILABLE,
};

export const useContextStore = create<ContextStore>()((set) => {
  let focusToken = 0;
  const patchContext = (partial: Partial<AnalyticalContext>) =>
    set((state) => {
      const next: AnalyticalContext = { ...state, ...partial };
      return { ...partial, contextKey: computeContextKey(next) };
    });

  return {
    ...initialAnalyticalContext,
    briefDate: null,
    demoMode: false,
    dataThrough: null,
    demoToken: '',
    liveEndpoint: 'http://localhost:8787/api/explain',
    coachStep: -1,
    viewSnapshot: null,
    focusRequest: null,
    contextKey: computeContextKey(initialAnalyticalContext),

    setLocale: (locale) => patchContext({ locale }),
    setTicker: (ticker) => patchContext({ ticker: ticker.trim().toUpperCase() }),
    selectSession: (selectedSessionDate) => patchContext({ selectedSessionDate }),
    setCutoff: (cutoffAt) => patchContext({ cutoffAt }),
    setPeriod: (periodStart, periodEnd) => {
      if (periodStart !== null && periodEnd !== null && periodStart > periodEnd) return;
      patchContext({ periodStart, periodEnd });
    },
    setScenario: (scenario) => patchContext({ scenario }),

    setBriefDate: (briefDate) => set({ briefDate }),
    setDemoMode: (demoMode) => set({ demoMode }),
    setDemoToken: (demoToken) => set({ demoToken: demoToken.trim() }),
    setLiveEndpoint: (liveEndpoint) => set({ liveEndpoint: liveEndpoint.trim() }),
    setCoachStep: (coachStep) => set({ coachStep }),
    setViewSnapshot: (route, date) =>
      set((state) =>
        state.viewSnapshot !== null && state.viewSnapshot.route === route && state.viewSnapshot.date === date
          ? state
          : { viewSnapshot: { route, date } },
      ),
    requestControlFocus: (selector, panel = null) => {
      focusToken += 1;
      set({ focusRequest: { selector, panel, token: focusToken } });
    },
    clearFocusRequest: () => set({ focusRequest: null }),

    applyManifest: (manifest) => {
      if (!manifest) return;
      patchContext({
        dataVersion: manifest.dataVersion,
        taxonomyVersion: manifest.taxonomyVersion,
        claimVersion: manifest.claimVersion,
      });
      set({ dataThrough: manifest.dataThrough });
    },
  };
});
