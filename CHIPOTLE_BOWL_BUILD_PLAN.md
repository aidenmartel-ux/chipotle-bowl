# CHIPOTLE BOWL — MASTER BUILD PLAN

**Document role:** Authoritative project blueprint and execution guide for the coding agent working in this repository.  
**Project type:** Original, browser-playable, first-person voxel sandbox, closely modeled on the *functionality* of classic Minecraft.  
**Project name:** Chipotle Bowl (game title; do not assume the existing local folder or GitHub repository has already been renamed).  
**Primary mode:** Survival. **Secondary mode:** Creative, switchable within the same world.  
**Stack:** TypeScript, Three.js, Vite, VS Code/Codex, GitHub, Vercel.  
**Target demonstration:** December 2, 2026 (AI Forge *Block by Block* competition).  
**Primary principle:** **A smaller set of fully working systems beats a larger set of unreliable features.**

> **Agent: read this entire document before making structural decisions.** It is a living plan, not a request to generate every feature in one huge change. Work through the numbered milestones in order, finishing, testing, documenting, and integrating one vertical slice at a time. You are authorized to continue to the next milestone once the current milestone's acceptance criteria pass; do not stop after each small task waiting for another prompt. Follow the autonomy and safety boundaries below.

---

## 0. Executive summary

Build an original single-player voxel sandbox game that runs at a public web link. A player should be able to create/select a world, spawn into procedurally generated terrain, walk and jump with proper collisions, mine and place blocks, collect items, use a hotbar/inventory, craft basic tools, interact with trees and underground resources, survive with health/hunger, encounter simple creatures, experience a day/night cycle, save progress, and switch to a separate Creative ruleset without resetting the world. The experience should feel familiar to players of classic Minecraft while using **our own name, textures, sounds, UI artwork, and code**.

The game should begin as a robust first-person prototype and mature into a reliable browser game. Favor readable architecture, deterministic world generation, meaningful tests, and aggressive prevention of data loss and performance regressions. Treat advanced features such as multiplayer and an AI character as optional stretch goals rather than prerequisites for a complete survival experience.

### Nonnegotiable outcomes

1. The deployed URL loads without installation, account creation, or a local backend.
2. Survival is the default. A player can switch to Creative and back **in the same world** without losing builds or progress.
3. Movement, collisions, block edits, inventory transactions, crafting, and saving behave predictably.
4. Terrain is deterministic for a world seed; chunks load seamlessly with stable coordinates.
5. Original assets, names, and sounds; no copying Minecraft's protected assets or existing clone repositories.
6. Players receive clear controls, useful feedback, and graceful handling of browser limitations.
7. Each milestone passes defined tests before the agent advances.
8. A playable build must exist throughout development; don't trade a stable build for an unfinished feature dump.

### Competition facts from the supplied AI Forge presentation

- **Deadline / play-off:** Wednesday, **December 2, 2026**. Solo or team permitted.
- **Tier 1 / 10 points each (40):** Procedural terrain with grass/dirt/stone hills; first-person movement with mouse look, gravity, jumping, collision; left-click mine/right-click place; at least four block types with original textures.
- **Tier 2 / 20 points each (80):** Trees, water, **or** caves; hotbar; day/night cycle; save/load.
- **Tier 3 / 40 points each (160):** Crafting; mobs with basic AI; infinite world; multiplayer.
- **AI bonus:** Up to 30 points for an AI-powered in-game feature.
- **Judges:** 100 points total — game feel 30, look/polish 25, creativity 25, performance 20.
- **Potential total:** 410 points (310 feature + 100 judges).
- **Live functionality matters:** Only features that work in the live demonstration count; partially working features may get partial credit.
- **Rules:** Own name and art; do **not** use Minecraft name, textures, sounds, or logos in the game; do not clone another Minecraft-clone repository; maintain genuine Git history; AI-assisted coding is encouraged; deliver a playable browser link or one-command launch.

**Interpretation:** Competition features are goals, not permission to cut correctness corners. Multiplayer is especially complex and must not destabilize single-player survival. A public browser link is the intended delivery.

---

## 1. How the coding agent should operate

### 1.1 Working autonomy

The user wants the agent to carry the implementation forward **step by step**, not demand a new pasted prompt for every file or feature. Treat this file as the standing assignment.

**Autonomous development loop:**

1. Read this plan and inspect the repository, current source, `package.json`, and any existing progress notes.
2. Determine the first incomplete milestone and identify dependencies and risks.
3. Implement the smallest coherent **vertical slice** of that milestone, including supporting tests.
4. Run available validation (`typecheck`, lint, tests, production build, and browser checks where possible).
5. Fix failures, regressions, performance problems, and edge cases before adding more features.
6. Update `BUILD_PROGRESS.md` with date, milestone, completed work, commands/results, known issues, and next action. Create that file if absent.
7. Make a local Git commit for a tested milestone or meaningful submilestone, **if** this is an independent project repository; never accidentally commit to an enclosing unrelated repository.
8. Continue to the next slice/milestone **without requiring the user to re-prompt**, provided tests pass and no protected boundary is crossed.
9. If the environment, tool window, or user interaction interrupts work, leave a clear recovery checkpoint in `BUILD_PROGRESS.md` and continue from it on the next invocation.

Do not use a giant one-shot rewrite. Do not pretend a feature is done when only its UI exists. Do not claim a browser test was performed if you did not run one. Avoid speculative libraries or rewriting healthy subsystems to chase novelty.

### 1.2 Boundaries and approvals

**Permitted without repeated approval inside the identified project repository:**

- Create/edit/refactor game files, tests, local configuration, original generated assets, and documentation.
- Install reasonably necessary, reputable dependencies; explain additions in progress notes and prefer small dependency footprint.
- Run local development/build/test commands.
- Make small local Git commits after checks pass, **only if** this directory has its own verified repository root.
- Make architectural decisions consistent with this plan when details are unspecified; record them in `docs/decisions/` or progress notes.

**Ask first or stop at a checkpoint when necessary:**

- Deleting/replacing unrelated code or files, or moving project folders outside the game directory.
- Operating on another project's Git history, rewriting history, force-pushing, or deleting branches.
- Creating paid services, incurring usage charges, purchasing assets, or exposing API keys.
- Publishing data, changing repository visibility, turning on billing, or modifying unrelated GitHub/Vercel projects.
- Introducing a user-account system, cloud database, multiplayer infrastructure, or third-party AI service that requires credentials or additional budget.
- Any irreversible or destructive action with uncertain scope.

**Remote GitHub/Vercel:** Prepare the project so it can be pushed and deployed. If the dedicated remote/repository and Vercel project are already configured and the user has approved their use, pushing normal feature commits and deploying previews may be automated. Otherwise prepare exact instructions and await explicit authorization for first publication/connection. Never force-push.

### 1.3 Quality gates

Advance only when the current milestone's tests and acceptance criteria pass, or when a clearly documented lower-priority stretch item is deferred. A failed gate is a bug to resolve, not a reason to mark the milestone complete.

