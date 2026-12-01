// world.js — the island: seeded terrain, forage nodes, props, sky and light.
import { Art, drawCropAtFeet } from "./art.js";

export const WORLD_W = 2400;
export const WORLD_H = 1600;
export const POND = { x: 1680, y: 1050, rx: 230, ry: 130 };
export const CAMP = { x: 1100, y: 820 };

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function nextRandom() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function islandContains(x, y, margin) {
  const m = margin || 0;
  const dx = (x - WORLD_W / 2) / (WORLD_W / 2 - 90 - m);
  const dy = (y - WORLD_H / 2) / (WORLD_H / 2 - 90 - m);
  return dx * dx + dy * dy < 1;
}

export function generateIsland(G, seed) {
  const rnd = makeRng(seed);
  G.trees = [];
  G.rocks = [];
  G.bushes = [];
  G.grassTufts = [];
  G.decor = [];
  const farFromCamp = (x, y, d) => Math.hypot(x - CAMP.x, y - CAMP.y) > d;
  const farFromPond = (x, y) => Math.hypot((x - POND.x) / 1.6, y - POND.y) > 240;
  let guard = 0;
  while (G.trees.length < 46 && guard++ < 3000) {
    const x = 120 + rnd() * (WORLD_W - 240);
    const y = 120 + rnd() * (WORLD_H - 240);
    if (!islandContains(x, y, 60) || !farFromCamp(x, y, 150) || !farFromPond(x, y)) continue;
    const palm = y > WORLD_H - 420 || rnd() < 0.3;
    G.trees.push({ x, y, kind: palm ? "palm" : "tree", hp: 6, maxHp: 6, seed: rnd() * 100, sway: rnd() * Math.PI * 2, felled: false, respawnT: 0 });
  }
  guard = 0;
  while (G.rocks.length < 20 && guard++ < 2000) {
    const x = 140 + rnd() * (WORLD_W - 280);
    const y = 140 + rnd() * (WORLD_H - 280);
    if (!islandContains(x, y, 50) || !farFromCamp(x, y, 110)) continue;
    G.rocks.push({ x, y, hp: 5, maxHp: 5, seed: rnd() * 100, mined: false, respawnT: 0 });
  }
  guard = 0;
  while (G.bushes.length < 16 && guard++ < 2000) {
    const x = 150 + rnd() * (WORLD_W - 300);
    const y = 150 + rnd() * (WORLD_H - 300);
    if (!islandContains(x, y, 50) || !farFromCamp(x, y, 90) || !farFromPond(x, y)) continue;
    G.bushes.push({ x, y, berries: 3, regrowT: 0, seed: rnd() * 100 });
  }
  guard = 0;
  while (G.grassTufts.length < 60 && guard++ < 3000) {
    const x = 120 + rnd() * (WORLD_W - 240);
    const y = 120 + rnd() * (WORLD_H - 240);
    if (!islandContains(x, y, 40) || !farFromPond(x, y)) continue;
    G.grassTufts.push({ x, y, hasFiber: true, regrowT: 0, seed: rnd() * 100 });
  }
  for (let i = 0; i < 170; i++) {
    const x = 110 + rnd() * (WORLD_W - 220);
    const y = 110 + rnd() * (WORLD_H - 220);
    if (!islandContains(x, y, 30)) continue;
    const kinds = ["flower", "flower", "flower", "mushroom", "driftwood", "shell", "pebble", "pebble"];
    G.decor.push({ x, y, kind: kinds[Math.floor(rnd() * kinds.length)], seed: rnd() * 100, hue: rnd() });
  }
  // Guaranteed starter nodes near the wreck camp so minute one teaches the loop.
  G.trees.push({ x: CAMP.x - 210, y: CAMP.y - 130, kind: "tree", hp: 6, maxHp: 6, seed: 7, sway: 1, felled: false, respawnT: 0 });
  G.trees.push({ x: CAMP.x + 260, y: CAMP.y - 180, kind: "palm", hp: 6, maxHp: 6, seed: 9, sway: 2, felled: false, respawnT: 0 });
  G.rocks.push({ x: CAMP.x + 190, y: CAMP.y + 120, hp: 5, maxHp: 5, seed: 3, mined: false, respawnT: 0 });
  G.bushes.push({ x: CAMP.x - 170, y: CAMP.y + 140, berries: 3, regrowT: 0, seed: 5 });
  G.grassTufts.push({ x: CAMP.x + 90, y: CAMP.y - 90, hasFiber: true, regrowT: 0, seed: 2 });
  G.grassTufts.push({ x: CAMP.x - 90, y: CAMP.y + 60, hasFiber: true, regrowT: 0, seed: 4 });
  G.clouds = [];
  for (let i = 0; i < 7; i++) G.clouds.push({ x: rnd() * WORLD_W, y: rnd() * WORLD_H, s: 0.7 + rnd() * 1.1, v: 6 + rnd() * 10 });
  G.birds = [];
  for (let i = 0; i < 5; i++) G.birds.push({ x: rnd() * WORLD_W, y: 80 + rnd() * 300, v: 40 + rnd() * 30, ph: rnd() * 9 });
  G.fireflies = [];
  for (let i = 0; i < 26; i++) G.fireflies.push({ x: 200 + rnd() * (WORLD_W - 400), y: 200 + rnd() * (WORLD_H - 400), ph: rnd() * 9 });
  G.terrainCanvas = renderTerrain(G, rnd);
}

