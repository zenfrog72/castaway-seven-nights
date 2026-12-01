// creatures.js — wolf pack, bramble boar, rabbits: two threats, two counters.
import { Art, drawSpriteAtFeet } from "./art.js";
import { isNightHour, islandContains } from "./world.js";
import { hurtPlayer } from "./player.js";
import { spawnBloodPuff, spawnDamageNumber, spawnHitSparks, spawnPickupPopup } from "./fx.js";
import { playWolfGrowl, playBoarSnort, playHit, playHurt, playPickup } from "./audio.js";

export function lightRadiusAt(G, x, y) {
  let r = 0;
  for (const f of G.fires) {
    if (f.fuel > 0) {
      const d = Math.hypot(x - f.x, y - f.y);
      r = Math.max(r, 235 - d);
    }
  }
  if (G.signalFire && G.signalFire.lit) {
    r = Math.max(r, 300 - Math.hypot(x - G.signalFire.x, y - G.signalFire.y));
  }
  if (G.player.torchT > 0) r = Math.max(r, 155 - Math.hypot(x - G.player.x, y - G.player.y));
  return r;
}

export function playerInFirelight(G) {
  return lightRadiusAt(G, G.player.x, G.player.y) > 0;
}

export function spawnWolfPack(G) {
  const count = 2 + Math.min(2, Math.floor(G.day / 2));
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random();
    G.wolves.push({
      x: G.player.x + Math.cos(a) * 520,
      y: G.player.y + Math.sin(a) * 380,
      vx: 0, vy: 0, face: 1, hp: 42, maxHp: 42,
      state: "circle", orbitA: a, lungeT: 0, biteCd: 0, growlT: Math.random() * 3,
      runPh: Math.random() * 9, hurtT: 0, kbX: 0, kbY: 0, dead: false, flee: false,
    });
  }
  playWolfGrowl();
}

export function spawnBoar(G) {
  const a = Math.random() * Math.PI * 2;
  G.boars.push({
    x: G.player.x + Math.cos(a) * 640,
    y: G.player.y + Math.sin(a) * 420,
    vx: 0, vy: 0, face: 1, hp: 70, maxHp: 70,
    state: "wander", wanderT: 0, telegraphT: 0, chargeT: 0, chargeDx: 0, chargeDy: 0,
    restT: 0, runPh: 0, hurtT: 0, kbX: 0, kbY: 0, dead: false, snortT: 0,
  });
}

export function spawnRabbits(G) {
  G.rabbits = [];
  for (let i = 0; i < 5; i++) {
    G.rabbits.push({
      x: 400 + Math.random() * 1600, y: 300 + Math.random() * 1000,
      vx: 0, vy: 0, face: 1, hp: 10, state: "nibble", hopT: Math.random() * 2,
      runPh: Math.random() * 9, dead: false, respawnT: 0,
    });
  }
}

function blockedByWall(G, x, y, r) {
  for (const w of G.walls) {
    if (w.hp <= 0) continue;
    if (Math.abs(x - w.x) < w.w / 2 + r && Math.abs(y - w.y) < w.h / 2 + r) return w;
  }
  return null;
}

function moveCreature(G, c, dt, speed) {
  const nx = c.x + (c.vx + c.kbX) * dt;
  const ny = c.y + (c.vy + c.kbY) * dt;
  if (!blockedByWall(G, nx, c.y, 16)) c.x = nx;
  if (!blockedByWall(G, c.x, ny, 16)) c.y = ny;
  c.kbX *= Math.pow(0.001, dt);
  c.kbY *= Math.pow(0.001, dt);
  if (!islandContains(c.x, c.y, 20)) {
    c.x += (1200 - c.x) * dt * 0.6;
    c.y += (800 - c.y) * dt * 0.6;
  }
  if (Math.abs(c.vx) > 4) c.face = c.vx > 0 ? 1 : -1;
  c.runPh += dt * (Math.hypot(c.vx, c.vy) > 10 ? 11 : 2);
}

