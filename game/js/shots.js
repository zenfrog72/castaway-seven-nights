// shots.js — deterministic screenshot staging: real state, real rules,
// frozen at four decision instants. ?shot=1..4 with a fixed seed.
import { CAMP } from "./world.js";
import { spawnWoodChips, spawnHitSparks, spawnPickupPopup, spawnDamageNumber, spawnParticles } from "./fx.js";
import { showBanner } from "./hud.js";

function clearArea(G, cx, cy, radius) {
  const near = (x, y) => Math.hypot(x - cx, y - cy) < radius;
  G.trees = G.trees.filter((t) => !near(t.x, t.y));
  G.rocks = G.rocks.filter((r) => !near(r.x, r.y));
  G.bushes = G.bushes.filter((b) => !near(b.x, b.y));
}

function setCamera(G, focusX, focusY, zoom) {
  G.zoom = zoom;
  const viewW = 1280 / zoom;
  const viewH = 720 / zoom;
  G.cam.x = Math.max(0, Math.min(2400 - viewW, focusX - viewW / 2));
  G.cam.y = Math.max(0, Math.min(1600 - viewH, focusY - viewH / 2));
}

function setSurvivor(G, x, y, stats) {
  const p = G.player;
  p.x = x;
  p.y = y;
  p.hp = stats.hp;
  p.hunger = stats.hunger;
  p.thirst = stats.thirst;
  p.stamina = stats.stamina;
  p.hasAxe = true;
  p.hasSpear = stats.spear;
  p.torchT = stats.torch ? 120 : 0;
  p.face = stats.face;
  p.aimX = stats.face;
  p.aimY = 0;
  p.warm = true;
  p.waving = !!stats.waving;
}

function setInventory(G, inv) {
  G.inv = { wood: inv.wood, stone: inv.stone, fiber: inv.fiber, berries: inv.berries, rawMeat: inv.rawMeat, cookedMeat: inv.cookedMeat };
}

function addWolfAt(G, x, y, face, state, hp) {
  G.wolves.push({
    x, y, vx: state === "lunge" ? -face * 320 : 0, vy: 0, face,
    hp: hp || 42, maxHp: 42, state, orbitA: 0, lungeT: 0.3, biteCd: 0,
    growlT: 9, runPh: 3.1, hurtT: state === "hurt" ? 0.3 : 0, kbX: 0, kbY: 0, dead: false, flee: false,
  });
}

function addTree(G, x, y, kind, hp) {
  G.trees.push({ x, y, kind, hp: hp || 6, maxHp: 6, seed: x % 97, sway: (x % 7) * 0.4, felled: false, respawnT: 0 });
}

function addRabbitAt(G, x, y, state) {
  G.rabbits.push({ x, y, vx: 0, vy: 0, face: 1, hp: 10, state: state || "nibble", hopT: 2, runPh: 1.2, dead: false, respawnT: 0 });
}

export function stageShot(G, shot) {
  G.shotMode = shot;
  G.started = true;
  G.over = false;
  G.won = false;
  G.time = 42.5;
  G.wolves = [];
  G.boars = [];
  G.rabbits = [];
  G.boat = null;
  G.progressCard = false;
  G.placing = null;
  G.mouse.active = false;
  G.prompt = "";
  G.toast = "";
  G.toastT = 0;
  G.banner = null;
  G.bannerT = 0;
  G.stats = { wolvesDriven: 0, boarsRepelled: 0, mealsCooked: 0 };
  if (shot === 1) stageSpearAtDusk(G);
  else if (shot === 2) stageBuildMenu(G);
  else if (shot === 3) stageStormDefense(G);
  else stageRescueDawn(G);
  for (const f of G.fires) {
    spawnParticles(G, f.x, f.y - 14, 10, { color: "#ffb347", speed: 18, vy: -56, life: 1.1, size: 3.2 });
    spawnParticles(G, f.x, f.y - 28, 5, { color: "rgba(130,130,140,0.5)", speed: 8, vy: -32, life: 1.6, size: 7, kind: "smoke" });
  }
  if (G.signalFire && G.signalFire.lit) {
    for (let i = 0; i < 20; i++) {
      spawnParticles(G, G.signalFire.x + (i % 5 - 2) * 10, G.signalFire.y - 60 - i * 8, 1, { color: "rgba(150,150,160,0.75)", speed: 6, vy: -44, life: 2.0, size: 12 + i * 0.9, kind: "smoke" });
      const puff = G.particles[G.particles.length - 1];
      if (puff) puff.life = puff.maxLife * (0.12 + (i % 5) * 0.14);
    }
    spawnParticles(G, G.signalFire.x, G.signalFire.y - 30, 12, { color: "#ffb347", speed: 20, vy: -70, life: 1.2, size: 3.6 });
  }
  for (const p of G.particles) if (p.kind !== "smoke") p.life = p.maxLife * 0.35;
  for (const p of G.popups) p.life = p.maxLife * 0.18;
  for (const d of G.dmgNums) d.life = d.maxLife * 0.18;
}

