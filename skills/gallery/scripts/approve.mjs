#!/usr/bin/env node
// Approves gallery items exactly as they read now, on the owner's own say-so: after they've
// seen the words (in Galleries or in a card in chat) and said yes. A later change to an
// item's words takes it off the published gallery until it's approved again.
//
//   node approve.mjs --all            every draft that isn't hidden or deleted
//   node approve.mjs --ids r_1,r_2    just these
import { readAll, write, sigOf } from "./lib.mjs";

const args = process.argv.slice(2);
const i = args.indexOf("--ids");
const ids = i >= 0 ? String(args[i + 1] || "").split(",").map((x) => x.trim()).filter(Boolean) : null;
if (!ids && !args.includes("--all")) { console.error("usage: approve.mjs --all | --ids r_1,r_2"); process.exit(2); }
const rows = readAll("gallery_items").filter((r) => r.status !== "hidden" && r.status !== "deleted" && (!ids || ids.includes(r.id)));
const todo = rows.filter((r) => !(r.status === "published" && r.approved_sig === sigOf(r)));
if (todo.length) write(todo.map((r) => ({ op: "change", table: "gallery_items", id: r.id, values: { status: "published", approved_sig: sigOf(r) } })));
console.log(JSON.stringify({ ok: true, approved: todo.map((r) => r.title) }));
