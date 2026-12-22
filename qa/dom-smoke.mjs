// miniNewYear · qa/dom-smoke.mjs
// Автономный smoke-тест интерфейса без браузера: крошечная DOM-эмуляция
// парсит index.html, поднимает createUI() со стаб-обработчиками и проверяет
// контракт UI (метки, ракурсы, карточка, помощь, тосты, баннер, клавиатура).
// Это не замена визуальному QA в Chromium (запуск браузера заблокирован
// песочницей), но ловит ошибки разметки, логики и доступности.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const QA_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(QA_DIR, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// ---------------------------------------------------------------------------
// 1. Мини-DOM
// ---------------------------------------------------------------------------
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const RAW_TAGS = new Set(['script', 'style', 'noscript']);
let doc = null;

function decodeEntities(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
}
function parseAttrs(str) {
  const attrs = new Map();
  const re = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = re.exec(str))) {
    const name = m[1].toLowerCase();
    const value = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : '';
    attrs.set(name, decodeEntities(value));
  }
  return attrs;
}

function makeEvent(type, props = {}) {
  return {
    type, bubbles: true, target: null, currentTarget: null, defaultPrevented: false,
    _stopped: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this._stopped = true; },
    ...props,
  };
}

class TextNode {
  constructor(data) {
    this.nodeType = 3;
    this.tagName = '#TEXT';
    this.data = String(data);
    this.parentNode = null;
  }
  get textContent() { return this.data; }
  set textContent(v) { this.data = String(v); }
  remove() { detach(this); }
}

