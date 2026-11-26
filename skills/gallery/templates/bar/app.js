// The bar: each project is a bottle behind the bar. Click one and the bartender
// fetches it, sets it on the counter, and tells you about it.
// Everything shown comes from gallery-data.js and is put on the page as text, never as HTML.

const data = window.GALLERY || { profile: {}, items: [] };
const $ = (id) => document.getElementById(id);
const NS = "http://www.w3.org/2000/svg";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

const HOSTS = ["youtube.com", "youtu.be", "vimeo.com", "loom.com", "github.com", "blob.new"];
const safeColor = (c, f = "#f5a524") => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : f);
const safeLink = (u) => {
  const s = String(u || "");
  if (/^blob-cloud:(artifact\/[a-z0-9-]{8,96}|table\/pages\/record\/[A-Za-z0-9_-]{1,64})$/.test(s)) return s;
  try {
    const url = new URL(s);
    const h = url.hostname.toLowerCase();
    if (url.protocol === "https:" && !url.username && !url.password && HOSTS.some((x) => h === x || h.endsWith("." + x))) return url.href;
  } catch {}
  return "";
};
const text = (v, max) => String(v ?? "").slice(0, max);

// ---- the room --------------------------------------------------------------------------
const profile = data.profile || {};
const accent = safeColor(profile.accent);
document.documentElement.style.setProperty("--accent", accent);
$("sign").textContent = text(profile.name, 60) || "Gallery";
$("headline").textContent = text(profile.headline, 120);
document.title = `${text(profile.name, 60) || "Gallery"} · Blob Gallery`;
const foot = $("foot");
if (profile.bio) { const b = document.createElement("span"); b.className = "bio"; b.textContent = text(profile.bio, 400); foot.append(b); }
foot.append(document.createTextNode("A Blob Gallery"));

// ---- bottles ---------------------------------------------------------------------------
// Each shape is drawn in a 60 × 160 box standing on y = 160.
const SHAPES = {
  daisy:    { d: "M22 6h16v40c0 8 14 14 14 30v80a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V76c0-16 14-22 14-30z", label: [10, 92, 40, 34], cap: [21, 0, 18, 10] },
  tulip:    { d: "M25 30h10v22c18 10 22 30 22 56 0 28-12 52-27 52S3 136 3 108c0-26 4-46 22-56z", label: [12, 104, 36, 26], cap: [23, 18, 14, 14] },
  rose:     { d: "M26 0h8v54c0 6 8 10 8 22v80a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4V76c0-12 8-16 8-22z", label: [18, 92, 24, 40], cap: [25, -6, 10, 12] },
  sunflower:{ d: "M23 26h14v16h12a5 5 0 0 1 5 5v108a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5V47a5 5 0 0 1 5-5h12z", label: [10, 78, 40, 44], cap: [21, 18, 18, 12] },
  bluebell: { d: "M24 20h12v26c14 6 20 18 20 34v76a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V80c0-16 6-28 20-34z", label: [8, 96, 44, 32], cap: [22, 10, 16, 14] },
  clover:   { d: "M24 38h12v8c16 4 22 18 22 34v72a8 8 0 0 1-8 8H10a8 8 0 0 1-8-8V80c0-16 6-30 22-34z", label: [10, 98, 40, 28], cap: null, ball: [30, 26, 12] },
};
const KIND_WORDS = { app: "An app", demo: "A demo", design: "A design", research: "Research", code: "Code", writing: "Writing", other: "A project" };

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.append(n);
  return n;
}

