import { isTargetMinute, minuteDigit, restProgress, targetFromTime } from './time.js';

const STORAGE_KEY = 'reset-clock-v1';
const accents = {
  ice: { name: 'Ice Blue', dark: '#a9cbd2', light: '#426b77' },
  amber: { name: 'Amber', dark: '#d5aa72', light: '#90602d' },
  lime: { name: 'Lime', dark: '#b6c98b', light: '#65783b' },
  orange: { name: 'Orange', dark: '#db9771', light: '#ab572f' },
  red: { name: 'Red', dark: '#cf8580', light: '#a24845' },
  violet: { name: 'Violet', dark: '#b5a7cf', light: '#705c92' },
  mono: { name: 'Mono', dark: '#f7f7f2', light: '#1d2020' },
};
const monoColors = {
  dark: { start: [215, 207, 192], target: [247, 247, 242] },
  light: { start: [128, 126, 117], target: [29, 32, 32] },
};
const HOLD_DELAY = 600;
const RESET_DURATION = 1100;
const FINISH_LABEL_DELAY = 700;
const translations = {
  ko: {
    clockLabel: '운동 휴식 시계', openSettings: '설정 열기', closeSettings: '설정 닫기',
    currentDigit: '현재 분의 일의 자리', targetDigit: '목표 분의 일의 자리',
    settingsTitle: '설정', presetTitle: '휴식 프리셋', presetGroup: '휴식 시간, 분',
    themeTitle: '테마', themeGroup: '화면 테마', accentTitle: '포인트 컬러', accentGroup: '포인트 컬러',
    languageTitle: '언어', languageGroup: '언어',
    notificationTitle: '상태바 알림', notificationSettings: '알림 설정', liveSettings: '실시간 알림 설정', copyDiagnostics: '진단 복사',
    notificationHelp: '휴식을 시작하고 홈 화면으로 나갔다 돌아오면 최근 진행 알림 결과를 확인할 수 있습니다.',
    notificationOff: '알림이 꺼져 있습니다. 알림 설정에서 허용해 주세요.',
    notificationChannelOff: '휴식 진행 알림 채널이 차단되었거나 최소 표시로 설정되어 있습니다.',
    notificationWaiting: '최근 진행 알림이 없습니다.', notificationPending: '최근 진행 알림의 시스템 처리 결과를 아직 확인하지 못했습니다.',
    notificationPromoted: '최근 진행 알림: Android 승격 승인이 확인됐습니다. 페블의 실제 표시는 기기 화면에서 확인해 주세요.',
    samsungChipHelp: 'One UI에서 페블이 보이지 않으면 개발자 옵션의 ‘모든 앱의 실시간 알림’을 확인하세요. Android 승격 승인과 실제 페블 표시는 별개입니다.',
    liveDisplaySettings: 'One UI 표시 설정',
    notificationNormal: '최근 진행 알림: 시스템이 칩 승격을 승인하지 않았습니다. TARGET 숫자 알림을 사용합니다.',
    notificationLegacy: '이 Android 버전은 공개 칩 API를 지원하지 않습니다. TARGET 숫자 알림을 사용합니다.',
    notificationPromotionOff: '실시간 알림이 허용되지 않았습니다. TARGET 숫자 알림을 사용합니다.',
    setsTitle: '세트 표시', setCountTitle: '세트 횟수', fewerSets: '세트 횟수 줄이기', moreSets: '세트 횟수 늘리기',
    setStatus: (done, total) => `${total}세트 중 ${done}세트 표시됨. 마지막 세트에서 자동으로 비워집니다. 길게 눌러 세트 초기화.`,
    setsReset: '세트 표시를 초기화했습니다.',
    finishSets: '세트 끝내기', setsFinished: '세트를 끝냈습니다.',
    documentTitle: 'RE:SET — 운동 휴식 시계',
    description: '현재와 목표 숫자로 휴식의 끝을 확인하는 운동용 시계',
    minuteLabel: (n) => `${n}분`,
    setTarget: (n) => `현재 시각에서 ${n}분 뒤의 목표 숫자 설정`,
    targetSet: (n) => `목표 숫자를 ${n}로 설정했습니다.`,
    targetReached: (n) => `목표 숫자 ${n}에 도달했습니다.`,
  },
  en: {
    clockLabel: 'Workout rest clock', openSettings: 'Open settings', closeSettings: 'Close settings',
    currentDigit: 'Current minute ones digit', targetDigit: 'Target minute ones digit',
    settingsTitle: 'Settings', presetTitle: 'Rest preset', presetGroup: 'Rest duration in minutes',
    themeTitle: 'Theme', themeGroup: 'Screen theme', accentTitle: 'Accent color', accentGroup: 'Accent color',
    languageTitle: 'Language', languageGroup: 'Language',
    notificationTitle: 'Status bar notification', notificationSettings: 'Notification settings', liveSettings: 'Live update settings', copyDiagnostics: 'Copy diagnostics',
    notificationHelp: 'Start a rest, go to the home screen, then return to see the latest ongoing notification result.',
    notificationOff: 'Notifications are off. Enable them in notification settings.',
    notificationChannelOff: 'The rest progress channel is blocked or set to minimum importance.',
    notificationWaiting: 'No recent ongoing notification.', notificationPending: 'The latest notification has no observed system result yet.',
    notificationPromoted: 'Latest ongoing notification: Android promotion was approved. Check the device screen for the actual pebble.',
    samsungChipHelp: 'If One UI shows no pebble, check “Live notifications for all apps” in Developer options. Android promotion approval does not confirm a visible pebble.',
    liveDisplaySettings: 'One UI display settings',
    notificationNormal: 'Latest ongoing notification: the system did not approve promotion. Using the TARGET digit notification.',
    notificationLegacy: 'This Android version has no public chip API. Using the TARGET digit notification.',
    notificationPromotionOff: 'Live updates are not allowed. Using the TARGET digit notification.',
    setsTitle: 'Show sets', setCountTitle: 'Number of sets', fewerSets: 'Fewer sets', moreSets: 'More sets',
    setStatus: (done, total) => `${done} of ${total} sets marked. Clears automatically on the last set. Press and hold to reset sets.`,
    setsReset: 'Set markers reset.',
    finishSets: 'Finish sets', setsFinished: 'Sets finished.',
    documentTitle: 'RE:SET — Workout rest clock',
    description: 'A workout rest clock that compares the current and target minute digits.',
    minuteLabel: (n) => `${n} minute${n === 1 ? '' : 's'}`,
    setTarget: (n) => `Set the target digit for ${n} minute${n === 1 ? '' : 's'} from now`,
    targetSet: (n) => `Target digit ${n} set.`,
    targetReached: (n) => `Target digit ${n} reached.`,
  },
  ja: {
    clockLabel: '運動休憩時計', openSettings: '設定を開く', closeSettings: '設定を閉じる',
    currentDigit: '現在の分の1の位', targetDigit: '目標の分の1の位',
    settingsTitle: '設定', presetTitle: '休憩プリセット', presetGroup: '休憩時間（分）',
    themeTitle: 'テーマ', themeGroup: '画面テーマ', accentTitle: 'アクセントカラー', accentGroup: 'アクセントカラー',
    languageTitle: '言語', languageGroup: '言語',
    notificationTitle: 'ステータスバー通知', notificationSettings: '通知設定', liveSettings: 'ライブ通知設定', copyDiagnostics: '診断をコピー',
    notificationHelp: '休憩を開始してホーム画面に移動し、戻ると直近の進行中通知の結果を確認できます。',
    notificationOff: '通知がオフです。通知設定で許可してください。',
    notificationChannelOff: '休憩中の通知チャンネルがブロックされているか、最小表示に設定されています。',
    notificationWaiting: '直近の進行中通知はありません。', notificationPending: '直近の通知のシステム処理結果はまだ確認できていません。',
    notificationPromoted: '直近の進行中通知：Androidの昇格承認を確認しました。ペブルの実際の表示は端末画面で確認してください。',
    samsungChipHelp: 'One UIでペブルが表示されない場合、開発者向けオプションの「すべてのアプリのライブ通知」を確認してください。Androidの昇格承認と実際の表示は別です。',
    liveDisplaySettings: 'One UI表示設定',
    notificationNormal: '直近の進行中通知：システムはチップへの昇格を承認していません。TARGETの数字通知を使用します。',
    notificationLegacy: 'このAndroidバージョンには公開チップAPIがありません。TARGETの数字通知を使用します。',
    notificationPromotionOff: 'ライブ通知が許可されていません。TARGETの数字通知を使用します。',
    setsTitle: 'セット表示', setCountTitle: 'セット数', fewerSets: 'セット数を減らす', moreSets: 'セット数を増やす',
    setStatus: (done, total) => `${total}セット中${done}セット表示。最後のセットで自動的に空になります。長押しでリセット。`,
    setsReset: 'セット表示をリセットしました。',
    finishSets: 'セット終了', setsFinished: 'セットを終了しました。',
    documentTitle: 'RE:SET — 運動休憩時計',
    description: '現在と目標の分の1の位で休憩の終わりを確認する運動用時計',
    minuteLabel: (n) => `${n}分`,
    setTarget: (n) => `現在時刻の${n}分後の目標数字を設定`,
    targetSet: (n) => `目標数字${n}を設定しました。`,
    targetReached: (n) => `目標数字${n}に達しました。`,
  },
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    const preset = Number.isInteger(saved.preset) && saved.preset >= 1 && saved.preset <= 9 ? saved.preset : 4;
    const theme = saved.theme === 'light' ? 'light' : 'dark';
    const accent = Object.hasOwn(accents, saved.accent) ? saved.accent : 'ice';
    const language = Object.hasOwn(translations, saved.language) ? saved.language : 'ko';
    const rawTarget = saved.target;
    const validTarget = rawTarget && Number.isInteger(rawTarget.digit) && rawTarget.digit >= 0 && rawTarget.digit <= 9 &&
      Number.isFinite(rawTarget.minuteStart) && typeof rawTarget.signaled === 'boolean';
    const target = validTarget ? {
      ...rawTarget,
      startedAt: Number.isFinite(rawTarget.startedAt) && rawTarget.startedAt < rawTarget.minuteStart
        ? rawTarget.startedAt : rawTarget.minuteStart - preset * 60_000,
    } : null;
    const setCount = Number.isInteger(saved.setCount) && saved.setCount >= 1 && saved.setCount <= 12 ? saved.setCount : 4;
    const setsCompleted = Number.isInteger(saved.setsCompleted) ? Math.max(0, Math.min(setCount, saved.setsCompleted)) : 0;
    return { preset, theme, accent, language, target, setCount, setsCompleted, setsEnabled: saved.setsEnabled !== false, restStopped: saved.restStopped === true };
  } catch {
    return { preset: 4, theme: 'dark', accent: 'ice', language: 'ko', target: null, setCount: 4, setsCompleted: 0, setsEnabled: true, restStopped: false };
  }
}

