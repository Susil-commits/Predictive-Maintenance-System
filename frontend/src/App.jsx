/**
 * App.jsx  –  PMS Root Router
 * ============================
 * Handles routing between: Landing → Login → Admin | Dashboard
 * No external router library needed (simple state machine).
 */
import React, { useState, useEffect } from 'react';
import LandingPage   from './pages/LandingPage';
import GuidePage     from './pages/GuidePage';
import LoginPage     from './pages/LoginPage';
import AdminPage     from './pages/AdminPage';
import DashboardPage from './pages/DashboardPage';
import { getSession, isLoggedIn } from './auth';

/**
 * Pages: 'landing' | 'guide' | 'login' | 'admin' | 'dashboard'
 */
function resolveInitialPage() {
  if (typeof window !== 'undefined' && window.location.hash === '#guide') {
    return 'guide';
  }
  if (!isLoggedIn()) return 'landing';
  const session = getSession();
  return session?.role === 'admin' ? 'admin' : 'dashboard';
}

export default function App() {
  const [page, setPage] = useState(resolveInitialPage);

  // Handle browser back/forward — keep state in sync with hash
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      if (hash === '#guide') {
        setPage('guide');
      } else if (hash === '#login') {
        setPage('login');
      } else if (hash === '#admin') {
        if (isLoggedIn() && getSession()?.role === 'admin') setPage('admin');
        else setPage(isLoggedIn() ? 'dashboard' : 'login');
      } else if (hash === '#dashboard') {
        if (isLoggedIn()) setPage('dashboard');
        else setPage('login');
      } else {
        setPage(resolveInitialPage());
      }
    };

    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const goTo = (p) => {
    window.location.hash = p;
    setPage(p);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLoginSuccess = (session) => {
    if (session.role === 'admin') goTo('admin');
    else goTo('dashboard');
  };

  const handleLogout = () => {
    goTo('landing');
  };

  switch (page) {
    case 'guide':
      return (
        <GuidePage
          onBack={() => goTo(resolveInitialPage() === 'guide' ? (isLoggedIn() ? (getSession()?.role === 'admin' ? 'admin' : 'dashboard') : 'landing') : resolveInitialPage())}
          onNavigateAuth={() => goTo(isLoggedIn() ? (getSession()?.role === 'admin' ? 'admin' : 'dashboard') : 'login')}
        />
      );
    case 'login':
      return (
        <LoginPage
          onLoginSuccess={handleLoginSuccess}
          onBack={() => goTo('landing')}
        />
      );
    case 'admin':
      return (
        <AdminPage onLogout={handleLogout} onNavigateGuide={() => goTo('guide')} />
      );
    case 'dashboard':
      return (
        <DashboardPage onLogout={handleLogout} onNavigateGuide={() => goTo('guide')} />
      );
    case 'landing':
    default:
      return (
        <LandingPage onNavigateLogin={() => goTo('login')} onNavigateGuide={() => goTo('guide')} />
      );
  }
}
