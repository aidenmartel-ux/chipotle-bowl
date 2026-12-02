# 0001 — World grid and first render scope

## Context

The opening terrain must be repeatable, seam-free across 16-block chunk borders, and usable by later physics and editing systems.

## Decision

X/Z are horizontal, Y increases upward. A block at integer `(x,y,z)` occupies `[x,x+1) × [y,y+1) × [z,z+1)`. Chunks are 16 × 16 horizontal cells with an initial bounded height of 48. Negative world coordinates use floor division and nonnegative local modulo. Terrain uses a seed-derived simplex noise function sampled in world coordinates. The first preview loads 4 × 4 chunks up front, then combines visible faces into one mesh per chunk.

## Alternatives and consequences

A mesh per block would be simpler but cause excessive draw calls. Infinite streaming is deferred until edits, collision, and persistence are stable. The height bound will need migration or vertical subchunks before deep caves. The renderer reads world data and never owns block state.
