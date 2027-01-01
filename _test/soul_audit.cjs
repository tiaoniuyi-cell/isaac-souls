/* 无头魂收入调研脚本：统计第 1~5 层（含分支与可选秘境）每层平均魂收入与 Lv1~Lv30 升级价格表 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

/* ---------------- DOM 桩 ---------------- */
global.window = global;
global.document = {
  readyState: 'complete',
  createElement() { return { style: {}, addEventListener() {}, appendChild() {}, getContext() { return {}; } }; },
  getElementById() { return null; },
  addEventListener() {}
};
global.addEventListener = () => {};
global.requestAnimationFrame = () => 0;
global.__SOULS_TEST__ = true;

/* 仅加载调研所需的逻辑与数值模块 */
const MODULES = ['core.js', 'content.js', 'effects.js', 'blessing.js', 'biomes.js', 'world.js', 'entities.js'];
for (const f of MODULES) {
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), { filename: f });
}

const S = global.S;
const W = S.World;
const B = S.Biomes;
const ENEMY_STATS = S.ENEMY_STATS;

const SEEDS = 200;

function auditFloor(floor, biomeId) {
  const soulsMul = S.Difficulty ? S.Difficulty.soulsMul(floor) : 1;
  const bossBase = ENEMY_STATS.boss ? ENEMY_STATS.boss.souls : 600;
  const bossSouls = Math.max(0, Math.round(bossBase * soulsMul));

  let totalRooms = 0;
  let totalNormalRooms = 0;
  let totalEnemies = 0;
  let totalEnemySouls = 0;
  let minTotal = Infinity;
  let maxTotal = -Infinity;
  const typeCounts = { hollow: 0, archer: 0, elite: 0 };

  for (let i = 0; i < SEEDS; i++) {
    S.RNG.setSeed(10000 + floor * 1000 + i);
    const genFloor = B.get(biomeId).isSecret ? 4 : floor;
    W.generate(genFloor, biomeId);

    let floorEnemySouls = 0;
    const normalRooms = W.rooms.filter(r => r.type === 'normal').length;
    totalRooms += W.rooms.length;
    totalNormalRooms += normalRooms;
    totalEnemies += W.spawns.length;

    for (const sp of W.spawns) {
      const st = ENEMY_STATS[sp.type];
      if (!st) continue;
      if (typeCounts[sp.type] !== undefined) typeCounts[sp.type]++;
      floorEnemySouls += Math.max(0, Math.round(st.souls * soulsMul));
    }

    const floorTotal = floorEnemySouls + bossSouls;
    totalEnemySouls += floorEnemySouls;
    if (floorTotal < minTotal) minTotal = floorTotal;
    if (floorTotal > maxTotal) maxTotal = floorTotal;
  }

  return {
    floor,
    biomeId,
    biomeName: B.get(biomeId).name,
    avgRooms: +(totalRooms / SEEDS).toFixed(2),
    avgNormalRooms: +(totalNormalRooms / SEEDS).toFixed(2),
    avgEnemies: +(totalEnemies / SEEDS).toFixed(2),
    avgEnemySouls: +(totalEnemySouls / SEEDS).toFixed(1),
    bossSouls,
    avgTotalSouls: +((totalEnemySouls / SEEDS) + bossSouls).toFixed(1),
    minTotal,
    maxTotal,
    avgHollow: +(typeCounts.hollow / SEEDS).toFixed(2),
    avgArcher: +(typeCounts.archer / SEEDS).toFixed(2),
    avgElite: +(typeCounts.elite / SEEDS).toFixed(2)
  };
}

const FLOOR_PLAN = [
  { floor: 1, biomes: ['lothric'], label: '第 1 层（洛斯里克高墙）' },
  { floor: 2, biomes: ['blighttown', 'siofra'], label: '第 2 层（病村 / 希芙拉河分支均值）' },
  { floor: 3, biomes: ['irithyll', 'iron_keep'], label: '第 3 层（伊鲁席尔 / 熔铁城分支均值）' },
  { floor: 4, biomes: ['anor_londo'], label: '第 4 层（亚诺尔隆德）' },
  { floor: 4, biomes: ['ash_lake', 'untended_graves'], label: '第 4 层秘境（灰烬湖 / 无主墓地）', isSecretGroup: true },
  { floor: 5, biomes: ['kiln'], label: '第 5 层（初始火炉）' }
];

