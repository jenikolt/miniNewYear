// miniNewYear · js/app/audio.js
// WebAudio-движок «Двенадцати без пяти». Ни одного аудиофайла и ни одного сетевого
// запроса: пэд, музыкальная шкатулка, зимний ветер, тики и все эффекты рождаются
// осцилляторами и отфильтрованным шумом прямо в браузере.
//
// API:  const audio = createAudioEngine();
//       audio.enable()  -> boolean   AudioContext создаётся только здесь, по жесту
//       audio.play(name) -> boolean  'toast' | 'tree' | 'tv' | 'purr' | 'door' | 'lamp' | 'cabinet' | 'whoosh' | 'ui'
//       audio.disable(), audio.isEnabled(), audio.update(t), audio.getStats(), audio.dispose()
//
// Уровни: шины -> master (~0.26) -> мягкий компрессор -> destination.
// Эмбиент нарочно тихий; эффекты короткие, с мягкими атаками, без клипов.

const MASTER_GAIN = 0.26;      // общая громкость (контракт: ~0.22–0.30)
const AMBIENT_LEVEL = 0.86;    // шина эмбиента
const FX_LEVEL = 0.95;         // шина эффектов
const LOOKAHEAD = 1.1;         // окно упреждающего планирования, с
const SCHED_MS = 250;          // шаг планировщика: не чаще 4 раз в секунду
const PAD_PERIOD = 11.5;       // смена аккордов пэда, с
const PHRASE_PERIOD = 19.5;    // период фраз шкатулки (играет ~7 с, потом пауза)
const BEAT = 0.66;             // 3/4, ~91 удар/мин
const PAD_ATTACK = 3.2, PAD_HOLD = 4.3, PAD_RELEASE = 4.6;

const FX_NAMES = ['toast', 'tree', 'tv', 'purr', 'door', 'lamp', 'cabinet', 'whoosh', 'ui'];

// ---------------------------------------------------------------------------
// Ноты, случайность и мелкие математические помощники.
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Локальный детерминированный ГПСЧ (без Math.random): тот же приём, что в kit.js.
function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Гармония и мелодия.
// Пэд: три тёплых аккорда фа-мажорной тональности (F → Dm → Bb), по 5 голосов.
const PAD_CHORDS = [
  [53, 57, 60, 64, 67],   // Fmaj9:  F3 A3 C4 E4 G4
  [50, 53, 57, 60, 64],   // Dm9:    D3 F3 A3 C4 E4
  [46, 50, 53, 57, 60],   // Bbmaj7: Bb2 D3 F3 A3 C4
];

// Шкатулка: две собственные фразы в 3/4 (10–11 нот + 2 низких подголоска).
// [доля, MIDI]: C6 A5 F5 | G5 A5 C6 | D6 C6 | A5   и   F5 A5 C6 | D6 C6 A5 | G5 A5 C6 | F5 A5.
const MELODY = [
  {
    notes: [[0, 84], [1, 81], [2, 77], [3, 79], [4, 81], [5, 84], [6, 86], [8, 84], [9, 81], [11, 79]],
    low: [[0, 53], [6, 60]],
  },
  {
    notes: [[0, 77], [1, 81], [2, 84], [3, 86], [4, 84], [5, 81], [6, 79], [7, 81], [8, 84], [9, 77], [11, 81]],
    low: [[0, 53], [6, 62]],
  },
];

// Гармонические «кирпичики» колокольчиков: [множитель частоты, амплитуда, множитель затухания].
const MUSIC_PARTS = [[1, 1, 1], [2.0, 0.2, 0.42], [3.01, 0.11, 0.28], [4.7, 0.04, 0.18]];
const LOW_PARTS = [[1, 1, 1], [2.0, 0.18, 0.4], [3.0, 0.06, 0.2]];
const GLASS_PARTS = [[1, 1, 1], [2.32, 0.42, 0.48], [3.86, 0.2, 0.3], [5.18, 0.08, 0.2]];
const HIGH_PARTS = [[1, 1, 1], [2.0, 0.12, 0.4], [3.0, 0.05, 0.2]];

// ---------------------------------------------------------------------------
// Буферы: розовый шум (ветер, шорохи) и импульс для короткого «домашнего» реверба.
function makeNoiseBuffer(ac, seconds) {
  const sr = ac.sampleRate || 44100;
  const len = Math.max(1, Math.floor(sr * seconds));
  const buf = ac.createBuffer(2, len, sr);
  const rng = makeRng(0x51f0a1);
  for (let ch = 0; ch < 2; ch += 1) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, sum = 0;
    for (let i = 0; i < len; i += 1) {
      const w = rng() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
      d[i] = pink; sum += pink * pink;
    }
    const k = 0.22 / (Math.sqrt(sum / len) || 1);   // приводим к RMS 0.22
    for (let i = 0; i < len; i += 1) d[i] *= k;
    const fade = Math.min(2048, len >> 3);          // сшиваем конец с началом без щелчка
    for (let i = 0; i < fade; i += 1) { const m = i / fade; d[len - fade + i] = d[len - fade + i] * (1 - m) + d[i] * m; }
  }
  return buf;
}

function makeImpulse(ac, seconds) {
  const sr = ac.sampleRate || 44100;
  const len = Math.max(1, Math.floor(sr * seconds));
  const buf = ac.createBuffer(2, len, sr);
  const rng = makeRng(0x2e2e77);
  for (let ch = 0; ch < 2; ch += 1) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i += 1) {
      const x = i / len;
      lp += (rng() * 2 - 1 - lp) * 0.34;             // глухой, «комнатный» хвост
      d[i] = lp * Math.pow(1 - x, 3.0) * Math.min(1, i / 96) * 0.6;
    }
  }
  return buf;
}

