// miniNewYear · js/app/ui.js
// Интерфейс миниатюры: загрузчик, герой, метки, ракурсы, карточка предмета,
// памятка гостю, баннер Нового года, тосты и клавиатура.
// Модуль не зависит от Three.js, ничего не запрашивает по сети и не хранит
// состояние сцены: только DOM, локальные флаги интерфейса и вызовы handlers.
import {
  HERO, VIEWS, HOTSPOTS, HOTSPOT_BY_ID, VIEW_BY_ID, SPOTS_BY_VIEW, HELP, TIMELINE,
} from './content.js';

const BANNER_TEXT = 'С Новым 2027 годом!';
const BANNER_SUB = 'Пусть новый год будет таким же тёплым, как этот вечер.';
const BOOT_INITIAL = 'Зажигаем огоньки…';
const VIEW_META = 'Ракурсы комнаты';
const GROUP_META = 'Интерактивные предметы';

// Линейные иконки ракурсов. Цвет и размер задаются CSS (currentColor / 18px).
const ICONS = {
  house: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.6 11.4 12 4l8.4 7.4"/><path d="M5.7 10v8.8a1 1 0 0 0 1 1h10.6a1 1 0 0 0 1-1V10"/><path d="M9.8 19.8v-5.3h4.4v5.3"/></svg>',
  plate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/><circle cx="12" cy="12" r="4.6"/><path d="M6.8 7.6a7.4 7.4 0 0 1 3.4-2.2"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3.5 2.65 5.4 5.95.86-4.3 4.2 1.02 5.94L12 17.1l-5.32 2.8 1.02-5.94-4.3-4.2 5.95-.86L12 3.5Z"/></svg>',
  snow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8v18.4M3.9 7.3l16.2 9.4M20.1 7.3 3.9 16.7"/><path d="m9.2 4.6 2.8 2.2 2.8-2.2M9.2 19.4l2.8-2.2 2.8 2.2M4.2 10.4l3 .5-.5 3M19.8 13.6l-3-.5.5-3M19.8 10.4l-3 .5.5 3M4.2 13.6l3-.5-.5-3"/></svg>',
  laptop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.4" y="5" width="15.2" height="10.4" rx="1.6"/><path d="M2.6 18.6h18.8M9.2 18.6l.8-1.5h4l.8 1.5"/></svg>',
  cat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 9.6 4.4 4.2l4.6 3a9.6 9.6 0 0 1 6 0l4.6-3L19 9.6c.8 1.2 1.2 2.5 1.2 3.9 0 3.6-3.6 6-8.2 6s-8.2-2.4-8.2-6c0-1.4.4-2.7 1.2-3.9Z"/><circle cx="9.2" cy="12.6" r=".7" fill="currentColor" stroke="none"/><circle cx="14.8" cy="12.6" r=".7" fill="currentColor" stroke="none"/><path d="M10.6 15.3c.9.6 1.9.6 2.8 0"/><path d="M2.6 13.4 5.4 13M21.4 13.4 18.6 13"/></svg>',
};

