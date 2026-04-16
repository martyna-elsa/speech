import React, { useState } from 'react';

interface ScoreCardProps {
  scores: any;
  candidateName: string;
  candidateId: string;
}

const CEFR_COLORS: Record<string, string> = {
  A1: '#ef4444', A2: '#f97316',
  B1: '#f59e0b', B2: '#eab308',
  C1: '#22c55e', C2: '#10b981',
};

function cefr(level: string) {
  return {
    label: level || 'N/A',
    color: level ? (CEFR_COLORS[level] || '#8b8fa8') : '#8b8fa8',
  };
}

function ScoreBar({ score, max = 100 }: { score: number | null; max?: number }) {
  if (score === null || score === undefined) return <span style={{ color: '#8b8fa8' }}>—</span>;
  const pct = Math.min(100, (score / max) * 100);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{ flex: 1, height: 6, background: '#22253a', borderRadius: 3, overflow: 'hidden' }}>
        <div
          style={{
            height: '100%',
            width: `${pct}%`,
            background: pct >= 70 ? '#22c55e' : pct >= 40 ? '#f59e0b' : '#ef4444',
            borderRadius: 3,
            transition: 'width 0.6s ease',
          }}
        />
      </div>
      <span style={{ fontSize: 14, fontWeight: 600, color: '#e8eaf6', minWidth: 32, textAlign: 'right' }}>
        {Math.round(score)}
      </span>
    </div>
  );
}

export default function ScoreCard({ scores, candidateName, candidateId }: ScoreCardProps) {
  const [showRaw, setShowRaw] = useState(false);
  const s = scores?.summary;

  const metrics = [
    { label: 'Pronunciation', score: s?.pronunciation?.score, cefrLevel: s?.pronunciation?.cefr },
    { label: 'Fluency',       score: s?.fluency?.score,       cefrLevel: s?.fluency?.cefr },
    { label: 'Intonation',    score: s?.intonation?.score,    cefrLevel: s?.intonation?.cefr },
    { label: 'Grammar',       score: s?.grammar?.score,       cefrLevel: s?.grammar?.cefr },
    { label: 'Vocabulary',    score: s?.vocabulary?.score,    cefrLevel: s?.vocabulary?.cefr },
  ];

  const audioUrl = `/api/scoring/audio/${candidateId}`;
  const hasAudioFile = !!scores?.extractedAudioFile;
  const hasAudioLegacy = !hasAudioFile && !!scores?.extractedAudioPath;
  const hasAudio = hasAudioFile || hasAudioLegacy;

  return (
    <>
      {/* ── Extracted audio verification box ── */}
      {hasAudio && (
        <div style={styles.audioCard}>
          <div style={styles.audioHeader}>
            <div style={styles.audioTitle}>
              <span style={styles.audioIcon}>🎧</span>
              <div>
                <div style={styles.audioLabel}>Extracted Audio</div>
                <div style={styles.audioSub}>
                  {hasAudioLegacy
                    ? 'Audio was not retained from previous scoring — re-score to enable playback'
                    : <>
                        {scores.segmentsFound === 'full audio'
                          ? 'Full recording (no timestamps in transcript)'
                          : `${scores.segmentsFound} segment${scores.segmentsFound !== 1 ? 's' : ''} stitched together`}
                        {' — '}verify this is {candidateName.split(' ')[0]} speaking
                      </>
                  }
                </div>
              </div>
            </div>
            {hasAudioFile && (
              <a href={audioUrl} download style={styles.downloadBtn}>
                ↓ Download WAV
              </a>
            )}
          </div>
          {hasAudioFile && (
            <audio controls src={audioUrl} style={styles.player}>
              Your browser does not support audio playback.
            </audio>
          )}
        </div>
      )}

      {/* ── Scores card ── */}
      <div style={styles.card}>
        <div style={styles.header}>
          <h3 style={styles.title}>Scores</h3>
          <span style={styles.segments}>
            {scores.segmentsFound === 'full audio'
              ? 'Full recording analyzed'
              : `${scores.segmentsFound} segment${scores.segmentsFound !== 1 ? 's' : ''} analyzed`}
          </span>
        </div>

        <div style={styles.topScores}>
          <div style={styles.topScore}>
            <div style={styles.topScoreValue}>{s?.eps ?? '—'}</div>
            <div style={styles.topScoreLabel}>EPS Score</div>
          </div>
          <div style={styles.topScore}>
            <div style={{ ...styles.topScoreValue, color: s?.cefr ? cefr(s.cefr).color : '#8b8fa8' }}>
              {s?.cefr || '—'}
            </div>
            <div style={styles.topScoreLabel}>CEFR Level</div>
          </div>
          <div style={styles.topScore}>
            <div style={styles.topScoreValue}>{s?.ielts ?? '—'}</div>
            <div style={styles.topScoreLabel}>IELTS</div>
          </div>
        </div>

        <div style={styles.metrics}>
          {metrics.map(m => {
            const c = cefr(m.cefrLevel);
            return (
              <div key={m.label} style={styles.metric}>
                <div style={styles.metricHeader}>
                  <span style={styles.metricLabel}>{m.label}</span>
                  <span style={{ ...styles.cefrPill, color: c.color, borderColor: c.color + '44', background: c.color + '11' }}>
                    {c.label}
                  </span>
                </div>
                <ScoreBar score={m.score} />
              </div>
            );
          })}
        </div>

        <div style={styles.footer}>
          <span style={styles.scoredAt}>
            Scored {new Date(scores.scoredAt).toLocaleString()}
          </span>
          <button style={styles.rawBtn} onClick={() => setShowRaw(v => !v)}>
            {showRaw ? 'Hide raw JSON' : 'View raw JSON'}
          </button>
        </div>

        {showRaw && (
          <pre style={styles.raw}>{JSON.stringify(scores.raw, null, 2)}</pre>
        )}
      </div>
    </>
  );
}

