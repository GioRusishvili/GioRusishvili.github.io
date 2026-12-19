---
title: Study
date: 2026-12-16
summary: My personal study site, with one card per course and, for each course, its notes, past papers, exam dates and cheatsheets.
tech: [Astro, TypeScript, Markdown]
links:
  github: https://github.com/GioRusishvili/study
---
A static Astro site hosted on GitHub Pages. Each course is a folder with a `course.yaml` and Markdown notes, so adding a course means copying a folder.

If a course file has a mistake, like a missing title or a badly written date, the build stops with a message that names the file and the field.