// Shot 1 — COVER: dusk at Ember Cove, spear thrust connecting with a
// lunging wolf beside the campfire; pack circling; base behind.
function stageSpearAtDusk(G) {
  G.day = 3;
  G.hour = 18.9;
  G.weather = "clear";
  clearArea(G, CAMP.x, CAMP.y, 400);
  G.fires = [{ x: CAMP.x - 150, y: CAMP.y + 30, fuel: 240, seed: 3 }];
  G.shelters = [{ x: CAMP.x + 120, y: CAMP.y + 10 }];
  G.walls = [{ x: CAMP.x - 40, y: CAMP.y + 85, w: 88, h: 26, hp: 50, maxHp: 50 }];
  G.collectors = [{ x: CAMP.x + 200, y: CAMP.y + 70, water: 1 }];
  addTree(G, CAMP.x - 280, CAMP.y - 120, "tree");
  addTree(G, CAMP.x + 290, CAMP.y - 140, "palm");
  addTree(G, CAMP.x + 260, CAMP.y + 140, "tree");
  G.bushes.push({ x: CAMP.x - 230, y: CAMP.y + 110, berries: 3, regrowT: 0, seed: 5 });
  G.rocks.push({ x: CAMP.x + 300, y: CAMP.y + 30, hp: 5, maxHp: 5, seed: 4, mined: false, respawnT: 0 });
  setSurvivor(G, CAMP.x - 60, CAMP.y + 40, { hp: 72, hunger: 58, thirst: 64, stamina: 81, spear: true, face: 1 });
  setInventory(G, { wood: 9, stone: 5, fiber: 7, berries: 3, rawMeat: 2, cookedMeat: 1 });
  G.player.swingT = 0.2;
  G.player.swingKind = "spear";
  addWolfAt(G, CAMP.x + 55, CAMP.y + 30, -1, "hurt", 23);
  addWolfAt(G, CAMP.x - 250, CAMP.y + 90, 1, "lunge");
  addWolfAt(G, CAMP.x + 340, CAMP.y + 0, -1, "circle");
  spawnHitSparks(G, CAMP.x + 32, CAMP.y + 2);
  spawnDamageNumber(G, CAMP.x + 58, CAMP.y - 6, 19);
  spawnPickupPopup(G, CAMP.x - 120, CAMP.y - 10, "Spear hit!", "#ffe9a8");
  G.stats.wolvesDriven = 2;
  setCamera(G, CAMP.x + 15, CAMP.y - 25, 2.3);
  showBanner(G, "NIGHT 3 — THE PACK IS HUNTING", "Ember Cove · 2/3 wolves driven off · stay in the firelight", 99);
  G.bannerT = 99;
}

