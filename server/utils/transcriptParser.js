/**
 * Parses a transcript and extracts precise time segments where a specific
 * speaker (candidate) is talking.
 *
 * For the Gemini/Google Meet DOCX format (all speakers merged on one line per
 * time block), it uses proportional character-position timing to isolate each
 * speaker's exact turn within the block.
 *
 * Supported formats:
 *  - SRT    / VTT        — standard subtitle formats with per-cue timestamps
 *  - JSON                — [{speaker, start, end, text}]
 *  - Zoom tab-separated  — Speaker\tHH:MM:SS\ntext
 *  - Generic timestamped — Speaker [HH:MM:SS - HH:MM:SS]: text
 *  - Gemini/Google Meet  — HH:MM:SS blocks with all speakers on one line
 *  - Plain (no times)    — Speaker: text  → useFullAudio fallback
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

function reEscape(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Parse a concatenated block text into speaker turns with character positions.
 *
 * Format: "SpeakerA: text.SpeakerB: text.SpeakerA: more text."
 *
 * Returns: [{speaker, charStart, charEnd}]
 *
 * Strategy: find all occurrences of "CapWord CapWord:" anywhere in the text
 * and treat each as the start of a new speaker turn.
 */
function parseSpeakerTurns(blockText) {
  // Speaker label pattern: 1-4 Capitalized words followed by ":"
  // e.g. "Martyna Malinowska:" "Neeta Nelson:" "Eva Weidinger:" "Sohamm Sanghani:"
  const labelRe = /([A-Z][a-z]{1,25}(?:\s[A-Z][a-z]{1,25}){0,3})\s*:/g;

  const positions = [];
  let match;
  while ((match = labelRe.exec(blockText)) !== null) {
    positions.push({ speaker: match[1].trim(), index: match.index });
  }

  if (positions.length === 0) return [];

  const turns = [];
  for (let i = 0; i < positions.length; i++) {
    turns.push({
      speaker: positions[i].speaker,
      charStart: positions[i].index,
      charEnd: i + 1 < positions.length ? positions[i + 1].index : blockText.length,
    });
  }
  return turns;
}

/**
 * Convert speaker turns within a time block to absolute timestamps.
 * Uses proportional character-position within the block duration.
 */
function turnsToSegments(turns, blockStartSec, blockEndSec, candidateName) {
  const blockDuration = blockEndSec - blockStartSec;
  const totalChars    = turns.length > 0 ? turns[turns.length - 1].charEnd : 1;
  const segments      = [];

  for (const turn of turns) {
    if (!nameMatches(turn.speaker, candidateName)) continue;

    const relStart = turn.charStart / totalChars;
    const relEnd   = turn.charEnd   / totalChars;

    // +0.5s start offset: proportional timing puts us at "CandidateName:" but
    // the previous speaker is often still finishing their words at that position.
    // Skipping 0.5s gives them time to finish before we start capturing.
    // +0.3s end buffer: avoids clipping the candidate's last word.
    const start = Math.max(0, blockStartSec + relStart * blockDuration + 0.5);
    const end   = blockStartSec + relEnd * blockDuration + 0.3;

    if (end > start) {
      segments.push({ start, end });
    }
  }
  return segments;
}

function extractSegments(content, candidateName) {
  const segments = [];

  // ── JSON ──────────────────────────────────────────────────────────────────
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

  // ── SRT ───────────────────────────────────────────────────────────────────
  const srtBlockRe = /\d+\r?\n(\d{2}:\d{2}:\d{2}[,\.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,\.]\d{3})\r?\n([\s\S]*?)(?=\r?\n\r?\n|\r?\n\d+\r?\n|$)/g;
  let srtFound = false;
  let srtMatch;
  while ((srtMatch = srtBlockRe.exec(content)) !== null) {
    srtFound = true;
    const startSec = timeToSeconds(srtMatch[1]);
    const endSec   = timeToSeconds(srtMatch[2]);
    const text     = srtMatch[3].trim();
    const sm       = text.match(/^([^:\n]+):/);
    if (sm && nameMatches(sm[1].trim(), candidateName)) {
      segments.push({ start: startSec, end: endSec });
    }
  }
  if (srtFound && segments.length > 0) return segments;

  // ── VTT ───────────────────────────────────────────────────────────────────
  const vttBlockRe = /(\d{2}:\d{2}:\d{2}[\.,]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[\.,]\d{3})[^\n]*\r?\n([\s\S]*?)(?=\r?\n\r?\n|$)/g;
  let vttFound = false;
  let vttMatch;
  while ((vttMatch = vttBlockRe.exec(content)) !== null) {
    vttFound = true;
    const startSec = timeToSeconds(vttMatch[1]);
    const endSec   = timeToSeconds(vttMatch[2]);
    const text     = vttMatch[3].trim();
    const sm       = text.match(/^<v ([^>]+)>/) || text.match(/^([^:\n]+):/);
    if (sm && nameMatches(sm[1].trim(), candidateName)) {
      segments.push({ start: startSec, end: endSec });
    }
  }
  if (vttFound && segments.length > 0) return segments;

  // ── Gemini / Google Meet block format ─────────────────────────────────────
  // Structure: standalone "HH:MM:SS" lines, each followed by a paragraph where
  // ALL speaker turns are concatenated on ONE line with NO separator between them.
  // e.g. " Neeta Nelson: Hi.Martyna Malinowska: Hello.Neeta Nelson: Good."
  //
  // We parse each block's text into per-speaker turns, then use proportional
  // character-position timing to convert them to precise audio timestamps.
  const tsLineRe  = /^[ \t]*(\d{1,2}:\d{2}:\d{2})[ \t]*$/gm;
  const tsMatches = [...content.matchAll(tsLineRe)];

  if (tsMatches.length > 0) {
    for (let i = 0; i < tsMatches.length; i++) {
      const tsMatch      = tsMatches[i];
      const blockStartSec = timeToSeconds(tsMatch[1]);
      const blockEndSec   = i + 1 < tsMatches.length
        ? timeToSeconds(tsMatches[i + 1][1])
        : blockStartSec + 120;

      const blockStart = tsMatch.index + tsMatch[0].length;
      const blockEnd   = i + 1 < tsMatches.length ? tsMatches[i + 1].index : content.length;
      const blockText  = content.slice(blockStart, blockEnd);

      const turns = parseSpeakerTurns(blockText);
      const blockSegs = turnsToSegments(turns, blockStartSec, blockEndSec, candidateName);
      segments.push(...blockSegs);
    }
    if (segments.length > 0) return segments;
  }

  // ── Zoom tab-separated: "Speaker\t0:00:05\ntext" ─────────────────────────
  const zoomRe = /^(.+?)\t(\d{1,2}:\d{2}:\d{2})\r?\n([\s\S]*?)(?=\n.+?\t\d|$)/gm;
  let zoomFound = false;
  let zoomMatch;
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

  // ── No-timestamp plain text fallback ──────────────────────────────────────
  // If we find the candidate's name as a speaker label anywhere (even mid-line),
  // fall back to using the full audio file.
  const firstName  = candidateName.trim().split(' ')[0];
  const fullRe     = new RegExp(reEscape(candidateName.trim()) + '\\s*:', 'i');
  const firstRe    = new RegExp('\\b' + reEscape(firstName) + '\\s*:', 'i');
  if (fullRe.test(content) || firstRe.test(content)) {
    return { useFullAudio: true };
  }

  return [];
}

module.exports = { extractSegments, timeToSeconds, nameMatches };
