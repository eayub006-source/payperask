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
    <div className="flex min-h-screen flex-col bg-canvas text-ink-primary">
      <Navbar onOpenQuickAsk={() => setQuickAskOpen(true)} />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <QuickAskModal open={quickAskOpen} onClose={() => setQuickAskOpen(false)} />
    </div>
  );
};
