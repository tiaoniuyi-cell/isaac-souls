/* =====================================================================
 *  灰烬余火 · ASHES REMAIN
 *  renderer.js —— 2.5D 斜俯视建筑渲染 / 预烘焙地表 / 动态光照 / 角色重绘
 * ===================================================================== */
var S = (window.S = window.S || {});

S.Renderer = {
  lightCanvas: null,
  lightCtx: null,
  lightScale: 0.25,
  lightSprite: null,
  vignette: null,
  pixelCanvas: null,
  pixelCtx: null,
  sharpCanvas: null,
  sharpCtx: null,
  glowSprites: Object.create(null),
  torchHaloSprites: Object.create(null),
  roomCache: Object.create(null),
  cacheGenId: -1,
  cacheScale: 1,
  weather: [],
  stars: null,

  ensureLightCanvas: function (lw, lh) {
    if (!this.lightCanvas) {
      this.lightCanvas = document.createElement('canvas');
      this.lightCtx = this.lightCanvas.getContext('2d');
    }
    if (this.lightCanvas.width !== lw || this.lightCanvas.height !== lh) {
      this.lightCanvas.width = lw;
      this.lightCanvas.height = lh;
    }
  },

  ensurePixelCanvases: function (artW, artH, sharpW, sharpH) {
    if (!this.pixelCanvas) {
      this.pixelCanvas = document.createElement('canvas');
      this.pixelCtx = this.pixelCanvas.getContext('2d');
    }
    if (this.pixelCanvas.width !== artW || this.pixelCanvas.height !== artH) {
      this.pixelCanvas.width = artW;
      this.pixelCanvas.height = artH;
    }
    if (!this.sharpCanvas) {
      this.sharpCanvas = document.createElement('canvas');
      this.sharpCtx = this.sharpCanvas.getContext('2d');
    }
    if (this.sharpCanvas.width !== sharpW || this.sharpCanvas.height !== sharpH) {
      this.sharpCanvas.width = sharpW;
      this.sharpCanvas.height = sharpH;
    }
  },

  drawProp: function (ctx, id, wx, wy, frameIdx) {
    if (S.Sprites && S.Sprites.drawProp) {
      return S.Sprites.drawProp(ctx, id, wx, wy, frameIdx);
    }
    return false;
  },

  setRenderScale: function (scale) {
    var next = S.clamp(scale || 1, 1, 2.5);
    if (Math.abs(next - this.cacheScale) > 0.01) {
      this.cacheScale = next;
      this.roomCache = Object.create(null);
    }
  },

  init: function () {
    var lw = Math.round(S.W * this.lightScale);
    var lh = Math.round(S.H * this.lightScale);
    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = lw;
    this.lightCanvas.height = lh;
    this.lightCtx = this.lightCanvas.getContext('2d');
    this.lightSprite = this.makeLightSprite();
    this.vignette = this.makeVignette();
    this.glowSprites = Object.create(null);
    this.torchHaloSprites = Object.create(null);
    this.roomCache = Object.create(null);
    this.stars = this.makeStars();
    this.onBiomeChange(S.World.biomeId || 'lothric');
  },

  makeStars: function () {
    var R = S.mulberry32(904217);
    var out = [];
    for (var i = 0; i < 140; i++) {
      out.push({
        x: R() * S.W,
        y: R() * S.H,
        r: 0.6 + R() * 1.5,
        phase: R() * S.TAU,
        speed: 1.2 + R() * 2.5,
        tint: R() < 0.35 ? '#9eeeff' : (R() < 0.7 ? '#d8e6ff' : '#c6b8ff')
      });
    }
    return out;
  },

  onBiomeChange: function (biomeId) {
    this.roomCache = Object.create(null);
    this.cacheGenId = S.World.genId;
    this.weather = [];
    var biome = S.Biomes.get(biomeId);
    var w = biome.palette.weather;
    if (!w) return;
    for (var i = 0; i < w.count; i++) {
      this.weather.push(this.makeWeatherParticle(w, true));
    }
  },

  makeWeatherParticle: function (w, randomPos) {
    var x = randomPos ? Math.random() * S.W : (w.vx < 0 ? S.W + S.rand(0, 40) : (w.vx > 0 ? -S.rand(0, 40) : Math.random() * S.W));
    var y = randomPos ? Math.random() * S.H : (w.vy < 0 ? S.H + S.rand(0, 30) : -S.rand(0, 30));
    if (!randomPos && Math.random() < 0.45) {
      x = Math.random() * S.W;
      y = w.vy < 0 ? S.H + 10 : -10;
    }
    return {
      x: x,
      y: y,
      vx: w.vx * S.rand(0.55, 1.35) + S.rand(-10, 10),
      vy: w.vy * S.rand(0.55, 1.35) + S.rand(-6, 6),
      size: S.rand(w.size[0], w.size[1]),
      phase: Math.random() * S.TAU,
      alpha: S.rand(0.35, 1.0),
      alt: Math.random() < 0.38
    };
  },

  updateWeather: function (dt, biomeId) {
    var biome = S.Biomes.get(biomeId);
    var w = biome.palette.weather;
    if (!w) return;
    while (this.weather.length < w.count) this.weather.push(this.makeWeatherParticle(w, true));
    if (this.weather.length > w.count) this.weather.length = w.count;

    for (var i = 0; i < this.weather.length; i++) {
      var p = this.weather[i];
      p.phase += dt * 1.9;
      p.x += (p.vx + Math.sin(p.phase) * 11) * dt;
      p.y += p.vy * dt;
      if (p.x < -50) p.x += S.W + 100;
      else if (p.x > S.W + 50) p.x -= S.W + 100;
      if (p.y < -50) p.y += S.H + 100;
      else if (p.y > S.H + 50) p.y -= S.H + 100;
    }
  },

  drawWeather: function (ctx, biome, w, h) {
    var wcfg = biome.palette.weather;
    if (!wcfg || !this.weather.length) return;
    var cw = w || S.W;
    var ch = h || S.H;
    var sx = cw / S.W;
    var sy = ch / S.H;
    ctx.save();
    if (wcfg.add) ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < this.weather.length; i++) {
      var p = this.weather[i];
      var tw = 0.65 + Math.sin(p.phase * 1.6) * 0.35;
      ctx.globalAlpha = p.alpha * tw;
      ctx.fillStyle = p.alt ? wcfg.color2 : wcfg.color;
      ctx.beginPath();
      var px = p.x * sx;
      var py = p.y * sy;
      var ps = Math.max(0.5, p.size * sx);
      if (wcfg.type === 'embers' || wcfg.type === 'eclipse_ash') {
        ctx.ellipse(px, py, ps * 1.1, ps * 0.65, -0.4, 0, S.TAU);
      } else {
        ctx.arc(px, py, ps, 0, S.TAU);
      }
      ctx.fill();
    }
    ctx.restore();
  },

  makeVignette: function () {
    var w = Math.round(S.W * this.lightScale);
    var h = Math.round(S.H * this.lightScale);
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var g = c.getContext('2d');
    var rg = g.createRadialGradient(w / 2, h / 2, h * 0.24, w / 2, h / 2, h * 0.84);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(0.58, 'rgba(0,0,0,0.06)');
    rg.addColorStop(1, 'rgba(0,0,0,0.38)');
    g.fillStyle = rg;
    g.fillRect(0, 0, w, h);
    return c;
  },

  makeLightSprite: function () {
    var R = 64;
    var c = document.createElement('canvas');
    c.width = R * 2;
    c.height = R * 2;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(R, R, R * 0.02, R, R, R);
    grd.addColorStop(0, 'rgba(0,0,0,1)');
    grd.addColorStop(0.45, 'rgba(0,0,0,0.88)');
    grd.addColorStop(0.76, 'rgba(0,0,0,0.34)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, R * 2, R * 2);
    return c;
  },

  getGlowSprite: function (biome) {
    if (this.glowSprites[biome.id]) return this.glowSprites[biome.id];
    var R = 64;
    var c = document.createElement('canvas');
    c.width = R * 2;
    c.height = R * 2;
    var g = c.getContext('2d');
    var col = biome.palette.glowColor || [255, 158, 70];
    var str = biome.palette.glowStrength || 0.16;
    var grd = g.createRadialGradient(R, R, 0, R, R, R);
    grd.addColorStop(0, S.rgba(col, str));
    grd.addColorStop(0.45, S.rgba(col, str * 0.42));
    grd.addColorStop(1, S.rgba(col, 0));
    g.fillStyle = grd;
    g.fillRect(0, 0, R * 2, R * 2);
    this.glowSprites[biome.id] = c;
    return c;
  },

  getTorchHaloSprite: function (biome) {
    if (this.torchHaloSprites[biome.id]) return this.torchHaloSprites[biome.id];
    var R = 36;
    var c = document.createElement('canvas');
    c.width = R * 2;
    c.height = R * 2;
    var g = c.getContext('2d');
    var pal = biome.palette;
    var grd = g.createRadialGradient(R, R, 1, R, R, R);
    grd.addColorStop(0, pal.flameMid);
    grd.addColorStop(0.45, pal.flameMid);
    grd.addColorStop(1, pal.flameOuter);
    g.fillStyle = grd;
    g.fillRect(0, 0, R * 2, R * 2);
    this.torchHaloSprites[biome.id] = c;
    return c;
  },

  /* ==================================================================
   *  1. 墙外深渊远景（九大区域各自独特视觉）
   * ================================================================== */
  drawExteriorBackdrop: function (ctx, biome, time, w, h, ox, oy) {
    var cw = w || S.W;
    var ch = h || S.H;
    var camOx = ox !== undefined ? ox : S.Camera.ox;
    var camOy = oy !== undefined ? oy : S.Camera.oy;
    var scX = cw / S.W;
    var scY = ch / S.H;
    var pal = biome.palette;
    var bg = ctx.createLinearGradient(0, 0, 0, ch);
    bg.addColorStop(0, pal.voidBg[0]);
    bg.addColorStop(0.52, pal.voidBg[1]);
    bg.addColorStop(1, pal.voidBg[2]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    var px = -((camOx * 0.12 * scX) % cw);
    var py = -((camOy * 0.12 * scY) % ch);
    var style = pal.voidStyle;
    var i, x, y;

    ctx.save();
    if (style === 'cosmos') {
      /* 希芙拉河：地底星云 + 群星 */
      var neb = ctx.createRadialGradient(cw * 0.35 + px * 0.15, ch * 0.3, 40 * scX, cw * 0.5, ch * 0.45, cw * 0.7);
      neb.addColorStop(0, 'rgba(52,168,196,0.12)');
      neb.addColorStop(0.5, 'rgba(66,54,132,0.08)');
      neb.addColorStop(1, 'rgba(5,9,26,0)');
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, cw, ch);

      for (i = 0; i < this.stars.length; i++) {
        var st = this.stars[i];
        var sx = (st.x * scX + px * 0.4 + cw * 2) % cw;
        var sy = (st.y * scY + py * 0.4 + ch * 2) % ch;
        var a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(time * st.speed + st.phase));
        ctx.globalAlpha = a;
        ctx.fillStyle = st.tint;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.5, st.r * scX), 0, S.TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (style === 'lava') {
      /* 熔铁城：深渊下方缓慢脉动的岩浆裂隙 */
      var pulse = 0.65 + Math.sin(time * 1.4) * 0.18;
      ctx.strokeStyle = 'rgba(255,104,34,' + (0.20 * pulse) + ')';
      ctx.lineWidth = Math.max(1, 10 * scX);
      ctx.lineCap = 'round';
      for (i = -1; i < 6; i++) {
        var ly = ((i * 155 * scY + py * 0.6 + ch * 2) % (ch + 160 * scY)) - 80 * scY;
        ctx.beginPath();
        ctx.moveTo(-40 * scX, ly);
        ctx.bezierCurveTo(cw * 0.28, ly + 42 * scY, cw * 0.62, ly - 48 * scY, cw + 40 * scX, ly + 16 * scY);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,196,98,' + (0.18 * pulse) + ')';
      ctx.lineWidth = Math.max(1, 2.5 * scX);
      for (i = -1; i < 6; i++) {
        var ly2 = ((i * 155 * scY + py * 0.6 + ch * 2) % (ch + 160 * scY)) - 80 * scY;
        ctx.beginPath();
        ctx.moveTo(-40 * scX, ly2);
        ctx.bezierCurveTo(cw * 0.28, ly2 + 42 * scY, cw * 0.62, ly2 - 48 * scY, cw + 40 * scX, ly2 + 16 * scY);
        ctx.stroke();
      }
    } else if (style === 'archtrees') {
      /* 灰烬湖：深青绿古海波纹 + 巨型暗影古树干 */
      ctx.strokeStyle = 'rgba(98,196,192,0.11)';
      ctx.lineWidth = Math.max(1, 1.4 * scX);
      for (i = 0; i < 14; i++) {
        y = ((i * 58 * scY + py * 0.5 + ch * 2) % (ch + 60 * scY)) - 20 * scY;
        var shift = Math.sin(time * 0.7 + i) * 18 * scX;
        ctx.beginPath();
        ctx.moveTo(-20 * scX, y);
        ctx.quadraticCurveTo(cw * 0.5 + shift, y + 8 * scY, cw + 20 * scX, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(3,14,17,0.72)';
      for (i = 0; i < 7; i++) {
        var tx = ((i * 210 * scX + px * 0.5 + cw * 2) % (cw + 200 * scX)) - 100 * scX;
        var tw = (32 + (i % 3) * 16) * scX;
        ctx.beginPath();
        ctx.moveTo(tx - tw * 0.6, 0);
        ctx.lineTo(tx + tw * 0.6, 0);
        ctx.lineTo(tx + tw, ch);
        ctx.lineTo(tx - tw, ch);
        ctx.closePath();
        ctx.fill();
      }
    } else if (style === 'eclipse') {
      /* 初始火炉：苍穹暗环日蚀（Darksign Eclipse） */
      var ex = cw * 0.5 + px * 0.08;
      var ey = ch * 0.22;
      var halo = ctx.createRadialGradient(ex, ey, 42 * scX, ex, ey, 220 * scX);
      halo.addColorStop(0, 'rgba(255,96,34,0.22)');
      halo.addColorStop(0.55, 'rgba(180,44,18,0.09)');
      halo.addColorStop(1, 'rgba(20,6,6,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(ex, ey, 220 * scX, 0, S.TAU);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,134,54,0.34)';
      ctx.lineWidth = Math.max(1.5, 5 * scX);
      ctx.beginPath();
      ctx.arc(ex, ey, 56 * scX, 0, S.TAU);
      ctx.stroke();
      ctx.fillStyle = '#090304';
      ctx.beginPath();
      ctx.arc(ex, ey, 51 * scX, 0, S.TAU);
      ctx.fill();
    } else if (style === 'cathedral') {
      /* 亚诺尔隆德：琥珀黄昏天光 + 远景大教堂飞扶壁剪影 */
      var sun = ctx.createRadialGradient(cw * 0.5, ch * 0.16, 20 * scX, cw * 0.5, ch * 0.28, cw * 0.65);
      sun.addColorStop(0, 'rgba(235,142,56,0.18)');
      sun.addColorStop(0.6, 'rgba(140,68,26,0.08)');
      sun.addColorStop(1, 'rgba(26,14,7,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, cw, ch);

      ctx.fillStyle = 'rgba(24,12,7,0.48)';
      for (i = 0; i < 10; i++) {
        x = ((i * 145 * scX + px * 0.35 + cw * 2) % (cw + 140 * scX)) - 70 * scX;
        var h2 = (90 + (i % 3) * 42) * scY;
        ctx.beginPath();
        ctx.moveTo(x - 16 * scX, ch);
        ctx.lineTo(x - 12 * scX, ch - h2);
        ctx.lineTo(x, ch - h2 - 42 * scY);
        ctx.lineTo(x + 12 * scX, ch - h2);
        ctx.lineTo(x + 16 * scX, ch);
        ctx.closePath();
        ctx.fill();
      }
    } else if (style === 'spires') {
      /* 伊鲁席尔：月晕与尖锐哥特尖顶剪影 */
      var moon = ctx.createRadialGradient(cw * 0.72, ch * 0.18, 12 * scX, cw * 0.72, ch * 0.2, 240 * scX);
      moon.addColorStop(0, 'rgba(176,222,255,0.16)');
      moon.addColorStop(0.55, 'rgba(72,126,196,0.07)');
      moon.addColorStop(1, 'rgba(4,9,23,0)');
      ctx.fillStyle = moon;
      ctx.fillRect(0, 0, cw, ch);

      ctx.fillStyle = 'rgba(6,12,24,0.58)';
      for (i = 0; i < 12; i++) {
        x = ((i * 120 * scX + px * 0.4 + cw * 2) % (cw + 120 * scX)) - 60 * scX;
        var sh = (110 + (i % 4) * 36) * scY;
        ctx.beginPath();
        ctx.moveTo(x - 14 * scX, ch);
        ctx.lineTo(x - 5 * scX, ch - sh);
        ctx.lineTo(x, ch - sh - 54 * scY);
        ctx.lineTo(x + 5 * scX, ch - sh);
        ctx.lineTo(x + 14 * scX, ch);
        ctx.closePath();
        ctx.fill();
      }
    } else if (style === 'swamp') {
      /* 病村：阴湿洞窟沼泽薄雾与远景木架 */
      var m = ctx.createRadialGradient(cw * 0.5, ch * 0.85, 40 * scX, cw * 0.5, ch * 0.85, cw * 0.65);
      m.addColorStop(0, 'rgba(68,142,74,0.14)');
      m.addColorStop(1, 'rgba(5,10,6,0)');
      ctx.fillStyle = m;
      ctx.fillRect(0, 0, cw, ch);
    } else if (style === 'towers') {
      /* 洛斯里克：暗灰云雾与远处高墙轮廓 */
      ctx.fillStyle = 'rgba(16,22,36,0.45)';
      for (i = 0; i < 9; i++) {
        x = ((i * 160 * scX + px * 0.3 + cw * 2) % (cw + 160 * scX)) - 80 * scX;
        var th = (80 + (i % 3) * 35) * scY;
        ctx.fillRect(x - 18 * scX, ch - th, 36 * scX, th);
        ctx.fillRect(x - 22 * scX, ch - th - 10 * scY, 12 * scX, 10 * scY);
        ctx.fillRect(x + 10 * scX, ch - th - 10 * scY, 12 * scX, 10 * scY);
      }
    } else if (style === 'graves') {
      /* 无主墓地：无火冷晦雾层与倾斜残破墓碑剪影 */
      var mist = ctx.createRadialGradient(cw * 0.5, ch * 0.25, 20 * scX, cw * 0.5, ch * 0.4, cw * 0.65);
      mist.addColorStop(0, 'rgba(92,114,158,0.10)');
      mist.addColorStop(0.6, 'rgba(34,44,68,0.05)');
      mist.addColorStop(1, 'rgba(2,3,6,0)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, 0, cw, ch);

      ctx.fillStyle = 'rgba(14,18,28,0.72)';
      for (i = 0; i < 11; i++) {
        x = ((i * 128 * scX + px * 0.38 + cw * 2) % (cw + 128 * scX)) - 64 * scX;
        var gh = (46 + (i % 4) * 18) * scY;
        var tilt = ((i % 3) - 1) * 0.08;
        ctx.save();
        ctx.translate(x, ch);
        ctx.rotate(tilt);
        ctx.beginPath();
        ctx.moveTo(-10 * scX, 0);
        ctx.lineTo(-9 * scX, -gh);
        ctx.quadraticCurveTo(0, -gh - 12 * scY, 9 * scX, -gh);
        ctx.lineTo(10 * scX, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  },

  /* ==================================================================
   *  2. 预烘焙单房间地面与静态细节（每房 1 次 drawImage，高质感+高性能）
   * ================================================================== */
  getRoomCanvas: function (room, biome, isPixel) {
    if (this.cacheGenId !== S.World.genId) {
      this.roomCache = Object.create(null);
      this.cacheGenId = S.World.genId;
    }
    var key = (isPixel ? 'px:' : 'vec:') + biome.id + ':' + room.gx + ',' + room.gy;
    if (this.roomCache[key]) return this.roomCache[key];

    var bs = isPixel ? 0.5 : (this.cacheScale || 1);
    var c = document.createElement('canvas');
    c.width = Math.round(room.w * bs);
    c.height = Math.round(room.h * bs);
    var g = c.getContext('2d');
    g.setTransform(bs, 0, 0, bs, 0, 0);
    g.imageSmoothingEnabled = !isPixel;
    this.bakeRoom(g, room, biome, isPixel);
    this.roomCache[key] = c;
    return c;
  },

  bakeRoom: function (ctx, room, biome, isPixel) {
    var pal = biome.palette;
    var W = room.w, H = room.h;
    var seed = ((room.gx * 92837111) ^ (room.gy * 689287499) ^ (S.World.genId * 1337)) | 0;
    var R = S.mulberry32(seed);

    /* 底色 */
    ctx.fillStyle = 'rgb(' + pal.floorBase[0] + ',' + pal.floorBase[1] + ',' + pal.floorBase[2] + ')';
    ctx.fillRect(0, 0, W, H);

    var tileAsset = (isPixel && biome.id === 'lothric' && S.Sprites && S.Sprites.isReady && S.Sprites.isReady())
      ? S.Sprites.get('lothric_tiles')
      : null;

    if (tileAsset && tileAsset.img) {
      this.bakeRoomPixelTiles(ctx, room, biome, tileAsset);
    } else {
      /* 按地图类型绘制手工纹理砖面 / 木板 / 砂洲 / 铁板 */
      this.bakeFloorPattern(ctx, room, biome, R);
    }

    /* 房间装饰（污迹 / 碎石 / 水洼或冰裂 / 血迹 / Boss 阵纹） */
    this.bakeDecor(ctx, room, biome);

    /* 特殊房间地毯与仪式台 */
    this.bakeSpecialFloor(ctx, room, biome);

    /* 起始房间地板刻字操作说明（像素模式仅烘焙石板底板，文字交由高清覆盖层绘制） */
    if (room.type === 'start') {
      if (isPixel) this.bakeStartGuidePlate(ctx, room, biome);
      else this.bakeStartGuide(ctx, room, biome);
    }

    /* 2.5D 墙脚环境光遮蔽（AO）：北墙投影更深，门洞处自然断开 */
    this.bakeWallAO(ctx, room);
  },

  resolveTileFrame: function (asset, tileName, frameOffset) {
    if (!asset || !asset.frames || !asset.frames.length) return null;
    var idx = null;
    var tag = asset.tags && asset.tags[tileName];
    if (tag) {
      var len = Math.max(1, (tag.to | 0) - (tag.from | 0) + 1);
      idx = (tag.from | 0) + (((frameOffset || 0) % len + len) % len);
    } else if (asset.anim && asset.anim.tiles && asset.anim.tiles[tileName] !== undefined) {
      var cfg = asset.anim.tiles[tileName];
      if (typeof cfg === 'number') {
        idx = cfg;
      } else if (Array.isArray(cfg.frames) && cfg.frames.length) {
        idx = cfg.frames[((frameOffset || 0) % cfg.frames.length + cfg.frames.length) % cfg.frames.length];
      } else if (typeof cfg.from === 'number') {
        var to = typeof cfg.to === 'number' ? cfg.to : cfg.from;
        var tlen = Math.max(1, to - cfg.from + 1);
        idx = cfg.from + (((frameOffset || 0) % tlen + tlen) % tlen);
      } else if (typeof cfg.frame === 'number') {
        idx = cfg.frame;
      }
    }
    if (idx === null || idx < 0 || idx >= asset.frames.length) return null;
    return asset.frames[idx];
  },

  drawTileFrame: function (ctx, asset, tileName, dx, dy, dw, dh, sxOff, syOff, sw, sh, frameOffset) {
    var f = this.resolveTileFrame(asset, tileName, frameOffset);
    if (!f && tileName === 'wall_corner') f = this.resolveTileFrame(asset, 'wall_face', frameOffset);
    if (!f && tileName === 'pillar_cap') f = this.resolveTileFrame(asset, 'wall_top', frameOffset);
    if (!f || !asset.img) return false;
    var sx = f.x + (sxOff || 0);
    var sy = f.y + (syOff || 0);
    var sWidth = sw || f.w;
    var sHeight = sh || f.h;
    ctx.drawImage(asset.img, sx, sy, sWidth, sHeight, dx, dy, dw, dh);
    return true;
  },

  bakeRoomPixelTiles: function (ctx, room, biome, tileAsset) {
    var T = 40; /* 20 art px = 40 logical units */
    var cols = Math.round(room.w / T);
    var rows = Math.round(room.h / T);
    for (var ty = 0; ty < rows; ty++) {
      for (var tx = 0; tx < cols; tx++) {
        var h = S.World.tileHash(room.gx * 29 + tx, room.gy * 29 + ty);
        var tName = h < 0.60 ? 'floor_0' : (h < 0.86 ? 'floor_1' : 'floor_2');
        if (!this.drawTileFrame(ctx, tileAsset, tName, tx * T, ty * T, T, T)) {
          this.drawTileFrame(ctx, tileAsset, 'floor_0', tx * T, ty * T, T, T);
        }
      }
    }
  },

  bakeFloorPattern: function (ctx, room, biome, R) {
    var pal = biome.palette;
    var style = pal.floorStyle;
    var W = room.w, H = room.h;
    var base = pal.floorBase, vr = pal.floorVar;
    var x, y, tx, ty, v, r0, g0, b0;

    if (style === 'timber') {
      /* 病村：腐烂木板拼接 + 湿滑青苔缝 + 幽绿渗液 */
      var plankH = 44;
      for (ty = 0; ty * plankH < H; ty++) {
        y = ty * plankH;
        var offset = (ty % 2) * 72;
        for (x = -offset; x < W; x += 176) {
          var pw = 176;
          v = S.World.tileHash(Math.floor((room.x0 + x) / 64), Math.floor((room.y0 + y) / 44));
          r0 = base[0] + Math.floor((v - 0.5) * vr[0] * 1.4);
          g0 = base[1] + Math.floor((v - 0.5) * vr[1] * 1.4);
          b0 = base[2] + Math.floor((v - 0.5) * vr[2] * 1.2);
          ctx.fillStyle = 'rgb(' + r0 + ',' + g0 + ',' + b0 + ')';
          ctx.fillRect(x + 1, y + 1, pw - 2, plankH - 2);

          /* 木纹丝线 */
          ctx.strokeStyle = 'rgba(18,16,10,0.22)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x + 4, y + plankH * 0.35);
          ctx.lineTo(x + pw - 6, y + plankH * 0.38);
          ctx.moveTo(x + 8, y + plankH * 0.72);
          ctx.lineTo(x + pw - 4, y + plankH * 0.68);
          ctx.stroke();

          /* 木钉 */
          ctx.fillStyle = 'rgba(20,22,16,0.55)';
          ctx.fillRect(x + 6, y + 6, 3, 3);
          ctx.fillRect(x + pw - 10, y + plankH - 9, 3, 3);

          /* 缝隙下方隐隐透出毒沼暗绿微光 */
          if (v < 0.24) {
            ctx.fillStyle = pal.floorAccent;
            ctx.fillRect(x + 2, y + plankH - 3, pw - 4, 3);
          }
        }
        ctx.fillStyle = pal.floorGrout;
        ctx.fillRect(0, y, W, 2);
      }
      return;
    }

    if (style === 'ash_sand') {
      /* 灰烬湖：苍白风蚀灰洲波纹 + 半埋古石板 */
      var grad = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.68);
      grad.addColorStop(0, 'rgb(' + (base[0] + 10) + ',' + (base[1] + 10) + ',' + (base[2] + 10) + ')');
      grad.addColorStop(0.75, 'rgb(' + base[0] + ',' + base[1] + ',' + base[2] + ')');
      grad.addColorStop(1, 'rgb(' + (base[0] - 20) + ',' + (base[1] - 12) + ',' + (base[2] - 8) + ')');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      /* 风蚀沙丘弧纹 */
      for (var d = 0; d < 24; d++) {
        var dy = d * 38 + (R() - 0.5) * 14;
        ctx.strokeStyle = d % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(42,68,72,0.12)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-20, dy);
        ctx.bezierCurveTo(W * 0.3, dy - 16, W * 0.68, dy + 18, W + 20, dy - 4);
        ctx.stroke();
      }
      /* 半埋古代灰石板 */
      for (var s = 0; s < 14; s++) {
        var sx = 40 + R() * (W - 140);
        var sy = 40 + R() * (H - 120);
        var sw = 48 + R() * 68;
        var sh = 34 + R() * 48;
        ctx.fillStyle = 'rgba(72,88,92,0.22)';
        ctx.fillRect(sx, sy, sw, sh);
        ctx.strokeStyle = 'rgba(240,252,252,0.22)';
        ctx.lineWidth = 1;
        ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);
      }
      return;
    }

    /* 砖石 / 大理石 / 冰砖 / 黑铁板 / 焦灰裂石 通用网格 + 风格化细节 */
    var T = style === 'iron_plate' ? 88 : (style === 'sun_marble' || style === 'marble_inlay' ? 80 : 88);
    var cols = Math.ceil(W / T);
    var rows = Math.ceil(H / T);
    for (ty = 0; ty < rows; ty++) {
      for (tx = 0; tx < cols; tx++) {
        x = tx * T;
        y = ty * T;
        v = S.World.tileHash(room.gx * 17 + tx, room.gy * 17 + ty);
        var checker = ((tx + ty) % 2 === 0) ? 1 : -1;
        var shift = (style === 'sun_marble' || style === 'marble_inlay') ? checker * 6 : 0;

        r0 = S.clamp(Math.floor(base[0] + (v - 0.5) * vr[0] + shift), 10, 240);
        g0 = S.clamp(Math.floor(base[1] + (v - 0.5) * vr[1] + shift), 10, 240);
        b0 = S.clamp(Math.floor(base[2] + (v - 0.5) * vr[2] + shift), 10, 240);

        ctx.fillStyle = 'rgb(' + r0 + ',' + g0 + ',' + b0 + ')';
        ctx.fillRect(x + 1, y + 1, T - 2, T - 2);

        /* 砖缝 */
        ctx.strokeStyle = pal.floorGrout;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);

        /* 顶部斜光高光边 */
        ctx.fillStyle = pal.floorHighlight;
        ctx.fillRect(x + 2, y + 2, T - 4, 2.5);
        ctx.fillRect(x + 2, y + 2, 2, T - 4);

        if (style === 'iron_plate') {
          /* 熔铁城：四角铆钉 + 暗红炽热缝隙 */
          ctx.fillStyle = 'rgba(18,12,14,0.62)';
          ctx.fillRect(x + 6, y + 6, 4, 4);
          ctx.fillRect(x + T - 10, y + 6, 4, 4);
          ctx.fillRect(x + 6, y + T - 10, 4, 4);
          ctx.fillRect(x + T - 10, y + T - 10, 4, 4);
          if (v > 0.78) {
            ctx.strokeStyle = 'rgba(255,108,36,0.34)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(x + 2, y + T - 1);
            ctx.lineTo(x + T - 2, y + T - 1);
            ctx.stroke();
          }
        } else if (style === 'marble_inlay') {
          /* 希芙拉河：镶嵌青银细线纹 */
          if ((tx + ty) % 3 === 0) {
            ctx.strokeStyle = 'rgba(104,218,236,0.16)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 8.5, y + 8.5, T - 17, T - 17);
          }
        } else if (style === 'sun_marble') {
          /* 亚诺尔隆德：暖金大理石纹路与菱形嵌饰 */
          if ((tx + ty) % 2 === 0 && v > 0.55) {
            ctx.strokeStyle = 'rgba(228,184,96,0.14)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x + T * 0.5, y + 10);
            ctx.lineTo(x + T - 10, y + T * 0.5);
            ctx.lineTo(x + T * 0.5, y + T - 10);
            ctx.lineTo(x + 10, y + T * 0.5);
            ctx.closePath();
            ctx.stroke();
          }
        } else if (style === 'frost_cobble') {
          /* 伊鲁席尔：月华斜反光边与细微寒霜结晶纹 */
          if (v < 0.28) {
            var fg = ctx.createLinearGradient(x, y, x + T, y + T);
            fg.addColorStop(0, 'rgba(202,232,255,0.12)');
            fg.addColorStop(0.55, 'rgba(164,214,250,0.04)');
            fg.addColorStop(1, 'rgba(140,196,244,0)');
            ctx.fillStyle = fg;
            ctx.fillRect(x + 2, y + 2, T - 4, T - 4);
            var fc = S.World.tileHash(tx + 41, ty - 29);
            ctx.strokeStyle = 'rgba(218,242,255,0.18)';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(x + 12 + fc * 20, y + 10);
            ctx.lineTo(x + 28 + fc * 24, y + 32 + fc * 18);
            ctx.lineTo(x + 18 + fc * 36, y + T - 14);
            ctx.stroke();
          }
        } else if (style === 'wet_slate') {
          /* 无主墓地：湿润冷石墓板与微弱寒月水光斜纹 */
          if (v < 0.30) {
            var wg = ctx.createLinearGradient(x, y, x + T, y + T * 0.8);
            wg.addColorStop(0, 'rgba(166,188,228,0.10)');
            wg.addColorStop(0.45, 'rgba(122,144,186,0.03)');
            wg.addColorStop(1, 'rgba(0,0,0,0.12)');
            ctx.fillStyle = wg;
            ctx.fillRect(x + 2, y + 2, T - 4, T - 4);
          }
          if (v > 0.72) {
            ctx.strokeStyle = 'rgba(176,198,236,0.12)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(x + 10, y + T * 0.3);
            ctx.lineTo(x + T * 0.55, y + T * 0.3 + (v - 0.85) * 14);
            ctx.stroke();
          }
        } else if (style === 'scorched_cinder') {
          /* 初始火炉：随机折线炽热熔岩裂隙与柔和落灰晕 */
          if (v > 0.78) {
            var k1 = S.World.tileHash(tx * 3 + 17, ty * 5 - 11);
            var k2 = S.World.tileHash(tx * 7 - 23, ty * 3 + 31);
            var x0 = x + 10 + k1 * (T - 20), y0 = y + 10 + k2 * 24;
            var xm = x + 16 + k2 * (T - 32), ym = y + T * 0.45 + (k1 - 0.5) * 20;
            var x1 = x + 12 + (1 - k1) * (T - 24), y1 = y + T - 10 - k2 * 18;
            ctx.strokeStyle = 'rgba(14,4,4,0.52)';
            ctx.lineWidth = 3.2;
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(xm, ym); ctx.lineTo(x1, y1); ctx.stroke();
            ctx.strokeStyle = 'rgba(255,112,42,0.44)';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          } else if (v < 0.24) {
            var ashG = ctx.createRadialGradient(x + T * 0.5, y + T * 0.5, 4, x + T * 0.5, y + T * 0.5, T * 0.46);
            ashG.addColorStop(0, 'rgba(222,212,202,0.11)');
            ashG.addColorStop(1, 'rgba(222,212,202,0)');
            ctx.fillStyle = ashG;
            ctx.fillRect(x + 2, y + 2, T - 4, T - 4);
          }
        }

        /* 通用石块风化裂纹 */
        if (v > 0.82 && style !== 'iron_plate') {
          var c1 = S.World.tileHash(tx + 71 + room.gx * 5, ty - 37 + room.gy * 5);
          var c2 = S.World.tileHash(tx - 13 + room.gx * 7, ty + 59 + room.gy * 7);
          var cx = x + 12 + c1 * (T - 24);
          var cy = y + 12 + c2 * (T - 24);
          ctx.strokeStyle = 'rgba(0,0,0,0.34)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + (c1 - 0.5) * 34, cy + (c2 - 0.5) * 34);
          ctx.lineTo(cx + (c1 - 0.5) * 52, cy + (c2 - 0.5) * 52);
          ctx.stroke();
        }

        /* 通用局部石缝苔尘与柔和风化晕（纯径向渐变羽化，杜绝硬边椭圆） */
        if (v < 0.14 && style !== 'sun_marble' && style !== 'iron_plate' && style !== 'scorched_cinder') {
          var m1 = S.World.tileHash(tx + 211, ty + 97);
          var m2 = S.World.tileHash(tx - 53, ty - 133);
          var mx0 = x + 18 + m1 * (T - 36);
          var my0 = y + 18 + m2 * (T - 36);
          var mr = 18 + m1 * 20;
          var mg = ctx.createRadialGradient(mx0, my0, 1, mx0, my0, mr);
          mg.addColorStop(0, pal.floorAccent);
          mg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.save();
          ctx.globalAlpha = 0.52;
          ctx.fillStyle = mg;
          ctx.fillRect(mx0 - mr, my0 - mr, mr * 2, mr * 2);
          ctx.restore();
        }
      }
    }
  },

  bakeDecor: function (ctx, room, biome) {
    var list = room.decor;
    var ox = room.x0, oy = room.y0;
    var pal = biome.palette;
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      var dx = d.x - ox, dy = d.y - oy;
      if (d.type === 'stain') {
        var sr = Math.max(d.rx, d.ry);
        var stG = ctx.createRadialGradient(dx, dy, sr * 0.08, dx, dy, sr);
        stG.addColorStop(0, 'rgba(8,10,14,' + (d.a * 0.92) + ')');
        stG.addColorStop(0.58, 'rgba(8,10,14,' + (d.a * 0.42) + ')');
        stG.addColorStop(1, 'rgba(8,10,14,0)');
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(d.rot);
        ctx.scale(d.rx / sr, d.ry / sr);
        ctx.fillStyle = stG;
        ctx.beginPath();
        ctx.arc(0, 0, sr, 0, S.TAU);
        ctx.fill();
        ctx.restore();
      } else if (d.type === 'puddle') {
        var RP = S.mulberry32((d.seed || 1337) | 0);
        if (pal.floorStyle === 'iron_plate' || pal.floorStyle === 'scorched_cinder') {
          /* 熔铁城 / 初始火炉：有机分叉炽热裂隙（暗焦晕 + 熔岩细纹） */
          ctx.save();
          ctx.translate(dx, dy);
          ctx.rotate(d.rot);
          var len = 24 + RP() * 34;
          ctx.strokeStyle = 'rgba(10,4,4,0.46)';
          ctx.lineWidth = 6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-len * 0.5, 0);
          ctx.lineTo(-len * 0.12, (RP() - 0.5) * 14);
          ctx.lineTo(len * 0.25, (RP() - 0.5) * 12);
          ctx.lineTo(len * 0.52, (RP() - 0.5) * 10);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255,112,38,0.42)';
          ctx.lineWidth = 1.8;
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255,212,126,0.36)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
          ctx.restore();
        } else if (pal.floorStyle === 'frost_cobble') {
          /* 伊鲁席尔：精致寒霜冰晶星纹 */
          ctx.save();
          ctx.translate(dx, dy);
          ctx.rotate(d.rot);
          var fR = 16 + RP() * 18;
          var fG = ctx.createRadialGradient(0, 0, 2, 0, 0, fR);
          fG.addColorStop(0, 'rgba(186,228,255,0.14)');
          fG.addColorStop(1, 'rgba(186,228,255,0)');
          ctx.fillStyle = fG;
          ctx.beginPath(); ctx.arc(0, 0, fR, 0, S.TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(210,238,255,0.18)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          for (var fp = 0; fp < 6; fp++) {
            var fa = fp / 6 * S.TAU;
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(fa) * fR * 0.82, Math.sin(fa) * fR * 0.82);
          }
          ctx.stroke();
          ctx.restore();
        } else {
          /* 其他区域：柔和径向羽化风化水渍 / 苔晕 */
          var pr = Math.max(d.rx, d.ry);
          var pg = ctx.createRadialGradient(0, 0, pr * 0.08, 0, 0, pr);
          pg.addColorStop(0, pal.floorAccent);
          pg.addColorStop(0.62, pal.floorAccent);
          pg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.save();
          ctx.translate(dx, dy);
          ctx.rotate(d.rot);
          ctx.scale(d.rx / pr, d.ry / pr);
          ctx.globalAlpha = 0.42;
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(0, 0, pr, 0, S.TAU);
          ctx.fill();
          ctx.restore();
        }
      } else if (d.type === 'rubble') {
        var R = S.mulberry32(d.seed | 0);
        for (var j = 0; j < d.n; j++) {
          var rx = dx + (R() - 0.5) * 54;
          var ry = dy + (R() - 0.5) * 44;
          var s = 2.2 + R() * 5.2;
          ctx.fillStyle = 'rgba(0,0,0,0.38)';
          ctx.beginPath();
          ctx.ellipse(rx + 2, ry + 2.5, s * 1.0, s * 0.6, 0, 0, S.TAU);
          ctx.fill();
          ctx.fillStyle = 'rgb(' +
            S.clamp(pal.floorBase[0] + Math.floor(R() * 20 - 6), 20, 220) + ',' +
            S.clamp(pal.floorBase[1] + Math.floor(R() * 20 - 6), 20, 220) + ',' +
            S.clamp(pal.floorBase[2] + Math.floor(R() * 20 - 6), 20, 220) + ')';
          ctx.beginPath();
          ctx.ellipse(rx, ry, s, s * 0.72, R() * 3, 0, S.TAU);
          ctx.fill();
        }
      } else if (d.type === 'blood') {
        var R2 = S.mulberry32((d.x * 31 + d.y * 17) | 0);
        ctx.fillStyle = 'rgba(78,16,16,0.32)';
        for (var k = 0; k < 5; k++) {
          ctx.beginPath();
          ctx.arc(dx + (R2() - 0.5) * 46, dy + (R2() - 0.5) * 46, 2 + R2() * 9, 0, S.TAU);
          ctx.fill();
        }
      }
    }
  },

  bakeSpecialFloor: function (ctx, room, biome) {
    var pal = biome.palette;
    var cx = room.w / 2, cy = room.h / 2;
    var i;

    if (room.type === 'start') {
      /* 起始房中央祭坛圆环 */
      ctx.save();
      ctx.strokeStyle = pal.wallTrim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 108, 0, S.TAU);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, 94, 0, S.TAU);
      ctx.stroke();
      for (i = 0; i < 8; i++) {
        var a = i / 8 * S.TAU;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 94, cy + Math.sin(a) * 94);
        ctx.lineTo(cx + Math.cos(a) * 108, cy + Math.sin(a) * 108);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (room.type === 'boss') {
      /* 王座厅仪式长毯（自入口延伸至中央）+ 巨型王座法阵 */
      this.drawRunnerCarpet(ctx, room, biome, 152, 0.78);
      ctx.save();
      ctx.strokeStyle = pal.carpetTrim;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, 152, 0, S.TAU); ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, 198, 0, S.TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 242, 0, S.TAU); ctx.stroke();
      for (i = 0; i < 16; i++) {
        var ang = i / 16 * S.TAU;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * 152, cy + Math.sin(ang) * 152);
        ctx.lineTo(cx + Math.cos(ang) * 242, cy + Math.sin(ang) * 242);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (room.type === 'treasure') {
      /* 宝箱房：仪式长毯 + 八角藏宝台 */
      this.drawRunnerCarpet(ctx, room, biome, 108, 0.72);
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.arc(cx, cy, 92, 0, S.TAU);
      ctx.fill();
      ctx.strokeStyle = pal.carpetTrim;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (i = 0; i < 8; i++) {
        var oa = i / 8 * S.TAU + Math.PI / 8;
        var ox = cx + Math.cos(oa) * 86;
        var oy = cy + Math.sin(oa) * 86;
        if (i === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (room.type === 'shop') {
      /* 商店房：沉稳地毯 + 边缘货箱卷轴静物装饰（无碰撞） */
      ctx.save();
      var rw = 290, rh = 190;
      ctx.fillStyle = pal.carpetColor;
      ctx.globalAlpha = 0.56;
      ctx.fillRect(cx - rw / 2, cy - rh / 2, rw, rh);
      ctx.globalAlpha = 0.50;
      ctx.strokeStyle = pal.carpetTrim;
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - rw / 2 + 8, cy - rh / 2 + 8, rw - 16, rh - 16);
      ctx.strokeRect(cx - rw / 2 + 14, cy - rh / 2 + 14, rw - 28, rh - 28);
      /* 贴墙木箱/卷轴剪影（角落内 30px，纯视觉点缀） */
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = 'rgba(42,34,26,0.9)';
      ctx.fillRect(28, 28, 36, 32);
      ctx.fillRect(70, 32, 26, 24);
      ctx.strokeStyle = 'rgba(150,126,90,0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(28.5, 28.5, 35, 31);
      ctx.strokeRect(70.5, 32.5, 25, 23);
      ctx.restore();
    }
  },

  drawRunnerCarpet: function (ctx, room, biome, width, alpha) {
    var pal = biome.palette;
    var W = room.w, H = room.h;
    var cx = W / 2, cy = H / 2;
    var dir = room.entryDir || 's';
    var x, y, cw, ch;
    if (dir === 'n') { x = cx - width / 2; y = 0; cw = width; ch = cy + width * 0.45; }
    else if (dir === 's') { x = cx - width / 2; y = cy - width * 0.45; cw = width; ch = H - y; }
    else if (dir === 'w') { x = 0; y = cy - width / 2; cw = cx + width * 0.45; ch = width; }
    else { x = cx - width * 0.45; y = cy - width / 2; cw = W - x; ch = width; }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pal.carpetColor;
    ctx.fillRect(x, y, cw, ch);
    ctx.strokeStyle = pal.carpetTrim;
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = alpha * 0.72;
    ctx.strokeRect(x + 7, y + 7, cw - 14, ch - 14);
    ctx.lineWidth = 1;
    ctx.globalAlpha = alpha * 0.42;
    ctx.strokeRect(x + 13, y + 13, cw - 26, ch - 26);
    ctx.restore();
  },

  bakeStartGuidePlate: function (ctx, room, biome) {
    var linesCount = 7;
    var lineH = 31;
    var cx = room.w / 2;
    var cy = room.h / 2 - 150;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.72);
    var plateW = 410, plateH = linesCount * lineH + 30;
    ctx.fillStyle = 'rgba(10,12,16,0.52)';
    S.roundRect(ctx, -plateW / 2, -plateH / 2, plateW, plateH, 8);
    ctx.fill();
    ctx.strokeStyle = biome.palette.wallTrim || 'rgba(190,168,120,0.34)';
    ctx.lineWidth = 1.6;
    S.roundRect(ctx, -plateW / 2 + 1, -plateH / 2 + 1, plateW - 2, plateH - 2, 8);
    ctx.stroke();
    ctx.restore();
  },

  bakeStartGuide: function (ctx, room, biome) {
    var lines = [
      'WASD 移动 · 鼠标 瞄准',
      '左键 轻击 · 右键 重击',
      '空格 翻滚（无敌帧）',
      'Shift 格挡 · 起手弹反',
      'E 互动 / 处决',
      'C / Tab 属性面板',
      'Esc 暂停 · M 静音'
    ];
    var font = S.UI_FONT || 'serif';
    var lineH = 31;
    var cx = room.w / 2;
    var cy = room.h / 2 - 150;
    var i;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.72);

    /* 深色嵌石底板，保证亮色地图（灰烬湖/亚诺尔隆德）也清晰锐利 */
    var plateW = 410, plateH = lines.length * lineH + 30;
    ctx.fillStyle = 'rgba(10,12,16,0.52)';
    S.roundRect(ctx, -plateW / 2, -plateH / 2, plateW, plateH, 8);
    ctx.fill();
    ctx.strokeStyle = biome.palette.wallTrim || 'rgba(190,168,120,0.34)';
    ctx.lineWidth = 1.6;
    S.roundRect(ctx, -plateW / 2 + 1, -plateH / 2 + 1, plateW - 2, plateH - 2, 8);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 24px ' + font;
    for (i = 0; i < lines.length; i++) {
      var y = (i - (lines.length - 1) / 2) * lineH;
      ctx.fillStyle = 'rgba(0,0,0,0.62)';
      ctx.fillText(lines[i], 0, y + 2.5);
      ctx.fillStyle = 'rgba(224,212,184,0.86)';
      ctx.fillText(lines[i], 0, y);
    }

    ctx.strokeStyle = 'rgba(206,182,130,0.32)';
    ctx.lineWidth = 1.5;
    var top = -(lines.length / 2) * lineH - 4;
    var bottom = (lines.length / 2) * lineH + 4;
    for (i = 0; i < 2; i++) {
      var yy = i === 0 ? top : bottom;
      ctx.beginPath();
      ctx.moveTo(-170, yy);
      ctx.lineTo(170, yy);
      ctx.stroke();
    }
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  },

  bakeWallAO: function (ctx, room) {
    var W = room.w, H = room.h;
    var D = S.World.DOOR;
    var halfGap = D / 2;
    var g;

    /* 北墙阴影最厚（2.5D 斜俯视受光感） */
    var nDepth = 34;
    g = ctx.createLinearGradient(0, 0, 0, nDepth);
    g.addColorStop(0, 'rgba(0,0,0,0.58)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    if (room.doors.n) {
      ctx.fillRect(0, 0, W / 2 - halfGap, nDepth);
      ctx.fillRect(W / 2 + halfGap, 0, W / 2 - halfGap, nDepth);
    } else {
      ctx.fillRect(0, 0, W, nDepth);
    }

    /* 南墙阴影 */
    var sDepth = 18;
    g = ctx.createLinearGradient(0, H, 0, H - sDepth);
    g.addColorStop(0, 'rgba(0,0,0,0.40)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    if (room.doors.s) {
      ctx.fillRect(0, H - sDepth, W / 2 - halfGap, sDepth);
      ctx.fillRect(W / 2 + halfGap, H - sDepth, W / 2 - halfGap, sDepth);
    } else {
      ctx.fillRect(0, H - sDepth, W, sDepth);
    }

    /* 西墙阴影 */
    var wDepth = 22;
    g = ctx.createLinearGradient(0, 0, wDepth, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.44)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    if (room.doors.w) {
      ctx.fillRect(0, 0, wDepth, H / 2 - halfGap);
      ctx.fillRect(0, H / 2 + halfGap, wDepth, H / 2 - halfGap);
    } else {
      ctx.fillRect(0, 0, wDepth, H);
    }

    /* 东墙阴影 */
    g = ctx.createLinearGradient(W, 0, W - wDepth, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.44)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    if (room.doors.e) {
      ctx.fillRect(W - wDepth, 0, wDepth, H / 2 - halfGap);
      ctx.fillRect(W - wDepth, H / 2 + halfGap, wDepth, H / 2 - halfGap);
    } else {
      ctx.fillRect(W - wDepth, 0, wDepth, H);
    }
  },

  /* ==================================================================
   *  3. 世界主体绘制（远景 + 预烘焙房间 + 2.5D 墙体与柱头 + 两段式锐利缩放）
   * ================================================================== */
  drawPixelFrame: function (ctx, game, vp) {
    var artW = vp.artW || 512;
    var artH = vp.artH || 288;
    var destCanvas = (ctx && ctx.canvas) || (game && game.canvas);
    var destW = destCanvas ? destCanvas.width : S.W;
    var destH = destCanvas ? destCanvas.height : S.H;
    var N = Math.max(1, Math.ceil(Math.max(destW / artW, destH / artH)));
    var sharpW = artW * N;
    var sharpH = artH * N;

    this.ensurePixelCanvases(artW, artH, sharpW, sharpH);

    var camArtX = Math.round(S.Camera.ox / 2);
    var camArtY = Math.round(S.Camera.oy / 2);
    var renderOx = camArtX * 2;
    var renderOy = camArtY * 2;
    S.Camera.renderOx = renderOx;
    S.Camera.renderOy = renderOy;

    var pctx = this.pixelCtx;
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    pctx.imageSmoothingEnabled = false;
    pctx.globalAlpha = 1;
    pctx.globalCompositeOperation = 'source-over';
    pctx.clearRect(0, 0, artW, artH);

    var pxOpts = {
      pixel: true,
      overlaySplit: true,
      w: artW,
      h: artH,
      viewW: artW * 2,
      viewH: artH * 2,
      ox: renderOx,
      oy: renderOy,
      camArtX: camArtX,
      camArtY: camArtY
    };

    this.drawWorld(pctx, game, pxOpts);
    this.drawScene(pctx, game, pxOpts);
    this.drawLighting(pctx, game, pxOpts);

    pctx.setTransform(1, 0, 0, 1, 0, 0);
    var biome = S.Biomes.get(S.World.biomeId);
    this.drawWeather(pctx, biome, artW, artH);
    if (this.vignette) pctx.drawImage(this.vignette, 0, 0, artW, artH);

    /* 两段式锐利缩放：pixelCanvas -> sharpCanvas (整数倍最近邻) -> 主画布 (高质量平滑缩小) */
    var sctx = this.sharpCtx;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.imageSmoothingEnabled = false;
    sctx.clearRect(0, 0, sharpW, sharpH);
    sctx.drawImage(this.pixelCanvas, 0, 0, artW, artH, 0, 0, sharpW, sharpH);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.sharpCanvas, 0, 0, sharpW, sharpH, 0, 0, destW, destH);
    ctx.restore();
  },

  drawWorld: function (ctx, game, opts) {
    opts = opts || {};
    var isPixel = !!opts.pixel;
    var biome = S.Biomes.get(S.World.biomeId);
    var viewW = opts.viewW || S.W;
    var viewH = opts.viewH || S.H;
    var ox = opts.ox !== undefined ? opts.ox : S.Camera.ox;
    var oy = opts.oy !== undefined ? opts.oy : S.Camera.oy;
    var bgW = isPixel ? (opts.w || Math.round(viewW / 2)) : viewW;
    var bgH = isPixel ? (opts.h || Math.round(viewH / 2)) : viewH;

    if (!isPixel) {
      this.drawExteriorBackdrop(ctx, biome, game.time, bgW, bgH, ox, oy);
    } else {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.drawExteriorBackdrop(ctx, biome, game.time, bgW, bgH, ox, oy);
      ctx.restore();
    }

    ctx.save();
    if (isPixel) {
      var camArtX = opts.camArtX !== undefined ? opts.camArtX : Math.round(ox / 2);
      var camArtY = opts.camArtY !== undefined ? opts.camArtY : Math.round(oy / 2);
      ctx.setTransform(0.5, 0, 0, 0.5, -camArtX, -camArtY);
    } else {
      ctx.translate(-Math.round(ox), -Math.round(oy));
    }

    var camX0 = ox;
    var camY0 = oy;
    var camX1 = camX0 + viewW;
    var camY1 = camY0 + viewH;
    var m = S.World.WALL + 60;
    var i, r;

    var tileAsset = (isPixel && biome.id === 'lothric' && S.Sprites && S.Sprites.isReady && S.Sprites.isReady())
      ? S.Sprites.get('lothric_tiles')
      : null;
    var useLothricPixelWalls = !!(tileAsset && tileAsset.img);

    /* 预烘焙房间地面与门槛 */
    for (i = 0; i < S.World.rooms.length; i++) {
      r = S.World.rooms[i];
      if (r.x1 < camX0 - m || r.x0 > camX1 + m || r.y1 < camY0 - m || r.y0 > camY1 + m) continue;
      var rc = this.getRoomCanvas(r, biome, isPixel);
      ctx.drawImage(rc, r.x0, r.y0, r.w, r.h);
      this.drawDoorThresholds(ctx, r, biome, tileAsset);
    }

    if (!useLothricPixelWalls) {
      /* 墙体与石柱落影（统一先画） */
      ctx.fillStyle = 'rgba(0,0,0,0.52)';
      for (i = 0; i < S.World.walls.length; i++) {
        var w = S.World.walls[i];
        if (w.x + w.w < camX0 - 30 || w.x > camX1 + 30 || w.y + w.h < camY0 - 30 || w.y > camY1 + 30) continue;
        ctx.fillRect(w.x + 6, w.y + 9, w.w, w.h);
      }
      for (i = 0; i < S.World.posts.length; i++) {
        var p = S.World.posts[i];
        if (p.x + p.w < camX0 - 30 || p.x > camX1 + 30 || p.y + p.h < camY0 - 30 || p.y > camY1 + 30) continue;
        ctx.fillRect(p.x + 6, p.y + 9, p.w, p.h);
      }

      /* 2.5D 墙体与拐角柱 */
      for (i = 0; i < S.World.walls.length; i++) {
        var wl = S.World.walls[i];
        if (wl.x + wl.w < camX0 - 30 || wl.x > camX1 + 30 || wl.y + wl.h < camY0 - 30 || wl.y > camY1 + 30) continue;
        this.drawWall25D(ctx, wl, biome);
      }
      for (i = 0; i < S.World.posts.length; i++) {
        var ps = S.World.posts[i];
        if (ps.x + ps.w < camX0 - 30 || ps.x > camX1 + 30 || ps.y + ps.h < camY0 - 30 || ps.y > camY1 + 30) continue;
        this.drawPost25D(ctx, ps, biome);
      }
    }

    ctx.restore();
  },

  drawDoorThresholds: function (ctx, room, biome, tileAsset) {
    var pal = biome.palette;
    var hasTiles = !!(tileAsset && tileAsset.img);
    for (var i = 0; i < S.World.DIRS.length; i++) {
      var k = S.World.DIRS[i].k;
      if (!room.doors[k]) continue;
      var g = S.World.doorRect(room, k);
      var horiz = g.w > g.h;

      if (hasTiles) {
        if (horiz) {
          for (var tx = 0; tx < g.w; tx += 40) {
            this.drawTileFrame(ctx, tileAsset, 'threshold', g.x + tx, g.y, Math.min(40, g.w - tx), 40);
          }
        } else {
          for (var ty = 0; ty < g.h; ty += 40) {
            this.drawTileFrame(ctx, tileAsset, 'threshold', g.x, g.y + ty, 40, Math.min(40, g.h - ty));
          }
        }
        continue;
      }

      ctx.fillStyle = pal.doorBase;
      ctx.fillRect(g.x, g.y, g.w, g.h);

      /* 雕刻门槛石阶与两侧门柱底座 */
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(g.x + 0.5, g.y + 0.5, g.w - 1, g.h - 1);

      if (horiz) {
        ctx.fillStyle = pal.floorHighlight;
        ctx.fillRect(g.x + 12, g.y + 4, g.w - 24, 3);
        ctx.fillRect(g.x + 12, g.y + g.h - 7, g.w - 24, 2);
        /* 门柱雕石 */
        ctx.fillStyle = pal.doorTrim;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(g.x, g.y, 10, g.h);
        ctx.fillRect(g.x + g.w - 10, g.y, 10, g.h);
        ctx.globalAlpha = 1;
        /* 中央符石分隔线 */
        ctx.strokeStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.moveTo(g.x + g.w * 0.5, g.y + 2);
        ctx.lineTo(g.x + g.w * 0.5, g.y + g.h - 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = pal.floorHighlight;
        ctx.fillRect(g.x + 4, g.y + 12, 3, g.h - 24);
        ctx.fillRect(g.x + g.w - 7, g.y + 12, 2, g.h - 24);
        ctx.fillStyle = pal.doorTrim;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(g.x, g.y, g.w, 10);
        ctx.fillRect(g.x, g.y + g.h - 10, g.w, 10);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.moveTo(g.x + 2, g.y + g.h * 0.5);
        ctx.lineTo(g.x + g.w - 2, g.y + g.h * 0.5);
        ctx.stroke();
      }
    }
  },

  drawWall25D: function (ctx, w, biome) {
    var pal = biome.palette;
    var x = w.x, y = w.y, W = w.w, H = w.h;
    var horiz = W >= H;
    var i;

    if (horiz) {
      /* 2.5D 斜俯视水平墙：上 15px 墙顶石冠 + 下 25px 分层立面（零每帧渐变分配） */
      var capH = Math.min(15, Math.floor(H * 0.38));
      var faceY = y + capH;
      var faceH = H - capH;

      ctx.fillStyle = pal.wallTop[0];
      ctx.fillRect(x, y, W, Math.ceil(capH * 0.52));
      ctx.fillStyle = pal.wallTop[1];
      ctx.fillRect(x, y + Math.ceil(capH * 0.52), W, capH - Math.ceil(capH * 0.52));

      var midH = Math.ceil(faceH * 0.46);
      ctx.fillStyle = pal.wallFace[0];
      ctx.fillRect(x, faceY, W, midH);
      ctx.fillStyle = pal.wallFace[1];
      ctx.fillRect(x, faceY + midH, W, Math.ceil((faceH - midH) * 0.58));
      ctx.fillStyle = pal.wallFace[2];
      ctx.fillRect(x, faceY + midH + Math.ceil((faceH - midH) * 0.58), W, faceH - midH - Math.ceil((faceH - midH) * 0.58));

      /* 墙顶受光棱边 + 檐口暗线 */
      ctx.fillStyle = pal.wallRim;
      ctx.fillRect(x, y, W, 2.5);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x, faceY - 1, W, 2);

      /* 区域特征立面雕饰（批量路径，减少 Canvas 状态切换） */
      ctx.strokeStyle = 'rgba(0,0,0,0.34)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (i = x + 36; i < x + W - 8; i += 36) {
        ctx.moveTo(i + 0.5, y + 2);
        ctx.lineTo(i + 0.5, faceY - 1);
      }
      ctx.stroke();

      var step = 44;
      if (pal.wallStyle === 'gothic') {
        ctx.strokeStyle = pal.wallTrim;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (i = x + 22; i < x + W - 20; i += step) {
          ctx.moveTo(i - 10, y + H - 2);
          ctx.lineTo(i - 10, faceY + 9);
          ctx.quadraticCurveTo(i, faceY + 1, i + 10, faceY + 9);
          ctx.lineTo(i + 10, y + H - 2);
        }
        ctx.stroke();
      } else if (pal.wallStyle === 'milan') {
        /* 亚诺尔隆德：米兰大教堂双尖拱与金色尖顶饰 */
        ctx.strokeStyle = pal.wallTrim;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (i = x + 22; i < x + W - 20; i += step) {
          ctx.moveTo(i - 11, y + H - 2);
          ctx.lineTo(i - 11, faceY + 10);
          ctx.lineTo(i, faceY + 2);
          ctx.lineTo(i + 11, faceY + 10);
          ctx.lineTo(i + 11, y + H - 2);
        }
        ctx.stroke();
        ctx.fillStyle = pal.wallTrim;
        ctx.fillRect(x, faceY + 1, W, 2.5);
      } else if (pal.wallStyle === 'filigree') {
        /* 伊鲁席尔：暗铁菱形雕花格栅 */
        ctx.strokeStyle = pal.wallTrim;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (i = x + 22; i < x + W - 20; i += step) {
          ctx.moveTo(i, faceY + 3);
          ctx.lineTo(i + 10, faceY + faceH * 0.5);
          ctx.lineTo(i, y + H - 3);
          ctx.lineTo(i - 10, faceY + faceH * 0.5);
          ctx.closePath();
        }
        ctx.stroke();
      } else if (pal.wallStyle === 'pagoda') {
        /* 熔铁城：朱漆椽饰带 + 黑铁铆钉 */
        ctx.fillStyle = pal.wallTrim;
        ctx.fillRect(x, faceY + 2, W, 3.2);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        for (i = x + 22; i < x + W - 20; i += step) {
          ctx.fillRect(i - 2, faceY + 11, 4, 4);
        }
      } else if (pal.wallStyle === 'scaffold') {
        /* 病村：交叉木架斜撑 */
        ctx.strokeStyle = 'rgba(18,14,8,0.58)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (i = x + 22; i < x + W - 20; i += step) {
          ctx.moveTo(i - 14, faceY + 2);
          ctx.lineTo(i + 14, y + H - 2);
          ctx.moveTo(i + 14, faceY + 2);
          ctx.lineTo(i - 14, y + H - 2);
        }
        ctx.stroke();
      } else if (pal.wallStyle === 'temple') {
        /* 希芙拉河：银石神殿凹槽柱纹 */
        ctx.fillStyle = pal.wallTrim;
        for (i = x + 22; i < x + W - 20; i += step) {
          ctx.fillRect(i - 2, faceY + 4, 4, faceH - 8);
        }
      } else if (pal.wallStyle === 'monolith') {
        /* 灰烬湖：太古巨石块缝与苍青矿物线 */
        ctx.strokeStyle = 'rgba(18,32,36,0.46)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (i = x + 32; i < x + W - 16; i += 64) {
          ctx.moveTo(i + 0.5, faceY + 1);
          ctx.lineTo(i + 0.5, y + H - 1);
        }
        ctx.stroke();
        ctx.fillStyle = pal.wallTrim;
        ctx.fillRect(x, faceY + faceH * 0.55, W, 2);
      } else if (pal.wallStyle === 'crypt') {
        /* 无主墓地：深凹拱形墓龛浮雕 */
        ctx.fillStyle = 'rgba(6,8,14,0.46)';
        ctx.strokeStyle = pal.wallTrim;
        ctx.lineWidth = 1;
        for (i = x + 24; i < x + W - 22; i += step) {
          ctx.beginPath();
          ctx.moveTo(i - 7, y + H - 2);
          ctx.lineTo(i - 7, faceY + 10);
          ctx.arc(i, faceY + 10, 7, Math.PI, S.TAU);
          ctx.lineTo(i + 7, y + H - 2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else if (pal.wallStyle === 'cinder') {
        /* 初始火炉：焦灰断石与炽红余烬饰带 */
        ctx.fillStyle = pal.wallTrim;
        ctx.fillRect(x, faceY + 2, W, 2.8);
        ctx.strokeStyle = 'rgba(255,112,42,0.34)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (i = x + 26; i < x + W - 20; i += 56) {
          ctx.moveTo(i, faceY + 5);
          ctx.lineTo(i - 5, faceY + 14);
          ctx.lineTo(i + 4, y + H - 2);
        }
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(0,0,0,0.36)';
        ctx.beginPath();
        for (i = x + 22; i < x + W - 20; i += step) {
          ctx.moveTo(i + 0.5, faceY + 1);
          ctx.lineTo(i + 0.5, y + H);
        }
        ctx.stroke();
      }
    } else {
      /* 垂直侧墙：分层立体冠脊 + 左右棱光与错缝 */
      var q1 = Math.round(W * 0.25);
      var q3 = Math.round(W * 0.75);
      ctx.fillStyle = pal.wallFace[1];
      ctx.fillRect(x, y, q1, H);
      ctx.fillStyle = pal.wallTop[0];
      ctx.fillRect(x + q1, y, q3 - q1, H);
      ctx.fillStyle = pal.wallFace[2];
      ctx.fillRect(x + q3, y, W - q3, H);

      ctx.fillStyle = pal.wallRim;
      ctx.fillRect(x + 2, y, 2.5, H);
      ctx.fillStyle = pal.wallTrim;
      ctx.fillRect(x + W * 0.5 - 1, y, 2, H);

      ctx.strokeStyle = 'rgba(0,0,0,0.34)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (i = y + 34; i < y + H - 6; i += 34) {
        ctx.moveTo(x + 2, i + 0.5);
        ctx.lineTo(x + W - 2, i + 0.5);
      }
      ctx.stroke();
    }

    if (w.notches) {
      for (i = 0; i < w.notches.length; i++) {
        var n = w.notches[i];
        ctx.fillStyle = 'rgba(8,10,14,0.42)';
        ctx.beginPath();
        ctx.ellipse(x + n.x, n.y, n.rx, n.ry, n.rot, 0, S.TAU);
        ctx.fill();
      }
    }

    ctx.strokeStyle = 'rgba(0,0,0,0.42)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, W - 1, H - 1);
  },

  drawPost25D: function (ctx, p, biome) {
    var pal = biome.palette;
    var x = p.x, y = p.y, W = p.w, H = p.h;
    var h1 = Math.round(H * 0.36);
    var h2 = Math.round(H * 0.72);
    ctx.fillStyle = pal.wallTop[0];
    ctx.fillRect(x, y, W, h1);
    ctx.fillStyle = pal.wallFace[0];
    ctx.fillRect(x, y + h1, W, h2 - h1);
    ctx.fillStyle = pal.wallFace[2];
    ctx.fillRect(x, y + h2, W, H - h2);

    ctx.fillStyle = pal.wallRim;
    ctx.fillRect(x + 2, y + 2, W - 4, 3);
    ctx.strokeStyle = pal.wallTrim;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + 6.5, y + 6.5, W - 13, H - 13);

    ctx.fillStyle = pal.wallTrim;
    ctx.beginPath();
    ctx.moveTo(x + W / 2, y + 11);
    ctx.lineTo(x + W - 11, y + H / 2);
    ctx.lineTo(x + W / 2, y + H - 11);
    ctx.lineTo(x + 11, y + H / 2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, W - 1, H - 1);
  },

  /* ==================================================================
   *  4. 动态离屏光照与区域色调辉光
   * ================================================================== */
  drawLighting: function (ctx, game, opts) {
    opts = opts || {};
    var isPixel = !!opts.pixel;
    var biome = S.Biomes.get(S.World.biomeId);
    var pal = biome.palette;
    var viewW = opts.viewW || S.W;
    var viewH = opts.viewH || S.H;
    var ox = opts.ox !== undefined ? opts.ox : S.Camera.ox;
    var oy = opts.oy !== undefined ? opts.oy : S.Camera.oy;
    var destW = isPixel ? (opts.w || Math.round(viewW / 2)) : viewW;
    var destH = isPixel ? (opts.h || Math.round(viewH / 2)) : viewH;
    var lw = isPixel ? destW : Math.round(S.W * this.lightScale);
    var lh = isPixel ? destH : Math.round(S.H * this.lightScale);
    this.ensureLightCanvas(lw, lh);
    var lc = this.lightCtx;
    var lscX = lw / viewW;
    var lscY = lh / viewH;

    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, lw, lh);
    lc.fillStyle = S.rgba(pal.ambientColor || [4, 5, 10], pal.ambientDark);
    lc.fillRect(0, 0, lw, lh);
    lc.globalCompositeOperation = 'destination-out';

    var glowSprite = this.getGlowSprite(biome);
    var lights = this.collectLights(game, biome, ox, oy, viewW, viewH);
    var i, l, sx, sy, sr;
    for (i = 0; i < lights.length; i++) {
      l = lights[i];
      sx = (l.x - ox) * lscX;
      sy = (l.y - oy) * lscY;
      sr = l.r * lscX;
      if (sx < -sr || sy < -sr || sx > lw + sr || sy > lh + sr) continue;
      lc.drawImage(this.lightSprite, sx - sr, sy - sr, sr * 2, sr * 2);
    }

    ctx.save();
    if (isPixel) ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.lightCanvas, 0, 0, destW, destH);

    /* 直接在主画布局部绘制点光源辉光 */
    var dscX = destW / viewW;
    var dscY = destH / viewH;
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < lights.length; i++) {
      l = lights[i];
      if (!l.warm || l.warm < 0.2) continue;
      var wx = (l.x - ox) * dscX;
      var wy = (l.y - oy) * dscY;
      var gr = l.r * 0.88 * dscX;
      if (wx < -gr || wy < -gr || wx > destW + gr || wy > destH + gr) continue;
      ctx.globalAlpha = S.clamp(l.warm, 0, 1);
      ctx.drawImage(glowSprite, wx - gr, wy - gr, gr * 2, gr * 2);
    }
    ctx.restore();
  },

  collectLights: function (game, biome, ox, oy, viewW, viewH) {
    var camOx = ox !== undefined ? ox : S.Camera.ox;
    var camOy = oy !== undefined ? oy : S.Camera.oy;
    var vw = viewW || S.W;
    var vh = viewH || S.H;
    var out = [];
    var t = game.time;
    var p = game.player;
    var darkBias = biome.id === 'untended_graves' ? 0.92 : 1.0;

    if (p && p.alive) {
      out.push({ x: p.x, y: p.y, r: 530 * darkBias * (1 + Math.sin(t * 7.8) * 0.02), warm: 0.56 });
    }
    var torches = S.World.torches;
    for (var i = 0; i < torches.length; i++) {
      out.push({
        x: torches[i].x,
        y: torches[i].y,
        r: 345 * (0.94 + Math.sin(t * 9 + torches[i].x) * 0.06),
        warm: 0.92
      });
    }

    var rooms = S.World.rooms;
    var vx0 = camOx - 260, vy0 = camOy - 260;
    var vx1 = vx0 + vw + 520, vy1 = vy0 + vh + 520;
    var roomRadius = biome.id === 'untended_graves' ? 430 : 680;
    for (i = 0; i < rooms.length; i++) {
      var rm = rooms[i];
      if (rm.x1 < vx0 || rm.x0 > vx1 || rm.y1 < vy0 || rm.y0 > vy1) continue;
      out.push({ x: rm.cx, y: rm.cy, r: roomRadius, warm: 0.12 });
    }

    for (i = 0; i < game.projectiles.length; i++) {
      out.push({ x: game.projectiles[i].x, y: game.projectiles[i].y, r: 165, warm: 0.95 });
    }
    for (i = 0; i < game.hazards.length; i++) {
      if (!game.hazards[i].exploded) out.push({ x: game.hazards[i].x, y: game.hazards[i].y, r: 105, warm: 1 });
    }
    if (game.boss && game.boss.active && !game.boss.dead) {
      out.push({ x: game.boss.x, y: game.boss.y, r: game.boss.phase === 2 ? 400 : 320, warm: 1 });
    }
    var gates = S.World.gates;
    for (i = 0; i < gates.length; i++) {
      out.push({ x: gates[i].x + gates[i].w / 2, y: gates[i].y + gates[i].h / 2, r: 230, warm: 0.25 });
    }
    if (game.portals) {
      for (i = 0; i < game.portals.length; i++) {
        out.push({ x: game.portals[i].x, y: game.portals[i].y - 20, r: 290, warm: 0.95 });
      }
    }
    if (game.endingAltar) {
      out.push({ x: game.endingAltar.x, y: game.endingAltar.y - 24, r: 420, warm: 1.0 });
    }
    var items = (S.World.items && S.World.items.length) ? S.World.items : (S.World.item ? [S.World.item] : []);
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (it && !it.taken) out.push({ x: it.x, y: it.y - 18, r: 210, warm: it.type === 'souls' ? 0.55 : 0.25 });
    }
    if (S.World.blessingPoint) {
      var bp = S.World.blessingPoint;
      var dark = (biome && biome.palette && typeof biome.palette.ambientDark === 'number') ? biome.palette.ambientDark : 0.36;
      var bpWarm = S.clamp(0.72 + (dark - 0.35) * 0.45, 0.55, 0.96);
      out.push({ x: bp.x, y: bp.y - 16, r: 270, warm: bpWarm });
    }
    return out;
  },

  buildLothricWallSortItems: function (tileAsset, game, camX0, camY0, camX1, camY1) {
    var self = this;
    var P = S.World.PITCH;
    var list = [];
    var i;

    function pushTileDraw(sortY, fn) {
      list.push({ sortY: sortY, draw: fn });
    }

    for (i = 0; i < S.World.walls.length; i++) {
      (function (w) {
        if (w.x + w.w < camX0 - 40 || w.x > camX1 + 40 || w.y + w.h < camY0 - 60 || w.y > camY1 + 60) return;
        if (w.w >= w.h) {
          /* 水平墙：wallFace [w.x, w.y, w.w, 40]，wallTop [w.x, w.y - 40, w.w, 40] */
          var localX = ((w.x % P) + P) % P;
          var isHalf340 = Math.abs(w.w - 340) < 1;
          var isLeftJamb = isHalf340 && Math.abs(localX - 20) < 1;
          var isRightJamb = isHalf340 && Math.abs(localX - 560) < 1;
          pushTileDraw(w.y + 40, function (ctx) {
            if (isLeftJamb) {
              for (var k = 0; k < 8; k++) {
                self.drawTileFrame(ctx, tileAsset, 'wall_top', w.x + k * 40, w.y - 40, 40, 40);
                self.drawTileFrame(ctx, tileAsset, 'wall_face', w.x + k * 40, w.y, 40, 40);
              }
              self.drawTileFrame(ctx, tileAsset, 'wall_top', w.x + 320, w.y - 40, 20, 40, 0, 0, 10, 20);
              self.drawTileFrame(ctx, tileAsset, 'wall_face', w.x + 320, w.y, 20, 40, 0, 0, 10, 20);
            } else if (isRightJamb) {
              self.drawTileFrame(ctx, tileAsset, 'wall_top', w.x, w.y - 40, 20, 40, 10, 0, 10, 20);
              self.drawTileFrame(ctx, tileAsset, 'wall_face', w.x, w.y, 20, 40, 10, 0, 10, 20);
              for (var k2 = 0; k2 < 8; k2++) {
                self.drawTileFrame(ctx, tileAsset, 'wall_top', w.x + 20 + k2 * 40, w.y - 40, 40, 40);
                self.drawTileFrame(ctx, tileAsset, 'wall_face', w.x + 20 + k2 * 40, w.y, 40, 40);
              }
            } else {
              for (var tx = 0; tx < w.w; tx += 40) {
                var segW = Math.min(40, w.w - tx);
                var sw = Math.round(segW / 2);
                self.drawTileFrame(ctx, tileAsset, 'wall_top', w.x + tx, w.y - 40, segW, 40, 0, 0, sw, 20);
                self.drawTileFrame(ctx, tileAsset, 'wall_face', w.x + tx, w.y, segW, 40, 0, 0, sw, 20);
              }
            }
          });
        } else {
          /* 垂直墙：逐格切片 Y 排序，不侵入 [360..560] 门洞 */
          var localY = ((w.y % P) + P) % P;
          var isV340 = Math.abs(w.h - 340) < 1;
          var isTopJamb = isV340 && Math.abs(localY - 20) < 1;
          var isBotJamb = isV340 && Math.abs(localY - 560) < 1;

          if (isTopJamb) {
            for (var kt = 0; kt < 7; kt++) {
              (function (ty) {
                pushTileDraw(ty + 40, function (ctx) {
                  self.drawTileFrame(ctx, tileAsset, 'wall_top', w.x, ty, 40, 40);
                });
              })(w.y + kt * 40);
            }
            (function (tyHalf, tyFace) {
              pushTileDraw(tyHalf + 20, function (ctx) {
                self.drawTileFrame(ctx, tileAsset, 'wall_top', w.x, tyHalf, 40, 20, 0, 0, 20, 10);
              });
              pushTileDraw(tyFace + 40, function (ctx) {
                self.drawTileFrame(ctx, tileAsset, 'wall_face', w.x, tyFace, 40, 40);
              });
            })(w.y + 280, w.y + 300);
          } else if (isBotJamb) {
            pushTileDraw(w.y + 20, function (ctx) {
              self.drawTileFrame(ctx, tileAsset, 'wall_top', w.x, w.y, 40, 20, 0, 10, 20, 10);
            });
            for (var kb = 0; kb < 7; kb++) {
              (function (ty) {
                pushTileDraw(ty + 40, function (ctx) {
                  self.drawTileFrame(ctx, tileAsset, 'wall_top', w.x, ty, 40, 40);
                });
              })(w.y + 20 + kb * 40);
            }
          } else {
            var yEnd = w.y + w.h - 40;
            for (var ty2 = w.y; ty2 < yEnd; ty2 += 40) {
              (function (tySlice, thSlice) {
                pushTileDraw(tySlice + thSlice, function (ctx) {
                  self.drawTileFrame(ctx, tileAsset, 'wall_top', w.x, tySlice, 40, thSlice, 0, 0, 20, Math.round(thSlice / 2));
                });
              })(ty2, Math.min(40, yEnd - ty2));
            }
          }
        }
      })(S.World.walls[i]);
    }

    for (i = 0; i < S.World.posts.length; i++) {
      (function (ps) {
        if (ps.x + ps.w < camX0 - 40 || ps.x > camX1 + 40 || ps.y + ps.h < camY0 - 60 || ps.y > camY1 + 60) return;
        var gx = Math.round((ps.x + 20) / P);
        var gy = Math.round((ps.y + 20) / P);
        var hasSouthWall = !!(S.World.grid[S.World.key(gx - 1, gy)] || S.World.grid[S.World.key(gx, gy)]);
        pushTileDraw(ps.y + 40, function (ctx) {
          self.drawTileFrame(ctx, tileAsset, 'pillar_cap', ps.x, ps.y - 40, 40, 40);
          self.drawTileFrame(ctx, tileAsset, hasSouthWall ? 'wall_top' : 'wall_corner', ps.x, ps.y, 40, 40);
        });
      })(S.World.posts[i]);
    }

    var gateFrame = Math.floor(((game && game.time) || 0) * 6) % 4;
    for (i = 0; i < S.World.gates.length; i++) {
      (function (g) {
        var horiz = g.w > g.h;
        if (horiz) {
          pushTileDraw(g.y + 40, function (ctx) {
            for (var k = 0; k < 5; k++) {
              self.drawTileFrame(ctx, tileAsset, 'fog_gate', g.x + k * 40, g.y, 40, 40, 0, 0, 20, 20, gateFrame);
            }
          });
        } else {
          for (var k2 = 0; k2 < 5; k2++) {
            (function (gy) {
              pushTileDraw(gy + 40, function (ctx) {
                self.drawTileFrame(ctx, tileAsset, 'fog_gate', g.x, gy, 40, 40, 0, 0, 20, 20, gateFrame);
              });
            })(g.y + k2 * 40);
          }
        }
      })(S.World.gates[i]);
    }

    return list;
  },

  /* ==================================================================
   *  5. 场景层绘制（火盆 / 雾门 / 传送门 / 初火 / 道具 / 实体 / 特效）
   * ================================================================== */
  drawScene: function (ctx, game, opts) {
    opts = opts || {};
    var isPixel = !!opts.pixel;
    var overlaySplit = !!opts.overlaySplit;
    var viewW = opts.viewW || S.W;
    var viewH = opts.viewH || S.H;
    var ox = opts.ox !== undefined ? opts.ox : S.Camera.ox;
    var oy = opts.oy !== undefined ? opts.oy : S.Camera.oy;
    var biome = S.Biomes.get(S.World.biomeId);

    ctx.save();
    if (isPixel) {
      var camArtX = opts.camArtX !== undefined ? opts.camArtX : Math.round(ox / 2);
      var camArtY = opts.camArtY !== undefined ? opts.camArtY : Math.round(oy / 2);
      ctx.setTransform(0.5, 0, 0, 0.5, -camArtX, -camArtY);
    } else {
      ctx.translate(-Math.round(ox), -Math.round(oy));
    }

    var tileAsset = (isPixel && biome.id === 'lothric' && S.Sprites && S.Sprites.isReady && S.Sprites.isReady())
      ? S.Sprites.get('lothric_tiles')
      : null;
    var useLothricPixelWalls = !!(tileAsset && tileAsset.img);
    var drawOpts = { pixel: isPixel, overlaySplit: overlaySplit, ox: ox, oy: oy, viewW: viewW, viewH: viewH };

    this.drawTorches(ctx, game, biome, drawOpts, tileAsset);
    if (!useLothricPixelWalls) this.drawGates(ctx, game, biome);
    this.drawPortals(ctx, game, drawOpts);
    this.drawEndingAltar(ctx, game, drawOpts);
    this.drawBlessingPoint(ctx, game, biome, drawOpts);
    this.drawItem(ctx, game);
    this.drawEnderEffects(ctx, game);
    if (!overlaySplit) {
      this.drawDoorSigns(ctx, ox, oy, ox + viewW, oy + viewH);
    }

    var i;
    for (i = 0; i < game.hazards.length; i++) game.hazards[i].draw(ctx);
    for (i = 0; i < game.projectiles.length; i++) game.projectiles[i].draw(ctx);

    var sortQueue = [];
    for (i = 0; i < game.enemies.length; i++) {
      var en = game.enemies[i];
      if (en.dead && en.deathT >= 1.5) continue;
      if (en.dead) {
        (function (enemy) {
          sortQueue.push({ sortY: enemy.y - 10000, draw: function (c) { enemy.draw(c, drawOpts); } });
        })(en);
      } else {
        (function (enemy) {
          sortQueue.push({ sortY: enemy.y, draw: function (c) { enemy.draw(c, drawOpts); } });
        })(en);
      }
    }
    if (game.boss && (!game.boss.dead || game.boss.deathT < 3)) {
      sortQueue.push({ sortY: game.boss.y, draw: function (c) { game.boss.draw(c, drawOpts); } });
    }
    if (game.player) {
      sortQueue.push({ sortY: game.player.y, draw: function (c) { game.player.draw(c, drawOpts); } });
    }
    if (game.testProps && game.testProps.length) {
      var self = this;
      for (i = 0; i < game.testProps.length; i++) {
        (function (tp) {
          sortQueue.push({
            sortY: tp.y,
            draw: function (c) { self.drawProp(c, tp.id, tp.x, tp.y, tp.frame || 0); }
          });
        })(game.testProps[i]);
      }
    }

    if (useLothricPixelWalls) {
      var wallItems = this.buildLothricWallSortItems(tileAsset, game, ox, oy, ox + viewW, oy + viewH);
      for (i = 0; i < wallItems.length; i++) sortQueue.push(wallItems[i]);
    }

    sortQueue.sort(function (a, b) { return a.sortY - b.sortY; });
    for (i = 0; i < sortQueue.length; i++) sortQueue[i].draw(ctx);

    this.drawCoulomb(ctx, game, drawOpts);
    this.drawBossChargeMarks(ctx, game, drawOpts);

    if (game.state !== 'victory') S.fx.draw(ctx);

    if (!overlaySplit) {
      for (i = 0; i < game.floaters.length; i++) {
        var f = game.floaters[i];
        var a = Math.min(1, f.t / 0.15) * Math.min(1, (1.1 - f.t) / 0.4);
        ctx.globalAlpha = Math.max(0, a);
        ctx.font = '600 15px ' + S.UI_FONT;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillText(f.text, f.x + 1, f.y + 1);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
        ctx.globalAlpha = 1;
      }
    }
    ctx.textAlign = 'left';
    ctx.restore();

    if (!isPixel) {
      /* 屏幕空间区域天气粒子与暗角 */
      this.drawWeather(ctx, biome, viewW, viewH);
      ctx.drawImage(this.vignette, 0, 0, viewW, viewH);
    }
  },

  /* 区域定制火盆 / 灵火 / 街灯 / 锻炉 / 烛台 / 墓灯 */
  drawTorches: function (ctx, game, biome, opts, tileAsset) {
    opts = opts || {};
    var list = S.World.torches;
    var pal = biome.palette;
    var style = pal.torchStyle;
    var t = game.time;
    var viewW = opts.viewW || S.W;
    var viewH = opts.viewH || S.H;
    var ox = opts.ox !== undefined ? opts.ox : S.Camera.ox;
    var oy = opts.oy !== undefined ? opts.oy : S.Camera.oy;
    var camX0 = ox - 70, camY0 = oy - 70;
    var camX1 = camX0 + viewW + 140, camY1 = camY0 + viewH + 140;
    var hasPixelTorch = !!(tileAsset && tileAsset.img);
    var torchFrame = Math.floor(t * 7) % 4;

    for (var i = 0; i < list.length; i++) {
      var tp = list[i];
      if (tp.x < camX0 || tp.x > camX1 || tp.y < camY0 || tp.y > camY1) continue;

      if (hasPixelTorch) {
        var sx = Math.round(tp.x / 2) * 2;
        var sy = Math.round(tp.y / 2) * 2;
        if (this.drawTileFrame(ctx, tileAsset, 'torch', sx - 20, sy - 28, 40, 40, 0, 0, 20, 20, (torchFrame + i) % 4)) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          var pHalo = this.getTorchHaloSprite(biome);
          ctx.globalAlpha = 0.55;
          ctx.drawImage(pHalo, sx - 32, sy - 44, 64, 64);
          ctx.restore();
          continue;
        }
      }

      /* 底座投影 */
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(tp.x, tp.y + 10, 12, 6, 0, 0, S.TAU);
      ctx.fill();

      /* 区域定制灯座 */
      if (style === 'candelabra') {
        /* 亚诺尔隆德：鎏金烛台 */
        ctx.fillStyle = '#8a6830';
        ctx.fillRect(tp.x - 3, tp.y - 4, 6, 15);
        ctx.fillStyle = '#d4ab54';
        ctx.fillRect(tp.x - 10, tp.y - 6, 20, 4);
        ctx.fillRect(tp.x - 7, tp.y + 8, 14, 3);
      } else if (style === 'streetlamp') {
        /* 伊鲁席尔：暗铁雕花街灯 */
        ctx.fillStyle = '#212a3a';
        ctx.fillRect(tp.x - 2.5, tp.y - 8, 5, 19);
        ctx.strokeStyle = '#7ea6cc';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(tp.x - 6, tp.y - 18, 12, 12);
      } else if (style === 'obelisk') {
        /* 灰烬湖：苍白古石碑灯 */
        ctx.fillStyle = '#6c7c80';
        ctx.beginPath();
        ctx.moveTo(tp.x - 8, tp.y + 11);
        ctx.lineTo(tp.x - 5, tp.y - 7);
        ctx.lineTo(tp.x + 5, tp.y - 7);
        ctx.lineTo(tp.x + 8, tp.y + 11);
        ctx.closePath();
        ctx.fill();
      } else if (style === 'furnace') {
        /* 熔铁城：黑铁锻炉钵 */
        ctx.fillStyle = '#261d1f';
        ctx.beginPath();
        ctx.ellipse(tp.x, tp.y + 2, 11, 7, 0, 0, S.TAU);
        ctx.fill();
        ctx.strokeStyle = '#c85838';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else if (style === 'cinder_sword') {
        /* 初始火炉：插入灰堆的残剑火盆 */
        ctx.fillStyle = '#302424';
        ctx.beginPath();
        ctx.ellipse(tp.x, tp.y + 6, 11, 5, 0, 0, S.TAU);
        ctx.fill();
        ctx.fillStyle = '#9aa0ac';
        ctx.fillRect(tp.x - 1.5, tp.y - 12, 3, 18);
        ctx.fillRect(tp.x - 6, tp.y - 6, 12, 2.5);
      } else if (style === 'ghostflame') {
        /* 希芙拉河：银石雕盆 */
        ctx.fillStyle = '#384664';
        ctx.fillRect(tp.x - 4, tp.y - 2, 8, 12);
        ctx.fillStyle = '#6f84ad';
        ctx.fillRect(tp.x - 9, tp.y - 5, 18, 4);
      } else if (style === 'swamp_post') {
        /* 病村：腐木捆绑火把桩与青苔基座 */
        ctx.strokeStyle = '#4e3c28';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(tp.x - 7, tp.y + 11); ctx.lineTo(tp.x, tp.y - 4);
        ctx.moveTo(tp.x + 7, tp.y + 11); ctx.lineTo(tp.x, tp.y - 4);
        ctx.stroke();
        ctx.fillStyle = '#5a442c';
        ctx.fillRect(tp.x - 3, tp.y - 6, 6, 17);
        ctx.fillStyle = '#4f7a44';
        ctx.fillRect(tp.x - 6, tp.y - 5, 12, 3);
      } else if (style === 'tomb_lantern') {
        /* 无主墓地：风化墓碑铁笼冷灯 */
        ctx.fillStyle = '#242834';
        ctx.beginPath();
        ctx.moveTo(tp.x - 7, tp.y + 11);
        ctx.lineTo(tp.x - 6, tp.y - 4);
        ctx.quadraticCurveTo(tp.x, tp.y - 10, tp.x + 6, tp.y - 4);
        ctx.lineTo(tp.x + 7, tp.y + 11);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#6e7c9c';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(tp.x - 5, tp.y - 16, 10, 10);
      } else {
        /* 洛斯里克：铁支架火盆 */
        ctx.fillStyle = '#20242c';
        ctx.fillRect(tp.x - 3.5, tp.y - 2, 7, 13);
        ctx.fillStyle = '#363d4a';
        ctx.fillRect(tp.x - 8, tp.y - 5, 16, 4.5);
      }

      /* 跃动尖顶火舌（预烘焙光晕精灵 + 分叉火舌轮廓 + 炽核） */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var flick = Math.sin(t * 9.5 + tp.x * 0.05 + tp.y * 0.03) * 2.6;
      var flick2 = Math.cos(t * 13.2 + tp.y * 0.07) * 1.8;

      var halo = this.getTorchHaloSprite(biome);
      ctx.globalAlpha = 0.72;
      ctx.drawImage(halo, tp.x - 36, tp.y - 49, 72, 72);
      ctx.globalAlpha = 1;

      /* 外火舌（宽底收尖） */
      ctx.fillStyle = pal.flameMid;
      ctx.beginPath();
      ctx.moveTo(tp.x - 8, tp.y - 5);
      ctx.quadraticCurveTo(tp.x - 9, tp.y - 16, tp.x + flick * 0.6, tp.y - 28 + flick2 * 0.4);
      ctx.quadraticCurveTo(tp.x + 9, tp.y - 16, tp.x + 8, tp.y - 5);
      ctx.quadraticCurveTo(tp.x, tp.y - 1, tp.x - 8, tp.y - 5);
      ctx.closePath();
      ctx.fill();

      /* 内白炽火芯 */
      ctx.fillStyle = pal.flameCore;
      ctx.beginPath();
      ctx.moveTo(tp.x - 4, tp.y - 6);
      ctx.quadraticCurveTo(tp.x - 4.5, tp.y - 13, tp.x + flick * 0.35, tp.y - 20);
      ctx.quadraticCurveTo(tp.x + 4.5, tp.y - 13, tp.x + 4, tp.y - 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  },

  /* 魂系翻涌雾门 */
  drawGates: function (ctx, game) {
    var list = S.World.gates;
    if (!list.length) return;
    var t = game.time;
    for (var i = 0; i < list.length; i++) {
      var g = list[i];
      var horiz = g.w > g.h;
      var cx = g.x + g.w / 2;
      var cy = g.y + g.h / 2;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var j = 0; j < 5; j++) {
        var k = (j + 0.5) / 5;
        var drift = Math.sin(t * 1.6 + j * 1.4) * 10;
        var px = horiz ? g.x + g.w * k + drift : cx + drift * 0.3;
        var py = horiz ? cy + drift * 0.3 : g.y + g.h * k + drift;
        var r = 46 + Math.sin(t * 1.9 + j) * 10;
        var grd = ctx.createRadialGradient(px, py, 2, px, py, r);
        grd.addColorStop(0, 'rgba(204,218,240,0.16)');
        grd.addColorStop(0.6, 'rgba(155,176,208,0.08)');
        grd.addColorStop(1, 'rgba(140,160,200,0)');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, S.TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 0.92;
      var gg = horiz
        ? ctx.createLinearGradient(g.x, g.y - 18, g.x, g.y + g.h + 18)
        : ctx.createLinearGradient(g.x - 18, g.y, g.x + g.w + 18, g.y);
      gg.addColorStop(0, 'rgba(220,228,245,0.05)');
      gg.addColorStop(0.5, 'rgba(232,240,252,0.42)');
      gg.addColorStop(1, 'rgba(220,228,245,0.05)');
      ctx.fillStyle = gg;
      ctx.fillRect(g.x, g.y, g.w, g.h);

      /* 雾门中心亮脊 */
      ctx.strokeStyle = 'rgba(244,248,255,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (horiz) { ctx.moveTo(g.x + 6, cy); ctx.lineTo(g.x + g.w - 6, cy); }
      else { ctx.moveTo(cx, g.y + 6); ctx.lineTo(cx, g.y + g.h - 6); }
      ctx.stroke();
      ctx.restore();
    }
  },

  /* 击败 Boss 后开启的分支 / 秘境 / 终焉传送门 */
  drawPortals: function (ctx, game, opts) {
    var list = game.portals;
    if (!list || !list.length) return;
    var overlaySplit = !!(opts && opts.overlaySplit);
    var t = game.time;
    var near = game.nearestPortal ? game.nearestPortal() : null;

    for (var i = 0; i < list.length; i++) {
      var pt = list[i];
      var col = pt.color || ['#ffe8b8', '#e5a44c', 'rgba(220,130,40,0)'];
      var isNear = near === pt;

      ctx.save();
      /* 石阶底座 */
      ctx.fillStyle = 'rgba(6,8,12,0.78)';
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y + 10, 56, 26, 0, 0, S.TAU);
      ctx.fill();
      ctx.strokeStyle = isNear ? col[0] : col[1];
      ctx.globalAlpha = isNear ? 0.85 : 0.45;
      ctx.lineWidth = isNear ? 2.4 : 1.6;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y + 10, 56, 26, 0, 0, S.TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;

      /* 雕石拱门轮廓与石柱底座 */
      ctx.strokeStyle = '#3f4552';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - 24, 34, Math.PI, S.TAU);
      ctx.moveTo(pt.x - 34, pt.y - 24);
      ctx.lineTo(pt.x - 34, pt.y + 8);
      ctx.moveTo(pt.x + 34, pt.y - 24);
      ctx.lineTo(pt.x + 34, pt.y + 8);
      ctx.stroke();

      ctx.fillStyle = '#4e5666';
      ctx.fillRect(pt.x - 41, pt.y + 3, 14, 7);
      ctx.fillRect(pt.x + 27, pt.y + 3, 14, 7);
      ctx.fillRect(pt.x - 5, pt.y - 63, 10, 8);

      ctx.strokeStyle = col[1];
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - 24, 37.5, Math.PI, S.TAU);
      ctx.stroke();

      /* 拱门内漩涡光柱（收敛于门拱内，避免溢出遮挡上方铭牌） */
      ctx.globalCompositeOperation = 'lighter';
      var pulse = 0.62 + Math.sin(t * 3.1 + i * 1.4) * 0.22;
      var grd = ctx.createRadialGradient(pt.x, pt.y - 20, 4, pt.x, pt.y - 20, isNear ? 62 : 54);
      grd.addColorStop(0, col[0]);
      grd.addColorStop(0.42, col[1]);
      grd.addColorStop(1, col[2]);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y - 18, 32, 46, 0, 0, S.TAU);
      ctx.fill();

      /* 扩散涟漪 */
      for (var r = 0; r < 3; r++) {
        var k = (t * 0.55 + r / 3 + i * 0.2) % 1;
        ctx.globalAlpha = (isNear ? 0.68 : 0.44) * (1 - k);
        ctx.strokeStyle = col[0];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y + 8, 24 + k * 42, 11 + k * 19, 0, 0, S.TAU);
        ctx.stroke();
      }
      ctx.restore();

      if (overlaySplit) continue;

      /* 目的地雕花铭牌 */
      ctx.save();
      var title = pt.name;
      var sub = pt.isSecret ? '秘境 · 可选' : (pt.isFinale ? '终焉之战' : pt.tag);
      ctx.font = '600 16px ' + S.SERIF;
      var tw = Math.max(ctx.measureText(title).width, 84);
      var bw = tw + 34;
      var bh = 44;
      var bx = pt.x - bw / 2;
      var by = pt.y - 122;

      S.drawFiligreeFrame(ctx, bx, by, bw, bh, {
        bg: isNear ? 'rgba(12,14,20,0.88)' : 'rgba(6,8,12,0.78)',
        border: isNear ? col[0] : col[1],
        corner: col[0],
        diamond: isNear ? 3.5 : 2.5
      });

      ctx.textAlign = 'center';
      ctx.font = '600 11px ' + S.UI_FONT;
      ctx.fillStyle = col[1];
      ctx.fillText(sub, pt.x, by + 15);
      ctx.font = '600 16px ' + S.SERIF;
      ctx.fillStyle = col[0];
      ctx.fillText(title, pt.x, by + 35);
      ctx.textAlign = 'left';
      ctx.restore();
    }
  },

  /* 第 5 层终焉：初始火炉中央的「初始之火」螺旋剑祭坛 */
  drawEndingAltar: function (ctx, game, opts) {
    var a = game.endingAltar;
    if (!a) return;
    var overlaySplit = !!(opts && opts.overlaySplit);
    var t = game.time;
    var x = a.x, y = a.y;

    ctx.save();
    /* 灰烬土堆 */
    ctx.fillStyle = 'rgba(22,16,16,0.92)';
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 62, 28, 0, 0, S.TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(84,74,70,0.55)';
    ctx.beginPath();
    ctx.ellipse(x, y + 7, 46, 18, 0, 0, S.TAU);
    ctx.fill();

    /* 炽烈初火光柱 */
    ctx.globalCompositeOperation = 'lighter';
    var pulse = 0.72 + Math.sin(t * 4.2) * 0.18;
    var grd = ctx.createRadialGradient(x, y - 34, 6, x, y - 34, 130);
    grd.addColorStop(0, 'rgba(255,248,214,' + (0.85 * pulse) + ')');
    grd.addColorStop(0.32, 'rgba(255,156,54,0.52)');
    grd.addColorStop(0.7, 'rgba(220,58,18,0.18)');
    grd.addColorStop(1, 'rgba(180,28,8,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.ellipse(x, y - 34, 72, 118, 0, 0, S.TAU);
    ctx.fill();

    for (var i = 0; i < 3; i++) {
      var k = (t * 0.48 + i / 3) % 1;
      ctx.strokeStyle = 'rgba(255,212,130,' + (0.6 * (1 - k)) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(x, y + 8, 28 + k * 64, 13 + k * 28, 0, 0, S.TAU);
      ctx.stroke();
    }
    ctx.restore();

    /* 螺旋传火剑 */
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#d4c8b4';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.bezierCurveTo(-5, -18, 6, -38, -2, -62);
    ctx.stroke();
    ctx.strokeStyle = '#ff9842';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14, -46);
    ctx.quadraticCurveTo(0, -40, 14, -46);
    ctx.stroke();
    ctx.restore();

    if (overlaySplit) return;

    /* 铭牌 */
    ctx.save();
    var bw = 152, bh = 44;
    S.drawFiligreeFrame(ctx, x - bw / 2, y - 134, bw, bh, {
      bg: 'rgba(12,6,6,0.85)',
      border: 'rgba(255,186,104,0.75)',
      corner: '#ffe4a8',
      diamond: 3.5
    });
    ctx.textAlign = 'center';
    ctx.font = '600 11px ' + S.UI_FONT;
    ctx.fillStyle = '#e89652';
    ctx.fillText('传火 / 灭火', x, y - 119);
    ctx.font = '600 17px ' + S.SERIF;
    ctx.fillStyle = '#ffebd0';
    ctx.fillText('初 始 之 火', x, y - 99);
    ctx.textAlign = 'left';
    ctx.restore();
  },

  /* 商店中央赐福点（艾尔登法环风格：金色光柱 + 飘浮金辉粒子 + 地面同心微光法阵） */
  drawBlessingPoint: function (ctx, game, biome, opts) {
    var bp = S.World && S.World.blessingPoint;
    if (!bp) return;
    opts = opts || {};
    var overlaySplit = !!opts.overlaySplit;
    var viewW = opts.viewW || S.W;
    var viewH = opts.viewH || S.H;
    var ox = opts.ox !== undefined ? opts.ox : S.Camera.ox;
    var oy = opts.oy !== undefined ? opts.oy : S.Camera.oy;
    var x = bp.x;
    var y = bp.y;
    var camX0 = ox - 160, camY0 = oy - 200;
    var camX1 = camX0 + viewW + 320, camY1 = camY0 + viewH + 360;
    if (x < camX0 || x > camX1 || y < camY0 || y > camY1) return;

    var t = game ? (game.time || 0) : 0;
    var pal = (biome && biome.palette) ? biome.palette : null;
    var dark = (pal && typeof pal.ambientDark === 'number') ? pal.ambientDark : 0.36;
    /* 依据区域明暗微调透明度：亮域（灰烬湖/亚诺尔隆德）略微收敛泛光，暗域（无主墓地）保持柔和暖金 */
    var alphaScale = S.clamp(0.76 + (dark - 0.22) * 0.65, 0.72, 1.05);
    var near = !!(game && typeof game.nearestBlessingPoint === 'function' && game.nearestBlessingPoint() === bp);
    var pulse = 0.84 + Math.sin(t * 2.8) * 0.14;

    ctx.save();

    /* 地面柔和投影与刻石底座环 */
    ctx.fillStyle = 'rgba(8,6,4,0.42)';
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 40, 17, 0, 0, S.TAU);
    ctx.fill();

    /* 地面同心微光法阵 */
    ctx.globalCompositeOperation = 'lighter';
    var baseGlow = ctx.createRadialGradient(x, y + 6, 4, x, y + 6, near ? 72 : 58);
    baseGlow.addColorStop(0, 'rgba(255,232,162,' + (0.42 * alphaScale * pulse) + ')');
    baseGlow.addColorStop(0.5, 'rgba(232,172,68,' + (0.20 * alphaScale) + ')');
    baseGlow.addColorStop(1, 'rgba(200,124,28,0)');
    ctx.fillStyle = baseGlow;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, near ? 72 : 58, near ? 32 : 26, 0, 0, S.TAU);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,222,138,' + ((near ? 0.72 : 0.48) * alphaScale) + ')';
    ctx.lineWidth = near ? 2.0 : 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 36, 15, 0, 0, S.TAU);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(244,196,98,' + (0.34 * alphaScale) + ')';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 22, 9.5, 0, 0, S.TAU);
    ctx.stroke();

    /* 扩散金色波纹 */
    for (var ri = 0; ri < 2; ri++) {
      var rk = (t * 0.42 + ri * 0.5) % 1;
      ctx.strokeStyle = 'rgba(255,228,148,' + (0.42 * (1 - rk) * alphaScale) + ')';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(x, y + 8, 20 + rk * 36, 8.5 + rk * 16, 0, 0, S.TAU);
      ctx.stroke();
    }

    /* 艾尔登法环风格：修长金色赐福光柱（外层柔光 + 内层纤细亮芯） */
    var colH = 128;
    var outerBeam = ctx.createLinearGradient(x, y + 8, x, y - colH);
    outerBeam.addColorStop(0, 'rgba(255,214,116,' + (0.42 * alphaScale * pulse) + ')');
    outerBeam.addColorStop(0.35, 'rgba(246,184,78,' + (0.24 * alphaScale * pulse) + ')');
    outerBeam.addColorStop(1, 'rgba(220,140,42,0)');
    ctx.fillStyle = outerBeam;
    ctx.beginPath();
    ctx.moveTo(x - 16, y + 8);
    ctx.lineTo(x - 7, y - colH);
    ctx.lineTo(x + 7, y - colH);
    ctx.lineTo(x + 16, y + 8);
    ctx.closePath();
    ctx.fill();

    var coreBeam = ctx.createLinearGradient(x, y + 8, x, y - colH * 0.92);
    coreBeam.addColorStop(0, 'rgba(255,250,224,' + (0.78 * alphaScale * pulse) + ')');
    coreBeam.addColorStop(0.45, 'rgba(255,222,132,' + (0.44 * alphaScale * pulse) + ')');
    coreBeam.addColorStop(1, 'rgba(255,196,88,0)');
    ctx.fillStyle = coreBeam;
    ctx.beginPath();
    ctx.moveTo(x - 4.5, y + 7);
    ctx.lineTo(x - 1.5, y - colH * 0.92);
    ctx.lineTo(x + 1.5, y - colH * 0.92);
    ctx.lineTo(x + 4.5, y + 7);
    ctx.closePath();
    ctx.fill();

    /* 悬浮于阵眼中心的赐福金芒核心（类似赐福星火） */
    var coreY = y - 16 + Math.sin(t * 2.4) * 3;
    var coreGlow = ctx.createRadialGradient(x, coreY, 1, x, coreY, 26);
    coreGlow.addColorStop(0, 'rgba(255,252,226,' + (0.95 * alphaScale) + ')');
    coreGlow.addColorStop(0.42, 'rgba(255,204,96,' + (0.55 * alphaScale) + ')');
    coreGlow.addColorStop(1, 'rgba(235,148,42,0)');
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.arc(x, coreY, 26, 0, S.TAU);
    ctx.fill();

    /* 四向细芒星徽 */
    var starR = 11 + Math.sin(t * 3.8) * 1.8;
    ctx.fillStyle = 'rgba(255,248,214,' + (0.92 * alphaScale) + ')';
    ctx.beginPath();
    ctx.moveTo(x, coreY - starR * 1.25);
    ctx.lineTo(x + 2.6, coreY - 2.6);
    ctx.lineTo(x + starR, coreY);
    ctx.lineTo(x + 2.6, coreY + 2.6);
    ctx.lineTo(x, coreY + starR * 1.25);
    ctx.lineTo(x - 2.6, coreY + 2.6);
    ctx.lineTo(x - starR, coreY);
    ctx.lineTo(x - 2.6, coreY - 2.6);
    ctx.closePath();
    ctx.fill();

    /* 飘浮金辉粒子（确定性周期，不消耗 S.RNG 玩法流） */
    for (var pi = 0; pi < 9; pi++) {
      var phase = (t * (0.28 + (pi % 3) * 0.08) + pi * 0.137) % 1;
      var ang = pi * 1.7 + t * (pi % 2 === 0 ? 1.1 : -0.9);
      var rad = 6 + (1 - phase) * 16;
      var px = x + Math.cos(ang) * rad;
      var py = y + 4 - phase * 94;
      var pa = Math.sin(phase * Math.PI) * 0.85 * alphaScale;
      var pr = 1.2 + (pi % 3) * 0.65;
      ctx.fillStyle = pi % 2 === 0
        ? 'rgba(255,242,188,' + pa + ')'
        : 'rgba(255,204,104,' + pa + ')';
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, S.TAU);
      ctx.fill();
    }

    ctx.restore();

    if (overlaySplit) return;

    /* 铭牌（保持与商店其他元素协调） */
    ctx.save();
    var label = '赐 福';
    var bw = 82, bh = 26;
    S.drawFiligreeFrame(ctx, x - bw / 2, y - 104, bw, bh, {
      bg: near ? 'rgba(18,14,10,0.86)' : 'rgba(8,8,12,0.74)',
      border: near ? 'rgba(255,222,138,0.86)' : 'rgba(226,188,108,0.52)',
      corner: near ? '#fff0be' : '#e6c278',
      diamond: near ? 2.8 : 2.0,
      r: 5
    });
    ctx.textAlign = 'center';
    ctx.font = '600 14px ' + S.SERIF;
    ctx.fillStyle = near ? '#fff2c8' : '#edd59c';
    ctx.fillText(label, x, y - 86);
    ctx.textAlign = 'left';
    ctx.restore();
  },

  /* 宝箱房通用道具台座 / 云剑 / 余魂残渣 */
  drawItem: function (ctx, game) {
    var items = (S.World.items && S.World.items.length) ? S.World.items : (S.World.item ? [S.World.item] : []);
    if (!items.length) return;
    var t = game.time;

    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || it.taken) continue;
      var bob = Math.sin(t * 2.4 + i) * 5;
      var x = it.x;
      var y = it.y + bob;

      if (it.itemId === 'cloud_sword' || it.type === 'cloudsword') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var grd = ctx.createRadialGradient(x, y - 18, 2, x, y - 18, 62);
        grd.addColorStop(0, 'rgba(220,248,255,0.88)');
        grd.addColorStop(0.42, 'rgba(128,208,255,0.40)');
        grd.addColorStop(1, 'rgba(72,148,255,0)');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(x, y - 18, 62, 0, S.TAU);
        ctx.fill();
        ctx.restore();

        /* 悬浮雕纹云剑 */
        ctx.save();
        ctx.translate(x, y - 22);
        ctx.rotate(-0.42 + Math.sin(t * 1.4) * 0.08);
        var blade = ctx.createLinearGradient(0, -34, 0, 20);
        blade.addColorStop(0, 'rgba(246,254,255,0.98)');
        blade.addColorStop(0.55, 'rgba(176,228,255,0.96)');
        blade.addColorStop(1, 'rgba(116,184,238,0.92)');
        ctx.fillStyle = blade;
        ctx.beginPath();
        ctx.moveTo(0, -34);
        ctx.lineTo(7.5, -10);
        ctx.lineTo(4.5, 14);
        ctx.lineTo(0, 19);
        ctx.lineTo(-4.5, 14);
        ctx.lineTo(-7.5, -10);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -28);
        ctx.lineTo(0, 14);
        ctx.stroke();

        ctx.fillStyle = '#90adc8';
        ctx.fillRect(-13, 17, 26, 4.5);
        ctx.fillStyle = '#5a728c';
        ctx.fillRect(-2.5, 21, 5, 13);
        ctx.fillStyle = '#c4ddf2';
        ctx.beginPath();
        ctx.arc(0, 36, 3.8, 0, S.TAU);
        ctx.fill();
        ctx.restore();

        /* 地面奥术光环 */
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(160,224,255,' + (0.42 + Math.sin(t * 3) * 0.18) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x, it.y + 10, 30, 13, 0, 0, S.TAU);
        ctx.stroke();
        ctx.restore();
      } else if (it.itemId === 'ender_sword' || it.type === 'endersword') {
        /* 末影剑：暗紫虚空悬浮剑 */
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var eg = ctx.createRadialGradient(x, y - 18, 2, x, y - 18, 62);
        eg.addColorStop(0, 'rgba(214,186,255,0.85)');
        eg.addColorStop(0.42, 'rgba(140,104,238,0.40)');
        eg.addColorStop(1, 'rgba(76,48,168,0)');
        ctx.fillStyle = eg;
        ctx.beginPath();
        ctx.arc(x, y - 18, 62, 0, S.TAU);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(x, y - 22);
        ctx.rotate(-0.42 + Math.sin(t * 1.4) * 0.08);
        var eblade = ctx.createLinearGradient(0, -34, 0, 20);
        eblade.addColorStop(0, 'rgba(236,222,255,0.98)');
        eblade.addColorStop(0.55, 'rgba(178,138,248,0.96)');
        eblade.addColorStop(1, 'rgba(108,68,190,0.92)');
        ctx.fillStyle = eblade;
        ctx.beginPath();
        ctx.moveTo(0, -34);
        ctx.lineTo(7.5, -10);
        ctx.lineTo(4.5, 14);
        ctx.lineTo(0, 19);
        ctx.lineTo(-4.5, 14);
        ctx.lineTo(-7.5, -10);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(226,204,255,0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -28);
        ctx.lineTo(0, 14);
        ctx.stroke();
        ctx.fillStyle = '#6f5a9c';
        ctx.fillRect(-13, 17, 26, 4.5);
        ctx.fillStyle = '#4a3a70';
        ctx.fillRect(-2.5, 21, 5, 13);
        ctx.fillStyle = '#cab0ee';
        ctx.beginPath();
        ctx.arc(0, 36, 3.8, 0, S.TAU);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(186,150,255,' + (0.42 + Math.sin(t * 3) * 0.18) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x, it.y + 10, 30, 13, 0, 0, S.TAU);
        ctx.stroke();
        ctx.restore();
      } else if (it.itemId === 'coulomb_law' || it.type === 'coulomb') {
        /* 库仑定律：蓝白电球 + 电弧 */
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var cg = ctx.createRadialGradient(x, y - 18, 2, x, y - 18, 60);
        cg.addColorStop(0, 'rgba(220,244,255,0.9)');
        cg.addColorStop(0.4, 'rgba(120,190,255,0.42)');
        cg.addColorStop(1, 'rgba(60,110,220,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(x, y - 18, 60, 0, S.TAU);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(x, y - 22);
        ctx.fillStyle = 'rgba(226,246,255,0.95)';
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, S.TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(140,200,255,0.9)';
        ctx.lineWidth = 1.6;
        for (var ci = 0; ci < 3; ci++) {
          var ca = t * 2 + ci / 3 * S.TAU;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ca) * 13, Math.sin(ca) * 13);
          ctx.lineTo(Math.cos(ca + 0.5) * 22, Math.sin(ca + 0.5) * 22);
          ctx.lineTo(Math.cos(ca + 0.1) * 30, Math.sin(ca + 0.1) * 30);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.98)';
        ctx.beginPath();
        ctx.moveTo(-3, -16);
        ctx.lineTo(4, -4);
        ctx.lineTo(0, -4);
        ctx.lineTo(5, 8);
        ctx.lineTo(-3, -1);
        ctx.lineTo(1, -1);
        ctx.lineTo(-5, -14);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(140,205,255,' + (0.4 + Math.sin(t * 5) * 0.2) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x, it.y + 10, 30, 13, 0, 0, S.TAU);
        ctx.stroke();
        ctx.restore();
      } else if (it.type === 'souls') {
        /* 池空兜底：金色余魂残渣光团台座 */
        ctx.save();
        ctx.fillStyle = 'rgba(28,24,18,0.86)';
        ctx.beginPath();
        ctx.ellipse(x, it.y + 10, 26, 11, 0, 0, S.TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(232,190,104,0.58)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var sg = ctx.createRadialGradient(x, y - 18, 2, x, y - 18, 52);
        sg.addColorStop(0, 'rgba(255,244,196,0.92)');
        sg.addColorStop(0.45, 'rgba(244,186,86,0.45)');
        sg.addColorStop(1, 'rgba(200,120,30,0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(x, y - 18, 52, 0, S.TAU);
        ctx.fill();

        ctx.fillStyle = 'rgba(255,232,162,0.96)';
        ctx.beginPath();
        ctx.arc(x, y - 18, 10 + Math.sin(t * 4) * 1.5, 0, S.TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,252,238,0.95)';
        ctx.beginPath();
        ctx.arc(x, y - 18, 5, 0, S.TAU);
        ctx.fill();

        ctx.strokeStyle = 'rgba(246,204,118,' + (0.45 + Math.sin(t * 3) * 0.2) + ')';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(x, it.y + 10, 30, 13, 0, 0, S.TAU);
        ctx.stroke();
        ctx.restore();
      } else {
        /* 通用暗金雕花圣物台座 */
        ctx.save();
        ctx.fillStyle = 'rgba(20,18,24,0.90)';
        ctx.beginPath();
        ctx.ellipse(x, it.y + 10, 28, 12, 0, 0, S.TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(214,176,104,0.68)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#332c28';
        ctx.fillRect(x - 14, it.y - 2, 28, 12);
        ctx.strokeStyle = 'rgba(222,188,120,0.48)';
        ctx.strokeRect(x - 14, it.y - 2, 28, 12);
        ctx.restore();

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var rg = ctx.createRadialGradient(x, y - 20, 2, x, y - 20, 56);
        rg.addColorStop(0, 'rgba(255,236,184,0.88)');
        rg.addColorStop(0.45, 'rgba(218,166,82,0.38)');
        rg.addColorStop(1, 'rgba(160,104,36,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(x, y - 20, 56, 0, S.TAU);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(x, y - 22);
        ctx.rotate(Math.sin(t * 1.6) * 0.10);
        var gem = ctx.createLinearGradient(0, -18, 0, 18);
        gem.addColorStop(0, '#fff4d4');
        gem.addColorStop(0.5, '#e2b660');
        gem.addColorStop(1, '#946824');
        ctx.fillStyle = gem;
        ctx.beginPath();
        ctx.moveTo(0, -19);
        ctx.lineTo(13, -2);
        ctx.lineTo(0, 17);
        ctx.lineTo(-13, -2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,245,216,0.85)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(232,194,116,' + (0.42 + Math.sin(t * 3) * 0.18) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x, it.y + 10, 30, 13, 0, 0, S.TAU);
        ctx.stroke();
        ctx.restore();
      }
    }
  },

  drawEnderEffects: function (ctx, game) {
    var p = game.player;
    if (!p || p.dead) return;
    var t = game.time;

    if (p.state === 'charge') {
      var dist = p.chargeDist || 0;
      var x = p.x + Math.cos(p.face) * dist;
      var y = p.y + Math.sin(p.face) * dist;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      /* 光圈推进轨迹 */
      var trail = ctx.createLinearGradient(p.x, p.y, x, y);
      trail.addColorStop(0, 'rgba(130,96,230,0)');
      trail.addColorStop(0.65, 'rgba(150,112,250,0.16)');
      trail.addColorStop(1, 'rgba(190,150,255,0.30)');
      ctx.strokeStyle = trail;
      ctx.lineWidth = 30;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(x, y);
      ctx.stroke();

      /* 地面光圈（压扁成椭圆） */
      var pulse = 0.55 + Math.sin(t * 9) * 0.2;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 0.55);
      ctx.strokeStyle = 'rgba(186,148,255,' + pulse + ')';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, S.TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120,84,210,' + (pulse * 0.7) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, S.TAU);
      ctx.stroke();
      for (var i = 0; i < 6; i++) {
        var a = t * 2.2 + i / 6 * S.TAU;
        ctx.fillStyle = 'rgba(210,182,255,' + (0.5 + 0.3 * Math.sin(t * 5 + i)) + ')';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 20, Math.sin(a) * 12, 2.4, 0, S.TAU);
        ctx.fill();
      }
      ctx.restore();

      /* 朝向引导线 */
      ctx.strokeStyle = 'rgba(200,168,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(p.face) * 24, p.y + Math.sin(p.face) * 24);
      ctx.lineTo(x - Math.cos(p.face) * 30, y - Math.sin(p.face) * 30);
      ctx.stroke();

      ctx.restore();
    }

    if (p.swordOut) {
      var sx = p.swordX, sy = p.swordY;
      var isEnder = (p.swordWeaponId === 'ender_sword' || p.swordWeaponId === undefined);

      /* 光晕（末影剑暗紫 / 普通武器电光蓝） */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(sx, sy - 10, 2, sx, sy - 10, 46);
      g.addColorStop(0, isEnder ? 'rgba(210,180,255,0.55)' : 'rgba(190,230,255,0.5)');
      g.addColorStop(0.45, isEnder ? 'rgba(140,100,230,0.28)' : 'rgba(90,170,240,0.26)');
      g.addColorStop(1, isEnder ? 'rgba(90,60,180,0)' : 'rgba(50,120,220,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy - 10, 46, 0, S.TAU);
      ctx.fill();
      ctx.restore();

      /* 插在地上的剑 */
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(0.32);
      ctx.fillStyle = isEnder ? '#2a2238' : '#2a3446';
      ctx.fillRect(-3, -6, 6, 20);
      ctx.fillStyle = isEnder ? '#5b4a7c' : '#5b6f8c';
      ctx.fillRect(-11, -8, 22, 4);
      var bl = ctx.createLinearGradient(0, -8, 0, -52);
      if (isEnder) {
        bl.addColorStop(0, 'rgba(168,130,244,0.95)');
        bl.addColorStop(0.6, 'rgba(220,196,255,0.95)');
        bl.addColorStop(1, 'rgba(140,100,220,0.9)');
      } else {
        bl.addColorStop(0, 'rgba(143,168,196,0.95)');
        bl.addColorStop(0.6, 'rgba(238,246,255,0.95)');
        bl.addColorStop(1, 'rgba(127,154,184,0.9)');
      }
      ctx.fillStyle = bl;
      ctx.beginPath();
      ctx.moveTo(-4, -8);
      ctx.lineTo(0, -52);
      ctx.lineTo(4, -8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      /* 地面暗紫光环；冷却结束时光环变亮提示可瞬移 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var ringA = p.blinkCd > 0 ? 0.25 : 0.55 + Math.sin(t * 4) * 0.2;
      ctx.strokeStyle = isEnder ? ('rgba(176,140,255,' + ringA + ')') : ('rgba(150,215,255,' + ringA + ')');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 8, 30, 13, 0, 0, S.TAU);
      ctx.stroke();
      if (p.blinkCd <= 0) {
        ctx.strokeStyle = isEnder
          ? ('rgba(226,206,255,' + (0.3 + Math.sin(t * 6) * 0.2) + ')')
          : ('rgba(190,235,255,' + (0.3 + Math.sin(t * 6) * 0.2) + ')');
        ctx.beginPath();
        ctx.ellipse(sx, sy + 8, 40, 18, 0, 0, S.TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
  },

  /* 库仑定律：末影剑电场 / 电弧 / 敌人电荷标记 */
  drawCoulomb: function (ctx, game, opts) {
    var overlaySplit = !!(opts && opts.overlaySplit);
    var i;
    var f = game.coulombField;
    if (f) {
      var t = game.time;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var grd = ctx.createRadialGradient(f.x, f.y, 6, f.x, f.y, f.r);
      grd.addColorStop(0, 'rgba(150,200,255,0.18)');
      grd.addColorStop(0.65, 'rgba(110,160,255,0.10)');
      grd.addColorStop(1, 'rgba(80,130,255,0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, S.TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(175,215,255,' + (0.4 + Math.sin(t * 7) * 0.18) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * (0.92 + Math.sin(t * 5) * 0.02), 0, S.TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(140,190,255,0.22)';
      ctx.lineWidth = 1;
      for (i = 0; i < 3; i++) {
        var rr = f.r * (0.35 + i * 0.22);
        var a0 = t * (i % 2 ? -1.4 : 1.4);
        ctx.beginPath();
        ctx.arc(f.x, f.y, rr, a0, a0 + Math.PI * 1.1);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* 电弧 */
    if (game.elecArcs && game.elecArcs.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < game.elecArcs.length; i++) {
        var a = game.elecArcs[i];
        var life = 1 - a.t / 0.22;
        if (life <= 0) continue;
        var mx = (a.x1 + a.x2) / 2;
        var my = (a.y1 + a.y2) / 2;
        var nx = -(a.y2 - a.y1);
        var ny = (a.x2 - a.x1);
        var len = Math.sqrt(nx * nx + ny * ny) || 1;
        nx /= len;
        ny /= len;
        var bend = a.bend || 0;
        ctx.strokeStyle = 'rgba(190,230,255,' + (life * 0.9) + ')';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(a.x1, a.y1);
        ctx.lineTo(mx + nx * bend, my + ny * bend);
        ctx.lineTo(mx - nx * bend * 0.6, my - ny * bend * 0.6);
        ctx.lineTo(a.x2, a.y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* 敌人 + / − 电荷标记与麻痹火花 */
    var list = [];
    for (i = 0; i < game.enemies.length; i++) if (!game.enemies[i].dead) list.push(game.enemies[i]);
    if (game.boss && !game.boss.dead) list.push(game.boss);
    var font = S.UI_FONT || 'serif';
    for (i = 0; i < list.length; i++) {
      var e = list[i];
      var t2 = game.time;
      if (e.paralyzeT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (var k = 0; k < 4; k++) {
          var ang = t2 * 9 + k / 4 * S.TAU;
          var rr2 = e.r + 6 + Math.sin(t2 * 13 + k) * 4;
          ctx.fillStyle = 'rgba(170,220,255,' + (0.4 + Math.sin(t2 * 17 + k) * 0.25) + ')';
          ctx.beginPath();
          ctx.arc(e.x + Math.cos(ang) * rr2, e.y - e.r * 0.4 + Math.sin(ang) * rr2 * 0.6, 1.6, 0, S.TAU);
          ctx.fill();
        }
        ctx.restore();
      }
      if (overlaySplit || !e.charge) continue;
      var positive = e.charge > 0;
      ctx.save();
      ctx.font = '700 15px ' + font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var ty = e.y - e.r - 26;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = positive ? 'rgba(255,120,90,0.16)' : 'rgba(110,175,255,0.16)';
      ctx.beginPath();
      ctx.arc(e.x, ty, 11, 0, S.TAU);
      ctx.fill();
      ctx.fillStyle = positive ? 'rgba(255,150,120,0.95)' : 'rgba(150,200,255,0.95)';
      ctx.fillText(positive ? '+' : '−', e.x, ty + 1);
      ctx.restore();
    }
  },

  /* 雷公电母：玩家 / 剑 / 云剑上的电荷标记 */
  drawBossChargeMarks: function (ctx, game, opts) {
    var overlaySplit = !!(opts && opts.overlaySplit);
    var p = game.player;
    if (!p) return;
    var t = game.time;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (!overlaySplit && p.charge) {
      var col = p.charge.polarity > 0 ? 'rgba(255,170,110,0.95)' : 'rgba(150,215,255,0.95)';
      var ty = p.y - p.r - 34 + Math.sin(t * 3) * 2;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = p.charge.polarity > 0 ? 'rgba(255,150,90,0.18)' : 'rgba(120,190,255,0.18)';
      ctx.beginPath();
      ctx.arc(p.x, ty, 10, 0, S.TAU);
      ctx.fill();
      ctx.font = '700 14px ' + S.UI_FONT;
      ctx.fillStyle = col;
      ctx.fillText(p.charge.polarity > 0 ? '+' : '−', p.x, ty + 1);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (p.cloudCharge) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(150,215,255,' + (0.35 + Math.sin(t * 8) * 0.2) + ')';
      ctx.lineWidth = 1.6;
      for (var i = 0; i < 3; i++) {
        var a = t * 3 + i * 2.1;
        ctx.beginPath();
        ctx.moveTo(p.x + Math.cos(a) * 20, p.y - 6 + Math.sin(a) * 16);
        ctx.lineTo(p.x + Math.cos(a + 1.2) * 30, p.y - 6 + Math.sin(a + 1.2) * 24);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (!overlaySplit && p.swordOut && p.swordCharge) {
      var sx = p.swordX, sy = p.swordY - 30;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = p.swordCharge.polarity > 0 ? 'rgba(255,150,90,0.2)' : 'rgba(120,190,255,0.2)';
      ctx.beginPath();
      ctx.arc(sx, sy, 10, 0, S.TAU);
      ctx.fill();
      ctx.font = '700 14px ' + S.UI_FONT;
      ctx.fillStyle = p.swordCharge.polarity > 0 ? 'rgba(255,170,110,0.95)' : 'rgba(150,215,255,0.95)';
      ctx.fillText(p.swordCharge.polarity > 0 ? '+' : '−', sx, sy + 1);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (p.stunT > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(190,235,255,' + (0.3 + Math.sin(t * 10) * 0.2) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 30 + Math.sin(t * 6) * 4, 0, S.TAU);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  },

  /* 雷公电母：双 Boss 绘制（登场 / 两只 Boss / 电荷弹 / 电场 / 死亡湮灭） */
  drawBossDuo: function (ctx, duo) {
    var t = duo.t;
    var i;
    /* 电场 */
    for (i = 0; i < duo.fields.length; i++) {
      var f = duo.fields[i];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var fg = ctx.createRadialGradient(f.x, f.y, 8, f.x, f.y, f.r);
      fg.addColorStop(0, 'rgba(110,180,255,0.20)');
      fg.addColorStop(0.65, 'rgba(80,140,240,0.10)');
      fg.addColorStop(1, 'rgba(60,110,230,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, S.TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,210,255,' + (0.42 + Math.sin(t * 6) * 0.16) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, S.TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120,180,255,0.25)';
      ctx.lineWidth = 1;
      for (var k = 0; k < 4; k++) {
        var a0 = t * 2.2 + k * Math.PI / 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (0.4 + k * 0.14), a0, a0 + 1.4);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(180,230,255,0.75)';
      ctx.fillRect(f.x - 8, f.y - 2, 16, 4);
      ctx.restore();
    }

    /* 电荷弹 */
    for (i = 0; i < duo.bolts.length; i++) {
      var b = duo.bolts[i];
      var pr = Math.min(1, b.t / b.dur);
      var bx = b.x + (b.tx - b.x) * pr;
      var by = b.y + (b.ty - b.y) * pr - Math.sin(pr * Math.PI) * 70;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var bg = ctx.createRadialGradient(bx, by, 2, bx, by, 22);
      bg.addColorStop(0, 'rgba(220,245,255,0.95)');
      bg.addColorStop(0.5, 'rgba(120,190,255,0.5)');
      bg.addColorStop(1, 'rgba(70,130,240,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, 22, 0, S.TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(240,250,255,0.95)';
      ctx.beginPath();
      ctx.arc(bx, by, 5, 0, S.TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,210,255,' + (0.25 + pr * 0.4) + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(b.tx, b.ty, 160 * pr, 0, S.TAU);
      ctx.stroke();
      ctx.restore();
    }

    /* 死亡电荷球 */
    for (i = 0; i < duo.orbs.length; i++) {
      var o = duo.orbs[i];
      var ox = o.x, oy = o.y;
      if (duo.state === 'annihilate') {
        var k2 = Math.min(1, duo.annihilateT / 1.2);
        ox = o.x + (duo.x - o.x) * k2;
        oy = o.y + (duo.y - o.y) * k2;
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var orbCol = o.polarity > 0 ? 'rgba(255,170,110,0.95)' : 'rgba(150,215,255,0.95)';
      var glowCol = o.polarity > 0 ? 'rgba(255,150,90,' : 'rgba(120,190,255,';
      var og = ctx.createRadialGradient(ox, oy - 20, 2, ox, oy - 20, 46);
      og.addColorStop(0, orbCol);
      og.addColorStop(0.45, glowCol + '0.35)');
      og.addColorStop(1, glowCol + '0)');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(ox, oy - 20, 46, 0, S.TAU);
      ctx.fill();
      ctx.font = '700 18px ' + S.UI_FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = orbCol;
      ctx.fillText(o.polarity > 0 ? '+' : '−', ox, oy - 20);
      ctx.restore();
    }

    /* 湮灭闪光 */
    if (duo.state === 'annihilate' && duo.annihilateT > 1.2) {
      var flash = Math.max(0, 1 - (duo.annihilateT - 1.2) / 1.3);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(220,245,255,' + (flash * 0.7) + ')';
      ctx.beginPath();
      ctx.arc(duo.x, duo.y - 26, 40 + flash * 90, 0, S.TAU);
      ctx.fill();
      ctx.restore();
    }

    /* 登场动画 */
    if (duo.state === 'intro') {
      var prog = 1 - duo.introT / 3;
      var cx = duo.x, cy = duo.y - 24;
      var orbR = 52;
      var sep = Math.max(0, Math.min(1, (prog - 0.5) / 0.3));
      var morph = Math.max(0, Math.min(1, (prog - 0.72) / 0.28));
      var ang = prog * 6.0;
      var p1x = cx + Math.cos(ang) * orbR * (1 - sep) - 110 * sep;
      var p1y = cy + Math.sin(ang) * orbR * 0.55 * (1 - sep);
      var p2x = cx + Math.cos(ang + Math.PI) * orbR * (1 - sep) + 110 * sep;
      var p2y = cy + Math.sin(ang + Math.PI) * orbR * 0.55 * (1 - sep);
      this.drawDuoOrb(ctx, p1x, p1y, 1, 0.55 + morph * 0.45);
      this.drawDuoOrb(ctx, p2x, p2y, -1, 0.55 + morph * 0.45);
      return;
    }

    /* 两个成员 */
    for (i = 0; i < duo.members.length; i++) {
      var m = duo.members[i];
      if (m.dead) continue;
      if (m.id === 'lei') this.drawDuoLei(ctx, m, t);
      else this.drawDuoDian(ctx, m, t);
    }
  },

  drawDuoOrb: function (ctx, x, y, polarity, alpha) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var col = polarity > 0 ? '255,170,110' : '150,215,255';
    var g = ctx.createRadialGradient(x, y, 2, x, y, 40);
    g.addColorStop(0, 'rgba(' + col + ',' + (0.9 * alpha) + ')');
    g.addColorStop(0.45, 'rgba(' + col + ',' + (0.4 * alpha) + ')');
    g.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 40, 0, S.TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(245,250,255,' + alpha + ')';
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, S.TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(' + col + ',' + (0.5 * alpha) + ')';
    ctx.lineWidth = 1.4;
    for (var i = 0; i < 3; i++) {
      var a = i * 2.1 + x * 0.01;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12);
      ctx.lineTo(x + Math.cos(a + 1.1) * 24, y + Math.sin(a + 1.1) * 24);
      ctx.stroke();
    }
    ctx.restore();
  },

  /* 雷公：蓝钢重甲 + 锤凿 */
  drawDuoLei: function (ctx, m, t) {
    var x = m.x, y = m.y;
    ctx.save();
    ctx.fillStyle = 'rgba(8,9,13,0.72)';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, m.r * 0.95, m.r * 0.4, 0, 0, S.TAU);
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    var au = ctx.createRadialGradient(x, y - 18, 4, x, y - 18, 60);
    au.addColorStop(0, 'rgba(160,215,255,0.28)');
    au.addColorStop(1, 'rgba(80,140,240,0)');
    ctx.fillStyle = au;
    ctx.beginPath();
    ctx.arc(x, y - 18, 60, 0, S.TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    /* 披风 */
    ctx.fillStyle = '#1d2a44';
    ctx.beginPath();
    ctx.moveTo(x - 16, y - 34);
    ctx.lineTo(x + 14, y - 34);
    ctx.lineTo(x + 20, y + 2);
    ctx.lineTo(x - 20, y + 2);
    ctx.closePath();
    ctx.fill();
    /* 躯干甲 */
    ctx.fillStyle = '#3c5a86';
    ctx.fillRect(x - 13, y - 30, 26, 30);
    ctx.fillStyle = '#6f96c8';
    ctx.fillRect(x - 13, y - 30, 6, 30);
    ctx.fillStyle = '#243a58';
    ctx.fillRect(x - 4, y - 26, 8, 22);
    /* 肩甲 */
    ctx.fillStyle = '#8fb6e2';
    ctx.beginPath();
    ctx.arc(x - 16, y - 26, 9, 0, S.TAU);
    ctx.arc(x + 16, y - 26, 9, 0, S.TAU);
    ctx.fill();
    /* 头盔 + 双角 */
    ctx.fillStyle = '#94bce6';
    ctx.beginPath();
    ctx.arc(x, y - 40, 10, 0, S.TAU);
    ctx.fill();
    ctx.fillStyle = '#1a2638';
    ctx.fillRect(x - 6, y - 42, 12, 4);
    ctx.strokeStyle = '#cfe6ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 48);
    ctx.lineTo(x - 16, y - 58);
    ctx.moveTo(x + 7, y - 48);
    ctx.lineTo(x + 16, y - 58);
    ctx.stroke();
    /* 锤 + 凿 */
    ctx.save();
    ctx.translate(x + 26, y - 22);
    ctx.rotate(-0.5 + Math.sin(t * 2) * 0.05);
    ctx.fillStyle = '#5a4428';
    ctx.fillRect(-3, -4, 30, 6);
    ctx.fillStyle = '#8fa8c4';
    ctx.fillRect(22, -14, 14, 26);
    ctx.fillStyle = '#cfe6ff';
    ctx.fillRect(24, -12, 4, 22);
    ctx.restore();
    ctx.fillStyle = '#c9d8ea';
    ctx.fillRect(x - 26, y - 30, 4, 18);
    ctx.fillStyle = '#8fa8c4';
    ctx.fillRect(x - 28, y - 32, 8, 4);

    /* 电弧 */
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(170,220,255,' + (0.5 + Math.sin(t * 11) * 0.25) + ')';
    ctx.lineWidth = 1.4;
    for (var i = 0; i < 2; i++) {
      var a = t * 5 + i * 3;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 22, y - 34 + Math.sin(a) * 10);
      ctx.lineTo(x + Math.cos(a + 0.9) * 34, y - 34 + Math.sin(a + 0.9) * 16);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    if (m.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + (m.flash * 0.35) + ')';
      ctx.beginPath();
      ctx.arc(x, y - 28, 34, 0, S.TAU);
      ctx.fill();
    }
    ctx.restore();
  },

  /* 电母：白青长袍 + 双镜 */
  drawDuoDian: function (ctx, m, t) {
    var x = m.x, y = m.y;
    ctx.save();
    ctx.fillStyle = 'rgba(8,9,13,0.72)';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, m.r * 0.9, m.r * 0.38, 0, 0, S.TAU);
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    var au = ctx.createRadialGradient(x, y - 18, 4, x, y - 18, 58);
    au.addColorStop(0, 'rgba(150,225,255,0.26)');
    au.addColorStop(1, 'rgba(70,150,240,0)');
    ctx.fillStyle = au;
    ctx.beginPath();
    ctx.arc(x, y - 18, 58, 0, S.TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    /* 长袍 */
    ctx.fillStyle = '#d8ecf8';
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 34);
    ctx.lineTo(x + 10, y - 34);
    ctx.lineTo(x + 18, y + 2);
    ctx.lineTo(x - 18, y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#9fc6e6';
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 34);
    ctx.lineTo(x + 4, y - 34);
    ctx.lineTo(x + 10, y + 2);
    ctx.lineTo(x - 10, y + 2);
    ctx.closePath();
    ctx.fill();
    /* 头 + 长发 */
    ctx.fillStyle = '#f0f8ff';
    ctx.beginPath();
    ctx.arc(x, y - 40, 9, 0, S.TAU);
    ctx.fill();
    ctx.fillStyle = '#7fb2d8';
    ctx.fillRect(x - 10, y - 46, 20, 5);
    ctx.fillStyle = '#5f93bc';
    ctx.fillRect(x - 12, y - 42, 4, 18);
    ctx.fillRect(x + 8, y - 42, 4, 18);
    /* 双镜 */
    var mr = 11;
    for (var i = 0; i < 2; i++) {
      var side = i ? 1 : -1;
      var mx = x + side * 30;
      var my = y - 34 + Math.sin(t * 2 + i) * 4;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var mg = ctx.createRadialGradient(mx, my, 1, mx, my, mr + 8);
      mg.addColorStop(0, 'rgba(220,245,255,0.9)');
      mg.addColorStop(0.6, 'rgba(140,205,255,0.4)');
      mg.addColorStop(1, 'rgba(90,160,240,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(mx, my, mr + 8, 0, S.TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(200,235,255,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, S.TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(240,250,255,0.9)';
      ctx.beginPath();
      ctx.arc(mx, my, 3, 0, S.TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(160,220,255,' + (0.45 + Math.sin(t * 9) * 0.2) + ')';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x + 20, y - 26);
    ctx.lineTo(x + 26, y - 34);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    if (m.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + (m.flash * 0.35) + ')';
      ctx.beginPath();
      ctx.arc(x, y - 28, 34, 0, S.TAU);
      ctx.fill();
    }
    ctx.restore();
  },

  /* 特殊房门内雕花铭牌 */
  drawDoorSigns: function (ctx, camX0, camY0, camX1, camY1) {
    var font = S.UI_FONT || 'serif';
    for (var i = 0; i < S.World.rooms.length; i++) {
      var room = S.World.rooms[i];
      for (var j = 0; j < S.World.DIRS.length; j++) {
        var d = S.World.DIRS[j];
        if (!room.doors[d.k]) continue;
        var nb = S.World.grid[S.World.key(room.gx + d.dx, room.gy + d.dy)];
        if (!nb || nb.type === 'normal' || nb.type === 'start') continue;

        var g = S.World.doorRect(room, d.k);
        var cx = g.x + g.w / 2 - d.dx * 78;
        var cy = g.y + g.h / 2 - d.dy * 78;
        if (cx < camX0 - 130 || cx > camX1 + 130 || cy < camY0 - 80 || cy > camY1 + 80) continue;

        var label, color, glow;
        if (nb.type === 'treasure') {
          label = '宝箱房';
          color = '#e6c778';
          glow = 'rgba(226,196,110,0.24)';
        } else if (nb.type === 'shop') {
          label = '商店';
          color = '#8ed1a6';
          glow = 'rgba(120,200,150,0.24)';
        } else {
          label = '王座厅 · BOSS';
          color = '#e8836c';
          glow = 'rgba(220,90,70,0.26)';
        }

        ctx.save();
        ctx.font = '600 15px ' + font;
        var tw = ctx.measureText(label).width;
        var bw = tw + 30;
        var bh = 30;
        var bx = cx - bw / 2;
        var by = cy - bh / 2;

        S.drawFiligreeFrame(ctx, bx, by, bw, bh, {
          bg: 'rgba(6,8,12,0.80)',
          border: color,
          corner: color,
          diamond: 2.5,
          r: 5
        });
        ctx.fillStyle = glow;
        ctx.fillRect(bx + 3, by + bh - 5, bw - 6, 3);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = color;
        ctx.fillText(label, cx, cy - 0.5);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.restore();
      }
    }
  },

  /* ==================================================================
   *  6. 角色 / 敌人 / Boss / 弹道 / 陷阱全量手工质感重绘
   * ================================================================== */
  drawShadow: function (ctx, x, y, r) {
    ctx.save();
    ctx.translate(x, y + r * 0.72);
    ctx.scale(1, 0.42);
    var g = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.15);
    g.addColorStop(0, 'rgba(0,0,0,0.58)');
    g.addColorStop(0.75, 'rgba(0,0,0,0.30)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.15, 0, S.TAU);
    ctx.fill();
    ctx.restore();
  },

  drawHpBar: function (ctx, x, y, w, h, ratio, color) {
    ctx.fillStyle = 'rgba(4,5,8,0.78)';
    ctx.fillRect(x - 1.5, y - 1.5, w + 3, h + 3);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, w * S.clamp(ratio, 0, 1)), h);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x, y, Math.max(0, w * S.clamp(ratio, 0, 1)), Math.max(1, h * 0.35));
    ctx.strokeStyle = 'rgba(215,196,158,0.34)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 1, y - 1, w + 2, h + 2);
  },

  /* 敌人/Boss 韧性条（琥珀金常规条 / 恢复微光 / 破韧硬直脉冲倒计时） */
  drawPoiseBar: function (ctx, x, y, w, h, ratio, opts) {
    opts = opts || {};
    var staggered = !!opts.staggered;
    var recovering = !!opts.recovering;
    var borderless = !!opts.borderless;
    var t = opts.time || 0;
    var pulse = 0.5 + 0.5 * Math.sin(t * 10);

    ctx.save();
    if (!borderless) {
      ctx.fillStyle = 'rgba(4,5,8,0.84)';
      ctx.fillRect(x - 1.5, y - 1.5, w + 3, h + 3);
    } else {
      ctx.fillStyle = 'rgba(10,8,6,0.78)';
      ctx.fillRect(x, y, w, h);
    }

    if (staggered) {
      var rem = S.clamp(opts.staggerRemain !== undefined ? opts.staggerRemain : 0, 0, 1);
      ctx.fillStyle = 'rgba(92,26,18,' + (0.38 + pulse * 0.28) + ')';
      ctx.fillRect(x, y, w, h);
      var sw = Math.max(0, w * rem);
      if (sw > 0.5) {
        var sg = ctx.createLinearGradient(x, y, x, y + h);
        sg.addColorStop(0, '#fff4cf');
        sg.addColorStop(0.55, '#f2ba48');
        sg.addColorStop(1, '#c4791e');
        ctx.fillStyle = sg;
        ctx.fillRect(x, y, sw, h);
      }
      if (!borderless) {
        ctx.strokeStyle = 'rgba(255,230,152,' + (0.62 + pulse * 0.34) + ')';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x - 1, y - 1, w + 2, h + 2);
      }
    } else {
      var r = S.clamp(ratio, 0, 1);
      var fw = Math.max(0, w * r);
      if (fw > 0.5) {
        var pg = ctx.createLinearGradient(x, y, x, y + h);
        pg.addColorStop(0, '#f7e194');
        pg.addColorStop(0.55, '#d49d38');
        pg.addColorStop(1, '#8c6118');
        ctx.fillStyle = pg;
        ctx.fillRect(x, y, fw, h);
        ctx.fillStyle = 'rgba(255,252,226,0.30)';
        ctx.fillRect(x, y, fw, Math.max(1, h * 0.36));
        if (recovering && r < 0.995) {
          var edgeW = Math.min(fw, Math.max(4, w * 0.08));
          ctx.fillStyle = 'rgba(255,248,214,' + (0.28 + pulse * 0.42) + ')';
          ctx.fillRect(x + fw - edgeW, y, edgeW, h);
        }
      }
      if (opts.ticks && opts.ticks > 1) {
        ctx.fillStyle = 'rgba(8,6,4,0.42)';
        for (var ti = 1; ti < opts.ticks; ti++) {
          var tx = x + (w * ti) / opts.ticks;
          ctx.fillRect(tx - 0.5, y, 1, h);
        }
      }
      if (!borderless) {
        ctx.strokeStyle = 'rgba(222,190,120,0.42)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x - 1, y - 1, w + 2, h + 2);
      }
    }
    ctx.restore();
  },

  drawPlayerPixel: function (ctx, p, game) {
    if (!S.Sprites || !S.Sprites.isReady || !S.Sprites.isReady()) return false;
    var cid = p.classId || (game && game.selectedClassId) || 'vagabond';
    if (cid !== 'vagabond') return false;
    if (game && game.run && game.run.equippedWeapon === 'ender_sword') return false;
    if (p.state === 'use_item' || p.state === 'riposte' || p.state === 'charge' || (p.stunT > 0)) return false;
    if (p.state === 'attack' && p.attackType === 'knife') return false;

    var pack = S.Sprites.get('vagabond');
    if (!pack || !pack.img) return false;

    var action = 'idle';
    var facing = S.Sprites.resolveFacing(p.face);
    var dir = facing.dir;
    var flipX = facing.flipX;
    var phaseOrTime = p.walkT;

    if (p.dead) {
      action = 'death';
      dir = 'down';
      flipX = false;
      phaseOrTime = { phase: 'progress', t: p.deathT, dur: 0.9 };
    } else if (p.state === 'hurt') {
      action = 'hit';
      phaseOrTime = { phase: 'progress', t: p.t, dur: Math.max(0.05, p.hurtDur || 0.25) };
    } else if (p.state === 'roll') {
      action = 'roll';
      phaseOrTime = { phase: 'progress', t: p.t, dur: 0.34 };
    } else if (p.state === 'guard') {
      action = 'block';
      phaseOrTime = p.t;
    } else if (p.state === 'attack' && p.attack) {
      var atk = p.attack;
      action = (p.attackType === 'heavy') ? 'attack_heavy' : 'attack_light';
      if (p.t < atk.windup) {
        phaseOrTime = { phase: 'windup', t: p.t, dur: atk.windup };
      } else if (p.t <= atk.windup + atk.active) {
        phaseOrTime = { phase: 'active', t: p.t - atk.windup, dur: atk.active };
      } else {
        phaseOrTime = { phase: 'recover', t: p.t - atk.windup - atk.active, dur: atk.recover };
      }
    } else {
      var moving = (p.vx * p.vx + p.vy * p.vy) > 900;
      action = moving ? 'run' : 'idle';
      phaseOrTime = p.walkT;
    }

    var res = S.Sprites.resolveFrame('vagabond', action, dir, phaseOrTime);
    if (!res || !res.frame) return false;

    this.drawShadow(ctx, p.x, p.y, p.r);

    /* 蓄力重击预警扇区 */
    if (!p.dead && p.state === 'attack' && p.attackType === 'heavy' && p.attack && p.t < p.attack.windup) {
      var pr = p.t / p.attack.windup;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.face);
      ctx.fillStyle = 'rgba(255,204,126,' + (0.07 + pr * 0.16) + ')';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, p.attack.range, -p.attack.arc / 2, p.attack.arc / 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,152,' + (0.2 + pr * 0.35) + ')';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    var f = res.frame;
    var pivot = (pack.slices && pack.slices.pivot)
      ? pack.slices.pivot
      : { x: Math.round(pack.frameWidth / 2), y: pack.frameHeight - 3 };
    var px = Math.round(p.x / 2) * 2;
    var py = Math.round(p.y / 2) * 2;
    var anchors = S.Sprites.resolveAnchor(pack, action, dir, res.frameInTag, flipX);
    var hand = anchors ? anchors.hand : { x: pivot.x + 4, y: pivot.y - 8, z: 'front' };
    var offhand = anchors ? anchors.offhand : { x: pivot.x - 4, y: pivot.y - 8, z: 'front' };

    var swordPack = (!p.dead && !p.swordOut && p.state !== 'roll') ? S.Sprites.get('vagabond_sword') : null;
    var shieldPack = (!p.dead && p.state !== 'roll') ? S.Sprites.get('vagabond_shield') : null;

    var weaponAngle = p.aim + Math.sin(p.walkT * 2.6) * 0.05;
    if (p.state === 'guard') {
      weaponAngle = p.face + 0.42;
    } else if (p.state === 'attack' && p.attack) {
      var total = Math.max(0.01, p.attack.windup + p.attack.active + p.attack.recover);
      var prog = S.clamp(p.t / total, 0, 1);
      var swingArc = p.attack.arc || 2.0;
      weaponAngle = p.face - swingArc * 0.55 + S.easeOut(S.clamp(prog * 1.35, 0, 1)) * swingArc * 1.1;
    }

    function drawAttachedWeapon(wPack, anchor, angle) {
      if (!wPack || !wPack.img || !wPack.frames || !wPack.frames.length) return;
      var wf = wPack.frames[0];
      var wp = (wPack.slices && wPack.slices.pivot)
        ? wPack.slices.pivot
        : { x: Math.round(wf.w / 2), y: Math.round(wf.h / 2) };
      var wx = px + (anchor.x - pivot.x) * 2;
      var wy = py + (anchor.y - pivot.y) * 2;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(angle);
      ctx.drawImage(wPack.img, wf.x, wf.y, wf.w, wf.h, -wp.x * 2, -wp.y * 2, wf.w * 2, wf.h * 2);
      ctx.restore();
    }

    /* 后景武器/盾牌 */
    if (shieldPack && offhand.z === 'behind') {
      drawAttachedWeapon(shieldPack, offhand, p.state === 'guard' ? 0 : -0.15);
    }
    if (swordPack && hand.z === 'behind') {
      drawAttachedWeapon(swordPack, hand, weaponAngle);
    }

    /* 身体精灵（支持水平镜像，与受击闪白） */
    ctx.save();
    if (p.state === 'roll' && p.invuln > 0) ctx.globalAlpha = 0.72;
    ctx.translate(px, py);
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(pack.img, f.x, f.y, f.w, f.h, -pivot.x * 2, -pivot.y * 2, f.w * 2, f.h * 2);
    if (p.flash > 0 && pack.flashCanvas) {
      ctx.globalAlpha = S.clamp(p.flash, 0, 1);
      ctx.drawImage(pack.flashCanvas, f.x, f.y, f.w, f.h, -pivot.x * 2, -pivot.y * 2, f.w * 2, f.h * 2);
    }
    ctx.restore();

    /* 前景武器/盾牌 */
    if (shieldPack && offhand.z !== 'behind') {
      drawAttachedWeapon(shieldPack, offhand, p.state === 'guard' ? 0 : -0.15);
    }
    if (swordPack && hand.z !== 'behind') {
      drawAttachedWeapon(swordPack, hand, weaponAngle);
    }

    /* 弹反金光弧 */
    if (p.state === 'guard' && p.parryT > 0) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.face);
      ctx.scale(1.26, 1.26);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,238,184,0.85)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(14, 0, 22, -0.82, 0.82);
      ctx.stroke();
      ctx.restore();
    }

    return true;
  },

  /* 玩家：按出身职业差异化渲染局内外观（流浪骑士 / 勇者 / 剑士 / 盗贼） */
  drawPlayer: function (ctx, p, game, opts) {
    if (opts && opts.pixel && this.drawPlayerPixel(ctx, p, game)) return;
    var sc = 1.26;
    var hasCloud = !!(game && game.run && game.run.hasItem('cloud_sword'));
    var hasEnder = !!(game && game.run && game.run.equippedWeapon === 'ender_sword');
    var cid = p.classId || (game && game.selectedClassId) || 'vagabond';
    if (cid !== 'vagabond' && cid !== 'hero' && cid !== 'warrior' && cid !== 'bandit') cid = 'vagabond';

    var themes = {
      vagabond: {
        cape0: '#101520', cape1: '#232c3e', capeRim: 'rgba(154,180,224,0.28)',
        armor0: '#55647f', armor1: '#364157', armor2: '#1f2636', armorRim: 'rgba(198,216,244,0.24)',
        pauldron: '#3a465e', pauldronRim: 'rgba(205,220,248,0.34)', strap: '#5a3d28',
        head: '#151b26', headHi: '#475570', headRim: 'rgba(180,204,240,0.38)',
        eye: [255, 186, 98],
        shield: '#2b3446', shieldRest: '#252e3f', shieldRim: 'rgba(182,208,248,0.72)', shieldRestRim: 'rgba(176,154,108,0.45)',
        deadOuter: '#1b202b', deadMid: '#333d52', deadHead: '#141821'
      },
      hero: {
        cape0: '#24130d', cape1: '#4a291b', capeRim: 'rgba(237,133,74,0.36)',
        armor0: '#8d6c51', armor1: '#5c4335', armor2: '#291a16', armorRim: 'rgba(238,168,108,0.30)',
        pauldron: '#664a38', pauldronRim: 'rgba(238,146,84,0.48)', strap: '#3f281b',
        head: '#38302d', headHi: '#8a7c73', headRim: 'rgba(237,133,74,0.44)',
        eye: [255, 174, 84],
        shield: '#3d281c', shieldRest: '#332016', shieldRim: 'rgba(236,162,92,0.76)', shieldRestRim: 'rgba(196,136,80,0.52)',
        deadOuter: '#2d1912', deadMid: '#5c4335', deadHead: '#241d1b'
      },
      warrior: {
        cape0: '#0b2030', cape1: '#194462', capeRim: 'rgba(116,210,238,0.38)',
        armor0: '#648ea8', armor1: '#3b5d76', armor2: '#182c3c', armorRim: 'rgba(148,224,248,0.30)',
        pauldron: '#295472', pauldronRim: 'rgba(130,218,244,0.48)', strap: '#8f7b58',
        head: '#14334b', headHi: '#2a6288', headRim: 'rgba(124,214,242,0.46)',
        eye: [176, 240, 255],
        shield: '#1d3e56', shieldRest: '#173247', shieldRim: 'rgba(136,222,248,0.78)', shieldRestRim: 'rgba(126,204,232,0.48)',
        deadOuter: '#122b3e', deadMid: '#375972', deadHead: '#0f2638'
      },
      bandit: {
        cape0: '#1c0a13', cape1: '#3c1828', capeRim: 'rgba(189,128,235,0.36)',
        armor0: '#4e475e', armor1: '#312c3e', armor2: '#181422', armorRim: 'rgba(198,150,238,0.28)',
        pauldron: '#3c2d48', pauldronRim: 'rgba(196,136,240,0.44)', strap: '#4a1f2c',
        head: '#241019', headHi: '#4e2032', headRim: 'rgba(194,132,238,0.44)',
        eye: [222, 160, 255],
        shield: '#2d2938', shieldRest: '#24202e', shieldRim: 'rgba(196,144,242,0.74)', shieldRestRim: 'rgba(146,126,176,0.50)',
        deadOuter: '#29111d', deadMid: '#363044', deadHead: '#1a0c13'
      }
    };
    var th = themes[cid];

    if (p.dead) {
      this.drawShadow(ctx, p.x, p.y, p.r);
      ctx.save();
      ctx.translate(p.x, p.y + 4);
      ctx.rotate(p.face + 1.3);
      ctx.scale(sc, sc);
      ctx.fillStyle = th.deadOuter;
      ctx.beginPath(); ctx.ellipse(0, 0, 22, 11, 0, 0, S.TAU); ctx.fill();
      ctx.fillStyle = th.deadMid;
      ctx.beginPath(); ctx.ellipse(2, 0, 13, 8, 0, 0, S.TAU); ctx.fill();
      ctx.fillStyle = th.deadHead;
      ctx.beginPath(); ctx.ellipse(-7, 0, 8, 8, 0, 0, S.TAU); ctx.fill();
      ctx.restore();
      return;
    }

    this.drawShadow(ctx, p.x, p.y, p.r);

    var moving = (p.vx * p.vx + p.vy * p.vy) > 900;
    var bob = moving ? Math.sin(p.walkT * 14) * 1.4 : Math.sin(p.walkT * 2.2) * 0.7;
    var sway = Math.sin(p.walkT * (moving ? 11 : 4.5)) * (moving ? 3.4 : 1.6);

    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.rotate(p.face);
    ctx.scale(sc, sc);
    if (p.state === 'roll') {
      ctx.rotate(Math.sin(p.t / 0.34 * Math.PI) * 0.95);
      ctx.globalAlpha = p.invuln > 0 ? 0.72 : 1;
    }

    /* 外层披风 / 斗篷 */
    var capeG = ctx.createLinearGradient(-27, 0, -2, 0);
    capeG.addColorStop(0, th.cape0);
    capeG.addColorStop(1, th.cape1);
    ctx.fillStyle = capeG;
    ctx.beginPath();
    if (cid === 'hero') {
      /* 勇者宽厚兽皮披肩 */
      ctx.moveTo(-2, -13.2);
      ctx.quadraticCurveTo(-17, -15.5 + sway * 0.5, -24, -9 + sway * 0.8);
      ctx.lineTo(-22, 0 + sway * 0.7);
      ctx.lineTo(-24, 9 + sway * 0.8);
      ctx.quadraticCurveTo(-17, 15.5 + sway * 0.5, -2, 13.2);
    } else if (cid === 'warrior') {
      /* 剑士飘逸轻披风与双尾围巾 */
      ctx.moveTo(-2, -10.2);
      ctx.quadraticCurveTo(-18, -12.5 + sway * 0.7, -27, -6.5 + sway * 1.1);
      ctx.lineTo(-21, 0 + sway * 0.7);
      ctx.lineTo(-27, 6.5 + sway * 1.1);
      ctx.quadraticCurveTo(-18, 12.5 + sway * 0.7, -2, 10.2);
    } else if (cid === 'bandit') {
      /* 盗贼尖角锯齿斗篷 */
      ctx.moveTo(-2, -10.8);
      ctx.lineTo(-16, -13 + sway * 0.5);
      ctx.lineTo(-27, -8 + sway);
      ctx.lineTo(-21, -3 + sway * 0.7);
      ctx.lineTo(-28, 1 + sway * 1.1);
      ctx.lineTo(-21, 5 + sway * 0.7);
      ctx.lineTo(-26, 9 + sway);
      ctx.lineTo(-15, 12.5 + sway * 0.5);
      ctx.lineTo(-2, 10.8);
    } else {
      ctx.moveTo(-2, -11.5);
      ctx.quadraticCurveTo(-18, -14 + sway * 0.6, -26, -7 + sway);
      ctx.lineTo(-22, -2 + sway * 0.8);
      ctx.lineTo(-27, 2 + sway);
      ctx.lineTo(-22, 7 + sway * 0.7);
      ctx.quadraticCurveTo(-17, 14 + sway * 0.5, -2, 11.5);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = th.capeRim;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    /* 剑士额外飘动青蓝围巾尾带 */
    if (cid === 'warrior') {
      ctx.strokeStyle = '#387ca6';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-1, -4);
      ctx.quadraticCurveTo(-13, -7 + sway * 0.9, -24, -4 + sway * 1.35);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }

    /* 胸甲与皮带 */
    var armorG = ctx.createLinearGradient(-8, -10, 10, 10);
    armorG.addColorStop(0, p.flash > 0 ? '#ffffff' : th.armor0);
    armorG.addColorStop(0.55, p.flash > 0 ? '#ffe8dc' : th.armor1);
    armorG.addColorStop(1, th.armor2);
    ctx.fillStyle = armorG;
    ctx.beginPath();
    ctx.ellipse(0, 0, cid === 'hero' ? 14.5 : (cid === 'bandit' ? 12.4 : 13.5), cid === 'hero' ? 11.6 : (cid === 'bandit' ? 9.6 : 10.5), 0, 0, S.TAU);
    ctx.fill();
    ctx.strokeStyle = th.armorRim;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    /* 斜挎皮带 / 束带 */
    ctx.strokeStyle = th.strap;
    ctx.lineWidth = cid === 'warrior' ? 1.8 : 2.2;
    ctx.beginPath();
    ctx.moveTo(-7, -7);
    ctx.lineTo(7, 7);
    ctx.stroke();
    if (cid === 'bandit') {
      ctx.beginPath();
      ctx.moveTo(-6, 6);
      ctx.lineTo(6, -6);
      ctx.stroke();
    }

    /* 肩部护甲 / 勇者毛皮披肩 */
    if (cid === 'hero') {
      ctx.fillStyle = p.flash > 0 ? '#fff' : '#6c4f3c';
      for (var hf = -2; hf <= 2; hf++) {
        ctx.beginPath();
        ctx.ellipse(-1 + Math.abs(hf) * 0.7, hf * 5.2, 5.2, 3.8, hf * 0.18, 0, S.TAU);
        ctx.fill();
      }
      for (var s0 = -1; s0 <= 1; s0 += 2) {
        ctx.strokeStyle = th.pauldronRim;
        ctx.lineWidth = 1.0;
        ctx.beginPath(); ctx.ellipse(1, s0 * 10.8, 5.8, 4.4, s0 * 0.2, 0, S.TAU); ctx.stroke();
      }
    } else {
      for (var s = -1; s <= 1; s += 2) {
        ctx.fillStyle = p.flash > 0 ? '#fff' : th.pauldron;
        ctx.beginPath();
        ctx.ellipse(1, s * (cid === 'bandit' ? 9.2 : 10.2), cid === 'bandit' ? 4.8 : 5.6, cid === 'bandit' ? 3.6 : 4.4, s * 0.2, 0, S.TAU);
        ctx.fill();
        ctx.strokeStyle = th.pauldronRim;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    }

    /* 头部：按职业区分头盔 / 战角 / 游牧兜帽 / 暗影兜帽 */
    if (cid === 'hero') {
      /* 勇者双角铁盔 */
      for (var hs = -1; hs <= 1; hs += 2) {
        ctx.fillStyle = '#c8ac89';
        ctx.beginPath();
        ctx.moveTo(4, hs * 6.5);
        ctx.quadraticCurveTo(0, hs * 13.5, -5.5, hs * 14.5);
        ctx.quadraticCurveTo(2.5, hs * 10.5, 6.5, hs * 5.2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = p.flash > 0 ? '#fff' : th.head;
      ctx.beginPath(); ctx.arc(5, 0, 8.4, 0, S.TAU); ctx.fill();
      ctx.fillStyle = th.headHi;
      ctx.beginPath(); ctx.arc(6.5, 0, 5.8, -1.2, 1.2); ctx.fill();
      ctx.strokeStyle = th.headRim;
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(5, 0, 8.4, -1.5, 1.5); ctx.stroke();
    } else if (cid === 'warrior') {
      /* 剑士青蓝围巾领 + 尖兜帽 */
      ctx.fillStyle = '#245476';
      ctx.beginPath(); ctx.ellipse(2.6, 0, 7.6, 8.6, 0, 0, S.TAU); ctx.fill();
      ctx.fillStyle = th.head;
      ctx.beginPath();
      ctx.moveTo(-4.5, 0);
      ctx.quadraticCurveTo(1.5, -8.8, 12.6, -4.4);
      ctx.quadraticCurveTo(14.2, 0, 12.6, 4.4);
      ctx.quadraticCurveTo(1.5, 8.8, -4.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = th.headRim;
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (cid === 'bandit') {
      /* 盗贼暗红紫尖锐兜帽与面罩边 */
      ctx.fillStyle = th.head;
      ctx.beginPath();
      ctx.moveTo(-5.2, 0);
      ctx.quadraticCurveTo(1.8, -8.4, 12.8, -4.2);
      ctx.quadraticCurveTo(14.0, 0, 12.8, 4.2);
      ctx.quadraticCurveTo(1.8, 8.4, -5.2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = th.headHi;
      ctx.beginPath(); ctx.arc(7.2, 0, 4.8, -1.0, 1.0); ctx.fill();
      ctx.strokeStyle = th.headRim;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(5.2, 0, 7.8, -1.35, 1.35); ctx.stroke();
    } else {
      /* 流浪骑士：兜帽 + 沙拉钢盔面甲边 */
      ctx.fillStyle = th.head;
      ctx.beginPath(); ctx.arc(5, 0, 8.2, 0, S.TAU); ctx.fill();
      ctx.fillStyle = th.headHi;
      ctx.beginPath(); ctx.arc(6.6, 0, 5.8, -1.1, 1.1); ctx.fill();
      ctx.strokeStyle = th.headRim;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(5, 0, 8.2, -1.5, 1.5); ctx.stroke();
    }

    /* 双瞳余火 / 职业眼芒 */
    var glow = 0.65 + Math.sin(p.walkT * 3.4) * 0.2;
    ctx.fillStyle = 'rgba(' + th.eye[0] + ',' + th.eye[1] + ',' + th.eye[2] + ',' + glow + ')';
    ctx.beginPath(); ctx.arc(10.0, -2.4, 1.35, 0, S.TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(10.0, 2.4, 1.35, 0, S.TAU); ctx.fill();

    /* 武器（各职业专属造型；拾取云剑后刃面转为青白流云光效） */
    var sa = 0.56;
    if (p.state === 'attack' && p.attack) {
      var total = p.attack.windup + p.attack.active + p.attack.recover;
      var prog = S.clamp(p.t / total, 0, 1);
      sa = -1.25 + S.easeOut(S.clamp(prog * 1.35, 0, 1)) * 2.5;
    } else if (p.state === 'riposte') {
      sa = -0.95 + S.easeOut(S.clamp(p.t / 0.3, 0, 1)) * 1.7;
    } else if (p.state === 'guard') {
      sa = 0.12;
    }
    /* 末影剑掷出后手里是空的；盗贼会亮出随身小刀 */
    if (!p.swordOut || cid === 'bandit') {
    ctx.save();
    ctx.translate(7.5, 6.5);
    ctx.rotate(sa);
    if (cid === 'hero') {
      /* 勇者战斧 */
      ctx.fillStyle = '#533926';
      ctx.fillRect(-5, -1.9, 44, 3.8);
      ctx.fillStyle = hasCloud ? '#82b6d8' : '#b88c4e';
      ctx.fillRect(21, -2.8, 3.2, 5.6);
      var axG = ctx.createLinearGradient(24, -12, 46, 8);
      if (hasCloud) {
        axG.addColorStop(0, '#8cc8ea');
        axG.addColorStop(0.5, '#ebfcff');
        axG.addColorStop(1, '#98d6ff');
      } else {
        axG.addColorStop(0, '#78808f');
        axG.addColorStop(0.55, '#dfe6f0');
        axG.addColorStop(1, '#9098a8');
      }
      ctx.fillStyle = axG;
      ctx.beginPath();
      ctx.moveTo(24, -2.2);
      ctx.quadraticCurveTo(36, -13.5, 45, -7.5);
      ctx.quadraticCurveTo(49, 0, 44, 9.2);
      ctx.quadraticCurveTo(34, 11.5, 24, 2.4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = hasCloud ? 'rgba(255,255,255,0.85)' : 'rgba(244,186,118,0.48)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    } else if (cid === 'warrior') {
      /* 剑士弯刀 */
      ctx.fillStyle = '#4a3a26';
      ctx.fillRect(-4, -1.5, 9, 3.0);
      ctx.fillStyle = hasCloud ? '#82b4d6' : '#c6ae72';
      ctx.fillRect(4.2, -4.6, 2.8, 9.2);
      var scG = ctx.createLinearGradient(7, 0, 48, -5);
      if (hasCloud) {
        scG.addColorStop(0, '#8cc8ea');
        scG.addColorStop(0.5, '#eefcff');
        scG.addColorStop(1, '#9ad8ff');
      } else {
        scG.addColorStop(0, '#629ab8');
        scG.addColorStop(0.55, '#eefbff');
        scG.addColorStop(1, '#8fd4ec');
      }
      ctx.fillStyle = scG;
      ctx.beginPath();
      ctx.moveTo(7, -2.0);
      ctx.quadraticCurveTo(28, -5.8, 48, -3.5);
      ctx.quadraticCurveTo(32, 3.6, 7, 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(9, -1.0);
      ctx.quadraticCurveTo(28, -4.2, 46, -3.1);
      ctx.stroke();
    } else if (cid === 'bandit') {
      /* 盗贼暗刃曲匕 */
      ctx.fillStyle = '#3c1e28';
      ctx.fillRect(-4, -1.5, 8.5, 3.0);
      ctx.fillStyle = hasCloud ? '#82b4d6' : '#7a5c88';
      ctx.fillRect(4.2, -4.2, 2.5, 8.4);
      var dgG = ctx.createLinearGradient(6, 0, 41, 0);
      if (hasCloud) {
        dgG.addColorStop(0, '#8cc8ea');
        dgG.addColorStop(0.5, '#ebfcff');
        dgG.addColorStop(1, '#9ad8ff');
      } else {
        dgG.addColorStop(0, '#786896');
        dgG.addColorStop(0.55, '#ece2ff');
        dgG.addColorStop(1, '#a992d0');
      }
      ctx.fillStyle = dgG;
      ctx.beginPath();
      ctx.moveTo(6.5, -2.4);
      ctx.quadraticCurveTo(23, -4.8, 41, -0.5);
      ctx.quadraticCurveTo(26, 4.4, 6.5, 2.0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = hasCloud ? 'rgba(255,255,255,0.85)' : 'rgba(220,174,255,0.62)';
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(8, -0.6); ctx.lineTo(36, -0.5); ctx.stroke();
    } else {
      /* 流浪骑士直剑 */
      ctx.fillStyle = '#4e3924';
      ctx.fillRect(-4, -1.7, 9, 3.4);
      ctx.fillStyle = hasCloud ? '#82a9c8' : '#b29456';
      ctx.fillRect(4.5, -5.2, 3, 10.4);
      ctx.beginPath(); ctx.arc(-4.5, 0, 2.2, 0, S.TAU); ctx.fill();

      var grd = ctx.createLinearGradient(8, 0, 49, 0);
      if (hasCloud) {
        grd.addColorStop(0, '#8cc8ea');
        grd.addColorStop(0.5, '#e8fbff');
        grd.addColorStop(1, '#9ad8ff');
      } else {
        grd.addColorStop(0, '#8d9cb5');
        grd.addColorStop(0.55, '#f2f6fc');
        grd.addColorStop(1, '#aebcd4');
      }
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(7.5, -2.3);
      ctx.lineTo(44, -1.2);
      ctx.lineTo(49, 0);
      ctx.lineTo(44, 1.2);
      ctx.lineTo(7.5, 2.3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = hasCloud ? 'rgba(255,255,255,0.85)' : 'rgba(60,72,94,0.45)';
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(41, 0); ctx.stroke();
    }
    ctx.restore();
    }

    if (hasEnder && !p.swordOut) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var eg = ctx.createRadialGradient(26, 0, 2, 26, 0, 22);
      eg.addColorStop(0, 'rgba(200,168,255,0.40)');
      eg.addColorStop(1, 'rgba(120,80,220,0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(26, 0, 22, 0, S.TAU);
      ctx.fill();
      ctx.restore();
    }

    /* 左手盾牌（按职业配色与形状区分；举盾时立于身前） */
    ctx.save();
    if (p.state === 'guard') {
      ctx.translate(15, -1);
      ctx.fillStyle = th.shield;
      if (cid === 'hero' || cid === 'bandit') {
        var sr = cid === 'hero' ? 12.5 : 10.5;
        ctx.beginPath();
        ctx.ellipse(2, 0, 4.4, sr, 0, 0, S.TAU);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(4, -13);
        ctx.quadraticCurveTo(9, 0, 4, 13);
        ctx.lineTo(-2, 10);
        ctx.lineTo(-2, -10);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = p.parryT > 0 ? 'rgba(255,234,172,0.95)' : th.shieldRim;
      ctx.lineWidth = p.parryT > 0 ? 2.4 : 1.6;
      ctx.stroke();
    } else {
      ctx.translate(2, -12.5);
      ctx.rotate(-0.3);
      ctx.fillStyle = th.shieldRest;
      if (cid === 'hero' || cid === 'bandit') {
        ctx.beginPath();
        ctx.ellipse(0, 0, cid === 'hero' ? 6.8 : 5.8, 3.0, 0, 0, S.TAU);
        ctx.fill();
        ctx.strokeStyle = th.shieldRestRim;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      } else {
        ctx.fillRect(-6, -2.5, 13, 4.5);
        ctx.strokeStyle = th.shieldRestRim;
        ctx.lineWidth = 0.9;
        ctx.strokeRect(-6, -2.5, 13, 4.5);
      }
    }
    ctx.restore();

    ctx.restore();
    ctx.globalAlpha = 1;

    /* 弹反金光弧 */
    if (p.state === 'guard' && p.parryT > 0) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.face);
      ctx.scale(sc, sc);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,238,184,0.85)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(14, 0, 22, -0.82, 0.82);
      ctx.stroke();
      ctx.restore();
    }

    /* 蓄力重击预警扇区 */
    if (p.state === 'attack' && p.attackType === 'heavy' && p.t < p.attack.windup) {
      var pr = p.t / p.attack.windup;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.face);
      ctx.fillStyle = 'rgba(255,204,126,' + (0.07 + pr * 0.16) + ')';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, p.attack.range, -p.attack.arc / 2, p.attack.arc / 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,152,' + (0.2 + pr * 0.35) + ')';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
  },

  drawEnemyPixel: function (ctx, e, opts) {
    if (!e || e.type !== 'hollow') return false;
    if (!S.Sprites || !S.Sprites.isReady || !S.Sprites.isReady()) return false;
    var pack = S.Sprites.get('hollow_soldier');
    if (!pack || !pack.img) return false;

    var action = 'idle';
    var facing = S.Sprites.resolveFacing(e.face);
    var dir = facing.dir;
    var flipX = facing.flipX;
    var phaseOrTime = e.walkT;

    if (e.dead) {
      action = 'death';
      dir = 'down';
      flipX = false;
      phaseOrTime = { phase: 'progress', t: e.deathT, dur: 0.9 };
    } else if (e.state === 'stagger') {
      action = 'stagger';
      phaseOrTime = e.t;
    } else if (e.state === 'windup') {
      action = 'attack';
      phaseOrTime = { phase: 'windup', t: e.t, dur: Math.max(0.05, e.windup || 0.46) };
    } else if (e.state === 'strike') {
      action = 'attack';
      phaseOrTime = { phase: 'active', t: e.t, dur: 0.18 };
    } else if (e.state === 'recover') {
      action = 'attack';
      var atkSpd = Math.max(0.4, (e.stats && e.stats.attackSpeed) || 1);
      var recDur = Math.max(0.06, ((e.stats && e.stats.rec) || 0.42) / atkSpd);
      phaseOrTime = { phase: 'recover', t: e.t, dur: recDur };
    } else if (e.hitAnimT > 0) {
      action = 'hit';
      phaseOrTime = { phase: 'progress', t: 0.22 - e.hitAnimT, dur: 0.22 };
    } else if (e.state === 'chase' && (e.vx * e.vx + e.vy * e.vy > 400)) {
      action = 'run';
      phaseOrTime = e.walkT;
    }

    var res = S.Sprites.resolveFrame('hollow_soldier', action, dir, phaseOrTime);
    if (!res || !res.frame) return false;

    this.drawShadow(ctx, e.x, e.y, e.r);

    if (e.dead) {
      var fade = Math.max(0, 1 - e.deathT / 1.5);
      if (fade <= 0) return true;
      ctx.save();
      ctx.globalAlpha = fade;
      var df = res.frame;
      var dp = (pack.slices && pack.slices.pivot)
        ? pack.slices.pivot
        : { x: Math.round(pack.frameWidth / 2), y: pack.frameHeight - 3 };
      var dx = Math.round(e.x / 2) * 2;
      var dy = Math.round(e.y / 2) * 2;
      ctx.drawImage(pack.img, df.x, df.y, df.w, df.h, dx - dp.x * 2, dy - dp.y * 2, df.w * 2, df.h * 2);
      ctx.restore();
      return true;
    }

    /* 前摇警示 */
    if (e.state === 'windup') {
      var prog = S.clamp(e.t / e.windup, 0, 1);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.face);
      ctx.fillStyle = 'rgba(255,62,46,' + (0.05 + prog * 0.15) + ')';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, e.range * 1.05, -e.arc / 2, e.arc / 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,112,82,' + (0.24 + prog * 0.48) + ')';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    var f = res.frame;
    var pivot = (pack.slices && pack.slices.pivot)
      ? pack.slices.pivot
      : { x: Math.round(pack.frameWidth / 2), y: pack.frameHeight - 3 };
    var ex = Math.round(e.x / 2) * 2;
    var ey = Math.round(e.y / 2) * 2;

    ctx.save();
    ctx.translate(ex, ey);
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(pack.img, f.x, f.y, f.w, f.h, -pivot.x * 2, -pivot.y * 2, f.w * 2, f.h * 2);
    if (e.flash > 0 && pack.flashCanvas) {
      ctx.globalAlpha = S.clamp(e.flash, 0, 1);
      ctx.drawImage(pack.flashCanvas, f.x, f.y, f.w, f.h, -pivot.x * 2, -pivot.y * 2, f.w * 2, f.h * 2);
    }
    ctx.restore();

    if (e.state === 'stagger') {
      ctx.strokeStyle = 'rgba(255,218,144,' + (0.45 + Math.sin(e.walkT * 8) * 0.35) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 9, 0, S.TAU);
      ctx.stroke();
    }

    if (!(opts && opts.overlaySplit)) {
      var inCurRoom = !!(S.Game && S.Game.currentRoom && e.room === S.Game.currentRoom);
      var showBars = !e.dead && (inCurRoom || e.aggroed || e.barT > 0 || e.hp < e.hpMax || e.poise < e.poiseMax || e.state === 'stagger');
      if (showBars) {
        var barW = 60;
        var bx0 = e.x - barW / 2;
        var hpY = e.y - e.r - 24;
        var poiseY = e.y - e.r - 15;
        var poiseRatio = e.poiseMax > 0 ? e.poise / e.poiseMax : 0;
        var staggerRem = e.state === 'stagger' ? S.clamp(1 - e.t / Math.max(0.01, e.staggerDur || 2), 0, 1) : 0;
        this.drawHpBar(ctx, bx0, hpY, barW, 6, e.hp / e.hpMax, '#b5392f');
        this.drawPoiseBar(ctx, bx0, poiseY, barW, 4, poiseRatio, {
          staggered: e.state === 'stagger',
          staggerRemain: staggerRem,
          recovering: e.state !== 'stagger' && e.poise < e.poiseMax && e.poiseT <= 0,
          time: e.walkT
        });
      }
    }

    return true;
  },

  /* 敌人：亡者士兵 / 骨弓手 / 重甲亡者 精细重绘 */
  drawEnemy: function (ctx, e, opts) {
    if (opts && opts.pixel && this.drawEnemyPixel(ctx, e, opts)) return;
    this.drawShadow(ctx, e.x, e.y, e.r);
    if (e.dead) {
      var fade = Math.max(0, 1 - e.deathT / 1.5);
      ctx.globalAlpha = fade;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.face + 1.4);
      ctx.fillStyle = e.type === 'hollow' ? '#36312a' : (e.type === 'archer' ? '#2a3328' : '#323846');
      ctx.beginPath();
      ctx.ellipse(0, 0, e.r * 1.15, e.r * 0.56, 0, 0, S.TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(-e.r * 0.4, 0, e.r * 0.42, e.r * 0.36, 0, 0, S.TAU);
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
      return;
    }

    /* 前摇警示 */
    if (e.state === 'windup') {
      var prog = S.clamp(e.t / e.windup, 0, 1);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.face);
      if (e.type === 'archer') {
        var sightLen = e.range || (e.stats && e.stats.attackDistance) || 430;
        ctx.strokeStyle = 'rgba(255,96,62,' + (0.16 + prog * 0.50) + ')';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(sightLen, 0);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = 'rgba(255,62,46,' + (0.05 + prog * 0.15) + ')';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, e.range * 1.05, -e.arc / 2, e.arc / 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,112,82,' + (0.24 + prog * 0.48) + ')';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.face);

    var fl = e.flash > 0;
    var r = e.r;
    var cloakColor = e.type === 'hollow' ? '#2c2621' : (e.type === 'archer' ? '#242f22' : '#262b38');
    var bodyColor = e.type === 'hollow' ? '#544a3f' : (e.type === 'archer' ? '#3d4c3b' : '#4a5266');

    /* 破损披风 */
    ctx.fillStyle = cloakColor;
    ctx.beginPath();
    ctx.moveTo(-2, -r * 0.74);
    ctx.quadraticCurveTo(-r * 1.9, -r * 0.85, -r * 1.55, -r * 0.15);
    ctx.lineTo(-r * 1.85, r * 0.15);
    ctx.quadraticCurveTo(-r * 1.9, r * 0.85, -2, r * 0.74);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();

    /* 骨弓手背后的箭袋 */
    if (e.type === 'archer') {
      ctx.fillStyle = '#5c4228';
      ctx.fillRect(-r * 0.95, -r * 0.45, r * 0.45, r * 0.9);
      ctx.fillStyle = '#d4c8b2';
      ctx.fillRect(-r * 1.05, -r * 0.35, 4, 3);
      ctx.fillRect(-r * 1.05, -r * 0.05, 4, 3);
      ctx.fillRect(-r * 1.05, r * 0.22, 4, 3);
    }

    /* 躯干与护甲 */
    ctx.fillStyle = fl ? '#ffffff' : bodyColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.92, r * 0.74, 0, 0, S.TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,190,175,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (e.type === 'elite') {
      /* 重甲亡者：叠层哥特肩甲 + 暗金胸徽 */
      for (var sd = -1; sd <= 1; sd += 2) {
        ctx.fillStyle = fl ? '#fff' : '#5e687e';
        ctx.beginPath(); ctx.ellipse(0, sd * r * 0.66, r * 0.42, r * 0.34, sd * 0.2, 0, S.TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(208,168,94,0.68)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(218,176,98,0.65)';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(2, 0, r * 0.64, -1.15, 1.15); ctx.stroke();
    } else if (e.type === 'hollow') {
      /* 亡者士兵：锈铁肩扣 */
      ctx.fillStyle = fl ? '#fff' : '#6e5846';
      ctx.beginPath(); ctx.arc(0, -r * 0.56, r * 0.25, 0, S.TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(0, r * 0.56, r * 0.25, 0, S.TAU); ctx.fill();
    }

    /* 头盔 / 兜帽 */
    if (e.type === 'elite') {
      ctx.fillStyle = fl ? '#fff' : '#262d3c';
      ctx.beginPath(); ctx.arc(r * 0.42, 0, r * 0.50, 0, S.TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(210,170,96,0.65)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      /* 头盔羽冠脊 */
      ctx.fillStyle = '#8b2e28';
      ctx.fillRect(-r * 0.1, -2.5, r * 0.72, 5);
    } else if (e.type === 'hollow') {
      ctx.fillStyle = fl ? '#fff' : '#857a68';
      ctx.beginPath(); ctx.arc(r * 0.42, 0, r * 0.46, 0, S.TAU); ctx.fill();
      ctx.fillStyle = '#47423a';
      ctx.beginPath(); ctx.arc(r * 0.36, 0, r * 0.44, Math.PI * 0.45, Math.PI * 1.55); ctx.fill();
    } else {
      ctx.fillStyle = fl ? '#fff' : '#1b241c';
      ctx.beginPath(); ctx.arc(r * 0.42, 0, r * 0.48, 0, S.TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(140,168,128,0.34)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(r * 0.42, 0, r * 0.48, -1.4, 1.4); ctx.stroke();
    }

    /* 猩红微瞳 */
    ctx.fillStyle = e.type === 'archer' ? 'rgba(255,168,78,0.85)' : 'rgba(255,112,56,0.95)';
    ctx.beginPath(); ctx.arc(r * 0.66, -r * 0.14, r * 0.085, 0, S.TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.66, r * 0.14, r * 0.085, 0, S.TAU); ctx.fill();

    /* 武器 */
    if (e.type === 'hollow') {
      ctx.save();
      ctx.translate(r * 0.68, r * 0.48);
      var hsw = e.state === 'windup' ? -0.95 : (e.state === 'strike' ? 1.25 : 0.46 + Math.sin(e.walkT * 3) * 0.06);
      ctx.rotate(hsw);
      ctx.scale(1.26, 1.26);
      ctx.fillStyle = '#4b3a2b';
      ctx.fillRect(-3, -1.5, 8, 3);
      ctx.fillStyle = '#6c5844';
      ctx.fillRect(4, -4, 2.5, 8);
      ctx.fillStyle = '#9b836b';
      ctx.beginPath();
      ctx.moveTo(6.5, -2.2);
      ctx.lineTo(27, -1.4);
      ctx.lineTo(31, 0);
      ctx.lineTo(27, 1.8);
      ctx.lineTo(6.5, 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (e.type === 'archer') {
      var pull = e.state === 'windup' ? S.clamp(e.t / e.windup, 0, 1) : 0;
      ctx.save();
      ctx.translate(r * 0.78, 0);
      ctx.strokeStyle = '#8b6d46';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.90, -1.28, 1.28);
      ctx.stroke();
      /* 拉满弓弦 + 火焰箭矢 */
      var bx = r * 0.90 * Math.cos(-1.28), by = r * 0.90 * Math.sin(-1.28);
      var ex = r * 0.90 * Math.cos(1.28), ey = r * 0.90 * Math.sin(1.28);
      var drawX = -pull * 11;
      ctx.strokeStyle = 'rgba(225,220,206,0.65)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(drawX, 0);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      if (pull > 0.08) {
        ctx.strokeStyle = '#c8aa7a';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(drawX, 0);
        ctx.lineTo(drawX + 24, 0);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,160,64,' + (0.5 + pull * 0.5) + ')';
        ctx.beginPath();
        ctx.arc(drawX + 25, 0, 2.5 + pull * 2, 0, S.TAU);
        ctx.fill();
      }
      ctx.restore();
    } else {
      /* 重甲亡者：雕纹巨斧戟 */
      ctx.save();
      ctx.translate(r * 0.86, r * 0.36);
      var esw = e.state === 'windup' ? -1.25 : (e.state === 'strike' ? 1.15 : 0.5);
      ctx.rotate(esw);
      ctx.scale(1.26, 1.26);
      ctx.fillStyle = '#4a3828';
      ctx.fillRect(-5, -2.2, 42, 4.4);
      ctx.fillStyle = '#c69f54';
      ctx.fillRect(19, -3, 4, 6);
      var axG = ctx.createLinearGradient(22, -14, 48, 10);
      axG.addColorStop(0, '#7c8596');
      axG.addColorStop(0.6, '#d0d8e6');
      axG.addColorStop(1, '#8d96a8');
      ctx.fillStyle = axG;
      ctx.beginPath();
      ctx.moveTo(22, -3);
      ctx.lineTo(41, -15);
      ctx.lineTo(50, -2);
      ctx.lineTo(41, 10);
      ctx.lineTo(22, 3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,235,190,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    /* 头顶血条、韧性条与处决金环 */
    if (!(opts && opts.overlaySplit)) {
      var inCurRoom = !!(S.Game && S.Game.currentRoom && e.room === S.Game.currentRoom);
      var showBars = !e.dead && (inCurRoom || e.aggroed || e.barT > 0 || e.hp < e.hpMax || e.poise < e.poiseMax || e.state === 'stagger');
      if (showBars) {
        var barW = e.type === 'elite' ? 72 : 60;
        var bx0 = e.x - barW / 2;
        var hpY = e.y - e.r - 24;
        var poiseY = e.y - e.r - 15;
        var poiseRatio = e.poiseMax > 0 ? e.poise / e.poiseMax : 0;
        var staggerRem = e.state === 'stagger' ? S.clamp(1 - e.t / Math.max(0.01, e.staggerDur || 2), 0, 1) : 0;
        this.drawHpBar(ctx, bx0, hpY, barW, 6, e.hp / e.hpMax, '#b5392f');
        this.drawPoiseBar(ctx, bx0, poiseY, barW, 4, poiseRatio, {
          staggered: e.state === 'stagger',
          staggerRemain: staggerRem,
          recovering: e.state !== 'stagger' && e.poise < e.poiseMax && e.poiseT <= 0,
          time: e.walkT
        });
      }
    }
    if (e.state === 'stagger') {
      ctx.strokeStyle = 'rgba(255,218,144,' + (0.45 + Math.sin(e.walkT * 8) * 0.35) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 9, 0, S.TAU);
      ctx.stroke();
    }
  },

  /* Boss：灰烬之王 · 余焰（薪王级多层重甲 + 熔火裂纹 + 锯齿王冠 + 螺旋巨剑） */
  drawBoss: function (ctx, b, opts) {
    var sc = 1.24;
    this.drawShadow(ctx, b.x, b.y, b.r);
    if (b.dead) {
      ctx.save();
      ctx.translate(b.x, b.y + 10);
      ctx.rotate(b.face + 1.2);
      ctx.scale(sc, sc);
      ctx.globalAlpha = Math.max(0, 1 - b.deathT / 3);
      ctx.fillStyle = '#241e28';
      ctx.beginPath();
      ctx.ellipse(0, 0, 46, 23, 0, 0, S.TAU);
      ctx.fill();
      ctx.restore();
      return;
    }

    /* 技能前摇法阵预警 */
    if (b.act) {
      var a = b.act;
      var ev = a.events[a.i];
      if (ev) {
        var remain = ev.at - a.t;
        if (remain <= 0.45) {
          var k = S.clamp(1 - remain / 0.45, 0, 1);
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.face);
          ctx.strokeStyle = 'rgba(255,96,52,' + (0.25 + k * 0.62) + ')';
          ctx.fillStyle = 'rgba(255,66,38,' + (0.05 + k * 0.16) + ')';
          ctx.lineWidth = 2.6;
          var bDist = (b.stats && b.stats.attackDistance) || 168;
          var bHalfArc = ((b.stats && b.stats.attackRange) || 2.6) * 0.5;
          var bSlamR = Math.round(250 * (bDist / 168));
          if (a.name === 'combo') {
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, bDist + 2, -bHalfArc, bHalfArc); ctx.closePath();
            ctx.fill(); ctx.stroke();
          } else if (a.name === 'dash') {
            ctx.fillRect(20, -64, 520, 128);
            ctx.strokeRect(20, -64, 520, 128);
          } else if (a.name === 'slam') {
            ctx.beginPath(); ctx.arc(0, 0, bSlamR, 0, S.TAU); ctx.fill(); ctx.stroke();
            ctx.beginPath(); ctx.arc(0, 0, bSlamR * k, 0, S.TAU); ctx.stroke();
          } else if (a.name === 'nova') {
            ctx.beginPath(); ctx.arc(0, 0, 96, 0, S.TAU); ctx.fill(); ctx.stroke();
          }
          ctx.restore();
        }
      }
    }

    var p2 = b.phase === 2;
    var fl = b.flash > 0;
    var sway = Math.sin(b.walkT * 4.5) * 4;

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.face);
    ctx.scale(sc, sc);

    /* 二阶段炽焰灵气 */
    if (p2) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 56);
      aura.addColorStop(0, 'rgba(255,134,46,0.28)');
      aura.addColorStop(1, 'rgba(255,64,16,0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(0, 0, 56, 0, S.TAU); ctx.fill();
      ctx.restore();
    }

    /* 双层焦裂王袍 */
    ctx.fillStyle = '#17131b';
    ctx.beginPath();
    ctx.moveTo(-6, -27);
    ctx.quadraticCurveTo(-48, -32 + sway, -64, -14 + sway);
    ctx.lineTo(-52, -4 + sway * 0.5);
    ctx.lineTo(-66, 4 + sway);
    ctx.lineTo(-52, 14 + sway * 0.6);
    ctx.quadraticCurveTo(-46, 32 + sway, -6, 27);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = p2 ? 'rgba(255,136,52,0.68)' : 'rgba(156,120,96,0.34)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    /* 黑铁王甲躯干 */
    var bg = ctx.createLinearGradient(-26, -22, 24, 22);
    bg.addColorStop(0, fl ? '#ffffff' : '#4a3d4d');
    bg.addColorStop(0.55, fl ? '#ffe4d6' : '#312836');
    bg.addColorStop(1, '#1a151f');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, 0, 31, 25, 0, 0, S.TAU);
    ctx.fill();
    ctx.strokeStyle = p2 ? 'rgba(255,156,70,0.6)' : 'rgba(182,152,110,0.34)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    /* 胸甲熔火裂纹 */
    ctx.strokeStyle = p2 ? 'rgba(255,158,64,0.95)' : 'rgba(255,124,52,0.52)';
    ctx.lineWidth = p2 ? 2.1 : 1.6;
    for (var i = 0; i < 6; i++) {
      var a0 = i / 6 * S.TAU + 0.35;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a0) * 7, Math.sin(a0) * 7);
      ctx.lineTo(Math.cos(a0 + 0.3) * 19, Math.sin(a0 + 0.3) * 19);
      ctx.lineTo(Math.cos(a0 + 0.1) * 28, Math.sin(a0 + 0.1) * 28);
      ctx.stroke();
    }

    /* 叠甲肩铠 */
    for (var s = -1; s <= 1; s += 2) {
      ctx.fillStyle = fl ? '#fff' : '#2f2837';
      ctx.beginPath(); ctx.ellipse(-2, s * 22, 13, 11, s * 0.2, 0, S.TAU); ctx.fill();
      ctx.strokeStyle = p2 ? 'rgba(255,168,78,0.82)' : 'rgba(188,150,96,0.52)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    /* 暗铁王盔 + 俯视环形锯齿铁冠（任意朝向均对称威严） */
    ctx.fillStyle = fl ? '#fff' : '#18141d';
    ctx.beginPath(); ctx.arc(11, 0, 12.5, 0, S.TAU); ctx.fill();
    ctx.strokeStyle = p2 ? 'rgba(255,180,92,0.72)' : 'rgba(176,148,104,0.48)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = p2 ? 'rgba(255,204,104,0.98)' : 'rgba(218,178,112,0.92)';
    for (var k2 = -2; k2 <= 2; k2++) {
      var ca = Math.PI + k2 * 0.46;
      var tipLen = k2 === 0 ? 19.5 : (Math.abs(k2) === 1 ? 17.5 : 15.5);
      var bx1 = 11 + Math.cos(ca - 0.16) * 9.5;
      var by1 = Math.sin(ca - 0.16) * 9.5;
      var bx2 = 11 + Math.cos(ca + 0.16) * 9.5;
      var by2 = Math.sin(ca + 0.16) * 9.5;
      var tx2 = 11 + Math.cos(ca) * tipLen;
      var ty2 = Math.sin(ca) * tipLen;
      ctx.beginPath();
      ctx.moveTo(bx1, by1);
      ctx.lineTo(tx2, ty2);
      ctx.lineTo(bx2, by2);
      ctx.closePath();
      ctx.fill();
    }

    /* 双目焚火 */
    ctx.fillStyle = p2 ? '#fff0b8' : 'rgba(255,154,64,1)';
    ctx.beginPath(); ctx.arc(18.5, -4, 2.0, 0, S.TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(18.5, 4, 2.0, 0, S.TAU); ctx.fill();

    /* 薪王螺旋巨刃 */
    var sw = 0.5;
    if (b.act) {
      if (b.act.name === 'combo') sw = 0.5 + Math.sin(b.act.t * 9) * 0.92;
      if (b.act.name === 'dash') sw = 0.92;
      if (b.act.name === 'slam') sw = -1.15 + Math.min(1, b.act.t / 0.95) * 1.7;
    }
    ctx.save();
    ctx.translate(16, 13);
    ctx.rotate(sw);
    ctx.fillStyle = '#3f2e24';
    ctx.fillRect(-7, -3.2, 24, 6.4);
    ctx.fillStyle = '#9c7846';
    ctx.fillRect(14, -12, 4.5, 24);

    var bl = ctx.createLinearGradient(18, 0, 82, 0);
    bl.addColorStop(0, '#626878');
    bl.addColorStop(0.55, p2 ? '#f6d4a8' : '#c6cddb');
    bl.addColorStop(1, p2 ? '#ff9e4a' : '#8d95a6');
    ctx.fillStyle = bl;
    ctx.beginPath();
    ctx.moveTo(18, -8.5);
    ctx.lineTo(71, -16);
    ctx.lineTo(83, 0);
    ctx.lineTo(71, 16);
    ctx.lineTo(18, 8.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = p2 ? 'rgba(255,152,60,0.95)' : 'rgba(255,140,60,0.36)';
    ctx.lineWidth = p2 ? 2.6 : 1.8;
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    if (b.state === 'stagger') {
      ctx.strokeStyle = 'rgba(255,222,148,' + (0.5 + Math.sin(b.walkT * 8) * 0.35) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 12, 0, S.TAU);
      ctx.stroke();
    }

    if (!(opts && opts.overlaySplit) && b.active && !b.dead && (b.barT > 0 || b.hp < b.hpMax || b.poise < b.poiseMax || b.state === 'stagger')) {
      var bPoiseRatio = b.poiseMax > 0 ? b.poise / b.poiseMax : 0;
      var bStaggerRem = b.state === 'stagger' ? S.clamp(1 - b.t / Math.max(0.01, b.staggerDur || 2.4), 0, 1) : 0;
      this.drawHpBar(ctx, b.x - 48, b.y - b.r - 28, 96, 6, b.hp / b.hpMax, '#b5392f');
      this.drawPoiseBar(ctx, b.x - 48, b.y - b.r - 19, 96, 4, bPoiseRatio, {
        staggered: b.state === 'stagger',
        staggerRemain: bStaggerRem,
        recovering: b.state !== 'stagger' && b.poise < b.poiseMax && b.poiseT <= 0,
        time: b.walkT
      });
    }
  },

  /* ==================================================================
   *  6B. 高清世界投影覆盖层（像素模式下在 1280×720 + DPR 空间绘制锐利中文与血条）
   * ================================================================== */
  drawWorldOverlay: function (ctx, game) {
    var viewW = S.Camera.viewW || S.W;
    var viewH = S.Camera.viewH || S.H;
    var ox = (S.Camera.renderOx !== undefined) ? S.Camera.renderOx : S.Camera.ox;
    var oy = (S.Camera.renderOy !== undefined) ? S.Camera.renderOy : S.Camera.oy;
    var vpScale = S.W / viewW;
    var font = S.UI_FONT || 'serif';
    var i;

    /* 1. 起始房间地板操作说明高清文字（与烘焙石板底板对齐） */
    var sr = S.World.startRoom;
    if (sr && sr.x1 >= ox - 60 && sr.x0 <= ox + viewW + 60 && sr.y1 >= oy - 60 && sr.y0 <= oy + viewH + 60) {
      var guideLines = [
        'WASD 移动 · 鼠标 瞄准',
        '左键 轻击 · 右键 重击',
        '空格 翻滚（无敌帧）',
        'Shift 格挡 · 起手弹反',
        'E 互动 / 处决',
        'C / Tab 属性面板',
        'Esc 暂停 · M 静音'
      ];
      var gLineH = 31;
      var gsc = S.Camera.worldToScreen(sr.cx, sr.cy - 150);
      ctx.save();
      ctx.translate(gsc.x, gsc.y);
      ctx.scale(vpScale, vpScale * 0.72);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 24px ' + font;
      for (i = 0; i < guideLines.length; i++) {
        var gy = (i - (guideLines.length - 1) / 2) * gLineH;
        ctx.fillStyle = 'rgba(0,0,0,0.62)';
        ctx.fillText(guideLines[i], 0, gy + 2.5);
        ctx.fillStyle = 'rgba(224,212,184,0.86)';
        ctx.fillText(guideLines[i], 0, gy);
      }
      ctx.strokeStyle = 'rgba(206,182,130,0.32)';
      ctx.lineWidth = 1.5;
      var gTop = -(guideLines.length / 2) * gLineH - 4;
      var gBottom = (guideLines.length / 2) * gLineH + 4;
      ctx.beginPath();
      ctx.moveTo(-170, gTop); ctx.lineTo(170, gTop);
      ctx.moveTo(-170, gBottom); ctx.lineTo(170, gBottom);
      ctx.stroke();
      ctx.restore();
    }

    /* 2. 特殊房门牌 */
    var camX0 = ox, camY0 = oy, camX1 = ox + viewW, camY1 = oy + viewH;
    for (i = 0; i < S.World.rooms.length; i++) {
      var room = S.World.rooms[i];
      for (var j = 0; j < S.World.DIRS.length; j++) {
        var d = S.World.DIRS[j];
        if (!room.doors[d.k]) continue;
        var nb = S.World.grid[S.World.key(room.gx + d.dx, room.gy + d.dy)];
        if (!nb || nb.type === 'normal' || nb.type === 'start') continue;
        var dg = S.World.doorRect(room, d.k);
        var dcx = dg.x + dg.w / 2 - d.dx * 78;
        var dcy = dg.y + dg.h / 2 - d.dy * 78;
        if (dcx < camX0 - 130 || dcx > camX1 + 130 || dcy < camY0 - 80 || dcy > camY1 + 80) continue;

        var dLabel, dColor, dGlow;
        if (nb.type === 'treasure') {
          dLabel = '宝箱房'; dColor = '#e6c778'; dGlow = 'rgba(226,196,110,0.24)';
        } else if (nb.type === 'shop') {
          dLabel = '商店'; dColor = '#8ed1a6'; dGlow = 'rgba(120,200,150,0.24)';
        } else {
          dLabel = '王座厅 · BOSS'; dColor = '#e8836c'; dGlow = 'rgba(220,90,70,0.26)';
        }
        var dsc = S.Camera.worldToScreen(dcx, dcy);
        ctx.save();
        ctx.font = '600 15px ' + font;
        var dtw = ctx.measureText(dLabel).width;
        var dbw = dtw + 30, dbh = 30;
        var dbx = dsc.x - dbw / 2, dby = dsc.y - dbh / 2;
        S.drawFiligreeFrame(ctx, dbx, dby, dbw, dbh, {
          bg: 'rgba(6,8,12,0.80)', border: dColor, corner: dColor, diamond: 2.5, r: 5
        });
        ctx.fillStyle = dGlow;
        ctx.fillRect(dbx + 3, dby + dbh - 5, dbw - 6, 3);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = dColor;
        ctx.fillText(dLabel, dsc.x, dsc.y - 0.5);
        ctx.restore();
      }
    }

    /* 3. 传送门铭牌 */
    if (game.portals && game.portals.length) {
      var nearPt = game.nearestPortal ? game.nearestPortal() : null;
      for (i = 0; i < game.portals.length; i++) {
        var pt = game.portals[i];
        var col = pt.color || ['#ffe8b8', '#e5a44c', 'rgba(220,130,40,0)'];
        var isNear = nearPt === pt;
        var psc = S.Camera.worldToScreen(pt.x, pt.y - 122);
        ctx.save();
        var title = pt.name;
        var sub = pt.isSecret ? '秘境 · 可选' : (pt.isFinale ? '终焉之战' : pt.tag);
        ctx.font = '600 16px ' + S.SERIF;
        var ptw = Math.max(ctx.measureText(title).width, 84);
        var pbw = ptw + 34, pbh = 44;
        var pbx = psc.x - pbw / 2, pby = psc.y;
        S.drawFiligreeFrame(ctx, pbx, pby, pbw, pbh, {
          bg: isNear ? 'rgba(12,14,20,0.88)' : 'rgba(6,8,12,0.78)',
          border: isNear ? col[0] : col[1],
          corner: col[0],
          diamond: isNear ? 3.5 : 2.5
        });
        ctx.textAlign = 'center';
        ctx.font = '600 11px ' + font;
        ctx.fillStyle = col[1];
        ctx.fillText(sub, psc.x, pby + 15);
        ctx.font = '600 16px ' + S.SERIF;
        ctx.fillStyle = col[0];
        ctx.fillText(title, psc.x, pby + 35);
        ctx.restore();
      }
    }

    /* 4. 初火祭坛铭牌 */
    if (game.endingAltar) {
      var ea = game.endingAltar;
      var easc = S.Camera.worldToScreen(ea.x, ea.y - 134);
      ctx.save();
      var ebw = 152, ebh = 44;
      S.drawFiligreeFrame(ctx, easc.x - ebw / 2, easc.y, ebw, ebh, {
        bg: 'rgba(12,6,6,0.85)', border: 'rgba(255,186,104,0.75)', corner: '#ffe4a8', diamond: 3.5
      });
      ctx.textAlign = 'center';
      ctx.font = '600 11px ' + font;
      ctx.fillStyle = '#e89652';
      ctx.fillText('传火 / 灭火', easc.x, easc.y + 15);
      ctx.font = '600 17px ' + S.SERIF;
      ctx.fillStyle = '#ffebd0';
      ctx.fillText('初 始 之 火', easc.x, easc.y + 35);
      ctx.restore();
    }

    /* 5. 赐福点铭牌 */
    var bp = S.World && S.World.blessingPoint;
    if (bp && bp.x >= ox - 160 && bp.x <= ox + viewW + 160 && bp.y >= oy - 200 && bp.y <= oy + viewH + 160) {
      var nearBp = !!(game && typeof game.nearestBlessingPoint === 'function' && game.nearestBlessingPoint() === bp);
      var bpsc = S.Camera.worldToScreen(bp.x, bp.y - 104);
      ctx.save();
      var bbw = 82, bbh = 26;
      S.drawFiligreeFrame(ctx, bpsc.x - bbw / 2, bpsc.y, bbw, bbh, {
        bg: nearBp ? 'rgba(18,14,10,0.86)' : 'rgba(8,8,12,0.74)',
        border: nearBp ? 'rgba(255,222,138,0.86)' : 'rgba(226,188,108,0.52)',
        corner: nearBp ? '#fff0be' : '#e6c278',
        diamond: nearBp ? 2.8 : 2.0,
        r: 5
      });
      ctx.textAlign = 'center';
      ctx.font = '600 14px ' + S.SERIF;
      ctx.fillStyle = nearBp ? '#fff2c8' : '#edd59c';
      ctx.fillText('赐 福', bpsc.x, bpsc.y + 18);
      ctx.restore();
    }

    /* 6. 敌人 / Boss 头顶血条与韧性条 */
    for (i = 0; i < game.enemies.length; i++) {
      var e = game.enemies[i];
      if (!e || e.dead) continue;
      var inCurRoom = !!(game.currentRoom && e.room === game.currentRoom);
      var showBars = inCurRoom || e.aggroed || e.barT > 0 || e.hp < e.hpMax || e.poise < e.poiseMax || e.state === 'stagger';
      if (showBars) {
        var barW = e.type === 'elite' ? 72 : 60;
        var esc = S.Camera.worldToScreen(e.x, e.y - e.r);
        var bx0 = esc.x - barW / 2;
        var hpY = esc.y - 24;
        var poiseY = esc.y - 15;
        var poiseRatio = e.poiseMax > 0 ? e.poise / e.poiseMax : 0;
        var staggerRem = e.state === 'stagger' ? S.clamp(1 - e.t / Math.max(0.01, e.staggerDur || 2), 0, 1) : 0;
        this.drawHpBar(ctx, bx0, hpY, barW, 6, e.hp / e.hpMax, '#b5392f');
        this.drawPoiseBar(ctx, bx0, poiseY, barW, 4, poiseRatio, {
          staggered: e.state === 'stagger',
          staggerRemain: staggerRem,
          recovering: e.state !== 'stagger' && e.poise < e.poiseMax && e.poiseT <= 0,
          time: e.walkT
        });
      }
      if (e.charge) {
        var csc = S.Camera.worldToScreen(e.x, e.y - e.r - 26);
        var posE = e.charge > 0;
        ctx.save();
        ctx.font = '700 15px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = posE ? 'rgba(255,150,120,0.95)' : 'rgba(150,200,255,0.95)';
        ctx.fillText(posE ? '+' : '−', csc.x, csc.y + 1);
        ctx.restore();
      }
    }

    var b = game.boss;
    if (b && !b.dead && !b.members) {
      if (b.active && (b.barT > 0 || b.hp < b.hpMax || b.poise < b.poiseMax || b.state === 'stagger')) {
        var bsc = S.Camera.worldToScreen(b.x, b.y - b.r);
        var bPoiseRatio = b.poiseMax > 0 ? b.poise / b.poiseMax : 0;
        var bStaggerRem = b.state === 'stagger' ? S.clamp(1 - b.t / Math.max(0.01, b.staggerDur || 2.4), 0, 1) : 0;
        this.drawHpBar(ctx, bsc.x - 48, bsc.y - 28, 96, 6, b.hp / b.hpMax, '#b5392f');
        this.drawPoiseBar(ctx, bsc.x - 48, bsc.y - 19, 96, 4, bPoiseRatio, {
          staggered: b.state === 'stagger',
          staggerRemain: bStaggerRem,
          recovering: b.state !== 'stagger' && b.poise < b.poiseMax && b.poiseT <= 0,
          time: b.walkT
        });
      }
      if (b.charge) {
        var bcsc = S.Camera.worldToScreen(b.x, b.y - b.r - 26);
        ctx.save();
        ctx.font = '700 15px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = b.charge > 0 ? 'rgba(255,150,120,0.95)' : 'rgba(150,200,255,0.95)';
        ctx.fillText(b.charge > 0 ? '+' : '−', bcsc.x, bcsc.y + 1);
        ctx.restore();
      }
    }

    /* 7. 玩家 / 剑 电荷符号 */
    var p = game.player;
    if (p) {
      if (p.charge) {
        var pcsc = S.Camera.worldToScreen(p.x, p.y - p.r - 34 + Math.sin(game.time * 3) * 2);
        ctx.save();
        ctx.font = '700 14px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = p.charge.polarity > 0 ? 'rgba(255,170,110,0.95)' : 'rgba(150,215,255,0.95)';
        ctx.fillText(p.charge.polarity > 0 ? '+' : '−', pcsc.x, pcsc.y + 1);
        ctx.restore();
      }
      if (p.swordOut && p.swordCharge) {
        var scsc = S.Camera.worldToScreen(p.swordX, p.swordY - 30);
        ctx.save();
        ctx.font = '700 14px ' + font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = p.swordCharge.polarity > 0 ? 'rgba(255,170,110,0.95)' : 'rgba(150,215,255,0.95)';
        ctx.fillText(p.swordCharge.polarity > 0 ? '+' : '−', scsc.x, scsc.y + 1);
        ctx.restore();
      }
    }

    /* 8. 高清飘字 */
    if (game.floaters && game.floaters.length) {
      ctx.save();
      ctx.font = '600 15px ' + font;
      ctx.textAlign = 'center';
      for (i = 0; i < game.floaters.length; i++) {
        var f = game.floaters[i];
        var fa = Math.min(1, f.t / 0.15) * Math.min(1, (1.1 - f.t) / 0.4);
        if (fa <= 0) continue;
        var fsc = S.Camera.worldToScreen(f.x, f.y);
        ctx.globalAlpha = fa;
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillText(f.text, fsc.x + 1, fsc.y + 1);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, fsc.x, fsc.y);
      }
      ctx.restore();
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  },

  drawProjectile: function (ctx, pr) {
    ctx.save();
    if (pr.kind === 'arrow') {
      /* 骨弓手火焰羽箭 */
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.angle);
      ctx.globalCompositeOperation = 'lighter';
      var ag = ctx.createRadialGradient(8, 0, 1, 8, 0, 18);
      ag.addColorStop(0, 'rgba(255,238,186,0.95)');
      ag.addColorStop(0.45, 'rgba(255,134,48,0.68)');
      ag.addColorStop(1, 'rgba(255,70,18,0)');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.arc(8, 0, 18, 0, S.TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#c8aa7c';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(10, 0); ctx.stroke();
      ctx.fillStyle = '#fff0c8';
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(7, -3.5); ctx.lineTo(7, 3.5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(220,210,196,0.7)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-12, 0); ctx.lineTo(-16, -4);
      ctx.moveTo(-12, 0); ctx.lineTo(-16, 4);
      ctx.stroke();
    } else {
      /* Boss 炽焰火球 */
      ctx.globalCompositeOperation = 'lighter';
      var r = pr.r;
      var g = ctx.createRadialGradient(pr.x, pr.y, 0, pr.x, pr.y, r * 2.8);
      g.addColorStop(0, 'rgba(255,242,196,0.98)');
      g.addColorStop(0.35, 'rgba(255,136,52,0.80)');
      g.addColorStop(1, 'rgba(255,64,16,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, r * 2.8, 0, S.TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(255,248,228,0.96)';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, r * 0.48, 0, S.TAU);
      ctx.fill();
    }
    ctx.restore();
  },

  drawHazard: function (ctx, hz) {
    ctx.save();
    if (!hz.exploded) {
      var k = S.clamp(hz.t / hz.delay, 0, 1);
      ctx.strokeStyle = 'rgba(255,126,62,' + (0.30 + k * 0.60) + ')';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(hz.x, hz.y, hz.r, 0, S.TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(255,78,36,' + (0.06 + k * 0.18) + ')';
      ctx.beginPath(); ctx.arc(hz.x, hz.y, hz.r * k, 0, S.TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,176,92,0.58)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(hz.x, hz.y, hz.r * (1 - k * 0.45), 0, S.TAU); ctx.stroke();
    } else {
      var a = Math.max(0, 1 - hz.after / 0.45);
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(hz.x, hz.y, 4, hz.x, hz.y, hz.r * 1.4);
      g.addColorStop(0, 'rgba(255,232,172,' + (a * 0.72) + ')');
      g.addColorStop(0.5, 'rgba(255,112,42,' + (a * 0.42) + ')');
      g.addColorStop(1, 'rgba(255,50,12,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(hz.x, hz.y, hz.r * 1.4, 0, S.TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,190,110,' + (a * 0.85) + ')';
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(hz.x, hz.y, hz.r * (0.6 + hz.after * 2), 0, S.TAU); ctx.stroke();
    }
    ctx.restore();
  },

  /* ==================================================================
   *  7. 出身职业半身立绘（暗黑魂系雕花框内的剪影与轮廓）
   * ================================================================== */
  drawClassPortrait: function (ctx, classId, x, y, w, h, selected, time) {
    var palettes = {
      vagabond: {
        bg0: '#172233', bg1: '#070a10', rim: '#90bce8', aura: 'rgba(120,170,235,0.28)',
        cloak: '#21314a', armor: '#52627a', armorHi: '#9db1cf', accent: '#dfc07c'
      },
      hero: {
        bg0: '#2a1511', bg1: '#090505', rim: '#ed854a', aura: 'rgba(240,118,48,0.32)',
        cloak: '#4a291b', armor: '#6b5346', armorHi: '#c89b72', accent: '#f5aa5c'
      },
      warrior: {
        bg0: '#0f212e', bg1: '#050b11', rim: '#74d2ee', aura: 'rgba(98,208,242,0.28)',
        cloak: '#193d59', armor: '#4c6d84', armorHi: '#a7dcf0', accent: '#b8ecff'
      },
      bandit: {
        bg0: '#1e1226', bg1: '#07050a', rim: '#bd80eb', aura: 'rgba(176,102,232,0.28)',
        cloak: '#341724', armor: '#3b3747', armorHi: '#a68bc2', accent: '#dc9eff'
      }
    };
    var id = palettes[classId] ? classId : 'vagabond';
    var pal = palettes[id];
    var t = time || 0;
    var pulse = selected ? (0.85 + Math.sin(t * 3.6) * 0.15) : 0.45;
    var cx = x + w * 0.5;
    var cy = y + h * 0.5;
    var sc = Math.min(w, h) / 140;

    ctx.save();
    /* 雕花外框底座 */
    S.drawFiligreeFrame(ctx, x, y, w, h, {
      bg: pal.bg1,
      border: selected ? pal.rim : 'rgba(182,162,126,0.36)',
      inner: selected ? 'rgba(255,240,210,0.18)' : 'rgba(255,255,255,0.06)',
      corner: selected ? pal.accent : 'rgba(196,174,132,0.52)',
      diamond: selected ? 3.5 : 2.2,
      r: 6
    });

    /* 内部裁剪区 */
    ctx.beginPath();
    S.roundRect(ctx, x + 3, y + 3, w - 6, h - 6, 4);
    ctx.clip();

    /* 暗调径向背景与哥特尖拱剪影 */
    var bgGrad = ctx.createRadialGradient(cx, cy - h * 0.08, 6, cx, cy + h * 0.1, Math.max(w, h) * 0.72);
    bgGrad.addColorStop(0, pal.bg0);
    bgGrad.addColorStop(0.68, pal.bg1);
    bgGrad.addColorStop(1, '#040508');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.34, y + h);
    ctx.lineTo(cx - w * 0.34, y + h * 0.34);
    ctx.quadraticCurveTo(cx, y + h * 0.04, cx + w * 0.34, y + h * 0.34);
    ctx.lineTo(cx + w * 0.34, y + h);
    ctx.stroke();

    /* 背后环状灵魂/余火光晕 */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var halo = ctx.createRadialGradient(cx, cy - 8 * sc, 4 * sc, cx, cy - 8 * sc, 64 * sc);
    halo.addColorStop(0, pal.aura);
    halo.addColorStop(0.65, 'rgba(0,0,0,0)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = pulse;
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy - 8 * sc, 64 * sc, 0, S.TAU);
    ctx.fill();
    ctx.restore();

    /* 角色半身像（统一局部坐标：中心 (0, 0)，底边约 +70） */
    ctx.save();
    ctx.translate(cx, cy + 4 * sc);
    ctx.scale(sc, sc);

    if (id === 'vagabond') {
      /* 流浪骑士：钢蓝披风 + 直立长剑 + 凹槽肩甲 + 巴洛克风帽盔与面甲高光 */
      ctx.fillStyle = pal.cloak;
      ctx.beginPath();
      ctx.moveTo(-54, 68);
      ctx.quadraticCurveTo(-48, 8, -28, -4);
      ctx.lineTo(28, -4);
      ctx.quadraticCurveTo(50, 12, 54, 68);
      ctx.closePath();
      ctx.fill();

      /* 右侧竖立长剑 */
      ctx.save();
      ctx.translate(38, 10);
      ctx.rotate(0.08);
      var vgB = ctx.createLinearGradient(-4, -56, 4, 24);
      vgB.addColorStop(0, '#eef5ff');
      vgB.addColorStop(0.6, '#9cb0cc');
      vgB.addColorStop(1, '#586882');
      ctx.fillStyle = vgB;
      ctx.beginPath();
      ctx.moveTo(0, -58);
      ctx.lineTo(4.2, -46);
      ctx.lineTo(3.2, 24);
      ctx.lineTo(-3.2, 24);
      ctx.lineTo(-4.2, -46);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c5a158';
      ctx.fillRect(-13, 22, 26, 4);
      ctx.fillStyle = '#4f3825';
      ctx.fillRect(-2.4, 26, 4.8, 14);
      ctx.restore();

      /* 胸甲与斜带 */
      var vgA = ctx.createLinearGradient(-34, 0, 34, 64);
      vgA.addColorStop(0, pal.armorHi);
      vgA.addColorStop(0.5, pal.armor);
      vgA.addColorStop(1, '#232c3d');
      ctx.fillStyle = vgA;
      ctx.beginPath();
      ctx.moveTo(-36, 68);
      ctx.lineTo(-30, 8);
      ctx.quadraticCurveTo(0, -4, 30, 8);
      ctx.lineTo(36, 68);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#60422b';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-24, 10);
      ctx.lineTo(22, 58);
      ctx.stroke();

      /* 叠层护肩 */
      for (var vs = -1; vs <= 1; vs += 2) {
        ctx.fillStyle = pal.armor;
        ctx.beginPath();
        ctx.ellipse(vs * 30, 14, 15, 11, vs * 0.35, 0, S.TAU);
        ctx.fill();
        ctx.strokeStyle = pal.rim;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      /* 沙拉头盔（Sallet Helm）与面甲幽光 */
      ctx.fillStyle = '#141923';
      ctx.beginPath();
      ctx.ellipse(0, -18, 18, 22, 0, 0, S.TAU);
      ctx.fill();
      var vgH = ctx.createLinearGradient(-16, -42, 18, -6);
      vgH.addColorStop(0, pal.armorHi);
      vgH.addColorStop(0.55, pal.armor);
      vgH.addColorStop(1, '#242d3d');
      ctx.fillStyle = vgH;
      ctx.beginPath();
      ctx.moveTo(-21, -8);
      ctx.quadraticCurveTo(-20, -44, 0, -45);
      ctx.quadraticCurveTo(20, -44, 21, -8);
      ctx.lineTo(13, -15);
      ctx.lineTo(-13, -15);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = 1.3;
      ctx.stroke();

      /* 护喉与眼缝微光 */
      ctx.fillStyle = '#334056';
      ctx.beginPath();
      ctx.moveTo(-14, -10);
      ctx.lineTo(14, -10);
      ctx.lineTo(11, 4);
      ctx.lineTo(-11, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.accent;
      ctx.fillRect(-9, -15, 7, 2);
      ctx.fillRect(2, -15, 7, 2);
    } else if (id === 'hero') {
      /* 勇者：毛皮披肩 + 斜扛巨斧 + 有角战盔 + 赤金轮廓 */
      ctx.save();
      ctx.translate(-30, -4);
      ctx.rotate(-0.55);
      ctx.fillStyle = '#4a3525';
      ctx.fillRect(-3.5, -50, 7, 108);
      var axG = ctx.createLinearGradient(-28, -58, 18, -14);
      axG.addColorStop(0, '#c2c8d2');
      axG.addColorStop(0.55, '#686f7d');
      axG.addColorStop(1, '#31353e');
      ctx.fillStyle = axG;
      ctx.beginPath();
      ctx.moveTo(-2, -48);
      ctx.quadraticCurveTo(-32, -56, -34, -22);
      ctx.quadraticCurveTo(-20, -14, -2, -24);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();

      /* 宽阔兽皮披肩与战甲 */
      ctx.fillStyle = '#3c251c';
      ctx.beginPath();
      ctx.moveTo(-58, 68);
      ctx.quadraticCurveTo(-50, 6, -34, -2);
      ctx.lineTo(34, -2);
      ctx.quadraticCurveTo(50, 6, 58, 68);
      ctx.closePath();
      ctx.fill();

      /* 毛皮领缘 */
      ctx.fillStyle = '#5c4333';
      for (var hf = -3; hf <= 3; hf++) {
        ctx.beginPath();
        ctx.ellipse(hf * 11, 6 + Math.abs(hf) * 1.5, 11, 8, hf * 0.12, 0, S.TAU);
        ctx.fill();
      }
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-40, 8);
      ctx.quadraticCurveTo(0, 18, 40, 8);
      ctx.stroke();

      /* 宽肩铁箍胸甲 */
      var hgA = ctx.createLinearGradient(-32, 12, 32, 66);
      hgA.addColorStop(0, pal.armorHi);
      hgA.addColorStop(0.5, pal.armor);
      hgA.addColorStop(1, '#291a16');
      ctx.fillStyle = hgA;
      ctx.beginPath();
      ctx.moveTo(-34, 68);
      ctx.lineTo(-28, 12);
      ctx.lineTo(28, 12);
      ctx.lineTo(34, 68);
      ctx.closePath();
      ctx.fill();

      /* 铁角战盔 */
      for (var hs = -1; hs <= 1; hs += 2) {
        ctx.fillStyle = '#b99c7c';
        ctx.beginPath();
        ctx.moveTo(hs * 13, -30);
        ctx.quadraticCurveTo(hs * 28, -44, hs * 26, -58);
        ctx.quadraticCurveTo(hs * 20, -42, hs * 10, -37);
        ctx.closePath();
        ctx.fill();
      }
      var hgH = ctx.createLinearGradient(-16, -44, 16, -6);
      hgH.addColorStop(0, '#96887e');
      hgH.addColorStop(0.6, '#504744');
      hgH.addColorStop(1, '#241e1d');
      ctx.fillStyle = hgH;
      ctx.beginPath();
      ctx.arc(0, -22, 19, Math.PI, S.TAU);
      ctx.lineTo(19, -4);
      ctx.lineTo(-19, -4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#120b0a';
      ctx.fillRect(-12, -20, 24, 5);
      ctx.fillStyle = pal.accent;
      ctx.beginPath(); ctx.arc(-6, -17.5, 1.8, 0, S.TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(6, -17.5, 1.8, 0, S.TAU); ctx.fill();
    } else if (id === 'warrior') {
      /* 剑士：双弯刀交叉/护卫 + 苍蓝游牧兜帽与围巾 */
      for (var ws = -1; ws <= 1; ws += 2) {
        ctx.save();
        ctx.translate(ws * 31, 14);
        ctx.rotate(ws * 0.32);
        var wgB = ctx.createLinearGradient(0, -56, 0, 22);
        wgB.addColorStop(0, '#ecfbff');
        wgB.addColorStop(0.55, '#86cbe4');
        wgB.addColorStop(1, '#3d6680');
        ctx.fillStyle = wgB;
        ctx.beginPath();
        ctx.moveTo(0, -58);
        ctx.quadraticCurveTo(ws * 11, -26, ws * 3, 20);
        ctx.lineTo(-ws * 3, 20);
        ctx.quadraticCurveTo(ws * 3, -24, 0, -58);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#c5b07c';
        ctx.fillRect(-9, 19, 18, 3.5);
        ctx.restore();
      }

      /* 游牧蓝衫与斜挂轻甲 */
      ctx.fillStyle = pal.cloak;
      ctx.beginPath();
      ctx.moveTo(-44, 68);
      ctx.quadraticCurveTo(-36, 10, -24, 0);
      ctx.lineTo(24, 0);
      ctx.quadraticCurveTo(36, 10, 44, 68);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.armor;
      ctx.beginPath();
      ctx.moveTo(-26, 68);
      ctx.lineTo(-20, 8);
      ctx.lineTo(20, 8);
      ctx.lineTo(26, 68);
      ctx.closePath();
      ctx.fill();

      /* 飘动青蓝围巾 */
      ctx.fillStyle = '#255678';
      ctx.beginPath();
      ctx.ellipse(0, 4, 24, 10, 0, 0, S.TAU);
      ctx.fill();
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      /* 尖兜帽与面纱 */
      ctx.fillStyle = '#14334b';
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.quadraticCurveTo(-24, -40, 0, -48);
      ctx.quadraticCurveTo(24, -40, 22, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.fillStyle = '#091420';
      ctx.beginPath();
      ctx.ellipse(0, -18, 13, 15, 0, 0, S.TAU);
      ctx.fill();
      ctx.fillStyle = '#1c4462';
      ctx.beginPath();
      ctx.moveTo(-13, -15);
      ctx.quadraticCurveTo(0, -9, 13, -15);
      ctx.lineTo(11, -3);
      ctx.lineTo(-11, -3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.accent;
      ctx.beginPath(); ctx.arc(-5, -20, 1.8, 0, S.TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(5, -20, 1.8, 0, S.TAU); ctx.fill();
    } else {
      /* 盗贼：破损暗红兜帽与面罩 + 缺口圆盾 + 短弯匕首 + 幽紫感应微光 */
      /* 左肩后小圆盾 */
      ctx.save();
      ctx.translate(-34, 26);
      ctx.fillStyle = '#2d2938';
      ctx.beginPath(); ctx.arc(0, 0, 21, 0, S.TAU); ctx.fill();
      ctx.strokeStyle = '#7b7190';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#534c66';
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, S.TAU); ctx.fill();
      ctx.restore();

      /* 右手倒持短匕 */
      ctx.save();
      ctx.translate(33, 24);
      ctx.rotate(0.42);
      ctx.fillStyle = '#d8ccf0';
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(5, -8);
      ctx.lineTo(0, 0);
      ctx.lineTo(-4, -10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#472830';
      ctx.fillRect(-7, -1, 14, 3.2);
      ctx.fillRect(-2, 2, 4, 12);
      ctx.restore();

      /* 暗紫红破损斗篷 */
      ctx.fillStyle = pal.cloak;
      ctx.beginPath();
      ctx.moveTo(-46, 68);
      ctx.quadraticCurveTo(-38, 12, -24, 0);
      ctx.lineTo(24, 0);
      ctx.quadraticCurveTo(38, 12, 46, 68);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.armor;
      ctx.beginPath();
      ctx.moveTo(-25, 68);
      ctx.lineTo(-20, 8);
      ctx.lineTo(20, 8);
      ctx.lineTo(25, 68);
      ctx.closePath();
      ctx.fill();

      /* 尖锐暗影兜帽与蒙面巾 */
      ctx.fillStyle = '#241019';
      ctx.beginPath();
      ctx.moveTo(-23, 4);
      ctx.quadraticCurveTo(-24, -40, 0, -50);
      ctx.quadraticCurveTo(24, -40, 23, 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#08050b';
      ctx.beginPath();
      ctx.ellipse(0, -17, 13, 15, 0, 0, S.TAU);
      ctx.fill();
      ctx.fillStyle = '#481b28';
      ctx.beginPath();
      ctx.moveTo(-13, -15);
      ctx.lineTo(13, -15);
      ctx.lineTo(11, -1);
      ctx.lineTo(-11, -1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.accent;
      ctx.beginPath(); ctx.arc(-5, -20, 1.9, 0, S.TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(5, -20, 1.9, 0, S.TAU); ctx.fill();

      /* 感应灵光微粒 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(210,148,255,0.62)';
      ctx.beginPath(); ctx.arc(-22, -32 + Math.sin(t * 2.5) * 2, 1.8, 0, S.TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(24, -22 + Math.cos(t * 2.1) * 2, 1.4, 0, S.TAU); ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    /* 底部暗角收束 */
    var footFade = ctx.createLinearGradient(0, y + h * 0.65, 0, y + h);
    footFade.addColorStop(0, 'rgba(4,5,8,0)');
    footFade.addColorStop(1, 'rgba(4,5,8,0.82)');
    ctx.fillStyle = footFade;
    ctx.fillRect(x, y + h * 0.65, w, h * 0.35);

    ctx.restore();
  }
};
