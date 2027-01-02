/* =====================================================================
 *  灰烬余火 · ASHES REMAIN
 *  core.js —— 版本源 / 数学几何 / 音效合成 / 粒子与刀光 / 摄像机 / 输入
 * ===================================================================== */
var S = (window.S = window.S || {});

S.VERSION = '0.8.0';
S.VERSION_DATE = '2027-01-02';
S.VERSION_TAG = 'Pixel Wall Sample';
S.versionLabel = function () { return 'v' + S.VERSION; };

S.SERIF = '"Palatino Linotype", "Baskerville Old Face", "Book Antiqua", "Garamond", "Noto Serif SC", "Source Han Serif SC", "STZhongsong", "Songti SC", "FangSong", "STSong", serif';
S.UI_FONT = '"Palatino Linotype", "Book Antiqua", "Garamond", "Noto Serif SC", "Source Han Serif SC", "STZhongsong", "Songti SC", "FangSong", "STSong", serif';

S.W = 1280;
S.H = 720;
S.TAU = Math.PI * 2;

/* ------------------------------ 数学与颜色 ------------------------------ */
S.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
S.lerp = function (a, b, t) { return a + (b - a) * t; };
S.rand = function (a, b) {
  if (b === undefined) { b = a; a = 0; }
  return a + Math.random() * (b - a);
};
S.randInt = function (a, b) { return Math.floor(a + Math.random() * (b - a + 1)); };
S.chance = function (p) { return Math.random() < p; };
S.dist = function (ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); };
S.angDiff = function (a, b) {
  var d = (a - b) % S.TAU;
  if (d > Math.PI) d -= S.TAU;
  if (d < -Math.PI) d += S.TAU;
  return d;
};
S.turnToward = function (cur, target, step) {
  var d = S.angDiff(target, cur);
  return cur + S.clamp(d, -step, step);
};
S.approach = function (v, target, step) {
  return v < target ? Math.min(v + step, target) : Math.max(v - step, target);
};
S.ease = function (t) { t = S.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
S.easeOut = function (t) { t = S.clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); };

S.rgba = function (rgb, a) {
  return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (a === undefined ? 1 : a) + ')';
};

/* 圆与矩形碰撞 */
S.circleRect = function (cx, cy, r, rect) {
  var nx = S.clamp(cx, rect.x, rect.x + rect.w);
  var ny = S.clamp(cy, rect.y, rect.y + rect.h);
  var dx = cx - nx, dy = cy - ny;
  return dx * dx + dy * dy < r * r;
};

