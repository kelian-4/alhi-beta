export const makeCanvas = (w, h) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
};

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function leatherCanvas(color, seed, size = 128) {
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext("2d");
  const rand = mulberry(seed);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < size * 14; i++) {
    ctx.fillStyle = `rgba(${rand() > 0.5 ? "255,240,220" : "0,0,0"},${0.04 + rand() * 0.08})`;
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 2.2, 1 + rand() * 1.4);
  }
  return canvas;
}

export function coverCanvas({ color, period, seed }) {
  const w = 528;
  const h = 720;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(leatherCanvas(color, seed, 256), 0, 0, w, h);
  const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, h * 0.75);
  vignette.addColorStop(0, "rgba(255,255,255,0.06)");
  vignette.addColorStop(1, "rgba(0,0,0,0.38)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#d9b86a";
  ctx.lineWidth = 7;
  ctx.strokeRect(34, 34, w - 68, h - 68);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#b08c46";
  ctx.strokeRect(52, 52, w - 104, h - 104);
  ctx.textAlign = "center";
  ctx.fillStyle = "#e6c878";
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 2;
  ctx.font = '600 34px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText("ARCHIVE", w / 2, 170);
  ctx.font = '700 64px Georgia, "Times New Roman", serif';
  ctx.fillText("ALI", w / 2, 290);
  ctx.beginPath();
  ctx.arc(w / 2, 400, 70, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#d9b86a";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2, 350);
  ctx.lineTo(w / 2 + 38, 400);
  ctx.lineTo(w / 2, 450);
  ctx.lineTo(w / 2 - 38, 400);
  ctx.closePath();
  ctx.fill();
  ctx.font = '600 50px Georgia, "Times New Roman", serif';
  ctx.fillText(period, w / 2, 585, w - 150);
  return canvas;
}

export function backCoverCanvas({ color, seed }) {
  const w = 528;
  const h = 720;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(leatherCanvas(color, seed, 256), 0, 0, w, h);
  const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, h * 0.75);
  vignette.addColorStop(0, "rgba(255,255,255,0.06)");
  vignette.addColorStop(1, "rgba(0,0,0,0.38)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#d9b86a";
  ctx.lineWidth = 7;
  ctx.strokeRect(34, 34, w - 68, h - 68);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#b08c46";
  ctx.strokeRect(52, 52, w - 104, h - 104);
  ctx.fillStyle = "#e6c878";
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 2;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2 - 20, 70, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#d9b86a";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2, h / 2 - 70);
  ctx.lineTo(w / 2 + 38, h / 2 - 20);
  ctx.lineTo(w / 2, h / 2 + 30);
  ctx.lineTo(w / 2 - 38, h / 2 - 20);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = "center";
  ctx.font = '600 24px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText("AFRICA LEADERSHIP HIGHER INSTITUTE", w / 2, h - 110, w - 120);
  return canvas;
}

export const heroColors = ["#b3263f", "#a31f34", "#1e5c48", "#23407d"];

export function coverImage(kind, { period, index }) {
  const color = heroColors[index % heroColors.length];
  const canvas = kind === "back" ? backCoverCanvas({ color, seed: 51 + index }) : coverCanvas({ color, period, seed: 41 + index });
  return canvas.toDataURL("image/webp", 0.9);
}

function goldGradient(ctx, y, thickness) {
  const g = ctx.createLinearGradient(0, y, 0, y + thickness);
  g.addColorStop(0, "#f2d894");
  g.addColorStop(0.5, "#c9a24f");
  g.addColorStop(1, "#8d6a2a");
  return g;
}

export function spineCanvas({ color, band, title, seed }) {
  const width = 128;
  const height = 512;
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext("2d");
  const rand = mulberry(seed);
  ctx.drawImage(leatherCanvas(color, seed, 128), 0, 0, width, height);
  const round = ctx.createLinearGradient(0, 0, width, 0);
  round.addColorStop(0, "rgba(0,0,0,0.5)");
  round.addColorStop(0.2, "rgba(255,255,255,0.1)");
  round.addColorStop(0.42, "rgba(255,255,255,0.18)");
  round.addColorStop(0.7, "rgba(0,0,0,0.05)");
  round.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = round;
  ctx.fillRect(0, 0, width, height);
  const bar = (y, t) => {
    ctx.fillStyle = goldGradient(ctx, y, t);
    ctx.fillRect(width * 0.08, y, width * 0.84, t);
  };
  if (band || title) {
    bar(height * 0.05, 7);
    bar(height * 0.05 + 12, 3);
    bar(height * 0.93, 7);
    bar(height * 0.93 - 8, 3);
    if (!title) {
      bar(height * 0.2, 4);
      bar(height * 0.8, 4);
    }
  }
  if (title) {
    const plateH = height * 0.64;
    const plateY = (height - plateH) / 2;
    ctx.fillStyle = "rgba(18,8,4,0.6)";
    ctx.fillRect(width * 0.12, plateY, width * 0.76, plateH);
    ctx.strokeStyle = "#c9a24f";
    ctx.lineWidth = 3;
    ctx.strokeRect(width * 0.12 + 4, plateY + 4, width * 0.76 - 8, plateH - 8);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#f2d894";
    ctx.shadowColor = "rgba(0,0,0,0.75)";
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 1;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '700 46px Georgia, "Times New Roman", serif';
    ctx.fillText(title, 0, 0, plateH * 0.9);
    ctx.restore();
  } else {
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = "rgba(240,215,150,0.35)";
      ctx.fillRect(width * 0.3, height * (0.3 + i * 0.13), width * (0.25 + rand() * 0.4), 3);
    }
  }
  return canvas;
}

export function pageEdgeCanvas() {
  const canvas = makeCanvas(128, 64);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#eadfc2";
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = "rgba(110,90,50,0.35)";
  for (let x = 2; x < 128; x += 3) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, 64);
    ctx.stroke();
  }
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, "rgba(0,0,0,0.18)");
  g.addColorStop(0.5, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.18)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 64);
  return canvas;
}
