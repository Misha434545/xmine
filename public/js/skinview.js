'use strict';
/* Lightweight orthographic 3D Minecraft skin renderer with cursor-following rotation */

const DEFAULT_UV = {
  head: { top:[8,0,8,8], bottom:[16,0,8,8], right:[0,8,8,8], front:[8,8,8,8], left:[16,8,8,8], back:[24,8,8,8] },
  body: { top:[20,16,8,4], bottom:[28,16,8,4], right:[16,20,4,12], front:[20,20,8,12], left:[28,20,4,12], back:[32,20,8,12] },
  armR:{ top:[44,16,4,4], bottom:[48,16,4,4], right:[40,20,4,12], front:[44,20,4,12], left:[48,20,4,12], back:[52,20,4,12] },
  armL:{ top:[44,48,4,4], bottom:[48,48,4,4], right:[40,52,4,12], front:[44,52,4,12], left:[48,52,4,12], back:[52,52,4,12] },
  legR:{ top:[4,16,4,4], bottom:[8,16,4,4], right:[0,20,4,12], front:[4,20,4,12], left:[8,20,4,12], back:[12,20,4,12] },
  legL:{ top:[4,48,4,4], bottom:[8,48,4,4], right:[0,52,4,12], front:[4,52,4,12], left:[8,52,4,12], back:[12,52,4,12] }
};

function makeDefaultSkin() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const fill = (x,y,w,h,col) => { g.fillStyle = col; g.fillRect(x,y,w,h); };
  fill(0,0,64,64,'#c69c7a');
  fill(8,0,8,8,'#3b2a1e'); fill(16,0,8,8,'#3b2a1e');
  fill(8,8,8,8,'#e0b593'); fill(16,8,8,8,'#c69c7a'); fill(24,8,8,8,'#3b2a1e');
  fill(10,12,2,2,'#ffffff'); fill(14,12,2,2,'#ffffff');
  fill(11,12,1,2,'#3b3bcc'); fill(15,12,1,2,'#3b3bcc');
  fill(20,20,8,12,'#00a8a8'); fill(16,20,4,12,'#e0b593'); fill(28,20,4,12,'#c69c7a'); fill(32,20,8,12,'#00a8a8');
  fill(4,20,4,12,'#3c44aa'); fill(8,20,4,12,'#3c44aa'); fill(0,20,4,12,'#c69c7a'); fill(12,20,4,12,'#3c44aa');
  fill(44,20,4,12,'#e0b593'); fill(48,20,4,12,'#00a8a8');
  fill(44,52,4,12,'#00a8a8'); fill(48,52,4,12,'#c69c7a');
  return c;
}

