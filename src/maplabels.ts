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
  mapKey(layer).replaceChildren(...ids.map((id, index) => {
    const item = document.createElement('li');
    const number = document.createElement('b');
    number.textContent = String(index + 1);
    item.append(number, name(id));
    return item;
  }));
  mapKey(layer).hidden = false;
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