const styles: Record<string, React.CSSProperties> = {
  audioCard: {
    background: '#1a1d27',
    border: '1px solid #2e3150',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  audioHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  audioTitle: { display: 'flex', alignItems: 'flex-start', gap: 12 },
  audioIcon: { fontSize: 22, marginTop: 2 },
  audioLabel: { fontSize: 14, fontWeight: 600, color: '#e8eaf6', marginBottom: 3 },
  audioSub: { fontSize: 12, color: '#8b8fa8', lineHeight: 1.4 },
  downloadBtn: {
    padding: '7px 14px',
    borderRadius: 8,
    border: '1px solid #2e3150',
    background: '#22253a',
    color: '#8a84ff',
    fontSize: 13,
    fontWeight: 500,
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
  player: {
    width: '100%',
    height: 36,
    borderRadius: 8,
    accentColor: '#6c63ff',
  },
  card: {
    background: '#1a1d27',
    border: '1px solid #2e3150',
    borderRadius: 16,
    padding: 24,
  },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  title: { fontSize: 15, fontWeight: 600, color: '#e8eaf6' },
  segments: { fontSize: 12, color: '#8b8fa8' },
  topScores: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 24 },
  topScore: {
    background: '#0f1117',
    border: '1px solid #2e3150',
    borderRadius: 12,
    padding: '16px 12px',
    textAlign: 'center',
  },
  topScoreValue: { fontSize: 26, fontWeight: 700, color: '#8a84ff', marginBottom: 4 },
  topScoreLabel: { fontSize: 12, color: '#8b8fa8', fontWeight: 500 },
  metrics: { display: 'flex', flexDirection: 'column', gap: 14 },
  metric: {},
  metricHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  metricLabel: { fontSize: 14, fontWeight: 500, color: '#e8eaf6' },
  cefrPill: { fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 20, border: '1px solid' },
  footer: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 20, paddingTop: 16, borderTop: '1px solid #2e3150' },
  scoredAt: { fontSize: 12, color: '#8b8fa8' },
  rawBtn: { fontSize: 12, color: '#8a84ff', background: 'transparent', border: 'none', cursor: 'pointer' },
  raw: {
    marginTop: 16,
    padding: 16,
    background: '#0f1117',
    borderRadius: 10,
    fontSize: 11,
    color: '#8b8fa8',
    overflow: 'auto',
    maxHeight: 400,
    fontFamily: 'monospace',
  },
};