- No TypeScript compile errors or uncaught startup exceptions.
- No known regression in the current core play loop.
- The production build passes.
- Manual controls are actually exercised where possible, not inferred from static code.
- Durable state is tested across reloads after saving becomes available.
- For complex operations, test success, failure, boundary, and repeated use.
- No accidental dependency on development-only servers in the deployed gameplay path.
- A feature is considered completed only when code, UX feedback, error handling, and necessary tests are present.

### 1.4 Decision-making priorities

When faced with a tradeoff, optimize in this order:

1. Correct gameplay and preservation of player progress.
2. Playable/browser-compatible build and stable input controls.
3. Performance and maintainability.
4. Completion of required competition tiers.
5. Game feel and coherent visual polish.
6. Stretch scope.

Favor **data-driven implementations** that let Survival and Creative share the same underlying world and block systems. Reuse existing well-tested code rather than replacing it unnecessarily.

---

## 2. Product definition and player experience

### 2.1 Design target

The player should recognize the classic loop: spawn → explore → punch/mine trees → gather wood → make planks and sticks → craft basic tools → mine stone/ore → build shelter → survive night → explore farther → save and resume. This should be a **functional homage to the genre, not an asset or code copy**.

### 2.2 First playable (minimum quality bar)

- Load a seeded world with coherent blocky hills.
- See the world from the character's eyes and look around with a locked mouse pointer.
- Walk, sprint, jump, land, and collide without passing through terrain.
- Highlight the targeted block within reach; mine and place blocks.
- Select among at least four textured blocks in a hotbar.
- Crosshair and a readable interaction HUD.
- Restore pointer lock after pause/resume.
- Stable frame rate on a typical desktop browser.

### 2.3 Full intended single-player experience

- Create/select/rename/delete worlds with confirmation and persistence information.
- Deterministic seeded terrain, biomes, trees, water, ores, caves, and an expandable chunk radius.
- Resource drops, inventory stacking/selection, hotbar drag/swap, basic crafting progression.
- Tool types, proper use speeds, durability if feasible, blocks behaving according to their type.
- Health, fall damage, hunger, healing, death, respawn, and settings.
- Passive and hostile mobs with basic wandering/pursuit and collision/damage interactions.
- Day/night light cycle and state persistence.
- Creative toggle: flight, infinite inventory, instant mining, no survival damage/hunger constraints.
- Local save/load resilient to reloads and errors; backup/export if time allows.
- Pause/settings menus, sound/music created from original assets or synthesized effects, clear feedback.

### 2.4 Out-of-scope unless essential systems are complete

- Exact recreation of every official Minecraft mechanic, dimension, recipe, creature, biome, or texture.
- User accounts and cloud sync.
- Complex redstone/electric circuits.
- Dedicated servers, large-scale multiplayer infrastructure, moderation.
- Commercial asset packs, branded music, copyrighted logos.
- AI-driven gameplay that requires payment or breaks when offline.

---

## 3. Product and technical architecture

### 3.1 Framework and runtime

Use **Vite + TypeScript + Three.js**. This is a client-rendered WebGL game. Prefer native browser APIs for pointer lock, keyboard/mouse, gamepad (future), IndexedDB, and fullscreen. Avoid React unless a concrete UI need outweighs added complexity. Do not introduce a server requirement for the core game.

Use current supported stable versions compatible with the project, not hardcoded stale versions. Keep Vercel deployment static for the core game. Any server-side AI proxy or multiplayer service should be an isolated optional module and never a dependency of the core loading path.

### 3.2 Proposed source organization (adapt rather than overwrite existing structures)

```text
chipotle-bowl/
├── CHIPOTLE_BOWL_BUILD_PLAN.md    # This master plan
├── BUILD_PROGRESS.md              # Updated by the agent after each milestone
├── README.md                      # Setup, controls, play, build, deploy
├── package.json
├── index.html
├── public/
│   ├── assets/                    # Original images/icons/audio when needed
│   └── favicon.*
├── src/
│   ├── main.ts                    # Bootstraps app and error boundary
│   ├── app/
│   │   ├── Game.ts                # Main scene/system composition
│   │   ├── GameLoop.ts            # Fixed-step simulation + render interpolation
│   │   ├── GameState.ts           # Play/pause/loading/menu
│   │   └── Settings.ts            # Graphics, sensitivity, sound, distance
│   ├── core/
│   │   ├── math/                  # Coordinate conversion, geometry helpers
│   │   ├── input/                 # Pointer lock, bindings, mouse state
│   │   ├── events/                # Typed signals/event contracts
│   │   └── debug/                 # Dev diagnostics and performance overlay
│   ├── render/
│   │   ├── Renderer.ts            # Three.js renderer and scene
│   │   ├── CameraRig.ts
│   │   ├── Lighting.ts
│   │   ├── TextureAtlas.ts
│   │   └── ChunkMesher.ts          # Visible face meshing; later greedy meshing
│   ├── world/
│   │   ├── BlockRegistry.ts       # Authoritative IDs and block properties
│   │   ├── World.ts               # Query/update blocks, events
│   │   ├── Chunk.ts               # Dense or palette-coded block storage
│   │   ├── ChunkManager.ts        # Streaming, load radius, dirty updates
│   │   ├── WorldGenerator.ts      # Seeded height, layers, caves, ores
│   │   ├── Biomes.ts
│   │   ├── Structures.ts           # Trees, future structures
│   │   └── FluidSystem.ts          # Bounded simple water logic (later)
│   ├── physics/
│   │   ├── AABB.ts
│   │   ├── CollisionWorld.ts
│   │   └── CharacterController.ts
│   ├── player/
│   │   ├── Player.ts
│   │   ├── PlayerStats.ts
│   │   ├── GameMode.ts
│   │   ├── BlockInteraction.ts
│   │   └── Respawn.ts
│   ├── items/
│   │   ├── ItemRegistry.ts
│   │   ├── Inventory.ts
│   │   ├── ItemDrops.ts
│   │   ├── Tools.ts
│   │   └── Crafting.ts
│   ├── entities/
│   │   ├── Entity.ts
│   │   ├── EntityManager.ts
│   │   ├── PassiveMob.ts
│   │   ├── HostileMob.ts
│   │   └── EntityAI.ts
│   ├── persistence/
│   │   ├── SaveSchema.ts
│   │   ├── SaveManager.ts
│   │   ├── IndexedDbStore.ts
│   │   └── Migrations.ts
│   ├── ui/
│   │   ├── HUD.ts
│   │   ├── Hotbar.ts
│   │   ├── InventoryScreen.ts
│   │   ├── CraftingScreen.ts
│   │   ├── MainMenu.ts
│   │   ├── PauseMenu.ts
│   │   ├── ModeSwitch.ts
│   │   └── Toast.ts
│   ├── audio/
│   │   └── AudioManager.ts
│   ├── styles/
│   └── types/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── docs/
│   ├── architecture.md
│   ├── controls.md
│   └── decisions/
└── .github/workflows/              # Optional automated checks
```

