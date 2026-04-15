const express = require('express');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');

const router = express.Router();

// File-based persistence — survives server restarts
const DATA_DIR = path.join(__dirname, '../../data');
const DATA_FILE = path.join(DATA_DIR, 'candidates.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function load() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const arr = JSON.parse(raw);
      const map = new Map();
      arr.forEach(c => map.set(c.id, c));
      return map;
    }
  } catch (_) {}
  return new Map();
}

function save(map) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(Array.from(map.values()), null, 2), 'utf8');
}

const candidates = load();

// GET /api/candidates
router.get('/', (req, res) => {
  res.json(Array.from(candidates.values()));
});

// POST /api/candidates
router.post('/', (req, res) => {
  const { name, email } = req.body;
  if (!name || !email) {
    return res.status(400).json({ error: 'name and email are required' });
  }
  const id = uuidv4();
  const candidate = {
    id,
    name,
    email,
    createdAt: new Date().toISOString(),
    transcript: null,
    recording: null,
    scores: null,
  };
  candidates.set(id, candidate);
  save(candidates);
  res.status(201).json(candidate);
});

// GET /api/candidates/:id
router.get('/:id', (req, res) => {
  const candidate = candidates.get(req.params.id);
  if (!candidate) return res.status(404).json({ error: 'Candidate not found' });
  res.json(candidate);
});

// DELETE /api/candidates/:id
router.delete('/:id', (req, res) => {
  if (!candidates.has(req.params.id)) {
    return res.status(404).json({ error: 'Candidate not found' });
  }
  candidates.delete(req.params.id);
  save(candidates);
  res.json({ success: true });
});

// Update candidate (used internally when files are uploaded or scores are set)
function updateCandidate(id, patch) {
  const existing = candidates.get(id);
  if (!existing) return null;
  const updated = { ...existing, ...patch };
  candidates.set(id, updated);
  save(candidates);
  return updated;
}

module.exports = { router, updateCandidate, candidates };
