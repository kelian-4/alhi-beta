import { PageFlip } from "page-flip/dist/js/page-flip.module.js";

const library = document.getElementById("library");
const wrap = library;
const stage = document.getElementById("book-stage");
const sources = document.getElementById("book-sources");
const spines = Array.from(document.querySelectorAll(".book-spine"));
const returnBtn = document.getElementById("book-return");
const prevBtn = document.getElementById("book-prev");
const nextBtn = document.getElementById("book-next");
const indicator = document.getElementById("book-indicator");
const searchInput = document.getElementById("book-search-input");
const results = document.getElementById("book-results");

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const FLIP_TIME = reduceMotion ? 1 : 900;
const FLIGHT_TIME = 1800;

const normalize = (value) =>
  String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

let mode = "shelf";
let current = null;
let flip = null;
let people = [];
let pendingKey = null;
let highlightTimer = null;

function setMode(next) {
  mode = next;
  wrap.dataset.mode = next;
}

function frames(count) {
  return new Promise((resolve) => {
    const step = (n) => (n <= 0 ? resolve() : requestAnimationFrame(() => step(n - 1)));
    step(count);
  });
}

function container() {
  return stage.firstElementChild;
}

function refresh() {
  if (!flip) return;
  const total = flip.getPageCount();
  const i = flip.getCurrentPageIndex();
  const landscape = flip.getOrientation() === "landscape";
  const inner = total - 2;

  let state = "open";
  if (landscape && i === 0) state = "cover";
  else if (landscape && i >= total - 1) state = "back";
  container().dataset.state = state;
  container().dataset.orientation = landscape ? "landscape" : "portrait";
  container().dataset.edge = i === 0 ? "start" : i >= total - 1 ? "end" : "mid";

  let label;
  if (i === 0) label = "Couverture";
  else if (i >= total - 1) label = "Dernière de couverture";
  else if (landscape && i + 1 < total - 1) label = "Pages " + i + "–" + (i + 1) + " / " + inner;
  else label = "Page " + i + " / " + inner;
  indicator.textContent = label;

  prevBtn.disabled = i === 0;
  nextBtn.disabled = i >= total - 1;
}

function findLive(key) {
  return stage.querySelector('.person[data-key="' + key + '"]');
}

function highlight(key) {
  stage.querySelectorAll(".person.is-found").forEach((el) => el.classList.remove("is-found"));
  const el = findLive(key);
  if (!el) return;
  el.classList.add("is-found");
  clearTimeout(highlightTimer);
  highlightTimer = setTimeout(() => el.classList.remove("is-found"), 3200);
}

function onFlip() {
  refresh();
  if (pendingKey) {
    const key = pendingKey;
    pendingKey = null;
    highlight(key);
  }
}

function onState(event) {
  if (!flip) return;
  if (event.data === "read") {
    refresh();
    return;
  }
  const landscape = flip.getOrientation() === "landscape";
  if (landscape && flip.getCurrentPageIndex() === 0) container().dataset.state = "open";
}

function openBook(period) {
  const source = sources.querySelector('[data-period="' + period + '"]');
  const book = document.createElement("div");
  book.className = "book is-fresh";
  stage.replaceChildren(book);

  const pages = Array.from(source.querySelectorAll(".book-page")).map((el) => el.cloneNode(true));
  people = Array.from(source.querySelectorAll(".person")).map((el) => ({
    key: el.dataset.key,
    name: el.dataset.name,
    section: el.dataset.section,
    page: Number(el.dataset.page),
    haystack: normalize(el.dataset.name + " " + el.dataset.section),
  }));

  flip = new PageFlip(book, {
    width: 440,
    height: 600,
    size: "stretch",
    minWidth: 260,
    maxWidth: 640,
    minHeight: 354,
    maxHeight: 873,
    showCover: true,
    usePortrait: true,
    mobileScrollSupport: false,
    maxShadowOpacity: 0.45,
    flippingTime: FLIP_TIME,
    showPageCorners: !reduceMotion,
    swipeDistance: 30,
  });
  flip.loadFromHTML(pages);
  flip.on("flip", onFlip);
  flip.on("changeOrientation", refresh);
  flip.on("changeState", onState);
  refresh();
  frames(2).then(() => book.classList.remove("is-fresh"));
}

function closeBook() {
  if (flip) {
    try {
      flip.destroy();
    } catch (e) {
      flip = null;
    }
  }
  flip = null;
  people = [];
  pendingKey = null;
  stage.replaceChildren();
}

function coverRect() {
  const r = container().getBoundingClientRect();
  if (flip.getOrientation() === "portrait") return r;
  return { left: r.left + r.width / 4, top: r.top, width: r.width / 2, height: r.height };
}

