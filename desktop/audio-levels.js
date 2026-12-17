'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');

// Decode only a low-rate mono stream and reduce it to 50 ms RMS windows.
// Memory use is proportional to duration, not the size of the input file.
async function measureAudio(ffmpeg, input, onProgress = () => {}) {
  if (typeof input !== 'string' || !path.isAbsolute(input) || input.includes('\0')) throw new Error('Выберите исходный файл заново.');
  let stat;
  try { stat = await fs.stat(input); } catch { throw new Error('Исходный файл не найден. Добавьте его заново.'); }
  if (!stat.isFile()) throw new Error('Выберите обычный аудио- или видеофайл.');
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, ['-v', 'error', '-nostdin', '-protocol_whitelist', 'file,pipe', '-i', input, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-acodec', 'pcm_s16le', 'pipe:1'], {windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']});
    const levels = []; let sum = 0, count = 0, samples = 0, leftover = null, lastProgress = 0, settled = false, stderr = '';
    const fail = error => { if (!settled) { settled = true; reject(error); } };
    child.on('error', () => fail(new Error('Не удалось запустить декодер звука.')));
    child.stderr.on('data', chunk => { if (stderr.length < 2048) stderr += chunk.toString(); });
    child.stdout.on('data', chunk => {
      if (leftover !== null) { chunk = Buffer.concat([Buffer.from([leftover]), chunk]); leftover = null; }
      if (chunk.length % 2) { leftover = chunk[chunk.length - 1]; chunk = chunk.subarray(0, chunk.length - 1); }
      for (let i = 0; i < chunk.length; i += 2) {
        const value = chunk.readInt16LE(i) / 32768; sum += value * value; count++; samples++;
        if (count === 400) { levels.push(Math.sqrt(sum / count)); sum = 0; count = 0; }
      }
      if (Date.now() - lastProgress > 1000) { lastProgress = Date.now(); try { onProgress(samples / 8000); } catch {} }
    });
    child.on('close', code => {
      if (settled) return;
      if (code !== 0 || !samples) return fail(new Error('Не удалось прочитать звук: аудиодорожка отсутствует или её формат не поддерживается.'));
      if (count) levels.push(Math.sqrt(sum / count));
      settled = true; resolve({levels, duration: samples / 8000});
    });
  });
}
module.exports = { measureAudio };
