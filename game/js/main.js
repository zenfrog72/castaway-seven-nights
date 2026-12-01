// main.js — boot, game loop, input, time/weather, lighting, render order.
import { loadAllArt, Art } from "./art.js";
import { generateIsland, updateWorld, drawGround, drawGroundDecor, drawTree, drawRock, drawBush, drawSkyLife, drawFireflies, isNightHour, darknessLevel, zoneNameAt, CAMP, POND, WORLD_W, WORLD_H } from "./world.js";
import { createPlayer, updatePlayerMovement, updatePlayerStats, eatBestFood, drinkWater, drawPlayer } from "./player.js";
import { spawnWolfPack, spawnBoar, spawnRabbits, updateWolves, updateBoars, updateRabbits, damageCreature, drawWolf, drawBoar, drawRabbit } from "./creatures.js";
import { craftRecipe, placeStructure, cookMeatAtFire, demolishNearest, validatePlacement, updateStructures, drawFire, drawShelter, drawPalisade, drawCollector, drawSignalFire, drawPlacementGhost, RECIPES } from "./crafting.js";
import { drawHud, showToast, showBanner, drawProgressCard, drawPausedOverlay, hotbarSlotRect, craftButtonRect, VIEW_W, VIEW_H } from "./hud.js";
import { updateFx, drawFx, spawnWoodChips, spawnStoneSparks, spawnPickupPopup, addScreenShake } from "./fx.js";
import { ensureAudio, toggleMute, isMuted, playChop, playMine, playPickup, playNightSting, playDawnChime, playThunder, playWinJingle, playLoseTone, playFireWhoosh } from "./audio.js";
import { stageShot } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const DAY_SECONDS = 240; // one full day-night cycle
const lightCanvas = document.createElement("canvas");
lightCanvas.width = VIEW_W;
lightCanvas.height = VIEW_H;

export function createGameState(seed) {
  const G = {
    seed: seed || 7,
    time: 0,
    day: 1,
    hour: 8.2,
    weather: "clear",
    weatherT: 0,
    lightningT: 0,
    lightningFlash: 0,
    player: createPlayer(CAMP.x, CAMP.y + 30),
    inv: { wood: 0, stone: 0, fiber: 0, berries: 0, rawMeat: 0, cookedMeat: 0 },
    trees: [], rocks: [], bushes: [], grassTufts: [], decor: [], clouds: [], birds: [], fireflies: [],
    fires: [], shelters: [], walls: [], collectors: [], signalFire: null,
    wolves: [], boars: [], rabbits: [],
    particles: [], popups: [], dmgNums: [],
    shake: 0, hurtVignette: 0,
    zoom: 1.25,
    banner: null, bannerT: 0,
    stats: { wolvesDriven: 0, boarsRepelled: 0, mealsCooked: 0 },
    boat: null,
    progressCard: false,
    cam: { x: CAMP.x - VIEW_W / 2, y: CAMP.y - VIEW_H / 2 },
    keys: {},
    paused: false,
    mouse: { x: VIEW_W / 2, y: VIEW_H / 2, active: false, down: false, lastMoveT: -99 },
    placing: null,
    prompt: "",
    toast: "", toastT: 0,
    started: false, over: false, won: false, endReason: "",
    kills: { wolves: 0, boars: 0, rabbits: 0 },
    muted: false,
    shotMode: 0,
    packSpawnedForNight: 0,
    boarSpawnedForDay: 0,
    terrainCanvas: null,
  };
  generateIsland(G, G.seed);
  spawnRabbits(G);
  return G;
}

const G = createGameState(7);

function rollWeatherForDay(G) {
  const r = Math.random();
  if (G.day === 1) G.weather = "clear";
  else if (r < 0.52) G.weather = "clear";
  else if (r < 0.82) G.weather = "rain";
  else G.weather = "storm";
}

