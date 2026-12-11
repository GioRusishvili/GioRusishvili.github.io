/**
 * Map geometry. Pure functions of the content, so the same content always
 * produces the same map, and adding a project never moves existing islands.
 */

export const MAP_H = 1000;
export const ISLAND_VARIANTS = ['palm', 'volcano', 'rocky', 'fort', 'shipwreck', 'twin'] as const;

/** Width of the mainland west of the coast (room for the legend to sit over land). */
export const WEST = 300;

/** Where the voyage starts: the harbor on the west coast. */
export const HOME_PORT = { x: WEST + 235, y: 545 };

const PROJECT_START_X = WEST + 1700;
const PROJECT_SPACING = 500;
const ZIG = [330, 690]; // alternating up / down
const JITTER_X = 55;
const JITTER_Y = 60;

/** Fixed islands around home port, in voyage order. */
export const FIXED = [
  { id: 'about', x: WEST + 520, y: 290, art: 'quarters', size: 250 },
  { id: 'contact', x: WEST + 590, y: 770, art: 'bottle', size: 225 },
  { id: 'skills', x: WEST + 920, y: 300, art: 'cargo', size: 250 },
  { id: 'resume', x: WEST + 1080, y: 740, art: 'papers', size: 240 },
  { id: 'art', x: WEST + 1360, y: 500, art: 'gallery', size: 180 },
] as const;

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

export function placeProject(p: ProjectInput, index: number) {
  const rand = seeded(p.slug);
  const jx = (rand() * 2 - 1) * JITTER_X;
  const jy = (rand() * 2 - 1) * JITTER_Y;
  const pick = ISLAND_VARIANTS[Math.floor(rand() * ISLAND_VARIANTS.length)];
  const art = p.island && (ISLAND_VARIANTS as readonly string[]).includes(p.island) ? p.island : pick;
  const x = p.position?.x ?? Math.round(PROJECT_START_X + index * PROJECT_SPACING + jx);
  const y = p.position?.y ?? Math.round(ZIG[index % 2] + jy);
  return { x, y, art, size: 260 };
}

export function mapWidth(projectCount: number) {
  return Math.max(2600, PROJECT_START_X + Math.max(0, projectCount - 1) * PROJECT_SPACING + 760);
}

/* ---------- route ---------- */

type Pt = { x: number; y: number };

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
 * Scattered wave marks for the sea. Seeded per 500px strip, so the marks in
 * existing waters stay put when the map grows east.
 */
export function waveMarks(width: number, avoid: Pt[]) {
  const marks: Pt[] = [];
  for (let strip = Math.floor((WEST + 250) / 500); strip * 500 < width - 80; strip++) {
    const rand = seeded(`waves-${strip}`);
    for (let i = 0; i < 9; i++) {
      const p = { x: Math.round(strip * 500 + rand() * 500), y: Math.round(60 + rand() * (MAP_H - 120)) };
      if (p.x < WEST + 250 || p.x > width - 80) continue;
      if (avoid.every((a) => Math.hypot(a.x - p.x, a.y - p.y) > 175)) marks.push(p);
    }
  }
  return marks;
}