function buildFly(tab, period, target, spine) {
  const box = library.getBoundingClientRect();
  const style = getComputedStyle(library);
  const P = parseFloat(style.perspective) || 1800;
  const [ox, oy] = style.perspectiveOrigin.split(" ").map(parseFloat);

  const W = target.width;
  const H = target.height;
  const st = spine.height / H;
  const T = spine.width / st;

  const s0 = (st * P) / (P + (st * W) / 2);
  const m0 = st / s0;
  const se = P / (P + T / 2);

  const spineCenter = { x: spine.left - box.left + spine.width / 2, y: spine.top - box.top + spine.height / 2 };
  const targetCenter = { x: target.left - box.left + W / 2, y: target.top - box.top + H / 2 };
  const start = { x: ox + (spineCenter.x - ox) / m0, y: oy + (spineCenter.y - oy) / m0 };
  const end = { x: ox + (targetCenter.x - ox) * se, y: oy + (targetCenter.y - oy) * se };

  const el = document.createElement("div");
  el.className = "fly";
  Object.assign(el.style, {
    width: T + "px",
    height: H + "px",
    left: targetCenter.x - T / 2 + "px",
    top: targetCenter.y - H / 2 + "px",
  });

  const spineFace = tab.cloneNode(true);
  spineFace.removeAttribute("aria-label");
  spineFace.setAttribute("aria-hidden", "true");
  spineFace.tabIndex = -1;
  spineFace.classList.add("fly-face");
  Object.assign(spineFace.style, {
    visibility: "visible",
    width: spine.width + "px",
    height: spine.height + "px",
    left: (T - spine.width) / 2 + "px",
    top: (H - spine.height) / 2 + "px",
    transform: "translateZ(" + W / 2 + "px) scale(" + 1 / st + ")",
  });

  const cover = sources.querySelector('[data-period="' + period + '"] .book-cover');
  const coverFace = cover.cloneNode(true);
  coverFace.classList.add("fly-face");
  Object.assign(coverFace.style, {
    width: W + "px",
    height: H + "px",
    left: (T - W) / 2 + "px",
    top: "0px",
    transform: "translateX(" + T / 2 + "px) rotateY(90deg)",
  });

  el.append(spineFace, coverFace);
  library.appendChild(el);

  const sx = start.x - targetCenter.x;
  const sy = start.y - targetCenter.y;
  const mid = s0 + (1 - s0) * 0.5;
  const at = (x, y, z, k, r) => "translate3d(" + x + "px, " + y + "px, " + z + "px) scale3d(" + k + ", " + k + ", " + k + ") rotateY(" + r + "deg)";
  const keyframes = [
    { transform: at(sx, sy, 0, s0, 0), offset: 0 },
    { transform: at(sx, sy, 240, s0, 0), offset: 0.22 },
    { transform: at(sx * 0.5, sy * 0.5 - 40, 340, mid, -55), offset: 0.6 },
    { transform: at(end.x - targetCenter.x, end.y - targetCenter.y, 0, se, -90), offset: 1 },
  ];
  return { el, keyframes };
}

function restRect(tab) {
  const room = library.querySelector(".lib-room");
  room.style.transition = "none";
  room.style.transform = "none";
  const rect = tab.getBoundingClientRect();
  void room.offsetHeight;
  room.style.transform = "";
  void room.offsetHeight;
  room.style.transition = "";
  return rect;
}

async function fly(tab, period, target, direction, spine) {
  const { el, keyframes } = buildFly(tab, period, target, spine);
  const animation = el.animate(keyframes, {
    duration: FLIGHT_TIME,
    easing: "cubic-bezier(0.45, 0.05, 0.25, 1)",
    fill: "both",
    direction,
  });
  try {
    await animation.finished;
  } catch (e) {
    animation.cancel();
  }
  el.remove();
}

async function takeBook(tab) {
  if (mode !== "shelf") return;
  const period = tab.dataset.period;
  if (gl) return takeBook3d(tab, period);
  const spine = tab.getBoundingClientRect();
  setMode("taking");
  openBook(period);
  current = { tab, period };
  await frames(3);
  if (reduceMotion) {
    tab.style.visibility = "hidden";
  } else {
    const flight = fly(tab, period, coverRect(), "normal", spine);
    tab.style.visibility = "hidden";
    await flight;
  }
  setMode("reading");
  stage.focus({ preventScroll: true });
}

async function takeBook3d(tab, period) {
  setMode("taking");
  openBook(period);
  current = { tab, period };
  await gl.take(period);
  await frames(2);
  setMode("reading");
  stage.focus({ preventScroll: true });
}

async function putBack() {
  if (mode !== "reading" || !current) return;
  const { tab, period } = current;
  searchInput.value = "";
  hideResults();
  container().classList.add("is-fresh");
  flip.turnToPage(0);
  refresh();
  await frames(2);
  if (gl) {
    setMode("returning");
    await gl.putBack(period);
  } else {
    const target = coverRect();
    const spine = restRect(tab);
    setMode("returning");
    if (!reduceMotion) await fly(tab, period, target, "reverse", spine);
    tab.style.visibility = "";
  }
  closeBook();
  current = null;
  setMode("shelf");
  tab.focus({ preventScroll: true });
}

