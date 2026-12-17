(() => {
  const $ = id => document.getElementById(id);
  const video = $('video'), files = [], clips = [];
  let selected = -1, zoom = 1, playing = false, exporting = false, timer, audioContext, audioDestination;
  let db, savingTimer, restoring = true, saveWarning = false, musicFile = null, logo = null, logoUrl = null, musicElement, musicSource, musicGain, musicPath = null, analyzing = false;
  const format = n => { n = Math.max(0, Math.floor(n || 0)); return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; };
  function toast(message) { $('toast').textContent = message; $('toast').classList.add('show'); clearTimeout(timer); timer = setTimeout(() => $('toast').classList.remove('show'), 4000); }
  function tab(name) { document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name)); $('autoPanel').hidden = name !== 'auto'; $('manualPanel').hidden = name !== 'manual'; }
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => tab(b.dataset.tab));
  $('railAuto').onclick = () => { tab('auto'); document.querySelector('.settings').scrollIntoView({behavior:'smooth', block:'nearest'}); };
  $('railTimeline').onclick = () => $('timeline').scrollIntoView({behavior:'smooth'});
  $('addSmall').onclick = $('emptyUpload').onclick = () => $('fileInput').click();
  const upload = document.querySelector('.upload');
  ['dragenter','dragover'].forEach(e => upload.addEventListener(e, ev => { ev.preventDefault(); upload.classList.add('drag'); }));
  ['dragleave','drop'].forEach(e => upload.addEventListener(e, ev => { ev.preventDefault(); upload.classList.remove('drag'); }));
  upload.addEventListener('drop', e => addFiles(e.dataTransfer.files));
  $('fileInput').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
  async function addFiles(list) {
    if (exporting || restoring) return toast('Дождитесь загрузки проекта.');
    for (const file of list) {
      if (!file.type.startsWith('video/')) { toast('Выберите видеофайл, поддерживаемый браузером.'); continue; }
      const url = URL.createObjectURL(file), probe = document.createElement('video');
      try {
        const duration = await new Promise((resolve, reject) => { probe.preload = 'metadata'; probe.onloadedmetadata = () => Number.isFinite(probe.duration) && probe.duration > 0 ? resolve(probe.duration) : reject(); probe.onerror = reject; probe.src = url; });
        const nativePath = window.rezkaDesktop ? window.rezkaDesktop.getPathForFile(file) : null;
        const item = { name: file.name, url, duration, blob: file, nativePath }; files.push(item); clips.push({file:item, start:0, end:duration});
        if (selected < 0) { selected = 0; loadSelected(); }
      } catch { URL.revokeObjectURL(url); toast(`Не удалось открыть ${file.name}. Попробуйте другой формат.`); }
    }
    render();
  }
  function render() {
    $('count').textContent = files.length; $('fileCount').textContent = `${files.length} файлов`;
    $('fileList').replaceChildren();
    if (!files.length) $('fileList').innerHTML = '<div class="empty-list"><span>▧</span>Здесь появятся ваши файлы</div>';
    files.forEach(file => {
      const row = document.createElement('div'); row.className = 'file';
      const thumb = document.createElement('div'); thumb.className = 'file-thumb'; thumb.textContent = '▶';
      const info = document.createElement('div'); info.className = 'file-info'; const name = document.createElement('b'); name.textContent = file.name; const dur = document.createElement('small'); dur.textContent = format(file.duration); info.append(name, dur);
      const add = document.createElement('button'); add.textContent = '+'; add.title = 'Добавить на дорожку'; add.onclick = () => { if (exporting) return; clips.push({file, start:0, end:file.duration}); selected = clips.length - 1; loadSelected(); render(); }; row.append(thumb, info, add); $('fileList').append(row);
    });
    const track = $('track'); track.replaceChildren();
    if (!clips.length) track.innerHTML = '<div id="trackEmpty"><span>＋</span> Добавьте видео на монтажный стол</div>';
    clips.forEach((clip, i) => { const el = document.createElement('button'); el.className = 'clip' + (i === selected ? ' selected' : ''); el.style.width = `${Math.max(75, (clip.end - clip.start) * 18 * zoom)}px`; const name = document.createElement('b'); name.textContent = clip.file.name; const duration = document.createElement('small'); duration.textContent = `${format(clip.start)} — ${format(clip.end)}`; el.append(name, duration); el.onclick = () => { if (exporting) return; playing = false; video.pause(); selected = i; loadSelected(); render(); }; track.append(el); });
    $('total').textContent = format(clips.reduce((sum,c) => sum+(c.end-c.start)/Number($('speed').value),0)); $('zoomLabel').textContent = `${Math.round(zoom*100)}%`;
    scheduleSave();
    const clip = clips[selected]; $('manualEmpty').hidden = !!clip; $('clipControls').hidden = !clip;
    if (clip) { $('start').value = Number(clip.start.toFixed(2)); $('end').value = Number(clip.end.toFixed(2)); $('start').max = clip.file.duration; $('end').max = clip.file.duration; }
  }
  function loadSelected() {
    const clip = clips[selected];
    if (!clip) { video.pause(); video.removeAttribute('src'); video.load(); video.style.display = 'none'; $('previewEmpty').hidden = false; $('currentTime').textContent = $('duration').textContent = '00:00'; return; }
    video.style.display = 'block'; $('previewEmpty').hidden = true; video.playbackRate = Number($('speed').value);
    if (video.src !== clip.file.url) { video.src = clip.file.url; }
    video.currentTime = clip.start; $('currentTime').textContent = format(clip.start); $('duration').textContent = format(clip.end); $('play').textContent = '▶';
  }
  if (window.rezkaDesktop) window.rezkaDesktop.onAnalysisProgress(seconds => { if (analyzing) $('auto').textContent = `Анализ: ${format(seconds)}`; });
  $('autoMode').onchange = () => { $('silenceOptions').hidden = $('autoMode').value !== 'silence'; $('timecodeOptions').hidden = $('autoMode').value !== 'timecodes'; };
  $('musicFile').onchange = e => { if (exporting || analyzing) return; musicFile = e.target.files[0] || null; musicPath = musicFile && window.rezkaDesktop ? window.rezkaDesktop.getPathForFile(musicFile) : null; $('musicInfo').textContent = musicFile ? musicFile.name : 'Без музыки'; };
  $('logoFile').onchange = e => { if (exporting || analyzing) return; if (logoUrl) URL.revokeObjectURL(logoUrl); const file = e.target.files[0]; logo = null; logoUrl = file ? URL.createObjectURL(file) : null; if (logoUrl) { const img = new Image(); img.onload = () => { logo = img; }; img.onerror = () => toast('Не удалось открыть логотип.'); img.src = logoUrl; } };
  async function decodeAudio(file) {
    if (file.size > 250 * 1024 * 1024) throw new Error('Файл слишком велик для анализа в памяти (максимум 250 МБ).');
    const ctx = new AudioContext();
    try { return await ctx.decodeAudioData(await file.arrayBuffer()); }
    catch { throw new Error('Не удалось прочитать аудиодорожку. Проверьте формат и наличие звука.'); }
    finally { await ctx.close(); }
  }
  async function levelsOf(file, nativePath) {
    if (window.rezkaDesktop) { if (!nativePath) throw new Error('Для старого проекта нажмите «Новый проект» и заново добавьте исходные файлы: ранее их пути не сохранялись.'); try { return await window.rezkaDesktop.analyzeAudio(nativePath); } catch (error) { throw new Error(error.message || 'Не удалось проанализировать звук.'); } }
    const buffer = await decodeAudio(file); const channels = [];
    for (let i = 0; i < buffer.numberOfChannels; i++) channels.push(buffer.getChannelData(i));
    return { levels: RezkaAnalysis.envelope(channels, buffer.sampleRate), duration: buffer.duration };
  }
  $('auto').onclick = async () => {
    if (exporting || analyzing) return;
    if (!files.length) return toast('Сначала загрузите видео.');
    const length = Number($('segment').value), mode = $('autoMode').value;
    if ((mode === 'all' || mode === 'alternate') && (!Number.isFinite(length) || length < .5 || length > 300)) return toast('Укажите длительность от 0,5 до 300 секунд.');
    analyzing = true; $('auto').disabled = true; $('auto').textContent = 'Анализ…';
    try {
      const result = [];
      if (mode === 'timecodes') {
        RezkaAnalysis.parseRanges($('timecodes').value, files[0].duration).forEach(([start,end]) => result.push({file:files[0],start,end}));
      } else if (mode === 'silence') {
        const threshold = Number($('threshold').value); if (!Number.isFinite(threshold) || threshold < -80 || threshold > -5) throw new Error('Порог должен быть от −80 до −5 дБ.');
        for (const file of files) { const audio = await levelsOf(file.blob, file.nativePath); RezkaAnalysis.audibleRegions(audio.levels, .05, Math.min(file.duration,audio.duration), threshold).forEach(([start,end]) => { if (end - start >= .1) result.push({file,start,end}); }); }
      } else if (mode === 'beats') {
        if (!musicFile) throw new Error('Добавьте музыку для поиска ударов.');
        const music = await levelsOf(musicFile, musicPath), cuts = RezkaAnalysis.beats(music.levels,.05);
        if (cuts.length < 2) throw new Error('Удары не найдены. Попробуйте музыку с более выраженным ритмом.');
        const points = [0, ...cuts.filter(x => x > .3 && x < music.duration - .2), music.duration];
        const speed = Number($('speed').value); let index = 0, position = 0;
        for (let i = 0; i < points.length - 1 && index < files.length; i++) {
          let need = (points[i+1] - points[i]) * speed;
          while (need > .001 && index < files.length) { const file = files[index], take = Math.min(need,file.duration-position); if (take > .001) result.push({file,start:position,end:position+take}); position += take; need -= take; if (position >= file.duration - .001) { index++; position = 0; } }
        }
      } else {
        const count = files.reduce((n,f) => n + Math.ceil(f.duration / length), 0); if (count > 2000) throw new Error('Слишком много фрагментов. Увеличьте их длительность.');
        files.forEach(file => { for (let start = 0, i = 0; start < file.duration; start += length, i++) if (mode === 'all' || i % 2 === 0) result.push({ file, start, end: Math.min(start + length, file.duration) }); });
      }
      if (!result.length) throw new Error('Подходящих фрагментов не найдено. Измените настройки.');
      if (result.length > 2000) throw new Error('Получилось более 2000 фрагментов.');
      playing = false; video.pause(); clips.splice(0, clips.length, ...result); selected = 0; loadSelected(); render(); toast(`Готово: ${result.length} фрагментов. Проверьте результат вручную.`);
    } catch (error) { toast(error.message || 'Не удалось обработать файлы.'); }
    finally { analyzing = false; $('auto').disabled = false; $('auto').textContent = '✦  Создать нарезку'; }
  };
  $('speed').onchange = () => { video.playbackRate = Number($('speed').value); render(); };
  $('applyTrim').onclick = () => { if (exporting) return; const clip = clips[selected]; if (!clip) return; const start = Number($('start').value), end = Number($('end').value); if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > clip.file.duration || end - start < .1) return toast('Проверьте границы: конец должен быть позже начала и не выходить за длительность видео.'); clip.start = start; clip.end = end; playing = false; video.pause(); loadSelected(); render(); toast('Обрезка применена.'); };
  function move(delta) { if (exporting) return; const next = selected + delta; if (selected < 0 || next < 0 || next >= clips.length) return; [clips[selected], clips[next]] = [clips[next], clips[selected]]; selected = next; render(); }
  $('moveLeft').onclick = () => move(-1); $('moveRight').onclick = () => move(1);
  $('remove').onclick = () => { if (selected < 0 || exporting) return; playing = false; video.pause(); clips.splice(selected,1); selected = clips.length ? Math.min(selected, clips.length-1) : -1; loadSelected(); render(); };
  $('split').onclick = () => { if (exporting) return; const c = clips[selected]; if (!c) return toast('Выберите клип.'); const at = video.currentTime; if (at <= c.start + .1 || at >= c.end - .1) return toast('Воспроизведите видео до нужного места, затем нажмите «Разрезать».'); clips.splice(selected,1,{...c,end:at},{...c,start:at}); selected++; playing = false; video.pause(); loadSelected(); render(); };
  $('zoomIn').onclick = () => { zoom = Math.min(3, zoom + .25); render(); }; $('zoomOut').onclick = () => { zoom = Math.max(.5, zoom - .25); render(); };
  $('play').onclick = async () => { if (selected < 0 || exporting) return; if (!video.paused) { playing = false; video.pause(); $('play').textContent = '▶'; } else { if (video.currentTime >= clips[selected].end - .05) video.currentTime = clips[selected].start; playing = true; try { await video.play(); $('play').textContent = '❚❚'; } catch { playing = false; toast('Не удалось воспроизвести видео.'); } } };
  $('back').onclick = () => { if (!exporting && clips[selected]) video.currentTime = Math.max(clips[selected].start, video.currentTime - 5); }; $('forward').onclick = () => { if (!exporting && clips[selected]) video.currentTime = Math.min(clips[selected].end, video.currentTime + 5); };
  video.ontimeupdate = () => { $('currentTime').textContent = format(video.currentTime); if (playing && !exporting && clips[selected] && video.currentTime >= clips[selected].end - .04) { if (selected + 1 < clips.length) { selected++; loadSelected(); render(); video.play().then(() => $('play').textContent = '❚❚').catch(() => { playing = false; }); } else { playing = false; video.pause(); $('play').textContent = '▶'; } } };
  video.onended = () => { if (playing && !exporting && selected + 1 < clips.length) { selected++; loadSelected(); render(); video.play().catch(() => { playing = false; }); } else if (!exporting) { playing = false; $('play').textContent = '▶'; } };
  $('export').onclick = async () => {
    if (!clips.length) return toast('Добавьте видео на монтажный стол.');
    if (!window.MediaRecorder || !window.AudioContext || !HTMLCanvasElement.prototype.captureStream) return toast('Экспорт не поддерживается этим браузером. Попробуйте Chrome или Edge.');
    if (exporting || analyzing) return;
    exporting = true; playing = false; video.pause(); $('export').disabled = true; $('export').textContent = 'Экспорт…';
    toast('Экспорт идёт в реальном времени. Не закрывайте вкладку.');
    let recorder, stream, animation;
    try {
      const canvas = document.createElement('canvas'); const first = clips[0];
      video.src = first.file.url; await new Promise((resolve,reject) => { video.onloadedmetadata = resolve; video.onerror = reject; }); video.onloadedmetadata = null; video.onerror = null;
      const scale = Math.min(1, 1280 / video.videoWidth, 720 / video.videoHeight); canvas.width = Math.max(2, Math.floor(video.videoWidth * scale / 2) * 2); canvas.height = Math.max(2, Math.floor(video.videoHeight * scale / 2) * 2);
      const ctx = canvas.getContext('2d'); stream = canvas.captureStream(30);
      // A single media element feeds a stable audio track even when the source changes.
      if (!audioContext) { audioContext = new AudioContext(); const source = audioContext.createMediaElementSource(video); audioDestination = audioContext.createMediaStreamDestination(); source.connect(audioDestination); source.connect(audioContext.destination); } await audioContext.resume(); audioDestination.stream.getAudioTracks().forEach(t => stream.addTrack(t.clone()));
      if (musicFile) { if (!musicElement) { musicElement = document.createElement('audio'); musicSource = audioContext.createMediaElementSource(musicElement); musicGain = audioContext.createGain(); musicSource.connect(musicGain); musicGain.connect(audioDestination); musicGain.connect(audioContext.destination); } musicElement.src = URL.createObjectURL(musicFile); musicElement.currentTime = 0; musicGain.gain.value = Math.max(0, Math.min(1, Number($('musicVolume').value) / 100 || 0)); }
      video.playbackRate = Number($('speed').value);
      const type = ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(t => MediaRecorder.isTypeSupported(t)); if (!type) throw new Error('Браузер не поддерживает запись WebM.');
      const chunks = []; recorder = new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:4000000}); recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      const finished = new Promise((resolve,reject) => { recorder.onstop = resolve; recorder.onerror = reject; });
      function draw() {
        ctx.fillStyle = '#000'; ctx.fillRect(0,0,canvas.width,canvas.height);
        if (video.readyState >= 2) {
          const clip = clips[selected], elapsed = clip ? (video.currentTime - clip.start) / video.playbackRate : 0, remaining = clip ? (clip.end - video.currentTime) / video.playbackRate : 0;
          const style = $('template').value, dynamic = style === 'dynamic';
          const fade = style === 'none' ? 1 : Math.max(0, Math.min(1, elapsed / .18, remaining / .18));
          const r = Math.min(canvas.width/video.videoWidth,canvas.height/video.videoHeight) * (dynamic ? 1.05 + .025 * Math.sin(elapsed * 2) : 1), w = video.videoWidth*r, h = video.videoHeight*r;
          const shake = dynamic && elapsed < .12 ? Math.sin(elapsed * 100) * canvas.width * .008 : 0;
          ctx.save(); ctx.globalAlpha = fade; ctx.filter = style === 'cinema' ? 'contrast(1.12) saturate(0.85)' : dynamic ? 'contrast(1.15) saturate(1.3)' : 'none'; ctx.drawImage(video,(canvas.width-w)/2+shake,(canvas.height-h)/2,w,h); ctx.restore();
          const title = $('titleText').value.trim(); if (title) { ctx.save(); ctx.font = `bold ${Math.max(18, Math.round(canvas.width*.045))}px sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = 'white'; ctx.shadowColor = 'black'; ctx.shadowBlur = 8; ctx.fillText(title,canvas.width/2,canvas.height*.88,canvas.width*.9); ctx.restore(); }
          if (logo) { const w = canvas.width*.15, h = w * logo.height/logo.width; ctx.drawImage(logo,canvas.width-w-canvas.width*.03,canvas.height*.03,w,h); }
        }
        animation = requestAnimationFrame(draw);
      } draw();
      for (let i = 0; i < clips.length; i++) {
        const c = clips[i]; selected = i; render();
        if (video.src !== c.file.url) { video.src = c.file.url; await new Promise((resolve,reject) => { video.onloadedmetadata = resolve; video.onerror = reject; }); video.onloadedmetadata = null; video.onerror = null; }
        if (Math.abs(video.currentTime - c.start) > 0.001) { await new Promise((resolve,reject) => { video.onseeked = resolve; video.onerror = reject; video.currentTime = c.start; }); video.onseeked = null; video.onerror = null; } else if (video.readyState < 2) { await new Promise((resolve,reject) => { video.onloadeddata = resolve; video.onerror = reject; }); video.onloadeddata = null; video.onerror = null; }
        if (i === 0) { recorder.start(250); if (musicFile) await musicElement.play(); }
        await video.play(); await new Promise((resolve,reject) => { const check = () => { if (video.ended || video.currentTime >= c.end - .02) { video.pause(); resolve(); } else if (video.error) reject(new Error('Ошибка воспроизведения.')); else setTimeout(check,20); }; check(); });
      }
      recorder.stop(); await finished; const url = URL.createObjectURL(new Blob(chunks,{type})); const a = document.createElement('a'); a.href = url; a.download = 'rezka-video.webm'; a.click(); setTimeout(() => URL.revokeObjectURL(url),60000); toast('Готово! Видео сохранено в формате WebM.');
    } catch (error) { if (recorder && recorder.state !== 'inactive') recorder.stop(); toast(`Не удалось экспортировать видео: ${error.message || 'ошибка браузера'}`); }
    finally { if (musicElement && musicElement.src) { musicElement.pause(); URL.revokeObjectURL(musicElement.src); musicElement.removeAttribute('src'); musicElement.load(); } cancelAnimationFrame(animation); if (stream) stream.getTracks().forEach(t => t.stop()); exporting = false; $('export').disabled = false; $('export').textContent = '↗   Экспорт'; loadSelected(); render(); }
  };
  function scheduleSave() {
    if (restoring || !db) return;
    $('saveStatus').textContent = 'Сохранение…';
    clearTimeout(savingTimer);
    savingTimer = setTimeout(() => {
      const project = { files: files.map(f => ({name:f.name, duration:f.duration, blob:f.blob, nativePath:f.nativePath})), clips: clips.map(c => ({fileIndex:files.indexOf(c.file), start:c.start, end:c.end})), selected };
      try {
        const tx = db.transaction('project', 'readwrite');
        tx.objectStore('project').put(project, 'current');
        tx.oncomplete = () => { $('saveStatus').textContent = 'Сохранено на устройстве'; };
        tx.onerror = () => saveFailed(); tx.onabort = () => saveFailed();
      } catch { saveFailed(); }
    }, 500);
  }
  function saveFailed() { $('saveStatus').textContent = 'Не удалось сохранить'; if (!saveWarning) { saveWarning = true; toast('Не удалось сохранить проект в браузере. Проверьте свободное место.'); } }
  function restoreProject() {
    if (!window.indexedDB) { restoring = false; $('saveStatus').textContent = 'Автосохранение недоступно'; return; }
    const request = indexedDB.open('rezka-project', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('project');
    request.onerror = () => { restoring = false; saveFailed(); };
    request.onsuccess = () => {
      db = request.result;
      const get = db.transaction('project').objectStore('project').get('current');
      get.onsuccess = () => {
        const p = get.result;
        if (p && Array.isArray(p.files) && Array.isArray(p.clips)) {
          p.files.forEach(f => { if (f.blob instanceof Blob) files.push({...f, url: URL.createObjectURL(f.blob)}); });
          p.clips.forEach(c => { if (files[c.fileIndex] && c.start >= 0 && c.end > c.start && c.end <= files[c.fileIndex].duration) clips.push({file:files[c.fileIndex],start:c.start,end:c.end}); });
          selected = clips.length ? Math.min(Math.max(0, p.selected || 0), clips.length - 1) : -1;
          if (selected >= 0) loadSelected();
          $('saveStatus').textContent = 'Сохранено на устройстве';
        }
        restoring = false; render();
      };
      get.onerror = () => { restoring = false; saveFailed(); };
    };
  }
  $('newProject').onclick = () => {
    if (restoring || exporting || !confirm('Создать новый проект? Текущий проект и его локально сохранённые файлы будут удалены.')) return;
    playing = false; video.pause(); files.forEach(f => URL.revokeObjectURL(f.url)); files.length = 0; clips.length = 0; selected = -1; loadSelected(); render();
  };
  render(); restoreProject();
})();
