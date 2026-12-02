#!/usr/bin/env node
// Brings in the galleries people have shared with me, and refreshes my audience from my
// Blob contacts. It treats every shared gallery as untrusted data:
//   - whose gallery it is comes from Blob (the Personal the page lives in), never from the
//     gallery's own words, so no one can pose as someone else;
//   - only people I follow are brought in; anyone else waits as "pending" with nothing copied;
//   - every field is cleaned and capped, enums and colors checked, and links kept only to
//     Blob items and a short list of https hosts; anything else is dropped;
//   - nothing in it is run: the Galleries page draws it with Blob's own parts as plain text.
//
//   node sync.mjs [--quiet]
import { FORMAT, PAGE_TITLE_MARK, LIMITS, blob, readAll, write, cleanProfile, cleanItem, scanSite, SITE_LIMITS, sigOf } from "./lib.mjs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import pathMod from "node:path";

// A connection's gallery site: Blob names it, and every file is read and checked here before
// the Galleries pane offers to open it. A site that can't be read stays "unverified", one that
// fails a check is "blocked", and the pane opens only "verified" ones without a warning.
function checkSite(site) {
  const m = /^blob-cloud:artifact\/([a-z0-9-]{8,96})$/.exec(String(site?.link || ""));
  if (!m) return { site_item: "", site_url: "", site_check: "", site_version: null };
  const itemId = m[1];
  let info;
  try { info = blob("getSpaceItem", { itemId }); } catch { return { site_item: itemId, site_url: "", site_check: "unverified", site_version: null, problem: "Couldn't read their gallery site to check it." }; }
  const url = String(info.item?.url || "");
  if (!/^https:\/\/[a-z0-9-]+--[a-z0-9-]+\.blob\.new\/$/.test(url)) return { site_item: itemId, site_url: "", site_check: "blocked", site_version: null, problem: "Their gallery isn't served from a Blob address." };
  const paths = (info.paths || []).slice(0, SITE_LIMITS.files + 1);
  const files = [];
  try {
    for (const p of paths) {
      const f = { path: p, size: 0 };
      if (/\.(html?|css|m?js|json|svg|txt|md|xml|csv|webmanifest)$/i.test(p)) {
        const r = blob("readSpaceItemFile", { itemId, path: p });
        f.text = r.encoding === "utf8" ? r.content : "";
        f.size = r.size ?? f.text.length;
      }
      files.push(f);
    }
  } catch { return { site_item: itemId, site_url: url, site_check: "unverified", site_version: info.item.version, problem: "Couldn't read every file of their gallery site." }; }
  if (paths.length > SITE_LIMITS.files) files.length = SITE_LIMITS.files + 1;
  const findings = scanSite(files);
  if (findings.length) return { site_item: itemId, site_url: "", site_check: "blocked", site_version: info.item.version, problem: "Gallery site blocked: " + findings.slice(0, 3).map((f) => `${f.what} (${f.file})`).join("; ") };
  return { site_item: itemId, site_url: url, site_check: "verified", site_version: info.item.version };
}

const quiet = process.argv.includes("--quiet");
const log = (...a) => { if (!quiet) console.log(...a); };
const now = new Date().toISOString();
const isEmail = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(e || "").trim());

// 1. My connections: people my Blob has exchanged messages with join the audience list,
//    seeing nothing of mine until I switch them on; their galleries show once they share one.
const audience = readAll("gallery_audience");
const byEmail = new Map(audience.map((a) => [String(a.email || "").trim().toLowerCase(), a]));
const contacts = (blob("listBlobContacts").contacts || []).filter((c) => isEmail(c.email));
const audienceChanges = [];
for (const c of contacts) {
  const e = c.email.trim().toLowerCase();
  if (byEmail.has(e)) continue;
  audienceChanges.push({ op: "create", table: "gallery_audience", values: { email: e, name: String(c.name || "").slice(0, 80), allowed: false, follow: true, source: "contact" } });
  byEmail.set(e, { email: e, follow: true });
}

// 2. Galleries shared with me.
const shared = (blob("listSpaceItems", { limit: 0 }).sharedWithYou || []).filter((p) => String(p.title || "").includes(PAGE_TITLE_MARK));
const peers = readAll("gallery_peers");
const peerItems = readAll("gallery_peer_items");
const changes = [];
const seen = new Set();
const report = { ok: [], pending: [], rejected: [], removed: [], newContacts: audienceChanges.length };

