import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Layout from '../components/Layout';

interface Meeting {
  id: string;
  name: string;
  createdAt: string;
  transcriptName?: string;
  recordingName?: string;
  scores?: any;
}

interface Candidate {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  meetings: Meeting[];
}

export default function CandidateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [meetingName, setMeetingName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchCandidate = async () => {
    try {
      const res = await axios.get(`/api/candidates/${id}`);
      setCandidate(res.data);
    } catch (_) {}
    setLoading(false);
  };

  useEffect(() => { fetchCandidate(); }, [id]);

  const handleCreateMeeting = async () => {
    if (!meetingName.trim()) return;
    setCreating(true);
    setCreateError('');
    try {
      const res = await axios.post(`/api/candidates/${id}/meetings`, { name: meetingName.trim() });
      setShowModal(false);
      setMeetingName('');
      navigate(`/candidates/${id}/meetings/${res.data.id}`);
    } catch (err: any) {
      setCreateError(err.response?.data?.error || 'Failed to create meeting');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (meetingId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm('Delete this meeting and its scores?')) return;
    setDeletingId(meetingId);
    try {
      await axios.delete(`/api/candidates/${id}/meetings/${meetingId}`);
      setCandidate(prev => prev
        ? { ...prev, meetings: prev.meetings.filter(m => m.id !== meetingId) }
        : prev
      );
    } catch (_) {}
    setDeletingId(null);
  };

  if (loading) return <Layout back="/candidates"><div style={styles.empty}>Loading…</div></Layout>;
  if (!candidate) return <Layout back="/candidates"><div style={styles.empty}>Candidate not found</div></Layout>;

  return (
    <Layout back="/candidates" title={candidate.name}>
      <div style={styles.root}>
        {/* Candidate info */}
        <div style={styles.infoCard}>
          <div style={styles.avatar}>{candidate.name[0]?.toUpperCase()}</div>
          <div style={{ flex: 1 }}>
            <h2 style={styles.name}>{candidate.name}</h2>
            <p style={styles.email}>{candidate.email}</p>
          </div>
          <button style={styles.newBtn} onClick={() => setShowModal(true)}>
            + New Meeting
          </button>
        </div>

        {/* Meetings list */}
        {candidate.meetings.length === 0 ? (
          <div style={styles.empty2}>
            <div style={styles.emptyIcon}>📋</div>
            <p style={styles.emptyText}>No meetings yet</p>
            <p style={styles.emptyHint}>Create a meeting to upload a transcript and recording</p>
            <button style={styles.emptyBtn} onClick={() => setShowModal(true)}>
              + New Meeting
            </button>
          </div>
        ) : (
          <div style={styles.meetingList}>
            {candidate.meetings.map(m => {
              const scored = !!m.scores;
              const hasFiles = !!(m.transcriptName || m.recordingName);
              return (
                <div
                  key={m.id}
                  style={styles.meetingRow}
                  onClick={() => navigate(`/candidates/${id}/meetings/${m.id}`)}
                >
                  <div style={styles.meetingIcon}>
                    {scored ? '✅' : hasFiles ? '📁' : '📋'}
                  </div>
                  <div style={styles.meetingInfo}>
                    <div style={styles.meetingName}>{m.name}</div>
                    <div style={styles.meetingMeta}>
                      {new Date(m.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                      {m.transcriptName && <span style={styles.tag}>Transcript</span>}
                      {m.recordingName  && <span style={styles.tag}>Recording</span>}
                      {scored && (
                        <>
                          {m.scores.summary?.cefr && (
                            <span style={{ ...styles.tag, ...styles.cefrTag }}>
                              {m.scores.summary.cefr}
                            </span>
                          )}
                          {m.scores.summary?.eps != null && (
                            <span style={{ ...styles.tag, ...styles.epsTag }}>
                              EPS {m.scores.summary.eps}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  <div style={styles.meetingRight}>
                    {scored && <span style={styles.scoredBadge}>Scored</span>}
                    <button
                      style={styles.deleteBtn}
                      onClick={e => handleDelete(m.id, e)}
                      disabled={deletingId === m.id}
                      title="Delete meeting"
                    >
                      {deletingId === m.id ? '…' : '✕'}
                    </button>
                    <span style={styles.chevron}>›</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create meeting modal */}
      {showModal && (
        <div style={styles.overlay} onClick={() => setShowModal(false)}>
          <div style={styles.modal} onClick={e => e.stopPropagation()}>
            <h3 style={styles.modalTitle}>New Meeting</h3>
            <p style={styles.modalDesc}>Give this meeting a name (e.g. "Interview Round 1")</p>
            <input
              style={styles.input}
              placeholder="Meeting name"
              value={meetingName}
              onChange={e => setMeetingName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleCreateMeeting()}
              autoFocus
            />
            {createError && <div style={styles.error}>{createError}</div>}
            <div style={styles.modalActions}>
              <button style={styles.cancelBtn} onClick={() => { setShowModal(false); setMeetingName(''); }}>
                Cancel
              </button>
              <button style={styles.createBtn} onClick={handleCreateMeeting} disabled={creating || !meetingName.trim()}>
                {creating ? 'Creating…' : 'Create Meeting'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: {},
  empty: { textAlign: 'center', padding: 60, color: '#8b8fa8' },
  infoCard: {
    display: 'flex',
    alignItems: 'center',
    gap: 20,
    background: '#1a1d27',
    border: '1px solid #2e3150',
    borderRadius: 16,
    padding: '20px 24px',
    marginBottom: 24,
  },
  avatar: {
    width: 56, height: 56, borderRadius: 14,
    background: 'linear-gradient(135deg, #6c63ff, #8a84ff)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 22, fontWeight: 700, color: '#fff', flexShrink: 0,
  },
  name: { fontSize: 20, fontWeight: 700, color: '#e8eaf6', marginBottom: 4 },
  email: { fontSize: 14, color: '#8b8fa8' },
  newBtn: {
    marginLeft: 'auto',
    padding: '10px 20px',
    borderRadius: 10,
    border: 'none',
    background: 'linear-gradient(135deg, #6c63ff, #8a84ff)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  meetingList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  meetingRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    padding: '18px 20px',
    background: '#1a1d27',
    border: '1px solid #2e3150',
    borderRadius: 14,
    cursor: 'pointer',
    transition: 'border-color 0.15s',
  },
  meetingIcon: { fontSize: 22, flexShrink: 0 },
  meetingInfo: { flex: 1, minWidth: 0 },
  meetingName: { fontSize: 15, fontWeight: 600, color: '#e8eaf6', marginBottom: 5 },
  meetingMeta: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' as const, fontSize: 12, color: '#8b8fa8' },
  tag: {
    padding: '2px 8px',
    borderRadius: 6,
    background: '#22253a',
    border: '1px solid #2e3150',
    color: '#8b8fa8',
    fontSize: 11,
  },
  cefrTag: { color: '#22c55e', borderColor: '#22c55e44', background: '#22c55e11' },
  epsTag:  { color: '#8a84ff', borderColor: '#8a84ff44', background: '#8a84ff11' },
  meetingRight: { display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 },
  scoredBadge: {
    padding: '4px 10px',
    borderRadius: 20,
    background: '#22c55e11',
    border: '1px solid #22c55e44',
    color: '#22c55e',
    fontSize: 11,
    fontWeight: 600,
  },
  deleteBtn: {
    width: 28, height: 28, borderRadius: 6,
    border: '1px solid #2e3150',
    background: 'transparent',
    color: '#8b8fa8',
    fontSize: 14,
    cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: 0,
  },
  chevron: { fontSize: 20, color: '#8b8fa8' },
  empty2: {
    background: '#1a1d27',
    border: '1px solid #2e3150',
    borderRadius: 16,
    padding: '60px 24px',
    textAlign: 'center',
  },
  emptyIcon: { fontSize: 40, marginBottom: 16 },
  emptyText: { fontSize: 16, fontWeight: 600, color: '#e8eaf6', marginBottom: 8 },
  emptyHint: { fontSize: 13, color: '#8b8fa8', marginBottom: 24 },
  emptyBtn: {
    padding: '11px 24px',
    borderRadius: 10,
    border: 'none',
    background: 'linear-gradient(135deg, #6c63ff, #8a84ff)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  overlay: {
    position: 'fixed', inset: 0,
    background: 'rgba(0,0,0,0.6)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    zIndex: 1000,
  },
  modal: {
    background: '#1a1d27',
    border: '1px solid #2e3150',
    borderRadius: 18,
    padding: 32,
    width: 420,
    maxWidth: '90vw',
  },
  modalTitle: { fontSize: 18, fontWeight: 700, color: '#e8eaf6', marginBottom: 8 },
  modalDesc: { fontSize: 13, color: '#8b8fa8', marginBottom: 20 },
  input: {
    width: '100%',
    padding: '12px 14px',
    borderRadius: 10,
    border: '1px solid #2e3150',
    background: '#0f1117',
    color: '#e8eaf6',
    fontSize: 14,
    outline: 'none',
    boxSizing: 'border-box',
    marginBottom: 12,
    fontFamily: 'inherit',
  },
  error: {
    padding: '10px 14px', borderRadius: 8,
    background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
    color: '#ef4444', fontSize: 13, marginBottom: 12,
  },
  modalActions: { display: 'flex', gap: 10, justifyContent: 'flex-end' },
  cancelBtn: {
    padding: '10px 20px', borderRadius: 10,
    border: '1px solid #2e3150', background: 'transparent',
    color: '#8b8fa8', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit',
  },
  createBtn: {
    padding: '10px 20px', borderRadius: 10,
    border: 'none',
    background: 'linear-gradient(135deg, #6c63ff, #8a84ff)',
    color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
  },
};
