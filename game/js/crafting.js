// makefun anchor b2bbd91bed1fb4b74edf557ff456a5452e9a604c round 34437219
// crafting.js — recipes and building: every craft answers a named danger.
import { Art, drawCropAtFeet } from "./art.js";
import { islandContains, POND } from "./world.js";
import { spawnPickupPopup, spawnParticles } from "./fx.js";
import { playCraft, playBuild, playFireWhoosh, playPickup } from "./audio.js";

export const RECIPES = [
  { id: "axe", name: "Stone Axe", key: "1", kind: "tool", cost: { wood: 2, stone: 2, fiber: 1 }, answers: "Chop 2x faster" },
  { id: "spear", name: "Spear", key: "2", kind: "tool", cost: { wood: 3, stone: 1, fiber: 2 }, answers: "Fight wolves & boar" },
  { id: "campfire", name: "Campfire", key: "3", kind: "build", cost: { wood: 5, stone: 3 }, answers: "Wolves fear firelight" },
  { id: "torch", name: "Torch", key: "4", kind: "tool", cost: { wood: 2, fiber: 1 }, answers: "Portable light & warmth" },
  { id: "shelter", name: "Thatch Shelter", key: "5", kind: "build", cost: { wood: 8, fiber: 6 }, answers: "Rain & storm cover" },
  { id: "palisade", name: "Palisade Wall", key: "6", kind: "build", cost: { wood: 8 }, answers: "Blocks boar charges" },
  { id: "collector", name: "Rain Collector", key: "7", kind: "build", cost: { wood: 3, fiber: 2 }, answers: "Water without the pond" },
  { id: "signal", name: "Signal Fire", key: "8", kind: "build", cost: { wood: 20, fiber: 6, stone: 4 }, answers: "Rescue at dawn — win" },
];

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id) || null;
}

export function canAfford(G, recipe) {
  for (const k of Object.keys(recipe.cost)) {
    if ((G.inv[k] || 0) < recipe.cost[k]) return false;
  }
  return true;
}

export function payCost(G, recipe) {
  for (const k of Object.keys(recipe.cost)) G.inv[k] -= recipe.cost[k];
}

export function costText(recipe) {
  const labels = { wood: "Wood", stone: "Stone", fiber: "Fiber" };
  return Object.keys(recipe.cost).map((k) => recipe.cost[k] + " " + labels[k]).join(" · ");
}

export function craftRecipe(G, id) {
  const recipe = recipeById(id);
  if (!recipe || G.over) return false;
  const p = G.player;
  if (id === "axe" && p.hasAxe) { spawnPickupPopup(G, p.x, p.y, "Axe already made", "#ffe9a8"); return false; }
  if (id === "spear" && p.hasSpear) { spawnPickupPopup(G, p.x, p.y, "Spear already made", "#ffe9a8"); return false; }
  if (id === "signal" && G.signalFire) { spawnPickupPopup(G, p.x, p.y, "Signal Fire built! (X demolishes)", "#ffe9a8"); return false; }
  if (!canAfford(G, recipe)) {
    spawnPickupPopup(G, p.x, p.y, "Need " + costText(recipe), "#ff9d8a");
    return false;
  }
  if (recipe.kind === "tool") {
    payCost(G, recipe);
    if (id === "axe") { p.hasAxe = true; spawnPickupPopup(G, p.x, p.y, "Stone Axe crafted!", "#ffe9a8"); }
    if (id === "spear") { p.hasSpear = true; spawnPickupPopup(G, p.x, p.y, "Spear crafted!", "#ffe9a8"); }
    if (id === "torch") { p.torchT = 150; spawnPickupPopup(G, p.x, p.y, "Torch lit!", "#ffd76a"); playFireWhoosh(); }
    playCraft();
    spawnParticles(G, p.x, p.y - 30, 8, { color: "#ffe9a8", speed: 80, size: 3 });
    return true;
  }
  // Structures enter placement mode; cost is paid on placement.
  G.placing = id;
  spawnPickupPopup(G, p.x, p.y, "Click to place " + recipe.name, "#ffe9a8");
  return true;
}

