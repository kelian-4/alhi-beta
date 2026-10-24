import { PageFlip } from "page-flip/dist/js/page-flip.module.js";

const stage = document.getElementById("book-stage");
const sources = document.getElementById("book-sources");
const tabs = Array.from(document.querySelectorAll(".book-tab"));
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

let flip = null;
let people = [];
let pendingKey = null;
let highlightTimer = null;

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

function centerSpine(tab) {
  const row = tab.parentElement;
  row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
}

function openBook(period) {
  if (flip) {
    try {
      flip.destroy();
    } catch (e) {
      flip = null;
    }
    flip = null;
  }
  pendingKey = null;

  const source = sources.querySelector('[data-period="' + period + '"]');
  const book = document.createElement("div");
  book.className = "book";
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
    maxWidth: 500,
    minHeight: 354,
    maxHeight: 682,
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
  const active = tabs.find((t) => t.dataset.period === period);
  if (active) centerSpine(active);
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
  if (!flip || event.target.closest("input, textarea, select")) return;
  if (event.key === "ArrowRight") flip.flipNext();
  else if (event.key === "ArrowLeft") flip.flipPrev();
});

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    if (tab.getAttribute("aria-pressed") === "true") return;
    tabs.forEach((t) => t.setAttribute("aria-pressed", String(t === tab)));
    searchInput.value = "";
    hideResults();
    openBook(tab.dataset.period);
  });
});

const initial = tabs.find((t) => t.getAttribute("aria-pressed") === "true") || tabs[0];
if (initial) openBook(initial.dataset.period);
