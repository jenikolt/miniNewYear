// miniNewYear · qa/audio-mock-test.mjs — временная проверка audio.js без браузера.
// Подменяет WebAudio лёгким моком, ловит NaN, экспоненциальные рампы в 0 и нарушения порядка событий.
const violations = [];
const counts = { contexts: 0, osc: 0, src: 0, gain: 0, filter: 0, panner: 0, covers: 0 };
const v = (msg) => { if (violations.length < 30) violations.push(msg); };

class Param {
  constructor(value, label) { this.value = value; this.label = label; this._lastT = -Infinity; }
  _t(t) { if (!Number.isFinite(t) || t < 0) v(this.label + ': bad time ' + t); if (t + 1e-6 < this._lastT) v(this.label + ': time order ' + t + ' < ' + this._lastT); this._lastT = t; }
  _v(x) { if (!Number.isFinite(x)) v(this.label + ': non-finite value ' + x); }
  setValueAtTime(x, t) { this._v(x); this._t(t); this.value = x; return this; }
  linearRampToValueAtTime(x, t) { this._v(x); this._t(t); this.value = x; return this; }
  exponentialRampToValueAtTime(x, t) { this._v(x); if (x <= 0) v(this.label + ': exp target <= 0 (' + x + ')'); this._t(t); this.value = x; return this; }
  setTargetAtTime(x, t, c) { this._v(x); this._t(t); this.value = x; return this; }
  cancelScheduledValues(t) { this._lastT = -Infinity; return this; }
  cancelAndHoldAtTime(t) { this._lastT = -Infinity; return this; }
}
class Base {
  constructor(ac) { this.ac = ac; this._out = []; this._listeners = {}; }
  connect(d) { if (!d) v('connect: null dest'); this._out.push(d); return d; }
  disconnect() { this._out.length = 0; }
  addEventListener(t, fn) { (this._listeners[t] ||= []).push(fn); }
  removeEventListener(t, fn) { this._listeners[t] = (this._listeners[t] || []).filter((f) => f !== fn); }
  _emit(t) { for (const fn of (this._listeners[t] || [])) fn({ type: t }); }
}
class Gain extends Base { constructor(ac) { super(ac); this.gain = new Param(1, 'gain'); } }
class Osc extends Base {
  constructor(ac) { super(ac); counts.osc += 1; this.type = 'sine'; this.frequency = new Param(440, 'osc.freq'); this.detune = new Param(0, 'osc.detune'); }
  start(t) { this._start = t; if (!Number.isFinite(t) || t < 0) v('osc.start bad time ' + t); if (this._st) v('osc double start'); this._st = true; }
  stop(t) { if (this._st !== true) { v('osc.stop before start'); return; } const when = (t === 0) ? 0 : t; if (when !== 0 && Number.isFinite(when) && when + 1e-6 < this._start) v('osc.stop ' + when + ' < start ' + this._start); const ms = Math.max(0, Math.min(30000, ((when === 0 ? this.ac.currentTime : when) - this.ac.currentTime) * 1000)) + 8; if (this._timer) clearTimeout(this._timer); this._timer = setTimeout(() => { this._ended = true; this._emit('ended'); }, ms); }
}
class Src extends Base {
  constructor(ac) { super(ac); counts.src += 1; this.buffer = null; this.loop = false; this.playbackRate = new Param(1, 'src.rate'); }
  start(t, off) { if (!Number.isFinite(t) || t < 0) v('src.start bad time ' + t); if (off !== undefined && (!Number.isFinite(off) || off < 0)) v('src.start bad offset ' + off); this._start = t; }
  stop(t) { if (this._start === undefined) { v('src.stop before start'); return; } const when = (t === 0) ? 0 : t; if (when !== 0 && Number.isFinite(when) && when + 1e-6 < this._start) v('src.stop ' + when + ' < start ' + this._start); const ms = Math.max(0, Math.min(30000, ((when === 0 ? this.ac.currentTime : when) - this.ac.currentTime) * 1000)) + 8; if (this._timer) clearTimeout(this._timer); this._timer = setTimeout(() => { this._ended = true; this._emit('ended'); }, ms); }
}
class Filter extends Base {
  constructor(ac) { super(ac); counts.filter += 1; this.type = 'lowpass'; this.frequency = new Param(350, 'filter.freq'); this.Q = new Param(1, 'filter.Q'); this.detune = new Param(0, 'filter.detune'); }
}
class Panner extends Base { constructor(ac) { super(ac); counts.panner += 1; this.pan = new Param(0, 'pan'); } }
class Convolver extends Base { constructor(ac) { super(ac); counts.covers += 1; this.buffer = null; this.normalize = true; } }
class Comp extends Base { constructor(ac) { super(ac); this.threshold = new Param(-24, 'comp.thr'); this.knee = new Param(30, 'comp.knee'); this.ratio = new Param(12, 'comp.ratio'); this.attack = new Param(0.003, 'comp.attack'); this.release = new Param(0.25, 'comp.release'); } }
class Buf {
  constructor(ch, len, sr) { this.numberOfChannels = ch; this.length = len; this.sampleRate = sr; this.duration = len / sr; this._d = Array.from({ length: ch }, () => new Float32Array(len)); }
  getChannelData(c) { return this._d[c]; }
}
class MockAC {
  constructor(opts, init = 'running') {
    counts.contexts += 1; this.opts = opts; this.sampleRate = 48000; this.state = init; this._t0 = Date.now(); this._offset = 0;
    this.destination = new Base(this); this.resumeCalls = 0; this.suspendCalls = 0; this.closeCalls = 0;
  }
  get currentTime() { return this._offset + (Date.now() - this._t0) / 1000; }
  createGain() { counts.gain += 1; return new Gain(this); }
  createOscillator() { return new Osc(this); }
  createBufferSource() { return new Src(this); }
  createBiquadFilter() { return new Filter(this); }
  createStereoPanner() { return new Panner(this); }
  createConvolver() { return new Convolver(this); }
  createDynamicsCompressor() { return new Comp(this); }
  createBuffer(ch, len, sr) { return new Buf(ch, len, sr); }
  resume() { this.resumeCalls += 1; if (this.state !== 'closed') this.state = 'running'; return Promise.resolve(); }
  suspend() { this.suspendCalls += 1; if (this.state !== 'closed') this.state = 'suspended'; return Promise.resolve(); }
  close() { this.closeCalls += 1; this.state = 'closed'; return Promise.resolve(); }
}

