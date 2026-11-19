export interface ProgressBarOptions {
  fastShare: number;
  fastDuration: number;
  finishDuration: number;
}

const CREEP_SHARE = 0.8;
const CREEP_TIME = 8;
const MAX_STEP = 0.05;

const easeOut = (t: number) => 1 - (1 - t) ** 3;

export class ProgressBar {
  private readonly track: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly options: ProgressBarOptions;
  private clock = 0;
  private lastFrame = 0;
  private real = 0;
  private value = 0;
  private finishing: { from: number; start: number; done: () => void } | null = null;
  private frame = 0;

  constructor(track: HTMLElement, fill: HTMLElement, options: ProgressBarOptions) {
    this.track = track;
    this.fill = fill;
    this.options = options;
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    this.draw(0);
  }

  start(): void {
    cancelAnimationFrame(this.frame);
    this.clock = 0;
    this.lastFrame = performance.now();
    this.real = 0;
    this.finishing = null;
    this.draw(0);
    this.frame = requestAnimationFrame(this.tick);
  }

  set(real: number): void {
    this.real = Math.max(this.real, Math.min(real, 1));
  }

  complete(done: () => void): void {
    if (!this.frame) {
      this.draw(1);
      done();
      return;
    }
    this.finishing = { from: this.value, start: this.clock, done };
  }

  private readonly tick = (): void => {
    const now = performance.now();
    this.clock += Math.min((now - this.lastFrame) / 1000, MAX_STEP);
    this.lastFrame = now;

    if (this.finishing) {
      const { from, start, done } = this.finishing;
      const t = Math.min((this.clock - start) / this.options.finishDuration, 1);
      this.draw(from + (1 - from) * easeOut(t));
      if (t === 1) {
        this.finishing = null;
        this.frame = 0;
        done();
        return;
      }
    } else {
      const { fastShare, fastDuration } = this.options;
      const fast = fastShare * easeOut(Math.min(this.clock / fastDuration, 1));
      const creep = CREEP_SHARE * (1 - Math.exp(-this.clock / CREEP_TIME));
      const slow = (1 - fastShare) * (creep + (1 - creep) * this.real);
      this.draw(Math.max(this.value, fast + slow));
    }
    this.frame = requestAnimationFrame(this.tick);
  };

  private draw(value: number): void {
    this.value = value;
    this.fill.style.transform = `scaleX(${value})`;
    const percent = String(Math.round(value * 100));
    if (this.track.getAttribute('aria-valuenow') !== percent) this.track.setAttribute('aria-valuenow', percent);
  }
}
