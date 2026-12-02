---
name: gallery
description: Turn any project the user is working on into an item for their Blob gallery, safely, and set up, publish, or sync Galleries (the Galleries page in the sidebar, where people connected on Blob show each other select projects and demos). Use when they ask to add a project or demo to their gallery, show something off to their connections, publish or share their gallery, refresh or sync galleries, or set Galleries up.
---

# Gallery

Galleries is a pane in Blob's sidebar (the `galleries` mod, in the user's my-mods plugin), where each person's items, audience, and publishing live. The gallery itself is a **site of its own**: any HTML, CSS, and JavaScript, saved as an app in their Space and opened in a full tab. There is no default look: each person's gallery is designed for them with the gallery-design skill, starting from `starter/`, a plain page with only the safe plumbing (reading the data, `safeLink`, `safeColor`, text-only rendering); a person can ask for any other look, and you build it. Each person publishes their gallery as a page shared view-only with exactly the people they chose, with their site shared the same way. Their connections' Blobs copy the items in, checked field by field, and check every file of the site before the pane opens it.

Scripts are in `scripts/` beside this file (Node 20, no packages). Run them with `node <this skill's folder>/scripts/<name>.mjs`.

| Script | What it does |
| --- | --- |
| `setup.mjs --name "Their Name"` | Makes the five tables in a private Galleries page and their profile. Once. |
| `add-item.mjs draft.json [--project DIR] [--demo-dir DIR] [--check]` | Cleans and leak-scans a drafted item; adds it as a draft only if clean. |
| `build-site.mjs --dir DIR [--preview]` | Builds their gallery site in DIR (from the Space, else a template), writes its data, checks every file, and saves it. `--preview` is their private copy with drafts. |
| `publish.mjs [--dry-run] [--site-dir DIR]` | Writes approved items to their gallery page, rebuilds the shared site from approved items (with `--site-dir`), and shares both with their audience. |
| `build-hub.mjs [--dir DIR]` | Builds the person's Galleries website (their own private Space app, `hub/`): a collapsible sidebar of everyone whose checked gallery is shared with them, each person's projects in one consistent layout, their designed gallery a click away, and what's been updated. `sync.mjs` runs it after each sync. |
| `sync.mjs` | Adds their Blob contacts to the audience list and copies in galleries shared with them. |

## The safety model, which every step keeps

1. **Nothing executable crosses between people.** An item is plain words, a few checked choices (kind, glyph, color), and one link. The page draws them as text and SVG made by the mod itself; never put HTML, Markdown, scripts, images by URL, or an App part in an item or in the mod.
2. **Links only to Blob items or a short list of hosts.** `blob-cloud:artifact/…` or `blob-cloud:table/pages/record/…` (opened under Blob's own sharing), or https on youtube.com, youtu.be, vimeo.com, loom.com, github.com, blob.new. Anything else is dropped by the scripts and refused by the page.
3. **Identity comes from Blob.** A shared gallery's owner is the Personal Blob says the page lives in, never the name it gives itself; the page shows that email under every peer's name. Galleries from people the user doesn't follow are held as pending with nothing copied in.
4. **The owner approves exact words.** The skill adds items as `draft` only. The owner's Approve on the Galleries page stores a fingerprint of the item's words; publishing skips any item whose words changed since. Never set `status` to `published` or write `approved_sig` yourself.
5. **Private stays private.** Only name, headline, bio, theme, accent, and each item's public fields are ever published. `withheld`, `scan`, and `private_terms` never leave the user's tables.
6. **Every share is the user's ask.** Publish runs a dry run first, shows who it shares with and which demos it opens up, and goes ahead on their yes (a press of Publish on the page counts as asking to publish, not as a yes to a plan they haven't seen).

## Gallery sites: any look, safely

