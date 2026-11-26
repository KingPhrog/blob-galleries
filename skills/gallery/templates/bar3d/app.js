// The bar: a bottle behind the bar for each project. Hover to read its label, click and the
// bartender brings it to the counter and tells you about it. All words come from
// gallery-data.js and go on the page as text (textContent, canvas text), never as HTML.
import { createBar } from "/scene.js";

const data = window.GALLERY || { profile: {}, items: [] };
const $ = (id) => document.getElementById(id);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

const HOSTS = ["youtube.com", "youtu.be", "vimeo.com", "loom.com", "github.com", "blob.new"];
const GLYPHS = ["daisy", "tulip", "rose", "sunflower", "bluebell", "clover"];
const KINDS = { app: "An app", demo: "A demo", design: "A design", research: "Research", code: "Code", writing: "Writing", other: "A project" };
const safeColor = (c, f = "#f5a524") => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : f);
const text = (v, max) => String(v ?? "").slice(0, max);
const safeLink = (u) => {
  const s = String(u || "");
  if (/^blob-cloud:(artifact\/[a-z0-9-]{8,96}|table\/pages\/record\/[A-Za-z0-9_-]{1,64})$/.test(s)) return s;
  try {
    const url = new URL(s), h = url.hostname.toLowerCase();
    if (url.protocol === "https:" && !url.username && !url.password && HOSTS.some((x) => h === x || h.endsWith("." + x))) return url.href;
  } catch {}
  return "";
};

// ---- the room's words ------------------------------------------------------------
const profile = data.profile || {};
const accent = safeColor(profile.accent);
document.documentElement.style.setProperty("--accent", accent);
const name = text(profile.name, 60) || "Gallery";
$("sign").textContent = name;
$("headline").textContent = text(profile.headline, 120);
document.title = `${name} · Blob Gallery`;
if (profile.bio) { const b = document.createElement("span"); b.textContent = text(profile.bio, 400) + " · "; $("foot").append(b); }
$("foot").append(document.createTextNode("A Blob Gallery"));

const items = (Array.isArray(data.items) ? data.items : []).slice(0, 24).map((it, i) => ({
  title: text(it.title, 60) || "Untitled",
  tagline: text(it.tagline, 120),
  description: text(it.description, 700),
  kind: KINDS[it.kind] ? it.kind : "other",
  tags: (Array.isArray(it.tags) ? it.tags : []).slice(0, 5).map((t) => text(t, 20)).filter(Boolean),
  glyph: GLYPHS.includes(it.glyph) ? it.glyph : GLYPHS[i % 6],
  color: safeColor(it.color),
  link: safeLink(it.demo_url),
  draft: !!it.draft,
}));
if (!items.length) $("hint").textContent = "The shelves are empty tonight.";

// Fonts first, so the bottle labels are drawn in the right face.
await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]);
await Promise.all(["700 40px 'Cormorant Garamond'", "500 30px Inter"].map((f) => document.fonts.load(f).catch(() => {})));

// ---- fit the part of the page that's really on screen ----------------------------------------
// Some hosts show a frame larger than its visible box. The browser reports the visible part of
// our page through an IntersectionObserver with the top-level viewport as root, so lay out there.
const barEl = $("bar");
const view = { x: 0, y: 0, w: innerWidth, h: innerHeight };
const setView = (r) => {
  const x = Math.max(0, Math.round(r.left)), y = Math.max(0, Math.round(r.top));
  const w = Math.round(Math.min(innerWidth - x, r.width)), h = Math.round(Math.min(innerHeight - y, r.height));
  if (w < 120 || h < 120) return;
  if (x === view.x && y === view.y && w === view.w && h === view.h) return;
  Object.assign(view, { x, y, w, h });
  barEl.style.setProperty("--vx", x + "px"); barEl.style.setProperty("--vy", y + "px");
  barEl.style.setProperty("--vw", w + "px"); barEl.style.setProperty("--vh", h + "px");
};
const probe = $("probe");
const io = new IntersectionObserver((es) => { const e = es[es.length - 1]; if (e.isIntersecting) setView(e.intersectionRect); }, { threshold: Array.from({ length: 101 }, (_, i) => i / 100) });
io.observe(probe);
// Observing again makes it report at once, so every resize gets a fresh measure.
const remeasure = () => { io.unobserve(probe); io.observe(probe); };
addEventListener("resize", remeasure);
setInterval(remeasure, 1500); // a host can move its clip without resizing us

const canvas = $("scene");
const bar = createBar(canvas, { items, accent, reduced, topInset: () => document.querySelector(".sign").getBoundingClientRect().bottom - barEl.getBoundingClientRect().top });
$("loading").classList.add("done");

