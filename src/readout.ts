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

export function createReadout(stage: HTMLElement) {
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

  function find(x: number, y: number): [HTMLElement, Element] | undefined {
    for (const box of containers()) {
      if (!inside(box.getBoundingClientRect(), x, y, 24)) continue;
      const list = marks(box);
      if (!list.length) continue;
      if (box.dataset.readout === 'x') {
        let best = list[0];
        let distance = Infinity;
        for (const el of list) {
          const r = el.getBoundingClientRect();
          const d = Math.abs(r.left + r.width / 2 - x);
          if (d < distance) { distance = d; best = el; }
        }
        return [box, best];
      }
      const hit = document.elementsFromPoint(x, y).find((el) => list.includes(el as HTMLElement));
      if (hit) return [box, hit];
      let best: Element | undefined;
      let distance = 36;
      for (const el of list) {
        const r = el.getBoundingClientRect();
        const d = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
        if (d < distance) { distance = d; best = el; }
      }
      if (best) return [box, best];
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

  /** Shows the mark nearest to the pointer; returns false when there is nothing to read here. */
  function show(x: number, y: number, touch = false) {
    const found = find(x, y);
    if (!found) { hide(); return false; }
    const [box, el] = found;
    if (el !== current) {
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
    const stageBox = stage.getBoundingClientRect();
    const anchor = (el.querySelector('.read-dot') ?? el).getBoundingClientRect();
    const markBox = el.getBoundingClientRect();
    const centre = box.dataset.readout === 'x' ? markBox.left + markBox.width / 2 : (anchor.left + anchor.width / 2);
    const left = centre - stageBox.left;
    // Line charts get a crosshair over the plot area; bars are their own hit target and simply lift.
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
    // Keep the tooltip clear of the finger that is reading it.
    if (touch) top = Math.min(top, y - stageBox.top - height - 48);
    if (top < 0) {
      // No room above: sit beside the mark instead, on the roomier side.
      top = anchor.top - stageBox.top + anchor.height / 2 - height / 2;
      tipX = left > stageBox.width / 2 ? left - width - 22 : left + 22;
    }
    tip.style.left = `${Math.max(0, Math.min(stageBox.width - width, tipX))}px`;
    tip.style.top = `${Math.max(0, Math.min(stageBox.height - height, top))}px`;
    return true;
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
    hide,
    get visible() { return !tip.hidden; },
    /** Whether the active layer has anything to read. */
    available: () => containers().some((box) => marks(box).length > 0),
  };
}
