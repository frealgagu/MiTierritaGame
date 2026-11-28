// ⚙️ › 🎻 Instruments (v6.0.0): one switch per instrument of the music (audio/instruments.js), by family, all on by
// default. Switching one off silences it in every piece; the piece playing is synthesized again at once.
import { FAMILIES, INSTRUMENTS } from '../audio/instruments.js';
import { t } from '../i18n/index.js';

export function mountInstruments(box, settings, onChange) {
  const off = () => (settings.instruments ??= {});
  const details = document.createElement('details');
  details.className = 'instruments';
  const render = () => {
    const silenced = INSTRUMENTS.filter((x) => off()[x.id] === false).length;
    const families = FAMILIES.map((f) => {
      const items = INSTRUMENTS.filter((x) => x.family === f.id)
        .map((x) => `<label class="instrument"><input type="checkbox" data-instrument="${x.id}" ${off()[x.id] === false ? '' : 'checked'} /><span>${t(x.name)}</span></label>`)
        .join('');
      return `<div class="instrument-family"><b>${t(f.name)}</b><div class="instrument-list">${items}</div></div>`;
    }).join('');
    const summary = silenced ? t('🎻 Instrumentos ({n} apagados)', { n: silenced }) : t('🎻 Instrumentos (todos encendidos)');
    details.innerHTML = `<summary>${summary}</summary><p class="option-hint">${t('Apaga los que no quieras oír: se apagan en todas las canciones.')}</p>${families}<button class="btn small" data-all-on ${silenced ? '' : 'disabled'}>${t('Encender todos')}</button>`;
  };
  details.addEventListener('change', (e) => {
    const id = e.target.dataset?.instrument;
    if (!id) return;
    if (e.target.checked) delete off()[id];
    else off()[id] = false;
    const open = details.open;
    render();
    details.open = open;
    onChange();
  });
  details.addEventListener('click', (e) => {
    if (!e.target.closest('[data-all-on]')) return;
    settings.instruments = {};
    render();
    details.open = true;
    onChange();
  });
  render();
  box.replaceChildren(details);
}
