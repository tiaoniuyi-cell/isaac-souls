# 《灰烬余火 · Ashes Remain》v0.5.0 架构与接口契约（ARCHITECTURE v0.5）

> **文档状态**：定稿基准（v0.5.0 架构契约）  
> **适用范围**：《灰烬余火 · Ashes Remain》从 `v0.4.0` 升级至 `v0.5.0`（「赐福升级」、「跨层难度钩子」与「消耗品栏 / 采血瓶」）  
> **基线继承**：本文档在 `docs/ARCHITECTURE_v0.4.md` 基础上增量定义新增模块、接口、状态机与事件；v0.4.0 已定义之 `S.RNG`、`S.Content`、`S.Pools`、`S.Mods` 与 1~16 号核心事件持续有效。

---

## 1. 硬性约束与 11 模块加载顺序

### 1.1 离线零构建与零回归约束
1. **100% 离线 `file://` 可玩**：严禁 ES Module（`import` / `export`）、npm 运行时依赖、打包构建工具或 `fetch` / `XMLHttpRequest` 加载本地文件；所有模块头部统一声明 `var S = (window.S = window.S || {});`，通过经典 `<script>` 按序挂载到 `window.S`。
2. **逻辑与渲染分离**：玩法逻辑、状态机与数值计算写在 `core.js` / `content.js` / `effects.js` / `blessing.js` / `world.js` / `entities.js` / `game.js`；绘制写在 `renderer.js` 与 `hud.js`；`debug.js` 仅承担开发辅助面板。
3. **零基线回归**：
   - 当未通过赐福升级、未持有任何消耗品与遗物、装备默认武器 `'default_blade'` 且 `S.Difficulty` 增量系数全部为 `0`（倍率全返回 `1`）时，4 个出身的 20 项衍生数值、默认武器招式参数、以及敌人 / Boss 数值与掉魂必须与 `v0.4.0`（及 `v0.3.3` 真值）保持 **100% 一致**。
4. **内容边界与集中配置**：
   - 除 `blood_vial`（`pools: ['shop']`）与 `debug_stamina_tonic`（`tags: ['debug'], pools: []`）外，暂不扩充正式被动/武器/法术内容。
   - 所有待负责人后续平衡调整的占位参数集中存放于 `S.Blessing.CONFIG`、`S.Difficulty.CONFIG` 与 `S.ConsumableConfig`（代码注释均标明「占位，待负责人调整」），并同步登记进 `TODO.md`。
5. **简体中文规范**：全部代码注释、文档与界面文案统一使用简体中文。

### 1.2 11 模块严格单向加载顺序
以下文件必须按固定单向依赖顺序加载（同步应用至 `index.html`、`_test/shot.html`、`_test/diag.html` 与 `_test/smoke.cjs` 的 `MODULES` 数组）：

```
1.  js/core.js       版本号（0.5.0 / 2027-01-01 / Blessing & Flask）/ S.RNG / 数学颜色 / S.Audio / S.fx / S.Camera / S.Input（含 wheelDelta）/ S.ATTRIBUTES / S.Stats / S.CLASSES
2.  js/content.js    S.ConsumableConfig / S.Content（consumable 扩展 useTime/moveMul/interruptible）/ S.Pools / 预设条目（含 blood_vial 与 debug_stamina_tonic）
3.  js/effects.js    S.Events（19 个核心事件 + beforePlayerHurt）/ S.Mods / S.Run（含 spendSouls、addSouls、消耗品槽位管理）
4.  js/blessing.js   S.Blessing（赐福升级公式、校验、批量确认与只读预览）/ S.Difficulty（跨层难度缩放钩子）
5.  js/biomes.js     S.Biomes（9 大区域配置与分支路线）
6.  js/world.js      S.World（纯地形拓扑、碰撞、通用道具台座、商店中央赐福点 blessingPoint）
7.  js/renderer.js   S.Renderer（2.5D 建筑、光照、角色、道具台座与艾尔登法环风格金色赐福光柱绘制）
8.  js/entities.js   S.ATTACKS / S.Player（recalcStats 生命与精力按比例缩放、use_item 使用物品状态机）/ S.ENEMY_STATS / S.Enemy / S.Boss（接入 S.Difficulty）
9.  js/hud.js        S.HUD（HUD、左下角消耗品栏、赐福升级界面、状态面板等级、顶部消息动态垂直游标修复）
10. js/game.js       S.Game（主循环、blessingOpen 冻结态、消耗品按键/滚轮切换与跨层清理、掉魂接入 S.Difficulty）
11. js/debug.js      S.Debug（调试面板排版修复、S.Debug.levelUp / resetLevel 及快捷行控件）
```

