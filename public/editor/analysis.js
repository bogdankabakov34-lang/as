// Signal-based editing helpers; no speech recognition or AI is involved.
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.RezkaAnalysis = factory(); })(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function envelope(channels, sampleRate, step = 0.05) {
    if (!channels.length || !sampleRate) return [];
    const count = channels[0].length, size = Math.max(1, Math.round(sampleRate * step)), out = [];
    for (let start = 0; start < count; start += size) {
      let sum = 0, n = 0;
      for (let i = start; i < Math.min(count, start + size); i++) {
        let sample = 0; for (const c of channels) sample += c[i] || 0; sample /= channels.length;
        sum += sample * sample; n++;
      }
      out.push(Math.sqrt(sum / n));
    }
    return out;
  }
  function audibleRegions(levels, step, duration, thresholdDb = -35, minSilence = 0.5, padding = 0.12) {
    const threshold = Math.pow(10, thresholdDb / 20); let active = -1; const raw = [];
    for (let i = 0; i <= levels.length; i++) {
      const loud = i < levels.length && levels[i] >= threshold;
      if (loud && active < 0) active = i * step;
      if (!loud && active >= 0) { raw.push([active, Math.min(i * step, duration)]); active = -1; }
    }
    const merged = [];
    for (const [a,b] of raw) { const prev = merged[merged.length-1]; if (prev && a - prev[1] < minSilence) prev[1] = b; else merged.push([a,b]); }
    return merged.map(([a,b]) => [Math.max(0,a-padding), Math.min(duration,b+padding)]).reduce((acc, pair) => { const last = acc[acc.length-1]; if (last && pair[0] <= last[1]) last[1] = Math.max(last[1],pair[1]); else acc.push(pair); return acc; }, []);
  }
  function beats(levels, step, minGap = 0.3) {
    const candidates = [];
    for (let i = 1; i < levels.length - 1; i++) {
      const start = Math.max(0, i - Math.round(1 / step)); let mean = 0;
      for (let j = start; j < i; j++) mean += levels[j]; mean /= Math.max(1, i-start);
      if (levels[i] > 0.025 && levels[i] > mean * 1.45 && levels[i] >= levels[i-1] && levels[i] > levels[i+1]) {
        const time = i * step, prev = candidates[candidates.length - 1];
        if (prev && time - prev.time < minGap) { if (levels[i] > prev.level) candidates[candidates.length - 1] = {time,level:levels[i]}; }
        else candidates.push({time,level:levels[i]});
      }
    }
    return candidates.map(x => x.time);
  }
  function parseTime(value) {
    const parts = value.trim().split(':'); if (!parts.length || parts.length > 3 || parts.some(x => !/^\d+(?:\.\d+)?$/.test(x))) throw new Error('Неверный таймкод: ' + value);
    let result = 0; for (const part of parts) result = result * 60 + Number(part); return result;
  }
  function parseRanges(text, duration) {
    const lines = text.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean); if (!lines.length) throw new Error('Введите хотя бы один диапазон таймкодов.');
    return lines.map(line => { const p = line.split(/\s*[-–—]\s*/); if (p.length !== 2) throw new Error('Формат: 00:10-00:20'); const a = parseTime(p[0]), b = parseTime(p[1]); if (a < 0 || b <= a || b > duration) throw new Error('Диапазон вне видео или конец не позже начала: ' + line); return [a,b]; });
  }
  return { envelope, audibleRegions, beats, parseTime, parseRanges };
});