export function placementPoint(G) {
  const p = G.player;
  // The pointer steers placement while it is in use (or while placing,
  // so a parked cursor still shows where the ghost will land); keyboard
  // placement lands in front of the survivor's facing.
  const mouseFresh = G.mouse.active && (G.time - (G.mouse.lastMoveT || 0)) < 2.5;
  if (G.mouse.active && (mouseFresh || G.placing)) return { x: G.cam.x + G.mouse.x / G.zoom, y: G.cam.y + G.mouse.y / G.zoom };
  return { x: p.x + p.aimX * 90, y: p.y + p.aimY * 70 };
}

// Ground footprint radius per structure, used for overlap checks.
export function structureFootprint(id) {
  if (id === "shelter") return 72;
  if (id === "signal") return 56;
  if (id === "palisade") return 44;
  if (id === "campfire") return 38;
  return 30; // collector
}

// A build spot is valid only on dry island land within reach of the
// survivor, clear of water and of everything already standing there.
// This is what keeps a Signal Fire out of the sea: an unreachable
// signal would make the run unwinnable.
export function validatePlacement(G, id, pt) {
  const p = G.player;
  const reach = Math.hypot(pt.x - p.x, pt.y - p.y);
  if (reach > 260) return { ok: false, reason: "Too far — move closer" };
  if (reach < 24) return { ok: false, reason: "Too close — step back" };
  if (!islandContains(pt.x, pt.y, 44)) return { ok: false, reason: "Can't build in the sea" };
  const pondDx = (pt.x - POND.x) / (POND.rx + 24);
  const pondDy = (pt.y - POND.y) / (POND.ry + 24);
  if (pondDx * pondDx + pondDy * pondDy < 1) return { ok: false, reason: "Can't build in water" };
  const fp = structureFootprint(id);
  const clashCircle = (x, y, r) => Math.hypot(pt.x - x, pt.y - y) < fp + r - 8;
  for (const f of G.fires) if (clashCircle(f.x, f.y, 36)) return { ok: false, reason: "Blocked — something stands there" };
  for (const s of G.shelters) if (clashCircle(s.x, s.y, 68)) return { ok: false, reason: "Blocked — something stands there" };
  for (const c of G.collectors) if (clashCircle(c.x, c.y, 28)) return { ok: false, reason: "Blocked — something stands there" };
  if (G.signalFire && clashCircle(G.signalFire.x, G.signalFire.y, 54)) return { ok: false, reason: "Blocked — something stands there" };
  for (const w of G.walls) {
    if (w.hp <= 0) continue;
    if (id === "palisade") {
      const horizontal = Math.abs(p.aimX) >= Math.abs(p.aimY);
      const nw = horizontal ? 88 : 26, nh = horizontal ? 26 : 88;
      // Wall segments may sit end to end, but never on top of each other.
      if (Math.abs(pt.x - w.x) < (nw + w.w) / 2 - 2 && Math.abs(pt.y - w.y) < (nh + w.h) / 2 - 2) return { ok: false, reason: "Blocked — wall already there" };
    } else if (Math.abs(pt.x - w.x) < w.w / 2 + fp * 0.5 && Math.abs(pt.y - w.y) < w.h / 2 + fp * 0.5) {
      return { ok: false, reason: "Blocked — something stands there" };
    }
  }
  for (const t of G.trees) if (!t.felled && clashCircle(t.x, t.y, 24)) return { ok: false, reason: "Blocked — clear the spot first" };
  for (const r of G.rocks) if (!r.mined && clashCircle(r.x, r.y, 28)) return { ok: false, reason: "Blocked — clear the spot first" };
  for (const b of G.bushes) if (clashCircle(b.x, b.y, 24)) return { ok: false, reason: "Blocked — clear the spot first" };
  return { ok: true, reason: "Good spot" };
}

