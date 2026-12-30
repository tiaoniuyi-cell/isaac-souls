# 《灰烬余火 · Ashes Remain》v0.4.0 底层框架接口契约（ARCHITECTURE v0.4）

> **文档状态**：定稿基准（v0.4.0 架构契约）  
> **适用范围**：《灰烬余火 · Ashes Remain》从 `v0.3.3` 升级至 `v0.4.0`（「道具 / 武器 / 法术 / 经济」通用底层框架与「云剑」迁移）  
> **变更约定**：架构契约定稿后各成员依契约并行/接力实现；后续任何公开接口或数据结构变动，须先同步修订本文档。

---

## 1. 硬性约束与模块加载顺序

### 1.1 离线零构建约束
1. **100% 离线 `file://` 可玩**：严禁使用 ES Module（`import` / `export`）、npm 运行时依赖、打包构建工具或 `fetch` / `XMLHttpRequest` 加载本地文件。
2. **经典 `<script>` + 全局命名空间 `window.S`**：所有模块头部统一声明 `var S = (window.S = window.S || {});`，向 `S` 挂载公开对象与类。
3. **逻辑与渲染分离**：玩法逻辑、状态机与数值计算写在 `core.js` / `content.js` / `effects.js` / `world.js` / `entities.js` / `game.js`；游戏本体绘制写在 `renderer.js` 与 `hud.js`；`debug.js` 作为开发辅助工具可自带覆盖层绘制。
4. **零基线回归**：在不持有任何道具且装备默认武器时，4 个出身的全部衍生数值、攻击参数、敌人与 Boss 行为必须与 `v0.3.3` 完全一致。
5. **不越权设计正式内容**：除迁移 `'cloud_sword'`、内置 `'default_blade'` 与用于测试主动充能的 `'debug_ember_orb'`（`tags: ['debug'], pools: []`）外，严禁自行添加正式道具、武器、法术或 Boss 内容。
6. **简体中文规范**：全部代码注释、接口文档与界面文案统一使用简体中文。

### 1.2 10 模块严格加载顺序
以下文件必须按固定单向依赖顺序加载（同步应用至 `index.html`、`_test/shot.html`、`_test/diag.html` 与 `_test/smoke.cjs` 的 `MODULES` 数组）：

```
1. js/core.js       版本号 / S.RNG / 数学颜色 / S.Audio / S.fx / S.Camera / S.Input / S.ATTRIBUTES / S.Stats / S.CLASSES
2. js/content.js    S.Content / S.Pools / 默认武器 default_blade / 被动云剑 cloud_sword / 调试主动 debug_ember_orb
3. js/effects.js    S.Mods / S.Events / S.Run
4. js/biomes.js     S.Biomes（9 大区域配置与分支路线）
5. js/world.js      S.World（纯地形拓扑、碰撞与通用道具台座生成）
6. js/renderer.js   S.Renderer（2.5D 建筑、光照、角色与通用道具台座绘制）
7. js/entities.js   S.ATTACKS / S.Player / S.ENEMY_STATS / S.Enemy / S.Boss / S.Projectile / S.Hazard
8. js/hud.js        S.HUD（血条/精力/小地图/出身选择/状态面板与道具区/暂停与结局界面）
9. js/game.js       S.Game（主循环、状态机、局状态 S.Run 托管与旧字段兼容代理）
10. js/debug.js     S.Debug（反引号 ` 开关调试菜单与控制台 API）
```

> 注：`_test/map_audit.cjs` 当前仅加载 `core.js → biomes.js → world.js` 审计地图拓扑与几何。因此 `world.js` 调用 `S.Pools` 时必须做存在性判断（`if (S.Pools && S.Pools.draw)`），以保证仅加载前三模块时也可独立运行。

---

## 2. 随机数与种子流：`S.RNG`（`js/core.js`）

### 2.1 种子归一化与命名流派生算法
- 基础 PRNG 复用现有 `S.mulberry32(uint32)`。
- **种子归一化 `S.RNG.normalizeSeed(seed)`**：
  - 若 `seed === undefined || seed === null || seed === ''`：使用 `(Date.now() ^ ((Math.random() * 0x100000000) >>> 0)) >>> 0` 生成非零 32 位无符号整数（若为 `0` 则回退为 `1`）。
  - 若为有限数字（**含 `0`**，不可使用假值判断）：返回 `(seed >>> 0)`（`0` 为合法种子，不得吞没）。
  - 若为字符串：先 `.trim()`；若匹配 `/^-?\d+$/`（如 `'?seed=0'` 得到 `'0'`）则取 `(Number(str) >>> 0)`；否则使用 FNV-1a 32 位哈希：
    ```js
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
    ```
- **独立流派生（基于字符串盐值 + Murmur3 终混，保证流间互不干扰）**：
  - 对命名流 `name`（以及可选盐值 `salt`），拼接标签 `'S.RNG:' + name + (salt !== undefined ? ':' + salt : '')` 计算 FNV-1a 哈希 `nameHash`。
  - 计算 `mixed = (baseSeed ^ nameHash) >>> 0`，再执行一次 Avalanche 混淆：
    ```js
    mixed = Math.imul(mixed ^ (mixed >>> 16), 0x85ebca6b) >>> 0;
    mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35) >>> 0;
    mixed = (mixed ^ (mixed >>> 16)) >>> 0;
    ```
  - 传入 `S.mulberry32(mixed)` 生成该流专属的 PRNG 闭包。

### 2.2 公开 API 签名
```ts
interface RNGStream {
  readonly name: string;
  readonly seed: number;       // 派生后的 32 位流初始种子
  float(): number;             // [0, 1)
  range(a: number, b?: number): number; // 若省略 b，返回 [0, a)；否则返回 [a, b)
  int(a: number, b: number): number;    // 闭区间整数 [a, b]
  chance(p: number): boolean;  // float() < p
  pick<T>(arr: T[]): T | undefined;     // 等概率随机选取一项
  shuffle<T>(arr: T[]): T[];   // Fisher-Yates 洗牌，返回新数组，不修改原数组
}

