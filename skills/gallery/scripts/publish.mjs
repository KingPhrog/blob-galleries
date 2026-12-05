#!/usr/bin/env node
// Publishes my gallery: writes the approved items to my shared gallery page and shares it,
// at Can view, with exactly the people marked "sees my gallery" in gallery_audience.
//
//   node publish.mjs --dry-run   show what would be published and shared, change nothing
//   node publish.mjs             do it
//
// Only an item whose status is published AND whose approval fingerprint matches its words
// right now goes out, and only its public fields (never withheld, scan, or private terms).
import { FORMAT, PAGE_TITLE_MARK, LIMITS, blob, readAll, write, cleanProfile, cleanItem, scanItem, sigOf, splitTerms, stateSig } from "./lib.mjs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
const siteDir = (() => { const i = process.argv.indexOf("--site-dir"); return i > 0 ? path.resolve(process.argv[i + 1]) : null; })();

const dry = process.argv.includes("--dry-run");
const profileRec = readAll("gallery_profile")[0];
if (!profileRec) { console.error("No gallery profile yet: run setup.mjs first."); process.exit(2); }
const items = readAll("gallery_items");
const audience = readAll("gallery_audience");
const terms = splitTerms(profileRec.private_terms);
const profile = cleanProfile(profileRec);

const out = [], needsApproval = [], blocked = [];
for (const rec of items.filter((r) => r.status === "published")) {
  if (!rec.approved_sig || rec.approved_sig !== sigOf(rec)) { needsApproval.push(rec.title); continue; }
  const it = cleanItem(rec, out.length);
  const findings = scanItem({ ...it, demo_url_raw: rec.demo_url }, terms);
  if (findings.length) { blocked.push({ title: rec.title, findings }); continue; }
  out.push(it);
}
out.sort((a, b) => a.position - b.position);
const kept = out.slice(0, LIMITS.items);
const siteLink = profileRec.site_item ? `blob-cloud:artifact/${profileRec.site_item}` : "";
const manifest = { format: FORMAT, profile, items: kept.map((it, i) => ({ ...it, position: i })), ...(siteLink ? { site: { link: siteLink, url: profileRec.site_url || "" } } : {}) };
const json = JSON.stringify(manifest, null, 1);
if (Buffer.byteLength(json) > LIMITS.manifestBytes) { console.error("Gallery is too large to publish; shorten descriptions."); process.exit(1); }

const isEmail = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(e || "").trim());
const wanted = new Map(audience.filter((a) => a.allowed && isEmail(a.email)).map((a) => [a.email.trim().toLowerCase(), a]));

// What each demo link points to in my Space, so people who can see my gallery can open it.
const demoPages = [...new Set(kept.map((it) => {
  let m = it.demo_url.match(/^blob-cloud:artifact\/([a-z0-9-]+)$/);
  if (m) return "i_" + m[1];
  m = it.demo_url.match(/^blob-cloud:table\/pages\/record\/([A-Za-z0-9_-]+)$/);
  return m ? m[1] : null;
}).filter(Boolean)), ...(siteDir || profileRec.site_item ? ["__SITE__"] : [])];

let pageId = profileRec.page_id || null;
if (pageId) { try { blob("readPage", { table: "pages", recordId: pageId }); } catch { pageId = null; } }
const current = pageId ? blob("listAccess", { thing: { pageId } }) : { people: [] };
const hasNow = new Map((current.people || []).filter((p) => !p.you && p.email).map((p) => [p.email.toLowerCase(), p]));
const toShare = [...wanted.keys()].filter((e) => !hasNow.has(e));
const toRevoke = [...hasNow.entries()].filter(([e, p]) => !wanted.has(e) && p.from?.kind === "here").map(([e]) => e);