// Shot 2 — SYSTEM PROOF: build menu open, palisade ghost placed,
// survivor mid-chop: gather → craft → build in one frame.
function stageBuildMenu(G) {
  G.day = 2;
  G.hour = 10.3;
  G.weather = "clear";
  const bx = 720, by = 400;
  clearArea(G, bx, by, 400);
  G.fires = [{ x: bx - 40, y: by + 70, fuel: 160, seed: 5 }];
  G.shelters = [{ x: bx + 230, y: by - 70 }];
  G.walls = [];
  G.collectors = [];
  addTree(G, bx - 170, by + 36, "tree", 3);
  addTree(G, bx - 320, by - 150, "tree");
  addTree(G, bx + 330, by - 160, "tree");
  addTree(G, bx - 280, by + 140, "palm");
  addTree(G, bx + 80, by - 220, "tree");
  G.bushes.push({ x: bx - 160, y: by + 140, berries: 3, regrowT: 0, seed: 6 });
  G.rocks.push({ x: bx + 300, y: by + 120, hp: 5, maxHp: 5, seed: 8, mined: false, respawnT: 0 });
  setSurvivor(G, bx - 105, by + 85, { hp: 96, hunger: 78, thirst: 82, stamina: 94, spear: false, face: -1 });
  setInventory(G, { wood: 11, stone: 4, fiber: 5, berries: 2, rawMeat: 0, cookedMeat: 0 });
  G.player.swingT = 0.16;
  G.player.swingKind = "chop";
  spawnWoodChips(G, bx - 170, by - 6, -1);
  spawnWoodChips(G, bx - 162, by + 8, -1);
  spawnPickupPopup(G, bx - 150, by - 80, "+2 Wood", "#ffd9a8");
  addRabbitAt(G, bx + 30, by + 10, "alert");
  addRabbitAt(G, bx + 250, by + 70, "nibble");
  if (G.birds.length > 1) {
    G.birds[0].x = bx - 120; G.birds[0].y = by - 140; G.birds[0].ph = 2.2;
    G.birds[1].x = bx + 180; G.birds[1].y = by - 160; G.birds[1].ph = 4.1;
  }
  setCamera(G, bx + 10, by + 30, 1.55);
  G.placing = "palisade";
  G.mouse.active = true;
  const ghostX = bx + 120, ghostY = by + 130;
  G.mouse.x = (ghostX - G.cam.x) * G.zoom;
  G.mouse.y = (ghostY - G.cam.y) * G.zoom;
  G.player.aimX = 1;
  G.player.aimY = 0.4;
  G.prompt = "Click / E: place · Esc: cancel";
  showBanner(G, "PINEWOOD EDGE — DAY 2", "Gather → craft → build before dark", 99);
  G.bannerT = 99;
}

