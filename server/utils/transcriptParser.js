/**
 * Parses a transcript file and extracts the time segments where
 * a specific speaker (candidate) is speaking.
 *
 * Supports common formats:
 *  - SRT:  index\nHH:MM:SS,ms --> HH:MM:SS,ms\nSpeaker: text
 *  - VTT:  HH:MM:SS.ms --> HH:MM:SS.ms\nSpeaker: text
 *  - Zoom: Speaker\tHH:MM:SS\ntext
 *  - Plain with timestamps: Speaker Name [HH:MM:SS - HH:MM:SS]: text
 *  - JSON: [{speaker, start, end, text}]
 *  - No-timestamp plain: Speaker Name: text  (falls back to full audio)
 */

function timeToSeconds(timeStr) {
  if (!timeStr) return 0;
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

function nameMatches(speaker, candidateName) {
  const s = normalizeName(speaker);
  const c = normalizeName(candidateName);
  if (s === c) return true;
  if (s.includes(c) || c.includes(s)) return true;
  // Match on first name only (e.g. "Martyna" matches "Martyna Malinowska")
  const firstWord = c.split(' ')[0];
  if (firstWord.length > 2 && s.startsWith(firstWord)) return true;
  return false;
}

/**
 * Returns segments array. If empty but speaker IS present (no timestamps),
 * returns { useFullAudio: true }. If speaker not found, returns [].
 */
function extractSegments(content, candidateName) {
  const segments = [];

  // ── Try JSON format first ──────────────────────────────────────────────────
  try {
    const json = JSON.parse(content);
    if (Array.isArray(json)) {
      for (const entry of json) {
        const speaker = entry.speaker || entry.name || entry.speaker_name || '';
        if (nameMatches(speaker, candidateName)) {
          const start = typeof entry.start === 'number' ? entry.start : timeToSeconds(entry.start);
          const end   = typeof entry.end   === 'number' ? entry.end   : timeToSeconds(entry.end);
          if (end > start) segments.push({ start, end });
        }
      }
      if (segments.length > 0) return segments;
    }
  } catch (_) {}

  // ── SRT format ────────────────────────────────────────────────────────────
  const srtBlockRe = /\d+\r?\n(\d{2}:\d{2}:\d{2}[,\.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,\.]\d{3})\r?\n([\s\S]*?)(?=\r?\n\r?\n|\r?\n\d+\r?\n|$)/g;
  let srtMatch;
  let srtFound = false;
  while ((srtMatch = srtBlockRe.exec(content)) !== null) {
    srtFound = true;
    const startSec = timeToSeconds(srtMatch[1]);
    const endSec   = timeToSeconds(srtMatch[2]);
    const text     = srtMatch[3].trim();
    const speakerMatch = text.match(/^([^:\n]+):/);
    const speaker = speakerMatch ? speakerMatch[1].trim() : '';
    if (speaker && nameMatches(speaker, candidateName)) {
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
    const text     = vttMatch[3].trim();
    const speakerMatch = text.match(/^<v ([^>]+)>/) || text.match(/^([^:\n]+):/);
    const speaker = speakerMatch ? speakerMatch[1].trim() : '';
    if (speaker && nameMatches(speaker, candidateName)) {
      segments.push({ start: startSec, end: endSec });
    }
  }
  if (vttFound && segments.length > 0) return segments;

  // ── Zoom tab-separated: "Speaker Name\t0:00:05\ntext" ────────────────────
  const zoomRe = /^(.+?)\t(\d{1,2}:\d{2}:\d{2})\r?\n([\s\S]*?)(?=\n.+?\t\d|$)/gm;
  let zoomMatch;
  let zoomFound = false;
  while ((zoomMatch = zoomRe.exec(content)) !== null) {
    zoomFound = true;
    const speaker  = zoomMatch[1].trim();
    const startSec = timeToSeconds(zoomMatch[2]);
    if (nameMatches(speaker, candidateName)) {
      segments.push({ start: startSec, end: startSec + 30 });
    }
  }
  if (zoomFound && segments.length > 0) return segments;

  // ── Generic "Speaker [HH:MM:SS - HH:MM:SS]: text" ────────────────────────
  const genericRe = /^([^\[\n]+)\s*\[(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–]\s*(\d{1,2}:\d{2}(?::\d{2})?)\]/gm;
  let genMatch;
  while ((genMatch = genericRe.exec(content)) !== null) {
    const speaker  = genMatch[1].trim();
    const startSec = timeToSeconds(genMatch[2]);
    const endSec   = timeToSeconds(genMatch[3]);
    if (nameMatches(speaker, candidateName)) {
      segments.push({ start: startSec, end: endSec });
    }
  }
  if (segments.length > 0) return segments;

  // ── No-timestamp plain text: "Speaker Name: text" ────────────────────────
  // If we find the candidate's name as a speaker label but no timestamps,
  // signal that the full audio should be used.
  const plainSpeakerRe = /^([A-Z][^\n:]{1,60}):\s*.+/gm;
  let plainMatch;
  while ((plainMatch = plainSpeakerRe.exec(content)) !== null) {
    const speaker = plainMatch[1].trim();
    if (nameMatches(speaker, candidateName)) {
      return { useFullAudio: true };
    }
  }

  // Speaker not found in transcript at all
  return [];
}

module.exports = { extractSegments, timeToSeconds, nameMatches };