const state = loadState();
const root = document.documentElement;
if (window.AndroidClock) root.dataset.platform = 'android';
const currentReadout = document.querySelector('.current-readout');
const currentDigit = document.querySelector('#current-digit');
const targetDigit = document.querySelector('#target-digit');
const targetReadout = document.querySelector('#target-readout');
const presetDisplay = document.querySelector('#preset-display');
const setTargetButton = document.querySelector('#set-target');
const settingsDialog = document.querySelector('#settings-dialog');
const announcement = document.querySelector('#announcement');
let minuteTimer;
let emphasisTimer;
const setDots = document.querySelector('#set-dots');
const setCountInput = document.querySelector('#set-count');
let colorProgressTimer;
let holdTimer;
let resetTimer;
let finishLabelTimer;
let finishLabelAt = 0;
let resettingSets = false;
let autoResettingSets = false;
let suppressClick = false;
let heldPointer = null;
let heldKey = null;
let holdOrigin;

function copy() {
  return translations[state.language];
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // The clock still works when storage is disabled.
  }
  syncNativeRest();
}

function syncNativeRest(userStarted = false) {
  if (typeof window.AndroidClock?.syncRest !== 'function') return;
  window.AndroidClock.syncRest(JSON.stringify({
    end: state.target?.minuteStart ?? 0,
    digit: state.target?.digit ?? 0,
    active: Boolean(state.target && !state.target.signaled && !state.restStopped),
    stopped: state.restStopped,
    language: state.language,
    color: state.accent === 'mono' ? (state.theme === 'light' ? '#f1ece1' : '#1d2020') : accents[state.accent].dark,
    setsEnabled: state.setsEnabled,
    setsCompleted: state.setsCompleted,
    setCount: state.setCount,
  }), userStarted);
}

