---
title: Pathfinder Visualizer
date: 2026-02
summary: An interactive desktop app that animates A*, Dijkstra and BFS on a grid you draw.
featured: true
tech: [C++, Qt]
links:
  github: https://github.com/your-username/pathfinder-visualizer
island: volcano
---
*Placeholder project.*

Draw walls and weighted terrain on a grid, pick an algorithm, and watch it search. The app shows the frontier, visited cells and final path, and can step through one expansion at a time.

The hard part was keeping the UI responsive while an algorithm runs; each algorithm is a resumable generator driven by a Qt timer.