**Important:** This is a target structure, **not** an instruction to create dozens of empty files immediately. Introduce modules when implementation warrants them. Avoid circular dependencies. Distinguish simulation state from rendered Three.js objects.

### 3.3 System ownership and interfaces

- **World** owns authoritative block data; the renderer must not be the source of truth.
- **Chunk manager** owns loading/unloading, dirty flags, neighbor invalidation, and generation coordination.
- **Renderer/mesher** converts immutable/snapshotted block data into GPU geometry; it must not mutate gameplay state.
- **Physics** queries collidable blocks from world data; render geometry is not collision truth.
- **Player controller** owns position, velocity, grounded state, and body dimensions.
- **Interaction system** performs targeted mining/placement through validated world mutations.
- **Inventory/crafting** owns atomic item transactions and prevents negative counts, accidental duplication, or loss.
- **Save manager** serializes versioned world data and player state; graphics objects are never serialized.
- **UI** displays state and dispatches player intents; it does not secretly implement game rules.
- **Game mode policy** centralizes differences in mining speed, item costs, flight, damage, hunger, and access to blocks.

### 3.4 Coordinate conventions (choose once; document and test)

Suggested conventions:

- X/Z are horizontal; Y increases upward.
- Block `(x, y, z)` occupies unit cube `[x,x+1) × [y,y+1) × [z,z+1)`.
- 16×16 blocks in each horizontal chunk; world Y can use a bounded vertical range initially, later vertical subchunks.
- Convert negative global coordinates correctly using **floor division** and nonnegative local modulo.
- Block IDs are stable integers/strings in a central registry; never use mesh/material identity as a game ID.
- Use one deterministic world seed for terrain and structures; use stable coordinate-derived random values so generation order doesn't change outcomes.

Write tests for negative coordinate chunk boundaries, adjacent chunk edges, and world-to-local conversions before infinite streaming.

### 3.5 Game loop

- Separate simulation updates from rendering.
- Prefer a fixed simulation timestep (e.g., 1/60 second), with bounded accumulated time to avoid physics spirals after tab inactivity.
- Render with `requestAnimationFrame`; avoid gameplay logic based solely on fluctuating frame delta.
- Pause or appropriately throttle when tab becomes hidden; release pressed input states and avoid giant delta jumps.
- On browser blur/pointer unlock, freeze active interactions so mining does not continue unexpectedly.

---

## 4. Required mechanics: detailed functional specification

### 4.1 Terrain and world generation

**Baseline:** Procedurally create a visible, traversable 64×64 region with rolling heights, top grass, dirt below, stone deeper down, air above, and at least four unique block textures. Fixed seed means a reload creates identical unedited terrain.

**Later:** Expand around player via chunk streaming for an effectively infinite X/Z world. Include natural biome transitions, trees, sand, bodies of water, caves, and ores. Determinism must survive chunk load order and cross-chunk structures.

Requirements:

- Never render interior solid-block faces unnecessarily.
- Generate chunk boundaries without seams or missing walls.
- Do not regenerate over user-edited blocks.
- Keep a logical block grid separate from visuals.
- Place trees only where ground is appropriate and where trunks/leaves are consistent across chunks.
- Initial spawn should be safe, above ground, outside solid geometry, preferably near usable resources.
- Do not create inaccessible caves or underwater spawns by accident.
- Handle large coordinates and negative coordinates robustly.

### 4.2 Player movement and collisions

**Baseline controls:** WASD movement, mouse look, Space jump, Shift sprint, Escape release pointer/pause; optional Ctrl crouch later. Mouse sensitivity configurable.

**Collision model:** Capsule or reliable axis-aligned player collider against solid voxels. Use substeps/swept resolution if required to prevent tunneling. Grounded checks must not oscillate on edges. The player cannot pass through blocks, jump through ceilings, stand partially inside blocks, or be trapped by an invalid spawn.

Requirements:

- Gravity and acceleration/deceleration should feel deliberate, not slippery.
- Camera position stays aligned with player body and eye height.
- Jump only when grounded (unless intended allowances such as coyote time are implemented explicitly).
- Sprinting respects collision and diagonal normalization.
- Walking off a ledge leads to a fall; landing stops vertical velocity.
- Fall damage is a Survival mechanic added later; Creative ignores it.
- Respawn never puts player inside solid blocks.
- Flight is enabled in Creative, disabled in Survival; when switching from Creative midair, return to normal physics safely.

### 4.3 Block selection, mining, and placing

- Raycast from the center of the camera at a limited reach, using a voxel DDA traversal or equivalently correct algorithm.
- Highlight only the actual targeted block; do not select through walls.
- Left-click/hold mines the highlighted block with an appropriate duration for the block/tool in Survival; early prototypes may use instant removal, but proper mining timing is required before survival-complete status.
- Right-click places a permitted, available block against the selected face.
- Placing checks the player's collision volume and entity conflicts; never suffocate/trap the player through a placement bug.
- Cannot place into occupied solid cells; special blocks/fluid rules must be explicit.
- Survival consumes an item only **after** a successful placement; failed placement consumes nothing.
- Breaking gives drops according to rules and tool capabilities; Creative breaks instantly and does not require resources.
- Changes update block storage, affected chunk meshes (including neighbors at borders), lighting if applicable, save dirty state, sound, particles/UI feedback, and drops.
- Reach limit, target validation, and action rate limits should prevent accidental rapid mutation.

### 4.4 Block and item registries

**Initial solid blocks:** grass-covered soil, dirt, stone, wood/log, leaves, sand, planks, crafting table; water is a later non-solid special block. These names are generic; **textures and iconography are original**.

Each block can define:

- Stable ID, display name, hardness, collision type, transparency/opacity, texture by face, drop table, preferred tool, effective mining tiers, light behavior, optional interaction, and sounds.

Each item can define:

- Stable ID, icon, maximum stack, category, placeable block if any, tool type/stats, durability, consumable behavior.

Registries must not contain duplicated IDs or invalid references; add validation tests.

### 4.5 Inventory and hotbar

- Nine-slot hotbar, number keys 1–9, mouse wheel selection (with reasonable scroll behavior).
- Inventory screen with clear grid and correct stack counts, including empty-slot handling.
- Add/remove/split/merge/swap/transfer transactions respect max stack sizes.
- Picking up item drops adds to inventory if possible; leftovers remain in the world.
- Full inventory never silently deletes collected items.
- Items persist on world save/reload, including selection and tool durability.
- Creative offers access to unlimited building items without polluting Survival inventory accounting; design mode-specific inventory policy explicitly and decide how the persistent survival inventory is preserved on mode switch.
- Inventory interactions must work without pointer lock and resume safely afterward.

### 4.6 Crafting progression

Provide a small set of coherent **originally presented** recipes with familiar functional progression:

