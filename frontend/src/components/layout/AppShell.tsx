import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Cpu,
  Database,
  FolderSimple,
  GitBranch,
  Heartbeat,
  List,
  Pulse,
  ShieldCheck,
  Wrench,
  X,
} from '@phosphor-icons/react';

interface AppShellProps {
  children: ReactNode;
  dbConnected: boolean | null;
}

const NAV_ITEMS = [
  { to: '/overview', label: 'Overview', icon: Pulse },
  { to: '/projects', label: 'Projects', icon: FolderSimple },
  { to: '/monitoring', label: 'Monitoring', icon: Heartbeat },
  { to: '/investigations', label: 'AI Investigations', icon: Cpu },
  { to: '/remediation', label: 'Remediation', icon: Wrench },
  { to: '/agent-activity', label: 'Agent Activity', icon: GitBranch },
];

export function AppShell({ children, dbConnected }: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#000000] text-white">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-[#000000] button-sm"
      >
        Skip to content
      </a>

      <div className="mx-auto flex min-h-screen max-w-[1440px] flex-col md:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col justify-between bg-[#181818] p-4 md:flex">
          <div className="space-y-6">
            <Link
              to="/"
              className="flex items-center gap-3 px-2 py-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#272727] bg-[#1F1F1F]">
                <ShieldCheck size={16} weight="bold" className="text-white" />
              </div>
              <div>
                <p className="title-4 text-white">DevGuard AI</p>
                <p className="caption-5 text-[#9B9B9B]">SRE platform</p>
              </div>
            </Link>

            <nav aria-label="Primary navigation" className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg border px-3 py-2 title-4 transition-[background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                        isActive
                          ? 'border-[#313131] bg-[#272727] text-white'
                          : 'border-transparent text-[#9B9B9B] hover:bg-[#1F1F1F] hover:text-white'
                      }`
                    }
                  >
                    <Icon size={16} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="rounded-xl border border-[#272727] bg-[#131209] p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database size={16} className="text-[#9B9B9B]" />
                <span className="caption-3 text-white">PostgreSQL store</span>
              </div>
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  dbConnected === null
                    ? 'bg-[#737373]'
                    : dbConnected
                      ? 'bg-[#10B981]'
                      : 'bg-[#EF4444]'
                }`}
              />
            </div>
            <p className="caption-5 mt-1 text-[#9B9B9B]">
              {dbConnected === null
                ? 'Checking database connection'
                : dbConnected
                  ? 'Connected to Express API'
                  : 'Database unavailable'}
            </p>
          </div>
        </aside>

        {/* Mobile Header */}
        <header className="flex items-center justify-between bg-[#181818] px-4 py-3 md:hidden">
          <div className="flex items-center gap-2">
            <ShieldCheck size={20} weight="bold" className="text-white" />
            <span className="title-3 text-white">DevGuard AI</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="rounded-lg border border-[#272727] bg-[#1F1F1F] p-2 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 cursor-pointer"
          >
            {mobileMenuOpen ? <X size={18} /> : <List size={18} />}
          </button>
        </header>

        {/* Mobile Full Height Menu */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-40 flex flex-col justify-between bg-[#181818]/95 p-6 backdrop-blur-md md:hidden">
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={20} weight="bold" className="text-white" />
                  <span className="title-2 text-white">DevGuard AI</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg border border-[#272727] bg-[#1F1F1F] p-2 text-white cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              <nav aria-label="Mobile navigation" className="space-y-2">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-lg border px-3 py-3 title-3 ${
                          isActive
                            ? 'border-[#313131] bg-[#272727] text-white'
                            : 'border-transparent text-[#9B9B9B]'
                        }`
                      }
                    >
                      <Icon size={20} />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </nav>
            </div>
          </div>
        ) : null}

        {/* Main Content */}
        <main id="main-content" className="flex-1 p-4 md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
