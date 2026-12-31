(() => {
  const second = 1000;
  const day = 86400 * second;
  const jstOffset = 9 * 3600 * second;
  const lang = ['en', 'es'].includes(document.documentElement.lang) ? document.documentElement.lang : 'ja';
  const T = {
    ja: {
      until: (y, mode) => mode === 'jst' ? ['日本時間 ', `${y}年1月1日 午前0時`, ' まで'] : ['この端末の時刻で ', `${y}年1月1日 午前0時`, ' まで'],
      untilInJapan: (y) => ['日本時間 ', `${y}年1月1日 午前0時`, ' まで'],
      range: (dec) => dec ? 'リングは12月1日から年越しまでの残りの割合を表示' : 'リングは1月1日から年越しまでの残りの割合を表示',
      greeting: (y) => `Happy New Year !! ${y}`,
      dialog: (y) => `${y}年の年越しアニメーション`,
      copied: 'アニメが開くリンクをコピーしました。',
      tzToJst: '日本時間で見る',
      tzToLocal: 'この端末の時刻で見る',
      focusOn: '集中モード', focusOff: '集中モードを解除',
      focusOnTitle: '残り時間を大きく表示（F）', focusOffTitle: '集中モードを解除（Esc）',
      canvasLabel: '年越しカウントダウン',
      canvasAria: (y) => `Happy New Year !! ${y}年の年越しを祝うアニメーション`
    },
    en: {
      until: (y) => ['Until ', `midnight, January 1, ${y}`, ' (your local time)'],
      range: (dec) => dec ? 'The ring shows how much of December is left' : 'The ring shows how much of the year is left',
      greeting: (y) => `Happy New Year !! ${y}`,
      dialog: (y) => `New Year ${y} celebration animation`,
      copied: 'Link to the animation copied.',
      focusOn: 'Focus mode', focusOff: 'Exit focus mode',
      focusOnTitle: 'Show the countdown full screen (F)', focusOffTitle: 'Exit focus mode (Esc)',
      canvasLabel: 'New Year Countdown',
      canvasAria: (y) => `Happy New Year ${y} celebration animation`
    },
    es: {
      until: (y) => ['Hasta la ', `medianoche del 1 de enero de ${y}`, ' (hora local)'],
      range: (dec) => dec ? 'El anillo muestra cuánto queda de diciembre' : 'El anillo muestra cuánto queda del año',
      greeting: (y) => `¡Feliz Año Nuevo ${y}!`,
      dialog: (y) => `Animación de Año Nuevo ${y}`,
      copied: 'Enlace a la animación copiado.',
      focusOn: 'Modo concentración', focusOff: 'Salir del modo concentración',
      focusOnTitle: 'Ver la cuenta regresiva en pantalla completa (F)', focusOffTitle: 'Salir (Esc)',
      canvasLabel: 'Cuenta regresiva de Año Nuevo',
      canvasAria: (y) => `Animación de celebración de Año Nuevo ${y}`
    }
  }[lang];
  window.__nyText = T;

  const dial = document.getElementById('new-year-dial');
  const targetLine = document.getElementById('new-year-target-line');
  const range = document.getElementById('new-year-range');
  const days = document.getElementById('days');
  const hours = document.getElementById('hours');
  const minutes = document.getElementById('minutes');
  const seconds = document.getElementById('seconds');
  const celebrationLinks = document.getElementById('new-year-celebration-links');
  const together = document.getElementById('new-year-together');
  const greeting = document.getElementById('new-year-greeting');
  const dialog = document.getElementById('celebration-dialog');
  const canvas = document.getElementById('celebration-canvas');
  const tzBtn = document.getElementById('tz-btn');
  const shared = new URLSearchParams(location.search).get('celebrate');
  const sharedYear = /^\d{4}$/.test(shared) && Number(shared) >= 2027 ? Number(shared) : null;
  const canonical = document.querySelector('link[rel="canonical"]').href;
  // この端末がいま日本時間と同じ時差か（日本にいる人には切り替えを出さない）
  const deviceIsJst = new Date().getTimezoneOffset() === -540;
  let mode = 'local';
  try { if (lang === 'ja' && !deviceIsJst && localStorage.getItem('tt-ny-tz') === 'jst') mode = 'jst'; } catch {}
  let animation;
  let animationYear;
  let automaticallyPlayedYear;
  let pendingYear; // 画面を見ていない間に年が明けたら、戻ってきたときに再生する
  let shownKey;
  let displayedYear;
  let timeout;
  const track = (name, params) => { try { if (typeof gtag === 'function') gtag('event', name, params); } catch {} };

  // 年の区切り。local＝この端末の時刻、jst＝日本時間
  function frame(now) {
    if (mode === 'jst') {
      const year = new Date(now + jstOffset).getUTCFullYear();
      const at = (y, m) => Date.UTC(y, m, 1) - jstOffset;
      return {year, at};
    }
    const year = new Date(now).getFullYear();
    const at = (y, m) => new Date(y, m, 1).getTime();
    return {year, at};
  }

  function showCelebration(year, from) {
    track('ny_celebration_play', {from, year, lang, tz: mode});
    if (!animation) animation = createNewYearCelebration(canvas, {label: T.canvasLabel, aria: T.canvasAria});
    animationYear = year;
    dialog.setAttribute('aria-label', T.dialog(year));
    openDialog();
    animation.play(year);
  }

  // <dialog> に対応していない古いブラウザ・テレビでも開けるようにする
  function openDialog() {
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
      dialog.classList.add('no-modal');
    }
  }

  async function shareCelebration(year, area, from) {
    const link = new URL(canonical);
    link.searchParams.set('celebrate', year);
    const status = area.querySelector('.share-status');
    const fallback = area.querySelector('.share-feedback');
    status.textContent = '';
    fallback.hidden = true;

    if (navigator.share) {
      try {
        await navigator.share({title: T.greeting(year), url: link.href});
        track('ny_celebration_share', {how: 'share', from, year, lang});
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(link.href);
      status.textContent = T.copied;
      track('ny_celebration_share', {how: 'copy', from, year, lang});
    } catch {
      const input = fallback.querySelector('input');
      input.value = link.href;
      fallback.hidden = false;
      input.select();
      track('ny_celebration_share', {how: 'manual', from, year, lang});
    }
  }

  function paintTarget(year) {
    const words = lang === 'ja' && mode === 'local' && deviceIsJst ? T.untilInJapan(year + 1) : T.until(year + 1, mode);
    const time = document.createElement('time');
    time.textContent = words[1];
    if (mode === 'jst') time.dateTime = `${year + 1}-01-01T00:00:00+09:00`;
    else time.dateTime = `${year + 1}-01-01T00:00:00`;
    targetLine.textContent = words[0];
    targetLine.appendChild(time);
    targetLine.appendChild(document.createTextNode(words[2]));
  }

  function paintTz() {
    if (!tzBtn) return;
    tzBtn.hidden = lang !== 'ja' || deviceIsJst;
    tzBtn.textContent = mode === 'jst' ? T.tzToLocal : T.tzToJst;
    tzBtn.setAttribute('aria-pressed', mode === 'jst' ? 'true' : 'false');
  }

  function update() {
    clearTimeout(timeout);
    const now = Date.now();
    const {year, at} = frame(now);
    const startMonth = year === 2026 ? 11 : 0;
    const yearStart = at(year, 0);
    const start = at(year, startMonth);
    const end = at(year + 1, 0);
    const remaining = Math.max(0, Math.ceil((end - now) / second));
    const elapsedShare = (Math.max(0, now - start) / (end - start)) * 100;

    const key = year + mode;
    // このページを開いたまま年が明けた（別のタブを見ていた・画面が消えていた間も含む）
    const crossed = displayedYear !== undefined && shownKey === (year - 1) + mode;
    if (shownKey !== key) {
      paintTarget(year);
      range.textContent = T.range(startMonth === 11);
      greeting.textContent = T.greeting(year);
      displayedYear = year;
      shownKey = key;
    }

    days.textContent = Math.floor(remaining * second / day);
    hours.textContent = String(Math.floor(remaining / 3600) % 24).padStart(2, '0');
    minutes.textContent = String(Math.floor(remaining / 60) % 60).padStart(2, '0');
    seconds.textContent = String(remaining % 60).padStart(2, '0');
    dial.style.setProperty('--elapsed', `${elapsedShare}%`);
    const timeSinceNewYear = now - yearStart;
    celebrationLinks.hidden = year < 2027 || timeSinceNewYear >= 3 * day;
    if (together) together.hidden = !celebrationLinks.hidden;
    timeout = setTimeout(update, second - (now % second));
    if (celebrationLinks.hidden) {
      pendingYear = undefined;
    } else if (automaticallyPlayedYear !== year && (crossed || (!sharedYear && timeSinceNewYear < 30 * second))) {
      automaticallyPlayedYear = year;
      pendingYear = year;
    }
    if (pendingYear && !document.hidden) {
      const playYear = pendingYear;
      pendingYear = undefined;
      showCelebration(playYear, 'auto');
    }
  }

  if (tzBtn) {
    tzBtn.addEventListener('click', () => {
      mode = mode === 'jst' ? 'local' : 'jst';
      try { if (mode === 'jst') localStorage.setItem('tt-ny-tz', 'jst'); else localStorage.removeItem('tt-ny-tz'); } catch {}
      track('ny_tz', {mode});
      paintTz();
      update();
    });
  }
  document.getElementById('open-celebration').addEventListener('click', () => showCelebration(displayedYear, 'button'));
  document.getElementById('replay-celebration').addEventListener('click', () => showCelebration(animationYear, 'replay'));
  document.getElementById('share-celebration').addEventListener('click', () => shareCelebration(displayedYear, celebrationLinks.closest('section'), 'page'));
  document.getElementById('share-dialog-celebration').addEventListener('click', () => shareCelebration(animationYear, dialog, 'dialog'));
  dialog.addEventListener('close', () => { if (animation) animation.stop(); });
  dialog.querySelector('form').addEventListener('submit', (event) => {
    if (typeof dialog.showModal === 'function') return;
    event.preventDefault();
    dialog.removeAttribute('open');
    if (animation) animation.stop();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) update();
  });
  window.addEventListener('pageshow', update);
  paintTz();
  update();
  if (sharedYear) showCelebration(sharedYear, 'shared');
})();

