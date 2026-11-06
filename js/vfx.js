// 절차적 VFX 프리셋. 모든 효과는 (로컬 시간 t, 파라미터, 시드)만으로 결정되므로 타임라인 스크럽 시에도 동일하게 재현된다.
import { rng, hexToRgba, clamp, W, H, EASINGS } from './util.js';

const TAU = Math.PI * 2;

function particleSet(p, seed) {
  const r = rng(seed);
  const out = [];
  for (let i = 0; i < p.count; i++) {
    const ang = (p.direction + (r() - 0.5) * p.spread) * Math.PI / 180;
    const sp = p.speed * (0.35 + r() * 0.9);
    out.push({ vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: p.life * (0.5 + r() * 0.6), size: p.size * (0.4 + r() * 0.9), rot: r() * TAU, vr: (r() - 0.5) * 10, delay: r() * (p.stagger || 0) });
  }
  return out;
}

function drawSprite(ctx, tex, x, y, s, rot, color, alpha) {
  ctx.globalAlpha = alpha;
  if (tex) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    const k = s / Math.max(tex.width, tex.height) * 2;
    ctx.drawImage(tex, -tex.width * k / 2, -tex.height * k / 2, tex.width * k, tex.height * k);
    ctx.restore();
  } else {
    const g = ctx.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, color); g.addColorStop(0.4, color); g.addColorStop(1, hexToRgba('#000000', 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill();
  }
}