export function updateWolves(G, dt) {
  const p = G.player;
  const night = isNightHour(G.hour);
  for (let i = G.wolves.length - 1; i >= 0; i--) {
    const w = G.wolves[i];
    if (w.dead) { G.wolves.splice(i, 1); continue; }
    w.hurtT = Math.max(0, w.hurtT - dt);
    w.biteCd = Math.max(0, w.biteCd - dt);
    w.growlT -= dt;
    if (w.growlT <= 0) { w.growlT = 3.5 + Math.random() * 3; if (Math.hypot(p.x - w.x, p.y - w.y) < 520) playWolfGrowl(); }
    if (!night) w.flee = true;
    const dx = p.x - w.x, dy = p.y - w.y;
    const dist = Math.hypot(dx, dy) || 1;
    const inLight = playerInFirelight(G);
    if (w.flee) {
      w.vx = (-dx / dist) * 260;
      w.vy = (-dy / dist) * 200;
      if (dist > 900) { G.stats.wolvesDriven++; G.wolves.splice(i, 1); continue; }
    } else if (w.state === "lunge") {
      w.lungeT -= dt;
      if (w.lungeT <= 0) w.state = "circle";
      if (dist < 46 && w.biteCd <= 0) {
        hurtPlayer(G, 9, w.x, w.y);
        playHurt();
        w.biteCd = 1.1;
        w.state = "circle";
        w.orbitA += 1.4;
      }
    } else if (inLight) {
      // Wolves fear firelight: circle just beyond the light's edge.
      w.orbitA += dt * 0.55;
      const edge = 300;
      const tx = p.x + Math.cos(w.orbitA) * edge;
      const ty = p.y + Math.sin(w.orbitA) * edge * 0.78;
      const tdx = tx - w.x, tdy = ty - w.y;
      const td = Math.hypot(tdx, tdy) || 1;
      const sp = Math.min(210, td * 2.2);
      w.vx = (tdx / td) * sp;
      w.vy = (tdy / td) * sp * 0.82;
      if (lightRadiusAt(G, w.x, w.y) > 30) {
        w.vx += (-dx / dist) * 160;
        w.vy += (-dy / dist) * 120;
      }
    } else {
      // No fire: stalk, then lunge.
      w.orbitA += dt * 0.9;
      if (dist > 150) {
        w.vx = (dx / dist) * 235;
        w.vy = (dy / dist) * 195;
      } else if (dist > 92) {
        const tx = p.x + Math.cos(w.orbitA) * 120;
        const ty = p.y + Math.sin(w.orbitA) * 95;
        w.vx = (tx - w.x) * 2.4;
        w.vy = (ty - w.y) * 2.0;
      } else {
        w.state = "lunge";
        w.lungeT = 0.42;
        w.vx = (dx / dist) * 430;
        w.vy = (dy / dist) * 340;
        playWolfGrowl();
      }
    }
    moveCreature(G, w, dt);
  }
}

export function updateBoars(G, dt) {
  const p = G.player;
  for (let i = G.boars.length - 1; i >= 0; i--) {
    const b = G.boars[i];
    if (b.dead) { G.boars.splice(i, 1); continue; }
    b.hurtT = Math.max(0, b.hurtT - dt);
    const dx = p.x - b.x, dy = p.y - b.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (b.state === "wander") {
      b.wanderT -= dt;
      if (b.wanderT <= 0) {
        b.wanderT = 2 + Math.random() * 3;
        const a = Math.random() * Math.PI * 2;
        b.vx = Math.cos(a) * 46;
        b.vy = Math.sin(a) * 34;
      }
      if (dist < 270 && !p.dead) {
        b.state = "telegraph";
        b.telegraphT = 0.75;
        b.vx = 0; b.vy = 0;
        b.face = dx > 0 ? 1 : -1;
        playBoarSnort();
      }
    } else if (b.state === "telegraph") {
      b.telegraphT -= dt;
      b.face = dx > 0 ? 1 : -1;
      b.chargeDx = dx / dist;
      b.chargeDy = dy / dist;
      if (b.telegraphT <= 0) {
        b.state = "charge";
        b.chargeT = 0.85;
        b.vx = b.chargeDx * 460;
        b.vy = b.chargeDy * 360;
        playBoarSnort();
      }
    } else if (b.state === "charge") {
      b.chargeT -= dt;
      const wall = blockedByWall(G, b.x + b.vx * dt * 2, b.y + b.vy * dt * 2, 22);
      if (wall) {
        wall.hp -= 16;
        G.stats.boarsRepelled++;
        G.shake = Math.min(16, G.shake + 6);
        spawnHitSparks(G, wall.x, wall.y - 14);
        spawnDamageNumber(G, wall.x, wall.y - 20, 16, "#ffb38a");
        playHit();
        if (wall.hp <= 0) spawnPickupPopup(G, wall.x, wall.y, "Palisade smashed!", "#ff9d8a");
        b.state = "rest";
        b.restT = 1.5;
        b.vx = -b.chargeDx * 120;
        b.vy = -b.chargeDy * 90;
      } else if (dist < 52 && !p.dead) {
        hurtPlayer(G, 15, b.x, b.y);
        playHurt();
        b.state = "rest";
        b.restT = 1.2;
      } else if (b.chargeT <= 0) {
        b.state = "rest";
        b.restT = 1.1;
        b.vx *= 0.2; b.vy *= 0.2;
      }
    } else if (b.state === "rest") {
      b.restT -= dt;
      b.vx *= Math.pow(0.01, dt);
      b.vy *= Math.pow(0.01, dt);
      if (b.restT <= 0) b.state = "wander";
    }
    moveCreature(G, b, dt);
  }
}

