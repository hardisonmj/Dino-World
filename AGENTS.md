# Dino World: notes for anyone working in this repo (Claude, Codex, humans)

Browser 3D dinosaur game, Three.js, plain JavaScript, no build step. `index.html` is the game; `vendor/` holds Three.js; `assets/models/` holds the dinosaurs. Merges to `main` deploy to Netlify automatically (https://dino-world-cqfo.netlify.app). Work is tracked in Linear (project "Dino World"). **Michael owns the game.** His stand-in (`.claude/agents/owner-proxy.md`) reviews and merges everything short of MAJOR; Michael approves the rest.

## Workflow
- One Linear ticket → one branch → one PR. Branch names come from the Linear ticket.
- Ask Michael first before: changing the stack or adding dependencies, removing a major feature, irreversible architecture changes, paid services, changing the vision or tone, adding ads.
- **Story:** the Storyboard lead (`.claude/agents/storyboard.md`) owns `docs/STORYBOARD.md`. Once Michael approves a direction, feature tickets serve it. Bugs and performance work never wait for a scene.
- **Weekly review:** `.claude/agents/team-reviewer.md` scores each role 0-100. Below 70 means fire and rehire, which Michael approves.

### Change control
- **MINOR**, inside one system: proceed.
- **MODERATE**, touches several systems: write the plan on the ticket, then build.
- **MAJOR**, architecture, save format, gameplay direction, vision or tone: get Michael's approval, then build.

## Keep it lightweight (every pass, MIC-114)
The game should stay as small and fast as possible with no loss of quality. On every ticket, before opening the PR:
- Remove what the change replaces: dead code, duplicate systems or CSS, unused assets and unused `vendor/` files. Don't leave the old version behind.
- Don't grow `index.html` or `assets/` beyond what the feature needs. Prefer reusing an existing system, model or texture over adding one.
- A new asset must be as small as it can be without a visible loss (compress models and textures, check on a phone). Adding a dependency still needs Michael's OK first.
- Put the footprint in the PR description: `Footprint: index.html X KB (+/-N), assets/ Y MB (+/-N)`. Measure with `wc -c index.html` and `du -sh assets`.
- Quality comes first: if a size cut changes how the game looks, feels or runs, don't ship it without Michael seeing screenshots.

## Definition of done (QA + UAT, MIC-64)
A change is ready to merge only when all of these are true:
1. **Tests:** the **QA / Game tests** GitHub check is green. New behavior comes with a test in `tests/`.
2. **Phone check:**
   - **MINOR** changes that don't touch graphics, controls, loading or saving: a green **iPhone emulation (WebKit)** check is enough (Safari's engine at iPhone size, not a real phone).
   - **Everything else**, or when unsure: the PR preview loads on a real iPhone, with screenshots of the changed scenes (BrowserStack), or Michael checks it on his own iPhone.
3. **UAT sign-off:** the UAT Specialist (`.claude/agents/uat-specialist.md`) tested the acceptance criteria independently and posted **UAT: PASS** on the Linear ticket and the PR.
4. **Merge:** by Michael or his stand-in (see `owner-proxy.md`).
5. **After merge:** the **Live site smoke test** check on `main` is green.

## Running the tests
```
npm ci
npx playwright install chromium       # once
npm test                               # full suite against a local server
npm run test:live                      # smoke test against the live site
BASE_URL=https://deploy-preview-NN--dino-world-cqfo.netlify.app npx playwright test   # a PR preview
```
Tests live in `tests/`. `tests/game.js` has the helpers. Wait on game time (`waitGame`), not real time: CI's software GPU runs the game slowly.

## QA hooks and scene links
With `?qa` in the URL the game exposes `window.__qa` (state, teleport, set the hour, enter/leave rooms, stick input, world integrity `check()`). Scene links jump straight to a place: `?qa&scene=cabin&hour=10`, `?qa&scene=shop.door&hour=23`, `?qa&scene=village`. Players never see any of this without `?qa`.

Save/load hooks (MIC-83): `__qa.save()` saves now and returns the player snapshot, `__qa.saved()` reads the stored save, `__qa.restored()` says whether the last load put you back where you saved, `__qa.progress()` summarizes stars/eggs/items/quests/time, plus `dive()`, `diving()` and `ride()`.

## Architecture notes
- Buildings with `room:{...}` in their definition are "bigger on the inside": an empty shell in the village plus a larger room built east of the map (x > 900). Doors are portals for the player and NPCs. See `buildRoom`.
- On-foot movement tuning lives in `WALK` / `MOVE` near the main loop.
- Home island (MIC-84): `HOME` / `WILD` split the island list (home is last, so older island indexes never change; its decoration uses its own seed). A fresh save starts inside "Your Cabin" (`homeInit`, `startInCabin`); leaving is locked (`S.home.locked`) until the tutorial, and for now the lock lifts on the first step outside. Older saves are never locked. `homeTick` keeps wild dinos off the island. With `?qa` the new-game start is skipped unless the link has `&newgame`; `__qa.home()`, `__qa.travel(name)` and `__qa.interact()` help tests.
- Saves: `persist20()` writes `S` to localStorage (with a backup and checksum). The player's spot lives in `S.w20.pl` (`playerSnap()` / `restorePlayer()`). Riding, diving or swimming are restored as a safe on-foot spot on land. Nothing is saved while `window.__mgActive` is set (mini games).
