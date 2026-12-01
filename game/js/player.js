// player.js — the castaway: movement, survival stats, gathering, drawing.
import { Art, drawSpriteAtFeet } from "./art.js";
import { islandContains, POND, isNightHour } from "./world.js";
import { spawnFootstepDust, spawnPickupPopup } from "./fx.js";
import { playEat, playDrink } from "./audio.js";

export function createPlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, face: 1, aimX: 1, aimY: 0,
    hp: 100, hunger: 86, thirst: 82, stamina: 100,
    walkPh: 0, moving: false, sprinting: false,
    swingT: 0, swingKind: "chop", hurtT: 0, eatT: 0, drinkT: 0,
    attackCd: 0, gatherCd: 0, stepT: 0,
    hasAxe: false, hasSpear: false, torchT: 0, warm: false, sheltered: false,
    kbX: 0, kbY: 0, dead: false,
  };
}

export function playerSpeed(G) {
  const p = G.player;
  let s = 196;
  if (p.sprinting && p.stamina > 2 && p.thirst > 0) s = 292;
  if (G.weather === "storm") s *= 0.88;
  return s;
}

export function updatePlayerMovement(G, dt) {
  const p = G.player;
  if (p.dead) return;
  let mx = 0, my = 0;
  if (G.keys["arrowleft"] || G.keys["a"]) mx -= 1;
  if (G.keys["arrowright"] || G.keys["d"]) mx += 1;
  if (G.keys["arrowup"] || G.keys["w"]) my -= 1;
  if (G.keys["arrowdown"] || G.keys["s"]) my += 1;
  const len = Math.hypot(mx, my);
  p.moving = len > 0;
  p.sprinting = !!(G.keys["shift"]) && p.moving;
  if (p.moving) {
    mx /= len; my /= len;
    p.aimX = mx; p.aimY = my;
    if (mx !== 0) p.face = mx > 0 ? 1 : -1;
    const sp = playerSpeed(G);
    p.vx = mx * sp;
    p.vy = my * sp * 0.82;
    p.walkPh += dt * (p.sprinting ? 13 : 9.5);
    p.stepT -= dt;
    if (p.stepT <= 0) { p.stepT = p.sprinting ? 0.2 : 0.3; spawnFootstepDust(G, p.x, p.y + 4); }
    if (p.sprinting && p.stamina > 2 && p.thirst > 0) p.stamina = Math.max(0, p.stamina - dt * 16);
  } else {
    p.vx = 0; p.vy = 0;
    p.stamina = Math.min(100, p.stamina + dt * 14);
  }
  // Aim priority: movement keys first; the pointer only while it is
  // actively moving (a parked cursor must not trap keyboard fighters);
  // otherwise the nearest threat in reach, else the facing stays.
  const mouseFresh = G.mouse.active && (G.time - (G.mouse.lastMoveT || 0)) < 2.0;
  if (!p.moving && mouseFresh) {
    const wx = G.cam.x + G.mouse.x / G.zoom;
    const wy = G.cam.y + G.mouse.y / G.zoom;
    const dx = wx - p.x, dy = wy - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 24) { p.aimX = dx / d; p.aimY = dy / d; if (Math.abs(dx) > 8) p.face = dx > 0 ? 1 : -1; }
  } else if (!p.moving) {
    let threat = null, threatD = 190;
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
  p.x += (p.vx + p.kbX) * dt;
  p.y += (p.vy + p.kbY) * dt;
  p.kbX *= Math.pow(0.001, dt);
  p.kbY *= Math.pow(0.001, dt);
  resolvePlayerCollisions(G);
  if (!islandContains(p.x, p.y, 26)) {
    // Slide back inside the island rim.
    const cx = 1200, cy = 800;
    const dx = p.x - cx, dy = p.y - cy;
    const d = Math.hypot(dx / 1.5, dy) || 1;
    p.x -= dx / d * dt * 220;
    p.y -= dy / d * dt * 220;
    if (!islandContains(p.x, p.y, 26)) { p.x = cx + dx * 0.94; p.y = cy + dy * 0.94; }
  }
  const pondDx = (p.x - POND.x) / (POND.rx + 6);
  const pondDy = (p.y - POND.y) / (POND.ry + 6);
  if (pondDx * pondDx + pondDy * pondDy < 1) {
    p.x += (pondDx > 0 ? 1 : -1) * dt * 160;
    p.y += (pondDy > 0 ? 1 : -1) * dt * 160;
  }
  p.swingT = Math.max(0, p.swingT - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);
  p.eatT = Math.max(0, p.eatT - dt);
  p.drinkT = Math.max(0, p.drinkT - dt);
  p.attackCd = Math.max(0, p.attackCd - dt);
  p.gatherCd = Math.max(0, p.gatherCd - dt);
  if (p.torchT > 0) p.torchT = Math.max(0, p.torchT - dt);
}

