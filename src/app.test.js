import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as clock from './time.js';

// Execute the real event handlers with a controlled clock. Browser QA covers
// the SVG/CSS; these checks cover held touches, persistence and native payloads.
const source = readFileSync(new URL('./app.js', import.meta.url), 'utf8').replace(/^import[^\n]+\n/, '');

class Element {
  constructor() {
    this.dataset = {}; this.children = []; this.attributes = {}; this.listeners = {};
    this.classes = new Set(); this.textContent = ''; this.value = ''; this.hidden = false;
    this.style = { values: {}, setProperty: (key, value) => { this.style.values[key] = value; } };
    this.classList = {
      add: (...names) => names.forEach((name) => this.classes.add(name)),
      remove: (...names) => names.forEach((name) => this.classes.delete(name)),
      toggle: (name, enabled) => enabled ? this.classes.add(name) : this.classes.delete(name),
      contains: (name) => this.classes.has(name),
    };
  }
  set className(value) { this.classes = new Set(value.split(' ')); }
  get className() { return [...this.classes].join(' '); }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
  emit(name, event = {}) { for (const callback of this.listeners[name] ?? []) callback({ preventDefault() {}, ...event }); }
  append(child) { this.children.push(child); }
  replaceChildren() { this.children = []; }
  querySelector() { return this.swatch ??= new Element(); }
  click() { this.emit('click'); }
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
}

