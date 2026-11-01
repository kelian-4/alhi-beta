import type { PlayerControls } from '../controls/PlayerControls';
import { onLanguageChange } from '../i18n/language';
import { t } from '../i18n/strings';

export function createControlsHint(parent: HTMLElement, controls: PlayerControls): void {
  const hint = document.createElement('div');
  hint.className = 'hint';
  const render = (): void => {
    hint.innerHTML = `
      <p class="hint__title">${t().hint.title}</p>
      <p>${t().hint.help}</p>`;
  };
  render();
  onLanguageChange(render);
  parent.append(hint);

  const update = (): void => {
    hint.hidden = controls.isTouchMode || controls.isLocked || !controls.enabled;
  };
  controls.onStateChange(update);
  update();
}
