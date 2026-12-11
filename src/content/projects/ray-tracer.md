---
title: Tiny Ray Tracer
date: 2025-07
summary: A CPU ray tracer in C++ with reflections, refraction and soft shadows.
tech: [C++, OpenMP]
links:
  github: https://github.com/your-username/tiny-ray-tracer
island: rocky
---
*Placeholder project.*

A ray tracer written from scratch over a summer. It renders spheres, planes and triangle meshes, with glass, metal and matte materials, and uses OpenMP to spread rows across cores.

The hard part was getting refraction right: total internal reflection produced black speckles until I fixed the Schlick approximation.
