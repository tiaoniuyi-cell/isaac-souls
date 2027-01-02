/* 无头冒烟测试：用假的 canvas/DOM 跑完整游戏循环，覆盖 7 模块架构、9 大魂系地图分支与双结局 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

/* ---------------- DOM 桩 ---------------- */
function makeGradient() {
  return { addColorStop() {} };
}

function makeCtx(canvas) {
  const gradient = makeGradient();
  const store = {};
  return new Proxy(store, {
    get(t, prop) {
      if (prop in t) return t[prop];
      if (prop === 'measureText') return (s) => ({ width: String(s).length * 9 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient' || prop === 'createPattern') return () => gradient;
      if (prop === 'canvas') return canvas;
      return () => undefined;
    },
    set(t, prop, value) {
      t[prop] = value;
      return true;
    }
  });
}

function makeCanvas() {
  const canvas = {
    width: 0,
    height: 0,
    style: {},
    addEventListener() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 720 }; }
  };
  const ctx = makeCtx(canvas);
  canvas.getContext = () => ctx;
  return canvas;
}

global.window = global;
global.document = {
  readyState: 'complete',
  createElement(tag) {
    if (tag === 'canvas') return makeCanvas();
    return { style: {}, addEventListener() {}, appendChild() {} };
  },
  getElementById() { return makeCanvas(); },
  addEventListener() {}
};
global.addEventListener = () => {};
global.requestAnimationFrame = () => 0;
global.performance = { now: () => Date.now() };

global.__SOULS_TEST__ = true;

/* ---------------- 载入全部 13 个模块 ---------------- */
const MODULES = ['core.js', 'content.js', 'effects.js', 'blessing.js', 'biomes.js', 'world.js', 'assets.js', 'sprites.js', 'renderer.js', 'entities.js', 'hud.js', 'game.js', 'debug.js'];
for (const f of MODULES) {
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), { filename: f });
}

const S = global.S;
const W = S.World;
const B = S.Biomes;
const game = S.Game;

let failures = 0;
function assert(cond, msg) {
  if (!cond) {
    failures++;
    console.error('  ✗ ' + msg);
  } else {
    console.log('  ✓ ' + msg);
  }
}

function frame(n, fn) {
  for (let i = 0; i < n; i++) {
    if (fn) fn(i);
    game.update(1 / 60);
    game.draw();
    S.Input.endFrame();
  }
}

function aimAt(x, y) {
  S.Input.mouse.x = S.clamp(x - S.Camera.ox, 0, S.W);
  S.Input.mouse.y = S.clamp(y - S.Camera.oy, 0, S.H);
}

function clearKeys() {
  for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight']) S.Input.keys[k] = false;
}

function steer(p, tx, ty) {
  const dx = tx - p.x, dy = ty - p.y;
  S.Input.keys['KeyD'] = dx > 25;
  S.Input.keys['KeyA'] = dx < -25;
  S.Input.keys['KeyS'] = dy > 25;
  S.Input.keys['KeyW'] = dy < -25;
}

function finite(v) { return typeof v === 'number' && isFinite(v); }

function doorsOf(room) {
  return W.DIRS.filter(d => room.doors[d.k]).map(d => d.k);
}

function gridAdjCount(room) {
  let c = 0;
  for (const d of W.DIRS) {
    if (W.grid[W.key(room.gx + d.dx, room.gy + d.dy)]) c++;
  }
  return c;
}

function hasNoDoorlessAdjacentWall() {
  for (const r of W.rooms) {
    for (const d of W.DIRS) {
      const nb = W.grid[W.key(r.gx + d.dx, r.gy + d.dy)];
      if (nb && (r.doors[d.k] !== true || nb.doors[d.o] !== true || r.links.indexOf(nb) < 0)) {
        return false;
      }
    }
  }
  return true;
}

function putPlayerIn(room, dx, dy) {
  const p = game.player;
  p.x = room.cx + (dx || 0);
  p.y = room.cy + (dy || 0);
  p.dead = false;
  p.hp = p.hpMax;
  p.st = p.stMax;
  p.state = 'idle';
  p.t = 0;
  p.vx = 0;
  p.vy = 0;
  p.attack = null;
  p.riposteTarget = null;
  game.currentRoom = room;
  S.Camera.snap(p.x, p.y, game.bounds());
}

function killRoom(room) {
  for (const e of game.enemies) {
    if (!e.dead && e.room === room) e.takeDamage(99999, 99, e.x - 30, e.y, {});
  }
}

function killCurrentBoss() {
  const br = W.bossRoom;
  putPlayerIn(br, -140, 0);
  game.bossActive = true;
  game.boss.active = true;
  game.boss.hp = 5;
  game.player.invuln = 1;
  const ang = Math.atan2(game.boss.y - game.player.y, game.boss.x - game.player.x);
  game.playerHitArc(game.player, ang, 220, 2.5, 50, 50, []);
  frame(20, () => { game.player.invuln = 1; });
}

