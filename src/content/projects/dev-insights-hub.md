---
title: Dev Insights Hub
date: 2026-10-24
summary: A developer analytics app that combines public GitHub activity and LeetCode stats into one profile, to show weak topics and plan what to study next.
tech: [Next.js, TypeScript, Octokit, LeetCode GraphQL, Prisma, PostgreSQL]
links:
  github: https://github.com/GioRusishvili/dev-insights-hub
---
Still in progress. The data pipelines work so far:

- **LeetCode:** queries LeetCode's GraphQL API for total solved problems, the Easy/Medium/Hard breakdown and solve counts per topic.
- **GitHub:** uses Octokit to fetch the language mix of public repositories and recent commit activity.
- **Normalizer:** fetches both at once and merges them into one typed profile, with strong and weak topics picked out.

Next up: saving profiles to PostgreSQL with Prisma, GitHub sign-in, charts, and an AI-generated 30-day study plan.
