/* =====================================================================
 *  灰烬余火 · ASHES REMAIN
 *  game.js —— 游戏主循环 / 状态机 / 分支地图推进 / 终焉结局 / 启动入口
 * ===================================================================== */
var S = (window.S = window.S || {});

S.Game = {
  VIEWPORTS: {
    '512x288': { id: '512x288', artW: 512, artH: 288, viewW: 1024, viewH: 576, label: '512×288 (1.25×)' },
    '576x324': { id: '576x324', artW: 576, artH: 324, viewW: 1152, viewH: 648, label: '576×324 (1.11×)' },
    '640x360': { id: '640x360', artW: 640, artH: 360, viewW: 1280, viewH: 720, label: '640×360 (1.0×)' }
  },
  renderMode: (typeof Image === 'undefined') ? 'vector' : 'pixel',
  viewportId: (typeof Image === 'undefined') ? '640x360' : '512x288',
  canvas: null,
  ctx: null,
  state: 'title',
  player: null,
  enemies: [],
  boss: null,
  projectiles: [],
  hazards: [],
  run: null,
  _souls: 0,
  _kills: 0,
  _time: 0,
  _seed: 0,
  _floor: 1,
  _route: [],
  pendingSeed: null,
  hitstop: 0,
  hitstopBuf: null,
  hurtFlash: 0,
  hpGhost: 110,
  hpGhostWait: 0,
  bossHpGhost: 560,
  bossHpGhostWait: 0,
  msgs: [],
  floaters: [],
  banner: null,
  bossActive: false,
  bossDefeated: false,
  forceBossKind: null,
  currentRoom: null,
  sealedRoom: null,
  elecFieldId: 0,
  coulombField: null,
  elecArcs: [],
  biomeId: 'lothric',
  isSecret: false,
  portals: [],
  stairs: null,
  endingAltar: null,
  ending: null,
  endingChoiceIndex: 0,
  endingChoiceT: 0,
  endingMouseX: -1,
  endingMouseY: -1,
  selectedClassId: 'vagabond',
  classSelectIndex: 0,
  classSelectT: 0,
  classMouseX: -1,
  classMouseY: -1,
  statusOpen: false,
  blessingOpen: false,
  blessingState: null,
  victoryT: 0,
  stairT: 0,
  deadT: 0,
  emberT: 0,
  lastTs: 0,
  running: false,
  renderScaleX: 1,
  renderScaleY: 1,
  boundResize: null,
  _boundF2: null,
  MINIMAP: { cell: 24, right: 32, top: 94, pad: 10 },

  getViewport: function () {
    return this.VIEWPORTS[this.viewportId] || this.VIEWPORTS['512x288'];
  },

  setRenderMode: function (mode) {
    if (mode !== 'pixel' && mode !== 'vector') return this.renderMode;
    if (typeof Image === 'undefined' && mode === 'pixel') {
      this.renderMode = 'vector';
      return this.renderMode;
    }
    this.renderMode = mode;
    return this.renderMode;
  },

  toggleRenderMode: function () {
    return this.setRenderMode(this.renderMode === 'pixel' ? 'vector' : 'pixel');
  },

  setViewport: function (id) {
    var vp = this.VIEWPORTS[id];
    if (!vp) return this.getViewport();
    this.viewportId = vp.id;
    if (S.Camera && S.Camera.setViewport) {
      S.Camera.setViewport(vp.viewW, vp.viewH);
      if (this.player) {
        S.Camera.snap(this.player.x, this.player.y, this.bounds());
      } else if (S.World && S.World.playerStart) {
        S.Camera.snap(S.World.playerStart.x, S.World.playerStart.y, this.bounds());
      }
    }
    return vp;
  },

  bounds: function () {
    return S.World.bounds;
  },

  readUrlSeed: function () {
    try {
      if (typeof window === 'undefined' || !window.location || !window.location.search) return null;
      var search = String(window.location.search);
      if (!search || search.length <= 1) return null;
      if (typeof URLSearchParams === 'function') {
        var sp = new URLSearchParams(search);
        if (!sp.has('seed')) return null;
        var val = sp.get('seed');
        if (val === null) return null;
        val = val.trim();
        return val === '' ? null : val;
      }
      var m = search.match(/[?&]seed=([^&]*)/i);
      if (!m) return null;
      var raw = decodeURIComponent(m[1].replace(/\+/g, ' ')).trim();
      return raw === '' ? null : raw;
    } catch (e) {
      return null;
    }
  },

  init: function (canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    if (typeof Image === 'undefined') {
      this.renderMode = 'vector';
      this.viewportId = '640x360';
    }
    var vp = this.getViewport();
    if (S.Camera && S.Camera.setViewport) S.Camera.setViewport(vp.viewW, vp.viewH);
    this.pendingSeed = this.readUrlSeed();
    this.seed = (S.RNG && S.RNG.getSeed) ? S.RNG.getSeed() : 0;
    S.Input.init(canvas);
    this.biomeId = S.Biomes.START_ID;
    this.floor = 1;
    this.isSecret = false;
    this.route = [this.biomeId];
    S.World.init(1, this.biomeId);
    S.Renderer.init();
    this.syncCanvasSize();

    var self = this;
    if (typeof window !== 'undefined' && window.addEventListener && !this.boundResize) {
      this.boundResize = function () { self.syncCanvasSize(); };
      window.addEventListener('resize', this.boundResize);
    }
    if (typeof window !== 'undefined' && !window.__SOULS_TEST__ && window.addEventListener && !this._boundF2) {
      this._boundF2 = function (e) {
        if (e && (e.code === 'F2' || e.key === 'F2') && !e.repeat) {
          self.toggleRenderMode();
          if (S.Audio && S.Audio.ui) S.Audio.ui();
          if (self.state === 'play' || self.state === 'paused') {
            self.msg(self.renderMode === 'pixel' ? '渲染模式：像素' : '渲染模式：矢量', 'normal', 1.2);
          }
          e.preventDefault();
        }
      };
      window.addEventListener('keydown', this._boundF2);
    }

    S.Camera.snap(S.World.playerStart.x, S.World.playerStart.y, this.bounds());
    this.clearHitstopBuf();
    this.state = 'title';

    this.boundLoop = function (ts) { self.loop(ts); };
    this.running = true;
    requestAnimationFrame(this.boundLoop);
  },

  syncCanvasSize: function () {
    if (!this.canvas) return;
    var rect = this.canvas.getBoundingClientRect ? this.canvas.getBoundingClientRect() : null;
    var cssW = (rect && rect.width > 0) ? rect.width : S.W;
    var cssH = (rect && rect.height > 0) ? rect.height : S.H;
    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) ? S.clamp(window.devicePixelRatio, 1, 3) : 1;
    var targetW = Math.max(1, Math.round(cssW * dpr));
    var targetH = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.renderScaleX = targetW / S.W;
    this.renderScaleY = targetH / S.H;
    if (S.Renderer && S.Renderer.setRenderScale) {
      S.Renderer.setRenderScale(Math.max(this.renderScaleX, this.renderScaleY));
    }
  },

  loop: function (ts) {
    var dt = this.lastTs ? (ts - this.lastTs) / 1000 : 0.016;
    this.lastTs = ts;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;
    this.update(dt);
    this.draw();
    S.Input.endFrame();
    if (this.running) requestAnimationFrame(this.boundLoop);
  },

  /* ==================================================================
   *  主流程与分支切换
   * ================================================================== */
  openClassSelect: function () {
    if (S.Events && S.Events.clear) S.Events.clear();
    var order = (S.CLASSES && S.CLASSES.ORDER) || ['vagabond', 'hero', 'warrior', 'bandit'];
    var cls = S.CLASSES && S.CLASSES.get ? S.CLASSES.get(this.selectedClassId) : null;
    this.selectedClassId = cls ? cls.id : (this.selectedClassId || order[0]);
    var idx = order.indexOf(this.selectedClassId);
    this.classSelectIndex = idx >= 0 ? idx : 0;
    this.classSelectT = 0;
    this.classMouseX = S.Input.mouse.x;
    this.classMouseY = S.Input.mouse.y;
    this.statusOpen = false;
    this.blessingOpen = false;
    this.blessingState = null;
    this.hurtFlash = 0;
    this.hitstop = 0;
    this.banner = null;
    this.msgs = [];
    this.floaters = [];
    this.clearHitstopBuf();
    S.fx.clear();
    S.World.unsealAll();
    this.state = 'class_select';
    S.Audio.ui();
  },

  startRun: function (startBiomeId, classId, seed) {
    if (S.Events && S.Events.clearRun) S.Events.clearRun();
    var b = S.Biomes.get(startBiomeId || S.Biomes.START_ID);
    var cls = S.CLASSES && S.CLASSES.get ? S.CLASSES.get(classId || this.selectedClassId) : null;
    this.selectedClassId = cls ? cls.id : (classId || this.selectedClassId || 'vagabond');
    var hasArgSeed = seed !== undefined && seed !== null && seed !== '';
    var hasPending = this.pendingSeed !== undefined && this.pendingSeed !== null && this.pendingSeed !== '';
    var resolvedSeed = hasArgSeed ? seed : (hasPending ? this.pendingSeed : undefined);
    if (!hasArgSeed && hasPending) this.pendingSeed = null;
    var runSeed = (S.RNG && S.RNG.setSeed) ? S.RNG.setSeed(resolvedSeed) : 0;
    var runFloor = b.isSecret ? 4 : b.tier;
    var baseAttrs = cls ? cls.attrs : { vigor: 10, endurance: 10, strength: 10, dexterity: 10, arcane: 10 };

    this._souls = 0;
    this._kills = 0;
    this._time = 0;
    this.run = S.Run ? new S.Run({
      seed: runSeed,
      classId: this.selectedClassId,
      baseAttrs: baseAttrs,
      route: [b.id],
      floor: runFloor
    }) : null;

    this.statusOpen = false;
    this.blessingOpen = false;
    this.blessingState = null;
    this.player = null;
    this.seed = runSeed;
    this.souls = 0;
    this.kills = 0;
    this.time = 0;
    this.biomeId = b.id;
    this.floor = runFloor;
    this.isSecret = !!b.isSecret;
    this.route = [b.id];
    this.ending = null;
    this.enterFloor(true, b.id);
    if (S.Events) {
      S.Events.emit('runStart', {
        run: this.run,
        seed: this.seed,
        classId: this.selectedClassId,
        biomeId: this.biomeId,
        floor: this.floor
      });
    }
    this.msg('穿过石室 · 寻访王座厅讨伐灰烬之王', 'normal', 4.6);
    S.Audio.rest();
  },

  /* 通过王座厅传送门进入下一区域（支持分支选择 / 秘境 / 初始火炉） */
  descend: function (portalOrBiomeId) {
    var targetId = null;
    if (typeof portalOrBiomeId === 'string') {
      targetId = portalOrBiomeId;
    } else if (portalOrBiomeId && portalOrBiomeId.biomeId) {
      targetId = portalOrBiomeId.biomeId;
    } else {
      var near = this.nearestPortal();
      if (near) targetId = near.biomeId;
      else if (this.portals && this.portals.length) targetId = this.portals[0].biomeId;
    }
    if (!targetId) return;

    var target = S.Biomes.get(targetId);
    this.portals = [];
    this.stairs = null;
    this.endingAltar = null;
    this.biomeId = target.id;
    this.isSecret = !!target.isSecret;
    this.floor = target.isSecret ? 4 : target.tier;
    this.route.push(target.id);

    this.enterFloor(false, target.id);
    if (target.isSecret) {
      this.msg('已踏入隐秘之地 · 击败此间之王后将直抵初始火炉', 'rest', 4.2);
    } else if (target.isFinale) {
      this.msg('终焉将至 · 于初始火炉裁决传火与灭火', 'boss', 4.2);
    } else {
      this.msg('击败本层灰烬之王 · 开启前路之门', 'normal', 4.0);
    }
    S.Audio.portal();
  },

  /* 生成一层新地图并初始化玩家 / 敌人 / Boss；fresh=true 时新建满血角色 */
  enterFloor: function (fresh, targetBiomeId) {
    if (targetBiomeId) this.biomeId = targetBiomeId;
    this.statusOpen = false;
    this.blessingOpen = false;
    this.blessingState = null;
    var b = S.Biomes.get(this.biomeId);
    var genFloor = b.isSecret ? 4 : this.floor;
    S.World.generate(genFloor, b.id);
    S.Renderer.onBiomeChange(b.id);

    if (fresh || !this.player) {
      this.player = new S.Player(S.World.playerStart.x, S.World.playerStart.y, this.selectedClassId);
      if (this.run && this.run.baseAttrs && S.Stats) {
        this.player.attrs = S.Stats.sanitizeAttrs(this.run.baseAttrs);
        if (this.player.recalcStats) this.player.recalcStats();
      }
    } else {
      var p0 = this.player;
      p0.dead = false;
      p0.x = S.World.playerStart.x;
      p0.y = S.World.playerStart.y;
      p0.state = 'idle';
      p0.t = 0;
      p0.invuln = 0.8;
      p0.vx = 0;
      p0.vy = 0;
      p0.attack = null;
      p0.riposteTarget = null;
      p0.useItem = null;
      p0.parryT = 0;
      p0.stDelay = 0;
      p0.blocking = false;
      p0.flash = 0;
      p0.hurtFlash = 0;
      if (this.run && this.run.baseAttrs && S.Stats) {
        p0.attrs = S.Stats.sanitizeAttrs(this.run.baseAttrs);
      }
      if (p0.recalcStats) p0.recalcStats();
      p0.st = p0.stMax;
      p0.hp = Math.min(p0.hp, p0.hpMax);
      /* 换层时清掉末影剑的蓄力 / 掷剑状态，避免沿用上一层的剑坐标 */
      p0.swordOut = false;
      p0.chargeDist = 0;
      p0.blinkCd = 0;
      p0.swordPickT = 0;
      /* 换层时清掉雷公电母相关电荷 / 云剑失手状态 */
      p0.charge = null;
      p0.cloudCharge = null;
      p0.swordCharge = null;
      p0.stunT = 0;
      p0.swordWeaponId = null;
    }

    this.enemies = [];
    for (var i = 0; i < S.World.spawns.length; i++) {
      var sp = S.World.spawns[i];
      var en = new S.Enemy({ type: sp.type, x: sp.x, y: sp.y, room: sp.room, floor: this.floor });
      en.room = sp.room;
      this.enemies.push(en);
    }
    var bossKind = 'ash';
    if (this.forceBossKind === 'ash' || this.forceBossKind === 'duo') {
      bossKind = this.forceBossKind;
    } else if (S.BossDuo && S.RNG && S.RNG.derive) {
      var bossRng = S.RNG.derive('boss', this.floor);
      bossKind = (bossRng.range(0, 1) < 0.5) ? 'duo' : 'ash';
    }
    if (bossKind === 'duo' && S.BossDuo) {
      this.boss = new S.BossDuo(S.World.bossSpawn.x, S.World.bossSpawn.y, this.floor);
    } else {
      this.boss = new S.Boss(S.World.bossSpawn.x, S.World.bossSpawn.y, this.floor);
    }
    this.boss.room = S.World.bossRoom;
    this.projectiles = [];
    this.hazards = [];
    this.msgs = [];
    this.floaters = [];
    this.portals = [];
    this.stairs = null;
    this.endingAltar = null;
    this.stairT = 0;
    this.coulombField = null;
    this.elecArcs = [];
    this.currentRoom = S.World.startRoom;
    this.sealedRoom = null;
    this.bossActive = false;
    this.bossDefeated = false;
    this.hitstop = 0;
    this.clearHitstopBuf();
    this.hurtFlash = 0;
    this.hpGhost = this.player.hp;
    this.hpGhostWait = 0;
    this.bossHpGhost = this.boss.hp;
    this.bossHpGhostWait = 0;
    this.state = 'play';
    S.World.unsealAll();
    S.fx.clear();
    S.Camera.snap(this.player.x, this.player.y, this.bounds());

    this.showBanner(b.name, b.en, b.palette.bannerColor, b.palette.bannerGlow, 3.6);
    if (S.Events) {
      S.Events.emit('floorEnter', {
        run: this.run,
        floor: this.floor,
        biomeId: this.biomeId,
        isSecret: this.isSecret,
        fresh: !!fresh
      });
    }
  },

  showBanner: function (title, sub, color, glow, dur) {
    this.banner = {
      title: title,
      sub: sub || '',
      color: color || '#e0d2b2',
      glow: glow || 'rgba(255,160,80,0.4)',
      t: 0,
      dur: dur || 3.4
    };
  },

  startBossFight: function () {
    this.bossActive = true;
    this.bossHpGhost = this.boss.hp;
    this.bossHpGhostWait = 0;
    this.boss.activate(this);
    S.World.sealRoom(S.World.bossRoom);
    this.sealedRoom = S.World.bossRoom;
    S.World.eject(this.player, 220, S.World.bossRoom.cx, S.World.bossRoom.cy);
    this.msg('雾门已封', 'warn', 2.0);
  },

  refreshSeals: function () {
    var want = null;
    var p = this.player;
    if (this.bossActive && !this.bossDefeated) {
      want = S.World.bossRoom;
    } else if (this.currentRoom && p && p.alive && this.roomHasEnemies(this.currentRoom)) {
      if (this.sealedRoom === this.currentRoom ||
          !S.World.nearDoor(this.currentRoom, p.x, p.y, p.r + 18)) {
        want = this.currentRoom;
      }
    }
    if (want === this.sealedRoom) return;

    var prev = this.sealedRoom;
    this.sealedRoom = want;
    if (want) {
      S.World.sealRoom(want);
      if (want !== S.World.bossRoom) this.msg('雾门锁闭 · 清空房间才能离开', 'warn', 2.0);
    } else {
      S.World.unsealAll();
      if (prev && prev !== S.World.bossRoom) this.msg('房间已清空 · 雾门开启', 'rest', 1.6);
    }
  },

  roomHasEnemies: function (room) {
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.dead && e.room === room) return true;
    }
    return false;
  },

  enterRoom: function (room) {
    if (room.type === 'treasure') this.msg(room.name || '宝箱房', 'area', 2.2);
    else if (room.type === 'shop') this.msg(room.name || '商店', 'area', 2.2);
    else if (room.type === 'boss' && !this.bossDefeated) this.msg(room.name || '王座厅', 'area', 2.2);
  },

  /* 库仑定律：电弧特效队列 */
  addElecArc: function (x1, y1, x2, y2) {
    this.elecArcs.push({
      x1: x1, y1: y1, x2: x2, y2: y2,
      t: 0,
      bend: (Math.random() * 2 - 1) * 14
    });
    if (this.elecArcs.length > 24) this.elecArcs.shift();
  },

  /* 库仑定律：电荷计时 / 同号相斥异号相吸 / 末影剑电场 */
  updateCoulomb: function (dt) {
    var i, e;
    for (i = this.elecArcs.length - 1; i >= 0; i--) {
      this.elecArcs[i].t += dt;
      if (this.elecArcs[i].t > 0.22) this.elecArcs.splice(i, 1);
    }

    var p = this.player;
    var run = this.run;
    var hasCou = !!(run && typeof run.hasItem === 'function' && run.hasItem('coulomb_law'));
    if (!hasCou || !p || p.dead) {
      this.coulombField = null;
      return;
    }

    /* 1. 电荷计时衰减 */
    var charged = [];
    for (i = 0; i < this.enemies.length; i++) {
      e = this.enemies[i];
      if (e.dead || !e.charge) continue;
      e.chargeT -= dt;
      if (e.chargeT <= 0) { e.charge = 0; e.chargeT = 0; continue; }
      charged.push(e);
    }
    if (this.boss && !this.boss.dead && this.boss.charge) {
      this.boss.chargeT -= dt;
      if (this.boss.chargeT <= 0) { this.boss.charge = 0; this.boss.chargeT = 0; }
      else charged.push(this.boss);
    }

    /* 2. 同号互斥 / 异号相吸（同房间、220 范围内） */
    for (i = 0; i < charged.length; i++) {
      for (var j = i + 1; j < charged.length; j++) {
        var a = charged[i];
        var b = charged[j];
        if (a.room && b.room && a.room !== b.room) continue;
        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var d2 = dx * dx + dy * dy;
        if (d2 < 1 || d2 > 220 * 220) continue;
        var d = Math.sqrt(d2);
        var same = a.charge === b.charge;
        var dir = same ? -1 : 1;
        var force = (same ? 140 : 120) * dt;
        var nx = dx / d;
        var ny = dy / d;
        var wa = (a === this.boss) ? 0.5 : 1;
        var wb = (b === this.boss) ? 0.5 : 1;
        S.World.moveCircle(a, nx * dir * force * wa, ny * dir * force * wa);
        S.World.moveCircle(b, -nx * dir * force * wb, -ny * dir * force * wb);
        if (Math.random() < dt * 6 && S.fx) {
          S.fx.dot((a.x + b.x) / 2, (a.y + b.y) / 2, S.rand(-20, 20), S.rand(-30, -5), 0.3, 1.6,
            same ? 'rgba(255,130,100,0.7)' : 'rgba(130,185,255,0.7)', { drag: 2 });
        }
      }
    }

    /* 3. 末影剑掷出后的圆形电场 */
    if (!p.swordOut) {
      this.coulombField = null;
      return;
    }
    var sx = p.swordX;
    var sy = p.swordY;
    var swordRoom = (S.World && S.World.roomAt) ? S.World.roomAt(sx, sy) : null;
    if (!this.coulombField || this.coulombField.id !== this.elecFieldId) {
      this.coulombField = { id: this.elecFieldId, x: sx, y: sy, room: swordRoom, r: 220, t: 0 };
    }
    var f = this.coulombField;
    f.x = sx;
    f.y = sy;
    f.room = swordRoom;
    f.t += dt;
    if (f.t < 0.5) return;
    f.t -= 0.5;

    var targets = [];
    for (i = 0; i < this.enemies.length; i++) if (!this.enemies[i].dead) targets.push(this.enemies[i]);
    if (this.boss && !this.boss.dead && this.boss.active) targets.push(this.boss);
    for (i = 0; i < targets.length; i++) {
      e = targets[i];
      if (f.room && e.room && e.room !== f.room) continue;
      var dd = S.dist(f.x, f.y, e.x, e.y);
      if (dd > f.r) continue;
      var fdmg = (e === this.boss) ? 6 : 8;
      e.takeDamage(fdmg, 3, f.x, f.y, { electric: true });
      this.addElecArc(f.x, f.y, e.x, e.y);
      if (e.charge && e.elecStunField !== this.elecFieldId) {
        e.elecStunField = this.elecFieldId;
        var k = 1 - Math.min(1, dd / f.r);
        var stun = 0.5 + 1.1 * k;
        if (e === this.boss) stun *= 0.6;
        e.paralyzeT = Math.max(e.paralyzeT || 0, stun);
        if (S.fx) S.fx.ring(e.x, e.y, 8, 120, 0.3, 'rgba(150,200,255,0.75)', 2);
      }
    }
  },

  addSouls: function (amount, source) {
    if (this.run && typeof this.run.addSouls === 'function') {
      return this.run.addSouls(amount, source);
    }
    var amt = Number(amount) || 0;
    if (!isFinite(amt) || amt <= 0) return this.souls;
    this.souls += amt;
    if (S.Events) {
      S.Events.emit('soulsGain', {
        run: this.run,
        amount: amt,
        total: this.souls,
        source: source || 'unknown'
      });
    }
    return this.souls;
  },

  useActiveItem: function () {
    if (!this.run || !this.player || !this.player.alive || this.state !== 'play') return false;
    return this.run.useActive({
      run: this.run,
      game: this,
      player: this.player,
      world: S.World
    });
  },

  onEnemyKilled: function (e) {
    var mul = (S.Difficulty && S.Difficulty.soulsMul) ? S.Difficulty.soulsMul(this.floor) : 1;
    var souls = Math.max(0, Math.round((e.souls || 0) * mul));
    this.addSouls(souls, 'enemy');
    this.kills++;
    this.addFloater(e.x, e.y - 26, '+' + souls + ' 魂', 'rgba(244,218,154,0.95)');
    S.Camera.shake(3, 0.18);
    if (S.Events) {
      S.Events.emit('enemyKill', {
        run: this.run,
        enemy: e,
        souls: souls,
        x: e.x,
        y: e.y
      });
    }
    var room = e.room;
    if (room && room.type === 'normal' && !room.cleared && !this.roomHasEnemies(room)) {
      room.cleared = true;
      if (S.Events) {
        S.Events.emit('roomClear', {
          run: this.run,
          room: room,
          floor: this.floor,
          biomeId: this.biomeId
        });
      }
    }
  },

  onBossKilled: function (b) {
    this.bossDefeated = true;
    this.bossActive = false;
    S.World.unsealAll();
    this.sealedRoom = null;
    var mul = (S.Difficulty && S.Difficulty.soulsMul) ? S.Difficulty.soulsMul(this.floor) : 1;
    var souls = Math.max(0, Math.round((b.souls || 0) * mul));
    this.addSouls(souls, 'boss');
    this.kills++;
    this.projectiles.length = 0;
    this.hazards.length = 0;
    this.addFloater(b.x, b.y - 48, '+' + souls + ' 魂', 'rgba(255,220,152,0.96)');
    this.hitstop = 0.2;
    this.hurtFlash = 0;
    if (S.Events) {
      S.Events.emit('bossKill', {
        run: this.run,
        boss: b,
        souls: souls,
        biomeId: this.biomeId,
        floor: this.floor
      });
    }
    this.showBanner(b.killTitle || '灰烬之王 已陨落', b.killSub || 'HEIR OF FIRE DESTROYED',
      '#f2d08e', 'rgba(255,156,64,0.52)', 3.6);

    var br = S.World.bossRoom;
    var cur = S.Biomes.get(this.biomeId);
    if (!br) return;

    if (cur.isFinale) {
      /* 第 5 层终焉：王座厅中央燃起「初始之火」，上前按 E 抉择传火 / 灭火 */
      this.portals = [];
      this.endingAltar = { x: br.cx, y: br.cy, t: 0 };
      this.stairs = this.endingAltar;
      this.msg('初始之火已燃起 · 上前按 E 抉择传火或灭火', 'rest', 5.0);
    } else {
      this.portals = S.Biomes.makePortals(this.biomeId, br.cx, br.cy);
      this.stairs = this.portals[0] || null;
      if (this.portals.length >= 3) {
        this.msg('三道传送门已开启 · 终焉火炉与双秘境任择其一', 'rest', 4.5);
      } else if (this.portals.length === 2) {
        this.msg('两道分支之门已开启 · 靠近按 E 择路前行', 'rest', 4.0);
      } else {
        this.msg('通往下一层的门已开启 · 靠近按 E 前行', 'rest', 3.6);
      }
    }
  },

  onPlayerDeath: function () {
    if (this.state !== 'play') return;
    this.statusOpen = false;
    this.blessingOpen = false;
    this.blessingState = null;
    this.clearHitstopBuf();
    this.state = 'dead';
    this.deadT = 0;
    S.Camera.shake(6, 0.5);
  },

  onParry: function (source) {
    if (source) {
      if (source === this.boss || (this.boss && this.boss.members && this.boss.members.indexOf(source) >= 0)) {
        source.state = 'stagger';
        source.t = 0;
        source.poise = 0;
        source.barT = Math.max(source.barT || 0, 5);
        source.act = null;
        source.vx = 0;
        source.vy = 0;
        S.fx.ring(source.x, source.y, 20, 240, 0.5, 'rgba(255,220,150,0.7)', 3);
      } else if (typeof source.stagger === 'function') {
        source.staggerDur = Math.max(source.staggerDur || 2, 2.2);
        source.stagger();
        source.t = 0;
      }
    }
    this.msg('弹反', 'parry', 1.1);
    this.addSouls(5, 'parry');
    if (S.Events) {
      S.Events.emit('playerParry', {
        run: this.run,
        player: this.player,
        source: source || null
      });
    }
  },

  riposteTarget: function () {
    var p = this.player;
    if (!p || !p.alive) return null;
    var best = null;
    var bd = 1e9;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.dead || e.state !== 'stagger') continue;
      var d = S.dist(p.x, p.y, e.x, e.y);
      if (d < 125 && d < bd) { bd = d; best = e; }
    }
    var b = this.boss;
    if (b && !b.dead && b.members) {
      for (var mi = 0; mi < b.members.length; mi++) {
        var mm = b.members[mi];
        if (mm.dead || !mm.active || mm.state !== 'stagger') continue;
        var dm = S.dist(p.x, p.y, mm.x, mm.y);
        if (dm < 165 && dm < bd) { bd = dm; best = mm; }
      }
    } else if (b && !b.dead && b.active && b.state === 'stagger') {
      var db = S.dist(p.x, p.y, b.x, b.y);
      if (db < 165 && db < bd) { bd = db; best = b; }
    }
    return best;
  },

  nearestPortal: function () {
    var p = this.player;
    if (!p || !p.alive || !this.portals || !this.portals.length) return null;
    var best = null;
    var bd = 105;
    for (var i = 0; i < this.portals.length; i++) {
      var pt = this.portals[i];
      var d = S.dist(p.x, p.y, pt.x, pt.y);
      if (d < bd) { bd = d; best = pt; }
    }
    return best;
  },

  nearestBlessingPoint: function () {
    var p = this.player;
    var bp = S.World && S.World.blessingPoint;
    if (!p || !p.alive || !bp) return null;
    return S.dist(p.x, p.y, bp.x, bp.y) < 95 ? bp : null;
  },

  openBlessing: function () {
    if (this.state !== 'play' || !this.run || !this.player || !this.player.alive) return false;
    this.statusOpen = false;
    this.blessingOpen = true;
    this.blessingState = {
      cursor: 0,
      pendingAdds: { vigor: 0, endurance: 0, strength: 0, dexterity: 0, arcane: 0 }
    };
    this.clearHitstopBuf();
    if (S.Audio && S.Audio.ui) S.Audio.ui();
    return true;
  },

  closeBlessing: function () {
    this.blessingOpen = false;
    this.blessingState = null;
    this.clearHitstopBuf();
    if (S.Audio && S.Audio.ui) S.Audio.ui();
  },

  interact: function () {
    var p = this.player;
    if (!p || !p.alive || this.state !== 'play') return;
    var target = this.riposteTarget();
    if (target) { p.startRiposte(target); return; }
    if (this.endingAltar && S.dist(p.x, p.y, this.endingAltar.x, this.endingAltar.y) < 115) {
      this.openEndingChoice();
      return;
    }
    var portal = this.nearestPortal();
    if (portal) { this.descend(portal); return; }
    var bp = this.nearestBlessingPoint();
    if (bp) { this.openBlessing(); return; }
  },

  openEndingChoice: function () {
    this.statusOpen = false;
    this.blessingOpen = false;
    this.blessingState = null;
    this.clearHitstopBuf();
    this.state = 'ending_choice';
    this.endingChoiceIndex = 0;
    this.endingChoiceT = 0;
    this.endingMouseX = S.Input.mouse.x;
    this.endingMouseY = S.Input.mouse.y;
    S.Audio.ui();
  },

  chooseEnding: function (choice) {
    this.ending = choice === 'extinguish' ? 'extinguish' : 'link';
    this.state = 'victory';
    this.victoryT = 0;
    this.clearHitstopBuf();
    S.fx.clear();
    if (this.ending === 'link') {
      S.Audio.endingLink();
      S.fx.burst(S.W / 2, 136, 42, 'rgba(255,188,92,0.92)', 260, 2.4, 1.3);
    } else {
      S.Audio.endingFade();
      S.fx.burst(S.W / 2, 136, 28, 'rgba(176,204,252,0.82)', 180, 1.9, 1.4);
    }
  },

  /* ==================================================================
   *  顿帧输入保留
   * ================================================================== */
  clearHitstopBuf: function () {
    this.hitstopBuf = { keys: Object.create(null), leftHit: false, rightHit: false };
  },

  captureHitstopInput: function () {
    if (!this.hitstopBuf) this.clearHitstopBuf();
    var buf = this.hitstopBuf;
    var inp = S.Input;
    var watch = ['Space', 'KeyE', 'ShiftLeft', 'ShiftRight'];
    for (var i = 0; i < watch.length; i++) {
      if (inp.justPressed(watch[i])) buf.keys[watch[i]] = true;
    }
    if (inp.mouse.leftHit) buf.leftHit = true;
    if (inp.mouse.rightHit) buf.rightHit = true;
  },

  flushHitstopInput: function () {
    var buf = this.hitstopBuf;
    if (!buf) return;
    var inp = S.Input;
    for (var code in buf.keys) {
      if (buf.keys[code]) inp.pressed[code] = true;
    }
    if (buf.leftHit) inp.mouse.leftHit = true;
    if (buf.rightHit) inp.mouse.rightHit = true;
    this.clearHitstopBuf();
  },

  /* ==================================================================
   *  更新循环
   * ================================================================== */
  update: function (dt) {
    var muteHit = S.Input.justPressed('KeyM');
    if (muteHit) {
      S.Audio.setMuted(!S.Audio.muted);
      if (this.state === 'play' || this.state === 'paused') {
        this.msg(S.Audio.muted ? '已静音' : '音效开启', 'normal', 0.9);
      }
    }

    if (S.Debug && S.Debug.pollToggle) S.Debug.pollToggle();
    if (S.Debug && (S.Debug.open || S.Debug._justClosedFrame)) {
      S.Input.wheelDelta = 0;
      if (S.Debug.open && S.Debug.update) S.Debug.update(dt, this);
      S.Debug._justClosedFrame = false;
      return;
    }

    if (this.state === 'title') {
      S.Input.wheelDelta = 0;
      this.updateTitle(dt, muteHit);
      return;
    }
    if (this.state === 'class_select') {
      S.Input.wheelDelta = 0;
      this.updateClassSelect(dt, muteHit);
      return;
    }
    if (this.state === 'paused') {
      S.Input.wheelDelta = 0;
      if (S.Input.justPressed('Escape')) this.state = 'play';
      return;
    }
    if (this.state === 'ending_choice') {
      S.Input.wheelDelta = 0;
      this.updateEndingChoice(dt);
      return;
    }
    if (this.state === 'victory') {
      S.Input.wheelDelta = 0;
      this.updateVictory(dt, muteHit);
      return;
    }
    if (this.state === 'dead') {
      S.Input.wheelDelta = 0;
      this.deadT += dt;
      this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.4);
      var ghostDecay = Math.max(95, (this.player ? this.player.hpMax : 142) * 1.0);
      this.hpGhost = Math.max(0, this.hpGhost - ghostDecay * dt);
      this.ambient(dt);
      S.fx.update(dt);
      S.Renderer.updateWeather(dt * 0.5, this.biomeId);
      S.Camera.update(dt);
      if (this.deadT > 1.2 && !muteHit && (S.Input.anyPressed || S.Input.mouse.leftHit)) this.openClassSelect();
      return;
    }

    /* ---- 游戏中：赐福升级界面 / 属性面板优先拦截，开启时冻结计时与战斗 ---- */
    var inp = S.Input;
    var mx = inp.mouse.x, my = inp.mouse.y;
    var hitRect = function (r) {
      return !!(r && mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h);
    };

    if (this.blessingOpen) {
      S.Input.wheelDelta = 0;
      if (!this.blessingState || !this.run) {
        this.closeBlessing();
        return;
      }
      var self = this;
      var order = (S.ATTRIBUTES && S.ATTRIBUTES.ORDER) || ['vigor', 'endurance', 'strength', 'dexterity', 'arcane'];
      var bs = this.blessingState;
      var pending = bs.pendingAdds || (bs.pendingAdds = { vigor: 0, endurance: 0, strength: 0, dexterity: 0, arcane: 0 });
      var totalPending = 0;
      for (var bi = 0; bi < order.length; bi++) {
        totalPending += Math.max(0, Math.floor(pending[order[bi]] || 0));
      }
      var cap = (S.Blessing && S.Blessing.CONFIG && S.Blessing.CONFIG.attrCap) || 99;
      var canAddAttr = function (attrKey) {
        if (!self.run || !self.run.baseAttrs || !S.Blessing) return false;
        var curVal = Math.max(1, Math.round(Number(self.run.baseAttrs[attrKey]) || 10));
        var addVal = Math.max(0, Math.floor(pending[attrKey] || 0));
        if (curVal + addVal >= cap) return false;
        var chk = S.Blessing.canLevelUp(self.run, attrKey, totalPending);
        return !!(chk && chk.ok);
      };
      var tryConfirm = function () {
        if (totalPending > 0 && S.Blessing && self.run) {
          var res = S.Blessing.applyBatch(self.run, pending);
          if (res && res.ok) {
            if (S.Audio && S.Audio.heal) S.Audio.heal();
            if (self.player) {
              self.addFloater(self.player.x, self.player.y - 34, '赐福升级 · Lv.' + res.level, 'rgba(255,228,154,0.96)');
            }
            self.msg('赐福已接受 · 等级提升至 Lv.' + res.level, 'rest', 2.4);
            self.blessingOpen = false;
            self.blessingState = null;
            self.clearHitstopBuf();
            return;
          }
        }
        self.closeBlessing();
      };

      if (inp.justPressed('Escape')) {
        this.closeBlessing();
        return;
      }
      if (inp.justPressed('Enter') || inp.justPressed('NumpadEnter')) {
        tryConfirm();
        return;
      }
      if (inp.justPressed('KeyW') || inp.justPressed('ArrowUp')) {
        bs.cursor = ((bs.cursor || 0) + order.length - 1) % order.length;
        if (S.Audio && S.Audio.ui) S.Audio.ui();
        return;
      }
      if (inp.justPressed('KeyS') || inp.justPressed('ArrowDown')) {
        bs.cursor = ((bs.cursor || 0) + 1) % order.length;
        if (S.Audio && S.Audio.ui) S.Audio.ui();
        return;
      }
      if (inp.justPressed('KeyD') || inp.justPressed('ArrowRight')) {
        var kAdd = order[bs.cursor || 0];
        if (kAdd && canAddAttr(kAdd)) {
          pending[kAdd] = (pending[kAdd] || 0) + 1;
          if (S.Audio && S.Audio.ui) S.Audio.ui();
        }
        return;
      }
      if (inp.justPressed('KeyA') || inp.justPressed('ArrowLeft')) {
        var kSub = order[bs.cursor || 0];
        if (kSub && (pending[kSub] || 0) > 0) {
          pending[kSub] -= 1;
          if (S.Audio && S.Audio.ui) S.Audio.ui();
        }
        return;
      }
      if (inp.mouse.leftHit && S.HUD) {
        if (hitRect(S.HUD.BLESSING_CLOSE_BTN) || hitRect(S.HUD.BLESSING_CANCEL_BTN) || !hitRect(S.HUD.BLESSING_PANEL_RECT)) {
          this.closeBlessing();
          return;
        }
        if (hitRect(S.HUD.BLESSING_CONFIRM_BTN)) {
          tryConfirm();
          return;
        }
        var attrBtns = S.HUD.BLESSING_ATTR_BTNS || [];
        for (var ai = 0; ai < attrBtns.length; ai++) {
          var ab = attrBtns[ai];
          if (hitRect(ab.minus)) {
            bs.cursor = ai;
            if ((pending[ab.key] || 0) > 0) {
              pending[ab.key] -= 1;
              if (S.Audio && S.Audio.ui) S.Audio.ui();
            }
            return;
          }
          if (hitRect(ab.plus)) {
            bs.cursor = ai;
            if (canAddAttr(ab.key)) {
              pending[ab.key] = (pending[ab.key] || 0) + 1;
              if (S.Audio && S.Audio.ui) S.Audio.ui();
            }
            return;
          }
          if (hitRect(ab.row)) {
            bs.cursor = ai;
            if (S.Audio && S.Audio.ui) S.Audio.ui();
            return;
          }
        }
      }
      return;
    }

    var toggleKey = inp.justPressed('KeyC') || inp.justPressed('Tab');
    var sb = S.HUD && S.HUD.STATUS_TOGGLE_BTN;
    var hudPr = S.HUD && S.HUD.HUD_PORTRAIT_RECT;
    var spRect = S.HUD && S.HUD.STATUS_PANEL_RECT;
    var scBtn = S.HUD && S.HUD.STATUS_CLOSE_BTN;
    var clickToggle = inp.mouse.leftHit && (hitRect(sb) || hitRect(hudPr));

    if (this.statusOpen) {
      S.Input.wheelDelta = 0;
      var clickClose = inp.mouse.leftHit && (hitRect(scBtn) || !hitRect(spRect));
      if (toggleKey || inp.justPressed('Escape') || clickToggle || clickClose) {
        this.statusOpen = false;
        this.clearHitstopBuf();
        S.Audio.ui();
      }
      return;
    }
    if (toggleKey || clickToggle) {
      S.Input.wheelDelta = 0;
      this.statusOpen = true;
      this.clearHitstopBuf();
      S.Audio.ui();
      return;
    }

    this.time += dt;
    if (S.Input.justPressed('Escape')) {
      S.Input.wheelDelta = 0;
      this.clearHitstopBuf();
      this.state = 'paused';
      return;
    }

    var p = this.player;
    if (this.hitstop > 0) {
      S.Input.wheelDelta = 0;
      this.captureHitstopInput();
      this.hitstop = Math.max(0, this.hitstop - dt);
      S.fx.update(dt * 0.4);
      S.Camera.update(dt);
      return;
    }
    this.flushHitstopInput();

    /* 消耗品栏切换：KeyF 与鼠标滚轮（使用物品期间与冻结面板期间不切换） */
    var cCfg = S.ConsumableConfig || {};
    var cKeys = cCfg.keys || {};
    var cycleKey = cKeys.cycle || 'KeyF';
    var wheelEnabled = cKeys.wheel !== false;
    var wheelDelta = inp.wheelDelta || 0;
    inp.wheelDelta = 0;
    if (p && p.alive && p.state !== 'use_item' && this.run) {
      if (inp.justPressed(cycleKey)) {
        this.run.cycleConsumable(1);
        S.Audio.ui();
      } else if (wheelEnabled && wheelDelta !== 0) {
        this.run.cycleConsumable(wheelDelta > 0 ? 1 : -1);
        S.Audio.ui();
      }
    }

    p.update(dt);

    if (p.alive) {
      var room = S.World.roomAt(p.x, p.y);
      if (room && room !== this.currentRoom) {
        this.currentRoom = room;
        /* 末影剑留在“到不了”的房间时自动回手；已清理房间之间保留地上的剑，允许跨房瞬移 */
        if (p.swordOut && p.recallSword) {
          var swordRoom = S.World.roomAt(p.swordX, p.swordY);
          var reachable = !!(swordRoom && p.roomsConnected && p.roomsConnected(room, swordRoom));
          if (!reachable) p.recallSword();
        }
        var firstVisit = !room.visited;
        if (firstVisit) { room.visited = true; this.enterRoom(room); }
        if (S.Events) {
          S.Events.emit('roomEnter', {
            run: this.run,
            room: room,
            floor: this.floor,
            biomeId: this.biomeId,
            firstVisit: firstVisit
          });
        }
      }
    }
    this.refreshSeals();

    /* 拾取通用道具台座 / 灵魂残渣 */
    var items = (S.World.items && S.World.items.length) ? S.World.items : (S.World.item ? [S.World.item] : []);
    for (var ii = 0; ii < items.length; ii++) {
      var it = items[ii];
      if (!it || it.taken || !p.alive || S.dist(p.x, p.y, it.x, it.y) >= 52) continue;
      it.taken = true;
      S.Audio.pickup();
      if (it.type === 'souls') {
        var sAmt = it.amount || 50;
        this.addSouls(sAmt, 'pedestal');
        this.msg((it.name || '余魂残渣') + ' · +' + sAmt + ' 魂', 'rest', 2.4);
        this.addFloater(it.x, it.y - 34, '+' + sAmt + ' 魂', 'rgba(255,220,140,0.96)');
        S.fx.ring(it.x, it.y, 10, 170, 0.55, 'rgba(255,212,120,0.75)', 2);
        S.fx.burst(it.x, it.y, 20, 'rgba(255,224,148,0.9)', 240, 2, 0.65);
      } else {
        var itemId = it.itemId || 'cloud_sword';
        var def = (itemId && S.Content) ? S.Content.get(itemId) : null;
        var itemName = (def && def.name && def.name.zh) || it.name || itemId;
        var itemDesc = (def && def.desc && def.desc.zh) || it.desc || '';
        var added = (this.run && itemId) ? this.run.addItem(itemId) : false;
        if (added) {
          this.msg('获得 ' + itemName + (itemDesc ? ' · ' + itemDesc : ''), 'rest', 2.8);
          this.showBanner(itemName, itemDesc, '#d4ecff', 'rgba(130,208,255,0.45)', 2.4);
        } else {
          this.msg(itemName + ' · 已经在身上', 'rest', 2.2);
        }
        this.addFloater(it.x, it.y - 34, itemName, 'rgba(170,228,255,0.95)');
        S.fx.ring(it.x, it.y, 10, 190, 0.6, 'rgba(160,225,255,0.7)', 2);
        S.fx.burst(it.x, it.y, 26, 'rgba(190,235,255,0.9)', 280, 2, 0.7);
      }
    }

    var i;
    for (i = 0; i < this.enemies.length; i++) this.enemies[i].update(dt, this);
    if (this.boss) this.boss.update(dt, this);

    this.updateCoulomb(dt);

    for (i = this.projectiles.length - 1; i >= 0; i--) {
      this.projectiles[i].update(dt, this);
      if (this.projectiles[i].dead) this.projectiles.splice(i, 1);
    }
    for (i = this.hazards.length - 1; i >= 0; i--) {
      this.hazards[i].update(dt, this);
      if (this.hazards[i].dead) this.hazards.splice(i, 1);
    }

    /* 触发 Boss 战 */
    if (p.alive && !this.bossActive && !this.bossDefeated && this.boss && !this.boss.dead &&
        this.currentRoom === S.World.bossRoom &&
        !S.World.nearDoor(this.currentRoom, p.x, p.y, p.r + 16)) {
      this.startBossFight();
    }

    this.separate();

    /* 传送门与初始之火的上升粒子 */
    if ((this.portals && this.portals.length) || this.endingAltar) {
      this.stairT -= dt;
      if (this.stairT <= 0) {
        this.stairT = 0.08;
        if (this.endingAltar) {
          S.fx.dot(
            this.endingAltar.x + S.rand(-32, 32), this.endingAltar.y + S.rand(-6, 12),
            S.rand(-12, 12), S.rand(-88, -34),
            S.rand(0.7, 1.4), S.rand(1.0, 2.4), 'rgba(255,196,98,0.88)', { drag: 0.4, add: true }
          );
        } else {
          for (i = 0; i < this.portals.length; i++) {
            var pt = this.portals[i];
            S.fx.dot(
              pt.x + S.rand(-26, 26), pt.y + S.rand(0, 14),
              S.rand(-8, 8), S.rand(-70, -30),
              S.rand(0.6, 1.3), S.rand(0.9, 2.1), pt.color[0], { drag: 0.4, add: true }
            );
          }
        }
      }
    }

    this.hurtFlash = p.hurtFlash;

    /* 魂系延迟掉血条（玩家 + Boss） */
    if (this.hpGhost > p.hp) {
      if (this.hpGhostWait > 0) this.hpGhostWait -= dt;
      else this.hpGhost = Math.max(p.hp, this.hpGhost - 62 * dt);
    } else {
      this.hpGhost = p.hp;
      this.hpGhostWait = 0;
    }

    if (this.boss && this.bossActive) {
      if (this.boss.members) {
        /* 双 Boss：血条残影由 HUD 按成员分别绘制，这里只同步总血量 */
        this.bossHpGhost = this.boss.hp;
        this.bossHpGhostWait = 0;
      } else if (this.bossHpGhost > this.boss.hp) {
        if (this.bossHpGhostWait > 0) this.bossHpGhostWait -= dt;
        else this.bossHpGhost = Math.max(this.boss.hp, this.bossHpGhost - 180 * dt);
      } else {
        this.bossHpGhost = this.boss.hp;
        this.bossHpGhostWait = 0;
      }
    }

    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t >= this.banner.dur) this.banner = null;
    }

    for (i = this.floaters.length - 1; i >= 0; i--) {
      var f = this.floaters[i];
      f.t += dt;
      f.y -= 26 * dt;
      if (f.t > 1.1) this.floaters.splice(i, 1);
    }
    for (i = this.msgs.length - 1; i >= 0; i--) {
      this.msgs[i].t += dt;
      if (this.msgs[i].t > this.msgs[i].dur) this.msgs.splice(i, 1);
    }

    var lead = 78 * ((S.Camera.viewW || S.W) / S.W);
    S.Camera.follow(p.x, p.y, dt, this.bounds(), Math.cos(p.aim) * lead, Math.sin(p.aim) * lead);
    S.Camera.update(dt);
    S.fx.update(dt);
    S.Renderer.updateWeather(dt, this.biomeId);
  },

  updateEndingChoice: function (dt) {
    this.endingChoiceT += dt;
    S.fx.update(dt);
    S.Renderer.updateWeather(dt, this.biomeId);

    var inp = S.Input;
    var mx = inp.mouse.x, my = inp.mouse.y;
    var mouseMoved = Math.abs(mx - this.endingMouseX) > 0.5 || Math.abs(my - this.endingMouseY) > 0.5;
    if (mouseMoved) {
      this.endingMouseX = mx;
      this.endingMouseY = my;
    }
    var cards = S.HUD.ENDING_CARDS;
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (mx >= c.x && mx <= c.x + c.w && my >= c.y && my <= c.y + c.h) {
        if (mouseMoved) this.endingChoiceIndex = i;
        if (inp.mouse.leftHit && this.endingChoiceT > 0.15) {
          this.endingChoiceIndex = i;
          this.chooseEnding(c.id);
          return;
        }
      }
    }

    if (inp.justPressed('Escape')) { this.state = 'play'; return; }
    if (inp.justPressed('Digit1') || inp.justPressed('Numpad1')) { this.chooseEnding('link'); return; }
    if (inp.justPressed('Digit2') || inp.justPressed('Numpad2')) { this.chooseEnding('extinguish'); return; }
    if (inp.justPressed('KeyA') || inp.justPressed('ArrowLeft')) this.endingChoiceIndex = 0;
    if (inp.justPressed('KeyD') || inp.justPressed('ArrowRight')) this.endingChoiceIndex = 1;
    if (this.endingChoiceT > 0.22 && (inp.justPressed('Enter') || inp.justPressed('KeyE') || inp.justPressed('Space'))) {
      this.chooseEnding(this.endingChoiceIndex === 0 ? 'link' : 'extinguish');
    }
  },

  updateVictory: function (dt, muteHit) {
    this.victoryT += dt;
    this.emberT -= dt;
    if (this.emberT <= 0) {
      this.emberT = 0.055;
      if (this.ending === 'link') {
        S.fx.dot(
          S.rand(0, S.W), S.H + 8, S.rand(-16, 16), S.rand(-78, -28),
          S.rand(2.2, 4.8), S.rand(0.9, 2.4), 'rgba(255,168,72,0.68)', { drag: 0.15, grav: -10, add: true }
        );
      } else {
        S.fx.dot(
          S.rand(0, S.W), S.H + 8, S.rand(-10, 10), S.rand(-42, -16),
          S.rand(2.6, 5.4), S.rand(0.8, 2.0), 'rgba(176,204,248,0.46)', { drag: 0.2, grav: -4, add: true }
        );
      }
    }
    S.fx.update(dt);
    if (this.victoryT > 1.2 && !muteHit && (S.Input.anyPressed || S.Input.mouse.leftHit)) {
      this.startRun(null, this.selectedClassId);
    }
  },

  toTitle: function () {
    if (S.Events && S.Events.clear) S.Events.clear();
    this.run = null;
    this._souls = 0;
    this._kills = 0;
    this._time = 0;
    this._floor = 1;
    this._route = [S.Biomes.START_ID];
    this._seed = 0;
    this.state = 'title';
    this.statusOpen = false;
    this.blessingOpen = false;
    this.blessingState = null;
    this.player = null;
    this.enemies = [];
    this.boss = null;
    this.projectiles = [];
    this.hazards = [];
    this.msgs = [];
    this.floaters = [];
    this.banner = null;
    this.portals = [];
    this.stairs = null;
    this.endingAltar = null;
    this.hitstop = 0;
    this.clearHitstopBuf();
    S.fx.clear();
    S.World.unsealAll();
    this.currentRoom = null;
    this.sealedRoom = null;
  },

  ambient: function (dt) {
    this.emberT -= dt;
    if (this.emberT <= 0) {
      this.emberT = 0.12;
      var ox = (S.Camera.renderOx !== undefined) ? S.Camera.renderOx : S.Camera.ox;
      var oy = (S.Camera.renderOy !== undefined) ? S.Camera.renderOy : S.Camera.oy;
      var vw = S.Camera.viewW || S.W;
      var vh = S.Camera.viewH || S.H;
      S.fx.dot(
        ox + S.rand(-40, vw + 40),
        oy + vh + 8,
        S.rand(-14, 14), S.rand(-60, -24),
        S.rand(2.4, 5), S.rand(0.8, 2),
        'rgba(255,150,70,0.5)', { drag: 0.2, grav: -10, add: true }
      );
    }
  },

  updateTitle: function (dt, muteHit) {
    this.emberT -= dt;
    if (this.emberT <= 0) {
      this.emberT = 0.045;
      S.fx.dot(S.rand(0, S.W), S.H + 8, S.rand(-16, 16), S.rand(-70, -26), S.rand(2.4, 5.5), S.rand(0.7, 2.2), 'rgba(255,150,70,0.58)', { drag: 0.15, grav: -8, add: true });
    }
    S.fx.update(dt);
    if (!muteHit && (S.Input.anyPressed || S.Input.mouse.leftHit)) this.openClassSelect();
  },

  updateClassSelect: function (dt) {
    this.classSelectT += dt;
    this.emberT -= dt;
    if (this.emberT <= 0) {
      this.emberT = 0.06;
      S.fx.dot(S.rand(0, S.W), S.H + 8, S.rand(-14, 14), S.rand(-64, -22), S.rand(2.0, 4.8), S.rand(0.7, 2.0), 'rgba(255,150,70,0.48)', { drag: 0.15, grav: -8, add: true });
    }
    S.fx.update(dt);

    var order = (S.CLASSES && S.CLASSES.ORDER) || ['vagabond', 'hero', 'warrior', 'bandit'];
    var inp = S.Input;
    var mx = inp.mouse.x, my = inp.mouse.y;
    var mouseMoved = Math.abs(mx - this.classMouseX) > 0.5 || Math.abs(my - this.classMouseY) > 0.5;
    if (mouseMoved) {
      this.classMouseX = mx;
      this.classMouseY = my;
    }

    var backBtn = S.HUD && S.HUD.CLASS_BACK_BTN;
    if (inp.mouse.leftHit && backBtn && mx >= backBtn.x && mx <= backBtn.x + backBtn.w && my >= backBtn.y && my <= backBtn.y + backBtn.h) {
      S.Audio.ui();
      this.toTitle();
      return;
    }

    var prevIdx = this.classSelectIndex;
    var cards = (S.HUD && S.HUD.CLASS_CARDS) || [];
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (mx >= c.x && mx <= c.x + c.w && my >= c.y && my <= c.y + c.h) {
        if (mouseMoved && this.classSelectIndex !== i) {
          this.classSelectIndex = i;
          this.selectedClassId = order[i] || c.id;
        }
        if (inp.mouse.leftHit) {
          if (prevIdx !== i) {
            this.classSelectIndex = i;
            this.selectedClassId = order[i] || c.id;
            S.Audio.ui();
            return;
          }
          if (this.classSelectT > 0.15) {
            this.startRun(null, order[i] || c.id);
            return;
          }
        }
      }
    }

    var confirmBtn = S.HUD && S.HUD.CLASS_CONFIRM_BTN;
    if (inp.mouse.leftHit && this.classSelectT > 0.15 && confirmBtn &&
        mx >= confirmBtn.x && mx <= confirmBtn.x + confirmBtn.w && my >= confirmBtn.y && my <= confirmBtn.y + confirmBtn.h) {
      this.startRun(null, order[this.classSelectIndex] || this.selectedClassId);
      return;
    }

    if (inp.justPressed('Escape')) {
      S.Audio.ui();
      this.toTitle();
      return;
    }
    if (inp.justPressed('KeyA') || inp.justPressed('ArrowLeft')) {
      this.classSelectIndex = (this.classSelectIndex + order.length - 1) % order.length;
      this.selectedClassId = order[this.classSelectIndex];
      S.Audio.ui();
    }
    if (inp.justPressed('KeyD') || inp.justPressed('ArrowRight')) {
      this.classSelectIndex = (this.classSelectIndex + 1) % order.length;
      this.selectedClassId = order[this.classSelectIndex];
      S.Audio.ui();
    }
    var digitKeys = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
    var numKeys = ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4'];
    for (var di = 0; di < order.length && di < 4; di++) {
      if (inp.justPressed(digitKeys[di]) || inp.justPressed(numKeys[di])) {
        this.classSelectIndex = di;
        this.selectedClassId = order[di];
        S.Audio.ui();
      }
    }
    if (this.classSelectT > 0.15 && (inp.justPressed('Enter') || inp.justPressed('Space') || inp.justPressed('KeyE'))) {
      this.startRun(null, order[this.classSelectIndex] || this.selectedClassId);
    }
  },

  separate: function () {
    var p = this.player;
    var actors = [];
    for (var i = 0; i < this.enemies.length; i++) if (!this.enemies[i].dead) actors.push(this.enemies[i]);
    if (this.boss && !this.boss.dead) {
      if (this.boss.members) {
        for (var bi = 0; bi < this.boss.members.length; bi++) {
          if (!this.boss.members[bi].dead) actors.push(this.boss.members[bi]);
        }
      } else {
        actors.push(this.boss);
      }
    }

    for (i = 0; i < actors.length; i++) {
      for (var j = i + 1; j < actors.length; j++) {
        var a = actors[i], b = actors[j];
        var dx = b.x - a.x, dy = b.y - a.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 0.001;
        var ov = a.r + b.r - d;
        if (ov > 0) {
          var nx = dx / d, ny = dy / d;
          S.World.moveCircle(a, -nx * ov * 0.5, -ny * ov * 0.5);
          S.World.moveCircle(b, nx * ov * 0.5, ny * ov * 0.5);
        }
      }
    }

    if (p && p.alive) {
      for (i = 0; i < actors.length; i++) {
        var e = actors[i];
        var dx2 = e.x - p.x, dy2 = e.y - p.y;
        var d2 = Math.sqrt(dx2 * dx2 + dy2 * dy2) || 0.001;
        var ov2 = e.r + p.r - d2;
        if (ov2 > 0) {
          var nx2 = dx2 / d2, ny2 = dy2 / d2;
          var heavy = (e === this.boss || (this.boss && this.boss.members && this.boss.members.indexOf(e) >= 0)) ? 0.92 : 0.62;
          S.World.moveCircle(p, -nx2 * ov2 * heavy, -ny2 * ov2 * heavy);
          S.World.moveCircle(e, nx2 * ov2 * (1 - heavy), ny2 * ov2 * (1 - heavy));
        }
      }
    }
  },

  playerHitArc: function (p, angle, range, arc, dmg, poiseDmg, hits) {
    var targets = this.enemies.slice();
    if (this.boss && !this.boss.dead) {
      if (this.boss.members) {
        for (var mi = 0; mi < this.boss.members.length; mi++) {
          var mm = this.boss.members[mi];
          if (!mm.dead && mm.active) targets.push(mm);
        }
      } else {
        targets.push(this.boss);
      }
    }
    for (var i = 0; i < targets.length; i++) {
      var t = targets[i];
      if (t.dead) continue;
      if (hits.indexOf(t) >= 0) continue;
      var d = S.dist(p.x, p.y, t.x, t.y);
      if (d > range + t.r) continue;
      var ang = Math.atan2(t.y - p.y, t.x - p.x);
      var slack = Math.atan2(t.r, Math.max(24, d));
      if (Math.abs(S.angDiff(ang, angle)) > arc / 2 + slack) continue;
      hits.push(t);
      var statusHook = p.getStatusProcHook ? p.getStatusProcHook(1) : null;
      t.takeDamage(dmg, poiseDmg, p.x, p.y, { statusHook: statusHook });
      this.hitstop = Math.max(this.hitstop, dmg >= 40 ? 0.07 : 0.035);
      S.Camera.shake(dmg >= 40 ? 5 : 2.4, 0.16);
      S.Audio.hit(dmg >= 40);
      var ix = t.x - Math.cos(ang) * t.r * 0.7;
      var iy = t.y - Math.sin(ang) * t.r * 0.7;
      S.fx.burst(ix, iy, 8, 'rgba(255,238,205,0.95)', 280, 1.8, 0.35);
    }
  },

  spawnProjectile: function (x, y, angle, speed, dmg, opts) {
    this.projectiles.push(new S.Projectile(x, y, angle, speed, dmg, opts));
  },

  spawnHazard: function (x, y, r, delay, dmg) {
    this.hazards.push(new S.Hazard(x, y, r, delay, dmg));
  },

  msg: function (text, style, dur) {
    style = style || 'normal';
    var d = dur || (style === 'area' || style === 'boss' ? 2.8 : 1.4);
    this.msgs.push({ text: text, style: style, t: 0, dur: d });
    if (this.msgs.length > 4) this.msgs.shift();
  },

  addFloater: function (x, y, text, color) {
    this.floaters.push({ x: x, y: y, text: text, color: color, t: 0 });
  },

  formatTime: function (t) {
    var m = Math.floor(t / 60);
    var s = Math.floor(t % 60);
    return m + ' 分 ' + (s < 10 ? '0' : '') + s + ' 秒';
  },

  /* ==================================================================
   *  主绘制入口
   * ================================================================== */
  draw: function () {
    var ctx = this.ctx;
    this.syncCanvasSize();
    ctx.setTransform(this.renderScaleX, 0, 0, this.renderScaleY, 0, 0);
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#05060a';
    ctx.fillRect(0, 0, S.W, S.H);

    if (this.state === 'title') {
      S.HUD.drawTitle(ctx, this);
    } else if (this.state === 'class_select') {
      S.HUD.drawClassSelect(ctx, this);
    } else if (!this.player) {
      S.HUD.drawTitle(ctx, this);
    } else if (this.state === 'victory' && this.victoryT >= 1.1) {
      S.HUD.drawOverlays(ctx, this);
    } else {
      var vp = this.getViewport ? this.getViewport() : { artW: 640, artH: 360, viewW: S.W, viewH: S.H };
      var viewW = vp.viewW || S.Camera.viewW || S.W;
      var viewH = vp.viewH || S.Camera.viewH || S.H;
      if (this.renderMode === 'pixel' && typeof Image !== 'undefined' && S.Renderer && S.Renderer.drawPixelFrame) {
        S.Renderer.drawPixelFrame(ctx, this, vp);
        ctx.setTransform(this.renderScaleX, 0, 0, this.renderScaleY, 0, 0);
        if (S.Renderer.drawWorldOverlay) S.Renderer.drawWorldOverlay(ctx, this);
      } else {
        var vsx = S.W / viewW;
        var vsy = S.H / viewH;
        ctx.save();
        if (Math.abs(vsx - 1) > 1e-6 || Math.abs(vsy - 1) > 1e-6) {
          ctx.scale(vsx, vsy);
        }
        var vecOpts = { viewW: viewW, viewH: viewH, ox: S.Camera.ox, oy: S.Camera.oy, pixel: false, overlaySplit: false };
        S.Renderer.drawWorld(ctx, this, vecOpts);
        S.Renderer.drawLighting(ctx, this, vecOpts);
        S.Renderer.drawScene(ctx, this, vecOpts);
        ctx.restore();
        ctx.setTransform(this.renderScaleX, 0, 0, this.renderScaleY, 0, 0);
      }

      if (this.player.alive && this.player.hp / this.player.hpMax < 0.32) {
        var pulse = 0.5 + Math.sin(this.time * 4.5) * 0.5;
        ctx.fillStyle = 'rgba(110,8,8,' + (0.08 + pulse * 0.1) + ')';
        ctx.fillRect(0, 0, S.W, S.H);
      }
      if (this.hurtFlash > 0.01) {
        ctx.fillStyle = 'rgba(120,6,6,' + this.hurtFlash * 0.22 + ')';
        ctx.fillRect(0, 0, S.W, S.H);
      }

      if (this.state !== 'victory') {
        S.HUD.drawHUD(ctx, this);
      }
      S.HUD.drawOverlays(ctx, this);
    }

    if (S.Debug && S.Debug.open && S.Debug.draw) {
      S.Debug.draw(ctx, this);
    }
  }
};

