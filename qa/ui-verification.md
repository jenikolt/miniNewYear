# UI-проверка · miniNewYear (task-1)

Дата: 21.12.2026, 20:18 (Asia/Tbilisi). Автор: interface.

## Что сделано

| Файл | Строк | Байт | Назначение |
|---|---:|---:|---|
| `index.html` | 266 | 14 036 | разметка: canvas, loader, topbar, hero, слой меток, карточка, планка ракурсов, баннер, `<dialog>` памятки, тосты, live-region; в конце body — классический `<script src="./dist/miniNewYear.bundle.js">` |
| `css/fonts.css` | 145 | 5 696 | 16 локальных `@font-face`: Manrope 400–800 (cyr+lat), JetBrains Mono 400–600 (cyr+lat); Palatino — системный стек |
| `css/style.css` | 1 991 | 59 231 | весь визуал: ночная палитра, загрузчик, панель, герой, метки, ракурсы, карточка, баннер, тосты, бумажная памятка, адаптив 820px/700px/420px, reduced-motion |
| `js/app/ui.js` | 723 | 30 786 | `createUI(handlers)` + default export; весь контракт раздела 7 ARCH.md, без three и сети |

Русские тексты/ракурсы/метки/помощь берутся из `js/app/content.js`; в HTML статично только `<title>`/`meta`,
текст загрузчика и `noscript` (проверяется скриптом). Общие файлы не редактировались.

## Автоматические проверки (все пройдены)

1. `node --check js/app/ui.js` — синтаксис OK.
2. `node qa/dom-smoke.mjs` — **151 проверка, 0 ошибок**. Мини-DOM парсит настоящий `index.html`,
   поднимает `createUI()` со стаб-обработчиками и проверяет: наполнение из content.js, 6 вкладок,
   8 меток, 6 точек загрузчика, setBootStep/finishBoot, updateHotspots (transform, offscreen, flip),
   клик по метке → showPanel, updatePanel (actionLabel/status/actionDisabled), закрытие крестиком/Esc
   и возврат фокуса, ракурсы и фильтрацию меток, клавиши 1–6/M/S в латинской и русской раскладке,
   помощь (открытие, focus trap, cancel, клик по фону, крестик, возврат фокуса), тосты (≤3, авто-скрытие),
   live-region, баннер (показ/скрытие через 3.2 с), setToastDone, setTime, setSound, setMarkersVisible,
   setHotspotList, setActiveHotspot, `aria-current`/`aria-pressed`/`aria-expanded`.
   Отчёт: `qa/dom-smoke-report.json`.
3. `node qa/static-check.mjs` — **96 проверок, 0 ошибок**. Все обязательные id из ARCH §7 (ровно по одному),
   дубли id, `role=dialog`, `<dialog>`, `aria-*`, классический скрипт, отсутствие русского текста вне
   loader/noscript, отсутствие внешних URL и сетевых API, наличие 16 файлов шрифтов, все `byId(...)` из ui.js
   есть в HTML, все классы из ui.js описаны в CSS, баланс скобок, брейкпоинты, reduced-motion, 500–800 строк.
   Отчёт: `qa/static-check-report.json`.
4. `esbuild css/style.css --bundle` — CSS разобран без ошибок; `esbuild qa/ui-bundle-entry.js --bundle
   --format=iife` — IIFE-бандл ui.js + content.js собрался (59 378 байт), `node --check` OK.
5. Проверено, что `js/main.js` (лид) вызывает методы ровно в ожидаемых местах: `createUI(handlers)`,
   `setBootStep(1..6, label, 6)`, `finishBoot()`, `setView`, `setHotspotList`, `showPanel(getPanelData(...))`,
   `updatePanel({actionLabel, actionDisabled, status})`, `hidePanel`, `setActiveHotspot`, `setSound`,
   `setMarkersVisible`, `setToastDone`, `setTime`, `flashNewYear`, `announce`, `toast`. Двойной обработки
   клавиатуры нет: keydown в проекте слушает только `ui.js` (audio.js — лишь passive-разблокировка).

## Скриншоты 1440×900 и 390×844 — НЕ сняты (ограничение песочницы)

Запуск браузера из моей сессии заблокирован:
- `playwright-core chromium.launch` (ms-playwright chromium-1254 и системный Chrome) → `spawn EPERM`;
- прямой запуск Chrome (`--headless=new --no-sandbox`, в т.ч. `--single-process`) → `FATAL mojo platform_channel ... Отказано в доступе (0x5)`;
- Playwright Firefox → `spawn EPERM`, прямой Firefox headless → exit −1; CUA-доступ к Chrome → `APP_APPROVAL_UNAVAILABLE`.
Поэтому файлов `qa/ui-*.png` нет. Визуальный QA (скриншоты, реальные размеры/переносы, WebGL-сцена)
нужно сделать после сборки бандла лида. Логика и контракт проверены статически и DOM-эмуляцией.

## Что стоит знать лиду (интеграция и поведение)

- **`setView(id)` сам применяет `SPOTS_BY_VIEW[id]`** (через `setHotspotList`). Повторный вызов из main безвреден.
  `setView` не вызывает `onView`; `showPanel` не вызывает `onHotspot`; `hidePanel` не вызывает `onClosePanel`.
- **Клик по вкладке / клавиши 1–6**: UI оптимистично активирует вкладку и вызывает `onView(id)`; main затем
  вызывает `setView`/фильтр ещё раз — идемпотентно.
