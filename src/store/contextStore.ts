import { create } from 'zustand';
import {
  computeContextKey,
  UNAVAILABLE,
  type AnalyticalContext,
  type Locale,
} from '../engine/context';
import type { Manifest } from '../engine/manifest';

export interface ContextStore extends AnalyticalContext {
  briefDate: string | null;
  demoMode: boolean;
  dataThrough: string | null;
  demoToken: string;
  liveEndpoint: string;
  coachStep: number;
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
