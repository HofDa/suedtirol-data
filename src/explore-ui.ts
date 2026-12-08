// Universal interactive playground enhancements for Explore views across all map stories:
// - Searchable municipality combobox synced with native <select id="municipality">
// - Random municipality dice button & Home municipality ("Mein Ort") pin + quick-jump chips
// - Interactive choropleth legend filter (hover or tap a colour bin to isolate municipalities)
// - Mobile live map selection pill with quick jump to details
// - Floating year bubble on time sliders

import { langOf, translator } from './i18n';
import { buzz, getHomePlace, setHomePlace, toast } from './ui';

type PlaceOption = { id: string; label: string; norm: string };

const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function enhanceExplore(
  explore: HTMLElement,
  hooks: { onTick?: (pitch?: number) => void } = {},
) {
  const select = explore.querySelector<HTMLSelectElement>('#municipality');
  if (!select) return { sync: () => {} };

  const lang = langOf(document.documentElement.lang);
  const t = translator(lang);
  const selectRow = select.closest<HTMLElement>('.select-row')!;
  const controls = explore.querySelector<HTMLElement>('.explore-controls');
  const resetBtn = explore.querySelector<HTMLButtonElement>('#reset');
  const mapSvg = document.querySelector<SVGSVGElement>('#municipal-map');
  const mapWrap = document.querySelector<HTMLElement>('#map-wrap');
  const legend = document.querySelector<HTMLElement>('#legend');
  const detailSummary = explore.querySelector<HTMLElement>('.detail-summary');

  const options: PlaceOption[] = [...select.options]
    .filter((o) => o.value)
    .map((o) => ({ id: o.value, label: o.textContent?.trim() ?? '', norm: normalize(o.textContent ?? '') }));
  const allLabel = select.options[0]?.textContent?.trim() ?? t('Südtirol insgesamt', 'Totale Alto Adige', 'Döt Südtirol');
  const byId = new Map(options.map((o) => [o.id, o]));

  // Keep native <select> in DOM & synced for existing story logic, wrap with interactive combobox.
  select.classList.add('sr-only');
  select.tabIndex = -1;

  const combo = document.createElement('div');
  combo.className = 'place-combo';

  const searchWrap = document.createElement('div');
  searchWrap.className = 'place-input-wrap';
  searchWrap.innerHTML = `<svg class="place-ico" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5" /><path d="m12.3 12.3 4 4" /></svg>`;

  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'place-input';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', 'place-listbox');
  input.placeholder = t('Gemeinde suchen…', 'Cerca comune…', 'Chirí comun…');
  searchWrap.append(input);

  const listbox = document.createElement('ul');
  listbox.id = 'place-listbox';
  listbox.className = 'place-listbox';
  listbox.setAttribute('role', 'listbox');
  listbox.hidden = true;

  combo.append(searchWrap, listbox);

  // Random municipality dice button
  const diceBtn = document.createElement('button');
  diceBtn.type = 'button';
  diceBtn.className = 'tool-btn dice-btn';
  diceBtn.setAttribute('aria-label', t('Zufällige Gemeinde', 'Comune casuale', 'Comun a caso'));
  diceBtn.title = t('Zufällige Gemeinde', 'Comune casuale', 'Comun a caso');
  diceBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="3.5" /><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" stroke="none"/></svg>`;

  // Pin as "Mein Ort" button
  const pinBtn = document.createElement('button');
  pinBtn.type = 'button';
  pinBtn.className = 'tool-btn pin-btn';
  pinBtn.hidden = true;
  pinBtn.setAttribute('aria-pressed', 'false');
  pinBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.5 2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.4l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z" /></svg>`;

  selectRow.prepend(combo);
  selectRow.append(pinBtn, diceBtn);

  // Quick-jump chips row: saved home place + featured highlights
  const quickRow = document.createElement('div');
  quickRow.className = 'explore-quick';
  quickRow.setAttribute('aria-label', t('Schnellauswahl', 'Scelta rapida', 'Scelta svelta'));
  controls?.after(quickRow);

  // Mobile floating map pill when tapping a municipality on the map
  const mapPill = document.createElement('div');
  mapPill.className = 'map-selection-pill';
  mapPill.hidden = true;
  mapWrap?.append(mapPill);

  let activeIndex = -1;
  let currentMatches: PlaceOption[] = [];

  function choose(id: string, { pulse = true } = {}) {
    if (select.value !== id) {
      select.value = id;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    closeList();
    syncUI(pulse);
    hooks.onTick?.(id ? 4 : 0);
  }

  function renderQuickChips() {
    const home = getHomePlace();
    const featuredIds = ['021008', '021051', '021026', '021013'].filter((id) => byId.has(id) && id !== home);
    const chips: HTMLElement[] = [];

    if (home && byId.has(home)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `quick-chip home${select.value === home ? ' on' : ''}`;
      btn.dataset.id = home;
      btn.innerHTML = `<span class="star" aria-hidden="true">★</span> ${byId.get(home)!.label}`;
      btn.addEventListener('click', () => {
        buzz();
        choose(select.value === home ? '' : home);
      });
      chips.push(btn);
    }

    for (const id of featuredIds.slice(0, home ? 3 : 4)) {
      const place = byId.get(id);
      if (!place) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `quick-chip${select.value === id ? ' on' : ''}`;
      btn.dataset.id = id;
      btn.textContent = place.label;
      btn.addEventListener('click', () => {
        buzz();
        choose(select.value === id ? '' : id);
      });
      chips.push(btn);
    }

    quickRow.replaceChildren(...chips);
  }

  function openList(query: string) {
    const q = normalize(query.trim());
    const home = getHomePlace();
    const filtered = q
      ? options.filter((o) => o.norm.includes(q))
      : [
          ...(home && byId.has(home) ? [byId.get(home)!] : []),
          ...options.filter((o) => o.id !== home),
        ];
    currentMatches = filtered.slice(0, 12);
    activeIndex = currentMatches.length ? 0 : -1;

    const nodes: HTMLElement[] = [];
    if (!q && select.value) {
      const allItem = document.createElement('li');
      allItem.className = 'place-opt is-all';
      allItem.setAttribute('role', 'option');
      allItem.textContent = allLabel;
      allItem.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        choose('');
      });
      nodes.push(allItem);
    }
    currentMatches.forEach((opt, idx) => {
      const li = document.createElement('li');
      li.className = `place-opt${idx === activeIndex ? ' active' : ''}${opt.id === select.value ? ' selected' : ''}`;
      li.setAttribute('role', 'option');
      li.dataset.id = opt.id;
      li.textContent = opt.id === home ? `★ ${opt.label}` : opt.label;
      li.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        buzz();
        choose(opt.id);
      });
      nodes.push(li);
    });
    if (!nodes.length) {
      const empty = document.createElement('li');
      empty.className = 'place-empty';
      empty.textContent = t('Keine Gemeinde gefunden', 'Nessun comune trovato', 'Degun comun ciafé');
      nodes.push(empty);
    }
    listbox.replaceChildren(...nodes);
    listbox.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function closeList() {
    listbox.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    activeIndex = -1;
  }

  function updateActiveOption() {
    const items = [...listbox.querySelectorAll<HTMLElement>('.place-opt[data-id]')];
    items.forEach((item, idx) => {
      item.classList.toggle('active', idx === activeIndex);
      if (idx === activeIndex) item.scrollIntoView({ block: 'nearest' });
    });
  }

  input.addEventListener('focus', () => {
    input.select();
    openList('');
  });
  input.addEventListener('input', () => {
    openList(input.value);
  });
  input.addEventListener('blur', () => {
    window.setTimeout(() => {
      closeList();
      syncInputLabel();
    }, 120);
  });
  input.addEventListener('keydown', (e) => {
    if (listbox.hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      openList(input.value);
      e.preventDefault();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (currentMatches.length) {
        activeIndex = (activeIndex + 1) % currentMatches.length;
        updateActiveOption();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (currentMatches.length) {
        activeIndex = (activeIndex - 1 + currentMatches.length) % currentMatches.length;
        updateActiveOption();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!input.value.trim()) {
        choose('');
      } else if (currentMatches[activeIndex]) {
        choose(currentMatches[activeIndex].id);
      } else if (currentMatches[0]) {
        choose(currentMatches[0].id);
      }
      input.blur();
    } else if (e.key === 'Escape') {
      closeList();
      syncInputLabel();
      input.blur();
    }
  });

  // Dice button: pick a random municipality
  diceBtn.addEventListener('click', () => {
    if (!options.length) return;
    diceBtn.classList.remove('rolling');
    void diceBtn.offsetWidth;
    diceBtn.classList.add('rolling');
    buzz(10);
    let pick = options[Math.floor(Math.random() * options.length)];
    if (options.length > 1 && pick.id === select.value) {
      pick = options[(options.indexOf(pick) + 1 + Math.floor(Math.random() * (options.length - 1))) % options.length];
    }
    choose(pick.id, { pulse: true });
    window.setTimeout(() => diceBtn.classList.remove('rolling'), 520);
  });

  // Pin / unpin as "Mein Ort"
  pinBtn.addEventListener('click', () => {
    const id = select.value;
    if (!id) return;
    const isHome = getHomePlace() === id;
    setHomePlace(isHome ? '' : id);
    buzz(10);
    hooks.onTick?.(isHome ? -2 : 7);
    const label = byId.get(id)?.label ?? '';
    toast(
      isHome
        ? t('Mein Ort entfernt', 'Comune preferito rimosso', 'Comun preferí tout demez')
        : t(`★ ${label} als Mein Ort gemerkt`, `★ ${label} salvato come tuo comune`, `★ ${label} salvé sciöche to comun`),
      undefined,
      2400,
    );
    syncUI(false);
  });

  function syncInputLabel() {
    const place = byId.get(select.value);
    input.value = place ? place.label : '';
    input.placeholder = place ? place.label : `${allLabel} · ${t('Gemeinde suchen…', 'Cerca comune…', 'Chirí comun…')}`;
  }

  function syncPinButton() {
    const id = select.value;
    pinBtn.hidden = !id;
    const isHome = Boolean(id && getHomePlace() === id);
    pinBtn.classList.toggle('is-pinned', isHome);
    pinBtn.setAttribute('aria-pressed', String(isHome));
    const lbl = isHome
      ? t('Mein Ort entfernen', 'Rimuovi dai preferiti', 'Tó demez to comun')
      : t('Als Mein Ort merken', 'Salva come mio comune', 'Salvé sciöche to comun');
    pinBtn.setAttribute('aria-label', lbl);
    pinBtn.title = lbl;
  }

  function syncMapPill() {
    if (!mapWrap || !detailSummary) return;
    const id = select.value;
    if (!id || document.body.dataset.view !== 'explore') {
      mapPill.hidden = true;
      return;
    }
    const place = byId.get(id);
    const valueText = detailSummary.querySelector('strong')?.textContent?.trim() ?? '';
    if (!place || !valueText) {
      mapPill.hidden = true;
      return;
    }
    mapPill.innerHTML = '';
    const textWrap = document.createElement('span');
    textWrap.className = 'msp-info';
    const nameEl = document.createElement('b');
    nameEl.textContent = place.label;
    const valEl = document.createElement('em');
    valEl.textContent = valueText;
    textWrap.append(nameEl, valEl);

    const jumpBtn = document.createElement('button');
    jumpBtn.type = 'button';
    jumpBtn.className = 'msp-jump';
    jumpBtn.textContent = `${t('Details', 'Dettagli', 'Detais')} ↓`;
    jumpBtn.addEventListener('click', () => {
      detailSummary.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    mapPill.append(textWrap, jumpBtn);
    mapPill.hidden = false;
  }

  function pulseFeedback() {
    if (detailSummary) {
      detailSummary.classList.remove('pop');
      void detailSummary.offsetWidth;
      detailSummary.classList.add('pop');
    }
    const selPath = mapSvg?.querySelector<SVGPathElement>('path.selected');
    if (selPath) {
      selPath.classList.remove('just-selected');
      void selPath.getBoundingClientRect();
      selPath.classList.add('just-selected');
    }
  }

  function syncUI(pulse = false) {
    syncInputLabel();
    syncPinButton();
    renderQuickChips();
    requestAnimationFrame(() => {
      syncMapPill();
      if (pulse) pulseFeedback();
    });
  }

  // Keep synced with map clicks, reset clicks, select changes, measure changes & home changes
  select.addEventListener('change', () => syncUI(true));
  resetBtn?.addEventListener('click', () => requestAnimationFrame(() => syncUI(false)));
  mapSvg?.addEventListener('click', (e) => {
    if (document.body.dataset.view !== 'explore') return;
    if ((e.target as Element).closest('path[data-place]')) {
      buzz();
      hooks.onTick?.(4);
      requestAnimationFrame(() => syncUI(true));
    }
  });
  for (const radio of explore.querySelectorAll<HTMLInputElement>('.segmented input[type="radio"]')) {
    radio.addEventListener('change', () => {
      buzz(5);
      hooks.onTick?.(2);
      clearLegendFilter();
      requestAnimationFrame(() => syncUI(true));
    });
  }
  window.addEventListener('sz-home-change', () => syncUI(false));

  /* =================== Interactive Legend Bracket Filter =================== */
  let lockedBin: string | null = null;

  function applyLegendFilter(bgVar: string | null, swatchEl?: HTMLElement) {
    if (!mapSvg || !legend) return;
    const paths = [...mapSvg.querySelectorAll<SVGPathElement>('path[data-place]')];
    const items = [...legend.querySelectorAll<HTMLElement>('.legend-ramp > span')];
    const countBadge = legend.querySelector<HTMLElement>('.legend-count') ?? (() => {
      const b = document.createElement('span');
      b.className = 'legend-count';
      legend.querySelector('.legend-title')?.append(b);
      return b;
    })();

    if (!bgVar) {
      mapSvg.classList.remove('bin-filter');
      for (const p of paths) p.classList.remove('bin-hl');
      for (const s of items) s.classList.remove('bin-on');
      countBadge.textContent = '';
      return;
    }

    let count = 0;
    for (const p of paths) {
      const match = p.style.fill.replace(/\s+/g, '') === bgVar.replace(/\s+/g, '');
      p.classList.toggle('bin-hl', match);
      if (match) count++;
    }
    mapSvg.classList.toggle('bin-filter', count > 0);
    for (const s of items) s.classList.toggle('bin-on', s === swatchEl);
    countBadge.textContent = count
      ? ` · ${count} ${count === 1 ? t('Gemeinde', 'comune', 'comun') : t('Gemeinden', 'comuni', 'comuns')}`
      : '';
  }

  function clearLegendFilter() {
    lockedBin = null;
    applyLegendFilter(null);
  }

  if (legend) {
    const getBin = (el: HTMLElement | null) => el?.querySelector<HTMLElement>('i')?.style.background || null;
    legend.addEventListener('pointerover', (e) => {
      if (document.body.dataset.view !== 'explore' || e.pointerType === 'touch' || lockedBin) return;
      const span = (e.target as Element).closest<HTMLElement>('.legend-ramp > span');
      if (!span) return;
      const bin = getBin(span);
      if (bin) applyLegendFilter(bin, span);
    });
    legend.addEventListener('pointerleave', () => {
      if (!lockedBin) applyLegendFilter(null);
    });
    legend.addEventListener('click', (e) => {
      if (document.body.dataset.view !== 'explore') return;
      const span = (e.target as Element).closest<HTMLElement>('.legend-ramp > span');
      if (!span) return;
      const bin = getBin(span);
      if (!bin) return;
      buzz(5);
      hooks.onTick?.(6);
      if (lockedBin === bin) {
        clearLegendFilter();
      } else {
        lockedBin = bin;
        applyLegendFilter(bin, span);
      }
    });
  }

  /* =================== Live Floating Year Bubble on Range Slider =================== */
  const slider = explore.querySelector<HTMLInputElement>('.slider input[type="range"]');
  if (slider) {
    const sliderWrap = slider.closest<HTMLElement>('.slider')!;
    const bubble = document.createElement('output');
    bubble.className = 'slider-bubble';
    bubble.setAttribute('aria-hidden', 'true');
    sliderWrap.append(bubble);

    const syncBubble = () => {
      const min = Number(slider.min);
      const max = Number(slider.max);
      const val = Number(slider.value);
      const p = max > min ? (val - min) / (max - min) : 1;
      bubble.textContent = String(val);
      bubble.style.setProperty('--p', String(p));
    };
    syncBubble();
    slider.addEventListener('input', () => {
      syncBubble();
      sliderWrap.classList.add('scrubbing');
    });
    const endScrub = () => sliderWrap.classList.remove('scrubbing');
    slider.addEventListener('pointerup', endScrub);
    slider.addEventListener('pointercancel', endScrub);
    slider.addEventListener('change', () => { syncBubble(); endScrub(); });
  }

  return {
    sync() {
      clearLegendFilter();
      syncUI(false);
    },
  };
}
