/**
 * Map geometry. Pure functions of the content, so the same content always
 * produces the same map, and adding a project never moves existing islands.
 *
 * Two orientations share the same data and the same seeded offsets:
 * - "h" (default): the voyage runs west → east, home port on the west coast.
 * - "v" (portrait phones): the voyage runs north → south, home port on the north coast.
 * Positions are worked out as (along, across) the voyage and then mapped onto x/y.
 */

export type Orient = 'h' | 'v';
type Pt = { x: number; y: number };

export const ISLAND_VARIANTS = ['palm', 'volcano', 'rocky', 'fort', 'shipwreck', 'twin'] as const;

/** Width of the mainland west of the coast (room for the legend to sit over land). */
export const WEST = 300;

interface OrientSpec {
  /** size of the chart across the voyage (height for "h", width for "v") */
  across: number;
  home: Pt;
  projectStart: number;
  spacing: number;
  zig: [number, number];
  minLength: number;
  endMargin: number;
  fixed: { id: string; x: number; y: number; art: string; size: number }[];
  /** where the ship docks relative to an island of a given size */
  dock: (x: number, y: number, size: number) => Pt;
}

export const SPEC: Record<Orient, OrientSpec> = {
  h: {
    across: 1000,
    home: { x: WEST + 235, y: 545 },
    projectStart: WEST + 1700,
    spacing: 500,
    zig: [330, 690],
    minLength: 2600,
    endMargin: 760,
    fixed: [
      { id: 'about', x: WEST + 520, y: 290, art: 'quarters', size: 250 },
      { id: 'contact', x: WEST + 590, y: 770, art: 'bottle', size: 225 },
      { id: 'skills', x: WEST + 920, y: 300, art: 'cargo', size: 250 },
      { id: 'resume', x: WEST + 1080, y: 740, art: 'papers', size: 240 },
      { id: 'art', x: WEST + 1360, y: 500, art: 'gallery', size: 180 },
    ],
    // ship comes in from the west, docking at the island's left shore
    dock: (x, y, size) => ({ x: Math.round(x - size * 0.48), y: Math.round(y + size * 0.12) }),
  },
  v: {
    across: 760,
    home: { x: 385, y: 400 },
    projectStart: 1740,
    spacing: 440,
    zig: [215, 545],
    minLength: 2400,
    endMargin: 640,
    fixed: [
      { id: 'about', x: 205, y: 660, art: 'quarters', size: 250 },
      { id: 'contact', x: 555, y: 750, art: 'bottle', size: 225 },
      { id: 'skills', x: 210, y: 1030, art: 'cargo', size: 250 },
      { id: 'resume', x: 555, y: 1110, art: 'papers', size: 240 },
      { id: 'art', x: 380, y: 1390, art: 'gallery', size: 180 },
    ],
    // ship comes in from the north, docking off the island's upper-left shore
    dock: (x, y, size) => ({ x: Math.round(x - size * 0.3), y: Math.round(y - size * 0.26) }),
  },
};

const JITTER_ALONG = 55;
const JITTER_ACROSS = 60;

/* ---------- seeded randomness ---------- */

function hash(str: string): number {
  // FNV-1a
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seeded(seed: string) {
  let a = hash(seed);
  // mulberry32
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- layout ---------- */

export interface ProjectInput {
  slug: string;
  island?: string;
  position?: { x: number; y: number };
}

export function placeProject(p: ProjectInput, index: number, o: Orient = 'h') {
  const s = SPEC[o];
  const rand = seeded(p.slug);
  const jAlong = (rand() * 2 - 1) * JITTER_ALONG;
  const jAcross = (rand() * 2 - 1) * JITTER_ACROSS;
  const pick = ISLAND_VARIANTS[Math.floor(rand() * ISLAND_VARIANTS.length)];
  const art = p.island && (ISLAND_VARIANTS as readonly string[]).includes(p.island) ? p.island : pick;
  let along = Math.round(s.projectStart + index * s.spacing + jAlong);
  let across = Math.round(s.zig[index % 2] + jAcross * (s.across / 1000));
  // A manual `position` is given in horizontal-chart units; map it onto this orientation.
  if (p.position) {
    along = Math.round(p.position.x - SPEC.h.projectStart + s.projectStart);
    across = Math.round((p.position.y / SPEC.h.across) * s.across);
  }
  const pt = o === 'h' ? { x: along, y: across } : { x: across, y: along };
  return { ...pt, art, size: 260 };
}

/** Length of the chart along the voyage (width for "h", height for "v"). */
export function mapLength(projectCount: number, o: Orient = 'h') {
  const s = SPEC[o];
  return Math.max(s.minLength, s.projectStart + Math.max(0, projectCount - 1) * s.spacing + s.endMargin);
}

/* ---------- route ---------- */

/**
 * One smooth cubic segment per leg (Catmull-Rom → Bézier), so the client can
 * measure each leg and know exactly where on the route each island sits.
 */
export function routeSegments(points: Pt[]): string[] {
  const segs: string[] = [];
  const t = 0.5 / 3; // tension
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) * t, y: p1.y + (p2.y - p0.y) * t };
    const c2 = { x: p2.x - (p3.x - p1.x) * t, y: p2.y - (p3.y - p1.y) * t };
    const r = (n: number) => Math.round(n * 10) / 10;
    segs.push(`M${r(p1.x)} ${r(p1.y)} C${r(c1.x)} ${r(c1.y)} ${r(c2.x)} ${r(c2.y)} ${r(p2.x)} ${r(p2.y)}`);
  }
  return segs;
}

/**
 * Scattered wave marks for the sea. Seeded per 500-unit strip along the voyage,
 * so the marks in existing waters stay put when the map grows.
 */
export function waveMarks(length: number, o: Orient, avoid: Pt[]) {
  const s = SPEC[o];
  const start = o === 'h' ? WEST + 250 : 470; // skip the mainland
  const marks: Pt[] = [];
  for (let strip = Math.floor(start / 500); strip * 500 < length - 80; strip++) {
    const rand = seeded(`waves-${o === 'h' ? '' : 'v'}${strip}`);
    for (let i = 0; i < 9; i++) {
      const along = Math.round(strip * 500 + rand() * 500);
      const across = Math.round(o === 'h' ? 60 + rand() * (s.across - 120) : 50 + rand() * (s.across - 100));
      if (along < start || along > length - 80) continue;
      const p = o === 'h' ? { x: along, y: across } : { x: across, y: along };
      if (avoid.every((a) => Math.hypot(a.x - p.x, a.y - p.y) > 175)) marks.push(p);
    }
  }
  return marks;
}