> **三模块审计兼容守卫**：`_test/map_audit.cjs` 仅加载 `core.js → biomes.js → world.js` 三模块审计纯地形与碰撞拓扑。`js/world.js` 对 `S.Pools` 保持存在性守卫（`if (S.Pools && S.Pools.draw)`），且不无守卫地依赖 `S.Blessing` / `S.Difficulty`。

---

## 2. 赐福升级系统：`S.Blessing`（`js/blessing.js`）

### 2.1 集中配置与升级价格公式
```js
S.Blessing = {
  /* 占位，待负责人调整：赐福升级数值配置 */
  CONFIG: {
    attrCap: 99,      // 单项属性上限（占位，待负责人调整）
    baseCost: 120,    // Lv1 -> Lv2 基础魂耗（占位，待负责人调整）
    linearCost: 30,   // 每级线性增量（占位，待负责人调整）
    quadCost: 10      // 每级二次递增系数（占位，待负责人调整）
  }
};
```
- **价格公式 `S.Blessing.cost(level)`**：
  - 将 `level` 归一化为整数 `lv = Math.max(1, Math.floor(level))`（非法/非有限值回退 `1`），令 `n = lv - 1`：
  - `cost = Math.max(1, Math.round(CONFIG.baseCost + CONFIG.linearCost * n + CONFIG.quadCost * n * n))`
  - 当 `linearCost > 0, quadCost >= 0` 时严格单调递增（`120, 160, 220, 300, 400, 520, 660, ...`）。
- **定价依据**：经 `_test/soul_audit.cjs` 对 1~5 层各区域 200 局无头采样实测（`Difficulty.soulsMul = 1`），第 1 层进商店前平均约 144 魂、全层含 Boss 约 743.8 魂，主线 1~5 层累计平均 5,281.6 魂（含 1 座秘境 6,501.6 魂）。`120 / 30 / 10` 可使玩家首层进商店即可升 1 级（120 魂），首层通关后可升至 Lv.4，主线通关达 Lv.10（含 1 座秘境达 Lv.11）。

### 2.2 公开接口签名与行为约定
```js
S.Blessing = {
  CONFIG: { attrCap: 99, baseCost: 120, linearCost: 30, quadCost: 10 },

  /** 返回从 level 升到 level + 1 所需魂数（严格单调递增） */
  cost: function (level) {},

  /** 返回从 level 连升 steps 级（steps >= 0）的累计魂耗 */
  totalCost: function (level, steps) {},

  /**
   * 校验能否升级指定属性（pendingLevelOffset 默认 0，供预分配逐点校验）
   * 返回：{ ok: boolean, reason?: 'invalid_run'|'invalid_attr'|'attr_capped'|'insufficient_souls',
   *        cost: number, attrVal: number, nextAttrVal: number, level: number }
   */
  canLevelUp: function (run, attrKey, pendingLevelOffset) {},

  /**
   * 单次升 1 级：
   * 1. 校验 canLevelUp(run, attrKey, 0)
   * 2. 调用 run.spendSouls(cost, 'blessing') 统一花魂
   * 3. run.baseAttrs[attrKey] += 1，run.level += 1
   * 4. 若 S.Game.run === run 且 S.Game.player 存在，同步 player.attrs 并调用 player.recalcStats()
   * 5. 触发事件 levelUp { run, attr, from, to, level, cost }
   * 6. 成功返回 { ok: true, attr, from, to, level, cost }，失败返回 false
   */
  levelUp: function (run, attrKey) {},

  /**
   * 批量确认预分配（供 HUD 升级界面「确认」按钮调用）：
   * 1. 统计 pendingAdds（各属性非负整数），总点 <= 0 返回 false
   * 2. 校验各属性 baseAttrs[k] + add <= CONFIG.attrCap 且 totalCost <= run.souls
   * 3. 一次性调用 run.spendSouls(totalCost, 'blessing')
   * 4. 按 S.ATTRIBUTES.ORDER 逐点递增 baseAttrs[k] 与 run.level，逐级触发 levelUp 事件
   * 5. 统一同步 player.attrs 并调用一次 player.recalcStats()（避免连升多次四舍五入漂移）
   * 6. 返回 { ok: true, totalCost, addedLevels, level }
   */
  applyBatch: function (run, pendingAdds) {},

  /**
   * 只读预览（绝不修改 run、player 或 S.Mods._lastResult 缓存）：
   * 返回 { attrs, stats, totalCost, currentLevel, nextLevel, addedLevels, canAfford }
   */
  previewStats: function (run, pendingAdds) {}
};
```

