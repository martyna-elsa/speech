import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Layout from '../components/Layout';

interface Candidate {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  scores: any;
  transcriptName?: string;
  recordingName?: string;
}

export default function CandidatesPage() {
  const navigate = useNavigate();
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', email: '' });
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const fetchCandidates = async () => {
    try {
      const res = await axios.get('/api/candidates');
      setCandidates(res.data);
    } catch (_) {}
    setLoading(false);
  };

  useEffect(() => { fetchCandidates(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const res = await axios.post('/api/candidates', form);
      setCandidates(c => [res.data, ...c]);
      setForm({ name: '', email: '' });
      setShowForm(false);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create candidate');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Delete this candidate?')) return;
    try {
      await axios.delete(`/api/candidates/${id}`);
      setCandidates(c => c.filter(x => x.id !== id));
    } catch (_) {}
  };

  const getStatus = (c: Candidate) => {
    if (c.scores) return { label: 'Scored', color: '#22c55e' };
    if (c.transcriptName && c.recordingName) return { label: 'Ready to Score', color: '#6c63ff' };
    if (c.transcriptName || c.recordingName) return { label: 'Files Partial', color: '#f59e0b' };
    return { label: 'No Files', color: '#8b8fa8' };
  };

  return (
    <Layout title="Candidates">
      <div style={styles.topBar}>
        <div>
          <h2 style={styles.heading}>Candidates</h2>
          <p style={styles.subheading}>{candidates.length} candidate{candidates.length !== 1 ? 's' : ''}</p>
        </div>
        <button style={styles.addBtn} onClick={() => setShowForm(true)}>
          + Add Candidate
        </button>
      </div>

      {showForm && (
        <div style={styles.formCard}>
          <h3 style={styles.formTitle}>New Candidate</h3>
          <form onSubmit={handleCreate} style={styles.form}>
            <div style={styles.formRow}>
              <div style={styles.field}>
                <label style={styles.label}>Full Name</label>
                <input
                  required
                  placeholder="Jane Smith"
                  style={styles.input}
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Email</label>
                <input
                  type="email"
                  required
                  placeholder="jane@example.com"
                  style={styles.input}
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                />
              </div>
            </div>
            {error && <div style={styles.error}>{error}</div>}
            <div style={styles.formActions}>
              <button type="button" style={styles.cancelBtn} onClick={() => { setShowForm(false); setError(''); }}>
                Cancel
              </button>
              <button type="submit" disabled={creating} style={styles.createBtn}>
                {creating ? 'Creating…' : 'Create Candidate'}
              </button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div style={styles.empty}>Loading…</div>
      ) : candidates.length === 0 ? (
        <div style={styles.emptyState}>
          <div style={styles.emptyIcon}>👤</div>
          <p style={styles.emptyText}>No candidates yet</p>
          <p style={styles.emptySubtext}>Add your first candidate to get started</p>
        </div>
      ) : (
        <div style={styles.grid}>
          {candidates.map(c => {
            const status = getStatus(c);
            const eps = c.scores?.summary?.eps;
            return (
              <div key={c.id} style={styles.card} onClick={() => navigate(`/candidates/${c.id}`)}>
                <div style={styles.cardHeader}>
                  <div style={styles.avatar}>{c.name[0]?.toUpperCase()}</div>
                  <div>
                    <div style={styles.candidateName}>{c.name}</div>
                    <div style={styles.candidateEmail}>{c.email}</div>
                  </div>
                  <button
                    style={styles.deleteBtn}
                    onClick={(e) => handleDelete(c.id, e)}
                    title="Delete"
                  >✕</button>
                </div>
                <div style={styles.cardFooter}>
                  <span style={{ ...styles.badge, color: status.color, borderColor: status.color + '44', background: status.color + '11' }}>
                    {status.label}
                  </span>
                  {eps !== null && eps !== undefined && (
                    <span style={styles.epsScore}>EPS {eps}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Layout>
  );
}

const styles: Record<string, React.CSSProperties> = {
  topBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32 },
  heading: { fontSize: 26, fontWeight: 700, color: '#e8eaf6' },
  subheading: { fontSize: 14, color: '#8b8fa8', marginTop: 4 },
  addBtn: {
    padding: '10px 20px',
    borderRadius: 10,
    border: 'none',
    background: 'linear-gradient(135deg, #6c63ff, #8a84ff)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
  },
  formCard: {
    background: '#1a1d27',
    border: '1px solid #2e3150',
    borderRadius: 16,
    padding: 28,
    marginBottom: 28,
  },
  formTitle: { fontSize: 16, fontWeight: 600, marginBottom: 20, color: '#e8eaf6' },
  form: { display: 'flex', flexDirection: 'column', gap: 16 },
  formRow: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 },
  field: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: { fontSize: 12, fontWeight: 500, color: '#8b8fa8', textTransform: 'uppercase', letterSpacing: '0.5px' },
  input: {
    padding: '11px 14px',
    borderRadius: 8,
    border: '1px solid #2e3150',
    background: '#0f1117',
    color: '#e8eaf6',
    fontSize: 14,
    outline: 'none',
  },
  formActions: { display: 'flex', justifyContent: 'flex-end', gap: 12 },
  cancelBtn: { padding: '10px 18px', borderRadius: 8, border: '1px solid #2e3150', background: 'transparent', color: '#8b8fa8', fontSize: 14 },
  createBtn: {
    padding: '10px 20px',
    borderRadius: 8,
    border: 'none',
    background: 'linear-gradient(135deg, #6c63ff, #8a84ff)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
  },
  error: { padding: '10px 14px', borderRadius: 8, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444', fontSize: 13 },
  empty: { textAlign: 'center', padding: 60, color: '#8b8fa8' },
  emptyState: { textAlign: 'center', padding: '80px 20px' },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyText: { fontSize: 18, fontWeight: 600, color: '#e8eaf6', marginBottom: 8 },
  emptySubtext: { fontSize: 14, color: '#8b8fa8' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 },
  card: {
    background: '#1a1d27',
    border: '1px solid #2e3150',
    borderRadius: 14,
    padding: 20,
    cursor: 'pointer',
    transition: 'border-color 0.2s, transform 0.1s',
  },
  cardHeader: { display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 16, position: 'relative' },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    background: 'linear-gradient(135deg, #6c63ff, #8a84ff)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 18,
    fontWeight: 700,
    color: '#fff',
    flexShrink: 0,
  },
  candidateName: { fontSize: 15, fontWeight: 600, color: '#e8eaf6', marginBottom: 2 },
  candidateEmail: { fontSize: 13, color: '#8b8fa8' },
  deleteBtn: {
    position: 'absolute',
    top: 0,
    right: 0,
    background: 'transparent',
    border: 'none',
    color: '#8b8fa8',
    fontSize: 16,
    padding: 4,
    lineHeight: 1,
  },
  cardFooter: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  badge: {
    fontSize: 12,
    fontWeight: 600,
    padding: '4px 10px',
    borderRadius: 20,
    border: '1px solid',
  },
  epsScore: {
    fontSize: 13,
    fontWeight: 700,
    color: '#8a84ff',
  },
};
