import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import woodUrl from "../assets/library/wood.webp";
import woodHorizontalUrl from "../assets/library/wood-h.webp";
import { planShelf3d } from "../lib/shelf3d-plan.mjs";

const FOV = 30;
const PARALLAX = 14;
const HOVER_PULL = 0.9;

function relativeRect(element, origin) {
  const rect = element.getBoundingClientRect();
  return { x: rect.left - origin.left, y: rect.top - origin.top, w: rect.width, h: rect.height };
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shade(hex, amount) {
  const value = parseInt(hex.slice(1), 16);
  const channel = (shift) => Math.max(0, Math.min(255, Math.round(((value >> shift) & 255) * amount)));
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}

function canvasTexture(canvas, anisotropy) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function spineCanvas({ w, h, color, band, title, seed }) {
  const width = 128;
  const height = Math.min(1024, Math.round((width * h) / w));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const rand = mulberry(seed);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);
  const grain = ctx.createImageData(width, height);
  for (let i = 0; i < grain.data.length; i += 4) {
    const v = (rand() - 0.5) * 38;
    grain.data[i] = grain.data[i + 1] = grain.data[i + 2] = v > 0 ? 255 : 0;
    grain.data[i + 3] = Math.abs(v) * 0.9;
  }
  ctx.putImageData(grain, 0, 0);
  const round = ctx.createLinearGradient(0, 0, width, 0);
  round.addColorStop(0, "rgba(0,0,0,0.55)");
  round.addColorStop(0.16, "rgba(255,255,255,0.10)");
  round.addColorStop(0.4, "rgba(255,255,255,0.16)");
  round.addColorStop(0.62, "rgba(0,0,0,0.04)");
  round.addColorStop(1, "rgba(0,0,0,0.58)");
  ctx.fillStyle = round;
  ctx.fillRect(0, 0, width, height);
  const gold = (y, thickness) => {
    const g = ctx.createLinearGradient(0, y, 0, y + thickness);
    g.addColorStop(0, "#f2d894");
    g.addColorStop(0.5, "#c9a24f");
    g.addColorStop(1, "#8d6a2a");
    ctx.fillStyle = g;
    ctx.fillRect(width * 0.1, y, width * 0.8, thickness);
  };
  if (band || title) {
    gold(height * 0.06, Math.max(3, height * 0.012));
    gold(height * 0.075 + height * 0.012, Math.max(1.5, height * 0.005));
    gold(height * 0.92, Math.max(3, height * 0.012));
    gold(height * 0.905 - height * 0.005, Math.max(1.5, height * 0.005));
  }
  if (title) {
    const plateH = height * 0.62;
    const plateY = (height - plateH) / 2;
    ctx.fillStyle = "rgba(20,10,4,0.55)";
    ctx.fillRect(width * 0.14, plateY, width * 0.72, plateH);
    ctx.strokeStyle = "#c9a24f";
    ctx.lineWidth = 2;
    ctx.strokeRect(width * 0.14 + 3, plateY + 3, width * 0.72 - 6, plateH - 6);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#f2d894";
    ctx.shadowColor = "rgba(0,0,0,0.7)";
    ctx.shadowBlur = 2;
    ctx.shadowOffsetY = 1;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const size = Math.min(width * 0.34, plateH / (title.length * 0.62 + 1));
    ctx.font = `600 ${Math.round(size)}px Georgia, "Times New Roman", serif`;
    ctx.fillText(title, 0, 0, plateH * 0.92);
    ctx.restore();
  }
  return canvas;
}

