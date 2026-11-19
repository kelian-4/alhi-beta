import type * as THREE from 'three';
import { textsOf } from '../artworks/artworksData';
import type { PlayerControls } from '../controls/PlayerControls';
import { t } from '../i18n/strings';
import { drawArtwork, drawRoom, drawVisitor, MAP_COLORS, MapProjection, sizeCanvas, spotInFront, visitorState, type MapRoom } from './mapDrawing';

const PADDING = 14;

interface Badge {
  x: number;
  y: number;
  radius: number;
}

export class RoomMap {
  private readonly controls: PlayerControls;
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly plan: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly list: HTMLOListElement;
  private readonly key: HTMLElement;
  private ctx: CanvasRenderingContext2D | null = null;
  private room: MapRoom | null = null;
  private projection: MapProjection | null = null;
  private badges: Badge[] = [];
  private active: number | null = null;
  private drawn = '';

  constructor(parent: HTMLElement, controls: PlayerControls) {
    this.controls = controls;
    this.root = document.createElement('div');
    this.root.className = 'room-map';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-labelledby', 'room-map-title');
    this.root.innerHTML = `
      <div class="room-map__panel">
        <header class="room-map__header">
          <h2 class="room-map__title" id="room-map-title"></h2>
          <button type="button" class="room-map__close"></button>
        </header>
        <div class="room-map__body">
          <div class="room-map__plan"><canvas class="room-map__canvas" aria-hidden="true"></canvas></div>
          <ol class="room-map__list"></ol>
        </div>
        <p class="room-map__key"></p>
      </div>`;
    const find = <T extends HTMLElement>(selector: string) => this.root.querySelector<T>(selector)!;
    this.title = find('.room-map__title');
    this.closeButton = find<HTMLButtonElement>('.room-map__close');
    this.plan = find('.room-map__plan');
    this.canvas = find<HTMLCanvasElement>('.room-map__canvas');
    this.list = find<HTMLOListElement>('.room-map__list');
    this.key = find('.room-map__key');
    parent.append(this.root);

    this.closeButton.addEventListener('click', () => this.close());
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });
    this.list.addEventListener('pointerover', (event) => this.setActive(this.itemIndex(event.target)));
    const leave = (event: PointerEvent) => event.pointerType === 'mouse' && this.setActive(null);
    this.list.addEventListener('pointerleave', leave);
    this.list.addEventListener('focusin', (event) => this.setActive(this.itemIndex(event.target)));
    this.list.addEventListener('focusout', () => this.setActive(null));
    this.canvas.addEventListener('pointermove', (event) => this.setActive(this.badgeAt(event), true));
    this.canvas.addEventListener('pointerleave', leave);
    this.canvas.addEventListener('pointerdown', (event) => this.setActive(this.badgeAt(event), true));
    document.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('resize', this.layout);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(room: MapRoom): void {
    if (this.isOpen) return;
    this.controls.enabled = false;
    this.controls.unlock();
    this.room = room;
    this.active = null;
    this.render(room);
    this.root.hidden = false;
    this.layout();
    this.closeButton.focus({ preventScroll: true });
  }

  close(byEscape = false): void {
    if (!this.isOpen) return;
    this.root.hidden = true;
    this.closeButton.blur();
    this.room = null;
    this.controls.enabled = true;
    this.controls.resume(byEscape);
  }

  update(camera: THREE.PerspectiveCamera): void {
    const { room, projection: p, ctx } = this;
    if (!this.isOpen || !room || !p || !ctx) return;
    const state = `${visitorState(p, camera)} ${this.active} ${p.width} ${p.height}`;
    if (state === this.drawn) return;
    this.drawn = state;

    ctx.clearRect(0, 0, p.width, p.height);
    drawRoom(ctx, room, p, { wall: 2, rope: 1.5, artwork: 5 });
    if (this.active !== null) drawArtwork(ctx, room, p, room.artworks[this.active], MAP_COLORS.focus, 7);
    drawVisitor(ctx, p, camera, { cone: Math.max(40, p.scale * 2.2), dot: 6 });
    this.drawBadges(ctx, room);
  }

  private render(room: MapRoom): void {
    const text = t();
    this.title.textContent = room.caption;
    this.closeButton.textContent = text.room.closeMap;
    this.closeButton.setAttribute('aria-label', text.room.closeMapLabel);
    this.list.setAttribute('aria-label', text.room.works);
    this.list.innerHTML = room.artworks
      .map(({ artwork }, index) => {
        const { title, author } = textsOf(artwork);
        const meta = author ?? text.artwork.unknownArtist;
        return `
          <li class="room-map__item" data-index="${index}" tabindex="0">
            <span class="room-map__number">${index + 1}</span>
            <span class="room-map__text">
              <span class="room-map__work">${escapeHtml(title)}</span>
              <span class="room-map__meta">${escapeHtml(meta)}</span>
            </span>
          </li>`;
      })
      .join('');
    const close = this.controls.isTouchMode ? '' : `<span>${text.room.mapKeys}</span>`;
    this.key.innerHTML = `
      <span class="room-map__key-you">${text.room.you}</span>
      <span class="room-map__key-rope">${text.room.rope}</span>
      ${close}`;
  }

  private readonly layout = (): void => {
    const room = this.room;
    if (!this.isOpen || !room) return;
    const box = this.plan.getBoundingClientRect();
    const p = MapProjection.fit(room.bounds, box.width, box.height, PADDING);
    this.projection = p;
    this.ctx = sizeCanvas(this.canvas, p);
    this.drawn = '';
  };

  private drawBadges(ctx: CanvasRenderingContext2D, room: MapRoom): void {
    const p = this.projection!;
    const radius = Math.min(Math.max(p.scale * 0.32, 9), 13);
    const distance = Math.min(Math.max(room.barrierDistance / 2, (radius + 6) / p.scale), room.barrierDistance);
    ctx.font = `600 ${Math.round(radius * 1.1)}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    this.badges = room.artworks.map((placed, index) => {
      const spot = spotInFront(room, placed, distance);
      const badge = { x: p.x(spot.x), y: p.y(spot.z), radius };
      const active = index === this.active;
      const size = active ? radius + 2 : radius;
      ctx.fillStyle = active ? MAP_COLORS.focus : MAP_COLORS.artwork;
      ctx.strokeStyle = 'rgb(20 18 16 / 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(badge.x, badge.y, size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1c1a17';
      ctx.fillText(String(index + 1), badge.x, badge.y + 0.5);
      return badge;
    });
  }

  private setActive(index: number | null, reveal = false): void {
    if (index === this.active) return;
    this.active = index;
    this.canvas.style.cursor = index === null ? '' : 'pointer';
    for (const item of this.list.children) {
      const current = Number((item as HTMLElement).dataset.index) === index;
      item.classList.toggle('room-map__item--active', current);
      if (current && reveal) item.scrollIntoView({ block: 'nearest' });
    }
  }

  private itemIndex(target: EventTarget | null): number | null {
    const item = (target as HTMLElement | null)?.closest<HTMLElement>('.room-map__item');
    return item ? Number(item.dataset.index) : null;
  }

  private badgeAt(event: PointerEvent): number | null {
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const slack = event.pointerType === 'mouse' ? 4 : 14;
    let best: number | null = null;
    let bestDistance = Infinity;
    this.badges.forEach((badge, index) => {
      const distance = Math.hypot(badge.x - x, badge.y - y);
      if (distance <= badge.radius + slack && distance < bestDistance) {
        best = index;
        bestDistance = distance;
      }
    });
    return best;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (event.code === 'Escape' || event.code === 'KeyM') {
      this.close(event.code === 'Escape');
      event.preventDefault();
    }
  };
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.codePointAt(0)};`);
}
