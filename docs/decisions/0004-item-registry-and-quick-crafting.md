# 0004 — Item registry and quick crafting

## Context

The block-only hotbar could not safely represent sticks or tools because every inventory entry was implicitly placeable. The owner approved a simple recipe-button interface, familiar wood conversion quantities, five wooden tools, Spanish item/recipe names, and English interface text. Durability and incidental leaf drops are intentionally deferred until the crafting loop is stable.

## Decision

Use a data-driven item registry separate from world block IDs. Block items explicitly map to placeable blocks; materials, tools, and weapons map to no block and therefore cannot be placed. Keep eight hotbar slots plus 24 storage slots.

Use transactional recipe definitions with explicit inputs and outputs. Crafting first simulates ingredient removal and output insertion on a copy of inventory state, then commits only when the entire operation succeeds. The first recipes are one log to four planks, two planks to four sticks, and familiar plank/stick costs for a wooden axe, pickaxe, sword, shovel, and hoe.

Expose recipes as English-interface quick-crafting buttons whose recipe and item names remain Spanish. A failed craft reports missing ingredients or inventory space without consuming anything. A later checkpoint added a placeable table and interactive 2×2/3×3 ingredient grids while retaining these buttons as shortcuts.

## Consequences

Non-block items can no longer accidentally enter world storage. Tool stack limits are already one, and the registry is a stable location for future durability and effectiveness data. The spatial grid now supplements recipe buttons and previews outputs before consumption. Crafted tools are inventory objects at this checkpoint; mining speed, combat, farming, and durability behavior remain separate tested slices.
