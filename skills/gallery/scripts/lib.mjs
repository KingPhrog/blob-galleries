// Shared rules for Blob Galleries: what a gallery item may hold, how it is cleaned,
// and how an approval is pinned to exact content. publish.mjs uses these on the way
// out, sync.mjs on the way in; the Galleries page checks links and colors again as it draws.
import { execFileSync } from "node:child_process";

export const FORMAT = "blob-gallery/1";
export const PAGE_TITLE_MARK = "Blob Gallery";
export const THEMES = ["garden", "museum", "sky", "shelf", "bar"];
export const KINDS = ["app", "demo", "design", "research", "code", "writing", "other"];
export const GLYPHS = ["daisy", "tulip", "rose", "sunflower", "bluebell", "clover"];
export const LIMITS = { name: 60, headline: 120, bio: 400, title: 60, tagline: 120, description: 700, tag: 20, tags: 5, items: 24, manifestBytes: 64 * 1024 };

// Links a gallery item may open. Blob links stay behind Blob's own sharing; https only to
// hosts that play or show work in their own sandboxed pages.
export const LINK_HOSTS = ["youtube.com", "youtu.be", "vimeo.com", "loom.com", "github.com", "blob.new"];
const BLOB_LINK = /^blob-cloud:(artifact\/[a-z0-9-]{8,96}|table\/pages\/record\/[A-Za-z0-9_-]{1,64})$/;

// Invisible and direction-changing characters, used to hide text or spoof what a line says.
const INVISIBLE = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u00AD\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFFF]/g;

export function cleanText(value, max, { multiline = false } = {}) {
  if (value === null || value === undefined) return "";
  let s = String(value).normalize("NFKC").replace(INVISIBLE, "");
  s = multiline ? s.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n") : s.replace(/\s+/g, " ");
  s = s.trim();
  if ([...s].length > max) s = [...s].slice(0, max - 1).join("").trimEnd() + "…";
  return s;
}

export function cleanLink(value) {
  const s = cleanText(value, 300);
  if (!s) return "";
  if (BLOB_LINK.test(s)) return s;
  let u;
  try { u = new URL(s); } catch { return ""; }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return "";
  const host = u.hostname.toLowerCase();
  if (!LINK_HOSTS.some((h) => host === h || host.endsWith("." + h))) return "";
  return u.toString();
}

