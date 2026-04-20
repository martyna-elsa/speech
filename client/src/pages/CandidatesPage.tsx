import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Layout from '../components/Layout';

interface Meeting {
  id: string;
  createdAt: string;
  scores?: any;
  recordingName?: string;
  transcriptName?: string;
}

interface Candidate {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  source?: string;
  meetings: Meeting[];
}

type SortCol = 'name' | 'email' | 'source' | 'score' | 'date' | 'meetings';
type SortDir = 'asc' | 'desc';

const isApplicant = (c: Candidate) => c.source === 'applicant';

const getBestEps = (c: Candidate): number | null => {
  const scores = c.meetings.map(m => m.scores?.summary?.eps).filter(s => s != null);
  return scores.length > 0 ? Math.max(...scores) : null;
};

const getLatestDate = (c: Candidate): Date => {
  if (c.meetings.length === 0) return new Date(c.createdAt);
  const dates = c.meetings.map(m => new Date(m.createdAt).getTime());
  return new Date(Math.max(...dates));
};

const getStatus = (c: Candidate) => {
  if (c.meetings.some(m => m.scores))       return { label: 'Scored',        color: '#22c55e' };
  if (c.meetings.some(m => m.recordingName)) return { label: 'Awaiting Score', color: '#f59e0b' };
  return { label: 'No Files', color: '#8b8fa8' };
};

