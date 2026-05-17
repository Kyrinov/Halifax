# Halifax — Milestones

## v1.0 — Walking + Combat

**Shipped:** 2026-05-16
**Phases:** 7 | **Plans:** 14
**Timeline:** 2026-05-13 → 2026-05-16 (4 days)
**LOC:** ~1,910 JavaScript

### Delivered

A fully playable browser-based top-down adventure on the real Halifax street map. Player walks, shoots, melees, and fights three enemy types across four unlockable city districts — all running at 60fps in a single HTML file.

### Key Accomplishments

1. 14MB Halifax OSM parsed off-thread in a Web Worker — 340 roads, 3,575 buildings as pixel-space objects
2. Full city baked into a 7566×5730 RenderTexture at load time — zero per-frame rendering cost
3. Player with WASD movement, mouse-aim rotation, building footprint collision (exact polygons)
4. Melee + ranged combat with hit flash, floating damage numbers, audio feedback
5. Three enemy types (Zombie/Robot/Alien) with FSM AI, physics pools, separation steering
6. Four Halifax districts with sequential kill-threshold unlock, per-district spawner, animated HUD, You Died overlay

### Archive

- [Roadmap archive](milestones/v1.0-ROADMAP.md)
- [Requirements archive](milestones/v1.0-REQUIREMENTS.md)

---