export const VFX_PRESETS = {
  burst: {
    label: '타격 파편 (버스트)', duration: 1.2,
    defaults: { count: 40, speed: 900, life: 0.8, gravity: 1400, size: 14, spread: 360, direction: -90, color: '#ffd27a', blend: 'lighter', texture: '', stagger: 0 },
    draw(ctx, t, p, seed, tex) {
      ctx.globalCompositeOperation = p.blend || 'source-over';
      for (const q of particleSet(p, seed)) {
        const lt = t - q.delay; if (lt < 0 || lt > q.life) continue;
        const k = lt / q.life;
        const x = q.vx * lt, y = q.vy * lt + 0.5 * p.gravity * lt * lt;
        drawSprite(ctx, tex, x, y, q.size * (1 - k * 0.5), q.rot + q.vr * lt, p.color, 1 - k);
      }
    },
  },
  sparks: {
    label: '불꽃 스파크 (선)', duration: 0.6,
    defaults: { count: 30, speed: 2200, life: 0.35, length: 0.05, width: 4, spread: 360, direction: 0, color: '#fff3b0', glow: '#ff9a2a', blend: 'lighter' },
    draw(ctx, t, p, seed) {
      ctx.globalCompositeOperation = p.blend; ctx.lineCap = 'round';
      for (const q of particleSet({ ...p, size: 1 }, seed)) {
        if (t > q.life) continue;
        const k = t / q.life, d = EASINGS.expoOut(k);
        const x = q.vx * q.life * d * 0.5, y = q.vy * q.life * d * 0.5;
        const tail = p.length * (1 - k);
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = p.glow; ctx.lineWidth = p.width * 3;
        ctx.beginPath(); ctx.moveTo(x - q.vx * tail, y - q.vy * tail); ctx.lineTo(x, y); ctx.stroke();
        ctx.strokeStyle = p.color; ctx.lineWidth = p.width;
        ctx.stroke();
      }
    },
  },
  slash: {
    label: '참격 (슬래시)', duration: 0.5,
    defaults: { radius: 420, width: 70, angle: -30, arc: 160, swipe: 0.12, color: '#ffffff', glow: '#ff3b3b', flip: false, blend: 'lighter' },
    draw(ctx, t, p) {
      ctx.globalCompositeOperation = p.blend;
      const prog = clamp(t / p.swipe, 0, 1), fade = clamp(1 - (t - p.swipe) / (0.5 - p.swipe + 0.0001) , 0, 1);
      if (fade <= 0) return;
      ctx.rotate(p.angle * Math.PI / 180); if (p.flip) ctx.scale(-1, 1);
      const a0 = -p.arc / 2 * Math.PI / 180, a1 = a0 + p.arc * Math.PI / 180 * EASINGS.expoOut(prog);
      const seg = 40;
      for (const [col, wMul, al] of [[p.glow, 1.8, 0.5], [p.color, 1, 1]]) {
        ctx.fillStyle = col; ctx.globalAlpha = al * fade;
        ctx.beginPath();
        for (let i = 0; i <= seg; i++) {
          const a = a0 + (a1 - a0) * i / seg, w = Math.sin(Math.PI * i / seg) * p.width * wMul * (0.6 + 0.4 * fade);
          const x = Math.cos(a) * (p.radius + w / 2), y = Math.sin(a) * (p.radius + w / 2);
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        for (let i = seg; i >= 0; i--) {
          const a = a0 + (a1 - a0) * i / seg, w = Math.sin(Math.PI * i / seg) * p.width * wMul * (0.6 + 0.4 * fade);
          ctx.lineTo(Math.cos(a) * (p.radius - w / 2), Math.sin(a) * (p.radius - w / 2));
        }
        ctx.fill();
      }
    },
  },
  shockwave: {
    label: '충격파 (링)', duration: 0.6,
    defaults: { radius: 600, width: 40, life: 0.5, color: '#ffffff', blend: 'lighter', squash: 1 },
    draw(ctx, t, p) {
      if (t > p.life) return;
      const k = t / p.life, r = p.radius * EASINGS.expoOut(k);
      ctx.globalCompositeOperation = p.blend; ctx.globalAlpha = 1 - k;
      ctx.scale(1, p.squash);
      ctx.strokeStyle = p.color; ctx.lineWidth = p.width * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
    },
  },
  smoke: {
    label: '연기/먼지', duration: 1.6,
    defaults: { count: 18, speed: 260, life: 1.4, size: 120, spread: 180, direction: -90, gravity: -60, color: '#8a8a8a', blend: 'source-over', texture: '', stagger: 0.1 },
    draw(ctx, t, p, seed, tex) {
      ctx.globalCompositeOperation = p.blend;
      for (const q of particleSet(p, seed)) {
        const lt = t - q.delay; if (lt < 0 || lt > q.life) continue;
        const k = lt / q.life, d = EASINGS.expoOut(k);
        drawSprite(ctx, tex, q.vx * d, q.vy * d + 0.5 * p.gravity * lt * lt, q.size * (0.5 + k), q.rot, p.color, 0.6 * (1 - k));
      }
    },
  },
  emitter: {
    label: '파티클 이미터 (연속)', duration: 3, loop: true,
    defaults: { rate: 30, speed: 200, life: 1.5, gravity: 0, size: 10, spread: 360, direction: -90, areaW: 0, areaH: 0, color: '#ffffff', endColor: '', blend: 'lighter', texture: '', fadeIn: 0.1, sizeEnd: 0.3 },
    draw(ctx, t, p, seed, tex) {
      ctx.globalCompositeOperation = p.blend;
      const n0 = Math.max(0, Math.floor((t - p.life) * p.rate)), n1 = Math.floor(t * p.rate);
      for (let i = n0; i <= n1; i++) {
        const r = rng(seed + i * 7919);
        const born = i / p.rate, lt = t - born; if (lt < 0 || lt > p.life) continue;
        const ang = (p.direction + (r() - 0.5) * p.spread) * Math.PI / 180, sp = p.speed * (0.5 + r() * 0.8);
        const ox = (r() - 0.5) * p.areaW, oy = (r() - 0.5) * p.areaH;
        const k = lt / p.life;
        const a = Math.min(1, lt / Math.max(0.001, p.fadeIn)) * (1 - k);
        const col = p.endColor && k > 0.5 ? p.endColor : p.color;
        drawSprite(ctx, tex, ox + Math.cos(ang) * sp * lt, oy + Math.sin(ang) * sp * lt + 0.5 * p.gravity * lt * lt, p.size * (1 + (p.sizeEnd - 1) * k), r() * TAU + lt, col, a);
      }
    },
  },
  embers: {
    label: '불씨 (상승)', duration: 4, loop: true,
    defaults: { rate: 25, areaW: 1920, areaH: 100, speed: 160, life: 3, size: 5, color: '#ff8a3a', blend: 'lighter', sway: 40 },
    draw(ctx, t, p, seed) {
      ctx.globalCompositeOperation = p.blend;
      const n0 = Math.max(0, Math.floor((t - p.life) * p.rate)), n1 = Math.floor(t * p.rate);
      for (let i = n0; i <= n1; i++) {
        const r = rng(seed + i * 104729); const born = i / p.rate, lt = t - born; if (lt < 0 || lt > p.life) continue;
        const x = (r() - 0.5) * p.areaW + Math.sin(lt * 2 + r() * 6) * p.sway, y = (r() - 0.5) * p.areaH - p.speed * (0.6 + r() * 0.7) * lt;
        drawSprite(ctx, null, x, y, p.size * (0.5 + r()), 0, p.color, Math.sin(Math.PI * lt / p.life));
      }
    },
  },
  speedlines: {
    label: '집중선', duration: 1, screen: true, loop: true,
    defaults: { count: 70, inner: 380, color: '#ffffff', width: 10, fps: 12, opacity: 0.8 },
    draw(ctx, t, p, seed) {
      const frame = Math.floor(t * p.fps); const r = rng(seed + frame * 31);
      ctx.fillStyle = p.color; ctx.globalAlpha = p.opacity;
      const cx = W / 2, cy = H / 2, R = 1400;
      for (let i = 0; i < p.count; i++) {
        const a = r() * TAU, w = p.width * (0.3 + r()) * Math.PI / 180, inner = p.inner * (0.8 + r() * 0.6);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a - w) * R, cy + Math.sin(a - w) * R);
        ctx.lineTo(cx + Math.cos(a + w) * R, cy + Math.sin(a + w) * R);
        ctx.fill();
      }
    },
  },
  flash: {
    label: '화면 플래시', duration: 0.4, screen: true,
    defaults: { color: '#ffffff', peak: 1, attack: 0.03, decay: 0.35, blend: 'source-over' },
    draw(ctx, t, p) {
      const a = t < p.attack ? t / p.attack : 1 - (t - p.attack) / p.decay;
      if (a <= 0) return;
      ctx.globalCompositeOperation = p.blend; ctx.globalAlpha = clamp(a, 0, 1) * p.peak; ctx.fillStyle = p.color; ctx.fillRect(0, 0, W, H);
    },
  },
  vignette: {
    label: '비네트', duration: 2, screen: true,
    defaults: { color: '#000000', strength: 0.85, size: 0.55 },
    draw(ctx, t, p) {
      const g = ctx.createRadialGradient(W / 2, H / 2, H * p.size * 0.5, W / 2, H / 2, W * 0.75);
      g.addColorStop(0, hexToRgba(p.color, 0)); g.addColorStop(1, hexToRgba(p.color, p.strength));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    },
  },
  letterbox: {
    label: '시네마 레터박스', duration: 2, screen: true,
    defaults: { height: 130, inTime: 0.4, color: '#000000' },
    draw(ctx, t, p) {
      const h = p.height * EASINGS.easeOut(clamp(t / p.inTime, 0, 1));
      ctx.fillStyle = p.color; ctx.fillRect(0, 0, W, h); ctx.fillRect(0, H - h, W, h);
    },
  },
  glitch: {
    label: '글리치 (후처리)', duration: 0.5, screen: true, post: true,
    defaults: { slices: 10, offset: 60, fps: 20, rgb: 12 },
    draw(ctx, t, p, seed) {
      const src = ctx.canvas; const r = rng(seed + Math.floor(t * p.fps) * 13);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      const sx = src.width / W;
      if (p.rgb) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35; ctx.drawImage(src, p.rgb * sx, 0); ctx.drawImage(src, -p.rgb * sx, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
      for (let i = 0; i < p.slices; i++) {
        const y = r() * src.height, hh = (10 + r() * 60) * sx, dx = (r() - 0.5) * 2 * p.offset * sx;
        ctx.drawImage(src, 0, y, src.width, hh, dx, y, src.width, hh);
      }
      ctx.restore();
    },
  },
  invert: {
    label: '색 반전 (후처리)', duration: 0.15, screen: true, post: true,
    defaults: { amount: 1 },
    draw(ctx, t, p) {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'difference'; ctx.globalAlpha = p.amount; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    },
  },
};