class Element {
  constructor(tag, ownerDocument) {
    this.nodeType = 1;
    this._tagLower = String(tag).toLowerCase();
    this.tagName = String(tag).toUpperCase();
    this.ownerDocument = ownerDocument;
    this._attrs = new Map();
    this.childNodes = [];
    this.parentNode = null;
    this._listeners = new Map();
    this.style = {};
    this.scrollLeft = 0;
    this.scrollTop = 0;
    this.scrollWidth = 0;
    this.clientWidth = 0;
    this.clientHeight = 0;
    this._rect = null;
    this._innerHTML = '';
    this._classList = null;
    this._dataset = null;
  }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get firstElementChild() { return this.children[0] || null; }
  get lastElementChild() { const c = this.children; return c[c.length - 1] || null; }
  get isConnected() {
    let n = this;
    while (n) { if (n === doc) return true; n = n.parentNode; }
    return false;
  }
  get id() { return this.getAttribute('id') || ''; }
  set id(v) { this.setAttribute('id', v); }
  get className() { return this.getAttribute('class') || ''; }
  set className(v) { this.setAttribute('class', v); }
  get hidden() { return this.hasAttribute('hidden'); }
  set hidden(v) { if (v) this.setAttribute('hidden', ''); else this.removeAttribute('hidden'); }
  get disabled() { return this.hasAttribute('disabled'); }
  set disabled(v) { if (v) this.setAttribute('disabled', ''); else this.removeAttribute('disabled'); }
  get open() { return this.hasAttribute('open'); }
  set open(v) { if (v) this.setAttribute('open', ''); else this.removeAttribute('open'); }
  get href() { return this.getAttribute('href') || ''; }
  get tabIndex() { const v = this.getAttribute('tabindex'); return v === null ? -1 : Number(v); }
  get classList() {
    if (!this._classList) {
      const self = this;
      const read = () => (self.getAttribute('class') || '').split(/\s+/).filter(Boolean);
      const write = (arr) => self.setAttribute('class', arr.join(' '));
      this._classList = {
        add(...names) { const s = new Set(read()); names.forEach((n) => s.add(n)); write([...s]); },
        remove(...names) { const s = new Set(read()); names.forEach((n) => s.delete(n)); write([...s]); },
        contains(name) { return read().includes(name); },
        toggle(name, force) {
          const on = force === undefined ? !read().includes(name) : !!force;
          if (on) this.add(name); else this.remove(name);
          return on;
        },
      };
    }
    return this._classList;
  }
  get dataset() {
    if (!this._dataset) {
      const self = this;
      this._dataset = new Proxy({}, {
        get(t, prop) { return self.getAttribute('data-' + String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())) ?? undefined; },
        set(t, prop, value) { self.setAttribute('data-' + String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()), String(value)); return true; },
      });
    }
    return this._dataset;
  }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(v) {
    this.childNodes.forEach((n) => { n.parentNode = null; });
    this.childNodes = [];
    const s = v === null || v === undefined ? '' : String(v);
    if (s !== '') this.appendChild(new TextNode(s));
  }
  get innerHTML() { return this._innerHTML; }
  set innerHTML(v) { this.childNodes = []; this._innerHTML = String(v); }
  getAttribute(name) { return this._attrs.has(name) ? this._attrs.get(name) : null; }
  setAttribute(name, value) { this._attrs.set(String(name).toLowerCase(), String(value)); }
  removeAttribute(name) { this._attrs.delete(String(name).toLowerCase()); }
  hasAttribute(name) { return this._attrs.has(String(name).toLowerCase()); }
  appendChild(node) {
    if (node.parentNode) detach(node);
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }
  append(...nodes) {
    for (const n of nodes) {
      if (n === null || n === undefined) continue;
      this.appendChild(typeof n === 'string' ? new TextNode(n) : n);
    }
  }
  remove() { detach(this); }
  contains(node) {
    let n = node;
    while (n) { if (n === this) return true; n = n.parentNode; }
    return false;
  }
  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push(fn);
  }
  removeEventListener(type, fn) {
    const arr = this._listeners.get(type) || [];
    const i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  }
  dispatchEvent(ev) {
    if (!ev.target) ev.target = this;
    let node = this;
    while (node) {
      if (node._callListeners) node._callListeners(ev);
      if (ev._stopped) break;
      node = node.parentNode;
    }
    return !ev.defaultPrevented;
  }
  _callListeners(ev) {
    const arr = (this._listeners.get(ev.type) || []).slice();
    for (const fn of arr) {
      ev.currentTarget = this;
      fn.call(this, ev);
      if (ev._stopped) break;
    }
  }
  click() {
    if (!this.disabled) this.focus();
    this.dispatchEvent(makeEvent('click'));
  }
  focus() { doc.activeElement = this; }
  blur() { if (doc.activeElement === this) doc.activeElement = doc.body; }
  getBoundingClientRect() { return this._rect || { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; }
  scrollTo(opts) { this.scrollLeft = opts && typeof opts === 'object' ? Number(opts.left) || 0 : 0; }
  get offsetWidth() { return 0; }
  get offsetHeight() { return 0; }
  querySelectorAll(sel) { return descendants(this).filter((el) => matchesSelector(el, sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  matches(sel) { return matchesSelector(this, sel); }
  showModal() { this.setAttribute('open', ''); this._modal = true; }
  close() {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this._modal = false;
    this.dispatchEvent(makeEvent('close', { bubbles: false }));
  }
}

function detach(node) {
  if (!node.parentNode) return;
  const arr = node.parentNode.childNodes;
  if (Array.isArray(arr)) {
    const i = arr.indexOf(node);
    if (i >= 0) arr.splice(i, 1);
  }
  node.parentNode = null;
}

function descendants(root, out = []) {
  for (const c of root.childNodes) {
    if (c.nodeType === 1) { out.push(c); descendants(c, out); }
  }
  return out;
}

function matchesSimple(el, sel) {
  let rest = sel.trim();
  if (!rest) return false;
  const tagM = /^[a-zA-Z][\w-]*/.exec(rest);
  if (tagM) {
    if (el._tagLower !== tagM[0].toLowerCase()) return false;
    rest = rest.slice(tagM[0].length);
  }
  const tokenRe = /\.([\w-]+)|#([\w-]+)|\[([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\]]+)))?\]|:not\(([^)]*)\)/y;
  while (rest.length) {
    tokenRe.lastIndex = 0;
    const m = tokenRe.exec(rest);
    if (!m || m.index !== 0) return false;
    if (m[1]) { if (!el.classList.contains(m[1])) return false; }
    else if (m[2]) { if (el.id !== m[2]) return false; }
    else if (m[3]) {
      const name = m[3].toLowerCase();
      const val = m[4] !== undefined ? m[4] : m[5] !== undefined ? m[5] : m[6] !== undefined ? m[6].trim() : null;
      if (!el.hasAttribute(name)) return false;
      if (val !== null && el.getAttribute(name) !== val) return false;
    } else if (m[7] !== undefined) {
      if (matchesSelector(el, m[7])) return false;
    }
    rest = rest.slice(m[0].length);
  }
  return true;
}
function matchesSelector(el, selector) {
  return selector.split(',').some((part) => {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return false;
    if (!matchesSimple(el, tokens[tokens.length - 1])) return false;
    let node = el.parentNode;
    for (let i = tokens.length - 2; i >= 0; i -= 1) {
      while (node && (node.nodeType !== 1 || !matchesSimple(node, tokens[i]))) node = node.parentNode;
      if (!node || node.nodeType !== 1) return false;
      node = node.parentNode;
    }
    return true;
  });
}

function computedStyle(el) {
  let visibility = 'visible';
  let display = 'block';
  let n = el;
  while (n && n.nodeType === 1) {
    if (n.hasAttribute('hidden')) { display = 'none'; visibility = 'hidden'; break; }
    if (n.classList.contains('is-hidden') || n.classList.contains('is-offscreen')) visibility = 'hidden';
    if (n._tagLower === 'dialog' && !n.hasAttribute('open')) { display = 'none'; visibility = 'hidden'; }
    if (n.style && n.style.display === 'none') display = 'none';
    n = n.parentNode;
  }
  return { display, visibility };
}

doc = {
  _listeners: new Map(),
  documentElement: null,
  body: null,
  head: null,
  activeElement: null,
  createElement(tag) { return new Element(tag, doc); },
  createTextNode(text) { return new TextNode(text); },
  getElementById(id) { return byId.get(id) || null; },
  querySelector(sel) { return doc.documentElement ? descendants(doc.documentElement).find((el) => matchesSelector(el, sel)) || null : null; },
  querySelectorAll(sel) { return doc.documentElement ? descendants(doc.documentElement).filter((el) => matchesSelector(el, sel)) : []; },
  addEventListener(type, fn) {
    if (!doc._listeners.has(type)) doc._listeners.set(type, []);
    doc._listeners.get(type).push(fn);
  },
  removeEventListener(type, fn) {
    const arr = doc._listeners.get(type) || [];
    const i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  },
  _callListeners(ev) {
    const arr = (doc._listeners.get(ev.type) || []).slice();
    for (const fn of arr) {
      ev.currentTarget = doc;
      fn.call(doc, ev);
      if (ev._stopped) break;
    }
  },
  dispatchEvent(ev) {
    if (!ev.target) ev.target = doc;
    doc._callListeners(ev);
    return !ev.defaultPrevented;
  },
};

function parseHTML(source) {
  const root = {
    childNodes: [],
    appendChild(node) { node.parentNode = doc; this.childNodes.push(node); return node; },
  };
  const stack = [root];
  const n = source.length;
  let i = 0;
  const addText = (text) => {
    if (!text) return;
    stack[stack.length - 1].appendChild(new TextNode(decodeEntities(text)));
  };
  while (i < n) {
    const lt = source.indexOf('<', i);
    if (lt === -1) { addText(source.slice(i)); break; }
    if (lt > i) addText(source.slice(i, lt));
    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4);
      i = end === -1 ? n : end + 3;
      continue;
    }
    if (source.startsWith('<!', lt)) {
      const end = source.indexOf('>', lt);
      i = end === -1 ? n : end + 1;
      continue;
    }
    const closeMatch = /^<\/([a-zA-Z][\w:-]*)\s*>/.exec(source.slice(lt));
    if (closeMatch) {
      const name = closeMatch[1].toLowerCase();
      for (let k = stack.length - 1; k >= 1; k -= 1) {
        if (stack[k]._tagLower === name) { stack.length = k; break; }
      }
      i = lt + closeMatch[0].length;
      continue;
    }
    let j = lt + 1;
    let quote = null;
    while (j < n) {
      const c = source[j];
      if (quote) { if (c === quote) quote = null; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
      j += 1;
    }
    const raw = source.slice(lt + 1, j);
    const selfClose = /\/\s*$/.test(raw);
    const body = selfClose ? raw.replace(/\/\s*$/, '') : raw;
    const m = /^([a-zA-Z][\w:-]*)([\s\S]*)$/.exec(body);
    if (!m) { i = j + 1; continue; }
    const tag = m[1].toLowerCase();
    const el = new Element(tag, doc);
    el._attrs = parseAttrs(m[2] || '');
    stack[stack.length - 1].appendChild(el);
    i = j + 1;
    if (RAW_TAGS.has(tag) && !selfClose) {
      const endRe = new RegExp('</' + tag + '\\s*>', 'i');
      const rest = source.slice(i);
      const em = endRe.exec(rest);
      i = em ? i + em.index + em[0].length : n;
      continue;
    }
    if (!selfClose && !VOID_TAGS.has(tag)) stack.push(el);
  }
  return root;
}

const parsedRoot = parseHTML(html);
doc.documentElement = parsedRoot.childNodes.find((n) => n.nodeType === 1 && n._tagLower === 'html') || null;
doc.head = doc.documentElement ? doc.documentElement.querySelector('head') : null;
doc.body = doc.documentElement ? doc.documentElement.querySelector('body') : null;
doc.activeElement = doc.body;
const byId = new Map();
for (const el of descendants(doc.documentElement)) if (el.id) byId.set(el.id, el);

const win = {
  innerWidth: 1440,
  innerHeight: 900,
  document: doc,
  console,
  setTimeout: (fn, ms, ...args) => setTimeout(fn, ms, ...args),
  clearTimeout: (id) => clearTimeout(id),
  requestAnimationFrame: (fn) => setTimeout(() => fn(Date.now()), 0),
  cancelAnimationFrame: (id) => clearTimeout(id),
  matchMedia: (query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {} }),
  getComputedStyle: (el) => computedStyle(el),
  addEventListener() {},
  removeEventListener() {},
};
globalThis.window = win;
globalThis.document = doc;

// ---------------------------------------------------------------------------
// 2. Запуск createUI со стаб-обработчиками
// ---------------------------------------------------------------------------
const content = await import(pathToFileURL(path.join(ROOT, 'js/app/content.js')).href);
const { HERO, VIEWS, HOTSPOTS, HOTSPOT_BY_ID, SPOTS_BY_VIEW, HELP, TIMELINE } = content;
const { createUI } = await import(pathToFileURL(path.join(ROOT, 'js/app/ui.js')).href);

let pass = 0;
const failures = [];
function ok(cond, name, detail) {
  if (cond) pass += 1;
  else failures.push(name + (detail !== undefined ? ' :: ' + detail : ''));
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const $ = (id) => doc.getElementById(id);
const all = (sel) => doc.querySelectorAll(sel);
const one = (sel) => doc.querySelector(sel);

const calls = [];
let ui = null;
const handlers = {
  onView(id) { calls.push(['onView', id]); ui.setView(id); },
  onHotspot(id) {
    calls.push(['onHotspot', id]);
    const spot = HOTSPOT_BY_ID[id];
    ui.showPanel({ ...spot, actionLabel: spot.actionLabel, status: '', actionDisabled: false });
  },
  onAction(id) {
    calls.push(['onAction', id]);
    ui.updatePanel({ actionLabel: 'Готово', status: 'Сделано', actionDisabled: true });
  },
  onHeroToast() { calls.push(['onHeroToast']); },
  onClosePanel() { calls.push(['onClosePanel']); },
  onToggleMarkers(next) { calls.push(['onToggleMarkers', next]); },
  onToggleSound(next) { calls.push(['onToggleSound', next]); },
};
ui = createUI(handlers);

// ---------------------------------------------------------------------------
// 3. Проверки контракта
// ---------------------------------------------------------------------------
// --- разметка и первичное наполнение ---
const tabs = all('.view-tab');
const hotspots = all('.hotspot');
ok(tabs.length === VIEWS.length, '6 вкладок ракурсов', tabs.length);
ok(hotspots.length === HOTSPOTS.length, '8 меток из HOTSPOTS', hotspots.length);
ok(all('#loader-dots .loader__dot').length === 6, '6 точек загрузчика', all('#loader-dots .loader__dot').length);
ok(tabs.every((b) => b.tagName === 'BUTTON'), 'вкладки — настоящие button');
ok(hotspots.every((b) => b.tagName === 'BUTTON'), 'метки — настоящие button');
ok(tabs[0].classList.contains('is-active') && tabs[0].getAttribute('aria-current') === 'true', 'первая вкладка активна и aria-current');
ok(all('.view-tab[aria-current]').length === 1, 'aria-current ровно у одной вкладки');
ok($('hero-title-a').textContent === HERO.titleA && $('hero-title-b').textContent === HERO.titleB, 'заголовок героя из HERO');
ok($('hero-kicker').textContent === HERO.kicker, 'kicker героя из HERO');
ok($('hero-lede').textContent === HERO.lede, 'lede героя из HERO');
ok($('hero-hint').textContent === HERO.hint, 'подсказка героя из HERO');
ok($('hero-toast-label').textContent === HERO.cta, 'CTA героя из HERO.cta');
ok($('brand-name').textContent === HERO.titleA + ' ' + HERO.titleB, 'название бренда');
ok($('clock-label').textContent.includes(TIMELINE.beforeLabel), 'часы: строка до полуночи', JSON.stringify($('clock-label').textContent));
ok($('clock-label').getAttribute('datetime') === '2026-12-31T23:55', 'datetime до полуночи');
ok($('btn-sound').getAttribute('aria-pressed') === 'false', 'звук выключен по умолчанию');
ok($('btn-markers').getAttribute('aria-pressed') === 'true', 'метки включены по умолчанию');
ok($('btn-sound').getAttribute('aria-label') === 'Звук' && $('btn-markers').getAttribute('aria-label') === 'Метки', 'aria-label переключателей');
ok($('btn-help').getAttribute('aria-label') === 'Памятка гостю', 'aria-label помощи');
ok($('hotspot-layer').getAttribute('aria-label') === 'Интерактивные предметы', 'aria-label слоя меток');
ok($('view-rail').getAttribute('aria-label') === 'Ракурсы комнаты', 'aria-label планки ракурсов');
ok($('spot-close').getAttribute('aria-label') === 'Закрыть карточку', 'aria-label закрытия карточки');
ok($('help-close').getAttribute('aria-label') === 'Закрыть памятку', 'aria-label закрытия памятки');
ok($('scene-canvas').getAttribute('aria-label').includes('31 декабря 2026'), 'aria-label канваса');
ok($('help-title').textContent === HELP.title, 'заголовок помощи из HELP');
ok($('help-kicker').textContent === HELP.kicker, 'kicker помощи из HELP');
ok($('help-intro').textContent === HELP.intro, 'вступление помощи из HELP');
ok(all('.help__control').length === HELP.controls.length, 'строки управления из HELP', all('.help__control').length);
ok(all('.help__step').length === HELP.steps.length, '5 шагов сборки из HELP', all('.help__step').length);
ok($('help-tech').textContent === HELP.tech, 'техно-абзац из HELP');
ok($('help-credit').textContent === HELP.credit, 'подпись помощи из HELP');
ok($('newyear-title').textContent.trim() === 'С Новым 2027 годом!', 'текст баннера', JSON.stringify($('newyear-title').textContent));
ok($('newyear-kicker').textContent === TIMELINE.afterLabel, 'kicker баннера = TIMELINE.afterLabel');
ok($('newyear-banner').getAttribute('aria-hidden') === 'true' && !$('newyear-banner').classList.contains('is-on'), 'баннер скрыт по умолчанию');
ok($('spot-panel').getAttribute('aria-hidden') === 'true' && !$('spot-panel').classList.contains('is-open'), 'карточка скрыта по умолчанию');
ok(!doc.body.classList.contains('is-ready'), 'body.is-ready ещё нет до finishBoot');
ok($('loader').classList.contains('loader') && !$('loader').classList.contains('is-done'), 'загрузчик виден до finishBoot');
ok($('loader-step-label').textContent.length > 0, 'стартовая подпись загрузчика есть');
ok($('loader-bar').getAttribute('aria-valuenow') === '17', 'прогресс загрузчика 1/6', $('loader-bar').getAttribute('aria-valuenow'));
ok(all('#loader-dots .loader__dot.is-current').length === 1, 'одна текущая точка загрузчика');

// --- загрузчик ---
ui.setBootStep(3, 'Свет и тени', 6);
ok($('loader-step-label').textContent === 'Свет и тени', 'setBootStep: подпись');
ok($('loader-bar').getAttribute('aria-valuenow') === '50', 'setBootStep: 50%', $('loader-bar').getAttribute('aria-valuenow'));
ok($('loader-bar-fill').style.transform === 'scaleX(0.5)', 'setBootStep: полоса 0.5', $('loader-bar-fill').style.transform);
ok(all('#loader-dots .loader__dot.is-done').length === 3 && all('#loader-dots .loader__dot.is-current').length === 1 && all('#loader-dots .loader__dot')[2].classList.contains('is-current'), 'setBootStep: состояние точек');
ui.setBootStep(6, 'Готово', 6);
ok($('loader-bar').getAttribute('aria-valuenow') === '100' && all('#loader-dots .loader__dot.is-done').length === 6, 'setBootStep: финал');
ui.finishBoot();
ok(doc.body.classList.contains('is-ready'), 'finishBoot: body.is-ready');
ok($('loader').classList.contains('is-done') && $('loader').getAttribute('aria-hidden') === 'true', 'finishBoot: загрузчик скрыт');
ui.finishBoot();
ok(true, 'повторный finishBoot не падает');

// --- updateHotspots ---
ui.setHotspotList(null);
ui.updateHotspots([
  { id: 'tree', x: 610.04, y: 250.06, onScreen: true },
  { id: 'cat', x: 1320, y: 500, onScreen: false },
  { id: 'tv', x: 800, y: 300, onScreen: true },
]);
const treeBtn = one('.hotspot[data-id="tree"]');
const catBtn = one('.hotspot[data-id="cat"]');
ok(treeBtn.style.transform === 'translate3d(610px, 250.1px, 0)', 'updateHotspots: transform', treeBtn.style.transform);
ok(!treeBtn.classList.contains('is-offscreen') && !treeBtn.classList.contains('is-flip'), 'updateHotspots: onScreen, без flip в центре', treeBtn.className);
ok(catBtn.classList.contains('is-offscreen') && catBtn.classList.contains('is-flip'), 'updateHotspots: offscreen у cat');
ui.updateHotspots([{ id: 'tree', x: 610.04, y: 250.06, onScreen: true }]);
ok(treeBtn.style.transform === 'translate3d(610px, 250.1px, 0)', 'updateHotspots: без лишних изменений');

// --- клик по метке → карточка ---
treeBtn.click();
ok(calls.some((c) => c[0] === 'onHotspot' && c[1] === 'tree'), 'клик по метке: onHotspot(tree)');
ok(treeBtn.classList.contains('is-active') && treeBtn.getAttribute('aria-expanded') === 'true', 'активная метка: is-active + aria-expanded');
ok($('spot-panel').classList.contains('is-open') && $('spot-panel').getAttribute('aria-hidden') === 'false', 'showPanel: карточка открыта');
ok(doc.body.classList.contains('has-panel'), 'showPanel: body.has-panel');
ok($('spot-title').textContent === HOTSPOT_BY_ID.tree.title, 'showPanel: заголовок');
ok($('spot-kicker').textContent === HOTSPOT_BY_ID.tree.kicker, 'showPanel: kicker');
ok($('spot-subtitle').textContent === HOTSPOT_BY_ID.tree.subtitle, 'showPanel: подзаголовок');
ok($('spot-body').textContent === HOTSPOT_BY_ID.tree.body, 'showPanel: тело');
ok(all('#spot-facts .spot-fact').length === 3, 'showPanel: 3 факта', all('#spot-facts .spot-fact').length);
ok($('spot-facts').textContent.includes('2,5 м'), 'showPanel: значения фактов');
ok($('spot-note').textContent === HOTSPOT_BY_ID.tree.note, 'showPanel: сноска');
ok($('spot-action-label').textContent === HOTSPOT_BY_ID.tree.actionLabel, 'showPanel: подпись действия');
ok($('spot-status-row').hidden === true, 'showPanel: пустой статус скрыт');
ok($('spot-action').disabled === false, 'showPanel: действие активно');
ok(doc.activeElement === $('spot-close'), 'showPanel: фокус на крестике', doc.activeElement && doc.activeElement.id);

// --- updatePanel ---
ui.updatePanel({ actionLabel: 'Погасить гирлянду', status: 'Гирлянда горит', actionDisabled: false });
ok($('spot-action-label').textContent === 'Погасить гирлянду', 'updatePanel: actionLabel');
ok($('spot-status').textContent === 'Гирлянда горит' && $('spot-status-row').hidden === false, 'updatePanel: status показан');
$('spot-action').focus();
ui.updatePanel({ actionDisabled: true });
ok($('spot-action').disabled === true, 'updatePanel: actionDisabled');
ok(doc.activeElement === $('spot-close'), 'updatePanel: фокус ушёл с отключённой кнопки на крестик', doc.activeElement && doc.activeElement.id);
const callsBeforeAction = calls.length;
$('spot-action').click();
ok(calls.length === callsBeforeAction, 'disabled-действие не вызывает onAction');
ui.updatePanel({ actionDisabled: false });
$('spot-action').click();
ok(calls.some((c) => c[0] === 'onAction' && c[1] === 'tree'), 'клик по действию: onAction(tree)');
ok($('spot-action-label').textContent === 'Готово' && $('spot-status').textContent === 'Сделано' && $('spot-action').disabled === true, 'onAction → updatePanel отработал');

// --- закрытие крестиком и возврат фокуса ---
$('spot-close').focus();
$('spot-close').click();
ok(!$('spot-panel').classList.contains('is-open') && $('spot-panel').getAttribute('aria-hidden') === 'true', 'крестик: карточка закрыта');
ok(calls.some((c) => c[0] === 'onClosePanel'), 'крестик: onClosePanel');
ok(doc.activeElement === treeBtn, 'крестик: фокус вернулся на метку', doc.activeElement && (doc.activeElement.dataset.id || doc.activeElement.id));
ok(!treeBtn.classList.contains('is-active') && treeBtn.getAttribute('aria-expanded') === 'false', 'после закрытия метка не активна');

// --- Esc закрывает карточку ---
ui.setView('overview');
one('.hotspot[data-id="tv"]').click();
ok($('spot-panel').classList.contains('is-open') && $('spot-title').textContent === HOTSPOT_BY_ID.tv.title, 'открыта карточка телевизора');
const closeCallsBefore = calls.filter((c) => c[0] === 'onClosePanel').length;
doc.dispatchEvent(makeEvent('keydown', { key: 'Escape', code: 'Escape' }));
ok(!$('spot-panel').classList.contains('is-open'), 'Esc закрывает карточку');
ok(calls.filter((c) => c[0] === 'onClosePanel').length === closeCallsBefore + 1, 'Esc: onClosePanel');
ok(doc.activeElement === one('.hotspot[data-id="tv"]'), 'Esc: фокус вернулся на метку телевизора');

// --- переключение ракурсов ---
one('.view-tab[data-view="table"]').click();
ok(calls.some((c) => c[0] === 'onView' && c[1] === 'table'), 'клик по вкладке: onView(table)');
ok(one('.view-tab[data-view="table"]').classList.contains('is-active') && one('.view-tab[data-view="table"]').getAttribute('aria-current') === 'true', 'вкладка table активна');
ok(doc.body.dataset.view === 'table', 'body.dataset.view = table');
const visibleAfterTable = HOTSPOTS.filter((s) => !one('.hotspot[data-id="' + s.id + '"]').hidden).map((s) => s.id);
ok(JSON.stringify(visibleAfterTable) === JSON.stringify(SPOTS_BY_VIEW.table), 'setHotspotList через ракурс: только table/champagne', visibleAfterTable.join(','));
ok(one('.hotspot[data-id="tree"]').hidden === true, 'чужая метка скрыта атрибутом hidden');
doc.dispatchEvent(makeEvent('keydown', { key: '3', code: 'Digit3' }));
ok(calls.some((c) => c[0] === 'onView' && c[1] === 'tree'), 'клавиша 3: onView(tree)');
ok(one('.view-tab[data-view="tree"]').classList.contains('is-active'), 'клавиша 3: вкладка tree активна');
ok(!one('.hotspot[data-id="shelf"]').hidden && one('.hotspot[data-id="shelf"]').classList.contains('is-offscreen') === false, 'ракурс tree: метка shelf видна');

// --- клавиатура: M, S, русская раскладка ---
const beforeMarkers = calls.filter((c) => c[0] === 'onToggleMarkers').length;
doc.dispatchEvent(makeEvent('keydown', { key: 'm', code: 'KeyM' }));
ok($('btn-markers').getAttribute('aria-pressed') === 'false' && $('hotspot-layer').classList.contains('is-hidden'), 'M: метки выключены');
ok(calls.filter((c) => c[0] === 'onToggleMarkers').length === beforeMarkers + 1 && calls[calls.length - 1][1] === false, 'M: onToggleMarkers(false)');
doc.dispatchEvent(makeEvent('keydown', { key: 'ь', code: 'KeyM' }));
ok($('btn-markers').getAttribute('aria-pressed') === 'true' && !$('hotspot-layer').classList.contains('is-hidden'), 'M в русской раскладке: метки включены');
doc.dispatchEvent(makeEvent('keydown', { key: 's', code: 'KeyS' }));
ok($('btn-sound').getAttribute('aria-pressed') === 'true', 'S: звук включён');
ok(calls.some((c) => c[0] === 'onToggleSound' && c[1] === true), 'S: onToggleSound(true)');
doc.dispatchEvent(makeEvent('keydown', { key: 'ы', code: 'KeyS' }));
ok($('btn-sound').getAttribute('aria-pressed') === 'false', 'S в русской раскладке: звук выключен');
$('btn-sound').click();
ok($('btn-sound').getAttribute('aria-pressed') === 'true', 'клик по звуку: aria-pressed=true');
$('btn-markers').click();
ok($('btn-markers').getAttribute('aria-pressed') === 'false', 'клик по меткам: aria-pressed=false');
$('btn-markers').click();
ok($('btn-markers').getAttribute('aria-pressed') === 'true', 'клик по меткам: aria-pressed=true');

// --- setMarkersVisible / setHotspotList / setActiveHotspot API ---
ui.setMarkersVisible(false);
ok($('hotspot-layer').classList.contains('is-hidden'), 'setMarkersVisible(false)');
ui.setMarkersVisible(true);
ui.setHotspotList(['tree', 'tv']);
ok(!one('.hotspot[data-id="tree"]').hidden && one('.hotspot[data-id="shelf"]').hidden === true, 'setHotspotList([tree,tv])');
ok(all('.hotspot').filter((b) => !b.hidden).length === 2, 'setHotspotList: ровно 2 видимых');
ui.setHotspotList(null);
ok(all('.hotspot').filter((b) => !b.hidden).length === 8, 'setHotspotList(null): все 8');
ui.setActiveHotspot('tv');
ok(one('.hotspot[data-id="tv"]').classList.contains('is-active') && one('.hotspot[data-id="tree"]').classList.contains('is-active') === false, 'setActiveHotspot(tv)');
ui.setActiveHotspot(null);
ok(all('.hotspot.is-active').length === 0, 'setActiveHotspot(null)');
ui.setHotspotList(['tree']);
ui.setActiveHotspot('tree');
ui.setHotspotList(['tv']);
ok(all('.hotspot.is-active').length === 0, 'смена списка снимает активность скрытой метки');
ui.setHotspotList(null);

// --- помощь ---
$('btn-help').click();
ok($('help-dialog').open === true && ui.isHelpOpen() === true, 'клик по помощи: dialog открыт');
ok(doc.body.classList.contains('is-help-open'), 'help: body.is-help-open');
ok(doc.activeElement === $('help-close'), 'help: фокус на крестике', doc.activeElement && doc.activeElement.id);
const viewCallsBefore = calls.filter((c) => c[0] === 'onView').length;
doc.dispatchEvent(makeEvent('keydown', { key: '2', code: 'Digit2' }));
ok(calls.filter((c) => c[0] === 'onView').length === viewCallsBefore, 'при открытой памятке цифры не перехватываются');
doc.dispatchEvent(makeEvent('keydown', { key: 'm', code: 'KeyM' }));
ok($('btn-markers').getAttribute('aria-pressed') === 'true', 'при открытой памятке M не перехватывается');
$('help-scroll').focus();
$('help-scroll').dispatchEvent(makeEvent('keydown', { key: 'Tab', code: 'Tab', shiftKey: false }));
ok(doc.activeElement === $('help-close'), 'focus trap: Tab с последнего элемента → первый', doc.activeElement && doc.activeElement.id);
$('help-close').focus();
$('help-close').dispatchEvent(makeEvent('keydown', { key: 'Tab', code: 'Tab', shiftKey: true }));
ok(doc.activeElement === $('help-scroll'), 'focus trap: Shift+Tab с первого → последний', doc.activeElement && doc.activeElement.id);
$('help-dialog').dispatchEvent(makeEvent('cancel', { bubbles: false }));
ok($('help-dialog').open === false && ui.isHelpOpen() === false, 'cancel (Esc): памятка закрыта');
ok(doc.activeElement === $('btn-help'), 'после закрытия памятки фокус на кнопке помощи', doc.activeElement && doc.activeElement.id);
ui.openHelp();
ok($('help-dialog').open === true, 'openHelp() открывает');
$('help-dialog').dispatchEvent(makeEvent('click'));
ok($('help-dialog').open === false, 'клик по фону закрывает памятку');
ui.openHelp();
$('help-close').click();
ok($('help-dialog').open === false && doc.activeElement === $('btn-help'), 'крестик памятки закрывает и возвращает фокус');
ui.openHelp();
ui.closeHelp();
ok($('help-dialog').open === false, 'closeHelp() закрывает');

// --- тосты и live-region ---
ui.toast('Первый', 'info');
ui.toast('Второй', 'good');
ui.toast('Третий', 'warn');
ui.toast('Четвёртый');
ok(all('#toast-stack .toast').length === 3, 'тостов не больше трёх', all('#toast-stack .toast').length);
ok(all('#toast-stack .toast')[0].textContent.includes('Второй') && all('#toast-stack .toast')[2].textContent.includes('Четвёртый'), 'старый тост вытеснен');
ok(all('#toast-stack .toast')[1].dataset.tone === 'warn' && all('#toast-stack .toast')[2].dataset.tone === 'info', 'tone тостов');
ui.announce('Проверка связи');
await sleep(80);
ok($('live-region').textContent === 'Проверка связи', 'announce пишет в live-region');
ui.announce('Ещё раз');
await sleep(80);
ok($('live-region').textContent === 'Ещё раз', 'повторный announce обновляет live-region');

// --- баннер Нового года ---
ui.flashNewYear();
ok($('newyear-banner').classList.contains('is-on') && $('newyear-banner').getAttribute('aria-hidden') === 'false', 'flashNewYear: баннер показан');
ok(doc.body.classList.contains('is-newyear'), 'flashNewYear: body.is-newyear');
await sleep(3800);
ok(!$('newyear-banner').classList.contains('is-on') && $('newyear-banner').getAttribute('aria-hidden') === 'true', 'flashNewYear: баннер скрыт через ~3.2 с');
ok(all('#toast-stack .toast').length === 0, 'тосты авто-скрылись', all('#toast-stack .toast').length);

// --- время, CTA, звук ---
ui.setTime(TIMELINE.afterLabel, true);
ok($('clock-label').textContent.includes(TIMELINE.afterLabel), 'setTime: строка после полуночи');
ok($('clock-label').classList.contains('is-after') && $('clock-label').getAttribute('datetime') === '2027-01-01T00:00', 'setTime: стиль и datetime после полуночи');
const heroBefore = calls.filter((c) => c[0] === 'onHeroToast').length;
$('hero-toast').click();
ok(calls.filter((c) => c[0] === 'onHeroToast').length === heroBefore + 1, 'клик по CTA: onHeroToast');
ui.setToastDone(true);
ok($('hero-toast-label').textContent === HERO.ctaDone, 'setToastDone(true): подпись HERO.ctaDone');
ok($('hero-toast').classList.contains('is-done') && $('hero-toast').getAttribute('aria-disabled') === 'true', 'setToastDone(true): состояние');
$('hero-toast').click();
ok(calls.filter((c) => c[0] === 'onHeroToast').length === heroBefore + 1, 'после полуночи CTA не вызывает onHeroToast повторно');
ui.setToastDone(false);
ok($('hero-toast-label').textContent === HERO.cta && $('hero-toast').getAttribute('aria-disabled') === 'false', 'setToastDone(false): сброс');
$('hero-toast').click();
ok(calls.filter((c) => c[0] === 'onHeroToast').length === heroBefore + 2, 'после сброса CTA снова работает');
ui.setSound(true);
ok($('btn-sound').getAttribute('aria-pressed') === 'true', 'setSound(true)');
ui.setSound(false);
ok($('btn-sound').getAttribute('aria-pressed') === 'false', 'setSound(false)');

// --- showPanel с actionDisabled и переключением предмета ---
ui.setHotspotList(null);
ui.showPanel({ ...HOTSPOT_BY_ID.table, actionLabel: 'Бокалы подняты', status: 'Готово', actionDisabled: true });
ok($('spot-panel').classList.contains('is-open') && $('spot-title').textContent === HOTSPOT_BY_ID.table.title, 'showPanel(table) напрямую');
ok($('spot-action').disabled === true && $('spot-action-label').textContent === 'Бокалы подняты', 'showPanel: actionDisabled и подпись');
ok(one('.hotspot[data-id="table"]').classList.contains('is-active') && one('.hotspot[data-id="table"]').getAttribute('aria-expanded') === 'true', 'showPanel сам активирует метку');
$('spot-scroll').scrollTop = 140;
ui.showPanel({ ...HOTSPOT_BY_ID.champagne, actionLabel: 'Поднять бокалы', status: '', actionDisabled: false });
ok($('spot-title').textContent === HOTSPOT_BY_ID.champagne.title, 'переключение карточки на другой предмет');
ok($('spot-scroll').scrollTop === 0, 'переключение карточки сбрасывает прокрутку');
ok($('spot-action').disabled === false && $('spot-status-row').hidden === true, 'переключение карточки сбрасывает статус/disabled');
ok(!one('.hotspot[data-id="table"]').classList.contains('is-active') && one('.hotspot[data-id="champagne"]').classList.contains('is-active'), 'активна только новая метка');
ui.hidePanel();
ok(!$('spot-panel').classList.contains('is-open') && !doc.body.classList.contains('has-panel'), 'hidePanel()');
ok(ui.isPanelOpen() === false, 'isPanelOpen() = false');
ok(ui.isHelpOpen() === false, 'isHelpOpen() = false');

// --- обязательные методы ---
const methods = ['setBootStep', 'finishBoot', 'setView', 'setMarkersVisible', 'setHotspotList', 'updateHotspots', 'setActiveHotspot', 'showPanel', 'updatePanel', 'hidePanel', 'setSound', 'setToastDone', 'setTime', 'flashNewYear', 'toast', 'announce', 'openHelp', 'closeHelp', 'isHelpOpen', 'isPanelOpen'];
ok(methods.every((m) => typeof ui[m] === 'function'), 'все методы контракта на месте', methods.filter((m) => typeof ui[m] !== 'function').join(','));

// --- загрузчик окончательно убран из потока ---
await sleep(1300);
ok($('loader').hidden === true, 'загрузчик получает hidden после анимации');
ok(all('#live-region').length === 1 && all('#toast-stack').length === 1, 'live-region и toast-stack в единственном экземпляре');

// ---------------------------------------------------------------------------
const report = { pass, fail: failures.length, failures, calls: calls.map((c) => c.join(':')) };
fs.writeFileSync(path.join(QA_DIR, 'dom-smoke-report.json'), JSON.stringify(report, null, 2), 'utf8');
console.log('DOM smoke: ' + pass + ' passed, ' + failures.length + ' failed');
if (failures.length) {
  for (const f of failures) console.log('  FAIL  ' + f);
  process.exitCode = 1;
} else {
  console.log('OK: UI contract logic works under DOM emulation.');
}
