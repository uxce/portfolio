const playlist = [
  { title: 'Hazardous Environments',    artist: 'Valve',    src: 'https://pub-f3421bbecaba465e83e033376eb8cdb2.r2.dev/music/Hazardous%20Environments.mp3',    duration: '1:53' },
  { title: 'Cartz',    artist: 'gum.mp3',    src: 'https://pub-f3421bbecaba465e83e033376eb8cdb2.r2.dev/music/cartz.mp3',    duration: '2:50' },
  { title: 'just drifting',    artist: 'Cult Member',    src: 'https://pub-f3421bbecaba465e83e033376eb8cdb2.r2.dev/music/just%20drifting.mp3',    duration: '2:56' },
  { title: 'Till Dawn', artist: 'Janaway',    src: 'https://pub-f3421bbecaba465e83e033376eb8cdb2.r2.dev/music/TillDawn.mp3', duration: '5:22' },
  { title: 'I Could Take U There', artist: 'DazeGxd', src: 'https://pub-f3421bbecaba465e83e033376eb8cdb2.r2.dev/music/iCouldTakeUthere.mp3', duration: '3:21' },
  { title: 'Get Lit',  artist: 'ANDRS',  src: 'https://pub-f3421bbecaba465e83e033376eb8cdb2.r2.dev/music/getLit.mp3',  duration: '2:23' },
  { title: 'BACKBONE', artist: 'NOTION', src: 'https://pub-f3421bbecaba465e83e033376eb8cdb2.r2.dev/music/NOTION%20-%20BACKBONE.mp3', duration: '3:07' },
];

const BAR_COUNT = 28;
export const playerState = {
  levels: new Float32Array(BAR_COUNT),
  title: 'SELECT A TRACK',
  artist: '— — —',
  progress: 0,
  playing: false,
};

const DEFAULT_VOLUME = 0.4;
const FADE_IN_MS = 2500;