export function placeStructure(G) {
  const id = G.placing;
  if (!id) return false;
  const recipe = recipeById(id);
  if (!canAfford(G, recipe)) { G.placing = null; return false; }
  const pt = placementPoint(G);
  const verdict = validatePlacement(G, id, pt);
  if (!verdict.ok) {
    // Refused: no cost paid, placement mode stays open so the player
    // can slide the ghost to a valid spot.
    spawnPickupPopup(G, pt.x, pt.y, verdict.reason, "#ff9d8a");
    return false;
  }
  payCost(G, recipe);
  if (id === "campfire") {
    G.fires.push({ x: pt.x, y: pt.y, fuel: 120, seed: Math.random() * 9 });
    spawnPickupPopup(G, pt.x, pt.y, "Campfire lit — wolves keep back", "#ffd76a");
    playFireWhoosh();
  } else if (id === "shelter") {
    G.shelters.push({ x: pt.x, y: pt.y });
    spawnPickupPopup(G, pt.x, pt.y, "Shelter raised", "#ffe9a8");
  } else if (id === "palisade") {
    const horizontal = Math.abs(G.player.aimX) >= Math.abs(G.player.aimY);
    G.walls.push({ x: pt.x, y: pt.y, w: horizontal ? 88 : 26, h: horizontal ? 26 : 88, hp: 50, maxHp: 50 });
    spawnPickupPopup(G, pt.x, pt.y, "Palisade up", "#ffe9a8");
  } else if (id === "collector") {
    G.collectors.push({ x: pt.x, y: pt.y, water: 0 });
    spawnPickupPopup(G, pt.x, pt.y, "Rain Collector placed", "#a8dcff");
  } else if (id === "signal") {
    G.signalFire = { x: pt.x, y: pt.y, lit: false, fuel: 0 };
    spawnPickupPopup(G, pt.x, pt.y, "Signal Fire built — light it!", "#ffd76a");
  }
  G.placing = null;
  playBuild();
  spawnParticles(G, pt.x, pt.y - 16, 12, { color: "#d9b878", speed: 110, gravity: 200, size: 4 });
  return true;
}

// X tears down the nearest structure and refunds half its cost.
// The safety net for building mistakes — above all a Signal Fire in
// the wrong place can always be demolished and rebuilt.
export function demolishNearest(G) {
  const p = G.player;
  if (p.dead || G.over) return false;
  let best = null;
  const consider = (kind, obj, x, y, label) => {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= 130 && (!best || d < best.d)) best = { kind, obj, x, y, label, d };
  };
  for (const f of G.fires) consider("campfire", f, f.x, f.y, "Campfire");
  for (const s of G.shelters) consider("shelter", s, s.x, s.y, "Shelter");
  for (const w of G.walls) if (w.hp > 0) consider("palisade", w, w.x, w.y, "Palisade");
  for (const c of G.collectors) consider("collector", c, c.x, c.y, "Rain Collector");
  if (G.signalFire) consider("signal", G.signalFire, G.signalFire.x, G.signalFire.y, "Signal Fire");
  if (!best) { spawnPickupPopup(G, p.x, p.y, "Nothing to demolish here", "#ff9d8a"); return false; }
  if (best.kind === "campfire") G.fires = G.fires.filter((f) => f !== best.obj);
  else if (best.kind === "shelter") G.shelters = G.shelters.filter((s) => s !== best.obj);
  else if (best.kind === "palisade") G.walls = G.walls.filter((w) => w !== best.obj);
  else if (best.kind === "collector") G.collectors = G.collectors.filter((c) => c !== best.obj);
  else if (best.kind === "signal") G.signalFire = null;
  const recipe = recipeById(best.kind);
  if (recipe) for (const k of Object.keys(recipe.cost)) G.inv[k] += Math.floor(recipe.cost[k] / 2);
  spawnPickupPopup(G, best.x, best.y, best.label + " demolished", "#ffd9a8");
  spawnParticles(G, best.x, best.y - 14, 14, { color: "#b07a3f", speed: 130, gravity: 300, kind: "chip", size: 5 });
  playBuild();
  return true;
}