function refreshNativeNotificationStatus() {
  const native = window.AndroidClock;
  const section = document.querySelector('#notification-section');
  section.hidden = typeof native?.getNotificationDiagnostics !== 'function';
  if (section.hidden) return;
  try {
    const diagnostics = JSON.parse(native.getNotificationDiagnostics());
    const last = diagnostics.progress;
    let key;
    if (!diagnostics.notificationsAllowed) key = 'notificationOff';
    else if (diagnostics.channelImportance !== null && diagnostics.channelImportance <= 1) key = 'notificationChannelOff';
    else if (!last?.createdAt) key = 'notificationWaiting';
    else if (!diagnostics.promotionSupported) key = 'notificationLegacy';
    else if (!diagnostics.promotionAllowed) key = 'notificationPromotionOff';
    else if (!last.posted || typeof last.promoted !== 'boolean') key = 'notificationPending';
    else key = last.promoted ? 'notificationPromoted' : 'notificationNormal';
    document.querySelector('#notification-status').textContent = copy()[key];
    document.querySelector('#open-live-settings').hidden = !diagnostics.promotionSupported;
    const samsung = diagnostics.samsung === true;
    document.querySelector('#samsung-chip-help').hidden = !samsung;
    document.querySelector('#open-live-display-settings').hidden = !samsung;
  } catch {
    document.querySelector('#notification-status').textContent = copy().notificationPending;
  }
}

