// hud.js — wood-and-parchment HUD: bars, clock, hotbar, craft menu, warnings.
import { RECIPES, canAfford, costText, placementPoint, validatePlacement } from "./crafting.js";
import { isNightHour, zoneNameAt } from "./world.js";

export const VIEW_W = 1280;
export const VIEW_H = 720;

function parchmentPanel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = "rgba(58,38,18,0.92)";
  ctx.beginPath();
  ctx.roundRect(x - 3, y - 3, w + 6, h + 6, 12);
  ctx.fill();
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, "#f6e8c4");
  grad.addColorStop(1, "#e8d5a8");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(120,84,36,0.55)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 8);
  ctx.stroke();
  ctx.restore();
}

function statBar(ctx, x, y, w, frac, color, label, icon) {
  ctx.save();
  ctx.fillStyle = "rgba(60,40,18,0.9)";
  ctx.beginPath(); ctx.roundRect(x, y, w, 17, 8); ctx.fill();
  const fw = Math.max(0, Math.min(1, frac)) * (w - 4);
  ctx.fillStyle = color;
  if (fw > 2) { ctx.beginPath(); ctx.roundRect(x + 2, y + 2, fw, 13, 6); ctx.fill(); }
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  if (fw > 6) { ctx.beginPath(); ctx.roundRect(x + 3, y + 3, fw - 2, 5, 3); ctx.fill(); }
  ctx.font = "bold 13px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "#3a2810";
  ctx.textAlign = "left";
  ctx.fillText(icon + " " + label, x + 2, y - 3);
  ctx.textAlign = "right";
  ctx.fillText(Math.round(frac * 100) + "/100", x + w - 2, y - 3);
  ctx.restore();
}

export function drawStatBars(G, ctx) {
  const p = G.player;
  parchmentPanel(ctx, 14, 12, 268, 158);
  statBar(ctx, 30, 40, 236, p.hp / 100, "#d64541", "Health", "♥");
  statBar(ctx, 30, 68, 236, p.hunger / 100, "#e8932b", "Hunger", "◉");
  statBar(ctx, 30, 96, 236, p.thirst / 100, "#3a9ad6", "Thirst", "◆");
  statBar(ctx, 30, 124, 236, p.stamina / 100, "#5da243", "Stamina", "⚡");
  if (p.hunger <= 15 || p.thirst <= 15 || p.hp <= 25) {
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(G.time * 6);
    ctx.fillStyle = "#c92c22";
    ctx.font = "bold 15px 'Trebuchet MS', Verdana, sans-serif";
    ctx.textAlign = "left";
    const warn = p.hp <= 25 ? "⚠ Health critical!" : p.hunger <= 15 ? "⚠ Starving — eat!" : "⚠ Thirsty — drink!";
    ctx.fillText(warn, 30, 158);
    ctx.restore();
  }
  // Warmth indicator.
  ctx.save();
  ctx.font = "bold 15px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "left";
  if (p.warm) {
    ctx.fillStyle = "#b85f1c";
    ctx.fillText("🔥 Warm", 196, 158);
  } else if (isNightHour(G.hour)) {
    ctx.fillStyle = "#3a5a8a";
    ctx.fillText("❄ Cold!", 196, 158);
  }
  ctx.restore();
}

