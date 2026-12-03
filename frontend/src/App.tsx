import { Component, useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Link, Outlet, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { LandingPage } from './pages/LandingPage';
import { LegalPage } from './pages/LegalPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { OverviewPage } from './pages/OverviewPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { InvestigationsPage } from './pages/InvestigationsPage';
import { RemediationPage } from './pages/RemediationPage';
import { AgentActivityPage } from './pages/AgentActivityPage';
import { healthApi } from './api/client';
import { Button } from './components/ui/Button';

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Unexpected application error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#000000] p-6 text-center text-white space-y-4">
          <h1 className="heading-5 text-white">Application error</h1>
          <p className="body-6 max-w-md text-[#9B9B9B]">{this.state.message}</p>
          <Button variant="primary" onClick={() => window.location.reload()}>
            Reload page
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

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

function ConsoleLayout({ dbConnected }: { dbConnected: boolean | null }) {
  return (
    <AppShell dbConnected={dbConnected}>
      <Outlet />
    </AppShell>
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
    <AppErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/privacy" element={<LegalPage type="privacy" />} />
          <Route path="/terms" element={<LegalPage type="terms" />} />
          <Route element={<ConsoleLayout dbConnected={dbConnected} />}>
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/overview" element={<OverviewPage />} />
            <Route path="/monitoring" element={<MonitoringPage />} />
            <Route path="/investigations" element={<InvestigationsPage />} />
            <Route path="/remediation" element={<RemediationPage />} />
            <Route path="/agent-activity" element={<AgentActivityPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}

export default App;