- Log → planks; planks → sticks.
- Crafting table from planks; basic wooden tools from planks/sticks.
- Stone tools from stone-like resources/sticks.
- Optional basic furnace, torches, and lighting later.

Specify whether crafting uses a small personal grid plus a workbench grid or a simplified recipe list. Prefer a functional crafting interface over a visually authentic but unreliable grid. Crafting is transactional: verify inputs, consume exactly once, add the result only if space exists, and maintain correct counts on repeated clicking.

### 4.7 Survival systems

- Health and hunger are visible in the HUD and persist across saves.
- Health decreases from defined sources: fall damage, mob attacks, and optionally drowning/environment.
- Hunger drains at sensible configurable rates for movement/activity; healing rules are consistent and documented.
- Death displays clear feedback and an option to respawn at a safe spawn; define item drop/retention policy explicitly (prefer simple documented rule rather than unfinished complexity).
- Player should start with reasonable stats and never immediately die before gaining control.
- Difficulty can remain fixed initially; a full difficulty selection is optional.
- No hunger/health damage in Creative; switching back to Survival restores sensible preserved stats, without exploiting mode toggles to corrupt inventory or damage state.

### 4.8 Creative Mode switching

**This is a user-required capability.** Survival is the initial default. Provide a visible pause/settings menu action to switch modes in the same world; later a shortcut is optional.

- On switching **Survival → Creative**: enable flying, instant mining, no block cost, no health/hunger constraints, and a creative block/item picker.
- On switching **Creative → Survival**: disable flight, restore Survival rules, protect against falling/embedded geometry, and return to the preserved Survival inventory (or a clearly defined fair transition policy).
- World edits are shared and retained in both modes.
- Current mode is saved and restored on reload.
- The player does **not** need to create a separate world to use the other mode.
- No orphaned mining animation, stuck movement keys, or pointer-lock issue during mode transitions.
- Add explicit integration tests for repeated mode toggles, while flying, while paused, with full inventory, and immediately before save.

### 4.9 Day/night, lighting, and audio

- Consistent world-time value with a smooth repeatable cycle.
- Sun/moon directional appearance, ambient brightness change, and readable night gameplay.
- World time persists; pausing or tab sleep must not unexpectedly fast-forward hours.
- Optional torch/emissive blocks can use a lightweight solution; don't attempt expensive full global illumination early.
- Original synthesized or licensed-for-use sounds for footsteps, digging, pickup, placement, menu, damage, and mobs. Silence must be an acceptable fallback; sound can be toggled.
- Browser audio should start only after a user gesture and recover gracefully if blocked.

### 4.10 Trees, water, caves, ores, biomes

- **Trees:** Logs and leaves placed consistently; breaking logs returns usable material.
- **Water:** Initially bounded non-solid water surfaces or volume with sensible movement; expand to fluid propagation only if tests and performance budget allow.
- **Caves:** Carve navigable air pockets/tunnels using seeded 3D noise or deterministic carving, with correct exposed face meshing.
- **Ores:** Generated beneath terrain with depth/distribution rules; tool progression has a purpose.
- **Biomes:** A small, polished set (e.g., plains, forest, desert, hills) with smooth deterministic transitions; avoid abrupt chunk seams.

### 4.11 Mobs and entity AI

Build a small, reliable entity engine before expanding population:

- Entity position/velocity/collision, type, health, behavior state, animation, despawn/persistence policy.
- First passive creature: wander, avoid obstacles/cliffs where possible, react to damage, drop a usable resource.
- First hostile creature: spawn in appropriate circumstances, detect player, pursue, attack with cooldown, take damage, die/drop item.
- Avoid impossible AI promises; simple behavior states and sensible pathing are sufficient for a competition.
- Restrict spawn density and AI update rate for performance.
- Prevent mobs spawning in solid blocks or directly inside player.
- Entity damage and deaths must not duplicate items during updates or saves.

### 4.12 Infinite-world streaming

When initial chunks, physics, and saves are stable:

- Stream chunks around player based on view/simulation distance.
- Generate from seed without visible teleport seams or inconsistent structures.
- Unload out-of-range meshes and inactive entities; retain user edits in durable storage.
- Keep player in a safe loaded area. Avoid walking/falling into ungenerated void while a chunk is pending.
- Prioritize chunk work near the player and in viewing direction; cap work per frame.
- Consider web workers for generation/meshing after correctness is proven, but account for message overhead and race conditions.
- Handle rapid movement, mode flight, teleport/respawn, and view distance changes.

### 4.13 Save/load and world management

Saving is **critical**, not a cosmetic feature. Use IndexedDB for significant world data; localStorage may be used for small preferences/metadata only. IndexedDB is asynchronous and must be designed with versioned schemas, failure handling, and batching.

Store:

- World ID/name, seed, creation/last-played metadata, schema version.
- Changes relative to procedural generation (block edits by chunk, including removals), not every generated block.
- Player position/orientation, mode, health/hunger, inventory/hotbar, selected slot.
- Time of day and relevant entity state if applicable.
- Settings separate from world data.

Requirements:

- Debounced autosave plus explicit save on pause/exit where browser allows; never rely solely on `beforeunload` async work.
- Surface save status and errors; do not claim success until the transaction resolves.
- Atomic or recoverable writes; preserve last good save on interruption.
- On schema changes, provide migrations or a documented safe fallback.
- Reloading must restore builds and player state correctly, even at negative coordinates and chunk edges.
- A corrupt or incompatible save should not crash the whole app; communicate the problem and protect existing data.
- Offer world deletion with confirmation. Export/import backup as a valuable later enhancement.
- Consider browser storage quota and eviction; make limitations clear in the README/UI.

### 4.14 Menus, settings, and accessibility

- Main menu: Play, world list/new world, settings, controls/help.
- Pause menu: Resume, Settings, Change Mode, Save/Exit.
- HUD: Crosshair, hotbar, selected item, health/hunger (Survival), basic tooltips.
- Sensitivity, render distance, sound volume, graphics quality, invert mouse (if feasible).
- Clear loading and failure states rather than blank canvases.
- Pointer lock entered through intentional click; Escape to release and pause.
- Text remains readable at common desktop resolutions; avoid mobile promises unless controls are built.
- Keyboard shortcuts don't trigger when typing in menus/chat.
- Screen readers and keyboard navigation should be supported for ordinary menus where practical; gameplay primarily targets desktop keyboard/mouse.

---

## 5. Performance and correctness engineering

### 5.1 Rendering strategy

- **Never create a separate mesh/draw call for every solid block.** Use per-chunk combined geometry and only visible faces, with a texture atlas or comparable low-draw-call material approach.
- Rebuild affected chunks on mutations; if an edited block lies on a boundary, invalidate the adjacent chunk too.
- Remove/recycle GPU resources when meshes are replaced or chunks unloaded.
- Use frustum culling and appropriate draw distance.
- Greedy meshing, transparent-pass handling, mesh caching, and workers are later optimizations after simple face-culling meshing is correct.
- Prefer pixelated nearest-neighbor filtering for original pixel textures; preserve atlas UV correctness and avoid texture bleeding.
- Device pixel ratio can be capped/adaptive, with user graphics settings.