---

## 3. 跨层难度缩放钩子：`S.Difficulty`（`js/blessing.js`）

### 3.1 配置与倍率接口
```js
S.Difficulty = {
  /* 占位，待负责人调整：跨层难度缩放与掉魂倍率配置（默认全 0 即倍率全返回 1） */
  CONFIG: {
    hpMulPerFloor: 0,
    dmgMulPerFloor: 0,
    poiseMulPerFloor: 0,
    soulsMulPerFloor: 0
  },

  enemyHpMul: function (floor) {},     // Math.max(0.1, 1 + Math.max(0, Math.floor(floor || 1) - 1) * CONFIG.hpMulPerFloor)
  enemyDmgMul: function (floor) {},    // Math.max(0.1, 1 + Math.max(0, Math.floor(floor || 1) - 1) * CONFIG.dmgMulPerFloor)
  enemyPoiseMul: function (floor) {},  // Math.max(0.1, 1 + Math.max(0, Math.floor(floor || 1) - 1) * CONFIG.poiseMulPerFloor)
  soulsMul: function (floor) {}        // Math.max(0.1, 1 + Math.max(0, Math.floor(floor || 1) - 1) * CONFIG.soulsMulPerFloor)
};
```

### 3.2 源码接入点（禁止双处重复乘算）
1. **`S.Enemy` 构造函数**（`js/entities.js`）：读取 `spawn.floor || (S.Game && S.Game.floor) || 1`，浅拷贝 `S.ENEMY_STATS[type]`，按 `enemyHpMul(floor)`、`enemyDmgMul(floor)`、`enemyPoiseMul(floor)` 缩放 `maxHp`（`>= 1`）、`attackPower`（`>= 0`，同步 `this.dmg`）与 `poise`（`>= 1`）。
2. **`S.Boss` 构造函数**（`js/entities.js`）：签名扩展为 `constructor(x, y, floor)`，浅拷贝 `S.ENEMY_STATS.boss`，按三项倍率缩放 `maxHp`、`attackPower`（`Boss.startAct` 据此推导各招式伤害）与 `poise`。
3. **`S.Game.enterFloor`**（`js/game.js`）：创建 `new S.Enemy({ ..., floor: this.floor })` 与 `new S.Boss(..., this.floor)`；同时在 `fresh === true` 或 `false` 时均将 `this.run.baseAttrs` 同步至 `player.attrs` 并调用 `recalcStats()`。
4. **掉魂结算**（`js/game.js` `onEnemyKilled` / `onBossKilled`）：仅在结算处计算 `Math.max(0, Math.round((ent.souls || 0) * S.Difficulty.soulsMul(this.floor)))`，随后传入 `this.addSouls(souls, ...)`、飘字及 `enemyKill`/`bossKill` 事件载荷；`Enemy` / `Boss` 实例上的 `this.souls` 保持基础值不重复乘算。

---

## 4. 消耗品配置、条目与 `S.Run` 扩展（`js/content.js` & `js/effects.js`）

