# ELSA Speech Scorer

A full-stack web app for scoring candidate speech using the ELSA Speech Analyzer API.

## Architecture

- **Frontend**: React 18 + Vite (port 5000, webview)
- **Backend**: Node.js + Express (port 3000, console workflow)
- **Audio processing**: FFmpeg (system dependency)

## Workflows

- `Start application` — Vite dev server on port 5000 (webview)
- `Backend API` — Express API server on port 3000

## Features

1. **Login** — Authenticate with ELSA credentials, choose Staging or Production environment
2. **Candidates** — Create candidates with name + email; view/delete
3. **File Upload** — Upload transcript (SRT, VTT, JSON, plain text) + meeting recording (any audio/video)
4. **Audio Extraction** — FFmpeg extracts only the candidate's speech segments using transcript timestamps
5. **ELSA Scoring** — Sends extracted audio to ELSA `score_audio_plus_elsa` API
6. **Score Display** — Shows EPS, CEFR, IELTS, Pronunciation, Intonation, Fluency, Grammar, Vocabulary

## Project Structure

```
server/
  index.js                  — Express entry point (port 3000)
  routes/
    auth.js                 — POST /api/auth/login
    candidates.js           — CRUD /api/candidates
    scoring.js              — POST /api/scoring/upload/:id and /api/scoring/score/:id
  utils/
    transcriptParser.js     — Parses SRT/VTT/JSON/plain text transcripts
    audioExtract.js         — FFmpeg audio segment extraction

client/
  src/
    App.tsx                 — Router + session context
    pages/
      LoginPage.tsx         — Login form
      CandidatesPage.tsx    — Candidate list + create
      CandidateDetailPage.tsx — Upload files + trigger scoring
    components/
      Layout.tsx            — App shell with header
      ScoreCard.tsx         — Score display with CEFR bars

uploads/                    — Temporary file storage (gitignored)
```

## ELSA API Endpoints

| Environment | Login | Scoring |
|-------------|-------|---------|
| Staging | `https://staging.elsanow.co/user/api/v1/account/login` | `https://silencer-stag.elsanow.co/api/v1/score_audio_plus_elsa` |
| Production | `https://pool.elsanow.io/user/api/v1/account/login` | `https://pool.elsanow.io/api/v1/score_audio_plus_elsa` |

## Supported Transcript Formats

- **SRT**: Standard subtitle format with speaker labels (`Speaker: text`)
- **VTT**: WebVTT format with `<v Speaker>` tags or `Speaker: text`
- **JSON**: Array of `{speaker, start, end, text}` objects
- **Zoom**: Tab-separated speaker + timestamp format
- **Plain text**: `Speaker [HH:MM:SS - HH:MM:SS]: text`