export function initMusicPlayer() {
  const btnPlay = document.getElementById('mpPlay');
  if (!btnPlay) return { togglePlay: () => {}, nextTrack: () => {}, prevTrack: () => {}, startWithFadeIn: () => {} };

  let audio;
  let context, analyser, bins, edges;
  let wantsPlay = false;
  const Context = window.AudioContext || window.webkitAudioContext;
  let useAnalysis = Boolean(Context);

  // Route audio only after the browser has allowed playback and cross-origin
  // access. If CORS is denied, retry on a plain media element without analysis.
  function makeAudio() {
    const el = new Audio();
    if (useAnalysis) el.crossOrigin = 'anonymous';
    el.volume = audio?.volume ?? DEFAULT_VOLUME;
    el.addEventListener('playing', () => {
      if (el !== audio || !wantsPlay) return;
      if (useAnalysis && !analyser && context?.state === 'running') {
        try {
          const tap = context.createAnalyser();
          tap.fftSize = 2048;
          tap.smoothingTimeConstant = .76;
          tap.minDecibels = -86;
          tap.maxDecibels = -17;
          bins = new Uint8Array(tap.frequencyBinCount);
          edges = [1];
          for (let i=1; i<=BAR_COUNT; i++) {
            const hz = 42 * Math.pow(16000/42,i/BAR_COUNT);
            edges.push(Math.max(edges[i-1]+1,Math.round(hz*tap.fftSize/context.sampleRate)));
          }
          const input = context.createMediaElementSource(el);
          input.connect(context.destination);
          input.connect(tap);
          analyser = tap;
        } catch { useAnalysis = false; }
      }
      setPlaying(true);
    });
    for (const event of ['pause','waiting','ended','error']) {
      el.addEventListener(event, () => { if (el===audio) setPlaying(false); });
    }
    el.addEventListener('timeupdate', () => { if (el===audio) updateTime(); });
    el.addEventListener('ended', () => {
      if (el!==audio) return;
      if (looping) play();
      else loadTrack(curIdx+1,true);
    });
    el.addEventListener('error', () => {
      if (el!==audio || !el.crossOrigin) return;
      useAnalysis=false;
      analyser?.disconnect();
      analyser=null;
      audio=makeAudio();
      audio.src=playlist[curIdx].src;
      if (wantsPlay) play();
    });
    return el;
  }

  function play() {
    wantsPlay=true;
    if (useAnalysis) {
      try {
        context ??= new Context();
        if (context.state!=='running') context.resume().catch(()=>{});
      } catch { useAnalysis=false; }
    }
    const current=audio;
    current.play().catch(err=>{
      if (current === audio && err.name!=='AbortError') setPlaying(false);
    });
  }

  let curIdx = 0;
  let looping = false;

  const npDot   = document.getElementById('npDot');
  const tTitle  = document.getElementById('mpTitle');
  const tArtist = document.getElementById('mpArtist');
  const pFill   = document.getElementById('mpProgressFill');
  const pTrack  = document.getElementById('mpProgressTrack');
  const tElap   = document.getElementById('mpElapsed');
  const tDur    = document.getElementById('mpDuration');
  const volSldr = document.getElementById('mpVolume');

  const sbVolSldr = document.getElementById('sbVolume');
  const vizEl   = document.getElementById('mpVisualizer');
  const listEl  = document.getElementById('mpTrackList');
  const btnPrev = document.getElementById('mpPrev');
  const btnNext = document.getElementById('mpNext');
  const btnLoop = document.getElementById('mpLoop');

  audio = makeAudio();
  const bars = [];
  for (let i = 0; i < BAR_COUNT; i++) {
    const b = document.createElement('div');
    b.className = 'mp-vbar';
    vizEl.appendChild(b);
    bars.push(b);
  }
  let animation = 0;
  let last = -Infinity;
  function animViz(now) {
    if (!playerState.playing) return;
    animation=requestAnimationFrame(animViz);
    if (now-last<32) return;
    last=now;
    if (analyser) analyser.getByteFrequencyData(bins);
    const t=audio.currentTime;
    for (let i=0;i<BAR_COUNT;i++) {
      let level=0;
      if (analyser) {
        for(let j=edges[i];j<Math.min(edges[i+1],bins.length);j++) {
          level=Math.max(level,bins[j]/255);
        }
      } else {
        // Decorative motion only when the browser cannot expose audio data.
        level=.13+.38*(1+Math.sin(5*t+i*.35))*Math.abs(Math.cos(t*7-i*.91));
      }
      playerState.levels[i]=level;
      const h=4+level*30;
      bars[i].style.height=h+'px';
      bars[i].style.background=h>24?'#F5A623':h>14?'#E8850A':'#3D2000';
    }
  }

  function fmt(s) {
    if (isNaN(s)) return '0:00';
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return m + ':' + (sec < 10 ? '0' : '') + sec;
  }

  function buildList() {
    listEl.innerHTML = '';
    playlist.forEach((t, i) => {
      const row = document.createElement('div');
      row.className = 'mp-track-item' + (i === curIdx ? ' active' : '');
      row.innerHTML = `
        <span class="mp-track-num">${String(i + 1).padStart(2, '0')}</span>
        <span class="mp-track-name">${t.title} — ${t.artist}</span>
        <span class="mp-track-dur">${t.duration}</span>`;
      row.addEventListener('click', () => loadTrack(i, true));
      listEl.appendChild(row);
    });
  }

  function setPlaying(p) {
    cancelAnimationFrame(animation);
    if (p) animation=requestAnimationFrame(animViz);
    else {
      playerState.levels.fill(0);
      bars.forEach(b=>{b.style.height='3px';b.style.background='#1A0E00';});
    }
    btnPlay.textContent = p ? '⏸' : '▶';
    if (npDot) npDot.classList.toggle('paused', !p);
    playerState.playing = p;
  }

  function loadTrack(idx, autoplay) {
    curIdx = ((idx % playlist.length) + playlist.length) % playlist.length;
    const t = playlist[curIdx];
    wantsPlay=autoplay;
    setPlaying(false);
    audio.src = t.src;
    tTitle.textContent = t.title;
    tArtist.textContent = t.artist;
    tDur.textContent = t.duration;
    tElap.textContent = '0:00';
    pFill.style.width = '0%';
    playerState.title = t.title;
    playerState.artist = t.artist;
    playerState.progress = 0;
    buildList();
    if (autoplay) play();
  }

  function updateTime() {
    if (!audio.duration) return;
    const frac = audio.currentTime / audio.duration;
    pFill.style.width = (frac * 100) + '%';
    tElap.textContent = fmt(audio.currentTime);
    tDur.textContent = fmt(audio.duration);
    playerState.progress = frac;
  }

  function togglePlay() {
    if (audio.paused) {
      if (!audio.src) loadTrack(0,true);
      else play();
    } else {
      wantsPlay=false;
      audio.pause();
      setPlaying(false);
    }
  }

  function nextTrack() { loadTrack(curIdx + 1, !audio.paused || !audio.src); }
  function prevTrack() { loadTrack(curIdx - 1, !audio.paused || !audio.src); }

  btnPlay.addEventListener('click', togglePlay);
  btnPrev.addEventListener('click', prevTrack);
  btnNext.addEventListener('click', nextTrack);
  btnLoop.addEventListener('click', () => {
    looping = !looping;
    btnLoop.classList.toggle('active', looping);
  });

  function setVolume(v) {
    audio.volume = v;
    volSldr.value = v;
    if (sbVolSldr) sbVolSldr.value = v;
  }
  volSldr.addEventListener('input', () => setVolume(parseFloat(volSldr.value)));
  if (sbVolSldr) sbVolSldr.addEventListener('input', () => setVolume(parseFloat(sbVolSldr.value)));

  pTrack.addEventListener('click', (e) => {
    if (!audio.duration) return;
    const r = pTrack.getBoundingClientRect();
    audio.currentTime = ((e.clientX - r.left) / r.width) * audio.duration;
  });

  setVolume(DEFAULT_VOLUME);

  function startWithFadeIn() {
    if (!audio.paused) return;
    if (!audio.src) loadTrack(0, false);
    audio.volume = 0;
    play();

    const rampStart = performance.now();
    function rampStep() {
      const t = Math.min((performance.now() - rampStart) / FADE_IN_MS, 1);
      const v = DEFAULT_VOLUME * t;
      audio.volume = v;
      volSldr.value = v;
      if (sbVolSldr) sbVolSldr.value = v;
      if (t < 1) requestAnimationFrame(rampStep);
    }
    requestAnimationFrame(rampStep);
  }

  buildList();
  setPlaying(false);

  function pause() {
    wantsPlay=false;
    audio.pause();
    setPlaying(false);
  }
  return { togglePlay, nextTrack, prevTrack, startWithFadeIn, pause };
}