function bottleSvg(item, i) {
  const shape = SHAPES[item.glyph] || Object.values(SHAPES)[i % 6];
  const color = safeColor(item.color);
  const svg = el("svg", { viewBox: "-4 -10 68 172", "aria-hidden": "true" });
  const defs = el("defs", {}, svg);
  const gid = `glass${i}`;
  const g = el("linearGradient", { id: gid, x1: "0", x2: "1", y1: "0", y2: "0" }, defs);
  el("stop", { offset: "0", "stop-color": "#000", "stop-opacity": ".45" }, g);
  el("stop", { offset: ".35", "stop-color": "#fff", "stop-opacity": ".28" }, g);
  el("stop", { offset: ".5", "stop-color": "#fff", "stop-opacity": ".04" }, g);
  el("stop", { offset: "1", "stop-color": "#000", "stop-opacity": ".5" }, g);
  el("path", { d: shape.d, fill: color, opacity: ".92" }, svg);
  el("path", { d: shape.d, fill: `url(#${gid})` }, svg);
  el("path", { d: shape.d, fill: "none", stroke: "rgba(255,255,255,.35)", "stroke-width": "1" }, svg);
  if (shape.cap) el("rect", { x: shape.cap[0], y: shape.cap[1], width: shape.cap[2], height: shape.cap[3], rx: 2, fill: "#2b1a10" }, svg);
  if (shape.ball) el("circle", { cx: shape.ball[0], cy: shape.ball[1], r: shape.ball[2], fill: color, stroke: "rgba(255,255,255,.5)" }, svg);
  const [lx, ly, lw, lh] = shape.label;
  el("rect", { x: lx, y: ly, width: lw, height: lh, rx: 2, fill: "#f6ecd8" }, svg);
  el("rect", { x: lx + 2, y: ly + 2, width: lw - 4, height: lh - 4, rx: 1, fill: "none", stroke: color, "stroke-width": ".8" }, svg);
  const t = el("text", { x: lx + lw / 2, y: ly + lh / 2 + 3, "text-anchor": "middle", "font-family": "Cormorant Garamond, serif", "font-size": String(Math.max(4.5, Math.min(9, (lw * 1.55) / Math.max(4, text(item.title, 14).length)))), "font-weight": "700", fill: "#3b2414" }, svg);
  t.textContent = text(item.title, 14).toUpperCase();
  return svg;
}

const items = (Array.isArray(data.items) ? data.items : []).slice(0, 24);
const backbar = $("backbar");
const perShelf = items.length > 16 ? 8 : items.length > 7 ? Math.ceil(items.length / 2) : 7;
const bottles = [];
if (!items.length) {
  const p = document.createElement("p");
  p.className = "empty";
  p.textContent = "The shelves are empty tonight.";
  backbar.append(p);
  $("hint").hidden = true;
}
const FILL = ["#6b3b1e", "#3f5a3a", "#4a3b5c", "#7a5a1f", "#5a2a2a", "#2f4a5a"];
function filler(k) {
  const f = document.createElement("span");
  f.className = "filler";
  f.append(bottleSvg({ glyph: Object.keys(SHAPES)[k % 6], color: FILL[k % FILL.length], title: "" }, 200 + k));
  return f;
}
const decor = document.createElement("div");
decor.className = "shelf decor";
for (let k = 0; k < 16; k++) decor.append(filler(k));
backbar.append(decor);
for (let s = 0; s < Math.ceil(items.length / perShelf); s++) {
  const shelf = document.createElement("div");
  shelf.className = "shelf";
  backbar.append(shelf);
  items.slice(s * perShelf, (s + 1) * perShelf).forEach((item, k) => {
    const i = s * perShelf + k;
    const b = document.createElement("button");
    b.className = "bottle" + (item.draft ? " draft" : "");
    b.setAttribute("role", "listitem");
    b.setAttribute("aria-label", `${text(item.title, 60)}: ${text(item.tagline, 120)}`);
    b.style.setProperty("--c", safeColor(item.color));
    b.style.height = `${78 + ((i * 37) % 22)}%`;
    b.append(bottleSvg(item, i));
    const plate = document.createElement("span");
    plate.className = "plate";
    const name = document.createElement("b");
    name.textContent = text(item.title, 60);
    plate.append(name, document.createTextNode(text(item.tagline, 60) + (item.draft ? " · draft" : "")));
    b.append(plate);
    b.addEventListener("click", () => serve(i));
    shelf.append(b);
    bottles.push(b);
  });
  // Dim stock between the projects, so the shelf looks like a real bar.
  const real = [...shelf.children];
  const slots = Math.max(0, 9 - real.length);
  for (let k = 0; k < slots; k++) {
    const at = Math.round(((k + 0.5) * (real.length + 1)) / slots);
    const ref = shelf.children[Math.min(shelf.children.length, at + k)] || null;
    shelf.insertBefore(filler(s * 10 + k), ref);
  }
}

// ---- serving ---------------------------------------------------------------------------
const bartender = $("bartender");
const bubble = $("bubble");
let current = -1, busy = false, carried = null, typing = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));
const centerX = () => innerWidth / 2;
const half = () => bartender.offsetWidth / 2;

async function walkTo(x) {
  const from = bartender.getBoundingClientRect().left + half();
  if (Math.abs(from - x) < 4) return;
  bartender.classList.add("walking");
  bartender.style.left = `${x}px`;
  await wait(720);
  bartender.classList.remove("walking");
}

function counterSpot(bottleRect) {
  const spot = $("spot").getBoundingClientRect();
  const h = Math.min(innerHeight * 0.3, bottleRect.height * 1.7);
  const w = h * (bottleRect.width / bottleRect.height);
  return { left: centerX() - 150 - w / 2, top: spot.top - h, width: w, height: h };
}

