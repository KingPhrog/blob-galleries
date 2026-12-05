#!/usr/bin/env node
// Builds my gallery's site: a static site (HTML, CSS, JS, assets) that opens in a full tab.
//
//   node build-site.mjs --dir DIR            build the shared site from approved items only
//   node build-site.mjs --dir DIR --preview  build my private preview, drafts included (never shared)
//   options: --fresh          start over from the plain starter (skills/gallery/starter): safe plumbing, no look
//            --check          scan DIR only, change nothing
//
// DIR is a scratch folder. When the site exists in my Space, it is opened into DIR first
// (unless DIR already holds it), so the Space is where the site lives; edit DIR's files
// for any look you like, then run this again to save it.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { blob, blobCli, readAll, write, cleanProfile, cleanItem, sigOf, splitTerms, scanSite, readLocalSite, galleryData } from "./lib.mjs";

const args = process.argv.slice(2);
const flag = (k) => args.includes("--" + k);
const opt = (k) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : undefined; };
const dir = opt("dir") && path.resolve(opt("dir"));
if (!dir) { console.error("usage: build-site.mjs --dir DIR [--preview] [--fresh] [--check]"); process.exit(2); }
const preview = flag("preview");
const here = path.dirname(fileURLToPath(import.meta.url));

const prof = readAll("gallery_profile")[0];
if (!prof) { console.error("No gallery profile yet: run setup.mjs first."); process.exit(2); }
const terms = splitTerms(prof.private_terms);
const field = preview ? "preview_item" : "site_item";

// 1. Get the site's files into DIR.
fs.mkdirSync(dir, { recursive: true });
const hasSite = fs.existsSync(path.join(dir, "index.html"));
if (flag("fresh") || (!hasSite && !prof[field] && !(preview && prof.site_item))) {
  const tpl = path.join(here, "..", "starter");
  fs.cpSync(tpl, dir, { recursive: true });
} else if (!hasSite) {
  // The preview starts from the shared site when it has none of its own.
  blobCli(["space", "open", prof[field] || prof.site_item, dir]);
}

// 2. Write the gallery's data: public fields only, approved items only unless previewing.
// Items the owner deleted in Galleries are deleted for good here.
const allItems = readAll("gallery_items");
const gone = allItems.filter((r) => r.status === "deleted");
if (gone.length && !flag("check")) write(gone.map((r) => ({ op: "delete", table: "gallery_items", id: r.id })));
const live = (r) => r.status === "published" && r.approved_sig && r.approved_sig === sigOf(r);
const rows = allItems.filter((r) => r.status !== "hidden" && r.status !== "deleted" && (preview || live(r)));
rows.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
const items = rows.slice(0, 24).map((r, i) => ({ ...cleanItem(r, i), ...(preview && !live(r) ? { draft: true } : {}) }));
const profile = cleanProfile(prof);
if (!flag("check")) fs.writeFileSync(path.join(dir, "gallery-data.js"), galleryData(profile, items));

// 3. Check every file.
const files = readLocalSite(dir);
const findings = scanSite(files, { privateTerms: terms, author: true });
if (findings.length) {
  console.log(JSON.stringify({ ok: false, findings }, null, 2));
  console.error(`\nNot saved: ${findings.length} finding(s). Fix them in ${dir} (never by loosening the checks) and run again.`);
  process.exit(1);
}
if (flag("check")) { console.log(JSON.stringify({ ok: true, checkOnly: true, files: files.length })); process.exit(0); }

// 4. Save it to my Space as the next version of its item.
const itemId = prof[field] || undefined;
let baseVersion;
if (itemId) { try { baseVersion = blob("getSpaceItem", { itemId }).item.version; } catch { baseVersion = undefined; } }
const name = `${profile.name} · Gallery${preview ? " (preview)" : ""}`;
const saved = blob("saveSpaceItem", { path: dir, name, opens: "nothing", ...(itemId && baseVersion ? { itemId, baseVersion } : {}) });
if (preview) write([{ op: "change", table: "gallery_profile", id: prof.id, values: { preview_saved_at: new Date().toISOString() } }]);
if (saved.itemId !== prof[field] || !prof[preview ? "preview_url" : "site_url"]) {
  write([{ op: "change", table: "gallery_profile", id: prof.id, values: preview ? { preview_item: saved.itemId, preview_url: saved.url } : { site_item: saved.itemId, site_url: saved.url } }]);
}
console.log(JSON.stringify({ ok: true, preview, itemId: saved.itemId, link: saved.link, url: saved.url, version: saved.version, items: items.length, drafts: items.filter((i) => i.draft).length }, null, 2));