export function updateClockAndWeather(G, dt) {
  const prevHour = G.hour;
  G.hour += dt * (24 / DAY_SECONDS);
  if (G.hour >= 24) G.hour -= 24;
  // Dawn crossing: new day.
  if (prevHour < 6 && G.hour >= 6) {
    G.day++;
    rollWeatherForDay(G);
    playDawnChime();
    if (G.day === 8 && G.signalFire && G.signalFire.lit) {
      G.won = true;
      G.over = true;
      G.endReason = "The rescue boat saw your signal fire!";
      G.boat = { x: 1200, y: 1540 };
      G.progressCard = true;
      playWinJingle();
    } else if (G.day === 8) {
      showToast(G, "Day 8 — no signal yet! Build & light the Signal Fire!", 5);
    } else if (G.day > 8 && G.signalFire && G.signalFire.lit) {
      G.won = true;
      G.over = true;
      G.endReason = "The rescue boat saw your signal fire!";
      G.boat = { x: 1200, y: 1540 };
      G.progressCard = true;
      playWinJingle();
    } else {
      showBanner(G, "DAY " + G.day + " — " + zoneNameAt(G.player.x, G.player.y).toUpperCase(),
        G.weather === "storm" ? "STORM — fire burns faster, stay sheltered" : G.weather === "rain" ? "Rain today — collectors fill, fires sputter" : "Clear skies — gather and build", 4.5);
      showToast(G, "Dawn of Day " + G.day + " — " + (G.weather === "storm" ? "a storm is coming!" : G.weather === "rain" ? "rain today" : "clear skies"), 3.6);
    }
    G.packSpawnedForNight = 0;
  }
  // Nightfall: wolves come.
  if (prevHour < 19 && G.hour >= 19 && G.packSpawnedForNight !== G.day) {
    G.packSpawnedForNight = G.day;
    spawnWolfPack(G);
    playNightSting();
    showBanner(G, "NIGHT " + G.day + " — THE PACK IS HUNTING", "Wolves fear firelight. Stay in the ring!", 5);
    showToast(G, "Night falls — wolves are coming. Stay in the firelight!", 4.2);
  }
  // Boar prowls by day.
  if (!isNightHour(G.hour) && G.boars.length === 0 && G.boarSpawnedForDay !== G.day && G.hour > 9.5) {
    G.boarSpawnedForDay = G.day;
    spawnBoar(G);
  }
  // Storm lightning.
  if (G.weather === "storm") {
    G.lightningT -= dt;
    if (G.lightningT <= 0) {
      G.lightningT = 2.5 + Math.random() * 4.5;
      G.lightningFlash = 1;
      playThunder();
    }
  }
  G.lightningFlash = Math.max(0, G.lightningFlash - dt * 5);
  G.toastT = Math.max(0, G.toastT - dt);
  G.bannerT = Math.max(0, G.bannerT - dt);
  if (G.boat && G.boat.y > 1460) G.boat.y -= dt * 9;
}

function nearestInteractable(G) {
  const p = G.player;
  let best = null;
  // Weighted distance: the unlit Signal Fire counts at 0.3x so lighting
  // it outranks feeding a lit campfire when both are in range — the
  // win-critical action must never lose to fire-tending.
  const consider = (kind, obj, x, y, label, range, weight) => {
    const d = Math.hypot(p.x - x, p.y - y);
    const wd = d * (weight || 1);
    if (d <= range && (!best || wd < best.d)) best = { kind, obj, x, y, label, d: wd };
  };
  for (const t of G.trees) if (!t.felled) consider("tree", t, t.x, t.y, p.hasAxe ? "E: Chop tree" : "E: Chop (slow — craft an axe)", 96);
  for (const r of G.rocks) if (!r.mined) consider("rock", r, r.x, r.y, "E: Mine stone", 92);
  for (const b of G.bushes) if (b.berries > 0) consider("bush", b, b.x, b.y, "E: Pick berries", 84);
  for (const g of G.grassTufts) if (g.hasFiber) consider("grass", g, g.x, g.y, "E: Gather fiber", 76);
  for (const f of G.fires) {
    if (f.fuel > 0) consider("fire", f, f.x, f.y, G.inv.rawMeat > 0 ? "E: Add wood · C: Cook meat" : "E: Add wood to fire", 104);
    else consider("fireOut", f, f.x, f.y, G.inv.wood > 0 ? "E: Relight fire (1 Wood)" : "Fire out — need Wood", 104);
  }
  for (const c of G.collectors) consider("collector", c, c.x, c.y, c.water >= 1 ? "E: Drink rain water" : "Collector: " + Math.floor(c.water) + "/3 — wait for rain", 92);
  if (G.signalFire && !G.signalFire.lit) consider("signal", G.signalFire, G.signalFire.x, G.signalFire.y, "E: Light the Signal Fire!", 130, 0.3);
  // Pond: distance to the water's edge, so it never hijacks nearby nodes.
  const pondEdge = Math.hypot((p.x - POND.x) / (POND.rx + 30), (p.y - POND.y) / (POND.ry + 30));
  if (pondEdge < 1.35) {
    const edgeDist = Math.max(30, (pondEdge - 1) * 220);
    if (!best || edgeDist < best.d) best = { kind: "pond", obj: null, x: p.x, y: p.y, label: "E: Drink from pond", d: edgeDist };
  }
  return best;
}

