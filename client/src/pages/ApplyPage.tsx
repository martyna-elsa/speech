import React, { useState, useRef, useEffect, useCallback } from 'react';
import axios from 'axios';

type Step = 'form' | 'ready' | 'recording' | 'review' | 'uploading' | 'success';

const DURATION   = 60;
const MIN_SUBMIT = 30;

const PROMPTS = [
  'Tell us about your background…',
  'Share what you are most proud of professionally…',
  'What makes you stand out?',
  'Almost there — keep going!',
];

function fmt(s: number) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

export default function ApplyPage() {
  const [step, setStep]             = useState<Step>('form');
  const [name, setName]             = useState('');
  const [email, setEmail]           = useState('');
  const [timeLeft, setTimeLeft]     = useState(DURATION);
  const [recordedBlob, setBlob]     = useState<Blob | null>(null);
  const [uploadError, setUploadErr] = useState('');
  const [micError, setMicError]     = useState('');

  const recRef     = useRef<MediaRecorder | null>(null);
  const chunks     = useRef<BlobPart[]>([]);
  const streamRef  = useRef<MediaStream | null>(null);
  const actxRef    = useRef<AudioContext | null>(null);
  const analyser   = useRef<AnalyserNode | null>(null);
  const canvasRef  = useRef<HTMLCanvasElement>(null);
  const animRef    = useRef<number>(0);
  const timerRef   = useRef<ReturnType<typeof setInterval> | null>(null);
  const discardRef = useRef(false);

  const promptIdx = Math.min(3, Math.floor((DURATION - timeLeft) / 15));

  const cleanup = useCallback(() => {
    cancelAnimationFrame(animRef.current);
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    streamRef.current?.getTracks().forEach(t => t.stop());
    if (actxRef.current && actxRef.current.state !== 'closed') actxRef.current.close();
  }, []);

  useEffect(() => () => cleanup(), [cleanup]);

  // Waveform draw loop
  useEffect(() => {
    if (step !== 'recording' || !canvasRef.current || !analyser.current) return;
    const canvas = canvasRef.current;
    const ctx    = canvas.getContext('2d')!;
    const an     = analyser.current;
    const buf    = new Uint8Array(an.frequencyBinCount);

    const draw = () => {
      animRef.current = requestAnimationFrame(draw);
      an.getByteTimeDomainData(buf);
      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      const bars    = 56;
      const step2   = Math.floor(buf.length / bars);
      const barW    = W / bars - 2;
      const centerY = H / 2;

      for (let i = 0; i < bars; i++) {
        const v   = buf[i * step2] / 128 - 1;          // -1..1
        const amp = Math.max(0.04, Math.abs(v));
        const bH  = amp * H * 0.92;
        const x   = i * (barW + 2);
        const alpha = 0.35 + amp * 0.65;
        ctx.fillStyle = `rgba(138,132,255,${alpha})`;
        ctx.fillRect(x, centerY - bH / 2, barW, bH);
      }
    };
    draw();
    return () => cancelAnimationFrame(animRef.current);
  }, [step]);

  const startRecording = async () => {
    setMicError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const actx = new AudioContext();
      actxRef.current = actx;
      const src = actx.createMediaStreamSource(stream);
      const an  = actx.createAnalyser();
      an.fftSize = 1024;
      src.connect(an);
      analyser.current = an;

      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/ogg';

      const rec = new MediaRecorder(stream, { mimeType: mime });
      recRef.current = rec;
      chunks.current = [];
      rec.ondataavailable = e => { if (e.data.size > 0) chunks.current.push(e.data); };
      rec.onstop = () => {
        if (discardRef.current) {
          discardRef.current = false;
          cleanup();
          setBlob(null);
          setTimeLeft(DURATION);
          setStep('ready');
          return;
        }
        const blob = new Blob(chunks.current, { type: mime.split(';')[0] });
        setBlob(blob);
        cleanup();
        setStep('review');
      };
      rec.start(200);

      let rem = DURATION;
      setTimeLeft(rem);
      timerRef.current = setInterval(() => {
        rem--;
        setTimeLeft(rem);
        if (rem <= 0) {
          clearInterval(timerRef.current!);
          timerRef.current = null;
          if (recRef.current?.state === 'recording') recRef.current.stop();
        }
      }, 1000);

      setStep('recording');
    } catch {
      setMicError('Microphone access denied. Please allow microphone access in your browser and try again.');
    }
  };

  // Stop early and go to review (save recording)
  const handleStopEarly = () => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (recRef.current?.state === 'recording') {
      recRef.current.stop(); // onstop will save blob → 'review'
    }
  };

  // Stop and discard → back to 'ready'
  const handleStopAndReRecord = () => {
    discardRef.current = true;
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (recRef.current?.state === 'recording') {
      recRef.current.stop();
    } else {
      discardRef.current = false;
      cleanup();
      setBlob(null);
      setTimeLeft(DURATION);
      setStep('ready');
    }
  };

  const handleReRecord = () => {
    cleanup();
    setBlob(null);
    setTimeLeft(DURATION);
    setUploadErr('');
    setStep('ready');
  };

  const handleSubmit = async () => {
    if (!recordedBlob) return;
    setStep('uploading');
    setUploadErr('');
    const ext  = recordedBlob.type.includes('webm') ? 'webm' : 'ogg';
    const file = new File([recordedBlob], `recording.${ext}`, { type: recordedBlob.type });
    const fd   = new FormData();
    fd.append('name',      name.trim());
    fd.append('email',     email.trim());
    fd.append('recording', file);
    try {
      await axios.post('/api/apply', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setStep('success');
    } catch (err: any) {
      setUploadErr(err.response?.data?.error || 'Upload failed. Please try again.');
      setStep('review');
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <style>{`
        @keyframes pulse-ring {
          0%   { transform: scale(1);   opacity: 0.7; }
          100% { transform: scale(2.4); opacity: 0;   }
        }
        @keyframes dot-bounce {
          0%, 80%, 100% { transform: translateY(0);   opacity: 0.4; }
          40%            { transform: translateY(-7px); opacity: 1;   }
        }
        @keyframes fade-in-up {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0);   }
        }
        @keyframes prompt-fade {
          0%   { opacity: 0; transform: translateY(6px); }
          15%  { opacity: 1; transform: translateY(0);   }
          85%  { opacity: 1; }
          100% { opacity: 0; }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>

      <div style={s.page}>
        <div style={s.card}>

          {/* Logo */}
          <div style={s.logo}>
            <span style={s.logoIcon}>🎙</span>
            <span style={s.logoText}>ELSA Speech Assessment</span>
          </div>

          {/* ── STEP: form ─────────────────────────────────────────────── */}
          {step === 'form' && (
            <div style={{ animation: 'fade-in-up 0.3s ease' }}>
              <h1 style={s.title}>Submit Your Introduction</h1>
              <p style={s.subtitle}>
                Enter your details below. You'll then record a short 1-minute introduction
                that our team will assess.
              </p>
              <form onSubmit={e => { e.preventDefault(); if (name.trim() && email.trim()) setStep('ready'); }} style={s.form}>
                <div style={s.field}>
                  <label style={s.label}>Full Name</label>
                  <input required type="text" placeholder="Jane Smith" style={s.input}
                    value={name} onChange={e => setName(e.target.value)} />
                </div>
                <div style={s.field}>
                  <label style={s.label}>Email Address</label>
                  <input required type="email" placeholder="jane@example.com" style={s.input}
                    value={email} onChange={e => setEmail(e.target.value)} />
                </div>
                <button type="submit" style={{ ...s.btn, opacity: name.trim() && email.trim() ? 1 : 0.5 }}
                  disabled={!name.trim() || !email.trim()}>
                  Continue →
                </button>
              </form>
              <p style={s.footer}>
                Are you a recruiter?{' '}
                <a href="/login" style={s.footerLink}>Sign in here</a>
              </p>
            </div>
          )}

          {/* ── STEP: ready ────────────────────────────────────────────── */}
          {step === 'ready' && (
            <div style={{ animation: 'fade-in-up 0.3s ease' }}>
              <h1 style={s.title}>Hi {name.split(' ')[0]}! 👋</h1>
              <p style={s.subtitle}>
                When you're ready, press <strong style={{ color: '#e8eaf6' }}>Start</strong> and
                speak for up to <strong style={{ color: '#e8eaf6' }}>1 minute</strong>.
              </p>
              <div style={s.instructBox}>
                <div style={s.instructItem}><span style={s.instructDot}>1</span>Introduce yourself — your name and background</div>
                <div style={s.instructItem}><span style={s.instructDot}>2</span>Share your professional experience</div>
                <div style={s.instructItem}><span style={s.instructDot}>3</span>Tell us why you're a great fit</div>
              </div>
              <p style={s.micNote}>🎤 Your browser will ask for microphone permission.</p>
              {micError && <div style={s.error}>{micError}</div>}
              <button style={{ ...s.btn, ...s.startBtn }} onClick={startRecording}>
                ● Start Recording
              </button>
            </div>
          )}

          {/* ── STEP: recording ────────────────────────────────────────── */}
          {step === 'recording' && (
            <div style={{ animation: 'fade-in-up 0.3s ease' }}>
              <div style={s.recHeader}>
                {/* Pulsing mic indicator */}
                <div style={s.pulseWrap}>
                  <div style={s.pulseRing} />
                  <div style={s.pulseRing2} />
                  <div style={s.pulseCore}>🎙</div>
                </div>
                <div>
                  <div style={s.recLabel}>Recording</div>
                  <div style={s.countdown}>{fmt(timeLeft)}</div>
                </div>
              </div>

              {/* Waveform */}
              <div style={s.waveWrap}>
                <canvas ref={canvasRef} width={560} height={80} style={s.canvas} />
              </div>

              {/* Animated prompt */}
              <div style={s.promptWrap}>
                <span
                  key={promptIdx}
                  style={{ ...s.prompt, animation: 'prompt-fade 15s ease forwards' }}
                >
                  {PROMPTS[promptIdx]}
                </span>
              </div>

              {/* Bouncing dots */}
              <div style={s.dots}>
                {[0, 1, 2].map(i => (
                  <span key={i} style={{
                    ...s.dot,
                    animation: `dot-bounce 1.2s ease-in-out ${i * 0.2}s infinite`,
                  }} />
                ))}
              </div>

              {/* Progress bar */}
              <div style={s.progressTrack}>
                <div style={{
                  ...s.progressFill,
                  width: `${((DURATION - timeLeft) / DURATION) * 100}%`,
                }} />
              </div>
              <div style={s.progressLabels}>
                <span>0:00</span>
                <span style={{ color: '#8a84ff' }}>0:{MIN_SUBMIT} min</span>
                <span>1:00</span>
              </div>

              {/* Phase hint */}
              {(() => {
                const elapsed = DURATION - timeLeft;
                if (elapsed < MIN_SUBMIT) {
                  return (
                    <div style={s.phaseHint}>
                      <span style={s.phaseIconWarn}>⏱</span>
                      Keep going — you need at least <strong>30 seconds</strong> before you can submit.
                    </div>
                  );
                }
                return (
                  <div style={{ ...s.phaseHint, ...s.phaseHintGood }}>
                    <span style={s.phaseIconOk}>✓</span>
                    Good! You can stop and submit now, or keep going for a stronger assessment.
                  </div>
                );
              })()}

              {/* Stop actions — change based on phase */}
              {(() => {
                const elapsed = DURATION - timeLeft;
                if (elapsed < MIN_SUBMIT) {
                  return (
                    <button style={s.stopBtn} onClick={handleStopAndReRecord}>
                      ↺ Stop &amp; Re-record
                    </button>
                  );
                }
                return (
                  <div style={s.stopBtnRow}>
                    <button style={s.stopBtn} onClick={handleStopAndReRecord}>
                      ↺ Re-record
                    </button>
                    <button style={s.stopSubmitBtn} onClick={handleStopEarly}>
                      ■ Stop &amp; Submit
                    </button>
                  </div>
                );
              })()}
            </div>
          )}

          {/* ── STEP: review ───────────────────────────────────────────── */}
          {step === 'review' && (
            <div style={{ animation: 'fade-in-up 0.3s ease', textAlign: 'center' }}>
              <div style={s.doneIcon}>✅</div>
              <h2 style={s.title}>Recording complete!</h2>
              <p style={s.subtitle}>Are you happy with your recording?</p>
              {uploadError && <div style={{ ...s.error, textAlign: 'left', marginBottom: 16 }}>{uploadError}</div>}
              <div style={s.reviewBtns}>
                <button style={s.reRecordBtn} onClick={handleReRecord}>↺ Re-record</button>
                <button style={{ ...s.btn, flex: 1 }} onClick={handleSubmit}>Submit →</button>
              </div>
            </div>
          )}

          {/* ── STEP: uploading ────────────────────────────────────────── */}
          {step === 'uploading' && (
            <div style={{ textAlign: 'center', padding: '40px 0', animation: 'fade-in-up 0.3s ease' }}>
              <div style={s.spinner} />
              <p style={{ ...s.subtitle, marginTop: 20 }}>Submitting your recording…</p>
            </div>
          )}

          {/* ── STEP: success ──────────────────────────────────────────── */}
          {step === 'success' && (
            <div style={{ textAlign: 'center', animation: 'fade-in-up 0.3s ease' }}>
              <div style={s.successIcon}>🎉</div>
              <h2 style={s.title}>You're all set, {name.split(' ')[0]}!</h2>
              <p style={s.subtitle}>
                Your recording has been submitted. Our team will review it and get back to
                you at <strong style={{ color: '#e8eaf6' }}>{email}</strong>.
              </p>
              <button style={{ ...s.btn, ...s.ghostBtn }}
                onClick={() => { setStep('form'); setName(''); setEmail(''); setBlob(null); setTimeLeft(DURATION); }}>
                Submit another recording
              </button>
            </div>
          )}

        </div>
      </div>
    </>
  );
}

const s: Record<string, React.CSSProperties> = {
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
    padding: '40px',
    width: '100%',
    maxWidth: 540,
  },
  logo: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 28 },
  logoIcon: { fontSize: 22 },
  logoText: { fontSize: 15, fontWeight: 700, color: '#8a84ff' },
  title: { fontSize: 22, fontWeight: 700, color: '#e8eaf6', marginBottom: 10 },
  subtitle: { fontSize: 14, color: '#8b8fa8', lineHeight: 1.7, marginBottom: 24 },
  form: { display: 'flex', flexDirection: 'column', gap: 18 },
  field: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: { fontSize: 11, fontWeight: 600, color: '#8b8fa8', textTransform: 'uppercase', letterSpacing: '0.6px' },
  input: {
    padding: '12px 14px', borderRadius: 10, border: '1px solid #2e3150',
    background: '#0f1117', color: '#e8eaf6', fontSize: 14, outline: 'none', fontFamily: 'inherit',
  },
  btn: {
    padding: '14px', borderRadius: 12, border: 'none',
    background: 'linear-gradient(135deg, #6c63ff, #8a84ff)',
    color: '#fff', fontSize: 15, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
    width: '100%', marginTop: 8,
  },
  startBtn: { fontSize: 16, padding: '16px', letterSpacing: '0.3px' },
  footer: { fontSize: 13, color: '#8b8fa8', textAlign: 'center', marginTop: 20 },
  footerLink: { color: '#8a84ff', textDecoration: 'none', fontWeight: 500 },
  instructBox: { display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 },
  instructItem: {
    display: 'flex', alignItems: 'center', gap: 12,
    fontSize: 14, color: '#c5c7d4',
  },
  instructDot: {
    width: 26, height: 26, borderRadius: '50%',
    background: 'rgba(108,99,255,0.2)', border: '1px solid rgba(108,99,255,0.4)',
    color: '#8a84ff', fontSize: 12, fontWeight: 700,
    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  micNote: { fontSize: 12, color: '#8b8fa8', marginBottom: 20, textAlign: 'center' },
  error: {
    padding: '12px 14px', borderRadius: 10,
    background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
    color: '#ef4444', fontSize: 13, marginBottom: 16,
  },

  // Recording step
  recHeader: { display: 'flex', alignItems: 'center', gap: 24, marginBottom: 28 },
  pulseWrap: { position: 'relative', width: 64, height: 64, flexShrink: 0 },
  pulseRing: {
    position: 'absolute', inset: 0, borderRadius: '50%',
    border: '2px solid rgba(239,68,68,0.6)',
    animation: 'pulse-ring 1.6s ease-out infinite',
  },
  pulseRing2: {
    position: 'absolute', inset: 0, borderRadius: '50%',
    border: '2px solid rgba(239,68,68,0.4)',
    animation: 'pulse-ring 1.6s ease-out 0.5s infinite',
  },
  pulseCore: {
    position: 'absolute', inset: 8,
    borderRadius: '50%', background: 'rgba(239,68,68,0.15)',
    border: '1px solid rgba(239,68,68,0.5)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 22,
  },
  recLabel: { fontSize: 12, color: '#ef4444', fontWeight: 600, letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 4 },
  countdown: { fontSize: 36, fontWeight: 700, color: '#e8eaf6', fontVariantNumeric: 'tabular-nums', lineHeight: 1 },
  waveWrap: {
    background: '#0f1117', border: '1px solid #2e3150',
    borderRadius: 12, overflow: 'hidden', marginBottom: 20,
    height: 80, display: 'flex', alignItems: 'center',
  },
  canvas: { width: '100%', height: '100%', display: 'block' },
  promptWrap: { textAlign: 'center', height: 24, marginBottom: 12, overflow: 'hidden' },
  prompt: { fontSize: 14, color: '#8b8fa8', fontStyle: 'italic', display: 'inline-block' },
  dots: { display: 'flex', justifyContent: 'center', gap: 6, marginBottom: 20 },
  dot: {
    width: 7, height: 7, borderRadius: '50%',
    background: '#8a84ff', display: 'inline-block',
  },
  progressTrack: { height: 4, background: '#22253a', borderRadius: 99, overflow: 'hidden', marginBottom: 6 },
  progressFill: {
    height: '100%', borderRadius: 99,
    background: 'linear-gradient(90deg, #6c63ff, #ef4444)',
    transition: 'width 1s linear',
  },
  progressLabels: { display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#8b8fa8', marginBottom: 12 },
  phaseHint: {
    display: 'flex', alignItems: 'flex-start', gap: 8,
    padding: '10px 14px', borderRadius: 10, marginBottom: 12,
    background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)',
    color: '#c5a55a', fontSize: 13, lineHeight: 1.5,
  },
  phaseHintGood: {
    background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)',
    color: '#4ade80',
  },
  phaseIconWarn: { fontSize: 14, flexShrink: 0, marginTop: 1 },
  phaseIconOk:   { fontSize: 14, flexShrink: 0, marginTop: 1 },
  stopBtnRow: { display: 'flex', gap: 10 },
  stopBtn: {
    flex: 1, padding: '12px', borderRadius: 10,
    border: '1px solid #3a2020', background: 'rgba(239,68,68,0.08)',
    color: '#ef4444', fontSize: 14, fontWeight: 500, cursor: 'pointer',
    fontFamily: 'inherit',
  },
  stopSubmitBtn: {
    flex: 1, padding: '12px', borderRadius: 10, border: 'none',
    background: 'linear-gradient(135deg, #6c63ff, #8a84ff)',
    color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer',
    fontFamily: 'inherit',
  },

  // Review step
  doneIcon: { fontSize: 52, marginBottom: 16 },
  reviewBtns: { display: 'flex', gap: 12, marginTop: 4 },
  reRecordBtn: {
    flex: 1, padding: '14px', borderRadius: 12, marginTop: 8,
    border: '1px solid #2e3150', background: 'transparent',
    color: '#8b8fa8', fontSize: 15, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit',
  },

  // Uploading
  spinner: {
    width: 40, height: 40, borderRadius: '50%', margin: '0 auto',
    border: '3px solid #2e3150', borderTopColor: '#8a84ff',
    animation: 'spin 0.8s linear infinite',
  },

  // Success
  successIcon: { fontSize: 56, marginBottom: 20 },
  ghostBtn: {
    background: 'transparent', border: '1px solid #2e3150',
    color: '#8b8fa8', marginTop: 8,
  },
};