/* 可复现随机数（用于地图与装饰生成） */
S.mulberry32 = function (a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/* 带种子的命名随机数流（按用途隔离：map / loot / combat 等互不干扰） */
S.RNG = (function () {
  function fnv1a(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function avalanche(x) {
    x = x >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
    x = (x ^ (x >>> 16)) >>> 0;
    return x >>> 0;
  }

  function deriveSeed(baseSeed, name, salt) {
    var label = 'S.RNG:' + String(name || 'default') + (salt !== undefined && salt !== null ? ':' + String(salt) : '');
    var nameHash = fnv1a(label);
    return avalanche((baseSeed >>> 0) ^ nameHash);
  }

  function makeStream(name, streamSeed) {
    var next = S.mulberry32(streamSeed >>> 0);
    return {
      name: String(name || 'default'),
      seed: streamSeed >>> 0,
      float: function () {
        return next();
      },
      range: function (a, b) {
        if (b === undefined) { b = a; a = 0; }
        return a + next() * (b - a);
      },
      int: function (a, b) {
        var lo = Math.ceil(Math.min(a, b));
        var hi = Math.floor(Math.max(a, b));
        return Math.floor(lo + next() * (hi - lo + 1));
      },
      chance: function (p) {
        return next() < p;
      },
      pick: function (arr) {
        if (!arr || !arr.length) return undefined;
        return arr[Math.floor(next() * arr.length)];
      },
      shuffle: function (arr) {
        var out = arr ? arr.slice() : [];
        for (var i = out.length - 1; i > 0; i--) {
          var j = Math.floor(next() * (i + 1));
          var t = out[i];
          out[i] = out[j];
          out[j] = t;
        }
        return out;
      }
    };
  }

  var rng = {
    seed: 1,
    streams: Object.create(null),

    normalizeSeed: function (seed) {
      if (seed === undefined || seed === null || seed === '') {
        var r = (Date.now() ^ ((Math.random() * 0x100000000) >>> 0)) >>> 0;
        return r === 0 ? 1 : r;
      }
      if (typeof seed === 'number') {
        if (!isFinite(seed)) return this.normalizeSeed(null);
        return seed >>> 0;
      }
      var str = String(seed).trim();
      if (str === '') return this.normalizeSeed(null);
      if (/^-?\d+$/.test(str)) {
        var n = Number(str);
        if (isFinite(n)) return n >>> 0;
      }
      return fnv1a(str);
    },

    setSeed: function (seed) {
      this.seed = this.normalizeSeed(seed);
      this.streams = Object.create(null);
      this.stream('map');
      this.stream('loot');
      this.stream('combat');
      return this.seed;
    },

    getSeed: function () {
      return this.seed;
    },

    stream: function (name) {
      var key = String(name || 'default');
      if (!this.streams[key]) {
        this.streams[key] = makeStream(key, deriveSeed(this.seed, key));
      }
      return this.streams[key];
    },

    derive: function (name, salt) {
      var key = String(name || 'default');
      return makeStream(key, deriveSeed(this.seed, key, salt));
    }
  };

  rng.setSeed();
  return rng;
})();

/* ------------------------------ 音效 ------------------------------ */
S.Audio = {
  ctx: null,
  master: null,
  muted: false,
  noiseBuf: null,
  ambientGain: null,

  init: function () {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    var ctx;
    try { ctx = new AC(); } catch (e) { return; }
    this.ctx = ctx;
    var m = ctx.createGain();
    m.gain.value = this.muted ? 0 : 0.5;
    m.connect(ctx.destination);
    this.master = m;

    var len = Math.floor(ctx.sampleRate * 1.2);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    this.ambient();
  },

  setMuted: function (v) {
    this.muted = v;
    if (this.master) this.master.gain.value = v ? 0 : 0.5;
  },

  tone: function (freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    var ctx = this.ctx;
    var t = ctx.currentTime;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    var atk = Math.min(0.012, Math.max(0.002, dur * 0.3));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.2), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.03);
  },

  noise: function (dur, freq, q, vol, ftype) {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    var ctx = this.ctx;
    var t = ctx.currentTime;
    var src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    var f = ctx.createBiquadFilter();
    f.type = ftype || 'bandpass';
    f.frequency.setValueAtTime(freq, t);
    f.Q.value = q || 1;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.2), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.02);
  },

  ambient: function () {
    var ctx = this.ctx, t = ctx.currentTime;
    var out = ctx.createGain();
    out.gain.value = 0.0001;
    out.connect(this.master);

    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 280;

    var o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 55;
    var o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 82.4;
    var o3 = ctx.createOscillator(); o3.type = 'triangle'; o3.frequency.value = 110.3;

    var drone = ctx.createGain(); drone.gain.value = 0.05;
    o1.connect(lp); o2.connect(lp); o3.connect(lp);
    lp.connect(drone); drone.connect(out);

    var src = ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.6;
    var wind = ctx.createGain(); wind.gain.value = 0.012;
    src.connect(bp); bp.connect(wind); wind.connect(out);

    var lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    var lfoGain = ctx.createGain(); lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain); lfoGain.connect(drone.gain);

    out.gain.linearRampToValueAtTime(0.5, t + 2.5);
    o1.start(t); o2.start(t); o3.start(t); src.start(t); lfo.start(t);
    this.ambientGain = out;
  },

  slash: function (heavy) {
    this.noise(heavy ? 0.30 : 0.16, heavy ? 700 : 2600, 1.3, heavy ? 0.34 : 0.20);
    if (heavy) this.tone(160, 0.18, 'triangle', 0.08, 90);
  },
  hit: function (heavy) {
    this.tone(heavy ? 70 : 110, heavy ? 0.34 : 0.2, 'sine', heavy ? 0.5 : 0.34, 38);
    this.noise(0.13, 520, 0.8, 0.28);
  },
  hurt: function () {
    this.tone(90, 0.3, 'sawtooth', 0.16, 55);
    this.noise(0.22, 340, 0.7, 0.2);
  },
  parry: function () {
    this.tone(1750, 0.22, 'square', 0.10, 1200);
    this.tone(2650, 0.30, 'triangle', 0.09, 1750);
    this.noise(0.22, 4200, 3, 0.22);
  },
  block: function () {
    this.tone(170, 0.12, 'square', 0.14, 85);
    this.noise(0.09, 950, 2, 0.18);
  },
  roll: function () {
    this.noise(0.22, 620, 0.7, 0.10);
  },
  heal: function () {
    this.tone(520, 0.5, 'sine', 0.18, 780);
    this.tone(780, 0.7, 'sine', 0.10, 1040);
  },
  death: function () {
    this.tone(120, 2.4, 'sawtooth', 0.18, 38);
    this.noise(1.8, 280, 0.6, 0.14);
  },
  roar: function () {
    this.tone(68, 1.6, 'sawtooth', 0.30, 42);
    this.tone(103, 1.3, 'square', 0.10, 68);
    this.noise(1.2, 220, 0.8, 0.20);
  },
  boom: function () {
    this.tone(55, 0.7, 'sine', 0.45, 28);
    this.noise(0.5, 180, 0.6, 0.3);
  },
  ui: function () { this.tone(690, 0.06, 'sine', 0.07); },
  pickup: function () { this.tone(880, 0.13, 'sine', 0.12, 1320); },
  rest: function () {
    this.tone(220, 0.7, 'sine', 0.12, 330);
    this.tone(330, 0.9, 'sine', 0.08, 495);
    this.noise(0.7, 900, 0.8, 0.06);
  },
  portal: function () {
    this.tone(262, 0.85, 'sine', 0.13, 392);
    this.tone(392, 1.05, 'triangle', 0.08, 523);
    this.noise(0.65, 1100, 1.2, 0.07);
  },
  endingLink: function () {
    this.tone(146.8, 2.4, 'sine', 0.16, 220);
    this.tone(220, 2.6, 'triangle', 0.11, 293.6);
    this.tone(440, 2.2, 'sine', 0.07, 587.3);
    this.noise(1.6, 650, 0.7, 0.10);
  },
  endingFade: function () {
    this.tone(220, 2.4, 'sine', 0.14, 130.8);
    this.tone(164.8, 2.8, 'sine', 0.10, 110);
    this.noise(2.0, 320, 0.6, 0.07);
  }
};