### 5.2 Performance targets (engineering goals, not guarantees)

- Desktop target: **60 FPS** during ordinary exploration on a typical recent computer; lower-end fallback should remain playable near **30 FPS** through reduced render distance/settings.
- The opening world should appear quickly on a normal connection, with an informative loading UI.
- No sustained frame freezes when crossing chunk boundaries.
- Avoid rising memory/GPU usage after moving far away and returning repeatedly.
- Keep average draw calls, triangle counts, active chunks, rebuild time, and FPS visible in a toggleable debug overlay.
- Measure performance in a production build, not only Vite development mode.

### 5.3 Instrumentation

Provide a small development/debug panel (toggle e.g. F3), showing FPS, frame time, player block coordinates, chunk coordinates, seed, loaded chunks, mesh rebuild queue, draw calls if accessible, and save status. It must be optional/hidden for ordinary players.

### 5.4 Known hard bugs to prevent

- Negative-coordinate chunk floor/modulo errors.
- Missing/duplicated faces on chunk boundaries.
- Underground interiors accidentally rendered.
- Falling through ground when chunks are streaming.
- Rapid consecutive clicks duplicating inventory items or drops.
- Building inside player collider.
- Click on UI accidentally mining a block behind it.
- Sticky keyboard keys after losing pointer lock/tab focus.
- Physics speed changing with frame rate.
- Mouse wheel scrolling browser while pointer locked.
- World edits disappearing after chunk unload/reload.
- Stale asynchronous generation overwriting newer edits or a new world.
- GPU memory leaks when regenerating chunks.
- Flight mode and mode switch causing invalid physics.
- Inventory or crafting loss on full-stack/full-slot edge cases.
- Broken deployed asset paths (works locally but not on Vercel).

---

## 6. Testing strategy

Use the lightest appropriate test tooling for the repository (e.g., Vitest for TypeScript unit/integration tests and Playwright for browser smoke flows if feasible). Do not install a sprawling toolchain without need. Tests should protect high-risk rules, not merely increase test counts.

### 6.1 Unit tests

- Seed determinism across reload and generation order.
- Block registry uniqueness and item/block references.
- World↔chunk coordinate conversion including `-1`, `-16`, `-17`, `0`, `15`, `16`.
- Block get/set, air/solid properties, bounds.
- Visible face masks on isolated blocks and adjacent chunks.
- Inventory add/remove/merge/swap/stack overflow; never negative.
- Crafting consumes inputs exactly once and does not create outputs without capacity.
- Game mode policy switching and saved state.
- Save schema validation and migration.

### 6.2 Integration tests

- Mine → drop → collect → inventory count increases.
- Place → item count decreases → world cell changes → reload retains both.
- Attempt placement overlapping player → fails and consumes nothing.
- Edit at chunk border → both relevant meshes update.
- Toggle Survival→Creative→Survival → original survival inventory preserved, world edits retained.
- Save while in flight → load in Creative, switch to Survival → safe physics.
- Two rapid craft/consume interactions cannot duplicate items.
- Teleport/spawn into newly streaming area does not cause fall-through.

### 6.3 Browser smoke checklist

1. Open game from fresh browser session, no red console errors.
2. Create world; terrain visibly renders with original textures.
3. Click to lock pointer, move, look, jump, sprint; collision works.
4. Mine a block, collect drop, place a block, change hotbar slot.
5. Open/close inventory and pause menu without accidental gameplay input.
6. Switch to Creative, fly/build, then back to Survival in same world.
7. Save, reload page, load same world: builds, inventory, selected mode, and player state persist.
8. Explore to a chunk boundary, modify blocks, leave, return: edits remain.
9. Resize browser; restore window focus; reenter pointer lock.
10. Test production build served locally and public deployment after launch.

Where automated browser tools cannot actually use pointer lock, document a short human QA checklist instead of marking it tested.

### 6.4 Test evidence and definitions

Record in `BUILD_PROGRESS.md` which checks were run, which passed, and which require human verification. Use actual commands and outcomes. Do not hide failing tests by disabling them. A milestone can defer an explicitly optional stretch item, but cannot silently waive required correctness criteria.

---

## 7. Ordered implementation roadmap

**The agent should proceed in this order.** A milestone can be split into more commits. All milestones include documentation and appropriate validation. The order deliberately prioritizes an excellent live demo and a working game before stretch features.

### M00 — Repository and application baseline

**Goal:** Establish an independent, healthy project workspace without touching unrelated code.

Tasks:

- Locate the actual game project root and confirm this is not an enclosing unrelated repository (an earlier `voxel-forge` prototype was created inside a `chipotle-bowl` directory; identify the real game root before touching files).
- Inspect existing files; reuse correct work instead of wiping it.
- Ensure Vite/TypeScript/Three.js app starts; add appropriate scripts for `dev`, `build`, `typecheck`, and `test` as tooling arrives.
- Provide `.gitignore` for `node_modules`, builds, caches, and local secrets.
- Establish README, plan/progress files, and independent Git repository only when safely scoped.
- Ensure clean browser startup, meaningful error handling, reproducible install, and production build.

**Accept when:** local browser shows a functioning app, TypeScript/build passes, repo boundaries are confirmed, and no other project is modified.

### M01 — Three.js rendering foundation

**Goal:** Stable render loop and camera before procedural content.

Tasks:

- Create scene, perspective camera, ambient/directional light, sky/background, resize handler.
- Render one temporary original-color cube.
- Separate app initialization, renderer, camera, and loop enough to grow cleanly.
- Stop animation/clean up resources when unmounting/reinitializing as applicable.

**Accept when:** cube visible in browser, resizing correct, stable frame loop, no console error, build passes.

### M02 — Block data and first chunk

**Goal:** Build a real voxel data model and draw solid blocks efficiently.

Tasks:

- Define block IDs/properties; add air, grass, dirt, stone, plus fourth textured block.
- Implement one chunk with fast block get/set and basic face-culling mesh.
- Generate original 16×16-style pixel textures (procedurally generated by our code or original art files).
- Use a texture atlas or equivalent; correct top/side/bottom mappings.
- Add unit tests for exposed faces and block indexing.

**Accept when:** chunk displays recognizable textured blocks and avoids interior faces; four distinct original block textures exist.

### M03 — Seeded 64×64 terrain

**Goal:** Complete competition terrain requirement.

Tasks:

- Height generation from deterministic seeded noise with hills.
- Layers of grass, dirt, stone; sensible boundaries and spawn terrain.
- 16×16 horizontal chunks and correct stitching across boundaries.
- Implement stable world/chunk coordinate conversion including negatives.
- Temporary overview/orbit camera allowed only until first-person controls arrive.

**Accept when:** same seed yields same terrain, chunk seams invisible, terrain traversable in principle, build/tests pass.