### 4.1 集中配置 `S.ConsumableConfig`（`js/content.js`）
```js
/* 占位，待负责人调整：消耗品栏与使用流程统一配置 */
S.ConsumableConfig = {
  maxSlots: 4,                // 消耗品栏最多同时持有的种类数
  keys: {
    use: 'KeyR',              // 使用当前选中消耗品
    cycle: 'KeyF',            // 切换消耗品
    wheel: true               // 是否启用鼠标滚轮切换
  },
  defaultUseTime: 0.35,       // 默认使用时长（秒）
  defaultMoveMul: 0.5,        // 默认使用期间移速倍率
  defaultInterruptible: true, // 受击是否打断使用
  bloodVial: {
    healRatio: 0.40,          // 回复最大生命比例
    maxStack: 20,             // 最大持有数
    useTime: 0.35,            // 使用时长（秒）
    moveMul: 0.5,             // 使用期间移速倍率
    interruptible: true,      // 受击是否打断
    price: 60                 // 商店魂价占位
  }
};
```

### 4.2 `S.Content` 消耗品扩展字段与预设条目
- `kind: 'consumable'` 在保留 `price`（默认 `50`）、`maxStack`（默认 `3`）、`onUse(ctx)`（必填）的基础上，新增可选字段：
  - `useTime`：非负有限数字，默认 `S.ConsumableConfig.defaultUseTime`（`0.35`）
  - `moveMul`：非负有限数字，默认 `S.ConsumableConfig.defaultMoveMul`（`0.5`）
  - `interruptible`：布尔值，默认 `S.ConsumableConfig.defaultInterruptible`（`true`）
- **新增预设条目**：
  1. **`blood_vial`（采血瓶）**：`kind: 'consumable'`、`pools: ['shop']`、`weight: 1`、`tags: ['consumable', 'heal']`；参数读自 `S.ConsumableConfig.bloodVial`；使用后回复 `Math.max(1, Math.round(p.hpMax * cfg.healRatio))`（不超过 `p.hpMax`）。
  2. **`debug_stamina_tonic`（调试精力露）**：`kind: 'consumable'`、`tags: ['debug']`、`pools: []`、`weight: 0`、`price: 0`、`maxStack: 10`、`useTime: 0.25`、`moveMul: 0.6`、`interruptible: true`；使用后回满 `p.st = p.stMax`。

### 4.3 `S.Run` 花魂入口与消耗品槽位管理（`js/effects.js`）
- **花魂与加魂统一入口**：
  - `run.spendSouls(amount, reason)`：四舍五入校验 `amt > 0 && this.souls >= amt`，扣减 `this.souls -= amt`，触发 `soulsSpend { run, amount, total, reason }` 并返回 `true`（否则不改余魂不发事件并返回 `false`）。所有花魂行为（赐福、未来商店货架等）统一调用此方法。
  - `run.addSouls(amount, source)`：累加余魂并触发 `soulsGain`；`S.Game.addSouls` 在 `this.run` 存在时直接委托至 `this.run.addSouls`。
- **消耗品槽位字段与方法**：
  - 新增托管字段：`consumableOrder: string[]`（按获得顺序记录当前持有种类 `id`，上限 `S.ConsumableConfig.maxSlots`）与 `consumableIndex: number`（当前选中索引）。
  - `addItem(id)`（`consumable`）：新种类入栏前校验 `consumableOrder.length < maxSlots`，满栏返回 `false`；已有种类按 `maxStack` 限制累加。
  - `removeItem(id)`（`consumable`）：数量归零时同步移出 `consumables` 与 `consumableOrder`，并钳制 `consumableIndex`。
  - `getConsumableSlots()`：返回 `[{ id, count, def }, ...]`。
  - `getSelectedConsumable()`：返回 `{ id, count, def, index } | null`。
  - `cycleConsumable(dir)`：`dir >= 0` 顺切、`dir < 0` 逆切，更新并返回当前选中项。
  - `useConsumable(id, ctx)`：校验数量 `> 0` → 执行 `def.onUse(ctx)` → 返回非 `false` 时 `removeItem(id)` → 触发 `consumableUse` 事件 → 返回 `true`。
  - `serialize()` / `S.Run.deserialize(json)`：完整序列化并往返还原 `consumableOrder` 与 `consumableIndex`（兼容无该字段的旧存档自动重建）。

---

## 5. 新增核心事件契约（`js/effects.js`）

在 `v0.4.0` 的 16 个核心事件与 `beforePlayerHurt` 拦截钩子基础上，新增 3 个核心事件（共 19 个核心事件）：

