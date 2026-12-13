// Procedural canvas art: every fish, the angler, lanterns, mangroves.
// No image assets; species palettes + shapes from data/fish.js drive it all.
import { clamp } from '../engine/rng.js';

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, fill = 'rgba(8,20,32,0.82)', stroke = 'rgba(255,207,110,0.35)') {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke();
}

export function text(ctx, str, x, y, size = 16, color = '#f4ead2', align = 'left', weight = 700, font = 'Georgia, serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function shadowText(ctx, str, x, y, size, color, align = 'center', weight = 900) {
  ctx.font = `${weight} ${size}px Georgia, serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(str, x + 3, y + 4);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// Draw one fish centred at (x,y), facing dir (1 right / -1 left), size in px
// of body length. wiggle animates tail + body bend.
export function drawFish(ctx, fish, x, y, size, dir = 1, wiggle = 0, alpha = 1, silhouette = false) {
  const s = fish.shape;
  const L = size * s.len, H = size * s.h;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.globalAlpha = alpha;
  const bend = Math.sin(wiggle) * H * 0.16;
  const body = silhouette ? 'rgba(4,18,28,0.55)' : fish.body;
  const belly = silhouette ? 'rgba(4,18,28,0.35)' : fish.belly;
  const fin = silhouette ? 'rgba(4,18,28,0.5)' : fish.fin;

  // Tail fin
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, bend * 0.4);
  ctx.quadraticCurveTo(-L * (0.42 + s.tail * 0.34), -H * (0.55 + s.tail * 0.3) + bend,
    -L * (0.42 + s.tail * 0.30), bend * 1.4);
  ctx.quadraticCurveTo(-L * (0.42 + s.tail * 0.34), H * (0.55 + s.tail * 0.3) + bend,
    -L * 0.42, bend * 0.4);
  ctx.fill();
  // Dorsal fin
  ctx.beginPath();
  ctx.moveTo(-L * 0.18, -H * 0.42);
  ctx.quadraticCurveTo(L * 0.02, -H * 0.95, L * 0.22, -H * 0.40);
  ctx.quadraticCurveTo(0, -H * 0.30, -L * 0.18, -H * 0.42);
  ctx.fill();
  // Body
  const grad = ctx.createLinearGradient(0, -H / 2, 0, H / 2);
  grad.addColorStop(0, body); grad.addColorStop(0.62, body); grad.addColorStop(1, belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-L * 0.46, bend * 0.4);
  ctx.quadraticCurveTo(-L * 0.10, -H * 0.62, L * 0.30, -H * 0.34);
  ctx.quadraticCurveTo(L * 0.52, -H * 0.10, L * 0.52, 0);
  ctx.quadraticCurveTo(L * 0.52, H * 0.16, L * 0.28, H * 0.38);
  ctx.quadraticCurveTo(-L * 0.12, H * 0.60, -L * 0.46, bend * 0.4);
  ctx.fill();

  if (!silhouette) {
    ctx.save();
    ctx.clip();
    drawPattern(ctx, fish, L, H, wiggle);
    ctx.restore();
    // Pectoral fin
    ctx.fillStyle = fin;
    ctx.save();
    ctx.translate(L * 0.14, H * 0.16);
    ctx.rotate(0.5 + Math.sin(wiggle * 1.7) * 0.25);
    ctx.beginPath(); ctx.ellipse(0, H * 0.16, L * 0.07, H * 0.24, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Gill + eye + mouth
    ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = Math.max(1.5, size * 0.016);
    ctx.beginPath(); ctx.arc(L * 0.26, 0, H * 0.34, -1.1, 1.1); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(L * 0.38, -H * 0.12, Math.max(2.5, size * 0.045), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#14202a';
    ctx.beginPath(); ctx.arc(L * 0.395, -H * 0.12, Math.max(1.4, size * 0.026), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = Math.max(1.2, size * 0.014);
    ctx.beginPath(); ctx.arc(L * 0.50, H * 0.06, size * 0.045, 0.4, 2.4); ctx.stroke();
    if (fish.id === 'lantern_carp') drawCarpLantern(ctx, L, H, wiggle);
    if (fish.pattern === 'glow') drawGlowLure(ctx, fish, L, H, wiggle);
    if (fish.id === 'moon_catfish' && size > 62) drawWhiskers(ctx, L, H);
    if (fish.id === 'boot') drawBoot(ctx, L, H);
  }
  ctx.restore();
}

function drawPattern(ctx, fish, L, H, wiggle) {
  const p = fish.pattern;
  ctx.globalAlpha *= 0.85;
  if (p === 'stripe') {
    ctx.fillStyle = fish.fin;
    ctx.fillRect(-L * 0.46, -H * 0.10, L * 0.98, H * 0.20);
  } else if (p === 'bands') {
    ctx.fillStyle = fish.fin;
    for (let i = 0; i < 4; i++) {
      const bx = -L * 0.32 + i * L * 0.20;
      ctx.beginPath();
      ctx.moveTo(bx, -H * 0.55); ctx.lineTo(bx + L * 0.07, -H * 0.55);
      ctx.lineTo(bx + L * 0.03, H * 0.55); ctx.lineTo(bx - L * 0.04, H * 0.55);
      ctx.closePath(); ctx.fill();
    }
  } else if (p === 'spots' || p === 'moss') {
    ctx.fillStyle = p === 'moss' ? '#7d9a4a' : fish.fin;
    const spots = [[-0.3,-0.15],[-0.12,0.12],[0.02,-0.2],[0.16,0.05],[-0.22,0.22],[0.08,0.26],[-0.38,0.05]];
    for (const [sx, sy] of spots) {
      ctx.beginPath(); ctx.arc(sx * L, sy * H, H * (p === 'moss' ? 0.20 : 0.13), 0, Math.PI * 2); ctx.fill();
    }
    if (p === 'moss') { // root sprouts on the Root King's back
      ctx.strokeStyle = '#5d7d3a'; ctx.lineWidth = 3;
      for (const sx of [-0.25, -0.05, 0.14]) {
        ctx.beginPath(); ctx.moveTo(sx * L, -H * 0.4);
        ctx.quadraticCurveTo(sx * L + 6, -H * 0.75, sx * L + 14, -H * 0.9); ctx.stroke();
        ctx.fillStyle = '#8ab85a';
        ctx.beginPath(); ctx.ellipse(sx * L + 18, -H * 0.92, 9, 4.5, -0.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (p === 'patch') {
    ctx.fillStyle = fish.fin;
    const patches = [[-0.28,-0.12,0.20],[0.05,0.14,0.24],[0.30,-0.18,0.16],[-0.05,-0.26,0.15]];
    for (const [sx, sy, r] of patches) {
      ctx.beginPath(); ctx.ellipse(sx * L, sy * H, r * L * 0.6, r * H * 0.9, 0.4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (p === 'scales' || p === 'crystal') {
    ctx.strokeStyle = p === 'crystal' ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.20)';
    ctx.lineWidth = 1.6;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 6; col++) {
        const cx = -L * 0.36 + col * L * 0.14 + (row % 2) * L * 0.07;
        const cy = -H * 0.28 + row * H * 0.28;
        ctx.beginPath(); ctx.arc(cx, cy, H * 0.17, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      }
    }
    if (p === 'crystal') {
      ctx.fillStyle = 'rgba(210,245,255,0.9)';
      for (const sx of [-0.3, -0.1, 0.1, 0.28]) {
        ctx.beginPath();
        ctx.moveTo(sx * L - 7, -H * 0.42); ctx.lineTo(sx * L, -H * 0.85); ctx.lineTo(sx * L + 7, -H * 0.42);
        ctx.closePath(); ctx.fill();
      }
    }
  } else if (p === 'glow') {
    ctx.fillStyle = '#9fe8ff';
    for (let i = 0; i < 7; i++) {
      const gx = -L * 0.38 + i * L * 0.13;
      const pulse = 0.7 + 0.3 * Math.sin(wiggle * 2 + i);
      ctx.globalAlpha = 0.85 * pulse;
      ctx.beginPath(); ctx.arc(gx, H * 0.18, Math.max(2, H * 0.07), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 0.85;
  } else if (p === 'glass' || p === 'ribbon') {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-L * 0.44, 0); ctx.lineTo(L * 0.48, 0); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(-L * 0.44, -H * 0.30, L * 0.92, H * 0.14);
  }
}

function drawCarpLantern(ctx, L, H, wiggle) {
  // The Old Lantern Carp carries a lit paper lantern before its mouth.
  const lx = L * 0.72, ly = H * 0.10 + Math.sin(wiggle * 1.3) * 4;
  const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, H * 1.1);
  glow.addColorStop(0, 'rgba(255,190,80,0.55)'); glow.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, H * 1.1, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,20,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(L * 0.52, H * 0.05); ctx.lineTo(lx, ly - H * 0.30); ctx.stroke();
  ctx.fillStyle = '#ffb84d';
  ctx.beginPath(); ctx.ellipse(lx, ly, H * 0.30, H * 0.38, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(160,80,20,0.7)'; ctx.lineWidth = 1.4;
  for (const f of [-0.18, 0, 0.18]) {
    ctx.beginPath(); ctx.ellipse(lx, ly, Math.abs(f) * H + 2, H * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#7d3f10';
  ctx.fillRect(lx - H * 0.16, ly - H * 0.44, H * 0.32, H * 0.10);
  ctx.fillRect(lx - H * 0.16, ly + H * 0.34, H * 0.32, H * 0.10);
}

function drawGlowLure(ctx, fish, L, H, wiggle) {
  const sway = Math.sin(wiggle * 1.6) * H * 0.12;
  ctx.strokeStyle = fish.fin; ctx.lineWidth = Math.max(2, H * 0.05);
  ctx.beginPath();
  ctx.moveTo(L * 0.30, -H * 0.42);
  ctx.quadraticCurveTo(L * 0.55, -H * 0.95, L * 0.72 + sway, -H * 0.55);
  ctx.stroke();
  const gx = L * 0.72 + sway, gy = -H * 0.52;
  const glow = ctx.createRadialGradient(gx, gy, 1, gx, gy, H * 0.7);
  glow.addColorStop(0, 'rgba(160,240,255,0.9)'); glow.addColorStop(1, 'rgba(160,240,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(gx, gy, H * 0.7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8fbff';
  ctx.beginPath(); ctx.arc(gx, gy, Math.max(2.5, H * 0.09), 0, Math.PI * 2); ctx.fill();
}

function drawWhiskers(ctx, L, H) {
  ctx.strokeStyle = 'rgba(240,244,250,0.85)'; ctx.lineWidth = 2;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(L * 0.50, H * 0.08 * s);
    ctx.quadraticCurveTo(L * 0.85, H * 0.30 * s, L * 1.05, H * 0.62 * s);
    ctx.stroke();
  }
}

function drawBoot(ctx, L, H) {
  ctx.fillStyle = '#4d3322';
  ctx.fillRect(-L * 0.1, H * 0.28, L * 0.62, H * 0.20); // sole
  ctx.strokeStyle = '#d8c9a8'; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(L * 0.08 + i * L * 0.09, -H * 0.18 + i * H * 0.10);
    ctx.lineTo(L * 0.16 + i * L * 0.09, -H * 0.08 + i * H * 0.10);
    ctx.stroke();
  }
}

// The angler on the dock: straw hat, lantern at her side, rod bending with
// tension. Returns the rod tip position for the line.
export function drawAngler(ctx, x, y, rodBend, t, casting = 0) {
  ctx.save();
  ctx.translate(x, y);
  const bob = Math.sin(t * 1.8) * 1.6;
  // Legs + coat
  ctx.fillStyle = '#33455c';
  ctx.fillRect(-13, -52 + bob, 11, 52); ctx.fillRect(4, -52 + bob, 11, 52);
  ctx.fillStyle = '#1e2c3d';
  ctx.fillRect(-16, -4, 16, 6); ctx.fillRect(2, -4, 16, 6);
  const coat = ctx.createLinearGradient(0, -118, 0, -48);
  coat.addColorStop(0, '#c9542e'); coat.addColorStop(1, '#9c3c1e');
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(-19, -48 + bob); ctx.lineTo(-15, -112 + bob);
  ctx.quadraticCurveTo(0, -122 + bob, 16, -112 + bob);
  ctx.lineTo(20, -48 + bob); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2b33d'; ctx.fillRect(-17, -74 + bob, 36, 7); // sash
  // Head + straw hat
  ctx.fillStyle = '#e8b58a';
  ctx.beginPath(); ctx.arc(2, -128 + bob, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.arc(9, -129 + bob, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e0c078';
  ctx.beginPath(); ctx.ellipse(1, -140 + bob, 30, 7, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(1, -146 + bob, 16, 9, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9542e'; ctx.fillRect(-15, -144 + bob, 32, 4);
  // Arms to rod grip
  const gripX = 34, gripY = -96 + bob + casting * 14;
  ctx.strokeStyle = '#c9542e'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(10, -106 + bob); ctx.lineTo(gripX, gripY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6, -100 + bob); ctx.lineTo(gripX - 12, gripY + 9); ctx.stroke();
  ctx.fillStyle = '#e8b58a';
  ctx.beginPath(); ctx.arc(gripX, gripY, 5.5, 0, Math.PI * 2); ctx.fill();
  // Rod: quadratic bend grows with tension (rodBend 0..1)
  const rodLen = 215;
  const tipX = gripX + rodLen * (0.86 - rodBend * 0.30) - casting * 60;
  const tipY = gripY - rodLen * (0.52 - rodBend * 0.38) + casting * 46;
  const midX = gripX + rodLen * 0.46, midY = gripY - rodLen * 0.34 + rodBend * 26 + casting * 10;
  ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(gripX - 16, gripY + 12); ctx.quadraticCurveTo(midX, midY, tipX, tipY); ctx.stroke();
  ctx.strokeStyle = '#8a6540'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(gripX, gripY); ctx.quadraticCurveTo(midX, midY, tipX, tipY); ctx.stroke();
  // Reel
  ctx.fillStyle = '#c9a84c';
  ctx.beginPath(); ctx.arc(gripX - 4, gripY + 13, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7d6428';
  ctx.beginPath(); ctx.arc(gripX - 4, gripY + 13, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  return { x: x + tipX, y: y + tipY };
}

export function drawLantern(ctx, x, y, r, t, hue = '#ffb84d') {
  const flicker = 0.9 + 0.1 * Math.sin(t * 7 + x);
  const glow = ctx.createRadialGradient(x, y, 1, x, y, r * 3.4);
  glow.addColorStop(0, `rgba(255,190,90,${0.40 * flicker})`);
  glow.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, r * 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hue;
  ctx.beginPath(); ctx.ellipse(x, y, r * 0.78, r, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(150,70,20,0.55)'; ctx.lineWidth = 1.2;
  for (const f of [-0.5, 0, 0.5]) {
    ctx.beginPath(); ctx.ellipse(x, y, Math.abs(f) * r * 0.78 + 1.5, r, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#6b3a14';
  ctx.fillRect(x - r * 0.42, y - r * 1.14, r * 0.84, r * 0.20);
  ctx.fillRect(x - r * 0.42, y + r * 0.94, r * 0.84, r * 0.20);
  ctx.strokeStyle = '#c9542e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y + r * 1.14); ctx.lineTo(x + Math.sin(t * 2 + x) * 3, y + r * 1.7); ctx.stroke();
}

export function drawMangrove(ctx, x, baseY, h, tone, flip = 1) {
  ctx.save(); ctx.translate(x, baseY); ctx.scale(flip, 1);
  ctx.strokeStyle = tone; ctx.lineCap = 'round';
  // Root tangle
  ctx.lineWidth = 7;
  for (const [dx, dy] of [[-46, 0], [-22, 6], [4, 8], [30, 2], [52, -4]]) {
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.34);
    ctx.quadraticCurveTo(dx * 0.5, -h * 0.14, dx, dy);
    ctx.stroke();
  }
  // Trunk + branches
  ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(0, -h * 0.3);
  ctx.quadraticCurveTo(8, -h * 0.62, 2, -h * 0.86); ctx.stroke();
  ctx.lineWidth = 7;
  for (const [dx, dy] of [[-58, -h * 0.98], [52, -h * 1.0], [-16, -h * 1.08], [26, -h * 0.9]]) {
    ctx.beginPath(); ctx.moveTo(2, -h * 0.84);
    ctx.quadraticCurveTo(dx * 0.5, -h * 0.95, dx, dy); ctx.stroke();
  }
  // Canopy blobs
  ctx.fillStyle = tone;
  for (const [dx, dy, r] of [[-52, -h * 1.0, 42], [0, -h * 1.12, 52], [54, -h * 1.02, 44], [-16, -h * 0.94, 38], [30, -h * 0.92, 34]]) {
    ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawDock(ctx, x, y, w) {
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(x, y, w, 12);
  ctx.fillStyle = '#6f5138';
  for (let i = 0; i < w; i += 34) ctx.fillRect(x + i + 2, y + 1, 30, 4);
  ctx.fillStyle = '#46301f';
  for (const px of [x + 14, x + w * 0.45, x + w - 22]) ctx.fillRect(px, y + 10, 13, 86);
  // Rope coil + bucket + basket on the dock
  ctx.strokeStyle = '#c9b088'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(x + w - 58, y - 4, 20, 7, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(x + w - 58, y - 9, 15, 5.5, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#7d8a94';
  ctx.beginPath();
  ctx.moveTo(x + 26, y - 26); ctx.lineTo(x + 58, y - 26); ctx.lineTo(x + 53, y); ctx.lineTo(x + 31, y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a8bcc6'; ctx.fillRect(x + 26, y - 29, 32, 5);
}

export function gauge(ctx, x, y, w, h, frac, color, bg = 'rgba(255,255,255,0.14)') {
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = bg; ctx.fill();
  if (frac > 0) {
    roundRect(ctx, x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2);
    ctx.fillStyle = color; ctx.fill();
  }
}