export function updateRabbits(G, dt) {
  const p = G.player;
  for (const r of G.rabbits) {
    if (r.dead) {
      r.respawnT -= dt;
      if (r.respawnT <= 0) { r.dead = false; r.hp = 10; r.x = 300 + Math.random() * 1800; r.y = 250 + Math.random() * 1100; }
      continue;
    }
    const dx = r.x - p.x, dy = r.y - p.y;
    const dist = Math.hypot(dx, dy) || 1;
    r.hopT -= dt;
    if (dist < 150) {
      r.state = "flee";
      if (r.hopT <= 0) { r.hopT = 0.42; r.vx = (dx / dist) * 240; r.vy = (dy / dist) * 180; }
    } else if (r.hopT <= 0) {
      r.state = Math.random() < 0.5 ? "nibble" : "hop";
      r.hopT = 0.8 + Math.random() * 1.4;
      if (r.state === "hop") {
        const a = Math.random() * Math.PI * 2;
        r.vx = Math.cos(a) * 130;
        r.vy = Math.sin(a) * 95;
      } else { r.vx = 0; r.vy = 0; }
    }
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    r.vx *= Math.pow(0.02, dt);
    r.vy *= Math.pow(0.02, dt);
    if (Math.abs(r.vx) > 6) r.face = r.vx > 0 ? 1 : -1;
    r.runPh += dt * 10;
    if (!islandContains(r.x, r.y, 30)) { r.x += (1200 - r.x) * dt; r.y += (800 - r.y) * dt; }
  }
}

export function damageCreature(G, c, amount, kind) {
  c.hp -= amount;
  c.hurtT = 0.35;
  const p = G.player;
  const dx = c.x - p.x, dy = c.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  c.kbX = (dx / d) * 300;
  c.kbY = (dy / d) * 220;
  spawnHitSparks(G, c.x, c.y - 26);
  spawnBloodPuff(G, c.x, c.y - 22);
  spawnDamageNumber(G, c.x, c.y - 26, amount);
  playHit();
  if (c.hp <= 0 && !c.dead) {
    c.dead = true;
    if (kind === "wolf") {
      G.inv.rawMeat += 2;
      spawnPickupPopup(G, c.x, c.y, "+2 Raw Meat", "#ffb3a8");
      G.kills.wolves++;
      G.stats.wolvesDriven++;
    } else if (kind === "boar") {
      G.inv.rawMeat += 3;
      spawnPickupPopup(G, c.x, c.y, "+3 Raw Meat", "#ffb3a8");
      G.kills.boars++;
      G.stats.boarsRepelled++;
    } else {
      G.inv.rawMeat += 1;
      spawnPickupPopup(G, c.x, c.y, "+1 Raw Meat", "#ffb3a8");
      c.respawnT = 50;
      G.kills.rabbits++;
    }
    playPickup();
  }
}

