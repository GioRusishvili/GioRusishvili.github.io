---
title: Tbilisi Transit Tracker
date: 2025-03
summary: A live map of Tbilisi bus positions with arrival estimates for any stop.
tech: [Python, Flask, Leaflet]
links:
  github: https://github.com/your-username/transit-tracker
---
*Placeholder project. Replace or delete this file in `src/content/projects/`.*

## What it is

A web map that polls the city's public transit feed and shows where every bus is right now, with an estimated arrival time for the stop you pick.

## What I built

The Flask backend caches the feed and smooths noisy GPS positions. The frontend is plain Leaflet with a small search box for stops.

## What was hard

The feed sometimes reported buses jumping a kilometre between updates. I added a simple filter that rejects impossible speeds.