/* ------------------------------ 粒子与刀光 ------------------------------ */
S.fx = {
  list: [],
  swings: [],

  clear: function () { this.list.length = 0; this.swings.length = 0; },

  add: function (p) {
    p.max = p.max || p.life || 1;
    this.list.push(p);
    if (this.list.length > 900) this.list.splice(0, 250);
  },

  dot: function (x, y, vx, vy, life, size, color, opts) {
    var p = { x: x, y: y, vx: vx, vy: vy, life: life, size: size, color: color, type: 'dot', drag: 2, grav: 0, add: false };
    if (opts) for (var k in opts) p[k] = opts[k];
    this.add(p);
  },

  spark: function (x, y, vx, vy, life, size, color) {
    this.add({ x: x, y: y, vx: vx, vy: vy, life: life, size: size, color: color, type: 'spark', drag: 4, add: true });
  },

  ring: function (x, y, r, grow, life, color, width) {
    this.add({ x: x, y: y, vx: 0, vy: 0, life: life, size: r, grow: grow, color: color, type: 'ring', width: width || 2, add: true });
  },

  burst: function (x, y, n, color, speed, size, life) {
    speed = speed || 220; size = size || 2; life = life || 0.45;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * S.TAU;
      var sp = S.rand(speed * 0.25, speed);
      if (Math.random() < 0.5) {
        this.spark(x, y, Math.cos(a) * sp, Math.sin(a) * sp, S.rand(life * 0.5, life), size, color);
      } else {
        this.dot(x, y, Math.cos(a) * sp * 0.6, Math.sin(a) * sp * 0.6, S.rand(life * 0.6, life * 1.3), S.rand(1, 2.4), color,
          { drag: 3, grav: 120 });
      }
    }
  },

  swing: function (x, y, angle, arc, radius, dur, color) {
    this.swings.push({
      x: x, y: y, angle: angle, arc: arc, r: radius,
      t: 0, dur: dur || 0.18,
      color: color || 'rgba(235,240,250,0.92)'
    });
  },

  update: function (dt) {
    var list = this.list;
    for (var i = list.length - 1; i >= 0; i--) {
      var p = list[i];
      p.life -= dt;
      if (p.life <= 0) { list.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      var drag = p.drag === undefined ? 2 : p.drag;
      if (drag) {
        var f = Math.max(0, 1 - drag * dt);
        p.vx *= f; p.vy *= f;
      }
      if (p.grav) p.vy += p.grav * dt;
      if (p.grow) p.size += p.grow * dt;
    }
    var sw = this.swings;
    for (var j = sw.length - 1; j >= 0; j--) {
      sw[j].t += dt;
      if (sw[j].t >= sw[j].dur) sw.splice(j, 1);
    }
  },

  draw: function (ctx) {
    var list = this.list, i, p, a;
    var prevComp = ctx.globalCompositeOperation;
    var isAdd = false;

    for (i = 0; i < list.length; i++) {
      p = list[i];
      a = p.life / p.max;
      if (a <= 0) continue;
      if (!!p.add !== isAdd) {
        isAdd = !!p.add;
        ctx.globalCompositeOperation = isAdd ? 'lighter' : 'source-over';
      }
      ctx.globalAlpha = a;
      if (p.type === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.020, p.y - p.vy * 0.020);
        ctx.stroke();
      } else if (p.type === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.width;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, p.size), 0, S.TAU);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.4, p.size), 0, S.TAU);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'lighter';

    /* 新月形多层锋利刀光 */
    var sw = this.swings;
    for (i = 0; i < sw.length; i++) {
      var s = sw[i];
      var k = S.clamp(s.t / s.dur, 0, 1);
      var sweep = S.easeOut(Math.min(1, k * 1.32));
      var a0 = s.angle - s.arc * 0.5;
      var a1 = a0 + s.arc * sweep;
      var tailA = Math.max(a0, a1 - s.arc * (0.72 - k * 0.25));
      var fade = (1 - k) * (1 - k * 0.35);

      /* 外层新月刃带 */
      ctx.globalAlpha = 0.24 * fade;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, tailA, a1);
      ctx.arc(s.x, s.y, s.r * 0.62, a1, tailA, true);
      ctx.closePath();
      ctx.fill();

      /* 锋芒外弧 */
      ctx.globalAlpha = 0.78 * fade;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 4.2 * (1 - k * 0.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * 0.96, tailA, a1);
      ctx.stroke();

      /* 白炽核心亮边 */
      ctx.globalAlpha = 0.85 * fade;
      ctx.strokeStyle = 'rgba(255,252,244,0.95)';
      ctx.lineWidth = 1.8 * (1 - k * 0.4);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * 0.98, Math.max(tailA, a1 - 0.55), a1);
      ctx.stroke();
    }

    ctx.globalCompositeOperation = prevComp || 'source-over';
    ctx.globalAlpha = 1;
    ctx.lineCap = 'butt';
  }
};

