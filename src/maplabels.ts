// Numbered map markers for steps that highlight several municipalities at once.
// Ten full names overlap in the narrow valleys, so the map shows numbers and a list below
// the map spells out the names in the same order.

export function numberedMarkers(options: {
  layer: HTMLElement;
  svg: SVGSVGElement;
  paths: SVGPathElement[];
  ids: string[];
  name: (id: string) => string;
}) {
  const { layer, svg, paths, ids, name } = options;
  const view = svg.viewBox.baseVal;
  layer.replaceChildren();
  for (const [index, id] of ids.entries()) {
    const path = paths.find((p) => p.dataset.place === id);
    if (!path) continue;
    const box = path.getBBox();
    const marker = document.createElement('span');
    marker.className = 'marker';
    marker.style.left = `${((box.x + box.width / 2) / view.width) * 100}%`;
    marker.style.top = `${((box.y + box.height / 2) / view.height) * 100}%`;
    marker.style.setProperty('--i', String(index));
    marker.textContent = String(index + 1);
    layer.append(marker);
  }
  declutter(layer);
  mapKey(layer).replaceChildren(...ids.map((id, index) => {
    const item = document.createElement('li');
    const number = document.createElement('b');
    number.textContent = String(index + 1);
    item.append(number, name(id));
    return item;
  }));
  mapKey(layer).hidden = false;
}

/**
 * Neighbouring villages (Gröden, Hochpustertal) put markers on top of each other on a phone.
 * Push overlapping markers apart until each number stays readable.
 */
function declutter(layer: HTMLElement) {
  const markers = [...layer.querySelectorAll<HTMLElement>('.marker')];
  const width = layer.clientWidth, height = layer.clientHeight;
  if (markers.length < 2 || !width || !height) return;
  const gap = markers[0].offsetWidth + 3;
  const points = markers.map((m) => ({ x: (parseFloat(m.style.left) / 100) * width, y: (parseFloat(m.style.top) / 100) * height }));
  for (let round = 0; round < 80; round++) {
    let moved = false;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const a = points[i], b = points[j];
        let dx = b.x - a.x, dy = b.y - a.y;
        let distance = Math.hypot(dx, dy);
        if (distance >= gap) continue;
        if (distance < 0.01) { dx = Math.cos(j); dy = Math.sin(j); distance = 1; }
        const push = (gap - distance) / 2 + 0.1;
        a.x -= (dx / distance) * push; a.y -= (dy / distance) * push;
        b.x += (dx / distance) * push; b.y += (dy / distance) * push;
        moved = true;
      }
    }
    for (const p of points) {
      p.x = Math.min(Math.max(p.x, gap / 2), width - gap / 2);
      p.y = Math.min(Math.max(p.y, gap / 2), height - gap / 2);
    }
    if (!moved) break;
  }
  markers.forEach((m, i) => {
    m.style.left = `${(points[i].x / width) * 100}%`;
    m.style.top = `${(points[i].y / height) * 100}%`;
  });
}

/** Hides the list of names below the map. */
export function clearMarkers(layer: HTMLElement) {
  const key = layer.closest('.map-wrap')?.parentElement?.querySelector<HTMLElement>('.map-key');
  if (key) key.hidden = true;
}

function mapKey(layer: HTMLElement) {
  const wrap = layer.closest('.map-wrap')!;
  let key = wrap.parentElement!.querySelector<HTMLOListElement>('.map-key');
  if (!key) {
    key = document.createElement('ol');
    key.className = 'map-key';
    key.setAttribute('aria-hidden', 'true');
    wrap.after(key);
  }
  return key;
}