### M04 — First-person controls and collision

**Goal:** Classic walk/look/jump movement with reliable physics.

Tasks:

- Pointer lock, crosshair, WASD, mouse look, sprint, jump, gravity.
- Fixed-timestep character collision with voxel world; grounded and ceiling checks.
- Safe spawn and input reset on pause/blur.
- Add camera settings and debug coordinates.

**Accept when:** player walks/jumps on hills, cannot enter blocks, cannot fall through terrain, diagonal movement normalized, Escape/unlock works, frame rate does not change movement speed.

### M05 — Block targeting, mining, placing

**Goal:** Complete competition dig/build requirement.

Tasks:

- Center-screen voxel selection with visible outline, reach limit, and correct face normal.
- Mine and place blocks; validate placement to avoid player intersection.
- Update mesh and neighboring chunks on edits.
- Initial selectable block palette, click handling, sound/particles optional.

**Accept when:** left-click mines correct target, right-click places against correct face, blocked placement is rejected, all visible changes persist in memory while exploring.

**CHECKPOINT A — Tier 1 playable:** Terrain, controls, dig/build, and four original block textures demonstrably work. Capture a screenshot and a short test procedure.

### M06 — Hotbar, items, and resource drops

**Goal:** Make edits meaningful and enable item management.

Tasks:

- Nine-slot hotbar, selection with number keys/scroll, selected item feedback.
- Basic item registry and inventory with stacking.
- Survival block break emits item drops that can be collected; successful placement consumes selected stack.
- Full inventory and duplicate-click behaviors handled correctly.
- Original item icons or stylized mini-block previews.

**Accept when:** player can mine → collect → select → place, counts stay correct, no duplication/loss, inventory UI doesn't leak pointer clicks.

### M07 — Persistent worlds and basic menus

**Goal:** Protect progress early.

Tasks:

- Simple main/pause menus, world seed/new world/load world.
- IndexedDB persistence for modified blocks and player inventory/position.
- Versioned save format, autosave, clear saving/error feedback.
- Safe fallback on storage failures; tests for edits at chunk boundaries.

**Accept when:** place several blocks, collect items, reload, recover same world/state; no console errors or false success messages.

### M08 — Trees, wood progression, and starter structures

**Goal:** Begin authentic survival loop and satisfy a Tier 2 world feature.

Tasks:

- Deterministic trees (logs and leaves) with cross-chunk correctness.
- Trees produce useful materials; introduce planks/sticks as items and placeable blocks as appropriate.
- Basic biome suitability and safe spawn near trees.
- Add simple original generated texture variations.

**Accept when:** trees generate consistently and can be mined; logs useful, chunk reload retains edits; no floating/misaligned tree seams.

### M09 — Crafting and tool progression

**Goal:** Working crafting as a genuine Tier 3 feature.

Tasks:

- Implement explicit recipe data with at least logs→planks, planks→sticks, crafting table, basic wooden and stone tools.
- Build a functional craft UI and crafting table interaction.
- Apply mining speeds and tool efficiency to appropriate blocks.
- Implement durability if it can be fully tested without destabilizing recipes; otherwise document the scoped tool behavior.

**Accept when:** player can start empty, harvest tree, craft needed materials/tools, mine stone, craft improved tool, and no exploit or failed transaction loses items.

### M10 — Day/night and ambience

**Goal:** Make time-of-day clear and persistent.

Tasks:

- Day/night time progression, sky/ambient lighting, sun movement.
- Save and resume world time; pause handling.
- Sound effects and simple visuals from original sources where available.

**Accept when:** visible lighting cycle works without harming performance and persists on reload.

### M11 — Survival statistics, health, hunger, damage, respawn

**Goal:** Implement Survival as a real mode rather than a label.

Tasks:

- Health/hunger HUD and logic, activity-based consumption, regeneration rules.
- Fall damage and safe death/respawn.
- Food items obtainable through a small coherent mechanism (passive mob drops or forageable resource) so hunger is sustainable.
- Save stats and test death edge cases.

**Accept when:** player can experience hunger/damage, regain health with defined rules, die and respawn safely, and progress isn't accidentally corrupted.

### M12 — Creative Mode and in-world switching

**Goal:** Deliver the user-requested dual-mode game.

Tasks:

- Centralized mode policy; default Survival.
- Creative flight, instant mining, unlimited selection/placement, no health/hunger constraints.
- Pause/settings menu toggle; current mode persists.
- Preserve Survival inventory and world across repeated switches.

**Accept when:** can switch modes multiple times without restarting or duplicating items, and flight-to-Survival transitions remain safe.

**CHECKPOINT B — Complete minimum survival game:** A player can spawn, collect resources, craft tools, build a shelter, survive, switch modes, save, reload, and resume. Favor polish/fixes before any riskier advanced work.

### M13 — Caves, ores, water, and biomes

**Goal:** Richer exploration without breaking terrain performance.

Tasks:

- Deterministic underground caves and mineable ores.
- A limited set of stable biomes with terrain decoration.
- Add water as a coherent, performant block type, with basic player interaction; advanced spreading fluid only if affordable.
- Ensure new generation does not overwrite saved world edits or corrupt old saves.

**Accept when:** caves and ores are visible/navigable, swimming/water rules predictable if implemented, cross-chunk seams absent, old saves migrate/load.

### M14 — Passive and hostile mobs with basic AI

**Goal:** Working Tier 3 mob feature and a more complete survival loop.

Tasks:

- Define entity manager and spawn/despawn/collision rules.
- One passive animal with wandering, health, death, drops.
- One hostile mob with detection, pursuit, attack cooldown, damage/death.
- Time-of-day spawning rules if applicable, sound/visual feedback.
- Cap entity count and AI work; integrate entity persistence policy with saves.

**Accept when:** both mobs consistently behave, can be interacted with/damaged, cannot spawn inside solid terrain, and do not cause severe frame drops.

### M15 — Infinite horizontal world streaming

**Goal:** Tier 3 infinite-world functionality.

Tasks:

- Chunk generation/loading/unloading around player, adjustable render distance.
- Fixed seed generation regardless of order and coordinates.
- Persist edited unloaded chunks in IndexedDB.
- Queue/priority work and avoid main-thread spikes; optimize only with measured evidence.
- Preserve collision safety at generation boundaries.

**Accept when:** player can explore many chunks in positive and negative directions, save edits far away, return to unchanged builds, and sustain reasonable memory/FPS.

### M16 — Polish, accessibility, and performance pass

**Goal:** Maximize judges' game feel, polish, and performance scores.

Tasks:

- Improve responsive movement feel, visuals, UI, menu transitions, textures, sounds.
- Fix collision/input inconsistencies and confusing feedback.
- Optimize meshing, chunk scheduling, GPU resources, loading progress.
- Add controls screen, graphics settings, FPS/debug panel.
- Test on Chrome, Edge, Safari, and Firefox where possible (at minimum two distinct browsers).

