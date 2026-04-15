import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../App';

interface LayoutProps {
  children: React.ReactNode;
  title?: string;
  back?: string;
}

export default function Layout({ children, title, back }: LayoutProps) {
  const { session, setSession } = useApp();
  const navigate = useNavigate();

  const handleLogout = () => {
    setSession(null);
    navigate('/login');
  };

  return (
    <div style={styles.root}>
      <header style={styles.header}>
        <div style={styles.headerInner}>
          <div style={styles.brand}>
            {back && (
              <button style={styles.backBtn} onClick={() => navigate(back)}>
                ← Back
              </button>
            )}
            <div style={styles.logo}>
              <span style={styles.logoIcon}>🎙</span>
              <span style={styles.logoText}>ELSA Scorer</span>
            </div>
            {title && <span style={styles.pageTitle}>{title}</span>}
          </div>
          {session && (
            <div style={styles.headerRight}>
              <span style={styles.envBadge} data-env={session.environment}>
                {session.environment === 'prod' ? '● Production' : '● Staging'}
              </span>
              <span style={styles.userEmail}>{session.email}</span>
              <button style={styles.logoutBtn} onClick={handleLogout}>
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>
      <main style={styles.main}>{children}</main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: { minHeight: '100vh', display: 'flex', flexDirection: 'column' },
  header: {
    background: '#1a1d27',
    borderBottom: '1px solid #2e3150',
    position: 'sticky',
    top: 0,
    zIndex: 100,
  },
  headerInner: {
    maxWidth: 1100,
    margin: '0 auto',
    padding: '0 24px',
    height: 60,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { display: 'flex', alignItems: 'center', gap: 16 },
  logo: { display: 'flex', alignItems: 'center', gap: 8 },
  logoIcon: { fontSize: 22 },
  logoText: { fontSize: 17, fontWeight: 700, color: '#8a84ff' },
  pageTitle: { fontSize: 14, color: '#8b8fa8', borderLeft: '1px solid #2e3150', paddingLeft: 16 },
  headerRight: { display: 'flex', alignItems: 'center', gap: 14 },
  envBadge: {
    fontSize: 12,
    fontWeight: 600,
    padding: '4px 10px',
    borderRadius: 20,
    background: '#22253a',
    color: '#22c55e',
  },
  userEmail: { fontSize: 13, color: '#8b8fa8' },
  logoutBtn: {
    fontSize: 13,
    padding: '6px 14px',
    borderRadius: 8,
    border: '1px solid #2e3150',
    background: 'transparent',
    color: '#8b8fa8',
    transition: 'all 0.2s',
  },
  backBtn: {
    fontSize: 13,
    padding: '6px 12px',
    borderRadius: 8,
    border: 'none',
    background: 'transparent',
    color: '#8a84ff',
    fontWeight: 500,
    transition: 'opacity 0.2s',
  },
  main: { flex: 1, maxWidth: 1100, width: '100%', margin: '0 auto', padding: '32px 24px' },
};
