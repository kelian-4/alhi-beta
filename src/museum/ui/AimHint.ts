import { t } from '../i18n/strings';

export type AimTarget = 'none' | 'view-near' | 'open-door' | 'open-book';

export class AimHint {
  private readonly crosshair: HTMLElement;
  private readonly label: HTMLElement;

  constructor(parent: HTMLElement) {
    this.crosshair = document.createElement('div');
    this.crosshair.className = 'crosshair';
    this.crosshair.hidden = true;

    this.label = document.createElement('div');
    this.label.className = 'aim-label';
    this.label.hidden = true;

    parent.append(this.crosshair, this.label);
  }

  update(visible: boolean, target: AimTarget): void {
    this.crosshair.hidden = !visible;
    this.crosshair.classList.toggle('crosshair--active', target !== 'none');
    this.label.hidden = !visible || target === 'none';
    if (target !== 'none') this.label.textContent = target === 'open-door' ? t().door.open : target === 'open-book' ? t().library.open : t().aim.viewNear;
  }
}