**Accept when:** no major visual or gameplay defects in complete end-to-end playthrough; measured performance is stable and configurable.

### M17 — GitHub and Vercel production deployment

**Goal:** Reliable public browser link with documented build steps.

Tasks:

- Verify clean dedicated Git repository and readable commit history.
- Verify `npm run build`; inspect output size and static asset paths.
- Configure Vercel as a Vite/static project with correct build command/output (`dist`, if standard).
- Set up deploy previews/CI if safely configured.
- Check direct public URL from clean browser/private session, including first-time world creation, pointer lock, saving, reloading, and mode switching.
- Add concise instructions and fallback controls in README.

**Accept when:** game is playable from a shareable HTTPS link, not dependent on a local dev server, and core features pass smoke QA on deployment.

**Note:** Start a private preview deployment earlier than M17 if the user has configured/approved it; do not leave all deployment risk until the last day.

### M18 — Optional AI-powered in-game feature (stretch)

**Goal:** Earn AI bonus only if it is robust and deployable.

Possible feature: original guide/villager NPC that answers questions about controls, crafting, and the local world. Prefer a useful bounded feature over generic chatter. Options:

- **Offline deterministic dialogue:** Works everywhere, but may not qualify for an AI bonus by itself.
- **Browser-capable lightweight local inference:** Only after realistic load/performance/privacy checks.
- **Serverless API proxy:** Requires approved external provider, secret management on server, cost/rate controls, and outage fallback; never place provider API keys in client code.
- **Ollama localhost:** Fine for a *local demo only*; a deployed Vercel browser game cannot assume every visitor runs Ollama on their computer. Treat this path as an optional local demonstration configuration, not production functionality.

**Accept when:** feature demonstrably uses AI (for bonus claims), responses are appropriate, endpoint failures do not break gameplay, data/secret handling is safe, and deployed behavior is actually tested. Otherwise defer it and protect the working game.

### M19 — Optional multiplayer (high-risk stretch)

**Only attempt after all core/single-player gates pass** and after choosing/approving a real server/networking architecture. Browser-hosted Three.js frontend + Vercel static hosting alone does **not** create a persistent multiplayer server.

Needed design decisions include authoritative server, rooms, player identity, world synchronization, anti-cheat and conflict resolution, hosting/budget, security, griefing rules, and persistence. Provide a design spike and estimate before implementing. Do not build a broken peer-to-peer demo that compromises core gameplay merely to check a box.

**Accept only when:** at least two external clients can reliably connect, see each other, move/build with consistent shared state, handle disconnect/reconnect, and retain world integrity. Otherwise mark multiplayer explicitly deferred.

### M20 — Final competition hardening and submission

**Goal:** Reliable demo on December 2, 2026.

Tasks:

- Freeze risky feature development with time for bug fixes.
- Execute full browser smoke checklist on the deployed URL.
- Test a cold start, a fresh world, saved world, different browser, and a slower machine/settings profile.
- Verify every claimed scoring feature actually works live.
- Document controls, game name, known limitations, and safe demo route.
- Save an optional local offline development backup and tag a known-good release.
- Prepare a 2–4 minute live path: load world, move/jump, mine, craft, build, show day/night, toggle Creative, fly/build, switch back, reload save, demonstrate a mob/infinite terrain if reliable.

**Accept when:** anyone judging can open the shared link and complete the main game loop with no special setup.

---

## 8. Suggested time and scope management

The competition presentation sets **November 11, 2026** as build day, **November 18** as a technical meeting, **November 25** as no meeting/Thanksgiving break, and **December 2** as the final play-off.

This is an ambitious project for approximately three weeks. Milestones are ordered by dependency, **not guaranteed completion dates**. The agent should work in phases and report progress honestly:

| Window | Focus | Exit criteria |
|---|---|---|
| Nov 11–15 | M00–M05 | Reliable 3D terrain, movement, mining/building, four textures |
| Nov 16–20 | M06–M09 | Inventory, persistence, trees, first crafting loop |
| Nov 21–25 | M10–M13 | Day/night, survival, switchable Creative, richer terrain |
| Nov 26–29 | M14–M17 | Mobs/chunks/performance, deployed public playable game |
| Nov 30–Dec 2 | M18+ only if safe | Demo validation, bug fixes, polish, optional AI/stretch |

If behind schedule, **replan rather than sacrifice stability**. Prioritize the required Tier 1 features, four Tier 2 features, crafting, one reliable mob, and an effectively infinite world before adding multiplayer. Polish and deploy early. The table is a planning guide, not a mandate to merge broken work on a date.

---

## 9. Definition of done: per-feature and per-release

### 9.1 Feature done checklist

- [ ] Behavior is defined and matches player expectations.
- [ ] Works in the running browser; not merely compiled.
- [ ] No relevant console/runtime errors.
- [ ] Correct interaction with Survival and Creative where applicable.
- [ ] Save/reload effects addressed, including versioning where necessary.
- [ ] Unit/integration tests cover high-risk cases.
- [ ] Edges/corners/failure behavior tested.
- [ ] Performance and memory impact checked.
- [ ] UI/controls feedback is clear.
- [ ] README/controls/progress notes updated.
- [ ] A known-good local commit exists if scoped repository allows.

### 9.2 Release done checklist

- [ ] Fresh install and production build succeed.
- [ ] Public link loads without local dependencies.
- [ ] World creation, save/load, and switching modes work.
- [ ] At least one complete Survival playthrough path works.
- [ ] Keyboard/mouse input, pointer lock, pause, and resizing work.
- [ ] No observed data loss or severe frame drops during normal demo.
- [ ] No copyright-protected Minecraft assets, logos, audio, or title.
- [ ] All advertised features tested live; unfinished options are hidden or marked as unavailable.
- [ ] Clear controls and known limitations available.
- [ ] Demo plan and recovery procedure recorded.

---

## 10. Gameplay acceptance scenarios (agent should actually execute or request targeted manual verification)

### Scenario A: First-world entry

Given a clean browser with no save, launch the website, create a seeded Survival world, see loading status, spawn on solid ground, look around and move. No initial fall-through, immediate fatal spawn, blank page, or uncaught errors.

### Scenario B: Basic block building

Face a stone wall, target a block, break it, observe correct drop. Collect it, select a suitable item, place it on an adjacent exposed face. Attempt placement inside the player; it must fail without consuming the item.

### Scenario C: Crafting progression

Spawn without tools, obtain wood from a tree, convert to planks/sticks, craft a usable tool, obtain stone, craft a better tool. Repeated fast clicks must not duplicate output or produce negative resources.

### Scenario D: Save and reload

Place a recognizable three-block structure, change inventory/position, pause/save, refresh browser, load same world, verify structure, player, inventory, seed, and time are intact. Leave and return to an edited chunk; edits remain.

### Scenario E: Mode-switch preservation

Collect items in Survival, switch to Creative, fly above the world and place several blocks, return to Survival, verify the original Survival inventory remains appropriate and world structures persist. Reload and verify current mode; repeat transitions.