export function doInteract(G) {
  const p = G.player;
  if (p.dead || G.over || p.gatherCd > 0) return;
  const it = nearestInteractable(G);
  if (!it) return;
  p.gatherCd = 0.28;
  if (it.kind === "tree") {
    const dmg = p.hasAxe ? 2 : 1;
    it.obj.hp -= dmg;
    p.swingT = 0.34;
    p.swingKind = "chop";
    p.face = it.x >= p.x ? 1 : -1;
    spawnWoodChips(G, it.x, it.y - 40, p.face);
    addScreenShake(G, 1.6);
    playChop();
    if (it.obj.hp <= 0) {
      it.obj.felled = true;
      it.obj.respawnT = 150;
      const gain = 3 + Math.floor(Math.random() * 2);
      G.inv.wood += gain;
      spawnPickupPopup(G, it.x, it.y, "+" + gain + " Wood", "#ffd9a8");
      playPickup();
    } else if (Math.random() < 0.55) {
      G.inv.wood += 1;
      spawnPickupPopup(G, it.x, it.y, "+1 Wood", "#ffd9a8");
    }
  } else if (it.kind === "rock") {
    it.obj.hp -= 1;
    p.swingT = 0.34;
    p.swingKind = "chop";
    p.face = it.x >= p.x ? 1 : -1;
    spawnStoneSparks(G, it.x, it.y - 18);
    playMine();
    if (it.obj.hp <= 0) {
      it.obj.mined = true;
      it.obj.respawnT = 170;
      G.inv.stone += 3;
      spawnPickupPopup(G, it.x, it.y, "+3 Stone", "#e8e4d8");
      playPickup();
    } else if (Math.random() < 0.5) {
      G.inv.stone += 1;
      spawnPickupPopup(G, it.x, it.y, "+1 Stone", "#e8e4d8");
    }
  } else if (it.kind === "bush") {
    it.obj.berries--;
    it.obj.regrowT = 45;
    G.inv.berries += 1;
    p.swingT = 0.3;
    p.swingKind = "chop";
    spawnPickupPopup(G, it.x, it.y, "+1 Berries", "#ffb3c2");
    playPickup();
  } else if (it.kind === "grass") {
    it.obj.hasFiber = false;
    it.obj.regrowT = 55;
    G.inv.fiber += 1;
    spawnPickupPopup(G, it.x, it.y, "+1 Fiber", "#e5d28a");
    playPickup();
  } else if (it.kind === "fire") {
    if (G.inv.wood > 0) {
      G.inv.wood--;
      it.obj.fuel = Math.min(300, it.obj.fuel + 70);
      spawnPickupPopup(G, it.x, it.y, "Fire fed +70s", "#ffd76a");
      playFireWhoosh();
    } else {
      spawnPickupPopup(G, it.x, it.y, "No wood to burn!", "#ff9d8a");
    }
  } else if (it.kind === "fireOut") {
    if (G.inv.wood > 0) {
      G.inv.wood--;
      it.obj.fuel = 80;
      spawnPickupPopup(G, it.x, it.y, "Fire relit!", "#ffd76a");
      playFireWhoosh();
    }
  } else if (it.kind === "collector") {
    if (it.obj.water >= 1) {
      it.obj.water -= 1;
      drinkWater(G, "collector");
    }
  } else if (it.kind === "signal") {
    G.signalFire.lit = true;
    G.signalFire.fuel = 400;
    spawnPickupPopup(G, it.x, it.y, "Signal Fire lit!", "#ffd76a");
    showToast(G, "Signal burning — survive until dawn!", 4);
    playFireWhoosh();
  } else if (it.kind === "pond") {
    drinkWater(G, "pond");
  }
}