// Shot 3 — BASE DEFENSE: storm night, boar smashing the palisade,
// torch + spear counter, wolf eyes at the firelight edge.
function stageStormDefense(G) {
  G.day = 4;
  G.hour = 22.6;
  G.weather = "storm";
  G.lightningFlash = 0.35;
  clearArea(G, CAMP.x, CAMP.y, 400);
  G.fires = [{ x: CAMP.x + 40, y: CAMP.y - 20, fuel: 90, seed: 7 }];
  G.shelters = [{ x: CAMP.x + 90, y: CAMP.y - 130 }];
  G.walls = [
    { x: CAMP.x - 150, y: CAMP.y + 56, w: 88, h: 26, hp: 34, maxHp: 50 },
    { x: CAMP.x - 62, y: CAMP.y + 56, w: 88, h: 26, hp: 50, maxHp: 50 },
  ];
  G.collectors = [{ x: CAMP.x + 30, y: CAMP.y + 85, water: 3 }];
  addTree(G, CAMP.x - 300, CAMP.y - 140, "tree");
  addTree(G, CAMP.x + 290, CAMP.y - 170, "palm");
  addTree(G, CAMP.x + 270, CAMP.y + 140, "tree");
  G.bushes.push({ x: CAMP.x - 250, y: CAMP.y + 120, berries: 2, regrowT: 0, seed: 5 });
  setSurvivor(G, CAMP.x - 40, CAMP.y + 30, { hp: 63, hunger: 47, thirst: 58, stamina: 69, spear: true, torch: true, face: -1 });
  setInventory(G, { wood: 14, stone: 6, fiber: 8, berries: 2, rawMeat: 2, cookedMeat: 2 });
  G.player.swingT = 0.2;
  G.player.swingKind = "spear";
  G.boars.push({
    x: CAMP.x - 226, y: CAMP.y + 62, vx: 430, vy: 0, face: 1,
    hp: 52, maxHp: 70, state: "charge", wanderT: 0, telegraphT: 0,
    chargeT: 0.35, chargeDx: 1, chargeDy: 0.04, restT: 0, runPh: 4.2,
    hurtT: 0, kbX: 0, kbY: 0, dead: false, snortT: 0,
  });
  addWolfAt(G, CAMP.x - 230, CAMP.y + 10, 1, "circle");
  addWolfAt(G, CAMP.x + 185, CAMP.y - 30, -1, "circle");
  spawnParticles(G, CAMP.x - 196, CAMP.y + 34, 12, { color: "#b07a3f", speed: 190, gravity: 420, kind: "chip", size: 5 });
  spawnHitSparks(G, CAMP.x - 190, CAMP.y + 40);
  spawnDamageNumber(G, CAMP.x - 228, CAMP.y + 6, 16, "#ffb38a");
  spawnPickupPopup(G, CAMP.x - 120, CAMP.y - 20, "Palisade holds!", "#ffd76a");
  G.stats.boarsRepelled = 3;
  G.stats.wolvesDriven = 5;
  setCamera(G, CAMP.x - 30, CAMP.y - 40, 2.5);
  showBanner(G, "STORM — FIRE BURNS FASTER", "Night 4 · Ember Cove — hold the palisade!", 99);
  G.bannerT = 99;
}

// Shot 4 — RESULTS: dawn of Day 8, signal fire roaring, boat arriving,
// survivor waving, progress card with the full run tallied.
function stageRescueDawn(G) {
  G.day = 8;
  G.hour = 6.5;
  G.weather = "clear";
  G.won = true;
  const sx = 1180, sy = 1290;
  clearArea(G, sx, sy, 380);
  G.fires = [{ x: sx + 40, y: sy + 120, fuel: 180, seed: 4 }];
  G.shelters = [{ x: sx - 120, y: sy - 200 }];
  G.walls = [
    { x: sx - 20, y: sy + 50, w: 88, h: 26, hp: 50, maxHp: 50 },
    { x: sx + 68, y: sy + 50, w: 88, h: 26, hp: 42, maxHp: 50 },
  ];
  G.collectors = [{ x: sx - 90, y: sy + 110, water: 2 }];
  G.signalFire = { x: sx + 150, y: sy - 60, lit: true, fuel: 300 };
  addTree(G, sx - 340, sy - 190, "palm");
  addTree(G, sx + 310, sy - 170, "palm");
  addTree(G, sx - 60, sy - 240, "tree");
  G.bushes.push({ x: sx + 260, y: sy + 30, berries: 3, regrowT: 0, seed: 9 });
  setSurvivor(G, sx + 10, sy + 80, { hp: 84, hunger: 66, thirst: 71, stamina: 88, spear: true, face: 1, waving: true });
  setInventory(G, { wood: 6, stone: 3, fiber: 4, berries: 2, rawMeat: 0, cookedMeat: 1 });
  G.boat = { x: sx + 220, y: 1478 };
  addRabbitAt(G, sx - 150, sy + 120, "nibble");
  if (G.birds.length > 1) {
    G.birds[0].x = sx - 200; G.birds[0].y = sy - 160; G.birds[0].ph = 1.4;
    G.birds[1].x = sx + 240; G.birds[1].y = sy - 200; G.birds[1].ph = 3.3;
  }
  G.stats = { wolvesDriven: 9, boarsRepelled: 4, mealsCooked: 12 };
  G.progressCard = true;
  setCamera(G, sx + 40, sy + 10, 1.45);
}