export function resolvePlayerCollisions(G) {
  const p = G.player;
  const blockers = [];
  for (const t of G.trees) if (!t.felled) blockers.push({ x: t.x, y: t.y, r: 17 });
  for (const r of G.rocks) blockers.push({ x: r.x, y: r.y, r: 24 });
  for (const s of G.shelters) blockers.push({ x: s.x - 44, y: s.y, r: 10 }, { x: s.x + 44, y: s.y, r: 10 });
  for (const b of blockers) {
    const dx = p.x - b.x, dy = (p.y - b.y) * 1.4;
    const d = Math.hypot(dx, dy);
    const min = b.r + 13;
    if (d > 0 && d < min) {
      p.x += (dx / d) * (min - d);
      p.y += (dy / d) * (min - d) * 0.7;
    }
  }
  for (const w of G.walls) {
    if (w.hp <= 0) continue;
    const hw = w.w / 2 + 12, hh = w.h / 2 + 8;
    if (Math.abs(p.x - w.x) < hw && Math.abs(p.y - w.y) < hh) {
      const pushX = hw - Math.abs(p.x - w.x);
      const pushY = hh - Math.abs(p.y - w.y);
      if (pushX < pushY) p.x += (p.x > w.x ? pushX : -pushX);
      else p.y += (p.y > w.y ? pushY : -pushY);
    }
  }
}

export function nearestWarmth(G) {
  const p = G.player;
  let warm = false;
  let sheltered = false;
  for (const f of G.fires) {
    if (f.fuel > 0 && Math.hypot(p.x - f.x, p.y - f.y) < 235) warm = true;
  }
  if (G.signalFire && G.signalFire.lit && Math.hypot(p.x - G.signalFire.x, p.y - G.signalFire.y) < 300) warm = true;
  if (p.torchT > 0) warm = true;
  for (const s of G.shelters) {
    if (Math.abs(p.x - s.x) < 62 && p.y > s.y - 46 && p.y < s.y + 30) sheltered = true;
  }
  p.warm = warm;
  p.sheltered = sheltered;
  return { warm, sheltered };
}

export function updatePlayerStats(G, dt) {
  const p = G.player;
  if (p.dead) return;
  const night = isNightHour(G.hour);
  p.hunger = Math.max(0, p.hunger - dt * (100 / 210));
  p.thirst = Math.max(0, p.thirst - dt * (100 / 165));
  if (p.hunger <= 0) p.hp -= dt * 1.5;
  if (p.thirst <= 0) p.stamina = Math.max(0, p.stamina - dt * 9);
  const { warm, sheltered } = nearestWarmth(G);
  if (night && !warm && !sheltered) {
    p.hp -= dt * (G.weather === "storm" ? 1.15 : 0.42);
    p.coldT = (p.coldT || 0) + dt;
  } else {
    p.coldT = 0;
  }
  if ((G.weather === "rain" || G.weather === "storm") && !sheltered && !warm) {
    p.hp -= dt * 0.22;
  }
  if (sheltered && warm && p.hunger > 25 && p.thirst > 25) {
    p.hp = Math.min(100, p.hp + dt * 1.1); // rest by the fire heals
  } else if (warm && p.hunger > 40 && p.thirst > 40) {
    p.hp = Math.min(100, p.hp + dt * 0.35);
  }
  if (p.hp <= 0) {
    p.hp = 0;
    p.dead = true;
    G.over = true;
    G.won = false;
    G.endReason = p.hunger <= 0 ? "Starved on the island." : night && !warm ? "The cold night took him." : "The island claimed another castaway.";
  }
}

export function eatBestFood(G) {
  const p = G.player;
  if (p.dead || p.eatT > 0.2) return false;
  if (G.inv.cookedMeat > 0) {
    G.inv.cookedMeat--;
    p.hunger = Math.min(100, p.hunger + 46);
    p.hp = Math.min(100, p.hp + 6);
    p.eatT = 0.7;
    spawnPickupPopup(G, p.x, p.y, "Cooked meat +46", "#ffd9a8");
    playEat();
    return true;
  }
  if (G.inv.berries > 0) {
    G.inv.berries--;
    p.hunger = Math.min(100, p.hunger + 16);
    p.thirst = Math.min(100, p.thirst + 5);
    p.eatT = 0.55;
    spawnPickupPopup(G, p.x, p.y, "Berries +16", "#ffb3c2");
    playEat();
    return true;
  }
  spawnPickupPopup(G, p.x, p.y, "No food! Gather berries", "#ff9d8a");
  return false;
}