const docListeners = {};
const doc = {
  hidden: false,
  addEventListener(t, fn) { (docListeners[t] ||= []).push(fn); },
  removeEventListener(t, fn) { docListeners[t] = (docListeners[t] || []).filter((f) => f !== fn); },
  dispatch(t) { for (const fn of (docListeners[t] || [])) fn({ type: t }); },
};
globalThis.document = doc;
let created = null;
class TrackedAC extends MockAC { constructor(o) { super(o, 'running'); created = this; } }
globalThis.window = { AudioContext: TrackedAC };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const { createAudioEngine } = await import('../js/app/audio.js');
const audio = createAudioEngine();
let failures = 0;
const ok = (cond, msg) => { if (cond) console.log('  ok  ' + msg); else { failures += 1; console.log('  FAIL ' + msg); } };

console.log('1. До enable');
ok(audio.isEnabled() === false, 'isEnabled() = false');
ok(audio.play('toast') === false, 'play до enable — no-op');
ok(created === null, 'AudioContext ещё не создан');
ok(audio.getStats().blocked === 1, 'счётчик blocked = 1');

console.log('2. enable + эффекты');
const en = audio.enable();
ok(en === true, 'enable() -> true');
ok(audio.isEnabled() === true, 'isEnabled() = true');
ok(created !== null && counts.contexts === 1, 'создан ровно один AudioContext');
ok(created.state === 'running', 'context running');
const names = ['toast', 'tree', 'tv', 'purr', 'door', 'lamp', 'cabinet', 'whoosh', 'ui'];
for (const n of names) ok(audio.play(n) === true, 'play(' + n + ') -> true');
ok(audio.play('nope') === false, 'неизвестный эффект -> false');
const st = audio.getStats();
ok(st.played === 9, 'played = 9');
ok(names.every((n) => st.byName[n] === 1), 'счётчик по именам');
ok(audio.enable() === true, 'повторный enable() -> true');
ok(counts.contexts === 1, 'второй AudioContext не создан');
await wait(600);
const stAmb = audio.getStats();
ok(stAmb.ambient.padChords >= 1, 'пэд запланирован: ' + stAmb.ambient.padChords);
ok(stAmb.voices > 0, 'активные источники: ' + stAmb.voices);

