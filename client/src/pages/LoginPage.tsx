import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useApp } from '../App';

export default function LoginPage() {
  const { setSession } = useApp();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '', environment: 'staging' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await axios.post('/api/auth/login', form);
      setSession({ ...res.data, email: form.email });
      navigate('/candidates');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Login failed. Check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.root}>
      <div style={styles.card}>
        <div style={styles.cardHeader}>
          <div style={styles.icon}>🎙</div>
          <h1 style={styles.title}>ELSA Speech Scorer</h1>
          <p style={styles.subtitle}>Sign in to start scoring candidates</p>
        </div>

        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.field}>
            <label style={styles.label}>Email</label>
            <input
              type="email"
              required
              placeholder="you@example.com"
              style={styles.input}
              value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
            />
          </div>

          <div style={styles.field}>
            <label style={styles.label}>Password</label>
            <input
              type="password"
              required
              placeholder="••••••••"
              style={styles.input}
              value={form.password}
              onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
            />
          </div>

          <div style={styles.field}>
            <label style={styles.label}>Environment</label>
            <div style={styles.envToggle}>
              {(['staging', 'prod'] as const).map(env => (
                <button
                  key={env}
                  type="button"
                  style={{
                    ...styles.envBtn,
                    ...(form.environment === env ? styles.envBtnActive : {}),
                  }}
                  onClick={() => setForm(f => ({ ...f, environment: env }))}
                >
                  {env === 'staging' ? '🧪 Staging' : '🚀 Production'}
                </button>
              ))}
            </div>
          </div>

          {error && <div style={styles.error}>{error}</div>}

          <button type="submit" disabled={loading} style={styles.submitBtn}>
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <p style={styles.footer}>
          Are you an applicant?{' '}
          <a href="/apply" style={styles.footerLink}>Submit a recording</a>
        </p>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'radial-gradient(ellipse at 50% 0%, #1e1a4a 0%, #0f1117 60%)',
    padding: 24,
  },
  card: {
    background: '#1a1d27',
    border: '1px solid #2e3150',
    borderRadius: 20,
    padding: '48px 40px',
    width: '100%',
    maxWidth: 420,
    boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
  },
  cardHeader: { textAlign: 'center', marginBottom: 36 },
  icon: { fontSize: 48, marginBottom: 12 },
  title: { fontSize: 24, fontWeight: 700, color: '#e8eaf6', marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#8b8fa8' },
  form: { display: 'flex', flexDirection: 'column', gap: 20 },
  field: { display: 'flex', flexDirection: 'column', gap: 8 },
  label: { fontSize: 13, fontWeight: 500, color: '#8b8fa8', textTransform: 'uppercase', letterSpacing: '0.5px' },
  input: {
    padding: '12px 16px',
    borderRadius: 10,
    border: '1px solid #2e3150',
    background: '#0f1117',
    color: '#e8eaf6',
    fontSize: 15,
    outline: 'none',
    transition: 'border-color 0.2s',
  },
  envToggle: { display: 'flex', gap: 10 },
  envBtn: {
    flex: 1,
    padding: '10px',
    borderRadius: 10,
    border: '1px solid #2e3150',
    background: '#0f1117',
    color: '#8b8fa8',
    fontSize: 14,
    fontWeight: 500,
    transition: 'all 0.2s',
  },
  envBtnActive: {
    border: '1px solid #6c63ff',
    background: 'rgba(108,99,255,0.15)',
    color: '#8a84ff',
  },
  error: {
    padding: '12px 16px',
    borderRadius: 10,
    background: 'rgba(239,68,68,0.1)',
    border: '1px solid rgba(239,68,68,0.3)',
    color: '#ef4444',
    fontSize: 14,
  },
  submitBtn: {
    padding: '14px',
    borderRadius: 10,
    border: 'none',
    background: 'linear-gradient(135deg, #6c63ff, #8a84ff)',
    color: '#fff',
    fontSize: 15,
    fontWeight: 600,
    marginTop: 4,
    transition: 'opacity 0.2s, transform 0.1s',
  },
  footer: { fontSize: 13, color: '#8b8fa8', textAlign: 'center', marginTop: 24 },
  footerLink: { color: '#8a84ff', textDecoration: 'none', fontWeight: 500 },
};
