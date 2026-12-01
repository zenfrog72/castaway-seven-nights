// art.js — Gemini image assets: load, chroma-key magenta, slice sheets.
// Every slot has a code-drawn fallback in its home module; a missing or
// failed asset simply leaves the fallback in charge.
export const Art = {
  survivorFrames: null, // [idle, walk1, walk2, chop, spear, hurt, eat, carry]
  wolfFrames: null,     // [run1, run2, run3, lunge, snarl, sit]
  boarFrames: null,     // [run1, run2, charge, paw, graze, rear]
  rabbitFrames: null,   // [hop, land, nibble, alert]
  propCrops: null,      // {palm, tree, bush, rocks, mushrooms, grass, driftwood}
  structureCrops: null, // {campfire, shelter, palisade, collector, signal}
  backdropDay: null,
  backdropDusk: null,
  backdropStorm: null,
  keyart: null,
  loadedCount: 0,
};

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// Key out pixels near pure magenta (#FF00FF); feather by distance.
export function chromaKeyMagenta(img) {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    // Magenta key: red and blue high, green low, red≈blue.
    const keyness = Math.min(r, b) - g;
    if (keyness > 40 && r > 110 && b > 110) {
      const t = Math.min(1, (keyness - 40) / 130);
      px[i + 3] = Math.round(px[i + 3] * (1 - t));
      if (t > 0.6) { px[i] = 0; px[i + 1] = 0; px[i + 2] = 0; }
    }
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

// Trim a cell of the keyed sheet to its non-transparent bounding box.
function trimCell(sheet, cx, cy, cw, ch) {
  const ctx = sheet.getContext("2d", { willReadFrequently: true });
  const data = ctx.getImageData(cx, cy, cw, ch).data;
  let minX = cw, minY = ch, maxX = -1, maxY = -1;
  for (let y = 0; y < ch; y += 2) {
    for (let x = 0; x < cw; x += 2) {
      if (data[(y * cw + x) * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const pad = 4;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(cw - 1, maxX + pad); maxY = Math.min(ch - 1, maxY + pad);
  const out = document.createElement("canvas");
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  out.getContext("2d").drawImage(sheet, cx + minX, cy + minY, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

// Slice a pose sheet by equal grid, reading order, each cell trimmed.
export function sliceGridSheet(sheet, cols, rows, count) {
  const cw = Math.floor(sheet.width / cols);
  const ch = Math.floor(sheet.height / rows);
  const frames = [];
  for (let i = 0; i < count; i++) {
    const cx = (i % cols) * cw;
    const cy = Math.floor(i / cols) * ch;
    frames.push(trimCell(sheet, cx, cy, cw, ch));
  }
  return frames.some(Boolean) ? frames : null;
}

// Find separate props on a sheet by connected alpha clusters (any layout).
export function findPropCrops(sheet, names) {
  const step = 6;
  const gw = Math.ceil(sheet.width / step);
  const gh = Math.ceil(sheet.height / step);
  const ctx = sheet.getContext("2d", { willReadFrequently: true });
  const data = ctx.getImageData(0, 0, sheet.width, sheet.height).data;
  const solid = new Uint8Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const x = Math.min(sheet.width - 1, gx * step + 3);
      const y = Math.min(sheet.height - 1, gy * step + 3);
      if (data[(y * sheet.width + x) * 4 + 3] > 24) solid[gy * gw + gx] = 1;
    }
  }
  const seen = new Uint8Array(gw * gh);
  const boxes = [];
  for (let i = 0; i < solid.length; i++) {
    if (!solid[i] || seen[i]) continue;
    let minX = gw, minY = gh, maxX = 0, maxY = 0, area = 0;
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const cur = stack.pop();
      const x = cur % gw, y = Math.floor(cur / gw);
      area++;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      const nb = [cur - 1, cur + 1, cur - gw, cur + gw];
      for (const n of nb) {
        if (n >= 0 && n < solid.length && solid[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
      }
    }
    if (area >= 12) boxes.push({ minX, minY, maxX, maxY, area });
  }
  // One painted prop can shed satellite clusters under step-6
  // sampling (berries on thin stems, frond tips, mushroom caps).
  // Merge clusters whose boxes sit within two grid cells of each
  // other; separate props are spaced far wider than that.
  let merged = boxes;
  let changed = true;
  while (changed) {
    changed = false;
    const out = [];
    for (const b of merged) {
      const hit = out.find((m) => b.minX - 2 <= m.maxX && b.maxX + 2 >= m.minX && b.minY - 2 <= m.maxY && b.maxY + 2 >= m.minY);
      if (hit) {
        hit.minX = Math.min(hit.minX, b.minX);
        hit.minY = Math.min(hit.minY, b.minY);
        hit.maxX = Math.max(hit.maxX, b.maxX);
        hit.maxY = Math.max(hit.maxY, b.maxY);
        changed = true;
      } else {
        out.push({ minX: b.minX, minY: b.minY, maxX: b.maxX, maxY: b.maxY, area: b.area });
      }
    }
    merged = out;
  }
  // Reading order: group into row bands by vertical overlap, then left→right.
  merged.sort((a, b) => (a.minY - b.minY) || (a.minX - b.minX));
  const rows = [];
  for (const b of merged) {
    const row = rows.find((r) => b.minY < r.maxY && b.maxY > r.minY);
    if (row) { row.items.push(b); row.maxY = Math.max(row.maxY, b.maxY); row.minY = Math.min(row.minY, b.minY); }
    else rows.push({ minY: b.minY, maxY: b.maxY, items: [b] });
  }
  const ordered = [];
  for (const r of rows) { r.items.sort((a, b) => a.minX - b.minX); ordered.push(...r.items); }
  const crops = {};
  names.forEach((name, i) => {
    const b = ordered[i];
    if (!b) { crops[name] = null; return; }
    const x0 = Math.max(0, b.minX * step - 6);
    const y0 = Math.max(0, b.minY * step - 6);
    const x1 = Math.min(sheet.width, (b.maxX + 1) * step + 6);
    const y1 = Math.min(sheet.height, (b.maxY + 1) * step + 6);
    const out = document.createElement("canvas");
    out.width = x1 - x0;
    out.height = y1 - y0;
    out.getContext("2d").drawImage(sheet, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    crops[name] = out;
  });
  return ordered.length ? crops : null;
}

async function loadSheet(src, cols, rows, count) {
  const img = await loadImage(src);
  if (!img) return null;
  Art.loadedCount++;
  return sliceGridSheet(chromaKeyMagenta(img), cols, rows, count);
}

async function loadProps(src, names) {
  const img = await loadImage(src);
  if (!img) return null;
  Art.loadedCount++;
  return findPropCrops(chromaKeyMagenta(img), names);
}

// Only files named here are ever requested. The painted asset pack
// lives in game/assets/ (Gemini sheets, keyed and sliced by the art
// pipeline); every slot keeps its code-drawn fallback, so deleting
// a file simply hands that slot back to the fallback drawing.
const ASSET_FILES = [
  "survivor.png",
  "wolf.png",
  "boar.png",
  "rabbit.png",
  "props.png",
  "structures.png",
  "backdrop-day.png",
  "backdrop-dusk.png",
  "backdrop-storm.png",
  "keyart.png",
];

const SHEET_LAYOUTS = {
  "survivor.png": { cols: 4, rows: 2, count: 8, slot: "survivorFrames" },
  "wolf.png": { cols: 3, rows: 2, count: 6, slot: "wolfFrames" },
  "boar.png": { cols: 3, rows: 2, count: 6, slot: "boarFrames" },
  "rabbit.png": { cols: 2, rows: 2, count: 4, slot: "rabbitFrames" },
};

const PROP_LAYOUTS = {
  "props.png": { names: ["palm", "tree", "bush", "rocks", "mushrooms", "grass", "driftwood"], slot: "propCrops" },
  "structures.png": { names: ["campfire", "shelter", "palisade", "collector", "signal"], slot: "structureCrops" },
};

const IMAGE_SLOTS = {
  "backdrop-day.png": "backdropDay",
  "backdrop-dusk.png": "backdropDusk",
  "backdrop-storm.png": "backdropStorm",
  "keyart.png": "keyart",
};

export async function loadAllArt() {
  const base = "assets/";
  const jobs = [];
  for (const file of ASSET_FILES) {
    if (SHEET_LAYOUTS[file]) {
      const s = SHEET_LAYOUTS[file];
      jobs.push(loadSheet(base + file, s.cols, s.rows, s.count).then((f) => { Art[s.slot] = f; }));
    } else if (PROP_LAYOUTS[file]) {
      const p = PROP_LAYOUTS[file];
      jobs.push(loadProps(base + file, p.names).then((f) => { Art[p.slot] = f; }));
    } else if (IMAGE_SLOTS[file]) {
      const slot = IMAGE_SLOTS[file];
      jobs.push(loadImage(base + file).then((i) => { Art[slot] = i; if (i) Art.loadedCount++; }));
    }
  }
  await Promise.allSettled(jobs);
  return Art;
}

// Draw a sliced frame anchored at its feet (x, y = ground point).
export function drawFrameAtFeet(ctx, frame, x, y, targetH, flip) {
  if (!frame) return false;
  const scale = targetH / frame.height;
  const w = frame.width * scale;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(frame, -w / 2, -targetH, w, targetH);
  ctx.restore();
  return true;
}

export function drawCropAtFeet(ctx, crop, x, y, targetH) {
  return drawFrameAtFeet(ctx, crop, x, y, targetH, false);
}

// Draw a frame scaled by a reference frame's height, so the body
// keeps one size across poses: a raised axe or a stretched lunge
// must not shrink the creature wearing it. Feet stay at (x, y);
// anchorFrac (0..1 across the frame) pins the body's own center to
// x for poses whose mass sits off-center, like a spear thrust.
export function drawSpriteAtFeet(ctx, frame, x, y, targetH, refH, flip, anchorFrac) {
  if (!frame) return false;
  const scale = targetH / (refH || frame.height);
  const w = frame.width * scale;
  const h = frame.height * scale;
  const a = anchorFrac == null ? 0.5 : anchorFrac;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(frame, -w * a, -h, w, h);
  ctx.restore();
  return true;
}
