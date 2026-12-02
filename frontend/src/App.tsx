import { useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { ProjectsPage } from './pages/ProjectsPage';
import { OverviewPage } from './pages/OverviewPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { InvestigationsPage } from './pages/InvestigationsPage';
import { RemediationPage } from './pages/RemediationPage';
import { AgentActivityPage } from './pages/AgentActivityPage';
import { healthApi } from './api/client';
import { Button } from './components/ui/Button';

function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center space-y-4">
      <p className="font-mono caption-3 text-[#9B9B9B]">404</p>
      <h1 className="heading-5 text-white">Page not found</h1>
      <p className="body-6 max-w-md text-[#9B9B9B]">
        The requested DevGuard AI route does not exist. Return to the projects workspace.
      </p>
      <Link to="/projects">
        <Button variant="primary">Back to projects</Button>
      </Link>
    </div>
  );
}

export function App() {
  const [dbConnected, setDbConnected] = useState<boolean | null>(null);

  useEffect(() => {
    healthApi
      .checkDatabase()
      .then(() => setDbConnected(true))
      .catch(() => setDbConnected(false));
  }, []);

  return (
    <BrowserRouter>
      <AppShell dbConnected={dbConnected}>
        <Routes>
          <Route path="/" element={<Navigate to="/projects" replace />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/overview" element={<OverviewPage />} />
          <Route path="/monitoring" element={<MonitoringPage />} />
          <Route path="/investigations" element={<InvestigationsPage />} />
          <Route path="/remediation" element={<RemediationPage />} />
          <Route path="/agent-activity" element={<AgentActivityPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}

export default App;