export function drawDayClock(G, ctx) {
  parchmentPanel(ctx, 500, 12, 280, 104);
  ctx.save();
  ctx.textAlign = "center";
  ctx.fillStyle = "#3a2810";
  ctx.font = "bold 26px 'Trebuchet MS', Verdana, sans-serif";
  const night = isNightHour(G.hour);
  ctx.fillText(G.day > 7 ? "Rescue Dawn" : (night ? "Night " : "Day ") + G.day + " of 7", 640, 42);
  ctx.font = "bold 14px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "#7a5a28";
  ctx.fillText(zoneNameAt(G.player.x, G.player.y).toUpperCase(), 640, 60);
  // Sun/moon arc.
  const ax = 640, ay = 98, ar = 54;
  ctx.strokeStyle = "rgba(120,84,36,0.5)";
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(ax, ay, ar, Math.PI, 0); ctx.stroke();
  const dayFrac = Math.max(0, Math.min(1, (G.hour - 5.5) / 13.5));
  const nightFrac = G.hour >= 19 ? (G.hour - 19) / 10.5 : (G.hour + 5) / 10.5;
  const ang = night ? Math.PI + nightFrac * Math.PI : Math.PI + dayFrac * Math.PI;
  const sx = ax + Math.cos(ang) * ar;
  const sy = ay + Math.sin(ang) * ar * 0.62;
  if (night) {
    ctx.fillStyle = "#e8ecf4";
    ctx.beginPath(); ctx.arc(sx, sy, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f6e8c4";
    ctx.beginPath(); ctx.arc(sx + 4, sy - 2, 7.5, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = "#ffb347";
    ctx.shadowColor = "#ff9d45";
    ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = "#3a2810";
  ctx.font = "bold 15px 'Trebuchet MS', Verdana, sans-serif";
  const hh = Math.floor(G.hour);
  const mm = Math.floor((G.hour - hh) * 60);
  ctx.fillText(String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0"), 640, 110);
  // Weather icon.
  ctx.font = "bold 15px 'Trebuchet MS', Verdana, sans-serif";
  const wLabel = G.weather === "storm" ? "⛈ Storm" : G.weather === "rain" ? "🌧 Rain" : "☀ Clear";
  ctx.fillStyle = G.weather === "clear" ? "#b85f1c" : "#3a5a8a";
  ctx.textAlign = "right";
  ctx.fillText(wLabel, 768, 42);
  ctx.textAlign = "center";
  ctx.restore();
}

export function currentObjective(G) {
  const p = G.player;
  if (G.won) return "Rescued! The boat has come.";
  if (G.over) return "The island wins this time.";
  if (G.signalFire && G.signalFire.lit) return "Signal burning — survive to dawn!";
  if (G.signalFire) return "Light the Signal Fire (E) before dawn";
  if (isNightHour(G.hour)) {
    const fireOut = !G.fires.some((f) => f.fuel > 0) && p.torchT <= 0;
    return fireOut ? "Night " + G.day + " — the fire is OUT! Wolves!" : "Night " + G.day + " — keep the fire lit";
  }
  if (G.day >= 5) return "Day " + G.day + " — stockpile for the Signal Fire (20 Wood)";
  if (!p.hasAxe) return "Gather wood, stone, fiber — craft a Stone Axe [1]";
  if (!G.fires.length) return "Build a Campfire [3] before dark";
  if (!p.hasSpear) return "Craft a Spear [2] — boar country";
  if (!G.shelters.length) return "Raise a Thatch Shelter [5] for storms";
  if (!G.walls.length) return "Build Palisade [6] against boar charges";
  return "Survive to Day 8 — build the Signal Fire [8]";
}

export function drawObjective(G, ctx) {
  const text = currentObjective(G);
  ctx.save();
  ctx.font = "bold 21px 'Trebuchet MS', Verdana, sans-serif";
  const w = ctx.measureText(text).width + 44;
  parchmentPanel(ctx, 640 - w / 2, 124, w, 36);
  ctx.fillStyle = "#5a3a10";
  ctx.textAlign = "center";
  ctx.fillText("✦ " + text, 640, 149);
  ctx.restore();
}

export function drawGameTitle(G, ctx) {
  ctx.save();
  ctx.textAlign = "right";
  ctx.font = "bold 21px Georgia, 'Times New Roman', serif";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(30,20,8,0.75)";
  ctx.strokeText("CASTAWAY: SEVEN NIGHTS", 1266, 36);
  ctx.fillStyle = "#ffe9a8";
  ctx.fillText("CASTAWAY: SEVEN NIGHTS", 1266, 36);
  ctx.font = "13px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "rgba(255,240,200,0.9)";
  ctx.fillText("Survive 7 nights · Light the signal · Get rescued", 1266, 56);
  ctx.restore();
}

const HOTBAR_SLOTS = [
  { key: "wood", label: "Wood", icon: "🪵", color: "#a97c50" },
  { key: "stone", label: "Stone", icon: "🪨", color: "#9aa3ad" },
  { key: "fiber", label: "Fiber", icon: "🌾", color: "#c9b44e" },
  { key: "berries", label: "Berries", icon: "🍒", color: "#e33e4e", action: "eat" },
  { key: "rawMeat", label: "Raw Meat", icon: "🍖", color: "#c95b5b", action: "cook" },
  { key: "cookedMeat", label: "Cooked", icon: "🍗", color: "#b85f1c", action: "eat" },
  { key: "axe", label: "Axe", icon: "🪓", color: "#7c5326" },
  { key: "spear", label: "Spear", icon: "🔱", color: "#5d6773" },
  { key: "torch", label: "Torch", icon: "🔥", color: "#ff9d45" },
];

export function hotbarSlotRect(i) {
  const slotW = 72;
  const total = HOTBAR_SLOTS.length * slotW + (HOTBAR_SLOTS.length - 1) * 6;
  const x0 = 640 - total / 2;
  return { x: x0 + i * (slotW + 6), y: VIEW_H - 84, w: slotW, h: 70 };
}

export function drawHotbar(G, ctx) {
  const p = G.player;
  ctx.save();
  HOTBAR_SLOTS.forEach((slot, i) => {
    const r = hotbarSlotRect(i);
    let count = null;
    let have = true;
    if (slot.key === "axe") { have = p.hasAxe; count = have ? "✓" : "—"; }
    else if (slot.key === "spear") { have = p.hasSpear; count = have ? "✓" : "—"; }
    else if (slot.key === "torch") { have = p.torchT > 0; count = have ? Math.ceil(p.torchT) + "s" : "—"; }
    else count = String(G.inv[slot.key] || 0);
    parchmentPanel(ctx, r.x, r.y, r.w, r.h);
    if (!have || count === "0") ctx.globalAlpha = 0.55;
    ctx.font = "26px 'Trebuchet MS', Verdana, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(slot.icon, r.x + r.w / 2, r.y + 32);
    ctx.font = "bold 19px 'Trebuchet MS', Verdana, sans-serif";
    ctx.fillStyle = "#3a2810";
    ctx.fillText(count, r.x + r.w / 2, r.y + 56);
    ctx.font = "10px 'Trebuchet MS', Verdana, sans-serif";
    ctx.fillStyle = "#7a5a28";
    ctx.fillText(slot.label.toUpperCase(), r.x + r.w / 2, r.y + 67);
    ctx.globalAlpha = 1;
  });
  ctx.restore();
}

export function craftButtonRect(i) {
  const col = i % 2;
  const row = Math.floor(i / 2);
  return { x: VIEW_W - 322 + col * 156, y: VIEW_H - 272 + row * 44, w: 150, h: 40 };
}

export function drawCraftMenu(G, ctx) {
  ctx.save();
  parchmentPanel(ctx, VIEW_W - 330, VIEW_H - 312, 316, 216);
  ctx.font = "bold 16px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "#5a3a10";
  ctx.textAlign = "left";
  ctx.fillText("CRAFT & BUILD", VIEW_W - 316, VIEW_H - 288);
  ctx.font = "11px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "#7a5a28";
  ctx.textAlign = "right";
  ctx.fillText("keys 1-8 · Esc cancels", VIEW_W - 22, VIEW_H - 288);
  ctx.textAlign = "left";
  RECIPES.forEach((recipe, i) => {
    const r = craftButtonRect(i);
    const afford = canAfford(G, recipe);
    const owned = (recipe.id === "axe" && G.player.hasAxe) || (recipe.id === "spear" && G.player.hasSpear) || (recipe.id === "signal" && !!G.signalFire);
    ctx.fillStyle = G.placing === recipe.id ? "#ffd76a" : owned ? "#b8d89a" : afford ? "#fff3d0" : "rgba(180,160,120,0.55)";
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 7); ctx.fill();
    ctx.strokeStyle = "rgba(120,84,36,0.7)";
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 7); ctx.stroke();
    ctx.fillStyle = afford || owned ? "#3a2810" : "#8a7a5a";
    ctx.font = "bold 13.5px 'Trebuchet MS', Verdana, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("[" + recipe.key + "] " + recipe.name, r.x + 7, r.y + 17);
    ctx.font = "11px 'Trebuchet MS', Verdana, sans-serif";
    ctx.fillStyle = afford || owned ? "#7a5a28" : "#a08a64";
    ctx.fillText(owned ? "✓ " + recipe.answers : costText(recipe), r.x + 7, r.y + 33);
  });
  ctx.restore();
}

export function drawGoalsChecklist(G, ctx) {
  const goals = [
    { label: "Stone Axe", done: G.player.hasAxe },
    { label: "Campfire", done: G.fires.length > 0 },
    { label: "Spear", done: G.player.hasSpear },
    { label: "Shelter", done: G.shelters.length > 0 },
    { label: "Palisade", done: G.walls.some((w) => w.hp > 0) },
    { label: "Signal Fire", done: !!G.signalFire },
  ];
  parchmentPanel(ctx, 1036, 66, 230, 148);
  ctx.save();
  ctx.font = "bold 15px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "#5a3a10";
  ctx.textAlign = "left";
  ctx.fillText("RESCUE PLAN", 1050, 90);
  ctx.font = "bold 15px 'Trebuchet MS', Verdana, sans-serif";
  goals.forEach((goal, i) => {
    const y = 112 + i * 17;
    ctx.fillStyle = goal.done ? "#3f7d2c" : "#a08a64";
    ctx.fillText(goal.done ? "✓" : "○", 1050, y);
    ctx.fillStyle = goal.done ? "#3a2810" : "#8a7a5a";
    ctx.fillText(goal.label, 1072, y);
  });
  ctx.restore();
}

export function drawEventBanner(G, ctx) {
  if (!G.banner || G.bannerT <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, G.bannerT * 1.4);
  ctx.textAlign = "center";
  ctx.font = "bold 29px Georgia, 'Times New Roman', serif";
  const w = Math.max(ctx.measureText(G.banner.title).width, 420) + 70;
  parchmentPanel(ctx, 640 - w / 2, 168, w, G.banner.sub ? 80 : 56);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(58,38,18,0.65)";
  ctx.strokeText(G.banner.title, 640, 202);
  ctx.fillStyle = "#7a2e16";
  ctx.fillText(G.banner.title, 640, 202);
  if (G.banner.sub) {
    ctx.font = "bold 15px 'Trebuchet MS', Verdana, sans-serif";
    ctx.fillStyle = "#5a3a10";
    ctx.fillText(G.banner.sub, 640, 228);
  }
  ctx.restore();
}

export function drawPlacementCard(G, ctx) {
  if (!G.placing) return;
  const recipe = RECIPES.find((r) => r.id === G.placing);
  if (!recipe) return;
  const pt = placementPoint(G);
  const verdict = validatePlacement(G, G.placing, pt);
  const sx = (pt.x - G.cam.x) * G.zoom;
  const sy = (pt.y - G.cam.y) * G.zoom;
  const lines = [
    "BUILD: " + recipe.name,
    recipe.answers,
    "Cost: " + costText(recipe) + (canAfford(G, recipe) ? " ✓" : " — need more"),
    verdict.ok ? "✓ " + verdict.reason + " — click / E to place" : "✗ " + verdict.reason,
  ];
  ctx.save();
  ctx.font = "bold 17px 'Trebuchet MS', Verdana, sans-serif";
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 30;
  const x = Math.max(10, Math.min(VIEW_W - w - 10, sx - w / 2));
  // Sit clear above the ghost's stakes so the card never covers them.
  const y = Math.max(10, sy - 185);
  parchmentPanel(ctx, x, y, w, 100);
  ctx.textAlign = "left";
  ctx.fillStyle = "#7a2e16";
  ctx.fillText(lines[0], x + 14, y + 24);
  ctx.font = "14px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "#3a2810";
  ctx.fillText(lines[1], x + 14, y + 45);
  ctx.font = "bold 14px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = canAfford(G, recipe) ? "#3f7d2c" : "#c92c22";
  ctx.fillText(lines[2], x + 14, y + 66);
  ctx.fillStyle = verdict.ok ? "#3f7d2c" : "#c92c22";
  ctx.fillText(lines[3], x + 14, y + 87);
  ctx.restore();
}

export function drawProgressCard(G, ctx) {
  ctx.save();
  const w = 472, h = 252;
  const x = 34, y = 186;
  parchmentPanel(ctx, x, y, w, h);
  ctx.textAlign = "center";
  ctx.font = "bold 25px Georgia, 'Times New Roman', serif";
  ctx.fillStyle = "#7a2e16";
  ctx.fillText("7/7 NIGHTS SURVIVED — RESCUED", x + w / 2, y + 42);
  ctx.font = "15px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "#5a3a10";
  ctx.fillText("The signal fire did its work. The boat is here.", x + w / 2, y + 68);
  const goals = [
    ["Campfire", G.fires.length > 0],
    ["Shelter", G.shelters.length > 0],
    ["Palisade", G.walls.some((wl) => wl.hp > 0)],
    ["Signal Fire", !!G.signalFire],
  ];
  ctx.font = "bold 17px 'Trebuchet MS', Verdana, sans-serif";
  goals.forEach(([label, done], i) => {
    const gx = x + 52 + (i % 2) * 210;
    const gy = y + 106 + Math.floor(i / 2) * 30;
    ctx.textAlign = "left";
    ctx.fillStyle = done ? "#3f7d2c" : "#a08a64";
    ctx.fillText(done ? "✓" : "○", gx, gy);
    ctx.fillStyle = "#3a2810";
    ctx.fillText(label, gx + 26, gy);
  });
  ctx.textAlign = "center";
  ctx.font = "bold 16px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "#3a2810";
  ctx.fillText("Wolves driven off: " + G.stats.wolvesDriven + "  ·  Boars repelled: " + G.stats.boarsRepelled, x + w / 2, y + 192);
  ctx.fillText("Meals cooked: " + G.stats.mealsCooked + "  ·  Health " + Math.round(G.player.hp) + "/100", x + w / 2, y + 218);
  ctx.restore();
}

export function drawDangerMarkers(G, ctx) {
  const threats = [];
  for (const w of G.wolves) if (!w.dead && !w.flee) threats.push({ x: w.x, y: w.y, label: "WOLF" });
  for (const b of G.boars) if (!b.dead && b.state !== "wander") threats.push({ x: b.x, y: b.y, label: "BOAR" });
  ctx.save();
  for (const t of threats) {
    const sx = (t.x - G.cam.x) * G.zoom;
    const sy = (t.y - G.cam.y) * G.zoom;
    const dist = Math.hypot(t.x - G.player.x, t.y - G.player.y);
    if (dist > 950) continue;
    if (sx > 30 && sx < VIEW_W - 30 && sy > 30 && sy < VIEW_H - 30) continue;
    let cx = Math.max(36, Math.min(VIEW_W - 36, sx));
    let cy = Math.max(36, Math.min(VIEW_H - 36, sy));
    // Keep the marker (and its label below it) off the HUD panels:
    // nudge it below the panel it would land on, or above it when
    // there is no room below.
    const panels = [
      [8, 6, 288, 176], [494, 6, 786, 122], [1030, 60, 1272, 220],
      [944, 402, 1272, 630], [279, 630, 1001, 712], [974, 2, 1272, 68],
    ];
    // Repeat until stable: nudging out of one panel can land in the
    // next (title zone sits directly above the checklist).
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (const [x0, y0, x1, y1] of panels) {
        if (cx > x0 - 20 && cx < x1 + 20 && cy > y0 - 20 && cy < y1 + 34) {
          cy = y1 + 42;
          if (cy > VIEW_H - 42) cy = y0 - 42;
          moved = true;
        }
      }
      if (!moved) break;
    }
    cy = Math.max(36, Math.min(VIEW_H - 42, cy));
    const pulse = 0.65 + 0.35 * Math.sin(G.time * 7);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = "#e33224";
    const ang = Math.atan2(sy - cy, sx - cx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(16, 0); ctx.lineTo(-8, -11); ctx.lineTo(-8, 11); ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.font = "bold 12px 'Trebuchet MS', Verdana, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ff6b5e";
    ctx.fillText(t.label, cx, cy + 26);
  }
  ctx.restore();
}

export function drawInteractPrompt(G, ctx) {
  if (!G.prompt) return;
  const p = G.player;
  const sx = (p.x - G.cam.x) * G.zoom;
  const sy = (p.y - G.cam.y) * G.zoom - 160;
  ctx.save();
  ctx.font = "bold 17px 'Trebuchet MS', Verdana, sans-serif";
  const w = ctx.measureText(G.prompt).width + 26;
  ctx.fillStyle = "rgba(43,28,10,0.88)";
  ctx.beginPath(); ctx.roundRect(sx - w / 2, sy - 20, w, 30, 8); ctx.fill();
  ctx.fillStyle = "#ffe9a8";
  ctx.textAlign = "center";
  ctx.fillText(G.prompt, sx, sy + 2);
  ctx.restore();
}

export function drawToast(G, ctx) {
  if (!G.toast || G.toastT <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, G.toastT);
  ctx.font = "bold 19px 'Trebuchet MS', Verdana, sans-serif";
  const w = ctx.measureText(G.toast).width + 40;
  parchmentPanel(ctx, 640 - w / 2, 580, w, 38);
  ctx.fillStyle = "#5a3a10";
  ctx.textAlign = "center";
  ctx.fillText(G.toast, 640, 606);
  ctx.restore();
}

export function drawPausedOverlay(G, ctx) {
  ctx.save();
  ctx.fillStyle = "rgba(10,16,30,0.55)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = "center";
  ctx.font = "bold 54px Georgia, 'Times New Roman', serif";
  ctx.lineWidth = 7;
  ctx.strokeStyle = "rgba(30,20,8,0.85)";
  ctx.strokeText("PAUSED", 640, 330);
  ctx.fillStyle = "#ffe9a8";
  ctx.fillText("PAUSED", 640, 330);
  ctx.font = "bold 20px 'Trebuchet MS', Verdana, sans-serif";
  ctx.fillStyle = "#fff3d0";
  ctx.fillText("The island waits. Press P or Esc to resume.", 640, 372);
  ctx.restore();
}

export function showToast(G, text, seconds) {
  G.toast = text;
  G.toastT = seconds || 3.4;
}

export function showBanner(G, title, sub, seconds) {
  G.banner = { title, sub: sub || "" };
  G.bannerT = seconds || 4.5;
}

export function drawHud(G, ctx) {
  drawStatBars(G, ctx);
  drawDayClock(G, ctx);
  drawObjective(G, ctx);
  drawGameTitle(G, ctx);
  // On the rescue screen the progress card already lists the
  // finished plan; the checklist would only repeat it.
  if (!G.won) drawGoalsChecklist(G, ctx);
  drawHotbar(G, ctx);
  if (!G.hideCraftMenu) drawCraftMenu(G, ctx);
  drawDangerMarkers(G, ctx);
  drawPlacementCard(G, ctx);
  drawInteractPrompt(G, ctx);
  drawEventBanner(G, ctx);
  drawToast(G, ctx);
  if (G.hurtVignette > 0) {
    ctx.save();
    const grad = ctx.createRadialGradient(640, 360, 240, 640, 360, 720);
    grad.addColorStop(0, "rgba(200,30,20,0)");
    grad.addColorStop(1, "rgba(200,30,20," + (0.42 * G.hurtVignette) + ")");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();
  }
  if (G.muted) {
    ctx.save();
    ctx.font = "bold 15px 'Trebuchet MS', Verdana, sans-serif";
    ctx.fillStyle = "rgba(255,240,200,0.85)";
    ctx.textAlign = "right";
    ctx.fillText("Muted [M]", 1266, 76);
    ctx.restore();
  }
}
