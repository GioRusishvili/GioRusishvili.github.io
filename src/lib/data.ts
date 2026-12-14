import { getCollection, type CollectionEntry } from 'astro:content';
import { SPEC, mapLength, placeProject, routeSegments, type Orient } from './layout';

export type Project = CollectionEntry<'projects'>;
export type FixedIsland = CollectionEntry<'islands'>;

export const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
export const url = (path = '') => base + path.replace(/^\//, '');
export const asset = (path?: string) => (!path ? '' : /^https?:/.test(path) ? path : url(path));

export interface MapIsland {
  id: string; // "about" | "projects/<slug>"
  href: string;
  label: string;
  summary?: string;
  x: number;
  y: number;
  dock: { x: number; y: number };
  art: string;
  size: number;
  kind: 'fixed' | 'project' | 'hackathon';
  featured: boolean;
  placement?: string;
  year?: string;
}

export async function getProjects() {
  const all = await getCollection('projects');
  return all.sort((a, b) => a.data.date.localeCompare(b.data.date) || a.id.localeCompare(b.id));
}

export async function getFixed() {
  const entries = await getCollection('islands');
  const byId = Object.fromEntries(entries.map((e) => [e.id, e]));
  return SPEC.h.fixed.map((f) => {
    const entry = byId[f.id];
    if (!entry) throw new Error(`Missing src/content/islands/${f.id}.md`);
    return entry;
  });
}

export type VoyageMap = Awaited<ReturnType<typeof getMap>>;

/** The chart for one orientation: "h" (west → east) or "v" (north → south, portrait phones). */
export async function getMap(o: Orient = 'h') {
  const [fixed, projects] = await Promise.all([getFixed(), getProjects()]);
  const spec = SPEC[o];

  const islands: MapIsland[] = [
    ...spec.fixed.map((f, i) => ({
      id: f.id,
      href: url(`${f.id}/`),
      label: fixed[i].data.label,
      x: f.x,
      y: f.y,
      dock: spec.dock(f.x, f.y, f.size),
      art: f.art,
      size: f.size,
      kind: 'fixed' as const,
      featured: false,
    })),
    ...projects.map((p, i) => {
      const pos = placeProject({ slug: p.id, island: p.data.island, position: p.data.position }, i, o);
      return {
        id: `projects/${p.id}`,
        href: url(`projects/${p.id}/`),
        label: p.data.title,
        summary: p.data.summary,
        ...pos,
        dock: spec.dock(pos.x, pos.y, pos.size),
        kind: p.data.type,
        featured: p.data.featured,
        placement: p.data.placement,
        year: p.data.date.slice(0, 4),
      };
    }),
  ];

  const route = routeSegments([spec.home, ...islands.map((i) => i.dock)]);
  const length = mapLength(projects.length, o);
  const width = o === 'h' ? length : spec.across;
  const height = o === 'h' ? spec.across : length;
  return { orient: o, islands, route, width, height, length, fixed, projects, home: spec.home };
}
