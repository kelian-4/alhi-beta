import * as THREE from "three";
import { gsap } from "gsap";
import woodUrl from "../assets/library/wood.webp";
import woodHorizontalUrl from "../assets/library/wood-h.webp";
import { bookGroupKey, createBookGeometry } from "../lib/book-geometry.mjs";
import { createFrameMonitor, currentTier, lowerTier } from "../lib/quality.mjs";
import { coverCanvas, heroColors, leatherCanvas, makeCanvas, mulberry, pageEdgeCanvas, spineCanvas } from "../lib/cover-art.mjs";
import { createParquetTexture } from "../museum/scene/parquet.ts";
import { FLOOR_TONES } from "../museum/data/roomStyle.ts";
import {
  BASE_VIEW,
  CASE,
  FRONT_Z,
  HOVER_PULL,
  LAMP,
  PROMO,
  TABLE,
  TIMES,
  applyBasis,
  baseViewFor,
  catmull,
  flightPoints,
  lyingBasis,
  planLibrary,
  readingLayout,
} from "../lib/library3d-plan.mjs";

function shade(hex, amount) {
  const value = parseInt(hex.slice(1), 16);
  const channel = (shift) => Math.max(0, Math.min(255, Math.round(((value >> shift) & 255) * amount)));
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}

function tex(canvas, anisotropy, repeat) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  if (repeat) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat[0], repeat[1]);
  }
  return texture;
}

function endpaperCanvas() {
  const canvas = makeCanvas(256, 360);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#efe4c8";
  ctx.fillRect(0, 0, 256, 360);
  const rand = mulberry(11);
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = `rgba(120,95,50,${0.02 + rand() * 0.05})`;
    ctx.fillRect(rand() * 256, rand() * 360, 1 + rand() * 2, 1);
  }
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, "rgba(0,0,0,0.0)");
  g.addColorStop(1, "rgba(0,0,0,0.22)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 360);
  return canvas;
}

function plasterCanvas() {
  const canvas = makeCanvas(256, 256);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#6f7a63";
  ctx.fillRect(0, 0, 256, 256);
  const rand = mulberry(5);
  for (let i = 0; i < 5000; i++) {
    ctx.fillStyle = `rgba(${rand() > 0.5 ? "255,255,240" : "20,30,10"},${0.015 + rand() * 0.035})`;
    ctx.fillRect(rand() * 256, rand() * 256, 1 + rand() * 4, 1 + rand() * 4);
  }
  return canvas;
}

function softCircle() {
  const canvas = makeCanvas(64, 64);
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,235,200,1)");
  g.addColorStop(1, "rgba(255,235,200,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return canvas;
}

