import * as THREE from 'three';

// Every surface in the game is painted here in code, so there are no image files to load.
// Most textures come as a pair: a colour picture and a height picture. The height picture
// becomes a normal map, which is what makes flat walls catch light like real brick or stone.

// A small repeatable random number source, so the city looks the same on every load.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function pair(size) {
  const c = makeCanvas(size);
  const h = makeCanvas(size);
  const cx = c.getContext('2d');
  const hx = h.getContext('2d', { willReadFrequently: true });
  hx.fillStyle = '#000';
  hx.fillRect(0, 0, size, size);
  return { size, c, h, cx, hx };
}

function roundRect(ctx, x, y, w, h, r, fill) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// Scatter faint dots over the colour picture so large areas are not perfectly flat.
function speckle(p, r, count, alpha) {
  for (let i = 0; i < count; i++) {
    p.cx.fillStyle = r() < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha * 0.6})`;
    p.cx.fillRect(r() * p.size, r() * p.size, 1 + r() * 3, 1 + r() * 3);
  }
}

function normalFromHeight(heightCanvas, strength) {
  const s = heightCanvas.width;
  const src = heightCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, s, s).data;
  const out = makeCanvas(s);
  const octx = out.getContext('2d');
  const img = octx.createImageData(s, s);
  const at = (x, y) => src[(((y + s) % s) * s + ((x + s) % s)) * 4] / 255;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * s + x) * 4;
      img.data[i] = (dx / len * 0.5 + 0.5) * 255;
      img.data[i + 1] = (dy / len * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / len * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

// How shiny each spot is, read from the height picture: raised faces are worn smooth, sunken joints
// stay rough. Fine speckle keeps highlights from looking like plastic. (three.js reads green.)
function roughnessFromHeight(heightCanvas, joint, face) {
  const s = heightCanvas.width;
  const src = heightCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, s, s).data;
  const out = makeCanvas(s);
  const octx = out.getContext('2d');
  const img = octx.createImageData(s, s);
  const r = rng(97);
  for (let i = 0; i < src.length; i += 4) {
    const h = src[i] / 255;
    const v = Math.max(0, Math.min(1, joint + (face - joint) * h + (r() - 0.5) * 0.12)) * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  return out;
}

function finish(p, { strength = 3, blur = 1.5, joint = 1, face = 0.7 } = {}) {
  let heights = p.h;
  if (blur > 0) {
    const soft = makeCanvas(p.size);
    const sx = soft.getContext('2d', { willReadFrequently: true });
    if ('filter' in sx) {
      sx.filter = `blur(${blur}px)`;
      sx.drawImage(p.h, 0, 0);
      heights = soft;
    }
  }
  const map = new THREE.CanvasTexture(p.c);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(normalFromHeight(heights, strength));
  const roughnessMap = new THREE.CanvasTexture(roughnessFromHeight(heights, joint, face));
  for (const t of [map, normalMap, roughnessMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  return { map, normalMap, roughnessMap };
}

function cobbles() {
  const p = pair(512);
  const r = rng(11);
  p.cx.fillStyle = '#0d1219';
  p.cx.fillRect(0, 0, 512, 512);
  const n = 8;
  const cell = 512 / n;
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const w = cell - 5 - r() * 7;
      const h = cell - 5 - r() * 7;
      const x = col * cell + (row % 2) * cell / 2 + (cell - w) / 2 + (r() - 0.5) * 3;
      const y = row * cell + (cell - h) / 2;
      const colour = `hsl(${205 + r() * 25},${5 + r() * 9}%,${30 + r() * 16}%)`;
      const top = 200 + r() * 55;
      for (const shift of [0, -512]) {
        roundRect(p.cx, x + shift, y, w, h, 12, colour);
        roundRect(p.hx, x + shift, y, w, h, 12, '#8c8c8c');
        roundRect(p.hx, x + shift + 6, y + 6, w - 12, h - 12, 9, `rgb(${top},${top},${top})`);
      }
    }
  }
  speckle(p, r, 2500, 0.08);
  return finish(p, { strength: 4, blur: 2.5, joint: 1, face: 0.55 });
}

function bricks() {
  const p = pair(512);
  const r = rng(23);
  p.cx.fillStyle = '#231a18';
  p.cx.fillRect(0, 0, 512, 512);
  const bh = 32;
  const bw = 64;
  for (let row = 0; row < 16; row++) {
    for (let col = -1; col < 8; col++) {
      const x = col * bw + (row % 2) * bw / 2;
      const y = row * bh;
      const colour = `hsl(${8 + r() * 14},${26 + r() * 16}%,${30 + r() * 14}%)`;
      const top = 190 + r() * 60;
      p.cx.fillStyle = colour;
      p.cx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      p.hx.fillStyle = `rgb(${top},${top},${top})`;
      p.hx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    }
  }
  speckle(p, r, 3000, 0.07);
  return finish(p, { strength: 3, blur: 1.2 });
}

function ashlar() {
  const p = pair(512);
  const r = rng(37);
  p.cx.fillStyle = '#161a20';
  p.cx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    for (let col = -1; col < 4; col++) {
      const x = col * 128 + (row % 2) * 64;
      const y = row * 64;
      const colour = `hsl(${206 + r() * 14},${8 + r() * 8}%,${36 + r() * 12}%)`;
      const top = 200 + r() * 50;
      p.cx.fillStyle = colour;
      p.cx.fillRect(x + 2, y + 2, 124, 60);
      p.hx.fillStyle = `rgb(${top},${top},${top})`;
      p.hx.fillRect(x + 3, y + 3, 122, 58);
    }
  }
  speckle(p, r, 4000, 0.06);
  return finish(p, { strength: 2.5, blur: 1.5 });
}

function plaster() {
  const p = pair(512);
  const r = rng(41);
  p.cx.fillStyle = 'hsl(34,14%,46%)';
  p.cx.fillRect(0, 0, 512, 512);
  p.hx.fillStyle = '#808080';
  p.hx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 220; i++) {
    const x = r() * 512;
    const y = r() * 512;
    const rad = 10 + r() * 50;
    const shade = r();
    p.cx.fillStyle = shade < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,240,220,0.04)';
    p.hx.fillStyle = shade < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)';
    for (const c of [p.cx, p.hx]) {
      c.beginPath();
      c.arc(x, y, rad, 0, Math.PI * 2);
      c.fill();
    }
  }
  // Dark timber beams break the plaster into panels.
  for (let i = 0; i < 4; i++) {
    p.cx.fillStyle = '#2a1f1a';
    p.cx.fillRect(i * 128, 0, 10, 512);
    p.hx.fillStyle = '#d8d8d8';
    p.hx.fillRect(i * 128, 0, 10, 512);
  }
  for (const y of [0, 250]) {
    p.cx.fillStyle = '#2a1f1a';
    p.cx.fillRect(0, y, 512, 12);
    p.hx.fillStyle = '#d8d8d8';
    p.hx.fillRect(0, y, 512, 12);
  }
  speckle(p, r, 3000, 0.05);
  return finish(p, { strength: 2, blur: 1.5 });
}

function shingles() {
  const p = pair(512);
  const r = rng(53);
  p.cx.fillStyle = '#0c1016';
  p.cx.fillRect(0, 0, 512, 512);
  const sw = 32;
  const sh = 32;
  for (let row = 0; row < 16; row++) {
    for (let col = -1; col < 16; col++) {
      const x = col * sw + (row % 2) * sw / 2;
      const y = row * sh;
      p.cx.fillStyle = `hsl(${205 + r() * 20},${6 + r() * 10}%,${38 + r() * 18}%)`;
      p.cx.fillRect(x + 1, y + 1, sw - 2, sh - 1);
      // Each slate is thin at the top and thick at its lower edge, so rows overlap.
      const g = p.hx.createLinearGradient(0, y, 0, y + sh);
      g.addColorStop(0, '#303030');
      g.addColorStop(1, '#f4f4f4');
      p.hx.fillStyle = g;
      p.hx.fillRect(x + 1, y, sw - 2, sh);
    }
  }
  speckle(p, r, 2500, 0.07);
  return finish(p, { strength: 3.5, blur: 0.8, joint: 1, face: 0.9 });
}

function planks() {
  const p = pair(512);
  const r = rng(67);
  p.cx.fillStyle = '#120d0a';
  p.cx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++) {
    const x = i * 64;
    p.cx.fillStyle = `hsl(${22 + r() * 10},${22 + r() * 12}%,${36 + r() * 12}%)`;
    p.cx.fillRect(x + 2, 0, 60, 512);
    const top = 190 + r() * 50;
    p.hx.fillStyle = `rgb(${top},${top},${top})`;
    p.hx.fillRect(x + 3, 0, 58, 512);
    for (let g = 0; g < 14; g++) {
      const gx = x + 4 + r() * 56;
      p.cx.fillStyle = 'rgba(0,0,0,0.18)';
      p.cx.fillRect(gx, r() * 512, 1.5, 60 + r() * 200);
      p.hx.fillStyle = 'rgba(0,0,0,0.25)';
      p.hx.fillRect(gx, r() * 512, 1.5, 60 + r() * 200);
    }
  }
  return finish(p, { strength: 2.5, blur: 0.8 });
}

// Ripples for the canal. Built from sine waves that fit the picture exactly, so it tiles.
function ripples() {
  const s = 256;
  const h = makeCanvas(s);
  const hx = h.getContext('2d', { willReadFrequently: true });
  const img = hx.createImageData(s, s);
  const k = (Math.PI * 2) / s;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const v =
        Math.sin(k * (3 * x + 2 * y)) +
        0.7 * Math.sin(k * (5 * y - 2 * x) + 1.3) +
        0.5 * Math.sin(k * (7 * x + 4 * y) + 2.1) +
        0.35 * Math.sin(k * (11 * y - 6 * x) + 0.4);
      const c = (v / 2.55 * 0.5 + 0.5) * 255;
      const i = (y * s + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = c;
      img.data[i + 3] = 255;
    }
  }
  hx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(normalFromHeight(h, 5));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function stripes(a, b) {
  const c = makeCanvas(128);
  const cx = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    cx.fillStyle = i % 2 ? a : b;
    cx.fillRect(i * 16, 0, 16, 128);
  }
  cx.fillStyle = 'rgba(0,0,0,0.18)';
  cx.fillRect(0, 108, 128, 20);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Distant towers: a dark wall with a grid of windows, some of them lit.
function towerWindows() {
  const r = rng(71);
  const wall = makeCanvas(256);
  const glow = makeCanvas(256);
  const wx = wall.getContext('2d');
  const gx = glow.getContext('2d');
  wx.fillStyle = '#1b2230';
  wx.fillRect(0, 0, 256, 256);
  gx.fillStyle = '#000';
  gx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const x = col * 32 + 9;
      const y = row * 32 + 7;
      wx.fillStyle = '#0a0e15';
      wx.fillRect(x, y, 14, 18);
      if (r() < 0.32) {
        gx.fillStyle = `hsl(${34 + r() * 12},${70 + r() * 20}%,${45 + r() * 25}%)`;
        gx.fillRect(x, y, 14, 18);
      }
    }
  }
  const map = new THREE.CanvasTexture(wall);
  const emissiveMap = new THREE.CanvasTexture(glow);
  for (const t of [map, emissiveMap]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  return { map, emissiveMap };
}

function clockFace() {
  const c = makeCanvas(256);
  const cx = c.getContext('2d');
  cx.fillStyle = '#f2cc77';
  cx.beginPath();
  cx.arc(128, 128, 124, 0, Math.PI * 2);
  cx.fill();
  cx.strokeStyle = '#3a2a12';
  cx.lineWidth = 10;
  cx.stroke();
  cx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    cx.lineWidth = i % 3 === 0 ? 9 : 4;
    cx.beginPath();
    cx.moveTo(128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96);
    cx.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112);
    cx.stroke();
  }
  cx.lineWidth = 11;
  cx.beginPath();
  cx.moveTo(128, 128);
  cx.lineTo(128 + 44, 128 - 40);
  cx.stroke();
  cx.lineWidth = 7;
  cx.beginPath();
  cx.moveTo(128, 128);
  cx.lineTo(128 - 30, 128 - 84);
  cx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function sign(text) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const cx = c.getContext('2d');
  cx.fillStyle = '#141a24';
  cx.fillRect(0, 0, 1024, 128);
  cx.strokeStyle = '#d9a441';
  cx.lineWidth = 6;
  cx.strokeRect(8, 8, 1008, 112);
  cx.fillStyle = '#f2cc77';
  cx.font = '600 64px Georgia, "Times New Roman", serif';
  cx.textAlign = 'center';
  cx.textBaseline = 'middle';
  cx.fillText(text.split('').join(' '), 512, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// The three awareness icons above a guard. Each has its own shape, not only its own colour.
function awarenessIcons() {
  const draw = (fn) => {
    const c = makeCanvas(128);
    fn(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const eyePath = (cx) => {
    cx.beginPath();
    cx.moveTo(10, 64);
    cx.quadraticCurveTo(64, 8, 118, 64);
    cx.quadraticCurveTo(64, 120, 10, 64);
    cx.closePath();
  };
  return {
    noticing: draw((cx) => {
      eyePath(cx);
      cx.fillStyle = 'rgba(17,24,39,0.75)';
      cx.fill();
      cx.strokeStyle = '#f2cc77';
      cx.lineWidth = 9;
      cx.stroke();
      cx.fillStyle = '#f2cc77';
      cx.beginPath();
      cx.arc(64, 64, 12, 0, Math.PI * 2);
      cx.fill();
    }),
    alert: draw((cx) => {
      eyePath(cx);
      cx.fillStyle = '#f2cc77';
      cx.fill();
      cx.strokeStyle = '#111827';
      cx.lineWidth = 5;
      cx.stroke();
      cx.fillStyle = '#111827';
      cx.beginPath();
      cx.arc(64, 64, 20, 0, Math.PI * 2);
      cx.fill();
    }),
    pursuing: draw((cx) => {
      cx.beginPath();
      cx.moveTo(64, 4);
      cx.lineTo(124, 64);
      cx.lineTo(64, 124);
      cx.lineTo(4, 64);
      cx.closePath();
      cx.fillStyle = '#c94f4f';
      cx.fill();
      cx.strokeStyle = '#fff';
      cx.lineWidth = 6;
      cx.stroke();
      cx.fillStyle = '#fff';
      cx.fillRect(56, 28, 16, 46);
      cx.fillRect(56, 84, 16, 14);
    }),
  };
}

// A window with a frame and glazing bars. Lit ones have curtains; dark ones catch a streak of moonlight.
function windowPane(lit) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 96;
  const cx = c.getContext('2d');
  const frame = lit ? '#1a1208' : '#1c2430';
  cx.fillStyle = frame;
  cx.fillRect(0, 0, 64, 96);
  const g = lit ? cx.createLinearGradient(0, 6, 0, 90) : cx.createLinearGradient(0, 0, 64, 96);
  if (lit) {
    g.addColorStop(0, '#c98a3a');
    g.addColorStop(0.6, '#ffd88a');
    g.addColorStop(1, '#fff0c0');
  } else {
    g.addColorStop(0, '#05080e');
    g.addColorStop(0.44, '#0a121e');
    g.addColorStop(0.5, '#33455f');
    g.addColorStop(0.56, '#0a121e');
    g.addColorStop(1, '#05080e');
  }
  cx.fillStyle = g;
  cx.fillRect(6, 6, 52, 84);
  if (lit) {
    cx.fillStyle = 'rgba(120,60,20,0.4)';
    cx.fillRect(6, 6, 11, 84);
    cx.fillRect(47, 6, 11, 84);
  }
  cx.fillStyle = frame;
  cx.fillRect(30, 6, 4, 84);
  cx.fillRect(6, 33, 52, 4);
  cx.fillRect(6, 61, 52, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// A street grate with lumen glowing up through the bars.
function grate() {
  const c = makeCanvas(64);
  const cx = c.getContext('2d');
  cx.fillStyle = '#37d6c0';
  cx.fillRect(6, 6, 52, 52);
  cx.fillStyle = '#0a0d12';
  for (let i = 0; i < 6; i++) cx.fillRect(6 + i * 9.4, 4, 5, 56);
  cx.lineWidth = 5;
  cx.strokeStyle = '#0a0d12';
  cx.strokeRect(4, 4, 56, 56);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeTextures() {
  return {
    cobbles: cobbles(),
    brick: bricks(),
    stone: ashlar(),
    plaster: plaster(),
    shingles: shingles(),
    wood: planks(),
    ripples: ripples(),
    tower: towerWindows(),
    clock: clockFace(),
    awnings: [
      stripes('#c94f4f', '#e9dcc0'),
      stripes('#527b68', '#e9dcc0'),
      stripes('#d9a441', '#3b4a5c'),
      stripes('#e16b8c', '#e9dcc0'),
    ],
    windowLit: windowPane(true),
    windowDark: windowPane(false),
    grate: grate(),
    icons: awarenessIcons(),
    sign,
  };
}