// ---- keyboard layer: one real button per bottle, placed over it ---------------------
const nav = $("bottles");
const buttons = items.map((it, i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.setAttribute("aria-label", `${it.title}${it.tagline ? ": " + it.tagline : ""}${it.draft ? " (draft)" : ""}`);
  b.addEventListener("focus", () => { setHover(i); });
  b.addEventListener("blur", () => { if (hover === i) setHover(-1); });
  b.addEventListener("click", () => choose(i));
  nav.append(b);
  return b;
});
// A brass name tag on the shelf lip under each project, in real text so it's always crisp.
const tags = items.map((it) => {
  const t = document.createElement("span");
  t.className = "tag" + (it.draft ? " is-draft" : "");
  t.textContent = it.title;
  t.setAttribute("aria-hidden", "true");
  nav.append(t);
  return t;
});
const placeButtons = () => {
  const tagW = Math.max(64, Math.min(170, view.w / Math.max(4, items.length + 2)));
  items.forEach((_, i) => {
    const p = bar.screenOf(i, false); if (p) { buttons[i].style.left = p.x + "px"; buttons[i].style.top = p.y + "px"; }
    const base = bar.screenOf(i, "base"), t = tags[i];
    if (base) {
      t.style.left = base.x + "px"; t.style.top = base.y + 4 + "px"; t.style.maxWidth = tagW + "px";
      // The longest word must fit whole: shrink the type rather than break or clip it.
      const longest = Math.max(...items[i].title.split(/\s+/).map((w) => w.length), 1);
      t.style.fontSize = Math.max(9, Math.min(15, view.w * .0105, (tagW - 18) / (longest * .78))) + "px";
    }
    t.style.visibility = current >= 0 || busy ? "hidden" : "visible"; // out of the way while the bartender works
  });
};

// ---- hover plate, kept inside the window -------------------------------------------------
const plate = $("plate");
let hover = -1, current = -1, busy = false, typing = 0;
function setHover(i) {
  hover = i; bar.setHover(current >= 0 ? -1 : i);
  canvas.classList.toggle("pointing", i >= 0 && current < 0);
  if (i < 0 || current >= 0) { plate.hidden = true; return; }
  const it = items[i];
  $("plate-title").textContent = it.title;
  const tg = $("plate-tagline"); tg.textContent = it.tagline;
  if (it.draft) { const d = document.createElement("span"); d.className = "draft"; d.textContent = " · draft"; tg.append(d); }
  plate.style.setProperty("--c", it.color);
  plate.hidden = false;
  positionPlate();
}
function positionPlate() {
  if (hover < 0 || plate.hidden) return;
  const p = bar.screenOf(hover, true); if (!p) return;
  const w = plate.offsetWidth, h = plate.offsetHeight, m = 12;
  const x = Math.min(view.w - m - w / 2, Math.max(m + w / 2, p.x));
  const below = p.y - h - 14 < m; // no room above: show it under the bottle's top
  plate.style.left = x + "px";
  plate.style.top = (below ? p.y + h + 40 : p.y) + "px";
}

canvas.addEventListener("pointermove", (e) => { if (current < 0 && !busy) { const i = bar.pick(e.offsetX, e.offsetY); if (i !== hover) setHover(i); } });
canvas.addEventListener("pointerleave", () => setHover(-1));
canvas.addEventListener("click", (e) => {
  if (busy || current >= 0) return; // with a bottle out, any click puts it back (below)
  const i = bar.pick(e.offsetX, e.offsetY);
  if (i >= 0) choose(i);
});
// With a bottle on the counter, a click anywhere puts it back, except on the bubble's
// own buttons (Open the demo) and inside its scrolling description.
document.addEventListener("click", (e) => {
  if (current < 0 || busy) return;
  if (e.target.closest("#b-demo, .desc-wrap")) return;
  e.stopPropagation();
  putBack();
}, true);

// ---- serving ----------------------------------------------------------------------------
const bubble = $("bubble");
let usingKeys = false;
addEventListener("keydown", () => (usingKeys = true), true);
addEventListener("pointerdown", () => (usingKeys = false), true);
async function choose(i) {
  if (busy) return;
  if (current >= 0) return putBack();
  busy = true; current = i;
  setHover(-1);
  $("hint").style.opacity = "0";
  document.body.querySelector(".bar").classList.add("serving");
  placeButtons();
  await bar.serve(i);
  showBubble(items[i]);
  busy = false;
}
function showBubble(it) {
  $("b-kind").textContent = KINDS[it.kind];
  $("b-title").textContent = it.title;
  $("b-tagline").textContent = it.tagline;
  $("b-tags").replaceChildren(...it.tags.map((t) => { const s = document.createElement("span"); s.textContent = t; return s; }));
  const demo = $("b-demo");
  demo.hidden = !it.link;
  demo.onclick = () => { if (it.link.startsWith("blob-cloud:")) window.blob?.open?.(it.link); else window.open(it.link, "_blank", "noopener,noreferrer"); };
  bubble.hidden = false;
  if (usingKeys) $("b-close").focus({ preventScroll: true });
  const desc = $("b-desc"), words = it.description, run = ++typing;
  desc.textContent = reduced ? words : "";
  if (!reduced) {
    let k = 0;
    const step = Math.max(2, Math.ceil(words.length / 90)); // finishes in about 1.5 s
    const tick = () => { if (run !== typing) return; k = Math.min(words.length, k + step); desc.textContent = words.slice(0, k); if (k < words.length) setTimeout(tick, 16); };
    tick();
  }
}
async function putBack() {
  if (current < 0 || busy) return;
  busy = true; typing++;
  bubble.hidden = true;
  document.body.querySelector(".bar").classList.remove("serving");
  const back = current;
  await bar.putBack();
  current = -1; busy = false; placeButtons();
  $("hint").style.opacity = "1";
  if (usingKeys) buttons[back]?.focus({ preventScroll: true }); else document.activeElement?.blur?.();
}
$("b-close").addEventListener("click", putBack);
$("b-back").addEventListener("click", putBack);
addEventListener("keydown", (e) => { if (e.key === "Escape") putBack(); });

const onResize = () => { bar.resize(); placeButtons(); positionPlate(); };
new ResizeObserver(onResize).observe(barEl);
requestAnimationFrame(() => { placeButtons(); });
setInterval(placeButtons, 1000);
