(() => {
  const second = 1000;
  const day = 86_400 * second;
  const jstOffset = 9 * 3600 * second;
  const dial = document.getElementById('new-year-dial');
  const target = document.getElementById('new-year-target');
  const range = document.getElementById('new-year-range');
  const days = document.getElementById('days');
  const hours = document.getElementById('hours');
  const minutes = document.getElementById('minutes');
  const seconds = document.getElementById('seconds');
  const celebrationLinks = document.getElementById('new-year-celebration-links');
  const greeting = document.getElementById('new-year-greeting');
  const dialog = document.getElementById('celebration-dialog');
  const canvas = document.getElementById('celebration-canvas');
  const shared = new URLSearchParams(location.search).get('celebrate');
  const sharedYear = /^\d{4}$/.test(shared) && Number(shared) >= 2027 ? Number(shared) : null;
  const canonical = document.querySelector('link[rel="canonical"]').href;
  let animation;
  let animationYear;
  let automaticallyPlayedYear;
  let displayedYear;
  let timeout;
  const track = (name, params) => { try { if (typeof gtag === 'function') gtag('event', name, params); } catch {} };

  function showCelebration(year, from) {
    track('ny_celebration_play', {from, year});
    animation ??= createNewYearCelebration(canvas);
    animationYear = year;
    dialog.setAttribute('aria-label', `${year}年の年越しアニメーション`);
    if (!dialog.open) dialog.showModal();
    animation.play(year);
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
        await navigator.share({title: `Happy New Year !! ${year}`, url: link.href});
        track('ny_celebration_share', {how: 'share', from, year});
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(link.href);
      status.textContent = 'アニメが開くリンクをコピーしました。';
      track('ny_celebration_share', {how: 'copy', from, year});
    } catch {
      const input = fallback.querySelector('input');
      input.value = link.href;
      fallback.hidden = false;
      input.select();
      track('ny_celebration_share', {how: 'manual', from, year});
    }
  }

  function update() {
    clearTimeout(timeout);
    const now = Date.now();
    const year = new Date(now + jstOffset).getUTCFullYear();
    const startMonth = year === 2026 ? 11 : 0;
    const yearStart = Date.UTC(year, 0, 1) - jstOffset;
    const start = Date.UTC(year, startMonth, 1) - jstOffset;
    const end = Date.UTC(year + 1, 0, 1) - jstOffset;
    const remaining = Math.ceil((end - now) / second);
    const elapsedShare = (Math.max(0, now - start) / (end - start)) * 100;

    if (displayedYear !== year) {
      target.dateTime = `${year + 1}-01-01T00:00:00+09:00`;
      target.textContent = `${year + 1}年1月1日 午前0時`;
      range.textContent = startMonth === 11
        ? 'リングは12月1日から年越しまでの残りの割合を表示'
        : 'リングは1月1日から年越しまでの残りの割合を表示';
      greeting.textContent = `Happy New Year !! ${year}`;
      displayedYear = year;
    }

    days.textContent = Math.floor(remaining * second / day);
    hours.textContent = String(Math.floor(remaining / 3600) % 24).padStart(2, '0');
    minutes.textContent = String(Math.floor(remaining / 60) % 60).padStart(2, '0');
    seconds.textContent = String(remaining % 60).padStart(2, '0');
    dial.style.setProperty('--elapsed', `${elapsedShare}%`);
    const timeSinceNewYear = now - yearStart;
    celebrationLinks.hidden = year < 2027 || timeSinceNewYear >= 3 * day;
    if (!sharedYear && !celebrationLinks.hidden && timeSinceNewYear < 30 * second && automaticallyPlayedYear !== year) {
      automaticallyPlayedYear = year;
      showCelebration(year, 'auto');
    }
    timeout = setTimeout(update, second - (now % second));
  }

  document.getElementById('open-celebration').addEventListener('click', () => showCelebration(displayedYear, 'button'));
  document.getElementById('replay-celebration').addEventListener('click', () => showCelebration(animationYear, 'replay'));
  document.getElementById('share-celebration').addEventListener('click', () => shareCelebration(displayedYear, celebrationLinks.closest('section'), 'page'));
  document.getElementById('share-dialog-celebration').addEventListener('click', () => shareCelebration(animationYear, dialog, 'dialog'));
  dialog.addEventListener('close', () => animation?.stop());

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) update();
  });
  window.addEventListener('pageshow', update);
  update();
  if (sharedYear) showCelebration(sharedYear, 'shared');
})();

/* 集中モード（残り時間だけを全画面で大きく表示。F で切り替え、Esc で解除） */
(() => {
  const btn = document.getElementById('focus-btn');
  if (!btn) return;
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
    btn.innerHTML = (on ? ICON_OFF : ICON_ON) + '<span>' + (on ? '集中モードを解除' : '集中モード') + '</span>';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.title = on ? '集中モードを解除（Esc）' : '残り時間を大きく表示（F）';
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