export function drinkWater(G, source) {
  const p = G.player;
  p.thirst = 100;
  p.drinkT = 0.6;
  spawnPickupPopup(G, p.x, p.y, source === "collector" ? "Rain water!" : "Fresh water!", "#a8dcff");
  playDrink();
}

export function hurtPlayer(G, amount, fromX, fromY) {
  const p = G.player;
  if (p.dead || p.hurtT > 0.35) return;
  p.hp -= amount;
  p.hurtT = 0.6;
  const dx = p.x - fromX, dy = p.y - fromY;
  const d = Math.hypot(dx, dy) || 1;
  p.kbX = (dx / d) * 260;
  p.kbY = (dy / d) * 200;
  G.hurtVignette = 1;
  G.shake = Math.min(16, G.shake + 7);
}

export function playerFrameIndex(G) {
  const p = G.player;
  if (p.hurtT > 0.3) return 5;
  if (p.eatT > 0) return 6;
  // Rescue moment: the raised-axe pose reads as triumph at the boat.
  if (p.waving) return 3;
  if (p.swingT > 0) return p.swingKind === "spear" ? 4 : 3;
  if (p.moving) return (Math.floor(p.walkPh / Math.PI) % 2 === 0) ? 1 : 2;
  return 0;
}

export function drawPlayer(G, ctx) {
  const p = G.player;
  ctx.save();
  ctx.fillStyle = "rgba(20,40,16,0.3)";
  ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + 6, 22, 7, 0, 0, Math.PI * 2); ctx.fill();
  const frames = Art.survivorFrames;
  const frameIdx = playerFrameIndex(G);
  const frame = frames ? frames[frameIdx] : null;
  if (frame) {
    if (p.hurtT > 0.3) ctx.filter = "brightness(1.7) saturate(0.4)";
    // Scale by the idle frame so the body never pops between poses;
    // the spear thrust anchors on the body, not the frame center,
    // so the tip reaches its target instead of shifting the man.
    const refH = frames[0] ? frames[0].height : frame.height;
    const anchor = frameIdx === 4 ? 0.3 : 0.5;
    drawSpriteAtFeet(ctx, frame, p.x, p.y + 8, 148, refH, p.face < 0, anchor);
    ctx.filter = "none";
    if (p.torchT > 0) drawHeldTorch(G, ctx, p.x + p.face * 34, p.y - 46);
    ctx.restore();
    return;
  }
  drawCastawayByHand(G, ctx);
  ctx.restore();
}