console.log('3. Скачок времени — шкатулка и тики');
created._offset += 20;
await wait(560);
const st2 = audio.getStats();
ok(st2.ambient.padChords >= 2, 'пэд: ' + st2.ambient.padChords);
ok(st2.ambient.melodyPhrases >= 1, 'фраза шкатулки: ' + st2.ambient.melodyPhrases);
ok(st2.ambient.clockTicks >= 1, 'тики часов: ' + st2.ambient.clockTicks);
await wait(350);
const st3 = audio.getStats();
ok(st3.errors === 0, 'errors = 0');
ok(st3.voices < 500, 'голосов не слишком много: ' + st3.voices);

console.log('4. disable / enable');
ok(audio.disable() === true, 'disable() -> true');
ok(audio.isEnabled() === false, 'isEnabled() = false');
ok(audio.play('ui') === false, 'play после disable — no-op');
await wait(260);
ok(created.state === 'suspended', 'context suspended после disable');
ok(audio.disable() === true, 'повторный disable() — без ошибок');
ok(audio.enable() === true, 'enable() после disable -> true');
await wait(80);
ok(created.state === 'running', 'context снова running');
ok(audio.play('ui') === true, 'play после enable -> true');
await wait(150);

console.log('5. visibilitychange');
doc.hidden = true; doc.dispatch('visibilitychange');
await wait(60);
ok(created.state === 'suspended', 'скрытая вкладка — context suspended');
ok(audio.play('ui') === false, 'play в скрытой вкладке — no-op');
doc.hidden = false; doc.dispatch('visibilitychange');
await wait(120);
ok(created.state === 'running', 'возврат — context running');
ok(audio.isEnabled() === true, 'isEnabled() после возврата');

console.log('6. dispose');
audio.dispose();
ok(created.state === 'closed', 'context closed');
ok(audio.isEnabled() === false, 'isEnabled() = false');
ok(audio.enable() === false, 'enable после dispose -> false');
ok(audio.play('toast') === false, 'play после dispose -> false');
audio.dispose();
ok(audio.getStats().disposed === true, 'disposed = true');
ok((docListeners.visibilitychange || []).length === 0, 'слушатель visibilitychange снят');

console.log('7. Нет AudioContext / ошибка конструктора');
globalThis.window = {};
const a2 = createAudioEngine();
ok(a2.enable() === false, 'без AudioContext enable() -> false');
ok(a2.play('toast') === false, 'play без контекста -> false');
a2.dispose();
globalThis.window = { AudioContext: class { constructor() { throw new Error('boom'); } } };
const a3 = createAudioEngine();
ok(a3.enable() === false, 'исключение конструктора -> false, без throw');
ok(a3.getStats().errors >= 1, 'ошибка учтена в stats.errors');
a3.dispose();

console.log('8. Автозапуск: контекст стартует suspended');
let created2 = null;
class SuspendedAC extends MockAC { constructor(o) { super(o, 'suspended'); created2 = this; } }
globalThis.window = { AudioContext: SuspendedAC };
const a4 = createAudioEngine();
ok(a4.enable() === true, 'enable() -> true даже если старт suspended');
await wait(80);
ok(created2.state === 'running', 'resume() перевёл контекст в running');
ok(a4.play('tree') === true, 'play работает после resume');
a4.dispose();

console.log('\nИтог: violations=' + violations.length + ', failures=' + failures);
console.log('Узлы: contexts=' + counts.contexts + ', osc=' + counts.osc + ', noise=' + counts.src + ', gain=' + counts.gain + ', filter=' + counts.filter + ', panner=' + counts.panner);
if (violations.length) console.log('VIOLATIONS:\n' + violations.join('\n'));
process.exit(failures ? 1 : 0);