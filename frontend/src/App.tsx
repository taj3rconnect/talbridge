import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './pages/Dashboard';
import { Connections } from './pages/Connections';
import { ApiKeys } from './pages/ApiKeys';
import { Playground } from './pages/Playground';
import { Docs } from './pages/Docs';
import { Usage } from './pages/Usage';
import { Providers } from './pages/Providers';
import { AtsTest } from './pages/AtsTest';
import { useTheme } from './hooks/useTheme';
import { useEffect } from 'react';

// Landing page is served as static HTML — redirect browser to it
function RedirectToLanding() {
  useEffect(() => { window.location.href = '/landing.html'; }, []);
  return null;
}

function AppLayout() {
  const { isDark, toggle } = useTheme();

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-primary)' }}>
      <Sidebar isDark={isDark} toggleTheme={toggle} />
      <main className="min-h-screen" style={{ marginLeft: '240px' }}>
        <Routes>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/connections" element={<Connections />} />
          <Route path="/api-keys" element={<ApiKeys />} />
          <Route path="/playground" element={<Playground />} />
          <Route path="/docs" element={<Docs />} />
          <Route path="/usage" element={<Usage />} />
          <Route path="/providers" element={<Providers />} />
          <Route path="/test" element={<AtsTest />} />
          <Route path="*" element={<Navigate to="/dashboard" />} />
        </Routes>
      </main>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RedirectToLanding />} />
        <Route path="/*" element={<AppLayout />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