function drawHeldTorch(G, ctx, x, y) {
  ctx.save();
  ctx.strokeStyle = "#6e4a26";
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x, y + 14); ctx.lineTo(x, y - 8); ctx.stroke();
  const flick = Math.sin(G.time * 17) * 1.6;
  const grad = ctx.createRadialGradient(x, y - 13, 1.5, x, y - 13, 13);
  grad.addColorStop(0, "#fff3a6");
  grad.addColorStop(0.45, "#ffb347");
  grad.addColorStop(0.8, "#ff7a26");
  grad.addColorStop(1, "rgba(255,90,30,0)");
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.ellipse(x + flick * 0.3, y - 13, 6.5, 11 + flick, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Code-drawn fallback survivor, ~124px tall: teal shirt, khaki shorts,
// orange backpack, walk cycle, axe chop, spear thrust, eat, hurt flash.
export function drawCastawayByHand(G, ctx) {
  const p = G.player;
  const hurt = p.hurtT > 0.3;
  const skin = hurt ? "#ffb0a0" : "#c98a5e";
  const shirt = hurt ? "#ff8a7a" : "#1f8a8a";
  ctx.translate(p.x, p.y);
  ctx.scale(p.face * 1.6, 1.6);
  const bob = p.moving ? Math.abs(Math.sin(p.walkPh)) * 3 : Math.sin(G.time * 2) * 0.8;
  const legSwing = p.moving ? Math.sin(p.walkPh) * 9 : 0;
  ctx.translate(0, -bob);
  // Legs + feet.
  ctx.strokeStyle = skin;
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-3, -26); ctx.lineTo(-3 + legSwing, -3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, -26); ctx.lineTo(4 - legSwing, -3); ctx.stroke();
  // Shorts.
  ctx.fillStyle = "#b8a05e";
  ctx.fillRect(-9, -38, 18, 15);
  ctx.fillStyle = "#9a8448";
  ctx.fillRect(-9, -38, 18, 4);
  // Torso (torn teal shirt).
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.moveTo(-10, -38); ctx.lineTo(-11, -62); ctx.quadraticCurveTo(0, -67, 11, -62); ctx.lineTo(10, -38); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(-11, -62, 5, 24);
  // Backpack behind.
  ctx.fillStyle = "#d97c2b";
  ctx.fillRect(-19, -63, 9, 24);
  ctx.fillStyle = "#b85f1c";
  ctx.fillRect(-19, -63, 9, 6);
  // Back arm.
  ctx.strokeStyle = skin;
  ctx.lineWidth = 6;
  const backArm = p.moving ? Math.sin(p.walkPh) * 5 : 0;
  ctx.beginPath(); ctx.moveTo(-8, -60); ctx.lineTo(-13, -44 + backArm); ctx.stroke();
  // Head: sun-tanned, dark hair, headband.
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(1, -72, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3a2a1a";
  ctx.beginPath(); ctx.arc(0, -76, 9.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillRect(-9, -78, 19, 4);
  ctx.fillStyle = "#e33e4e";
  ctx.fillRect(-9, -75, 19, 2.6);
  ctx.fillStyle = "#2a1c10";
  ctx.beginPath(); ctx.arc(5.5, -71, 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#8a5a36";
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(4, -66, 3, 0.2, 1.6); ctx.stroke();
  // Front arm + tool by action.
  ctx.strokeStyle = skin;
  ctx.lineWidth = 6.5;
  if (p.eatT > 0) {
    ctx.beginPath(); ctx.moveTo(9, -60); ctx.lineTo(12, -50); ctx.lineTo(6, -66); ctx.stroke();
    ctx.fillStyle = "#a85b2a";
    ctx.beginPath(); ctx.ellipse(5, -68, 5, 3.4, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f2e6cf";
    ctx.fillRect(9, -66, 3, 2);
  } else if (p.swingT > 0 && p.swingKind === "spear") {
    const ext = Math.sin((0.32 - p.swingT) / 0.32 * Math.PI) * 26;
    ctx.beginPath(); ctx.moveTo(9, -60); ctx.lineTo(16 + ext * 0.5, -54); ctx.stroke();
    ctx.strokeStyle = "#7c5326";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-6, -46); ctx.lineTo(34 + ext, -56); ctx.stroke();
    ctx.fillStyle = "#cfd6dd";
    ctx.beginPath(); ctx.moveTo(34 + ext, -60); ctx.lineTo(48 + ext, -56); ctx.lineTo(34 + ext, -52); ctx.closePath(); ctx.fill();
  } else if (p.swingT > 0) {
    const t = (0.34 - p.swingT) / 0.34;
    const ang = -2.2 + t * 2.6;
    const hx = 10 + Math.cos(ang) * 16;
    const hy = -58 + Math.sin(ang) * 16;
    ctx.beginPath(); ctx.moveTo(9, -60); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = "#7c5326";
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(hx - Math.cos(ang) * 6, hy - Math.sin(ang) * 6); ctx.lineTo(hx + Math.cos(ang) * 20, hy + Math.sin(ang) * 20); ctx.stroke();
    ctx.fillStyle = "#9aa3ad";
    const ax = hx + Math.cos(ang) * 20, ay = hy + Math.sin(ang) * 20;
    ctx.beginPath(); ctx.moveTo(ax, ay - 8); ctx.lineTo(ax + 9, ay); ctx.lineTo(ax, ay + 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(10, -58, 30, ang - 0.7, ang); ctx.stroke();
  } else if (p.waving) {
    const wave = Math.sin(G.time * 7) * 7;
    ctx.beginPath(); ctx.moveTo(9, -60); ctx.lineTo(16, -74); ctx.lineTo(13 + wave, -88); ctx.stroke();
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(13 + wave, -89, 3.6, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.beginPath(); ctx.moveTo(9, -60); ctx.lineTo(15, -44 - backArm); ctx.stroke();
    if (p.hasSpear) {
      ctx.strokeStyle = "#7c5326";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(15, -44); ctx.lineTo(24, -84); ctx.stroke();
      ctx.fillStyle = "#cfd6dd";
      ctx.beginPath(); ctx.moveTo(21, -84); ctx.lineTo(26, -96); ctx.lineTo(28, -83); ctx.closePath(); ctx.fill();
    } else if (p.hasAxe) {
      ctx.strokeStyle = "#7c5326";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(13, -38); ctx.lineTo(19, -56); ctx.stroke();
      ctx.fillStyle = "#9aa3ad";
      ctx.beginPath(); ctx.moveTo(19, -62); ctx.lineTo(28, -56); ctx.lineTo(19, -50); ctx.closePath(); ctx.fill();
    }
  }
  if (p.torchT > 0) {
    ctx.save();
    ctx.scale(p.face, 1);
    drawHeldTorch(G, ctx, p.face * 20, -52);
    ctx.restore();
  }
  if (hurt) {
    ctx.fillStyle = "rgba(255,60,40,0.35)";
    ctx.beginPath(); ctx.arc(0, -48, 26, 0, Math.PI * 2); ctx.fill();
  }
}
