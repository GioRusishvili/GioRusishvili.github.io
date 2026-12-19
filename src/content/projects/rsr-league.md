---
title: RSR League
date: 2026-12-17
summary: An unofficial fan site for the Tbilisi "What? Where? When?" league, with results, standings and the schedule, made to read on a phone right after a tour.
featured: true
tech: [Astro, TypeScript, Zod, Vitest, GitHub Actions]
links:
  demo: https://giorusishvili.github.io/rsr-league/
  github: https://github.com/GioRusishvili/rsr-league
---
Covers the Tbilisi Open Championship of "რა? სად? როდის?" (What? Where? When?). The site is in Georgian; it is not affiliated with the club.

- Data lives in plain YAML and CSV files, with no database or admin panel. Zod checks every file at build time, and a bad file fails the build with the file and line.
- Standings are calculated from the tour results and tested with Vitest against published tables.
- GitHub Actions tests and deploys it on every push and once a week. Almost no JavaScript runs in the browser.
