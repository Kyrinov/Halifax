# Sweet Defender: Candy Realm Quest - Development Plan

## File: sweet-defender/index.html (single file game)

---

## HOW TO PROMPT QWEN — READ THIS FIRST

### Reasoning Budget Rule
Qwen3 thinking loops are caused by unbounded reasoning. Cap it every session with one of:

- **Chat / web UI:** Prefix your message with `/no_think` for simple edits, or include this in your prompt:
  > "You have a reasoning budget of 3 steps maximum. Once you have a plan, write the code immediately. Do not re-evaluate after writing."

- **API (Dashscope / OpenAI-compatible):** Set `enable_thinking: false` for straightforward edits, or `"thinking": {"type": "enabled", "budget_tokens": 2000}` for complex ones. Never use the default (unbounded).

### Session Prompt Template
Use this template every time you start a Qwen session:

```
/no_think

You are working on sweet-defender/index.html.
Target: CHUNK [N] only — between the markers:
  // ===== CHUNK N: ... =====
  // ===== END CHUNK N =====

Task: [one specific thing to add or fix]

Done when: [paste the Done when: line from PLAN.md]

Rules:
- Do not touch any code outside the CHUNK N markers.
- Stop as soon as the done criteria are met. Do not improve, refactor, or extend beyond the criteria.
- If you are unsure about something, make the simplest working choice and stop.
```

### Why this works
- `/no_think` disables the extended reasoning loop entirely for clear tasks.
- Naming the exact marker lines gives Qwen a fixed edit window — it cannot spiral over the whole 1900-line file.
- The "Done when:" line provides a hard exit condition so the model doesn't keep iterating.

---

## CHUNK STATUS & DONE CRITERIA

### CHUNK 1: HTML Shell + UI ✅
- Canvas + Three.js CDN
- HUD (health, score, face, weapon, level)
- Overlays (main menu, pause, game over, victory, nap)
- CSS styles for everything

**Done when:** All overlays render without JavaScript errors; HUD elements are present in DOM; canvas fills viewport.

---

### CHUNK 2: Audio Engine ✅
Markers: `// ===== CHUNK 2: AUDIO ENGINE =====` → `// ===== END CHUNK 2 =====`
- Web Audio API wrapper
- Tone/noise generators
- SFX for each weapon, hits, deaths
- Ambient music per level

**Done when:** Audio.init() runs without error; at least one sfx plays on game start; music starts per level index. No silence errors on first click.

---

### CHUNK 3: Three.js World / Map ✅
Markers: `// ===== CHUNK 3: THREE.JS WORLD / MAP =====` → `// ===== END CHUNK 3 =====`
- Renderer, camera, lights
- Pointer lock controls
- Terrain mesh (flat plane per level)
- Wall/ceiling/floor geometry
- Furniture/props
- Fog + atmosphere

**Done when:** Scene renders a floor, ceiling, and walls; fog is visible; at least 3 point lights are present; props appear scattered in open areas. No neon/invisible walls.

---

### CHUNK 4: Player System ✅
Markers: `// ===== CHUNK 4: PLAYER SYSTEM =====` → `// ===== END CHUNK 4 =====`
(also `// ===== CHUNK 4 (cont): PLAYER MOVEMENT =====`)
- WASD movement + sprint
- Mouse look (PointerLock)
- Jump (space)
- Collision (AABB wall collision)
- Health, lives, nap mechanic
- Flashlight toggle

**Done when:** Player moves with WASD, cannot walk through walls, jumps with Space, mouse look works after pointer lock, F toggles flashlight, health bar updates on damage.

---

### CHUNK 5: Weapon / Projectile System ✅
Markers: `// ===== CHUNK 5: WEAPON / PROJECTILE SYSTEM =====` → `// ===== END CHUNK 5 =====`
- 8 weapons with stats
- Projectile classes
- Physics (bounce, arc, homing, splash)
- Ammo, reload cooldown
- Visual effects (trails, particles)

**Done when:** All 8 weapons fire visible projectiles; Q/E switches weapons; ammo count decrements; auto-reload triggers at 0 ammo; homing/bounce/splash types work as described.

---

### CHUNK 6: Enemy System ✅
Markers: `// ===== CHUNK 6: ENEMY SYSTEM =====` → `// ===== END CHUNK 6 (spawn) =====`
(update logic in `// ===== CHUNKS 6+7: ENEMY & BOSS UPDATE =====`)
- 4 enemy types (bear, doll, fairy, llama)
- AI: patrol, chase, attack
- Enemy projectiles
- Death animation

**Done when:** All 4 enemy types are visible (not invisible); enemies patrol when player is far, chase when within 12 units, fire projectiles at player, and sink/fade on death. Score increments on kill.

---

### CHUNK 7: Boss System ✅
Markers: `// ===== CHUNK 7: BOSS SYSTEM =====` → `// ===== END CHUNK 7 (spawn) =====`
- 3 bosses (bunny, leprechaun, santa)
- Special attack patterns
- Health bar UI
- Victory animation

**Done when:** Boss spawns at arena position; boss HP bar appears; boss fires projectiles at player; HP bar updates on hit; level-complete triggers when boss HP reaches 0.

---

### CHUNK 8: Level Builder ✅
Markers: `// ===== CHUNK 8: LEVEL BUILDER =====` → `// ===== END CHUNK 8 =====`
- 3 complete environments
- Enemies per level
- Prop placement
- Lighting per level
- Map layout (walls, corridors, rooms)

**Done when:** initLevel(0/1/2) each produce a distinct map with correct colors; enemies spawn at random open positions at least 10 units from player; boss spawns; music starts.

---

### CHUNK 9: Damage Face ✅
Markers: `// ===== CHUNK 9: DAMAGE FACE =====` → `// ===== END CHUNK 9 =====`
- Canvas 2D overlay
- 6 states (happy → content → concerned → tired → rough → chocolate)

**Done when:** Face draws on the 68×68 canvas; face state changes match HP thresholds (>70 happy, >50 content, >30 concerned, else tired); rough shows on hit; chocolate shows on game over.

---

### CHUNK 10: Particle System ✅
Markers: `// ===== CHUNK 10: PARTICLE SYSTEM =====` → `// ===== END CHUNK 10 =====`
- Hit effects, explosions, confetti
- Ambient falling candy particles

**Done when:** spawnParticles() creates visible colored spheres that fall and fade; ambient particles drift downward and respawn; no memory leak (particles are removed from scene on expiry).

---

### CHUNK 11: Game Flow ✅
Markers: `// ===== CHUNK 11: GAME FLOW =====` → `// ===== END CHUNK 11 =====`
- State machine (menu → playing → level_complete → boss → victory → gameover)
- Level transitions, score tracking, lives/nap system

**Done when:** All overlays show/hide correctly per state; Retry resets score and lives; Next Level advances to next initLevel; nap countdown runs 3s then restores HP; game over shows on 0 lives.

---

### CHUNK 12: Polish + Fallback
Markers: `// ===== CHUNK 12: POLISH / RESIZE / INIT =====` → `// ===== END CHUNK 12 =====`
- WebGL fallback
- Localization (EN/FR)
- Controls hint
- Minimap
- Sound/music balance
- Performance tuning

**Done when:** #wfl fallback shows if WebGL unavailable; EN/FR buttons swap all visible text; controls hint fades after 4s; canvas resizes correctly on window resize.
