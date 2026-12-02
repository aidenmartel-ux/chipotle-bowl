# Chipotle Bowl

An original browser voxel sandbox, under active development. The current build has a bounded 512 × 512 seeded world with a meadow, a denser tall-tree grove, water basins, caves, villages, a saved day/night cycle, first-person movement and swimming, block mining, gravity-driven drops, an eight-slot hotbar, 24 additional inventory slots, a crafting table and furnace, tools, lanterns, chests, health, hunger, sheep, zombies, beds, and local saves.

## Play online

Open [chipotle-bowl.vercel.app](https://chipotle-bowl.vercel.app/) in a desktop browser tab and select **Enter world**. This is the public play link; Vercel's branch and deployment preview links may require sign-in. Allow the browser to capture the mouse. Press Escape to pause and release it.

## Run locally

Use Node.js 20.19 or newer.

```sh
npm ci
npm run dev
```

Open the local URL Vite prints. Enter a seed and select **Load world** to open that seed's saved world or generate it for the first time. Select **Enter world** and allow pointer lock.

## Current controls

| Action | Input |
|---|---|
| Move / look | WASD / mouse |
| Jump / swim upward / sprint | Space / Space in water / Shift |
| Mine / place | Hold left click / right click |
| Choose hotbar slot | 1–8 or mouse wheel |
| Open / close inventory | E or Escape to close |
| Pause and release mouse | Escape |

WASD follows the camera's horizontal look direction. Looking up or down does not make the player fly. Hold left click to mine; a progress bar appears under the crosshair without a visible hit count. Mining can create a falling block item, so move near it to collect it. Each material stack holds up to 64 items, while tools occupy individual slots. Placement uses one block from the selected hotbar slot; tools and sticks cannot be placed. Press E to release the mouse and open the combined inventory and crafting screen. Left click picks up, merges, or swaps stacks; right click splits a stack or places one item. Click a product icon to preview its recipe in nine boxes, hover for its Spanish name, then click the single output square to craft when ingredients are available. The Manual grid mode still lets you place ingredients yourself. One log makes four planks; two planks make four sticks; four planks make a crafting table. Place the table, then right click it or press E nearby to access the five wooden and five stone 3×3 tool recipes. Holding Space briefly before landing or pressing it just after a ledge still gives a jump.

Low sand basins contain still water. Newly generated version-5 worlds have occasional deeper pockets within existing pond shores; older saved worlds retain their original floors. Walk in to swim; hold Space to rise and release it to sink slowly. Water contact is detected across the player's width, and the view tints teal when the player's head is submerged. Water is passable, and placing a block can replace a water cell. Mining that placed block restores the natural water at that cell. Water does not flow into excavated cells yet.

The world starts at 08:00 on Day 1. One full day/night cycle takes 20 minutes of active play. Sky, fog, and terrain lighting change gradually through dawn and dusk; lanterns help at night. The clock appears in the status line, pauses with the game, and survives reload. Older saves start at 08:00 without losing other progress. Three wool and three planks make a two-cell bed at a crafting table; using it at night advances to morning. Beds are not respawn points yet.

Menus and instructions are English. Block, material, recipe, and tool names are Spanish as an intentional game convention. Recipe search also accepts English lookup names. Wooden tools have 60 durability; stone tools have 132. Matching wooden tools mine three times faster, and matching stone tools mine four times faster. Axe speeds wood mining, pickaxe speeds stone mining, shovel speeds soil and sand mining, and sword clears leaves faster. Stone yields cobblestone only when mined with a wooden or stone pickaxe. Swords can attack sheep and zombies; the hoe awaits farmable soil.

Eight cobblestone around an empty center makes a furnace at a crafting table. Place the furnace and right click it to open Smelting in the same workspace. One cobblestone makes smooth stone; one sand makes glass. Each smelt consumes one charcoal, plank, or log as fuel. Smelting a log with one fuel yields eight charcoal briquettes, which can fuel later smelts. Glass is translucent. One glass, one stick, and one smooth stone make a placeable lantern in personal crafting. Nearby lanterns illuminate blocks; at most eight lights are active. Furnaces do not store a burn timer yet.

At a crafting table, eight planks around an empty center make a chest. Place and right click it to open 16 storage slots. Click a player slot to deposit its stack or a chest slot to withdraw it; right click moves one item. Contents save with the chest's position. Empty a chest before mining it.

Iron ore appears in small seeded clusters within stone from Y 2 to Y 15. Mine it with a stone pickaxe or better to collect it; a wooden pickaxe removes the block without yielding ore. Smelt one ore with one fuel to obtain an iron ingot. At a workbench, three ingots and two sticks craft a pickaxe or axe, while one ingot and two sticks make a shovel. These tools mine their matching blocks faster and have 250 durability. The furnace's iron recipe shows the ore depth and tool requirement.

Nine iron ingots craft a placeable iron block at a workbench; one block unpacks into nine ingots in personal crafting. An iron pickaxe is required to recover the block after mining.

Building recipes now include stone bricks from smooth stone, sandstone from sand, cut sandstone from sandstone, and stone tiles from stone bricks. Nine charcoal compress into a placeable charcoal block and unpack into nine again. Recipe search accepts Spanish names without requiring accent marks; **Available only** filters choices to recipes you can make with your current inventory and nearby station.

Umbral Grove dark logs and leaves have their own block textures and item icons. One dark log makes four planks in personal crafting; a furnace can turn one dark log plus one fuel into eight charcoal. Dark wood can also fuel other smelts.

Every current item has its own original dark pixel sprite in the hotbar, inventory, held-stack display, and crafting recipes. The same sprites are served locally with the game; they do not depend on a remote image service.
Placed blocks use a separate original pixel texture atlas. Logs show bark on all four sides and rings only on the top and bottom. Planks have board seams on both top and sides, and crafting tables have a gridded top and framed sides. Stone tools reuse the wooden-tool silhouettes with a gray palette.

Block edits, inventory, held stacks, falling items, and player position save automatically in this browser. If a held inventory stack has no room when the panel closes, it remains held in the saved inventory and can be put away after space is freed. If a saved position becomes blocked, the player returns to a clear space near spawn while placed blocks remain intact. Saved drops wait safely when their terrain chunk is not loaded. Different seeds have separate saves. If a save is malformed, the game starts a fresh world and keeps a copy of the original in local browser storage before writing new progress; if that backup cannot be written, the original is left untouched and a save failure is shown. Clearing browser site data removes saves and backups. The hotbar has eight slots as requested for this project.
The bottom world layer (y=0) cannot be mined; y=1 is the deepest removable block. At the default seed's spawn, this means about 17 blocks straight down from the surface. Nearby chunks load as you travel; the current world limit is 512 × 512 blocks, and the status identifies its edge. At most 16 chunk meshes are active at once, while generated chunk data stays in memory until the world is closed.

## Checks

```sh
npm run typecheck
npm test
npm run build
```

For real Chrome interaction QA, start the production preview in one terminal and run the browser probe in another. The probe rebuilds before testing:

```sh
npm exec vite preview -- --host 127.0.0.1
npm run qa:browser
```

The browser probe uses the installed Google Chrome application. Override its path with `CHIPOTLE_CHROME_PATH` or the preview URL with `CHIPOTLE_QA_URL` when needed. Chrome DevTools automation cannot synthesize the browser's privileged Escape-to-release-pointer-lock action, so physical Escape remains a short manual check.

The focused water probe uses a seeded natural pond and a separate saved-position fixture for submerged placement, reload, and mining. Run `node scripts/browser-water.mjs` against the same preview URL, setting `CHIPOTLE_QA_URL` if the preview uses another port.

The day/night probe checks the 08:00 and 22:00 views, active time, pause, reload, and older-save compatibility. Run `node scripts/browser-cycle.mjs` against the same preview URL.

The save-integrity probe uses isolated Chrome contexts to check malformed-save backup, seed isolation, active-game reload, worn-tool restoration from the crafting grid, a full-inventory held stack, and drop expiry. Run `node scripts/browser-save-integrity.mjs` against the same preview URL. Furnace smelting is currently an immediate inventory transaction: there is no stored furnace inventory or in-progress burn timer to restore.

The master specification is [CHIPOTLE_BOWL_BUILD_PLAN.md](CHIPOTLE_BOWL_BUILD_PLAN.md). Progress and known limitations are recorded in [BUILD_PROGRESS.md](BUILD_PROGRESS.md). The researched progression and biome plan is in [docs/CRAFTING_AND_WORLD_ROADMAP.md](docs/CRAFTING_AND_WORLD_ROADMAP.md). All terrain textures are generated by this project's own code.