S.RNG = {
  seed: number,                // 当前主种子（加载 core.js 时默认随机初始化）
  streams: Object,             // 已创建的命名流缓存 { map, loot, combat, ... }
  normalizeSeed(seed?: number | string | null): number,
  setSeed(seed?: number | string | null): number, // 设置主种子并重置全部命名流，返回归一化种子
  getSeed(): number,
  stream(name: string): RNGStream,                // 获取或惰性创建命名流
  derive(name: string, salt?: string | number): RNGStream // 创建一次性带盐子流，不污染主流
};
```

### 2.3 三大核心玩法流与纯视觉边界
| 流名称 | 职责范围 | 典型调用点 |
| --- | --- | --- |
| `'map'` | 房间扩张、洗牌、目标房间数抽取、普通房刷怪数量/种类/点位、房间装饰与火把对称布局 | `js/world.js`（`attempt`、`shuffle`、`generate`、`placeContent`、`makeEnemies`） |
| `'loot'` | 道具池加权抽取、宝箱房台座微小偏移 | `js/content.js`（`S.Pools.draw`）、`js/world.js`（宝箱台座位置） |
| `'combat'` | 敌人初始攻击冷却、前摇抖动、弓手散射微偏、恢复冷却、Boss 选招与天火落点、云剑随机击飞角度 | `js/entities.js`（`Enemy`、`Boss`）、`js/content.js`（`cloud_sword` 击飞角） |

**纯视觉/纯音效随机边界**：
- 以下模块**继续使用 `Math.random()` / `S.rand()`**，不消耗 `S.RNG` 玩法流，防止粒子密度或帧率差异干扰复现性：
  - `S.fx`（粒子/火花/刀光）
  - `S.Audio.noiseBuf`（白噪声缓冲）
  - `S.Camera.update`（震屏抖动）
  - `S.Renderer`（天气粒子 `weather`、`walkT` 初始相位等纯表现）
  - `S.Game.ambient` / `updateTitle` / `updateVictory` 等氛围粒子

---

## 3. 内容注册表与道具池：`S.Content` 与 `S.Pools`（`js/content.js`）

### 3.1 `S.Content` 接口签名
```js
S.Content = {
  KINDS: ['passive', 'active', 'weapon', 'consumable', 'boss', 'enemy'],
  DEFAULT_WEAPON_ID: 'default_blade',
  register: function (def) {}, // 校验必填字段并注册，拒绝重复 id；返回标准化副本
  get: function (id) {},       // 返回条目对象或 null
  has: function (id) {},       // 返回 boolean
  list: function (kind, filterFn) {} // kind 为 null/undefined/'all' 时遍历全部
};
```

### 3.2 通用字段与校验规则
| 字段 | 类型 | 必填 | 默认值 | 校验规则 |
| --- | --- | --- | --- | --- |
| `id` | `string` | 是 | — | 非空字符串；若已存在则 `throw Error` |
| `kind` | `string` | 是 | — | 必须属于 `S.Content.KINDS` |
| `name` | `{ zh: string, en?: string }` | 是 | `en: id.toUpperCase()` | `name.zh` 必须为非空字符串 |
| `desc` | `{ zh: string }` | 是 | — | `desc.zh` 必须为字符串 |
| `tags` | `string[]` | 否 | `[]` | 数组拷贝 |
| `unlocked` | `boolean` | 否 | `true` | `def.unlocked === undefined ? true : !!def.unlocked` |
| `pools` | `string[]` | 否 | `[]` | 所属道具池名称列表 |
| `weight` | `number` | 否 | `1` | 有限非负数（`< 0` 或非数字报错） |
| `icon` | `string` | 否 | `def.id` | 占位图标键名 |

### 3.3 六种 `kind` 专属字段 Schema 与默认值
1. **`'passive'`（被动道具）**
   - `modifiers`: `Array<{ stat: string, op: 'add'|'mul'|'override', value: number }>`，默认 `[]`。
   - `hooks`: `{ [eventName: string]: function }`，默认 `{}`（所有值须为 `function`）。
   - `stackable`: `boolean`，默认 `false`。
   - `maxStack`: `number`，默认 `stackable ? 99 : 1`。
2. **`'active'`（主动道具 / 法术 / 祷告）**
   - `charge`: `number`（需要的清房充能数，整数 `>= 0`），默认 `3`。
   - `scaling`: `string`（属性补正键，如 `'arcane'`），默认 `'arcane'`。
   - `onUse`: `function(ctx)`，**必填**（`ctx = { run, game, player, world, def, item }`；返回 `false` 表示施放失败不消耗充能）。
   - `cast`: `null | { dur: number, events: Array<{ at: number, fn: function }>, tick?: function|null }`，默认 `null`（施法时间轴占位，结构对齐 `entities.js` 中 `Boss.startAct` / `runAct`）。
   - `modifiers`: 可选持有期被动修正，默认 `[]`。
   - `hooks`: 可选持有期事件钩子，默认 `{}`。
3. **`'weapon'`（主武器）**
   - `weaponType`: `string`（同类型共用动作/模型键，如 `'default'` / `'straight_sword'` / `'greatsword'`），默认 `'straight_sword'`。
   - `moveset`: `{ light: AttackSpec, heavy: AttackSpec }`，**必填**。`AttackSpec` 与 `S.ATTACKS` 完全兼容：
     ```js
     { windup, active, recover, range, arc, dmg, poise, stam, step }
     ```
     注册时校验 `light` 与 `heavy` 的上述 9 个数值字段均为有限数字。
   - `scaling`: `{ strength: Grade, dexterity: Grade, arcane: Grade }`（`Grade` 为 `'S'|'A'|'B'|'C'|'D'|'E'|null`），默认 `{ strength: 'C', dexterity: 'C', arcane: null }`。
   - `modifiers`: 默认 `[]`。
   - `hooks`: 默认 `{}`。
4. **`'consumable'`（消耗品）**
   - `price`: `number`（商店魂价，整数 `>= 0`），默认 `50`。
   - `maxStack`: `number`（最大持有数，整数 `>= 1`），默认 `3`。
   - `onUse`: `function(ctx)`，**必填**。
5. **`'boss'` 与 `'enemy'`（仅定义空格式占位，v0.4.0 不迁移现有敌人）**
   - `stats`: `object`，默认 `{}`（对齐 `S.ENEMY_STATS` 字段）。
   - `ai`: `object`，默认 `{}`。
   - `actions`: `Array`，默认 `[]`。

### 3.4 `S.Pools` 接口签名与兜底策略
```js
S.Pools = {
  NAMES: ['treasure', 'shop', 'boss', 'secret'],
  getPool: function (poolName, opts) {}, // 返回符合条件的候选条目数组
  draw: function (poolName, opts) {}     // 按权重抽取 1 条；池空时返回 null
};
```
- **`opts` 参数**：
  - `rng`: `RNGStream`，默认 `S.RNG.stream('loot')`。
  - `run`: `S.Run` 实例，默认 `S.Game && S.Game.run`（测试可传入独立 `S.Run` 实例）。
  - `includeSeen`: `boolean`，默认 `false`（为 `false` 时自动过滤 `targetRun.seenItems` 中的 `id`）。
  - `includeLocked`: `boolean`，默认 `false`（为 `false` 时仅抽 `entry.unlocked === true`）。
  - `excludeIds`: `string[] | Set<string>`，额外排除的 `id` 列表。
  - `kind`: `string`，可选限定 `kind`。
  - `filterFn`: `function(entry): boolean`，可选自定义过滤函数。
  - `markSeen`: `boolean`，默认 `true`（抽中后若存在 `targetRun` 且尚未记录，则自动写入 `targetRun.seenItems`）。
- **池抽空兜底策略**：
  - 当候选列表为空或候选权重总和 `totalWeight <= 0` 时，`S.Pools.draw` 严格返回 `null`。
  - 调用方（`S.World.placeContent` 宝箱房）收到 `null` 时，生成一个灵魂台座 `{ type: 'souls', amount: 50, name: '余魂残渣', desc: '凝聚的微弱余魂（+50 魂）', x, y, taken: false }` 作为占位兜底。

### 3.5 v0.4.0 预设注册条目
1. **`default_blade`（`kind: 'weapon'`）**：
   - `pools: []`, `weight: 0`, `tags: ['default']`, `weaponType: 'default'`。
   - `moveset` 与现有 `S.ATTACKS` 逐字段全等：
     - `light: { windup: 0.10, active: 0.10, recover: 0.16, range: 100, arc: 2.0, dmg: 24, poise: 20, stam: 14, step: 2.0 }`
     - `heavy: { windup: 0.34, active: 0.13, recover: 0.40, range: 126, arc: 1.55, dmg: 50, poise: 50, stam: 30, step: 3.0 }`
2. **`cloud_sword`（`kind: 'passive'`）**：
   - `pools: ['treasure']`, `weight: 1`, `tags: ['relic']`, `stackable: false`, `maxStack: 1`。
   - `name: { zh: '云剑', en: 'Cloud Sword' }`, `desc: { zh: '出刀时格挡面前来袭近战，并将敌人击飞。' }`。
   - 通过 `hooks.beforePlayerHurt` 实现出刀格挡面前来袭近战并用 `S.RNG.stream('combat').range(0, S.TAU)` 随机击飞敌人。
3. **`debug_ember_orb`（`kind: 'active'`，调试测试用）**：
   - `tags: ['debug']`, `pools: []`, `weight: 0`, `charge: 3`, `scaling: 'arcane'`。
   - `name: { zh: '调试余烬宝珠', en: 'Debug Ember Orb' }`, `desc: { zh: '调试用主动道具：释放余火冲击波并小幅回复生命。' }`。
   - `onUse(ctx)`：触发火环特效 + 音效 + 少量回复（上限 `hpMax`），返回 `true`。

---

## 4. 数值修正管线：`S.Mods`（`js/effects.js`）

### 4.1 修正条目与计算顺序
- **修正条目格式**：`{ stat: string, op: 'add' | 'mul' | 'override', value: number, source: string }`
- **固定计算顺序**（对每个数值属性 `stat`）：
  1. **基础值**：取自 `S.Stats.computePlayerStats(attrs)`（该函数本身保持不变）。**若某 `stat` 无任何命中修正条目，则直接透传 `baseStats[stat]`（不做二次舍入或改动），并完整保留 `attrs`、`statusHookActive`、`statusResistance` 等非修饰字段。**
  2. **加总 `add`**：`afterAdd = base + sum(add.value)`。
  3. **连乘 `mul`**：`afterMul = afterAdd * prod(mul.value)`（无 `mul` 时乘积为 `1`）。
  4. **覆写 `override`**：若存在 `op === 'override'` 条目，取最后一条的 `value`；否则保留 `afterMul`。
  5. **上限钳制与衍生联动**：仅对存在修正的 `stat` 按 `S.Mods.CAPS[stat]` 的 `[min, max]` 钳制，并对整数型字段（`maxHp`、`maxStamina`、`moveSpeed`、`guardSpeed`、`attackDistance`、`heavyAttackDistance`、`poise`）做 `Math.round` 取整；若 `attackDistance` / `attackRange`（或重击对应项）被修正，同步重算 `sectorArea = Math.round(0.5 * attackDistance * attackDistance * attackRange)` 与 `heavySectorArea`。

### 4.2 集中常量上限表（占位）
```js
/* 待负责人调整：衍生数值钳制上下限占位表 */
S.Mods.CAPS = {
  maxHp: { min: 1, max: 9999 },
  maxStamina: { min: 10, max: 999 },
  staminaRegen: { min: 1, max: 200 },
  moveSpeed: { min: 60, max: 520 },
  guardSpeed: { min: 20, max: 300 },
  attackSpeed: { min: 0.4, max: 3.0 },
  attackPower: { min: 0.1, max: 10.0 },
  reachMul: { min: 0.5, max: 2.5 },
  arcMul: { min: 0.5, max: 2.5 },
  attackDistance: { min: 30, max: 360 },
  heavyAttackDistance: { min: 40, max: 450 },
  attackRange: { min: 0.4, max: S.TAU },
  heavyAttackRange: { min: 0.4, max: S.TAU },
  damageReduction: { min: 0, max: 0.80 },
  poise: { min: 1, max: 500 },
  riposteMul: { min: 0.5, max: 5.0 },
  statusBuildup: { min: 0, max: 500 },
  statusProcChance: { min: 0.01, max: 0.95 }
};
```

### 4.3 公开接口与 `player.recalcStats()`
```js
S.Mods = {
  CAPS: { ... },
  collectFromRun: function (run) {},        // 汇总 passives / active / equippedWeapon 的 modifiers
  apply: function (baseStats, modifiers) {}, // 返回 { stats, traces }
  compute: function (baseStats, run) {},     // 汇总并计算，同时缓存 traces 供 explain 使用
  explain: function (stat, modifiersOrRun) {}
  // 省略第 2 参时优先读取最近一次 compute() 缓存，否则读取 S.Game && S.Game.run
  // 返回 { stat, base, final, capped, entries: [{ stat, op, value, source }], delta }
};
```
- **`player.recalcStats()`**（挂载于 `S.Player.prototype`）：
  1. 用 `S.Stats.computePlayerStats(this.attrs)` 计算基础属性。
  2. 调用 `S.Mods.compute(base, S.Game && S.Game.run ? S.Game.run : null)` 得到最终 `stats`。
  3. **生命上限联动占位规则**（注释标记 `/* 占位规则：maxHp 变化同步规则 */`）：
     - 若 `newMaxHp > oldMaxHp`：`this.hp = Math.min(newMaxHp, this.hp + (newMaxHp - oldMaxHp))`；
     - 若 `newMaxHp < oldMaxHp`：`this.hp = Math.min(this.hp, newMaxHp)`。
  4. 同步更新 `hpMax`、`stMax`、`st = Math.min(st, stMax)`、`stRegen`、`speed`、`guardSpeed`、`baseRange`、`baseArc`、`poiseMax`、`poise`（`Math.min(this.poise, this.poiseMax)`）、`damageReduction`、`normalHurtDur`（非长硬直时同步刷新 `hurtDur`）。

---

## 5. 事件总线：`S.Events`（`js/effects.js`）

### 5.1 接口签名与清理机制
```js
S.Events = {
  on: function (event, fn, tag) {},          // 订阅并返回退订函数；tag 可用于按道具退订（如 'item:cloud_sword'）或全局保留（'global'）
  off: function (event, fn) {},              // 精确移除回调
  offByTag: function (tag) {},               // 移除指定 tag 的全部监听
  offByTagPrefix: function (prefix) {},      // 移除所有以 prefix 开头的 tag 监听（如 'item:'）
  emit: function (event, payload) {},        // 按注册顺序同步触发；返回 payload
  clear: function (eventOrTag) {},           // 无参清空全部监听（含 'global'）；传事件名或 tag 时按作用域清理
  clearRun: function () {},                  // 清理除 tag === 'global' 以外的全部局内监听器
  listenerCount: function (event) {}         // 返回指定事件或全部事件的监听器数量（用于防泄漏断言）
};
```
- **防泄漏硬约束**：
  - `S.Game.openClassSelect()` 与 `S.Game.toTitle()` 调用 `S.Events.clear()` 清空全量监听器。
  - `S.Game.startRun()` 开头调用 `S.Events.clearRun()` 清理除 `tag === 'global'` 以外的全部局内监听器（外部若需在 `startRun` 前监听 `runStart`，须以 `tag === 'global'` 订阅，否则上一局残留监听一律清除）；随后新创建的 `S.Run` 再注册 `'run:core'` 与各道具监听。
  - `S.Run` 绑定 `'run:core'` 与 `'item:' + id` 前必须先执行 `S.Events.offByTag('run:core')`、`S.Events.offByTagPrefix('item:')` 与 `S.Events.offByTag('item:' + id)` 去重，杜绝直接 `deserialize()` 时跨局残留 `'item:*'` 或重复订阅。

### 5.2 16 个核心事件清单、载荷与触发点
（`effects.js` 顶部须用简体中文注释逐条写明以下参数结构；另保留内部前置拦截事件 `beforePlayerHurt` 供受击前免伤钩子使用。）

| # | 事件名 | 载荷参数结构 | 源码触发点 |
| --- | --- | --- | --- |
| 1 | `runStart` | `{ run, seed, classId, biomeId, floor }` | `S.Game.startRun` |
| 2 | `floorEnter` | `{ run, floor, biomeId, isSecret, fresh }` | `S.Game.enterFloor` |
| 3 | `roomEnter` | `{ run, room, floor, biomeId, firstVisit }` | `S.Game.update`（切换 `currentRoom` 时） |
| 4 | `roomClear` | `{ run, room, floor, biomeId }` | `S.Game.onEnemyKilled`（普通战斗房最后一名敌人死亡且 `!room.cleared` 时触发一次） |
| 5 | `enemyHit` | `{ run, enemy, dmg, poiseDmg, riposte, isBoss, player }` | `S.Enemy.takeDamage` / `S.Boss.takeDamage` |
| 6 | `enemyKill` | `{ run, enemy, souls, x, y }` | `S.Game.onEnemyKilled` |
| 7 | `bossKill` | `{ run, boss, souls, biomeId, floor }` | `S.Game.onBossKilled` |
| 8 | `playerHurt` | `{ run, player, dmg, rawDmg, source, blocked, unblockable, heavy }` | `S.Player.takeDamage`（实际扣血 `dmg > 0` 后，含致死命中，触发于 `this.die()` 之前） |
| 9 | `playerBlock` | `{ run, player, dmg, staminaCost, guardBreak, source }` | `S.Player.takeDamage`（盾牌格挡与破防两个分支均触发） |
| 10 | `playerParry` | `{ run, player, source }` | `S.Game.onParry` |
| 11 | `playerRoll` | `{ run, player, dir }` | `S.Player.startRoll` |
| 12 | `riposte` | `{ run, player, target, dmg }` | `S.Player.updateRiposte`（处决命中瞬间） |
| 13 | `itemGain` | `{ run, id, def, count, kind }` | `S.Run.prototype.addItem` |
| 14 | `itemLose` | `{ run, id, def, count, kind }` | `S.Run.prototype.removeItem` |
| 15 | `activeUse` | `{ run, player, id, def, result }` | `S.Run.prototype.useActive` |
| 16 | `soulsGain` | `{ run, amount, total, source }` | `S.Game.addSouls`（杀敌、杀 Boss、弹反、灵魂台座等） |

> 补充前置受击拦截钩子：`beforePlayerHurt`，载荷 `{ run, game, player, dmg, rawDmg, sx, sy, opt, from, prevented: false }`（`from` 为攻击来源到玩家的弧度），在 `S.Player.takeDamage` 判死/无敌之后、弹反/格挡之前触发；若监听函数将 `payload.prevented = true`，则免除本次伤害并直接返回 `0`。

---

## 6. 局状态管理：`S.Run`（`js/effects.js` 与 `js/game.js`）

### 6.1 字段结构
```js
{
  seed: number,
  classId: string,
  baseAttrs: { vigor, endurance, strength, dexterity, arcane },
  level: number,            // 默认 1
  souls: number,            // 默认 0
  kills: number,            // 默认 0
  time: number,             // 默认 0
  route: string[],          // 巡礼路线 biomeId 数组
  floor: number,            // 默认 1
  passives: Array<{ id: string, count: number }>,
  active: null | { id: string, charge: number },
  weapons: string[],        // 已获得武器 id 列表
  equippedWeapon: string | null, // 未装备时回退到 S.Content.DEFAULT_WEAPON_ID ('default_blade')
  consumables: Object,      // { [id: string]: number }
  seenItems: string[],      // 本局已抽到/见过的道具 id
  flags: Object             // 局内自定义标记键值表
}
```

### 6.2 实例方法与主动充能流程
- `addItem(id)`：校验 `S.Content.get(id)`，记录 `seenItems`，按 `kind` 处理：
  - `'passive'`：`!def.stackable` 且已持有时直接返回 `false`（不加层、不重复订阅、不触发 `itemGain`）；`def.stackable` 时受 `maxStack` 限制，仅在首次获得（`0 -> 1`）时先 `offByTag('item:' + id)` 再订阅 `def.hooks`（层数加成由钩子内部读 `run.itemCount(id)`）。
  - `'active'`：若已持有旧主动道具 `this.active.id`，**必须先调用 `this.removeItem(this.active.id)`**（退订旧钩子、移除修正并触发 `itemLose`），再写入新 `{ id, charge: def.charge }` 并订阅新 `hooks`。
  - `'weapon'` / `'consumable'`：写入 `weapons`+`equippedWeapon` 或累加 `consumables[id]`（受 `maxStack` 限制），并订阅 `hooks`（先 `offByTag` 去重）。
  - 仅当 `S.Game && S.Game.run === this && S.Game.player && typeof S.Game.player.recalcStats === 'function'` 时调用 `player.recalcStats()`；随后触发 `itemGain`。
- `removeItem(id)`：从对应容器移除或减少计数；数量归零时按 `'item:' + id` 退订监听器；若移除当前装备武器则回退到最后一把持有武器或 `null`；仅当 `S.Game && S.Game.run === this && S.Game.player && typeof S.Game.player.recalcStats === 'function'` 时调用 `player.recalcStats()`；触发 `itemLose`。
- `hasItem(id)` / `itemCount(id)`：查询是否持有与持有数量。
- `chargeActive(n)`：为主动道具增加 `n` 点充能（默认 `1`，钳位在 `[0, def.charge]`），返回当前充能值。
- `useConsumable(id, ctx)`：检查持有数量并执行 `def.onUse(ctx)`，若未返回 `false` 则调用 `removeItem(id)` 扣减 `1` 个；返回是否使用成功。
- `getEquippedWeapon()`：返回 `S.Content.get(this.equippedWeapon) || S.Content.get(S.Content.DEFAULT_WEAPON_ID)`。
- `bindHooks()`：先执行 `S.Events.offByTag('run:core')` 与 `S.Events.offByTagPrefix('item:')` 清除上一局或旧实例残留的全部 `'run:core'` 与 `'item:*'` 监听，再注册 `'run:core'` 清房充能监听，随后按 `'item:' + id` 重新绑定 `passives`、`active` 与 `equippedWeapon` 的钩子（构造与反序列化共用）。
- **主动道具充能与使用**：
  - `S.Run` 初始化时通过 `bindHooks()` 先清理 `'run:core'` 与 `'item:'` 前缀监听，再通过 `S.Events.on('roomClear', ..., 'run:core')` 监听清房：当 `this.active` 非空时，`charge = Math.min(def.charge, charge + 1)`。
  - 玩家在可行动状态按下 **`Q`**（`KeyQ`）或调用 `S.Game.useActiveItem()` 时调用 `run.useActive(ctx)`：充能未满返回 `false`；充能已满则执行 `def.onUse(ctx)`，若未返回 `false` 则将 `charge` 清零并触发 `activeUse`。
- `serialize()`：返回包含上述 16 个状态字段的 JSON 字符串。
- `S.Run.deserialize(json)`：解析 JSON 字符串（或对象）重建 `S.Run` 实例，**必须保留 JSON 中的 `active.charge`（禁止重置为满充能）**；内部通过 `bindHooks()` 先执行 `offByTag('run:core')` 与 `offByTagPrefix('item:')` 彻底清除残留监听（包括直接跨局 `deserialize()` 时未持有道具的旧 `'item:*'` 监听），再重新绑定 `'run:core'` 监听及当前实例已持有道具的 `hooks`，支持完整往返一致。

### 6.3 `S.Game` 旧字段向后兼容代理规范
为保证旧测试及外部调用兼容，在 `S.Game` 上保留以下属性访问器（`this.run` 存在时代理到 `this.run`，`this.run === null` 时读写私有后备字段 `_souls`、`_kills`、`_time`、`_floor`、`_route`、`_seed`、`false`）：
- `game.souls` ↔ `this.run.souls`（后备 `_souls`）
- `game.kills` ↔ `this.run.kills`（后备 `_kills`）
- `game.cloudSword`：
  - `get`: `return !!(this.run && this.run.hasItem('cloud_sword'));`
  - `set`: 若传入真值且未持有则 `this.run.addItem('cloud_sword')`；若传入假值且已持有则 `this.run.removeItem('cloud_sword')`（`this.run === null` 时忽略或无副作用）。
- `game.time` / `game.floor` / `game.route` / `game.seed`：同步代理到 `this.run` 对应字段（`this.run === null` 时读写 `_time` / `_floor` / `_route` / `_seed`）。
- `S.Game.toTitle()` 时重置 `this.run = null` 与上述私有后备字段。
- **硬性禁令**：除上述 `S.Game` 兼容代理定义外，`js/` 源码其余任何位置均不得直接读写 `game.cloudSword`。

---

## 7. 宝箱台座、云剑迁移、HUD 与调试接口

### 7.1 通用道具台座结构与武器缩放（`js/world.js`、`js/renderer.js`、`js/entities.js`、`js/game.js`）
- `S.World.items`：当前楼层台座数组；`S.World.item` 保持指向 `S.World.items[0] || null`，兼容旧代码与 `diag.html`。
- 宝箱房通过 `S.Pools.draw('treasure', { rng: lootRng })` 抽取：
  - 抽中条目时：`{ type: 'item', itemId: def.id, kind: def.kind, name: def.name.zh, desc: def.desc.zh, icon: def.icon, x, y, taken: false, room: tr }`
  - 池空兜底时：`{ type: 'souls', amount: 50, name: '余魂残渣', desc: '凝聚的微弱余魂（+50 魂）', x, y, taken: false, room: tr }`
- `S.Renderer.drawItem` 对 `it.itemId === 'cloud_sword'` 保持原青白流云剑身与光环绘制（确保 `_test/diag.html` 像素断言通过）；其余 `itemId` 与 `'souls'` 绘制通用雕花台座与余魂微光。
- 拾取时：`type === 'item'` 调用 `game.run.addItem(it.itemId)`，并复用 `game.msg(...)` 与 `game.showBanner(itemName, itemDesc, ...)` 弹出道具名与一句描述。
- **武器 `moveset` 比例缩放（`Player.startAttack`）**：按武器模板与基准模板比值缩放 `range` 与 `arc`，确保 `default_blade` 精确等于 `v0.3.3` 且后续自定义武器生效：
  - `range = Math.round((isHeavy ? st.heavyAttackDistance : st.attackDistance) * (base.range / (isHeavy ? 126 : 100)))`
  - `arc = +((isHeavy ? st.heavyAttackRange : st.attackRange) * (base.arc / (isHeavy ? 1.55 : 2.0))).toFixed(3)`

### 7.2 HUD 与属性面板扩展（`js/hud.js`）
- **种子展示**：在暂停遮罩（`game.state === 'paused'`）与角色状态面板（`drawStatusPanel`）角落显示当前局种子（如 `种子 #123456789`）。
- **主动道具槽位**：仅当 `game.run && game.run.active` 非空时，在左上角 HUD 展示 `[Q] 道具名 (当前充能/上限)`；未持有主动道具时保持与 `v0.3.3` 完全一致的左上角版式。
- **状态面板扩展**：在 `STATUS_PANEL_RECT`（`{ x: 160, y: 80, w: 960, h: 560 }`）中新增「已持有道具」区域（按被动/主动/武器/消耗品列出，空时显示「无」），攻击与扇区行改读 `p.getMoveset ? p.getMoveset() : S.ATTACKS` 按武器比例展示，并在右侧衍生数值行旁显示来自 `S.Mods.explain(stat)` 的加成差值与来源摘要。