/* 集中モード（残り時間だけを全画面で大きく表示。F で切り替え、Esc で解除） */
(() => {
  const btn = document.getElementById('focus-btn');
  if (!btn) return;
  const T = window.__nyText;
  const ICON_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/></svg>';
  let wakeLock = null;
  const isOn = () => document.body.classList.contains('focus-mode');

  async function keepAwake(on) {
    try {
      if (on && 'wakeLock' in navigator && !wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      } else if (!on && wakeLock) {
        await wakeLock.release();
        wakeLock = null;
      }
    } catch { wakeLock = null; }
  }

  function paint() {
    const on = isOn();
    btn.innerHTML = (on ? ICON_OFF : ICON_ON) + '<span></span>';
    btn.lastChild.textContent = on ? T.focusOff : T.focusOn;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.title = on ? T.focusOffTitle : T.focusOnTitle;
  }

  function setFocus(on) {
    document.body.classList.toggle('focus-mode', on);
    paint();
    keepAwake(on);
    try {
      if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else if (!on && document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch {}
    try { if (typeof gtag === 'function') gtag('event', 'ny_focus', {on: on ? 1 : 0}); } catch {}
  }

  paint();
  btn.addEventListener('click', () => setFocus(!isOn()));
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && isOn()) setFocus(false);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isOn()) keepAwake(true);
  });
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && isOn()) { e.preventDefault(); setFocus(false); return; }
    if ((e.key === 'f' || e.key === 'F') && !/INPUT|TEXTAREA/.test(e.target.tagName)
      && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      setFocus(!isOn());
    }
  });
})();
