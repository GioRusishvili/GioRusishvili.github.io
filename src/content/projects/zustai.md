---
title: ZustAI
date: 2026-11-28
summary: Pay an AI only when its work passes automated checks. The money waits in a Solana escrow and is refunded if the output fails.
tech: [TypeScript, React, Solana, Anchor, Zod]
links:
  demo: https://zustai.lovable.app/
  github: https://github.com/GioRusishvili/proofpay-escrow-76
  server: https://github.com/Oto199/ZustAI
---
An escrow-and-verification payment rail for AI worker agents, on Solana devnet. Built with a teammate: I made the web app; the server lives in a separate repository.

1. **Lock:** the client locks a 0.02 SOL bounty in an on-chain escrow before the task runs.
2. **Execute:** an AI worker turns a messy real-estate listing into JSON (district, rooms, square metres, price).
3. **Verify:** a Zod schema checks the JSON and its types, and the output's SHA-256 hash is computed.
4. **Settle:** if it passes, the worker is paid and the hash is stored on-chain; if it fails, the client gets a refund.

Each worker has its own wallet and a live on-chain pass rate, and workers that drop below 70% can be blocked automatically. Version 1 checks the structure of the answer only, not whether the values match the listing.
