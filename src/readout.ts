// Reading values off the story charts. Any element inside the active layer that carries
// `data-tip-label` is a readable mark; its chart container declares how marks are found:
//   data-readout="x"  - nearest mark along the x axis, with a crosshair (time series)
//   data-readout="xy" - the mark under the pointer (maps, rows)
// Optional on the container: data-limit (only marks with data-key <= limit are readable,
// e.g. the part of a line that has been revealed so far).
// On a mark: data-tip (the value, shown strong), data-tip-sub (secondary line) or
// data-tip-rows (JSON [[cssColour, name, value], ...] for several series at one x).
// A `.read-dot` inside a mark is shown while it is read and anchors the tooltip.

type Row = [string, string, string];

export function createReadout(stage: HTMLElement, options: { onChange?: (el: Element, index: number) => void } = {}) {
  const tip = document.createElement('div');
  tip.className = 'readout';
  tip.setAttribute('role', 'status');
  tip.hidden = true;
  const cross = document.createElement('div');
  cross.className = 'readout-cross';
  cross.hidden = true;
  stage.append(cross, tip);
  let current: Element | undefined;
  let container: HTMLElement | undefined;

  const containers = () => [...stage.querySelectorAll<HTMLElement>('.layer.active [data-readout]')];
  const inside = (r: DOMRect, x: number, y: number, pad = 0) => x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;

  function marks(box: HTMLElement) {
    const limit = box.dataset.limit == null ? Infinity : Number(box.dataset.limit);
    return [...box.querySelectorAll<HTMLElement | SVGElement>('[data-tip-label]')].filter((el) => !(Number(el.dataset.key) > limit));
  }

  function find(x: number, y: number): [HTMLElement, Element, number] | undefined {
    for (const box of containers()) {
      if (!inside(box.getBoundingClientRect(), x, y, 24)) continue;
      const list = marks(box);
      if (!list.length) continue;
      if (box.dataset.readout === 'x') {
        let best = list[0];
        let bestIndex = 0;
        let distance = Infinity;
        list.forEach((el, i) => {
          const r = el.getBoundingClientRect();
          const d = Math.abs(r.left + r.width / 2 - x);
          if (d < distance) { distance = d; best = el; bestIndex = i; }
        });
        return [box, best, bestIndex];
      }
      const hit = document.elementsFromPoint(x, y).find((el) => list.includes(el as HTMLElement));
      if (hit) return [box, hit, list.indexOf(hit as HTMLElement)];
      let best: Element | undefined;
      let bestIndex = -1;
      let distance = 36;
      list.forEach((el, i) => {
        const r = el.getBoundingClientRect();
        const d = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
        if (d < distance) { distance = d; best = el; bestIndex = i; }
      });
      if (best) return [box, best, bestIndex];
    }
    return undefined;
  }

  function render(el: Element) {
    const data = (el as HTMLElement).dataset;
    const label = document.createElement('span');
    label.className = 'readout-label';
    label.textContent = data.tipLabel!;
    const parts: Node[] = [label];
    if (data.tipRows) {
      const list = document.createElement('ul');
      for (const [colour, name, value] of JSON.parse(data.tipRows) as Row[]) {
        const item = document.createElement('li');
        const key = document.createElement('i');
        key.style.background = colour;
        const strong = document.createElement('b');
        strong.textContent = value;
        item.append(key, strong, ` ${name}`);
        list.append(item);
      }
      parts.push(list);
    }
    if (data.tip) {
      const value = document.createElement('strong');
      value.textContent = data.tip;
      parts.push(value);
    }
    if (data.tipSub) {
      const sub = document.createElement('span');
      sub.className = 'readout-sub';
      sub.textContent = data.tipSub;
      parts.push(sub);
    }
    tip.replaceChildren(...parts);
  }

  function positionFor(box: HTMLElement, el: Element, y?: number, touch = false) {
    const stageBox = stage.getBoundingClientRect();
    const anchor = (el.querySelector('.read-dot') ?? el).getBoundingClientRect();
    const markBox = el.getBoundingClientRect();
    const centre = box.dataset.readout === 'x' ? markBox.left + markBox.width / 2 : (anchor.left + anchor.width / 2);
    const left = centre - stageBox.left;
    if (box.dataset.readout === 'x' && el.classList.contains('hit-col')) {
      const col = (el.querySelector('rect') ?? el).getBoundingClientRect();
      cross.hidden = false;
      cross.style.cssText = `left:${left}px;top:${col.top - stageBox.top}px;height:${col.height}px`;
    } else {
      cross.hidden = true;
    }
    tip.hidden = false;
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    let top = anchor.top - stageBox.top - height - 14;
    let tipX = left - width / 2;
    if (touch && y != null) top = Math.min(top, y - stageBox.top - height - 48);
    if (top < 6) {
      top = anchor.top - stageBox.top + anchor.height / 2 - height / 2;
      tipX = left > stageBox.width / 2 ? left - width - 22 : left + 22;
    }
    tip.style.left = `${Math.max(8, Math.min(stageBox.width - width - 8, tipX))}px`;
    tip.style.top = `${Math.max(8, Math.min(stageBox.height - height - 8, top))}px`;
  }

  function activate(box: HTMLElement, el: Element, index: number, y?: number, touch = false) {
    const changed = el !== current;
    if (changed) {
      current?.classList.remove('is-read');
      el.classList.add('is-read');
      current = el;
      render(el);
    }
    if (box !== container) {
      container?.classList.remove('reading');
      box.classList.add('reading');
      container = box;
    }
    positionFor(box, el, y, touch);
    if (changed) options.onChange?.(el, index);
  }

  /** Shows the mark nearest to the pointer; returns false when there is nothing to read here. */
  function show(x: number, y: number, touch = false) {
    const found = find(x, y);
    if (!found) { hide(); return false; }
    const [box, el, index] = found;
    activate(box, el, index, y, touch);
    return true;
  }

  /** Highlights an exemplary mark immediately (used when toggling inspect mode). */
  function showSample() {
    for (const box of containers()) {
      const list = marks(box);
      if (!list.length) continue;
      // Pick a highlighted/max/last-revealed mark when present, otherwise a mark near the middle.
      const preferred = list.findIndex((el) => el.classList.contains('hl') || el.classList.contains('max') || el.classList.contains('top'));
      const index = preferred >= 0 ? preferred : Math.min(list.length - 1, Math.floor(list.length * 0.65));
      activate(box, list[index], index);
      return true;
    }
    return false;
  }

  /** Returns true when `(x, y)` sits over a readable mark. */
  function hitAt(x: number, y: number) {
    return Boolean(find(x, y));
  }

  function hide() {
    current?.classList.remove('is-read');
    container?.classList.remove('reading');
    current = undefined;
    container = undefined;
    tip.hidden = true;
    cross.hidden = true;
  }

  return {
    show,
    showSample,
    hitAt,
    hide,
    get visible() { return !tip.hidden; },
    /** Whether the active layer has anything to read. */
    available: () => containers().some((box) => marks(box).length > 0),
  };
}