try {
  const canvas = document.createElement('canvas');
  game.init(canvas);
  /* 旧有 Boss 相关测试固定使用灰烬之王；雷公电母在专用测试组中单独强制 */
  game.forceBossKind = 'ash';

  console.log('【版本号与模块化结构】');
  assert(typeof S.VERSION === 'string' && /^\d+\.\d+\.\d+$/.test(S.VERSION),
    '版本号符合 SemVer 格式（' + S.VERSION + '）');
  assert(S.VERSION === '0.8.0', '当前发布版本号为 0.8.0（' + S.VERSION + '）');
  assert(typeof S.VERSION_DATE === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(S.VERSION_DATE),
    '版本日期格式正确（' + S.VERSION_DATE + '）');
  assert(S.VERSION_DATE === '2027-01-02', '版本日期为 2027-01-02（' + S.VERSION_DATE + '）');
  assert(S.versionLabel() === 'v0.8.0' && S.versionLabel() === 'v' + S.VERSION,
    '版本显示标签为 v0.8.0（' + S.versionLabel() + '）');
  const changelogPath = path.join(ROOT, 'CHANGELOG.md');
  const changelogText = fs.existsSync(changelogPath) ? fs.readFileSync(changelogPath, 'utf8') : '';
  assert(changelogText.indexOf('## [v0.7.0]') >= 0 && changelogText.indexOf('## [v' + S.VERSION + ']') >= 0,
    'CHANGELOG.md 包含当前版本条目（v' + S.VERSION + '）');
  assert(S.Biomes && S.World && S.Renderer && S.HUD && S.Game && S.Player && S.Boss,
    '全部核心旧模块正确挂载至 window.S');
  assert(S.RNG && S.Content && S.Pools && S.Mods && S.Events && S.Run && S.Debug,
    '全部 v0.4.0 新增底层模块（RNG / Content / Pools / Mods / Events / Run / Debug）正确挂载至 window.S');
  assert(S.Blessing && S.Difficulty && S.ConsumableConfig,
    '全部 v0.5.0 新增模块（Blessing / Difficulty / ConsumableConfig）正确挂载至 window.S');
  assert(!fs.existsSync(path.join(ROOT, 'js', 'main.js')), '已清理旧版单体 js/main.js');

  console.log('【九大魂系经典地图配置】');
  const expectedNames = {
    lothric: '洛斯里克高墙',
    blighttown: '病村',
    siofra: '希芙拉河',
    irithyll: '冷冽谷的伊鲁席尔',
    iron_keep: '熔铁城',
    anor_londo: '亚诺尔隆德',
    ash_lake: '灰烬湖',
    untended_graves: '无主墓地',
    kiln: '初始火炉'
  };
  const allBiomes = B.all();
  assert(allBiomes.length === 9, '共注册 9 大经典地图（' + allBiomes.length + '）');
  assert(Object.keys(expectedNames).every(id => B.get(id).name === expectedNames[id]),
    '9 大地图中文命名与约定完全一致');
  assert(allBiomes.every(b => b.palette && b.palette.voidStyle && b.palette.floorStyle && b.palette.wallStyle && b.palette.torchStyle && b.palette.weather),
    '全部 9 大地图均具备完整视觉配色、建筑、灯火与天气配置');
  assert(B.get('lothric').next.join(',') === 'blighttown,siofra', '第 1 层洛斯里克高墙分支指向病村与希芙拉河');
  assert(B.get('blighttown').next.join(',') === 'irithyll,iron_keep' && B.get('siofra').next.join(',') === 'irithyll,iron_keep',
    '第 2 层双分支均通往冷冽谷的伊鲁席尔与熔铁城');
  assert(B.get('irithyll').next.join(',') === 'anor_londo' && B.get('iron_keep').next.join(',') === 'anor_londo',
    '第 3 层双分支均汇合至第 4 层亚诺尔隆德');
  assert(B.get('anor_londo').next.join(',') === 'ash_lake,kiln,untended_graves',
    '第 4 层亚诺尔隆德同时开启灰烬湖、初始火炉、无主墓地三门');
  assert(B.get('ash_lake').isSecret && B.get('untended_graves').isSecret, '灰烬湖与无主墓地标记为秘境');
  assert(B.get('ash_lake').next.join(',') === 'kiln' && B.get('untended_graves').next.join(',') === 'kiln',
    '双秘境击败 Boss 后均直通初始火炉');
  assert(B.get('kiln').isFinale && B.get('kiln').next.length === 0, '初始火炉为第 5 层终焉关卡');

  console.log('【地图生成规则】');
  const r1 = W.roomRange(1);
  assert(W.floor === 1 && W.biomeId === 'lothric', '初始生成为第 1 层洛斯里克高墙');
  assert(W.MIN_ROOMS === r1.min && W.MAX_ROOMS === r1.max,
    '第 1 层基础房间范围与 roomRange(1) 一致（' + r1.min + '~' + r1.max + '）');
  assert(W.rooms.length >= r1.min + 3 && W.rooms.length <= r1.max + 3,
    '第 1 层总房间数量在 ' + (r1.min + 3) + '~' + (r1.max + 3) + ' 之间（' + W.rooms.length + '）');
  assert(W.bossRoom && W.treasureRoom && W.shopRoom, '宝箱房 / 商店 / Boss 房都已生成');
  assert(W.bossRoom !== W.startRoom && W.treasureRoom !== W.startRoom && W.shopRoom !== W.startRoom,
    '特殊房间不是起始房间');
  assert(W.bossRoom !== W.treasureRoom && W.bossRoom !== W.shopRoom && W.treasureRoom !== W.shopRoom,
    '三个特殊房间互不相同');
  assert(W.bossRoom.type === 'boss' && W.treasureRoom.type === 'treasure' && W.shopRoom.type === 'shop',
    '特殊房间类型正确');
  assert(W.rooms.every(r => Math.abs(r.w - r.h) < 1e-6 && Math.abs(r.w - (W.PITCH - W.WALL)) < 1e-6),
    '所有房间都是相同大小的正方形');

  const specials = [W.bossRoom, W.treasureRoom, W.shopRoom];
  assert(specials.every(r => doorsOf(r).length === 1), '三间特殊房都只开一扇门');
  assert(specials.every(r => gridAdjCount(r) === 1), '三间特殊房在网格上均仅有 1 个正交相邻房间');
  assert(specials.every(r => r.links.length === 1 && specials.indexOf(r.links[0]) < 0),
    '特殊房只和一间普通房相连');
  assert(specials.every(r => !r.links.some(nb => specials.indexOf(nb) >= 0)), '特殊房间之间不相连');

  const treasureIds = ['cloud_sword', 'ender_sword', 'coulomb_law'];
  assert(W.item && W.item.type === 'item' && treasureIds.indexOf(W.item.itemId) >= 0 && !W.item.taken,
    '宝箱房里刷出了道具（' + (W.item && W.item.itemId) + '）');
  assert(W.item.x > W.treasureRoom.x0 && W.item.x < W.treasureRoom.x1 &&
    W.item.y > W.treasureRoom.y0 && W.item.y < W.treasureRoom.y1, '云剑在宝箱房内部');
  assert(!W.circleHitsWall(W.item.x, W.item.y, 12), '云剑不在墙里');

  assert(W.rooms.every(r => r === W.startRoom || doorsOf(r).length > 0), '每个房间至少有一扇门');
  let doorPairOk = true;
  for (const r of W.rooms) {
    for (const d of W.DIRS) {
      if (!r.doors[d.k]) continue;
      const nb = W.grid[(r.gx + d.dx) + ',' + (r.gy + d.dy)];
      if (!nb || !nb.doors[d.o]) doorPairOk = false;
    }
  }
  assert(doorPairOk, '相邻房间之间的门成对出现');
  assert(hasNoDoorlessAdjacentWall(), '网格上任意正交相邻房间之间均存在双向门与连通关系（无无门贴墙）');

  const seen = new Set([W.startRoom]);
  const q = [W.startRoom];
  while (q.length) {
    const r = q.pop();
    for (const nb of r.links) if (!seen.has(nb)) { seen.add(nb); q.push(nb); }
  }
  assert(seen.size === W.rooms.length, '所有房间都走得到（' + seen.size + '/' + W.rooms.length + '）');

  assert(!W.circleHitsWall(W.playerStart.x, W.playerStart.y, 19), '玩家出生点不在墙里');
  assert(!W.bonfire, '出生点没有篝火');
  assert(!W.circleHitsWall(W.bossSpawn.x, W.bossSpawn.y, 42), 'Boss 出生点不在墙里');
  assert(W.spawns.length > 0, '房间里生成了敌人（' + W.spawns.length + '）');
  assert(W.spawns.every(sp => !W.circleHitsWall(sp.x, sp.y, 24)), '所有敌人出生点不在墙里');

  let doorOpen = true;
  for (const r of W.rooms) {
    for (const k of doorsOf(r)) {
      const g = W.doorRect(r, k);
      if (W.circleHitsWall(g.x + g.w / 2, g.y + g.h / 2, 30)) doorOpen = false;
    }
  }
  assert(doorOpen, '每个门洞都能通行');

  let sealed = true;
  for (const r of W.rooms) {
    const hw = W.WALL / 2;
    const probes = [
      { x: r.x0 - hw, y: r.cy }, { x: r.x1 + hw, y: r.cy },
      { x: r.cx, y: r.y0 - hw }, { x: r.cx, y: r.y1 + hw }
    ];
    for (const pr of probes) {
      if (!W.pointInWall(pr.x, pr.y, 0) && !r.doors[
        pr.x < r.x0 ? 'w' : (pr.x > r.x1 ? 'e' : (pr.y < r.y0 ? 'n' : 's'))
      ]) sealed = false;
    }
  }
  assert(sealed, '房间四边都有墙（或门）封住');

  S.Camera.snap(500, 500, { x0: 0, y0: 0, x1: 900, y1: 900 });
  assert(Math.abs(S.Camera.x - (0 + 900 - S.W) / 2) < 0.01, '小地牢里摄像机横向居中');

  console.log('【标题界面与出身选择】');
  assert(game.state === 'title', '初始状态为 title');
  frame(30);
  S.Input.anyPressed = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'class_select', '按键后进入出身选择界面 class_select');
  assert(game.classSelectT === 0, '进入 class_select 时重置防误触计时器');
  S.Input.pressed['Enter'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'class_select', 'classSelectT <= 0.15 时按 Enter 不会误确认开局');
  frame(12); // > 0.15s
  S.Input.pressed['KeyD'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.selectedClassId === 'hero', '按 D 切换出身至勇者（hero）');
  S.Input.pressed['Digit1'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.selectedClassId === 'vagabond', '按数字键 1 切回流浪骑士（vagabond）');
  S.Input.pressed['Enter'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'play', '计时达标后按 Enter 进入 play');
  assert(game.biomeId === 'lothric' && game.floor === 1, '新局从第 1 层洛斯里克高墙开始');
  assert(game.player && game.player.classId === 'vagabond', '玩家应用所选出身（vagabond）');
  assert(game.cloudSword === false, '出身无初始装备差异（cloudSword === false）');
  assert(game.banner && game.banner.title === '洛斯里克高墙', '入场触发区域横幅');
  assert(game.player && game.enemies.length === W.spawns.length, '玩家与 ' + W.spawns.length + ' 个敌人已生成');
  assert(game.currentRoom === W.startRoom, '开局在起始房间');
  assert(game.enemies.every(e => e.room), '敌人绑定了所属房间');

  console.log('【近战循环】');
  const target = game.enemies[0];
  putPlayerIn(target.room, 60, 60);
  const hp0 = target.hp;

  frame(900, (i) => {
    const p = game.player;
    const e = game.enemies[0];
    if (game.state === 'dead') {
      if (game.deadT > 1.3) S.Input.anyPressed = true;
      return;
    }
    p.invuln = 1;
    if (!e.dead) aimAt(e.x, e.y);
    else aimAt(p.x + Math.cos(p.face) * 100, p.y + Math.sin(p.face) * 100);

    S.Input.keys['KeyW'] = e.dead ? true : (Math.floor(i / 60) % 2 === 0);
    S.Input.keys['KeyD'] = false;
    if (i % 12 === 0) S.Input.mouse.leftHit = true;
    if (i % 55 === 0) S.Input.mouse.rightHit = true;
    if (i % 110 === 0) S.Input.pressed['Space'] = true;
    if (i % 160 === 0) S.Input.keys['ShiftLeft'] = true;
    else if (i % 60 === 0) S.Input.keys['ShiftLeft'] = false;
  });
  assert(finite(game.player.x) && finite(game.player.y), '玩家坐标有效');
  assert(game.enemies[0].dead || game.enemies[0].hp < hp0, '对敌人造成了伤害');
  assert(game.kills >= 0 && game.souls >= 0, '击杀与魂计数正常');

  game.player.invuln = 0;
  game.player.hp = game.player.hpMax;
  game.player.state = 'idle';
  game.player.vx = 0;
  game.player.vy = 0;
  const hpBefore = game.player.hp;
  game.player.takeDamage(15, game.player.x + 30, game.player.y, {});
  assert(game.player.hp < hpBefore, '敌人攻击能对玩家造成伤害');
  assert(game.player.vx < 0, '受击击退方向远离攻击者（vx=' + game.player.vx.toFixed(1) + '）');

  console.log('【格挡方向与保持举盾】');
  game.player.invuln = 0;
  game.player.hp = game.player.hpMax;
  game.player.st = game.player.stMax;
  game.player.state = 'guard';
  game.player.parryT = 0;
  game.player.face = 0;
  game.player.vx = 0;
  game.player.vy = 0;
  const hpBlockBefore = game.player.hp;
  game.player.takeDamage(20, game.player.x + 30, game.player.y, {});
  assert(game.player.hp < hpBlockBefore && game.player.hp > hpBlockBefore - 10, '成功格挡大幅减伤');
  assert(game.player.state === 'guard', '成功格挡保持举盾状态不被打断');
  assert(game.player.vx < 0, '格挡震退方向远离攻击者（vx=' + game.player.vx.toFixed(1) + '）');

  console.log('【弹反 / 处决 / 顿帧输入保留】');
  const e2 = game.enemies.find(e => e !== game.enemies[0]) || game.enemies[0];
  e2.reset();
  putPlayerIn(e2.room, 0, 0);
  game.player.x = e2.x - 50;
  game.player.y = e2.y;
  game.player.face = 0;
  game.player.state = 'guard';
  game.player.parryT = 0.2;
  game.player.takeDamage(20, e2.x, e2.y, { source: e2 });
  assert(e2.state === 'stagger', '弹反使敌人硬直');
  assert(game.player.hp === game.player.hpMax, '弹反完全免伤');
  assert(game.hitstop > 0, '弹反触发顿帧');
  clearKeys();
  S.Input.pressed['KeyE'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  frame(10, () => { game.player.invuln = 1; });
  assert(game.player.state === 'riposte', '顿帧期间按 E 且松开 Shift 后仍进入处决');
  frame(80, () => { game.player.invuln = 1; });
  assert(e2.dead || e2.hp < e2.hpMax, '处决造成伤害');

  putPlayerIn(W.startRoom, 0, 0);
  game.hitstop = 0.08;
  clearKeys();
  S.Input.pressed['Space'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  frame(8, () => { game.player.invuln = 1; });
  assert(game.player.state === 'roll', '顿帧期间按空格在顿帧结束后触发翻滚');

  putPlayerIn(W.startRoom, 0, 0);
  game.hitstop = 0.08;
  clearKeys();
  S.Input.mouse.leftHit = true;
  game.update(1 / 60);
  S.Input.endFrame();
  S.Input.pressed['Escape'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'paused', '顿帧期间按 Esc 正常暂停');
  S.Input.pressed['Escape'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  game.hitstop = 0;
  frame(2);
  assert(game.player.state === 'idle', '暂停恢复后不会误触暂停前残留的顿帧输入');

  console.log('【云剑：宝箱房道具】');
  game.startRun();
  clearKeys();
  const tr = W.treasureRoom;
  assert(W.item && !W.item.taken, '新一层宝箱房里有道具');
  putPlayerIn(tr, 0, 0);
  game.player.x = W.item.x;
  game.player.y = W.item.y;
  game.player.invuln = 1;
  frame(2, () => { game.player.invuln = 1; });
  const pedEarly = W.item.itemId;
  assert(game.run.hasItem(pedEarly) === true && W.item.taken === true, '走过去自动拾取道具 ' + pedEarly);
  if (!game.run.hasItem('cloud_sword')) game.run.addItem('cloud_sword');
  if (game.run.hasItem('ender_sword')) game.run.removeItem('ender_sword'); /* 本段只测云剑基础效果 */
  assert(game.cloudSword === true, '持有云剑后兼容属性 game.cloudSword === true');
  assert(game.player.hp === game.player.hpMax, '拾取道具不影响生命');

  const foe2 = game.enemies[0];
  foe2.reset();
  const pp2 = game.player;
  pp2.x = foe2.x - 60;
  pp2.y = foe2.y;
  pp2.face = 0;
  pp2.state = 'attack';
  pp2.t = 0.06;
  pp2.attack = S.ATTACKS.light;
  pp2.attackHits = [];
  pp2.invuln = 0;
  pp2.hp = pp2.hpMax;
  const hpSword = pp2.hp;
  pp2.takeDamage(20, foe2.x, foe2.y, { source: foe2 });
  assert(pp2.hp === hpSword, '云剑格挡：免伤');
  assert(foe2.knockT > 0, '云剑格挡：敌人被击退');
  assert(Math.abs(foe2.vx) + Math.abs(foe2.vy) > 0, '云剑格挡：击退有速度方向');

  const kx0 = foe2.x, ky0 = foe2.y;
  frame(18, () => { game.player.invuln = 1; });
  assert(S.dist(kx0, ky0, foe2.x, foe2.y) > 20, '被击退的敌人真的飞出去（' + S.dist(kx0, ky0, foe2.x, foe2.y).toFixed(0) + 'px）');

  pp2.x = foe2.x - 60;
  pp2.y = foe2.y;
  pp2.state = 'attack';
  pp2.face = Math.PI;
  pp2.invuln = 0;
  pp2.hp = hpSword;
  pp2.takeDamage(20, foe2.x, foe2.y, { source: foe2 });
  assert(pp2.hp < hpSword, '没面对敌人时挡不住');

  game.cloudSword = false;
  pp2.x = foe2.x - 60;
  pp2.y = foe2.y;
  pp2.state = 'attack';
  pp2.face = 0;
  pp2.invuln = 0;
  pp2.hp = hpSword;
  pp2.takeDamage(20, foe2.x, foe2.y, { source: foe2 });
  assert(pp2.hp < hpSword, '没有云剑时挡不住');

  console.log('【破防与体力回复】');
  game.player.state = 'guard';
  game.player.face = 0;
  game.player.invuln = 0;
  game.player.hp = game.player.hpMax;
  game.player.st = 5;
  game.player.vx = 0;
  game.player.vy = 0;
  game.player.takeDamage(30, game.player.x + 30, game.player.y, {});
  assert(game.player.st === 0, '体力耗尽');
  assert(game.player.hurtDur > 0.5, '破防产生长硬直');
  assert(game.player.vx < 0, '破防击退方向远离攻击者（vx=' + game.player.vx.toFixed(1) + '）');

  game.player.st = 46;
  game.player.stDelay = 0;
  frame(180, () => { game.player.invuln = 1; });
  assert(game.player.st > 90, '体力会自然回复（' + game.player.st.toFixed(1) + '）');

  console.log('【清空房间才能离开】');
  game.startRun();
  clearKeys();
  const lockRoom = game.enemies[0].room;
  putPlayerIn(lockRoom, 0, 0);
  frame(20, () => { game.player.invuln = 1; });
  assert(game.roomHasEnemies(lockRoom), '测试房间里有敌人');
  assert(W.gates.length > 0, '房间未清空时雾门锁闭（' + W.gates.length + ' 道）');
  assert(game.sealedRoom === lockRoom, '锁的是当前房间');

  const lockDoor = W.DIRS.find(d => lockRoom.doors[d.k]);
  const lockGate = W.doorRect(lockRoom, lockDoor.k);
  const lockNbr = W.grid[(lockRoom.gx + lockDoor.dx) + ',' + (lockRoom.gy + lockDoor.dy)];
  const lx = lockGate.x + lockGate.w / 2;
  const ly = lockGate.y + lockGate.h / 2;
  frame(80, () => {
    game.player.invuln = 1;
    steer(game.player, lx, ly);
  });
  assert(game.sealedRoom === lockRoom && W.gates.length > 0, '贴着雾门也不会解锁');
  assert(lockNbr && S.dist(game.player.x, game.player.y, lockNbr.cx, lockNbr.cy) > 200, '清空之前过不去');

  killRoom(lockRoom);
  frame(10, () => { game.player.invuln = 1; });
  assert(!game.roomHasEnemies(lockRoom) && W.gates.length === 0, '清空房间后雾门解除');

  frame(120, () => {
    game.player.invuln = 1;
    steer(game.player, lockNbr.cx, lockNbr.cy);
  });
  assert(S.World.roomAt(game.player.x, game.player.y) === lockNbr || game.currentRoom === lockNbr,
    '清空后可以进入下一个房间');

  console.log('【敌人 AI / 弹道 / 陷阱】');
  game.startRun();
  clearKeys();
  const pp = game.player;
  putPlayerIn(W.startRoom, 0, 0);
  pp.invuln = 0;
  pp.hp = pp.hpMax;
  pp.state = 'idle';
  const hpA = pp.hp;
  frame(90, (i) => {
    if (i === 0) game.spawnProjectile(pp.x + 120, pp.y, Math.PI, 320, 12, { r: 9, kind: 'arrow' });
  });
  assert(pp.hp < hpA, '弹道能命中玩家');

  pp.state = 'idle';
  pp.hp = pp.hpMax;
  pp.invuln = 0;
  const hpB = pp.hp;
  frame(80, (i) => {
    if (i === 0) game.spawnHazard(pp.x, pp.y, 52, 0.5, 20);
  });
  assert(pp.hp < hpB, '地面陷阱能造成伤害');

  game.startRun();
  clearKeys();
  const p4 = game.player;
  const foe = game.enemies[0];
  putPlayerIn(foe.room, 0, 0);
  p4.x = foe.x + 40;
  p4.y = foe.y;
  p4.invuln = 0;
  p4.hp = p4.hpMax;
  const hpC = p4.hp;
  frame(240, () => {
    if (game.state === 'play') {
      p4.x = foe.x + 40;
      p4.y = foe.y;
      p4.invuln = 0;
    }
  });
  assert(p4.hp < hpC, '敌人 AI 会攻击并造成伤害');

  console.log('【Boss 战与二阶段技能】');
  game.startRun();
  clearKeys();
  const bossRoom = W.bossRoom;
  const entry = W.DIRS.find(d => bossRoom.doors[d.k]);
  const entryGate = entry && W.doorRect(bossRoom, entry.k);
  const entryNbr = entry && W.grid[(bossRoom.gx + entry.dx) + ',' + (bossRoom.gy + entry.dy)];
  assert(entryGate && entryNbr, 'Boss 房有一扇能走进去的门');
  putPlayerIn(entryNbr, 0, 0);
  killRoom(entryNbr);
  const ep = game.player;
  ep.x = entryGate.x + entryGate.w / 2 + entry.dx * 150;
  ep.y = entryGate.y + entryGate.h / 2 + entry.dy * 150;
  ep.invuln = 1;
  S.Camera.snap(ep.x, ep.y, game.bounds());

  for (var ei = 0; ei < 400 && !game.bossActive; ei++) {
    ep.invuln = 1;
    steer(ep, bossRoom.cx, bossRoom.cy);
    game.update(1 / 60);
    game.draw();
    S.Input.endFrame();
  }
  clearKeys();
  assert(game.bossActive === true, '从门口走进王座厅触发 Boss');
  assert(!W.circleHitsWall(ep.x, ep.y, ep.r), 'Boss 战开始时玩家没有卡在雾门里');
  assert(W.gates.length > 0, '雾门关闭（' + W.gates.length + ' 道）');

  const px0 = ep.x, py0 = ep.y;
  frame(24, () => { ep.invuln = 1; steer(ep, bossRoom.cx, bossRoom.cy); });
  assert(S.dist(px0, py0, ep.x, ep.y) > 40, 'Boss 战开始后玩家还能自由移动');

  game.boss.hp = 300;
  frame(200, () => { game.player.invuln = 1; });
  assert(game.boss.phase === 2, 'Boss 进入二阶段');
  game.boss.act = null;
  game.boss.state = 'chase';
  game.boss.startAct('nova', game);
  frame(70, () => { game.player.invuln = 1; });
  assert(game.projectiles.length > 0, 'Nova 生成弹道');
  game.boss.act = null;
  game.boss.startAct('rain', game);
  frame(70, () => { game.player.invuln = 1; });
  assert(game.hazards.length > 0, '天火生成陷阱');

  console.log('【全流程分支传送门 / 双秘境 / 初始火炉双结局】');
  /* 路线 A：洛斯里克高墙 -> 希芙拉河 -> 冷冽谷的伊鲁席尔 -> 亚诺尔隆德 -> 灰烬湖（秘境） -> 初始火炉 -> 传火结局 */
  game.startRun();
  clearKeys();
  const soulsStart = game.souls;
  killCurrentBoss();
  assert(game.boss.dead && game.state === 'play' && W.gates.length === 0, '第 1 层 Boss 击杀后解除雾门');
  assert(game.portals.length === 2, '第 1 层开启 2 座分支传送门（病村 / 希芙拉河）');
  assert(game.portals.map(p => p.biomeId).join(',') === 'blighttown,siofra', '第 1 层传送门目的地正确');

  const hpKeep = 64;
  const soulsAfterF1 = game.souls;
  game.player.hp = hpKeep;
  const siofraPortal = game.portals.find(p => p.biomeId === 'siofra');
  game.player.x = siofraPortal.x;
  game.player.y = siofraPortal.y;
  game.player.state = 'idle';
  game.player.invuln = 1;
  S.Input.pressed['KeyE'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.floor === 2 && game.biomeId === 'siofra', '选择右侧门进入第 2 层：希芙拉河');
  assert(game.player.hp === hpKeep && game.souls >= soulsAfterF1 && game.souls > soulsStart,
    '跨层保留余魂且不回血');
  const r2 = W.roomRange(2);
  assert(W.rooms.length >= r2.min + 3 && W.rooms.length <= r2.max + 3, '第 2 层房间数符合层数约束');

  killCurrentBoss();
  assert(game.portals.length === 2 && game.portals.map(p => p.biomeId).join(',') === 'irithyll,iron_keep',
    '第 2 层开启冷冽谷的伊鲁席尔 / 熔铁城两道分支门');
  const irithyllPortal = game.portals.find(p => p.biomeId === 'irithyll');
  game.player.x = irithyllPortal.x;
  game.player.y = irithyllPortal.y;
  game.player.state = 'idle';
  S.Input.pressed['KeyE'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.floor === 3 && game.biomeId === 'irithyll', '进入第 3 层：冷冽谷的伊鲁席尔');

  killCurrentBoss();
  assert(game.portals.length === 1 && game.portals[0].biomeId === 'anor_londo', '第 3 层 Boss 后开启亚诺尔隆德汇合门');
  game.descend(game.portals[0]);
  assert(game.floor === 4 && game.biomeId === 'anor_londo', '进入第 4 层汇合：亚诺尔隆德');

  killCurrentBoss();
  assert(game.portals.length === 3 && game.portals.map(p => p.biomeId).join(',') === 'ash_lake,kiln,untended_graves',
    '第 4 层亚诺尔隆德同时开启三门（灰烬湖 / 初始火炉 / 无主墓地）');

  /* 进入秘境 1：灰烬湖 -> 直通初始火炉 */
  const ashPortal = game.portals.find(p => p.biomeId === 'ash_lake');
  game.player.x = ashPortal.x;
  game.player.y = ashPortal.y;
  game.player.state = 'idle';
  S.Input.pressed['KeyE'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.biomeId === 'ash_lake' && game.isSecret === true, '成功踏入可选秘境：灰烬湖');
  killCurrentBoss();
  assert(game.portals.length === 1 && game.portals[0].biomeId === 'kiln', '击败灰烬湖 Boss 后开启直通初始火炉的门');

  /* 进入第 5 层终焉：初始火炉 -> 传火结局 */
  game.descend(game.portals[0]);
  assert(game.floor === 5 && game.biomeId === 'kiln' && !game.isSecret, '进入第 5 层终焉：初始火炉');
  killCurrentBoss();
  assert(game.portals.length === 0 && !!game.endingAltar, '初始火炉 Boss 陨落后燃起「初始之火」祭坛');
  game.player.x = game.endingAltar.x;
  game.player.y = game.endingAltar.y;
  game.player.state = 'idle';
  S.Input.pressed['KeyE'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'ending_choice', '靠近初始之火按 E 进入传火/灭火抉择界面');
  frame(10);
  S.Input.pressed['Digit1'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'victory' && game.ending === 'link', '选择 [1] 进入「传火」通关结算');
  assert(game.route.join('>') === 'lothric>siofra>irithyll>anor_londo>ash_lake>kiln',
    '完整巡礼路线记录准确（' + game.route.join(' -> ') + '）');
  frame(85);
  S.Input.anyPressed = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'play' && game.floor === 1 && game.biomeId === 'lothric', '通关结算后按任意键开启新周目');

  /* 路线 B：覆盖另一分支 病村 -> 熔铁城 -> 亚诺尔隆德 -> 无主墓地 -> 初始火炉 -> 灭火结局 */
  game.startRun('blighttown');
  killCurrentBoss();
  assert(game.portals.map(p => p.biomeId).join(',') === 'irithyll,iron_keep', '病村分支同样通往伊鲁席尔 / 熔铁城');
  game.descend('iron_keep');
  assert(game.biomeId === 'iron_keep' && game.floor === 3, '进入第 3 层：熔铁城');
  killCurrentBoss();
  game.descend('anor_londo');
  killCurrentBoss();
  game.descend('untended_graves');
  assert(game.biomeId === 'untended_graves' && game.isSecret === true, '成功踏入可选秘境：无主墓地');
  killCurrentBoss();
  assert(game.portals.length === 1 && game.portals[0].biomeId === 'kiln', '击败无主墓地 Boss 后直通初始火炉');
  game.descend('kiln');
  killCurrentBoss();
  game.openEndingChoice();
  S.Input.mouse.x = 300;
  S.Input.mouse.y = 350;
  frame(2);
  S.Input.pressed['KeyD'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  frame(4);
  assert(game.endingChoiceIndex === 1, '结局界面鼠标静止悬停左卡时，键盘向右切换不被鼠标覆盖');
  S.Input.pressed['Escape'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'play', '结局界面按 Esc 可返回初始火炉');
  game.openEndingChoice();
  frame(12);
  S.Input.mouse.x = S.HUD.ENDING_CARDS[1].x + 100;
  S.Input.mouse.y = S.HUD.ENDING_CARDS[1].y + 100;
  S.Input.mouse.leftHit = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'victory' && game.ending === 'extinguish', '鼠标点击右侧「灭火」卡片进入灭火通关结算');
  frame(90);
  S.Input.pressed['KeyM'] = true;
  S.Input.anyPressed = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'victory', '通关结算界面按 M 静音不会误触开启新周目');
  S.Audio.setMuted(false);
  frame(5);

  /* 标题界面按 M 静音不误触开局 */
  game.toTitle();
  S.Input.pressed['KeyM'] = true;
  S.Input.anyPressed = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'title', '标题界面按 M 静音不会误触开局');
  S.Audio.setMuted(false);

  console.log('【全部 9 大地图渲染无异常】');
  let renderAllOk = true;
  for (const id of B.ids()) {
    game.startRun(id);
    frame(4, () => { game.player.invuln = 1; });
    if (game.biomeId !== id) renderAllOk = false;
  }
  assert(renderAllOk, '全部 9 大地图初始化、更新与渲染无任何异常');

  console.log('【按层数约束房间数量】');
  let monoOk = true;
  let prevMin = 0, prevMax = 0;
  for (let fl = 1; fl <= 8; fl++) {
    const rg = W.roomRange(fl);
    if (rg.min < prevMin || rg.max < prevMax || rg.min > rg.max) monoOk = false;
    prevMin = rg.min; prevMax = rg.max;
  }
  assert(monoOk, '各层房间数量区间随层数单调不减且合法');

  let floorRangeOk = true;
  let floorSpecialOk = true;
  let floorSpecialGridAdjOk = true;
  let floorAdjDoorOk = true;
  let floorReachOk = true;
  const avgByFloor = {};
  for (const fl of [1, 2, 3, 5, 8]) {
    const rg = W.roomRange(fl);
    let totalRooms = 0;
    const samples = 25;
    for (let s = 0; s < samples; s++) {
      W.generate(fl, B.ids()[s % 9]);
      const cnt = W.rooms.length;
      totalRooms += cnt;
      if (cnt < rg.min + 3 || cnt > rg.max + 3) floorRangeOk = false;
      if (!hasNoDoorlessAdjacentWall()) floorAdjDoorOk = false;
      const sp = [W.bossRoom, W.treasureRoom, W.shopRoom];
      if (!sp.every(Boolean)) { floorSpecialOk = false; floorSpecialGridAdjOk = false; continue; }
      if (!sp.every(r => doorsOf(r).length === 1 && r.links.length === 1 && sp.indexOf(r.links[0]) < 0)) {
        floorSpecialOk = false;
      }
      if (!sp.every(r => gridAdjCount(r) === 1)) {
        floorSpecialGridAdjOk = false;
      }
      const vis = new Set([W.startRoom]);
      const bfs = [W.startRoom];
      while (bfs.length) {
        const cur = bfs.pop();
        for (const nb of cur.links) if (!vis.has(nb)) { vis.add(nb); bfs.push(nb); }
      }
      if (vis.size !== W.rooms.length) floorReachOk = false;
    }
    avgByFloor[fl] = totalRooms / samples;
  }
  assert(floorRangeOk, '1/2/3/5/8 层采样地图房间总数全部严格落在各层区间内');
  assert(floorSpecialOk, '各层特殊房间仍保持单门死胡同且互不相连');
  assert(floorSpecialGridAdjOk, '各层特殊房间在网格上均仅有 1 个正交相邻房间');
  assert(floorAdjDoorOk, '各层采样地图中所有正交相邻房间之间均存在双向门与连通关系（无无门贴墙）');
  assert(floorReachOk, '各层地图全部房间连通可达');
  assert(avgByFloor[1] < avgByFloor[3] && avgByFloor[3] < avgByFloor[5],
    '房间平均数量随层数递增（F1=' + avgByFloor[1].toFixed(1) + ', F3=' + avgByFloor[3].toFixed(1) + ', F5=' + avgByFloor[5].toFixed(1) + '）');

  console.log('【死亡直接结束本局】');
  game.startRun(null, 'warrior');
  const p3 = game.player;
  putPlayerIn(W.startRoom, 0, 0);
  game.souls = 123;
  game.kills = 5;
  const oldStartRoom = W.startRoom;
  p3.invuln = 0;
  p3.hp = 5;
  p3.takeDamage(50, p3.x + 20, p3.y, {});
  game.hurtFlash = p3.hurtFlash;
  assert(game.state === 'dead', '生命归零后进入死亡状态');
  frame(80);
  assert(game.hurtFlash < 0.05 && game.hpGhost < 1, '死亡结算期间受击红闪与残影血条自然衰减');
  S.Input.pressed['KeyM'] = true;
  S.Input.anyPressed = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'dead', '死亡结算界面按 M 静音不会误触重开');
  S.Audio.setMuted(false);
  S.Input.anyPressed = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'class_select', 'deadT > 1.2 后按键回到出身选择界面 class_select（而非直接开局）');
  assert(game.selectedClassId === 'warrior' &&
    game.classSelectIndex === S.CLASSES.ORDER.indexOf('warrior'),
    '死亡重开进入 class_select 时默认高亮上一局出身（warrior）');
  S.Input.pressed['Enter'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'class_select', 'classSelectT <= 0.15 时按 Enter 不误触开局');
  frame(12);
  S.Input.pressed['Digit2'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.selectedClassId === 'hero', '在重开后的 class_select 中可切换出身至勇者（hero）');
  S.Input.pressed['Enter'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.state === 'play' && game.floor === 1 && game.biomeId === 'lothric',
    '确认出身后从第 1 层洛斯里克高墙开始新一局');
  assert(game.player && game.player.classId === 'hero', '新一局应用新选择的出身（hero）');
  assert(game.souls === 0 && game.kills === 0, '魂和击杀清零');
  assert(W.startRoom !== oldStartRoom, '下一把重新生成了地图');
  assert(game.player.hp === game.player.hpMax && game.player.st === game.player.stMax, '新一局满血满体力');

  console.log('【五维属性与多维派生】');
  assert(Array.isArray(S.ATTRIBUTES.ORDER) && S.ATTRIBUTES.ORDER.length === 5,
    '核心属性数量为 5（' + S.ATTRIBUTES.ORDER.join(',') + '）');
  assert(S.ATTRIBUTES.all().every(a => Array.isArray(a.scales) && a.scales.length >= 3),
    '每项核心属性均至少影响 3 项派生数值');
  const baseStats = S.Stats.computePlayerStats({ vigor: 10, endurance: 10, strength: 10, dexterity: 10, arcane: 10 });
  assert(baseStats.maxHp === 110 && baseStats.maxStamina === 100 && baseStats.damageReduction === 0.07 &&
    baseStats.attackSpeed === 1 && baseStats.attackPower === 1 && baseStats.statusHookActive === false,
    '全 10 点数精确还原基准数值并保持状态钩子未激活');
  const hiEndStats = S.Stats.computePlayerStats({ vigor: 10, endurance: 18, strength: 10, dexterity: 10, arcane: 10 });
  assert(hiEndStats.damageReduction > baseStats.damageReduction && hiEndStats.maxHp > baseStats.maxHp &&
    hiEndStats.maxStamina > baseStats.maxStamina && hiEndStats.staminaRegen > baseStats.staminaRegen &&
    hiEndStats.moveSpeed > baseStats.moveSpeed && hiEndStats.poise > baseStats.poise,
    '耐力提升同步提高减伤、生命、精力、回复、移速与强韧');
  const sanitized = S.Stats.computePlayerStats({ vigor: NaN, endurance: -4, strength: 'bad' });
  assert(sanitized.attrs.vigor === 10 && sanitized.attrs.endurance === 1 && sanitized.attrs.strength === 10 &&
    sanitized.attrs.dexterity === 10 && sanitized.attrs.arcane === 10,
    '属性清洗对缺失、NaN 与非正值提供安全兜底');

  console.log('【出身职业与立绘】');
  assert(S.CLASSES.ORDER.length === 4 && S.CLASSES.ORDER.join(',') === 'vagabond,hero,warrior,bandit',
    '注册 4 个 Elden Ring 风格出身职业（vagabond,hero,warrior,bandit）');
  assert(S.CLASSES.get('unknown_id').id === 'vagabond', '未知出身回退至默认流浪骑士（vagabond）');
  const classSigSet = new Set();
  let classPortraitOk = true;
  let classLoadOk = true;
  for (const cid of S.CLASSES.ORDER) {
    const cls = S.CLASSES.get(cid);
    classSigSet.add(S.ATTRIBUTES.ORDER.map(k => cls.attrs[k]).join('/'));
    try {
      S.Renderer.drawClassPortrait(game.ctx, cid, 0, 0, 120, 120, cid === 'hero', 0.5);
    } catch (e) {
      classPortraitOk = false;
    }
    game.startRun(null, cid);
    if (!game.player || game.player.classId !== cid || game.cloudSword !== false) classLoadOk = false;
    const expectedSt = S.Stats.computePlayerStats(cls.attrs);
    if (game.player.hpMax !== expectedSt.maxHp || game.player.stMax !== expectedSt.maxStamina ||
        game.player.speed !== expectedSt.moveSpeed) {
      classLoadOk = false;
    }
  }
  assert(classSigSet.size === 4, '4 个出身初始五维加点各不相同');
  assert(classPortraitOk, '全部 4 个出身 Canvas 立绘渲染无异常');
  assert(classLoadOk, '全部 4 个出身进入地牢后精确应用初始属性且无初始装备差异');

  console.log('【玩家与敌人统一属性面板及感应钩子】');
  const statFields = ['maxHp', 'maxStamina', 'staminaRegen', 'moveSpeed', 'attackSpeed',
    'attackDistance', 'attackRange', 'sectorArea', 'damageReduction', 'poise', 'statusHookActive'];
  const enemyTypes = ['hollow', 'archer', 'elite', 'boss'];
  assert(statFields.every(f => f in game.player.stats), '玩家 stats 暴露全部统一属性字段');
  assert(enemyTypes.every(t => S.ENEMY_STATS[t] && statFields.every(f => f in S.ENEMY_STATS[t])),
    'hollow / archer / elite / boss 均具备统一属性配置');
  assert(S.ENEMY_STATS.archer.attackDistance === 430, '骨弓手射程配置为 430');

  game.startRun(null, 'bandit');
  const banditHook = game.player.getStatusProcHook(1);
  game.startRun(null, 'vagabond');
  const vagabondHook = game.player.getStatusProcHook(1);
  assert(banditHook.buildup > vagabondHook.buildup && banditHook.procChance > vagabondHook.procChance &&
    banditHook.active === false && vagabondHook.active === false,
    '感应属性提高状态积蓄与触发率钩子且保持 active === false');

  const hookDummy = new S.Enemy({ type: 'elite', x: W.startRoom.cx, y: W.startRoom.cy, room: W.startRoom });
  const hpEliteBefore = hookDummy.hp;
  hookDummy.takeDamage(100, 10, game.player.x, game.player.y, { statusHook: banditHook });
  assert(hpEliteBefore - hookDummy.hp === 88, '重甲亡者伤害减免（12%）生效（100 -> 88）');
  assert(hookDummy.lastStatusHook && hookDummy.lastStatusHook.active === false &&
    hookDummy.lastStatusHook.buildup > 0 && hookDummy.lastStatusHook.resistance === S.ENEMY_STATS.elite.statusResistance,
    '命中敌人记录感应状态积蓄遥测且不触发实际异常状态');

  console.log('【属性面板开关与无商店洗点】');
  game.startRun(null, 'warrior');
  frame(4);
  const timeBeforePanel = game.time;
  const pxBeforePanel = game.player.x;
  S.Input.pressed['KeyC'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.statusOpen === true, '按 KeyC 打开局内属性面板');
  S.Input.keys['KeyD'] = true;
  frame(10);
  clearKeys();
  assert(game.time === timeBeforePanel && game.player.x === pxBeforePanel, '属性面板开启期间冻结计时与角色行动');
  S.Input.pressed['Tab'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.statusOpen === false, '按 Tab 关闭属性面板');
  S.Input.pressed['KeyC'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  S.Input.pressed['Escape'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.statusOpen === false && game.state === 'play', '属性面板开启时按 Esc 仅关闭面板不误切暂停');
  assert(!S.Shop && !game.openShop && !W.shopMachine, '未实现商店属性购买/洗点机制');

  console.log('【局内出身立绘与差异化角色外观】');
  assert(S.HUD.HUD_PORTRAIT_RECT && S.HUD.HUD_PORTRAIT_RECT.w > 0 && S.HUD.HUD_PORTRAIT_RECT.h > 0,
    '局内左上角定义出身立绘框 HUD_PORTRAIT_RECT');
  let classInRunRenderOk = true;
  for (const cid of S.CLASSES.ORDER) {
    game.startRun(null, cid);
    game.cloudSword = (cid === 'warrior' || cid === 'bandit');
    const pl = game.player;
    try {
      pl.state = 'idle'; game.draw();
      pl.state = 'guard'; pl.parryT = 0.1; game.draw();
      pl.state = 'attack'; pl.attack = S.ATTACKS.light; pl.t = 0.08; game.draw();
      pl.dead = true; game.draw();
    } catch (e) {
      classInRunRenderOk = false;
    }
  }
  assert(classInRunRenderOk, '全部 4 个出身在局内立绘与角色常态/举盾/攻击/死亡/云剑状态下均正常渲染');

  game.startRun(null, 'hero');
  const hpr = S.HUD.HUD_PORTRAIT_RECT;
  S.Input.mouse.x = hpr.x + hpr.w / 2;
  S.Input.mouse.y = hpr.y + hpr.h / 2;
  S.Input.mouse.leftHit = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.statusOpen === true, '点击局内左上角出身立绘可打开角色状态面板');
  S.Input.mouse.leftHit = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.statusOpen === false, '再次点击局内立绘区域可关闭角色状态面板');

  console.log('【敌人与 Boss 局内韧性条】');
  assert(typeof S.Renderer.drawPoiseBar === 'function' && typeof S.poiseBar === 'function',
    '提供 S.Renderer.drawPoiseBar 与 S.poiseBar 韧性条绘制接口');
  game.startRun(null, 'vagabond');
  const pEnemy = game.enemies[0];
  putPlayerIn(pEnemy.room, 0, 0);
  pEnemy.reset();
  pEnemy.takeDamage(10, 999, game.player.x, game.player.y, {});
  assert(pEnemy.poise === 0 && pEnemy.state === 'stagger' && pEnemy.barT > 0,
    '敌人韧性归零后钳位在 0、进入 stagger 且保持头顶条可见');
  pEnemy.poiseT = 0;
  pEnemy.update(0.25, game);
  assert(pEnemy.poise === 0 && pEnemy.state === 'stagger', '敌人硬直期间韧性不会被动回升');
  let poiseRenderOk = true;
  try {
    game.draw();
    S.poiseBar(game.ctx, 10, 10, 60, 4, 0.5, { recovering: true, time: 1.2 });
    S.poiseBar(game.ctx, 10, 20, 820, 9, 0, { staggered: true, staggerRemain: 0.6, time: 1.2, ticks: 4, borderless: true });
    putPlayerIn(W.bossRoom, -120, 0);
    game.startBossFight();
    game.boss.takeDamage(20, 999, game.player.x, game.player.y, {});
    if (game.boss.poise !== 0 || game.boss.state !== 'stagger') poiseRenderOk = false;
    game.boss.poiseT = 0;
    game.boss.update(0.2, game);
    if (game.boss.poise !== 0) poiseRenderOk = false;
    game.draw();
  } catch (e) {
    poiseRenderOk = false;
  }
  assert(poiseRenderOk, '普通敌人头顶韧性条与 Boss 底部/头顶韧性条（含破韧硬直态）均正确工作与渲染');

  console.log('【稳定性检查】');
  frame(600, () => {
    const p = game.player;
    if (game.state === 'dead') return;
    p.invuln = 1;
    S.Input.keys['KeyW'] = true;
    if (Math.floor(game.time * 60) % 20 === 0) S.Input.mouse.leftHit = true;
  });
  assert(finite(game.player.x) && finite(game.player.y), '长时间运行坐标有效');
  assert(game.enemies.every(e => finite(e.x) && finite(e.y)), '所有敌人坐标有效');
  assert(game.projectiles.every(pr => finite(pr.x) && finite(pr.y)), '弹道坐标有效');
  assert(game.hazards.every(h => finite(h.x) && finite(h.y)), '陷阱坐标有效');
  assert(S.fx.list.length < 1200, '粒子数量受控（' + S.fx.list.length + '）');

  /* ==================================================================
   *  v0.4.0 底层框架新增 10 项测试组
   * ================================================================== */

  /* 1. 种子可复现 */
  console.log('【1. 种子可复现与独立随机流】');
  assert(S.RNG.normalizeSeed(0) === 0 && S.RNG.normalizeSeed('0') === 0,
    '数值 0 与字符串 "0" 均被识别为合法种子 0（不被假值吞没）');
  const snapshotFloor = () => ({
    seed: game.seed,
    floor: W.floor,
    biomeId: W.biomeId,
    rooms: W.rooms.map(r => `${r.gx},${r.gy}:${r.type}:${doorsOf(r).join('')}`),
    boss: W.bossRoom ? `${W.bossRoom.gx},${W.bossRoom.gy}` : null,
    treasure: W.treasureRoom ? `${W.treasureRoom.gx},${W.treasureRoom.gy}` : null,
    shop: W.shopRoom ? `${W.shopRoom.gx},${W.shopRoom.gy}` : null,
    spawns: W.spawns.map(sp => `${sp.type}@${sp.x.toFixed(2)},${sp.y.toFixed(2)}`),
    item: W.item ? `${W.item.type}:${W.item.itemId || W.item.amount}@${W.item.x.toFixed(2)},${W.item.y.toFixed(2)}` : null
  });

  game.startRun('lothric', 'vagabond', 0);
  assert(game.seed === 0 && game.run && game.run.seed === 0, '使用 seed = 0 开局时种子精确保留为 0');
  const runA_f1 = snapshotFloor();
  killCurrentBoss();
  game.descend('siofra');
  const runA_f2 = snapshotFloor();

  game.startRun('lothric', 'vagabond', 0);
  const runB_f1 = snapshotFloor();
  killCurrentBoss();
  game.descend('siofra');
  const runB_f2 = snapshotFloor();

  assert(JSON.stringify(runA_f1) === JSON.stringify(runB_f1),
    '相同种子（seed=0）+ 相同出身 + 相同路线下第 1 层房间布局、门洞、刷怪与宝箱坐标完全一致');
  assert(JSON.stringify(runA_f2) === JSON.stringify(runB_f2),
    '相同种子（seed=0）+ 相同出身 + 相同路线下第 2 层房间布局、门洞、刷怪与宝箱坐标完全一致');

  game.startRun('lothric', 'vagabond', 112233);
  const runC_f1 = snapshotFloor();
  game.startRun('lothric', 'vagabond', 445566);
  const runD_f1 = snapshotFloor();
  assert(JSON.stringify(runC_f1) !== JSON.stringify(runD_f1),
    '不同种子（112233 vs 445566）生成不同的地牢布局与坐标');

  S.RNG.setSeed(42);
  const lootBase = Array.from({ length: 5 }, () => S.RNG.stream('loot').float());
  const combatBase = Array.from({ length: 5 }, () => S.RNG.stream('combat').float());
  S.RNG.setSeed(42);
  for (let mi = 0; mi < 50; mi++) S.RNG.stream('map').float();
  const lootAfterMap = Array.from({ length: 5 }, () => S.RNG.stream('loot').float());
  const combatAfterMap = Array.from({ length: 5 }, () => S.RNG.stream('combat').float());
  assert(JSON.stringify(lootBase) === JSON.stringify(lootAfterMap) &&
    JSON.stringify(combatBase) === JSON.stringify(combatAfterMap),
    'S.RNG 的 map / loot / combat 命名流互不干扰');

  /* 2. 注册表校验 */
  console.log('【2. 内容注册表校验】');
  const throwsOnRegister = (def) => {
    try {
      S.Content.register(def);
      return false;
    } catch (e) {
      return true;
    }
  };
  assert(throwsOnRegister(null), 'S.Content.register 拒绝非对象定义');
  assert(throwsOnRegister({ kind: 'passive', name: { zh: '缺ID' }, desc: { zh: '测试' } }), '拒绝缺失 id');
  assert(throwsOnRegister({ id: '   ', kind: 'passive', name: { zh: '空ID' }, desc: { zh: '测试' } }), '拒绝空白 id');
  assert(throwsOnRegister({ id: 'bad_kind_test', kind: 'spell_invalid', name: { zh: '非法类型' }, desc: { zh: '测试' } }), '拒绝非法 kind');
  assert(throwsOnRegister({ id: 'no_name_zh', kind: 'passive', name: { en: 'NO_ZH' }, desc: { zh: '测试' } }), '拒绝缺失 name.zh');
  assert(throwsOnRegister({ id: 'no_desc_zh', kind: 'passive', name: { zh: '缺描述' }, desc: {} }), '拒绝缺失 desc.zh');
  assert(throwsOnRegister({ id: 'neg_weight', kind: 'passive', name: { zh: '负权重' }, desc: { zh: '测试' }, weight: -1 }), '拒绝负数 weight');
  assert(throwsOnRegister({ id: 'bad_active', kind: 'active', name: { zh: '坏主动' }, desc: { zh: '测试' } }), '拒绝缺失 active.onUse');
  assert(throwsOnRegister({ id: 'bad_weapon', kind: 'weapon', name: { zh: '坏武器' }, desc: { zh: '测试' }, moveset: { light: { dmg: 10 } } }),
    '拒绝字段不完整的 weapon.moveset');
  assert(throwsOnRegister({ id: 'bad_cons', kind: 'consumable', name: { zh: '坏消耗品' }, desc: { zh: '测试' } }), '拒绝缺失 consumable.onUse');
  assert(throwsOnRegister({ id: 'cloud_sword', kind: 'passive', name: { zh: '重复云剑' }, desc: { zh: '测试' } }), '拒绝重复注册 id');

  const regCons = S.Content.register({
    id: 'test_debug_tonic',
    kind: 'consumable',
    name: { zh: '调试药露', en: 'DEBUG TONIC' },
    desc: { zh: '测试用消耗品：微弱回复。' },
    tags: ['debug'],
    pools: [],
    weight: 0,
    price: 30,
    maxStack: 4,
    onUse: (ctx) => {
      if (ctx && ctx.player) ctx.player.hp = Math.min(ctx.player.hpMax, ctx.player.hp + 10);
      return true;
    }
  });
  assert(regCons && S.Content.has('test_debug_tonic') && S.Content.get('test_debug_tonic').maxStack === 4,
    '合法条目注册成功，has/get 返回正确数据');
  const debugConsList = S.Content.list('consumable', e => e.tags.indexOf('debug') >= 0);
  assert(debugConsList.length >= 1 && debugConsList.some(e => e.id === 'test_debug_tonic'),
    'S.Content.list 按 kind 与 filterFn 正确过滤');

  /* 3. 道具池 */
  console.log('【3. 道具池权重 / 过滤 / 抽空兜底】');
  S.Content.register({
    id: 'test_pool_heavy',
    kind: 'passive',
    name: { zh: '测试重权石' },
    desc: { zh: '权重 9' },
    tags: ['debug'],
    pools: ['__test_pool__'],
    weight: 9
  });
  S.Content.register({
    id: 'test_pool_light',
    kind: 'passive',
    name: { zh: '测试轻权石' },
    desc: { zh: '权重 1' },
    tags: ['debug'],
    pools: ['__test_pool__'],
    weight: 1
  });
  S.Content.register({
    id: 'test_pool_locked',
    kind: 'passive',
    name: { zh: '测试未解锁石' },
    desc: { zh: 'unlocked=false' },
    tags: ['debug'],
    unlocked: false,
    pools: ['__test_pool__'],
    weight: 100
  });

  const poolRun = new S.Run({ seed: 77 });
  const distRng = S.RNG.derive('pool_test', 1);
  let heavyHits = 0, lightHits = 0, lockedHits = 0;
  for (let di = 0; di < 1000; di++) {
    const picked = S.Pools.draw('__test_pool__', { run: poolRun, includeSeen: true, markSeen: false, rng: distRng });
    if (picked.id === 'test_pool_heavy') heavyHits++;
    else if (picked.id === 'test_pool_light') lightHits++;
    else if (picked.id === 'test_pool_locked') lockedHits++;
  }
  assert(lockedHits === 0, 'unlocked === false 的条目默认不被抽取');
  assert(heavyHits > 750 && lightHits < 250 && heavyHits > lightHits * 4,
    `道具池按权重分布抽取（权重9=${heavyHits} 次，权重1=${lightHits} 次）`);
  assert(S.Pools.getPool('__test_pool__', { run: poolRun, includeLocked: true }).some(e => e.id === 'test_pool_locked'),
    'includeLocked: true 时可包含未解锁条目');

  const d1 = S.Pools.draw('__test_pool__', { run: poolRun, rng: S.RNG.derive('pool_seen', 1) });
  const d2 = S.Pools.draw('__test_pool__', { run: poolRun, rng: S.RNG.derive('pool_seen', 2) });
  const d3 = S.Pools.draw('__test_pool__', { run: poolRun, rng: S.RNG.derive('pool_seen', 3) });
  assert(d1 && d2 && d1.id !== d2.id && poolRun.seenItems.indexOf(d1.id) >= 0 && poolRun.seenItems.indexOf(d2.id) >= 0,
    'seenItems 自动记录并排除本局已抽取条目');
  assert(d3 === null, '道具池抽空时 S.Pools.draw 返回 null');

  game.startRun('lothric', 'vagabond', 777);
  const firstT = W.item && W.item.itemId;
  assert(W.item && W.item.type === 'item' && treasureIds.indexOf(firstT) >= 0, '首层宝箱房抽到道具（' + firstT + '）');
  killCurrentBoss();
  game.descend('siofra');
  const secondT = W.item && W.item.itemId;
  assert(W.item && W.item.type === 'item' && secondT && secondT !== firstT, '第二层宝箱房抽到另一件道具（' + secondT + '）');
  killCurrentBoss();
  game.descend('irithyll');
  const thirdT = W.item && W.item.itemId;
  assert(W.item && W.item.type === 'item' && thirdT && thirdT !== firstT && thirdT !== secondT,
    '第三层宝箱房抽到剩下的道具（' + thirdT + '）');
  killCurrentBoss();
  game.descend('anor_londo');
  assert(W.item && W.item.type === 'souls' && W.item.amount === 50 && !W.item.taken,
    'treasure 池抽空后宝箱房生成 type: "souls" 兜底台座');

  /* 4. 修正管线 */
  console.log('【4. 数值修正管线（add -> mul -> override -> 上限钳制）】');
  const pipeBase = S.Stats.computePlayerStats({ vigor: 10, endurance: 10, strength: 10, dexterity: 10, arcane: 10 });
  const pipeMods = [
    { stat: 'attackPower', op: 'mul', value: 2.0, source: '测试乘法' },
    { stat: 'attackPower', op: 'add', value: 0.5, source: '测试加法1' },
    { stat: 'attackPower', op: 'add', value: 0.5, source: '测试加法2' },
    { stat: 'moveSpeed', op: 'add', value: 50, source: '测试加速' },
    { stat: 'moveSpeed', op: 'mul', value: 1.5, source: '测试倍速' },
    { stat: 'damageReduction', op: 'add', value: 5.0, source: '测试超限减伤' }
  ];
  const pipeRes = S.Mods.apply(pipeBase, pipeMods);
  assert(Math.abs(pipeRes.stats.attackPower - ((pipeBase.attackPower + 1.0) * 2.0)) < 1e-6,
    `严格执行先 add 后 mul（attackPower=${pipeRes.stats.attackPower}）`);
  assert(pipeRes.stats.moveSpeed === Math.round((pipeBase.moveSpeed + 50) * 1.5),
    `moveSpeed 先加后乘并取整（${pipeRes.stats.moveSpeed}）`);
  assert(pipeRes.stats.damageReduction === S.Mods.CAPS.damageReduction.max && pipeRes.traces.damageReduction.capped === true,
    `damageReduction 触发 CAPS 上限钳制（${pipeRes.stats.damageReduction}）`);

  const ovRes = S.Mods.apply(pipeBase, pipeMods.concat([{ stat: 'attackPower', op: 'override', value: 2.75, source: '测试覆写' }]));
  assert(ovRes.stats.attackPower === 2.75, 'override 在 add/mul 之后生效（2.75）');
  const ovCapRes = S.Mods.apply(pipeBase, [{ stat: 'attackPower', op: 'override', value: 999, source: '测试超限覆写' }]);
  assert(ovCapRes.stats.attackPower === S.Mods.CAPS.attackPower.max, 'override 仍受 CAPS 上限钳制');

  const expAtk = S.Mods.explain('attackPower', pipeMods);
  assert(expAtk && expAtk.entries.length === 3 && expAtk.entries.some(e => e.source === '测试加法1') &&
    expAtk.entries.some(e => e.source === '测试乘法'), 'S.Mods.explain(stat) 返回完整修正条目与来源');

  S.Content.register({
    id: 'test_hp_relic',
    kind: 'passive',
    name: { zh: '测试生命护符' },
    desc: { zh: '测试用 maxHp +40 修正' },
    tags: ['debug'],
    pools: [],
    modifiers: [{ stat: 'maxHp', op: 'add', value: 40 }]
  });
  game.startRun('lothric', 'vagabond', 101);
  const plMod = game.player;
  const baseMaxHp = plMod.hpMax;
  plMod.hp = 80;
  game.run.addItem('test_hp_relic');
  const expectedPropHp = Math.round(80 / baseMaxHp * (baseMaxHp + 40));
  assert(plMod.hpMax === baseMaxHp + 40 && plMod.hp === expectedPropHp,
    '获得增加 maxHp 道具时 player.recalcStats() 按比例缩放当前生命（80 -> ' + expectedPropHp + '）');
  const expHp = S.Mods.explain('maxHp');
  assert(expHp && expHp.delta === 40 && expHp.entries.length === 1 && expHp.entries[0].source === '测试生命护符',
    '局内 S.Mods.explain("maxHp") 准确显示来源与差值');
  plMod.hp = plMod.hpMax;
  game.run.removeItem('test_hp_relic');
  assert(plMod.hpMax === baseMaxHp && plMod.hp === baseMaxHp,
    '移除增加 maxHp 道具时当前生命同步钳制回新上限');

  /* 5. 回归 */
  console.log('【5. v0.3.3 零回归真值校验】');
  const V033_TRUTH = {
    vagabond: {
      maxHp: 142, maxStamina: 107, staminaRegen: 51.7, moveSpeed: 249, guardSpeed: 95,
      attackSpeed: 1.033, attackPower: 1.174, reachMul: 1.037, arcMul: 1.024,
      attackDistance: 104, heavyAttackDistance: 131, attackRange: 2.048, heavyAttackRange: 1.587,
      sectorArea: 11076, heavySectorArea: 13617, damageReduction: 0.094, poise: 49,
      riposteMul: 0.97, statusBuildup: 16.4, statusProcChance: 0.161
    },
    hero: {
      maxHp: 138, maxStamina: 113, staminaRegen: 55.6, moveSpeed: 238, guardSpeed: 91,
      attackSpeed: 0.989, attackPower: 1.206, reachMul: 1.039, arcMul: 1.036,
      attackDistance: 104, heavyAttackDistance: 131, attackRange: 2.072, heavyAttackRange: 1.606,
      sectorArea: 11205, heavySectorArea: 13780, damageReduction: 0.1, poise: 49,
      riposteMul: 1.01, statusBuildup: 21.2, statusProcChance: 0.213
    },
    warrior: {
      maxHp: 118, maxStamina: 103, staminaRegen: 52.9, moveSpeed: 257, guardSpeed: 98,
      attackSpeed: 1.081, attackPower: 1.06, reachMul: 1.018, arcMul: 1,
      attackDistance: 102, heavyAttackDistance: 128, attackRange: 2, heavyAttackRange: 1.55,
      sectorArea: 10404, heavySectorArea: 12698, damageReduction: 0.082, poise: 43,
      riposteMul: 0.99, statusBuildup: 19.8, statusProcChance: 0.197
    },
    bandit: {
      maxHp: 110, maxStamina: 99, staminaRegen: 54.4, moveSpeed: 248, guardSpeed: 95,
      attackSpeed: 1.054, attackPower: 0.994, reachMul: 1.002, arcMul: 0.994,
      attackDistance: 100, heavyAttackDistance: 126, attackRange: 1.988, heavyAttackRange: 1.541,
      sectorArea: 9940, heavySectorArea: 12232, damageReduction: 0.07, poise: 40,
      riposteMul: 1.04, statusBuildup: 26.2, statusProcChance: 0.266
    }
  };
  let parityOk = true;
  for (const cid of Object.keys(V033_TRUTH)) {
    const truth = V033_TRUTH[cid];
    game.startRun('lothric', cid, 505);
    const direct = S.Stats.computePlayerStats(S.CLASSES.get(cid).attrs);
    const live = game.player.stats;
    for (const k of Object.keys(truth)) {
      if (direct[k] !== truth[k] || live[k] !== truth[k]) {
        parityOk = false;
        console.error(`    回归差异 [${cid}.${k}]: truth=${truth[k]}, direct=${direct[k]}, live=${live[k]}`);
      }
    }
  }
  assert(parityOk, '4 个出身（vagabond / hero / warrior / bandit）无道具时全部 20 项衍生数值与 v0.3.3 真值完全相等');

  const defBlade = S.Content.get('default_blade');
  const atkKeys = ['windup', 'active', 'recover', 'range', 'arc', 'dmg', 'poise', 'stam', 'step'];
  const weaponParityOk = !!(defBlade && defBlade.moveset &&
    atkKeys.every(k => defBlade.moveset.light[k] === S.ATTACKS.light[k] && defBlade.moveset.heavy[k] === S.ATTACKS.heavy[k]));
  assert(weaponParityOk, 'default_blade 的 light / heavy moveset 与旧版 S.ATTACKS 逐字段完全相等');

  /* 6. 事件 */
  console.log('【6. S.Events 全事件触发与防泄漏校验】');
  const CORE_EVENTS = [
    'runStart', 'floorEnter', 'roomEnter', 'roomClear',
    'enemyHit', 'enemyKill', 'bossKill',
    'playerHurt', 'playerBlock', 'playerParry', 'playerRoll', 'riposte',
    'itemGain', 'itemLose', 'activeUse', 'soulsGain', 'beforePlayerHurt'
  ];
  const evCaptured = Object.create(null);
  for (const evName of CORE_EVENTS) {
    S.Events.on(evName, (payload) => {
      if (!evCaptured[evName]) evCaptured[evName] = [];
      evCaptured[evName].push(payload);
    }, 'global');
  }

  game.startRun('lothric', 'vagabond', 606);
  clearKeys();
  assert(evCaptured.runStart && evCaptured.runStart[0].seed === 606 && evCaptured.runStart[0].classId === 'vagabond',
    'runStart 事件正常触发且参数完整');
  assert(evCaptured.floorEnter && evCaptured.floorEnter[0].floor === 1 && evCaptured.floorEnter[0].fresh === true,
    'floorEnter 事件正常触发且参数完整');

  const adjRoom = W.startRoom.links[0];
  game.player.x = adjRoom.cx;
  game.player.y = adjRoom.cy;
  game.player.invuln = 1;
  frame(1, () => { game.player.invuln = 1; });
  assert(evCaptured.roomEnter && evCaptured.roomEnter.some(p => p.room === adjRoom && p.firstVisit === true),
    'roomEnter 事件正常触发且标记 firstVisit');

  putPlayerIn(W.startRoom, 0, 0);
  S.Input.pressed['Space'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(evCaptured.playerRoll && evCaptured.playerRoll.length >= 1, 'playerRoll 事件正常触发');

  game.player.state = 'guard';
  game.player.parryT = 0;
  game.player.invuln = 0;
  game.player.st = game.player.stMax;
  game.player.face = 0;
  game.player.takeDamage(20, game.player.x + 30, game.player.y, {});
  assert(evCaptured.playerBlock && evCaptured.playerBlock.some(p => p.guardBreak === false),
    'playerBlock（格挡分支）事件正常触发');
  assert(evCaptured.playerHurt && evCaptured.playerHurt.some(p => p.blocked === true && p.dmg > 0),
    'playerHurt 事件在格挡实际扣血时正常触发');
  assert(evCaptured.beforePlayerHurt && evCaptured.beforePlayerHurt.length >= 1,
    'beforePlayerHurt 前置钩子正常触发');

  const evEnemy = game.enemies[0];
  evEnemy.reset();
  putPlayerIn(evEnemy.room, 0, 0);
  game.player.x = evEnemy.x - 48;
  game.player.y = evEnemy.y;
  game.player.face = 0;
  game.player.state = 'guard';
  game.player.parryT = 0.2;
  game.player.invuln = 0;
  game.player.takeDamage(20, evEnemy.x, evEnemy.y, { source: evEnemy });
  assert(evCaptured.playerParry && evCaptured.playerParry[0].source === evEnemy, 'playerParry 事件正常触发');
  assert(evCaptured.soulsGain && evCaptured.soulsGain.some(p => p.source === 'parry' && p.amount === 5),
    'soulsGain 事件正常触发');

  evEnemy.hp = 500;
  game.player.startRiposte(evEnemy);
  frame(24, () => { game.player.invuln = 1; });
  assert(evCaptured.riposte && evCaptured.riposte[0].target === evEnemy, 'riposte 事件正常触发');
  assert(evCaptured.enemyHit && evCaptured.enemyHit.some(p => p.enemy === evEnemy && p.riposte === true),
    'enemyHit 事件正常触发且包含 riposte 标记');

  const normalRoom = game.enemies.find(e => e.room && e.room.type === 'normal').room;
  killRoom(normalRoom);
  assert(evCaptured.enemyKill && evCaptured.enemyKill.length >= 1, 'enemyKill 事件正常触发');
  assert(evCaptured.roomClear && evCaptured.roomClear.some(p => p.room === normalRoom),
    'roomClear 事件在普通战斗房清空时触发');

  killCurrentBoss();
  assert(evCaptured.bossKill && evCaptured.bossKill[0].boss === game.boss && evCaptured.bossKill[0].floor === 1,
    'bossKill 事件正常触发');

  game.run.addItem('debug_ember_orb');
  game.useActiveItem();
  game.run.removeItem('debug_ember_orb');
  assert(evCaptured.itemGain && evCaptured.itemGain.some(p => p.id === 'debug_ember_orb'), 'itemGain 事件正常触发');
  assert(evCaptured.activeUse && evCaptured.activeUse.some(p => p.id === 'debug_ember_orb'), 'activeUse 事件正常触发');
  assert(evCaptured.itemLose && evCaptured.itemLose.some(p => p.id === 'debug_ember_orb'), 'itemLose 事件正常触发');
  assert(CORE_EVENTS.every(name => evCaptured[name] && evCaptured[name].length > 0),
    '全部 16 个核心事件 + beforePlayerHurt 均已在真实路径中触发且参数完整');

  /* 监听器清理防泄漏检查 */
  S.Events.on('roomClear', () => {}, 'item:leak_test');
  S.Events.on('enemyKill', () => {});
  game.startRun('lothric', 'vagabond', 607);
  S.Events.offByTag('global');
  assert(S.Events.listenerCount() === 1 && S.Events.listenerCount('roomClear') === 1 && S.Events.listenerCount('enemyKill') === 0,
    'startRun 清理全部上一局残留监听器（仅保留新局的 run:core roomClear 监听）');

  game.openClassSelect();
  assert(S.Events.listenerCount() === 0, 'openClassSelect 清空全部监听器（listenerCount === 0）');

  game.startRun('lothric', 'vagabond', 608);
  game.run.addItem('cloud_sword');
  assert(S.Events.listenerCount('beforePlayerHurt') === 1, '持有云剑时挂载 1 个 beforePlayerHurt 监听');
  game.toTitle();
  assert(S.Events.listenerCount() === 0, 'toTitle 清空全部监听器（listenerCount === 0）');

  S.Events.on('runStart', () => {}, 'global');
  S.Events.clear();
  assert(S.Events.listenerCount() === 0, 'S.Events.clear() 清空含 global 在内的全部监听器');

  /* 7. 云剑迁移 */
  console.log('【7. 云剑迁移为被动道具】');
  game.startRun('lothric', 'vagabond', 333);
  clearKeys();
  assert(W.item && W.item.type === 'item' && W.item.itemId === 'cloud_sword' && !W.item.taken,
    '宝箱房抽到 cloud_sword 通用台座');
  putPlayerIn(W.treasureRoom, 0, 0);
  game.player.x = W.item.x;
  game.player.y = W.item.y;
  game.player.invuln = 1;
  frame(2, () => { game.player.invuln = 1; });
  assert(game.run.hasItem('cloud_sword') === true && game.cloudSword === true && W.item.taken === true,
    '拾取宝箱台座后获得被动道具 cloud_sword 且兼容属性 game.cloudSword === true');

  const csEnemy = game.enemies[0];
  csEnemy.reset();
  const csPlayer = game.player;
  csPlayer.x = csEnemy.x - 56;
  csPlayer.y = csEnemy.y;
  csPlayer.face = 0;
  csPlayer.state = 'attack';
  csPlayer.t = 0.06;
  csPlayer.attack = S.ATTACKS.light;
  csPlayer.invuln = 0;
  csPlayer.hp = csPlayer.hpMax;
  const csHpBefore = csPlayer.hp;
  csPlayer.takeDamage(25, csEnemy.x, csEnemy.y, { source: csEnemy });
  assert(csPlayer.hp === csHpBefore && csEnemy.knockT > 0 && Math.abs(csEnemy.vx) + Math.abs(csEnemy.vy) > 0,
    '云剑钩子格挡面前来袭近战并随机击飞敌人');

  let csRenderOk = true;
  try {
    game.draw();
    S.HUD.drawHUD(game.ctx, game);
  } catch (e) {
    csRenderOk = false;
  }
  assert(csRenderOk, '持有云剑时剑身青白光效与 HUD 正常绘制无报错');

  killCurrentBoss();
  game.descend('siofra');
  assert(game.floor === 2 && game.run.hasItem('cloud_sword') === true && game.cloudSword === true,
    '跨层进入第 2 层后云剑依然保留');

  game.cloudSword = false;
  assert(game.run.hasItem('cloud_sword') === false, 'game.cloudSword = false 兼容代理正确移除云剑');
  game.cloudSword = true;
  assert(game.run.hasItem('cloud_sword') === true, 'game.cloudSword = true 兼容代理正确给予云剑');

  const jsFiles = fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js'));
  let badCloudSwordRefs = [];
  for (const jf of jsFiles) {
    if (jf === 'game.js') continue;
    const src = fs.readFileSync(path.join(ROOT, 'js', jf), 'utf8');
    if (/\bcloudSword\b/.test(src)) badCloudSwordRefs.push(jf);
  }
  const gameJsSrc = fs.readFileSync(path.join(ROOT, 'js', 'game.js'), 'utf8');
  const gameCloudMatches = gameJsSrc.match(/\bcloudSword\b/g) || [];
  assert(badCloudSwordRefs.length === 0 && gameCloudMatches.length === 1,
    '源码 js/*.js 中除 game.js 兼容代理外不再存在对 cloudSword 的直接读写');

  /* 8. 主动道具 */
  console.log('【8. 主动道具充能 / KeyQ 施放 / 调试隔离】');
  const orbDef = S.Content.get('debug_ember_orb');
  assert(orbDef && orbDef.tags.indexOf('debug') >= 0 && orbDef.pools.length === 0 &&
    S.Pools.NAMES.every(pn => S.Pools.getPool(pn, { includeSeen: true, includeLocked: true }).every(e => e.id !== 'debug_ember_orb')),
    'debug_ember_orb 带有 debug 标签且未进入任何正式道具池');

  let activeUseCount = 0;
  S.Events.on('activeUse', (p) => { if (p && p.id === 'debug_ember_orb') activeUseCount++; }, 'global');
  game.startRun('lothric', 'vagabond', 444);
  clearKeys();
  assert(game.run.addItem('debug_ember_orb') === true && game.run.active &&
    game.run.active.id === 'debug_ember_orb' && game.run.active.charge === 3,
    '给予 debug_ember_orb 后默认满充能（3/3）');

  game.player.hp = 50;
  S.Input.pressed['KeyQ'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.run.active.charge === 0 && game.player.hp > 50 && activeUseCount === 1,
    '按 KeyQ 施放主动道具后充能清零、回血生效并触发 activeUse');

  assert(game.useActiveItem() === false && activeUseCount === 1, '充能未满时无法施放主动道具');
  S.Events.emit('roomClear', { run: game.run });
  assert(game.run.active.charge === 1, '清房 1 次主动充能 +1（1/3）');
  S.Events.emit('roomClear', { run: game.run });
  assert(game.run.active.charge === 2, '清房 2 次主动充能 +1（2/3）');
  S.Events.emit('roomClear', { run: game.run });
  assert(game.run.active.charge === 3, '清房 3 次主动充能满（3/3）');
  S.Events.emit('roomClear', { run: game.run });
  assert(game.run.active.charge === 3, '清房 4 次主动充能封顶在 3（不溢出）');
  assert(game.useActiveItem() === true && game.run.active.charge === 0 && activeUseCount === 2,
    '再次满充能调用 useActiveItem() 成功并清零');
  S.Events.offByTag('global');

  /* 9. 局状态序列化 */
  console.log('【9. 局状态序列化与反序列化往返】');
  const origRun = new S.Run({
    seed: 424242,
    classId: 'bandit',
    souls: 350,
    kills: 7,
    time: 123.5,
    route: ['lothric', 'siofra'],
    floor: 2,
    flags: { testFlag: true, step: 3 }
  });
  origRun.addItem('cloud_sword');
  origRun.addItem('debug_ember_orb');
  origRun.active.charge = 1;
  origRun.addItem('default_blade');
  origRun.addItem('test_debug_tonic');
  origRun.addItem('test_debug_tonic');

  const serializedJson = origRun.serialize();
  S.Events.clearRun();
  const restoredRun = S.Run.deserialize(serializedJson);

  const fieldsMatch =
    restoredRun.seed === 424242 &&
    restoredRun.classId === 'bandit' &&
    restoredRun.souls === 350 &&
    restoredRun.kills === 7 &&
    restoredRun.time === 123.5 &&
    JSON.stringify(restoredRun.route) === JSON.stringify(['lothric', 'siofra']) &&
    restoredRun.floor === 2 &&
    JSON.stringify(restoredRun.passives) === JSON.stringify(origRun.passives) &&
    restoredRun.active && restoredRun.active.id === 'debug_ember_orb' && restoredRun.active.charge === 1 &&
    JSON.stringify(restoredRun.weapons) === JSON.stringify(origRun.weapons) &&
    restoredRun.equippedWeapon === 'default_blade' &&
    JSON.stringify(restoredRun.consumables) === JSON.stringify({ test_debug_tonic: 2 }) &&
    JSON.stringify(restoredRun.seenItems) === JSON.stringify(origRun.seenItems) &&
    JSON.stringify(restoredRun.flags) === JSON.stringify({ testFlag: true, step: 3 });
  assert(fieldsMatch, 'S.Run serialize / deserialize 往返后全部 16 项字段（含非满充能 charge=1）完全一致');

  S.Events.emit('roomClear', { run: restoredRun });
  assert(restoredRun.active.charge === 2, '反序列化后清房充能仅 +1（无重复绑定 run:core 监听器）');
  assert(S.Events.listenerCount('beforePlayerHurt') === 1, '反序列化后云剑仅绑定 1 次钩子');

  const restoredTwice = S.Run.deserialize(restoredRun.serialize());
  S.Events.emit('roomClear', { run: restoredTwice });
  assert(restoredTwice.active.charge === 3, '连续二次反序列化仍不重复绑定监听器');

  /* 回归：不经过 startRun 直接 deserialize 替换旧局时，自动清理旧道具钩子且保留 global 监听 */
  game.startRun('lothric', 'vagabond', 909);
  let globalKeptCalls = 0;
  S.Events.on('runStart', () => { globalKeptCalls++; }, 'global');
  game.run.addItem('cloud_sword');
  assert(game.run.hasItem('cloud_sword') === true && S.Events.listenerCount('beforePlayerHurt') === 1,
    '替换旧局前当前局持有 cloud_sword 且 beforePlayerHurt 监听数为 1');
  const emptyRunJson = new S.Run({ seed: 2 }).serialize();
  game.run = S.Run.deserialize(emptyRunJson);
  S.Events.emit('runStart', { run: game.run });
  assert(game.run.hasItem('cloud_sword') === false && S.Events.listenerCount('beforePlayerHurt') === 0 && globalKeptCalls === 1,
    '不经 startRun 直接 S.Run.deserialize 替换为空局后清理旧道具钩子（listenerCount=0）且保留 global 监听');
  S.Events.offByTag('global');

  /* 10. 调试 API */
  console.log('【10. 调试菜单 API（__SOULS_TEST__ 隔离模式）】');
  game.startRun('lothric', 'vagabond', 888);
  clearKeys();
  S.Input.pressed['Backquote'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(S.Debug.open === false, '__SOULS_TEST__ 模式下按反引号键不会自动打开调试面板');

  assert(S.Debug.give('cloud_sword') === true && game.run.hasItem('cloud_sword') === true, 'S.Debug.give 正常给予道具');
  assert(S.Debug.remove('cloud_sword') === true && game.run.hasItem('cloud_sword') === false, 'S.Debug.remove 正常移除道具');
  assert(S.Debug.give('debug_ember_orb') === true && game.run.active.id === 'debug_ember_orb', 'S.Debug.give 可给予主动道具');

  const soulsBeforeDbg = game.souls;
  S.Debug.souls(1000);
  assert(game.souls === soulsBeforeDbg + 1000, 'S.Debug.souls(1000) 正常增加余魂');

  game.player.hp = 10;
  game.player.st = 5;
  S.Debug.heal();
  assert(game.player.hp === game.player.hpMax && game.player.st === game.player.stMax, 'S.Debug.heal() 回满生命与精力');

  game.run.active.charge = 0;
  assert(S.Debug.charge() === true && game.run.active.charge === 3, 'S.Debug.charge() 将主动道具充满');

  S.Debug.tp('boss');
  assert(game.currentRoom === W.bossRoom && !W.circleHitsWall(game.player.x, game.player.y, game.player.r) && W.gates.length === 0,
    'S.Debug.tp("boss") 传送至 Boss 房且解除雾门');
  S.Debug.tp('shop');
  assert(game.currentRoom === W.shopRoom, 'S.Debug.tp("shop") 传送至商店');
  S.Debug.tp('treasure');
  assert(game.currentRoom === W.treasureRoom, 'S.Debug.tp("treasure") 传送至宝箱房');

  const combatRoom = game.enemies.find(e => !e.dead && e.room).room;
  putPlayerIn(combatRoom, 0, 0);
  W.sealRoom(combatRoom);
  game.sealedRoom = combatRoom;
  const clearRes = S.Debug.clearRoom();
  assert(clearRes && clearRes.enemies > 0 && !game.roomHasEnemies(combatRoom) && W.gates.length === 0,
    'S.Debug.clearRoom() 清空当前房间敌人并解除雾门');

  const hpExplain = S.Debug.mods('maxHp');
  const allExplain = S.Debug.mods();
  const contentAll = S.Debug.listContent();
  assert(hpExplain && hpExplain.stat === 'maxHp' && Array.isArray(allExplain) && allExplain.length >= 18 &&
    contentAll.some(c => c.id === 'cloud_sword') && contentAll.some(c => c.id === 'default_blade'),
    'S.Debug.mods 与 S.Debug.listContent 返回完整数据');

  S.Debug.seed(13579);
  assert(game.seed === 13579 && game.run && game.run.seed === 13579, 'S.Debug.seed(13579) 以指定种子重开新局');

  /* ==================================================================
   *  v0.5.0 赐福升级与消耗品栏 10 项验收测试组（工作包 E）
   * ================================================================== */

  /* 1. 升级价格与上限校验 */
  console.log('【v0.5.0-1. 升级价格递增 / 魂不足 / 属性上限校验】');
  assert(S.Blessing.CONFIG.attrCap === 99, 'S.Blessing.CONFIG.attrCap 为 99');
  let costMonoOk = true;
  let prevCost = 0;
  for (let lv = 1; lv <= 30; lv++) {
    const c = S.Blessing.cost(lv);
    if (!Number.isInteger(c) || c <= 0 || (lv > 1 && c <= prevCost)) {
      costMonoOk = false;
    }
    prevCost = c;
  }
  assert(costMonoOk, 'Lv1~Lv30 升级价格均为正整数且严格单调递增（Lv1=' + S.Blessing.cost(1) + ', Lv30=' + S.Blessing.cost(30) + '）');
  assert(S.Blessing.totalCost(1, 0) === 0 &&
    S.Blessing.totalCost(1, 3) === S.Blessing.cost(1) + S.Blessing.cost(2) + S.Blessing.cost(3),
    'S.Blessing.totalCost 累计价格计算准确');

  game.startRun('lothric', 'vagabond', 5101);
  clearKeys();
  const lv1Cost = S.Blessing.cost(1);
  const vigor0 = game.run.baseAttrs.vigor;
  game.run.souls = lv1Cost - 1;
  const cantPoor = S.Blessing.canLevelUp(game.run, 'vigor');
  assert(cantPoor && cantPoor.ok === false && cantPoor.reason === 'insufficient_souls',
    '魂不足时 canLevelUp 返回 insufficient_souls');
  assert(S.Blessing.levelUp(game.run, 'vigor') === false &&
    game.run.souls === lv1Cost - 1 && game.run.level === 1 &&
    game.run.baseAttrs.vigor === vigor0 && game.player.attrs.vigor === vigor0,
    '魂不足时 levelUp 返回 false 且不扣魂、不升等级、不改属性');

  game.run.souls = 100000;
  game.run.baseAttrs.vigor = S.Blessing.CONFIG.attrCap;
  const cantCap = S.Blessing.canLevelUp(game.run, 'vigor');
  assert(cantCap && cantCap.ok === false && cantCap.reason === 'attr_capped',
    '属性达到 attrCap(99) 时 canLevelUp 返回 attr_capped');
  assert(S.Blessing.levelUp(game.run, 'vigor') === false &&
    game.run.souls === 100000 && game.run.level === 1 &&
    game.run.baseAttrs.vigor === 99,
    '属性达到上限时 levelUp 返回 false 且不扣魂不超限');
  assert(S.Blessing.canLevelUp(game.run, 'invalid_attr').reason === 'invalid_attr' &&
    S.Blessing.levelUp(game.run, 'invalid_attr') === false,
    '非法属性键拒绝升级');

  /* 2. 升级扣魂、属性同步、衍生数值精度与跨层保持 */
  console.log('【v0.5.0-2. 升级扣魂 / 属性同步 / 衍生数值叠加 Mods 与跨层保持】');
  game.startRun('lothric', 'vagabond', 5102);
  clearKeys();
  game.run.addItem('test_hp_relic');
  game.run.souls = 5000;
  const cLv1 = S.Blessing.cost(1);
  const cLv2 = S.Blessing.cost(2);
  const lvRes1 = S.Blessing.levelUp(game.run, 'strength');
  const lvRes2 = S.Blessing.levelUp(game.run, 'vigor');
  assert(lvRes1 && lvRes1.ok && lvRes2 && lvRes2.ok, '连续升级 strength 与 vigor 成功');
  assert(game.run.souls === 5000 - cLv1 - cLv2 && game.run.level === 3,
    '升级扣魂精确且 run.level 正确递增（余魂=' + game.run.souls + ', Lv=' + game.run.level + '）');
  assert(S.ATTRIBUTES.ORDER.every(k => game.run.baseAttrs[k] === game.player.attrs[k]),
    '升级后 run.baseAttrs 与 player.attrs 逐项同步');

  const expectedAfterUp = S.Mods.apply(
    S.Stats.computePlayerStats(game.run.baseAttrs),
    S.Mods.collectFromRun(game.run)
  ).stats;
  const statKeys20 = [
    'maxHp', 'maxStamina', 'staminaRegen', 'moveSpeed', 'guardSpeed',
    'attackSpeed', 'attackPower', 'reachMul', 'arcMul', 'attackDistance',
    'heavyAttackDistance', 'attackRange', 'heavyAttackRange', 'sectorArea',
    'heavySectorArea', 'damageReduction', 'poise', 'riposteMul',
    'statusBuildup', 'statusProcChance'
  ];
  assert(statKeys20.every(k => game.player.stats[k] === expectedAfterUp[k]),
    '升级后 player.stats 20 项衍生数值精确等于 computePlayerStats(新属性) 叠加 S.Mods');

  killCurrentBoss();
  game.descend('siofra');
  assert(game.floor === 2 && game.run.level === 3 &&
    S.ATTRIBUTES.ORDER.every(k => game.run.baseAttrs[k] === game.player.attrs[k]) &&
    statKeys20.every(k => game.player.stats[k] === expectedAfterUp[k]),
    'enterFloor 跨层后等级、baseAttrs 与 player.attrs 及 20 项衍生数值完整保持');

  game.enterFloor(true, 'siofra');
  assert(S.ATTRIBUTES.ORDER.every(k => game.run.baseAttrs[k] === game.player.attrs[k]) &&
    statKeys20.every(k => game.player.stats[k] === expectedAfterUp[k]),
    'enterFloor(fresh=true) 新建玩家实例时同样精确同步已升级属性与衍生数值');

  /* 3. 生命与精力按比例缩放边界 */
  console.log('【v0.5.0-3. 生命与精力上限变化按比例缩放（完整边界）】');
  S.Content.register({
    id: 'test_stamina_relic',
    kind: 'passive',
    name: { zh: '测试精力护符' },
    desc: { zh: '测试用 maxStamina +50 修正' },
    tags: ['debug'],
    pools: [],
    modifiers: [{ stat: 'maxStamina', op: 'add', value: 50 }]
  });

  game.startRun('lothric', 'vagabond', 5103);
  clearKeys();
  const pScale = game.player;
  game.run.souls = 5000;

  /* 生命边界：满血保持满血 */
  pScale.hp = pScale.hpMax;
  S.Blessing.levelUp(game.run, 'vigor');
  assert(pScale.hp === pScale.hpMax, '满血升级生命上限后保持满血（' + pScale.hp + '/' + pScale.hpMax + '）');

  /* 生命边界：1 血存活至少保留 1（上限上升与上限下降） */
  pScale.hp = 1;
  game.run.addItem('test_hp_relic');
  assert(pScale.hp >= 1 && pScale.hp === Math.max(1, Math.round(1 / (pScale.hpMax - 40) * pScale.hpMax)),
    '1 血时上限上升至少保留 1 血（hp=' + pScale.hp + '）');
  pScale.hp = 1;
  game.run.removeItem('test_hp_relic');
  assert(pScale.hp === 1, '1 血时上限下降仍至少保留 1 血');

  /* 生命边界：部分血量上限上升与下降按比例下调并钳位 */
  game.run.addItem('test_hp_relic');
  const highMaxHp = pScale.hpMax;
  pScale.hp = 100;
  game.run.removeItem('test_hp_relic');
  const lowMaxHp = pScale.hpMax;
  assert(pScale.hp === S.clamp(Math.max(1, Math.round(100 / highMaxHp * lowMaxHp)), 1, lowMaxHp) &&
    pScale.hp < 100 && pScale.hp <= pScale.hpMax,
    '部分血量上限下降按比例下调并钳位（100/' + highMaxHp + ' -> ' + pScale.hp + '/' + lowMaxHp + '）');
  game.run.addItem('test_hp_relic');
  pScale.hp = pScale.hpMax;
  game.run.removeItem('test_hp_relic');
  assert(pScale.hp === pScale.hpMax, '满血时上限下降后依然保持新满血上限');

  /* 生命边界：死亡 / hp <= 0 不复活 */
  pScale.hp = 0;
  pScale.dead = true;
  game.run.addItem('test_hp_relic');
  assert(pScale.hp === 0 && pScale.dead === true, '死亡状态下上限提升不会复活（hp=0, dead=true）');
  game.run.removeItem('test_hp_relic');
  pScale.dead = false;
  pScale.hp = 0;
  pScale.recalcStats();
  assert(pScale.hp === 0, 'hp <= 0 时 recalcStats 保持 0 血不复活');

  /* 精力边界：满精力 / 1 精力 / 部分精力 / 上限下降 / 0 精力 */
  game.startRun('lothric', 'vagabond', 5104);
  const pSt = game.player;
  game.run.souls = 5000;
  pSt.st = pSt.stMax;
  S.Blessing.levelUp(game.run, 'endurance');
  assert(pSt.st === pSt.stMax, '满精力升级耐力后保持满精力（' + pSt.st + '/' + pSt.stMax + '）');

  const stBaseMax = pSt.stMax;
  pSt.st = 50;
  game.run.addItem('test_stamina_relic');
  const stHighMax = pSt.stMax;
  const stAfterUp = Math.round(50 / stBaseMax * stHighMax);
  assert(pSt.st === stAfterUp, '部分精力上限上升按比例缩放（50/' + stBaseMax + ' -> ' + pSt.st + '/' + stHighMax + '）');
  game.run.removeItem('test_stamina_relic');
  assert(pSt.st === Math.round(stAfterUp / stHighMax * pSt.stMax) && pSt.st <= pSt.stMax,
    '部分精力上限下降按比例下调并钳位（' + pSt.st + '/' + pSt.stMax + '）');

  pSt.st = 1;
  game.run.addItem('test_stamina_relic');
  assert(pSt.st >= 1, '1 精力上限上升至少保留 1');
  pSt.st = 1;
  game.run.removeItem('test_stamina_relic');
  assert(pSt.st === 1, '1 精力上限下降仍至少保留 1');
  pSt.st = 0;
  game.run.addItem('test_stamina_relic');
  assert(pSt.st === 0, '0 精力上限变化时保持 0');

  /* 4. 升级界面预分配取消 / 确认 / 空确认 */
  console.log('【v0.5.0-4. 升级界面预分配取消（Esc/closeBlessing）、确认（Enter/applyBatch）与 0 点确认】');
  let ev4LevelUp = 0, ev4Spend = 0;
  S.Events.on('levelUp', () => { ev4LevelUp++; }, 'global');
  S.Events.on('soulsSpend', () => { ev4Spend++; }, 'global');

  game.startRun('lothric', 'vagabond', 5105);
  clearKeys();
  game.run.souls = 2000;
  putPlayerIn(W.shopRoom, 0, 0);
  game.player.x = W.blessingPoint.x;
  game.player.y = W.blessingPoint.y;

  /* 4a: 预分配后按 Esc 取消 */
  S.Input.pressed['KeyE'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.blessingOpen === true, '在商店赐福点按 E 打开升级界面');
  const snap4 = {
    souls: game.run.souls,
    level: game.run.level,
    attrs: Object.assign({}, game.run.baseAttrs),
    hpMax: game.player.hpMax
  };
  S.Input.pressed['KeyD'] = true; // vigor +1
  game.update(1 / 60);
  S.Input.endFrame();
  S.Input.pressed['KeyS'] = true; // cursor -> endurance
  game.update(1 / 60);
  S.Input.endFrame();
  S.Input.pressed['KeyD'] = true; // endurance +1
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.blessingState.pendingAdds.vigor === 1 && game.blessingState.pendingAdds.endurance === 1,
    '键盘 D/S 预分配点数写入 pendingAdds');
  assert(game.run.souls === snap4.souls && game.run.level === snap4.level &&
    game.run.baseAttrs.vigor === snap4.attrs.vigor && ev4LevelUp === 0 && ev4Spend === 0,
    '预分配期间不修改实际魂、等级、属性且不发事件');
  S.Input.pressed['Escape'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.blessingOpen === false && game.run.souls === snap4.souls && game.run.level === snap4.level &&
    game.run.baseAttrs.vigor === snap4.attrs.vigor && game.run.baseAttrs.endurance === snap4.attrs.endurance &&
    game.player.hpMax === snap4.hpMax && ev4LevelUp === 0 && ev4Spend === 0,
    '预分配后按 Esc 取消不产生任何改动、不扣魂不发事件');

  /* 4b: 鼠标点击加点后调用 closeBlessing() 取消 */
  game.openBlessing();
  const strPlusBtn = S.HUD.BLESSING_ATTR_BTNS[2].plus;
  S.Input.mouse.x = strPlusBtn.x + strPlusBtn.w / 2;
  S.Input.mouse.y = strPlusBtn.y + strPlusBtn.h / 2;
  S.Input.mouse.leftHit = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.blessingState.pendingAdds.strength === 1, '鼠标点击 + 按钮可预分配 strength');
  game.closeBlessing();
  assert(game.blessingOpen === false && game.run.souls === snap4.souls && game.run.level === snap4.level &&
    game.run.baseAttrs.strength === snap4.attrs.strength && ev4LevelUp === 0 && ev4Spend === 0,
    '预分配后调用 closeBlessing() 取消不产生任何改动、不扣魂不发事件');

  /* 4c: pendingAdds 全 0 时确认仅关闭，不扣魂不发事件 */
  game.openBlessing();
  S.Input.pressed['Enter'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.blessingOpen === false && game.run.souls === snap4.souls &&
    game.run.level === snap4.level && ev4LevelUp === 0 && ev4Spend === 0,
    'pendingAdds 为 0 时按 Enter 仅关闭界面，不扣魂不发事件');

  /* 4d: 预分配后按 Enter 确认一次性扣魂生效 */
  game.openBlessing();
  S.Input.pressed['KeyD'] = true; // vigor +1
  game.update(1 / 60);
  S.Input.endFrame();
  S.Input.pressed['KeyS'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  S.Input.pressed['KeyS'] = true; // strength
  game.update(1 / 60);
  S.Input.endFrame();
  S.Input.pressed['KeyD'] = true; // strength +1
  game.update(1 / 60);
  S.Input.endFrame();
  const batchCost = S.Blessing.totalCost(1, 2);
  S.Input.pressed['Enter'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.blessingOpen === false && game.run.souls === 2000 - batchCost && game.run.level === 3 &&
    game.run.baseAttrs.vigor === snap4.attrs.vigor + 1 &&
    game.run.baseAttrs.strength === snap4.attrs.strength + 1 &&
    game.player.attrs.vigor === snap4.attrs.vigor + 1 &&
    game.player.hpMax > snap4.hpMax &&
    ev4Spend === 1 && ev4LevelUp === 2,
    '预分配后按 Enter 确认一次性扣魂（' + batchCost + '）、升 2 级并同步属性与事件');

  /* 4e: S.Blessing.applyBatch 直接校验 */
  assert(S.Blessing.applyBatch(game.run, { vigor: 0, endurance: 0 }) === false,
    'applyBatch 传入全 0 预分配返回 false');
  const bRes = S.Blessing.applyBatch(game.run, { arcane: 1 });
  assert(bRes && bRes.ok && bRes.totalCost === S.Blessing.cost(3) && bRes.level === 4 &&
    game.run.baseAttrs.arcane === snap4.attrs.arcane + 1,
    'applyBatch 直接调用正常扣魂并生效');
  S.Events.offByTag('global');

  /* 5. levelUp / soulsSpend / consumableUse 事件参数与重开局防泄漏 */
  console.log('【v0.5.0-5. 新增事件参数完整性与重开局无残留监听器】');
  const ev5 = { levelUp: [], soulsSpend: [], consumableUse: [] };
  S.Events.on('levelUp', p => ev5.levelUp.push(p), 'global');
  S.Events.on('soulsSpend', p => ev5.soulsSpend.push(p), 'global');
  S.Events.on('consumableUse', p => ev5.consumableUse.push(p), 'global');

  game.startRun('lothric', 'vagabond', 5106);
  clearKeys();
  game.run.souls = 1000;
  const oldVig5 = game.run.baseAttrs.vigor;
  const cost5 = S.Blessing.cost(1);
  S.Blessing.levelUp(game.run, 'vigor');
  assert(ev5.levelUp.length === 1 &&
    ev5.levelUp[0].attr === 'vigor' &&
    ev5.levelUp[0].from === oldVig5 &&
    ev5.levelUp[0].to === oldVig5 + 1 &&
    ev5.levelUp[0].level === 2 &&
    ev5.levelUp[0].cost === cost5,
    'levelUp 事件触发且载荷 { attr, from, to, level, cost } 完整精确');
  assert(ev5.soulsSpend.length === 1 &&
    ev5.soulsSpend[0].amount === cost5 &&
    ev5.soulsSpend[0].reason === 'blessing' &&
    ev5.soulsSpend[0].total === 1000 - cost5,
    'soulsSpend 事件触发且载荷 { amount, reason, total } 完整精确');

  game.run.addItem('blood_vial');
  game.player.hp = 60;
  game.run.useConsumable('blood_vial', { run: game.run, game, player: game.player });
  assert(ev5.consumableUse.length === 1 &&
    ev5.consumableUse[0].id === 'blood_vial' &&
    ev5.consumableUse[0].remaining === 0 &&
    ev5.consumableUse[0].player === game.player,
    'consumableUse 事件触发且载荷 { id, remaining, player } 完整精确');

  S.Events.offByTag('global');
  /* 注入局内监听器并验证 startRun / openClassSelect / toTitle 均清理干净 */
  S.Events.on('levelUp', () => {});
  S.Events.on('soulsSpend', () => {}, 'item:leak5');
  S.Events.on('consumableUse', () => {});
  game.startRun('lothric', 'vagabond', 5107);
  assert(S.Events.listenerCount('levelUp') === 0 &&
    S.Events.listenerCount('soulsSpend') === 0 &&
    S.Events.listenerCount('consumableUse') === 0,
    'startRun 后 levelUp / soulsSpend / consumableUse 无残留监听器');

  S.Events.on('levelUp', () => {});
  S.Events.on('soulsSpend', () => {});
  S.Events.on('consumableUse', () => {});
  game.openClassSelect();
  assert(S.Events.listenerCount('levelUp') === 0 &&
    S.Events.listenerCount('soulsSpend') === 0 &&
    S.Events.listenerCount('consumableUse') === 0 &&
    S.Events.listenerCount() === 0,
    'openClassSelect 后无任何残留监听器');

  game.startRun('lothric', 'vagabond', 5108);
  S.Events.on('levelUp', () => {});
  S.Events.on('soulsSpend', () => {});
  S.Events.on('consumableUse', () => {});
  game.toTitle();
  assert(S.Events.listenerCount('levelUp') === 0 &&
    S.Events.listenerCount('soulsSpend') === 0 &&
    S.Events.listenerCount('consumableUse') === 0 &&
    S.Events.listenerCount() === 0,
    'toTitle 后无任何残留监听器');

  /* 6. 1~5 层商店赐福点与界面交互冻结 */
  console.log('【v0.5.0-6. 第 1~5 层商店赐福点、靠近交互与打开期间战斗/计时冻结】');
  const floorBiomes = ['lothric', 'siofra', 'irithyll', 'anor_londo', 'kiln'];
  let allFloorBpOk = true;
  for (let fi = 0; fi < floorBiomes.length; fi++) {
    game.startRun(floorBiomes[fi], 'vagabond', 5200 + fi);
    const bp = W.blessingPoint;
    if (!bp || !W.shopRoom || bp.room !== W.shopRoom ||
        bp.x !== W.shopRoom.cx || bp.y !== W.shopRoom.cy ||
        W.circleHitsWall(bp.x, bp.y, bp.r)) {
      allFloorBpOk = false;
    }
  }
  assert(allFloorBpOk, '第 1~5 层商店房中央均存在合法 S.World.blessingPoint 且不碰撞墙体');

  game.startRun('lothric', 'vagabond', 5210);
  clearKeys();
  putPlayerIn(W.shopRoom, 0, 0);
  game.player.x = W.blessingPoint.x + 20;
  game.player.y = W.blessingPoint.y;
  assert(game.nearestBlessingPoint() === W.blessingPoint, '靠近商店赐福点时 nearestBlessingPoint() 命中');
  game.interact();
  assert(game.blessingOpen === true, '靠近赐福点调用 interact() 打开升级界面');
  let blessingDrawOk = true;
  try {
    game.draw();
  } catch (e) {
    blessingDrawOk = false;
  }
  assert(blessingDrawOk, 'blessingOpen 开启时 HUD.drawBlessingPanel 正常渲染无异常');

  const freezeGameTime = game.time;
  const freezeRunTime = game.run.time;
  const freezePx = game.player.x;
  const freezeEnemy = game.enemies[0];
  const freezeEx = freezeEnemy.x;
  const freezeEt = freezeEnemy.t;
  S.Input.keys['KeyD'] = true;
  frame(20);
  clearKeys();
  assert(game.time === freezeGameTime && game.run.time === freezeRunTime &&
    game.player.x === freezePx && freezeEnemy.x === freezeEx && freezeEnemy.t === freezeEt,
    'blessingOpen 开启期间游戏计时（game.time / run.time）、玩家行动与敌人 AI 完全冻结');
  S.Input.pressed['Escape'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.blessingOpen === false, '按 Esc 关闭升级界面');
  frame(6);
  assert(game.time > freezeGameTime && game.run.time > freezeRunTime,
    '关闭升级界面后局内计时正常恢复推进');

  /* 7. 消耗品全流程 */
  console.log('【v0.5.0-7. 消耗品全流程（0数量/use_item减速互斥/读条结算/受击打断/切换/maxSlots/跨层/序列化）】');
  let ev7UseCount = 0;
  S.Events.on('consumableUse', () => { ev7UseCount++; }, 'global');

  game.startRun('lothric', 'vagabond', 5301);
  clearKeys();
  putPlayerIn(W.startRoom, 0, 0);
  /* 7a: 数量为 0 不能使用 */
  S.Input.pressed['KeyR'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.player.state !== 'use_item' &&
    game.player.startUseConsumable('blood_vial') === false &&
    game.run.useConsumable('blood_vial') === false &&
    ev7UseCount === 0,
    '持有数量为 0 时按 KeyR / startUseConsumable / useConsumable 均无法使用');

  /* 7b: use_item 期间减速、禁止攻击/翻滚/格挡，等到 useTime 结束才消耗并生效 */
  game.run.addItem('blood_vial');
  game.run.addItem('blood_vial');
  const pUse = game.player;
  pUse.hp = 50;
  pUse.st = pUse.stMax;
  S.Input.pressed['KeyR'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(pUse.state === 'use_item' && pUse.useItem && pUse.useItem.id === 'blood_vial',
    '按下 KeyR 进入 use_item 状态');
  assert(game.run.itemCount('blood_vial') === 2 && pUse.hp === 50 && ev7UseCount === 0,
    '进入 use_item 瞬间尚未扣除数量、未回血、未触发 consumableUse');

  const bloodDef = S.Content.get('blood_vial');
  const expectedUseSpeed = pUse.speed * bloodDef.moveMul;
  let stayedInUseItem = true;
  let blockedAttackRollGuard = true;
  frame(12, (i) => {
    S.Input.keys['KeyD'] = true;
    S.Input.keys['ShiftLeft'] = true;
    if (i === 2) S.Input.mouse.leftHit = true;
    if (i === 4) S.Input.pressed['Space'] = true;
    if (i === 6) S.Input.mouse.rightHit = true;
    if (pUse.state !== 'use_item') stayedInUseItem = false;
    if (pUse.blocking) blockedAttackRollGuard = false;
  });
  clearKeys();
  assert(stayedInUseItem && blockedAttackRollGuard && pUse.state === 'use_item',
    'useTime(0.35s) 未结束前持续处于 use_item 且禁止攻击/翻滚/举盾格挡');
  assert(Math.abs(pUse.vx - expectedUseSpeed) < 5,
    'use_item 期间移动速度按 moveMul(' + bloodDef.moveMul + ') 减速（vx=' + pUse.vx.toFixed(1) + ', 期望=' + expectedUseSpeed.toFixed(1) + '）');
  assert(game.run.itemCount('blood_vial') === 2 && pUse.hp === 50 && ev7UseCount === 0,
    '读条未结束前不提前扣除消耗品或回血');

  frame(12, () => { pUse.invuln = 1; }); // 累计 > 0.35s
  assert(pUse.state === 'idle' && pUse.useItem === null, 'useTime 结束后退出 use_item 状态');
  assert(game.run.itemCount('blood_vial') === 1 && pUse.hp > 50 && ev7UseCount === 1,
    'useTime 结束才真正消耗 1 个血瓶、回血生效并触发 consumableUse');

  /* 7c: 受击打断时不消耗也不生效不发事件 */
  pUse.hp = 80;
  pUse.invuln = 0;
  S.Input.pressed['KeyR'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  frame(5);
  assert(pUse.state === 'use_item' && game.run.itemCount('blood_vial') === 1,
    '第二次饮用进入 use_item');
  pUse.takeDamage(15, pUse.x + 30, pUse.y, {});
  assert(pUse.useItem === null && pUse.state === 'hurt', '受击（interruptible: true）打断 use_item');
  frame(30);
  assert(game.run.itemCount('blood_vial') === 1 && pUse.hp < 80 && ev7UseCount === 1,
    '受击打断后既不消耗血瓶也不回血也不触发 consumableUse');

  /* 7d: maxSlots=4 上限、KeyF 与 wheelDelta 切换 */
  S.Content.register({
    id: 'test_cons_slot3',
    kind: 'consumable',
    name: { zh: '测试槽位三' },
    desc: { zh: '测试消耗品 3' },
    tags: ['debug'],
    pools: [],
    onUse: () => true
  });
  S.Content.register({
    id: 'test_cons_slot4',
    kind: 'consumable',
    name: { zh: '测试槽位四' },
    desc: { zh: '测试消耗品 4' },
    tags: ['debug'],
    pools: [],
    onUse: () => true
  });
  S.Content.register({
    id: 'test_cons_slot5',
    kind: 'consumable',
    name: { zh: '测试槽位五' },
    desc: { zh: '测试消耗品 5（应超槽位）' },
    tags: ['debug'],
    pools: [],
    onUse: () => true
  });

  assert(S.ConsumableConfig.maxSlots === 4, 'S.ConsumableConfig.maxSlots 为 4');
  assert(game.run.addItem('debug_stamina_tonic') === true &&
    game.run.addItem('test_debug_tonic') === true &&
    game.run.addItem('test_cons_slot3') === true,
    '填满至 4 种消耗品成功');
  assert(game.run.getConsumableSlots().length === 4 &&
    game.run.addItem('test_cons_slot5') === false &&
    game.run.getConsumableSlots().length === 4,
    '超过 maxSlots=4 时第 5 种消耗品无法入栏');

  assert(game.run.getSelectedConsumable().id === 'blood_vial', '初始选中第 1 槽 blood_vial');
  S.Input.pressed['KeyF'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.run.getSelectedConsumable().id === 'debug_stamina_tonic', '按 KeyF 切换至下一槽位');

  S.Input.wheelDelta = 120;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.run.getSelectedConsumable().id === 'test_debug_tonic' && S.Input.wheelDelta === 0,
    'S.Input.wheelDelta > 0 向后切换栏位并在帧末归零');

  S.Input.wheelDelta = -120;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.run.getSelectedConsumable().id === 'debug_stamina_tonic',
    'S.Input.wheelDelta < 0 向前切换栏位');

  S.Input.pressed['KeyF'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  S.Input.pressed['KeyF'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.run.consumableIndex === 3 && game.run.getSelectedConsumable().id === 'test_cons_slot3',
    'KeyF 连续切换至第 4 槽（index=3）');
  S.Input.pressed['KeyF'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.run.consumableIndex === 0 && game.run.getSelectedConsumable().id === 'blood_vial',
    'KeyF 切换至末尾后循环回到 index=0');

  /* 7e: 跨层保留 & 7f: 序列化往返 */
  S.Input.pressed['KeyF'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  S.Input.pressed['KeyF'] = true;
  game.update(1 / 60);
  S.Input.endFrame(); // index=2 ('test_debug_tonic')
  const orderBeforeFloor = game.run.consumableOrder.slice();
  const idxBeforeFloor = game.run.consumableIndex;
  const countsBeforeFloor = JSON.stringify(game.run.consumables);
  killCurrentBoss();
  game.descend('siofra');
  assert(JSON.stringify(game.run.consumableOrder) === JSON.stringify(orderBeforeFloor) &&
    game.run.consumableIndex === idxBeforeFloor &&
    JSON.stringify(game.run.consumables) === countsBeforeFloor,
    '消耗品槽位、选中索引与数量跨层完整保留');

  const serRun7 = game.run.serialize();
  S.Events.clearRun();
  const deserRun7 = S.Run.deserialize(serRun7);
  assert(JSON.stringify(deserRun7.consumableOrder) === JSON.stringify(orderBeforeFloor) &&
    deserRun7.consumableIndex === idxBeforeFloor &&
    JSON.stringify(deserRun7.consumables) === countsBeforeFloor &&
    deserRun7.getSelectedConsumable().id === 'test_debug_tonic',
    'S.Run.serialize / deserialize 往返一致（含 consumableOrder 与 consumableIndex）');
  S.Events.offByTag('global');

  /* 7g: 回归（Probe 2.5b）—— Debug 关闭当帧同帧输入不透传且保持冻结 */
  game.startRun('lothric', 'vagabond', 5302);
  clearKeys();
  putPlayerIn(W.startRoom, 0, 0);
  game.run.addItem('blood_vial');
  game.run.addItem('debug_stamina_tonic');
  const pDbg = game.player;
  pDbg.hp = 50;

  /* 场景 A：S.Debug.setOpen(true) 后同帧按 Escape 关闭并注入 wheelDelta / KeyR / KeyF */
  S.Debug.setOpen(true);
  const dbgTimeA = game.time;
  const dbgRunTimeA = game.run.time;
  const dbgIdxA = game.run.consumableIndex;
  S.Input.pressed['Escape'] = true;
  S.Input.wheelDelta = 120;
  S.Input.pressed['KeyR'] = true;
  S.Input.pressed['KeyF'] = true;
  game.update(1 / 60);
  game.draw();
  S.Input.endFrame();
  assert(S.Debug.open === false &&
    game.time === dbgTimeA && game.run.time === dbgRunTimeA &&
    game.run.consumableIndex === dbgIdxA &&
    pDbg.state !== 'use_item' && pDbg.state === 'idle' &&
    game.run.itemCount('blood_vial') === 1 && pDbg.hp === 50,
    'Debug 按 Esc 关闭当帧冻结计时且不透传 wheelDelta / KeyR / KeyF');

  /* 下一帧清输入后恢复正常计时与操作 */
  frame(2);
  assert(game.time > dbgTimeA && game.run.time > dbgRunTimeA,
    'Debug 按 Esc 关闭后下一帧正常恢复计时');
  S.Input.pressed['KeyF'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(game.run.consumableIndex === 1, 'Debug 关闭后下一帧 KeyF 切换栏位恢复正常');

  /* 场景 B：模拟捕获阶段直接调用 setOpen(false) 关闭后同帧注入 wheelDelta / KeyR / KeyF */
  S.Debug.setOpen(true);
  const dbgTimeB = game.time;
  const dbgRunTimeB = game.run.time;
  const dbgIdxB = game.run.consumableIndex;
  S.Debug.setOpen(false);
  S.Input.wheelDelta = 120;
  S.Input.pressed['KeyR'] = true;
  S.Input.pressed['KeyF'] = true;
  game.update(1 / 60);
  game.draw();
  S.Input.endFrame();
  assert(S.Debug.open === false &&
    game.time === dbgTimeB && game.run.time === dbgRunTimeB &&
    game.run.consumableIndex === dbgIdxB &&
    pDbg.state !== 'use_item' && pDbg.state === 'idle',
    'Debug 捕获阶段 setOpen(false) 关闭当帧同样冻结计时且不透传 wheelDelta / KeyR / KeyF');

  /* 下一帧清输入后恢复正常计时与使用物品 */
  frame(2);
  assert(game.time > dbgTimeB && game.run.time > dbgRunTimeB,
    'Debug setOpen(false) 关闭后下一帧正常恢复计时');
  S.Input.pressed['KeyR'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(pDbg.state === 'use_item', 'Debug 关闭后下一帧 KeyR 使用消耗品恢复正常');

  /* 8. 血瓶比例回复与 debug_stamina_tonic 池隔离 */
  console.log('【v0.5.0-8. 采血瓶按最大生命比例回复与 debug_stamina_tonic 隔离】');
  const bvDef = S.Content.get('blood_vial');
  const tonicDef = S.Content.get('debug_stamina_tonic');
  assert(bvDef && bvDef.kind === 'consumable' && bvDef.pools.indexOf('shop') >= 0 &&
    S.Pools.getPool('shop', { includeSeen: true }).some(e => e.id === 'blood_vial'),
    'blood_vial 已注册并加入 shop 道具池');
  assert(tonicDef && tonicDef.tags.indexOf('debug') >= 0 && tonicDef.pools.length === 0 &&
    S.Pools.NAMES.every(pn => S.Pools.getPool(pn, { includeSeen: true, includeLocked: true }).every(e => e.id !== 'debug_stamina_tonic')),
    'debug_stamina_tonic 带有 debug 标签且不进入任何正式道具池');

  game.startRun('lothric', 'vagabond', 5401);
  clearKeys();
  const pBv = game.player;
  game.run.addItem('blood_vial');
  game.run.addItem('blood_vial');
  game.run.addItem('blood_vial');
  const ratio = S.ConsumableConfig.bloodVial.healRatio;
  const expectedHeal1 = Math.max(1, Math.round(pBv.hpMax * ratio));
  pBv.hp = 10;
  game.run.useConsumable('blood_vial', { run: game.run, game, player: pBv });
  assert(pBv.hp === 10 + expectedHeal1,
    '采血瓶按 hpMax * healRatio(' + ratio + ') 回复（10 -> ' + pBv.hp + ', +' + expectedHeal1 + '）');

  /* 提升最大生命后验证回复量随 hpMax 同步按比例放大 */
  game.run.addItem('test_hp_relic');
  const expectedHeal2 = Math.max(1, Math.round(pBv.hpMax * ratio));
  pBv.hp = 10;
  game.run.useConsumable('blood_vial', { run: game.run, game, player: pBv });
  assert(expectedHeal2 > expectedHeal1 && pBv.hp === 10 + expectedHeal2,
    '最大生命提高后采血瓶回复量同步按新 hpMax 比例增加（+' + expectedHeal2 + '）');

  /* 不超过 hpMax 上限 */
  pBv.hp = pBv.hpMax - 5;
  game.run.useConsumable('blood_vial', { run: game.run, game, player: pBv });
  assert(pBv.hp === pBv.hpMax, '采血瓶回复不超过 hpMax 上限');

  /* 调试精力露回满精力 */
  game.run.addItem('debug_stamina_tonic');
  pBv.st = 12;
  game.run.useConsumable('debug_stamina_tonic', { run: game.run, game, player: pBv });
  assert(pBv.st === pBv.stMax, 'debug_stamina_tonic 使用后立即回满精力');

  /* 9. S.Difficulty 默认为 1 与非 1 倍率不污染全局 */
  console.log('【v0.5.0-9. S.Difficulty 默认零回归与非 1 倍率不污染 S.ENEMY_STATS】');
  const enemyStatsSnap = JSON.stringify(S.ENEMY_STATS);
  let diffDefaultOk = true;
  for (let fl = 1; fl <= 5; fl++) {
    if (S.Difficulty.enemyHpMul(fl) !== 1 || S.Difficulty.enemyDmgMul(fl) !== 1 ||
        S.Difficulty.enemyPoiseMul(fl) !== 1 || S.Difficulty.soulsMul(fl) !== 1) {
      diffDefaultOk = false;
    }
  }
  assert(diffDefaultOk, 'S.Difficulty 第 1~5 层全部倍率默认返回 1');

  game.startRun('irithyll', 'vagabond', 5501); // floor = 3
  let defaultEnemyParity = true;
  for (const et of ['hollow', 'archer', 'elite']) {
    const baseSt = S.ENEMY_STATS[et];
    const en = new S.Enemy({ type: et, x: W.startRoom.cx, y: W.startRoom.cy, room: W.startRoom, floor: 3 });
    if (en.hpMax !== baseSt.maxHp || en.dmg !== baseSt.attackPower ||
        en.stats.attackPower !== baseSt.attackPower || en.poiseMax !== baseSt.poise ||
        en.souls !== baseSt.souls) {
      defaultEnemyParity = false;
    }
  }
  const defBoss3 = new S.Boss(W.bossSpawn.x, W.bossSpawn.y, 3);
  const baseBossSt = S.ENEMY_STATS.boss;
  const defaultBossParity = defBoss3.hpMax === baseBossSt.maxHp &&
    defBoss3.dmg === baseBossSt.attackPower &&
    defBoss3.stats.attackPower === baseBossSt.attackPower &&
    defBoss3.poiseMax === baseBossSt.poise &&
    defBoss3.souls === baseBossSt.souls;
  assert(defaultEnemyParity && defaultBossParity,
    'S.Difficulty 默认为 1 时第 3 层普通敌人与 Boss 数值与 v0.4.0 完全一致');

  const soulsBeforeDefaultKill = game.souls;
  const testHollow = new S.Enemy({ type: 'hollow', x: W.startRoom.cx, y: W.startRoom.cy, room: W.startRoom, floor: 3 });
  game.onEnemyKilled(testHollow);
  const afterEnemyKillSouls = game.souls - soulsBeforeDefaultKill;
  game.onBossKilled(defBoss3);
  const afterBossKillSouls = game.souls - soulsBeforeDefaultKill - afterEnemyKillSouls;
  assert(afterEnemyKillSouls === S.ENEMY_STATS.hollow.souls &&
    afterBossKillSouls === S.ENEMY_STATS.boss.souls,
    'S.Difficulty 默认为 1 时普通敌人与 Boss 击杀掉魂与 v0.4.0 完全一致');

  const origDiffCfg = Object.assign({}, S.Difficulty.CONFIG);
  try {
    S.Difficulty.CONFIG.hpMulPerFloor = 0.5;
    S.Difficulty.CONFIG.dmgMulPerFloor = 0.25;
    S.Difficulty.CONFIG.poiseMulPerFloor = 0.2;
    S.Difficulty.CONFIG.soulsMulPerFloor = 0.5;

    const scaledElite = new S.Enemy({ type: 'elite', x: W.startRoom.cx, y: W.startRoom.cy, room: W.startRoom, floor: 3 });
    const scaledBoss = new S.Boss(W.bossSpawn.x, W.bossSpawn.y, 3);
    assert(scaledElite.hpMax === Math.round(S.ENEMY_STATS.elite.maxHp * 2.0) &&
      scaledElite.dmg === Math.round(S.ENEMY_STATS.elite.attackPower * 1.5) &&
      scaledElite.stats.attackPower === scaledElite.dmg &&
      scaledElite.poiseMax === Math.round(S.ENEMY_STATS.elite.poise * 1.4),
      '非 1 倍率时第 3 层普通敌人 HP/伤害/attackPower/韧性按倍率准确缩放');
    assert(scaledBoss.hpMax === Math.round(S.ENEMY_STATS.boss.maxHp * 2.0) &&
      scaledBoss.dmg === Math.round(S.ENEMY_STATS.boss.attackPower * 1.5) &&
      scaledBoss.stats.attackPower === scaledBoss.dmg &&
      scaledBoss.poiseMax === Math.round(S.ENEMY_STATS.boss.poise * 1.4),
      '非 1 倍率时第 3 层 Boss HP/伤害/attackPower/韧性按倍率准确缩放');

    const soulsBeforeScaled = game.souls;
    game.onEnemyKilled(scaledElite);
    const scaledEnemyDrop = game.souls - soulsBeforeScaled;
    game.onBossKilled(scaledBoss);
    const scaledBossDrop = game.souls - soulsBeforeScaled - scaledEnemyDrop;
    assert(scaledEnemyDrop === Math.round(S.ENEMY_STATS.elite.souls * 2.0) &&
      scaledBossDrop === Math.round(S.ENEMY_STATS.boss.souls * 2.0),
      '非 1 倍率时击杀掉魂按 soulsMul(floor) 准确缩放');
  } finally {
    Object.assign(S.Difficulty.CONFIG, origDiffCfg);
  }
  assert(JSON.stringify(S.ENEMY_STATS) === enemyStatsSnap,
    '非 1 倍率缩放后未污染全局 S.ENEMY_STATS');

  /* 10. 不升级、无消耗品时 4 出身全 20 项衍生数值零回归 */
  console.log('【v0.5.0-10. 不升级、无消耗品时 4 出身全部 20 项衍生数值与 v0.4.0 完全一致】');
  let v050ParityOk = true;
  for (const cid of S.CLASSES.ORDER) {
    const truth = V033_TRUTH[cid];
    game.startRun('lothric', cid, 5601);
    const pv = S.Blessing.previewStats(game.run, null);
    for (const k of Object.keys(truth)) {
      if (game.player.stats[k] !== truth[k] || pv.stats[k] !== truth[k]) {
        v050ParityOk = false;
      }
    }
    if (game.run.level !== 1 || game.run.getConsumableSlots().length !== 0) {
      v050ParityOk = false;
    }
  }
  assert(v050ParityOk, 'v0.5.0 不升级、无消耗品时 4 个出身（vagabond / hero / warrior / bandit）全部 20 项衍生数值与 v0.4.0 真值完全一致');

  /* 11. 新增道具：末影剑 + 库仑定律（v0.4.0 移植回归） */
  console.log('【v0.5.0-11. 新增道具：末影剑 / 库仑定律】');
  const enderDef = S.Content.get('ender_sword');
  const couDef = S.Content.get('coulomb_law');
  assert(enderDef && enderDef.kind === 'weapon' && enderDef.weaponType === 'ender_sword', '末影剑已注册为武器');
  assert(couDef && couDef.kind === 'passive', '库仑定律已注册为被动道具');
  const treasurePool = S.Pools.getPool('treasure', { includeSeen: true, includeLocked: true }).map(e => e.id);
  assert(treasurePool.indexOf('ender_sword') >= 0 && treasurePool.indexOf('coulomb_law') >= 0 &&
    treasurePool.indexOf('cloud_sword') >= 0, 'treasure 池包含云剑 / 末影剑 / 库仑定律');

  /* 末影剑：蓄力 → 松手掷剑 → 右键瞬移回手 */
  game.startRun('lothric', 'vagabond', 9301);
  clearKeys();
  game.run.addItem('ender_sword');
  const endP = game.player;
  putPlayerIn(W.startRoom, 0, 0);
  endP.invuln = 1;
  endP.st = endP.stMax;
  game.statusOpen = false;
  S.Input.mouse.x = S.W / 2;
  S.Input.mouse.y = S.H / 2;
  S.Input.mouse.rightHit = true;
  S.Input.mouse.right = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(endP.state === 'charge', '装备末影剑后右键进入蓄力');
  for (let i = 0; i < 24; i++) { endP.invuln = 1; S.Input.mouse.right = true; game.update(1 / 60); S.Input.endFrame(); }
  assert(endP.chargeDist > 0, '蓄力光圈向前推进');
  S.Input.mouse.right = false;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(endP.swordOut === true && endP.state !== 'charge', '松手后掷出末影剑');
  endP.blinkCd = 0;
  S.Input.mouse.rightHit = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(endP.swordOut === false, '右键瞬移并把剑收回手上');

  /* 库仑定律：命中链电（至多 3 个目标） */
  game.startRun('lothric', 'vagabond', 9302);
  clearKeys();
  game.run.addItem('coulomb_law');
  const cp = game.player;
  putPlayerIn(W.startRoom, 0, 0);
  cp.invuln = 1;
  const spawnFoe = function (x, y, charge) {
    const foe = new S.Enemy({ type: 'hollow', x: x, y: y, room: W.startRoom, floor: game.floor });
    foe.room = W.startRoom;
    foe.reset();
    foe.x = x; foe.y = y;
    foe.hpMax = 300; foe.hp = 300;
    foe.state = 'stagger'; foe.staggerDur = 99; foe.t = 0;
    foe.charge = charge || 0; foe.chargeT = charge ? 10 : 0;
    game.enemies.push(foe);
    return foe;
  };
  const chainFoes = [];
  for (let i = 0; i < 4; i++) chainFoes.push(spawnFoe(W.startRoom.cx - 300 + i * 100, W.startRoom.cy, 0));
  const chainHp = chainFoes.map(f => f.hp);
  chainFoes[0].takeDamage(20, 20, cp.x, cp.y, {});
  assert(chainFoes[0].hp <= chainHp[0] - 20, '电击使命中目标受到额外伤害');
  assert(chainFoes[1].hp < chainHp[1] && chainFoes[2].hp < chainHp[2], '电击传导到第二、第三个敌人');
  assert(chainFoes[3].hp === chainHp[3], '电击最多只影响 3 个敌人');

  /* 云剑 + 库仑定律：格挡后给敌人挂电荷，格挡本身不造成电击伤害 */
  game.startRun('lothric', 'vagabond', 9303);
  clearKeys();
  game.run.addItem('cloud_sword');
  game.run.addItem('coulomb_law');
  const ccFoe = game.enemies[0];
  ccFoe.reset();
  ccFoe.hpMax = 300; ccFoe.hp = 300;
  const ccp = game.player;
  putPlayerIn(ccFoe.room, 0, 0);
  ccp.x = ccFoe.x - 56; ccp.y = ccFoe.y; ccp.face = 0;
  ccp.state = 'attack'; ccp.t = 0.06; ccp.attack = S.ATTACKS.light; ccp.attackHits = []; ccp.invuln = 0;
  const ccHp = ccp.hp, ccFoeHp = ccFoe.hp;
  ccp.takeDamage(25, ccFoe.x, ccFoe.y, { source: ccFoe });
  assert(ccp.hp === ccHp, '云剑格挡免伤');
  assert(ccFoe.charge === 1 || ccFoe.charge === -1, '格挡后敌人获得随机电荷');
  assert(ccFoe.hp === ccFoeHp, '格挡本身不造成电击伤害');

  /* 末影剑 + 库仑定律：掷剑后电场造成电击，带电敌人被眩晕 */
  game.startRun('lothric', 'vagabond', 9304);
  clearKeys();
  game.run.addItem('coulomb_law');
  game.run.addItem('ender_sword');
  const fp = game.player;
  putPlayerIn(W.startRoom, 0, 0);
  fp.invuln = 1;
  fp.face = 0;
  fp.chargeDist = 120;
  fp.throwSword();
  const fieldCharge = spawnFoe(fp.swordX + 40, fp.swordY, 1);
  const fieldPlain = spawnFoe(fp.swordX, fp.swordY + 120, 0);
  const fcHp = fieldCharge.hp, fpPlainHp = fieldPlain.hp;
  for (let i = 0; i < 34; i++) { fp.invuln = 1; game.update(1 / 60); S.Input.endFrame(); }
  assert(game.coulombField && game.coulombField.r === 220, '末影剑掷出后生成半径 220 的圆形电场');
  assert(fieldCharge.hp < fcHp && fieldPlain.hp < fpPlainHp, '电场对范围内敌人造成电击伤害');
  assert(fieldCharge.paralyzeT > 0, '带电敌人被电场眩晕');
  assert(fieldPlain.paralyzeT === 0, '未带电敌人不会被电场眩晕');

  /* 12. 雷公电母双 Boss（随机 Boss 的另一分支） */
  console.log('【v0.5.0-12. 雷公电母双 Boss】');
  game.forceBossKind = 'duo';
  game.startRun('lothric', 'vagabond', 9401);
  clearKeys();
  const duo = game.boss;
  assert(duo && duo.members && duo.members.length === 2, '雷公电母为双 Boss（两名成员）');
  assert(duo.members[0].name === '雷公' && duo.members[1].name === '电母', '双 Boss 名称为雷公 / 电母');
  assert(duo.members[0].hpMax > 0 && duo.members[1].hpMax > 0 &&
    duo.members[0].hpMax !== duo.members[1].hpMax, '两名 Boss 拥有独立血量');

  putPlayerIn(W.bossRoom, -260, 0);
  game.startBossFight();
  assert(duo.state === 'intro' && duo.introT > 0, '进入 Boss 房播放两极电荷登场动画');
  let introFrames = 0;
  while (duo.state === 'intro' && introFrames < 240) {
    game.player.invuln = 1;
    game.update(1 / 60);
    S.Input.endFrame();
    introFrames++;
  }
  assert(duo.state === 'fight' && duo.members[0].active && duo.members[1].active,
    '登场动画结束后两只 Boss 进入战斗');

  /* 雷公近战命中：额外电击 + 玩家挂电荷 */
  const lei = duo.members[0];
  const dian = duo.members[1];
  const dp = game.player;
  dian.state = 'stagger'; dian.staggerDur = 99; dian.t = 0;
  dp.x = lei.x - 70;
  dp.y = lei.y;
  dp.face = 0;
  dp.invuln = 0;
  dp.hp = dp.hpMax;
  const hpBeforeLei = dp.hp;
  lei.state = 'windup';
  lei.t = 0.56;
  duo.updateMember(lei, 1 / 60, game);
  assert(dp.hp < hpBeforeLei, '雷公近战命中玩家造成伤害');
  assert(dp.charge && (dp.charge.polarity === 1 || dp.charge.polarity === -1), '雷公命中后玩家获得随机电荷');

  /* 云剑格挡雷公：电荷落到云剑上、玩家不受伤害 */
  game.run.addItem('cloud_sword');
  dp.hp = dp.hpMax;
  dp.invuln = 0;
  dp.state = 'attack';
  dp.t = 0.06;
  dp.attack = S.ATTACKS.light;
  dp.attackHits = [];
  dp.face = 0;
  dp.charge = null;
  dp.cloudCharge = null;
  const hpBeforeBlock = dp.hp;
  lei.state = 'windup';
  lei.t = 0.56;
  duo.updateMember(lei, 1 / 60, game);
  assert(dp.hp === hpBeforeBlock, '云剑格挡雷公攻击免伤');
  assert(dp.cloudCharge && dp.cloudCharge.t > 0, '云剑格挡后电荷蓄在云剑上');

  /* 云剑蓄电 + 玩家在电场内：当前装备的武器被电场吸走（每个电场一次），效果等同掷剑 */
  dp.state = 'idle';
  dp.x = W.bossRoom.cx;
  dp.y = W.bossRoom.cy;
  dp.invuln = 1;
  dp.swordOut = false;
  dp.swordWeaponId = null;
  lei.state = 'stagger'; lei.staggerDur = 99; lei.t = 0;
  dian.state = 'stagger'; dian.staggerDur = 99; dian.t = 0;
  duo.fields.length = 0;
  const yankField = { x: dp.x, y: dp.y, r: 160, t: 6, tickT: 0.5, polarity: -1, stunDone: true, swordDone: false, cloudDone: false };
  duo.fields.push(yankField);
  game.hitstop = 0;
  for (let i = 0; i < 120 && !yankField.cloudDone; i++) { dp.invuln = 1; game.update(1 / 60); S.Input.endFrame(); }
  assert(yankField.cloudDone && dp.swordOut && dp.cloudCharge === null && dp.swordWeaponId,
    '云剑蓄电时玩家在电场内，手上的武器被电场吸走');
  assert(S.dist(dp.swordX, dp.swordY, yankField.x, yankField.y) <= yankField.r,
    '被吸走的武器落在电场随机位置');
  let cloudDropRenderOk = true;
  try { game.draw(); } catch (e) { cloudDropRenderOk = false; }
  assert(cloudDropRenderOk, '武器被吸走状态渲染无报错');
  /* 剑离手期间无法攻击 / 格挡 */
  dp.state = 'idle';
  dp.x = yankField.x;
  dp.y = yankField.y + 130;
  dp.invuln = 1;
  game.statusOpen = false;
  S.Input.mouse.x = S.W / 2;
  S.Input.mouse.y = S.H / 2;
  S.Input.mouse.leftHit = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(dp.state !== 'attack', '武器被吸走后无法攻击');
  S.Input.keys['ShiftLeft'] = true;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(dp.state !== 'guard' && !dp.blocking, '武器被吸走后无法格挡');
  clearKeys();
  /* 走近掉落的武器拾回 */
  dp.x = dp.swordX;
  dp.y = dp.swordY;
  dp.swordPickT = 0;
  game.update(1 / 60);
  S.Input.endFrame();
  assert(dp.swordOut === false, '走近掉落的武器即可拾回');

  /* 云剑电荷在下一次掷剑时转移到剑上 */
  game.run.addItem('ender_sword');
  dp.swordOut = false;
  dp.cloudCharge = { polarity: 1, t: 15 };
  dp.state = 'idle';
  dp.face = 0;
  dp.chargeDist = 100;
  dp.throwSword();
  assert(dp.swordCharge && !dp.cloudCharge, '掷出末影剑时云剑电荷转移到剑上');

  /* 电母电场：异性电荷眩晕一次并消耗；同极不眩晕 */
  dian.state = 'stagger'; dian.staggerDur = 99; dian.t = 0;
  lei.state = 'stagger'; lei.staggerDur = 99; lei.t = 0;
  dp.x = W.bossRoom.cx;
  dp.y = W.bossRoom.cy;
  dp.invuln = 1;
  dp.stunT = 0;
  dp.charge = { polarity: 1, t: 10 };
  duo.fields.length = 0;
  duo.spawnField(dp.x, dp.y);
  game.hitstop = 0;
  for (let i = 0; i < 40; i++) { dp.invuln = 1; game.update(1 / 60); S.Input.endFrame(); }
  assert(dp.stunT > 0, '玩家带正电荷进入负电场被眩晕');
  assert(dp.charge === null, '被电场眩晕后玩家电荷被消耗');
  dp.stunT = 0;
  dp.charge = { polarity: -1, t: 10 };
  duo.fields.length = 0;
  duo.spawnField(dp.x, dp.y);
  game.hitstop = 0;
  for (let i = 0; i < 40; i++) { dp.invuln = 1; game.update(1 / 60); S.Input.endFrame(); }
  assert(dp.stunT === 0 && dp.charge, '同极电荷进入电场不会被眩晕');

  /* 剑上电荷会被电场吸到随机位置，且每个电场只生效一次 */
  dp.charge = null;
  dp.swordOut = true;
  dp.swordWeaponId = 'ender_sword';
  dp.swordCharge = { polarity: 1 };
  const sfx = dp.x + 300, sfy = dp.y;
  dp.swordX = sfx - 60;
  dp.swordY = sfy;
  const sX0 = dp.swordX, sY0 = dp.swordY;
  duo.fields.length = 0;
  const attractField = { x: sfx, y: sfy, r: 160, t: 6, tickT: 0.5, polarity: -1, stunDone: true, swordDone: false };
  duo.fields.push(attractField);
  game.hitstop = 0;
  for (let i = 0; i < 40; i++) { dp.invuln = 1; game.update(1 / 60); S.Input.endFrame(); }
  assert(attractField.swordDone && dp.swordCharge === null, '带电荷的剑被电场吸引并消耗电荷');
  assert(dp.swordOut && (dp.swordX !== sX0 || dp.swordY !== sY0), '剑被吸到电场内不同位置');

  /* 两只都死亡后才结算：先死一只不结算，第二只死亡进入湮灭动画后过关 */
  game.portals.length = 0;
  game.bossDefeated = false;
  duo.fields.length = 0;
  duo.members[0].active = true;
  duo.members[0].hp = 1;
  duo.members[0].takeDamage(999, 0, 0, 0, {});
  assert(!game.bossDefeated && duo.state === 'one_down', '只击杀一只 Boss 不结算并进入单只阶段');
  duo.members[1].active = true;
  duo.members[1].hp = 1;
  duo.members[1].takeDamage(999, 0, 0, 0, {});
  assert(duo.state === 'annihilate', '两只 Boss 都死亡后进入电荷湮灭动画');
  game.hitstop = 0;
  for (let i = 0; i < 190; i++) { dp.invuln = 1; game.update(1 / 60); S.Input.endFrame(); }
  assert(duo.dead && game.bossDefeated && !game.bossActive, '湮灭动画结束后双 Boss 过关结算');
  assert(game.portals.length === 2, '双 Boss 结算后正常开启分支传送门');

  game.forceBossKind = 'ash';

  /* ==================================================================
   *  v0.8.0 像素画风与资产管线验证
   * ================================================================== */
  console.log('【v0.8.0-1. 无头环境自动降级与资源包挂载】');
  assert(typeof Image === 'undefined', 'Node 无头环境下 typeof Image === "undefined"');
  assert(S.ASSETS && S.ASSETS.entries && S.ASSETS.entries.vagabond && S.ASSETS.entries.hollow_soldier &&
    S.ASSETS.entries.lothric_tiles && S.ASSETS.entries.crate, 'S.ASSETS 正确挂载全部资产包');
  let preloadSyncOk = false;
  S.Sprites.preload(function () { preloadSyncOk = true; });
  assert(preloadSyncOk === true && S.Sprites.isReady() === true && S.Sprites.isHeadless() === true,
    '无头环境 S.Sprites.preload 同步就绪且无报错');
  assert(S.Sprites.has('vagabond', 'attack_light_side') && S.Sprites.has('hollow_soldier', 'attack_down') &&
    S.Sprites.has('lothric_tiles', 'fog_gate') && S.Sprites.has('crate'),
    'S.Sprites.has 可正确查询角色/敌人/地砖/道具标签');
  assert(game.renderMode === 'vector' && game.viewportId === '640x360',
    '无头环境自动降级为 renderMode="vector" 与 viewportId="640x360"');
  assert(S.Camera.viewW === S.W && S.Camera.viewH === S.H,
    '无头降级下摄像机逻辑视口保持 1280×720');
  game.setRenderMode('pixel');
  assert(game.renderMode === 'vector', '无头环境拒绝切换至 pixel 模式且不报错');

  console.log('【v0.8.0-2. 朝向解析 S.Sprites.resolveFacing】');
  const facingCases = [
    { ang: 0, dir: 'side', flipX: false, label: '正右 0' },
    { ang: Math.PI * 0.25, dir: 'side', flipX: false, label: '右下临界 PI/4' },
    { ang: -Math.PI * 0.25, dir: 'side', flipX: false, label: '右上临界 -PI/4' },
    { ang: Math.PI * 0.5, dir: 'down', flipX: false, label: '正下 PI/2' },
    { ang: Math.PI * 0.3, dir: 'down', flipX: false, label: '偏下 0.3PI' },
    { ang: -Math.PI * 0.5, dir: 'up', flipX: false, label: '正上 -PI/2' },
    { ang: -Math.PI * 0.3, dir: 'up', flipX: false, label: '偏上 -0.3PI' },
    { ang: Math.PI, dir: 'side', flipX: true, label: '正左 PI' },
    { ang: -Math.PI, dir: 'side', flipX: true, label: '正左 -PI' },
    { ang: Math.PI * 0.75, dir: 'side', flipX: true, label: '左下临界 3PI/4' },
    { ang: -Math.PI * 0.75, dir: 'side', flipX: true, label: '左上临界 -3PI/4' },
    { ang: Math.PI * 2.5, dir: 'down', flipX: false, label: '越界角度归一化 2.5PI -> 下' },
    { ang: -Math.PI * 3, dir: 'side', flipX: true, label: '越界角度归一化 -3PI -> 左镜像' }
  ];
  let facingAllOk = true;
  for (const fc of facingCases) {
    const r = S.Sprites.resolveFacing(fc.ang);
    if (!r || r.dir !== fc.dir || r.flipX !== fc.flipX) {
      facingAllOk = false;
      console.error('    facing mismatch:', fc.label, 'got', r);
    }
  }
  assert(facingAllOk, 'resolveFacing 在全部四方向/对角线/临界值与越界角度解析准确（' + facingCases.length + ' 组）');

  console.log('【v0.8.0-3. 动画播放器与玩法阶段/attackSpeed 映射】');
  const checkAttackPhases = function (spriteId, animName, dir) {
    const pack = S.Sprites.get(spriteId);
    const tag = pack && pack.tags && pack.tags[animName + '_' + dir];
    if (!pack || !tag) return false;
    const len = (tag.to | 0) - (tag.from | 0) + 1;
    const sf = tag.strikeFrame;
    const w0 = S.Sprites.resolveFrame(spriteId, animName, dir, { phase: 'windup', t: 0, dur: 0.2 });
    const w1 = S.Sprites.resolveFrame(spriteId, animName, dir, { phase: 'windup', t: 0.199, dur: 0.2 });
    const a0 = S.Sprites.resolveFrame(spriteId, animName, dir, { phase: 'active', t: 0, dur: 0.1 });
    const a1 = S.Sprites.resolveFrame(spriteId, animName, dir, { phase: 'active', t: 0.09, dur: 0.1 });
    const r0 = S.Sprites.resolveFrame(spriteId, animName, dir, { phase: 'recover', t: 0, dur: 0.2 });
    const r1 = S.Sprites.resolveFrame(spriteId, animName, dir, { phase: 'recover', t: 0.2, dur: 0.2 });
    return w0.frameInTag === 0 &&
      w1.frameInTag >= 0 && w1.frameInTag <= sf - 1 &&
      a0.frameInTag === sf && a1.frameInTag === sf &&
      r0.frameInTag === sf + 1 && r1.frameInTag === len - 1 && r1.finished === true;
  };
  assert(checkAttackPhases('vagabond', 'attack_light', 'side') &&
    checkAttackPhases('vagabond', 'attack_light', 'down') &&
    checkAttackPhases('vagabond', 'attack_heavy', 'side') &&
    checkAttackPhases('vagabond', 'attack_heavy', 'up'),
    '流浪骑士 attack_light / attack_heavy 前摇-判定(strikeFrame)-后摇严格映射');
  assert(checkAttackPhases('hollow_soldier', 'attack', 'side') &&
    checkAttackPhases('hollow_soldier', 'attack', 'down') &&
    checkAttackPhases('hollow_soldier', 'attack', 'up'),
    '亡者士兵 attack 前摇-判定(strikeFrame)-后摇严格映射');

  /* attackSpeed 1.5x 缩放测试：玩家攻速提高时，总时长按比例缩短而判定段始终锁定 strikeFrame */
  game.startRun('lothric', 'vagabond', 8001);
  clearKeys();
  const ap = game.player;
  ap.stats.attackSpeed = 1.0;
  ap.startAttack('heavy', 0);
  const atk1x = Object.assign({}, ap.attack);
  ap.state = 'idle'; ap.st = ap.stMax;
  ap.stats.attackSpeed = 1.5;
  ap.startAttack('heavy', 0);
  const atk15x = Object.assign({}, ap.attack);
  const fScaledWindup = S.Sprites.resolveFrame('vagabond', 'attack_heavy', 'side',
    { phase: 'windup', t: atk15x.windup * 0.9, dur: atk15x.windup });
  const fScaledActive = S.Sprites.resolveFrame('vagabond', 'attack_heavy', 'side',
    { phase: 'active', t: atk15x.active * 0.5, dur: atk15x.active });
  const fScaledRecover = S.Sprites.resolveFrame('vagabond', 'attack_heavy', 'side',
    { phase: 'recover', t: atk15x.recover * 0.1, dur: atk15x.recover });
  const heavySf = S.Sprites.get('vagabond').tags.attack_heavy_side.strikeFrame;
  assert(atk15x.windup < atk1x.windup && atk15x.active < atk1x.active && atk15x.recover < atk1x.recover,
    'attackSpeed=1.5 时前摇/判定/后摇时长同步缩短');
  assert(fScaledWindup.frameInTag < heavySf && fScaledActive.frameInTag === heavySf &&
    fScaledRecover.frameInTag > heavySf,
    'attackSpeed=1.5 缩放下 active 仍精准锁定 strikeFrame=' + heavySf);

  /* 自由时间循环播放、单次死亡定格与 strike 帧事件 */
  const idlePlayer = S.Sprites.createPlayer('vagabond');
  let idleFirstIdx = null;
  let idleWrappedOk = false;
  for (let i = 0; i < 40; i++) {
    const res = S.Sprites.updateAnim(idlePlayer, 0.05, { action: 'idle', dir: 'down' });
    if (i === 0) idleFirstIdx = res.frameInTag;
    if (i > 10 && res.frameInTag === idleFirstIdx && !res.finished) idleWrappedOk = true;
  }
  assert(idleWrappedOk, '自由时间循环动画（idle_down）可正常循环回绕且不结束');

  const deathPlayer = S.Sprites.createPlayer('vagabond');
  let deathRes = null;
  for (let i = 0; i < 40; i++) {
    deathRes = S.Sprites.updateAnim(deathPlayer, 0.1, { action: 'death', dir: 'down' });
  }
  const deathTag = S.Sprites.get('vagabond').tags.death_down;
  const deathLen = (deathTag.to | 0) - (deathTag.from | 0) + 1;
  assert(deathRes && deathRes.finished === true && deathRes.frameInTag === deathLen - 1,
    '单次动画（death_down）播完后定格在末帧（frameInTag=' + deathRes.frameInTag + '）');

  const evPlayer = S.Sprites.createPlayer('vagabond');
  const firedList = [];
  for (let i = 0; i < 20; i++) {
    S.Sprites.updateAnim(evPlayer, 0.05, {
      action: 'attack_light',
      dir: 'side',
      onEvent: function (evName, frameIdx, frameInTag) {
        firedList.push({ evName, frameIdx, frameInTag });
      }
    });
  }
  assert(firedList.length === 1 && firedList[0].evName === 'strike' &&
    firedList[0].frameInTag === S.Sprites.get('vagabond').tags.attack_light_side.strikeFrame,
    '单次攻击自由播放经过 strikeFrame 时精确触发一次 strike 事件');

  console.log('【v0.8.0-4. 三档可视区域：摄像机钳制、反投影与瞄准精度】');
  game.startRun('lothric', 'vagabond', 8002);
  const bnd = game.bounds();
  const vpIds = ['512x288', '576x324', '640x360'];
  let vpAllOk = true;
  for (const vid of vpIds) {
    const vp = game.setViewport(vid);
    if (S.Camera.viewW !== vp.viewW || S.Camera.viewH !== vp.viewH) vpAllOk = false;

    S.Camera.snap(bnd.x0 - 500, bnd.y0 - 500, bnd);
    const minOk = Math.abs(S.Camera.ox - bnd.x0) < 1e-6 && Math.abs(S.Camera.oy - bnd.y0) < 1e-6;
    S.Camera.snap(bnd.x1 + 500, bnd.y1 + 500, bnd);
    const maxOk = Math.abs(S.Camera.ox - (bnd.x1 - vp.viewW)) < 1e-6 &&
      Math.abs(S.Camera.oy - (bnd.y1 - vp.viewH)) < 1e-6;
    S.Camera.follow(bnd.x0 - 999, bnd.y1 + 999, 1.0, bnd, 0, 0);
    S.Camera.update(0);
    const followOk = S.Camera.ox >= bnd.x0 - 1e-6 && S.Camera.ox <= bnd.x1 - vp.viewW + 1e-6 &&
      S.Camera.oy >= bnd.y0 - 1e-6 && S.Camera.oy <= bnd.y1 - vp.viewH + 1e-6;

    S.Camera.snap(W.startRoom.cx, W.startRoom.cy, bnd);
    let rtOk = true;
    for (const pt of [{ x: 0, y: 0 }, { x: 640, y: 360 }, { x: 1280, y: 720 }, { x: 321, y: 517 }]) {
      const wPt = S.Camera.screenToWorld(pt.x, pt.y);
      const sPt = S.Camera.worldToScreen(wPt.x, wPt.y);
      if (Math.abs(sPt.x - pt.x) > 1e-6 || Math.abs(sPt.y - pt.y) > 1e-6) rtOk = false;
    }

    const wx = W.startRoom.cx + 123;
    const wy = W.startRoom.cy - 77;
    const scrTarget = S.Camera.worldToScreen(wx, wy);
    S.Input.mouse.x = scrTarget.x;
    S.Input.mouse.y = scrTarget.y;
    const expectedAim = Math.atan2(wy - W.startRoom.cy, wx - W.startRoom.cx);
    const gotAim = S.Input.aimAngle(W.startRoom.cx, W.startRoom.cy);
    const aimOk = Math.abs(S.angDiff(gotAim, expectedAim)) < 1e-6;

    if (!minOk || !maxOk || !followOk || !rtOk || !aimOk) {
      vpAllOk = false;
      console.error('    viewport check failed:', vid, { minOk, maxOk, followOk, rtOk, aimOk });
    }
  }
  game.setViewport('640x360');
  assert(vpAllOk, '三档可视区域（512×288 / 576×324 / 640×360）边界钳制、双向坐标换算与 aimAngle 均精准');

  console.log('【v0.8.0-5. toggleRenderMode 切换不改变任何玩法状态】');
  game.startRun('lothric', 'vagabond', 8003);
  clearKeys();
  const tp = game.player;
  putPlayerIn(W.startRoom, 35, -25);
  tp.hp = 77; tp.st = 63; tp.face = 0.75;
  game.souls = 321;
  frame(5);
  const snapGameplay = function () {
    return JSON.stringify({
      px: tp.x, py: tp.y, hp: tp.hp, st: tp.st, face: tp.face, state: tp.state,
      souls: game.souls, kills: game.kills, time: game.time,
      room: game.currentRoom ? [game.currentRoom.gx, game.currentRoom.gy] : null,
      run: game.run ? { level: game.run.level, items: game.run.items, seed: game.run.seed } : null,
      enemies: game.enemies.map(e => ({ x: e.x, y: e.y, hp: e.hp, state: e.state, dead: e.dead }))
    });
  };
  const stateBeforeToggle = snapGameplay();
  const hadImage = typeof global.Image !== 'undefined';
  const origImage = global.Image;
  try {
    global.Image = function MockImage() {};
    const m1 = game.toggleRenderMode();
    const stateAfterPixel = snapGameplay();
    const m2 = game.toggleRenderMode();
    const stateAfterVector = snapGameplay();
    assert(m1 === 'pixel' && m2 === 'vector',
      'toggleRenderMode 可在 pixel <-> vector 间正确切换');
    assert(stateAfterPixel === stateBeforeToggle && stateAfterVector === stateBeforeToggle,
      '切换渲染模式前后玩家坐标/血量/精力/敌人/房间/run/time 100% 保持不变');
  } finally {
    if (hadImage) global.Image = origImage;
    else delete global.Image;
    game.setRenderMode('vector');
  }

  /* 清理测试尾部监听器，保持运行环境干净 */
  S.Events.clearRun();

  console.log('\n结果：' + (failures === 0 ? '全部通过' : failures + ' 项失败'));
  process.exit(failures === 0 ? 0 : 1);
} catch (err) {
  console.error('\n运行时异常：');
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
}