export function doAttack(G) {
  const p = G.player;
  if (p.dead || G.over || p.attackCd > 0) return;
  // Keyboard-only fighting: with a stale pointer, snap the swing onto
  // the nearest threat in reach instead of the parked cursor.
  const mouseFresh = G.mouse.active && (G.time - (G.mouse.lastMoveT || 0)) < 2.0;
  if (!mouseFresh) {
    const reach = (p.hasSpear ? 104 : 78) + 34;
    let threat = null, threatD = reach;
    const scan = (c) => {
      if (c.dead) return;
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < threatD) { threatD = d; threat = c; }
    };
    for (const w of G.wolves) scan(w);
    for (const b of G.boars) scan(b);
    for (const r of G.rabbits) scan(r);
    if (threat) {
      const dx = threat.x - p.x, dy = threat.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      p.aimX = dx / d; p.aimY = dy / d;
      if (Math.abs(dx) > 6) p.face = dx > 0 ? 1 : -1;
    }
  }
  p.attackCd = 0.36;
  p.swingT = 0.32;
  p.swingKind = p.hasSpear ? "spear" : "chop";
  const range = p.hasSpear ? 104 : 78;
  const dmg = p.hasSpear ? 19 : p.hasAxe ? 11 : 6;
  let hitAny = false;
  const tryHit = (c, kind) => {
    if (c.dead) return;
    const dx = c.x - p.x, dy = c.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > range + 26) return;
    const dot = (dx * p.aimX + dy * p.aimY) / (d || 1);
    if (dot > 0.25 || d < 44) {
      damageCreature(G, c, dmg + Math.random() * 4, kind);
      hitAny = true;
    }
  };
  for (const w of G.wolves) tryHit(w, "wolf");
  for (const b of G.boars) tryHit(b, "boar");
  for (const r of G.rabbits) tryHit(r, "rabbit");
  if (hitAny) addScreenShake(G, 2.4);
}

export function viewSize(G) {
  return { w: VIEW_W / G.zoom, h: VIEW_H / G.zoom };
}

export function worldToScreen(G, wx, wy) {
  return { x: (wx - G.cam.x) * G.zoom, y: (wy - G.cam.y) * G.zoom };
}

export function updateCamera(G, dt) {
  const p = G.player;
  const view = viewSize(G);
  const lookX = p.aimX * 46;
  const lookY = p.aimY * 30;
  const tx = Math.max(0, Math.min(WORLD_W - view.w, p.x + lookX - view.w / 2));
  const ty = Math.max(0, Math.min(WORLD_H - view.h, p.y + lookY - view.h / 2));
  const k = 1 - Math.pow(0.0015, dt);
  G.cam.x += (tx - G.cam.x) * k;
  G.cam.y += (ty - G.cam.y) * k;
}

export function stepGame(G, dt) {
  if (!G.started || G.over || G.paused) return;
  G.time += dt;
  updateClockAndWeather(G, dt);
  updatePlayerMovement(G, dt);
  updatePlayerStats(G, dt);
  updateWolves(G, dt);
  updateBoars(G, dt);
  updateRabbits(G, dt);
  updateWorld(G, dt);
  updateStructures(G, dt);
  updateFx(G, dt);
  updateCamera(G, dt);
  const it = nearestInteractable(G);
  G.prompt = G.placing ? "Click / E: place · Esc: cancel" : it ? it.label : "";
  if (G.over) {
    // The end screen stands alone: no stale toast, banner or prompt
    // frozen underneath it.
    G.toast = "";
    G.toastT = 0;
    G.banner = null;
    G.bannerT = 0;
    G.prompt = "";
    G.popups = [];
  }
  if (G.over && !G.won && !G.losePlayed) { G.losePlayed = true; playLoseTone(); }
}

