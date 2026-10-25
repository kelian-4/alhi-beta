import { PageFlip } from "page-flip/dist/js/page-flip.module.js";

const wrap = document.getElementById("library-wrap");
const library = document.getElementById("library");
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
  const W = target.width;
  const H = target.height;
  const s0 = spine.height / H;
  const T = spine.width / s0;

  const el = document.createElement("div");
  el.className = "fly";
  Object.assign(el.style, {
    width: T + "px",
    height: H + "px",
    left: target.left - box.left + W / 2 - T / 2 + "px",
    top: target.top - box.top + "px",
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
    transform: "translateZ(" + W / 2 + "px) scale(" + 1 / s0 + ")",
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

  const dx = spine.left + spine.width / 2 - (target.left + W / 2);
  const dy = spine.top + spine.height / 2 - (target.top + H / 2);
  const mid = s0 + (1 - s0) * 0.5;
  const keyframes = [
    { transform: "translate3d(" + dx + "px, " + dy + "px, 0px) scale(" + s0 + ") rotateY(0deg)", offset: 0 },
    { transform: "translate3d(" + dx + "px, " + dy + "px, 240px) scale(" + s0 + ") rotateY(0deg)", offset: 0.22 },
    { transform: "translate3d(" + dx * 0.5 + "px, " + (dy * 0.5 - 40) + "px, 340px) scale(" + mid + ") rotateY(-55deg)", offset: 0.6 },
    { transform: "translate3d(0px, 0px, 0px) scale(1) rotateY(-90deg)", offset: 1 },
  ];
  return { el, keyframes };
}

async function fly(tab, period, target, direction) {
  const spine = tab.getBoundingClientRect();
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
  setMode("taking");
  wrap.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  openBook(period);
  current = { tab, period };
  await frames(3);
  if (reduceMotion) {
    tab.style.visibility = "hidden";
  } else {
    const flight = fly(tab, period, coverRect(), "normal");
    tab.style.visibility = "hidden";
    await flight;
  }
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
  const target = coverRect();
  setMode("returning");
  if (!reduceMotion) await fly(tab, period, target, "reverse");
  tab.style.visibility = "";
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