### Scenario F: World boundaries and streaming

Walk across multiple chunk borders and into negative coordinates; mine one block on a chunk border, move away until chunk unloads, return and verify the edit. No missing block faces or fall-through.

### Scenario G: Survival damage and death

Take controlled fall or mob damage, observe health change, recover/eat according to rules, die, respawn on a safe cell, continue playing without state corruption.

### Scenario H: Production deployment

Open Vercel URL in a private browser window on another device/browser, create a world, play, save, refresh, and continue. No assumptions about localhost, filesystem paths, Node process, or local Ollama.

---

## 11. Source control, documentation, and release discipline

### 11.1 Git workflow

- Keep the game repository independent. **Do not stage files from a parent unrelated project.**
- Prefer small commits named by feature, e.g. `feat(world): deterministic chunk terrain` or `fix(physics): resolve collision at chunk edge`.
- Commit only after meaningful build/test validation; never commit accidental `.env`, tokens, credentials, `node_modules`, or generated build artifacts.
- Keep `main` playable. Use a feature branch if a large experimental system risks breaking stable play.
- Before any deploy, verify committed contents match the intended game and `git status` is understood.
- Never force-push or rewrite history without explicit authorization.

### 11.2 Progress file format

Create/update `BUILD_PROGRESS.md` using this template:

```markdown
# Chipotle Bowl — Build Progress

Updated: YYYY-MM-DD
Current milestone: Mxx — Name
Last known good commit: <short hash or not yet initialized>
Development status: green / yellow / red

## Completed
- ...

## Tests run
- `npm run typecheck` — passed/failed/not available
- `npm run test` — passed/failed/not available
- `npm run build` — passed/failed/not available
- Browser/manual tests — exact actions and results

## Decisions
- ...

## Known issues / deferred features
- ...

## Next actions
1. ...
2. ...

## Human verification needed
- ...
```

At each checkpoint, summarize user-visible accomplishments in plain language, not just filenames or code diffs. The agent must be able to resume from this file after interruptions.

### 11.3 Architecture decision records

When committing to a significant choice (physics solver, storage format, chunk size, coordinate convention, transparent rendering, mob architecture), write a short entry under `docs/decisions/` explaining: context, decision, alternatives, consequences, and migration considerations. Avoid lengthy bureaucracy for trivial choices.

---

## 12. Deployment and browser constraints

### 12.1 Deployment target

- Vercel serves the compiled Vite frontend from `dist` (with standard project-specific configuration if needed).
- Keep asset URLs compatible with root hosting and Vite's configured base path.
- No local filesystem APIs, absolute developer machine paths, or `localhost` server dependencies in core gameplay.
- If a future backend is added, isolate it behind a configurable endpoint and ensure the game can still run without nonessential AI services.

### 12.2 Browser-specific concerns

- Pointer lock requires interaction and can fail; show a clear on-screen instruction and recovery option.
- WebGL may be unavailable; render an understandable fallback message instead of a blank screen.
- Audio playback may be blocked until user interaction.
- IndexedDB storage can be denied, full, or evicted; explain limitations and avoid claiming saved data is synced across devices.
- Browser refresh should preserve local save but opening the same URL on another device is a separate local save unless cloud sync is later implemented.
- Mobile browsers are not a core target until touch controls are explicitly designed; don't claim universal mobile gameplay.

### 12.3 Security and privacy

- Never embed API secrets in Vite client environment variables; anything shipped to the browser is public.
- Sanitize any user-entered world name used in UI and filenames/exports.
- Never execute untrusted player text or eval dynamic code.
- For AI services, set usage boundaries, privacy notice if needed, server-side credential handling, and robust offline fallback.
- Avoid telemetry or analytics without a concrete reason and permission.

---

## 13. Stretch feature triage and scoring strategy

**Highest confidence points:** Core 40, Tier 2 80, crafting 40, mobs 40, infinite world 40, judges 100 = up to 340 without multiplayer or AI bonus. This is a *potential* score, not a prediction. An AI feature could add up to 30; multiplayer could add 40 but carries disproportionate risk.

Before starting any stretch feature, ask:

1. Is the production build currently stable and fully playable?
2. Are world saving and inventory integrity protected by tests?
3. Will this feature demonstrably function on December 2 from the public URL?
4. Is there enough time to integrate, verify, and polish it?
5. Does it jeopardize existing earned features or frame rate?

If the answer to a safety/reliability question is no, defer and focus on polish, performance, accessibility, and bugs. Judges score game feel and visual polish separately from features.

---

## 14. Original art, naming, and creative identity

The game and project are named **Chipotle Bowl**. Use this original name consistently in player-visible UI, documentation, and deployment metadata. The game may imitate the **mechanical structure** of classic block survival (blocks, mining, crafting, exploration), but must use original visual identity and assets:

- Do not use the title *Minecraft* in-game or its logo/trade dress.
- No redistributed Minecraft resource pack textures, sound samples, mob models, animations, screenshots, or logos as in-game assets.
- Generate our own 16×16 pixel textures (or another coherent pixel scale) for terrain, logs, ores, crafting, tools, and UI.
- Keep a small visual style guide for hues, contrast, block edge readability, and icon style.
- Original mob appearance should be recognizable as a role (passive/hostile) but not duplicate official designs.
- Cite/record provenance for any non-original third-party assets and their licenses; avoid them if unsure.

The goal is for players to say "this plays like classic Minecraft," not "these are copied Minecraft assets."

---

## 15. Agent start command (for a new Codex session)

The user should be able to paste only this instruction after placing this file in the project root:

> **Read `CHIPOTLE_BOWL_BUILD_PLAN.md` in full. Treat it as the project's authoritative specification. Inspect the existing repository and `BUILD_PROGRESS.md` (if it exists), then autonomously implement the first incomplete milestone. Work milestone by milestone: implement, test, fix, update `BUILD_PROGRESS.md`, and continue to the next milestone when quality gates pass. Preserve existing working functionality, original assets, and the dedicated repository boundary. Do not stop for permission after each routine task, but pause for destructive actions, paid services, external publication, or major architecture/cost decisions. Report milestone completions and blockers concisely. Do not claim features complete without validating them in the running browser where feasible.**

### If context is limited

Read this document in sections, then summarize key invariants before editing. `BUILD_PROGRESS.md` is the resumption point. If only a partial session can be completed, implement a safe slice, run its checks, record exact next actions, and leave the build healthy. **Never invent test results or hide unfinished work.**

---

## 16. Final north star

A winning build is not the one with the most files or the longest feature list. It's the one that a judge can open, immediately understand, and enjoy **without technical assistance**. The player should be able to walk into a coherent voxel world, mine, build, gather resources, craft, survive, change modes, and come back later to the same world. Make every added system strengthen that loop. Keep the browser build playable at all times.

**Work deliberately. Validate relentlessly. Keep moving through the milestones.**
