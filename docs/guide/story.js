'use strict';
/* Classic script, so the unpacked site works over file: as well as HTTPS. */
(function () {
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  function segment(n, marks) {
    let i = 0;
    while (i < marks.length - 2 && n >= marks[i + 1]) i++;
    return i;
  }
  // Fragment landing positions are rounded by the layout engine. Normalize only
  // within one CSS pixel of a chapter edge (typically under one video frame).
  function alignAnchor(y, positions) {
    for (const p of positions) if (Math.abs(y-p) <= 1) return p;
    return y;
  }
  function interpolate(y, positions, times) {
    const i = segment(y, positions);
    const ratio = clamp((y - positions[i]) / Math.max(1, positions[i + 1] - positions[i]), 0, 1);
    return times[i] + ratio * (times[i + 1] - times[i]);
  }
  /* No hard-coded keyframe snapping. The last video sample is before duration. */
  const seekTarget = (t, duration) => clamp(t, 0, Math.max(0, duration - 1 / 120));
  const formatTime = s => '00:' + String(Math.floor(Math.max(0, s))).padStart(2, '0');
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {interpolate, segment, seekTarget, formatTime, alignAnchor};
  }
  if (typeof document === 'undefined') return;
  const film = document.getElementById('film'), toggle = document.getElementById('sync');
  const stage = document.getElementById('stage'), story = document.getElementById('story');
  const scrub = document.getElementById('scrub'), elapsed = document.getElementById('elapsed');
  const mediaError = document.getElementById('media-err');
  const cards = [...document.querySelectorAll('.step')], links = [...scrub.querySelectorAll('a')];
  if (!film || cards.length !== 8 || links.length !== cards.length) return;
  const times = cards.map(el => Number(el.dataset.start)).concat(Number(cards[cards.length - 1].dataset.end));
  const duration = times[times.length - 1];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let sync = !reduce.matches, positions = [], dirty = true, raf = 0, desired = 0, reading = -1;
  let pendingManual = null;
  const ja = document.documentElement.lang === 'ja';
  const modeState = document.createElement('span');
  modeState.className = 'mode-state'; modeState.setAttribute('aria-hidden', 'true');
  toggle.appendChild(modeState);
  // Keep the frame's native controls unless we can drive it ourselves.
  function applyMode() {
    toggle.setAttribute('aria-checked', String(sync));
    modeState.textContent = sync ? (ja ? 'オン' : 'On') : (ja ? 'オフ' : 'Off');
    film.controls = !sync;
    if (sync) { pendingManual = null; film.pause(); }
    request(true);
  }
  function measure() {
    const y = window.scrollY;
    const narrow = getComputedStyle(story).display !== 'grid';
    const pinned = getComputedStyle(stage).position === 'sticky';
    const stageH = stage.getBoundingClientRect().height;
    const top = pinned ? parseFloat(getComputedStyle(stage).top) || 0 : 0;
    const line = narrow && pinned ? stageH + top + 9 : Math.round(window.innerHeight * .26);
    document.documentElement.style.setProperty('--reading-line', line + 'px');
    const marks = cards.map(c => c.getBoundingClientRect().top + y - line);
    const last = cards[cards.length - 1];
    const storyBottom = story.getBoundingClientRect().bottom + y;
    const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const naturalEnd = last.getBoundingClientRect().bottom + y - line;
    const pinnedEnd = pinned ? storyBottom - stageH - top : naturalEnd;
    // Show the closing frame before the player leaves view whenever possible.
    // Bound all anchors in extreme window heights so the last frame is reachable.
    let end = Math.min(Math.max(marks[marks.length - 1] + 40, Math.min(naturalEnd, pinnedEnd)), maxY);
    for (let i = marks.length - 1; i >= 0; i--)
      marks[i] = Math.min(marks[i], end - (marks.length - i));
    positions = marks.concat(end);
    dirty = false;
  }
  function drawRead(i) {
    if (i === reading) return;
    if (cards[reading]) cards[reading].classList.remove('is-current');
    cards[i].classList.add('is-current'); reading = i;
  }
  function drawTime(t) {
    t = clamp(t || 0, 0, duration);
    elapsed.textContent = formatTime(t);
    const i = segment(t, times);
    links.forEach((a, n) => {
      a.classList.toggle('is-past', n < i);
      if (i === n) {
        a.setAttribute('aria-current', 'step');
        a.style.setProperty('--fill', (100 * clamp((t-times[i])/(times[i+1]-times[i]),0,1)).toFixed(2)+'%');
      } else {
        a.removeAttribute('aria-current');
      }
    });
  }
  function seekGoal() {
    if ((!sync && pendingManual === null) || film.readyState < 1 || !Number.isFinite(film.duration) || film.seeking) return;
    const goal = sync ? desired : pendingManual;
    const target = seekTarget(goal, film.duration);
    // Don't leave the previous chapter's last frame onscreen after an anchor jump.
    const threshold = times.includes(goal) && goal < duration ? 0.00001 : 1/32;
    try {
      if (Math.abs(film.currentTime - target) >= threshold) film.currentTime = target;
      if (!sync) pendingManual = null;
    } catch (_) {
      // Some browsers defer seeking until data is available. The next media or
      // scroll event retries the current goal (never queued historical seeks).
    }
  }
  function render() {
    raf = 0;
    if (dirty || !positions.length) measure();
    const y = alignAnchor(window.scrollY, positions);
    desired = interpolate(y, positions, times);
    drawRead(segment(y, positions));
    if (sync) { seekGoal(); drawTime(desired); }
    else { seekGoal(); drawTime(film.currentTime); }
  }
  function request(layout) {
    if (layout === true) dirty = true;
    if (!raf) raf = requestAnimationFrame(render);
  }
  function mediaReady() { request(false); }
  function failed() {
    sync = false; pendingManual = null; applyMode(); toggle.disabled = true;
    mediaError.hidden = false;
  }
  toggle.addEventListener('click', () => { sync = !sync; applyMode(); });
  // Native anchor scrolling is intentional; use the same destination in both modes.
  document.querySelectorAll('a[href^="#ch-"]').forEach(a => {
    a.addEventListener('click', ev => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey || ev.button !== 0) return;
      const idx = Number(a.getAttribute('href').slice(4)) - 1;
      if (!sync && cards[idx]) { pendingManual = times[idx]; seekGoal(); }
    });
  });
  const preferenceChanged = () => {
    if (reduce.matches && sync) { sync = false; applyMode(); }
  };
  if (reduce.addEventListener) reduce.addEventListener('change', preferenceChanged);
  else if (reduce.addListener) reduce.addListener(preferenceChanged);
  window.addEventListener('scroll', () => request(false), {passive:true});
  window.addEventListener('resize', () => request(true), {passive:true});
  window.addEventListener('orientationchange', () => request(true), {passive:true});
  window.addEventListener('pageshow', () => request(true));
  document.querySelector('.contents').addEventListener('toggle', () => request(true));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => request(true));
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => request(true)); ro.observe(stage); ro.observe(story);
  }
  ['loadedmetadata','loadeddata','canplay','seeked','ended'].forEach(type => film.addEventListener(type, mediaReady));
  film.addEventListener('timeupdate', () => { if (!sync) drawTime(film.currentTime); });
  film.addEventListener('play', () => { if (sync) { sync = false; applyMode(); } });
  film.addEventListener('error', failed);
  [toggle, scrub, document.getElementById('clock'),document.getElementById('mode-note')].forEach(el => { el.hidden = false; });
  applyMode();
  if (film.error) failed();
})();
