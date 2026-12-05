---
name: gallery-design
description: Design and build the look of someone's Blob gallery, the full-window site their connections walk into (a bar where the bartender brings each project over, a greenhouse, a space station, an arcade, a record shop, anything). Use when they ask for a new gallery look, to redesign, restyle, or animate their gallery, or to make it feel like a place; the gallery skill handles items, publishing, and sharing.
---

# Gallery design

A gallery is a small world built around one idea: **each project is an object in a place, and choosing it brings it to you**. The bar's bottles, a greenhouse's plants, a station's planets, a shop's records. Design that world as a craftsperson would, then build it inside the gallery skill's safety rules, which are not optional.

Read the gallery skill first (`../gallery/SKILL.md`, "Gallery sites: any look, safely"): where the site lives, `build-site.mjs`, what a site may and may not do, and the data it reads (`window.GALLERY`). Start from `../gallery/starter/`, which has no look, only the safe plumbing (data loading, `safeLink`, `safeColor`, `openLink`, `textContent` everywhere): keep that, and design everything else fresh for this person. There are no ready-made looks to copy, on purpose: every gallery should be its owner's own.

## 1. Find the concept (before any code)

Ask one question only if their words leave the place open ("a bar" is enough; "something cool" isn't): offer three concepts in a line each, with your pick first.

Write down, for yourself:

- **The place and its mood**: time of day, light source, materials, one sound if any (a neon buzz, rain, a vinyl crackle).
- **The object** each project becomes, and what of the item sets it: `color` its main color, `glyph` its shape variant (six of them: daisy, tulip, rose, sunflower, bluebell, clover; map each to a variant of your object), `kind` a small mark, `title` its label.
- **The presenter and the reveal**: who or what brings the chosen object forward (a bartender, a robot arm, a conveyor, a librarian, the camera itself), and where the words appear (a speech bubble, a museum placard, a terminal, a sleeve's back). The reveal is the gallery's signature moment: give it a beginning, a middle, and a settle, about 1 to 2 seconds in all.
- **The rest state**: what's alive when nothing is chosen (a blink, steam, drifting dust, a slow pan). Small and constant beats big and rare.

## 2. Art direction

Don't use any other design skill or design system for a gallery (FINE's included): the look comes from the owner's place and these rules alone. Use `blob:media` for pictures or sounds you can't draw well in code (a painted backdrop, a texture, ambient audio). Generated files go **in the site's folder** and load by relative path; never hot-link an image or sound from anywhere.

- **Palette**: three to five colors from the place's light and materials, plus the owner's `profile.accent` as the one glowing or highlighted thing. Item colors must read against it: test the six default glyph colors and a dark and a light item.
- **Type**: one display face that carries the place (from Google Fonts or shipped in the folder) and one plain face for descriptions, 14 to 16 px, 1.5 line height.
- **Depth**: three planes at least (backdrop, the objects' shelf or ground, a foreground the presenter and counter sit in), with shadows and light falling from the scene's light source.
- **Drawn, not clip-art**: inline SVG or canvas you write, CSS gradients and filters, or generated pictures. No emoji as art, no stock illustration look, no Blob UI components in the scene (the gallery is its own world; the Galleries pane is where Blob's look lives).
- **Text in the scene**: titles in the place's own idiom (a label, a placard, a spine), never a floating UI chip.

## 3. Interaction

- **Hover / focus**: the object lifts, glows, or turns, and a small plate shows its title and tagline. Every object is a real `<button>` with an `aria-label`, reachable by Tab, chosen by Enter, with the same effect on `:focus-visible` as on hover.
- **Choose**: the presenter moves to the object, takes it, brings it to the front; the words appear only once it lands. Ignore clicks during the move; choosing the same object again, its put-back control, or Escape returns it.
- **The words**: title, tagline, the whole description (typing it out is fine if it finishes within about 2 seconds), tags, and **Open the demo** only when `safeLink(item.demo_url)` is non-empty.
- **Drafts**: items with `draft: true` (the owner's preview only) look faded and say "draft" on their plate.
- **Empty and many**: an empty gallery still looks like the place, with one line saying it's empty; up to 24 items fit without overlap (a second shelf, a wider orbit, scrolling sideways).
- **Motion**: transforms and opacity, not layout; `requestAnimationFrame` or the Web Animations API; everything off or instant under `prefers-reduced-motion`. Sound only after a click, with a mute control, never on load.
- **Light on the visitor's computer**: a gallery runs on your friends' machines. Draw a frame only when something moves (or at 15 to 20 frames a second for idle life), stop entirely while the tab is hidden, cap the pixel ratio at 1.5, keep WebGL shadows to one light at 1024 px or less, and never run timers or polling (`setInterval`) — react to `resize` and input instead. Check it idles quietly: an untouched gallery should barely use the CPU.

## 4. Build

1. `node ../gallery/scripts/build-site.mjs --dir <work dir> --preview` (add `--fresh` to start over from the plain starter), in a folder in the user's working folder that isn't hidden, such as `<working folder>/gallery-work-<session>/site`.
2. Write `index.html` (a `<title>`, `<meta charset="utf-8">`, the viewport tag, `gallery-data.js` loaded before your script), `style.css`, and `app.js`, each its own write, each under about 300 lines; split a big scene into modules. Libraries only from cdnjs, jsDelivr, unpkg, or esm.sh at a pinned version (three.js for 3D: `https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js`); fonts from Google Fonts.
3. Set your own `body` background and every color, so the site looks the same in Blob's light and dark themes. Fill the window: `100vh`, no page scroll unless the place scrolls sideways.
4. Never: `innerHTML` or `insertAdjacentHTML` with item words, `eval`, `new Function`, `blob.call`, `blob.complete`, `fetch` or links to other sites, `iframe`, `form`, or anything the gallery skill's checks refuse. `window.blob?.open?.(link)` for Blob links is the one call to Blob a gallery makes.
5. Run `build-site.mjs` again: it checks every file and saves the preview. Fix what it finds by changing your code, never by loosening a check.

## 5. Look at it, then show it

- `blob space check <work dir>` for errors; then serve the folder on this computer and open it in your browser at 1440×900 and at 390×844. Screenshot at rest, mid-reveal, and settled; hover an object; Tab to one and press Enter; press Escape. Open the demo button on an item that has one.
- Judge it as its visitors will: does it read as the place at a glance, does each object say which project it is before you click, does the reveal feel worth clicking for, is every description readable? Fix, and look again.
- Tell the owner it's ready under **Galleries › My gallery › Walk in (preview)**, with one screenshot of the reveal, and that the shared version changes when they publish (the gallery skill).
- Never add a look to this plugin as a template; it lives only in its owner's Space.