function drawLighting(G, ctx) {
  const dark = darknessLevel(G.hour);
  const duskTint = (G.hour > 16.8 && G.hour < 19.6) || (G.hour > 4.8 && G.hour < 6.8);
  if (duskTint && dark < 0.8) {
    ctx.save();
    ctx.fillStyle = "rgba(255,120,50," + (0.13 * (1 - dark)) + ")";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();
  }
  if (dark <= 0.02 && G.weather !== "storm") return;
  const lctx = lightCanvas.getContext("2d");
  lctx.clearRect(0, 0, VIEW_W, VIEW_H);
  const base = G.weather === "storm" ? Math.max(dark, 0.34) : dark;
  lctx.fillStyle = "rgba(8,12,38," + base + ")";
  lctx.fillRect(0, 0, VIEW_W, VIEW_H);
  lctx.globalCompositeOperation = "destination-out";
  const punch = (wx, wy, r, strength) => {
    const sp = worldToScreen(G, wx, wy);
    const rr = r * G.zoom;
    const grad = lctx.createRadialGradient(sp.x, sp.y, rr * 0.12, sp.x, sp.y, rr);
    grad.addColorStop(0, "rgba(0,0,0," + strength + ")");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    lctx.fillStyle = grad;
    lctx.beginPath(); lctx.arc(sp.x, sp.y, rr, 0, Math.PI * 2); lctx.fill();
  };
  for (const f of G.fires) if (f.fuel > 0) punch(f.x, f.y - 14, 238, 0.96);
  if (G.signalFire && G.signalFire.lit) punch(G.signalFire.x, G.signalFire.y - 30, 310, 0.96);
  if (G.player.torchT > 0) punch(G.player.x, G.player.y - 30, 170, 0.92);
  punch(G.player.x, G.player.y - 20, 78, 0.3);
  lctx.globalCompositeOperation = "source-over";
  ctx.drawImage(lightCanvas, 0, 0);
  // Warm glow tint inside firelight.
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const glow = (wx, wy, r) => {
    const sp = worldToScreen(G, wx, wy);
    const rr = r * G.zoom;
    const grad = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, rr);
    grad.addColorStop(0, "rgba(255,160,60,0.20)");
    grad.addColorStop(1, "rgba(255,160,60,0)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(sp.x, sp.y, rr, 0, Math.PI * 2); ctx.fill();
  };
  for (const f of G.fires) if (f.fuel > 0) glow(f.x, f.y - 14, 230);
  if (G.signalFire && G.signalFire.lit) glow(G.signalFire.x, G.signalFire.y - 30, 300);
  ctx.restore();
  // Warmth radius ring around the nearest lit fire.
  ctx.save();
  for (const f of G.fires) {
    if (f.fuel <= 0) continue;
    const sp = worldToScreen(G, f.x, f.y + 6);
    ctx.strokeStyle = "rgba(255,190,90,0.30)";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 9]);
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, 235 * G.zoom, 160 * G.zoom, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
  if (G.lightningFlash > 0) {
    ctx.save();
    ctx.fillStyle = "rgba(220,230,255," + (0.4 * G.lightningFlash) + ")";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();
  }
}

function drawWeather(G, ctx) {
  if (G.weather === "clear") return;
  ctx.save();
  const storm = G.weather === "storm";
  ctx.strokeStyle = storm ? "rgba(190,215,245,0.55)" : "rgba(180,210,240,0.42)";
  ctx.lineWidth = storm ? 2.2 : 1.6;
  const drops = storm ? 240 : 130;
  const slant = storm ? 14 : 5;
  ctx.beginPath();
  for (let i = 0; i < drops; i++) {
    const seedX = (i * 137.5) % VIEW_W;
    const speed = 620 + (i % 7) * 60;
    const y = ((i * 89.3) + G.time * speed) % (VIEW_H + 40) - 20;
    const x = (seedX + G.time * (storm ? 120 : 30)) % (VIEW_W + 60) - 30;
    ctx.moveTo(x, y);
    ctx.lineTo(x + slant, y + 17);
  }
  ctx.stroke();
  ctx.fillStyle = "rgba(20,30,50,0.12)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();
}

