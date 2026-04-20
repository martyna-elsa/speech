const express = require('express');
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const axios   = require('axios');
const FormData = require('form-data');
const { v4: uuidv4 } = require('uuid');
const mammoth = require('mammoth');
const { extractSegments }                    = require('../utils/transcriptParser');
const { extractAudioSegments, convertFullAudio } = require('../utils/audioExtract');
const { updateMeeting, getCandidate, candidates } = require('./candidates');

async function readTranscriptFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.docx') {
    const result = await mammoth.extractRawText({ path: filePath });
    return result.value;
  }
  return fs.readFileSync(filePath, 'utf8');
}

const router = express.Router();

const UPLOADS_DIR = path.join(__dirname, '../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 500 * 1024 * 1024 } });

// ── POST /api/scoring/upload/:candidateId/:meetingId ──────────────────────
router.post(
  '/upload/:candidateId/:meetingId',
  upload.fields([
    { name: 'transcript', maxCount: 1 },
    { name: 'recording',  maxCount: 1 },
  ]),
  (req, res) => {
    const { candidateId, meetingId } = req.params;
    const candidate = getCandidate(candidateId);
    if (!candidate) return res.status(404).json({ error: 'Candidate not found' });

    const meeting = candidate.meetings.find(m => m.id === meetingId);
    if (!meeting) return res.status(404).json({ error: 'Meeting not found' });

    const patch = {};
    if (req.files?.transcript?.[0]) {
      patch.transcriptPath = req.files.transcript[0].path;
      patch.transcriptName = req.files.transcript[0].originalname;
    }
    if (req.files?.recording?.[0]) {
      patch.recordingPath = req.files.recording[0].path;
      patch.recordingName = req.files.recording[0].originalname;
    }
    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }

    const updated = updateMeeting(candidateId, meetingId, patch);
    res.json(updated);
  }
);

