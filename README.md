# Gio's portfolio: a treasure map

A hand-drawn sea chart. The ship sails between islands; each island is part of the portfolio.
Built with [Astro](https://astro.build) as a static site and deployed to GitHub Pages.

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # static site in dist/
npm run check    # type-check
```

## Add a project

Create one Markdown file in `src/content/projects/`. The file name becomes the URL (`/projects/<file-name>/`).

```md
---
title: Pathfinder Visualizer        # required
date: 2026-11                       # required, sets the order on the map (oldest = west)
summary: One line for the legend and the Captain's Log   # required
type: hackathon                     # project (default) or hackathon → pennant flag
placement: 2nd place                # hackathons only → trophy
featured: true                      # ★ in the legend, reachable by "Sail to best treasure"
tech: [C++, Qt]
links:
  github: https://github.com/...
  demo: https://...
cover: art/covers/pathfinder.gif    # path inside public/, also the link-preview image
coverAlt: The visualizer mid-search
island: volcano                     # palm | volcano | rocky | fort | shipwreck | twin
position: { x: 2400, y: 300 }       # only if you want to place it by hand (wide-chart units)
---
Write-up in normal Markdown.
```

Push to `main` and the site rebuilds. Existing islands never move: each island's small random offset is
seeded by its file name, and new projects are added further east.

On portrait phones the same voyage is drawn top to bottom instead: home port at the top, projects
continuing downward, with the same seeded offsets. Both layouts live in `src/lib/layout.ts` (`SPEC.h`
and `SPEC.v`). The page carries both charts and shows the one that fits, so turning the phone keeps the
ship at the same island.

## Edit the fixed islands

| Island | File |
| --- | --- |
| Captain's Quarters (about, portrait, "Currently seeking") | `src/content/islands/about.md` |
| Cargo Hold (skills: Languages / Tools / Concepts) | `src/content/islands/skills.md` |
| Message in a Bottle (contact links, Formspree ID) | `src/content/islands/contact.md` |
| Ship's Papers (résumé PDF) | `src/content/islands/resume.md` + `public/resume.pdf` |
| Gallery Isle (paintings) | `src/content/islands/art.md` + images in `public/art/gallery/` |

The PDF résumé is kept in sync by hand. The quickest way is to open `/log/` and print it to PDF.

## Swap the art

Every drawing is one file in `public/art/`. Replace a file with your own drawing and keep the same name;
no code changes are needed.

The placeholders are drawn in an 18th-century engraved style: sepia ink only, hatched shading,
echoing coastlines. Keep to that look and the map stays consistent while you swap pieces in.

| File | What it is |
| --- | --- |
| `ship.svg` | The ship. Draw it facing right with the waterline near the bottom; it flips when sailing west. |
| `islands/palm.svg`, `volcano.svg`, `rocky.svg`, `fort.svg`, `shipwreck.svg`, `twin.svg` | Project island variants (4:3, island centred) |
| `islands/quarters.svg`, `cargo.svg`, `bottle.svg`, `papers.svg`, `gallery.svg` | The five home-port islands |
| `mainland.svg` | The home coast and harbor town (560×1000; the ship docks at x=535, y=545) |
| `mainland-north.svg` | The same coast for the portrait chart, along the top (760×470; the ship docks at x=385, y=400; keep y≈120–210 clear for the title) |
| `compass.svg`, `kraken.svg` | Decorations |
| `chest.svg` | Drawn on featured islands |
| `laurel.svg` | Frames hackathon placings ("2nd place") |
| `emblem.svg` | Skull and crossed swords on the nameplate |
| `sheet-edge.svg` | The torn, burnt edge of the sheet (a 9-slice border image, slice 60) |
| `parchment.jpg` | Paper texture (it tiles, so make the edges seamless) |
| `portrait.svg` | Your portrait. For a photo, add `portrait.jpg` and change `portrait:` in `about.md`. |
| `og-default.jpg` | Default link-preview image (1200×630) |

PNG or JPG works as well as SVG. To use a new file type for an island, keep the name and change the
extension in `src/components/Chart.astro` (`art/islands/${name}.svg`).

## Deploy

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to `main`.
In the repository on GitHub: **Settings → Pages → Source: GitHub Actions** (one time).
The repository should be named `<your-username>.github.io` so the site is served at the root.

## How it works

- `src/lib/layout.ts`: map geometry, seeded zig-zag placement, route curves
- `src/lib/data.ts`: loads content and builds the island list
- `src/components/Chart.astro`: the SVG chart
- `src/components/MapPage.astro`: the page every island URL renders (ship docked, scroll open)
- `src/scripts/voyage.ts`: sailing, red sailed trail, camera, drag/wheel, timeline strip, scroll panel, history, ✗ marks
- `src/pages/log.astro`: the Captain's Log, a printable one-page résumé with no JavaScript
