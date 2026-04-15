/**
 * Parses a transcript file and extracts the time segments where
 * a specific speaker (candidate) is speaking.
 *
 * Supports common formats:
 *  - SRT:  index\nHH:MM:SS,ms --> HH:MM:SS,ms\nSpeaker: text
 *  - VTT:  HH:MM:SS.ms --> HH:MM:SS.ms\nSpeaker: text
 *  - Zoom: Speaker HH:MM:SS\ntext
 *  - Plain: Speaker Name [HH:MM:SS]: text
 *  - JSON: [{speaker, start, end, text}]
 */

function timeToSeconds(timeStr) {
  if (!timeStr) return 0;
  // Remove milliseconds portion variants: 00:01:23,456 | 00:01:23.456 | 00:01:23
  const clean = timeStr.replace(',', '.').trim();
  const parts = clean.split(':');
  if (parts.length === 3) {
    const [h, m, s] = parts;
    return parseFloat(h) * 3600 + parseFloat(m) * 60 + parseFloat(s);
  }
  if (parts.length === 2) {
    const [m, s] = parts;
    return parseFloat(m) * 60 + parseFloat(s);
  }
  return parseFloat(clean);
}

function normalizeName(name) {
  return name.trim().toLowerCase();
}

function extractSegments(content, candidateName) {
  const normalizedCandidate = normalizeName(candidateName);
  const segments = [];

  // ── Try JSON format first ──────────────────────────────────────────────────
  try {
    const json = JSON.parse(content);
    if (Array.isArray(json)) {
      for (const entry of json) {
        const speaker = entry.speaker || entry.name || entry.speaker_name || '';
        if (normalizeName(speaker).includes(normalizedCandidate) ||
            normalizedCandidate.includes(normalizeName(speaker).split(' ')[0])) {
          const start = typeof entry.start === 'number' ? entry.start : timeToSeconds(entry.start);
          const end   = typeof entry.end   === 'number' ? entry.end   : timeToSeconds(entry.end);
          if (end > start) segments.push({ start, end });
        }
      }
      if (segments.length > 0) return segments;
    }
  } catch (_) {
    // not JSON
  }

  // ── SRT format ────────────────────────────────────────────────────────────
  // Block: \d+\nHH:MM:SS,ms --> HH:MM:SS,ms\n[Speaker: ]text
  const srtBlockRe = /\d+\r?\n(\d{2}:\d{2}:\d{2}[,\.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,\.]\d{3})\r?\n([\s\S]*?)(?=\r?\n\r?\n|\r?\n\d+\r?\n|$)/g;
  let srtMatch;
  let srtFound = false;
  while ((srtMatch = srtBlockRe.exec(content)) !== null) {
    srtFound = true;
    const startSec = timeToSeconds(srtMatch[1]);
    const endSec   = timeToSeconds(srtMatch[2]);
    const text      = srtMatch[3].trim();
    // Speaker name usually prefixes text as "Name: ..."
    const speakerMatch = text.match(/^([^:\n]+):/);
    const speaker = speakerMatch ? speakerMatch[1].trim() : '';
    if (speaker && (normalizeName(speaker).includes(normalizedCandidate) ||
        normalizedCandidate.includes(normalizeName(speaker).split(' ')[0]))) {
      segments.push({ start: startSec, end: endSec });
    }
  }
  if (srtFound && segments.length > 0) return segments;

  // ── VTT format ────────────────────────────────────────────────────────────
  const vttBlockRe = /(\d{2}:\d{2}:\d{2}[\.,]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[\.,]\d{3})[^\n]*\r?\n([\s\S]*?)(?=\r?\n\r?\n|$)/g;
  let vttMatch;
  let vttFound = false;
  while ((vttMatch = vttBlockRe.exec(content)) !== null) {
    vttFound = true;
    const startSec = timeToSeconds(vttMatch[1]);
    const endSec   = timeToSeconds(vttMatch[2]);
    const text      = vttMatch[3].trim();
    const speakerMatch = text.match(/^<v ([^>]+)>/) || text.match(/^([^:\n]+):/);
    const speaker = speakerMatch ? speakerMatch[1].trim() : '';
    if (speaker && (normalizeName(speaker).includes(normalizedCandidate) ||
        normalizedCandidate.includes(normalizeName(speaker).split(' ')[0]))) {
      segments.push({ start: startSec, end: endSec });
    }
  }
  if (vttFound && segments.length > 0) return segments;

  // ── Zoom-style plain text ─────────────────────────────────────────────────
  // "Speaker Name  0:00:05\nSome text\n"
  const zoomRe = /^(.+?)\t(\d{1,2}:\d{2}:\d{2})\r?\n([\s\S]*?)(?=\n.+?\t\d|$)/gm;
  let zoomMatch;
  let zoomFound = false;
  while ((zoomMatch = zoomRe.exec(content)) !== null) {
    zoomFound = true;
    const speaker  = zoomMatch[1].trim();
    const startSec = timeToSeconds(zoomMatch[2]);
    if (normalizeName(speaker).includes(normalizedCandidate) ||
        normalizedCandidate.includes(normalizeName(speaker).split(' ')[0])) {
      segments.push({ start: startSec, end: startSec + 30 }); // estimate 30s
    }
  }
  if (zoomFound && segments.length > 0) return segments;

  // ── Fallback: generic "Speaker [HH:MM:SS - HH:MM:SS]: text" ─────────────
  const genericRe = /^([^\[\n]+)\s*\[(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–]\s*(\d{1,2}:\d{2}(?::\d{2})?)\]/gm;
  let genMatch;
  while ((genMatch = genericRe.exec(content)) !== null) {
    const speaker  = genMatch[1].trim();
    const startSec = timeToSeconds(genMatch[2]);
    const endSec   = timeToSeconds(genMatch[3]);
    if (normalizeName(speaker).includes(normalizedCandidate) ||
        normalizedCandidate.includes(normalizeName(speaker).split(' ')[0])) {
      segments.push({ start: startSec, end: endSec });
    }
  }

  return segments;
}

module.exports = { extractSegments, timeToSeconds };
