// The Galleries website: every gallery shared with you, in one place. Data comes from
// hub-data.js (written by build-hub.mjs from your checked gallery tables) and goes on the
// page as text only. Each person's own designed gallery opens in a tab of its own.
const data = window.GALLERY_HUB || { me: null, people: [] };
const $ = (id) => document.getElementById(id);
const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };

const HOSTS = ["youtube.com", "youtu.be", "vimeo.com", "loom.com", "github.com", "blob.new"];
const safeColor = (c, f = "#8a8a8a") => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : f);
const safeLink = (u) => {
  const s = String(u || "");
  if (/^blob-cloud:(artifact\/[a-z0-9-]{8,96}|table\/pages\/record\/[A-Za-z0-9_-]{1,64})$/.test(s)) return s;
  try { const url = new URL(s), h = url.hostname.toLowerCase(); if (url.protocol === "https:" && !url.username && !url.password && HOSTS.some((x) => h === x || h.endsWith("." + x))) return url.href; } catch {}
  return "";
};
const safeSite = (u) => (/^https:\/\/[a-z0-9-]+--[a-z0-9-]+\.blob\.new\/$/.test(String(u || "")) ? String(u) : "");
const inBlob = () => !!(window.blob && typeof window.blob.open === "function");
// A gallery site opens in Blob's own view when this page is open in Blob, else in a new tab.
function openSite(p) {
  if (inBlob() && /^[a-z0-9-]{8,96}$/.test(p.site_item || "")) window.blob.open("blob-cloud:artifact/" + p.site_item);
  else if (safeSite(p.site_url)) window.open(p.site_url, "_blank", "noopener,noreferrer");
}
function openDemo(link) {
  if (!link) return;
  if (link.startsWith("blob-cloud:")) { if (inBlob()) window.blob.open(link); return; }
  window.open(link, "_blank", "noopener,noreferrer");
}