function jumpTo(page) {
  if (flip) flip.flip(page);
}

function hideResults() {
  results.hidden = true;
  results.replaceChildren();
}

function choose(person) {
  hideResults();
  const el = findLive(person.key);
  const item = el && el.closest(".stf__item");
  const visible = item && getComputedStyle(item).display !== "none";
  if (visible) {
    highlight(person.key);
    return;
  }
  pendingKey = person.key;
  jumpTo(person.page);
  setTimeout(() => {
    if (pendingKey === person.key) {
      pendingKey = null;
      highlight(person.key);
    }
  }, FLIP_TIME + 600);
}

function renderResults(found) {
  results.replaceChildren();
  if (found.length === 0) {
    const li = document.createElement("li");
    li.className = "book-result-empty";
    li.textContent = "Aucun résultat dans cette promotion";
    results.appendChild(li);
  }
  found.forEach((person) => {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    const name = document.createElement("strong");
    name.textContent = person.name;
    const meta = document.createElement("span");
    meta.textContent = person.section + " · p. " + person.page;
    button.append(name, meta);
    button.addEventListener("click", () => choose(person));
    li.appendChild(button);
    results.appendChild(li);
  });
  results.hidden = false;
}

searchInput.addEventListener("input", () => {
  const q = normalize(searchInput.value.trim());
  if (q.length < 2) {
    hideResults();
    return;
  }
  renderResults(people.filter((p) => p.haystack.includes(q)).slice(0, 8));
});

searchInput.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    hideResults();
  } else if (event.key === "Enter") {
    const q = normalize(searchInput.value.trim());
    const first = q.length >= 2 ? people.find((p) => p.haystack.includes(q)) : null;
    if (first) choose(first);
  }
});

document.addEventListener("click", (event) => {
  if (!event.target.closest(".book-search")) hideResults();
});

stage.addEventListener("click", (event) => {
  const link = event.target.closest("a.toc-link");
  if (!link) return;
  event.preventDefault();
  jumpTo(Number(link.dataset.page));
});

prevBtn.addEventListener("click", () => flip && flip.flipPrev());
nextBtn.addEventListener("click", () => flip && flip.flipNext());

document.addEventListener("keydown", (event) => {
  if (mode !== "reading" || !flip || event.target.closest("input, textarea, select")) return;
  if (event.key === "ArrowRight") flip.flipNext();
  else if (event.key === "ArrowLeft") flip.flipPrev();
  else if (event.key === "Escape") putBack();
});

spines.forEach((tab) => tab.addEventListener("click", () => takeBook(tab)));
returnBtn.addEventListener("click", putBack);

const wanted = new URLSearchParams(window.location.search).get("promo");
const wantedSpine = wanted ? Array.from(spines).find((tab) => tab.dataset.period === wanted) : null;
if (wantedSpine) window.setTimeout(() => takeBook(wantedSpine), 500);

let gl = null;

const startGl = async () => {
  const host = document.createElement("div");
  host.className = "lib-gl-host";
  library.prepend(host);
  try {
    const periods = Array.from(new Set(spines.map((tab) => tab.dataset.period))).sort();
    const module = await import("./library3d.js");
    const instance = await module.startLibrary({ library, host, periods });
    if (!instance) {
      host.remove();
      return;
    }
    gl = instance;
    const hint = document.createElement("p");
    hint.className = "lib-gl-hint";
    hint.textContent = "Choisis un livre sur l'étagère";
    library.append(hint);
    const access = document.createElement("ul");
    access.className = "sr-only";
    access.setAttribute("aria-label", "Livres des promotions");
    for (const period of periods) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = `Ouvrir le livre ${period}`;
      button.addEventListener("click", () => takeBook(spines.find((tab) => tab.dataset.period === period)));
      button.addEventListener("focus", () => gl.setHover(period));
      button.addEventListener("blur", () => gl.setHover(null));
      item.append(button);
      access.append(item);
    }
    library.append(access);
    library.addEventListener("library:pick", (event) => takeBook(spines.find((tab) => tab.dataset.period === event.detail)));
    library.addEventListener("library:hover", (event) => {
      hint.textContent = event.detail ? `Livre ${event.detail} · clique pour le prendre` : "Choisis un livre sur l'étagère";
    });
  } catch (error) {
    gl = null;
    host.remove();
    console.error("Bibliothèque 3D indisponible, étagère simple conservée", error);
  }
};
if ("requestIdleCallback" in window) window.requestIdleCallback(startGl, { timeout: 1500 });
else window.setTimeout(startGl, 400);
