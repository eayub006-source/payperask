import React, { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { QuickAskModal } from '../common/QuickAskModal';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

export const AppShell: React.FC = () => {
  const [quickAskOpen, setQuickAskOpen] = useState(false);

  useEffect(() => {
    const handleGlobalShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickAskOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalShortcut);
    return () => window.removeEventListener('keydown', handleGlobalShortcut);
  }, []);

  return (
    <div className="relative flex min-h-screen flex-col bg-canvas text-ink-primary">
      {/* Global film grain */}
      <div aria-hidden="true" className="grain pointer-events-none fixed inset-0 z-[60]" />

      <Navbar onOpenQuickAsk={() => setQuickAskOpen(true)} />
      <main className="relative flex-1">
        <Outlet />
      </main>
      <Footer />
      <QuickAskModal open={quickAskOpen} onClose={() => setQuickAskOpen(false)} />
    </div>
  );
};
