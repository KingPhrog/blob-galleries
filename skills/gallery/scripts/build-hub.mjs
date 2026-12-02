#!/usr/bin/env node
// Builds my Galleries website: one private site in my Space listing every gallery shared
// with me (only those my Blob checked), each person's projects, and what's been updated.
// It runs after each sync. Only I can open it; it needs my Blob sign-in at its address.
//
//   node build-hub.mjs [--dir DIR]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { blob, readAll, write, cleanProfile, cleanItem, sigOf } from "./lib.mjs";

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : undefined; };
const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(opt("dir") || process.env.GALLERY_HUB_DIR || path.join(os.homedir(), "gallery-hub"));

const prof = readAll("gallery_profile")[0];
if (!prof) { console.error("No gallery profile yet: run setup.mjs first."); process.exit(2); }

const live = (r) => r.status === "published" && r.approved_sig && r.approved_sig === sigOf(r);
const mine = readAll("gallery_items").filter((r) => r.status !== "hidden" && r.status !== "deleted").sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
const me = {
  ...cleanProfile(prof), owner: "me",
  site_item: prof.preview_item || prof.site_item || "", site_url: prof.preview_url || prof.site_url || "",
  items_list: mine.slice(0, 24).map((r, i) => ({ ...cleanItem(r, i), ...(live(r) ? {} : { draft: true }) })),
};

const peerItems = readAll("gallery_peer_items");
const people = readAll("gallery_peers").filter((p) => p.status === "ok").map((p) => ({
  ...cleanProfile(p), owner: String(p.owner || "").toLowerCase(),
  site_item: p.site_check === "verified" ? String(p.site_item || "") : "", site_url: p.site_check === "verified" ? String(p.site_url || "") : "",
  site_check: p.site_check || "", changed_at: p.changed_at || p.synced_at || "", sig: p.content_sig || "", seen_sig: p.seen_sig || "",
  items_list: peerItems.filter((x) => x.owner === p.owner).sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).slice(0, 24).map((x, i) => cleanItem(x, i)),
}));

fs.mkdirSync(dir, { recursive: true });
for (const f of ["index.html", "style.css", "app.js"]) fs.copyFileSync(path.join(here, "..", "hub", f), path.join(dir, f));
fs.writeFileSync(path.join(dir, "hub-data.js"), "// Written by build-hub.mjs from checked gallery data. Shown as text only.\nwindow.GALLERY_HUB = " + JSON.stringify({ me, people }, null, 1).replace(/</g, "\\u003c") + ";\n");

let baseVersion;
if (prof.hub_item) { try { baseVersion = blob("getSpaceItem", { itemId: prof.hub_item }).item.version; } catch { baseVersion = undefined; } }
const saved = blob("saveSpaceItem", { path: dir, name: "Galleries", opens: "nothing", ...(prof.hub_item && baseVersion ? { itemId: prof.hub_item, baseVersion } : {}) });
if (saved.itemId !== prof.hub_item || saved.url !== prof.hub_url) write([{ op: "change", table: "gallery_profile", id: prof.id, values: { hub_item: saved.itemId, hub_url: saved.url } }]);
console.log(JSON.stringify({ ok: true, itemId: saved.itemId, link: saved.link, url: saved.url, people: people.length, updated: people.filter((p) => p.sig && p.sig !== p.seen_sig).length }));