export function cookMeatAtFire(G) {
  const p = G.player;
  if (G.inv.rawMeat <= 0) { spawnPickupPopup(G, p.x, p.y, "No raw meat — hunt a rabbit", "#ff9d8a"); return false; }
  const nearFire = G.fires.some((f) => f.fuel > 0 && Math.hypot(p.x - f.x, p.y - f.y) < 120);
  if (!nearFire) { spawnPickupPopup(G, p.x, p.y, "Need a lit fire to cook", "#ff9d8a"); return false; }
  G.inv.rawMeat--;
  G.inv.cookedMeat++;
  G.stats.mealsCooked++;
  spawnPickupPopup(G, p.x, p.y, "Meat cooked!", "#ffd9a8");
  playPickup();
  return true;
}

export function updateStructures(G, dt) {
  const raining = G.weather === "rain" || G.weather === "storm";
  for (const f of G.fires) {
    if (f.fuel <= 0) continue;
    let drain = dt;
    if (raining) {
      const shelteredFire = G.shelters.some((s) => Math.abs(f.x - s.x) < 90 && Math.abs(f.y - s.y) < 80);
      if (!shelteredFire) drain = dt * (G.weather === "storm" ? 2.6 : 1.7);
    }
    f.fuel = Math.max(0, f.fuel - drain);
    if (Math.random() < dt * 14) {
      spawnParticles(G, f.x + (Math.random() - 0.5) * 20, f.y - 12, 1, { color: "#ffb347", speed: 12, vy: -52, life: 0.85, size: 3 });
    }
    if (Math.random() < dt * 4) {
      spawnParticles(G, f.x + (Math.random() - 0.5) * 14, f.y - 22, 1, { color: "rgba(130,130,140,0.5)", speed: 8, vy: -34, life: 1.5, size: 7, kind: "smoke" });
    }
  }
  for (const c of G.collectors) {
    if (raining) c.water = Math.min(3, c.water + dt * (G.weather === "storm" ? 0.16 : 0.1));
  }
  if (G.signalFire && G.signalFire.lit) {
    G.signalFire.fuel = Math.max(0, G.signalFire.fuel - dt);
    if (Math.random() < dt * 22) {
      spawnParticles(G, G.signalFire.x + (Math.random() - 0.5) * 40, G.signalFire.y - 30, 1, { color: "#ffb347", speed: 16, vy: -80, life: 1.1, size: 4 });
    }
    if (G.signalFire.fuel <= 0) G.signalFire.lit = false;
  }
  G.walls = G.walls.filter((w) => w.hp > -40);
}