const plan = {
  page: pageId ? `blob-cloud:table/pages/record/${pageId}` : "(a new page)",
  profile,
  items: kept.map((it) => it.title),
  needsApproval, blocked,
  shareWith: toShare, stopSharingWith: toRevoke,
  demosSharedWithAudience: demoPages.map((d) => (d === "__SITE__" ? "your gallery site" : d)),
  siteRebuilt: !!siteDir,
};
if (dry) { console.log(JSON.stringify({ dryRun: true, ...plan, manifest }, null, 2)); process.exit(0); }

// ---- rebuild the site from approved items only -----------------------------------------
if (siteDir) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const out = execFileSync("node", [path.join(here, "build-site.mjs"), "--dir", siteDir], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  const built = JSON.parse(out);
  profileRec.site_item = built.itemId; profileRec.site_url = built.url;
  manifest.site = { link: built.link, url: built.url };
}
const json2 = JSON.stringify(manifest, null, 1);

// ---- write the page ------------------------------------------------------------------
const esc = (s) => String(s).replace(/([\\*_`~\[\]$])/g, "\\$1");
if (!pageId) {
  pageId = write([{ op: "create", table: "pages", values: { title: `${profile.name} · ${PAGE_TITLE_MARK}`, icon: "🌷" } }]).ids[0];
}
const page = blob("readPage", { table: "pages", recordId: pageId });
const ops = (page.blocks || []).map((b) => ({ op: "delete", id: b.id }));
const blocks = [
  { id: "g-intro", type: "callout", icon: "🌷", text: `${esc(profile.name)}'s gallery on Blob. With the Galleries plugin installed, it opens as a ${profile.theme} under Galleries in the sidebar.` },
  { id: "g-name", type: "heading", level: 1, text: esc(profile.name) },
  ...(manifest.site ? [{ id: "g-site", type: "text", text: `**[Walk into the gallery](${manifest.site.link})**` }] : []),
  ...(profile.headline ? [{ id: "g-head", type: "text", text: `*${esc(profile.headline)}*` }] : []),
  ...(profile.bio ? [{ id: "g-bio", type: "text", text: esc(profile.bio).replace(/\n/g, " ") }] : []),
  ...kept.flatMap((it, i) => [
    { id: `g-i${i}`, type: "heading", level: 3, text: esc(it.title) },
    ...(it.tagline ? [{ id: `g-t${i}`, type: "text", text: `**${esc(it.tagline)}**` }] : []),
    ...(it.description ? [{ id: `g-d${i}`, type: "text", text: esc(it.description).replace(/\n/g, " ") }] : []),
    ...(it.demo_url ? [{ id: `g-l${i}`, type: "text", text: `[Open the demo](${it.demo_url})` }] : []),
  ]),
  { id: "g-div", type: "divider" },
  { id: "g-data", type: "toggle", text: "Gallery data (what the Galleries page reads; don't edit by hand)", children: [{ id: "g-json", type: "code", language: "json", text: json2 }] },
];
ops.push({ op: "insert", blocks });
blob("editPage", { table: "pages", recordId: pageId, ops });

// ---- share it (and its demos) with exactly my audience --------------------------------
const done = { shared: [], revoked: [], demoShared: [], errors: [] };
for (const email of toShare) {
  try {
    blob("grantAccess", { thing: { pageId }, holder: { kind: "email", email }, level: "view", note: `${profile.name} shared their Blob gallery with you.` });
    done.shared.push(email);
  } catch (e) { done.errors.push(`${email}: ${e.message.slice(0, 200)}`); }
}
for (const email of toRevoke) {
  try { blob("revokeAccess", { thing: { pageId }, holder: { kind: "email", email } }); done.revoked.push(email); }
  catch (e) { done.errors.push(`stop sharing with ${email}: ${e.message.slice(0, 200)}`); }
}
for (const d of demoPages) {
  const demo = d === "__SITE__" ? "i_" + profileRec.site_item : d;
  if (demo === "i_undefined") continue;
  let has = new Set();
  try { has = new Set((blob("listAccess", { thing: { pageId: demo } }).people || []).map((p) => (p.email || "").toLowerCase())); } catch {}
  for (const email of wanted.keys()) {
    if (has.has(email)) continue; // never lower access someone already has
    try { blob("grantAccess", { thing: { pageId: demo }, holder: { kind: "email", email }, level: "view" }); done.demoShared.push(`${demo} → ${email}`); }
    catch (e) { done.errors.push(`demo ${demo} → ${email}: ${e.message.slice(0, 200)}`); }
  }
}

// ---- verify it really went out -------------------------------------------------------
// Read everything back as it now stands and compare it with what was meant to go out.
const problems = [...done.errors];
try {
  const back = blob("readPage", { table: "pages", recordId: pageId });
  const find = (bs) => { for (const b of bs || []) { if (b.type === "code" && String(b.text || "").includes(FORMAT)) return b.text; const i = find(b.children); if (i) return i; } return null; };
  const m = JSON.parse(find(back.blocks) || "null");
  const titles = (m?.items || []).map((x) => x.title).join("|");
  if (titles !== manifest.items.map((x) => x.title).join("|")) problems.push("the gallery page doesn't hold the approved items");
} catch (e) { problems.push("couldn't read the gallery page back: " + e.message.slice(0, 120)); }
try {
  const acc = new Set((blob("listAccess", { thing: { pageId } }).people || []).map((p) => String(p.email || "").toLowerCase()));
  for (const e of wanted.keys()) if (!acc.has(e)) problems.push(`${e} can't open the gallery page`);
  for (const e of toRevoke) if (acc.has(e)) problems.push(`${e} can still open the gallery page`);
} catch (e) { problems.push("couldn't check who has the page: " + e.message.slice(0, 120)); }
if (profileRec.site_item) {
  try {
    const acc = new Set((blob("listAccess", { thing: { pageId: "i_" + profileRec.site_item } }).people || []).map((p) => String(p.email || "").toLowerCase()));
    for (const e of wanted.keys()) if (!acc.has(e)) problems.push(`${e} can't open the gallery site`);
    const data = blob("readSpaceItemFile", { itemId: profileRec.site_item, path: "/gallery-data.js" }).content || "";
    for (const it of manifest.items) if (!data.includes(JSON.stringify(it.title))) problems.push(`the gallery site is missing ${it.title}`);
    for (const r of items) if (!manifest.items.some((x) => x.title === r.title) && r.title && data.includes(JSON.stringify(String(r.title)))) problems.push(`the gallery site still shows ${r.title}, which isn't approved`);
  } catch (e) { problems.push("couldn't check the gallery site: " + e.message.slice(0, 120)); }
}
const verified = problems.length === 0;

const now = new Date().toISOString();
const sharedSet = new Set([...hasNow.keys(), ...done.shared].filter((e) => !done.revoked.includes(e)));
const changes = [{ op: "change", table: "gallery_profile", id: profileRec.id, values: {
  page_id: pageId, ...(verified ? { published_at: now, published_sig: stateSig(profileRec, items, audience) } : {}),
  publish_note: (verified ? `Published and checked: ${kept.length} item(s), shared with ${sharedSet.size} person(s).` : `Publish didn't fully go through: ${problems.join('; ')}.`) + (needsApproval.length ? ` Waiting for approval: ${needsApproval.join(", ")}.` : "") + (blocked.length ? ` Held back by the leak scan: ${blocked.map((b) => b.title).join(", ")}.` : "") + (done.errors.length ? ` Problems: ${done.errors.join("; ")}` : ""),
} }];
for (const a of audience) {
  const e = String(a.email || "").trim().toLowerCase();
  const shared = sharedSet.has(e);
  if (shared && !a.shared_at) changes.push({ op: "change", table: "gallery_audience", id: a.id, values: { shared_at: now } });
  if (!shared && a.shared_at) changes.push({ op: "change", table: "gallery_audience", id: a.id, values: { shared_at: null } });
}
write(changes);
console.log(JSON.stringify({ ok: verified, verified, problems, ...plan, page: `blob-cloud:table/pages/record/${pageId}`, ...done }, null, 2));
if (!verified) process.exit(1);

