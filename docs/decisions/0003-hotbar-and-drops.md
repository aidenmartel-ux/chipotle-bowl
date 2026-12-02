# 0003 — Eight-slot hotbar and physical drops

## Context

The initial four-block palette placed unlimited blocks. The user requested eight hotbar spots and more physical behavior. The earlier master plan suggested nine spots, but the user's newer instruction sets the current project rule at eight.

## Decision

Use eight slots with stack counts capped at 64. Number keys 1–8 and the mouse wheel select a slot. Mining creates a block item that falls under gravity and rests on solid terrain; nearby pickup adds it to the hotbar. A full hotbar leaves the item in the world. Successful placement consumes one selected block. Character movement follows the camera's horizontal heading; brief coyote time and jump buffering improve ledge and landing behavior.

## Alternatives and consequences

Instantly adding mined blocks would be simpler but skip the requested physical resource loop. A full inventory screen, crafting, and persistence are deferred. One mesh per visible drop is acceptable for this prototype; many abandoned drops may eventually need instancing or a lifecycle policy. All state is still lost on reload until the save milestone.
