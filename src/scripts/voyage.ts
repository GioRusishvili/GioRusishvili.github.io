/**
 * The voyage: sailing along the route, camera, panning, timeline strip, scroll panel,
 * per-island URLs and the Back button. Plain TypeScript, no framework.
 *
 * The page carries two charts of the same voyage: "h" runs west → east, "v" runs
 * north → south for portrait phones. CSS shows one; this script drives that one and
 * carries the ship across (by position along the route) when the screen turns.
 */

type Pt = { x: number; y: number };
type Orient = 'h' | 'v';
interface ChartData {
  width: number;
  height: number;
  home: Pt;
  pos: [number, number][];
}
interface VoyageData {
  charts: Record<Orient, ChartData>;
  homeHref: string;
  homeTitle: string;
  active: string | null;
  islands: { id: string; href: string; title: string }[];
  featured: string[];
}
interface HistoryState {
  voyage: true;
  island: string | null;
}

const MAX_SAIL_MS = 1500;
const VISITED_KEY = 'gio-voyage-visited';
/** Keep in step with the media query in styles/map.css. */
const PORTRAIT = '(orientation: portrait) and (max-width: 900px)';
const STEP = 6; // route sample spacing, in map units

/** One chart's elements and route geometry. */
class Chart {
  readonly world: HTMLElement;
  readonly ship: SVGGElement;
  readonly shipBody: SVGGElement;
  readonly sailedPath: SVGPathElement;
  readonly timeline: HTMLElement;
  readonly timelineView: HTMLElement;
  readonly timelineShip: HTMLElement;
  readonly size: Pt;
  readonly length: number; // along the voyage
  stopAt: number[] = [0]; // stop 0 is home port; stop k (k ≥ 1) is island k-1
  totalLen = 0;
  samples: Pt[] = [];
  sailedMax = 0;
  private measured = false;

  constructor(
    readonly orient: Orient,
    readonly data: ChartData,
  ) {
    const q = <T extends Element>(root: Element, sel: string) => root.querySelector(sel) as T;
    this.world = document.querySelector(`.world[data-orient="${orient}"]`)!;
    this.timeline = document.querySelector(`.timeline[data-orient="${orient}"]`)!;
    this.ship = q(this.world, '.ship');
    this.shipBody = q(this.world, '.ship__body');
    this.sailedPath = q(this.world, '.route-sailed');
    this.timelineView = q(this.timeline, '.timeline__view');
    this.timelineShip = q(this.timeline, '.timeline__ship');
    this.size = { x: data.width, y: data.height };
    this.length = orient === 'h' ? data.width : data.height;
  }

  /** Coordinate along the voyage. */
  along(p: Pt) {
    return this.orient === 'h' ? p.x : p.y;
  }

  /** Measure the route once, the first time this chart is shown. */
  measure() {
    if (this.measured) return;
    this.measured = true;
    const segments = Array.from(this.world.querySelectorAll<SVGPathElement>('.route path'));
    const segLen = segments.map((s) => s.getTotalLength());
    segLen.forEach((l, i) => this.stopAt.push(this.stopAt[i] + l));
    this.totalLen = this.stopAt[this.stopAt.length - 1];
    // Sample the whole route once: sailing and the red trail then read from this
    // table instead of measuring SVG paths every frame.
    for (let L = 0, i = 0; L <= this.totalLen + STEP; L += STEP) {
      const len = Math.min(L, this.totalLen);
      while (i < segments.length - 1 && len > this.stopAt[i + 1]) i++;
      const p = segments.length ? segments[i].getPointAtLength(len - this.stopAt[i]) : this.data.home;
      this.samples.push({ x: p.x, y: p.y });
      if (len >= this.totalLen) break;
    }
  }

  pointAt(len: number): Pt {
    const t = Math.max(0, Math.min(this.totalLen, len)) / STEP;
    const i = Math.min(this.samples.length - 1, Math.floor(t));
    const a = this.samples[i], b = this.samples[Math.min(this.samples.length - 1, i + 1)], k = t - i;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  }

  /** Route length → stop number with a fraction (2.5 = halfway between stops 2 and 3). */
  toStops(len: number) {
    const s = this.stopAt;
    for (let k = 0; k < s.length - 1; k++) if (len < s[k + 1]) return k + (len - s[k]) / (s[k + 1] - s[k] || 1);
    return s.length - 1;
  }
  fromStops(stops: number) {
    const k = Math.min(this.stopAt.length - 1, Math.floor(stops));
    const next = this.stopAt[Math.min(this.stopAt.length - 1, k + 1)];
    return this.stopAt[k] + (next - this.stopAt[k]) * (stops - k);
  }