document.querySelector('#open-live-settings').addEventListener('click', () => window.AndroidClock?.openNotificationSettings?.(true));
document.querySelector('#open-live-display-settings').addEventListener('click', () => window.AndroidClock?.openLiveDisplaySettings?.());
document.querySelector('#open-notification-settings').addEventListener('click', () => window.AndroidClock?.openNotificationSettings?.(false));
document.querySelector('#copy-notification-diagnostics').addEventListener('click', () => window.AndroidClock?.copyNotificationDiagnostics?.());

function vibrate(duration) {
  if (typeof window.AndroidClock?.vibrate === 'function') {
    window.AndroidClock.vibrate(duration);
  } else if (typeof navigator.vibrate === 'function') {
    navigator.vibrate(duration);
  }
}

function animateDigit(element) {
  element.classList.remove('digit-change');
  void element.offsetWidth;
  element.classList.add('digit-change');
}

function drawDigit(element, value) {
  const changed = (element.dataset.value ?? element.textContent) !== value;
  if (!changed) return;

  element.textContent = value;

  element.dataset.value = value;
  const label = element === currentDigit ? copy().currentDigit : copy().targetDigit;
  element.setAttribute('aria-label', value === '–' ? label : `${label}: ${value}`);
  if (changed) animateDigit(element);
}

function renderTarget() {
  const hasTarget = state.target !== null;
  const next = hasTarget ? String(state.target.digit) : '–';
  drawDigit(targetDigit, next);
  targetDigit.classList.toggle('is-empty', !hasTarget);
  targetReadout.classList.toggle('has-target', hasTarget);
  currentReadout.classList.toggle('is-complete', Boolean(state.target?.signaled));
}

function updateColorProgress(now = new Date()) {
  clearTimeout(colorProgressTimer);
  const progress = restProgress(now, state.target);
  const palette = state.accent === 'mono' ? monoColors[state.theme] : {
    start: state.theme === 'dark' ? [238, 238, 233] : [38, 43, 43],
    target: accents[state.accent][state.theme].match(/[\da-f]{2}/gi).map((channel) => parseInt(channel, 16)),
  };
  const channels = palette.start.map((value, index) =>
    Number((value + (palette.target[index] - value) * progress).toFixed(3)));
  root.style.setProperty('--current-color', `rgb(${channels.join(', ')})`);

  if (state.target && progress < 1 && !document.hidden) {
    colorProgressTimer = setTimeout(updateColorProgress, 250);
  }
}

function emphasizeMatch(shouldVibrate = true) {
  clearTimeout(emphasisTimer);
  currentReadout.classList.remove('is-resonating');
  targetReadout.classList.remove('is-resonating');
  void currentReadout.offsetWidth;
  currentReadout.classList.add('is-resonating');
  targetReadout.classList.add('is-resonating');
  announcement.textContent = copy().targetReached(state.target.digit);
  if (shouldVibrate && !document.hidden) vibrate(24);
  emphasisTimer = setTimeout(() => {
    currentReadout.classList.remove('is-resonating');
    targetReadout.classList.remove('is-resonating');
  }, 1700);
}

