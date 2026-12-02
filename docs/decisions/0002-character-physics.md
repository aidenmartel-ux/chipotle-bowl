# 0002 — Fixed-step character collision

## Context

First-person movement needs predictable speed, reliable ground/ceiling collision, and a path toward Survival and Creative rules.

## Decision

Simulation runs at 60 fixed steps per second with a bounded accumulator. The player uses a 0.6-wide, 1.8-high axis-aligned body and a separate 1.62-high eye position. Movement is split into small steps and resolved on each axis against authoritative voxel data. Pointer unlock and window blur clear input. The initial player is constrained to the generated 64 × 64 region.

## Alternatives and consequences

A general physics engine would add weight before voxel-specific movement rules are known. A swept capsule may improve stair and corner feel later, but the current AABB is simple to test. Movement beyond the loaded region is constrained until chunk streaming is safe. Browser pointer lock still needs hands-on verification, because headless Chrome rejected it inconsistently.