- **Клик по метке**: UI сразу ставит `.is-active`/aria-expanded и вызывает `onHotspot(id)`; main вызывает
  `showPanel(getPanelData(...))`, который сам активирует метку и фокусирует `#spot-close`.
- **Закрытие карточки**: крестик и Esc делают `hidePanel()`, затем `onClosePanel()` (main’s `handleClosePanel`
  видит `isPanelOpen()===false` и просто сбрасывает selectedId). `hidePanel()` из main обработчик не вызывает.
  Фокус возвращается на активную метку (или на активную вкладку, если метка скрыта), а `aria-hidden` ставится
  уже после переноса фокуса.
- **Переключатели** оптимистичны: `#btn-markers` / `#btn-sound` сразу меняют `aria-pressed` и вызывают
  `onToggleMarkers(next)` / `onToggleSound(next)`; повторный `setMarkersVisible`/`setSound` из main идемпотентен.
- **Метки до первого `updateHotspots`** скрыты классом `is-unplaced` (не мигают в (0,0)). `main` вызывает
  `updateHotspotsProjection()` на boot и каждый кадр — класс снимется на первом вызове. `updateHotspots` ждёт
  `{id,x,y,onScreen}`; лишние id игнорируются, отсутствующие в списке кнопки остаются на месте.
- **`setHotspotList(ids)`**: `null/undefined` — все 8; массив — только эти; остальные получают атрибут `hidden`.
  Активная метка, выпавшая из списка, снимается (`aria-expanded=false`).
- **`showPanel(data)`**: данные = HOTSPOT + `actionLabel/status/actionDisabled`; `facts` — массив пар; пустые
  `status`/`subtitle`/`note` скрываются через `hidden`. Смена id сбрасывает прокрутку и переводит фокус на крестик.
  `updatePanel({actionDisabled:true})`, если фокус был на кнопке действия, переводит его на `#spot-close`.
- **CTA героя**: `setToastDone(true)` меняет подпись на `HERO.ctaDone`, ставит `.is-done` и `aria-disabled=true`
  (нативный `disabled` не ставится, чтобы не терять фокус); клик после этого игнорируется. `setToastDone(false)`
  возвращает `HERO.cta`.
- **Баннер**: `flashNewYear()` показывает `#newyear-banner` на 3.2 с (+0.6 с фейд), `pointer-events:none`,
  сам вызывает `announce('С Новым 2027 годом!')`. `main` в `checkMidnight` сразу после него вызывает свой
  `announce('Полночь...')` — `announce` перезаписывает таймер, в live-region останется сообщение main.
- **Часы**: `setTime(label, after)` пишет текст в `#clock-text` (внутри `#clock-label`), ставит `.is-after`
  и `datetime` (`2026-12-31T23:55` / `2027-01-01T00:00`).
- **Памятка**: нативный `<dialog>`, `showModal()`; `Esc` ловится через `cancel` → `preventDefault()` + `close()`;
  закрытие — крестик, клик по фону, Esc; focus trap (крестик ↔ прокручиваемая область `#help-scroll` с `tabindex=0`);
  после закрытия фокус возвращается на кнопку/элемент, с которого открыли. При открытой памятке UI не
  перехватывает 1–6/M/S (кроме Esc).
- **Адаптив**: мобильная оболочка — `@media (max-width: 820px)`: topbar в две строки (часы под брендом),
  герой сверху, планка ракурсов — горизонтальный скролл с mask-затуханием 18px и центрированием активной вкладки,
  карточка — bottom-sheet `left/right:12px; bottom:calc(84px + env(safe-area-inset-bottom)); max-height:62dvh`,
  герой скрывается при открытой карточке (`body.has-panel`). На мобильном у неактивных меток виден только
  номер (подпись скрыта визуально, но есть в `aria-label`); у активной — номер+подпись. Переворот ярлыка
  влево: `x > innerWidth - 186` (десктоп) / `- 118` (мобильный). Брейкпоинт памятки — 700px.
- **Высота окна**: для 1280×720 включён компактный ритм (`@media (min-width:821px) and (max-height:780px)`);
  `#spot-panel` ограничен `calc(100dvh - 196px)` (в коротком окне — `-184px`), прокручивается середина,
  кнопка действия и крестик остаются на месте. `#view-rail` — 24px от низа (18px ≤1024, 16px в коротком окне).
- **Стекло/CPU**: `backdrop-filter` только у `.view-rail` (blur 16px), `.spot-panel` (blur 18px) и
  `#help-dialog::backdrop` (blur 6px, только при открытой памятке); у меток и тостов — плотные полупрозрачные
  фоны без blur. `prefers-reduced-motion` глушит анимации и задержки, убирает вращение лучей и pulse-кольцо меток.
- **Состояния на `body`**: `is-ready` (после finishBoot), `has-panel`, `is-help-open`, `is-newyear`
  (на время баннера), `data-view` — можно использовать в QA-селекторах.
- **Прочее**: загрузчик после `finishBoot()` получает `.is-done`, `aria-hidden`, а через 1.2 с — `hidden`;
  `finishBoot` идемпотентен. Тосты: до 3 одновременно, авто-скрытие 3.6 с (+0.34 с фейд). `announce()` пишет
  в `#live-region` через 40 мс (чтобы повторные сообщения озвучивались). `toast()` не вызывает `announce()`.

## Файлы проверки в qa/

- `qa/dom-smoke.mjs`, `qa/dom-smoke-report.json` — DOM-эмуляция и отчёт (151/151).
- `qa/static-check.mjs`, `qa/static-check-report.json` — статические проверки (96/96).
- `qa/ui-verification.md` — этот файл.