function updateClock() {
  clearTimeout(minuteTimer);
  const now = new Date();
  const nextDigit = String(minuteDigit(now));
  drawDigit(currentDigit, nextDigit);

  if (isTargetMinute(now, state.target)) {
    const notified = typeof window.AndroidClock?.wasRestNotified === 'function'
      && window.AndroidClock.wasRestNotified(state.target.minuteStart);
    state.target.signaled = true;
    saveState();
    renderTarget();
    emphasizeMatch(!notified);
  } else if (state.target && !state.target.signaled && now.getTime() >= state.target.minuteStart) {
    // A sleeping mobile browser can miss the target minute. Keep its completed
    // color when it resumes, without vibrating after the moment has passed.
    state.target.signaled = true;
    saveState();
    renderTarget();
  }
  updateColorProgress(now);

  // Recheck just after the next minute boundary; focus and visibility events
  // also resync the readout after a device sleeps or the system clock changes.
  const nextBoundary = 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 40;
  minuteTimer = setTimeout(updateClock, nextBoundary);
}

function applyAppearance() {
  root.dataset.theme = state.theme;
  root.dataset.accent = state.accent;
  root.style.setProperty('--accent', accents[state.accent][state.theme]);
  renderTarget();
  updateColorProgress();
  const themeColor = state.theme === 'dark'
    ? '#1d2020' : state.accent === 'mono' ? '#f1ece1' : '#eeede7';
  document.querySelector('meta[name="theme-color"]').content = themeColor;
  if (typeof window.AndroidClock?.setThemeColor === 'function') {
    window.AndroidClock.setThemeColor(themeColor, state.theme === 'light');
  }
  document.querySelectorAll('[data-theme-option]').forEach((button) => {
    const selected = button.dataset.themeOption === state.theme;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  document.querySelectorAll('[data-accent-option]').forEach((button) => {
    const selected = button.dataset.accentOption === state.accent;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', String(selected));
    if (button.dataset.accentOption === 'mono') {
      button.querySelector('.swatch').style.setProperty('--swatch', state.theme === 'light' ? '#000000' : accents.mono.dark);
    }
  });
}

function isFinalSet() {
  return state.setsEnabled && state.setsCompleted >= state.setCount - 1;
}

function renderPreset() {
  clearTimeout(finishLabelTimer);
  const finalSet = isFinalSet();
  if (!finalSet || state.setCount === 1) finishLabelAt = 0;
  const labelDelay = Math.max(0, finishLabelAt - Date.now());
  const showFinish = finalSet && labelDelay === 0;
  presetDisplay.textContent = String(state.preset);
  document.querySelector('#rest-control').hidden = showFinish;
  const finishControl = document.querySelector('#finish-control');
  finishControl.hidden = !showFinish;
  finishControl.textContent = copy().finishSets;
  setTargetButton.setAttribute('aria-label', (showFinish ? copy().finishSets : copy().setTarget(state.preset)) + (state.setsEnabled ? `. ${copy().setStatus(state.setsCompleted, state.setCount)}` : ''));
  if (labelDelay > 0) finishLabelTimer = setTimeout(renderPreset, labelDelay);
  document.querySelectorAll('[data-preset]').forEach((button) => {
    const selected = Number(button.dataset.preset) === state.preset;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', String(selected));
    button.setAttribute('aria-label', copy().minuteLabel(Number(button.dataset.preset)));
  });
}

function renderSets(fillingIndex = -1) {
  setTargetButton.classList.toggle('has-sets', state.setsEnabled);
  setDots.hidden = !state.setsEnabled;
  setDots.replaceChildren();
  for (let index = 0; index < state.setCount; index += 1) {
    const dot = document.createElement('span');
    dot.className = 'set-dot' + (index < state.setsCompleted ? ' is-filled' : '') + (index === fillingIndex ? ' is-filling' : '');
    dot.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><defs><clipPath id="set-clip-${index}"><circle cx="12" cy="12" r="8"/></clipPath></defs><g clip-path="url(#set-clip-${index})"><g class="set-liquid"><path class="set-wave" d="M -24 -2 Q -18 -5 -12 -2 T 0 -2 T 12 -2 T 24 -2 T 36 -2 T 48 -2 V 32 H -24 Z"/></g></g><circle class="set-outline" cx="12" cy="12" r="8"/></svg>`;
    setDots.append(dot);
  }
  document.querySelector('#sets-toggle').setAttribute('aria-checked', String(state.setsEnabled));
  document.querySelector('#set-count-row').hidden = !state.setsEnabled;
  setCountInput.value = String(state.setCount);
  document.querySelector('#fewer-sets').disabled = state.setCount <= 1;
  document.querySelector('#more-sets').disabled = state.setCount >= 12;
  renderPreset();
}

function finishSetsReset() {
  clearTimeout(resetTimer);
  resettingSets = false;
  autoResettingSets = false;
  state.setsCompleted = 0;
  setDots.classList.remove('is-resetting');
  renderSets();
  saveState();
  announcement.textContent = copy().setsReset;
}

function resetSets(suppressNextClick = true) {
  if (!state.setsEnabled || resettingSets) return;
  suppressClick = suppressNextClick;
  resettingSets = true;
  autoResettingSets = !suppressNextClick;
  state.restStopped = true;
  // Keep the filled SVGs for the drain, but persist a fresh cycle immediately.
  if (autoResettingSets) {
    state.setsCompleted = 0;
    renderPreset();
  }
  // Stop native notifications at the start of the drain, even if the user
  // goes home before the animation finishes.
  saveState();
  vibrate(28);
  setDots.classList.add('is-resetting');
  resetTimer = setTimeout(finishSetsReset, RESET_DURATION);
}

function changeSetCount(value) {
  if (!Number.isInteger(value)) { setCountInput.value = String(state.setCount); return; }
  if (resettingSets) finishSetsReset();
  state.setCount = Math.max(1, Math.min(12, value));
  state.setsCompleted = Math.min(state.setsCompleted, state.setCount);
  renderSets();
  saveState();
  vibrate(8);
}

document.querySelector('#sets-toggle').addEventListener('click', () => {
  if (resettingSets) finishSetsReset();
  state.setsEnabled = !state.setsEnabled;
  renderSets();
  saveState();
  vibrate(8);
});
document.querySelector('#fewer-sets').addEventListener('click', () => changeSetCount(state.setCount - 1));
document.querySelector('#more-sets').addEventListener('click', () => changeSetCount(state.setCount + 1));
setCountInput.addEventListener('change', () => changeSetCount(Number(setCountInput.value)));
setCountInput.addEventListener('input', () => {
  const value = Number(setCountInput.value);
  if (Number.isInteger(value) && value >= 1 && value <= 12) changeSetCount(value);
});

function applyLanguage() {
  const strings = copy();
  root.lang = state.language;
  document.title = strings.documentTitle;
  document.querySelector('meta[name="description"]').content = strings.description;
  document.querySelectorAll('[data-i18n]').forEach((element) => {
    element.textContent = strings[element.dataset.i18n];
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((element) => {
    const label = strings[element.dataset.i18nAria];
    const value = element === currentDigit || element === targetDigit ? element.dataset.value : null;
    element.setAttribute('aria-label', value && value !== '–' ? `${label}: ${value}` : label);
  });
  document.querySelectorAll('[data-language-option]').forEach((button) => {
    const selected = button.dataset.languageOption === state.language;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  announcement.textContent = '';
  renderPreset();
  syncNativeRest();
  refreshNativeNotificationStatus();
}

for (let minute = 1; minute <= 9; minute += 1) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.preset = String(minute);
  button.textContent = String(minute);
  button.addEventListener('click', () => {
    state.preset = minute;
    renderPreset();
    saveState();
    vibrate(8);
  });
  document.querySelector('#preset-options').append(button);
}

for (const [key, color] of Object.entries(accents)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.accentOption = key;
  button.setAttribute('aria-label', color.name);
  button.innerHTML = `<span class="swatch" style="--swatch:${color.dark}"></span><span>${color.name}</span>`;
  button.addEventListener('click', () => {
    state.accent = key;
    applyAppearance();
    saveState();
    vibrate(8);
  });
  document.querySelector('#accent-options').append(button);
}

document.querySelectorAll('[data-theme-option]').forEach((button) => {
  button.addEventListener('click', () => {
    state.theme = button.dataset.themeOption;
    applyAppearance();
    saveState();
    vibrate(8);
  });
});

document.querySelectorAll('[data-language-option]').forEach((button) => {
  button.addEventListener('click', () => {
    state.language = button.dataset.languageOption;
    applyLanguage();
    saveState();
    vibrate(8);
  });
});

setTargetButton.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  if (autoResettingSets) finishSetsReset();
  if (resettingSets) return;
  suppressClick = false;
  heldPointer = event.pointerId;
  holdOrigin = { x: event.clientX, y: event.clientY };
  if (state.setsEnabled) holdTimer = setTimeout(resetSets, HOLD_DELAY);
});
setTargetButton.addEventListener('pointermove', (event) => {
  if (heldPointer !== event.pointerId) return;
  if (Math.hypot(event.clientX - holdOrigin.x, event.clientY - holdOrigin.y) > 14) {
    clearTimeout(holdTimer);
    suppressClick = true;
  }
});
function cancelHold() { clearTimeout(holdTimer); heldPointer = null; heldKey = null; }
window.addEventListener('pointerup', cancelHold);
window.addEventListener('pointercancel', () => { cancelHold(); suppressClick = true; });
window.addEventListener('blur', cancelHold);
setTargetButton.addEventListener('contextmenu', (event) => event.preventDefault());
setTargetButton.addEventListener('keydown', (event) => {
  if (![' ', 'Enter'].includes(event.key)) return;
  event.preventDefault();
  if (event.repeat) return;
  if (autoResettingSets) finishSetsReset();
  if (resettingSets) return;
  heldKey = event.key;
  suppressClick = false;
  if (state.setsEnabled) holdTimer = setTimeout(resetSets, HOLD_DELAY);
});
setTargetButton.addEventListener('keyup', (event) => {
  if (event.key !== heldKey) return;
  event.preventDefault();
  cancelHold();
  setTargetButton.click();
});
setTargetButton.addEventListener('click', () => {
  if (autoResettingSets) finishSetsReset();
  if (suppressClick || resettingSets) { suppressClick = false; return; }
  const finalSet = isFinalSet();
  if (!finalSet) {
    clearTimeout(emphasisTimer);
    currentReadout.classList.remove('is-resonating');
    targetReadout.classList.remove('is-resonating');
    state.target = targetFromTime(new Date(), state.preset);
    state.restStopped = false;
    // Let the last marker finish filling before changing the label. The next
    // tap still finishes sets immediately, even while this label is pending.
    if (state.setsEnabled && state.setsCompleted === state.setCount - 2) {
      finishLabelAt = Date.now() + FINISH_LABEL_DELAY;
    }
  } else {
    state.restStopped = true;
  }
  if (state.setsEnabled) {
    const fillingIndex = state.setsCompleted < state.setCount ? state.setsCompleted : -1;
    state.setsCompleted = Math.min(state.setCount, state.setsCompleted + 1);
    const complete = state.setsCompleted === state.setCount;
    renderSets(complete ? -1 : fillingIndex);
    // The final tap starts draining all markers immediately, without a hold.
    if (complete) resetSets(false);
  }
  renderTarget();
  saveState();
  if (!finalSet) {
    syncNativeRest(true);
    vibrate(12);
  }
  setTargetButton.classList.remove('is-pressed');
  void setTargetButton.offsetWidth;
  setTargetButton.classList.add('is-pressed');
  setTimeout(() => setTargetButton.classList.remove('is-pressed'), 220);
  announcement.textContent = finalSet ? copy().setsFinished : copy().targetSet(state.target.digit);
  updateClock();
});

document.querySelector('#open-settings').addEventListener('click', () => {
  refreshNativeNotificationStatus();
  settingsDialog.showModal();
});
document.querySelector('#close-settings').addEventListener('click', () => settingsDialog.close());
settingsDialog.addEventListener('click', (event) => {
  if (event.target === settingsDialog) settingsDialog.close();
});
settingsDialog.addEventListener('close', () => document.querySelector('#open-settings').focus());
document.addEventListener('visibilitychange', () => {
  cancelHold();
  if (!document.hidden) updateClock();
  else clearTimeout(colorProgressTimer);
});
window.addEventListener('focus', () => { updateClock(); refreshNativeNotificationStatus(); });
window.addEventListener('pageshow', updateClock);

applyAppearance();
applyLanguage();
renderSets();
renderTarget();
updateClock();
syncNativeRest();
requestAnimationFrame(() => requestAnimationFrame(() => {
  root.dataset.appearanceReady = 'true';
}));

if (!window.AndroidClock && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
