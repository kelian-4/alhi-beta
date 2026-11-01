import type { PlayerControls } from '../controls/PlayerControls';
import { LANGUAGES, language, onLanguageChange, setLanguage, type Language } from '../i18n/language';
import { t } from '../i18n/strings';
import { ProgressBar, type ProgressBarOptions } from './ProgressBar';

const LANGUAGE_NAMES: Record<Language, { short: string; name: string }> = {
  fr: { short: 'FR', name: 'Français' },
  en: { short: 'EN', name: 'English' },
};

type Status = 'loading' | 'ready' | 'empty';

export interface EntryOptions {
  label: string;
  loadingBar: ProgressBarOptions;
  onEnter(): void;
}

export class EntryScreen {
  private readonly controls: PlayerControls;
  private readonly options: EntryOptions;
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly lead: HTMLElement;
  private readonly steps: HTMLElement;
  private readonly progress: HTMLElement;
  private readonly bar: ProgressBar;
  private readonly enterButton: HTMLButtonElement;
  private readonly helpButton: HTMLButtonElement;
  private readonly languages: HTMLElement;
  private open = true;
  private status: Status = 'loading';

  constructor(parent: HTMLElement, hud: HTMLElement, controls: PlayerControls, options: EntryOptions) {
    this.controls = controls;
    this.options = options;

    this.root = document.createElement('div');
    this.root.className = 'entry';
    this.root.innerHTML = `
      <div class="entry__panel" role="dialog" aria-modal="true" aria-labelledby="entry-title">
        <div class="entry__languages" role="group">
          ${LANGUAGES.map(
            (code) =>
              `<button type="button" class="entry__language" data-language="${code}" lang="${code}" aria-label="${LANGUAGE_NAMES[code].name}" title="${LANGUAGE_NAMES[code].name}">${LANGUAGE_NAMES[code].short}</button>`,
          ).join('')}
        </div>
        <h1 class="entry__title" id="entry-title"></h1>
        <p class="entry__lead"></p>
        <ul class="entry__steps"></ul>
        <div class="entry__progress" role="progressbar"><div class="entry__bar"></div></div>
        <button type="button" class="entry__enter"></button>
      </div>`;
    const find = <T extends HTMLElement>(selector: string): T => this.root.querySelector<T>(selector)!;
    this.title = find('.entry__title');
    this.lead = find('.entry__lead');
    this.steps = find('.entry__steps');
    this.progress = find('.entry__progress');
    this.languages = find('.entry__languages');
    this.enterButton = find<HTMLButtonElement>('.entry__enter');
    this.bar = new ProgressBar(this.progress, find('.entry__bar'), options.loadingBar);
    parent.append(this.root);

    this.helpButton = document.createElement('button');
    this.helpButton.type = 'button';
    this.helpButton.className = 'help-button';
    this.helpButton.textContent = '?';
    hud.append(this.helpButton);

    this.languages.addEventListener('click', (event) => {
      const code = (event.target as HTMLElement).closest<HTMLElement>('[data-language]')?.dataset.language;
      if (code && (LANGUAGES as readonly string[]).includes(code)) setLanguage(code as Language);
    });
    this.enterButton.addEventListener('click', () => this.close());
    this.helpButton.addEventListener('click', () => this.showHelp());
    controls.onStateChange(() => this.render());
    onLanguageChange(() => this.render());

    this.controls.enabled = false;
    this.render();
  }

  get isOpen(): boolean {
    return this.open;
  }

  begin(): void {
    this.status = 'loading';
    this.bar.start();
    this.render();
  }

  setProgress(done: number, total: number): void {
    if (this.status !== 'loading') return;
    this.bar.set(total > 0 ? done / total : 0);
  }

  setReady(): void {
    this.bar.complete(() => {
      this.status = 'ready';
      this.render();
      if (this.open) this.enterButton.focus({ preventScroll: true });
    });
  }

  setEmpty(): void {
    this.status = 'empty';
    this.render();
  }

  private showHelp(): void {
    this.open = true;
    this.controls.unlock();
    this.controls.enabled = false;
    this.render();
    this.enterButton.focus({ preventScroll: true });
  }

  private close(): void {
    if (this.status !== 'ready') return;
    this.open = false;
    this.controls.enabled = true;
    if (!this.controls.isTouchMode) this.controls.lock();
    this.render();
    this.options.onEnter();
  }

  private render(): void {
    const text = t().entry;
    this.root.hidden = !this.open;
    this.helpButton.hidden = this.open || !this.controls.enabled;
    this.helpButton.setAttribute('aria-label', text.help);
    this.helpButton.title = text.help;
    if (!this.open) return;

    this.title.textContent = text.title(this.options.label);
    this.lead.textContent = this.status === 'empty' ? text.empty : text.lead;
    const steps = this.controls.isTouchMode ? text.stepsTouch : text.stepsDesktop;
    this.steps.innerHTML = steps.map((step) => `<li>${step}</li>`).join('');
    this.steps.hidden = this.status === 'empty';
    this.progress.hidden = this.status !== 'loading';
    this.progress.setAttribute('aria-label', text.loading);
    this.enterButton.hidden = this.status === 'empty';
    this.enterButton.disabled = this.status !== 'ready';
    this.enterButton.textContent = this.status === 'ready' ? text.enter : text.loadingButton;
    this.languages.setAttribute('aria-label', t().language.group);
    this.languages.querySelectorAll<HTMLElement>('[data-language]').forEach((button) => {
      const active = button.dataset.language === language();
      button.classList.toggle('entry__language--active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }
}
