# Dino World storyboard

## The Cold Light - Approved direction (Michael, 2026-12-14, MIC-143)

The crystal cave on Frostfall is going dark. The fossils, crystals and fire gems on the other islands can wake it.

**Arc:** three islands, three lights, then what sleeps under the ice.

## Build order

Nothing is Built yet.

1. **A Blink on the Ice** (fossil, first light) - Approved
2. **The Violet Light** (crystal) - Proposed, not yet written
3. **The Red Light** (fire gem) - Proposed, not yet written
4. **What Sleeps Below** - Proposed, not yet written

## Scene 1: A Blink on the Ice - Approved

![A light over Frostfall](storyboard/cold-light-01.svg)

- **Where:** the Home Island dock, then the crystal cave on Frostfall.
- **When:** night, 8 pm to 5 am. Any weather; it looks best clear.
- **Trigger:** you step onto the dock after dark.
- **See:** a blue light blinking over Frostfall. Later, a dim cave and a stone ring with three hollows.
- **Hear:** a low hum that fades.
- **Do:** open the menu, pick Snow Island, then Enter Crystal Cave. Set a fossil in the ring. One hollow glows.
- **You keep control:** no cutscene, no timer. You can leave and come back.

**Text**

- At the dock: "Something is blinking on Frostfall."
- At the ring: "Three hollows. One is shaped like a fossil."
- No fossil yet: "Fossils lie on Fossil Island."
- Light placed: "One light wakes. Two are still dark."

## Build steps

Each step is one ticket and can be played on its own. All use shapes and sounds made in code, with no new model or texture files.

### Step 1: The blink

- **Gameplay:** notice the player on the dock at night and remember they saw it.
- **Art:** a blinking light above Frostfall that shows through fog.
- **Audio:** the hum, made with the game's existing sound system.
- **UI:** the dock line.
- **QA:** test by setting the hour.

**Done when**

- On the dock at night, the light blinks and can be found by looking around on a phone.
- The line and hum happen once. The light returns on later nights.
- Nothing shows by day or during mini games.
- Old and new saves both get it.

### Step 2: The dim cave

- **Art:** dim crystals and cave light, and a stone ring with three hollows.
- **Gameplay:** the cave dims once you have seen the blink. A button at the ring.
- **UI:** the two ring lines.
- **QA:** cave test.

**Done when**

- Entering the cave shows the ring, readable in portrait and not blocking the way out.
- Looking at the ring shows the right line, with or without a fossil.
- A player who has not seen the blink finds the cave as it is today.

### Step 3: The first light

- **Gameplay:** set a fossil, stop the blink and remember the light.
- **Art:** the glowing hollow and a slightly brighter cave.
- **Audio and UI:** a chime, the closing line and a note pop-up.
- **QA:** save and reload test.
- **Performance:** check frame rate on a phone.

**Done when**

- With at least one fossil, one tap lights one hollow.
- It is still lit after a reload.
- The fossil stays collected: island progress and rewards do not change.
- Players who found fossils long ago can use them right away.

## Save and code notes

- **Save change (needs sign-off):** two new flags, "blink seen" and "fossil light placed", in the save's existing flag store. No format change. Old saves load as before.
- **Fossils are not an inventory.** The save lists the ones you picked up. Read that list; never remove from it, or fossils reappear.
- **The cave is a short tunnel,** not a room. The ring goes inside it, in front of the dark mouth.
- **The lantern is a glow around the player at night,** not an item you hold.
- **Frostfall is at the bottom of the big map,** so "North" may read wrong. "A Blink on the Ice" would avoid that.
- **Night comes by waiting.** A full day is 6 minutes, and sleeping skips to morning.
