import React, { useState, useRef } from 'react';
import axios from 'axios';

type Status = 'idle' | 'uploading' | 'success' | 'error';

export default function ApplyPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [progress, setProgress] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFile(e.target.files?.[0] || null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !file) return;

    setStatus('uploading');
    setProgress(0);
    setErrorMsg('');

    const form = new FormData();
    form.append('name', name.trim());
    form.append('email', email.trim());
    form.append('recording', file);

    try {
      await axios.post('/api/apply', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) setProgress(Math.round((evt.loaded / evt.total) * 100));
        },
      });
      setStatus('success');
    } catch (err: any) {
      setErrorMsg(err.response?.data?.error || 'Upload failed. Please try again.');
      setStatus('error');
    }
  };

  if (status === 'success') {
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <div style={styles.successIcon}>✅</div>
          <h2 style={styles.successTitle}>Recording submitted!</h2>
          <p style={styles.successText}>
            Thank you, <strong style={{ color: '#e8eaf6' }}>{name}</strong>. Your recording has been
            received and will be reviewed shortly.
          </p>
          <button
            style={styles.resetBtn}
            onClick={() => {
              setStatus('idle');
              setName('');
              setEmail('');
              setFile(null);
              setProgress(0);
              if (fileRef.current) fileRef.current.value = '';
            }}
          >
            Submit another recording
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <div style={styles.logoRow}>
          <span style={styles.logoIcon}>🎙</span>
          <span style={styles.logoText}>ELSA Speech Assessment</span>
        </div>
        <h1 style={styles.title}>Submit Your Recording</h1>
        <p style={styles.subtitle}>
          Upload a short audio or video recording of yourself speaking. Our team will
          assess your English speech and get back to you.
        </p>

        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.field}>
            <label style={styles.label}>Full Name</label>
            <input
              required
              type="text"
              placeholder="Jane Smith"
              style={styles.input}
              value={name}
              onChange={e => setName(e.target.value)}
              disabled={status === 'uploading'}
            />
          </div>

          <div style={styles.field}>
            <label style={styles.label}>Email Address</label>
            <input
              required
              type="email"
              placeholder="jane@example.com"
              style={styles.input}
              value={email}
              onChange={e => setEmail(e.target.value)}
              disabled={status === 'uploading'}
            />
          </div>

          <div style={styles.field}>
            <label style={styles.label}>Recording</label>
            <div style={styles.fileArea}>
              <input
                ref={fileRef}
                type="file"
                accept="audio/*,video/*,.mp4,.mp3,.wav,.m4a,.webm,.ogg,.flac,.mov"
                style={{ display: 'none' }}
                id="apply-recording"
                onChange={handleFileChange}
                disabled={status === 'uploading'}
              />
              <label htmlFor="apply-recording" style={styles.fileLabel}>
                <span style={styles.fileIcon}>📁</span>
                <div>
                  {file ? (
                    <span style={styles.fileName}>{file.name}</span>
                  ) : (
                    <>
                      <span style={styles.filePlaceholder}>Choose a file</span>
                      <span style={styles.fileHint}> MP4, MP3, WAV, M4A, WebM, MOV…</span>
                    </>
                  )}
                </div>
              </label>
            </div>
          </div>

          {status === 'uploading' && (
            <div style={styles.progressWrap}>
              <div style={styles.progressBar}>
                <div style={{ ...styles.progressFill, width: `${progress}%` }} />
              </div>
              <span style={styles.progressText}>{progress < 100 ? `Uploading… ${progress}%` : 'Processing…'}</span>
            </div>
          )}

          {status === 'error' && (
            <div style={styles.error}>{errorMsg}</div>
          )}

          <button
            type="submit"
            style={{
              ...styles.submitBtn,
              opacity: (!name.trim() || !email.trim() || !file || status === 'uploading') ? 0.5 : 1,
            }}
            disabled={!name.trim() || !email.trim() || !file || status === 'uploading'}
          >
            {status === 'uploading' ? 'Uploading…' : 'Submit Recording'}
          </button>
        </form>

        <p style={styles.footer}>
          Are you a recruiter?{' '}
          <a href="/login" style={styles.footerLink}>Sign in here</a>
        </p>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    background: '#0f1117',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '32px 16px',
  },
  card: {
    background: '#1a1d27',
    border: '1px solid #2e3150',
    borderRadius: 20,
    padding: '40px 40px',
    width: '100%',
    maxWidth: 500,
  },
  logoRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    marginBottom: 28,
  },
  logoIcon: { fontSize: 24 },
  logoText: { fontSize: 16, fontWeight: 700, color: '#8a84ff' },
  title: { fontSize: 24, fontWeight: 700, color: '#e8eaf6', marginBottom: 10 },
  subtitle: { fontSize: 14, color: '#8b8fa8', lineHeight: 1.6, marginBottom: 28 },
  form: { display: 'flex', flexDirection: 'column', gap: 20 },
  field: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: {
    fontSize: 12, fontWeight: 600, color: '#8b8fa8',
    textTransform: 'uppercase', letterSpacing: '0.5px',
  },
  input: {
    padding: '12px 14px',
    borderRadius: 10,
    border: '1px solid #2e3150',
    background: '#0f1117',
    color: '#e8eaf6',
    fontSize: 14,
    outline: 'none',
    fontFamily: 'inherit',
  },
  fileArea: {
    border: '1px solid #2e3150',
    borderRadius: 10,
    background: '#0f1117',
    overflow: 'hidden',
  },
  fileLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '14px 16px',
    cursor: 'pointer',
  },
  fileIcon: { fontSize: 20, flexShrink: 0 },
  fileName: { fontSize: 14, color: '#22c55e', wordBreak: 'break-all' },
  filePlaceholder: { fontSize: 14, color: '#e8eaf6', fontWeight: 500 },
  fileHint: { fontSize: 12, color: '#8b8fa8' },
  progressWrap: { display: 'flex', flexDirection: 'column', gap: 8 },
  progressBar: {
    height: 6, background: '#22253a', borderRadius: 99, overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    background: 'linear-gradient(90deg, #6c63ff, #8a84ff)',
    borderRadius: 99,
    transition: 'width 0.2s',
  },
  progressText: { fontSize: 12, color: '#8b8fa8', textAlign: 'center' },
  error: {
    padding: '12px 14px', borderRadius: 10,
    background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
    color: '#ef4444', fontSize: 13,
  },
  submitBtn: {
    padding: '14px',
    borderRadius: 12,
    border: 'none',
    background: 'linear-gradient(135deg, #6c63ff, #8a84ff)',
    color: '#fff',
    fontSize: 15,
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'inherit',
    transition: 'opacity 0.15s',
  },
  successIcon: { fontSize: 52, textAlign: 'center', marginBottom: 20 },
  successTitle: { fontSize: 22, fontWeight: 700, color: '#e8eaf6', textAlign: 'center', marginBottom: 12 },
  successText: { fontSize: 14, color: '#8b8fa8', textAlign: 'center', lineHeight: 1.7, marginBottom: 28 },
  resetBtn: {
    width: '100%', padding: '12px', borderRadius: 10,
    border: '1px solid #2e3150', background: 'transparent',
    color: '#8b8fa8', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit',
  },
  footer: { fontSize: 13, color: '#8b8fa8', textAlign: 'center', marginTop: 24 },
  footerLink: { color: '#8a84ff', textDecoration: 'none', fontWeight: 500 },
};
