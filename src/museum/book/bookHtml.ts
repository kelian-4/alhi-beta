import type { Strings } from '../i18n/strings';
import { initialsOf } from '../utils/initials.ts';
import { nameSize, type BookModel, type BookPage, type BookPerson } from './bookModel.ts';

export type BookLabels = Strings['book'];

export interface BookRender {
  period: string;
  labels: BookLabels;
  logoUrl: string;
}

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function personHtml(person: BookPerson, section: string, folio: number): string {
  const size = nameSize(person.name);
  const nameClass = size === 'normal' ? 'person-name' : `person-name is-${size}`;
  const roleClass = Array.from(person.sub).length > 32 ? 'person-role is-long' : 'person-role';
  const title = person.text ? `${person.name} — ${person.text}` : person.name;
  const photo = person.photoUrl
    ? `<figure class="person-photo"><img src="${escapeHtml(person.photoUrl)}" alt="${escapeHtml(person.name)}" loading="lazy" decoding="async"></figure>`
    : `<div class="person-photo is-initials" aria-hidden="true"><span>${escapeHtml(initialsOf(person.name))}</span></div>`;
  return `<li class="person" data-key="${escapeHtml(person.key)}" data-name="${escapeHtml(person.name)}" data-section="${escapeHtml(section)}" data-page="${folio}" title="${escapeHtml(title)}">${photo}<p class="${nameClass}">${escapeHtml(person.name)}</p>${person.sub ? `<p class="${roleClass}">${escapeHtml(person.sub)}</p>` : ''}${person.text ? `<p class="person-text">${escapeHtml(person.text)}</p>` : ''}</li>`;
}

export function pageHtml(page: BookPage, render: BookRender): string {
  const { period, labels, logoUrl } = render;
  const folio = `<footer class="book-folio">${page.folio}</footer>`;
  const logo = `<img class="book-cover-logo" src="${escapeHtml(logoUrl)}" alt="">`;
  switch (page.type) {
    case 'cover':
      return `<div class="book-page book-cover" data-density="hard"><div class="book-inner"><div class="book-cover-frame">${logo}<p class="book-cover-eyebrow">${escapeHtml(labels.eyebrow)}</p><h2 class="book-cover-title">${escapeHtml(labels.promotion)}<span>${escapeHtml(period)}</span></h2><p class="book-cover-foot">${escapeHtml(labels.institution)}</p></div></div></div>`;
    case 'back':
      return `<div class="book-page book-cover book-cover-back" data-density="hard"><div class="book-inner"><div class="book-cover-frame">${logo}<p class="book-cover-foot">${escapeHtml(labels.institution)}</p></div></div></div>`;
    case 'blank':
      return '<div class="book-page book-paper book-blank"></div>';
    case 'title':
      return `<div class="book-page book-paper book-title-page"><div class="book-inner"><p class="book-eyebrow">${escapeHtml(labels.institution)}</p><h2 class="book-title">${escapeHtml(labels.promotion)}<span>${escapeHtml(period)}</span></h2><div class="book-ornament" aria-hidden="true"></div><p class="book-title-meta">${escapeHtml(`${labels.students(page.students)} · ${labels.programmes(page.filieres)}`)}</p></div></div>`;
    case 'toc': {
      const entries = page.entries
        .map((entry) => `<li><a class="toc-link" href="#page-${entry.page}" data-page="${entry.page}"><span class="toc-label">${escapeHtml(entry.label)}</span><span class="toc-dots" aria-hidden="true"></span><span class="toc-page">${entry.page}</span></a></li>`)
        .join('');
      const body = page.entries.length <= 1 && !page.entries.some((entry) => entry.kind === 'section')
        ? `<p class="book-empty">${escapeHtml(labels.emptyPromotion)}</p>`
        : `<ol class="book-toc">${entries}</ol>`;
      return `<div class="book-page book-paper"><div class="book-inner"><h2 class="book-heading">${escapeHtml(labels.contents)}</h2>${body}</div></div>`;
    }
    case 'preface': {
      const paragraphs = page.paragraphs.map((text, i) => `<p class="book-prose${i === 0 ? ' is-first' : ''}">${escapeHtml(text)}</p>`).join('');
      return `<div class="book-page book-paper"><div class="book-inner book-preface"><p class="book-eyebrow">${escapeHtml(labels.institution)}</p><h2 class="book-heading">${escapeHtml(labels.preface)}</h2><div class="book-ornament" aria-hidden="true"></div>${paragraphs}${folio}</div></div>`;
    }
    case 'group': {
      const photo = page.photoUrl ? `<figure class="group-photo"><img src="${escapeHtml(page.photoUrl)}" alt="${escapeHtml(labels.groupPhoto(page.section))}" loading="lazy" decoding="async"></figure>` : '';
      return `<div class="book-page book-paper book-group"><div class="book-inner"><header class="book-run"><span>${escapeHtml(labels.programme)}</span><span>${escapeHtml(labels.runPromotion(period))}</span></header>${photo}<h2 class="group-title">${escapeHtml(page.section)}</h2><p class="group-sub">${escapeHtml(labels.students(page.count))}</p>${folio}</div></div>`;
    }
    case 'people':
      return `<div class="book-page book-paper"><div class="book-inner"><header class="book-run"><span>${escapeHtml(page.section)}</span><span>${escapeHtml(labels.runPromotion(period))}</span></header><ul class="book-people">${page.people.map((person) => personHtml(person, page.section, page.folio)).join('')}</ul>${folio}</div></div>`;
  }
}

export function bookHtml(model: BookModel, render: BookRender): string[] {
  return model.pages.map((page) => pageHtml(page, render));
}