### 7.3 调试作弊菜单：`S.Debug`（`js/debug.js`）
```js
S.Debug = {
  open: false,
  toggle: function () {},
  setOpen: function (v) {},
  pollToggle: function () {},  // 主循环轮询反引号与 Esc 关闭逻辑
  give: function (id) {},       // 给予指定 id 道具/武器/主动/消耗品
  remove: function (id) {},     // 移除指定 id
  souls: function (n) {},       // 正数走 S.Game.addSouls(n, 'debug')，负数扣减且不低于 0；省略默认 +1000 魂
  heal: function () {},         // 回满生命与精力
  charge: function () {},       // 主动道具充满
  tp: function (roomType) {},   // 先 S.World.unsealAll(); game.sealedRoom = null; 再传送至指定房并 S.Camera.snap(...)，返回目标房间或 null
  clearRoom: function () {},    // 清空当前房间敌人（含 Boss 房兼容）并解除雾门，返回 { enemies, boss }（无游戏实例返回 false）
  seed: function (n) {},        // 省略或空值返回当前种子；传入种子则以该种子重开当前出身新局并返回新种子
  mods: function (stat) {},     // 传 stat 返回 S.Mods.explain(stat, run)；省略返回全部 20 项衍生属性明细数组
  listContent: function (kind) {},
  update: function (dt, game) {},
  draw: function (ctx, game) {}
};
```
- **快捷键约束**：当 `!window.__SOULS_TEST__` 时监听反引号键（`e.code === 'Backquote'`）开关调试面板（开启时暂停游戏逻辑，且开启状态下按 `Esc` 仅关闭调试面板不穿透触发游戏暂停）；在 `window.__SOULS_TEST__` 环境下不绑定键盘热键，但所有 `S.Debug.*` API 均可直接调用。

