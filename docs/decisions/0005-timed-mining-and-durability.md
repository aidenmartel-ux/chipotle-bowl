# 0005 — Timed mining and wooden tool durability

The first wooden tools could be crafted but had no practical effect. Mining was instant, so tool choice had no visible result.

Mining now requires holding left click on the same target. Progress is shown under the crosshair and resets when the player releases the mouse, changes target or tool, or pauses. Matching tools finish mining in one third of the hand time: axe for wood, pickaxe for stone, shovel for soil/sand, and sword for leaves. The hoe has no fabricated use before farmable terrain exists.

Every wooden tool begins with 60 durability. One point is spent only after a matching block is successfully removed; a failed or interrupted attempt does not wear it. At zero the tool leaves the inventory. Stack movement and crafting preserve this value. Save version 1 accepts the optional durability field; older saves without it restore wooden tools at full durability. A short bar and English durability text make wear visible, while item names remain Spanish.

This keeps tool behavior tied to obtainable materials and actual actions. Stone-tier mining drops, hoe farming, and sword combat remain separate slices with their own resources and tests.