// ── POST /api/scoring/score/:candidateId/:meetingId ───────────────────────
router.post('/score/:candidateId/:meetingId', async (req, res) => {
  const { candidateId, meetingId } = req.params;
  const { sessionToken, scoringUrl } = req.body;

  if (!sessionToken || !scoringUrl) {
    return res.status(400).json({ error: 'sessionToken and scoringUrl are required' });
  }

  const candidate = getCandidate(candidateId);
  if (!candidate) return res.status(404).json({ error: 'Candidate not found' });

  const meeting = candidate.meetings.find(m => m.id === meetingId);
  if (!meeting) return res.status(404).json({ error: 'Meeting not found' });

  const isApplicant = meeting.source === 'applicant' || candidate.source === 'applicant';

  if (isApplicant) {
    if (!meeting.recordingPath) {
      return res.status(400).json({ error: 'Recording must be uploaded first' });
    }
  } else {
    if (!meeting.transcriptPath || !meeting.recordingPath) {
      return res.status(400).json({ error: 'Both transcript and recording must be uploaded first' });
    }
  }

  try {
    // 1. Parse transcript for candidate speech segments (skip for applicant flow)
    let segments = null;
    if (!isApplicant && meeting.transcriptPath) {
      const transcriptContent = await readTranscriptFile(meeting.transcriptPath);
      segments = extractSegments(transcriptContent, candidate.name);
    }

    if (Array.isArray(segments)) {
      console.log(`[scoring] ${candidate.name} / ${meeting.name}: ${segments.length} raw segments`);
    } else {
      console.log(`[scoring] ${candidate.name} / ${meeting.name}: useFullAudio`);
    }

    if (Array.isArray(segments) && segments.length === 0) {
      return res.status(422).json({
        error: `"${candidate.name}" was not found as a speaker in the transcript.`,
        hint: 'Make sure the transcript contains the candidate\'s name followed by a colon, e.g. "Martyna Malinowska: ..."',
      });
    }

    // Keep only long segments (>= 20s) — these are continuous monologues where
    // the candidate is clearly speaking without interruption. Short segments
    // from back-and-forth exchanges are unreliable with proportional timing
    // and risk including other speakers' voices.
    const MIN_SEGMENT_SEC = 20;
    let filteredSegments = segments;
    if (Array.isArray(segments)) {
      filteredSegments = segments.filter(s => (s.end - s.start) >= MIN_SEGMENT_SEC);
      console.log(`[scoring] kept ${filteredSegments.length} segments >= ${MIN_SEGMENT_SEC}s (dropped ${segments.length - filteredSegments.length} short ones)`);
      if (filteredSegments.length === 0) {
        // Fallback: no long segments found, use the longest 3 we have
        filteredSegments = [...segments]
          .sort((a, b) => (b.end - b.start) - (a.end - a.start))
          .slice(0, 3);
        console.log(`[scoring] fallback: using top-3 longest segments`);
      }
    }

    // 2. Extract candidate-only audio
    const extractedPath = path.join(UPLOADS_DIR, `extracted_${candidateId}_${meetingId}_${Date.now()}.wav`);
    const usingFullAudio = segments === null || segments.useFullAudio === true;

    if (usingFullAudio) {
      await convertFullAudio(meeting.recordingPath, extractedPath);
    } else {
      await extractAudioSegments(meeting.recordingPath, filteredSegments, extractedPath);
    }

    // 3. Send to ELSA scoring API
    const form = new FormData();
    form.append('audio_file', fs.createReadStream(extractedPath), {
      filename: `${candidate.name.replace(/\s+/g, '_')}.wav`,
      contentType: 'audio/wav',
    });
    form.append('sync', 'True');
    form.append('return_json', 'True');

    const scoringResponse = await axios.post(scoringUrl, form, {
      headers: { ...form.getHeaders(), session_token: sessionToken },
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
      timeout: 300000,
    });

    // 4. Parse & save scores
    const data    = scoringResponse.data;
    const speaker = data?.speakers?.[0];
    const general = speaker?.metrics?.general_scores;

    const scores = {
      raw: data,
      summary: general ? {
        eps:           general.elsa?.eps_score,
        cefr:          general.cefr?.overall_cefr,
        ielts:         general.other_scores?.ielts_score,
        pronunciation: { score: general.elsa?.pronunciation_score, cefr: general.cefr?.pronunciation_cefr },
        intonation:    { score: general.elsa?.intonation_score,    cefr: general.cefr?.intonation_cefr },
        fluency:       { score: general.elsa?.fluency_score,       cefr: general.cefr?.fluency_cefr },
        grammar:       { score: general.elsa?.grammar_score,       cefr: general.cefr?.grammar_cefr },
        vocabulary:    { score: general.elsa?.vocabulary_score,    cefr: general.cefr?.vocabulary_cefr },
      } : null,
      segmentsFound:      usingFullAudio ? 'full audio' : filteredSegments.length,
      extractedAudioFile: path.basename(extractedPath),
      scoredAt:           new Date().toISOString(),
    };

    updateMeeting(candidateId, meetingId, { scores });

    res.json({ success: true, scores, meeting: candidate.meetings.find(m => m.id === meetingId) });
  } catch (err) {
    const status  = err.response?.status || 500;
    const message = err.response?.data?.message || err.response?.data || err.message || 'Scoring failed';
    res.status(status).json({ error: String(message) });
  }
});

// ── GET /api/scoring/audio/:candidateId/:meetingId ────────────────────────
router.get('/audio/:candidateId/:meetingId', (req, res) => {
  const { candidateId, meetingId } = req.params;
  const candidate = getCandidate(candidateId);
  if (!candidate) return res.status(404).json({ error: 'Candidate not found' });

  const meeting = candidate.meetings.find(m => m.id === meetingId);
  if (!meeting) return res.status(404).json({ error: 'Meeting not found' });

  const filename = meeting.scores?.extractedAudioFile
    || (meeting.scores?.extractedAudioPath ? path.basename(meeting.scores.extractedAudioPath) : null);
  if (!filename) return res.status(404).json({ error: 'No extracted audio available. Score the meeting first.' });

  const filePath = path.join(UPLOADS_DIR, filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Audio file not found on disk.' });
  }

  const safeName = candidate.name.replace(/[^a-z0-9_\-]/gi, '_') + `_${meeting.name.replace(/\s+/g, '_')}_extracted.wav`;
  res.setHeader('Content-Type', 'audio/wav');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  fs.createReadStream(filePath).pipe(res);
});

module.exports = router;