console.log('========================================================================');
console.log(`《灰烬余火》第 1~5 层魂收入调研（样本数：每区域 ${SEEDS} 局，Difficulty.soulsMul = 1）`);
console.log('========================================================================');

const mainLineAvgs = [];
let secretAvg = 0;

for (const plan of FLOOR_PLAN) {
  const results = plan.biomes.map(id => auditFloor(plan.floor, id));
  const avgEnemies = +(results.reduce((s, r) => s + r.avgEnemies, 0) / results.length).toFixed(2);
  const avgEnemySouls = +(results.reduce((s, r) => s + r.avgEnemySouls, 0) / results.length).toFixed(1);
  const bossSouls = results[0].bossSouls;
  const avgTotalSouls = +(results.reduce((s, r) => s + r.avgTotalSouls, 0) / results.length).toFixed(1);
  const minTotal = Math.min(...results.map(r => r.minTotal));
  const maxTotal = Math.max(...results.map(r => r.maxTotal));

  console.log(`\n${plan.label}`);
  for (const r of results) {
    console.log(
      `  - ${r.biomeName} (${r.biomeId}): 总房=${r.avgRooms} (普通=${r.avgNormalRooms}), ` +
      `平均怪数=${r.avgEnemies} [亡者=${r.avgHollow}, 弓手=${r.avgArcher}, 重甲=${r.avgElite}], ` +
      `普通掉魂=${r.avgEnemySouls}, Boss=${r.bossSouls}, 合计=${r.avgTotalSouls} (区间 ${r.minTotal}~${r.maxTotal})`
    );
  }
  if (results.length > 1) {
    console.log(
      `  => 分支汇总均值：怪数=${avgEnemies}, 普通掉魂=${avgEnemySouls}, Boss=${bossSouls}, 合计=${avgTotalSouls} (区间 ${minTotal}~${maxTotal})`
    );
  }

  if (plan.isSecretGroup) {
    secretAvg = avgTotalSouls;
  } else {
    mainLineAvgs.push({ floor: plan.floor, avgTotalSouls, avgEnemySouls, bossSouls });
  }
}

const mainTotal = +(mainLineAvgs.reduce((s, r) => s + r.avgTotalSouls, 0)).toFixed(1);
const withSecretTotal = +(mainTotal + secretAvg).toFixed(1);

console.log('\n------------------------------------------------------------------------');
console.log(`主线 1~5 层累计平均魂收入（不含秘境）：${mainTotal} 魂`);
console.log(`主线 + 1 座秘境累计平均魂收入：       ${withSecretTotal} 魂`);
console.log('------------------------------------------------------------------------');

/* 模拟在主线各层结束时可达到的等级 */
function maxAffordableLevel(totalSouls) {
  let lv = 1;
  let rem = totalSouls;
  while (true) {
    const c = S.Blessing.cost(lv);
    if (rem < c) break;
    rem -= c;
    lv++;
  }
  return { level: lv, remaining: +rem.toFixed(1) };
}

console.log('\n【当前 S.Blessing.CONFIG 定价模拟】');
console.log('CONFIG =', JSON.stringify(S.Blessing.CONFIG));
let cum = 0;
for (const m of mainLineAvgs) {
  const beforeBoss = cum + m.avgEnemySouls;
  const simShop = maxAffordableLevel(beforeBoss);
  cum += m.avgTotalSouls;
  const simAfter = maxAffordableLevel(cum);
  console.log(
    `  第 ${m.floor} 层：进商店前约 ${Math.round(beforeBoss)} 魂 (可升至 Lv.${simShop.level})，` +
    `打完 Boss 累计约 ${Math.round(cum)} 魂 (可升至 Lv.${simAfter.level})`
  );
}
const simSecret = maxAffordableLevel(withSecretTotal);
console.log(`  通关（含 1 座秘境，累计约 ${Math.round(withSecretTotal)} 魂）：可升至 Lv.${simSecret.level}（余 ${simSecret.remaining} 魂）`);

console.log('\n【Lv1 ~ Lv30 升级价格表】');
let cumCost = 0;
for (let lv = 1; lv <= 30; lv++) {
  const c = S.Blessing.cost(lv);
  cumCost += c;
  console.log(`  Lv.${String(lv).padStart(2, ' ')} -> Lv.${String(lv + 1).padStart(2, ' ')}: 单级 ${String(c).padStart(5, ' ')} 魂 | 累计 ${String(cumCost).padStart(6, ' ')} 魂`);
}
