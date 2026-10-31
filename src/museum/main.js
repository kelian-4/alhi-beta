import * as THREE from "three";
import { planHall, EYE_HEIGHT } from "./plan.js";
import { buildHall } from "./hall.js";
import { Controls } from "./controls.js";

const MAX_USE_DISTANCE = 4;
const PROMPT_INTERVAL = 0.12;
const TOAST_MS = 1800;

function createRenderer(canvas) {
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    return renderer;
  } catch {
    return null;
  }
}

async function loadFonts() {
  if (!document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load('500 64px "Newsreader"'),
      document.fonts.load('400 32px "Newsreader"'),
      document.fonts.load('400 32px "Inter"'),
    ]);
  } catch {
    return;
  }
}

function loadTexture(url) {
  return new Promise((resolve) => {
    new THREE.TextureLoader().load(url, resolve, undefined, () => resolve(null));
  });
}

function periodOf(object) {
  let node = object;
  while (node) {
    if (node.userData && node.userData.period !== undefined) return node.userData.period;
    node = node.parent;
  }
  return null;
}

async function init() {
  const root = document.getElementById("museum");
  const canvas = root.querySelector("canvas");
  const data = JSON.parse(document.getElementById("museum-data").textContent);
  const prompt = document.getElementById("museum-prompt");
  const toast = document.getElementById("museum-toast");

  const renderer = createRenderer(canvas);
  if (!renderer) {
    root.classList.add("no-webgl");
    return;
  }

  const [floorMap] = await Promise.all([loadTexture(data.floorTexture), loadFonts()]);

  const plan = planHall(data.periods);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdfe6ea);
  const hall = buildHall(plan, { floorMap });
  scene.add(hall.group);

  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 80);
  camera.rotation.order = "YXZ";
  const raycaster = new THREE.Raycaster();

  function resize() {
    const width = root.clientWidth;
    const height = root.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(root);
  resize();

  function pick(ndc) {
    camera.updateMatrixWorld();
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(hall.doors, true)[0];
    if (!hit) return null;
    const period = periodOf(hit.object);
    return period === null ? null : { period, distance: hit.distance };
  }

  let toastTimer = 0;
  function say(text) {
    toast.textContent = text;
    toast.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("on"), TOAST_MS);
  }

  function onAction(point) {
    let ndc = { x: 0, y: 0 };
    if (point) {
      const rect = canvas.getBoundingClientRect();
      ndc = {
        x: ((point.x - rect.left) / rect.width) * 2 - 1,
        y: -(((point.y - rect.top) / rect.height) * 2 - 1),
      };
    }
    const target = pick(ndc);
    if (!target) return;
    if (target.distance > MAX_USE_DISTANCE) {
      say("Approchez-vous de la porte.");
      return;
    }
    window.location.href = `${data.promoBase}/${encodeURIComponent(target.period)}`;
  }

  const controls = new Controls({
    element: canvas,
    plan,
    onAction,
    onActiveChange: (active) => {
      root.classList.toggle("active", active);
      if (!active) prompt.classList.remove("on");
    },
  });

  document.getElementById("museum-enter").addEventListener("click", () => controls.start());

  function updatePrompt() {
    if (!controls.active || controls.touchMode) return;
    const target = pick({ x: 0, y: 0 });
    if (target && target.distance <= MAX_USE_DISTANCE) {
      prompt.textContent = `Entrer dans la promotion ${target.period} (E ou clic)`;
      prompt.classList.add("on");
    } else {
      prompt.classList.remove("on");
    }
  }

  const clock = new THREE.Clock();
  let promptTimer = 0;
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.1);
    controls.update(dt);
    camera.position.set(controls.x, EYE_HEIGHT, controls.z);
    camera.rotation.set(controls.pitch, controls.yaw, 0);
    promptTimer += dt;
    if (promptTimer > PROMPT_INTERVAL) {
      promptTimer = 0;
      updatePrompt();
    }
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  root.classList.add("ready");
  frame();
}

init();
