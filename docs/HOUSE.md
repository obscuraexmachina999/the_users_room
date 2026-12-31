# The house: adding a room

The User's room is home. Every other room is static 2D, like the room: a photo with buttons over it, in the same visual
language (`.room`, `.scene`, `.hotspot`, `.room-hud`). Each room is its own module and can be changed or removed
without touching the others.

## The parts

| Part | What it owns |
| --- | --- |
| `js/house.js` | Which room is active, the address bar and history, focus between rooms, keyboard ownership, Esc. |
| `js/rooms/<room>.js` | Only what is inside that room. It registers with the house. |
| `index.html` | One `<section hidden>` per room. Its photo uses `data-src`, so it loads only when the room is first entered. |
| `css/styles.css` | Room styles reuse the room's classes. Add only what is particular to the room. |
| `tests/browser/<room>.test.js` | Tests for the room. |

## Adding one

1. Add the photo under `assets/` (JPEG, about 1600 px wide, no location data).
2. Add `<section class="outside" id="<room>" hidden>` to `index.html`, holding a `.room` with a `.scene`.
   - Give the scene image `src` = the 1×1 placeholder and `data-src` = the photo.
   - Give the room's title `tabindex="-1" data-house-title`.
   - Give its way back `data-house-back`.
   - Give its way straight home to The User's room `data-house-home`.
3. Write `js/rooms/<room>.js`:
   ```js
   House.register({ id: 'radio-room', hash: 'radio-room', el: document.getElementById('radio-room'),
     enter() { /* load the photo from data-src, reset the room */ },
     leave() { /* close anything open inside */ },
     escape() { /* close one thing; return true if something closed, false to let Esc step back */ } });
   ```
   Load it after `js/house.js` (rooms load at the end of `index.html`).
4. Point a door at it: give the door's button `data-house-door="radio-room"`.

## Design rule: one house, one outside world

Every room's artwork has to read as part of the same physical building:

- **Consistent exterior geography.**
- **The satellite dish** is visible from right-facing windows where the sightline permits.
- **Perspective changes** according to each room's position in the house.
- **Consistent weather, nighttime lighting and surrounding buildings.**

Room positions so far: The User's room opens onto the hallway. The Darkroom is the second door on the left, immediately past Door 3. The Stairwell is behind the door at the end of the hallway: you stand at the top of the stairs, looking down to a window with the dish in view.

## The Stairwell

It only shows the AI-generated portfolios (`js/rooms/stairwell.js`). The posters open Meredith, Muse, Midjourney, or everything.

- The bottom of the stairs (`#stairsEnd`) leads to another part of the house, not designed yet. When that room is registered, give the button `data-house-door="<its id>"`. 
- The top of the stairs (`#stairsTurn`) turns you around into the upstairs hallway, even when the stairwell was opened by its address.
- It has no data file of its own. It shows the **pictures** in the Darkroom's **Experiments** collection (`data/darkroom.json`), sorted by AI collaborator.
- To add a card in owner mode: **+ Add a card** (in the corner panel or any portfolio), choose the AI used, the image and a brief description, then save. It joins the Darkroom's private draft; **Review and publish** opens the usual review, where `darkroom.json` must be ticked. "Another AI" keeps the name you type as the record's source and shows the card only under All.
- Every card looks the same (`.ai-card`): name plate, whole image, description. The image is never filtered or cropped.
- To edit, reorder or remove a card: Darkroom → Owner workspace.
- The owner sees draft cards here, marked Draft. Visitors only see published ones. Text-only records stay in the Darkroom.

## How navigation behaves (reversible by design)

- Walking through a door adds one history entry. Back retraces the way in, room by room; Forward walks back out.
- A room opened by its address (`#hallway`) adds no entry, and its way back goes home.
- Only the active room is shown and usable. The rooms behind it are hidden or inert.
- Only the active room gets keys. Home's shortcuts (`/`, `L`, `` ` ``) do nothing elsewhere.
- Esc closes what the room has open, then steps back.
- The way home (`data-house-home`) retraces every door at once. Forward walks back out the same way. A room opened by its address goes home without leaving history behind.
- Coming home focuses the door you left by. If the address names one of the TV's sections, that section opens, with focus on the TV.

## F.U.A. house expansion: prebuild

The Users Room remains the functional foundation. The physical blueprint is imported from F.U.A. House blueprint 1.1.0,
without importing its independent controller, placeholder editors, or private Radio Room assets. The floor plan lives at
`rooms/house-plan.json`; the existing `House.register` controller manages every walkable scene. The legacy hash addresses
`#hallway`, `#stairwell`, `#darkroom`, and the original root remain supported.

- Front exterior → foyer → living room / kitchen / upstairs / basement stairs.
- Kitchen → rear passage → backyard Bizarre Bazaar (vending machine and Westenfell).
- Upstairs: Door 7 = original working Users Room, Door 8 = Darkroom, Door 9 = TV/library,
  Door 10 = Scrap Room. The existing stairwell gallery is the downward angle of the same upper staircase.
- The attic hatch is discovered with the hallway lights off. Discovery is not authorization; no sensitive content belongs here.
- Basement stair door is closed to everyone in the public static prebuild. No private radio imagery, stream URLs or archive contents
  are copied. Owner Mode does not grant access to it; real server-side authentication and authorization are required first.
- Existing published broadcasts, references, forum and shop are reachable through scene objects via their existing sections.
  Vending sales, new social features and any new checkout remain disabled until designed and authorized.

Preview entry: `#exterior-front`. The root address still lands in the original Users Room during prebuild, protecting old bookmarks and workflows.
The image transfer preserves the selected optimized source assets and their provenance metadata. The House repo stays unchanged.
Do not deploy until the visual hotspots, mobile navigation, existing pending room PRs and owner publishing are reviewed.

## Public spaces: exterior circuit and communal room

- The front exterior and rear yard connect via the path around the side of the house, in addition to the front and back doors. The existing rear-passage scene is labeled **The Alley**; its `#rear-passage` address is preserved.
- The communal room has three lazy-loaded views (sofa, table, other side). Views B and C are the optimized House source images from blueprint commit `dd5052a6fd14946c5d7919e9ff7abcd2e30fcbb8`: `living-room-b-1280.webp` (Git blob `3dbcf373424354610dbf2aa2da7251aadcc95072`) and `living-room-c-1280.webp` (Git blob `bb3d450eabe99238670d2bbc7f90e89e419a91ee`). View changes stay inside the same room. The existing forum and On Air functions remain the only content engines.
- The house board opens Fine Print; the discussion table opens the Lobby; kitchen and alley notice boards open Announcements. The communal television control opens the existing On Air screen (no television object is painted into the supplied communal artwork). The attic writing desk and stored papers link to the existing Writing and References sections.
- When a scene opens an existing content section, **Return to the house** goes back to the physical scene. Edit and publish through the existing owner workflow; no new content records, permissions, or checkout are added.
- The chalkboard and culinary recipe collection remain empty until the owner chooses content. The Scrap Room remains exit-only by design. The locked Radio Room is not exposed.

This is an interaction and scenery layer, not a new authentication or publishing system.