  /** The stretch already sailed is redrawn in red, up to the farthest point reached. */
  updateSailed(len: number, force = false) {
    if (!force && len <= this.sailedMax + 0.5) return;
    this.sailedMax = len;
    const n = Math.floor(len / STEP);
    let d = '';
    for (let i = 0; i <= n && i < this.samples.length; i++) d += (i ? 'L' : 'M') + this.samples[i].x.toFixed(1) + ' ' + this.samples[i].y.toFixed(1);
    const end = this.pointAt(len);
    this.sailedPath.setAttribute('d', d + `L${end.x.toFixed(1)} ${end.y.toFixed(1)}`);
  }
}

export function startVoyage() {
  const data: VoyageData = JSON.parse(document.getElementById('voyage-data')!.textContent!);
  const $ = <T extends Element>(sel: string) => document.querySelector(sel) as T;

  const viewport = $<HTMLElement>('#viewport');
  const scroll = $<HTMLElement>('#scroll');
  const banner = document.getElementById('banner');
  const islandLinks = Array.from(document.querySelectorAll<SVGAElement>('.island'));

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const isPhone = matchMedia('(max-width: 720px)');
  const isPortrait = matchMedia(PORTRAIT);

  const charts: Record<Orient, Chart> = { h: new Chart('h', data.charts.h), v: new Chart('v', data.charts.v) };
  let chart = charts[isPortrait.matches ? 'v' : 'h'];
  chart.measure();
  const stopOf = (id: string | null) => (id ? data.islands.findIndex((i) => i.id === id) + 1 : 0);

  /* ---------- state ---------- */
  let shipLen = chart.stopAt[stopOf(data.active)] ?? 0;
  let shipPos = chart.pointAt(shipLen);
  let openId: string | null = data.active;
  let scale = 1;
  const cam = { x: shipPos.x, y: shipPos.y };
  let follow = true; // camera tracks the ship until the visitor pans
  let sailToken = 0;
  let destStop: number | null = null; // where the ship is headed, while sailing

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
    return { fx: (vw - panelWidth()) / 2, fy: top + (vh - sh - top) / 2, vw, vh, sh };
  }
  /**
   * Keep the chart covering the screen region [a0, a1] on one axis, with `f` the
   * focus point there. A chart smaller than the region is centered in it.
   */
  function clampAxis(c: number, size: number, f: number, a0: number, a1: number) {
    if (size * scale <= a1 - a0) return size / 2 + (f - (a0 + a1) / 2) / scale;
    return Math.max((f - a0) / scale, Math.min(size - (a1 - f) / scale, c));
  }
  function clampCam() {
    const { fx, fy, vw, vh, sh } = focus();
    const { x: W, y: H } = chart.size;
    if (chart.orient === 'h') {
      cam.x = clampAxis(cam.x, W, fx, 0, vw);
      // Vertically the chart fits the screen, except on phones with the bottom
      // sheet open: then the camera lifts so the ship stays above the sheet.
      cam.y = sh ? Math.max(fy / scale, Math.min(H - fy / scale, cam.y)) : clampAxis(cam.y, H, fy, 0, vh);
    } else {
      cam.x = clampAxis(cam.x, W, fx, 0, vw - panelWidth());
      // The chart's south end scrolls clear of the timeline strip.
      const bottom = sh ? vh - sh : chart.timeline.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
      cam.y = clampAxis(cam.y, H, fy, 0, bottom);
    }
  }
  function render() {
    clampCam();
    const { fx, fy } = focus();
    const tx = fx - cam.x * scale;
    const ty = fy - cam.y * scale;
    chart.world.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
    // the visible stretch, bracketed on the timeline strip
    const h = chart.orient === 'h';
    const seen = (h ? viewport.clientWidth : viewport.clientHeight) / scale;
    const start = Math.max(0, -(h ? tx : ty) / scale);
    chart.timelineView.style.left = `${(start / chart.length) * 100}%`;
    chart.timelineView.style.width = `${(Math.min(seen, chart.length - start) / chart.length) * 100}%`;
  }
  function resize() {
    scale =
      chart.orient === 'h'
        ? Math.max(0.5, Math.min(1.15, viewport.clientHeight / chart.size.y))
        : Math.max(0.3, Math.min(1.2, viewport.clientWidth / chart.size.x));
    if (follow) {
      cam.x = shipPos.x;
      cam.y = shipPos.y;
    }
    render();
  }
  function placeShip(p: Pt, heading?: Pt) {
    shipPos = p;
    chart.ship.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
    if (heading) {
      // The ship faces left or right; on the strip, "west" means back towards home port.
      if (Math.abs(heading.x) > 0.01) chart.shipBody.classList.toggle('is-west', heading.x < 0);
      const back = chart.along(heading);
      if (Math.abs(back) > 0.01) chart.timelineShip.classList.toggle('is-west', back < 0);
    }
    chart.timelineShip.style.left = `${(chart.along(p) / chart.length) * 100}%`;
    chart.updateSailed(shipLen);
    if (follow) {
      cam.x = p.x;
      cam.y = p.y;
    }
  }

  /** The screen turned: carry the ship, trail and view over to the other chart. */
  function switchChart() {
    const next = charts[isPortrait.matches ? 'v' : 'h'];
    if (next === chart) return;
    sailToken++; // a voyage in progress lands where it was headed
    const target = destStop ?? chart.toStops(shipLen);
    destStop = null;
    const trail = chart.toStops(chart.sailedMax);
    chart = next;
    chart.measure();
    shipLen = chart.fromStops(target);
    chart.updateSailed(Math.max(shipLen, chart.fromStops(trail)), true);
    follow = true;
    placeShip(chart.pointAt(shipLen));
    resize();
  }

  /* ---------- sailing ---------- */
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function sail(toStop: number): Promise<void> {
    const token = ++sailToken;
    destStop = toStop;
    const from = shipLen;
    const to = chart.stopAt[toStop];
    const dist = Math.abs(to - from);
    follow = true;
    if (reducedMotion.matches || dist < 1) {
      shipLen = to;
      const end = chart.pointAt(to);
      const start = chart.pointAt(from);
      destStop = null;
      placeShip(end, { x: end.x - start.x, y: end.y - start.y });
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
        const p = chart.pointAt(shipLen);
        const ahead = chart.pointAt(shipLen + Math.sign(to - from) * 6);
        placeShip(p, { x: ahead.x - p.x, y: ahead.y - p.y });
        render();
        if (t < 1) requestAnimationFrame(step);
        else {
          destStop = null;
          resolve();
        }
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
    const docked = Math.abs(chart.stopAt[targetStop] - shipLen) < 1;
    if (openId && openId !== id) closeScroll();
    if (!docked) await sail(targetStop);
    // A newer trip may have started while we were sailing.
    if (Math.abs(chart.stopAt[targetStop] - shipLen) < 1) openScroll(id, true);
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
      const k = stopOf(a.dataset.sail!) - 1;
      const pos = chart.data.pos[k];
      if (!pos || !chart.world.contains(a)) return;
      const r = a.getBoundingClientRect();
      const { vw, vh, sh } = focus();
      if (r.left < 0 || r.right > vw - panelWidth() || r.top < 0 || r.bottom > vh - sh) {
        follow = false;
        [cam.x, cam.y] = pos;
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
      if (chart.orient === 'h') cam.x += d / scale;
      else cam.y += d / scale;
      render();
    },
    { passive: false },
  );

  // Arrow keys pan when the chart itself has focus.
  viewport.addEventListener('keydown', (e) => {
    const keys: Record<string, number> = chart.orient === 'h' ? { ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1 };
    const step = keys[e.key];
    if (!step || e.target !== viewport) return;
    e.preventDefault();
    follow = false;
    if (chart.orient === 'h') cam.x += (step * 200) / scale;
    else cam.y += (step * 200) / scale;
    render();
  });

  /* ---------- timeline strip (bottom border) ---------- */
  let miniDragging = false;
  const miniJump = (e: PointerEvent) => {
    const r = chart.timeline.getBoundingClientRect();
    follow = false;
    const at = ((e.clientX - r.left) / r.width) * chart.length;
    if (chart.orient === 'h') cam.x = at;
    else cam.y = at;
    render();
  };
  for (const c of Object.values(charts)) {
    const tl = c.timeline;
    tl.addEventListener('pointerdown', (e) => {
      miniDragging = true;
      tl.setPointerCapture(e.pointerId);
      miniJump(e);
    });
    tl.addEventListener('pointermove', (e) => miniDragging && miniJump(e));
    tl.addEventListener('pointerup', () => (miniDragging = false));
    tl.addEventListener('pointercancel', () => (miniDragging = false));
  }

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
  chart.updateSailed(shipLen);
  chart.timelineShip.style.left = `${(chart.along(shipPos) / chart.length) * 100}%`;
  if (data.active) {
    // Direct link: docked, scroll already open (no sail animation).
    openScroll(data.active, false);
  }
  addEventListener('resize', resize);
  isPhone.addEventListener('change', resize);
  isPortrait.addEventListener('change', switchChart);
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
