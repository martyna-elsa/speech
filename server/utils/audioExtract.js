const { execFile } = require('child_process');
const path = require('path');
const fs   = require('fs');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

/**
 * Merge segments whose gap is smaller than `gapSec` seconds.
 * Also removes zero/negative-duration entries.
 * This dramatically reduces the number of FFmpeg operations needed.
 */
function mergeSegments(segments, gapSec = 1.5) {
  const valid = segments
    .filter(s => s.end > s.start)
    .sort((a, b) => a.start - b.start);

  if (valid.length === 0) return [];

  const merged = [{ ...valid[0] }];
  for (let i = 1; i < valid.length; i++) {
    const last = merged[merged.length - 1];
    if (valid[i].start - last.end <= gapSec) {
      // Extend current segment
      last.end = Math.max(last.end, valid[i].end);
    } else {
      merged.push({ ...valid[i] });
    }
  }
  return merged;
}

/**
 * Extracts and concatenates the candidate's speech segments from a recording.
 *
 * Uses a single FFmpeg pass with filter_complex so the input file is decoded
 * only once regardless of how many segments there are — much faster than
 * running FFmpeg N times sequentially.
 *
 * @param {string} inputFile  - source audio / video file
 * @param {Array}  segments   - [{start, end}] in seconds (raw, unmerged)
 * @param {string} outputFile - path for the output WAV
 */
async function extractAudioSegments(inputFile, segments, outputFile) {
  if (!segments || segments.length === 0) {
    throw new Error('No segments provided for extraction');
  }

  // Only merge truly overlapping segments (gap < 0).
  // Any positive gap means another speaker is talking in between — don't bridge it.
  const merged = mergeSegments(segments, 0);
  console.log(`[audioExtract] ${segments.length} raw segments → ${merged.length} after merging`);

  if (merged.length === 0) {
    throw new Error('No valid audio segments after merging');
  }

  if (merged.length === 1) {
    // Single segment — simple and fast
    const { start, end } = merged[0];
    await execFileAsync('ffmpeg', [
      '-y',
      '-ss', String(start),
      '-i',  inputFile,
      '-t',  String(end - start),
      '-vn',
      '-acodec', 'pcm_s16le',
      '-ar',     '16000',
      '-ac',     '1',
      outputFile,
    ]);
    return outputFile;
  }

  // Multiple segments — single-pass filter_complex
  // Reads the input file once and trims/concatenates internally.
  // Format:
  //   [0:a]atrim=start=S:end=E,asetpts=PTS-STARTPTS[s0]; ... [s0][s1]...concat=n=N:v=0:a=1[out]
  const filterParts = merged.map((seg, i) =>
    `[0:a]atrim=start=${seg.start}:end=${seg.end},asetpts=PTS-STARTPTS[s${i}]`
  );
  const concatInputs = merged.map((_, i) => `[s${i}]`).join('');
  const filterComplex =
    filterParts.join(';') + ';' +
    `${concatInputs}concat=n=${merged.length}:v=0:a=1[out]`;

  await execFileAsync('ffmpeg', [
    '-y',
    '-i',  inputFile,
    '-filter_complex', filterComplex,
    '-map', '[out]',
    '-acodec', 'pcm_s16le',
    '-ar',     '16000',
    '-ac',     '1',
    outputFile,
  ], { maxBuffer: 100 * 1024 * 1024 });

  return outputFile;
}

/**
 * Converts the full recording to a WAV (no segment cutting).
 * Used when transcript has no timestamps but candidate is present.
 */
async function convertFullAudio(inputFile, outputFile) {
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',  inputFile,
    '-vn',
    '-acodec', 'pcm_s16le',
    '-ar', '16000',
    '-ac', '1',
    outputFile,
  ]);
  return outputFile;
}

module.exports = { extractAudioSegments, convertFullAudio };
