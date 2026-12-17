const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { measureAudio } = require('../desktop/audio-levels');
const ffmpeg = process.env.REZKA_FFMPEG;
if (!ffmpeg) throw new Error('Set REZKA_FFMPEG to the ffmpeg executable');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rezka-audio-test-'));
function wave(file, length, loud) {
  const h = Buffer.alloc(44); h.write('RIFF',0); h.writeUInt32LE(36 + length,4); h.write('WAVEfmt ',8); h.writeUInt32LE(16,16); h.writeUInt16LE(1,20); h.writeUInt16LE(1,22); h.writeUInt32LE(8000,24); h.writeUInt32LE(16000,28); h.writeUInt16LE(2,32); h.writeUInt16LE(16,34); h.write('data',36); h.writeUInt32LE(length,40);
  const fd = fs.openSync(file,'w'); fs.writeSync(fd,h,0,h.length,0); fs.ftruncateSync(fd,44 + length);
  if (loud) { const samples = Buffer.alloc(8000); for (let i = 0; i < samples.length; i += 2) samples.writeInt16LE(12000,i); fs.writeSync(fd,samples,0,samples.length,44); }
  fs.closeSync(fd);
}
(async () => {
  try {
    const sample = path.join(dir,'sample.wav'); wave(sample,16000,true);
    const result = await measureAudio(ffmpeg,sample); assert.equal(result.duration,1); assert.equal(result.levels.length,20); assert.ok(result.levels[0] > .3); assert.equal(result.levels[19],0);
    await assert.rejects(measureAudio(ffmpeg,path.join(dir,'missing.wav')));
    if (process.env.REZKA_LARGE_TEST) {
      const large = path.join(dir,'large.wav'); wave(large, 251 * 1024 * 1024, false);
      const measured = await measureAudio(ffmpeg,large); assert.ok(measured.duration > 10000); assert.ok(measured.levels.length > 200000); console.log('Streamed >250 MiB successfully');
    }
    console.log('Native audio tests passed');
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
})().catch(err => { console.error(err); process.exitCode=1; });
