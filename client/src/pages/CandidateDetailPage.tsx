import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import Layout from '../components/Layout';
import { useApp } from '../App';
import ScoreCard from '../components/ScoreCard';

interface Candidate {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  transcriptPath?: string;
  transcriptName?: string;
  recordingPath?: string;
  recordingName?: string;
  scores?: any;
}

export default function CandidateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { session } = useApp();
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [loading, setLoading] = useState(true);
  const [scoring, setScoring] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [scoreError, setScoreError] = useState('');
  const transcriptRef = useRef<HTMLInputElement>(null);
  const recordingRef = useRef<HTMLInputElement>(null);

  const fetchCandidate = async () => {
    try {
      const res = await axios.get(`/api/candidates/${id}`);
      setCandidate(res.data);
    } catch (_) {}
    setLoading(false);
  };

  useEffect(() => { fetchCandidate(); }, [id]);

  const handleUpload = async () => {
    const transcript = transcriptRef.current?.files?.[0];
    const recording = recordingRef.current?.files?.[0];
    if (!transcript && !recording) return;

    setError('');
    setUploading(true);
    const form = new FormData();
    if (transcript) form.append('transcript', transcript);
    if (recording) form.append('recording', recording);

    try {
      const res = await axios.post(`/api/scoring/upload/${id}`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setCandidate(res.data);
      if (transcriptRef.current) transcriptRef.current.value = '';
      if (recordingRef.current) recordingRef.current.value = '';
    } catch (err: any) {
      setError(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleScore = async () => {
    if (!session) return;
    setScoreError('');
    setScoring(true);
    try {
      const res = await axios.post(`/api/scoring/score/${id}`, {
        sessionToken: session.sessionToken,
        scoringUrl: session.scoringUrl,
      });
      setCandidate(res.data.candidate);
    } catch (err: any) {
      const errData = err.response?.data;
      setScoreError(errData?.error || errData?.hint || 'Scoring failed');
    } finally {
      setScoring(false);
    }
  };

  if (loading) return <Layout back="/candidates"><div style={styles.empty}>Loading…</div></Layout>;
  if (!candidate) return <Layout back="/candidates"><div style={styles.empty}>Candidate not found</div></Layout>;

  const canScore = !!(candidate.transcriptPath && candidate.recordingPath);
  const hasScores = !!candidate.scores;

  return (
    <Layout back="/candidates" title={candidate.name}>
      <div style={styles.root}>
        {/* Candidate info */}
        <div style={styles.infoCard}>
          <div style={styles.avatar}>{candidate.name[0]?.toUpperCase()}</div>
          <div>
            <h2 style={styles.name}>{candidate.name}</h2>
            <p style={styles.email}>{candidate.email}</p>
          </div>
        </div>

        <div style={styles.columns}>
          {/* Left: Upload files */}
          <div style={styles.col}>
            <div style={styles.section}>
              <h3 style={styles.sectionTitle}>Upload Files</h3>
              <p style={styles.sectionDesc}>
                Upload the meeting transcript and audio/video recording for this candidate.
                The transcript is used to identify which parts of the recording are the candidate speaking.
              </p>

              <div style={styles.uploadArea}>
                <div style={styles.uploadField}>
                  <div style={styles.uploadLabel}>
                    <span style={styles.uploadIcon}>📄</span>
                    <div>
                      <div style={styles.uploadFieldTitle}>Transcript</div>
                      {candidate.transcriptName ? (
                        <div style={styles.uploadedName}>✓ {candidate.transcriptName}</div>
                      ) : (
                        <div style={styles.uploadHint}>SRT, VTT, JSON, DOCX, or plain text</div>
                      )}
                    </div>
                  </div>
                  <input
                    ref={transcriptRef}
                    type="file"
                    accept=".srt,.vtt,.txt,.json,.docx"
                    style={styles.fileInput}
                    id="transcript-upload"
                  />
                  <label htmlFor="transcript-upload" style={styles.chooseBtn}>Choose</label>
                </div>

                <div style={styles.uploadField}>
                  <div style={styles.uploadLabel}>
                    <span style={styles.uploadIcon}>🎬</span>
                    <div>
                      <div style={styles.uploadFieldTitle}>Recording</div>
                      {candidate.recordingName ? (
                        <div style={styles.uploadedName}>✓ {candidate.recordingName}</div>
                      ) : (
                        <div style={styles.uploadHint}>MP4, MP3, WAV, M4A, WebM…</div>
                      )}
                    </div>
                  </div>
                  <input
                    ref={recordingRef}
                    type="file"
                    accept="audio/*,video/*,.mp4,.mp3,.wav,.m4a,.webm,.ogg,.flac"
                    style={styles.fileInput}
                    id="recording-upload"
                  />
                  <label htmlFor="recording-upload" style={styles.chooseBtn}>Choose</label>
                </div>

                {error && <div style={styles.error}>{error}</div>}

                <button
                  style={styles.uploadBtn}
                  onClick={handleUpload}
                  disabled={uploading}
                >
                  {uploading ? 'Uploading…' : 'Upload Files'}
                </button>
              </div>
            </div>

            {/* Scoring trigger */}
            <div style={styles.section}>
              <h3 style={styles.sectionTitle}>Score Candidate</h3>
              <p style={styles.sectionDesc}>
                Once both files are uploaded, click below to extract the candidate's speech
                and submit it to ELSA for scoring.
              </p>

              {scoreError && (
                <div style={{ ...styles.error, marginBottom: 16 }}>
                  {scoreError}
                </div>
              )}

              <button
                style={{
                  ...styles.scoreBtn,
                  opacity: canScore && !scoring ? 1 : 0.5,
                }}
                onClick={handleScore}
                disabled={!canScore || scoring}
              >
                {scoring ? (
                  <span>⏳ Extracting audio &amp; scoring… (may take a minute)</span>
                ) : (
                  <span>🚀 Score Candidate</span>
                )}
              </button>

              {!canScore && (
                <p style={styles.hintText}>
                  ↑ Upload both transcript and recording first
                </p>
              )}
            </div>
          </div>

          {/* Right: Scores */}
          <div style={styles.col}>
            {hasScores ? (
              <ScoreCard scores={candidate.scores} candidateName={candidate.name} candidateId={candidate.id} />
            ) : (
              <div style={styles.noScores}>
                <div style={styles.noScoresIcon}>📊</div>
                <p style={styles.noScoresText}>Scores will appear here</p>
                <p style={styles.noScoresHint}>After scoring completes, you'll see detailed metrics</p>
              </div>
            )}
          </div>
        </div>
      </div>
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
    marginBottom: 28,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 14,
    background: 'linear-gradient(135deg, #6c63ff, #8a84ff)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 22,
    fontWeight: 700,
    color: '#fff',
    flexShrink: 0,
  },
  name: { fontSize: 20, fontWeight: 700, color: '#e8eaf6', marginBottom: 4 },
  email: { fontSize: 14, color: '#8b8fa8' },
  columns: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, alignItems: 'start' },
  col: { display: 'flex', flexDirection: 'column', gap: 20 },
  section: {
    background: '#1a1d27',
    border: '1px solid #2e3150',
    borderRadius: 16,
    padding: 24,
  },
  sectionTitle: { fontSize: 15, fontWeight: 600, color: '#e8eaf6', marginBottom: 8 },
  sectionDesc: { fontSize: 13, color: '#8b8fa8', marginBottom: 20, lineHeight: 1.6 },
  uploadArea: { display: 'flex', flexDirection: 'column', gap: 14 },
  uploadField: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '14px 16px',
    background: '#0f1117',
    border: '1px solid #2e3150',
    borderRadius: 10,
  },
  uploadLabel: { display: 'flex', alignItems: 'center', gap: 12, flex: 1 },
  uploadIcon: { fontSize: 22 },
  uploadFieldTitle: { fontSize: 14, fontWeight: 500, color: '#e8eaf6', marginBottom: 2 },
  uploadHint: { fontSize: 12, color: '#8b8fa8' },
  uploadedName: { fontSize: 12, color: '#22c55e' },
  fileInput: { display: 'none' },
  chooseBtn: {
    padding: '8px 14px',
    borderRadius: 8,
    border: '1px solid #2e3150',
    background: '#22253a',
    color: '#e8eaf6',
    fontSize: 13,
    cursor: 'pointer',
    fontFamily: 'inherit',
    whiteSpace: 'nowrap',
  },
  uploadBtn: {
    padding: '12px',
    borderRadius: 10,
    border: '1px solid #6c63ff',
    background: 'rgba(108,99,255,0.15)',
    color: '#8a84ff',
    fontSize: 14,
    fontWeight: 600,
    width: '100%',
  },
  scoreBtn: {
    width: '100%',
    padding: '14px',
    borderRadius: 10,
    border: 'none',
    background: 'linear-gradient(135deg, #6c63ff, #8a84ff)',
    color: '#fff',
    fontSize: 15,
    fontWeight: 600,
  },
  hintText: { fontSize: 12, color: '#8b8fa8', textAlign: 'center', marginTop: 10 },
  error: {
    padding: '10px 14px',
    borderRadius: 8,
    background: 'rgba(239,68,68,0.1)',
    border: '1px solid rgba(239,68,68,0.3)',
    color: '#ef4444',
    fontSize: 13,
  },
  noScores: {
    background: '#1a1d27',
    border: '1px solid #2e3150',
    borderRadius: 16,
    padding: '60px 24px',
    textAlign: 'center',
  },
  noScoresIcon: { fontSize: 40, marginBottom: 16 },
  noScoresText: { fontSize: 16, fontWeight: 600, color: '#e8eaf6', marginBottom: 8 },
  noScoresHint: { fontSize: 13, color: '#8b8fa8' },
};
