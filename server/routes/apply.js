const express = require('express');
const multer  = require('multer');
const path    = require('path');
const { v4: uuidv4 } = require('uuid');
const { candidates } = require('./candidates');
const { updateMeeting } = require('./candidates');

const router = express.Router();

const UPLOADS_DIR = path.join(__dirname, '../../uploads');
const fs = require('fs');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const DATA_DIR  = path.join(__dirname, '../../data');
const DATA_FILE = path.join(DATA_DIR, 'candidates.json');

function save(map) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(Array.from(map.values()), null, 2), 'utf8');
}

const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 500 * 1024 * 1024 } });

// POST /api/apply
// Public — no auth required. Accepts name, email, recording file.
// Finds or creates a candidate by email (source:'applicant') and appends a new meeting.
router.post('/', upload.single('recording'), (req, res) => {
  const { name, email } = req.body;

  if (!name || !name.trim()) return res.status(400).json({ error: 'Full name is required' });
  if (!email || !email.trim()) return res.status(400).json({ error: 'Email is required' });
  if (!req.file) return res.status(400).json({ error: 'Recording file is required' });

  const normalEmail = email.trim().toLowerCase();
  const now = new Date().toISOString();

  // Try to find existing applicant profile with same email
  let candidate = Array.from(candidates.values()).find(
    c => c.source === 'applicant' && c.email.toLowerCase() === normalEmail
  );

  if (!candidate) {
    candidate = {
      id: uuidv4(),
      name: name.trim(),
      email: email.trim(),
      createdAt: now,
      source: 'applicant',
      meetings: [],
    };
    candidates.set(candidate.id, candidate);
  }

  const submissionNumber = candidate.meetings.length + 1;
  const meeting = {
    id: uuidv4(),
    name: `Applicant Recording #${submissionNumber}`,
    createdAt: now,
    submittedAt: now,
    source: 'applicant',
    transcriptPath: null,
    transcriptName: null,
    recordingPath: req.file.path,
    recordingName: req.file.originalname,
    scores: null,
  };

  candidate.meetings.push(meeting);
  save(candidates);

  res.status(201).json({
    success: true,
    candidateId: candidate.id,
    meetingId: meeting.id,
    name: candidate.name,
    email: candidate.email,
    submissionNumber,
    recordingName: req.file.originalname,
  });
});

module.exports = router;