function coverCanvas(color, seed) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const rand = mulberry(seed);
  ctx.fillStyle = shade(color, 0.85);
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(${rand() > 0.5 ? "255,255,255" : "0,0,0"},${0.05 + rand() * 0.07})`;
    ctx.fillRect(rand() * 64, rand() * 64, 1 + rand() * 2, 1);
  }
  return canvas;
}

function pagesCanvas(color) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#e9dcbc";
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = "rgba(120,100,60,0.28)";
  ctx.lineWidth = 1;
  for (let y = 8; y < 56; y += 3) {
    ctx.beginPath();
    ctx.moveTo(6, y + 0.5);
    ctx.lineTo(58, y + 0.5);
    ctx.stroke();
  }
  ctx.fillStyle = shade(color, 0.8);
  ctx.fillRect(0, 0, 64, 6);
  ctx.fillRect(0, 58, 64, 6);
  const g = ctx.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0, "rgba(0,0,0,0.25)");
  g.addColorStop(0.5, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.25)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return canvas;
}

export async function enhanceShelf({ library, room }) {
  const probe = document.createElement("canvas");
  if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) return null;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.className = "lib-gl";
  canvas.setAttribute("aria-hidden", "true");
  room.insertBefore(canvas, room.querySelector(".lib-sign"));

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment;
  scene.environmentIntensity = 0.28;

  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 100000);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const loader = new THREE.TextureLoader();
  const loadWood = (url) =>
    new Promise((resolve) => {
      loader.load(url, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.anisotropy = anisotropy;
        resolve(texture);
      }, undefined, () => resolve(null));
    });
  const [woodVertical, woodHorizontal] = await Promise.all([loadWood(woodUrl), loadWood(woodHorizontalUrl)]);

  const state = { books: new Map(), taken: new Set(), hovered: null, parallax: { x: 0, y: 0, tx: 0, ty: 0 }, dirty: true, running: false, plan: null };
  let group = null;
  let resources = [];
  const track = (resource) => {
    resources.push(resource);
    return resource;
  };

  const woodMaterial = (texture, width, height, horizontal) => {
    if (!texture) return track(new THREE.MeshStandardMaterial({ color: 0x4b2f1c, roughness: 0.6 }));
    const map = texture.clone();
    map.needsUpdate = true;
    const scale = 420;
    map.repeat.set(Math.max(0.2, width / scale), Math.max(0.2, height / scale));
    track(map);
    return track(new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: horizontal ? 1.6 : 1.2, roughness: 0.58, metalness: 0, color: 0xb59b86 }));
  };

  function build() {
    if (group) {
      scene.remove(group);
      for (const resource of resources) resource.dispose?.();
      resources = [];
      state.books.clear();
    }
    const roomRect = room.getBoundingClientRect();
    const size = { w: Math.round(roomRect.width), h: Math.round(roomRect.height) };
    if (size.w < 10 || size.h < 10) return;
    renderer.setSize(size.w, size.h, false);
    canvas.style.width = "100%";
    canvas.style.height = "100%";

    const caseElement = room.querySelector(".lib-case");
    const rowElements = Array.from(caseElement.querySelectorAll(".lib-row"));
    const unit = (roomRect.height * 0.58) / (rowElements.length * 19.5 + 3);
    const rows = rowElements.map((row) => ({
      plank: relativeRect(row.querySelector(".lib-plank"), roomRect),
      items: Array.from(row.querySelectorAll(".lib-books > *")).map((element) => {
        const promo = element.classList.contains("book-spine");
        return {
          type: promo ? "promo" : "filler",
          rect: relativeRect(element, roomRect),
          period: promo ? element.dataset.period : undefined,
          variant: promo ? Number(element.dataset.variant) : undefined,
          color: promo ? undefined : getComputedStyle(element).getPropertyValue("--c").trim(),
          band: element.classList.contains("has-band"),
        };
      }),
    }));
    const plan = planShelf3d({ room: size, frame: relativeRect(caseElement, roomRect), rows, unit });
    state.plan = plan;

    const cameraZ = size.h / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    camera.aspect = size.w / size.h;
    camera.far = cameraZ * 6;
    camera.position.set(0, 0, cameraZ);
    camera.updateProjectionMatrix();
    state.cameraZ = cameraZ;
    state.size = size;

    group = new THREE.Group();
    scene.add(group);

    const spot = new THREE.SpotLight(0xffd7a1, 2.6, 0, 0.95, 0.75, 0);
    spot.position.set(-size.w * 0.32, size.h * 0.85, cameraZ * 0.85);
    spot.target.position.set(0, -size.h * 0.05, -plan.shelfDepth / 2);
    spot.castShadow = true;
    spot.shadow.mapSize.set(2048, 2048);
    spot.shadow.camera.near = cameraZ * 0.3;
    spot.shadow.camera.far = cameraZ * 2.4;
    spot.shadow.bias = -0.0003;
    spot.shadow.normalBias = 1.2;
    spot.shadow.radius = 5;
    group.add(spot, spot.target);
    const fill = new THREE.HemisphereLight(0xffe6c4, 0x2a1a10, 0.55);
    group.add(fill);
    const rim = new THREE.DirectionalLight(0xffc98a, 0.35);
    rim.position.set(size.w * 0.6, size.h * 0.2, cameraZ);
    group.add(rim);

    const frame = plan.frame;
    const sideW = unit * 2;
    const back = new THREE.Mesh(
      track(new THREE.PlaneGeometry(frame.w, frame.h)),
      track(new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.9 })),
    );
    back.position.set(frame.x, frame.y, plan.backZ);
    back.receiveShadow = true;
    group.add(back);

    const addBox = (w, h, d, x, y, z, material, shadows = true) => {
      const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };
    for (const side of [-1, 1]) {
      addBox(sideW, frame.h, frame.d, frame.x + side * (frame.w / 2 - sideW / 2), frame.y, frame.z, woodMaterial(woodVertical, sideW, frame.h, false));
    }
    addBox(frame.w + unit * 1.2, unit * 1.6, frame.d + unit * 1.2, frame.x, frame.y + frame.h / 2 - unit * 0.2, frame.z - unit * 0.2, woodMaterial(woodHorizontal, frame.w, unit * 1.6, true));
    for (const plank of plan.planks) {
      addBox(plank.w, plank.h, plank.d, plank.x, plank.y, plank.z, woodMaterial(woodHorizontal, plank.w, plank.d, true));
    }

    const unitBox = track(new THREE.BoxGeometry(1, 1, 1));
    const cache = new Map();
    const cached = (key, make) => {
      if (!cache.has(key)) cache.set(key, make());
      return cache.get(key);
    };
    for (const book of plan.books) {
      const color = book.kind === "promo" ? ["#ad233a", "#8f1d31", "#2c2b33", "#6e2433"][book.variant % 4] : book.color || "#4a3a2a";
      const spine = book.kind === "promo"
        ? track(new THREE.MeshStandardMaterial({ map: track(canvasTexture(spineCanvas({ w: book.w, h: book.h, color, band: true, title: book.period, seed: book.seed }), anisotropy)), roughness: 0.62 }))
        : cached(`spine|${color}|${book.band}|${Math.round(book.w / 6)}|${Math.round(book.h / 12)}`, () =>
            track(new THREE.MeshStandardMaterial({ map: track(canvasTexture(spineCanvas({ w: book.w, h: book.h, color, band: book.band, title: null, seed: book.seed }), anisotropy)), roughness: 0.66 })));
      const cover = cached(`cover|${color}`, () => track(new THREE.MeshStandardMaterial({ map: track(canvasTexture(coverCanvas(color, book.seed), anisotropy)), roughness: 0.7 })));
      const pages = cached(`pages|${color}`, () => track(new THREE.MeshStandardMaterial({ map: track(canvasTexture(pagesCanvas(color), anisotropy)), roughness: 0.9 })));
      const dark = cached(`dark|${color}`, () => track(new THREE.MeshStandardMaterial({ color: shade(color, 0.4), roughness: 0.85 })));
      const mesh = new THREE.Mesh(unitBox, [cover, cover, pages, dark, spine, cover]);
      mesh.scale.set(book.w, book.h, book.d);
      const baseY = book.y;
      mesh.position.set(book.x, baseY, book.z);
      mesh.rotation.z = book.tilt;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      state.books.set(mesh.uuid, { mesh, book, offset: 0, target: 0, baseZ: book.z });
      if (book.period) state.books.set(book.period, state.books.get(mesh.uuid));
    }
    state.dirty = true;
  }

  function applyParallax() {
    const { parallax, cameraZ, size } = state;
    if (!size) return;
    const dx = parallax.x * PARALLAX;
    const dy = parallax.y * PARALLAX * 0.6;
    camera.position.set(dx, dy, cameraZ);
    camera.lookAt(dx, dy, 0);
    camera.setViewOffset(size.w, size.h, -dx, dy, size.w, size.h);
  }

  function frame() {
    state.running = false;
    const { parallax } = state;
    parallax.x += (parallax.tx - parallax.x) * 0.12;
    parallax.y += (parallax.ty - parallax.y) * 0.12;
    let moving = Math.abs(parallax.tx - parallax.x) > 0.002 || Math.abs(parallax.ty - parallax.y) > 0.002;
    for (const entry of new Set(state.books.values())) {
      const wanted = state.hovered && state.hovered === entry.book.period ? HOVER_PULL * 0.6 * entry.book.h * 0.1 : 0;
      entry.target = wanted;
      entry.offset += (entry.target - entry.offset) * 0.22;
      if (Math.abs(entry.target - entry.offset) > 0.05) moving = true;
      entry.mesh.position.z = entry.baseZ + entry.offset;
      entry.mesh.visible = !(entry.book.period && state.taken.has(entry.book.period));
    }
    applyParallax();
    renderer.render(scene, camera);
    state.dirty = false;
    if (moving) schedule();
  }

  function schedule() {
    if (state.running || library.dataset.mode !== "shelf") return;
    state.running = true;
    requestAnimationFrame(frame);
  }

  build();
  frame();
  library.dataset.gl = "on";

  const spines = Array.from(library.querySelectorAll(".book-spine"));
  const hover = (period) => {
    state.hovered = period;
    schedule();
  };
  for (const tab of spines) {
    tab.addEventListener("pointerenter", () => hover(tab.dataset.period));
    tab.addEventListener("pointerleave", () => hover(null));
    tab.addEventListener("focus", () => hover(tab.dataset.period));
    tab.addEventListener("blur", () => hover(null));
  }
  library.addEventListener("shelf:taken", (event) => {
    state.taken.add(event.detail);
    state.hovered = null;
    schedule();
  });
  library.addEventListener("shelf:returned", (event) => {
    state.taken.delete(event.detail);
    schedule();
  });
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduce) {
    window.addEventListener("pointermove", (event) => {
      if (library.dataset.mode !== "shelf") return;
      state.parallax.tx = (event.clientX / window.innerWidth - 0.5) * 2;
      state.parallax.ty = (event.clientY / window.innerHeight - 0.5) * 2;
      schedule();
    });
  }
  let timer = 0;
  window.addEventListener("resize", () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (library.dataset.mode !== "shelf") return;
      build();
      schedule();
    }, 150);
  });
  new MutationObserver(() => {
    if (library.dataset.mode === "shelf") schedule();
  }).observe(library, { attributes: true, attributeFilter: ["data-mode"] });
  return { rebuild: build, state };
}