export function drawFire(G, ctx, f, big) {
  ctx.save();
  ctx.fillStyle = "rgba(15,25,14,0.3)";
  ctx.beginPath(); ctx.ellipse(f.x + 3, f.y + 7, big ? 52 : 34, big ? 14 : 9, 0, 0, Math.PI * 2); ctx.fill();
  const crop = Art.structureCrops ? (big ? Art.structureCrops.signal : Art.structureCrops.campfire) : null;
  if (crop) {
    // The painted flame breathes: a whisper of scale flicker while
    // lit, on top of the ember particles and light-radius pulse.
    const breathe = f.fuel > 0 ? 1 + Math.sin(G.time * 11 + (f.seed || 0)) * 0.03 : 1;
    drawCropAtFeet(ctx, crop, f.x, f.y + 12, (big ? 150 : 92) * breathe);
    if (f.fuel <= 0 && !big) {
      ctx.fillStyle = "rgba(40,40,50,0.45)";
      ctx.beginPath(); ctx.ellipse(f.x, f.y - 22, 30, 20, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }
  const R = big ? 1.7 : 1;
  ctx.translate(f.x, f.y);
  ctx.scale(R, R);
  // Stone ring.
  ctx.fillStyle = "#8d9299";
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 26, Math.sin(a) * 12 + 2, 8, 6, a, 0, Math.PI * 2);
    ctx.fill();
  }
  // Logs.
  ctx.strokeStyle = "#5a3a1e";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-20, 4); ctx.lineTo(14, -6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(20, 4); ctx.lineTo(-12, -6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4, 6); ctx.lineTo(2, -10); ctx.stroke();
  if (f.fuel > 0) {
    const flick = Math.sin(G.time * 11 + (f.seed || 0)) * 3 + Math.sin(G.time * 23) * 1.6;
    const flame = (w, h, col, off) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-w, -2);
      ctx.quadraticCurveTo(-w * 0.4 + off, -h * 0.6, off, -h);
      ctx.quadraticCurveTo(w * 0.5 + off, -h * 0.55, w, -2);
      ctx.quadraticCurveTo(0, 4, -w, -2);
      ctx.fill();
    };
    flame(20, 46 + flick, "#ff7a26", flick * 0.4);
    flame(13, 34 + flick * 0.7, "#ffa63d", flick * 0.3);
    flame(7, 22 + flick * 0.5, "#ffe98a", flick * 0.2);
    ctx.fillStyle = "rgba(255,180,80,0.16)";
    ctx.beginPath(); ctx.arc(0, -12, 52, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = "#3a3a40";
    ctx.beginPath(); ctx.ellipse(0, -2, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(150,150,160,0.5)";
    ctx.beginPath(); ctx.arc(2, -14 - Math.sin(G.time * 2) * 2, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawShelter(G, ctx, s) {
  ctx.save();
  ctx.fillStyle = "rgba(15,25,14,0.3)";
  ctx.beginPath(); ctx.ellipse(s.x + 4, s.y + 10, 74, 15, 0, 0, Math.PI * 2); ctx.fill();
  if (Art.structureCrops && Art.structureCrops.shelter) {
    drawCropAtFeet(ctx, Art.structureCrops.shelter, s.x, s.y + 14, 150);
    ctx.restore();
    return;
  }
  ctx.translate(s.x, s.y);
  // Back shade.
  ctx.fillStyle = "rgba(70,48,22,0.85)";
  ctx.fillRect(-58, -72, 116, 78);
  // Poles.
  ctx.fillStyle = "#6e4a26";
  ctx.fillRect(-62, -88, 8, 96);
  ctx.fillRect(54, -88, 8, 96);
  ctx.fillRect(-4, -96, 8, 104);
  // Thatch roof layers.
  const rows = [["#c9a44e", -98], ["#b8923e", -82], ["#a87f33", -66]];
  for (const [col, y] of rows) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-78, y + 20);
    ctx.lineTo(0, y - 8);
    ctx.lineTo(78, y + 20);
    ctx.lineTo(70, y + 26);
    ctx.lineTo(-70, y + 26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(90,64,20,0.6)";
    ctx.lineWidth = 1.6;
    for (let i = -6; i <= 6; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 11, y + 6);
      ctx.lineTo(i * 12, y + 24);
      ctx.stroke();
    }
  }
  // Bedroll inside.
  ctx.fillStyle = "#7a9a5b";
  ctx.beginPath(); ctx.ellipse(-22, 2, 24, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#5d7a44";
  ctx.beginPath(); ctx.ellipse(-40, 1, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawPalisade(G, ctx, w) {
  ctx.save();
  ctx.fillStyle = "rgba(15,25,14,0.3)";
  ctx.beginPath(); ctx.ellipse(w.x + 3, w.y + 9, w.w / 2, 9, 0, 0, Math.PI * 2); ctx.fill();
  if (Art.structureCrops && Art.structureCrops.palisade) {
    if (w.w > w.h) {
      drawCropAtFeet(ctx, Art.structureCrops.palisade, w.x, w.y + 12, 96);
    } else {
      // North-south wall: turn the painted segment end-on, the same
      // quarter-turn the code-drawn stakes use below.
      ctx.save();
      ctx.translate(w.x, w.y + 12);
      ctx.rotate(Math.PI / 2);
      drawCropAtFeet(ctx, Art.structureCrops.palisade, 0, 48, 96);
      ctx.restore();
    }
    drawWallHpNumeral(G, ctx, w); // damaged walls show their strength
    ctx.restore();
    return;
  }
  ctx.translate(w.x, w.y);
  const horizontal = w.w > w.h;
  if (!horizontal) ctx.rotate(Math.PI / 2);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const x = -40 + i * 16;
    const dmg = w.hp < w.maxHp * 0.4 && i % 2 === 0 ? 7 : 0;
    ctx.fillStyle = i % 2 ? "#7c5326" : "#8a6132";
    ctx.fillRect(x - 6, -52 + dmg, 12, 58 - dmg);
    ctx.beginPath();
    ctx.moveTo(x - 6, -52 + dmg);
    ctx.lineTo(x, -66 + dmg);
    ctx.lineTo(x + 6, -52 + dmg);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,240,200,0.18)";
    ctx.fillRect(x - 6, -52 + dmg, 3, 58 - dmg);
  }
  ctx.fillStyle = "#5a3a1e";
  ctx.fillRect(-46, -34, 92, 6);
  ctx.fillRect(-46, -14, 92, 6);
  ctx.restore();
  drawWallHpNumeral(G, ctx, w);
}

export function drawWallHpNumeral(G, ctx, w) {
  if (w.hp >= w.maxHp) return;
  const invZoom = 1 / G.zoom;
  ctx.save();
  ctx.translate(w.x, w.y - 84);
  ctx.scale(invZoom, invZoom);
  ctx.font = "bold 17px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "center";
  const label = "WALL " + Math.max(0, Math.round(w.hp)) + "/" + w.maxHp;
  const tw = ctx.measureText(label).width + 18;
  ctx.fillStyle = "rgba(43,28,10,0.88)";
  ctx.beginPath(); ctx.roundRect(-tw / 2, -19, tw, 24, 7); ctx.fill();
  ctx.fillStyle = w.hp > w.maxHp * 0.4 ? "#ffd76a" : "#ff8a7a";
  ctx.fillText(label, 0, -2);
  ctx.restore();
}

export function drawCollector(G, ctx, c) {
  ctx.save();
  ctx.fillStyle = "rgba(15,25,14,0.3)";
  ctx.beginPath(); ctx.ellipse(c.x + 3, c.y + 8, 26, 8, 0, 0, Math.PI * 2); ctx.fill();
  if (Art.structureCrops && Art.structureCrops.collector) {
    drawCropAtFeet(ctx, Art.structureCrops.collector, c.x, c.y + 10, 84);
    ctx.restore();
    return;
  }
  ctx.translate(c.x, c.y);
  // Barrel.
  ctx.fillStyle = "#7c5326";
  ctx.beginPath();
  ctx.moveTo(-18, -30); ctx.lineTo(18, -30); ctx.lineTo(15, 4); ctx.lineTo(-15, 4); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#5a3a1e";
  ctx.fillRect(-19, -22, 38, 4);
  ctx.fillRect(-18, -8, 36, 4);
  // Water level.
  if (c.water > 0.1) {
    ctx.fillStyle = "#5fc4e8";
    ctx.beginPath(); ctx.ellipse(0, -29, 16, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Leaf funnel on poles.
  ctx.strokeStyle = "#6e4a26";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-20, -30); ctx.lineTo(-24, -58); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(20, -30); ctx.lineTo(24, -58); ctx.stroke();
  ctx.fillStyle = "#3f9142";
  ctx.beginPath();
  ctx.moveTo(-32, -60);
  ctx.quadraticCurveTo(0, -44, 32, -60);
  ctx.quadraticCurveTo(0, -70, -32, -60);
  ctx.fill();
  ctx.strokeStyle = "#2e7030";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-30, -60); ctx.quadraticCurveTo(0, -52, 30, -60); ctx.stroke();
  ctx.restore();
}

export function drawSignalFire(G, ctx) {
  const s = G.signalFire;
  if (!s) return;
  ctx.save();
  ctx.fillStyle = "rgba(15,25,14,0.32)";
  ctx.beginPath(); ctx.ellipse(s.x + 4, s.y + 9, 60, 14, 0, 0, Math.PI * 2); ctx.fill();
  if (Art.structureCrops && Art.structureCrops.signal) {
    drawCropAtFeet(ctx, Art.structureCrops.signal, s.x, s.y + 14, 170);
    if (s.lit) {
      // The painted pyre is unlit; the living flame is drawn over it.
      const flick = Math.sin(G.time * 9) * 5;
      ctx.save();
      ctx.translate(s.x, s.y - 56);
      const flame = (w, h, col, off) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(-w, 0);
        ctx.quadraticCurveTo(-w * 0.4 + off, -h * 0.6, off, -h);
        ctx.quadraticCurveTo(w * 0.5 + off, -h * 0.55, w, 0);
        ctx.quadraticCurveTo(0, 10, -w, 0);
        ctx.fill();
      };
      flame(36, 120 + flick, "#ff7a26", flick * 0.4);
      flame(24, 90 + flick, "#ffa63d", flick * 0.3);
      flame(13, 58 + flick * 0.6, "#ffe98a", flick * 0.2);
      ctx.fillStyle = "rgba(255,180,80,0.15)";
      ctx.beginPath(); ctx.arc(0, -34, 102, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = "rgba(40,40,55,0.4)";
      ctx.beginPath(); ctx.ellipse(s.x, s.y - 40, 44, 30, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }
  ctx.translate(s.x, s.y);
  // Stacked pyre logs.
  ctx.strokeStyle = "#5a3a1e";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const y = -6 - i * 13;
    const spread = 46 - i * 6;
    ctx.beginPath(); ctx.moveTo(-spread, y); ctx.lineTo(spread, y - 6); ctx.stroke();
    ctx.strokeStyle = i % 2 ? "#6e4a26" : "#5a3a1e";
  }
  ctx.strokeStyle = "#8a6a42";
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-30, -60); ctx.lineTo(0, -92); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(30, -60); ctx.lineTo(0, -92); ctx.stroke();
  if (s.lit) {
    const flick = Math.sin(G.time * 9) * 5;
    const flame = (w, h, col, off) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-w, -16);
      ctx.quadraticCurveTo(-w * 0.4 + off, -h * 0.6, off, -h);
      ctx.quadraticCurveTo(w * 0.5 + off, -h * 0.55, w, -16);
      ctx.quadraticCurveTo(0, -6, -w, -16);
      ctx.fill();
    };
    flame(34, 110 + flick, "#ff7a26", flick * 0.4);
    flame(22, 82 + flick, "#ffa63d", flick * 0.3);
    flame(12, 52 + flick * 0.6, "#ffe98a", flick * 0.2);
    ctx.fillStyle = "rgba(255,180,80,0.14)";
    ctx.beginPath(); ctx.arc(0, -40, 95, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawPlacementGhost(G, ctx) {
  if (!G.placing) return;
  const pt = placementPoint(G);
  const verdict = validatePlacement(G, G.placing, pt);
  ctx.save();
  ctx.globalAlpha = verdict.ok ? 0.62 : 0.4;
  const fake = { x: pt.x, y: pt.y, fuel: 100, seed: 1 };
  if (G.placing === "campfire") drawFire(G, ctx, fake, false);
  else if (G.placing === "shelter") drawShelter(G, ctx, fake);
  else if (G.placing === "palisade") {
    const horizontal = Math.abs(G.player.aimX) >= Math.abs(G.player.aimY);
    drawPalisade(G, ctx, { x: pt.x, y: pt.y, w: horizontal ? 88 : 26, h: horizontal ? 26 : 88, hp: 60, maxHp: 60 });
  } else if (G.placing === "collector") drawCollector(G, ctx, { x: pt.x, y: pt.y, water: 0 });
  else if (G.placing === "signal") {
    const keep = G.signalFire;
    G.signalFire = { x: pt.x, y: pt.y, lit: false, fuel: 0 };
    drawSignalFire(G, ctx);
    G.signalFire = keep;
  }
  ctx.globalAlpha = 1;
  if (!verdict.ok) {
    // Red wash + cross: this spot will refuse the build.
    ctx.fillStyle = "rgba(220,50,35,0.30)";
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y + 4, 48, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ff5147";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pt.x - 16, pt.y - 22); ctx.lineTo(pt.x + 16, pt.y + 10);
    ctx.moveTo(pt.x + 16, pt.y - 22); ctx.lineTo(pt.x - 16, pt.y + 10);
    ctx.stroke();
  }
  ctx.strokeStyle = verdict.ok ? "#7dff8a" : "#ff5147";
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 6]);
  ctx.beginPath(); ctx.ellipse(pt.x, pt.y + 6, 44, 15, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}