// ---------------------------------------------------------------------------
// Маленькие помощники: DOM, фокус, reduced-motion.
function makeEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function prefersReducedMotion() {
  try {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (err) { return false; }
}

function canFocus(node) {
  if (!node || !node.isConnected) return false;
  if (node.hidden) return false;
  const cs = window.getComputedStyle(node);
  return cs.display !== 'none' && cs.visibility !== 'hidden';
}

function getFocusable(scope) {
  const selector = 'button:not([disabled]):not([hidden]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const found = scope.querySelectorAll(selector);
  const out = [];
  for (let i = 0; i < found.length; i += 1) if (canFocus(found[i])) out.push(found[i]);
  return out;
}

// ---------------------------------------------------------------------------
// createUI(handlers): собирает интерфейс и возвращает объект методов из ARCH.md.
export function createUI(handlers = {}) {
  const h = handlers || {};
  const doc = document;
  const root = doc.body;
  const byId = (id) => doc.getElementById(id);

  const el = {
    loader: byId('loader'), loaderBar: byId('loader-bar'), loaderFill: byId('loader-bar-fill'),
    loaderDots: byId('loader-dots'), loaderStep: byId('loader-step-label'),
    brandName: byId('brand-name'), brandSub: byId('brand-sub'),
    clock: byId('clock-label'), clockText: byId('clock-text'),
    btnSound: byId('btn-sound'), btnMarkers: byId('btn-markers'), btnHelp: byId('btn-help'),
    topbarTools: doc.querySelector('.topbar__tools'),
    heroKicker: byId('hero-kicker'), heroTitleA: byId('hero-title-a'), heroTitleB: byId('hero-title-b'),
    heroLede: byId('hero-lede'), heroHint: byId('hero-hint'),
    heroToast: byId('hero-toast'), heroToastLabel: byId('hero-toast-label'),
    hotspotLayer: byId('hotspot-layer'),
    spotPanel: byId('spot-panel'), spotScroll: byId('spot-scroll'), spotKicker: byId('spot-kicker'),
    spotTitle: byId('spot-title'), spotSubtitle: byId('spot-subtitle'), spotBody: byId('spot-body'),
    spotFacts: byId('spot-facts'), spotNote: byId('spot-note'), spotAction: byId('spot-action'),
    spotActionLabel: byId('spot-action-label'), spotStatusRow: byId('spot-status-row'),
    spotStatus: byId('spot-status'), spotClose: byId('spot-close'),
    viewRail: byId('view-rail'),
    banner: byId('newyear-banner'), bannerKicker: byId('newyear-kicker'),
    bannerTitle: byId('newyear-title'), bannerSub: byId('newyear-sub'),
    helpDialog: byId('help-dialog'), helpClose: byId('help-close'), helpScroll: byId('help-scroll'),
    helpKicker: byId('help-kicker'), helpTitle: byId('help-title'), helpIntro: byId('help-intro'),
    helpControlsTitle: byId('help-controls-title'), helpControls: byId('help-controls'),
    helpStepsTitle: byId('help-steps-title'), helpSteps: byId('help-steps'),
    helpTechTitle: byId('help-tech-title'), helpTech: byId('help-tech'), helpCredit: byId('help-credit'),
    toastStack: byId('toast-stack'), liveRegion: byId('live-region'), canvas: byId('scene-canvas'),
  };

  const state = {
    ready: false,
    bootStep: 0,
    bootTotal: 6,
    markersOn: true,
    soundOn: false,
    view: VIEWS[0] ? VIEWS[0].id : 'overview',
    allowed: new Set(HOTSPOTS.map((s) => s.id)),
    activeId: null,
    panelOpen: false,
    spot: null,
    shownId: null,
    toastDone: false,
    lastFocusBeforeHelp: null,
    resizeRaf: 0,
    timers: { banner: 0, announce: 0, loader: 0 },
  };

  const tabButtons = new Map();
  const hotspotButtons = new Map();
  const hotspotState = new Map();

  function call(name) {
    const fn = h[name];
    if (typeof fn !== 'function') return undefined;
    return fn.apply(h, Array.prototype.slice.call(arguments, 1));
  }

  // -------------------------------------------------------------------------
  // Статичные тексты и подписи. В HTML их нет — всё берём из content.js.
  function fillStatic() {
    el.brandName.textContent = HERO.titleA + ' ' + HERO.titleB;
    el.brandSub.textContent = 'миниатюра № 07 · 2027';
    el.heroKicker.textContent = HERO.kicker;
    el.heroTitleA.textContent = HERO.titleA;
    el.heroTitleB.textContent = HERO.titleB;
    el.heroLede.textContent = HERO.lede;
    el.heroHint.textContent = HERO.hint;

    el.btnSound.setAttribute('aria-label', 'Звук');
    el.btnSound.dataset.tip = 'Звук · S';
    el.btnMarkers.setAttribute('aria-label', 'Метки');
    el.btnMarkers.dataset.tip = 'Метки · M';
    el.btnHelp.setAttribute('aria-label', 'Памятка гостю');
    el.btnHelp.dataset.tip = 'Памятка гостю';
    if (el.topbarTools) el.topbarTools.setAttribute('aria-label', 'Настройки просмотра');

    el.hotspotLayer.setAttribute('aria-label', GROUP_META);
    el.viewRail.setAttribute('aria-label', VIEW_META);
    el.spotClose.setAttribute('aria-label', 'Закрыть карточку');
    el.helpClose.setAttribute('aria-label', 'Закрыть памятку');
    el.helpScroll.setAttribute('aria-label', 'Текст памятки');
    el.canvas.setAttribute('aria-label', 'Трёхмерная миниатюра: новогодняя квартира, 31 декабря 2026 года, 23:55');

    // Баннер Нового года: крупная строка в две строки, без дублирования в HTML.
    el.bannerKicker.textContent = TIMELINE.afterLabel;
    el.bannerTitle.textContent = '';
    const lineA = makeEl('span', 'newyear-banner__line', 'С Новым');
    const lineB = makeEl('span', 'newyear-banner__line');
    lineB.append(makeEl('em', '', '2027'), doc.createTextNode(' годом!'));
    el.bannerTitle.append(lineA, doc.createTextNode(' '), lineB);
    el.bannerSub.textContent = BANNER_SUB;
  }

  function fillHelp() {
    el.helpKicker.textContent = HELP.kicker;
    el.helpTitle.textContent = HELP.title;
    el.helpIntro.textContent = HELP.intro;
    el.helpControlsTitle.textContent = 'Управление';
    el.helpStepsTitle.textContent = 'Пять шагов сборки';
    el.helpTechTitle.textContent = 'Под капотом';

    el.helpControls.textContent = '';
    for (let i = 0; i < HELP.controls.length; i += 1) {
      const row = HELP.controls[i];
      const wrap = makeEl('div', 'help__control');
      wrap.append(makeEl('dt', '', row[0]), makeEl('dd', '', row[1]));
      el.helpControls.append(wrap);
    }

    el.helpSteps.textContent = '';
    for (let i = 0; i < HELP.steps.length; i += 1) {
      const step = HELP.steps[i];
      const li = makeEl('li', 'help__step');
      const body = makeEl('div', 'help__step-body');
      body.append(makeEl('span', 'help__step-title', step[1]), makeEl('span', 'help__step-desc', step[2]));
      li.append(makeEl('span', 'help__step-num', step[0]), body);
      el.helpSteps.append(li);
    }

    el.helpTech.textContent = HELP.tech;
    el.helpCredit.textContent = HELP.credit;
  }

  // -------------------------------------------------------------------------
  // Загрузчик.
  function renderDots(count) {
    el.loaderDots.textContent = '';
    for (let i = 0; i < count; i += 1) el.loaderDots.append(makeEl('span', 'loader__dot'));
  }

  function setBootStep(step, label, total) {
    const count = Math.max(1, Math.min(12, Math.round(Number(total) || state.bootTotal || 6)));
    if (count !== state.bootTotal || el.loaderDots.children.length !== count) {
      state.bootTotal = count;
      renderDots(count);
    }
    const s = Math.max(0, Math.min(count, Number(step) || 0));
    state.bootStep = s;
    const ratio = s / count;
    el.loaderFill.style.transform = 'scaleX(' + ratio + ')';
    el.loaderBar.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    el.loaderBar.setAttribute('aria-valuemax', '100');
    if (label !== undefined && label !== null && String(label).trim() !== '') {
      el.loaderStep.textContent = String(label);
      el.loaderBar.setAttribute('aria-valuetext', String(label));
    }
    const dots = el.loaderDots.children;
    for (let i = 0; i < dots.length; i += 1) {
      dots[i].classList.toggle('is-done', i < s);
      dots[i].classList.toggle('is-current', i === s - 1 && s < count);
    }
  }

  function finishBoot() {
    if (state.ready) return;
    state.ready = true;
    setBootStep(state.bootTotal, el.loaderStep.textContent || 'Готово', state.bootTotal);
    root.classList.add('is-ready');
    el.loader.classList.add('is-done');
    el.loader.setAttribute('aria-hidden', 'true');
    el.loader.setAttribute('aria-busy', 'false');
    window.clearTimeout(state.timers.loader);
    state.timers.loader = window.setTimeout(function () {
      if (state.ready && el.loader) el.loader.hidden = true;
    }, 1200);
  }

  // -------------------------------------------------------------------------
  // Ракурсы.
  function centerTab(btn) {
    if (!btn || !el.viewRail) return;
    const rail = el.viewRail;
    if (rail.scrollWidth <= rail.clientWidth + 2) return;
    const rr = rail.getBoundingClientRect();
    const br = btn.getBoundingClientRect();
    const raw = rail.scrollLeft + (br.left - rr.left) - (rr.width - br.width) / 2;
    const max = rail.scrollWidth - rail.clientWidth;
    const target = Math.max(0, Math.min(max, raw));
    if (Math.abs(target - rail.scrollLeft) < 2) return;
    if (typeof rail.scrollTo === 'function') {
      rail.scrollTo({ left: target, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    } else {
      rail.scrollLeft = target;
    }
  }

  function activateView(id, shouldCenter) {
    const view = VIEW_BY_ID[id] || VIEWS[0];
    if (!view) return;
    state.view = view.id;
    root.dataset.view = view.id;
    for (const [vid, btn] of tabButtons) {
      const on = vid === view.id;
      btn.classList.toggle('is-active', on);
      if (on) btn.setAttribute('aria-current', 'true'); else btn.removeAttribute('aria-current');
    }
    // Метки ракурса берём из общего SPOTS_BY_VIEW; main может уточнить setHotspotList().
    setHotspotList(SPOTS_BY_VIEW[view.id] || null);
    if (shouldCenter !== false) centerTab(tabButtons.get(view.id));
  }

  function requestView(id) {
    if (!VIEW_BY_ID[id]) return;
    activateView(id, true);
    call('onView', id);
  }

  function setView(id) {
    activateView(id, true);
  }

  function buildTabs() {
    el.viewRail.textContent = '';
    tabButtons.clear();
    for (let i = 0; i < VIEWS.length; i += 1) {
      const v = VIEWS[i];
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'view-tab';
      btn.dataset.view = v.id;
      const num = makeEl('span', 'view-tab__num', v.num);
      const icon = makeEl('span', 'view-tab__icon');
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = ICONS[v.icon] || '';
      const label = makeEl('span', 'view-tab__label', v.label);
      btn.append(num, icon, label);
      btn.addEventListener('click', function () { requestView(v.id); });
      el.viewRail.append(btn);
      tabButtons.set(v.id, btn);
    }
  }

  // -------------------------------------------------------------------------
  // Метки предметов.
  function buildHotspots() {
    el.hotspotLayer.textContent = '';
    hotspotButtons.clear();
    hotspotState.clear();
    el.hotspotLayer.classList.add('is-unplaced');
    for (let i = 0; i < HOTSPOTS.length; i += 1) {
      const spot = HOTSPOTS[i];
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'hotspot';
      btn.dataset.id = spot.id;
      btn.setAttribute('aria-controls', 'spot-panel');
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-label', spot.label + '. Открыть карточку');
      const beacon = makeEl('span', 'hotspot__beacon');
      beacon.setAttribute('aria-hidden', 'true');
      const tag = makeEl('span', 'hotspot__tag');
      tag.append(makeEl('span', 'hotspot__num', spot.num), makeEl('span', 'hotspot__label', spot.label));
      btn.append(beacon, tag);
      btn.addEventListener('click', function () { onHotspotActivate(spot.id); });
      el.hotspotLayer.append(btn);
      hotspotButtons.set(spot.id, btn);
    }
  }

  function setMarkersVisible(on) {
    state.markersOn = !!on;
    el.btnMarkers.setAttribute('aria-pressed', state.markersOn ? 'true' : 'false');
    el.btnMarkers.classList.toggle('is-on', state.markersOn);
    el.hotspotLayer.classList.toggle('is-hidden', !state.markersOn);
  }

  function toggleMarkers() {
    const next = !state.markersOn;
    setMarkersVisible(next);
    call('onToggleMarkers', next);
  }

  function setHotspotList(ids) {
    const list = ids == null ? HOTSPOTS.map((s) => s.id) : Array.from(ids);
    state.allowed = new Set(list);
    for (const [id, btn] of hotspotButtons) {
      const allowed = state.allowed.has(id);
      btn.hidden = !allowed;
      if (!allowed) {
        btn.classList.remove('is-active', 'is-offscreen');
        btn.setAttribute('aria-expanded', 'false');
      }
    }
    if (state.activeId && !state.allowed.has(state.activeId)) state.activeId = null;
  }

  function updateHotspots(list) {
    if (!Array.isArray(list)) return;
    if (el.hotspotLayer.classList.contains('is-unplaced')) el.hotspotLayer.classList.remove('is-unplaced');
    const vw = window.innerWidth || 1440;
    const flipAt = vw <= 820 ? 118 : 186;
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      if (!item || !item.id) continue;
      const btn = hotspotButtons.get(item.id);
      if (!btn) continue;
      const x = Number.isFinite(item.x) ? item.x : 0;
      const y = Number.isFinite(item.y) ? item.y : 0;
      const off = item.onScreen === false;
      const flip = x > vw - flipAt;
      const prev = hotspotState.get(item.id);
      if (!prev || Math.abs(prev.x - x) > 0.05 || Math.abs(prev.y - y) > 0.05) {
        btn.style.transform = 'translate3d(' + Math.round(x * 10) / 10 + 'px, ' + Math.round(y * 10) / 10 + 'px, 0)';
      }
      if (!prev || prev.off !== off) btn.classList.toggle('is-offscreen', off);
      if (!prev || prev.flip !== flip) btn.classList.toggle('is-flip', flip);
      hotspotState.set(item.id, { x, y, off, flip });
    }
  }

  function setActiveHotspot(id) {
    const next = id && hotspotButtons.has(id) ? id : null;
    state.activeId = next;
    for (const [hid, btn] of hotspotButtons) {
      const on = hid === next;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-expanded', on && state.panelOpen ? 'true' : 'false');
    }
  }

  function onHotspotActivate(id) {
    if (!state.ready || !hotspotButtons.has(id)) return;
    setActiveHotspot(id);
    call('onHotspot', id);
  }

  // -------------------------------------------------------------------------
  // Карточка предмета.
  function setSpotStatus(text) {
    const t = text === undefined || text === null ? '' : String(text);
    el.spotStatus.textContent = t;
    el.spotStatusRow.hidden = !t;
  }

  function applyActionDisabled(disabled, moveFocus) {
    el.spotAction.disabled = !!disabled;
    if (disabled && moveFocus && doc.activeElement === el.spotAction) {
      try { el.spotClose.focus({ preventScroll: true }); } catch (err) { /* noop */ }
    }
  }

  function showPanel(data) {
    if (!data || !data.id) return;
    const base = HOTSPOT_BY_ID[data.id] || {};
    const spot = Object.assign({}, base, data);
    const wasOpen = state.panelOpen;
    const changed = state.shownId !== spot.id;
    state.spot = spot;
    state.panelOpen = true;
    state.shownId = spot.id;

    el.spotKicker.textContent = spot.kicker || ((spot.num || '') + ' · ' + String(spot.label || '').toUpperCase());
    el.spotTitle.textContent = spot.title || spot.label || '';
    el.spotSubtitle.textContent = spot.subtitle || '';
    el.spotSubtitle.hidden = !spot.subtitle;
    el.spotBody.textContent = spot.body || '';
    el.spotBody.hidden = !spot.body;

    el.spotFacts.textContent = '';
    const facts = Array.isArray(spot.facts) ? spot.facts : [];
    for (let i = 0; i < facts.length; i += 1) {
      const pair = facts[i] || [];
      const cell = makeEl('div', 'spot-fact');
      cell.append(makeEl('dt', '', pair[0]), makeEl('dd', '', pair[1]));
      el.spotFacts.append(cell);
    }
    el.spotFacts.hidden = facts.length === 0;

    el.spotNote.textContent = spot.note || '';
    el.spotNote.hidden = !spot.note;
    el.spotActionLabel.textContent = spot.actionLabel || 'Выполнить действие';
    applyActionDisabled(!!spot.actionDisabled, false);
    setSpotStatus(spot.status || '');

    el.spotPanel.dataset.id = spot.id;
    el.spotPanel.classList.add('is-open');
    el.spotPanel.setAttribute('aria-hidden', 'false');
    root.classList.add('has-panel');
    setActiveHotspot(spot.id);

    if (!wasOpen || changed) {
      el.spotScroll.scrollTop = 0;
      if (!el.spotPanel.contains(doc.activeElement)) {
        try { el.spotClose.focus({ preventScroll: true }); } catch (err) { /* noop */ }
      }
    }
  }

  function updatePanel(patch) {
    if (!state.spot || !patch) return;
    if (patch.actionLabel !== undefined) {
      state.spot.actionLabel = patch.actionLabel;
      el.spotActionLabel.textContent = patch.actionLabel || '';
    }
    if (patch.status !== undefined) {
      state.spot.status = patch.status;
      setSpotStatus(patch.status);
    }
    if (patch.actionDisabled !== undefined) {
      state.spot.actionDisabled = !!patch.actionDisabled;
      applyActionDisabled(!!patch.actionDisabled, true);
    }
  }

  function hidePanel() {
    if (!state.panelOpen) return;
    const prevId = state.activeId;
    const focusWasInside = el.spotPanel.contains(doc.activeElement);
    let target = null;
    if (focusWasInside) {
      const hot = prevId ? hotspotButtons.get(prevId) : null;
      const fallback = tabButtons.get(state.view) || el.btnHelp;
      target = hot && canFocus(hot) ? hot : fallback;
    }
    state.panelOpen = false;
    state.spot = null;
    state.shownId = null;
    el.spotPanel.classList.remove('is-open');
    root.classList.remove('has-panel');
    setActiveHotspot(null);
    // Сначала возвращаем фокус, потом прячем панель от assistive-технологий:
    // иначе браузер предупреждает об aria-hidden у предка сфокусированного элемента.
    if (target && canFocus(target)) {
      try { target.focus({ preventScroll: true }); } catch (err) { /* noop */ }
    }
    el.spotPanel.setAttribute('aria-hidden', 'true');
  }

  function requestClosePanel() {
    if (!state.panelOpen) return;
    hidePanel();
    call('onClosePanel');
  }

  function onSpotAction() {
    if (!state.spot || el.spotAction.disabled) return;
    call('onAction', state.spot.id);
  }

  function isPanelOpen() { return state.panelOpen; }

  // -------------------------------------------------------------------------
  // Звук, часы, CTA.
  function setSound(on) {
    state.soundOn = !!on;
    el.btnSound.setAttribute('aria-pressed', state.soundOn ? 'true' : 'false');
    el.btnSound.classList.toggle('is-on', state.soundOn);
  }

  function toggleSound() {
    const next = !state.soundOn;
    setSound(next);
    call('onToggleSound', next);
  }

  function setToastDone(done) {
    state.toastDone = !!done;
    el.heroToastLabel.textContent = state.toastDone ? HERO.ctaDone : HERO.cta;
    el.heroToast.classList.toggle('is-done', state.toastDone);
    el.heroToast.setAttribute('aria-disabled', state.toastDone ? 'true' : 'false');
  }

  function onHeroToastClick() {
    if (state.toastDone || !state.ready) return;
    call('onHeroToast');
  }

  function setTime(label, after) {
    const text = label === undefined || label === null ? '' : String(label);
    el.clockText.textContent = text;
    el.clock.classList.toggle('is-after', !!after);
    el.clock.setAttribute('datetime', after ? '2027-01-01T00:00' : '2026-12-31T23:55');
  }

  // -------------------------------------------------------------------------
  // Баннер и уведомления.
  function flashNewYear() {
    window.clearTimeout(state.timers.banner);
    el.banner.classList.add('is-on');
    el.banner.setAttribute('aria-hidden', 'false');
    root.classList.add('is-newyear');
    announce(BANNER_TEXT);
    state.timers.banner = window.setTimeout(function () {
      el.banner.classList.remove('is-on');
      el.banner.setAttribute('aria-hidden', 'true');
      root.classList.remove('is-newyear');
    }, 3200);
  }

  function toast(text, tone) {
    const message = text === undefined || text === null ? '' : String(text).trim();
    if (!message) return;
    const safeTone = tone === 'good' || tone === 'warn' ? tone : 'info';
    const node = makeEl('div', 'toast');
    node.dataset.tone = safeTone;
    node.append(makeEl('span', 'toast__dot'), makeEl('span', 'toast__text', message));
    el.toastStack.append(node);
    while (el.toastStack.children.length > 3) el.toastStack.firstElementChild.remove();
    void node.offsetWidth; // запускаем transition появления
    node.classList.add('is-in');
    window.setTimeout(function () {
      if (!node.isConnected) return;
      node.classList.remove('is-in');
      node.classList.add('is-out');
      window.setTimeout(function () { if (node.isConnected) node.remove(); }, 340);
    }, 3600);
  }

  function announce(text) {
    const msg = text === undefined || text === null ? '' : String(text);
    window.clearTimeout(state.timers.announce);
    el.liveRegion.textContent = '';
    state.timers.announce = window.setTimeout(function () { el.liveRegion.textContent = msg; }, 40);
  }

  // -------------------------------------------------------------------------
  // Памятка гостю (нативный <dialog>).
  function isHelpOpen() { return !!el.helpDialog.open; }

  function onHelpClosed() {
    root.classList.remove('is-help-open');
    const prev = state.lastFocusBeforeHelp;
    state.lastFocusBeforeHelp = null;
    const target = prev && canFocus(prev) ? prev : el.btnHelp;
    if (target && canFocus(target)) {
      try { target.focus({ preventScroll: true }); } catch (err) { /* noop */ }
    }
  }

  function openHelp() {
    if (el.helpDialog.open) return;
    state.lastFocusBeforeHelp = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : el.btnHelp;
    root.classList.add('is-help-open');
    if (typeof el.helpDialog.showModal === 'function') {
      el.helpDialog.showModal();
    } else {
      el.helpDialog.setAttribute('open', '');
    }
    el.helpScroll.scrollTop = 0;
    try { el.helpClose.focus({ preventScroll: true }); } catch (err) { /* noop */ }
  }

  function closeHelp() {
    if (!el.helpDialog.open) return;
    if (typeof el.helpDialog.close === 'function') el.helpDialog.close();
    else { el.helpDialog.removeAttribute('open'); onHelpClosed(); }
  }

  // -------------------------------------------------------------------------
  // Клавиатура: 1…6 — ракурсы, M — метки, S — звук, Esc — карточка/памятка.
  function onKeydown(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
    // При открытом <dialog> не перехватываем ничего, кроме Esc — им занимается сам dialog.
    if (el.helpDialog.open) return;
    if (!state.ready) return;
    if (e.key === 'Escape') {
      if (state.panelOpen) { e.preventDefault(); requestClosePanel(); }
      return;
    }
    if (e.repeat) return;
    const code = e.code || '';
    const key = (e.key || '').toLowerCase();
    let index = 0;
    if (/^Digit[1-6]$/.test(code)) index = Number(code.slice(5));
    else if (/^Numpad[1-6]$/.test(code)) index = Number(code.slice(6));
    else if (/^[1-6]$/.test(key)) index = Number(key);
    if (index >= 1 && index <= VIEWS.length) {
      e.preventDefault();
      requestView(VIEWS[index - 1].id);
      return;
    }
    if (code === 'KeyM' || key === 'm' || key === 'ь') { e.preventDefault(); toggleMarkers(); return; }
    if (code === 'KeyS' || key === 's' || key === 'ы') { e.preventDefault(); toggleSound(); return; }
  }

  function onResize() {
    window.cancelAnimationFrame(state.resizeRaf);
    state.resizeRaf = window.requestAnimationFrame(function () {
      centerTab(tabButtons.get(state.view));
    });
  }

  // -------------------------------------------------------------------------
  // События.
  function bindEvents() {
    el.btnSound.addEventListener('click', toggleSound);
    el.btnMarkers.addEventListener('click', toggleMarkers);
    el.btnHelp.addEventListener('click', openHelp);
    el.heroToast.addEventListener('click', onHeroToastClick);
    el.spotClose.addEventListener('click', requestClosePanel);
    el.spotAction.addEventListener('click', onSpotAction);

    el.helpClose.addEventListener('click', closeHelp);
    el.helpDialog.addEventListener('cancel', function (e) { e.preventDefault(); closeHelp(); });
    el.helpDialog.addEventListener('close', onHelpClosed);
    el.helpDialog.addEventListener('click', function (e) {
      if (e.target === el.helpDialog) closeHelp();
    });
    // Фокус-ловушка: Tab и Shift+Tab ходят по кругу внутри памятки.
    el.helpDialog.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      const items = getFocusable(el.helpDialog);
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = doc.activeElement;
      if (e.shiftKey) {
        if (active === first || !el.helpDialog.contains(active)) { e.preventDefault(); last.focus(); }
      } else if (active === last || !el.helpDialog.contains(active)) {
        e.preventDefault(); first.focus();
      }
    });

    doc.addEventListener('keydown', onKeydown);
    window.addEventListener('resize', onResize, { passive: true });
  }

  // -------------------------------------------------------------------------
  // Инициализация.
  fillStatic();
  fillHelp();
  renderDots(state.bootTotal);
  buildTabs();
  buildHotspots();
  bindEvents();

  setSound(false);
  setMarkersVisible(true);
  setToastDone(false);
  setTime(TIMELINE.beforeLabel, false);
  setView(state.view);
  setActiveHotspot(null);
  setBootStep(1, BOOT_INITIAL, state.bootTotal);

  return {
    setBootStep,
    finishBoot,
    setView,
    setMarkersVisible,
    setHotspotList,
    updateHotspots,
    setActiveHotspot,
    showPanel,
    updatePanel,
    hidePanel,
    setSound,
    setToastDone,
    setTime,
    flashNewYear,
    toast,
    announce,
    openHelp,
    closeHelp,
    isHelpOpen,
    isPanelOpen,
  };
}

export default createUI;