// ---- "Updated" -------------------------------------------------------------------------
const SEEN_KEY = "galleries-seen-v1";
const seen = (() => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || "{}"); } catch { return {}; } })();
const isNew = (p) => !!p.sig && p.sig !== p.seen_sig && seen[p.owner] !== p.sig && !!p.changed_at;
const markSeen = (p) => { if (!p.sig) return; seen[p.owner] = p.sig; try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch {} };
const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
const ago = (iso) => {
  const t = Date.parse(iso || ""); if (!t) return "";
  const s = (Date.now() - t) / 1000;
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + " min ago";
  if (s < 86400) return Math.round(s / 3600) + " h ago";
  if (s < 86400 * 30) return Math.round(s / 86400) + " d ago";
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

const people = (data.people || []).filter((p) => p && p.owner).sort((a, b) => (isNew(b) - isNew(a)) || String(b.changed_at || "").localeCompare(String(a.changed_at || "")) || String(a.name).localeCompare(String(b.name)));
const me = data.me;

// ---- sidebar ------------------------------------------------------------------------------
const shell = $("shell");
const COLLAPSE_KEY = "galleries-side-collapsed";
const small = () => matchMedia("(max-width: 760px)").matches;
if (localStorage.getItem(COLLAPSE_KEY) === "1" || small()) shell.classList.add("collapsed");
const setCollapsed = (c) => { shell.classList.toggle("collapsed", c); if (!small()) localStorage.setItem(COLLAPSE_KEY, c ? "1" : "0"); };
$("collapse").onclick = () => setCollapsed(true);
$("open-side").onclick = () => setCollapsed(false);

function avatar(p) {
  const a = el("span", "avatar", (String(p.name || p.owner).trim()[0] || "?").toUpperCase());
  a.style.background = safeColor(p.accent, "#9aa0a6");
  if (isNew(p)) a.append(el("i", "new-dot"));
  return a;
}
function renderSide() {
  const q = $("search").value.trim().toLowerCase();
  const nav = $("people"); nav.replaceChildren();
  const list = [...(me ? [{ ...me, isMe: true }] : []), ...people].filter((p) => !q || String(p.name).toLowerCase().includes(q) || String(p.owner).toLowerCase().includes(q));
  list.forEach((p) => {
    const b = el("button", "person" + (current === (p.isMe ? "me" : p.owner) ? " active" : ""));
    const who = el("span", "who");
    who.append(el("b", "", p.isMe ? "You" : p.name || p.owner), el("span", "", isNew(p) ? "Updated " + ago(p.changed_at) : plural((p.items_list || []).length, "project")));
    b.append(avatar(p), who);
    b.onclick = () => go(p.isMe ? "me" : p.owner);
    nav.append(b);
  });
  const newCount = people.filter(isNew).length;
  $("go-home").classList.toggle("active", current === "home");
  $("go-home").querySelector(".who b").textContent = newCount ? `What's new (${newCount})` : "What's new";
  $("side-note").textContent = people.length ? "" : "No one has shared a gallery with you yet.";
}
$("search").addEventListener("input", renderSide);
$("go-home").onclick = () => go("home");

// ---- views ---------------------------------------------------------------------------------
let current = "home";
function go(id) {
  current = id;
  const p = id === "me" ? me : people.find((x) => x.owner === id);
  const view = $("view"); view.replaceChildren();
  if (id === "home" || !p) renderHome(view); else renderPerson(view, p, id === "me");
  if (p && id !== "me") markSeen(p);
  renderSide();
  if (small()) setCollapsed(true);
  document.querySelector(".main").scrollTo({ top: 0 });
  history.replaceState(null, "", id === "home" ? "#" : "#" + encodeURIComponent(id));
}

function renderHome(view) {
  view.append(el("p", "eyebrow", "Galleries"), el("h1", "", "What's new"));
  const updated = people.filter(isNew);
  const rest = people.filter((p) => !isNew(p));
  if (!people.length) {
    const e = el("div", "empty");
    e.append(el("b", "", "No galleries yet. "), document.createTextNode("When someone you're connected with on Blob shares their gallery with you, it shows up here and in Galleries in Blob's sidebar. Ask someone from Galleries › Request a gallery."));
    view.append(e);
  } else {
    const feed = el("div", "feed"); feed.style.marginTop = "26px";
    [...updated, ...rest].forEach((p) => {
      const r = el("button", "feed-row");
      const who = el("span", "who");
      who.append(el("b", "", p.name || p.owner), el("span", "", p.headline || plural((p.items_list || []).length, "project")));
      r.append(avatar(p), who);
      if (isNew(p)) r.append(el("span", "badge", "Updated"));
      r.append(el("span", "when", p.changed_at ? ago(p.changed_at) : ""));
      r.onclick = () => go(p.owner);
      feed.append(r);
    });
    view.append(feed);
  }
  view.append(el("p", "trust", "Only follow people you know. Each gallery is a small website that runs its own code; your Blob checks every file before it's listed here, and opens it on its own address, away from your Blob."));
}

function renderPerson(view, p, isMe) {
  const head = el("div", "head");
  const left = el("div");
  const h = el("h1", "", isMe ? (me.name || "Your gallery") : p.name || p.owner);
  if (!isMe && isNew(p)) { h.append(" "); h.append(el("span", "badge", "Updated")); }
  left.append(el("p", "eyebrow", isMe ? "Your gallery" : p.owner), h);
  if (p.headline) left.append(el("p", "headline", p.headline));
  if (p.bio) left.append(el("p", "bio", p.bio));
  const meta = isMe ? "Drafts show only here, to you." : p.changed_at ? "Last updated " + ago(p.changed_at) : "";
  if (meta) left.append(el("p", "meta", meta));
  head.append(left);
  const canWalk = isMe ? !!(p.site_item || p.site_url) : p.site_check === "verified" && (p.site_item || safeSite(p.site_url));
  if (canWalk) {
    const b = el("button", "btn primary", isMe ? "Open my gallery ↗" : "Walk into their gallery ↗");
    b.onclick = () => openSite(p);
    head.append(b);
  } else if (!isMe && p.site_check === "blocked") {
    head.append(el("p", "meta", "Their gallery site didn't pass your Blob's checks, so only their projects are listed."));
  }
  view.append(head);

  const items = p.items_list || [];
  if (!items.length) { view.append(el("p", "empty", isMe ? "No projects yet. Add one from Galleries in Blob." : "No projects shared yet.")); return; }
  const grid = el("div", "grid");
  items.forEach((it) => {
    const c = el("div", "card");
    c.tabIndex = 0; c.setAttribute("role", "button");
    c.style.setProperty("--c", safeColor(it.color));
    const kind = el("span", "kind", it.kind || "project");
    const title = el("h3", "", it.title);
    if (it.draft) title.append(el("span", "draft", "draft"));
    c.append(kind, title);
    if (it.tagline) c.append(el("p", "tagline", it.tagline));
    const more = el("div"); more.hidden = true;
    if (it.description) more.append(el("p", "desc", it.description));
    if ((it.tags || []).length) { const t = el("div", "tags"); it.tags.forEach((x) => t.append(el("span", "", x))); more.append(t); }
    const link = safeLink(it.demo_url);
    if (link && (!link.startsWith("blob-cloud:") || inBlob())) {
      const a = el("div", "actions"), d = el("button", "btn ghost", "Open the demo ↗");
      d.onclick = (e) => { e.stopPropagation(); openDemo(link); };
      a.append(d); more.append(a);
    }
    c.append(more);
    const toggle = () => { const open = more.hidden; more.hidden = !open; c.classList.toggle("open", open); };
    c.onclick = toggle;
    c.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } };
    grid.append(c);
  });
  view.append(grid);
}

const start = decodeURIComponent(location.hash.slice(1) || "");
go(start === "me" || people.some((p) => p.owner === start) ? start : "home");
