import * as THREE from "three";

const SERIF = '"Newsreader", Georgia, serif';
const SANS = '"Inter", system-ui, sans-serif';

function canvasTexture(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function fitSize(ctx, text, weight, family, maxWidth, start, min) {
  let size = start;
  ctx.font = `${weight} ${size}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && size > min) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

function wrapLines(ctx, text, maxWidth) {
  const lines = [];
  let current = "";
  for (const word of text.split(/\s+/)) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(candidate).width > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function signTexture(text) {
  return canvasTexture(512, 160, (ctx, w, h) => {
    ctx.fillStyle = "#f3efe2";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#2b2118";
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    const maxWidth = w - 80;
    fitSize(ctx, text, 500, SERIF, maxWidth, 86, 28);
    ctx.fillStyle = "#2b2118";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, h / 2 + 4, maxWidth);
  });
}

export function boardTexture(title, subtitle, message) {
  return canvasTexture(1024, 428, (ctx, w, h) => {
    ctx.fillStyle = "#fbfaf6";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#cfc8b4";
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    const maxWidth = w - 140;
    ctx.fillStyle = "#2b2118";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    fitSize(ctx, title, 500, SERIF, maxWidth, 104, 40);
    ctx.fillText(title, w / 2, 150, maxWidth);
    fitSize(ctx, subtitle, 400, SANS, maxWidth, 34, 20);
    ctx.fillStyle = "#6b6252";
    ctx.fillText(subtitle, w / 2, 210, maxWidth);
    ctx.font = `400 38px ${SERIF}`;
    ctx.fillStyle = "#2b2118";
    wrapLines(ctx, message, maxWidth).forEach((line, i) => {
      ctx.fillText(line, w / 2, 298 + i * 50, maxWidth);
    });
  });
}