class SkinViewer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.img = makeDefaultSkin();
    this.baseScale = 1;
    this.yaw = 0.25; this.pitch = -0.08;
    this.targetYaw = 0.25; this.targetPitch = -0.08;
    this.idle = true;
    this.idlePhase = 0;
    this.zoom = Math.min(opts.zoom || 5.2, (canvas.height - 24) / 34);
    this.hoverReact = 0;
    this.running = false;
    this._bind();
  }

  _bind() {
    window.addEventListener('mousemove', e => {
      const r = this.canvas.getBoundingClientRect();
      if (!r.width) return;
      // Rotate model to FACE the cursor (not parallel to it)
      const dx = (e.clientX - (r.left + r.width / 2)) / Math.max(220, window.innerWidth * 0.36);
      const dy = (e.clientY - (r.top + r.height / 2)) / Math.max(200, window.innerHeight * 0.4);
      this.targetYaw = Math.max(-1.25, Math.min(1.25, -dx * 2.4));
      this.targetPitch = Math.max(-0.4, Math.min(0.4, dy * 0.55));
      this.idle = false;
      clearTimeout(this._idleTimer);
      this._idleTimer = setTimeout(() => { this.idle = true; }, 3500);
    }, { passive: true });
  }

  setSkin(url) {
    if (!url) { this.img = makeDefaultSkin(); this.baseScale = 1; return; }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { this.img = img; this.baseScale = img.width / 64; };
    img.onerror = () => { this.img = makeDefaultSkin(); this.baseScale = 1; };
    img.src = url;
  }

  pulse() { this.hoverReact = 1; }

  start() {
    if (this.running) return;
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      this.idlePhase += 0.012;
      if (this.idle) {
        this.targetYaw = Math.sin(this.idlePhase) * 0.45;
        this.targetPitch = Math.sin(this.idlePhase * 0.7) * 0.05;
      }
      this.yaw += (this.targetYaw - this.yaw) * 0.09;
      this.pitch += (this.targetPitch - this.pitch) * 0.09;
      this.hoverReact *= 0.88;
      this.render();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  stop() { this.running = false; }

  _rotate(x, y, z) {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    let x1 = x * cy - z * sy;
    let z1 = x * sy + z * cy;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    let y2 = y * cp - z1 * sp;
    let z2 = y * sp + z1 * cp;
    return { x: x1, y: y2, z: z2 };
  }

  _faceDefs(cx, cy, cz, w, h, d) {
    const hw = w/2, hh = h/2, hd = d/2;
    return Object.values({
      front: { uv:'front', n:[0,0,1], p:[[-hw,+hh,+hd],[+hw,+hh,+hd],[-hw,-hh,+hd],[+hw,-hh,+hd]] },
      back:  { uv:'back',  n:[0,0,-1],p:[[+hw,+hh,-hd],[-hw,+hh,-hd],[+hw,-hh,-hd],[-hw,-hh,-hd]] },
      right: { uv:'right', n:[1,0,0], p:[[+hw,+hh,+hd],[+hw,+hh,-hd],[+hw,-hh,+hd],[+hw,-hh,-hd]] },
      left:  { uv:'left',  n:[-1,0,0],p:[[-hw,+hh,-hd],[-hw,+hh,+hd],[-hw,-hh,-hd],[-hw,-hh,+hd]] },
      top:   { uv:'top',   n:[0,1,0], p:[[-hw,+hh,-hd],[+hw,+hh,-hd],[-hw,+hh,+hd],[+hw,+hh,+hd]] },
      bottom:{ uv:'bottom',n:[0,-1,0],p:[[-hw,-hh,+hd],[+hw,-hh,+hd],[-hw,-hh,-hd],[+hw,-hh,-hd]] }
    }).map(f => ({
      uv: f.uv,
      normal: f.n,
      pts: f.p.map(([x,y,z]) => [cx+x, cy+y, cz+z])
    }));
  }

  render() {
    const { ctx, canvas } = this;
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    const zoom = this.zoom * (1 + this.hoverReact * 0.04);
    // Character spans y = -4..28 (center 12, height 32); center it with padding so nothing is cropped
    const cx = W / 2, cy = H / 2 + 12 * zoom;
    const HD = this.img.height >= 128;
    const uvs = DEFAULT_UV;
    const parts = [
      { pos:[0,24,0], size:[8,8,8], uv:uvs.head },
      { pos:[0,14,0], size:[8,12,4], uv:uvs.body },
      { pos:[-6,14,0], size:[4,12,4], uv:HD ? uvs.armL : uvs.armR },
      { pos:[6,14,0], size:[4,12,4], uv:uvs.armR },
      { pos:[-2,2,0], size:[4,12,4], uv:HD ? uvs.legL : uvs.legR },
      { pos:[2,2,0], size:[4,12,4], uv:uvs.legR }
    ];
    const faces = [];
    for (const part of parts) {
      for (const f of this._faceDefs(...part.pos, ...part.size)) {
        const n = this._rotate(...f.normal);
        if (n.z <= -0.02) continue;
        const proj = f.pts.map(p => {
          const r = this._rotate(...p);
          return { x: cx + r.x * zoom, y: cy - r.y * zoom, z: r.z };
        });
        faces.push({ uv: part.uv[f.uv], pts: proj, depth: proj.reduce((s,p) => s + p.z, 0) / 4 });
      }
    }
    faces.sort((a, b) => a.depth - b.depth);
    const s = this.baseScale;
    for (const f of faces) {
      const [p0, p1, p2, p3] = f.pts;
      const [u, v, uw, vh] = f.uv.map(n => n * s);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p2.x, p2.y);
      ctx.closePath(); ctx.clip();
      const a = (p1.x - p0.x) / uw, b = (p1.y - p0.y) / uw;
      const c = (p2.x - p0.x) / vh, d = (p2.y - p0.y) / vh;
      const e = p0.x - a * u - c * v, ff = p0.y - b * u - d * v;
      ctx.transform(a, b, c, d, e, ff);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.img, 0, 0);
      ctx.restore();
    }
  }
}

window.SkinViewer = SkinViewer;
