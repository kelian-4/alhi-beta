import type { PlayerControls } from '../controls/PlayerControls';
import type { MuseumPeriod } from '../data/catalog';
import { language } from '../i18n/language';
import { t } from '../i18n/strings';
import { bookHtml, escapeHtml, type BookLabels } from './bookHtml';
import { buildBookModel, searchPeople, type BookModel, type SearchEntry } from './bookModel';

type PageFlipInstance = InstanceType<(typeof import('page-flip/dist/js/page-flip.module.js'))['PageFlip']>;

const FLIP_TIME = 900;
const HIGHLIGHT_TIME = 3200;

export interface BookOptions {
  standalone?: boolean;
  closeLabel?: string;
  onClose?: () => void;
  links?: readonly { label: string; href: string }[];
}

export class BookOverlay {
  private readonly controls: PlayerControls | null;
  private readonly options: BookOptions;
  private readonly root: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly prevButton: HTMLButtonElement;
  private readonly nextButton: HTMLButtonElement;
  private readonly indicator: HTMLElement;
  private readonly searchInput: HTMLInputElement;
  private readonly results: HTMLUListElement;
  private readonly reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private flip: PageFlipInstance | null = null;
  private model: BookModel | null = null;
  private labels: BookLabels = t().book;
  private pendingKey: string | null = null;
  private highlightTimer = 0;
  private generation = 0;

