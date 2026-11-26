import React, { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowUpRight, Command, Menu, X } from 'lucide-react';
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

export const Navbar: React.FC<NavbarProps> = ({ onOpenQuickAsk }) => {
  const location = useLocation();
  const isLanding = location.pathname === '/';
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-canvas/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-4">
          <BrandLogo />
          <span className="hidden min-[390px]:inline-flex">
            <ModeBadge />
          </span>
        </div>

        {/* Desktop navigation */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Main navigation">
          {isLanding ? (
            <>
              <a
                href="#how-it-works"
                className="text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
              >
                Protocol
              </a>
              <a
                href="#pricing"
                className="text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
              >
                0.20 USDC
              </a>
              <a
                href="#architecture"
                className="text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
              >
                Architecture
              </a>
              <span className="h-3.5 w-px bg-border" />
              <Link
                to="/history"
                className="text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
              >
                Ledger
              </Link>
              <Link
                to="/settings"
                className="text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
              >
                Settings
              </Link>
            </>
          ) : (
            APP_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `relative py-5 text-xs font-medium tracking-wide transition-colors ${
                    isActive
                      ? 'text-ink-primary after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-accent'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))
          )}
        </nav>

        {/* Desktop right controls */}
        <div className="hidden md:flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenQuickAsk}
            title="Quick Ask (Cmd+K / Ctrl+K)"
            className="inline-flex items-center gap-2 border border-border bg-canvas-elevated px-2.5 py-1.5 font-mono text-[11px] text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
          >
            <span>Quick Ask</span>
            <kbd className="inline-flex items-center gap-0.5 border border-border-subtle bg-canvas px-1.5 py-0.5 text-[10px] text-ink-muted">
              <Command className="h-2.5 w-2.5" />K
            </kbd>
          </button>

          <WalletConnectButton compact={isLanding} />

          {isLanding && (
            <Link
              to="/app"
              className="inline-flex items-center gap-1.5 bg-accent px-3.5 py-1.5 font-display text-xs font-semibold text-canvas transition-colors hover:bg-accent-hover"
            >
              Enter Studio
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        {/* Mobile controls */}
        <div className="flex items-center gap-1.5 md:hidden">
          <button
            type="button"
            onClick={onOpenQuickAsk}
            aria-label="Open Quick Ask"
            className="inline-flex h-8 items-center border border-border bg-canvas-elevated px-2 font-mono text-[10px] uppercase tracking-wider text-ink-secondary hover:text-ink-primary"
          >
            Ask
          </button>
          <WalletConnectButton compact />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="inline-flex h-8 w-8 items-center justify-center border border-border bg-canvas-elevated text-ink-secondary hover:text-ink-primary"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="border-t border-border bg-canvas-elevated px-4 py-4 md:hidden animate-reveal-up">
          <div className="mb-3 flex items-center justify-between min-[390px]:hidden">
            <ModeBadge />
          </div>

          <div className="flex flex-col divide-y divide-border-subtle">
            {isLanding && (
              <div className="flex flex-col gap-1 pb-3">
                <a
                  href="#how-it-works"
                  onClick={() => setMobileOpen(false)}
                  className="py-2 text-sm text-ink-secondary hover:text-ink-primary"
                >
                  Protocol Flow
                </a>
                <a
                  href="#pricing"
                  onClick={() => setMobileOpen(false)}
                  className="py-2 text-sm text-ink-secondary hover:text-ink-primary"
                >
                  0.20 USDC Metering
                </a>
                <a
                  href="#architecture"
                  onClick={() => setMobileOpen(false)}
                  className="py-2 text-sm text-ink-secondary hover:text-ink-primary"
                >
                  Architecture
                </a>
              </div>
            )}

            <div className="flex flex-col gap-1 py-2">
              {APP_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center justify-between py-2.5 font-display text-sm font-medium ${
                      isActive ? 'text-accent' : 'text-ink-secondary hover:text-ink-primary'
                    }`
                  }
                >
                  <span>{item.label}</span>
                  <span className="font-mono text-[10px] text-ink-muted">→</span>
                </NavLink>
              ))}
            </div>

            {!isLanding && (
              <div className="pt-2">
                <Link
                  to="/"
                  onClick={() => setMobileOpen(false)}
                  className="block py-2 font-mono text-xs uppercase tracking-wider text-ink-muted hover:text-ink-secondary"
                >
                  ← Product Overview
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
