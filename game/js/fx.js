// fx.js — particles, popups, damage numbers, screen shake: the "feel" layer.
export function spawnParticles(G, x, y, count, opts) {
  const o = opts || {};
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = (o.speed || 90) * (0.35 + Math.random() * 0.9);
    G.particles.push({
      x: x, y: y,
      vx: Math.cos(a) * sp + (o.vx || 0),
      vy: Math.sin(a) * sp * 0.7 + (o.vy || 0),
      life: 0, maxLife: (o.life || 0.55) * (0.6 + Math.random() * 0.8),
      size: (o.size || 4) * (0.6 + Math.random() * 0.9),
      color: o.color || "#ffd76a",
      gravity: o.gravity || 0,
      kind: o.kind || "dot",
      rot: Math.random() * Math.PI,
    });
  }
  if (G.particles.length > 900) G.particles.splice(0, G.particles.length - 900);
}

export function spawnWoodChips(G, x, y, dirX) {
  spawnParticles(G, x, y, 9, { color: "#b07a3f", speed: 150, gravity: 420, kind: "chip", size: 5, vx: dirX * 60 });
  spawnParticles(G, x, y, 4, { color: "#7c5326", speed: 90, gravity: 420, kind: "chip", size: 4 });
}

export function spawnStoneSparks(G, x, y) {
  spawnParticles(G, x, y, 8, { color: "#e8e4d8", speed: 170, gravity: 300, size: 3 });
  spawnParticles(G, x, y, 4, { color: "#ffd76a", speed: 210, gravity: 200, size: 2.5 });
}

export function spawnHitSparks(G, x, y) {
  spawnParticles(G, x, y, 10, { color: "#fff3a6", speed: 240, size: 3.5 });
  spawnParticles(G, x, y, 6, { color: "#ff9d45", speed: 170, size: 3 });
}

export function spawnBloodPuff(G, x, y) {
  spawnParticles(G, x, y, 7, { color: "#c93b3b", speed: 110, gravity: 160, size: 4 });
}

export function spawnFootstepDust(G, x, y) {
  spawnParticles(G, x, y, 2, { color: "rgba(214,196,150,0.8)", speed: 26, life: 0.4, size: 5, vy: -12 });
}

export function spawnFireEmbers(G, x, y) {
  spawnParticles(G, x + (Math.random() - 0.5) * 22, y - 6, 1, { color: "#ffb347", speed: 14, vy: -46, life: 0.9, size: 3 });
  if (Math.random() < 0.3) {
    spawnParticles(G, x + (Math.random() - 0.5) * 16, y - 16, 1, { color: "rgba(120,120,130,0.55)", speed: 8, vy: -30, life: 1.6, size: 7, kind: "smoke" });
  }
}

export function spawnPickupPopup(G, x, y, text, color) {
  G.popups.push({ x: x, y: y - 34, text: text, color: color || "#ffe9a8", life: 0, maxLife: 1.25 });
  if (G.popups.length > 14) G.popups.shift();
}

export function spawnDamageNumber(G, x, y, amount, color) {
  G.dmgNums.push({ x: x + (Math.random() - 0.5) * 14, y: y - 44, text: "-" + Math.round(amount), color: color || "#ffdf6b", life: 0, maxLife: 0.85 });
  if (G.dmgNums.length > 20) G.dmgNums.shift();
}

export function addScreenShake(G, amount) {
  G.shake = Math.min(16, G.shake + amount);
}

export function updateFx(G, dt) {
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const p = G.particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) { G.particles.splice(i, 1); continue; }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += dt * 6;
  }
  for (let i = G.popups.length - 1; i >= 0; i--) {
    const p = G.popups[i];
    p.life += dt;
    p.y -= dt * 34;
    if (p.life >= p.maxLife) G.popups.splice(i, 1);
  }
  for (let i = G.dmgNums.length - 1; i >= 0; i--) {
    const d = G.dmgNums[i];
    d.life += dt;
    d.y -= dt * 52;
    if (d.life >= d.maxLife) G.dmgNums.splice(i, 1);
  }
  G.shake = Math.max(0, G.shake - dt * 34);
  G.hurtVignette = Math.max(0, G.hurtVignette - dt * 1.6);
}

export function drawFx(G, ctx) {
  for (const p of G.particles) {
    const a = 1 - p.life / p.maxLife;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    if (p.kind === "chip") {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    } else if (p.kind === "smoke") {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 + p.life), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // Floating text keeps a fixed screen size at any camera zoom, and
  // is clamped inside the 1280x720 frame so numerals never clip.
  const inv = 1 / (G.zoom || 1);
  const clampToFrame = (wx, wy) => {
    const sx = Math.max(56, Math.min(1224, (wx - G.cam.x) * G.zoom));
    const sy = Math.max(44, Math.min(684, (wy - G.cam.y) * G.zoom));
    return { x: G.cam.x + sx / G.zoom, y: G.cam.y + sy / G.zoom };
  };
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "bold 21px 'Trebuchet MS', Verdana, sans-serif";
  for (const p of G.popups) {
    const a = 1 - p.life / p.maxLife;
    const at = clampToFrame(p.x, p.y);
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(inv, inv);
    ctx.globalAlpha = Math.min(1, a * 1.6);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(43,28,10,0.9)";
    ctx.strokeText(p.text, 0, 0);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, 0, 0);
    ctx.restore();
  }
  ctx.font = "bold 24px 'Trebuchet MS', Verdana, sans-serif";
  for (const d of G.dmgNums) {
    const a = 1 - d.life / d.maxLife;
    const at = clampToFrame(d.x, d.y);
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(inv, inv);
    ctx.globalAlpha = Math.min(1, a * 1.8);
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(43,10,10,0.9)";
    ctx.strokeText(d.text, 0, 0);
    ctx.fillStyle = d.color;
    ctx.fillText(d.text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}