A gallery site is a static site, never an app with a server. Blob serves each one on a host of its own and lets it load only pinned CDNs (cdnjs, jsDelivr, unpkg, esm.sh) and Google Fonts, sending nothing anywhere else; `build-site.mjs` (for the owner) and `sync.mjs` (for each viewer) check the rest, and both refuse a site that fails:

- No `blob.call` (it would read the owner's records for whoever looks), no `blob.complete` (it would spend the viewer's model credits), no other name for `window.blob`, no `eval` or `new Function`.
- No links to sites outside the CDNs and the demo hosts; no `iframe`, `object`, `embed`, or `form`.
- No `.env`, keys, databases, source maps, `.git`, `app.json`, or `server.*`; no secrets or private terms in any file (the owner's Never publish list and the project's `.galleryprivate`).
- Project words come only from `gallery-data.js`, which the script writes from approved items (the preview adds drafts, marked `draft: true`). The page puts them on screen with `textContent` or SVG text, never `innerHTML`, and opens a demo only through the same link check as `starter/app.js` (`safeLink`): Blob links with `window.blob?.open?.(link)`, the rest in a new tab with `noopener`.

**To design a new look, use the gallery-design skill** (beside this one), which covers the concept, art direction, and interaction, and builds with the steps below.

**To build or change one:** work in a scratch folder in the user's working folder, not hidden and not in your Space folder, such as `<working folder>/gallery-work-<session>/site`. Run `node scripts/build-site.mjs --dir <it> --preview`, which opens their preview from the Space into it (or the plain starter when there's none; `--fresh` starts over from it). Change the files for the look they asked for: rewrite `index.html`, `style.css`, and `app.js` freely (canvas, three.js from a CDN, sound files in the folder, anything static), keeping the rules above and the starter's plumbing, and reading `window.GALLERY` (`{profile: {name, headline, bio, accent}, items: [{title, tagline, description, kind, tags, glyph, color, demo_url, draft?}]}`). Every item must be reachable by keyboard and say its title, tagline, and description somewhere, and the scene must fit a full window (100vh) at desktop and phone widths. Run `build-site.mjs` again to check and save, look at it with `blob space check <dir>` and in your browser at 1440×900 (click an item through its whole interaction), then tell them it's ready under Galleries › Walk in (preview). The shared site changes only when they publish (`publish.mjs --site-dir <dir>`, which builds from approved items only); build the shared one from the same files.

## Turn a project into a gallery item

