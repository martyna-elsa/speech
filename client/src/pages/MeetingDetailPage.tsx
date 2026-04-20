import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import Layout from '../components/Layout';
import { useApp } from '../App';
import ScoreCard from '../components/ScoreCard';

interface Meeting {
  id: string;
  name: string;
  createdAt: string;
  source?: string;
  transcriptPath?: string;
  transcriptName?: string;
  recordingPath?: string;
  recordingName?: string;
  scores?: any;
}

interface Candidate {
  id: string;
  name: string;
  email: string;
  source?: string;
  meetings: Meeting[];
}

export default function MeetingDetailPage() {
  const { id, meetingId } = useParams<{ id: string; meetingId: string }>();
  const { session } = useApp();
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [scoring, setScoring] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [scoreError, setScoreError] = useState('');
  const transcriptRef = useRef<HTMLInputElement>(null);
  const recordingRef  = useRef<HTMLInputElement>(null);

  const fetchData = async () => {
    try {
      const res = await axios.get(`/api/candidates/${id}`);
      const c: Candidate = res.data;
      setCandidate(c);
      const m = c.meetings.find(m => m.id === meetingId) || null;
      setMeeting(m);
    } catch (_) {}
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [id, meetingId]);

  const handleUpload = async () => {
    const transcript = transcriptRef.current?.files?.[0];
    const recording  = recordingRef.current?.files?.[0];
    if (!transcript && !recording) return;

    setUploadError('');
    setUploading(true);
    const form = new FormData();
    if (transcript) form.append('transcript', transcript);
    if (recording)  form.append('recording',  recording);

    try {
      const res = await axios.post(`/api/scoring/upload/${id}/${meetingId}`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMeeting(res.data);
      if (transcriptRef.current) transcriptRef.current.value = '';
      if (recordingRef.current)  recordingRef.current.value  = '';
    } catch (err: any) {
      setUploadError(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleScore = async () => {
    if (!session) return;
    setScoreError('');
    setScoring(true);
    try {
      const res = await axios.post(`/api/scoring/score/${id}/${meetingId}`, {
        sessionToken: session.sessionToken,
        scoringUrl:   session.scoringUrl,
      });
      setMeeting(res.data.meeting);
    } catch (err: any) {
      const errData = err.response?.data;
      setScoreError(errData?.error || errData?.hint || 'Scoring failed');
    } finally {
      setScoring(false);
    }
  };

  if (loading) return (
    <Layout back={`/candidates/${id}`}>
      <div style={styles.empty}>Loading…</div>
    </Layout>
  );

  if (!candidate || !meeting) return (
    <Layout back={`/candidates/${id}`}>
      <div style={styles.empty}>Meeting not found</div>
    </Layout>
  );

  const isApplicant = meeting.source === 'applicant' || candidate.source === 'applicant';
  const canScore = isApplicant ? !!meeting.recordingPath : !!(meeting.transcriptPath && meeting.recordingPath);

  return (
    <Layout back={`/candidates/${id}`} title={meeting.name}>
      <div style={styles.root}>
        {/* Header */}
        <div style={styles.header}>
          <div style={styles.headerLeft}>
            <div style={styles.meetingIcon}>{isApplicant ? '🎤' : '📋'}</div>
            <div>
              <div style={styles.titleRow}>
                <h2 style={styles.meetingTitle}>{meeting.name}</h2>
                {isApplicant && <span style={styles.applicantBadge}>Applicant Flow</span>}
              </div>
              <p style={styles.meetingMeta}>
                {candidate.name} · Submitted {new Date(meeting.createdAt).toLocaleString(undefined, {
                  year: 'numeric', month: 'short', day: 'numeric',
                  hour: '2-digit', minute: '2-digit',
                })}
              </p>
            </div>
          </div>
        </div>

        <div style={styles.columns}>
          {/* Left: Upload + Score */}
          <div style={styles.col}>
            {/* Upload section */}
            <div style={styles.section}>
              <h3 style={styles.sectionTitle}>Files</h3>
              <p style={styles.sectionDesc}>
                {isApplicant
                  ? 'This is a self-submitted applicant recording. The full audio will be scored directly.'
                  : 'Upload the meeting transcript and recording. The transcript identifies which parts of the audio are the candidate speaking.'}
              </p>

              <div style={styles.uploadArea}>
                {/* Transcript — only shown for Recruiter flow */}
                {!isApplicant && (
                  <div style={styles.uploadField}>
                    <div style={styles.uploadLabel}>
                      <span style={styles.uploadIcon}>📄</span>
                      <div>
                        <div style={styles.uploadFieldTitle}>Transcript</div>
                        {meeting.transcriptName ? (
                          <div style={styles.uploadedName}>✓ {meeting.transcriptName}</div>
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
                )}

                {/* Recording */}
                <div style={styles.uploadField}>
                  <div style={styles.uploadLabel}>
                    <span style={styles.uploadIcon}>🎬</span>
                    <div>
                      <div style={styles.uploadFieldTitle}>Recording</div>
                      {meeting.recordingName ? (
                        <div style={styles.uploadedName}>✓ {meeting.recordingName}</div>
                      ) : (
                        <div style={styles.uploadHint}>MP4, MP3, WAV, M4A, WebM…</div>
                      )}
                    </div>
                  </div>
                  <input
                    ref={recordingRef}
                    type="file"
                    accept="audio/*,video/*,.mp4,.mp3,.wav,.m4a,.webm,.ogg,.flac,.mov"
                    style={styles.fileInput}
                    id="recording-upload"
                  />
                  <label htmlFor="recording-upload" style={styles.chooseBtn}>Choose</label>
                </div>

                {uploadError && <div style={styles.error}>{uploadError}</div>}

                <button style={styles.uploadBtn} onClick={handleUpload} disabled={uploading}>
                  {uploading ? 'Uploading…' : 'Upload Files'}
                </button>
              </div>
            </div>

            {/* Score section */}
            <div style={styles.section}>
              <h3 style={styles.sectionTitle}>Score Candidate</h3>
              <p style={styles.sectionDesc}>
                {isApplicant
                  ? 'Send the full recording to ELSA for speech scoring.'
                  : 'Extract and score the candidate\'s speech segments against ELSA.'}
              </p>

              {scoreError && <div style={{ ...styles.error, marginBottom: 16 }}>{scoreError}</div>}

              <button
                style={{ ...styles.scoreBtn, opacity: canScore && !scoring ? 1 : 0.5 }}
                onClick={handleScore}
                disabled={!canScore || scoring}
              >
                {scoring
                  ? '⏳ Scoring… (may take a minute)'
                  : meeting.scores ? '🔄 Re-score' : '🚀 Score Candidate'}
              </button>

              {!canScore && (
                <p style={styles.hintText}>
                  ↑ Upload {isApplicant ? 'recording' : 'both transcript and recording'} first
                </p>
              )}
            </div>
          </div>

          {/* Right: Scores — visible to admin only (page is behind RequireAuth) */}
          <div style={styles.col}>
            {meeting.scores ? (
              <ScoreCard
                scores={meeting.scores}
                candidateName={candidate.name}
                candidateId={id!}
                meetingId={meetingId!}
              />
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
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    background: '#1a1d27', border: '1px solid #2e3150',
    borderRadius: 16, padding: '20px 24px', marginBottom: 28,
  },
  headerLeft: { display: 'flex', alignItems: 'center', gap: 16 },
  meetingIcon: { fontSize: 32 },
  titleRow: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 },
  meetingTitle: { fontSize: 20, fontWeight: 700, color: '#e8eaf6' },
  applicantBadge: {
    fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 99,
    background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.4)',
    color: '#f59e0b', textTransform: 'uppercase' as const, letterSpacing: '0.3px',
  },
  meetingMeta: { fontSize: 13, color: '#8b8fa8' },
  columns: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, alignItems: 'start' },
  col: { display: 'flex', flexDirection: 'column', gap: 20 },
  section: { background: '#1a1d27', border: '1px solid #2e3150', borderRadius: 16, padding: 24 },
  sectionTitle: { fontSize: 15, fontWeight: 600, color: '#e8eaf6', marginBottom: 8 },
  sectionDesc: { fontSize: 13, color: '#8b8fa8', marginBottom: 20, lineHeight: 1.6 },
  uploadArea: { display: 'flex', flexDirection: 'column', gap: 14 },
  uploadField: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '14px 16px', background: '#0f1117',
    border: '1px solid #2e3150', borderRadius: 10,
  },
  uploadLabel: { display: 'flex', alignItems: 'center', gap: 12, flex: 1 },
  uploadIcon: { fontSize: 22 },
  uploadFieldTitle: { fontSize: 14, fontWeight: 500, color: '#e8eaf6', marginBottom: 2 },
  uploadHint: { fontSize: 12, color: '#8b8fa8' },
  uploadedName: { fontSize: 12, color: '#22c55e' },
  fileInput: { display: 'none' },
  chooseBtn: {
    padding: '8px 14px', borderRadius: 8,
    border: '1px solid #2e3150', background: '#22253a',
    color: '#e8eaf6', fontSize: 13, cursor: 'pointer',
    fontFamily: 'inherit', whiteSpace: 'nowrap' as const,
  },
  uploadBtn: {
    padding: '12px', borderRadius: 10,
    border: '1px solid #6c63ff', background: 'rgba(108,99,255,0.15)',
    color: '#8a84ff', fontSize: 14, fontWeight: 600, width: '100%',
    cursor: 'pointer', fontFamily: 'inherit',
  },
  scoreBtn: {
    width: '100%', padding: '14px', borderRadius: 10, border: 'none',
    background: 'linear-gradient(135deg, #6c63ff, #8a84ff)',
    color: '#fff', fontSize: 15, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
  },
  hintText: { fontSize: 12, color: '#8b8fa8', textAlign: 'center', marginTop: 10 },
  error: {
    padding: '10px 14px', borderRadius: 8,
    background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
    color: '#ef4444', fontSize: 13,
  },
  noScores: {
    background: '#1a1d27', border: '1px solid #2e3150',
    borderRadius: 16, padding: '60px 24px', textAlign: 'center',
  },
  noScoresIcon: { fontSize: 40, marginBottom: 16 },
  noScoresText: { fontSize: 16, fontWeight: 600, color: '#e8eaf6', marginBottom: 8 },
  noScoresHint: { fontSize: 13, color: '#8b8fa8' },
};
