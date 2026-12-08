// Keeps the active story layer inside the stage.
// A graphic that ends up larger than the stage (a small phone, a long legend, an axis label
// outside its SVG) is scaled down and nudged back in, instead of being clipped or drawn over
// the caption. Graphics that fit are left alone.

const TOLERANCE = 2;

/** Every box the reader can see: HTML leaves, whole SVGs, and SVG text that may sit outside its SVG. */
function contentBoxes(layer: HTMLElement) {
  const boxes: DOMRect[] = [];
  for (const el of layer.querySelectorAll<Element>('*')) {
    const inSvg = el instanceof SVGElement && !(el instanceof SVGSVGElement);
    if (inSvg ? !(el instanceof SVGTextElement) : el.children.length && !(el instanceof SVGSVGElement)) continue;
    if (el.closest('defs, clipPath, mask, symbol, .tooltip')) continue;
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const box = el.getBoundingClientRect();
    if (box.width && box.height) boxes.push(box);
  }
  return boxes;
}

/** Maps a point in the layer's own box to the page, through its current transform (entrance, earlier fit). */
function layerMatrix(layer: HTMLElement, origin: DOMPoint) {
  const style = getComputedStyle(layer);
  const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat);
  const [tx = 0, ty = 0] = style.translate === 'none' ? [] : style.translate.split(' ').map(parseFloat);
  const [sx = 1, sy = sx] = style.scale === 'none' ? [] : style.scale.split(' ').map(Number);
  const transform = style.transform === 'none' ? new DOMMatrix() : new DOMMatrix(style.transform);
  return new DOMMatrix()
    .translate(origin.x + ox, origin.y + oy)
    .translate(tx, ty)
    .scale(sx, sy)
    .multiply(transform)
    .translate(-ox, -oy);
}

/**
 * Scatter labels keep a fixed font size while the chart shrinks on a phone, so labels of
 * neighbouring dots collide. Move colliding labels apart vertically, in SVG units.
 */
function separateLabels(layer: HTMLElement) {
  for (const svg of layer.querySelectorAll<SVGSVGElement>('svg')) {
    const labels = [...svg.querySelectorAll<SVGTextElement>('text.dot-label')];
    if (labels.length < 2) continue;
    const unit = svg.viewBox.baseVal?.width ? svg.viewBox.baseVal.width / svg.getBoundingClientRect().width : 1;
    if (!Number.isFinite(unit) || unit <= 0) continue;
    for (const label of labels) {
      label.dataset.y ??= label.getAttribute('y') ?? '0';
      label.setAttribute('y', label.dataset.y);
    }
    const boxes = labels.map((label) => ({ label, box: label.getBoundingClientRect(), shift: 0 }))
      .sort((a, b) => a.box.top - b.box.top);
    for (let i = 1; i < boxes.length; i++) {
      const b = boxes[i];
      for (let j = 0; j < i; j++) {
        const a = boxes[j];
        const overlapX = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
        const aBottom = a.box.bottom + a.shift, bTop = b.box.top + b.shift;
        if (overlapX > 0 && bTop < aBottom - 1) b.shift += aBottom - bTop;
      }
    }
    for (const { label, shift } of boxes) {
      if (shift) label.setAttribute('y', String(Number(label.dataset.y) + shift * unit));
    }
  }
}

export function fitLayer(stage: HTMLElement) {
  const layer = stage.querySelector<HTMLElement>('.layer.active');
  if (!layer || stage.classList.contains('dragging')) return;
  separateLabels(layer);
  // The layer's untransformed box in page coordinates.
  const stageBox = stage.getBoundingClientRect();
  const left = stageBox.left + stage.clientLeft + layer.offsetLeft;
  const top = stageBox.top + stage.clientTop + layer.offsetTop;
  const width = layer.offsetWidth;
  const height = layer.offsetHeight;
  if (!width || !height) return;

  const toLocal = layerMatrix(layer, new DOMPoint(left, top)).inverse();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const box of contentBoxes(layer)) {
    for (const [x, y] of [[box.left, box.top], [box.right, box.bottom]]) {
      const p = toLocal.transformPoint(new DOMPoint(x, y));
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
  }
  // The inverse matrix already gives coordinates relative to the layer's own box.
  if (x0 === Infinity) return;

  const fits = x0 >= -TOLERANCE && y0 >= -TOLERANCE && x1 <= width + TOLERANCE && y1 <= height + TOLERANCE;
  if (fits) {
    layer.style.removeProperty('scale');
    layer.style.removeProperty('translate');
    layer.classList.remove('fitted');
    return;
  }
  const scale = Math.min(1, width / (x1 - x0), height / (y1 - y0));
  // Scaled about the layer's centre, then shifted so no edge sticks out.
  const cx = width / 2, cy = height / 2;
  const shift = (from: number, to: number, centre: number, size: number) => {
    const a = centre + (from - centre) * scale;
    const b = centre + (to - centre) * scale;
    if (b - a >= size) return (size - a - b) / 2;
    if (a < 0) return -a;
    if (b > size) return size - b;
    return 0;
  };
  layer.style.transformOrigin = '50% 50%';
  layer.style.scale = String(Math.floor(scale * 1000) / 1000);
  layer.style.translate = `${shift(x0, x1, cx, width).toFixed(1)}px ${shift(y0, y1, cy, height).toFixed(1)}px`;
  layer.classList.add('fitted');
}

/** Fits the active layer now and again once entrance animations and late labels have settled. */
export function createFitter(stage: HTMLElement) {
  let timers: number[] = [];
  const schedule = () => {
    timers.forEach(clearTimeout);
    requestAnimationFrame(() => fitLayer(stage));
    timers = [250, 700, 1500].map((ms) => window.setTimeout(() => fitLayer(stage), ms));
  };
  let lastSize = '';
  new ResizeObserver(() => {
    const size = `${stage.clientWidth}x${stage.clientHeight}`;
    if (size === lastSize) return;
    lastSize = size;
    schedule();
  }).observe(stage);
  return schedule;
}
