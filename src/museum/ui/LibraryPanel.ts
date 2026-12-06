import type { PlayerControls } from '../controls/PlayerControls';
import type { LibraryCourse } from '../data/catalog';
import { browserStorage, bumpOpens, readFound, saveFound } from '../data/eggProgress';
import { eggView } from '../data/libraryEggs';
import { language } from '../i18n/language';
import { t } from '../i18n/strings';

export type LibraryEntry = { kind: 'course'; course: LibraryCourse } | { kind: 'egg'; index: number };

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.codePointAt(0)};`);
}

export class LibraryPanel {
  private readonly controls: PlayerControls;
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly body: HTMLElement;
  private readonly closeButton: HTMLButtonElement;

  constructor(parent: HTMLElement, controls: PlayerControls) {
    this.controls = controls;
    this.root = document.createElement('div');
    this.root.className = 'library-panel';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-labelledby', 'library-panel-title');
    this.root.innerHTML = `
      <div class="library-panel__card">
        <header class="library-panel__header">
          <h2 class="library-panel__title" id="library-panel-title"></h2>
          <button type="button" class="library-panel__close"></button>
        </header>
        <div class="library-panel__body"></div>
      </div>`;
    this.title = this.root.querySelector<HTMLElement>('.library-panel__title')!;
    this.body = this.root.querySelector<HTMLElement>('.library-panel__body')!;
    this.closeButton = this.root.querySelector<HTMLButtonElement>('.library-panel__close')!;
    parent.append(this.root);

    this.closeButton.addEventListener('click', () => this.close());
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });
    document.addEventListener('keydown', this.onKeyDown);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(entry: LibraryEntry): void {
    if (this.isOpen) return;
    this.controls.enabled = false;
    this.controls.unlock();
    this.render(entry);
    this.root.hidden = false;
    this.closeButton.focus({ preventScroll: true });
  }

  close(byEscape = false): void {
    if (!this.isOpen) return;
    this.root.hidden = true;
    this.closeButton.blur();
    this.controls.enabled = true;
    this.controls.resume(byEscape);
  }

  private render(entry: LibraryEntry): void {
    const text = t().library;
    this.closeButton.textContent = text.close;
    this.root.classList.toggle('library-panel--egg', entry.kind === 'egg');
    if (entry.kind === 'egg') {
      const storage = browserStorage();
      const found = readFound(storage);
      const view = eggView(entry.index, language(), { found, opens: bumpOpens(storage, entry.index), date: new Date() });
      if (view.unlocked && !found.has(entry.index)) {
        found.add(entry.index);
        saveFound(storage, found);
      }
      this.title.textContent = view.title;
      const lines = view.lines.map((line) => `<p class="library-panel__line">${escapeHtml(line)}</p>`).join('');
      const hint = view.hint && view.unlocked ? `<p class="library-panel__hint"><span>${escapeHtml(text.hint)}</span> ${escapeHtml(view.hint)}</p>` : '';
      this.body.innerHTML = `<p class="library-panel__tag">${escapeHtml(text.secretNumber(view.number, view.total))}</p>${lines}${hint}<p class="library-panel__progress">${escapeHtml(text.secretsFound(view.found, view.total))}</p>`;
      return;
    }
    const { course } = entry;
    this.title.textContent = course.intitule;
    const meta = [course.filiereLabel, `${text.promotion} ${course.period}`];
    if (course.volumeHoraire) meta.push(`${text.hours} : ${text.hoursValue(course.volumeHoraire)}`);
    const supports = course.supports.length
      ? `<ul class="library-panel__supports">${course.supports
          .map(
            (support) =>
              `<li><a href="${escapeHtml(support.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(text.openSupport(support.nom))}"><span class="library-panel__ext">${escapeHtml(support.ext.toUpperCase())}</span><span>${escapeHtml(support.nom)}</span></a></li>`,
          )
          .join('')}</ul>`
      : `<p class="library-panel__none">${escapeHtml(text.noSupport)}</p>`;
    this.body.innerHTML = `<p class="library-panel__tag">${escapeHtml(text.course)}</p><p class="library-panel__meta">${meta.map(escapeHtml).join(' · ')}</p><h3 class="library-panel__subtitle">${escapeHtml(text.supports)}</h3>${supports}`;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (event.code === 'Escape') {
      this.close(true);
      event.preventDefault();
    }
  };
}
