#!/usr/bin/env node
// Checks a drafted gallery item and, when it's clean, adds it to gallery_items as a draft.
// It never publishes: only the owner's Approve on the Galleries page does.
//
//   node add-item.mjs draft.json [--project DIR] [--demo-dir DIR] [--check] [--update RECORD_ID]
//
// draft.json: {title, tagline, description, kind, tags, glyph, color, demo_url, withheld}
// --project   the project's folder: its .galleryprivate (one private term a line) is read too
// --demo-dir  the folder of a demo build to be shared (a Space app or file): scanned for
//             secrets, private terms, source maps, env files, and repository history
// --check     report only; write nothing
import fs from "node:fs";
import path from "node:path";
import { cleanItem, scanItem, scanText, splitTerms, readAll, write, LINK_HOSTS } from "./lib.mjs";

const args = process.argv.slice(2);
const flag = (k) => args.includes("--" + k);
const opt = (k) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : undefined; };
const file = args.find((a, i) => !a.startsWith("--") && !["--project", "--demo-dir", "--update"].includes(args[i - 1]));
if (!file) { console.error("usage: add-item.mjs draft.json [--project DIR] [--demo-dir DIR] [--check] [--update ID]"); process.exit(2); }

const draft = JSON.parse(fs.readFileSync(file, "utf8"));
const profile = readAll("gallery_profile")[0] || {};
let terms = splitTerms(profile.private_terms);
const project = opt("project");
if (project) {
  const p = path.join(project, ".galleryprivate");
  if (fs.existsSync(p)) terms = terms.concat(splitTerms(fs.readFileSync(p, "utf8").replace(/^#.*$/gm, "")));
}

const existing = readAll("gallery_items");
const item = cleanItem({ ...draft, position: draft.position ?? existing.length });
const findings = scanItem({ ...item, demo_url_raw: draft.demo_url }, terms);

// Words the cleaning changed (hidden characters, over-long text) are worth a look too.
const changed = ["title", "tagline", "description"].filter((k) => draft[k] && String(draft[k]).trim() !== item[k]);

// The demo build, when there is one, is what viewers actually open: scan all of it.
const demoFindings = [];
const demoDir = opt("demo-dir");
if (demoDir) {
  const BAD_NAMES = [/^\.env(\..*)?$/, /\.pem$/, /\.key$/, /^id_(rsa|ed25519|ecdsa)$/, /\.p12$/, /\.sqlite3?$/, /\.db$/, /^credentials(\.json)?$/, /^service-account.*\.json$/];
  const walk = (dir, depth = 0) => {
    if (depth > 12) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name), rel = path.relative(demoDir, full);
      if (e.isDirectory()) {
        if (e.name === "node_modules") continue;
        if (e.name === ".git") { demoFindings.push({ file: rel, what: "repository history (.git) in the demo" }); continue; }
        walk(full, depth + 1);
      } else {
        if (BAD_NAMES.some((re) => re.test(e.name))) demoFindings.push({ file: rel, what: "secret-bearing file" });
        if (e.name.endsWith(".map")) demoFindings.push({ file: rel, what: "source map (ships original source)" });
        const st = fs.statSync(full);
        if (st.size > 2 * 1024 * 1024) continue;
        const buf = fs.readFileSync(full);
        if (buf.includes(0)) continue;
        const text = buf.toString("utf8");
        if (/sourceMappingURL=data:/.test(text)) demoFindings.push({ file: rel, what: "inline source map (ships original source)" });
        for (const f of scanText(text, terms)) {
          if (["email address", "IP address", "phone number", "link to a host not allowed", "long random token"].includes(f.what)) continue; // common in built code; key patterns still checked
          demoFindings.push({ file: rel, ...f });
        }
      }
    }
  };
  walk(demoDir);
}

const report = { item, findings, demoFindings, cleaned: changed, allowedLinkHosts: LINK_HOSTS };
if (findings.length || demoFindings.length) {
  console.log(JSON.stringify({ ok: false, ...report }, null, 2));
  console.error(`\nNot added: ${findings.length} finding(s) in the item, ${demoFindings.length} in the demo. Rewrite or remove them and run again.`);
  process.exit(1);
}
if (flag("check")) { console.log(JSON.stringify({ ok: true, checkOnly: true, ...report }, null, 2)); process.exit(0); }

const values = { ...item, tags: item.tags.join(", "), status: "draft", approved_sig: "", scan: `Clean on ${new Date().toISOString().slice(0, 10)}: checked for keys, tokens, contact details, paths, internal hosts, ${terms.length} private term(s)${demoDir ? ", and the demo build" : ""}.`, withheld: String(draft.withheld || "").slice(0, 2000) };
const upd = opt("update");
const res = upd ? write([{ op: "change", table: "gallery_items", id: upd, values }]) : write([{ op: "create", table: "gallery_items", values }]);
console.log(JSON.stringify({ ok: true, id: upd || res.ids[0], ...report }, null, 2));