/* ------------------------------ 摄像机 ------------------------------ */
S.Camera = {
  x: 0, y: 0,
  ox: 0, oy: 0,
  renderOx: undefined, renderOy: undefined,
  viewW: S.W, viewH: S.H,
  shakeT: 0, shakeDur: 0, shakeMag: 0,
  sx: 0, sy: 0,

  setViewport: function (vw, vh) {
    this.viewW = (typeof vw === 'number' && isFinite(vw) && vw > 0) ? vw : S.W;
    this.viewH = (typeof vh === 'number' && isFinite(vh) && vh > 0) ? vh : S.H;
  },

  snap: function (px, py, bounds) {
    var vw = this.viewW || S.W;
    var vh = this.viewH || S.H;
    this.x = px - vw / 2;
    this.y = py - vh / 2;
    if (bounds) {
      this.x = this.axis(this.x, bounds.x0, bounds.x1, vw);
      this.y = this.axis(this.y, bounds.y0, bounds.y1, vh);
    }
    this.ox = this.x; this.oy = this.y;
    this.renderOx = this.ox; this.renderOy = this.oy;
  },

  follow: function (px, py, dt, bounds, leadX, leadY) {
    var vw = this.viewW || S.W;
    var vh = this.viewH || S.H;
    var tx = px - vw / 2 + (leadX || 0);
    var ty = py - vh / 2 + (leadY || 0);
    if (bounds) {
      tx = this.axis(tx, bounds.x0, bounds.x1, vw);
      ty = this.axis(ty, bounds.y0, bounds.y1, vh);
    }
    var k = 1 - Math.exp(-6.5 * dt);
    this.x = S.lerp(this.x, tx, k);
    this.y = S.lerp(this.y, ty, k);
  },

  axis: function (v, lo, hi, size) {
    if (hi - lo <= size) return (lo + hi - size) / 2;
    return S.clamp(v, lo, hi - size);
  },

  update: function (dt) {
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      var m = this.shakeMag * Math.max(0, this.shakeT / this.shakeDur);
      this.sx = (Math.random() * 2 - 1) * m;
      this.sy = (Math.random() * 2 - 1) * m;
    } else {
      this.sx = 0; this.sy = 0;
    }
    this.ox = this.x + this.sx;
    this.oy = this.y + this.sy;
    this.renderOx = this.ox;
    this.renderOy = this.oy;
  },

  shake: function (mag, dur) {
    if (mag >= this.shakeMag || this.shakeT <= 0) {
      this.shakeMag = mag;
      this.shakeDur = dur || 0.25;
      this.shakeT = this.shakeDur;
    }
  },

  apply: function (ctx) {
    ctx.translate(-Math.round(this.ox), -Math.round(this.oy));
  },

  screenToWorld: function (sx, sy) {
    var vw = this.viewW || S.W;
    var vh = this.viewH || S.H;
    return {
      x: this.ox + (sx / S.W) * vw,
      y: this.oy + (sy / S.H) * vh
    };
  },

  worldToScreen: function (wx, wy) {
    var vw = this.viewW || S.W;
    var vh = this.viewH || S.H;
    var ox = (this.renderOx !== undefined) ? this.renderOx : this.ox;
    var oy = (this.renderOy !== undefined) ? this.renderOy : this.oy;
    return {
      x: ((wx - ox) / vw) * S.W,
      y: ((wy - oy) / vh) * S.H
    };
  },

  sxOf: function (wx) { return this.worldToScreen(wx, 0).x; },
  syOf: function (wy) { return this.worldToScreen(0, wy).y; }
};

