const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const FormData = require('form-data');
const { v4: uuidv4 } = require('uuid');
const mammoth = require('mammoth');
const { extractSegments } = require('../utils/transcriptParser');
const { extractAudioSegments, convertFullAudio } = require('../utils/audioExtract');
const { updateCandidate, candidates } = require('./candidates');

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

// POST /api/scoring/upload/:candidateId
// Fields: transcript (text file), recording (audio/video)
router.post(
  '/upload/:candidateId',
  upload.fields([
    { name: 'transcript', maxCount: 1 },
    { name: 'recording', maxCount: 1 },
  ]),
  (req, res) => {
    const { candidateId } = req.params;
    const candidate = candidates.get(candidateId);
    if (!candidate) return res.status(404).json({ error: 'Candidate not found' });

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

    const updated = updateCandidate(candidateId, patch);
    res.json(updated);
  }
);

// POST /api/scoring/score/:candidateId
// Body: { sessionToken, scoringUrl }
router.post('/score/:candidateId', async (req, res) => {
  const { candidateId } = req.params;
  const { sessionToken, scoringUrl } = req.body;

  if (!sessionToken || !scoringUrl) {
    return res.status(400).json({ error: 'sessionToken and scoringUrl are required' });
  }

  const candidate = candidates.get(candidateId);
  if (!candidate) return res.status(404).json({ error: 'Candidate not found' });

  if (!candidate.transcriptPath || !candidate.recordingPath) {
    return res.status(400).json({ error: 'Both transcript and recording must be uploaded first' });
  }

  try {
    // 1. Parse transcript for candidate segments
    const transcriptContent = await readTranscriptFile(candidate.transcriptPath);
    const segments = extractSegments(transcriptContent, candidate.name);

    if (Array.isArray(segments)) {
      console.log(`[scoring] ${candidate.name}: ${segments.length} segments`, segments.slice(0,5));
    } else {
      console.log(`[scoring] ${candidate.name}: useFullAudio`, segments);
    }

    // Speaker not found in transcript at all
    if (Array.isArray(segments) && segments.length === 0) {
      return res.status(422).json({
        error: `"${candidate.name}" was not found as a speaker in the transcript.`,
        hint: 'Make sure the transcript contains the candidate\'s name followed by a colon, e.g. "Martyna Malinowska: ..."',
      });
    }

    // 2. Extract audio
    const extractedPath = path.join(UPLOADS_DIR, `extracted_${candidateId}_${Date.now()}.wav`);
    const usingFullAudio = segments === null || segments.useFullAudio === true;

    if (usingFullAudio) {
      // Transcript has no timestamps — convert full recording to WAV
      await convertFullAudio(candidate.recordingPath, extractedPath);
    } else {
      await extractAudioSegments(candidate.recordingPath, segments, extractedPath);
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
      headers: {
        ...form.getHeaders(),
        session_token: sessionToken,
      },
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
      timeout: 300000,
    });

    // 4. Parse scores
    const data = scoringResponse.data;
    const speaker = data?.speakers?.[0];
    const general = speaker?.metrics?.general_scores;

    const scores = {
      raw: data,
      summary: general
        ? {
            eps: general.elsa?.eps_score,
            cefr: general.cefr?.overall_cefr,
            ielts: general.other_scores?.ielts_score,
            pronunciation: { score: general.elsa?.pronunciation_score, cefr: general.cefr?.pronunciation_cefr },
            intonation:    { score: general.elsa?.intonation_score,    cefr: general.cefr?.intonation_cefr },
            fluency:       { score: general.elsa?.fluency_score,       cefr: general.cefr?.fluency_cefr },
            grammar:       { score: general.elsa?.grammar_score,       cefr: general.cefr?.grammar_cefr },
            vocabulary:    { score: general.elsa?.vocabulary_score,    cefr: general.cefr?.vocabulary_cefr },
          }
        : null,
      segmentsFound: usingFullAudio ? 'full audio' : segments.length,
      extractedAudioFile: path.basename(extractedPath),
      scoredAt: new Date().toISOString(),
    };

    updateCandidate(candidateId, { scores });
    // Keep extracted file for download/verification — not deleted

    res.json({ success: true, scores, candidate: candidates.get(candidateId) });
  } catch (err) {
    const status = err.response?.status || 500;
    const message = err.response?.data?.message || err.response?.data || err.message || 'Scoring failed';
    res.status(status).json({ error: String(message) });
  }
});

// GET /api/scoring/audio/:candidateId — stream the extracted WAV for download
router.get('/audio/:candidateId', (req, res) => {
  const candidate = candidates.get(req.params.candidateId);
  if (!candidate) return res.status(404).json({ error: 'Candidate not found' });

  const filename = candidate.scores?.extractedAudioFile
    || (candidate.scores?.extractedAudioPath ? path.basename(candidate.scores.extractedAudioPath) : null);
  if (!filename) return res.status(404).json({ error: 'No extracted audio available. Score the candidate first.' });

  const filePath = path.join(UPLOADS_DIR, filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Audio file not found on disk.' });
  }

  const safeName = candidate.name.replace(/[^a-z0-9_\-]/gi, '_') + '_extracted.wav';
  res.setHeader('Content-Type', 'audio/wav');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  fs.createReadStream(filePath).pipe(res);
});

module.exports = router;
