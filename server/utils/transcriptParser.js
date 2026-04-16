/**
 * Parses a transcript file and extracts time segments where a specific
 * speaker (candidate) is talking.
 *
 * Supported formats:
 *  - SRT:    index\nHH:MM:SS,ms --> HH:MM:SS,ms\nSpeaker: text
 *  - VTT:    HH:MM:SS.ms --> HH:MM:SS.ms\nSpeaker: text
 *  - Zoom:   Speaker\tHH:MM:SS\ntext
 *  - Gemini/Google Meet DOCX: timestamp blocks with all speakers merged on one line
 *  - Generic: Speaker Name [HH:MM:SS - HH:MM:SS]: text
 *  - JSON:   [{speaker, start, end, text}]
 *  - No-timestamp plain: Speaker Name: text  → useFullAudio fallback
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
  const firstWord = c.split(' ')[0];
  if (firstWord.length > 2 && s.includes(firstWord)) return true;
  return false;
}

/**
 * Escape a string for use in a RegExp.
 */
function reEscape(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Given a block of text where speakers are concatenated without newlines,
 * e.g. "Name1: text.Name2: text2.Name1: more text."
 * returns true if the candidate speaks in this block.
 */
function candidateSpeaksInBlock(blockText, candidateName) {
  // Build a pattern that matches "CandidateName:" anywhere in the text
  const firstName = candidateName.trim().split(' ')[0];
  const fullRe = new RegExp(reEscape(candidateName.trim()) + '\\s*:', 'i');
  const firstRe = new RegExp('\\b' + reEscape(firstName) + '\\s*:', 'i');
  return fullRe.test(blockText) || firstRe.test(blockText);
}

function extractSegments(content, candidateName) {
  const segments = [];

  // ── JSON format ───────────────────────────────────────────────────────────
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

  // ── Gemini / Google Meet block format ─────────────────────────────────────
  // Structure:  "HH:MM:SS\n\n[all speakers on one line]\n\nHH:MM:SS\n\n..."
  // Timestamps appear on their own line; speaker turns are merged on one line.
  const tsLineRe = /^[ \t]*(\d{1,2}:\d{2}:\d{2})[ \t]*$/gm;
  const tsMatches = [...content.matchAll(tsLineRe)];
  if (tsMatches.length > 0) {
    // Build blocks: { startSec, endSec, text }
    for (let i = 0; i < tsMatches.length; i++) {
      const tsMatch  = tsMatches[i];
      const startSec = timeToSeconds(tsMatch[1]);
      const endSec   = i + 1 < tsMatches.length
        ? timeToSeconds(tsMatches[i + 1][1])
        : startSec + 120; // last block — estimate 2 min

      // Content between this timestamp and the next
      const blockStart = tsMatch.index + tsMatch[0].length;
      const blockEnd   = i + 1 < tsMatches.length ? tsMatches[i + 1].index : content.length;
      const blockText  = content.slice(blockStart, blockEnd);

      if (candidateSpeaksInBlock(blockText, candidateName)) {
        segments.push({ start: startSec, end: endSec });
      }
    }
    if (segments.length > 0) return segments;
  }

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

  // ── No-timestamp plain: "Speaker Name: text" anywhere in content ──────────
  // Speaker names can appear anywhere (start of line or mid-line).
  const firstName = candidateName.trim().split(' ')[0];
  const fullRe  = new RegExp(reEscape(candidateName.trim()) + '\\s*:', 'i');
  const firstRe = new RegExp('\\b' + reEscape(firstName) + '\\s*:', 'i');
  if (fullRe.test(content) || firstRe.test(content)) {
    return { useFullAudio: true };
  }

  // Speaker not found at all
  return [];
}

module.exports = { extractSegments, timeToSeconds, nameMatches };