| # | 事件名 | 触发时机 | 载荷参数结构 |
| --- | --- | --- | --- |
| 17 | `levelUp` | `S.Blessing.levelUp` / `applyBatch` / `S.Debug.levelUp` 每升 1 级触发 | `{ run, attr, from, to, level, cost }` |
| 18 | `soulsSpend` | `S.Run.prototype.spendSouls` 成功扣魂后触发 | `{ run, amount, total, reason }` |
| 19 | `consumableUse` | `S.Run.prototype.useConsumable` 生效并扣除库存后触发 | `{ run, player, id, def, remaining }` |

> 防泄漏约束不变：`openClassSelect` / `toTitle` 调用 `S.Events.clear()`；`startRun` 开头调用 `S.Events.clearRun()`；`S.Run.bindHooks()` 先清理 `'run:core'` 与 `'item:'` 前缀监听器后再绑定。

---

## 6. 玩家状态机、按比例缩放与输入扩展（`js/core.js`、`js/entities.js`、`js/game.js`）

### 6.1 `S.Player.prototype.recalcStats()` 生命与精力按比例缩放
替换 `v0.4.0` 生命「等额增减」占位规则，正式实行 **HP 与精力双按比例缩放**：
- **生命值 `hp`**：
  - 若 `this.dead || oldHp <= 0`：保持 `this.hp = 0`（绝不复活）。
  - 若 `oldMaxHp <= 0`：回退 `this.hp = newMaxHp`。
  - 否则：`this.hp = S.clamp(Math.max(1, Math.round((oldHp / oldMaxHp) * newMaxHp)), 1, newMaxHp)`（满血保持满血、存活至少保留 `1`、上限下降时同步下调并钳位）。
- **精力值 `st`**：
  - 若 `oldSt <= 0`：保持 `0`；若 `oldMaxSt <= 0`：取 `newMaxSt`；否则 `S.clamp(Math.max(1, Math.round((oldSt / oldMaxSt) * newMaxSt)), 1, newMaxSt)`。

### 6.2 `S.Player` `use_item` 通用使用物品状态机与滚轮输入
- **`S.Input.wheelDelta`**（`js/core.js`）：监听 `canvas` 的 `'wheel'` 事件（`{ passive: false }`，`preventDefault()` 并累加 `deltaY`），每帧结束在 `endFrame()` 中归零。
- **进入状态 `player.startUseConsumable(id?)`**：仅在 `alive && (state === 'idle' || state === 'guard')` 且持有目标消耗品（数量 `> 0`）时进入 `state = 'use_item'`，记录 `useItem = { id, def, dur, moveMul, interruptible }`（此时不扣除数量、不触发效果）。
- **持续更新 `player.updateUseItem(dt)`**：朝向跟随 `aim`，禁止攻击、翻滚、举盾、弹反与处决；调用 `walk(dt, this.speed * u.moveMul)` 减速移动；`this.t >= u.dur` 时清理 `useItem` 切回 `'idle'`，再调用 `run.useConsumable(u.id, ...)` 真正扣除 1 个并触发 `onUse` 与 `consumableUse`。
- **受击打断（`takeDamage`）**：处于 `use_item` 且实际受到非免疫命中时，若 `useItem.interruptible !== false`，清空 `this.useItem = null`（**不消耗数量、不生效、不触发 `consumableUse`**）并进入 `'hurt'` 硬直；若 `interruptible === false` 则扣血但保持 `'use_item'` 不被打断。
- **按键与冻结隔离**：`KeyR` 在 `idle` / `guard` 触发 `startUseConsumable()`；`KeyF` 与鼠标滚轮在 `state === 'play'` 且未打开 `statusOpen` / `blessingOpen` / `S.Debug.open` 且 `player.state !== 'use_item'` 时调用 `run.cycleConsumable()`；打开任何冻结面板时 `wheelDelta` 自动清零、计时冻结；跨层 `enterFloor` 重置 `p.useItem = null` 但跨层完整保留消耗品库存与选中索引。

---

## 7. 世界、渲染、HUD、调试与排版修复