1. **Ask what's off-limits first, in one question, unless they already said:** client or employer names, codenames, unreleased features, data, numbers, anything under NDA. Add standing terms to their Never publish list (`gallery_profile.private_terms`, one a line; append, don't replace) and project-only terms to `<project>/.galleryprivate` (one a line, # for comments), which `add-item.mjs --project` reads.
2. **Read only what describes the project:** its README, docs, package metadata, the app's visible screens. Skim the code only to understand what it does. Never copy code, configuration, prompts, schemas, data, internal URLs, file paths, people's names, or numbers from private data into the item.
3. **Write the item for a curious outsider:** what it is and why it's interesting, not how it's built inside. Draft JSON:
   ```json
   {"title": "≤60 chars", "tagline": "≤120 chars", "description": "≤700 chars, plain sentences",
    "kind": "app|demo|design|research|code|writing|other", "tags": "up to five, comma separated",
    "glyph": "daisy|tulip|rose|sunflower|bluebell|clover", "color": "#rrggbb",
    "demo_url": "", "withheld": "what you left out and why (private, for the owner)"}
   ```
   Save it in a scratch folder named for your session, not a bare `/tmp` name.
4. **A demo, when they want one, is something to look at, never the project itself:**
   - A recorded walkthrough (the demo-video skill) or screenshots, saved as a Space file; or a public YouTube, Vimeo, or Loom link they give.
   - A live demo only as a separate showcase build in the Space (the apps skill) running on made-up sample data, with no keys, no calls to their private services, no source maps, and nothing it phones home to. Never publish the working project's app as its demo.
   - A public GitHub repository only when it already is public and they want it linked.
   Pass the showcase build's folder as `--demo-dir` so its files are scanned too, and use its `blob-cloud:artifact/<itemId>` link (listSpaceItems gives it).
5. **Check, then add:** `node scripts/add-item.mjs draft.json --project <dir> [--demo-dir <dir>]`. It refuses on keys and tokens, emails, phone numbers, IPs, paths, internal hosts, connection strings, private terms, and links to hosts not allowed, and, in a demo build, on .env and key files, `.git`, and source maps. Fix each finding by rewriting or removing the words (never by weakening the scan) and run it again.
6. **Tell them it's in Galleries as a draft**, in a line: what it says, what you left out (from `withheld`), and that it goes live once they press Approve on it in Galleries › Edit and then Publish changes.

## Deleting an item

In Galleries › My gallery › Edit, Delete (pressed twice) marks an item deleted, which takes it out of every list at once; the next `build-site.mjs` or `publish.mjs` deletes its record for good (it can still be restored from the table's history in Blob for 30 days). To delete one from chat, set its status to deleted and rebuild, or delete the record directly with the user's say-so.

## Set up

When `gallery_profile` doesn't exist: `node scripts/setup.mjs --name "<their name>"`, then `node scripts/sync.mjs` to add their Blob contacts to their gallery list and check for galleries shared with them (each starts as not seeing their gallery). Tell them Galleries is in the sidebar and that nothing is shared until they approve an item and publish.

## Publish

1. `node scripts/publish.mjs --dry-run`. Show them, briefly: the items going out, any waiting for approval or held back by the scan, who the page will be shared with or unshared from, and which Space items (demos) will be shared view-only with those people.
2. On their yes, `node scripts/publish.mjs --site-dir <scratch folder>` (the folder holding their gallery site; leave the flag out when they have none). It writes the page `"<Name> · Blob Gallery"` in their Private, shares it at Can view by email with each person switched on under Who sees it (the share emails them), stops sharing with anyone switched off, shares each demo item at view without lowering anyone's access, and notes the result on the profile. Report who it went to in one sentence, and any errors (a person with no Blob account can't be shared with).

## Two ways to look: in Blob and on the web

- **In Blob**: Galleries in the sidebar. Cards show **Updated** when what someone published changed since you last opened theirs (sync stores a fingerprint of their profile, items, and site version in `gallery_peers.content_sig`; opening it writes `seen_sig`).
- **On the web**: the Galleries website, a private app in the person's Space at its own address (`gallery_profile.hub_url`), which they open in any browser signed in to Blob, or with Website in Galleries. It lists the same checked data, and keeps what's been seen in the browser too. Someone's designed gallery can't be embedded in it (Blob serves each site on its own address and won't let one frame another), so Walk into their gallery opens it in its own tab, or in Blob's view when the website is open in Blob.
- Neither view runs another person's code inside your own pages: the website and the pane show their words as text, and their site runs only at its own address.

## Inviting someone

When the user asks to invite or request someone's gallery, the default is a short note through their Blob (messageBlob) that they should make a Blob gallery, with the plugin to install, `github.com/KingPhrog/blob-galleries`. Don't ask them to share theirs with the user unless the user says so.

## Sync

`node scripts/sync.mjs`, from a person's own session (shared pages reach only their own sessions). It adds new Blob contacts to the audience, copies in each followed person's shared gallery after checking it, checks every file of their gallery site (verified, blocked with why, or unverified when it can't be read; the pane opens only verified ones), marks the rest pending, and removes galleries no longer shared. Report what came in, in a line. To keep galleries fresh, offer an automation that runs it daily (the automations skill); don't make one unasked.

## What others need

A person sees galleries once they have this plugin installed (it's a plugin of the user's; to share it, they put it on GitHub or a marketplace, and their connections install it), and Blob's plugin pages are on for them. Without the plugin, the shared page still reads as a plain page of the same items.

