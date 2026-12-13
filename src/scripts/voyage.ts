/**
 * The voyage: sailing along the route, camera, panning, timeline strip, scroll panel,
 * per-island URLs and the Back button. Plain TypeScript, no framework.
 */

type Pt = { x: number; y: number };
interface IslandData {
  id: string;
  href: string;
  title: string;
  dock: Pt;
  x: number;
  y: number;
}
interface VoyageData {
  home: Pt;
  width: number;
  height: number;
  homeHref: string;
  homeTitle: string;
  active: string | null;
  islands: IslandData[];
  featured: string[];
}
interface HistoryState {
  voyage: true;
  island: string | null;
}

const MAX_SAIL_MS = 1500;
const VISITED_KEY = 'gio-voyage-visited';

export function startVoyage() {
  const data: VoyageData = JSON.parse(document.getElementById('voyage-data')!.textContent!);
  const $ = <T extends Element>(sel: string) => document.querySelector(sel) as T;

  const viewport = $<HTMLElement>('#viewport');
  const world = $<HTMLElement>('#world');
  const ship = $<SVGGElement>('#ship');
  const shipBody = $<SVGGElement>('.ship__body');
  const scroll = $<HTMLElement>('#scroll');
  const timeline = $<HTMLElement>('#timeline');
  const timelineView = $<HTMLElement>('#timeline-view');
  const timelineShip = $<HTMLImageElement>('#timeline-ship');
  const sailedPath = $<SVGPathElement>('#route-sailed');
  const banner = document.getElementById('banner');
  const segments = Array.from(document.querySelectorAll<SVGPathElement>('.route path'));
  const islandLinks = Array.from(document.querySelectorAll<SVGAElement>('.island'));

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const isPhone = matchMedia('(max-width: 720px)');

  /* ---------- route geometry ---------- */
  // Stop 0 is home port; stop k (k ≥ 1) is island k-1.
  const segLen = segments.map((s) => s.getTotalLength());
  const stopAt: number[] = [0];
  segLen.forEach((l, i) => stopAt.push(stopAt[i] + l));
  const totalLen = stopAt[stopAt.length - 1];
  const stopOf = (id: string | null) => (id ? data.islands.findIndex((i) => i.id === id) + 1 : 0);

  // Sample the whole route once (every STEP units): sailing and the red trail
  // then read from this table instead of measuring SVG paths every frame.
  const STEP = 6;
  const samples: Pt[] = [];
  for (let L = 0, i = 0; L <= totalLen + STEP; L += STEP) {
    const len = Math.min(L, totalLen);
    while (i < segments.length - 1 && len > stopAt[i + 1]) i++;
    const p = segments.length ? segments[i].getPointAtLength(len - stopAt[i]) : data.home;
    samples.push({ x: p.x, y: p.y });
    if (len >= totalLen) break;
  }

  function pointAt(len: number): Pt {
    const t = Math.max(0, Math.min(totalLen, len)) / STEP;
    const i = Math.min(samples.length - 1, Math.floor(t));
    const a = samples[i], b = samples[Math.min(samples.length - 1, i + 1)], k = t - i;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  }

  /** The stretch already sailed is redrawn in red, up to the farthest point reached. */
  let sailedMax = 0;
  function updateSailed(len: number) {
    if (len <= sailedMax + 0.5) return;
    sailedMax = len;
    const n = Math.floor(len / STEP);
    let d = '';
    for (let i = 0; i <= n && i < samples.length; i++) d += (i ? 'L' : 'M') + samples[i].x.toFixed(1) + ' ' + samples[i].y.toFixed(1);
    const end = pointAt(len);
    sailedPath.setAttribute('d', d + `L${end.x.toFixed(1)} ${end.y.toFixed(1)}`);
  }

  /* ---------- state ---------- */
  let shipLen = stopAt[stopOf(data.active)] ?? 0;
  let shipPos = pointAt(shipLen);
  let openId: string | null = data.active;
  let scale = 1;
  const cam = { x: shipPos.x, y: data.height / 2 };
  let follow = true; // camera tracks the ship until the visitor pans
  let sailToken = 0;

  /* ---------- camera ---------- */
  function sheetHeight() {
    return openId && isPhone.matches ? scroll.getBoundingClientRect().height : 0;
  }
  function panelWidth() {
    return openId && !isPhone.matches ? scroll.getBoundingClientRect().width + 28 : 0;
  }
  function focus() {
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    const sh = sheetHeight();
    // With the bottom sheet open, aim at the gap between the top controls and the sheet.
    const top = sh ? 76 : 0;
    return { fx: (vw - panelWidth()) / 2, fy: top + (vh - sh - top) / 2, vw, vh };
  }
  function clampCam() {
    const { fx, vw } = focus();
    const minX = fx / scale;
    const maxX = data.width - (vw - fx) / scale;
    cam.x = minX > maxX ? data.width / 2 : Math.max(minX, Math.min(maxX, cam.x));
    // Vertically the chart fits the screen, except on phones with the bottom
    // sheet open: then the camera lifts so the ship stays above the sheet.
    if (!sheetHeight()) cam.y = data.height / 2;
    else {
      const { fy } = focus();
      cam.y = Math.max(fy / scale, Math.min(data.height - fy / scale, cam.y));
    }
  }
  function render() {
    clampCam();
    const { fx, fy } = focus();
    const tx = fx - cam.x * scale;
    const ty = fy - cam.y * scale;
    world.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
    // the visible stretch, bracketed on the timeline strip
    const vw = viewport.clientWidth / scale;
    const left = Math.max(0, -tx / scale);
    timelineView.style.left = `${(left / data.width) * 100}%`;
    timelineView.style.width = `${(Math.min(vw, data.width - left) / data.width) * 100}%`;
  }
  function resize() {
    scale = Math.max(0.5, Math.min(1.15, viewport.clientHeight / data.height));
    if (follow) {
      cam.x = shipPos.x;
      cam.y = shipPos.y;
    }
    render();
  }
  function placeShip(p: Pt, heading?: number) {
    shipPos = p;
    ship.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
    if (heading !== undefined && Math.abs(heading) > 0.01) {
      shipBody.classList.toggle('is-west', heading < 0);
      timelineShip.classList.toggle('is-west', heading < 0);
    }
    timelineShip.style.left = `${(p.x / data.width) * 100}%`;
    updateSailed(shipLen);
    if (follow) {
      cam.x = p.x;
      cam.y = p.y;
    }
  }

  /* ---------- sailing ---------- */
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function sail(toStop: number): Promise<void> {
    const token = ++sailToken;
    const from = shipLen;
    const to = stopAt[toStop];
    const dist = Math.abs(to - from);
    follow = true;
    if (reducedMotion.matches || dist < 1) {
      shipLen = to;
      placeShip(pointAt(to), to - from);
      render();
      return Promise.resolve();
    }
    // Short hops are quick; long voyages are capped at ~1.5 s.
    const duration = Math.min(MAX_SAIL_MS, 450 + dist * 0.45);
    const start = performance.now();
    return new Promise((resolve) => {
      const step = (now: number) => {
        if (token !== sailToken) return resolve();
        const t = Math.min(1, (now - start) / duration);
        shipLen = from + (to - from) * ease(t);
        const p = pointAt(shipLen);
        const ahead = pointAt(shipLen + Math.sign(to - from) * 6);
        placeShip(p, ahead.x - p.x);
        render();
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  /* ---------- scroll panel ---------- */
  function setCurrent(id: string | null) {
    islandLinks.forEach((a) => a.classList.toggle('is-current', a.dataset.sail === id));
    document.querySelectorAll<HTMLAnchorElement>('.legend a[data-sail]').forEach((a) => {
      if (a.dataset.sail === id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
      a.classList.toggle('is-current', a.dataset.sail === id);
    });
  }

  function openScroll(id: string, animate: boolean) {
    openId = id;
    let target: HTMLElement | null = null;
    scroll.querySelectorAll<HTMLElement>('[data-panel]').forEach((el) => {
      const match = el.dataset.panel === id;
      el.hidden = !match;
      if (match) target = el;
    });
    const wasOpen = scroll.classList.contains('is-open');
    scroll.classList.add('is-open');
    document.body.classList.add('scroll-open');
    scroll.classList.remove('unroll');
    if (animate && !wasOpen && !reducedMotion.matches) {
      void scroll.offsetWidth; // restart the animation
      scroll.classList.add('unroll');
    }
    scroll.querySelector('.scroll__sheet')!.scrollTop = 0;
    setCurrent(id);
    markVisited(id);
    follow = true;
    cam.x = shipPos.x;
    cam.y = shipPos.y;
    render();
    const heading = (target as HTMLElement | null)?.querySelector<HTMLElement>('h2');
    if (heading && animate) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }

  function closeScroll() {
    if (!openId) return;
    const closedId = openId;
    openId = null;
    scroll.classList.remove('is-open', 'unroll');
    document.body.classList.remove('scroll-open');
    setCurrent(null);
    render();
    // Return keyboard focus to the island we were at.
    const link = islandLinks.find((a) => a.dataset.sail === closedId);
    link?.focus({ preventScroll: true });
  }

  /* ---------- navigation + history ---------- */
  const islandById = new Map(data.islands.map((i) => [i.id, i]));

  async function goTo(id: string | null, opts: { push: boolean }) {
    hideBanner();
    if (opts.push) {
      const href = id ? islandById.get(id)!.href : data.homeHref;
      history.pushState({ voyage: true, island: id } satisfies HistoryState, '', href);
    }
    document.title = id ? islandById.get(id)!.title : data.homeTitle;
    if (!id) {
      closeScroll();
      return;
    }
    const targetStop = stopOf(id);
    const docked = Math.abs(stopAt[targetStop] - shipLen) < 1;
    if (openId && openId !== id) closeScroll();
    if (!docked) await sail(targetStop);
    // A newer trip may have started while we were sailing.
    if (Math.abs(stopAt[targetStop] - shipLen) < 1) openScroll(id, true);
  }

  history.replaceState({ voyage: true, island: data.active } satisfies HistoryState, '');

  addEventListener('popstate', (e) => {
    const st = e.state as HistoryState | null;
    if (!st?.voyage) return;
    goTo(st.island, { push: false });
  });

  // Any link with data-sail (islands on the chart, legend entries) sails instead of reloading.
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const el = (e.target as Element).closest<HTMLElement | SVGElement>('[data-sail], [data-close], [data-home], [data-treasure]');
    if (!el) return;
    if (dragMoved) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    if (el.hasAttribute('data-close')) {
      goTo(null, { push: true });
      return;
    }
    if (el.hasAttribute('data-home')) {
      if (openId) goTo(null, { push: true });
      sail(0);
      return;
    }
    if (el.hasAttribute('data-treasure')) {
      const list = data.featured;
      const i = list.indexOf(openId ?? '');
      const next = list[(i + 1) % list.length];
      if (next !== openId) goTo(next, { push: true });
      return;
    }
    const id = el.getAttribute('data-sail')!;
    if (id === openId) return;
    if (el.closest('.legend') && isPhone.matches) $<HTMLDetailsElement>('.legend__box').open = false;
    goTo(id, { push: true });
  });

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openId) goTo(null, { push: true });
  });

  // Tabbing to an island that's off-screen pans the camera to it.
  islandLinks.forEach((a) =>
    a.addEventListener('focus', () => {
      const isl = islandById.get(a.dataset.sail!);
      if (!isl) return;
      const r = a.getBoundingClientRect();
      const { vw } = focus();
      if (r.left < 0 || r.right > vw - panelWidth()) {
        follow = false;
        cam.x = isl.x;
        render();
      }
    }),
  );

  /* ---------- drag / swipe / wheel ---------- */
  let dragStart: { x: number; y: number; camX: number; camY: number; id: number } | null = null;
  let dragMoved = false;

  viewport.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragStart = { x: e.clientX, y: e.clientY, camX: cam.x, camY: cam.y, id: e.pointerId };
    dragMoved = false;
  });
  viewport.addEventListener('pointermove', (e) => {
    if (!dragStart || e.pointerId !== dragStart.id) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    if (!dragMoved && Math.hypot(dx, dy) < 6) return;
    if (!dragMoved) {
      dragMoved = true;
      follow = false;
      viewport.setPointerCapture(e.pointerId);
      viewport.classList.add('is-dragging');
    }
    cam.x = dragStart.camX - dx / scale;
    cam.y = dragStart.camY - dy / scale;
    render();
  });
  const endDrag = (e: PointerEvent) => {
    if (!dragStart || e.pointerId !== dragStart.id) return;
    dragStart = null;
    viewport.classList.remove('is-dragging');
    // Let the click that follows a drag be swallowed, then reset.
    setTimeout(() => (dragMoved = false), 0);
  };
  viewport.addEventListener('pointerup', endDrag);
  viewport.addEventListener('pointercancel', endDrag);

  viewport.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey) return; // pinch-zoom gesture: leave it alone
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? viewport.clientWidth : 1;
      const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * unit;
      follow = false;
      cam.x += d / scale;
      render();
    },
    { passive: false },
  );

  // Arrow keys pan when the chart itself has focus.
  viewport.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step || e.target !== viewport) return;
    e.preventDefault();
    follow = false;
    cam.x += (step * 200) / scale;
    render();
  });

  /* ---------- timeline strip (bottom border) ---------- */
  let miniDragging = false;
  const miniJump = (e: PointerEvent) => {
    const r = timeline.getBoundingClientRect();
    follow = false;
    cam.x = ((e.clientX - r.left) / r.width) * data.width;
    render();
  };
  timeline.addEventListener('pointerdown', (e) => {
    miniDragging = true;
    timeline.setPointerCapture(e.pointerId);
    miniJump(e);
  });
  timeline.addEventListener('pointermove', (e) => miniDragging && miniJump(e));
  timeline.addEventListener('pointerup', () => (miniDragging = false));
  timeline.addEventListener('pointercancel', () => (miniDragging = false));

  /* ---------- visited ✗ marks ---------- */
  function readVisited(): string[] {
    try {
      return JSON.parse(localStorage.getItem(VISITED_KEY) || '[]');
    } catch {
      return [];
    }
  }
  function markVisited(id: string) {
    const v = new Set(readVisited());
    v.add(id);
    try {
      localStorage.setItem(VISITED_KEY, JSON.stringify([...v]));
    } catch {
      /* private mode or storage full: marks just won't persist */
    }
    paintVisited(v);
  }
  function paintVisited(v: Set<string>) {
    islandLinks.forEach((a) => a.classList.toggle('is-visited', v.has(a.dataset.sail!)));
  }
  paintVisited(new Set(readVisited()));

  /* ---------- banner ---------- */
  function hideBanner() {
    if (banner) banner.hidden = true;
  }
  banner?.querySelector('button')?.addEventListener('click', hideBanner);

  /* ---------- start ---------- */
  updateSailed(shipLen);
  timelineShip.style.left = `${(shipPos.x / data.width) * 100}%`;
  if (isPhone.matches) $<HTMLDetailsElement>('.legend__box').open = false;
  if (data.active) {
    // Direct link: docked, scroll already open (no sail animation).
    openScroll(data.active, false);
  }
  addEventListener('resize', resize);
  isPhone.addEventListener('change', resize);
  resize();
  if (!reducedMotion.matches && !sessionStorageFlag('intro-seen')) viewport.classList.add('intro');
}

function sessionStorageFlag(key: string) {
  try {
    const seen = sessionStorage.getItem(key) === '1';
    sessionStorage.setItem(key, '1');
    return seen;
  } catch {
    return false;
  }
}
