import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { fetchManifest } from './engine/manifest';
import { useContextStore } from './store/contextStore';
import { BriefScreen } from './screens/BriefScreen';
import { StockScreen } from './screens/StockScreen';
import { MethodScreen } from './screens/MethodScreen';
import { ImportScreen } from './screens/ImportScreen';

export default function App() {
  const applyManifest = useContextStore((state) => state.applyManifest);
  const setDemoMode = useContextStore((state) => state.setDemoMode);
  const setCoachStep = useContextStore((state) => state.setCoachStep);

  useEffect(() => {
    let cancelled = false;
    void fetchManifest().then((manifest) => {
      if (!cancelled) applyManifest(manifest);
    });
    return () => {
      cancelled = true;
    };
  }, [applyManifest]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('demo') === '1') {
      setDemoMode(true);
      setCoachStep(0);
    }
  }, [setDemoMode, setCoachStep]);

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<BriefScreen />} />
          <Route path="stock/:ticker" element={<StockScreen />} />
          <Route path="method" element={<MethodScreen />} />
          <Route path="import" element={<ImportScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