export default function CandidatesPage() {
  const navigate = useNavigate();
  const [candidates, setCandidates]   = useState<Candidate[]>([]);
  const [loading, setLoading]         = useState(true);
  const [showForm, setShowForm]       = useState(false);
  const [form, setForm]               = useState({ name: '', email: '' });
  const [creating, setCreating]       = useState(false);
  const [formError, setFormError]     = useState('');

  // Filters
  const [nameQ, setNameQ]       = useState('');
  const [emailQ, setEmailQ]     = useState('');
  const [sourceF, setSourceF]   = useState('all');
  const [scoreF, setScoreF]     = useState('any');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo]     = useState('');

  // Sort
  const [sortCol, setSortCol] = useState<SortCol>('date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const fetchCandidates = async () => {
    try { const r = await axios.get('/api/candidates'); setCandidates(r.data); }
    catch (_) {}
    setLoading(false);
  };
  useEffect(() => { fetchCandidates(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault(); setFormError(''); setCreating(true);
    try {
      const r = await axios.post('/api/candidates', form);
      setCandidates(c => [r.data, ...c]);
      setForm({ name: '', email: '' }); setShowForm(false);
    } catch (err: any) {
      setFormError(err.response?.data?.error || 'Failed to create candidate');
    } finally { setCreating(false); }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Delete this candidate and all their data?')) return;
    try { await axios.delete(`/api/candidates/${id}`); setCandidates(c => c.filter(x => x.id !== id)); }
    catch (_) {}
  };

  const toggleSort = (col: SortCol) => {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortCol(col); setSortDir('desc'); }
  };

  const clearFilters = () => {
    setNameQ(''); setEmailQ(''); setSourceF('all'); setScoreF('any');
    setDateFrom(''); setDateTo('');
  };

  const hasFilters = nameQ || emailQ || sourceF !== 'all' || scoreF !== 'any' || dateFrom || dateTo;

  // ── filter
  let rows = candidates.filter(c => {
    if (nameQ  && !c.name.toLowerCase().includes(nameQ.toLowerCase()))   return false;
    if (emailQ && !c.email.toLowerCase().includes(emailQ.toLowerCase())) return false;
    if (sourceF === 'applicant' && !isApplicant(c))  return false;
    if (sourceF === 'recruiter' &&  isApplicant(c))  return false;
    const eps = getBestEps(c);
    if (scoreF === 'none'  && eps != null)            return false;
    if (scoreF === '<50'   && (eps == null || eps >= 50))  return false;
    if (scoreF === '50-70' && (eps == null || eps < 50 || eps >= 70)) return false;
    if (scoreF === '70-90' && (eps == null || eps < 70 || eps >= 90)) return false;
    if (scoreF === '90+'   && (eps == null || eps < 90))   return false;
    const dt = getLatestDate(c);
    if (dateFrom && dt < new Date(dateFrom))          return false;
    if (dateTo   && dt > new Date(dateTo + 'T23:59:59')) return false;
    return true;
  });

  // ── sort
  rows = [...rows].sort((a, b) => {
    let va: any, vb: any;
    if (sortCol === 'name')     { va = a.name.toLowerCase(); vb = b.name.toLowerCase(); }
    if (sortCol === 'email')    { va = a.email.toLowerCase(); vb = b.email.toLowerCase(); }
    if (sortCol === 'source')   { va = a.source ?? ''; vb = b.source ?? ''; }
    if (sortCol === 'score')    { va = getBestEps(a) ?? -1; vb = getBestEps(b) ?? -1; }
    if (sortCol === 'date')     { va = getLatestDate(a).getTime(); vb = getLatestDate(b).getTime(); }
    if (sortCol === 'meetings') { va = a.meetings.length; vb = b.meetings.length; }
    if (va < vb) return sortDir === 'asc' ? -1 : 1;
    if (va > vb) return sortDir === 'asc' ?  1 : -1;
    return 0;
  });

  const arrow = (col: SortCol) => sortCol === col ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '';

  const recruiterCount = candidates.filter(c => !isApplicant(c)).length;
  const applicantCount = candidates.filter(c =>  isApplicant(c)).length;

  return (
    <Layout title="Candidates">
      {/* Top bar */}
      <div style={s.topBar}>
        <div>
          <h2 style={s.heading}>Candidates</h2>
          <p style={s.subheading}>
            {candidates.length} total &nbsp;·&nbsp; {recruiterCount} recruiter &nbsp;·&nbsp; {applicantCount} applicant
            {rows.length !== candidates.length && <span style={{ color: '#8a84ff' }}> &nbsp;· {rows.length} shown</span>}
          </p>
        </div>
        <button style={s.addBtn} onClick={() => setShowForm(true)}>+ Add Candidate</button>
      </div>

      {/* Create form */}
      {showForm && (
        <div style={s.formCard}>
          <h3 style={s.formTitle}>New Candidate</h3>
          <form onSubmit={handleCreate} style={s.form}>
            <div style={s.formRow}>
              <div style={s.field}>
                <label style={s.flabel}>Full Name</label>
                <input required placeholder="Jane Smith" style={s.finput}
                  value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div style={s.field}>
                <label style={s.flabel}>Email</label>
                <input type="email" required placeholder="jane@example.com" style={s.finput}
                  value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
              </div>
            </div>
            {formError && <div style={s.formErr}>{formError}</div>}
            <div style={s.formActions}>
              <button type="button" style={s.cancelBtn} onClick={() => { setShowForm(false); setFormError(''); }}>Cancel</button>
              <button type="submit" disabled={creating} style={s.createBtn}>{creating ? 'Creating…' : 'Create Candidate'}</button>
            </div>
          </form>
        </div>
      )}

      {/* ── Filter bar ── */}
      <div style={s.filterBar}>
        <input
          style={s.filterInput} placeholder="Search name…"
          value={nameQ} onChange={e => setNameQ(e.target.value)} />
        <input
          style={s.filterInput} placeholder="Search email…"
          value={emailQ} onChange={e => setEmailQ(e.target.value)} />
        <select style={s.filterSelect} value={sourceF} onChange={e => setSourceF(e.target.value)}>
          <option value="all">All sources</option>
          <option value="recruiter">Recruiter</option>
          <option value="applicant">Applicant</option>
        </select>
        <select style={s.filterSelect} value={scoreF} onChange={e => setScoreF(e.target.value)}>
          <option value="any">Any score</option>
          <option value="none">No score</option>
          <option value="<50">EPS &lt; 50</option>
          <option value="50-70">EPS 50–70</option>
          <option value="70-90">EPS 70–90</option>
          <option value="90+">EPS 90+</option>
        </select>
        <input type="date" style={s.filterDate} value={dateFrom}
          onChange={e => setDateFrom(e.target.value)} title="From date" />
        <input type="date" style={s.filterDate} value={dateTo}
          onChange={e => setDateTo(e.target.value)} title="To date" />
        {hasFilters && (
          <button style={s.clearBtn} onClick={clearFilters}>✕ Clear</button>
        )}
      </div>

      {/* ── Table ── */}
      {loading ? (
        <div style={s.empty}>Loading…</div>
      ) : rows.length === 0 ? (
        <div style={s.emptyState}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🔍</div>
          <p style={{ fontSize: 16, color: '#e8eaf6', marginBottom: 6 }}>No candidates match your filters</p>
          <p style={{ fontSize: 13, color: '#8b8fa8' }}>Try adjusting or clearing the filters above</p>
        </div>
      ) : (
        <div style={s.tableWrap}>
          <table style={s.table}>
            <thead>
              <tr>
                {([ ['name','Name'], ['email','Email'], ['source','Source'],
                    ['score','Score'], ['date','Date'], ['meetings','Sessions'] ] as [SortCol,string][]).map(([col,label]) => (
                  <th key={col} style={s.th} onClick={() => toggleSort(col)}>
                    {label}{arrow(col)}
                  </th>
                ))}
                <th style={{ ...s.th, width: 40, cursor: 'default' }}></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c, i) => {
                const applicant = isApplicant(c);
                const eps       = getBestEps(c);
                const status    = getStatus(c);
                const latestDt  = getLatestDate(c);
                return (
                  <tr
                    key={c.id}
                    style={{ ...s.tr, background: i % 2 === 0 ? '#13151f' : '#1a1d27' }}
                    onClick={() => navigate(`/candidates/${c.id}`)}
                    onMouseEnter={e => (e.currentTarget.style.background = '#22253a')}
                    onMouseLeave={e => (e.currentTarget.style.background = i % 2 === 0 ? '#13151f' : '#1a1d27')}
                  >
                    {/* Name */}
                    <td style={s.td}>
                      <div style={s.nameCell}>
                        <div style={{ ...s.avatar, background: applicant ? 'linear-gradient(135deg,#f59e0b,#fbbf24)' : 'linear-gradient(135deg,#6c63ff,#8a84ff)' }}>
                          {c.name[0]?.toUpperCase()}
                        </div>
                        <span style={s.nameTxt}>{c.name}</span>
                      </div>
                    </td>
                    {/* Email */}
                    <td style={{ ...s.td, color: '#8b8fa8', fontSize: 13 }}>{c.email}</td>
                    {/* Source */}
                    <td style={s.td}>
                      <span style={applicant ? s.badgeApplicant : s.badgeRecruiter}>
                        {applicant ? 'Applicant' : 'Recruiter'}
                      </span>
                    </td>
                    {/* Score */}
                    <td style={s.td}>
                      {eps != null ? (
                        <span style={{ ...s.epsBadge, background: eps >= 90 ? 'rgba(34,197,94,0.12)' : eps >= 70 ? 'rgba(108,99,255,0.12)' : eps >= 50 ? 'rgba(245,158,11,0.12)' : 'rgba(239,68,68,0.12)',
                          color: eps >= 90 ? '#22c55e' : eps >= 70 ? '#8a84ff' : eps >= 50 ? '#f59e0b' : '#ef4444',
                          borderColor: eps >= 90 ? '#22c55e44' : eps >= 70 ? '#8a84ff44' : eps >= 50 ? '#f59e0b44' : '#ef444444' }}>
                          {eps}
                        </span>
                      ) : (
                        <span style={{ ...s.badge, color: status.color, borderColor: status.color+'44', background: status.color+'11' }}>
                          {status.label}
                        </span>
                      )}
                    </td>
                    {/* Date */}
                    <td style={{ ...s.td, color: '#8b8fa8', fontSize: 12, whiteSpace: 'nowrap' }}>
                      {latestDt.toLocaleString(undefined, { month:'short', day:'numeric', year:'numeric', hour:'2-digit', minute:'2-digit' })}
                    </td>
                    {/* Sessions */}
                    <td style={{ ...s.td, color: '#8b8fa8', fontSize: 13, textAlign: 'center' }}>
                      {c.meetings.length}
                    </td>
                    {/* Delete */}
                    <td style={{ ...s.td, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                      <button style={s.deleteBtn} onClick={e => handleDelete(c.id, e)} title="Delete">✕</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Layout>
  );
}

const s: Record<string, React.CSSProperties> = {
  topBar:      { display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:20 },
  heading:     { fontSize:26, fontWeight:700, color:'#e8eaf6' },
  subheading:  { fontSize:13, color:'#8b8fa8', marginTop:4 },
  addBtn:      { padding:'10px 20px', borderRadius:10, border:'none', background:'linear-gradient(135deg,#6c63ff,#8a84ff)', color:'#fff', fontSize:14, fontWeight:600, cursor:'pointer' },

  formCard:    { background:'#1a1d27', border:'1px solid #2e3150', borderRadius:16, padding:28, marginBottom:20 },
  formTitle:   { fontSize:16, fontWeight:600, marginBottom:20, color:'#e8eaf6' },
  form:        { display:'flex', flexDirection:'column', gap:16 },
  formRow:     { display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 },
  field:       { display:'flex', flexDirection:'column', gap:6 },
  flabel:      { fontSize:12, fontWeight:500, color:'#8b8fa8', textTransform:'uppercase', letterSpacing:'0.5px' },
  finput:      { padding:'11px 14px', borderRadius:8, border:'1px solid #2e3150', background:'#0f1117', color:'#e8eaf6', fontSize:14, outline:'none', fontFamily:'inherit' },
  formActions: { display:'flex', justifyContent:'flex-end', gap:12 },
  cancelBtn:   { padding:'10px 18px', borderRadius:8, border:'1px solid #2e3150', background:'transparent', color:'#8b8fa8', fontSize:14, cursor:'pointer', fontFamily:'inherit' },
  createBtn:   { padding:'10px 20px', borderRadius:8, border:'none', background:'linear-gradient(135deg,#6c63ff,#8a84ff)', color:'#fff', fontSize:14, fontWeight:600, cursor:'pointer', fontFamily:'inherit' },
  formErr:     { padding:'10px 14px', borderRadius:8, background:'rgba(239,68,68,0.1)', border:'1px solid rgba(239,68,68,0.3)', color:'#ef4444', fontSize:13 },

  filterBar:   { display:'flex', gap:8, alignItems:'center', flexWrap:'wrap', marginBottom:16, padding:'14px 16px', background:'#1a1d27', borderRadius:12, border:'1px solid #2e3150' },
  filterInput: { flex:'1 1 160px', minWidth:140, padding:'8px 12px', borderRadius:8, border:'1px solid #2e3150', background:'#0f1117', color:'#e8eaf6', fontSize:13, outline:'none', fontFamily:'inherit' },
  filterSelect:{ flex:'1 1 130px', minWidth:120, padding:'8px 10px', borderRadius:8, border:'1px solid #2e3150', background:'#0f1117', color:'#e8eaf6', fontSize:13, outline:'none', fontFamily:'inherit', cursor:'pointer' },
  filterDate:  { flex:'1 1 130px', minWidth:120, padding:'8px 10px', borderRadius:8, border:'1px solid #2e3150', background:'#0f1117', color:'#e8eaf6', fontSize:13, outline:'none', fontFamily:'inherit', cursor:'pointer' },
  clearBtn:    { padding:'8px 14px', borderRadius:8, border:'1px solid #3a2020', background:'rgba(239,68,68,0.08)', color:'#ef4444', fontSize:13, cursor:'pointer', fontFamily:'inherit', whiteSpace:'nowrap' },

  tableWrap:   { overflowX:'auto', borderRadius:12, border:'1px solid #2e3150' },
  table:       { width:'100%', borderCollapse:'collapse', fontSize:14 },
  th:          { padding:'12px 16px', textAlign:'left', fontSize:12, fontWeight:600, color:'#8b8fa8', textTransform:'uppercase', letterSpacing:'0.5px', background:'#1a1d27', borderBottom:'1px solid #2e3150', cursor:'pointer', whiteSpace:'nowrap', userSelect:'none' },
  tr:          { cursor:'pointer', transition:'background 0.1s' },
  td:          { padding:'12px 16px', borderBottom:'1px solid #1e2135', color:'#e8eaf6', verticalAlign:'middle' },

  nameCell:    { display:'flex', alignItems:'center', gap:10 },
  avatar:      { width:30, height:30, borderRadius:8, display:'flex', alignItems:'center', justifyContent:'center', fontSize:13, fontWeight:700, color:'#fff', flexShrink:0 },
  nameTxt:     { fontWeight:500, color:'#e8eaf6' },

  badgeApplicant: { fontSize:11, fontWeight:700, padding:'3px 8px', borderRadius:99, background:'rgba(245,158,11,0.12)', border:'1px solid rgba(245,158,11,0.35)', color:'#f59e0b', letterSpacing:'0.3px', textTransform:'uppercase', whiteSpace:'nowrap' },
  badgeRecruiter: { fontSize:11, fontWeight:700, padding:'3px 8px', borderRadius:99, background:'rgba(108,99,255,0.12)', border:'1px solid rgba(108,99,255,0.35)', color:'#8a84ff', letterSpacing:'0.3px', textTransform:'uppercase', whiteSpace:'nowrap' },
  badge:       { fontSize:11, fontWeight:600, padding:'3px 8px', borderRadius:99, border:'1px solid', whiteSpace:'nowrap' },
  epsBadge:    { fontSize:12, fontWeight:700, padding:'3px 10px', borderRadius:99, border:'1px solid', whiteSpace:'nowrap' },

  deleteBtn:   { background:'transparent', border:'none', color:'#8b8fa8', fontSize:14, cursor:'pointer', padding:'4px 8px', borderRadius:6, lineHeight:1 },
  empty:       { textAlign:'center', padding:60, color:'#8b8fa8' },
  emptyState:  { textAlign:'center', padding:'80px 20px', color:'#8b8fa8' },
};