export async function startLibrary({ library, host, periods, onReady }) {
  const probe = makeCanvas(2, 2);
  if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) return null;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let tier = currentTier();
  const renderer = new THREE.WebGLRenderer({ antialias: tier.antialias, powerPreference: tier.name === "basse" ? "default" : "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier.pixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = tier.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const canvas = renderer.domElement;
  canvas.className = "lib-canvas";
  canvas.setAttribute("aria-hidden", "true");
  host.append(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x120d09);
  scene.fog = new THREE.Fog(0x120d09, 7, 16);
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), tier.anisotropy);
  const camera = new THREE.PerspectiveCamera(BASE_VIEW.fov, 1, 0.05, 60);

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
  const [woodV, woodH] = await Promise.all([loadWood(woodUrl.src), loadWood(woodHorizontalUrl.src)]);
  const woodMaterial = (source, width, height, color = 0xc9ad94) => {
    if (!source) return new THREE.MeshStandardMaterial({ color: 0x4b2f1c, roughness: 0.55 });
    const map = source.clone();
    map.needsUpdate = true;
    map.repeat.set(Math.max(0.15, width / 1.1), Math.max(0.15, height / 1.1));
    return new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.4, roughness: 0.5, metalness: 0, color });
  };

  const plan = planLibrary(periods);
  const root = new THREE.Group();
  scene.add(root);
  const box = (w, h, d, material, x, y, z, parent = root, cast = true) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const parquet = createParquetTexture(anisotropy, FLOOR_TONES[1]);
  parquet.wrapS = parquet.wrapT = THREE.RepeatWrapping;
  parquet.repeat.set(5, 5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ map: parquet, roughness: 0.42, metalness: 0.02 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 3);
  floor.receiveShadow = true;
  root.add(floor);

  const plaster = tex(plasterCanvas(), anisotropy, [5, 3]);
  const wallMaterial = new THREE.MeshStandardMaterial({ map: plaster, roughness: 0.92 });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), wallMaterial);
  backWall.position.set(0, 3, -CASE.depth - 0.02);
  backWall.receiveShadow = true;
  root.add(backWall);
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), wallMaterial);
    wall.rotation.y = -side * Math.PI / 2;
    wall.position.set(side * 5.4, 3, 3 - 1);
    wall.receiveShadow = true;
    root.add(wall);
  }
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ color: 0x2b211a, roughness: 1 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 6, 3);
  root.add(ceiling);

  const wainscot = woodMaterial(woodV, 1.4, 1.1, 0x9b826b);
  box(14, 1.05, 0.05, wainscot, 0, 0.525, -CASE.depth - 0.0, root, false);
  box(14, 0.06, 0.09, woodMaterial(woodH, 1.4, 0.1), 0, 1.07, -CASE.depth + 0.02, root, false);

  const caseGroup = new THREE.Group();
  root.add(caseGroup);
  const sideMat = woodMaterial(woodV, 0.4, CASE.height);
  for (const s of [-1, 1]) box(CASE.side, CASE.height, CASE.depth, sideMat, s * (CASE.width / 2 - CASE.side / 2), CASE.height / 2, -CASE.depth / 2 + FRONT_Z, caseGroup);
  const plankMat = woodMaterial(woodH, 1.6, 0.4, 0xb89d86);
  const back = box(CASE.width - 2 * CASE.side, CASE.height - CASE.base - CASE.top, 0.02, woodMaterial(woodV, 1.2, 0.6, 0x6b5442), 0, CASE.base + (CASE.height - CASE.base - CASE.top) / 2, -CASE.depth + 0.01 + FRONT_Z, caseGroup);
  back.castShadow = false;
  box(CASE.width - 2 * CASE.side, CASE.base, CASE.depth, plankMat, 0, CASE.base / 2, -CASE.depth / 2 + FRONT_Z, caseGroup);
  box(CASE.width + 0.1, CASE.top * 0.55, CASE.depth + 0.08, plankMat, 0, CASE.height - CASE.top * 0.28, -CASE.depth / 2 + FRONT_Z + 0.02, caseGroup);
  box(CASE.width + 0.2, CASE.top * 0.3, CASE.depth + 0.14, plankMat, 0, CASE.height + CASE.top * 0.05, -CASE.depth / 2 + FRONT_Z + 0.05, caseGroup);
  box(CASE.width - 2 * CASE.side, CASE.top * 0.45, CASE.depth, plankMat, 0, CASE.height - CASE.top * 0.8, -CASE.depth / 2 + FRONT_Z, caseGroup);
  for (const row of plan.rows) {
    box(CASE.width - 2 * CASE.side, CASE.plank, CASE.depth - 0.01, plankMat, 0, row.floor - CASE.plank / 2, -CASE.depth / 2 + FRONT_Z, caseGroup);
  }

  const unitBox = createBookGeometry(tier.name === "basse");
  const cache = new Map();
  const cached = (key, make) => {
    if (!cache.has(key)) cache.set(key, make());
    return cache.get(key);
  };
  const edgeTexture = tex(pageEdgeCanvas(), anisotropy);
  const edgeMaterial = new THREE.MeshStandardMaterial({ map: edgeTexture, roughness: 0.9 });
  const endpaperMaterial = new THREE.MeshStandardMaterial({ map: tex(endpaperCanvas(), anisotropy), roughness: 0.92 });
  const groups = new Map();
  for (const row of plan.rows) {
    for (const book of row.books) {
      const key = bookGroupKey(book, tier.name === "basse");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(book);
    }
  }
  const placer = new THREE.Object3D();
  for (const [key, list] of groups) {
    const first = list[0];
    const spine = cached(`spine|${key}`, () =>
      new THREE.MeshStandardMaterial({ map: tex(spineCanvas({ color: first.color, band: first.band, title: null, seed: 1 }), anisotropy), roughness: 0.58 }));
    const cover = cached(`cover|${first.color}`, () => new THREE.MeshStandardMaterial({ map: tex(leatherCanvas(first.color, 3, 64), anisotropy), roughness: 0.62 }));
    const dark = cached(`dark|${first.color}`, () => new THREE.MeshStandardMaterial({ color: shade(first.color, 0.45), roughness: 0.85 }));
    const mesh = new THREE.InstancedMesh(unitBox, tier.name === "basse" ? [cover, spine] : [cover, edgeMaterial, dark, spine], list.length);
    list.forEach((book, i) => {
      placer.position.set(book.x, book.y, FRONT_Z - book.d / 2 + book.pull);
      placer.rotation.set(0, 0, -book.tilt);
      placer.scale.set(book.w, book.h, book.d);
      placer.updateMatrix();
      mesh.setMatrixAt(i, placer.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    caseGroup.add(mesh);
  }

  const heroes = new Map();
  plan.promos.forEach((promo, index) => {
    const color = heroColors[index % heroColors.length];
    const t = PROMO.thickness;
    const c = PROMO.cover;
    const h = PROMO.height;
    const d = PROMO.depth;
    const group = new THREE.Group();
    group.name = `livre-${promo.period}`;
    const glow = [];
    const leather = new THREE.MeshStandardMaterial({ map: tex(leatherCanvas(color, 21 + index, 128), anisotropy), roughness: 0.55 });
    const spineMat = new THREE.MeshStandardMaterial({ map: tex(spineCanvas({ color, band: true, title: promo.period, seed: 31 + index }), anisotropy), roughness: 0.5 });
    const frontMat = new THREE.MeshStandardMaterial({ map: tex(coverCanvas({ color, period: promo.period, seed: 41 + index }), anisotropy), roughness: 0.5 });
    glow.push(leather, spineMat, frontMat);
    const add = (mesh, parent = group) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.period = promo.period;
      parent.add(mesh);
      return mesh;
    };
    add(new THREE.Mesh(new THREE.BoxGeometry(c, h, d), [endpaperMaterial, leather, leather, leather, leather, leather]), group).position.set(-t / 2 + c / 2, 0, 0);
    const pages = add(new THREE.Mesh(new THREE.BoxGeometry(t - 2 * c, h - 0.008, d - 0.008), [endpaperMaterial, endpaperMaterial, edgeMaterial, edgeMaterial, edgeMaterial, edgeMaterial]));
    pages.position.set(0, 0, -0.002);
    const spine = add(new THREE.Mesh(new THREE.CylinderGeometry(t / 2, t / 2, h, 28, 1, true, -Math.PI / 2, Math.PI), spineMat));
    spine.position.set(0, 0, d / 2 - 0.0005);
    spine.scale.set(1, 1, 0.6);
    spineMat.side = THREE.DoubleSide;
    add(new THREE.Mesh(new THREE.BoxGeometry(c, h, d), [frontMat, endpaperMaterial, leather, leather, leather, leather])).position.set(t / 2 - c / 2, 0, 0);
    const start = flightPointsFor(promo);
    group.position.set(...start.start);
    root.add(group);
    heroes.set(promo.period, { promo, group, glow, state: "shelf", hover: 0, hoverTween: null, flight: start });
  });

  function flightPointsFor(promo) {
    return flightPoints(promo);
  }

  const lampGroup = new THREE.Group();
  root.add(lampGroup);
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08a3e, roughness: 0.32, metalness: 0.85 });
  const tableMat = woodMaterial(woodH, 1.8, 1.0, 0xc2a58b);
  box(TABLE.width, TABLE.thickness, TABLE.depth, tableMat, TABLE.x, TABLE.top - TABLE.thickness / 2, TABLE.z);
  const legMat = woodMaterial(woodV, 0.2, 0.8, 0xa88f78);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.07, TABLE.top - TABLE.thickness, 0.07, legMat, TABLE.x + sx * (TABLE.width / 2 - 0.08), (TABLE.top - TABLE.thickness) / 2, TABLE.z + sz * (TABLE.depth / 2 - 0.08));
  box(TABLE.width - 0.2, 0.08, 0.03, tableMat, TABLE.x, TABLE.top - 0.12, TABLE.z + TABLE.depth / 2 - 0.08);
  box(TABLE.width - 0.2, 0.08, 0.03, tableMat, TABLE.x, TABLE.top - 0.12, TABLE.z - TABLE.depth / 2 + 0.08);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.025, 28), brass);
  lampBase.position.set(LAMP.x, TABLE.top + 0.0125, LAMP.z);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, LAMP.height - 0.1, 12), brass);
  lampStem.position.set(LAMP.x, TABLE.top + LAMP.height / 2 - 0.02, LAMP.z);
  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.17, 0.16, 32, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x1f5b3f, roughness: 0.3, metalness: 0.1, emissive: 0x0a2a18, side: THREE.DoubleSide }),
  );
  lampShade.position.set(LAMP.x, TABLE.top + LAMP.height, LAMP.z);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe2a8 }));
  bulb.position.set(LAMP.x, TABLE.top + LAMP.height - 0.03, LAMP.z);
  for (const part of [lampBase, lampStem, lampShade]) {
    part.castShadow = true;
    lampGroup.add(part);
  }
  lampGroup.add(bulb);

  const hemi = new THREE.HemisphereLight(0x8a96b0, 0x20150d, 0.68);
  scene.add(hemi);
  const lampLight = new THREE.SpotLight(0xffc880, 3.5, 7, 1.15, 0.8, 2);
  lampLight.position.set(LAMP.x, TABLE.top + LAMP.height - 0.03, LAMP.z);
  lampLight.target.position.set(0.1, TABLE.top, TABLE.z + 0.1);
  lampLight.castShadow = tier.shadows;
  lampLight.shadow.mapSize.set(Math.max(512, tier.shadowSize / 2), Math.max(512, tier.shadowSize / 2));
  lampLight.shadow.bias = -0.0004;
  lampLight.shadow.normalBias = 0.02;
  lampLight.shadow.radius = 5;
  scene.add(lampLight, lampLight.target);
  const keyLight = new THREE.SpotLight(0xffd9a6, 26, 12, 0.7, 0.85, 1.4);
  keyLight.position.set(-1.8, 3.1, 3.2);
  keyLight.target.position.set(0, 1.4, -0.1);
  keyLight.castShadow = tier.shadows;
  keyLight.shadow.mapSize.set(Math.max(512, tier.shadowSize * 0.75), Math.max(512, tier.shadowSize * 0.75));
  keyLight.shadow.bias = -0.0003;
  keyLight.shadow.normalBias = 0.02;
  keyLight.shadow.radius = 4;
  scene.add(keyLight, keyLight.target);
  const promoLight = new THREE.SpotLight(0xffe2b0, 14, 6, 0.42, 0.75, 1.6);
  promoLight.position.set(0, 2.3, 2.1);
  promoLight.target.position.set(0, plan.promos[0] ? plan.promos[0].floor + PROMO.height / 2 : 1.3, 0);
  scene.add(promoLight, promoLight.target);
  const windowLight = new THREE.DirectionalLight(0x9bb4e8, 0.45);
  windowLight.position.set(4, 2.5, 2);
  scene.add(windowLight);

  const dustCount = tier.dust ? 180 : 0;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustSeed = mulberry(99);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (dustSeed() - 0.5) * 3;
    dustPositions[i * 3 + 1] = 0.8 + dustSeed() * 1.6;
    dustPositions[i * 3 + 2] = 0.3 + dustSeed() * 2.4;
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ size: 0.014, map: tex(softCircle(), anisotropy), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe3b5 }));
  if (dustCount > 0) scene.add(dust);

  const lying = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(
      new THREE.Vector3(...applyBasis(lyingBasis(), [1, 0, 0])),
      new THREE.Vector3(...applyBasis(lyingBasis(), [0, 1, 0])),
      new THREE.Vector3(...applyBasis(lyingBasis(), [0, 0, 1])),
    ),
  );
  const standing = new THREE.Quaternion();

  const cam = { k: 0, sway: 0, size: { w: 1, h: 1 } };
  const upBase = new THREE.Vector3(0, 1, 0);
  const upReading = new THREE.Vector3(0, 0, -1);
  function applyCamera(time) {
    const aspect = cam.size.w / cam.size.h;
    const a = baseViewFor(aspect);
    const b = readingLayout(cam.size.w, cam.size.h);
    const k = cam.k;
    const lerp = (x, y) => x + (y - x) * k;
    const sway = reduce ? 0 : 1 - k;
    const dx = Math.sin(time * 0.00018) * 0.035 * sway;
    const dy = Math.sin(time * 0.00013) * 0.018 * sway;
    camera.fov = lerp(a.fov, b.fov);
    camera.aspect = aspect;
    camera.position.set(lerp(a.position[0], b.position[0]) + dx, lerp(a.position[1], b.position[1]) + dy, lerp(a.position[2], b.position[2]));
    camera.up.copy(upBase).lerp(upReading, k).normalize();
    camera.lookAt(lerp(a.target[0], b.target[0]), lerp(a.target[1], b.target[1]), lerp(a.target[2], b.target[2]));
    camera.updateProjectionMatrix();
  }

  function resize() {
    const rect = host.getBoundingClientRect();
    const w = Math.max(2, Math.round(rect.width));
    const h = Math.max(2, Math.round(rect.height));
    cam.size = { w, h };
    renderer.setSize(w, h, false);
    canvas.style.width = "100%";
    canvas.style.height = "100%";
  }
  resize();
  window.addEventListener("resize", resize);

  const state = { busy: false, paused: false, hovered: null, last: 0 };
  const monitor = createFrameMonitor();
  function degrade() {
    if (tier.name === "basse") return;
    tier = lowerTier(tier);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier.pixelRatio));
    renderer.shadowMap.enabled = tier.shadows;
    lampLight.castShadow = tier.shadows;
    keyLight.castShadow = tier.shadows;
    scene.traverse((object) => {
      if (object.material) [].concat(object.material).forEach((material) => (material.needsUpdate = true));
    });
    resize();
  }
  function frame(time) {
    requestAnimationFrame(frame);
    if (state.paused || document.hidden) return;
    if (tier.minFrameMs && time - state.last < tier.minFrameMs - 1) return;
    if (monitor.push(time - state.last)) degrade();
    state.last = time;
    if (!reduce && dustCount > 0) {
      const attr = dustGeometry.attributes.position;
      for (let i = 0; i < dustCount; i++) {
        attr.array[i * 3 + 1] += 0.00006 * (1 + (i % 5));
        attr.array[i * 3] += Math.sin(time * 0.0003 + i) * 0.00008;
        if (attr.array[i * 3 + 1] > 2.4) attr.array[i * 3 + 1] = 0.8;
      }
      attr.needsUpdate = true;
    }
    const pulse = reduce ? 0.3 : 0.3 + 0.15 * Math.sin(time * 0.0022);
    for (const hero of heroes.values()) {
      const glowWanted = hero.state !== "shelf" ? 0 : state.hovered === hero.promo.period ? 0.75 : pulse;
      for (const material of hero.glow) {
        material.emissive.setRGB(glowWanted * 0.55, glowWanted * 0.38, glowWanted * 0.14);
      }
    }
    if (state.busy || [...heroes.values()].some((hero) => hero.hoverTween && hero.hoverTween.isActive())) renderer.shadowMap.needsUpdate = true;
    applyCamera(time);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const targets = [];
    for (const hero of heroes.values()) if (hero.state === "shelf") targets.push(hero.group);
    const [hit] = raycaster.intersectObjects(targets, true);
    return hit ? hit.object.userData.period ?? null : null;
  }

  function setHover(period) {
    if (state.hovered === period) return;
    const previous = state.hovered ? heroes.get(state.hovered) : null;
    state.hovered = period;
    if (previous && previous.state === "shelf") {
      previous.hoverTween?.kill();
      previous.hoverTween = gsap.to(previous.group.position, { z: previous.flight.start[2], duration: 0.25, ease: "power2.out" });
    }
    const hero = period ? heroes.get(period) : null;
    if (hero && hero.state === "shelf") {
      hero.hoverTween?.kill();
      hero.hoverTween = gsap.to(hero.group.position, { z: hero.flight.start[2] + HOVER_PULL, duration: 0.25, ease: "power2.out" });
    }
    library.dispatchEvent(new CustomEvent("library:hover", { detail: period }));
  }

  canvas.addEventListener("pointermove", (event) => {
    if (state.busy) return;
    const period = pick(event);
    canvas.style.cursor = period ? "pointer" : "default";
    setHover(period);
  });
  canvas.addEventListener("pointerleave", () => setHover(null));
  canvas.addEventListener("click", (event) => {
    if (state.busy) return;
    const period = pick(event);
    if (period) library.dispatchEvent(new CustomEvent("library:pick", { detail: period }));
  });

  const ease = (t) => t * t * (3 - 2 * t);

  function take(period) {
    const hero = heroes.get(period);
    if (!hero || state.busy || hero.state !== "shelf") return Promise.resolve(false);
    state.busy = true;
    hero.hoverTween?.kill();
    setHover(null);
    const f = hero.flight;
    const pos = hero.group.position;
    const flight = { t: 0 };
    const quat = hero.group.quaternion;
    return new Promise((resolve) => {
      const tl = gsap.timeline({
        onComplete: () => {
          hero.state = "table";
          state.busy = false;
          resolve(true);
        },
      });
      tl.to(pos, { z: f.pulled[2], duration: TIMES.pull, ease: "power2.out" });
      tl.to(pos, { y: f.lifted[1], z: f.lifted[2], duration: TIMES.lift, ease: "power1.inOut" });
      tl.add("fly");
      tl.to(flight, {
        t: 1,
        duration: TIMES.flight,
        ease: "power2.inOut",
        onUpdate: () => {
          const p = catmull(f.curve, flight.t);
          pos.set(p[0], p[1], p[2]);
          quat.slerpQuaternions(standing, lying, ease(Math.min(1, flight.t / 0.85)));
        },
      }, "fly");
      tl.to(cam, { k: 1, duration: TIMES.flight + TIMES.land + TIMES.zoom, ease: "power2.inOut" }, "fly");
      tl.addLabel("land", `fly+=${TIMES.flight}`);
      tl.to(pos, { y: f.end[1] + 0.012, duration: TIMES.land, ease: "power3.in" }, "land");
      tl.to(pos, { y: f.end[1], duration: 0.22, ease: "bounce.out" }, ">");
    });
  }

  function putBack(period) {
    const hero = heroes.get(period);
    if (!hero || state.busy || hero.state !== "table") return Promise.resolve(false);
    state.busy = true;
    const f = hero.flight;
    const pos = hero.group.position;
    const flight = { t: 1 };
    const quat = hero.group.quaternion;
    hero.group.visible = true;
    return new Promise((resolve) => {
      const tl = gsap.timeline({
        onComplete: () => {
          hero.state = "shelf";
          state.busy = false;
          resolve(true);
        },
      });
      tl.to(pos, { y: f.above[1], duration: TIMES.land, ease: "power2.out" });
      tl.add("fly");
      tl.to(flight, {
        t: 0,
        duration: TIMES.flight,
        ease: "power2.inOut",
        onUpdate: () => {
          const p = catmull(f.curve, flight.t);
          pos.set(p[0], p[1], p[2]);
          quat.slerpQuaternions(standing, lying, ease(Math.min(1, flight.t / 0.85)));
        },
      }, "fly");
      tl.to(cam, { k: 0, duration: TIMES.flight, ease: "power2.inOut" }, "fly");
      tl.to(pos, { y: f.pulled[1], z: f.pulled[2], duration: TIMES.lift, ease: "power1.inOut" });
      tl.to(pos, { z: f.start[2], duration: TIMES.pull, ease: "power2.in" });
    });
  }

  function setBookVisible(period, visible) {
    const hero = heroes.get(period);
    if (!hero) return;
    hero.group.visible = visible;
    renderer.shadowMap.needsUpdate = true;
  }

  function reading() {
    const rect = host.getBoundingClientRect();
    const layout = readingLayout(rect.width, rect.height);
    const stageWidth = layout.stageWidth * rect.width;
    return {
      landscape: layout.landscape,
      cx: layout.cover.cx * rect.width,
      cy: layout.cover.cy * rect.height,
      coverWidth: layout.cover.w * rect.width,
      coverHeight: layout.cover.h * rect.height,
      stageWidth,
    };
  }

  library.dataset.gl = "on";
  const api = { take, putBack, setHover, setBookVisible, reading, pause: (value) => (state.paused = value), state };
  onReady?.(api);
  return { ...api, renderer };
}
