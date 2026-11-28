import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowUpRight, Command, Menu, Search, X } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { ModeBadge } from '../common/ModeBadge';
import { WalletConnectButton } from '../payment/WalletConnectButton';

interface NavbarProps {
  onOpenQuickAsk: () => void;
}

const APP_LINKS = [
  { to: '/app', label: 'Studio' },
  { to: '/history', label: 'Ledger' },
  { to: '/settings', label: 'Settings' },
];

const LANDING_ANCHORS = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#architecture', label: 'Security' },
];

const pillLink = (active: boolean) =>
  `rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-200 ${
    active
      ? 'bg-white/[0.09] text-ink-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
      : 'text-ink-secondary hover:text-ink-primary'
  }`;

export const Navbar: React.FC<NavbarProps> = ({ onOpenQuickAsk }) => {
  const location = useLocation();
  const isLanding = location.pathname === '/';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <header className="sticky top-0 z-40">
      {/* Soft fade so content slides under the floating bar cleanly */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-canvas via-canvas/80 to-transparent transition-opacity duration-300 ${
          scrolled ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div className="relative mx-auto flex h-[72px] max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <BrandLogo />
          <span className="hidden xl:inline-flex">
            <ModeBadge />
          </span>
        </div>

        {/* Floating pill navigation */}
        <nav
          aria-label="Main navigation"
          className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-0.5 rounded-full border border-white/[0.08] bg-canvas-elevated/60 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_10px_30px_-12px_rgba(0,0,0,0.8)] backdrop-blur-xl lg:flex"
        >
          {isLanding
            ? LANDING_ANCHORS.map((item) => (
                <a key={item.href} href={item.href} className={pillLink(false)}>
                  {item.label}
                </a>
              ))
            : APP_LINKS.map((item) => (
                <NavLink key={item.to} to={item.to} className={({ isActive }) => pillLink(isActive)}>
                  {item.label}
                </NavLink>
              ))}
        </nav>

        {/* Right controls */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenQuickAsk}
            title="Quick Ask (Cmd+K / Ctrl+K)"
            aria-label="Open Quick Ask"
            className="hidden h-9 items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] pl-3 pr-2 text-xs text-ink-secondary transition-colors hover:border-white/20 hover:text-ink-primary md:inline-flex"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Quick ask</span>
            <kbd className="kbd">
              <Command className="h-2.5 w-2.5" />K
            </kbd>
          </button>
          <button
            type="button"
            onClick={onOpenQuickAsk}
            aria-label="Open Quick Ask"
            className="icon-btn h-9 w-9 md:hidden"
          >
            <Search className="h-4 w-4" />
          </button>

          <WalletConnectButton compact={isLanding} />

          {isLanding && (
            <Link to="/app" className="btn-primary btn-sm hidden h-9 lg:inline-flex">
              Open studio
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="icon-btn h-9 w-9 lg:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation sheet */}
      {mobileOpen && (
        <div className="relative px-4 lg:hidden">
          <div className="surface animate-reveal-up rounded-2xl p-2">
            <div className="px-2 pb-2 pt-1">
              <ModeBadge showDetail />
            </div>

            {isLanding && (
              <div className="border-t border-white/[0.06] py-1">
                {LANDING_ANCHORS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-xl px-3 py-2.5 text-sm text-ink-secondary hover:bg-white/[0.04] hover:text-ink-primary"
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            )}

            <div className="border-t border-white/[0.06] py-1">
              {APP_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium ${
                      isActive
                        ? 'bg-white/[0.06] text-ink-primary'
                        : 'text-ink-secondary hover:bg-white/[0.04] hover:text-ink-primary'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span>{item.label}</span>
                      {isActive && <span className="dot bg-accent" />}
                    </>
                  )}
                </NavLink>
              ))}
            </div>

            {!isLanding && (
              <div className="border-t border-white/[0.06] pt-1">
                <Link
                  to="/"
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-xl px-3 py-2.5 text-sm text-ink-muted hover:text-ink-secondary"
                >
                  ← Back to overview
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
