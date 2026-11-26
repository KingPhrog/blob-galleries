// Safe plumbing for a gallery. Whatever look you build, keep these rules:
// - Read only window.GALLERY (written by build-site.mjs from approved items).
// - Put item words on the page with textContent (or canvas/SVG text), never innerHTML.
// - Check colors with safeColor and links with safeLink before using them.
// - Open Blob links with window.blob?.open?.(link); others in a new tab with noopener.
const data = window.GALLERY || { profile: {}, items: [] };
const $ = (id) => document.getElementById(id);

const HOSTS = ["youtube.com", "youtu.be", "vimeo.com", "loom.com", "github.com", "blob.new"];
export const safeColor = (c, f = "#888888") => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : f);
export const text = (v, max) => String(v ?? "").slice(0, max);
export const safeLink = (u) => {
  const s = String(u || "");
  if (/^blob-cloud:(artifact\/[a-z0-9-]{8,96}|table\/pages\/record\/[A-Za-z0-9_-]{1,64})$/.test(s)) return s;
  try {
    const url = new URL(s), h = url.hostname.toLowerCase();
    if (url.protocol === "https:" && !url.username && !url.password && HOSTS.some((x) => h === x || h.endsWith("." + x))) return url.href;
  } catch {}
  return "";
};
export const openLink = (link) => {
  if (!link) return;
  if (link.startsWith("blob-cloud:")) window.blob?.open?.(link);
  else window.open(link, "_blank", "noopener,noreferrer");
};

const profile = data.profile || {};
const items = (Array.isArray(data.items) ? data.items : []).slice(0, 24).map((it) => ({
  title: text(it.title, 60) || "Untitled",
  tagline: text(it.tagline, 120),
  description: text(it.description, 700),
  tags: (Array.isArray(it.tags) ? it.tags : []).slice(0, 5).map((t) => text(t, 20)),
  color: safeColor(it.color),
  link: safeLink(it.demo_url),
  draft: !!it.draft,
}));

$("name").textContent = text(profile.name, 60) || "Gallery";
$("headline").textContent = text(profile.headline, 120);
document.title = $("name").textContent;

const list = $("items");
items.forEach((it) => {
  const li = document.createElement("li");
  const b = document.createElement("button");
  b.textContent = it.title + (it.draft ? " (draft)" : "");
  b.style.borderLeft = `6px solid ${it.color}`;
  b.addEventListener("click", () => show(it));
  li.append(b);
  list.append(li);
});
if (!items.length) { const li = document.createElement("li"); li.textContent = "Nothing here yet."; list.append(li); }

function show(it) {
  $("d-title").textContent = it.title;
  $("d-tagline").textContent = it.tagline;
  $("d-desc").textContent = it.description;
  const demo = $("d-demo");
  demo.hidden = !it.link;
  demo.onclick = () => openLink(it.link);
  $("detail").hidden = false;
}
$("d-close").addEventListener("click", () => ($("detail").hidden = true));
addEventListener("keydown", (e) => { if (e.key === "Escape") $("detail").hidden = true; });
