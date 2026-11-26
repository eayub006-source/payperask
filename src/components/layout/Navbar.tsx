import React, { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowUpRight, Clock, Menu, MessageSquare, SlidersHorizontal, X } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { ModeBadge } from '../common/ModeBadge';
import { WalletConnectButton } from '../payment/WalletConnectButton';

const APP_LINKS = [
  { to: '/app', label: 'Workspace', icon: MessageSquare },
  { to: '/history', label: 'History', icon: Clock },
  { to: '/settings', label: 'Settings', icon: SlidersHorizontal },
];

export const Navbar: React.FC = () => {
  const location = useLocation();
  const isLanding = location.pathname === '/';
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-canvas/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <BrandLogo />
          <span className="hidden min-[380px]:inline-flex">
            <ModeBadge />
          </span>
        </div>

        {/* Desktop navigation */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
          {isLanding ? (
            <>
              <a
                href="#how-it-works"
                className="rounded-lg px-3 py-1.5 text-sm text-ink-secondary transition-colors hover:text-ink-primary"
              >
                How it works
              </a>
              <a
                href="#pricing"
                className="rounded-lg px-3 py-1.5 text-sm text-ink-secondary transition-colors hover:text-ink-primary"
              >
                Pricing
              </a>
              <a
                href="#architecture"
                className="rounded-lg px-3 py-1.5 text-sm text-ink-secondary transition-colors hover:text-ink-primary"
              >
                Stack
              </a>
              <span className="mx-2 h-4 w-px bg-border-subtle" />
              <Link
                to="/history"
                className="rounded-lg px-3 py-1.5 text-sm text-ink-secondary transition-colors hover:text-ink-primary"
              >
                Demo History
              </Link>
              <Link
                to="/settings"
                className="rounded-lg px-3 py-1.5 text-sm text-ink-secondary transition-colors hover:text-ink-primary"
              >
                Settings
              </Link>
            </>
          ) : (
            APP_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-canvas-panel text-ink-primary border border-border'
                        : 'text-ink-secondary hover:text-ink-primary hover:bg-canvas-elevated border border-transparent'
                    }`
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </NavLink>
              );
            })
          )}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <WalletConnectButton compact={isLanding} />
          {isLanding && (
            <Link
              to="/app"
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-canvas transition-colors hover:bg-accent-hover"
            >
              Open Workspace
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        {/* Mobile menu button */}
        <div className="flex items-center gap-2 md:hidden">
          <WalletConnectButton compact />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-canvas-elevated text-ink-secondary hover:text-ink-primary"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="border-t border-border-subtle bg-canvas-elevated px-4 py-3 md:hidden">
          <div className="mb-2 flex items-center justify-between min-[380px]:hidden">
            <ModeBadge />
          </div>
          <div className="flex flex-col gap-1">
            {isLanding && (
              <div className="mb-2 flex flex-col gap-1 border-b border-border-subtle pb-2">
                <a
                  href="#how-it-works"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm text-ink-secondary hover:text-ink-primary"
                >
                  How it works
                </a>
                <a
                  href="#pricing"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm text-ink-secondary hover:text-ink-primary"
                >
                  Pricing
                </a>
                <a
                  href="#architecture"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm text-ink-secondary hover:text-ink-primary"
                >
                  Stack
                </a>
              </div>
            )}
            {APP_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isActive
                        ? 'bg-canvas-panel text-ink-primary border border-border'
                        : 'text-ink-secondary hover:text-ink-primary'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              );
            })}
            {!isLanding && (
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                className="mt-1 rounded-lg px-3 py-2 text-xs text-ink-muted hover:text-ink-secondary"
              >
                Back to overview
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