/* ------------------------------ 输入 ------------------------------ */
S.Input = {
  keys: Object.create(null),
  pressed: Object.create(null),
  mouse: { x: S.W / 2, y: S.H / 2, left: false, right: false, leftHit: false, rightHit: false },
  wheelDelta: 0,
  anyPressed: false,
  canvas: null,

  init: function (canvas) {
    if (typeof window === 'undefined' || !canvas) return;
    var self = this;
    this.canvas = canvas;

    var ignoreAny = {
      KeyM: 1, Escape: 1, PrintScreen: 1, ScrollLock: 1, Pause: 1,
      CapsLock: 1, NumLock: 1, ContextMenu: 1,
      ShiftLeft: 1, ShiftRight: 1, ControlLeft: 1, ControlRight: 1,
      AltLeft: 1, AltRight: 1, MetaLeft: 1, MetaRight: 1,
      F1: 1, F2: 1, F3: 1, F4: 1, F5: 1, F6: 1,
      F7: 1, F8: 1, F9: 1, F10: 1, F11: 1, F12: 1
    };

    window.addEventListener('keydown', function (e) {
      S.Audio.init();
      if (!e.repeat) {
        self.pressed[e.code] = true;
        if (!ignoreAny[e.code]) self.anyPressed = true;
      }
      self.keys[e.code] = true;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].indexOf(e.code) >= 0) e.preventDefault();
    });
    window.addEventListener('keyup', function (e) { self.keys[e.code] = false; });
    window.addEventListener('blur', function () {
      self.keys = Object.create(null);
      self.mouse.left = false;
      self.mouse.right = false;
    });

    if (typeof canvas.addEventListener === 'function') {
      canvas.addEventListener('mousemove', function (e) { self.trackMouse(e); });
      canvas.addEventListener('mousedown', function (e) {
        S.Audio.init();
        self.trackMouse(e);
        if (e.button === 0) { self.mouse.left = true; self.mouse.leftHit = true; }
        if (e.button === 2) { self.mouse.right = true; self.mouse.rightHit = true; }
        self.anyPressed = true;
        e.preventDefault();
      });
      canvas.addEventListener('wheel', function (e) {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        var dy = e ? (Number(e.deltaY) || 0) : 0;
        self.wheelDelta += dy;
      }, { passive: false });
      canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }
    window.addEventListener('mouseup', function (e) {
      if (e.button === 0) self.mouse.left = false;
      if (e.button === 2) self.mouse.right = false;
    });
  },

  trackMouse: function (e) {
    var r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.mouse.x = S.clamp((e.clientX - r.left) / r.width * S.W, 0, S.W);
    this.mouse.y = S.clamp((e.clientY - r.top) / r.height * S.H, 0, S.H);
  },

  down: function (code) { return !!this.keys[code]; },
  justPressed: function (code) { return !!this.pressed[code]; },
  shift: function () { return !!(this.keys['ShiftLeft'] || this.keys['ShiftRight']); },

  moveX: function () {
    var v = 0;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) v -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) v += 1;
    return v;
  },
  moveY: function () {
    var v = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) v -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) v += 1;
    return v;
  },

  aimAngle: function (wx, wy) {
    var w = S.Camera.screenToWorld(this.mouse.x, this.mouse.y);
    return Math.atan2(w.y - wy, w.x - wx);
  },

  endFrame: function () {
    this.pressed = Object.create(null);
    this.anyPressed = false;
    this.wheelDelta = 0;
    this.mouse.leftHit = false;
    this.mouse.rightHit = false;
  }
};