export function drawWolf(G, ctx, w) {
  ctx.save();
  ctx.fillStyle = "rgba(15,25,14,0.32)";
  ctx.beginPath(); ctx.ellipse(w.x + 4, w.y + 7, 46, 10, 0, 0, Math.PI * 2); ctx.fill();
  const frames = Art.wolfFrames;
  let idx = 4;
  if (w.state === "lunge") idx = 3;
  else if (Math.hypot(w.vx, w.vy) > 30) idx = Math.floor(w.runPh / 2.2) % 3;
  const frame = frames ? frames[idx] : null;
  if (frame) {
    if (w.hurtT > 0.15) ctx.filter = "brightness(1.8) saturate(0.3)";
    const refH = frames[4] ? frames[4].height : frame.height;
    drawSpriteAtFeet(ctx, frame, w.x, w.y + 10, 146, refH, w.face < 0);
    ctx.filter = "none";
    drawGlowingEyes(G, ctx, w.x + w.face * 46, w.y - 72);
    ctx.restore();
    return;
  }
  drawWolfByHand(G, ctx, w);
  ctx.restore();
}

function drawGlowingEyes(G, ctx, x, y) {
  if (!isNightHour(G.hour)) return;
  ctx.save();
  ctx.fillStyle = "#ffd76a";
  ctx.shadowColor = "#ffb347";
  ctx.shadowBlur = 9;
  ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.arc(x + 8, y + 1, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Code-drawn fallback wolf: long lean body, ~130px nose-to-tail.
export function drawWolfByHand(G, ctx, w) {
  const running = Math.hypot(w.vx, w.vy) > 30;
  const ph = w.runPh;
  ctx.translate(w.x, w.y);
  ctx.scale(w.face * 1.48, 1.48);
  const hurt = w.hurtT > 0.15;
  const fur = hurt ? "#d8c8c0" : "#87919d";
  const furDark = hurt ? "#b8a89e" : "#646f7c";
  ctx.strokeStyle = furDark;
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  const legA = running ? Math.sin(ph) * 16 : 0;
  const legB = running ? Math.sin(ph + Math.PI) * 16 : 0;
  const lungeStretch = w.state === "lunge" ? 8 : 0;
  ctx.beginPath(); ctx.moveTo(-26, -22); ctx.lineTo(-26 + legB, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(24, -22); ctx.lineTo(24 + legA, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-16, -22); ctx.lineTo(-16 + legA, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(34, -22); ctx.lineTo(34 + legB, 0); ctx.stroke();
  // Tail.
  ctx.strokeStyle = fur;
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(-38, -34); ctx.quadraticCurveTo(-56, -38, -62, -26 + Math.sin(ph * 0.6) * 4); ctx.stroke();
  // Body.
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.ellipse(0, -32, 44 + lungeStretch, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = furDark;
  ctx.beginPath(); ctx.ellipse(-4, -40, 34, 10, 0, Math.PI, Math.PI * 2); ctx.fill();
  // Pale rim light along the back so the wolf separates from dark
  // ground and from the boar at small sizes.
  ctx.strokeStyle = "rgba(225,238,255,0.65)";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, -32, 44 + lungeStretch, 17, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.fillStyle = "#aeb8c2";
  ctx.beginPath(); ctx.ellipse(6, -24, 26, 8, 0, 0, Math.PI); ctx.fill();
  // Head with snarl when lunging.
  const hx = 46 + lungeStretch, hy = -42;
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.ellipse(hx, hy, 15, 11, 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = furDark;
  ctx.beginPath(); ctx.moveTo(hx - 8, hy - 8); ctx.lineTo(hx - 4, hy - 20); ctx.lineTo(hx + 2, hy - 9); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(hx + 4, hy - 9); ctx.lineTo(hx + 10, hy - 19); ctx.lineTo(hx + 13, hy - 7); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#98a3ae";
  ctx.beginPath(); ctx.ellipse(hx + 14, hy + 3, 10, 6, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#2a2f36";
  ctx.beginPath(); ctx.arc(hx + 22, hy + 2, 3, 0, Math.PI * 2); ctx.fill();
  if (w.state === "lunge" || !running) {
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(hx + 8 + i * 5, hy + 7);
      ctx.lineTo(hx + 10 + i * 5, hy + 13);
      ctx.lineTo(hx + 12 + i * 5, hy + 7);
      ctx.closePath(); ctx.fill();
    }
  }
  drawGlowingEyes(G, ctx, hx + 2, hy - 2);
  ctx.fillStyle = "#ffd76a";
  ctx.beginPath(); ctx.arc(hx + 4, hy - 2, 2.4, 0, Math.PI * 2); ctx.fill();
}

export function drawBoar(G, ctx, b) {
  ctx.save();
  ctx.fillStyle = "rgba(15,25,14,0.34)";
  ctx.beginPath(); ctx.ellipse(b.x + 4, b.y + 7, 48, 11, 0, 0, Math.PI * 2); ctx.fill();
  const frames = Art.boarFrames;
  let idx = 4;
  if (b.state === "charge") idx = 2;
  else if (b.state === "telegraph") idx = 3;
  else if (Math.hypot(b.vx, b.vy) > 24) idx = Math.floor(b.runPh / 2.4) % 2;
  const frame = frames ? frames[idx] : null;
  if (frame) {
    const refH = frames[4] ? frames[4].height : frame.height;
    if (b.hurtT > 0.15) {
      ctx.filter = "brightness(1.8) saturate(0.3)";
    } else if (isNightHour(G.hour) || G.weather === "storm") {
      // Warm rim pass toward the survivor's firelight, so the dark
      // boar keeps its own silhouette against night ground.
      ctx.save();
      ctx.globalAlpha = 0.38;
      ctx.filter = "brightness(2.1) saturate(0.5) sepia(0.35)";
      const rimSide = G.player.x > b.x ? 2 : -2;
      drawSpriteAtFeet(ctx, frame, b.x + rimSide, b.y + 7, 146, refH, b.face < 0);
      ctx.restore();
    }
    drawSpriteAtFeet(ctx, frame, b.x, b.y + 10, 146, refH, b.face < 0);
    ctx.filter = "none";
    if (b.state === "telegraph") drawTelegraphMark(ctx, b);
    ctx.restore();
    return;
  }
  drawBoarByHand(G, ctx, b);
  if (b.state === "telegraph") drawTelegraphMark(ctx, b);
  ctx.restore();
}

function drawTelegraphMark(ctx, b) {
  ctx.save();
  ctx.fillStyle = "#ff5147";
  ctx.font = "bold 30px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(60,10,5,0.85)";
  ctx.strokeText("!", b.x, b.y - 92);
  ctx.fillText("!", b.x, b.y - 92);
  ctx.strokeStyle = "rgba(255,81,71,0.5)";
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.moveTo(b.x + b.face * 40, b.y - 8);
  ctx.lineTo(b.x + b.chargeDx * 210, b.y + b.chargeDy * 170 - 8);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

// Code-drawn fallback bramble boar: low, bulky, tusked, ~132px long.
export function drawBoarByHand(G, ctx, b) {
  const charging = b.state === "charge";
  const pawing = b.state === "telegraph";
  ctx.translate(b.x, b.y);
  ctx.scale(b.face * 1.48, 1.48);
  const hurt = b.hurtT > 0.15;
  const fur = hurt ? "#c9a893" : "#7d5f40";
  const furDark = hurt ? "#a8876e" : "#573f28";
  const headDrop = charging || pawing ? 10 : 0;
  const ph = b.runPh;
  ctx.strokeStyle = furDark;
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  const legA = Math.hypot(b.vx, b.vy) > 24 ? Math.sin(ph) * 13 : 0;
  const paw = pawing ? Math.abs(Math.sin(G.time * 16)) * 8 : 0;
  ctx.beginPath(); ctx.moveTo(-24, -18); ctx.lineTo(-24 - legA, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(26, -18); ctx.lineTo(26 + legA, -paw); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-12, -18); ctx.lineTo(-12 + legA, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(36, -18); ctx.lineTo(36 - legA, 0); ctx.stroke();
  // Tail curl.
  ctx.strokeStyle = furDark;
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(-46, -38, 7, 0.5, 4.6); ctx.stroke();
  // Bulky body with bristle ridge.
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.ellipse(-2, -34, 48, 24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = furDark;
  for (let i = 0; i < 9; i++) {
    const bx = -36 + i * 9;
    const by = -54 - Math.sin((i / 8) * Math.PI) * 5;
    ctx.beginPath();
    ctx.moveTo(bx, by + 8);
    ctx.lineTo(bx + 3, by - 6 - (i % 3) * 2);
    ctx.lineTo(bx + 6, by + 8);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = "rgba(255,235,200,0.22)";
  ctx.beginPath(); ctx.ellipse(-6, -44, 30, 10, 0, Math.PI, Math.PI * 2); ctx.fill();
  // Warm rim light on the bristle ridge: keeps the boar readable as
  // its own silhouette against night ground and the wolf behind it.
  ctx.strokeStyle = "rgba(255,214,150,0.7)";
  ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.ellipse(-2, -34, 48, 24, 0, Math.PI * 1.12, Math.PI * 1.9); ctx.stroke();
  // Head low, tusks forward.
  const hx = 44, hy = -30 + headDrop;
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.ellipse(hx, hy, 19, 14, 0.25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = furDark;
  ctx.beginPath(); ctx.moveTo(hx - 10, hy - 10); ctx.lineTo(hx - 6, hy - 22); ctx.lineTo(hx + 2, hy - 12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#c98a7a";
  ctx.beginPath(); ctx.ellipse(hx + 16, hy + 5, 8, 6, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#7a4a3a";
  ctx.beginPath(); ctx.arc(hx + 14, hy + 4, 1.8, 0, Math.PI * 2); ctx.arc(hx + 19, hy + 6, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#f2ead8";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(hx + 10, hy + 10); ctx.quadraticCurveTo(hx + 20, hy + 8, hx + 22, hy - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx + 4, hy + 12); ctx.quadraticCurveTo(hx + 12, hy + 11, hx + 13, hy + 1); ctx.stroke();
  ctx.fillStyle = "#ff5147";
  ctx.beginPath(); ctx.arc(hx + 2, hy - 3, 2.6, 0, Math.PI * 2); ctx.fill();
  if (pawing) {
    ctx.fillStyle = "rgba(180,150,100,0.7)";
    ctx.beginPath(); ctx.ellipse(30, 2, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawRabbit(G, ctx, r) {
  if (r.dead) return;
  ctx.save();
  ctx.fillStyle = "rgba(15,25,14,0.26)";
  ctx.beginPath(); ctx.ellipse(r.x + 2, r.y + 4, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
  const frames = Art.rabbitFrames;
  let idx = 2;
  if (r.state === "flee" || Math.hypot(r.vx, r.vy) > 30) idx = Math.floor(r.runPh / 3) % 2;
  else if (Math.hypot(G.player.x - r.x, G.player.y - r.y) < 220) idx = 3;
  const frame = frames ? frames[idx] : null;
  const hopLift = Math.hypot(r.vx, r.vy) > 30 ? Math.abs(Math.sin(r.runPh)) * 7 : 0;
  if (frame) {
    const refH = frames[2] ? frames[2].height : frame.height;
    drawSpriteAtFeet(ctx, frame, r.x, r.y + 4 - hopLift, 48, refH, r.face < 0);
    ctx.restore();
    return;
  }
  ctx.translate(r.x, r.y - hopLift);
  ctx.scale(r.face, 1);
  ctx.fillStyle = "#a97c50";
  ctx.beginPath(); ctx.ellipse(0, -12, 17, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#c49a6b";
  ctx.beginPath(); ctx.ellipse(3, -16, 11, 6, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(-16, -14, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#a97c50";
  ctx.beginPath(); ctx.arc(15, -18, 8, 0, Math.PI * 2); ctx.fill();
  const earUp = r.state !== "nibble";
  ctx.fillStyle = "#8a6238";
  ctx.beginPath(); ctx.ellipse(12, earUp ? -32 : -26, 3.4, 9, earUp ? -0.2 : -0.9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(17, earUp ? -32 : -27, 3.4, 9, earUp ? 0.25 : -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#2a1c10";
  ctx.beginPath(); ctx.arc(18, -19, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e8a0a8";
  ctx.beginPath(); ctx.arc(22, -16, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#8a6238";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-8, -5); ctx.lineTo(-12, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -5); ctx.lineTo(13, 0); ctx.stroke();
  ctx.restore();
}
