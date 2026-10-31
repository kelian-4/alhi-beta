import { moveVector, resolveMove } from "./plan.js";

const SPEED = 3.2;
const TURN_SPEED = 1.8;
const LOOK_MOUSE = 0.0022;
const LOOK_TOUCH = 0.005;
const PITCH_LIMIT = Math.PI / 2 - 0.15;
const STICK_RADIUS = 56;
const TAP_MS = 300;
const TAP_PX = 10;

const MOVE_KEYS = {
  KeyW: [1, 0],
  ArrowUp: [1, 0],
  KeyS: [-1, 0],
  ArrowDown: [-1, 0],
  KeyD: [0, 1],
  KeyA: [0, -1],
};
const TURN_KEYS = { ArrowLeft: 1, ArrowRight: -1 };
const ACTION_KEYS = new Set(["KeyE", "Enter"]);

function createStick(parent) {
  const ring = document.createElement("div");
  ring.className = "museum-stick";
  const knob = document.createElement("div");
  knob.className = "museum-stick-knob";
  ring.appendChild(knob);
  parent.appendChild(ring);
  return {
    show(x, y) {
      ring.style.left = `${x}px`;
      ring.style.top = `${y}px`;
      knob.style.transform = "translate(-50%, -50%)";
      ring.classList.add("on");
    },
    move(dx, dy) {
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    },
    hide() {
      ring.classList.remove("on");
    },
  };
}

export class Controls {
  constructor({ element, plan, onAction, onActiveChange }) {
    this.element = element;
    this.plan = plan;
    this.onAction = onAction;
    this.onActiveChange = onActiveChange;
    this.x = plan.spawn.x;
    this.z = plan.spawn.z;
    this.yaw = plan.spawn.yaw;
    this.pitch = 0;
    this.active = false;
    this.dragLook = false;
    this.touchMode = window.matchMedia("(pointer: coarse)").matches;
    this.keys = new Set();
    this.joystick = null;
    this.look = null;
    this.stick = createStick(element.parentElement);
    this.bind();
  }

  setActive(value) {
    if (this.active === value) return;
    this.active = value;
    if (!value) this.keys.clear();
    this.onActiveChange(value);
  }

  start() {
    if (this.touchMode) {
      this.setActive(true);
      return;
    }
    const request = this.element.requestPointerLock?.();
    if (request && typeof request.catch === "function") {
      request.catch(() => {
        this.dragLook = true;
        this.setActive(true);
      });
    }
  }

  bind() {
    const el = this.element;

    window.addEventListener("keydown", (e) => {
      if (!this.active) return;
      if (e.code in MOVE_KEYS || e.code in TURN_KEYS) {
        this.keys.add(e.code);
        e.preventDefault();
      } else if (ACTION_KEYS.has(e.code) && !e.repeat) {
        e.preventDefault();
        this.onAction(null);
      }
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.keys.clear());

    document.addEventListener("pointerlockchange", () => {
      this.setActive(document.pointerLockElement === el);
    });
    document.addEventListener("pointerlockerror", () => {
      this.dragLook = true;
      this.setActive(true);
    });
    document.addEventListener("mousemove", (e) => {
      if (document.pointerLockElement !== el) return;
      this.turn(-e.movementX * LOOK_MOUSE, -e.movementY * LOOK_MOUSE);
    });

    el.addEventListener("pointerdown", (e) => this.onDown(e));
    el.addEventListener("pointermove", (e) => this.onMove(e));
    el.addEventListener("pointerup", (e) => this.onUp(e));
    el.addEventListener("pointercancel", (e) => this.onUp(e));
  }

  turn(dYaw, dPitch) {
    this.yaw += dYaw;
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch + dPitch));
  }

  onDown(e) {
    if (!this.active) return;
    if (e.pointerType === "mouse") {
      if (document.pointerLockElement === this.element) {
        this.onAction(null);
      } else if (this.dragLook) {
        this.look = { id: e.pointerId, x: e.clientX, y: e.clientY, mouse: true };
        this.element.setPointerCapture(e.pointerId);
      }
      return;
    }
    this.element.setPointerCapture(e.pointerId);
    const rect = this.element.getBoundingClientRect();
    if (e.clientX - rect.left < rect.width / 2 && !this.joystick) {
      this.joystick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
      this.stick.show(e.clientX - rect.left, e.clientY - rect.top);
    } else if (!this.look) {
      this.look = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        sx: e.clientX,
        sy: e.clientY,
        t: performance.now(),
        moved: false,
      };
    }
  }

  onMove(e) {
    const joy = this.joystick;
    if (joy && joy.id === e.pointerId) {
      let dx = e.clientX - joy.ox;
      let dy = e.clientY - joy.oy;
      const length = Math.hypot(dx, dy);
      if (length > STICK_RADIUS) {
        dx = (dx / length) * STICK_RADIUS;
        dy = (dy / length) * STICK_RADIUS;
      }
      joy.x = dx / STICK_RADIUS;
      joy.y = dy / STICK_RADIUS;
      this.stick.move(dx, dy);
      return;
    }
    const look = this.look;
    if (look && look.id === e.pointerId) {
      const k = look.mouse ? LOOK_MOUSE : LOOK_TOUCH;
      this.turn(-(e.clientX - look.x) * k, -(e.clientY - look.y) * k);
      look.x = e.clientX;
      look.y = e.clientY;
      if (!look.mouse && Math.hypot(e.clientX - look.sx, e.clientY - look.sy) > TAP_PX) {
        look.moved = true;
      }
    }
  }

  onUp(e) {
    if (this.joystick && this.joystick.id === e.pointerId) {
      this.joystick = null;
      this.stick.hide();
      return;
    }
    const look = this.look;
    if (look && look.id === e.pointerId) {
      this.look = null;
      if (!look.mouse && !look.moved && performance.now() - look.t < TAP_MS) {
        this.onAction({ x: e.clientX, y: e.clientY });
      }
    }
  }

  update(dt) {
    if (!this.active) return;
    let forward = 0;
    let strafe = 0;
    let turn = 0;
    this.keys.forEach((code) => {
      if (code in MOVE_KEYS) {
        forward += MOVE_KEYS[code][0];
        strafe += MOVE_KEYS[code][1];
      } else if (code in TURN_KEYS) {
        turn += TURN_KEYS[code];
      }
    });
    if (this.joystick) {
      strafe += this.joystick.x;
      forward -= this.joystick.y;
    }
    forward = Math.max(-1, Math.min(1, forward));
    strafe = Math.max(-1, Math.min(1, strafe));
    this.yaw += turn * TURN_SPEED * dt;
    const { dx, dz } = moveVector(forward, strafe, this.yaw, SPEED, dt);
    const next = resolveMove({ x: this.x, z: this.z }, dx, dz, this.plan);
    this.x = next.x;
    this.z = next.z;
  }
}
