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

  function showCelebration(year) {
    animation ??= createNewYearCelebration(canvas);
    animationYear = year;
    dialog.setAttribute('aria-label', `${year}年の年越しアニメーション`);
    if (!dialog.open) dialog.showModal();
    animation.play(year);
  }

  async function shareCelebration(year, area) {
    const link = new URL(canonical);
    link.searchParams.set('celebrate', year);
    const status = area.querySelector('.share-status');
    const fallback = area.querySelector('.share-feedback');
    status.textContent = '';
    fallback.hidden = true;

    if (navigator.share) {
      try {
        await navigator.share({title: `Happy New Year !! ${year}`, url: link.href});
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(link.href);
      status.textContent = 'アニメが開くリンクをコピーしました。';
    } catch {
      const input = fallback.querySelector('input');
      input.value = link.href;
      fallback.hidden = false;
      input.select();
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
      showCelebration(year);
    }
    timeout = setTimeout(update, second - (now % second));
  }

  document.getElementById('open-celebration').addEventListener('click', () => showCelebration(displayedYear));
  document.getElementById('replay-celebration').addEventListener('click', () => showCelebration(animationYear));
  document.getElementById('share-celebration').addEventListener('click', () => shareCelebration(displayedYear, celebrationLinks.closest('section')));
  document.getElementById('share-dialog-celebration').addEventListener('click', () => shareCelebration(animationYear, dialog));
  dialog.addEventListener('close', () => animation?.stop());

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) update();
  });
  window.addEventListener('pageshow', update);
  update();
  if (sharedYear) showCelebration(sharedYear);
})();
