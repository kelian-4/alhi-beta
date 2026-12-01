import { coverImage } from "../lib/cover-art.mjs";
import { PageFlip } from "page-flip/dist/js/page-flip.module.js";

const library = document.getElementById("library");
const wrap = library;
const stage = document.getElementById("book-stage");
const sources = document.getElementById("book-sources");
const list = document.getElementById("lib-list");
const returnBtn = document.getElementById("book-return");
const prevBtn = document.getElementById("book-prev");
const nextBtn = document.getElementById("book-next");
const indicator = document.getElementById("book-indicator");
const searchInput = document.getElementById("book-search-input");
const results = document.getElementById("book-results");

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const FLIP_TIME = reduceMotion ? 1 : 900;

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
let gl = null;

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
  const order = Array.from(list.querySelectorAll("button[data-period]"), (button) => button.dataset.period).sort();
  const coverIndex = Math.max(0, order.indexOf(period));
  for (const el of pages) {
    if (!el.classList.contains("book-cover")) continue;
    const art = document.createElement("img");
    art.className = "book-cover-art";
    art.alt = "";
    art.src = coverImage(el.classList.contains("book-cover-back") ? "back" : "front", { period, index: coverIndex });
    el.replaceChildren(art);
  }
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
    minWidth: 150,
    maxWidth: 640,
    minHeight: 205,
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

function placeStage() {
  if (!gl) return;
  const r = gl.reading();
  stage.style.left = `${r.cx}px`;
  stage.style.top = `${r.cy}px`;
  stage.style.width = `${r.stageWidth}px`;
  if (flip) flip.update();
}

function clearStage() {
  stage.style.removeProperty("left");
  stage.style.removeProperty("top");
  stage.style.removeProperty("width");
}

function openCover() {
  window.setTimeout(() => {
    if (mode === "reading" && flip && flip.getCurrentPageIndex() === 0) flip.flipNext();
  }, reduceMotion ? 0 : 500);
}

async function takeBook(period) {
  if (mode !== "shelf" || !period) return;
  setMode("taking");
  openBook(period);
  current = { period };
  if (gl) {
    const arrived = await gl.take(period);
    if (!arrived) {
      closeBook();
      current = null;
      setMode("shelf");
      return;
    }
    placeStage();
    await frames(2);
    setMode("reading");
    window.setTimeout(() => gl && current && gl.setBookVisible(period, false), 280);
  } else {
    await frames(2);
    setMode("reading");
  }
  stage.focus({ preventScroll: true });
  openCover();
}

async function putBack() {
  if (mode !== "reading" || !current) return;
  const { period } = current;
  searchInput.value = "";
  hideResults();
  container().classList.add("is-fresh");
  flip.turnToPage(0);
  refresh();
  await frames(2);
  if (gl) gl.setBookVisible(period, true);
  setMode("returning");
  if (gl) await gl.putBack(period);
  else await new Promise((resolve) => window.setTimeout(resolve, 380));
  closeBook();
  clearStage();
  current = null;
  setMode("shelf");
  const button = list.querySelector(`button[data-period="${period}"]`);
  if (button) button.focus({ preventScroll: true });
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

returnBtn.addEventListener("click", putBack);

const buttons = Array.from(list.querySelectorAll("button[data-period]"));
buttons.forEach((button) => button.addEventListener("click", () => takeBook(button.dataset.period)));

window.addEventListener("resize", () => {
  if (gl && mode === "reading") placeStage();
});

const startGl = async () => {
  const host = document.createElement("div");
  host.className = "lib-gl-host";
  library.prepend(host);
  try {
    const periods = buttons.map((button) => button.dataset.period).sort();
    const module = await import("./library3d.js");
    const instance = await module.startLibrary({ library, host, periods });
    if (!instance) throw new Error("WebGL indisponible");
    gl = instance;
    const hint = document.createElement("p");
    hint.className = "lib-gl-hint";
    hint.textContent = "Choisis un livre sur l'étagère";
    library.append(hint);
    buttons.forEach((button) => {
      button.addEventListener("focus", () => gl.setHover(button.dataset.period));
      button.addEventListener("blur", () => gl.setHover(null));
    });
    library.addEventListener("library:pick", (event) => takeBook(event.detail));
    library.addEventListener("library:hover", (event) => {
      hint.textContent = event.detail ? `Livre ${event.detail} · clique pour le prendre` : "Choisis un livre sur l'étagère";
    });
  } catch (error) {
    gl = null;
    host.remove();
    library.dataset.gl = "off";
    console.error("Bibliothèque 3D indisponible, liste simple des promotions", error);
  }
  const wanted = new URLSearchParams(window.location.search).get("promo");
  if (wanted && buttons.some((button) => button.dataset.period === wanted)) window.setTimeout(() => takeBook(wanted), 500);
};
startGl();
