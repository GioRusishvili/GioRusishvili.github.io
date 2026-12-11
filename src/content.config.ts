import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/** "2026-11", "2026-11-03" or a YAML date → "YYYY-MM" (used for ordering). */
const monthDate = z
  .union([z.string(), z.date()])
  .transform((v, ctx) => {
    if (v instanceof Date) return v.toISOString().slice(0, 7);
    const m = /^(\d{4})-(\d{1,2})/.exec(v.trim());
    if (!m) {
      ctx.addIssue({ code: 'custom', message: `date must look like 2026-11, got "${v}"` });
      return z.NEVER;
    }
    return `${m[1]}-${m[2].padStart(2, '0')}`;
  });

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    date: monthDate,
    summary: z.string(),
    type: z.enum(['project', 'hackathon']).default('project'),
    placement: z.string().optional(),
    featured: z.boolean().default(false),
    tech: z.array(z.string()).default([]),
    links: z.record(z.string(), z.url()).default({}),
    cover: z.string().optional(),
    coverAlt: z.string().optional(),
    island: z.string().optional(),
    position: z.object({ x: z.number(), y: z.number() }).optional(),
  }),
});

/** The five fixed islands around home port. One file each in src/content/islands/. */
const islands = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/islands' }),
  schema: z.object({
    label: z.string(),
    heading: z.string(),
    // about
    name: z.string().optional(),
    portrait: z.string().optional(),
    portraitAlt: z.string().optional(),
    seeking: z.string().optional(),
    // skills
    groups: z.record(z.string(), z.array(z.string())).optional(),
    // contact
    links: z.array(z.object({ label: z.string(), url: z.string(), text: z.string() })).optional(),
    formspree: z.string().optional(),
    // resume
    pdf: z.string().optional(),
    // art
    paintings: z
      .array(z.object({ src: z.string(), title: z.string(), alt: z.string(), year: z.string().optional() }))
      .optional(),
  }),
});

export const collections = { projects, islands };