/* ---------------- 旧字段向后兼容代理（转发至 S.Game.run） ---------------- */
(function (g) {
  function proxyRunField(prop, backupProp, fallbackVal) {
    Object.defineProperty(g, prop, {
      enumerable: true,
      configurable: true,
      get: function () {
        if (this.run) return this.run[prop];
        return this[backupProp] !== undefined ? this[backupProp] : fallbackVal;
      },
      set: function (v) {
        if (this.run) this.run[prop] = v;
        else this[backupProp] = v;
      }
    });
  }
  proxyRunField('souls', '_souls', 0);
  proxyRunField('kills', '_kills', 0);
  proxyRunField('time', '_time', 0);
  proxyRunField('floor', '_floor', 1);
  proxyRunField('route', '_route', []);
  proxyRunField('seed', '_seed', 0);

  Object.defineProperty(g, 'cloudSword', {
    enumerable: true,
    configurable: true,
    get: function () {
      return !!(this.run && this.run.hasItem('cloud_sword'));
    },
    set: function (v) {
      if (!this.run) return;
      if (v) {
        if (!this.run.hasItem('cloud_sword')) this.run.addItem('cloud_sword');
      } else {
        if (this.run.hasItem('cloud_sword')) this.run.removeItem('cloud_sword');
      }
    }
  });
})(S.Game);

/* ---------------- 启动 ---------------- */
S.boot = function () {
  var canvas = document.getElementById('game');
  if (!canvas) return;
  if (typeof document !== 'undefined' && S.VERSION) {
    document.title = '灰烬余火 · Ashes Remain ' + S.versionLabel();
  }
  var startInit = function () { S.Game.init(canvas); };
  if (S.Sprites && S.Sprites.preload) {
    S.Sprites.preload(startInit);
  } else {
    startInit();
  }
};

if (!window.__SOULS_TEST__) {
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', S.boot);
  else S.boot();
}
