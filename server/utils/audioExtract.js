const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

/**
 * Extracts and concatenates audio segments from a recording file.
 * @param {string} inputFile  - path to the source audio/video file
 * @param {Array}  segments   - [{start, end}] in seconds
 * @param {string} outputFile - path for the merged output WAV
 */
async function extractAudioSegments(inputFile, segments, outputFile) {
  if (!segments || segments.length === 0) {
    throw new Error('No segments provided for extraction');
  }

  const tmpDir = path.dirname(outputFile);
  const segmentFiles = [];

  // Extract each segment
  for (let i = 0; i < segments.length; i++) {
    const { start, end } = segments[i];
    const duration = end - start;
    if (duration <= 0) continue;

    const segFile = path.join(tmpDir, `seg_${i}_${Date.now()}.wav`);
    segmentFiles.push(segFile);

    // Use output seeking (-ss after -i) for frame-accurate cuts.
    // This is slower than input seeking but avoids keyframe misalignment.
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',  inputFile,
      '-ss', String(start),
      '-t',  String(duration),
      '-vn',                     // no video
      '-acodec', 'pcm_s16le',   // WAV PCM
      '-ar', '16000',            // 16 kHz (good for speech recognition / scoring)
      '-ac', '1',                // mono
      segFile
    ]);
  }

  if (segmentFiles.length === 0) {
    throw new Error('No valid audio segments could be extracted');
  }

  if (segmentFiles.length === 1) {
    // Only one segment — just rename/copy
    fs.renameSync(segmentFiles[0], outputFile);
    return outputFile;
  }

  // Build a concat list file
  const concatList = path.join(tmpDir, `concat_${Date.now()}.txt`);
  const listContent = segmentFiles.map(f => `file '${f}'`).join('\n');
  fs.writeFileSync(concatList, listContent, 'utf8');

  await execFileAsync('ffmpeg', [
    '-y',
    '-f', 'concat',
    '-safe', '0',
    '-i', concatList,
    '-c', 'copy',
    outputFile
  ]);

  // Cleanup temp files
  segmentFiles.forEach(f => { try { fs.unlinkSync(f); } catch (_) {} });
  try { fs.unlinkSync(concatList); } catch (_) {}

  return outputFile;
}

/**
 * Converts the full recording to a WAV file (no segment cutting).
 * Used when the transcript has no timestamps but the candidate is present.
 */
async function convertFullAudio(inputFile, outputFile) {
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',  inputFile,
    '-vn',
    '-acodec', 'pcm_s16le',
    '-ar', '16000',
    '-ac', '1',
    outputFile
  ]);
  return outputFile;
}

module.exports = { extractAudioSegments, convertFullAudio };
