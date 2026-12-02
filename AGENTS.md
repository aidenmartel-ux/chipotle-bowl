# Chipotle Bowl Agent Instructions

## Mission

Maintain a stable, original browser voxel sandbox for the December 2, 2026 AI Forge competition. Correctness, playability, performance, and preservation of player progress take precedence over feature count. Follow `CHIPOTLE_BOWL_BUILD_PLAN.md`, but treat its later milestones as a roadmap rather than permission to destabilize the current build.

## Operating loop

For each task, inspect the relevant implementation and tests, reproduce or define the expected behavior, make the smallest coherent change, and run the relevant checks. Run `npm run typecheck`, `npm test`, and `npm run build` before marking a meaningful slice complete. Perform browser checks when browser tooling is available and distinguish them clearly from automated tests. Update `TASK_BACKLOG.md` and `BUILD_PROGRESS.md` with honest results and a recovery checkpoint.

Continue through approved foundational work without waiting for approval after each routine change. Preserve useful existing code and documentation. Do not claim a check passed unless it actually ran.

## Technical standards

- Use TypeScript, Three.js, and Vite; avoid adding a server requirement to core gameplay.
- Keep changes incremental, modular, and reviewable. Fix root causes instead of masking symptoms.
- Add regression tests for important fixes, including boundary and repeated-use cases.
- Keep world generation deterministic for a given seed and test negative coordinates and chunk edges.
- Keep internal block/item IDs separate from Spanish display names. Menus and gameplay instructions remain English.
- Dispose Three.js and browser resources, bound per-frame work, and avoid unbounded entity or mesh growth.
- Preserve the fixed-step simulation model and keep movement frame-rate independent.
- Reject invalid world edits and inventory transactions atomically; never silently duplicate or lose items.
- Use original code, textures, sounds, art, and branding. Do not copy Minecraft assets or clone code.
- Prefer existing dependencies and browser APIs. Document any necessary dependency addition.

## Current priority order

1. Startup and rendering
2. Deterministic terrain generation
3. Safe player spawning
4. First-person movement and mouse controls
5. Gravity, jumping, and collisions
6. Mining, placement, item drops, and hotbar correctness
7. Browser stability and performance
8. Persistence, only after the foundational play loop is reliable

Do not begin crafting, mobs, advanced survival systems, multiplayer, or other major systems while foundational gameplay remains unreliable.

## Approval boundaries

Request owner approval before changing overall game direction, adding a major gameplay system, replacing a substantial engine subsystem, adding multiplayer or paid services, using credentials, transmitting sensitive information, deleting substantial files/data, performing destructive Git operations, pushing to GitHub, deploying to Vercel, or changing files outside this repository.

Routine scoped implementation, debugging, testing, documentation, and small performance fixes inside this repository are pre-approved. Keep remote operations local-only unless separately authorized.

## Source control and repository safety

This directory is the dedicated repository. Preserve user changes and do not overwrite unrelated work. Never rewrite history, force-push, or use destructive reset/checkout commands without explicit approval. Local commits may be prepared for tested milestones when appropriate, but pushing requires approval.
