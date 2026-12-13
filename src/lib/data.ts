import { getCollection, type CollectionEntry } from 'astro:content';
import { FIXED, HOME_PORT, MAP_H, mapWidth, placeProject, routeSegments } from './layout';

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
  return FIXED.map((f) => {
    const entry = byId[f.id];
    if (!entry) throw new Error(`Missing src/content/islands/${f.id}.md`);
    return entry;
  });
}

export async function getMap() {
  const [fixed, projects] = await Promise.all([getFixed(), getProjects()]);

  const dockFor = (x: number, y: number, size: number) => ({
    x: Math.round(x - size * 0.48),
    y: Math.round(y + size * 0.12),
  });

  const islands: MapIsland[] = [
    ...FIXED.map((f, i) => ({
      id: f.id,
      href: url(`${f.id}/`),
      label: fixed[i].data.label,
      x: f.x,
      y: f.y,
      dock: dockFor(f.x, f.y, f.size),
      art: f.art,
      size: f.size,
      kind: 'fixed' as const,
      featured: false,
    })),
    ...projects.map((p, i) => {
      const pos = placeProject({ slug: p.id, island: p.data.island, position: p.data.position }, i);
      return {
        id: `projects/${p.id}`,
        href: url(`projects/${p.id}/`),
        label: p.data.title,
        summary: p.data.summary,
        ...pos,
        dock: dockFor(pos.x, pos.y, pos.size),
        kind: p.data.type,
        featured: p.data.featured,
        placement: p.data.placement,
        year: p.data.date.slice(0, 4),
      };
    }),
  ];

  const route = routeSegments([HOME_PORT, ...islands.map((i) => i.dock)]);
  const width = mapWidth(projects.length);
  return { islands, route, width, height: MAP_H, fixed, projects, home: HOME_PORT };
}
