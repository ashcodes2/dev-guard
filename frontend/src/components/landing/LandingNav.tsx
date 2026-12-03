import { useState } from 'react';
import { Link } from 'react-router-dom';
import { List, ShieldCheck, X } from '@phosphor-icons/react';
import { Button } from '../ui/Button';

const NAV_LINKS = [
  { href: '#preview', label: 'Preview' },
  { href: '#capabilities', label: 'Capabilities' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#faq', label: 'FAQ' },
];

export function LandingNav() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <header className="sticky top-4 z-40 mx-auto max-w-[920px] px-4">
        <nav
          aria-label="Landing navigation"
          className="flex items-center justify-between gap-4 rounded-2xl border border-[#272727] bg-[#181818]/85 px-4 py-2.5 backdrop-blur-md"
        >
          <Link
            to="/"
            className="flex items-center gap-2.5 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-lg"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#272727] bg-[#1F1F1F]">
              <ShieldCheck size={16} weight="bold" className="text-white" />
            </span>
            <span className="title-4 text-white">DevGuard AI</span>
          </Link>

          <div className="hidden items-center gap-6 md:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="body-5 text-[#9B9B9B] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded"
              >
                {link.label}
              </a>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Link to="/projects" className="hidden sm:inline-flex">
              <Button variant="primary" size="sm">
                Open workspace
              </Button>
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#272727] bg-[#1F1F1F] text-white transition-colors duration-200 hover:bg-[#272727] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 md:hidden cursor-pointer"
            >
              <span className="transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
                {menuOpen ? <X size={16} /> : <List size={16} />}
              </span>
            </button>
          </div>
        </nav>
      </header>

      {menuOpen ? (
        <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#000000]/95 p-6 backdrop-blur-lg md:hidden">
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck size={16} weight="bold" className="text-white" />
                <span className="title-3 text-white">DevGuard AI</span>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#272727] bg-[#1F1F1F] text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col gap-4">
              {NAV_LINKS.map((link, idx) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  style={{ transitionDelay: `${Math.min(idx * 60, 240)}ms` }}
                  className="title-2 text-[#E5E5E5] py-2 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </div>

          <Link to="/projects" onClick={() => setMenuOpen(false)}>
            <Button variant="primary" className="w-full">
              Open workspace
            </Button>
          </Link>
        </div>
      ) : null}
    </>
  );
}