function place(node, r) { Object.assign(node.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` }); }

async function serve(i) {
  if (busy) return;
  if (current === i) return putBack();
  if (current >= 0) await putBack();
  busy = true;
  current = i;
  const b = bottles[i], item = items[i];
  $("hint").style.opacity = "0";
  bubble.hidden = true;
  bartender.classList.add("busy");

  const r = b.getBoundingClientRect();
  await walkTo(r.left + r.width / 2);
  bartender.classList.add("reach");
  await wait(300);

  carried = document.createElement("div");
  carried.className = "carried";
  carried.style.setProperty("--c", safeColor(item.color));
  carried.append(bottleSvg(item, i + 100));
  place(carried, r);
  document.body.append(carried);
  b.classList.add("gone");

  bartender.classList.replace("reach", "carry");
  const dest = counterSpot(r);
  const walking = walkTo(centerX() - half());
  const flight = reduced ? null : carried.animate(
    [
      { transform: "translate(0,0) scale(1)" },
      { transform: `translate(${(dest.left - r.left) * 0.5}px, ${-40}px) scale(1.15) rotate(-8deg)`, offset: 0.45 },
      { transform: `translate(${dest.left - r.left}px, ${dest.top + dest.height - (r.top + r.height)}px) scale(${dest.height / r.height})` },
    ],
    { duration: 900, easing: "cubic-bezier(.45,.05,.35,1)", fill: "forwards" },
  );
  await Promise.all([walking, flight ? flight.finished : null]);
  flight?.cancel();
  place(carried, dest);
  bartender.classList.remove("carry");
  if (!reduced) carried.animate([{ transform: "translateY(-6px)" }, { transform: "translateY(0)" }], { duration: 180, easing: "ease-in" });

  showBubble(item);
  busy = false;
}

function showBubble(item) {
  $("b-kind").textContent = KIND_WORDS[item.kind] || KIND_WORDS.other;
  $("b-title").textContent = text(item.title, 60);
  $("b-tagline").textContent = text(item.tagline, 120);
  const tags = $("b-tags");
  tags.replaceChildren(...(Array.isArray(item.tags) ? item.tags : []).slice(0, 5).map((t) => { const s = document.createElement("span"); s.textContent = text(t, 20); return s; }));
  const link = safeLink(item.demo_url);
  const demo = $("b-demo");
  demo.hidden = !link;
  demo.onclick = () => {
    if (link.startsWith("blob-cloud:")) window.blob?.open?.(link);
    else window.open(link, "_blank", "noopener,noreferrer");
  };
  bubble.hidden = false;
  $("b-close").focus({ preventScroll: true });
  // The description, typed out as the bartender says it.
  const desc = $("b-desc"), words = text(item.description, 700);
  const run = ++typing;
  desc.textContent = reduced ? words : "";
  if (!reduced) {
    let k = 0;
    const tick = () => { if (run !== typing) return; k = Math.min(words.length, k + 3); desc.textContent = words.slice(0, k); if (k < words.length) setTimeout(tick, 16); };
    tick();
  }
}

async function putBack() {
  if (current < 0 || busy) return;
  busy = true;
  typing++;
  bubble.hidden = true;
  const b = bottles[current];
  const r = b.getBoundingClientRect();
  bartender.classList.add("carry");
  const from = carried.getBoundingClientRect();
  const walking = walkTo(r.left + r.width / 2);
  const flight = reduced ? null : carried.animate(
    [{ transform: "none" }, { transform: `translate(${r.left - from.left}px, ${r.top + r.height - (from.top + from.height)}px) scale(${r.height / from.height})` }],
    { duration: 800, easing: "cubic-bezier(.45,.05,.35,1)", fill: "forwards" },
  );
  await Promise.all([walking, flight ? flight.finished : null]);
  carried.remove();
  carried = null;
  b.classList.remove("gone");
  bartender.classList.remove("carry", "busy");
  const back = bottles[current];
  current = -1;
  await walkTo(centerX());
  back.focus({ preventScroll: true });
  $("hint").style.opacity = "1";
  busy = false;
}

$("b-close").addEventListener("click", putBack);
$("b-back").addEventListener("click", putBack);
addEventListener("keydown", (e) => { if (e.key === "Escape") putBack(); });
addEventListener("resize", () => {
  if (current < 0 || !carried) { bartender.style.left = "50%"; return; }
  place(carried, counterSpot(bottles[current].getBoundingClientRect()));
  bartender.style.left = `${centerX() - half()}px`;
});

