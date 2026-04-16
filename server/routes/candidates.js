const express = require('express');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');

const router = express.Router();

const DATA_DIR  = path.join(__dirname, '../../data');
const DATA_FILE = path.join(DATA_DIR, 'candidates.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// ── Migration: convert legacy flat-candidate to meetings model ────────────
function migrateLegacy(c) {
  if (c.meetings) return c;               // already migrated
  const hasPreviousData = !!(c.transcriptPath || c.scores);
  const legacy = {
    id: uuidv4(),
    name: 'Meeting 1',
    createdAt: c.createdAt || new Date().toISOString(),
    transcriptPath: c.transcriptPath || null,
    transcriptName: c.transcriptName || null,
    recordingPath:  c.recordingPath  || null,
    recordingName:  c.recordingName  || null,
    scores: c.scores || null,
  };
  return {
    id:        c.id,
    name:      c.name,
    email:     c.email,
    createdAt: c.createdAt,
    meetings:  hasPreviousData ? [legacy] : [],
  };
}

function load() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const arr = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      const map = new Map();
      arr.forEach(c => map.set(c.id, migrateLegacy(c)));
      return map;
    }
  } catch (_) {}
  return new Map();
}

function save(map) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(Array.from(map.values()), null, 2), 'utf8');
}

const candidates = load();

// ── Candidate routes ───────────────────────────────────────────────────────

// GET /api/candidates
router.get('/', (req, res) => {
  res.json(Array.from(candidates.values()));
});

// POST /api/candidates
router.post('/', (req, res) => {
  const { name, email } = req.body;
  if (!name || !email) return res.status(400).json({ error: 'name and email are required' });
  const candidate = { id: uuidv4(), name, email, createdAt: new Date().toISOString(), meetings: [] };
  candidates.set(candidate.id, candidate);
  save(candidates);
  res.status(201).json(candidate);
});

// GET /api/candidates/:id
router.get('/:id', (req, res) => {
  const c = candidates.get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Candidate not found' });
  res.json(c);
});

// DELETE /api/candidates/:id
router.delete('/:id', (req, res) => {
  if (!candidates.has(req.params.id)) return res.status(404).json({ error: 'Candidate not found' });
  candidates.delete(req.params.id);
  save(candidates);
  res.json({ success: true });
});

// ── Meeting routes ─────────────────────────────────────────────────────────

// GET /api/candidates/:id/meetings
router.get('/:id/meetings', (req, res) => {
  const c = candidates.get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Candidate not found' });
  res.json(c.meetings);
});

// POST /api/candidates/:id/meetings
router.post('/:id/meetings', (req, res) => {
  const c = candidates.get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Candidate not found' });
  const { name } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Meeting name is required' });
  const meeting = {
    id: uuidv4(),
    name: name.trim(),
    createdAt: new Date().toISOString(),
    transcriptPath: null,
    transcriptName: null,
    recordingPath: null,
    recordingName: null,
    scores: null,
  };
  c.meetings.push(meeting);
  save(candidates);
  res.status(201).json(meeting);
});

// DELETE /api/candidates/:id/meetings/:meetingId
router.delete('/:id/meetings/:meetingId', (req, res) => {
  const c = candidates.get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Candidate not found' });
  const idx = c.meetings.findIndex(m => m.id === req.params.meetingId);
  if (idx === -1) return res.status(404).json({ error: 'Meeting not found' });
  c.meetings.splice(idx, 1);
  save(candidates);
  res.json({ success: true });
});

// ── Helpers used by scoring routes ────────────────────────────────────────

function updateMeeting(candidateId, meetingId, patch) {
  const c = candidates.get(candidateId);
  if (!c) return null;
  const meeting = c.meetings.find(m => m.id === meetingId);
  if (!meeting) return null;
  Object.assign(meeting, patch);
  save(candidates);
  return meeting;
}

function getCandidate(id) {
  return candidates.get(id) || null;
}

module.exports = { router, updateMeeting, getCandidate, candidates };
