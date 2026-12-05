#!/usr/bin/env node
// Makes the Galleries tables (once) in a private "Galleries" page, and the owner's profile.
// Usage: node setup.mjs --name "Teo Fine" [--headline "..."]
import { blob, readAll, write } from "./lib.mjs";

const arg = (k) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : undefined; };

const T = (name, type, description, more = {}) => ({ name, type, description, ...more });
const TABLES = [
  { name: "gallery_profile", title: "Gallery profile", description: "How my own gallery looks and who it's for. Only the fields name, headline, bio, theme, and accent are ever published.", fields: [
    T("name", "text", "The name my gallery shows."),
    T("headline", "text", "One line under my name."),
    T("bio", "longtext", "A short paragraph about me."),
    T("theme", "text", "How my gallery is drawn: garden, museum, sky, shelf, or bar."),
    T("accent", "text", "My accent color, as #rrggbb."),
    T("private_terms", "longtext", "Words that must never appear in anything I publish (client names, codenames, unreleased products), one per line. Never published."),
    T("page_id", "text", "The shared page my gallery is published to."),
    T("published_at", "datetime", "When my gallery was last published."),
    T("publish_note", "longtext", "What the last publish did."),
    T("site_item", "text", "My gallery site in my Space (the one shared)."),
    T("site_url", "text", "Its address."),
    T("preview_item", "text", "My private preview site, drafts included. Never shared."),
    T("preview_url", "text", "Its address."),
    T("published_sig", "text", "Fingerprint of what the last publish sent; the Publish button lights up when it differs."),
    T("preview_saved_at", "datetime", "When my preview's look last changed."),
  ] },
  { name: "gallery_items", title: "Gallery items", description: "Projects and demos for my gallery. Only an item whose status is published and whose approval matches its current words is shown to anyone.", fields: [
    T("title", "text", "The item's name, as shown."),
    T("tagline", "text", "One line on what it is."),
    T("description", "longtext", "A short public description: what it does and why it's interesting, never how it's built inside."),
    T("kind", "option", "What sort of work it is.", { options: ["app", "demo", "design", "research", "code", "writing", "other"] }),
    T("tags", "text", "Up to five tags, comma separated."),
    T("glyph", "option", "The flower or mark it's drawn as.", { options: ["daisy", "tulip", "rose", "sunflower", "bluebell", "clover"] }),
    T("color", "text", "Its color, as #rrggbb."),
    T("demo_url", "text", "Where its demo opens: a Blob link (blob-cloud:artifact/…) or https on YouTube, Vimeo, Loom, GitHub, or blob.new."),
    T("position", "integer", "Its place in the gallery, lowest first."),
    T("status", "option", "draft until approved on the Galleries page; hidden keeps it out; deleted removes it for good at the next build or publish.", { options: ["draft", "published", "hidden", "deleted"], colors: { draft: "yellow", published: "green", hidden: "gray", deleted: "red" } }),
    T("approved_sig", "text", "The fingerprint of the words the owner approved; a change to them unpublishes the item until approved again."),
    T("scan", "longtext", "What the leak scan found when the item was made."),
    T("withheld", "longtext", "Private: what was left out of the item and why. Never published."),
  ] },
  { name: "gallery_audience", title: "Gallery audience", description: "People I'm connected with on Blob: whether they see my gallery, and whether I see theirs.", fields: [
    T("email", "text", "Their Blob account's email."),
    T("name", "text", "Their name."),
    T("allowed", "boolean", "They may see my gallery."),
    T("follow", "boolean", "I show their gallery when they share it with me."),
    T("source", "option", "How they got here.", { options: ["contact", "manual", "request"] }),
    T("shared_at", "datetime", "When my gallery page was shared with them."),
  ] },
  { name: "gallery_peers", title: "Galleries shared with me", description: "Other people's galleries, copied in by the gallery sync after checking every field. Written by the sync alone.", fields: [
    T("owner", "text", "Whose gallery, by the email Blob says shared it (never what the gallery says about itself)."),
    T("name", "text", "The name their gallery gives."),
    T("headline", "text", "Their headline."),
    T("bio", "longtext", "Their bio."),
    T("theme", "text", "How their gallery is drawn."),
    T("accent", "text", "Their accent color."),
    T("page_id", "text", "Their shared page."),
    T("status", "option", "ok, pending (shared by someone I don't follow), or rejected (didn't pass the checks).", { options: ["ok", "pending", "rejected"] }),
    T("problem", "text", "Why it was rejected or held back."),
    T("items", "integer", "How many items it has."),
    T("synced_at", "datetime", "When it was last copied in."),
    T("site_item", "text", "Their gallery site, as Blob names it."),
    T("site_url", "text", "Its address."),
    T("site_check", "text", "verified, unverified, or blocked, from checking its files."),
    T("site_version", "integer", "The version of their site that was checked."),
    T("content_sig", "text", "Fingerprint of what they last published."),
    T("changed_at", "datetime", "When their gallery last changed."),
    T("seen_sig", "text", "The fingerprint I last opened."),
  ] },
  { name: "gallery_peer_items", title: "Items shared with me", description: "Items of other people's galleries, checked and cleaned by the gallery sync. Written by the sync alone.", fields: [
    T("owner", "text", "Whose item, as gallery_peers.owner."),
    T("title", "text", ""), T("tagline", "text", ""), T("description", "longtext", ""),
    T("kind", "text", ""), T("tags", "text", ""), T("glyph", "text", ""), T("color", "text", ""),
    T("demo_url", "text", "Checked link."), T("position", "integer", ""),
  ] },
];

const have = new Set((blob("listTables").tables || []).map((t) => t.name));
let pageId;
const missing = TABLES.filter((t) => !have.has(t.name));
if (missing.length) {
  // A private page holds the tables; only a later publish makes a separate page to share.
  if (missing.length === TABLES.length) pageId = write([{ op: "create", table: "pages", values: { title: "Galleries", icon: "🌷" } }]).ids[0];
  for (const t of missing) {
    blob("defineTable", pageId ? { table: t, page: { id: pageId } } : { table: t });
    console.log("made table", t.name);
  }
}

// Galleries made before an option existed get it now.
try { blob("changeTable", { table: "gallery_items", changeFields: [{ field: "status", addOptions: ["deleted"], colors: { deleted: "red" } }] }); } catch {}
try { blob("changeTable", { table: "gallery_profile", addFields: [{ name: "published_sig", type: "text" }, { name: "preview_saved_at", type: "datetime" }] }); } catch {}
const profile = readAll("gallery_profile")[0];
if (!profile) {
  write([{ op: "create", table: "gallery_profile", values: { name: arg("name") || "My gallery", headline: arg("headline") || "", theme: "garden", accent: "#e8738a" } }]);
  console.log("made profile");
}
console.log(JSON.stringify({ ok: true, page: pageId ? `blob-cloud:table/pages/record/${pageId}` : undefined }));

