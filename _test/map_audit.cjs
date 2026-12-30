/* 房间地图几何审计：检查全 9 大区域跨层地图的墙 / 石柱 / 门洞是否严丝合缝，既不漏缝也不重叠 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

global.window = global;
for (const f of ['core.js', 'biomes.js', 'world.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), { filename: f });
}

const S = global.S;
const W = S.World;
const BIOMES = S.Biomes.ids();

let failures = 0;
function assert(cond, msg) {
  if (!cond) {
    failures++;
    console.error('  ✗ ' + msg);
  } else {
    console.log('  ✓ ' + msg);
  }
}

/* 严格内部：点是否落在矩形内（不含边界） */
function inside(x, y, r) {
  return x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
}

function covers(x, y) {
  let n = 0;
  for (const w of W.walls) if (inside(x, y, w)) n++;
  for (const p of W.posts) if (inside(x, y, p)) n++;
  return n;
}

function inDoorGap(x, y, room) {
  for (const d of W.DIRS) {
    if (!room.doors[d.k]) continue;
    if (inside(x, y, W.doorRect(room, d.k))) return true;
  }
  return false;
}

const STEP = 4;
const HALF = W.WALL / 2;
const ROUNDS = 90;

console.log('【逐房间审计：' + ROUNDS + ' 张地图（覆盖全部 ' + BIOMES.length + ' 大区域与 1~8 层）】');
let gapBad = 0, overlapBad = 0, doorBad = 0, solidBad = 0, adjNoDoorBad = 0, specialAdjBad = 0;
let sampled = 0;
let worst = null;

for (let round = 0; round < ROUNDS; round++) {
  const biomeId = BIOMES[round % BIOMES.length];
  const fl = (round % 8) + 1;
  W.generate(fl, biomeId);

  for (const room of W.rooms) {
    const x0 = room.x0 - HALF, x1 = room.x1 + HALF;
    const y0 = room.y0 - HALF, y1 = room.y1 + HALF;

    for (let x = x0 + STEP / 2; x < x1; x += STEP) {
      for (let y = y0 + STEP / 2; y < y1; y += STEP) {
        const inInterior = x > room.x0 && x < room.x1 && y > room.y0 && y < room.y1;
        if (inInterior) continue;
        sampled++;
        const n = covers(x, y);
        const gap = inDoorGap(x, y, room);
        if (gap) {
          if (n !== 0) { doorBad++; worst = [biomeId, room.gx, room.gy, x, y, n]; }
        } else if (n === 0) {
          solidBad++;
          if (!worst) worst = ['solid-gap', biomeId, room.gx, room.gy, x, y];
        } else if (n > 1) {
          overlapBad++;
          if (!worst) worst = ['overlap', biomeId, room.gx, room.gy, x, y, n];
        }
      }
    }
  }

  for (const room of W.rooms) {
    for (const d of W.DIRS) {
      const nb = W.grid[W.key(room.gx + d.dx, room.gy + d.dy)];
      if (nb && (!room.doors[d.k] || !nb.doors[d.o])) {
        adjNoDoorBad++;
        if (!worst) worst = ['adj-no-door', biomeId, fl, room.gx, room.gy, d.k];
      }
      if (!room.doors[d.k]) continue;
      if (!nb || !nb.doors[d.o]) gapBad++;
    }
  }

  const specials = [W.bossRoom, W.treasureRoom, W.shopRoom];
  for (const sr of specials) {
    if (!sr) {
      specialAdjBad++;
      if (!worst) worst = ['missing-special', biomeId, fl];
      continue;
    }
    let doorsCount = 0;
    let gridAdjCount = 0;
    let touchesSpecial = false;
    for (const d of W.DIRS) {
      if (sr.doors[d.k]) doorsCount++;
      const nb = W.grid[W.key(sr.gx + d.dx, sr.gy + d.dy)];
      if (nb) {
        gridAdjCount++;
        if (specials.indexOf(nb) >= 0) touchesSpecial = true;
      }
    }
    if (doorsCount !== 1 || gridAdjCount !== 1 || touchesSpecial) {
      specialAdjBad++;
      if (!worst) worst = ['special-adj', biomeId, fl, sr.type, doorsCount, gridAdjCount, touchesSpecial];
    }
  }

  for (const room of W.rooms) {
    if (W.pointInWall(room.cx, room.cy, 0)) gapBad++;
    for (const fx of [0.25, 0.5, 0.75]) {
      for (const fy of [0.25, 0.5, 0.75]) {
        if (W.pointInWall(room.x0 + room.w * fx, room.y0 + room.h * fy, 0)) gapBad++;
      }
    }
  }
}

console.log('  采样点：' + sampled);
assert(gapBad === 0, '门成对连通，房间内部无墙');
assert(adjNoDoorBad === 0, '正交相邻房间之间无无门贴墙' + (adjNoDoorBad ? '（' + adjNoDoorBad + ' 处）' : ''));
assert(specialAdjBad === 0, '特殊房间均存在、单门且网格正交邻接数严格为 1 且互不接触' + (specialAdjBad ? '（' + specialAdjBad + ' 处）' : ''));
assert(solidBad === 0, '墙带没有漏缝' + (solidBad ? '（' + solidBad + ' 处）' : ''));
assert(overlapBad === 0, '墙体 / 石柱没有重叠' + (overlapBad ? '（' + overlapBad + ' 处）' : ''));
assert(doorBad === 0, '门洞处确实没有墙' + (doorBad ? '（' + doorBad + ' 处）' : ''));
if (worst) console.log('  首个问题样本：', JSON.stringify(worst));

/* 碰撞一致性：墙带的点会挡人，门洞的点不挡 */
W.generate(1, 'lothric');
let collideBad = 0;
for (const room of W.rooms) {
  const probes = [
    { x: room.x1 + HALF, y: room.cy, side: 'e' },
    { x: room.x0 - HALF, y: room.cy, side: 'w' },
    { x: room.cx, y: room.y0 - HALF, side: 'n' },
    { x: room.cx, y: room.y1 + HALF, side: 's' }
  ];
  for (const pr of probes) {
    const g = W.doorRect(room, pr.side);
    const inDoor = inside(pr.x, pr.y, g) && room.doors[pr.side];
    const hit = W.circleHitsWall(pr.x, pr.y, 6);
    if (inDoor === hit) collideBad++;
  }
}
assert(collideBad === 0, '碰撞与门的开闭一致');

console.log('\n结果：' + (failures === 0 ? '全部通过' : failures + ' 项失败'));
process.exit(failures === 0 ? 0 : 1);