export function drawVfx(ctx, preset, t, params, seed, tex) {
  const P = VFX_PRESETS[preset]; if (!P) return;
  const p = { ...P.defaults, ...params };
  ctx.save();
  try { P.draw(ctx, t, p, seed, tex); } catch (e) { console.warn(e); }
  ctx.restore();
}

// Unity ParticleSystem 텍스트(YAML/JSON 덤프)에서 주요 값을 추출해 이미터 파라미터로 변환 (근사치)
export function parseUnityParticle(text) {
  const num = (keys) => {
    for (const k of keys) {
      const direct = new RegExp('"?' + k + '"?\\s*:\\s*(-?[\\d.]+(?:e-?\\d+)?)', 'i').exec(text);
      if (direct) return parseFloat(direct[1]);
      const blk = new RegExp(k + '\\s*:[\\s\\S]{0,400}?(?:scalar|constantMax|constant|m_Value)\\s*:\\s*(-?[\\d.]+(?:e-?\\d+)?)', 'i').exec(text);
      if (blk) return parseFloat(blk[1]);
    }
    return null;
  };
  const color = (() => {
    const m = /startColor[\s\S]{0,300}?r:\s*([\d.]+)[,\s]+g:\s*([\d.]+)[,\s]+b:\s*([\d.]+)/i.exec(text);
    if (!m) return null;
    const c = [m[1], m[2], m[3]].map(v => Math.round(clamp(parseFloat(v), 0, 1) * 255).toString(16).padStart(2, '0'));
    return '#' + c.join('');
  })();
  const life = num(['startLifetime']), speed = num(['startSpeed']), size = num(['startSize']);
  const rate = num(['rateOverTime', 'rate']), grav = num(['gravityModifier']), max = num(['maxNumParticles', 'maxParticles']);
  const dur = num(['lengthInSec', 'duration']);
  const angle = num(['angle']);
  const p = {};
  if (life != null) p.life = life;
  if (speed != null) p.speed = speed * 100; // Unity 단위 → 픽셀 (근사)
  if (size != null) p.size = Math.max(2, size * 40);
  if (rate != null) p.rate = Math.min(400, rate || (max ? max / Math.max(life || 1, 0.1) : 30));
  if (grav != null) p.gravity = grav * 981;
  if (angle != null) p.spread = Math.min(360, angle * 2 || 360);
  if (color) p.color = color;
  return { params: p, duration: dur || 3, found: Object.keys(p).length };
}