// Pre-render the ground once: sea, sand, grass, pond. Backdrop art, when
// loaded, replaces this painting in drawGround().
export function renderTerrain(G, rnd) {
  const c = document.createElement("canvas");
  c.width = WORLD_W;
  c.height = WORLD_H;
  const ctx = c.getContext("2d");
  const sea = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sea.addColorStop(0, "#1d5f8a");
  sea.addColorStop(0.55, "#2b7fb8");
  sea.addColorStop(1, "#174a73");
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  for (let i = 0; i < 130; i++) {
    const x = rnd() * WORLD_W, y = rnd() * WORLD_H;
    if (islandContains(x, y, -40)) continue;
    ctx.beginPath();
    ctx.ellipse(x, y, 14 + rnd() * 30, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const cx = WORLD_W / 2, cy = WORLD_H / 2;
  ctx.fillStyle = "#e8cf96";
  ctx.beginPath();
  ctx.ellipse(cx, cy, WORLD_W / 2 - 70, WORLD_H / 2 - 70, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2dfae";
  ctx.beginPath();
  ctx.ellipse(cx, cy, WORLD_W / 2 - 105, WORLD_H / 2 - 100, 0, 0, Math.PI * 2);
  ctx.fill();
  const grass = ctx.createRadialGradient(cx, cy - 120, 120, cx, cy, 1050);
  grass.addColorStop(0, "#79b455");
  grass.addColorStop(0.6, "#5da243");
  grass.addColorStop(1, "#4c8a37");
  ctx.fillStyle = grass;
  ctx.beginPath();
  ctx.ellipse(cx, cy, WORLD_W / 2 - 150, WORLD_H / 2 - 140, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 420; i++) {
    const x = 130 + rnd() * (WORLD_W - 260);
    const y = 130 + rnd() * (WORLD_H - 260);
    if (!islandContains(x, y, 120)) continue;
    ctx.fillStyle = rnd() < 0.5 ? "rgba(38,92,28,0.20)" : "rgba(150,205,105,0.20)";
    ctx.beginPath();
    ctx.ellipse(x, y, 12 + rnd() * 42, 6 + rnd() * 18, rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(160,120,70,0.35)";
  for (let i = 0; i < 26; i++) {
    const x = 180 + rnd() * (WORLD_W - 360);
    const y = 180 + rnd() * (WORLD_H - 360);
    if (!islandContains(x, y, 130)) continue;
    ctx.beginPath();
    ctx.ellipse(x, y, 16 + rnd() * 30, 8 + rnd() * 14, rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Pond with sandy lip and lily pads.
  ctx.fillStyle = "#e8cf96";
  ctx.beginPath();
  ctx.ellipse(POND.x, POND.y, POND.rx + 22, POND.ry + 16, 0, 0, Math.PI * 2);
  ctx.fill();
  const pondGrad = ctx.createRadialGradient(POND.x - 40, POND.y - 30, 30, POND.x, POND.y, POND.rx);
  pondGrad.addColorStop(0, "#7fd0e8");
  pondGrad.addColorStop(1, "#2f7fb8");
  ctx.fillStyle = pondGrad;
  ctx.beginPath();
  ctx.ellipse(POND.x, POND.y, POND.rx, POND.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#4c9a4c";
  for (let i = 0; i < 7; i++) {
    const x = POND.x + (rnd() - 0.5) * POND.rx * 1.3;
    const y = POND.y + (rnd() - 0.5) * POND.ry * 1.2;
    ctx.beginPath();
    ctx.ellipse(x, y, 13 + rnd() * 9, 8 + rnd() * 5, 0, 0.4, Math.PI * 1.85);
    ctx.fill();
  }
  // Wreck driftwood ring at camp.
  ctx.strokeStyle = "#8a6a42";
  ctx.lineWidth = 7;
  for (let i = 0; i < 5; i++) {
    const a = i * 1.35 + 0.4;
    ctx.beginPath();
    ctx.moveTo(CAMP.x + Math.cos(a) * 46, CAMP.y + Math.sin(a) * 30);
    ctx.lineTo(CAMP.x + Math.cos(a + 0.5) * 62, CAMP.y + Math.sin(a + 0.5) * 40);
    ctx.stroke();
  }
  return c;
}

export function zoneNameAt(x, y) {
  const pondD = Math.hypot((x - POND.x) / 1.5, y - POND.y);
  if (pondD < 330) return "Stillwater Pond";
  if (x > 1780) return "Rocky Rise";
  if (y < 460) return "Pinewood";
  if (x < 780 && y < 640) return "Pinewood Edge";
  if (y > 1180) return "Ember Cove";
  return "Ember Cove";
}

export function sunElevation(hour) {
  if (hour < 5.5 || hour > 19) return -0.25;
  return Math.sin(((hour - 5.5) / 13.5) * Math.PI);
}

export function isNightHour(hour) { return hour >= 19 || hour < 5.5; }
export function isDuskHour(hour) { return (hour >= 17.4 && hour < 19.4) || (hour >= 5 && hour < 6.6); }

export function darknessLevel(hour) {
  const e = sunElevation(hour);
  if (e > 0.45) return 0;
  if (e <= 0) return 0.82;
  return 0.82 * (1 - e / 0.45);
}

export function updateWorld(G, dt) {
  for (const t of G.trees) {
    if (t.felled) { t.respawnT -= dt; if (t.respawnT <= 0) { t.felled = false; t.hp = t.maxHp; } }
  }
  for (const r of G.rocks) {
    if (r.mined) { r.respawnT -= dt; if (r.respawnT <= 0) { r.mined = false; r.hp = r.maxHp; } }
  }
  for (const b of G.bushes) {
    if (b.berries < 3) { b.regrowT -= dt; if (b.regrowT <= 0) { b.berries = Math.min(3, b.berries + 1); b.regrowT = 45; } }
  }
  for (const g of G.grassTufts) {
    if (!g.hasFiber) { g.regrowT -= dt; if (g.regrowT <= 0) g.hasFiber = true; }
  }
  const wind = G.weather === "storm" ? 46 : G.weather === "rain" ? 20 : 8;
  for (const c of G.clouds) {
    c.x += (c.v + wind) * dt;
    if (c.x > WORLD_W + 240) { c.x = -240; c.y = Math.random() * WORLD_H; }
  }
  for (const b of G.birds) {
    b.x += b.v * dt;
    b.ph += dt * 9;
    if (b.x > WORLD_W + 60) { b.x = -60; b.y = 80 + Math.random() * 320; }
  }
  for (const f of G.fireflies) {
    f.ph += dt;
    f.x += Math.sin(f.ph * 0.7) * 12 * dt;
    f.y += Math.cos(f.ph * 0.9) * 10 * dt;
  }
}

export function drawGround(G, ctx) {
  const backdrop = G.weather === "storm" || G.weather === "rain"
    ? (Art.backdropStorm || Art.backdropDay)
    : isDuskHour(G.hour) || isNightHour(G.hour)
      ? (Art.backdropDusk || Art.backdropDay)
      : Art.backdropDay;
  // The painted clearing is pond-aligned with feathered edges in
  // the asset pipeline, so it lies over the code terrain: the
  // island rim and sea show through the feather, and the painted
  // pond sits exactly on the game's pond.
  if (G.terrainCanvas) {
    ctx.drawImage(G.terrainCanvas, 0, 0);
  }
  if (backdrop) {
    ctx.drawImage(backdrop, 0, 0, WORLD_W, WORLD_H);
  }
  // Pond ripples (rain makes many more).
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 2;
  const ripples = G.weather === "clear" ? 3 : 12;
  for (let i = 0; i < ripples; i++) {
    const ph = (G.time * 0.5 + i * 0.37) % 1;
    const x = POND.x + Math.sin(i * 12.9) * POND.rx * 0.55;
    const y = POND.y + Math.cos(i * 7.7) * POND.ry * 0.5;
    ctx.globalAlpha = 0.55 * (1 - ph);
    ctx.beginPath();
    ctx.ellipse(x, y, 6 + ph * 26, 3 + ph * 10, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawGroundDecor(G, ctx) {
  for (const d of G.decor) {
    if (d.kind === "flower") {
      const cols = ["#ff8fb2", "#ffd76a", "#ffffff", "#c39bff"];
      ctx.fillStyle = cols[Math.floor(d.hue * 4) % 4];
      for (let p = 0; p < 5; p++) {
        const a = p * (Math.PI * 2 / 5) + d.seed;
        ctx.beginPath();
        ctx.arc(d.x + Math.cos(a) * 4, d.y + Math.sin(a) * 3, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#ff9d45";
      ctx.beginPath(); ctx.arc(d.x, d.y, 2.4, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === "mushroom") {
      if (Art.propCrops && Art.propCrops.mushrooms) { drawCropAtFeet(ctx, Art.propCrops.mushrooms, d.x, d.y + 6, 34); continue; }
      ctx.fillStyle = "#f2e6cf";
      ctx.fillRect(d.x - 3, d.y - 6, 6, 8);
      ctx.fillStyle = "#d64541";
      ctx.beginPath(); ctx.arc(d.x, d.y - 6, 9, Math.PI, 0); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(d.x - 3, d.y - 10, 1.8, 0, Math.PI * 2); ctx.arc(d.x + 3, d.y - 8, 1.4, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === "driftwood") {
      if (Art.propCrops && Art.propCrops.driftwood) { drawCropAtFeet(ctx, Art.propCrops.driftwood, d.x, d.y + 8, 30); continue; }
      ctx.strokeStyle = "#a98a5f";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(d.x - 18, d.y + 4);
      ctx.quadraticCurveTo(d.x, d.y - 6, d.x + 20, d.y + 2);
      ctx.stroke();
    } else if (d.kind === "shell") {
      ctx.fillStyle = "#ffd9c9";
      ctx.beginPath(); ctx.arc(d.x, d.y, 5, Math.PI, 0); ctx.fill();
    } else {
      ctx.fillStyle = "rgba(90,90,95,0.7)";
      ctx.beginPath(); ctx.ellipse(d.x, d.y, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const g of G.grassTufts) {
    if (!g.hasFiber) continue;
    if (Art.propCrops && Art.propCrops.grass) { drawCropAtFeet(ctx, Art.propCrops.grass, g.x, g.y + 8, 42); continue; }
    ctx.strokeStyle = "#3f7d2c";
    ctx.lineWidth = 2.6;
    const sway = Math.sin(G.time * 1.6 + g.seed) * (G.weather === "storm" ? 7 : 2.5);
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(g.x + i * 4, g.y + 4);
      ctx.quadraticCurveTo(g.x + i * 5 + sway * 0.5, g.y - 12, g.x + i * 6 + sway, g.y - 22 - Math.abs(i) * -2);
      ctx.stroke();
    }
    ctx.fillStyle = "#e5d28a";
    ctx.beginPath(); ctx.arc(g.x + sway, g.y - 24, 2.6, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawTree(G, ctx, t) {
  const sway = Math.sin(G.time * 1.3 + t.sway) * (G.weather === "storm" ? 7 : 2.2);
  ctx.save();
  ctx.fillStyle = "rgba(20,40,16,0.28)";
  ctx.beginPath(); ctx.ellipse(t.x + 8, t.y + 8, 34, 11, 0, 0, Math.PI * 2); ctx.fill();
  if (t.felled) {
    ctx.fillStyle = "#7c5326";
    ctx.fillRect(t.x - 9, t.y - 10, 18, 12);
    ctx.fillStyle = "#c9a06a";
    ctx.beginPath(); ctx.ellipse(t.x, t.y - 10, 9, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }
  const crop = Art.propCrops ? (t.kind === "palm" ? Art.propCrops.palm : Art.propCrops.tree) : null;
  if (crop) {
    drawCropAtFeet(ctx, crop, t.x + sway * 0.4, t.y + 12, t.kind === "palm" ? 190 : 170);
    ctx.restore();
    return;
  }
  if (t.kind === "palm") {
    ctx.strokeStyle = "#8a6a42";
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y + 6);
    ctx.quadraticCurveTo(t.x + 10 + sway * 0.4, t.y - 70, t.x + 24 + sway, t.y - 128);
    ctx.stroke();
    ctx.strokeStyle = "#a07a4a";
    ctx.lineWidth = 4;
    for (let i = 1; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(t.x + i * 4, t.y + 6 - i * 30);
      ctx.lineTo(t.x + i * 4 + 9, t.y + 2 - i * 30);
      ctx.stroke();
    }
    const topX = t.x + 24 + sway, topY = t.y - 128;
    ctx.strokeStyle = "#3f9142";
    ctx.lineWidth = 6;
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * 0.95 + i * 0.42;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(topX + Math.cos(a) * 44, topY + Math.sin(a) * 30 - 14, topX + Math.cos(a) * 78, topY + Math.sin(a) * 44 + 16);
      ctx.stroke();
    }
    ctx.fillStyle = "#6b4a26";
    ctx.beginPath(); ctx.arc(topX - 6, topY + 8, 6, 0, Math.PI * 2); ctx.arc(topX + 7, topY + 9, 5.5, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = "#6e4a26";
    ctx.fillRect(t.x - 8, t.y - 62, 16, 68);
    ctx.strokeStyle = "#5a3a1e";
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(t.x, t.y - 52); ctx.lineTo(t.x - 26 + sway * 0.5, t.y - 84); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(t.x + 2, t.y - 58); ctx.lineTo(t.x + 28 + sway * 0.5, t.y - 88); ctx.stroke();
    const blobs = [[0, -112, 52], [-38, -88, 36], [38, -90, 38], [-14, -132, 34], [18, -128, 32]];
    for (const [bx, by, r] of blobs) {
      ctx.fillStyle = "#2f7a30";
      ctx.beginPath(); ctx.arc(t.x + bx + sway, t.y + by, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#4ca34e";
      ctx.beginPath(); ctx.arc(t.x + bx - r * 0.3 + sway, t.y + by - r * 0.3, r * 0.62, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "rgba(190,235,150,0.5)";
    ctx.beginPath(); ctx.arc(t.x - 16 + sway, t.y - 128, 12, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawRock(G, ctx, r) {
  ctx.save();
  ctx.fillStyle = "rgba(20,40,16,0.25)";
  ctx.beginPath(); ctx.ellipse(r.x + 5, r.y + 7, 30, 9, 0, 0, Math.PI * 2); ctx.fill();
  if (Art.propCrops && Art.propCrops.rocks && !r.mined) {
    drawCropAtFeet(ctx, Art.propCrops.rocks, r.x, r.y + 10, 62);
    ctx.restore();
    return;
  }
  const s = r.mined ? 0.45 : 1;
  ctx.translate(r.x, r.y);
  ctx.scale(s, s);
  ctx.fillStyle = "#8d9299";
  ctx.beginPath();
  ctx.moveTo(-30, 6); ctx.lineTo(-20, -20); ctx.lineTo(2, -30); ctx.lineTo(24, -16); ctx.lineTo(30, 6); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#aab0b8";
  ctx.beginPath();
  ctx.moveTo(-20, -20); ctx.lineTo(2, -30); ctx.lineTo(10, -8); ctx.lineTo(-8, -4); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#6e747c";
  ctx.beginPath();
  ctx.moveTo(10, -8); ctx.lineTo(24, -16); ctx.lineTo(30, 6); ctx.lineTo(6, 6); ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawBush(G, ctx, b) {
  ctx.save();
  ctx.fillStyle = "rgba(20,40,16,0.25)";
  ctx.beginPath(); ctx.ellipse(b.x + 4, b.y + 7, 28, 9, 0, 0, Math.PI * 2); ctx.fill();
  if (Art.propCrops && Art.propCrops.bush) {
    drawCropAtFeet(ctx, Art.propCrops.bush, b.x, b.y + 10, 64);
    if (b.berries === 0) {
      ctx.fillStyle = "rgba(30,60,25,0.45)";
      ctx.beginPath(); ctx.ellipse(b.x, b.y - 14, 26, 16, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }
  const blobs = [[0, -16, 26], [-20, -8, 18], [20, -9, 19], [-8, -26, 17], [10, -25, 16]];
  for (const [bx, by, r] of blobs) {
    ctx.fillStyle = "#2e7a33";
    ctx.beginPath(); ctx.arc(b.x + bx, b.y + by, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#479c4a";
    ctx.beginPath(); ctx.arc(b.x + bx - 4, b.y + by - 5, r * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  if (b.berries > 0) {
    ctx.fillStyle = "#e33e4e";
    const spots = [[-14, -20], [2, -30], [14, -16], [-4, -12], [20, -26], [-22, -10]];
    for (let i = 0; i < Math.min(spots.length, b.berries * 2); i++) {
      ctx.beginPath(); ctx.arc(b.x + spots[i][0], b.y + spots[i][1], 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ff8a94";
      ctx.beginPath(); ctx.arc(b.x + spots[i][0] - 1, b.y + spots[i][1] - 1, 1.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#e33e4e";
    }
  }
  ctx.restore();
}

export function drawSkyLife(G, ctx) {
  // Drifting cloud shadows + soft puffs overhead.
  ctx.save();
  for (const c of G.clouds) {
    ctx.fillStyle = "rgba(18,38,24,0.13)";
    ctx.beginPath(); ctx.ellipse(c.x + 30, c.y + 26, 120 * c.s, 34 * c.s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = G.weather === "storm" ? "rgba(90,98,110,0.55)" : "rgba(255,255,255,0.5)";
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 86 * c.s, 26 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x - 46 * c.s, c.y + 6, 52 * c.s, 19 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 48 * c.y * 0 + 48 * c.s, c.y + 5, 56 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Birds by day.
  if (!isNightHour(G.hour)) {
    ctx.strokeStyle = "rgba(30,40,60,0.8)";
    ctx.lineWidth = 2.6;
    for (const b of G.birds) {
      const flap = Math.sin(b.ph) * 6;
      ctx.beginPath();
      ctx.moveTo(b.x - 11, b.y - flap);
      ctx.quadraticCurveTo(b.x - 4, b.y + 2, b.x, b.y);
      ctx.quadraticCurveTo(b.x + 4, b.y + 2, b.x + 11, b.y - flap);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawFireflies(G, ctx) {
  if (!isNightHour(G.hour) && !isDuskHour(G.hour)) return;
  ctx.save();
  for (const f of G.fireflies) {
    const glow = 0.35 + 0.65 * Math.abs(Math.sin(f.ph * 1.7));
    ctx.globalAlpha = glow;
    ctx.fillStyle = "#ffe98a";
    ctx.beginPath(); ctx.arc(f.x, f.y, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = glow * 0.25;
    ctx.beginPath(); ctx.arc(f.x, f.y, 7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