  constructor(parent: HTMLElement, controls: PlayerControls | null, options: BookOptions = {}) {
    this.controls = controls;
    this.options = options;
    this.root = document.createElement('div');
    this.root.className = options.standalone ? 'book-overlay is-standalone' : 'book-overlay';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.innerHTML = `
      <div class="book-stage" tabindex="-1"></div>
      <div class="book-top"><button type="button" class="book-close"></button></div>
      <div class="book-search">
        <label class="book-sr" for="book-search-input"></label>
        <input id="book-search-input" type="search" autocomplete="off">
        <ul class="book-results" hidden></ul>
      </div>
      <div class="book-controls">
        <button type="button" class="book-nav book-nav--prev"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg><span></span></button>
        <span class="book-indicator" aria-live="polite"></span>
        <button type="button" class="book-nav book-nav--next"><span></span><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg></button>
      </div>`;
    const find = <T extends HTMLElement>(selector: string) => this.root.querySelector<T>(selector)!;
    this.stage = find('.book-stage');
    this.closeButton = find<HTMLButtonElement>('.book-close');
    this.prevButton = find<HTMLButtonElement>('.book-nav--prev');
    this.nextButton = find<HTMLButtonElement>('.book-nav--next');
    this.indicator = find('.book-indicator');
    this.searchInput = find<HTMLInputElement>('input');
    this.results = find<HTMLUListElement>('.book-results');
    parent.append(this.root);

    this.closeButton.addEventListener('click', () => this.dismiss());
    for (const link of options.links ?? []) {
      const anchor = document.createElement('a');
      anchor.className = 'book-link';
      anchor.href = link.href;
      anchor.textContent = link.label;
      this.root.querySelector('.book-top')!.append(anchor);
    }
    this.prevButton.addEventListener('click', () => this.flip?.flipPrev());
    this.nextButton.addEventListener('click', () => this.flip?.flipNext());
    this.stage.addEventListener('click', this.onStageClick);
    this.root.addEventListener('click', (event) => {
      if (!(event.target as Element).closest('.book-search')) this.hideResults();
    });
    this.searchInput.addEventListener('input', () => this.onSearch());
    this.searchInput.addEventListener('keydown', this.onSearchKey);
    document.addEventListener('keydown', this.onKeyDown);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  async open(period: MuseumPeriod): Promise<void> {
    if (this.isOpen) return;
    const lang = language();
    this.labels = t().book;
    const generation = ++this.generation;
    if (this.controls) {
      this.controls.enabled = false;
      this.controls.unlock();
    }
    this.root.setAttribute('aria-label', this.labels.dialog(period.id));
    this.closeButton.textContent = this.options.closeLabel ?? this.labels.close;
    this.closeButton.setAttribute('aria-label', this.options.closeLabel ?? this.labels.closeLabel);
    this.root.querySelector('label')!.textContent = this.labels.searchLabel;
    this.searchInput.placeholder = this.labels.searchPlaceholder;
    this.searchInput.value = '';
    this.prevButton.setAttribute('aria-label', this.labels.previous);
    this.nextButton.setAttribute('aria-label', this.labels.next);
    this.prevButton.querySelector('span')!.textContent = this.labels.previous;
    this.nextButton.querySelector('span')!.textContent = this.labels.next;
    this.hideResults();
    this.root.hidden = false;

    try {
      const model = buildBookModel(
        {
          id: period.id,
          sections: period.sections.map((section) => ({ id: section.id, name: section.name })),
          artworks: period.artworks,
          preface: period.preface,
          counts: period.counts,
        },
        lang,
        this.labels.preface,
      );
      this.model = model;
      const logoUrl = `${import.meta.env.BASE_URL.replace(/\/$/, '')}/logo.png`;
      const holder = document.createElement('div');
      holder.innerHTML = bookHtml(model, { period: period.id, labels: this.labels, logoUrl }).join('');
      const pages = Array.from(holder.children) as HTMLElement[];

      const { PageFlip } = await import('page-flip/dist/js/page-flip.module.js');
      if (generation !== this.generation || !this.isOpen) return;

      const book = document.createElement('div');
      book.className = 'book is-fresh';
      this.stage.replaceChildren(book);
      const flip = new PageFlip(book, {
        width: 440,
        height: 600,
        size: 'stretch',
        minWidth: 260,
        maxWidth: 640,
        minHeight: 354,
        maxHeight: 873,
        showCover: true,
        usePortrait: true,
        mobileScrollSupport: false,
        maxShadowOpacity: 0.45,
        flippingTime: this.reduceMotion ? 1 : FLIP_TIME,
        showPageCorners: !this.reduceMotion,
        swipeDistance: 30,
      });
      this.flip = flip;
      flip.loadFromHTML(pages);
      flip.on('flip', () => this.onFlip());
      flip.on('changeOrientation', () => this.refresh());
      flip.on('changeState', (event) => this.onState(event.data));
      this.refresh();
      requestAnimationFrame(() => requestAnimationFrame(() => book.classList.remove('is-fresh')));
      this.stage.focus({ preventScroll: true });
    } catch (error) {
      console.error('Livre : ouverture impossible', error);
      this.close();
    }
  }

  private dismiss(byEscape = false): void {
    if (this.options.standalone) this.options.onClose?.();
    else this.close(byEscape);
  }

  close(byEscape = false): void {
    if (!this.isOpen) return;
    this.generation++;
    window.clearTimeout(this.highlightTimer);
    try {
      this.flip?.destroy();
    } catch {
    }
    this.flip = null;
    this.model = null;
    this.pendingKey = null;
    this.stage.replaceChildren();
    this.hideResults();
    this.root.hidden = true;
    if (this.controls) {
      this.controls.enabled = true;
      this.controls.resume(byEscape);
    }
  }

  private get container(): HTMLElement | null {
    return this.stage.firstElementChild as HTMLElement | null;
  }

  private refresh(): void {
    const { flip, container } = this;
    if (!flip || !container) return;
    const total = flip.getPageCount();
    const index = flip.getCurrentPageIndex();
    const landscape = flip.getOrientation() === 'landscape';
    const inner = total - 2;
    let state = 'open';
    if (landscape && index === 0) state = 'cover';
    else if (landscape && index >= total - 1) state = 'back';
    container.dataset.state = state;
    container.dataset.orientation = landscape ? 'landscape' : 'portrait';
    container.dataset.edge = index === 0 ? 'start' : index >= total - 1 ? 'end' : 'mid';

    const { labels } = this;
    if (index === 0) this.indicator.textContent = labels.coverLabel;
    else if (index >= total - 1) this.indicator.textContent = labels.backLabel;
    else if (landscape && index + 1 < total - 1) this.indicator.textContent = labels.spread(index, index + 1, inner);
    else this.indicator.textContent = labels.single(index, inner);
    this.prevButton.disabled = index === 0;
    this.nextButton.disabled = index >= total - 1;
  }

  private onFlip(): void {
    this.refresh();
    if (!this.pendingKey) return;
    const key = this.pendingKey;
    this.pendingKey = null;
    this.highlight(key);
  }

  private onState(data: unknown): void {
    const { flip, container } = this;
    if (!flip || !container) return;
    if (data === 'read') {
      this.refresh();
      return;
    }
    if (flip.getOrientation() === 'landscape' && flip.getCurrentPageIndex() === 0) container.dataset.state = 'open';
  }

  private live(key: string): HTMLElement | null {
    return this.stage.querySelector<HTMLElement>(`.person[data-key="${CSS.escape(key)}"]`);
  }

  private highlight(key: string): void {
    this.stage.querySelectorAll('.person.is-found').forEach((element) => element.classList.remove('is-found'));
    const element = this.live(key);
    if (!element) return;
    element.classList.add('is-found');
    window.clearTimeout(this.highlightTimer);
    this.highlightTimer = window.setTimeout(() => element.classList.remove('is-found'), HIGHLIGHT_TIME);
  }

  private choose(entry: SearchEntry): void {
    this.hideResults();
    const element = this.live(entry.key);
    const item = element?.closest<HTMLElement>('.stf__item');
    if (item && getComputedStyle(item).display !== 'none') {
      this.highlight(entry.key);
      return;
    }
    this.pendingKey = entry.key;
    this.flip?.flip(entry.page);
    window.setTimeout(() => {
      if (this.pendingKey !== entry.key) return;
      this.pendingKey = null;
      this.highlight(entry.key);
    }, FLIP_TIME + 600);
  }

  private hideResults(): void {
    this.results.hidden = true;
    this.results.replaceChildren();
  }

  private onSearch(): void {
    const found = this.model ? searchPeople(this.model.search, this.searchInput.value) : [];
    if (this.searchInput.value.trim().length < 2) {
      this.hideResults();
      return;
    }
    if (found.length === 0) {
      this.results.innerHTML = `<li class="book-result-empty">${escapeHtml(this.labels.noResult)}</li>`;
    } else {
      this.results.replaceChildren(
        ...found.map((entry) => {
          const item = document.createElement('li');
          const button = document.createElement('button');
          button.type = 'button';
          const name = document.createElement('strong');
          name.textContent = entry.name;
          const meta = document.createElement('span');
          meta.textContent = `${entry.section} · ${this.labels.pageShort} ${entry.page}`;
          button.append(name, meta);
          button.addEventListener('click', () => this.choose(entry));
          item.append(button);
          return item;
        }),
      );
    }
    this.results.hidden = false;
  }

  private readonly onSearchKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      if (this.results.hidden) this.dismiss(true);
      else this.hideResults();
    } else if (event.key === 'Enter') {
      const first = this.model ? searchPeople(this.model.search, this.searchInput.value)[0] : undefined;
      if (first) this.choose(first);
    }
  };

  private readonly onStageClick = (event: MouseEvent): void => {
    const link = (event.target as Element).closest<HTMLElement>('a.toc-link');
    if (!link) return;
    event.preventDefault();
    this.flip?.flip(Number(link.dataset.page));
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if ((event.target as Element).closest('input, textarea, select')) return;
    if (event.key === 'ArrowRight') this.flip?.flipNext();
    else if (event.key === 'ArrowLeft') this.flip?.flipPrev();
    else if (event.code === 'Escape') this.dismiss(true);
    else return;
    event.preventDefault();
  };
}
