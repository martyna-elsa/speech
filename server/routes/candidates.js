const express = require('express');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();

// In-memory store (no DB required)
const candidates = new Map();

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
  res.json({ success: true });
});

// Update candidate (used internally when files are uploaded or scores are set)
function updateCandidate(id, patch) {
  const existing = candidates.get(id);
  if (!existing) return null;
  const updated = { ...existing, ...patch };
  candidates.set(id, updated);
  return updated;
}

module.exports = { router, updateCandidate, candidates };