export const cleanColor = (v, fallback = "#e8738a") => (/^#[0-9a-fA-F]{6}$/.test(String(v || "").trim()) ? String(v).trim().toLowerCase() : fallback);
export const pick = (v, list, fallback) => (list.includes(String(v || "").trim()) ? String(v).trim() : fallback);

export function cleanTags(v) {
  const raw = Array.isArray(v) ? v : String(v || "").split(",");
  const out = [];
  for (const t of raw) {
    const c = cleanText(t, LIMITS.tag).replace(/[^\p{L}\p{N} +#.\-]/gu, "").trim();
    if (c && !out.includes(c)) out.push(c);
    if (out.length >= LIMITS.tags) break;
  }
  return out;
}

export function cleanProfile(p = {}) {
  return {
    name: cleanText(p.name, LIMITS.name) || "Gallery",
    headline: cleanText(p.headline, LIMITS.headline),
    bio: cleanText(p.bio, LIMITS.bio, { multiline: true }),
    theme: pick(p.theme, THEMES, "garden"),
    accent: cleanColor(p.accent, "#e8738a"),
  };
}

export function cleanItem(it = {}, i = 0) {
  return {
    title: cleanText(it.title, LIMITS.title) || "Untitled",
    tagline: cleanText(it.tagline, LIMITS.tagline),
    description: cleanText(it.description, LIMITS.description, { multiline: true }),
    kind: pick(it.kind, KINDS, "other"),
    tags: cleanTags(it.tags),
    glyph: pick(it.glyph, GLYPHS, GLYPHS[i % GLYPHS.length]),
    color: cleanColor(it.color, "#e8738a"),
    demo_url: cleanLink(it.demo_url),
    position: Number.isFinite(Number(it.position)) ? Math.max(0, Math.min(999, Math.round(Number(it.position)))) : i,
  };
}

// The approval pin. The Galleries page computes the same thing when the owner presses
// Approve, so any later change to what an item says, by anyone, takes it off the
// published gallery until the owner approves it again. Keep in step with mods/galleries.ui.
export function sigOf(it) {
  const tags = Array.isArray(it.tags) ? it.tags.join(",") : String(it.tags || "");
  const s = JSON.stringify([it.title || "", it.tagline || "", it.description || "", it.kind || "", tags, it.glyph || "", it.color || "", it.demo_url || ""]);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return "v1-" + h.toString(36) + "-" + s.length.toString(36);
}

// What a publish would send, fingerprinted: profile words, approved items (by approval and
// place), and who sees it. publish.mjs stores it; the Galleries pane computes the same from
// the live tables and lights up Publish when they differ. Keep in step with mods/galleries.ui.
export function stateSig(profile, items, audience) {
  const live = items.filter((r) => r.status === "published" && r.approved_sig && r.approved_sig === sigOf(r))
    .sort((a, b) => String(a.id).localeCompare(String(b.id))).map((r) => [r.approved_sig, r.position ?? 0]);
  const who = audience.filter((a) => a.allowed).map((a) => String(a.email || "").trim().toLowerCase()).sort();
  const s = JSON.stringify([profile.name || "", profile.headline || "", profile.bio || "", profile.accent || "", live, who]);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return "p1-" + h.toString(36) + "-" + s.length.toString(36);
}

// Things that must never leave in a gallery item: keys and tokens, contact details,
// machine paths and internal hosts, and the owner's own private terms.
const SECRET_PATTERNS = [
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["AWS key", /\b(AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["API key (sk-)", /\bsk-(proj-|ant-|live_|test_)?[A-Za-z0-9_\-]{16,}/],
  ["GitHub token", /\b(ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}/],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ["Google API key", /\bAIza[0-9A-Za-z_\-]{35}\b/],
  ["Stripe key", /\b(sk|rk|pk)_(live|test)_[0-9a-zA-Z]{16,}/],
  ["JWT", /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/],
  ["password or secret assignment", /\b(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*\S{4,}/i],
  ["long random token", /\b(?=[A-Za-z0-9+/_\-]*\d)(?=[A-Za-z0-9+/_\-]*[a-z])(?=[A-Za-z0-9+/_\-]*[A-Z])[A-Za-z0-9+/_\-]{32,}\b/],
  ["email address", /\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b/],
  ["IP address", /\b(?:\d{1,3}\.){3}\d{1,3}\b/],
  ["file path", /(\/Users\/|\/home\/|[A-Za-z]:\\|~\/|\/etc\/|\/var\/)/],
  ["internal host", /\b[a-z0-9.\-]+\.(internal|local|corp|lan|intranet)\b|\blocalhost\b/i],
  ["connection string", /\b(postgres|postgresql|mysql|mongodb(\+srv)?|redis|amqp):\/\//i],
];

export function scanText(text, privateTerms = []) {
  const findings = [];
  const s = String(text || "");
  for (const [what, re] of SECRET_PATTERNS) {
    const m = s.match(re);
    if (m) findings.push({ what, match: redact(m[0]) });
  }
  for (const m of s.matchAll(/(?<![\w.])\+?\(?\d[\d\s().\-]{8,18}\d(?![\w.])/g)) {
    const digits = m[0].replace(/\D/g, "").length;
    if (digits >= 10 && digits <= 15 && !/^\d{4}\s*[-–]\s*\d{4}$/.test(m[0].trim())) { findings.push({ what: "phone number", match: redact(m[0]) }); break; }
  }
  for (const term of privateTerms) {
    const t = term.trim();
    if (t.length < 2) continue;
    const re = new RegExp("(^|[^\\p{L}\\p{N}])" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^\\p{L}\\p{N}])", "iu");
    if (re.test(s)) findings.push({ what: "private term", match: redact(t) });
  }
  const urls = s.match(/\b(?:https?|ftp|file|javascript|data):[^\s)]+/gi) || [];
  for (const u of urls) if (!cleanLink(u)) findings.push({ what: "link to a host not allowed", match: u.slice(0, 60) });
  return findings;
}

export function scanItem(item, privateTerms = []) {
  const fields = { title: item.title, tagline: item.tagline, description: item.description, tags: (item.tags || []).join(", ") };
  const out = [];
  for (const [field, text] of Object.entries(fields)) for (const f of scanText(text, privateTerms)) out.push({ field, ...f });
  if (item.demo_url_raw && !item.demo_url) out.push({ field: "demo_url", what: "link not allowed (Blob links, or https to " + LINK_HOSTS.join(", ") + ")", match: String(item.demo_url_raw).slice(0, 60) });
  return out;
}

const redact = (s) => (s.length <= 8 ? s[0] + "…" : s.slice(0, 4) + "…" + s.slice(-2));

export function splitTerms(text) {
  return String(text || "").split(/[\n,]/).map((t) => t.trim()).filter(Boolean);
}

// ---- Blob platform calls -------------------------------------------------------------

export function blob(op, input = {}) {
  try {
    const out = execFileSync("blob", ["platform", op, "--json", "@-"], { input: JSON.stringify(input), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    return out.trim() ? JSON.parse(out) : {};
  } catch (e) {
    const msg = (e.stdout || "") + (e.stderr || "") || e.message;
    throw new Error(`${op} failed: ${String(msg).slice(0, 800)}`);
  }
}

export function readAll(table, extra = {}) {
  const out = [];
  let offset = 0;
  for (;;) {
    let r;
    try { r = blob("readTable", { table, limit: 500, offset, ...extra }); } catch (e) {
      if (/not found|no table|doesn't exist|unknown table/i.test(e.message)) return [];
      throw e;
    }
    out.push(...(r.records || []));
    if (!r.truncated || !(r.records || []).length) break;
    offset += r.records.length;
  }
  return out;
}

export function write(changes) {
  const res = { ids: [] };
  for (let i = 0; i < changes.length; i += 400) {
    const r = blob("writeRecords", { changes: changes.slice(i, i + 400) });
    res.ids.push(...(r.ids || []));
  }
  return res;
}

// ---- gallery sites ---------------------------------------------------------------------
// A gallery can be any static site (HTML, CSS, JS, pictures, sound). Blob serves each Space
// app on a host of its own and lets it load only pinned CDNs and Google Fonts, sending
// nothing anywhere else. These checks keep the rest out: secrets and private words in any
// file, code that reads the owner's Blob records or spends the viewer's model credits, links
// to unknown sites, and files that carry source or credentials.
export const SITE_LIMITS = { files: 300, bytes: 40 * 1024 * 1024, textBytes: 4 * 1024 * 1024 };
export const ASSET_HOSTS = ["cdnjs.cloudflare.com", "cdn.jsdelivr.net", "unpkg.com", "esm.sh", "fonts.googleapis.com", "fonts.gstatic.com"];
const TEXT_EXT = /\.(html?|css|m?js|json|svg|txt|md|xml|csv|webmanifest)$/i;
const BAD_FILE = [/(^|\/)\.env(\..*)?$/, /\.pem$/, /\.key$/, /(^|\/)id_(rsa|ed25519|ecdsa)$/, /\.p12$/, /\.sqlite3?$/, /\.db$/, /(^|\/)credentials(\.json)?$/, /(^|\/)service-account.*\.json$/, /(^|\/)\.git(\/|$)/, /\.map$/, /(^|\/)app\.json$/, /(^|\/)server\.(ts|js)$/];
const CODE_RULES = [
  ["reads Blob records (blob.call)", /\bblob\s*(\?\.|\.)\s*call\b|\bblob\s*\[\s*['"`]call/],
  ["spends the viewer's model credits (blob.complete)", /\bblob\s*(\?\.|\.)\s*complete\b|\bblob\s*\[\s*['"`]complete/],
  ["takes hold of the Blob bridge under another name", /=\s*(window|globalThis|self|top|parent)\s*(\.\s*blob|\[\s*['"`]blob)\b|\bblob\s*:\s*(\{[^}]*\})?\s*=\s*(window|globalThis|self)|\{\s*[^}]*\bblob\b[^}]*\}\s*=\s*(window|globalThis|self)\b/],
  ["builds code from strings (eval)", /\beval\s*\(|\bnew\s+Function\s*\(|\bFunction\s*\(\s*['"`]/],
  ["inline source map", /sourceMappingURL=data:/],
];

export function scanSite(files, { privateTerms = [], author = false } = {}) {
  // files: [{path, size, text?}] (text for text files)
  const findings = [];
  if (files.length > SITE_LIMITS.files) findings.push({ file: "", what: `too many files (${files.length} > ${SITE_LIMITS.files})` });
  const total = files.reduce((n, f) => n + (f.size || 0), 0);
  if (total > SITE_LIMITS.bytes) findings.push({ file: "", what: `too large (${Math.round(total / 1e6)} MB > ${SITE_LIMITS.bytes / 1e6} MB)` });
  if (!files.some((f) => f.path === "/index.html")) findings.push({ file: "", what: "no /index.html" });
  for (const f of files) {
    if (BAD_FILE.some((re) => re.test(f.path))) { findings.push({ file: f.path, what: "file that mustn't ship (keys, data, source maps, a server, or repository history)" }); continue; }
    if (f.text === undefined) continue;
    const t = f.text;
    for (const [what, re] of CODE_RULES) if (re.test(t)) findings.push({ file: f.path, what });
    for (const m of t.matchAll(/\b(?:https?|wss?|ftp):\/\/[^\s"'`)<>\\]+/gi)) {
      let host = "";
      try { host = new URL(m[0]).hostname.toLowerCase(); } catch { findings.push({ file: f.path, what: "malformed link", match: m[0].slice(0, 60) }); continue; }
      const ok = ASSET_HOSTS.includes(host) || LINK_HOSTS.some((h) => host === h || host.endsWith("." + h)) || host === "www.w3.org";
      if (!ok) findings.push({ file: f.path, what: "link to a site not allowed", match: m[0].slice(0, 80) });
    }
    if (/<\s*(iframe|object|embed|form)\b/i.test(t)) findings.push({ file: f.path, what: "iframe, object, embed, or form" });
    if (author) {
      for (const x of scanText(t, privateTerms)) {
        if (["link to a host not allowed", "IP address", "phone number", "long random token", "email address"].includes(x.what) && !f.path.endsWith("gallery-data.js")) continue; // built code trips these; keys and private terms still count
        if (x.what === "link to a host not allowed") continue; // checked above
        findings.push({ file: f.path, ...x });
      }
    } else {
      // A library address on an allowed CDN (esm.sh/three@0.170.0/examples/jsm/.../EffectComposer.js)
      // looks like a long random token, so that one rule ignores the paths of those addresses;
      // every other key pattern still reads the whole file, addresses included.
      const outsideCdnPaths = t.replace(/\bhttps:\/\/([a-z0-9.\-]+)\/[^\s"'`)<>\\]*/gi, (u, host) => (ASSET_HOSTS.includes(host.toLowerCase()) && !/[?#]/.test(u) ? `https://${host}/` : u));
      const tokenRule = SECRET_PATTERNS.find(([what]) => what === "long random token")[1];
      for (const x of scanText(t)) {
        if (!/key|token|private key|JWT|connection/i.test(x.what)) continue;
        if (x.what === "long random token" && !tokenRule.test(outsideCdnPaths)) continue;
        findings.push({ file: f.path, ...x });
      }
    }
  }
  return findings;
}

export function readLocalSite(dir) {
  const fs = require_fs(), path = require_path();
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name), rel = "/" + path.relative(dir, full).split(path.sep).join("/");
      if (e.isDirectory()) { if (e.name === "node_modules") { out.push({ path: rel + "/", size: 0 }); continue; } walk(full); continue; }
      const size = fs.statSync(full).size;
      const f = { path: rel, size };
      if (TEXT_EXT.test(e.name) && size <= SITE_LIMITS.textBytes) f.text = fs.readFileSync(full, "utf8");
      out.push(f);
    }
  };
  walk(dir);
  return out;
}

import fsMod from "node:fs";
import pathMod from "node:path";
const require_fs = () => fsMod;
const require_path = () => pathMod;

export function galleryData(profile, items) {
  return "// Made by the gallery skill from approved items. Shown as text only.\nwindow.GALLERY = " + JSON.stringify({ format: FORMAT, profile, items }, null, 1).replace(/</g, "\\u003c") + ";\n";
}

export function blobCli(args, opts = {}) {
  const out = execFileSync("blob", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...opts });
  try { return JSON.parse(out); } catch { return { raw: out }; }
}

