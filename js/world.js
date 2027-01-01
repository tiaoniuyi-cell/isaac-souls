/* =====================================================================
 *  灰烬余火 · ASHES REMAIN
 *  world.js —— 房间地牢生成 / 墙体几何 / 碰撞检测 / 房间内容元数据
 *
 *  说明：本模块只负责拓扑、几何、碰撞与房间内实体/装饰数据；
 *        所有 2.5D 建筑、地面纹理与特效绘制均由 renderer.js 负责。
 * ===================================================================== */
var S = (window.S = window.S || {});

S.World = {
  PITCH: 920,           /* 房间中心间距（含墙；室内 880×880） */
  WALL: 40,             /* 墙厚 */
  DOOR: 200,            /* 门洞宽度 */
  FLOOR_BASE_MIN: 2,    /* 第 n 层基础房间下限基准：min(MIN_ROOMS_CAP, FLOOR_BASE_MIN + n * FLOOR_STEP) */
  FLOOR_BASE_MAX: 4,    /* 第 n 层基础房间上限基准：min(MAX_ROOMS_CAP, FLOOR_BASE_MAX + n * FLOOR_STEP) */
  FLOOR_STEP: 2,        /* 每往下一层增加的基础房间数 */
  MIN_ROOMS_CAP: 12,    /* 深层基础房间数下限封顶 */
  MAX_ROOMS_CAP: 16,    /* 深层基础房间数上限封顶（特殊房间额外加 3 间） */
  MIN_ROOMS: 4,         /* 当前层基础房间下限 */
  MAX_ROOMS: 6,         /* 当前层基础房间上限 */
  SIDE_CHANCE: 0.5,     /* 每条边生成房间的基础概率 */
  floor: 1,
  biomeId: 'lothric',
  genId: 0,             /* 每次重新生成递增，供渲染缓存失效 */

  rooms: [],
  grid: Object.create(null),
  walls: [],
  posts: [],
  gates: [],
  torches: [],
  spawns: [],
  items: [],
  item: null,
  blessingPoint: null,

  playerStart: { x: 0, y: 0 },
  bossSpawn: { x: 0, y: 0 },
  bounds: { x0: 0, y0: 0, x1: 0, y1: 0 },

  startRoom: null,
  bossRoom: null,
  treasureRoom: null,
  shopRoom: null,

  DIRS: [
    { k: 'n', dx: 0, dy: -1, o: 's' },
    { k: 'e', dx: 1, dy: 0, o: 'w' },
    { k: 's', dx: 0, dy: 1, o: 'n' },
    { k: 'w', dx: -1, dy: 0, o: 'e' }
  ],

  init: function (floor, biomeId) {
    this.generate(floor || 1, biomeId || 'lothric');
  },

  /* 按层数 n（从 1 开始）计算本层基础房间（起始房 + 普通房，不含 3 间特殊房）的数量范围 */
  roomRange: function (floor) {
    var n = Math.max(1, Math.floor(floor || 1));
    var min = Math.min(this.MIN_ROOMS_CAP, this.FLOOR_BASE_MIN + n * this.FLOOR_STEP);
    var max = Math.min(this.MAX_ROOMS_CAP, this.FLOOR_BASE_MAX + n * this.FLOOR_STEP);
    if (min < 4) min = 4;
    if (max < min) max = min;
    return { min: min, max: max };
  },

  biome: function () {
    return S.Biomes ? S.Biomes.get(this.biomeId) : null;
  },

  /* ==================================================================
   *  房间生成
   * ================================================================== */
  key: function (gx, gy) { return gx + ',' + gy; },

  makeRoom: function (gx, gy, type) {
    var P = this.PITCH, H = this.WALL / 2;
    var b = this.biome();
    var names = b && b.roomNames ? b.roomNames : null;
    var room = {
      gx: gx,
      gy: gy,
      x0: gx * P + H,
      y0: gy * P + H,
      x1: (gx + 1) * P - H,
      y1: (gy + 1) * P - H,
      type: type || 'normal',
      name: (names && names[type || 'normal']) || '灰烬回廊',
      doors: { n: false, e: false, s: false, w: false },
      entryDir: null,
      links: [],
      dist: 0,
      visited: false,
      torches: [],
      enemies: [],
      decor: []
    };
    room.x = room.x0;
    room.y = room.y0;
    room.w = room.x1 - room.x0;
    room.h = room.y1 - room.y0;
    room.cx = (room.x0 + room.x1) / 2;
    room.cy = (room.y0 + room.y1) / 2;
    return room;
  },

  /* 一次随机的房间扩张尝试（类以撒 BFS + 严格 adj <= 1 无环树规则） */
  attempt: function (limit) {
    var cap = Math.max(1, limit || this.MAX_ROOMS);
    var mapRng = (S.RNG && S.RNG.stream) ? S.RNG.stream('map') : null;
    var rooms = [];
    var grid = Object.create(null);
    var start = this.makeRoom(0, 0, 'start');
    start.visited = true;
    rooms.push(start);
    grid[this.key(0, 0)] = start;

    var dirs = this.DIRS;
    var pass = 0;

    while (rooms.length < cap && pass < 8) {
      var queue = pass === 0 ? [start] : this.shuffle(rooms);
      var qi = 0;
      while (qi < queue.length && rooms.length < cap) {
        var room = queue[qi++];
        var order = this.shuffle(dirs);
        for (var i = 0; i < order.length && rooms.length < cap; i++) {
          var d = order[i];
          var nx = room.gx + d.dx;
          var ny = room.gy + d.dy;
          var k = this.key(nx, ny);
          if (grid[k]) continue;

          /* 以撒核心规则：候选格已有超过 1 个相邻房间时严格放弃，保持无环树拓扑 */
          var adj = 0;
          for (var j = 0; j < dirs.length; j++) {
            if (grid[this.key(nx + dirs[j].dx, ny + dirs[j].dy)]) adj++;
          }
          if (adj > 1) continue;
          if ((mapRng ? mapRng.float() : Math.random()) >= this.SIDE_CHANCE) continue;

          var nr = this.makeRoom(nx, ny, 'normal');
          rooms.push(nr);
          grid[k] = nr;
          queue.push(nr);
          this.connect(nr, d.o, room, d.k);
        }
      }
      pass++;
    }

    return { rooms: rooms, grid: grid, start: start };
  },

  connect: function (a, sideA, b, sideB) {
    if (a.doors[sideA]) return;
    a.doors[sideA] = true;
    b.doors[sideB] = true;
    a.links.push(b);
    b.links.push(a);
  },

  shuffle: function (arr) {
    var mapRng = (S.RNG && S.RNG.stream) ? S.RNG.stream('map') : null;
    if (mapRng) return mapRng.shuffle(arr);
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = out[i];
      out[i] = out[j];
      out[j] = t;
    }
    return out;
  },

  generate: function (floor, biomeId) {
    var n = Math.max(1, Math.floor(floor || 1));
    var mapRng = (S.RNG && S.RNG.stream) ? S.RNG.stream('map') : null;
    this.floor = n;
    if (biomeId) this.biomeId = biomeId;
    else if (!this.biomeId) this.biomeId = 'lothric';
    this.genId++;

    var range = this.roomRange(n);
    this.MIN_ROOMS = range.min;
    this.MAX_ROOMS = range.max;

    this.bossRoom = null;
    this.treasureRoom = null;
    this.shopRoom = null;
    this.gates = [];
    this.walls = [];
    this.posts = [];
    this.torches = [];
    this.spawns = [];
    this.items = [];
    this.item = null;
    this.blessingPoint = null;

    var target = mapRng ? mapRng.int(range.min, range.max) : S.randInt(range.min, range.max);
    var ok = false;
    for (var i = 0; i < 240; i++) {
      if (i > 0 && i % 20 === 0) target = mapRng ? mapRng.int(range.min, range.max) : S.randInt(range.min, range.max);
      var res = this.attempt(target);
      if (res.rooms.length < range.min || res.rooms.length > range.max) continue;
      this.rooms = res.rooms;
      this.grid = res.grid;
      this.startRoom = res.start;
      if (this.assignSpecial()) {
        ok = true;
        break;
      }
    }

    if (!ok) {
      var fallbackLen = S.clamp(target, range.min, range.max);
      if (fallbackLen < 4) fallbackLen = 4;
      var fbRooms = [];
      var fbGrid = Object.create(null);
      var fbStart = this.makeRoom(0, 0, 'start');
      fbStart.visited = true;
      fbRooms.push(fbStart);
      fbGrid[this.key(0, 0)] = fbStart;
      var prev = fbStart;
      for (var fx = 1; fx < fallbackLen; fx++) {
        var fr = this.makeRoom(fx, 0, 'normal');
        fbRooms.push(fr);
        fbGrid[this.key(fx, 0)] = fr;
        this.connect(fr, 'w', prev, 'e');
        prev = fr;
      }
      this.rooms = fbRooms;
      this.grid = fbGrid;
      this.startRoom = fbStart;
      this.assignSpecial();
    }

    this.computeBounds();
    this.buildWalls();
    this.placeContent();
  },

  /* 挂载三间单门死胡同特殊房：Boss 房 / 宝箱房 / 商店（实时单邻居且彼此不相邻） */
  assignSpecial: function () {
    var i, j, m, t;
    var base = this.rooms.slice();
    var start = this.startRoom;
    var b = this.biome();
    var names = b && b.roomNames ? b.roomNames : null;

    for (i = 0; i < base.length; i++) {
      base[i].dist = -1;
      base[i].type = base[i] === start ? 'start' : 'normal';
      base[i].name = base[i] === start
        ? ((names && names.start) || '起始房间')
        : ((names && names.normal) || '灰烬回廊');
    }
    this.bossRoom = null;
    this.treasureRoom = null;
    this.shopRoom = null;

    this.bfsDistances(start, base);

    var types = ['boss', 'treasure', 'shop'];
    for (t = 0; t < types.length; t++) {
      var type = types[t];
      var best = null;
      var bestScore = -1e9;

      for (i = 0; i < base.length; i++) {
        var room = base[i];
        for (j = 0; j < this.DIRS.length; j++) {
          var d = this.DIRS[j];
          var nx = room.gx + d.dx;
          var ny = room.gy + d.dy;
          var k = this.key(nx, ny);
          if (this.grid[k]) continue;

          var adj = 0;
          for (m = 0; m < this.DIRS.length; m++) {
            var dd = this.DIRS[m];
            if (this.grid[this.key(nx + dd.dx, ny + dd.dy)]) adj++;
          }
          if (adj !== 1) continue;
          if (this.touchesSpecial(nx, ny)) continue;

          var nonStartBonus = room === start ? -100 : 0;
          var score = room.dist * 10 + nonStartBonus;
          if (score > bestScore) {
            bestScore = score;
            best = { gx: nx, gy: ny, parent: room, dir: d };
          }
        }
      }

      if (!best) return false;

      var sroom = this.makeRoom(best.gx, best.gy, type);
      this.rooms.push(sroom);
      this.grid[this.key(best.gx, best.gy)] = sroom;
      this.connect(sroom, best.dir.o, best.parent, best.dir.k);
      sroom.entryDir = best.dir.o;

      if (type === 'boss') {
        sroom.name = (names && names.boss) || '王座厅';
        this.bossRoom = sroom;
      } else if (type === 'treasure') {
        sroom.name = (names && names.treasure) || '宝箱房';
        this.treasureRoom = sroom;
      } else {
        sroom.name = (names && names.shop) || '商店';
        this.shopRoom = sroom;
      }
    }

    this.bfsDistances(start, this.rooms);
    return true;
  },

  bfsDistances: function (start, list) {
    var i;
    for (i = 0; i < list.length; i++) list[i].dist = -1;
    start.dist = 0;
    var queue = [start];
    var qi = 0;
    while (qi < queue.length) {
      var r = queue[qi++];
      for (i = 0; i < r.links.length; i++) {
        var nb = r.links[i];
        if (nb.dist < 0) { nb.dist = r.dist + 1; queue.push(nb); }
      }
    }
    for (i = 0; i < list.length; i++) {
      if (list[i].dist < 0) list[i].dist = 99;
    }
  },

  touchesSpecial: function (gx, gy) {
    for (var i = 0; i < this.DIRS.length; i++) {
      var r = this.grid[this.key(gx + this.DIRS[i].dx, gy + this.DIRS[i].dy)];
      if (r && (r.type === 'boss' || r.type === 'treasure' || r.type === 'shop')) return true;
    }
    return false;
  },

  computeBounds: function () {
    var minGx = 1e9, maxGx = -1e9, minGy = 1e9, maxGy = -1e9;
    for (var i = 0; i < this.rooms.length; i++) {
      var r = this.rooms[i];
      if (r.gx < minGx) minGx = r.gx;
      if (r.gx > maxGx) maxGx = r.gx;
      if (r.gy < minGy) minGy = r.gy;
      if (r.gy > maxGy) maxGy = r.gy;
    }
    if (minGx > maxGx) { minGx = maxGx = 0; minGy = maxGy = 0; }
    var P = this.PITCH, H = this.WALL / 2;
    this.bounds = {
      x0: minGx * P - H,
      y0: minGy * P - H,
      x1: (maxGx + 1) * P + H,
      y1: (maxGy + 1) * P + H
    };
  },

  /* ==================================================================
   *  墙体与拐角柱（严丝合缝，零重叠零漏缝）
   * ================================================================== */
  buildWalls: function () {
    this.walls = [];
    this.posts = [];
    var i, P = this.PITCH, H = this.WALL / 2;

    for (i = 0; i < this.rooms.length; i++) {
      var r = this.rooms[i];
      this.addSideWall(r, 'e');
      this.addSideWall(r, 's');
      if (!this.grid[this.key(r.gx - 1, r.gy)]) this.addSideWall(r, 'w');
      if (!this.grid[this.key(r.gx, r.gy - 1)]) this.addSideWall(r, 'n');
    }

    var minGx = 1e9, maxGx = -1e9, minGy = 1e9, maxGy = -1e9;
    for (i = 0; i < this.rooms.length; i++) {
      var rr = this.rooms[i];
      if (rr.gx < minGx) minGx = rr.gx;
      if (rr.gx > maxGx) maxGx = rr.gx;
      if (rr.gy < minGy) minGy = rr.gy;
      if (rr.gy > maxGy) maxGy = rr.gy;
    }
    for (var gx = minGx; gx <= maxGx + 1; gx++) {
      for (var gy = minGy; gy <= maxGy + 1; gy++) {
        if (this.grid[this.key(gx - 1, gy - 1)] || this.grid[this.key(gx, gy - 1)] ||
            this.grid[this.key(gx - 1, gy)] || this.grid[this.key(gx, gy)]) {
          this.posts.push({ x: gx * P - H, y: gy * P - H, w: this.WALL, h: this.WALL });
        }
      }
    }
  },

  addSideWall: function (room, side) {
    var P = this.PITCH, W = this.WALL, H = W / 2, D = this.DOOR;
    var open = room.doors[side];

    if (side === 'e' || side === 'w') {
      var bx = (side === 'e' ? room.gx + 1 : room.gx) * P;
      var wy0 = room.gy * P;
      var wy1 = (room.gy + 1) * P;
      if (open) {
        var c = room.gy * P + P / 2;
        this.pushWall(bx - H, wy0 + H, W, (c - D / 2) - (wy0 + H));
        this.pushWall(bx - H, c + D / 2, W, (wy1 - H) - (c + D / 2));
      } else {
        this.pushWall(bx - H, wy0 + H, W, (wy1 - H) - (wy0 + H));
      }
      return;
    }

    var by = (side === 's' ? room.gy + 1 : room.gy) * P;
    var wx0 = room.gx * P + H;
    var wx1 = (room.gx + 1) * P - H;
    if (open) {
      var cx = room.gx * P + P / 2;
      this.pushWall(wx0, by - H, (cx - D / 2) - wx0, W);
      this.pushWall(cx + D / 2, by - H, wx1 - (cx + D / 2), W);
    } else {
      this.pushWall(wx0, by - H, wx1 - wx0, W);
    }
  },

  pushWall: function (x, y, w, h) {
    if (w <= 0 || h <= 0) return;
    var seed = ((x * 73856093) ^ (y * 19349663) ^ (w * 83492791) ^ (h * 49979687)) | 0;
    var R = S.mulberry32(seed);
    var notches = [];
    for (var i = 0; i < 4; i++) {
      if (R() < 0.65) {
        var rx = 2.0 + R() * 5.0;
        var ry = 1.6 + R() * 3.4;
        var padX = Math.min(w * 0.45, rx + 3);
        var padY = Math.min(h * 0.45, ry + 3);
        notches.push({
          x: padX + R() * Math.max(1, w - padX * 2),
          y: y + padY + R() * Math.max(1, h - padY * 2),
          rx: rx,
          ry: ry,
          rot: R() * 3
        });
      }
    }
    this.walls.push({ x: x, y: y, w: w, h: h, notches: notches });
  },

  doorRect: function (room, side) {
    var P = this.PITCH, H = this.WALL / 2, D = this.DOOR;
    if (side === 'e' || side === 'w') {
      var bx = (side === 'e' ? room.gx + 1 : room.gx) * P;
      var c = room.gy * P + P / 2;
      return { x: bx - H, y: c - D / 2, w: this.WALL, h: D };
    }
    var by = (side === 's' ? room.gy + 1 : room.gy) * P;
    var cx = room.gx * P + P / 2;
    return { x: cx - D / 2, y: by - H, w: D, h: this.WALL };
  },

  sealRoom: function (room) {
    this.gates = [];
    if (!room) return;
    for (var i = 0; i < this.DIRS.length; i++) {
      var k = this.DIRS[i].k;
      if (room.doors[k]) this.gates.push(this.doorRect(room, k));
    }
  },

  unsealAll: function () {
    this.gates = [];
  },

  /* ==================================================================
   *  房间内容（火把 / 装饰元数据 / 敌人 / 宝箱房云剑）
   * ================================================================== */
  placeContent: function () {
    var mapRng = (S.RNG && S.RNG.stream) ? S.RNG.stream('map') : null;
    var lootRng = (S.RNG && S.RNG.stream) ? S.RNG.stream('loot') : null;
    var start = this.startRoom;
    this.playerStart = { x: start.cx, y: start.cy };
    this.bossSpawn = this.bossRoom
      ? { x: this.bossRoom.cx, y: this.bossRoom.cy }
      : { x: start.cx, y: start.cy };

    this.torches = [];
    this.spawns = [];

    for (var i = 0; i < this.rooms.length; i++) {
      var r = this.rooms[i];
      var seed = mapRng
        ? mapRng.int(1, 0x7fffffff)
        : (((r.gx * 92837111) ^ (r.gy * 689287499) ^ (this.genId * 2654435761)) | 0);
      var R = S.mulberry32(seed);

      if (r.type === 'boss') {
        /* 王座厅四角燃起四座仪式火盆 */
        r.torches = [
          { x: r.x0 + 54, y: r.y0 + 54 },
          { x: r.x1 - 54, y: r.y0 + 54 },
          { x: r.x0 + 54, y: r.y1 - 54 },
          { x: r.x1 - 54, y: r.y1 - 54 }
        ];
        this.torches.push(r.torches[0], r.torches[1], r.torches[2], r.torches[3]);
      } else {
        var t1 = { x: r.x0 + 48, y: r.y0 + 48 };
        var t2 = { x: r.x1 - 48, y: r.y1 - 48 };
        if (R() < 0.5) {
          t1 = { x: r.x1 - 48, y: r.y0 + 48 };
          t2 = { x: r.x0 + 48, y: r.y1 - 48 };
        }
        r.torches = [t1, t2];
        this.torches.push(t1, t2);
      }

      r.decor = this.makeDecor(r, R);
      r.enemies = [];

      if (r.type === 'normal') {
        this.makeEnemies(r, R);
        r.cleared = false;
      }
      for (var j = 0; j < r.enemies.length; j++) {
        var e = r.enemies[j];
        this.spawns.push({ type: e.type, x: e.x, y: e.y, room: r });
      }
    }

    /* 宝箱房八角藏宝台中心附近从 'treasure' 池抽取道具或回退生成通用台座 */
    this.items = [];
    this.item = null;
    this.blessingPoint = null;
    if (this.treasureRoom) {
      var tr = this.treasureRoom;
      var px = tr.cx + (lootRng ? lootRng.range(-32, 32) : (Math.random() * 2 - 1) * 32);
      var py = tr.cy + (lootRng ? lootRng.range(-32, 32) : (Math.random() * 2 - 1) * 32);
      var ped = null;
      if (S.Pools && S.Pools.draw) {
        var drawn = S.Pools.draw('treasure', { rng: lootRng });
        if (drawn) {
          ped = {
            type: 'item',
            itemId: drawn.id,
            kind: drawn.kind,
            name: drawn.name.zh,
            desc: drawn.desc.zh,
            icon: drawn.icon,
            x: px,
            y: py,
            taken: false,
            room: tr
          };
        } else {
          ped = {
            type: 'souls',
            amount: 50,
            name: '余魂残渣',
            desc: '凝聚的微弱余魂（+50 魂）',
            x: px,
            y: py,
            taken: false,
            room: tr
          };
        }
      } else {
        ped = {
          type: 'item',
          itemId: 'cloud_sword',
          kind: 'passive',
          name: '云剑',
          desc: '出刀时格挡面前来袭近战，并将敌人击飞。',
          icon: 'cloud_sword',
          x: px,
          y: py,
          taken: false,
          room: tr
        };
      }
      this.items = [ped];
      this.item = ped;
    }

    /* 商店房中央放置赐福点 */
    if (this.shopRoom) {
      this.blessingPoint = {
        x: this.shopRoom.cx,
        y: this.shopRoom.cy,
        room: this.shopRoom,
        r: 22
      };
    } else {
      this.blessingPoint = null;
    }
  },

  makeEnemies: function (room, R) {
    var mapRng = (S.RNG && S.RNG.stream) ? S.RNG.stream('map') : null;
    var d = room.dist;
    var count;
    if (d <= 1) count = 1;
    else if (d <= 3) count = R() < 0.55 ? 2 : 1;
    else count = R() < 0.6 ? 3 : 2;

    var pool = ['hollow'];
    if (d >= 2) pool.push('hollow', 'archer');
    if (d >= 4) pool.push('elite');
    if (d >= 6) pool.push('elite', 'archer');

    for (var i = 0; i < count; i++) {
      var type = pool[mapRng ? mapRng.int(0, pool.length - 1) : S.randInt(0, pool.length - 1)];
      var pos = this.randomPoint(room, R, 140);
      room.enemies.push({ type: type, x: pos.x, y: pos.y });
    }
  },

  randomPoint: function (room, R, margin) {
    margin = Math.min(margin, room.w / 2 - 60);
    return {
      x: room.x0 + margin + R() * (room.w - margin * 2),
      y: room.y0 + margin + R() * (room.h - margin * 2)
    };
  },

  makeDecor: function (room, R) {
    var list = [];
    var n = 8 + Math.floor(R() * 6);
    for (var i = 0; i < n; i++) {
      var kind = R();
      var x = room.x0 + 46 + R() * (room.w - 92);
      var y = room.y0 + 46 + R() * (room.h - 92);
      if (kind < 0.36) {
        list.push({ type: 'stain', x: x, y: y, rx: 22 + R() * 68, ry: 14 + R() * 38, rot: R() * 3, a: 0.10 + R() * 0.16 });
      } else if (kind < 0.62) {
        list.push({ type: 'rubble', x: x, y: y, n: 2 + Math.floor(R() * 4), seed: Math.floor(R() * 1e6) });
      } else if (kind < 0.84) {
        list.push({ type: 'puddle', x: x, y: y, rx: 20 + R() * 52, ry: 12 + R() * 30, rot: R() * 3, seed: Math.floor(R() * 1e6) });
      } else {
        list.push({ type: 'blood', x: x, y: y });
      }
    }
    if (room.type === 'boss') list.push({ type: 'sigil', x: room.cx, y: room.cy });
    return list;
  },

  /* ==================================================================
   *  查询 / 碰撞
   * ================================================================== */
  roomAt: function (x, y) {
    var P = this.PITCH;
    var gx = Math.floor(x / P);
    var gy = Math.floor(y / P);
    var r = this.grid[this.key(gx, gy)];
    if (!r) return null;
    if (x < r.x0 || x > r.x1 || y < r.y0 || y > r.y1) return null;
    return r;
  },

  circleHitsWall: function (x, y, r) {
    var walls = this.walls;
    for (var i = 0; i < walls.length; i++) {
      if (S.circleRect(x, y, r, walls[i])) return true;
    }
    var gs = this.gates;
    for (i = 0; i < gs.length; i++) {
      if (S.circleRect(x, y, r, gs[i])) return true;
    }
    return false;
  },

  pointInWall: function (x, y, pad) {
    pad = pad || 0;
    var walls = this.walls;
    for (var i = 0; i < walls.length; i++) {
      var w = walls[i];
      if (x > w.x - pad && x < w.x + w.w + pad && y > w.y - pad && y < w.y + w.h + pad) return true;
    }
    var gs = this.gates;
    for (i = 0; i < gs.length; i++) {
      var g = gs[i];
      if (x > g.x - pad && x < g.x + g.w + pad && y > g.y - pad && y < g.y + g.h + pad) return true;
    }
    return false;
  },

  pointInRoom: function (room, x, y, pad) {
    pad = pad || 0;
    return x > room.x0 + pad && x < room.x1 - pad && y > room.y0 + pad && y < room.y1 - pad;
  },

  nearDoor: function (room, x, y, pad) {
    if (!room) return false;
    for (var i = 0; i < this.DIRS.length; i++) {
      var k = this.DIRS[i].k;
      if (!room.doors[k]) continue;
      var g = this.doorRect(room, k);
      if (x > g.x - pad && x < g.x + g.w + pad && y > g.y - pad && y < g.y + g.h + pad) return true;
    }
    return false;
  },

  eject: function (ent, maxR, bx, by) {
    if (ent.dead) return false;
    if (!this.circleHitsWall(ent.x, ent.y, ent.r)) return false;
    maxR = maxR || 320;
    var hasBias = bx !== undefined && by !== undefined;
    var base = hasBias ? Math.atan2(by - ent.y, bx - ent.x) : 0;
    var passes = hasBias ? 2 : 1;

    for (var pass = 0; pass < passes; pass++) {
      for (var d = 5; d <= maxR; d += 5) {
        for (var i = 0; i < 24; i++) {
          var a = i / 24 * S.TAU;
          if (hasBias && pass === 0 && Math.abs(S.angDiff(a, base)) > Math.PI / 2) continue;
          var x = ent.x + Math.cos(a) * d;
          var y = ent.y + Math.sin(a) * d;
          if (!this.circleHitsWall(x, y, ent.r)) {
            ent.x = x;
            ent.y = y;
            ent.vx = 0;
            ent.vy = 0;
            return true;
          }
        }
      }
    }
    return false;
  },

  moveCircle: function (ent, dx, dy) {
    var steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 7);
    if (steps < 1) steps = 1;
    var sx = dx / steps, sy = dy / steps;
    var movedX = 0, movedY = 0;
    for (var i = 0; i < steps; i++) {
      if (sx && !this.circleHitsWall(ent.x + sx, ent.y, ent.r)) { ent.x += sx; movedX += sx; }
      if (sy && !this.circleHitsWall(ent.x, ent.y + sy, ent.r)) { ent.y += sy; movedY += sy; }
    }
    ent.blocked = Math.abs(movedX) < Math.abs(dx) * 0.35 && Math.abs(movedY) < Math.abs(dy) * 0.35;
    return ent;
  },

  tileHash: function (tx, ty) {
    var h = (Math.imul(tx, 374761393) + Math.imul(ty, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
};