const findJson = (blocks) => {
  for (const b of blocks || []) {
    if (b.type === "code" && typeof b.text === "string" && b.text.includes(FORMAT)) return b.text;
    const inner = findJson(b.children);
    if (inner) return inner;
  }
  return null;
};

for (const page of shared) {
  const owner = String(page.organization || "").trim().toLowerCase();
  if (!isEmail(owner)) { log("skip (not someone's Personal):", page.title); continue; }
  if (seen.has(owner)) continue; // one gallery a person: the first listed
  seen.add(owner);
  const prev = peers.find((p) => p.owner === owner);
  const base = { owner, page_id: page.id, synced_at: now };
  const upsert = (values) => changes.push(prev ? { op: "change", table: "gallery_peers", id: prev.id, values: { ...base, ...values } } : { op: "create", table: "gallery_peers", values: { ...base, ...values } });
  const dropItems = () => peerItems.filter((x) => x.owner === owner).forEach((x) => changes.push({ op: "delete", table: "gallery_peer_items", id: x.id }));

  const follow = byEmail.get(owner)?.follow;
  if (!follow) {
    upsert({ name: owner, headline: "", bio: "", theme: "garden", accent: "#9ca3af", status: "pending", problem: "Shared a gallery with you; you don't follow them yet.", items: 0 });
    dropItems();
    if (!byEmail.has(owner)) { audienceChanges.push({ op: "create", table: "gallery_audience", values: { email: owner, name: "", allowed: false, follow: false, source: "request" } }); byEmail.set(owner, { email: owner, follow: false }); }
    report.pending.push(owner);
    continue;
  }

  let manifest, problem = "";
  try {
    const text = findJson(blob("readPage", { table: "pages", recordId: page.id }).blocks);
    if (!text) throw new Error("no gallery data on the page");
    if (Buffer.byteLength(text) > LIMITS.manifestBytes) throw new Error("gallery data is too large");
    manifest = JSON.parse(text);
    if (!manifest || manifest.format !== FORMAT || typeof manifest.profile !== "object" || !Array.isArray(manifest.items)) throw new Error("not a " + FORMAT + " gallery");
  } catch (e) { problem = String(e.message || e).slice(0, 200); }

  if (problem) {
    upsert({ name: owner, status: "rejected", problem, items: 0 });
    dropItems();
    report.rejected.push(`${owner}: ${problem}`);
    continue;
  }

  const profile = cleanProfile(manifest.profile);
  const items = manifest.items.slice(0, LIMITS.items).map((it, i) => cleanItem(it, i));
  const { problem: siteProblem = "", ...site } = checkSite(manifest.site);
  // What they published, fingerprinted, so both Galleries views can say "Updated".
  const content_sig = sigOf({ title: JSON.stringify(profile), tagline: JSON.stringify(items), description: String(site.site_version ?? ""), kind: site.site_check || "" });
  const changed = !prev || prev.content_sig !== content_sig;
  upsert({ ...profile, status: "ok", problem: siteProblem, items: items.length, ...site, content_sig, ...(changed ? { changed_at: now } : {}), ...(!prev ? { seen_sig: "" } : {}) });
  if (changed && prev) report.updated = [...(report.updated || []), owner];
  dropItems();
  items.forEach((it, i) => changes.push({ op: "create", table: "gallery_peer_items", values: { owner, ...it, tags: it.tags.join(", "), position: i } }));
  report.ok.push(`${owner} (${items.length})`);
}

// 3. Galleries no longer shared with me go away.
for (const p of peers) {
  if (seen.has(p.owner)) continue;
  changes.push({ op: "delete", table: "gallery_peers", id: p.id });
  peerItems.filter((x) => x.owner === p.owner).forEach((x) => changes.push({ op: "delete", table: "gallery_peer_items", id: x.id }));
  report.removed.push(p.owner);
}

if (audienceChanges.length || changes.length) write([...audienceChanges, ...changes]);

// Refresh the Galleries website with what just came in (skipped with --no-hub).
if (!process.argv.includes("--no-hub")) {
  try {
    const out = execFileSync("node", [pathMod.join(pathMod.dirname(fileURLToPath(import.meta.url)), "build-hub.mjs")], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    report.hub = JSON.parse(out).url;
  } catch (e) { report.hub_error = String(e.stderr || e.message).slice(0, 300); }
}
console.log(JSON.stringify(report, null, 2));