function drawWorld(G, ctx) {
  ctx.save();
  const shX = G.shake > 0 ? (Math.random() - 0.5) * G.shake * 2 : 0;
  const shY = G.shake > 0 ? (Math.random() - 0.5) * G.shake * 2 : 0;
  ctx.scale(G.zoom, G.zoom);
  ctx.translate(-G.cam.x + shX / G.zoom, -G.cam.y + shY / G.zoom);
  drawGround(G, ctx);
  if (G.boat) drawRescueBoat(G, ctx);
  drawGroundDecor(G, ctx);
  // Y-sorted entities so tall things overlap correctly.
  const drawables = [];
  for (const t of G.trees) drawables.push({ y: t.y, fn: () => drawTree(G, ctx, t) });
  for (const r of G.rocks) drawables.push({ y: r.y, fn: () => drawRock(G, ctx, r) });
  for (const b of G.bushes) drawables.push({ y: b.y, fn: () => drawBush(G, ctx, b) });
  for (const s of G.shelters) drawables.push({ y: s.y + 6, fn: () => drawShelter(G, ctx, s) });
  for (const f of G.fires) drawables.push({ y: f.y, fn: () => drawFire(G, ctx, f, false) });
  for (const w of G.walls) if (w.hp > 0) drawables.push({ y: w.y, fn: () => drawPalisade(G, ctx, w) });
  for (const c of G.collectors) drawables.push({ y: c.y, fn: () => drawCollector(G, ctx, c) });
  if (G.signalFire) drawables.push({ y: G.signalFire.y, fn: () => drawSignalFire(G, ctx) });
  for (const r of G.rabbits) drawables.push({ y: r.y, fn: () => drawRabbit(G, ctx, r) });
  for (const b of G.boars) drawables.push({ y: b.y, fn: () => drawBoar(G, ctx, b) });
  for (const w of G.wolves) drawables.push({ y: w.y, fn: () => drawWolf(G, ctx, w) });
  drawables.push({ y: G.player.y, fn: () => drawPlayer(G, ctx) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();
  drawPlacementGhost(G, ctx);
  drawFx(G, ctx);
  drawSkyLife(G, ctx);
  drawFireflies(G, ctx);
  ctx.restore();
  drawLighting(G, ctx);
  drawWeather(G, ctx);
}

export function drawRescueBoat(G, ctx) {
  const b = G.boat;
  ctx.save();
  ctx.translate(b.x, b.y + Math.sin(G.time * 1.4) * 3);
  const bs = b.scale || 1;
  ctx.scale(bs, bs);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath(); ctx.ellipse(-70, 16, 60, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(80, 18, 46, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#7a4a26";
  ctx.beginPath();
  ctx.moveTo(-78, 0); ctx.lineTo(78, 0); ctx.lineTo(58, 26); ctx.lineTo(-52, 26); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#96602f";
  ctx.fillRect(-78, -6, 156, 8);
  ctx.fillStyle = "#5a3a1e";
  ctx.fillRect(-3, -92, 6, 88);
  ctx.fillStyle = "#f6ecd2";
  ctx.beginPath();
  ctx.moveTo(3, -90); ctx.quadraticCurveTo(52, -60, 6, -14); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#e8d5a8";
  ctx.beginPath();
  ctx.moveTo(-3, -84); ctx.quadraticCurveTo(-40, -58, -5, -18); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#d64541";
  ctx.beginPath();
  ctx.moveTo(3, -92); ctx.lineTo(26, -86); ctx.lineTo(3, -80); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#2a4a6a";
  ctx.beginPath(); ctx.arc(30, -14, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(24, -8, 12, 12);
  ctx.restore();
}

function drawTitleScreen(G, ctx) {
  ctx.save();
  if (Art.keyart) {
    ctx.drawImage(Art.keyart, 0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = "rgba(8,14,30,0.42)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  } else {
    drawWorld(G, ctx);
    ctx.fillStyle = "rgba(8,14,30,0.45)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  ctx.textAlign = "center";
  ctx.font = "bold 64px Georgia, 'Times New Roman', serif";
  ctx.lineWidth = 8;
  ctx.strokeStyle = "rgba(30,20,8,0.85)";
  ctx.strokeText("CASTAWAY", 640, 190);
  ctx.fillStyle = "#ffe9a8";
  ctx.fillText("CASTAWAY", 640, 190);
  ctx.font = "bold 30px Georgia, 'Times New Roman', serif";
  ctx.strokeText("S E V E N   N I G H T S", 640, 232);
  ctx.fillStyle = "#ffd76a";
  ctx.fillText("S E V E N   N I G H T S", 640, 232);
  ctx.font = "20px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "#fff3d0";
  const lines = [
    "Your boat is gone. Survive 7 nights on the island.",
    "Gather wood, stone and fiber. Craft an axe, a spear, a fire.",
    "Wolves fear firelight. Boars smash through — build palisades.",
    "Stockpile, raise the Signal Fire, and be rescued at dawn.",
    "",
    "WASD move · E gather · Space attack · 1-8 craft · Q eat · C cook · Shift sprint",
    "P pause · X demolish · M mute",
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 300 + i * 30));
  ctx.font = "bold 26px 'Trebuchet MS', Verdana, sans-serif";
  ctx.globalAlpha = 0.7 + 0.3 * Math.sin(G.time * 3);
  ctx.fillStyle = "#ffe98a";
  ctx.fillText("Press ENTER or click to begin", 640, 540);
  ctx.restore();
}

function drawEndScreen(G, ctx) {
  ctx.save();
  ctx.fillStyle = G.won ? "rgba(10,30,50,0.55)" : "rgba(30,8,8,0.6)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = "center";
  ctx.font = "bold 58px Georgia, 'Times New Roman', serif";
  ctx.lineWidth = 7;
  ctx.strokeStyle = "rgba(20,12,4,0.85)";
  const title = G.won ? "RESCUED!" : "LOST TO THE ISLAND";
  ctx.strokeText(title, 640, 250);
  ctx.fillStyle = G.won ? "#ffe98a" : "#ff9d8a";
  ctx.fillText(title, 640, 250);
  ctx.font = "22px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "#fff3d0";
  ctx.fillText(G.endReason, 640, 300);
  ctx.font = "19px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillText("Survived to Day " + G.day + " · Wolves beaten: " + G.kills.wolves + " · Boars: " + G.kills.boars + " · Rabbits: " + G.kills.rabbits, 640, 345);
  if (G.won) {
    // Rescue boat silhouette on the horizon.
    ctx.fillStyle = "#10243c";
    ctx.beginPath();
    ctx.moveTo(520, 470); ctx.lineTo(760, 470); ctx.lineTo(720, 500); ctx.lineTo(560, 500); ctx.closePath();
    ctx.fill();
    ctx.fillRect(628, 420, 8, 50);
    ctx.fillStyle = "#f2e6cf";
    ctx.beginPath(); ctx.moveTo(636, 422); ctx.lineTo(700, 462); ctx.lineTo(636, 462); ctx.closePath(); ctx.fill();
  }
  ctx.font = "bold 24px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "#ffe98a";
  ctx.fillText("Press ENTER to play again", 640, 560);
  ctx.restore();
}

export function renderGame(G, ctx) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (!G.started) { drawTitleScreen(G, ctx); return; }
  drawWorld(G, ctx);
  drawHud(G, ctx);
  if (G.progressCard && !G.over) drawProgressCard(G, ctx);
  if (G.over) drawEndScreen(G, ctx);
  else if (G.paused) drawPausedOverlay(G, ctx);
}

function restartGame() {
  const fresh = createGameState(7);
  for (const k of Object.keys(fresh)) G[k] = fresh[k];
  G.started = true;
  // Mute lives in the audio module and survives the restart; mirror it
  // so the HUD and the next M press agree with what the player hears.
  G.muted = isMuted();
  showToast(G, "Day 1 — gather wood, stone and fiber!", 4);
}

function canvasPoint(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - rect.left) * (VIEW_W / rect.width),
    y: (evt.clientY - rect.top) * (VIEW_H / rect.height),
  };
}

canvas.addEventListener("mousemove", (evt) => {
  const pt = canvasPoint(evt);
  G.mouse.x = pt.x;
  G.mouse.y = pt.y;
  G.mouse.active = true;
  G.mouse.lastMoveT = G.time;
});

canvas.addEventListener("mousedown", (evt) => {
  ensureAudio();
  const pt = canvasPoint(evt);
  G.mouse.x = pt.x;
  G.mouse.y = pt.y;
  G.mouse.active = true;
  G.mouse.lastMoveT = G.time;
  G.mouse.down = true;
  if (!G.started) { G.started = true; showToast(G, "Day 1 — gather wood, stone and fiber!", 4); return; }
  if (G.over || G.paused) return;
  // Craft buttons.
  for (let i = 0; i < RECIPES.length; i++) {
    const r = craftButtonRect(i);
    if (pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h) {
      craftRecipe(G, RECIPES[i].id);
      return;
    }
  }
  // Hotbar food slots.
  for (let i = 0; i < 9; i++) {
    const r = hotbarSlotRect(i);
    if (pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h) {
      if (i === 3 || i === 5) eatBestFood(G);
      if (i === 4) cookMeatAtFire(G);
      return;
    }
  }
  if (G.placing) { placeStructure(G); return; }
  doAttack(G);
});

window.addEventListener("mouseup", () => { G.mouse.down = false; });

window.addEventListener("keydown", (evt) => {
  const key = evt.key.toLowerCase();
  G.keys[key] = true;
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) evt.preventDefault();
  ensureAudio();
  if (!G.started) {
    if (key === "enter" || key === " ") { G.started = true; showToast(G, "Day 1 — gather wood, stone and fiber!", 4); }
    return;
  }
  if (G.over) {
    if (key === "enter") restartGame();
    return;
  }
  if (key === "p") {
    G.paused = !G.paused;
    return;
  }
  if (key === "escape") {
    if (G.paused) G.paused = false;
    else G.placing = null;
    return;
  }
  if (G.paused) {
    if (key === "m") G.muted = toggleMute();
    return;
  }
  if (key === "e") {
    if (G.placing) placeStructure(G);
    else doInteract(G);
  } else if (key === " ") {
    doAttack(G);
  } else if (key === "q") {
    eatBestFood(G);
  } else if (key === "c") {
    cookMeatAtFire(G);
  } else if (key === "x") {
    demolishNearest(G);
  } else if (key === "m") {
    G.muted = toggleMute();
  } else if (key >= "1" && key <= "8") {
    craftRecipe(G, RECIPES[Number(key) - 1].id);
  }
});

window.addEventListener("keyup", (evt) => {
  G.keys[evt.key.toLowerCase()] = false;
});

let lastTs = 0;
let accumulator = 0;
const STEP = 1 / 60;
function gameLoop(ts) {
  requestAnimationFrame(gameLoop);
  if (!lastTs) lastTs = ts;
  let frame = (ts - lastTs) / 1000;
  lastTs = ts;
  frame = Math.min(frame, 0.12);
  if (G.shotMode) {
    renderGame(G, ctx);
    return;
  }
  if (!G.started) G.time += frame;
  accumulator += frame;
  while (accumulator >= STEP) {
    stepGame(G, STEP);
    accumulator -= STEP;
  }
  renderGame(G, ctx);
}

async function bootGame() {
  const params = new URLSearchParams(location.search);
  const shot = Number(params.get("shot") || 0);
  await loadAllArt();
  if (shot >= 1 && shot <= 4) {
    stageShot(G, shot);
    renderGame(G, ctx);
    renderGame(G, ctx);
    window.__shotReady = true;
    requestAnimationFrame(gameLoop);
    return;
  }
  requestAnimationFrame(gameLoop);
}

// Playtest + staging hooks: lets automated drivers play the real rules.
window.__castaway = {
  G,
  step: (seconds) => {
    const steps = Math.round(seconds / STEP);
    for (let i = 0; i < steps; i++) stepGame(G, STEP);
    renderGame(G, ctx);
  },
  render: () => renderGame(G, ctx),
  interact: () => doInteract(G),
  attack: () => doAttack(G),
  craft: (id) => craftRecipe(G, id),
  place: () => placeStructure(G),
  demolish: () => demolishNearest(G),
  validate: (id, x, y) => validatePlacement(G, id, { x, y }),
  placeAt: (x, y) => {
    G.mouse.active = true;
    G.mouse.lastMoveT = G.time;
    G.mouse.x = (x - G.cam.x) * G.zoom;
    G.mouse.y = (y - G.cam.y) * G.zoom;
    return placeStructure(G);
  },
  togglePause: () => { G.paused = !G.paused; return G.paused; },
  eat: () => eatBestFood(G),
  cook: () => cookMeatAtFire(G),
  start: () => { G.started = true; },
  artLoaded: () => Art.loadedCount,
};

bootGame();