/* ------------------------------ 文字与框线 ------------------------------ */
S.spacedText = function (ctx, text, cx, y, spacing) {
  var i, widths = [], total = 0;
  var align = ctx.textAlign;
  ctx.textAlign = 'left';
  for (i = 0; i < text.length; i++) {
    var w = ctx.measureText(text[i]).width;
    widths.push(w);
    total += w + spacing;
  }
  total -= spacing;
  var x = cx - total / 2;
  for (i = 0; i < text.length; i++) {
    ctx.fillText(text[i], x, y);
    x += widths[i] + spacing;
  }
  ctx.textAlign = align;
  return total;
};

S.roundRect = function (ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
};

/* 暗黑魂系雕花双线边框（带四角菱形铆钉） */
S.drawFiligreeFrame = function (ctx, x, y, w, h, opts) {
  opts = opts || {};
  var bg = opts.bg || 'rgba(7,8,12,0.78)';
  var border = opts.border || 'rgba(196,170,124,0.42)';
  var inner = opts.inner || 'rgba(235,212,168,0.14)';
  var corner = opts.corner || 'rgba(220,192,138,0.68)';
  var r = opts.r || 4;

  ctx.save();
  ctx.fillStyle = bg;
  S.roundRect(ctx, x, y, w, h, r);
  ctx.fill();

  ctx.strokeStyle = border;
  ctx.lineWidth = 1.25;
  S.roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
  ctx.stroke();

  if (w > 24 && h > 16) {
    ctx.strokeStyle = inner;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 3.5, y + 3.5, w - 7, h - 7);
  }

  /* 四角微小菱形饰钉 */
  var d = opts.diamond || 3.2;
  if (d > 0) {
    var pts = [
      [x + 1, y + 1], [x + w - 1, y + 1],
      [x + 1, y + h - 1], [x + w - 1, y + h - 1]
    ];
    ctx.fillStyle = corner;
    for (var i = 0; i < pts.length; i++) {
      var px = pts[i][0], py = pts[i][1];
      ctx.beginPath();
      ctx.moveTo(px, py - d);
      ctx.lineTo(px + d, py);
      ctx.lineTo(px, py + d);
      ctx.lineTo(px - d, py);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
};

/* ------------------------------ 魂系五维属性 / 派生数值 / 出身职业 ------------------------------ */
S.ATTRIBUTES = {
  ORDER: ['vigor', 'endurance', 'strength', 'dexterity', 'arcane'],
  MAP: {
    vigor: {
      id: 'vigor',
      zh: '生命',
      en: 'Vigor',
      short: 'VIG',
      color: '#d96b5a',
      scales: ['maxHp', 'damageReduction', 'poise'],
      desc: '提升最大生命值、伤害减免与强韧度'
    },
    endurance: {
      id: 'endurance',
      zh: '耐力',
      en: 'Endurance',
      short: 'END',
      color: '#7ac77e',
      scales: ['maxStamina', 'damageReduction', 'maxHp', 'staminaRegen', 'moveSpeed', 'poise'],
      desc: '提升精力上限、精力回复、伤害减免、生命、移速与强韧'
    },
    strength: {
      id: 'strength',
      zh: '力量',
      en: 'Strength',
      short: 'STR',
      color: '#e09d58',
      scales: ['attackPower', 'attackDistance', 'attackRange', 'maxStamina'],
      desc: '提升攻击倍率、挥砍距离、扇区张角与精力上限'
    },
    dexterity: {
      id: 'dexterity',
      zh: '灵巧',
      en: 'Dexterity',
      short: 'DEX',
      color: '#72b6e8',
      scales: ['attackSpeed', 'moveSpeed', 'attackPower', 'attackDistance', 'statusBuildup', 'statusProcChance'],
      desc: '提升攻击速度、移动速度、攻击倍率、攻击距离与状态积蓄'
    },
    arcane: {
      id: 'arcane',
      zh: '感应',
      en: 'Arcane',
      short: 'ARC',
      color: '#b68ce8',
      scales: ['statusBuildup', 'statusProcChance', 'staminaRegen', 'attackSpeed', 'riposteMul'],
      desc: '提升状态积蓄、触发率、精力回复、攻速与处决（钩子未激活）'
    }
  },
  get: function (id) {
    return this.MAP[id] || null;
  },
  all: function () {
    var out = [];
    for (var i = 0; i < this.ORDER.length; i++) out.push(this.MAP[this.ORDER[i]]);
    return out;
  }
};

S.Stats = {
  sanitizeAttrs: function (attrs) {
    var src = attrs || {};
    var out = {};
    var order = S.ATTRIBUTES.ORDER;
    for (var i = 0; i < order.length; i++) {
      var k = order[i];
      var raw = src[k];
      var n = (raw === undefined || raw === null || raw === '') ? NaN : Number(raw);
      out[k] = isFinite(n) ? Math.max(1, Math.round(n)) : 10;
    }
    return out;
  },

  computePlayerStats: function (attrs) {
    var a = this.sanitizeAttrs(attrs);
    var vigor = a.vigor;
    var endurance = a.endurance;
    var strength = a.strength;
    var dexterity = a.dexterity;
    var arcane = a.arcane;

    var maxHp = Math.round(30 + vigor * 6 + endurance * 2);
    var maxStamina = Math.round(56 + endurance * 3.4 + strength * 1.0);
    var staminaRegen = +(31 + endurance * 1.5 + arcane * 0.6).toFixed(1);
    var moveSpeed = Math.round(206 + dexterity * 2.8 + endurance * 0.6);
    var guardSpeed = Math.round(moveSpeed * 0.383);
    var attackSpeed = +(0.83 + dexterity * 0.014 + arcane * 0.003).toFixed(3);
    var attackPower = +(0.54 + strength * 0.036 + dexterity * 0.010).toFixed(3);
    var reachMul = +(0.90 + strength * 0.007 + dexterity * 0.003).toFixed(3);
    var arcMul = +(0.94 + strength * 0.006).toFixed(3);
    var attackDistance = Math.round(100 * reachMul);
    var heavyAttackDistance = Math.round(126 * reachMul);
    var attackRange = +(2.0 * arcMul).toFixed(3);
    var heavyAttackRange = +(1.55 * arcMul).toFixed(3);
    var sectorArea = Math.round(0.5 * attackDistance * attackDistance * attackRange);
    var heavySectorArea = Math.round(0.5 * heavyAttackDistance * heavyAttackDistance * heavyAttackRange);
    var damageReduction = +S.clamp(vigor * 0.003 + endurance * 0.009 - 0.05, 0.01, 0.60).toFixed(4);
    var poise = Math.round(10 + vigor * 1.5 + endurance * 1.5);
    var riposteMul = +(0.90 + arcane * 0.010).toFixed(3);
    var statusBuildup = +(4 + arcane * 1.4 + dexterity * 0.2).toFixed(1);
    var statusProcChance = +S.clamp(0.03 + arcane * 0.015 + dexterity * 0.002, 0.05, 0.75).toFixed(4);

    return {
      attrs: a,
      maxHp: maxHp,
      maxStamina: maxStamina,
      staminaRegen: staminaRegen,
      moveSpeed: moveSpeed,
      guardSpeed: guardSpeed,
      attackSpeed: attackSpeed,
      attackPower: attackPower,
      reachMul: reachMul,
      arcMul: arcMul,
      attackDistance: attackDistance,
      heavyAttackDistance: heavyAttackDistance,
      attackRange: attackRange,
      heavyAttackRange: heavyAttackRange,
      sectorArea: sectorArea,
      heavySectorArea: heavySectorArea,
      damageReduction: damageReduction,
      poise: poise,
      riposteMul: riposteMul,
      statusBuildup: statusBuildup,
      statusProcChance: statusProcChance,
      statusResistance: 1.0,
      statusHookActive: false
    };
  },

  normalizeEnemyStats: function (raw) {
    var r = raw || {};
    var dist = Number(r.attackDistance !== undefined ? r.attackDistance : r.range) || 0;
    var arc = Number(r.attackRange !== undefined ? r.attackRange : r.arc) || 0;
    var area = r.sectorArea !== undefined ? Number(r.sectorArea) : Math.round(0.5 * dist * dist * arc);
    return {
      maxHp: Math.max(1, Number(r.maxHp !== undefined ? r.maxHp : r.hp) || 50),
      maxStamina: Math.max(1, Number(r.maxStamina) || 60),
      staminaRegen: Math.max(0, Number(r.staminaRegen) || 20),
      staminaCost: Math.max(0, Number(r.staminaCost) || 15),
      moveSpeed: Math.max(0, Number(r.moveSpeed !== undefined ? r.moveSpeed : r.speed) || 100),
      attackSpeed: Math.max(0.4, Number(r.attackSpeed) || 1.0),
      attackDistance: dist,
      attackRange: arc,
      sectorArea: area,
      attackPower: Math.max(0, Number(r.attackPower !== undefined ? r.attackPower : r.dmg) || 10),
      damageReduction: S.clamp(Number(r.damageReduction) || 0, 0, 0.8),
      poise: Math.max(1, Number(r.poise) || 40),
      statusBuildup: Math.max(0, Number(r.statusBuildup) || 0),
      statusProcChance: S.clamp(Number(r.statusProcChance) || 0, 0, 1),
      statusResistance: Math.max(0.1, Number(r.statusResistance) || 1.0),
      statusHookActive: false
    };
  }
};

S.CLASSES = {
  ORDER: ['vagabond', 'hero', 'warrior', 'bandit'],
  DEFAULT_ID: 'vagabond',
  MAP: {
    vagabond: {
      id: 'vagabond',
      zh: '流浪骑士',
      en: 'VAGABOND',
      tag: '均衡重装',
      desc: '高生命与坚韧身板，攻守均衡的王国流放骑士。',
      sprite: 'vagabond',
      accent: ['#9cb6de', 'rgba(156,182,222,0.42)', 'rgba(108,138,188,0.18)'],
      attrs: { vigor: 15, endurance: 11, strength: 14, dexterity: 13, arcane: 7 }
    },
    hero: {
      id: 'hero',
      zh: '勇者',
      en: 'HERO',
      tag: '狂战巨力',
      desc: '极致力量的荒原豪杰，挥砍沉重且攻击范围宽广。',
      accent: ['#e69a5c', 'rgba(230,154,92,0.42)', 'rgba(196,104,48,0.18)'],
      attrs: { vigor: 14, endurance: 12, strength: 16, dexterity: 9, arcane: 11 }
    },
    warrior: {
      id: 'warrior',
      zh: '剑士',
      en: 'WARRIOR',
      tag: '疾风灵巧',
      desc: '游牧秘剑流派传人，步法迅捷、出招凌厉迅猛。',
      accent: ['#78c8ea', 'rgba(120,200,234,0.42)', 'rgba(64,148,196,0.18)'],
      attrs: { vigor: 11, endurance: 11, strength: 10, dexterity: 16, arcane: 9 }
    },
    bandit: {
      id: 'bandit',
      zh: '盗贼',
      en: 'BANDIT',
      tag: '诡谲感应',
      desc: '潜伏阴影的狡黠掠夺者，拥有高额感应与处决专精。',
      accent: ['#ba8ee8', 'rgba(186,142,232,0.42)', 'rgba(138,88,188,0.18)'],
      attrs: { vigor: 10, endurance: 10, strength: 9, dexterity: 13, arcane: 14 }
    }
  },
  get: function (id) {
    return (id && this.MAP[id]) ? this.MAP[id] : this.MAP[this.DEFAULT_ID];
  },
  all: function () {
    var out = [];
    for (var i = 0; i < this.ORDER.length; i++) out.push(this.MAP[this.ORDER[i]]);
    return out;
  }
};