---

## 8. 团队文件所有权与并行 / 串行依赖边界

> **核心铁律**：同一时间一个文件只允许一名成员修改。

| 阶段 | 负责成员 | 前置依赖 | 独占文件清单 | 禁止修改的文件 |
| --- | --- | --- | --- | --- |
| **契约阶段** | 架构负责人 | R0 备份通过 | `docs/ARCHITECTURE_v0.4.md`、`.agents/teamwork/SPEC.md` | 全部代码与测试文件 |
| **M1（工作包 B+C）**（与 M2 并行） | 成员 2 | 契约定稿 | **新建**：`js/content.js`、`js/effects.js` | 全部已有 `js/*.js`、HTML、测试 |
| **M2（工作包 A）**（与 M1 并行） | 成员 1 | 契约定稿 | **修改**：`js/core.js`、`js/world.js`、`js/entities.js`、`js/game.js`、`js/hud.js`（仅 `S.RNG`、流替换、`?seed=` 与种子显示） | `js/content.js`、`js/effects.js`、`js/renderer.js`、`js/biomes.js` |
| **M3（工作包 D）**（串行接力） | 成员 3 | M1 + M2 均完成 | **修改**：`js/world.js`、`js/entities.js`、`js/renderer.js`、`js/hud.js`、`js/game.js`（以及按需微调 `js/content.js` 钩子） | `js/core.js`、`js/biomes.js`、`js/debug.js`、HTML、测试 |
| **M4（工作包 E+F）**（串行接力） | 成员 4 | M3 完成 | **新建**：`js/debug.js`<br>**修改**：`index.html`、`_test/shot.html`、`_test/diag.html`、`_test/smoke.cjs`、`_test/map_audit.cjs`（如需） | `js/core.js`~`js/game.js`（若发现 Bug 须提报或经协调后串行修复） |
| **M5（审查与发版）** | 审查员 | M4 完成 | 终审全部文件并执行发版：`js/core.js`（版本号）、`CHANGELOG.md`、`HANDOVER.md`、`README.md`、`_test/smoke.cjs`（版本号校验）+ GitHub 推送与 Release | — |
