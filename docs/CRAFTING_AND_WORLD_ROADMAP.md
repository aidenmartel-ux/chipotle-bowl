# Crafting and world growth plan

Updated: 2026-11-18. This is a design and dependency plan, not a claim that every listed feature is implemented.

## Current, playable progression

Mine a tree for `Tronco`. Personal 2×2 crafting gives `Tronco ×1 → Tablones ×4`, `Tablones ×2 → Palos ×4`, and a square of `Tablones ×4 → Mesa de trabajo ×1`. Place the table and use it within three blocks to make five wooden tools in the 3×3 view. A wooden pickaxe mines stone into `Adoquín`, which combines with sticks at the table to make five stone tools or, in an eight-block ring, a furnace. Right-click the furnace to smelt cobblestone into smooth stone or sand into glass, consuming one plank or log as fuel per output. Inventory, crafting, and smelting share one screen. Product icons preview their patterns without spending resources; clicking the single output square performs an atomic conversion. Manual grid mode retains movable ingredients and exact output matching. Unspent manual ingredients return to inventory on close when space exists, or stay in the grid for recovery.

## Research and design rules

Official [Minecraft crafting guidance](https://www.minecraft.net/en-us/article/how-craft) describes the same early conversion of one log to four planks and four planks to a crafting table. Its [getting-started guide](https://www.minecraft.net/en-us/article/how-minecraft) distinguishes the personal 2×2 grid from the table's 3×3 grid and uses a pickaxe pattern as an example. These quantities and structural ideas are useful for readable progression. Chipotle Bowl will keep its own item art, block textures, biome layout, interface, and later recipe choices.

The official [dark forest biome guide](https://help.minecraft.net/hc/en-us/articles/360046470431-Minecraft-Types-of-Biomes) describes a dense canopy. The [old-growth taiga article](https://www.minecraft.net/sv-se/article/around-block-old-growth-taiga) provides a reference for tall conifers. **Umbral Grove** has denser broadleaf and tall conifer silhouettes beyond the spawn clearing, plus distinct charcoal-brown trunks and muted blue-green foliage. Warm soil patches and small clearings remain visual goals. Existing spawn safety and block readability must remain intact.

## Connected item graph

Each new node needs a source, a recipe or acquisition rule, a useful action, a Spanish name, and an original readable icon. Start with one tier at a time.

| Slice | Obtain | Craft or use | Gameplay purpose |
|---|---|---|---|
| Implemented wood | Trees → logs → planks → sticks/table | 2×2 materials/table; table 3×3 wooden tools | Establishes a complete first loop |
| Implemented grove wood | Umbral trees → dark logs and leaves | One dark log → four planks, or one dark log plus furnace fuel → eight charcoal; dark logs also work as fuel | Gives the biome a distinct, useful harvest without splitting the tool chain |
| Implemented stone | Stone mined with a pickaxe → cobblestone | Stone pickaxe/axe/shovel/sword/hoe using existing stick patterns | Faster, 132-durability tools and a placeable resource |
| Implemented furnace first pass | Eight cobblestone around a center gap | Instant smelting with plank/log fuel; cobble → smooth stone, sand → glass | First transformation station and new building materials |
| Light and fuel | Implemented: log plus one furnace fuel → eight charcoal; charcoal fuels smelting | Later: charcoal + stick → torches after a non-cube torch render and interaction design | More fuel from gathered wood; future cave lighting ingredient |
| Storage and building | Planks, sand, stone, charcoal | Implemented: chest, translucent glass, stone bricks, sandstone, cut sandstone, stone tiles, and reversible charcoal block. Later: stairs/fences/doors after collision and placement rules are designed | Gives gathered resources visible uses |
| Metal | Implemented: iron ore mined with stone pickaxe → smelted ingots → iron pickaxe, axe, shovel, and reversible iron block | Later: combat/farming iron tools and armor; furnace still requires fuel | Usable second progression tier and compact building stock |
| Farming later | Seeds and suitable soil | Hoe tills dirt; seeds grow crops; crops make food | Gives hoe a real role before adding it to progression expectations |

The stone tier distinguishes raw stone from the mined drop: hand mining removes stone but yields no item. Tool durability has persistent state. Furnace smelting currently happens in one atomic inventory transaction, so there is no in-progress burn or output state to save; a timed furnace will need persistent per-block state. Glass has its own translucent mesh group, and one glass, one stick, and one smooth stone make a placeable lantern. At most eight nearby lantern lights are active. Eight planks make a 16-slot chest at a crafting table; storage is tied to the placed block and saved with the world. Seeded iron ore occurs below Y 16; a stone pickaxe collects it, a furnace makes ingots, and the workbench makes 250-durability iron pickaxe, axe, and shovel. A sword currently clears leaves faster; combat needs real targets and a safe damage contract. Saplings and incidental sticks from leaves can follow when tree regrowth and drop balance are designed.

## Spatial crafting behavior and remaining refinements

The manual grids match spatial patterns, including translation where the larger grid permits it. Moving one log into a cell shows four planks before taking them. Taking the output consumes exactly one of each occupied ingredient, and inventory capacity is checked before consumption. The icon-led recipe view uses the same atomic inventory transaction when its output square is clicked. Closing returns unconsumed manual ingredients atomically when space permits; a full inventory leaves the grid intact. Output pickup requires table proximity for 3×3 recipes. A repeated-craft action and richer recipe hints can follow after a full desktop playthrough.

## Larger world approach

The current world is a finite 512×512 area. Terrain and tree placement derive from the seed and world coordinates. A 4×4 window of nearby chunk meshes follows the player, while generated chunk data remains in memory up to a fixed 1024-chunk maximum. Versioned local saves keep edits and inventory across reloads. Tree cells have stable keys so moving across a seam does not regrow a mined tree. Chrome has crossed one negative chunk boundary; the next performance step is to budget generation and meshing across frames and measure boundary frame time and memory on the target machine before increasing the world limit. Far-edge traversal and restored edits beyond the opening region need more browser coverage.

Shallow seeded basins now contain still water. Players can enter, swim upward with Space, sink when released, and leave the shore. Water face culling works across chunk seams, and placed blocks can replace water cells. Fluid flow into new excavations remains future work. A saved 20-minute day/night cycle now changes sky, fog, and terrain lighting while keeping lanterns useful after dark; time pauses with play. Beds still depend on an obtainable wool source and use three wool plus three planks; sleeping should then safely advance time. Animals can provide wool and food after spawn/despawn limits exist. Hostile mobs (including original equivalents of creepers and zombies) require damage, combat, and safe spawn rules. These later entity and sleeping systems are staged plans, not current features.

## Sequence and gates

1. Complete a full tree-to-table-to-tool playthrough in a normal desktop browser and fix any discovered defects.
2. Extend browser coverage to a restored edit beyond the opening region and test long-distance traversal.
3. Run the full stone progression in a normal desktop browser; investigate any discrepancy with the automated rule tests.
4. Refine Umbral Grove textures and clearings while checking spawn and chunk seams.
5. Schedule chunk generation/meshing across frames if target-machine profiling shows a boundary hitch.
6. Extend the first furnace pass with lighting, storage, and then metal/farming chains once their inputs and uses are fully connected. Follow with water, time/sleep, animals, and hostile mobs in dependency order.