// ---------------------------------------------------------------------------
export function createAudioEngine(options = {}) {
  const targetMaster = clamp(Number(options.master) || MASTER_GAIN, 0.12, 0.3);

  let ctx = null;        // AudioContext (создаётся только в enable)
  let graph = null;      // шины, реверб, шум, ветер
  let enabled = false;   // пользователь хочет звук
  let disposed = false;
  let timerId = null;    // планировщик (setInterval, 250 мс)
  let suspendTimer = null;
  let visBound = false;
  let unlockBound = false;
  let updateResumeTry = 0;
  let nextPadAt = 0, nextMelodyAt = 0, nextTickAt = 0;
  let padIndex = 0, phraseIndex = 0, tickIndex = 0;

  const voices = new Set();       // все звучащие/запланированные источники (для остановки)
  const tickRng = makeRng(0x77c0);
  const stats = {
    requested: 0, played: 0, blocked: 0, errors: 0, unknown: 0,
    padChords: 0, melodyPhrases: 0, clockTicks: 0,
    enables: 0, disables: 0, byName: {},
  };
  for (const name of FX_NAMES) stats.byName[name] = 0;
  // ----- Регистрация источников и огибающие --------------------------------
  function addVoice(src) {
    voices.add(src);
    if (src.addEventListener) src.addEventListener('ended', () => { voices.delete(src); });
  }
  function killVoices() {
    for (const v of Array.from(voices)) { try { v.stop(0); } catch (e) { /* уже остановлен */ } }
    voices.clear();
  }

  // Универсальная ADSR-огибающая: [0.0001 -> peak -> hold -> 0.0001]. Возвращает время конца.
  function envWeights(param, t, peak, attack, hold, decay) {
    const a = Math.max(0.003, attack), h = Math.max(0, hold), d = Math.max(0.02, decay), p = Math.max(0.0004, peak);
    param.setValueAtTime(0.0001, t);
    param.linearRampToValueAtTime(p, t + a);
    if (h > 0.001) param.setValueAtTime(p, t + a + h);
    const end = t + a + h + d;
    param.exponentialRampToValueAtTime(0.0001, end);
    return end;
  }

  // Маршрутизация голоса: сухо в шину + посыл в реверб; опционально панорама.
  function routeVoice(node, wet = true, pan = 0, bus = 'fx') {
    const ac = ctx; let tail = node;
    if (pan && typeof ac.createStereoPanner === 'function') {
      const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
      node.connect(p); tail = p;
    }
    if (bus === 'amb') {
      tail.connect(graph.ambBus);
      if (wet && graph.ambSend) tail.connect(graph.ambSend);
    } else {
      tail.connect(graph.fxBus);
      if (wet && graph.fxSend) tail.connect(graph.fxSend);
    }
    return tail;
  }

  // Плавная смена общей громкости (без щелчков).
  function setMaster(target, time) {
    if (!ctx || !graph) return;
    const p = graph.master.gain;
    const now = ctx.currentTime;
    try {
      p.cancelScheduledValues(now);
      p.setValueAtTime(Math.max(0.0001, Number(p.value) || 0.0001), now);
      p.linearRampToValueAtTime(Math.max(0.0001, target), now + Math.max(0.02, time));
    } catch (e) { stats.errors += 1; }
  }
  // ----- Базовые синтезаторы ------------------------------------------------
  // Тон с огибающей; умеет глиссандо, детюн, панораму и простой ФНЧ.
  function synthTone(t, o) {
    const ac = ctx, f0 = Math.max(12, o.freq || 440), f1 = Math.max(12, o.freqEnd || f0);
    const attack = Math.max(0.003, o.attack ?? 0.006), hold = Math.max(0, o.hold || 0);
    const decay = Math.max(0.02, o.decay ?? 0.25), peak = Math.max(0.0004, o.peak ?? 0.06);
    const osc = ac.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + Math.max(0.008, o.glide ?? Math.min(0.25, attack + hold + decay)));
    if (o.detune) osc.detune.setValueAtTime(o.detune, t);
    let tail = osc;
    if (o.lp) {
      const bq = ac.createBiquadFilter();
      bq.type = o.lpType || 'lowpass'; bq.frequency.value = o.lp; bq.Q.value = o.lpQ ?? 0.7;
      osc.connect(bq); tail = bq;
    }
    const g = ac.createGain(), endT = envWeights(g.gain, t, peak, attack, hold, decay);
    tail.connect(g); routeVoice(g, o.wet !== false, o.pan || 0, o.bus || 'fx');
    addVoice(osc); osc.start(t); osc.stop(endT + 0.04);
    return endT;
  }

  // Шумовой «всплеск»: буфер розового шума -> фильтр (с плавающей частотой) -> огибающая.
  function synthNoise(t, o) {
    const ac = ctx;
    const attack = Math.max(0.003, o.attack ?? 0.005), hold = Math.max(0, o.hold || 0);
    const decay = Math.max(0.02, o.decay ?? 0.15), peak = Math.max(0.0004, o.peak ?? 0.08), span = attack + hold + decay;
    const src = ac.createBufferSource();
    src.buffer = graph.noiseBuf; src.loop = true;
    src.playbackRate.setValueAtTime(o.rate ?? 1, t);
    if (o.rateEnd) src.playbackRate.exponentialRampToValueAtTime(o.rateEnd, t + span);
    let tail = src;
    if (o.filter !== 'none') {
      const bq = ac.createBiquadFilter(); bq.type = o.filter || 'bandpass';
      const f0 = Math.max(20, o.freq || 1000), f1 = Math.max(20, o.freqEnd || f0);
      bq.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) bq.frequency.exponentialRampToValueAtTime(f1, t + Math.max(0.02, o.glide ?? span));
      bq.Q.value = o.q ?? 0.8;
      tail.connect(bq); tail = bq;
    }
    const g = ac.createGain(), endT = envWeights(g.gain, t, peak, attack, hold, decay);
    tail.connect(g); routeVoice(g, o.wet !== false, o.pan || 0, o.bus || 'fx');
    addVoice(src);
    src.start(t, Math.max(0, (o.offset ?? 0) % graph.noiseBuf.duration)); src.stop(endT + 0.04);
    return endT;
  }

  // Колокольчик / музыкальная шкатулка: набор синусных партиалов на общий выход.
  function bell(t, midi, peak = 0.08, decay = 1.8, o = {}) {
    const ac = ctx, f = o.freq || hz(midi), parts = o.parts || MUSIC_PARTS, bus = o.bus || 'amb';
    const out = ac.createGain(); out.gain.value = 1;
    routeVoice(out, o.wet !== false, o.pan || 0, bus);
    const bend = o.bend ?? 1.0035, bendTime = o.bendTime ?? 0.045;
    let endMax = t;
    for (let i = 0; i < parts.length; i += 1) {
      const mul = parts[i][0], amp = parts[i][1], dm = parts[i][2] ?? 1;
      // Ограничиваем верхние негармонические партиалы: WebAudio не принимает > 24000 Гц.
      const fr = Math.min(20000, f * mul), osc = ac.createOscillator(); osc.type = 'sine';
      const frStart = Math.min(20000, fr * bend);
      osc.frequency.setValueAtTime(frStart, t); osc.frequency.exponentialRampToValueAtTime(fr, t + bendTime);
      const g = ac.createGain();
      const e = envWeights(g.gain, t, Math.max(0.0003, peak * amp), 0.005, 0, Math.max(0.03, decay * dm));
      osc.connect(g); g.connect(out);
      addVoice(osc); osc.start(t); osc.stop(e + 0.04);
      if (e > endMax) endMax = e;
    }
    return endMax;
  }

  // Хрустальный звон: тот же колокольчик, но с негармоническими партиалами стекла.
  function clink(t, freq, peak, decay, pan) {
    return bell(t, 0, peak, decay, { freq, parts: GLASS_PARTS, pan, bus: 'fx', wet: true, bend: 1.001 });
  }
  // ----- Граф: ветер, шины, реверб, компрессор ------------------------------
  function buildWind(ac, g) {
    const nodes = [];
    const add = (n) => { nodes.push(n); return n; };
    // Слой 1: низкий гул; медленные LFO качают громкость и срез фильтра.
    const src1 = add(ac.createBufferSource()); src1.buffer = g.noiseBuf; src1.loop = true; src1.playbackRate.value = 0.68;
    const f1 = add(ac.createBiquadFilter()); f1.type = 'lowpass'; f1.frequency.value = 240; f1.Q.value = 0.45;
    const a1 = add(ac.createGain()); a1.gain.value = 0.26;
    src1.connect(f1); f1.connect(a1); a1.connect(g.ambBus);
    const l1 = add(ac.createOscillator()); l1.frequency.value = 0.047;
    const lg1 = add(ac.createGain()); lg1.gain.value = 0.12;
    l1.connect(lg1); lg1.connect(a1.gain);
    const l2 = add(ac.createOscillator()); l2.frequency.value = 0.079;
    const lg2 = add(ac.createGain()); lg2.gain.value = 80; l2.connect(lg2); lg2.connect(f1.frequency);
    // Слой 2: воздушная дымка — полосовой шум с собственным «дыханием».
    const src2 = add(ac.createBufferSource()); src2.buffer = g.noiseBuf; src2.loop = true; src2.playbackRate.value = 0.92;
    const f2 = add(ac.createBiquadFilter()); f2.type = 'bandpass'; f2.frequency.value = 520; f2.Q.value = 0.75;
    const a2 = add(ac.createGain()); a2.gain.value = 0.095;
    src2.connect(f2); f2.connect(a2); a2.connect(g.ambBus);
    const l3 = add(ac.createOscillator()); l3.frequency.value = 0.068;
    const lg3 = add(ac.createGain()); lg3.gain.value = 0.04; l3.connect(lg3); lg3.connect(a2.gain);
    const l4 = add(ac.createOscillator()); l4.frequency.value = 0.091;
    const lg4 = add(ac.createGain()); lg4.gain.value = 160; l4.connect(lg4); lg4.connect(f2.frequency);
    const now = ac.currentTime;
    src1.start(now, 0.15); src2.start(now, 1.4);
    for (const o of [l1, l2, l3, l4]) o.start(now);
    return nodes;
  }
  function buildGraph(ac) {
    const g = {};
    g.master = ac.createGain(); g.master.gain.value = 0.0001;
    g.hp = ac.createBiquadFilter(); g.hp.type = 'highpass'; g.hp.frequency.value = 28; g.hp.Q.value = 0.5;
    g.comp = ac.createDynamicsCompressor();
    g.comp.threshold.value = -16; g.comp.knee.value = 18; g.comp.ratio.value = 2.6;
    g.comp.attack.value = 0.006; g.comp.release.value = 0.24;
    g.master.connect(g.hp); g.hp.connect(g.comp); g.comp.connect(ac.destination);

    g.ambBus = ac.createGain(); g.ambBus.gain.value = AMBIENT_LEVEL;
    g.fxBus = ac.createGain(); g.fxBus.gain.value = FX_LEVEL;
    g.ambBus.connect(g.master); g.fxBus.connect(g.master);

    g.noiseBuf = makeNoiseBuffer(ac, 3.2);
    // Короткий «домашний» реверб. Если Convolver недоступен — шины-заглушки.
    g.ambSend = ac.createGain(); g.fxSend = ac.createGain();
    try {
      g.reverb = ac.createConvolver();
      g.reverb.buffer = makeImpulse(ac, 2.1);
      g.reverbGain = ac.createGain(); g.reverbGain.gain.value = 0.42;
      g.reverb.connect(g.reverbGain); g.reverbGain.connect(g.master);
      g.ambSend.gain.value = 0.7; g.fxSend.gain.value = 0.65;
      g.ambSend.connect(g.reverb); g.fxSend.connect(g.reverb);
    } catch (e) {
      stats.errors += 1;
      g.ambSend.gain.value = 0; g.fxSend.gain.value = 0;
      g.ambSend.connect(g.master); g.fxSend.connect(g.master);
    }
    g.wind = buildWind(ac, g);
    return g;
  }
  // ----- Эмбиент: пэд, шкатулка, тики ---------------------------------------
  function schedulePad(t0, idx) {
    const ac = ctx, notes = PAD_CHORDS[idx % PAD_CHORDS.length];
    const dur = PAD_ATTACK + PAD_HOLD + PAD_RELEASE;
    const body = ac.createGain();
    body.gain.setValueAtTime(0.0001, t0);
    body.gain.linearRampToValueAtTime(0.085, t0 + PAD_ATTACK);
    body.gain.setValueAtTime(0.085, t0 + PAD_ATTACK + PAD_HOLD);
    body.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    // Медленное амплитудное «дыхание» пэда (второй LFO, ~0.06–0.08 Гц).
    const trem = ac.createGain(); trem.gain.value = 1;
    body.connect(trem); trem.connect(graph.ambBus); trem.connect(graph.ambSend);
    const aLfo = ac.createOscillator(); aLfo.frequency.value = 0.06 + idx * 0.009;
    const aDepth = ac.createGain(); aDepth.gain.value = 0.08; aLfo.connect(aDepth); aDepth.connect(trem.gain);
    addVoice(aLfo); aLfo.start(t0); aLfo.stop(t0 + dur + 0.06);
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass'; filter.Q.value = 0.5;
    filter.frequency.setValueAtTime(720, t0);
    filter.frequency.linearRampToValueAtTime(980, t0 + PAD_ATTACK + 1.4);
    filter.frequency.linearRampToValueAtTime(760, t0 + dur);
    filter.connect(body);
    // Медленное «дыхание» среза — медленный LFO только на фильтре этого аккорда.
    const fLfo = ac.createOscillator(); fLfo.frequency.value = 0.055 + idx * 0.007;
    const fDepth = ac.createGain(); fDepth.gain.value = 140; fLfo.connect(fDepth); fDepth.connect(filter.frequency);
    addVoice(fLfo); fLfo.start(t0); fLfo.stop(t0 + dur + 0.06);
    for (let i = 0; i < notes.length; i += 1) {
      const f = hz(notes[i]);
      const pan = ((i / (notes.length - 1)) - 0.5) * 0.62 + ((idx % 2) ? 0.04 : -0.04);
      const panner = typeof ac.createStereoPanner === 'function' ? ac.createStereoPanner() : null;
      let target = filter;
      if (panner) { panner.pan.value = clamp(pan, -0.8, 0.8); panner.connect(filter); target = panner; }
      const o1 = ac.createOscillator(); o1.type = 'triangle'; o1.frequency.value = f; o1.detune.value = -4;
      const o2 = ac.createOscillator(); o2.type = 'sine'; o2.frequency.value = f; o2.detune.value = 5;
      const g1 = ac.createGain(); g1.gain.value = 0.31;
      const g2 = ac.createGain(); g2.gain.value = 0.34;
      o1.connect(g1); g1.connect(target); o2.connect(g2); g2.connect(target);
      for (const o of [o1, o2]) { addVoice(o); o.start(t0); o.stop(t0 + dur + 0.08); }
    }
    stats.padChords += 1;
  }
  function schedulePhrase(t0, idx) {
    const ph = MELODY[idx % MELODY.length];
    for (const [b, midi] of ph.notes) bell(t0 + b * BEAT, midi, 0.088, 1.9, { bus: 'amb', pan: clamp((midi - 82) * 0.045, -0.45, 0.45), wet: true });
    for (const [b, midi] of ph.low) bell(t0 + b * BEAT, midi, 0.052, 2.7, { bus: 'amb', pan: -0.12, wet: true, parts: LOW_PARTS });
    stats.melodyPhrases += 1;
  }

  // Редкие «тик-так» настенных часов: пара коротких щелчков раз в 9–13 с.
  function scheduleClock(t0, idx) {
    const high = idx % 2 === 0, pan = high ? 0.12 : -0.08;
    for (const [off, mul] of [[0, 1], [0.52, 0.82]]) {
      const t = t0 + off;
      synthNoise(t, { peak: 0.055 * mul, attack: 0.002, decay: 0.016, filter: 'bandpass', freq: high ? 3100 : 2400, q: 2.4, wet: true, pan, bus: 'amb' });
      synthTone(t, { type: 'sine', freq: high ? 1900 : 1500, freqEnd: high ? 1700 : 1350, glide: 0.02, peak: 0.032 * mul, attack: 0.002, decay: 0.055, wet: true, pan, bus: 'amb' });
    }
    stats.clockTicks += 1;
  }
  function resyncAmbient(now) { nextPadAt = now + 0.4; nextMelodyAt = now + 3.1; nextTickAt = now + 7.4; }
  // ----- Эффекты ------------------------------------------------------------
  // Тост: хлопок пробки, шипение, хрустальные бокалы и искрящийся аккорд.
  function fxToast(t) {
    synthNoise(t, { peak: 0.36, attack: 0.003, hold: 0.004, decay: 0.055, filter: 'bandpass', freq: 1500, freqEnd: 650, q: 0.8, wet: false, pan: -0.15 });
    synthTone(t, { type: 'sine', freq: 230, freqEnd: 86, glide: 0.085, peak: 0.4, attack: 0.004, decay: 0.16, wet: false });
    synthTone(t + 0.006, { type: 'triangle', freq: 430, freqEnd: 150, glide: 0.06, peak: 0.12, attack: 0.003, decay: 0.085, wet: false });
    synthNoise(t + 0.04, { peak: 0.06, attack: 0.04, hold: 0.2, decay: 0.8, filter: 'highpass', freq: 3000, freqEnd: 4600, q: 0.5, wet: true, pan: 0.2 });
    clink(t + 0.07, 2093, 0.07, 1.1, -0.42); clink(t + 0.1, 2637, 0.055, 0.95, 0.32);
    clink(t + 0.135, 3136, 0.048, 0.85, -0.12); clink(t + 0.17, 3951, 0.032, 0.75, 0.46);
    // Быстрое арпеджио колокольчиков: F6 A6 C7 F6 A6 C7 D7.
    const arp = [[77, 0.26], [81, 0.31], [84, 0.36], [89, 0.42], [93, 0.48], [96, 0.55], [98, 0.63]];
    for (let i = 0; i < arp.length; i += 1) {
      bell(t + arp[i][1], arp[i][0], i === arp.length - 1 ? 0.036 : 0.046, i === arp.length - 1 ? 1.4 : 1.0, { bus: 'fx', wet: true, pan: -0.35 + i * 0.11, parts: HIGH_PARTS });
    }
    bell(t + 0.28, 72, 0.055, 1.4, { bus: 'fx', pan: -0.2 }); bell(t + 0.36, 76, 0.045, 1.3, { bus: 'fx', pan: 0.2 });
    bell(t + 0.44, 79, 0.045, 1.4, { bus: 'fx', pan: 0.05 });
  }

  // Гирлянда: мерцающий перезвон высоких колокольчиков и лёгкий воздушный шлейф.
  function fxTree(t) {
    const seq = [84, 86, 91, 93, 96, 98, 96, 93, 89, 91, 86, 84];
    for (let i = 0; i < seq.length; i += 1) {
      const at = t + i * 0.052 + (i % 4 === 0 ? 0.025 : 0);
      bell(at, seq[i], 0.05 - (i % 3) * 0.007, 0.9 + (i % 3) * 0.22, { bus: 'fx', wet: true, pan: Math.sin(i * 1.35) * 0.55 });
    }
    synthNoise(t + 0.05, { peak: 0.028, attack: 0.22, hold: 0.15, decay: 0.6, filter: 'bandpass', freq: 5200, freqEnd: 7400, q: 1.4, wet: true, pan: 0.1 });
    bell(t + 0.02, 72, 0.04, 1.7, { bus: 'fx', pan: -0.15, wet: true });
    bell(t + 0.62, 79, 0.035, 1.6, { bus: 'fx', pan: 0.2, wet: true });
  }

  // Телевизор: щелчок переключателя, мягкий шум эфира и короткая заставка.
  function fxTv(t) {
    synthNoise(t, { peak: 0.15, attack: 0.002, decay: 0.02, filter: 'bandpass', freq: 2400, q: 1.6, wet: false, pan: -0.1 });
    synthTone(t, { type: 'square', freq: 170, freqEnd: 92, glide: 0.035, peak: 0.05, attack: 0.002, decay: 0.05, wet: false, lp: 700 });
    synthTone(t + 0.02, { type: 'sine', freq: 3300, freqEnd: 2500, glide: 0.07, peak: 0.02, attack: 0.004, decay: 0.16, wet: true });
    synthNoise(t + 0.03, { peak: 0.05, attack: 0.04, hold: 0.16, decay: 0.55, filter: 'bandpass', freq: 1500, freqEnd: 900, q: 0.7, wet: true });
    for (const [off, midi] of [[0.12, 84], [0.21, 88], [0.3, 91], [0.42, 96], [0.58, 93]]) bell(t + off, midi, 0.04, 0.55, { bus: 'fx', wet: true, pan: (midi - 90) * 0.04, parts: HIGH_PARTS });
    bell(t + 0.12, 72, 0.04, 0.6, { bus: 'fx', wet: true });
  }

  // Кот: низкое мурчание ~2.25 с с амплитудной модуляцией ~25 Гц и медленным дыханием.
  function fxPurr(t) {
    const ac = ctx;
    const dur = 2.25, endT = t + dur;
    const out = ac.createGain(); out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(1, t + 0.32);
    out.gain.setValueAtTime(1, endT - 0.75);
    out.gain.exponentialRampToValueAtTime(0.0001, endT);
    routeVoice(out, true, 0.05, 'fx');
    // AM ~25 Гц — собственно «мур-мур».
    const am = ac.createGain(); am.gain.value = 0.5;
    const lfo = ac.createOscillator(); lfo.type = 'sine';
    lfo.frequency.setValueAtTime(26, t); lfo.frequency.linearRampToValueAtTime(22.5, endT);
    const lfoGain = ac.createGain(); lfoGain.gain.value = 0.45; lfo.connect(lfoGain); lfoGain.connect(am.gain);
    addVoice(lfo); lfo.start(t); lfo.stop(endT + 0.05);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 0.7;
    am.connect(lp); lp.connect(out);
    // Низкие голоса с чуть сползающей высотой.
    for (const [f0, f1, peak, type] of [[62, 52, 0.24, 'sawtooth'], [59, 50, 0.14, 'triangle'], [94, 78, 0.06, 'sine']]) {
      const osc = ac.createOscillator(); osc.type = type;
      osc.frequency.setValueAtTime(f0, t); osc.frequency.exponentialRampToValueAtTime(f1, endT);
      const g = ac.createGain(); g.gain.value = peak; osc.connect(g); g.connect(am);
      addVoice(osc); osc.start(t); osc.stop(endT + 0.05);
    }
    // Шероховатая «шубка» — шум в той же AM-огибающей.
    const src = ac.createBufferSource(); src.buffer = graph.noiseBuf; src.loop = true; src.playbackRate.value = 0.55;
    const bq = ac.createBiquadFilter(); bq.type = 'bandpass'; bq.frequency.value = 170; bq.Q.value = 0.8;
    const ng = ac.createGain(); ng.gain.value = 0.38; src.connect(bq); bq.connect(ng); ng.connect(am);
    addVoice(src); src.start(t, 0.6); src.stop(endT + 0.06);
    // Медленное покачивание громкости (2 Гц) — «дыхание».
    const br = ac.createOscillator(); br.frequency.value = 1.9;
    const brG = ac.createGain();
    brG.gain.setValueAtTime(0.0001, t); brG.gain.linearRampToValueAtTime(0.16, t + 0.5);
    brG.gain.setValueAtTime(0.16, endT - 0.75); brG.gain.linearRampToValueAtTime(0.0001, endT - 0.05);
    br.connect(brG); brG.connect(out.gain);
    addVoice(br); br.start(t); br.stop(endT + 0.05);
  }

  // Балкон: шорох сдвигаемой створки, втягиваемый морозный воздух и лёгкий скрип.
  function fxDoor(t) {
    synthNoise(t, { peak: 0.14, attack: 0.26, hold: 0.28, decay: 0.75, filter: 'bandpass', freq: 560, freqEnd: 250, q: 0.65, wet: true, pan: -0.25 });
    synthNoise(t + 0.05, { peak: 0.11, attack: 0.3, hold: 0.22, decay: 0.8, filter: 'lowpass', freq: 320, freqEnd: 170, q: 0.5, wet: true, pan: 0.15 });
    synthNoise(t + 0.1, { peak: 0.035, attack: 0.35, hold: 0.15, decay: 0.55, filter: 'highpass', freq: 1400, freqEnd: 2400, q: 0.6, wet: true, pan: 0.32 });
    synthTone(t + 0.06, { type: 'sine', freq: 118, freqEnd: 72, glide: 0.95, peak: 0.055, attack: 0.3, hold: 0.2, decay: 0.65, wet: false });
    synthTone(t + 0.16, { type: 'sawtooth', freq: 310, freqEnd: 380, glide: 0.35, peak: 0.012, attack: 0.05, hold: 0.1, decay: 0.22, lp: 1200, wet: true, pan: -0.35 });
    synthTone(t + 0.38, { type: 'sawtooth', freq: 400, freqEnd: 340, glide: 0.4, peak: 0.009, attack: 0.06, hold: 0.1, decay: 0.26, lp: 1100, wet: true, pan: -0.3 });
  }

  // Лампа: короткий щелчок выключателя и еле слышный звон нити.
  function fxLamp(t) {
    synthNoise(t, { peak: 0.15, attack: 0.002, decay: 0.017, filter: 'bandpass', freq: 2700, q: 2.4, wet: false, pan: 0.1 }); synthTone(t, { type: 'triangle', freq: 190, freqEnd: 115, glide: 0.03, peak: 0.085, attack: 0.002, decay: 0.05, wet: false });
    synthNoise(t + 0.032, { peak: 0.07, attack: 0.002, decay: 0.014, filter: 'highpass', freq: 3400, q: 0.8, wet: false, pan: -0.08 }); synthTone(t + 0.05, { type: 'sine', freq: 2700, freqEnd: 2250, glide: 0.09, peak: 0.014, attack: 0.005, decay: 0.14, wet: true });
  }

  // Сервант: скрип створки, трущийся шум и тихий хрустальный отзыв стёкол.
  function fxCabinet(t) {
    const creaks = [[0.0, 178, 214, 0.16], [0.11, 204, 246, 0.15], [0.22, 232, 196, 0.18], [0.34, 190, 160, 0.17]];
    for (let i = 0; i < creaks.length; i += 1) {
      const c = creaks[i]; synthTone(t + c[0], { type: 'sawtooth', freq: c[1], freqEnd: c[2], glide: c[3], peak: 0.02 - i * 0.002, attack: 0.025, hold: 0.02, decay: c[3] * 0.7, lp: 820, wet: true, pan: -0.25 + i * 0.06 });
    }
    synthNoise(t, { peak: 0.05, attack: 0.1, hold: 0.22, decay: 0.35, filter: 'bandpass', freq: 760, freqEnd: 480, q: 1.8, wet: true, pan: -0.2 });
    bell(t + 0.44, 0, 0.052, 0.9, { freq: 2349, parts: GLASS_PARTS, bus: 'fx', wet: true, pan: 0.36 }); bell(t + 0.52, 0, 0.036, 1.0, { freq: 3136, parts: GLASS_PARTS, bus: 'fx', wet: true, pan: 0.2 });
    bell(t + 0.6, 0, 0.028, 0.85, { freq: 3951, parts: GLASS_PARTS, bus: 'fx', wet: true, pan: 0.46 }); bell(t + 0.66, 0, 0.02, 0.7, { freq: 4699, parts: GLASS_PARTS, bus: 'fx', wet: true, pan: 0.3 });
  }

  // Короткий «вжух» для переходов интерфейса: полоса шума вверх и обратно вниз.
  function fxWhoosh(t) {
    synthNoise(t, { peak: 0.15, attack: 0.2, hold: 0.04, decay: 0.32, filter: 'bandpass', freq: 260, freqEnd: 1500, q: 1.0, wet: true, pan: -0.2 });
    synthNoise(t + 0.24, { peak: 0.1, attack: 0.05, hold: 0.04, decay: 0.4, filter: 'bandpass', freq: 1500, freqEnd: 420, q: 1.0, wet: true, pan: 0.25 });
    synthNoise(t + 0.06, { peak: 0.05, attack: 0.22, hold: 0, decay: 0.35, filter: 'highpass', freq: 800, freqEnd: 2200, q: 0.5, wet: true, pan: 0.1 });
  }

  // Интерфейс: очень тихий короткий тик.
  function fxUi(t) {
    synthNoise(t, { peak: 0.055, attack: 0.002, decay: 0.012, filter: 'highpass', freq: 2600, q: 0.8, wet: false });
    synthTone(t, { type: 'sine', freq: 1046, freqEnd: 900, glide: 0.02, peak: 0.036, attack: 0.003, decay: 0.045, wet: false });
  }

  const FX = {
    toast: fxToast, tree: fxTree, tv: fxTv, purr: fxPurr, door: fxDoor,
    lamp: fxLamp, cabinet: fxCabinet, whoosh: fxWhoosh, ui: fxUi,
  };
  // ----- Планировщик: lookahead 1.1 с, шаг 250 мс, ноты создаются заранее -------
  function schedulerTick() {
    if (!enabled || disposed || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime, horizon = now + LOOKAHEAD;
    if (nextPadAt < now - 0.4) nextPadAt = now + 0.3;
    while (nextPadAt < horizon) {
      schedulePad(Math.max(nextPadAt, now + 0.06), padIndex);
      padIndex = (padIndex + 1) % PAD_CHORDS.length;
      nextPadAt += PAD_PERIOD;
    }
    if (nextMelodyAt < now - 0.4) nextMelodyAt = now + 0.5;
    while (nextMelodyAt < horizon) {
      schedulePhrase(Math.max(nextMelodyAt, now + 0.06), phraseIndex);
      phraseIndex = (phraseIndex + 1) % MELODY.length;
      nextMelodyAt += PHRASE_PERIOD;
    }
    if (nextTickAt < now - 0.4) nextTickAt = now + 1.2;
    while (nextTickAt < horizon) {
      scheduleClock(Math.max(nextTickAt, now + 0.06), tickIndex);
      tickIndex += 1;
      nextTickAt += 8.6 + tickRng() * 4.4;
    }
  }
  function startScheduler() {
    if (timerId !== null || disposed) return;
    schedulerTick(); timerId = setInterval(schedulerTick, SCHED_MS);
  }
  function stopScheduler() { if (timerId !== null) { clearInterval(timerId); timerId = null; } }
  // ----- Жизненный цикл и видимость вкладки ----------------------------------
  function bringUp() {
    if (!ctx || !graph || !enabled || disposed) return;
    setMaster(targetMaster, 0.3); startScheduler();
  }
  function resumeContext() {
    const c = ctx;
    if (!c || disposed) return Promise.resolve(false);
    let p;
    try { p = c.resume(); } catch (e) { return Promise.resolve(false); }
    return Promise.resolve(p).then(() => {
      if (ctx === c && enabled && !disposed) {
        const hidden = typeof document !== 'undefined' && document.hidden;
        if (!hidden) bringUp();
      }
      return true;
    }).catch(() => false);  // отказ автозапуска — не ошибка: ждём жеста (onUnlockGesture)
  }
  function onVisibilityChange() {
    if (disposed || !ctx || typeof document === 'undefined') return;
    if (document.hidden) {
      if (!enabled) return;
      stopScheduler(); setMaster(0.0001, 0.08);
      try { const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) { stats.errors += 1; }
    } else if (enabled) {
      resumeContext();
    }
  }
  function onUnlockGesture() { if (enabled && ctx && !disposed && ctx.state !== 'running') resumeContext(); }
  function bindDocument() {
    if (typeof document === 'undefined') return;
    if (!visBound) { visBound = true; document.addEventListener('visibilitychange', onVisibilityChange); }
    if (!unlockBound && typeof document.addEventListener === 'function') {
      unlockBound = true;
      for (const ev of ['pointerdown', 'keydown', 'touchstart']) document.addEventListener(ev, onUnlockGesture, { passive: true });
    }
  }
  function unbindDocument() {
    if (typeof document === 'undefined') return;
    if (visBound) { document.removeEventListener('visibilitychange', onVisibilityChange); visBound = false; }
    if (unlockBound) {
      for (const ev of ['pointerdown', 'keydown', 'touchstart']) document.removeEventListener(ev, onUnlockGesture);
      unlockBound = false;
    }
  }
  function clearSuspendTimer() { if (suspendTimer !== null) { clearTimeout(suspendTimer); suspendTimer = null; } }
  function ensureContext() {
    if (ctx) return true;
    if (disposed) return false;
    const root = typeof window !== 'undefined' ? window : null, AC = root ? (root.AudioContext || root.webkitAudioContext) : null;
    if (typeof AC !== 'function') { stats.errors += 1; return false; }
    let c = null;
    try { c = new AC({ latencyHint: 'interactive' }); } catch (e1) { try { c = new AC(); } catch (e2) { c = null; } }
    if (!c) { stats.errors += 1; return false; }
    try {
      ctx = c;
      graph = buildGraph(c);
      resyncAmbient(c.currentTime);
      bindDocument();
    } catch (e) {
      stats.errors += 1;
      try { if (c.close) c.close(); } catch (e2) { /* закрываем как умеем */ }
      ctx = null; graph = null;
      return false;
    }
    return true;
  }

  // enable(): идемпотентен. AudioContext создаётся только здесь; если он всё же
  // стартует в suspended (политика автозапуска), resume() вызовется ещё раз по жесту.
  function enable() {
    if (disposed || !ensureContext()) return false;
    const hidden = typeof document !== 'undefined' && document.hidden;
    if (enabled) {
      if (ctx.state !== 'running' && !hidden) resumeContext();
      else if (ctx.state === 'running' && timerId === null) bringUp();
      return true;
    }
    enabled = true;
    stats.enables += 1;
    clearSuspendTimer();
    if (ctx.state === 'running') bringUp();
    else if (!hidden) resumeContext();
    return true;
  }

  // disable(): мягко гасим master, останавливаем источники и усыпляем контекст.
  function disable() {
    if (!enabled) return true;
    enabled = false;
    stats.disables += 1;
    stopScheduler();
    clearSuspendTimer();
    if (!ctx) return true;
    setMaster(0.0001, 0.1);
    const c = ctx;
    suspendTimer = setTimeout(() => {
      suspendTimer = null;
      if (enabled || disposed || ctx !== c) return;
      killVoices();
      try { const p = c.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) { stats.errors += 1; }
    }, 160);
    return true;
  }

  // play(): no-op до enable/после dispose/в скрытой вкладке. Возвращает true, если эффект поставлен в очередь.
  function play(name) {
    stats.requested += 1;
    const hidden = typeof document !== 'undefined' && document.hidden;
    if (!enabled || disposed || !ctx || hidden) { stats.blocked += 1; return false; }
    const fn = FX[name];
    if (typeof fn !== 'function') { stats.unknown += 1; return false; }
    if (ctx.state === 'suspended') resumeContext();
    try { fn(ctx.currentTime + 0.012); } catch (e) { stats.errors += 1; return false; }
    stats.played += 1;
    stats.byName[name] = (stats.byName[name] || 0) + 1;
    return true;
  }

  // update(): необязательный вызов из кадра. Планировщик работает сам; здесь только
  // страховка от «залипшего» suspended-контекста (не чаще раза в 1.5 с).
  function update(/* t */) {
    if (!enabled || disposed || !ctx) return;
    if (ctx.state === 'suspended' && !(typeof document !== 'undefined' && document.hidden)) {
      const nowMs = Date.now();
      if (nowMs - updateResumeTry > 1500) { updateResumeTry = nowMs; resumeContext(); }
    }
  }
  function getStats() {
    return {
      enabled, contextState: ctx ? ctx.state : 'none', master: targetMaster,
      played: stats.played, requested: stats.requested, blocked: stats.blocked, errors: stats.errors, unknown: stats.unknown, byName: { ...stats.byName },
      ambient: { padChords: stats.padChords, melodyPhrases: stats.melodyPhrases, clockTicks: stats.clockTicks, windLayers: graph ? 2 : 0 },
      voices: voices.size,
      next: { padAt: Math.round(nextPadAt * 100) / 100, melodyAt: Math.round(nextMelodyAt * 100) / 100, tickAt: Math.round(nextTickAt * 100) / 100 },
      enables: stats.enables, disables: stats.disables, disposed,
    };
  }

  // dispose(): окончательно и идемпотентно. После него enable() вернёт false, play() — no-op.
  function dispose() {
    if (disposed) return;
    disposed = true;
    enabled = false;
    stopScheduler();
    clearSuspendTimer();
    unbindDocument();
    killVoices();
    if (graph) {
      if (Array.isArray(graph.wind)) {
        for (const n of graph.wind) {
          try { if (typeof n.stop === 'function') n.stop(0); } catch (e) { /* уже остановлен */ }
          try { n.disconnect(); } catch (e) { /* уже отключён */ }
        }
      }
      for (const key of ['master', 'hp', 'comp', 'ambBus', 'fxBus', 'ambSend', 'fxSend', 'reverbGain', 'reverb']) {
        const n = graph[key];
        if (n) { try { n.disconnect(); } catch (e) { /* уже отключён */ } }
      }
    }
    const c = ctx;
    ctx = null; graph = null;
    if (c) { try { if (c.state !== 'closed') { const p = c.close(); if (p && p.catch) p.catch(() => {}); } } catch (e) { /* закрываем как умеем */ } }
  }

  return {
    enable, disable, isEnabled: () => enabled && !!ctx && !disposed,
    play, update, getStats, dispose,
  };
}

export default createAudioEngine;