function app(saved = {}, nativeMethods = {}, startTime = new Date(2026, 9, 3, 12, 0).getTime()) {
  let now = startTime;
  let sequence = 0;
  const timers = new Map();
  const elements = new Map();
  const get = (selector) => {
    if (!elements.has(selector)) elements.set(selector, new Element());
    return elements.get(selector);
  };
  const root = new Element();
  const window = new Element();
  const document = new Element();
  document.documentElement = root;
  document.hidden = false;
  document.querySelector = get;
  document.createElement = () => new Element();
  const themes = ['dark', 'light'].map((theme) => { const e = new Element(); e.dataset.themeOption = theme; return e; });
  const languages = ['ko', 'en', 'ja'].map((language) => { const e = new Element(); e.dataset.languageOption = language; return e; });
  document.querySelectorAll = (selector) => ({
    '[data-theme-option]': themes,
    '[data-language-option]': languages,
    '[data-preset]': get('#preset-options').children,
    '[data-accent-option]': get('#accent-options').children,
  })[selector] ?? [];
  let stored = JSON.stringify(saved);
  const native = [];
  const vibrations = [];
  const vibrate = (duration) => vibrations.push(duration);
  if (nativeMethods !== null) {
    window.AndroidClock = {
      vibrate, setThemeColor() {},
      syncRest: (json, started) => native.push({ ...JSON.parse(json), started }),
      ...nativeMethods,
    };
  }
  class AppDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const context = vm.createContext({
    ...clock, Date: AppDate, document, window, navigator: { vibrate },
    localStorage: { getItem: () => stored, setItem: (key, value) => { stored = value; } },
    setTimeout: (callback, delay) => { const id = ++sequence; timers.set(id, { callback, at: now + delay }); return id; },
    clearTimeout: (id) => timers.delete(id), requestAnimationFrame: (callback) => callback(),
  });
  vm.runInContext(source, context);
  function advance(duration) {
    const end = now + duration;
    while (true) {
      const next = [...timers.entries()].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      now = next[1].at; timers.delete(next[0]); next[1].callback();
    }
    now = end;
  }
  const touch = (duration, cancel = false) => {
    get('#set-target').emit('pointerdown', { isPrimary: true, button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    advance(duration);
    window.emit(cancel ? 'pointercancel' : 'pointerup');
    if (!cancel) get('#set-target').click();
  };
  return {
    get, root, native, vibrations, advance, touch, focus: () => window.emit('focus'),
    state: () => JSON.parse(stored), themes, languages,
    setHidden: (hidden) => { document.hidden = hidden; document.emit('visibilitychange'); },
  };
}

test('only the browser vibrates on a visible match, once across clock and focus events', () => {
  for (const native of [null, {}]) {
    const ui = app({ preset: 1 }, native);
    ui.touch(0);
    ui.advance(60_040);
    ui.focus();
    assert.deepEqual(ui.vibrations, native ? [12] : [12, 24]);
    assert.equal(ui.get('.current-readout').classList.contains('is-resonating'), true);
    assert.equal(ui.get('#target-readout').classList.contains('is-resonating'), true);
    ui.advance(1700);
    ui.focus();
    assert.equal(ui.get('.current-readout').classList.contains('is-resonating'), false);
    assert.equal(ui.vibrations.filter((duration) => duration === 24).length, native ? 0 : 1);
  }
});

test('returning from the background or reopening at the target never adds WebView vibration', () => {
  const ui = app({ preset: 1 });
  ui.touch(0);
  const saved = ui.state();
  ui.setHidden(true);
  ui.advance(60_050);
  ui.setHidden(false);
  ui.focus();
  assert.deepEqual(ui.vibrations, [12]);
  assert.equal(ui.native.at(-1).active, false);
  const reopened = app(saved, {}, saved.target.minuteStart + 50);
  reopened.focus();
  assert.deepEqual(reopened.vibrations, []);
  assert.equal(reopened.native.some((payload) => payload.started), false);
});

test('finishing and holding suppress completion across the target minute and restore', () => {
  for (const duration of [0, 700]) {
    for (const native of [null, {}]) {
      const ui = app({ preset: 1, setCount: 2 }, native);
      ui.touch(0);
      ui.touch(duration);
      const stopped = ui.state();
      assert.equal(stopped.restStopped, true);
      const restored = app(stopped, native);
      for (const screen of [ui, restored]) {
        screen.vibrations.length = 0;
        screen.advance(60_050);
        screen.focus();
        assert.deepEqual(screen.vibrations, []);
        assert.equal(screen.get('.current-readout').classList.contains('is-resonating'), false);
        assert.equal(screen.get('#target-readout').classList.contains('is-resonating'), false);
        assert.equal(screen.get('#target-digit').textContent, String(stopped.target.digit));
        assert.equal(screen.root.style.values['--current-color'], 'rgb(169, 203, 210)');
        assert.equal(screen.state().target.signaled, true);
        screen.touch(0);
        assert.equal(screen.state().restStopped, false);
        if (native) assert.equal(screen.native.at(-1).started, true);
        screen.advance(60_050);
        assert.equal(screen.get('.current-readout').classList.contains('is-resonating'), true);
      }
    }
  }
});

test('finishing during the completion effect clears both readouts immediately', () => {
  const ui = app({ preset: 1, setCount: 2 });
  ui.touch(0);
  ui.advance(60_050);
  ui.touch(0);
  assert.equal(ui.get('.current-readout').classList.contains('is-resonating'), false);
  assert.equal(ui.get('#target-readout').classList.contains('is-resonating'), false);
  assert.equal(ui.native.at(-1).stopped, true);
});

test('the final tap immediately drains a full cycle and persists zero', () => {
  const ui = app();
  for (let n = 0; n < 3; n++) ui.touch(100);
  assert.equal(ui.state().setsCompleted, 3);
  const lastRest = ui.state().target;
  const restStarts = ui.native.filter((payload) => payload.started).length;
  ui.touch(100);
  assert.deepEqual(ui.state().target, lastRest);
  assert.equal(ui.native.filter((payload) => payload.started).length, restStarts);
  assert.equal(ui.state().setsCompleted, 0);
  assert.equal(ui.get('#set-dots').classList.contains('is-resetting'), true);
  assert.equal(ui.get('#set-dots').children.filter((dot) => dot.classList.contains('is-filled')).length, 4);
  assert.equal(ui.get('#set-dots').children.filter((dot) => dot.classList.contains('is-filling')).length, 0);
  const restored = app(ui.state());
  assert.equal(restored.get('#set-dots').children.filter((dot) => dot.classList.contains('is-filled')).length, 0);
  const target = ui.state().target;
  ui.advance(1100);
  assert.equal(ui.get('#set-dots').classList.contains('is-resetting'), false);
  assert.deepEqual(ui.state().target, target);
  ui.touch(100);
  assert.equal(ui.state().setsCompleted, 1);
  assert.equal(ui.native.at(-1).started, true);
});

test('a tap during automatic draining starts the next cycle; one set presets reset on every tap', () => {
  const ui = app({ setCount: 2 });
  ui.touch(0);
  ui.touch(0);
  assert.equal(ui.state().setsCompleted, 0);
  ui.touch(0);
  assert.equal(ui.state().setsCompleted, 1);
  assert.equal(ui.get('#set-dots').classList.contains('is-resetting'), false);
  ui.advance(1500);
  assert.equal(ui.state().setsCompleted, 1);
  const single = app({ setCount: 1 });
  assert.equal(single.get('#rest-control').hidden, true);
  assert.equal(single.get('#finish-control').hidden, false);
  assert.equal(single.get('#finish-control').textContent, '세트 끝내기');
  single.touch(0);
  assert.equal(single.state().setsCompleted, 0);
  assert.equal(single.state().target, null);
  assert.equal(single.native.filter((payload) => payload.started).length, 0);
  assert.equal(single.get('#set-dots').classList.contains('is-resetting'), true);
});

test('the penultimate set starts rest and changes the button; finishing preserves its target and color', () => {
  const ui = app({ setCount: 4, setsCompleted: 2 });
  assert.equal(ui.get('#finish-control').hidden, true);
  ui.touch(0);
  assert.equal(ui.state().setsCompleted, 3);
  assert.equal(ui.get('#rest-control').hidden, false);
  assert.equal(ui.get('#finish-control').hidden, true);
  ui.advance(699);
  assert.equal(ui.get('#finish-control').hidden, true);
  ui.advance(1);
  assert.equal(ui.get('#rest-control').hidden, true);
  assert.equal(ui.get('#finish-control').hidden, false);
  assert.equal(ui.get('#finish-control').textContent, '세트 끝내기');
  assert.equal(ui.native.at(-1).started, true);
  ui.advance(70_000);
  ui.focus();
  const target = ui.state().target;
  const color = ui.root.style.values['--current-color'];
  const restStarts = ui.native.filter((payload) => payload.started).length;
  ui.touch(0);
  assert.deepEqual(ui.state().target, target);
  assert.equal(ui.root.style.values['--current-color'], color);
  assert.equal(ui.native.filter((payload) => payload.started).length, restStarts);
  assert.equal(ui.native.at(-1).end, target.minuteStart);
  assert.equal(ui.state().setsCompleted, 0);
  assert.equal(ui.get('#finish-control').hidden, true);
  ui.advance(1100);
  ui.touch(0);
  assert.equal(ui.state().setsCompleted, 1);
  assert.equal(ui.native.at(-1).started, true);
  assert.notDeepEqual(ui.state().target, target);
});

test('finishing stops native notifications immediately, stays stopped after restore, and reopens on a new rest', () => {
  const ui = app({ setCount: 4, setsCompleted: 2 });
  ui.touch(0);
  const target = ui.state().target;
  assert.equal(ui.native.at(-1).active, true);
  assert.equal(ui.native.at(-1).stopped, false);
  // A rapid second tap finishes even before the delayed label changes.
  ui.touch(0);
  assert.deepEqual(ui.state().target, target);
  assert.equal(ui.state().restStopped, true);
  assert.equal(ui.native.at(-1).active, false);
  assert.equal(ui.native.at(-1).stopped, true);
  ui.advance(1100);
  assert.equal(ui.get('#finish-control').hidden, true);
  const restored = app(ui.state());
  restored.focus();
  restored.themes[1].click();
  restored.languages[1].click();
  assert.equal(restored.native.every((payload) => !payload.active && payload.stopped), true);
  restored.advance(240_050);
  assert.equal(restored.state().target.signaled, true);
  assert.equal(restored.native.at(-1).active, false);
  assert.equal(restored.native.at(-1).stopped, true);
  restored.touch(0);
  assert.equal(restored.state().restStopped, false);
  assert.equal(restored.native.at(-1).active, true);
  assert.equal(restored.native.at(-1).stopped, false);
  assert.equal(restored.native.at(-1).started, true);
});

test('pending finish labels keep their deadline across settings and cancel when the set count changes', () => {
  const ui = app({ setCount: 2 });
  ui.touch(0);
  ui.advance(300);
  ui.languages[1].click();
  assert.equal(ui.get('#finish-control').hidden, true);
  ui.advance(400);
  assert.equal(ui.get('#finish-control').hidden, false);
  assert.equal(ui.get('#finish-control').textContent, 'Finish sets');
  const changed = app({ setCount: 4, setsCompleted: 2 });
  changed.touch(0);
  changed.get('#set-count').value = '5'; changed.get('#set-count').emit('input');
  changed.advance(1000);
  assert.equal(changed.get('#finish-control').hidden, true);
  changed.get('#set-count').value = '1'; changed.get('#set-count').emit('input');
  assert.equal(changed.get('#finish-control').hidden, false);
});

test('finish mode follows settings, saved progress and translations, and is absent when sets are off', () => {
  const ui = app({ setCount: 4, setsCompleted: 3 });
  assert.equal(ui.get('#finish-control').hidden, false);
  ui.languages[1].click();
  assert.equal(ui.get('#finish-control').textContent, 'Finish sets');
  ui.languages[2].click();
  assert.equal(ui.get('#finish-control').textContent, 'セット終了');
  ui.get('#set-count').value = '5'; ui.get('#set-count').emit('input');
  assert.equal(ui.get('#finish-control').hidden, true);
  ui.get('#set-count').value = '1'; ui.get('#set-count').emit('input');
  assert.equal(ui.get('#finish-control').hidden, false);
  ui.get('#sets-toggle').click();
  assert.equal(ui.get('#finish-control').hidden, true);
  assert.equal(ui.get('#rest-control').hidden, false);
  ui.touch(0);
  assert.equal(ui.native.at(-1).started, true);
  const single = app({ setCount: 1 });
  single.get('#set-target').emit('keydown', { key: 'Enter' });
  single.get('#set-target').emit('keyup', { key: 'Enter' });
  assert.equal(single.state().target, null);
  assert.equal(single.native.filter((payload) => payload.started).length, 0);
});

test('chip permission alone never reports successful system promotion', () => {
  let diagnostics = {
    notificationsAllowed: true, promotionSupported: true, promotionAllowed: true, channelImportance: 2, samsung: true,
    progress: { createdAt: 123, posted: true, promoted: false },
  };
  const opened = [];
  let copies = 0;
  let displaySettings = 0;
  const ui = app({}, {
    getNotificationDiagnostics: () => JSON.stringify(diagnostics),
    openNotificationSettings: (promotion) => opened.push(promotion),
    copyNotificationDiagnostics: () => copies++,
    openLiveDisplaySettings: () => displaySettings++,
  });
  assert.equal(ui.get('#notification-section').hidden, false);
  assert.match(ui.get('#notification-status').textContent, /승인하지 않았습니다/);
  diagnostics.progress.promoted = null;
  diagnostics.progress.posted = false;
  ui.get('#open-settings').click();
  assert.match(ui.get('#notification-status').textContent, /아직 확인하지 못했습니다/);
  diagnostics.progress.posted = true;
  diagnostics.progress.promoted = true;
  ui.get('#open-settings').click();
  assert.match(ui.get('#notification-status').textContent, /승격 승인이 확인/);
  assert.match(ui.get('#notification-status').textContent, /실제 표시는 기기 화면/);
  assert.equal(ui.get('#samsung-chip-help').hidden, false);
  ui.get('#open-live-settings').click();
  ui.get('#open-notification-settings').click();
  ui.get('#copy-notification-diagnostics').click();
  ui.get('#open-live-display-settings').click();
  assert.deepEqual(opened, [true, false]);
  assert.equal(copies, 1);
  assert.equal(displaySettings, 1);
});

test('notification diagnostics handle blocked, unsupported and absent native APIs', () => {
  const diagnostics = {
    notificationsAllowed: false, promotionSupported: true, promotionAllowed: true,
    channelImportance: 2, progress: { createdAt: 123, posted: true, promoted: false },
  };
  const ui = app({}, { getNotificationDiagnostics: () => JSON.stringify(diagnostics) });
  assert.match(ui.get('#notification-status').textContent, /알림이 꺼져/);
  diagnostics.notificationsAllowed = true;
  diagnostics.channelImportance = 0;
  ui.get('#open-settings').click();
  assert.match(ui.get('#notification-status').textContent, /채널이 차단/);
  diagnostics.channelImportance = 2;
  diagnostics.promotionSupported = false;
  ui.get('#open-settings').click();
  assert.equal(ui.get('#open-live-settings').hidden, true);
  assert.match(ui.get('#notification-status').textContent, /공개 칩 API를 지원하지/);
  assert.equal(app().get('#notification-section').hidden, true);
});

test('holding immediately stops notifications while draining; a canceled hold keeps the next rest active', () => {
  const ui = app();
  ui.touch(100);
  const target = ui.state().target;
  ui.touch(700);
  assert.ok(ui.get('#set-dots').classList.contains('is-resetting'));
  assert.equal(ui.state().setsCompleted, 1);
  assert.deepEqual(ui.state().target, target);
  assert.equal(ui.state().restStopped, true);
  assert.equal(ui.native.at(-1).active, false);
  assert.equal(ui.native.at(-1).stopped, true);
  const restored = app(ui.state());
  restored.focus();
  assert.equal(restored.native.every((payload) => !payload.active && payload.stopped), true);
  ui.advance(1100);
  assert.equal(ui.state().setsCompleted, 0);
  assert.deepEqual(ui.state().target, target);
  assert.equal(ui.native.at(-1).active, false);
  assert.equal(ui.native.at(-1).stopped, true);
  ui.touch(100);
  assert.equal(ui.native.at(-1).active, true);
  assert.equal(ui.native.at(-1).stopped, false);
  ui.touch(300, true);
  ui.advance(1200);
  assert.equal(ui.state().setsCompleted, 1);
  assert.equal(ui.native.at(-1).active, true);
  assert.equal(ui.native.at(-1).stopped, false);
});

test('turning markers off preserves counts and restores the centered control', () => {
  const ui = app();
  ui.touch(100);
  ui.get('#sets-toggle').click();
  ui.touch(100);
  assert.equal(ui.state().setsCompleted, 1);
  assert.equal(ui.get('#set-dots').hidden, true);
  assert.equal(ui.get('#set-target').classList.contains('has-sets'), false);
  ui.get('#sets-toggle').click();
  ui.get('#set-count').value = '12'; ui.get('#set-count').emit('input');
  assert.equal(ui.state().setCount, 12);
  assert.equal(ui.get('#set-dots').children.length, 12);
});

test('every accent reaches its target smoothly, while chip colors ignore theme except Mono', () => {
  const expected = ['#a9cbd2', '#d5aa72', '#b6c98b', '#db9771', '#cf8580', '#b5a7cf', '#f1ece1'];
  for (let index = 0; index < 7; index++) {
    const ui = app({ preset: 1 });
    ui.get('#accent-options').children[index].click();
    ui.touch(0);
    const first = ui.root.style.values['--current-color'];
    ui.advance(30_000);
    const middle = ui.root.style.values['--current-color'];
    ui.advance(30_050);
    const last = ui.root.style.values['--current-color'];
    assert.notEqual(first, middle);
    assert.notEqual(middle, last);
    const target = ui.root.style.values['--accent'].match(/[\da-f]{2}/gi).map((channel) => parseInt(channel, 16));
    assert.equal(last, `rgb(${target.join(', ')})`);
    assert.equal(ui.state().target.signaled, true);
    ui.themes[1].click();
    assert.equal(ui.native.at(-1).color, expected[index]);
    assert.equal(ui.native.at(-1).digit, ui.state().target.digit);
  }
});

test('starting colors remain identical to the original colors in both themes', () => {
  for (const accent of ['ice', 'amber', 'lime', 'orange', 'red', 'violet']) {
    assert.equal(app({ theme: 'dark', accent }).root.style.values['--current-color'], 'rgb(238, 238, 233)');
    assert.equal(app({ theme: 'light', accent }).root.style.values['--current-color'], 'rgb(38, 43, 43)');
  }
  assert.equal(app({ theme: 'dark', accent: 'mono' }).root.style.values['--current-color'], 'rgb(215, 207, 192)');
  assert.equal(app({ theme: 'light', accent: 'mono' }).root.style.values['--current-color'], 'rgb(128, 126, 117)');
});