### 7.1 商店赐福点与渲染（`js/world.js` & `js/renderer.js`）
- `S.World.placeContent()`：存在 `this.shopRoom` 时生成 `this.blessingPoint = { x: this.shopRoom.cx, y: this.shopRoom.cy, room: this.shopRoom, r: 22 }`。
- `S.Renderer.drawBlessingPoint(ctx, game, biome)`：在商店房中央绘制艾尔登法环风格金色赐福光柱、飘浮金辉粒子与地面同心光环，并按 `biome.palette.ambientDark` 自适应微调透明度；`collectLights` 添加暖金点光源。商店门外提示牌保持 `'商店'` 不变。
- `S.Game.nearestBlessingPoint()`：距离 `< 95` 返回 `S.World.blessingPoint`；`S.Game.interact()` 按「处决 → 初始之火 → 传送门 → 赐福点」优先级交互并打开升级界面。

### 7.2 HUD：赐福升级界面、消耗品栏、等级与排版修复（`js/hud.js` & `js/game.js`）
- **`blessingOpen` 升级界面**：
  - `S.Game` 新增 `blessingOpen`、`blessingState`、`openBlessing()`、`closeBlessing()`；打开期间冻结战斗、AI 与计时（与 `statusOpen` 一致）。
  - `S.HUD` 暴露静态点击热区 `BLESSING_PANEL_RECT`、`BLESSING_CLOSE_BTN`、`BLESSING_CONFIRM_BTN`、`BLESSING_CANCEL_BTN`、`BLESSING_ATTR_BTNS`（含每行 `row` / `minus` / `plus`）。
  - 采用「先预分配、实时预览、再确认」交互：支持 `W/S` / `↑/↓` 切换属性、`A/D` / `←/→` 或点击 `-`/`+` 预增减（魂不足或达上限禁用 `+`）、右栏实时对比全部 20 项衍生数值「当前 → 预览」（变化项高亮显示差值）、`Enter` / 点击确认调用 `S.Blessing.applyBatch` 一次性生效（未加点时仅关闭不扣魂）、`Esc` / 点击取消放弃预分配关闭。
- **左下角消耗品栏 `drawConsumableBar`**：固定热区 `CONSUMABLE_BAR_RECT = { x: 22, y: 612, w: 158, h: 86 }`（避开 Boss 血条与 `'韧性'` 标签、左上角头像及右下角版本号），绘制 `44×44` 图标框（`blood_vial` / `debug_stamina_tonic` / 通用药瓶）、数量 `×N`、名称、`[R] 使用` / `[F] 滚轮切`、`use_item` 读条遮罩及底部 4 槽位指示；无消耗品时显示「空」。
- **属性面板等级**：`drawStatusPanel` 在出身详情区新增 `等级：Lv.<run.level>`。
- **3 处界面排版修复**：
  1. **顶部系统消息混排防挤叠**（`js/hud.js`）：`drawHUD` 改用动态垂直游标 `curMsgY = 84` 累加，绘制 `'area'` / `'boss'` / `'big'` 大号字体消息前增加 `12px` 上留白、绘制后推进 `44px`（普通消息推进 `28px`），彻底解决进宝箱房时顶部目标提示与「骑士宝库」等大号房名挤叠的问题。
  2. **调试菜单标题与种子重叠**（`js/debug.js`）：种子文本横坐标移至 `Math.max(px + 290, px + 24 + Math.ceil(titleW) + 18)`，种子快捷按钮组移至 `px + 444`。
  3. **调试菜单右下角页码与提示重叠**（`js/debug.js`）：同步收窄并调整 `mods_prev` / `mods_next` 按钮位置，将 `'第 X / Y 页'` 移至 `rx + 154`，`uiState.lastMsg` 移至赐福调试行右侧，底部右下角固定显示 `'按 ` / Esc 关闭（冻结战斗与计时）'`。

### 7.3 调试菜单新增 API 与布局（`js/debug.js`）
- `S.Debug.levelUp(attrKey = 'vigor', free = true)`：默认免魂直接升 1 级并触发 `levelUp { ..., cost: 0 }`；`free === false` 时委托 `S.Blessing.levelUp(run, attrKey)`。
- `S.Debug.resetLevel()`：将 `run.baseAttrs` 还原为当前出身初始点数、`run.level = 1` 并同步 `player.recalcStats()`。
- 界面新增 `by = py + 96` 赐福调试行（属性切换 / 升一级 / 重置等级），下移内容区（`pageSize: 6`）与右侧明细区（`modPageSize: 9`）。
