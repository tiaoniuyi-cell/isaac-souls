# 《灰烬余火 · Ashes Remain》开发交接文档

> **当前版本**：`v0.8.0`（`2027-01-02` · `Pixel Wall Sample`）  
> **更新日期**：`2027-01-02`  
> **项目定位**：类以撒（房间制随机地牢 / 分支路线 / 通用道具池）× 类魂（体力管理 / 弹反 / 削韧 / 处决 / 赐福升级 / 采血瓶 / 传火与灭火终局）的 2D 斜俯视动作肉鸽  
> **技术栈**：纯离线 HTML5 Canvas 2D（游戏世界像素画布 + `1280×720` DPR 高清 UI 与覆盖层）+ 原生 JS **13 模块严格单向依赖架构**（全局命名空间 `window.S`，零构建工具、零 npm 依赖、100% 兼容双击 `file://` 打开 `index.html`）  
> **底层契约**：`docs/ARCHITECTURE_v0.4.md`（v0.4.0 通用道具框架契约）、`docs/ARCHITECTURE_v0.5.md`（v0.5.0 赐福升级、难度缩放钩子与消耗品栏契约）、`docs/ART_SPEC.md`（v0.8.0 像素美术规格与资产管线规范）、`docs/ARCHITECTURE_v0.8.md`（v0.8.0 13 模块像素管线与运行时接口）  
> **版本日志**：完整逐版本记录与发版 4 步流程（含每版本必发 GitHub Release 规范）见 `CHANGELOG.md`（单一版本源在 `js/core.js` 顶部）  
> **远端仓库**：GitHub `tiaoniuyi-cell/isaac-souls`（`main` 分支，远端含 `v0.2.0.rar` 历史归档包，同步时须保留；每次正式版本推送后须同步创建对应 `vX.Y.Z` Release）；本地目录未初始化 `.git`（无本地 `git.exe`）。

---

## 1. v0.4.0 ~ v0.8.0 底层框架、赐福消耗品与像素渲染总览

> 底层硬性约束：在不升级、不持有消耗品与遗物、装备默认武器 `'default_blade'` 且 `S.Difficulty` 默认返回 `1` 时，4 个出身的 20 项衍生数值、攻击参数、敌人与 Boss 数值及掉魂必须与 `v0.3.3` / `v0.4.0` 保持 **100% 零回归一致**；像素化改造与可配置可视区域同样不得改动任何玩法数值、碰撞几何与战斗手感。

### 1.1 13 模块架构与严格加载顺序
`index.html`、`_test/shot.html`、`_test/diag.html` 与 `_test/smoke.cjs` 统一按以下固定单向依赖顺序加载：

```
1.  js/core.js       版本号（0.8.0 / 2027-01-02 / Pixel Wall Sample）/ S.RNG 种子流 / 数学颜色 / S.Audio / S.fx / S.Camera（含三档视口与双向反投影）/ S.Input（含 wheelDelta 与 aimAngle）/ S.ATTRIBUTES / S.Stats / S.CLASSES（含可选 sprite）
2.  js/content.js    S.ConsumableConfig / 内容注册表（S.Content，含可选 sprite 字段）/ 加权道具池（S.Pools）/ 预设条目（default_blade / cloud_sword / ender_sword / coulomb_law / debug_ember_orb / blood_vial / debug_stamina_tonic）
3.  js/effects.js    数值修正管线（S.Mods）/ 事件总线（S.Events，19 个核心事件 + beforePlayerHurt）/ 局状态托管与序列化（S.Run，含 spendSouls 与消耗品槽位管理）
4.  js/blessing.js   赐福升级系统（S.Blessing）与跨层难度缩放钩子（S.Difficulty）
5.  js/biomes.js     S.Biomes（9 大魂系/艾尔登法环区域配置与分支路线）
6.  js/world.js      S.World（纯地形拓扑、碰撞、通用道具台座、商店中央赐福点 blessingPoint）
7.  js/assets.js     S.ASSETS（自动生成的离线 base64 图集与精灵元数据，严禁手改！v0.8.0 新增）
8.  js/sprites.js    S.Sprites（精灵预加载、四方向解析、strikeFrame 玩法阶段映射播放器、纯白闪白与换色离屏缓存、anchors 手部挂点解析，v0.8.0 新增）
9.  js/renderer.js   S.Renderer（像素画布两段式锐利缩放、斜 45° 墙体/雾门 Y 排序、drawWorldOverlay 高清投影覆盖层、2.5D 矢量后备、出身立绘、金色赐福光柱与韧性条）
10. js/entities.js   S.ATTACKS / S.Player（recalcStats 按比例缩放、use_item 状态机、KeyQ/KeyR）/ S.ENEMY_STATS（hollow 关联 sprite）/ S.Enemy / S.Boss / S.BossDuo / S.Projectile / S.Hazard
11. js/hud.js        S.HUD（血条/精力/[Q] 主动槽位/左下角消耗品栏/赐福升级界面/状态面板等级与道具加成/双 Boss 血条/双结局界面）
12. js/game.js       S.Game（主循环、F2 像素/矢量切换、VIEWPORTS 三档可视区域、S.Sprites.preload 启动门禁、blessingOpen 冻结态、S.Run 托管与兼容代理）
13. js/debug.js      S.Debug（反引号 ` 开关调试菜单、像素/矢量与 512/576/640 视口快捷切换、S.Debug.levelUp / resetLevel / renderMode / viewport 及控制台 API）
```

> **三模块审计兼容守卫**：`_test/map_audit.cjs` 仅加载 `core.js → biomes.js → world.js` 三模块审计纯地形与碰撞拓扑。因此 `js/world.js` 在调用 `S.Pools` 前保持存在性守卫（`if (S.Pools && S.Pools.draw)`），且不无守卫地强依赖 `S.Blessing` / `S.Difficulty` / `S.Sprites`。

### 1.2 种子流随机数系统：`S.RNG`（`js/core.js`）
- **算法**：基于 FNV-1a 32 位哈希 + Murmur3 Avalanche 混淆与 `S.mulberry32(uint32)` 派生命名随机流。
- **公开 API**：
  - `S.RNG.normalizeSeed(seed?)`：支持无参随机、有限数字（**含 `0`，不被假值吞没**）、数字字符串（如 `'0'` → `0`）或任意字符串（FNV-1a 哈希）。
  - `S.RNG.setSeed(seed?)` / `S.RNG.getSeed()`：设置/读取当前主种子并重置全部命名流（默认预建 `'map'`、`'loot'`、`'combat'`）。
  - `S.RNG.stream(name)`：获取或惰性创建命名流，返回 `{ name, seed, float(), range(a, b?), int(a, b), chance(p), pick(arr), shuffle(arr) }`。
  - `S.RNG.derive(name, salt?)`：创建一次性带盐子流，不污染主玩法流。
- **流边界与 URL 参数**：
  - `'map'`：房间生成、洗牌、目标数量抽取、刷怪与房间装饰（`js/world.js`）。
  - `'loot'`：道具池抽取与宝箱台座偏移（`js/content.js`、`js/world.js`）。
  - `'combat'`：敌人冷却抖动、弓手散射微偏、Boss 选招与天火落点、云剑随机击飞角（`js/entities.js`、`js/content.js`）。
  - 纯视觉粒子（`S.fx`）、白噪声、震屏与天气仍使用 `Math.random()` / `S.rand()`，避免帧率影响复现。
  - `S.Game.readUrlSeed()` 支持 `?seed=<值>` URL 参数开局固定种子；暂停界面（`drawOverlays`）与状态面板（`drawStatusPanel`）均显示当前 `种子 #<seed>`。

### 1.3 内容注册表与道具池：`S.Content` & `S.Pools`（`js/content.js`）
- **`S.Content`**：
  - `KINDS`: `['passive', 'active', 'weapon', 'consumable', 'boss', 'enemy']`
  - `DEFAULT_WEAPON_ID`: `'default_blade'`
  - `register(def)` / `get(id)` / `has(id)` / `list(kind?, filterFn?)`
  - 必填通用字段：`id`（唯一非空字符串）、`kind`、`name: { zh, en? }`、`desc: { zh }`；可选 `tags`、`unlocked`（默认 `true`）、`pools`（默认 `[]`）、`weight`（默认 `1`，须 `>= 0`）、`icon`。
- **`S.Pools`**：
  - `NAMES`: `['treasure', 'shop', 'boss', 'secret']`
  - `getPool(poolName, opts)`：默认过滤 `!entry.unlocked` 与 `targetRun.seenItems`；支持 `opts = { run, includeSeen, includeLocked, excludeIds, kind, filterFn }`。
  - `draw(poolName, opts)`：按 `weight` 加权抽取 1 条；默认使用 `S.RNG.stream('loot')` 且在 `markSeen !== false` 时写入 `targetRun.seenItems`；**池空或总权重 `<= 0` 时严格返回 `null`**。
  - 宝箱房兜底：`S.World.placeContent()` 抽取 `'treasure'` 池返回 `null` 时，自动生成 `{ type: 'souls', amount: 50, name: '余魂残渣', desc: '凝聚的微弱余魂（+50 魂）', x, y, taken: false, room }`。
- **v0.4.0 ~ v0.5.0 预设条目**：
  - `'default_blade'`（`weapon`）：`moveset` 与旧版 `S.ATTACKS` 逐字段全等，`pools: []`, `weight: 0`。
  - `'cloud_sword'`（`passive`）：`pools: ['treasure']`, `weight: 1`，通过 `hooks.beforePlayerHurt` 实现出刀格挡面前来袭近战并以 `S.RNG.stream('combat').range(0, S.TAU)` 击飞敌人（源码其余位置已移除对 `game.cloudSword` 的直接依赖）。
  - `'debug_ember_orb'`（`active`）：`tags: ['debug']`, `pools: []`, `weight: 0`, `charge: 3`, `scaling: 'arcane'`，仅用于调试与测试充能施放链路。
  - `'blood_vial'`（`consumable` · v0.5.0）：`pools: ['shop']`, `weight: 1`，读取 `S.ConsumableConfig.bloodVial`（`healRatio: 0.40`, `maxStack: 20`, `useTime: 0.35`, `moveMul: 0.5`, `interruptible: true`, `price: 60`），回复最大生命百分比（不超上限）。
  - `'debug_stamina_tonic'`（`consumable` · v0.5.0）：`tags: ['debug']`, `pools: []`, `weight: 0`, `maxStack: 10`, `useTime: 0.25`, `moveMul: 0.6`, `interruptible: true`，调试用精力露（回满精力）。

### 1.4 数值修正管线：`S.Mods`（`js/effects.js`）
- **计算顺序**：`基础值（S.Stats.computePlayerStats） → add（求和） → mul（连乘） → override（取最后一条） → CAPS 上限钳制 → 整型字段 Math.round 取整 → 攻击距离/张角联动重算 sectorArea / heavySectorArea`。无修饰命中某个 `stat` 时直接透传基础值，不做额外舍入。
- **公开接口**：
  - `S.Mods.CAPS`：各衍生数值上下限占位表（待正式平衡调整）。
  - `S.Mods.collectFromRun(run)`：汇总 `passives`（按 `count` 重复）、`active` 与当前 `equippedWeapon`（回退 `'default_blade'`）的 `modifiers`。
  - `S.Mods.apply(baseStats, modifiers)`：返回 `{ stats, traces }`。
  - `S.Mods.compute(baseStats, run?)`：汇总并计算，同时缓存最近结果供 `explain` 读取。
  - `S.Mods.explain(stat, modifiersOrRun?)`：返回 `{ stat, base, final, capped, entries: [{ stat, op, value, source }], delta }`。
- **`S.Player.prototype.recalcStats()`**：在初始化、跨层、赐福升级、获得/移除道具时自动重算属性；**v0.5.0 起正式实行 HP 与精力双按比例缩放**：存活时 `newVal = S.clamp(Math.max(1, Math.round((old / oldMax) * newMax)), 1, newMax)`（满血保满血、存活至少保留 1、死亡保持 0 不复活）。

### 1.5 事件总线：`S.Events`（`js/effects.js`）
- **接口**：`on(event, fn, tag?)`（返回退订函数）、`off(event, fn)`、`offByTag(tag)`、`offByTagPrefix(prefix)`（按前缀移除如 `'item:'` 的全部监听）、`emit(event, payload)`、`clear(eventOrTag?)`、`clearRun()`（清理除 `tag === 'global'` 以外的全部局内监听）、`listenerCount(event?)`。
- **防泄漏规范**：`openClassSelect()` 与 `toTitle()` 调用 `S.Events.clear()`；`startRun()` 开头调用 `S.Events.clearRun()`；`S.Run.prototype.bindHooks()` 先执行 `offByTag('run:core')` 与 `offByTagPrefix('item:')` 清理跨局残留监听，`_bindItemHooks(id)` 注册前亦先执行 `offByTag('item:' + id)` 去重。
- **19 个核心事件 + 受击前置拦截钩子清单**：

| # | 事件名 | 载荷参数结构 | 源码触发点 |
| --- | --- | --- | --- |
| 1 | `runStart` | `{ run, seed, classId, biomeId, floor }` | `S.Game.startRun` |
| 2 | `floorEnter` | `{ run, floor, biomeId, isSecret, fresh }` | `S.Game.enterFloor` |
| 3 | `roomEnter` | `{ run, room, floor, biomeId, firstVisit }` | `S.Game.update` / `S.Debug.tp` |
| 4 | `roomClear` | `{ run, room, floor, biomeId }` | `S.Game.onEnemyKilled`（普通战斗房最后一名敌人死亡且 `!room.cleared`）/ `S.Debug.clearRoom` |
| 5 | `enemyHit` | `{ run, enemy, dmg, poiseDmg, riposte, isBoss, player }` | `S.Enemy.takeDamage` / `S.Boss.takeDamage` |
| 6 | `enemyKill` | `{ run, enemy, souls, x, y }` | `S.Game.onEnemyKilled` |
| 7 | `bossKill` | `{ run, boss, souls, biomeId, floor }` | `S.Game.onBossKilled` |
| 8 | `playerHurt` | `{ run, player, dmg, rawDmg, source, blocked, unblockable, heavy }` | `S.Player.takeDamage`（`dmg > 0` 后，位于 `this.die()` 之前） |
| 9 | `playerBlock` | `{ run, player, dmg, staminaCost, guardBreak, source }` | `S.Player.takeDamage`（格挡与破防两分支均触发） |
| 10 | `playerParry` | `{ run, player, source }` | `S.Game.onParry` |
| 11 | `playerRoll` | `{ run, player, dir }` | `S.Player.startRoll` |
| 12 | `riposte` | `{ run, player, target, dmg }` | `S.Player.updateRiposte` |
| 13 | `itemGain` | `{ run, id, def, count, kind }` | `S.Run.prototype.addItem` |
| 14 | `itemLose` | `{ run, id, def, count, kind }` | `S.Run.prototype.removeItem` |
| 15 | `activeUse` | `{ run, player, id, def, result }` | `S.Run.prototype.useActive` |
| 16 | `soulsGain` | `{ run, amount, total, source }` | `S.Run.addSouls` / `S.Game.addSouls` |
| 17 | `levelUp` | `{ run, attr, from, to, level, cost }` | `S.Blessing.levelUp` / `applyBatch` / `S.Debug.levelUp` |
| 18 | `soulsSpend` | `{ run, amount, total, reason }` | `S.Run.prototype.spendSouls` |
| 19 | `consumableUse` | `{ run, player, id, def, remaining }` | `S.Run.prototype.useConsumable` |
| * | `beforePlayerHurt` | `{ run, game, player, dmg, rawDmg, sx, sy, opt, from, prevented }` | `S.Player.takeDamage`（判死/无敌后、弹反/格挡前；置 `prevented = true` 即免伤返回 `0`） |

### 1.6 局状态管理、`S.Blessing` 与 `S.Difficulty`（`js/effects.js`、`js/blessing.js`、`js/game.js`）
- **托管字段（18 项）**：`seed`、`classId`、`baseAttrs`、`level`、`souls`、`kills`、`time`、`route`、`floor`、`passives`（`[{ id, count }]`）、`active`（`null | { id, charge }`）、`weapons`、`equippedWeapon`、`consumables`（`{ [id]: count }`）、`consumableOrder`（`string[]`）、`consumableIndex`（`number`）、`seenItems`、`flags`。
- **核心方法**：
  - `addItem(id)` / `removeItem(id)` / `hasItem(id)` / `itemCount(id)`
  - `chargeActive(n?)` / `useActive(ctx?)` / `useConsumable(id, ctx?)`
  - `getConsumableSlots()` / `getSelectedConsumable()` / `cycleConsumable(dir?)`
  - `addSouls(amount, source?)` / `spendSouls(amount, reason?)`（所有花魂统一入口）
  - `getEquippedWeapon()` / `bindHooks()`
  - `serialize()` / `S.Run.deserialize(json)`（完整保留 `active.charge` 与 `consumableOrder` / `consumableIndex` 并去重重绑钩子）
- **赐福与难度（`js/blessing.js`）**：
  - `S.Blessing`：`CONFIG`（`attrCap=99`, `baseCost=120`, `linearCost=30`, `quadCost=10`）、`cost(level)`、`totalCost(level, steps)`、`canLevelUp(run, attrKey, pendingOffset?)`、`levelUp(run, attrKey)`、`applyBatch(run, pendingAdds)`、`previewStats(run, pendingAdds)`。
  - `S.Difficulty`：`CONFIG`（4 项系数默认均为 `0`）、`enemyHpMul(floor)`、`enemyDmgMul(floor)`、`enemyPoiseMul(floor)`、`soulsMul(floor)`，接入 `S.Enemy`、`S.Boss` 与 `S.Game.onEnemyKilled` / `onBossKilled`。
- **兼容代理**：`S.Game` 上的 `souls`、`kills`、`time`、`floor`、`route`、`seed`、`cloudSword` 自动读写 `this.run`（`this.run === null` 时读写私有后备字段）。
- **新增键位与 HUD**：
  - 按 **`Q`**（`KeyQ`）施放已充满能的主动道具（清空普通房自动 `+1` 充能）；持有主动道具时左上角显示 `[Q] 道具名 (当前/上限)`。
  - 商店房中央靠近赐福点按 **`E`** 打开赐福升级界面（先预分配、实时预览 20 项衍生属性对比、确认生效）；状态面板（`C` / `Tab`）新增当前等级 `Lv.X`、已持有道具与来自 `S.Mods.explain` 的加成来源注释。
  - 左下角常驻消耗品栏（`CONSUMABLE_BAR_RECT`），按 **`R`** 进入 `use_item` 状态机使用当前消耗品（读条结束生效，减速移动，受击打断不消耗也不生效），按 **`F`** 或 **鼠标滚轮** 切换槽位。

### 1.7 调试作弊菜单：`S.Debug`（`js/debug.js`）
- **快捷键**：非测试环境下按 **反引号 `` ` ``**（`Backquote`）开关调试面板（开启时冻结游戏逻辑，按 `Esc` 优先关闭调试面板不穿透触发游戏暂停）；`window.__SOULS_TEST__` 模式下禁用热键但保留完整 API 调用。
- **控制台 API**：
  - `S.Debug.toggle()` / `S.Debug.setOpen(v)` / `S.Debug.pollToggle()`
  - `S.Debug.give(id)` / `S.Debug.remove(id)`
  - `S.Debug.souls(n?)`（正数走 `addSouls(n, 'debug')`，默认 `+1000`）
  - `S.Debug.heal()`（回满生命与精力） / `S.Debug.charge()`（主动充满）
  - `S.Debug.levelUp(attrKey?, free?)`（默认免魂对 `'vigor'` 升 1 级；`free === false` 时委托 `S.Blessing.levelUp`）
  - `S.Debug.resetLevel()`（还原为当前出身初始点数与 `Lv.1`）
  - `S.Debug.tp(roomType)`（解封雾门并传送至 `'boss'|'shop'|'treasure'|'start'`，同步快照摄像机）
  - `S.Debug.clearRoom()`（清空当前房间敌人含 Boss 房兼容，解除雾门并返回 `{ enemies, boss }`）
  - `S.Debug.seed(n?)`（省略返回当前种子；传入种子则以当前出身重开新局）
  - `S.Debug.renderMode(m?)`（`v0.8.0`：省略返回当前渲染模式；传入 `'pixel'` / `'vector'` 切换并同步 `S.Game`）
  - `S.Debug.viewport(v?)`（`v0.8.0`：省略返回当前可视区域配置；传入 `'512x288'` / `'576x324'` / `'640x360'` 切换视口）
  - `S.Debug.mods(stat?)` / `S.Debug.listContent(kind?)`

### 1.8 像素画风与资产管线规范（`v0.8.0` 新增，必读）

> **强制项目铁律**：**今后新增任何可见实体，必须同时提供精灵图和矢量后备，或明确标注暂用矢量**。

1. **标准美术生产与打包流（严禁跳过或反向手改）**：
   ```
   Aseprite MCP 绘制与动画标注（art/src/<id>.aseprite + <id>.anim.json）
       │  export_spritesheet（horizontal/rows, padding:0, scale:1, trim:false, json-hash, list_tags:true）
       ▼
   导出图集（art/export/<id>.png + <id>.json）
       │  1) 校验：node tools/check_assets.cjs
       │  2) 打包：node tools/build_assets.cjs
       ▼
   离线内嵌图集 js/assets.js（base64 data URI，兼容双击 file:// 直接运行，文件头标注「自动生成，请勿手改」）
   ```
   - **严禁手改 `js/assets.js`**：所有改动必须回到 `art/src/` 经 Aseprite MCP 导出后重新执行 `node tools/build_assets.cjs`。
   - **零 npm 依赖与禁止程序化替代**：`tools/build_assets.cjs` 与 `tools/check_assets.cjs` 仅允许使用 Node.js 内置模块（`fs`、`path`、`zlib`）；所有正式精灵必须经 Aseprite MCP 绘制，严禁以程序脚本生成 PNG 替代美术。
   - **`art/ref/` 绝对排除规则**：`art/ref/`（含 `characters/`、`enemies/`、`biomes/lothric/` 与 `REFERENCES.md`）**仅作团队内部视觉参考与像素化分析使用**；`tools/build_assets.cjs` **严禁读取或打包 `art/ref/`**，且 **`art/ref/` 严禁上传至 GitHub 仓库或纳入任何游戏发行包**。
   - **像素与色板红线**：`1 美术像素 = 2 逻辑单位`；全精灵颜色须落在 `art/palette/master.json`（47 色）与对应区域子色板（如 `art/palette/lothric.json`，46 色，`master.json` 严格子集）内；`< 32px` 角色/武器禁用抖动与抗锯齿，透明通道须严格二值（`0` 或 `255`）；导出前须隐藏/删除参考图层。
2. **当前像素小样覆盖范围与矢量后备**：
   - **已像素化（`v0.8.0` 小样）**：洛斯里克高墙 `lothric_tiles`（`20×20` 地板/墙顶/墙面/墙角/柱头/门槛/4 帧雾门/4 帧火把/阴影）、`crate`（`20×20` 测试物件）、通用人形素体 `humanoid_base` + 流浪骑士 `vagabond` + 独立挂点 `vagabond_sword` / `vagabond_shield`、亡者士兵 `hollow_soldier`。
   - **保持矢量后备**：其余 3 个出身（`hero` / `warrior` / `bandit`）、其余敌人与 Boss（`archer` / `elite` / `boss` / `duo`）、其余 8 个区域、玩家未实现动作/装备（`use_item` / `riposte` / `charge` / `stunT > 0` / `knife` / `ender_sword`）、`F2` 矢量模式以及 Node 无头环境（`typeof Image === 'undefined'` 时自动降级为 `vector` + `640×360`）。
3. **细节契约**：`docs/ART_SPEC.md` 与 `docs/ARCHITECTURE_v0.8.md`。

---

## 2. 基于 v0.4.0 框架新增 4 类内容分步示例（可直接照抄）

以下 4 类示例均直接写在 `js/content.js` 末尾（`(function () { ... })()` 闭包内部，`S.Content.register(...)` 注册即可），无需改动引擎其他模块即可自动接入 **道具池抽取、台座拾取、状态面板展示、数值加成计算、事件钩子与 `S.Debug` 调试菜单**。

### 示例 1：如何新增一件「被动道具」（`kind: 'passive'`）
> 适用：属性戒指/护符/圣物，支持静态数值修正 `modifiers` 与战斗/房间事件 `hooks`。

```js
/* 步骤 1：在 js/content.js 末尾调用 S.Content.register 注册被动道具 */
S.Content.register({
  id: 'ember_ring',                         // 唯一 ID（不可与已有条目重复）
  kind: 'passive',                          // 固定类型 'passive'
  name: { zh: '余烬戒指', en: 'EMBER RING' },
  desc: { zh: '生命上限 +25，攻击力 +12%，击杀敌人时额外回复 3 点生命。' },
  tags: ['relic', 'fire'],                  // 自定义检索标签
  pools: ['treasure', 'shop'],              // 加入宝箱房与商店道具池（留空 [] 则不会随机刷出）
  weight: 1,                                // 池内抽取权重（>= 0）
  icon: 'ember_ring',
  stackable: false,                         // 是否允许重复叠加（默认 false）
  maxStack: 1,                              // 最大叠加层数（默认 stackable ? 99 : 1）

  /* 步骤 2（可选）：声明属性修正（支持 op: 'add' | 'mul' | 'override'） */
  modifiers: [
    { stat: 'maxHp', op: 'add', value: 25 },
    { stat: 'attackPower', op: 'mul', value: 1.12 }
  ],

  /* 步骤 3（可选）：挂载事件总线钩子（支持 16 个核心事件 + beforePlayerHurt） */
  hooks: {
    enemyKill: function (payload) {
      var g = S.Game;
      var p = g && g.player;
      if (!p || p.dead) return;
      p.hp = Math.min(p.hpMax, p.hp + 3);
      if (g && g.addFloater) {
        g.addFloater(p.x, p.y - 30, '+3 生命', 'rgba(255,160,120,0.92)');
      }
    }
  }
});
```

> **调试验证**：进局按 `` ` `` 打开调试菜单 → 点击 `余烬戒指` 旁的 `获得` → 按 `C` 打开状态面板确认「已持有道具」与 `S.Mods.explain` 差值来源。

---

### 示例 2：如何新增一件「主动道具 / 法术 / 祷告」（`kind: 'active'`）
> 适用：按 `[Q]` 消耗充能主动施放的法术、奇迹祷告或遗物；支持 `scaling` 属性补正与 `cast` 施法时间轴占位。

```js
/* 步骤 1：在 js/content.js 末尾调用 S.Content.register 注册主动道具 */
S.Content.register({
  id: 'sunlight_prayer',
  kind: 'active',                           // 固定类型 'active'
  name: { zh: '太阳祷告', en: 'SUNLIGHT PRAYER' },
  desc: { zh: '引导太阳余晖震退并灼伤周围敌人，回复少量生命（受感应补正）。' },
  tags: ['spell', 'miracle'],
  pools: ['treasure', 'shop'],
  weight: 1,
  icon: 'sunlight_prayer',
  charge: 3,                                // 清空 3 间普通房充满（获得时默认满充能）
  scaling: 'arcane',                        // 主补正属性键（如 'arcane' / 'strength' / 'dexterity'）

  /* 步骤 2（必填）：按 Q 键且充能已满时触发；返回 false 表示施放失败（不扣充能） */
  onUse: function (ctx) {
    var g = ctx.game || S.Game;
    var p = ctx.player || (g && g.player);
    if (!p || p.dead) return false;

    var arc = (p.attrs && typeof p.attrs.arcane === 'number') ? p.attrs.arcane : 10;
    var dmg = Math.round(28 + arc * 1.6);
    var healAmt = Math.round(10 + arc * 0.6);

    p.hp = Math.min(p.hpMax, p.hp + healAmt);
    if (g && Array.isArray(g.enemies)) {
      for (var i = 0; i < g.enemies.length; i++) {
        var e = g.enemies[i];
        if (!e || e.dead) continue;
        if (S.dist(p.x, p.y, e.x, e.y) <= 210 + e.r) {
          e.takeDamage(dmg, 35, p.x, p.y, {});
        }
      }
    }
    if (S.fx) {
      S.fx.ring(p.x, p.y, 24, 520, 0.45, 'rgba(255,216,120,0.92)', 3);
      S.fx.burst(p.x, p.y, 26, 'rgba(255,224,148,0.95)', 360, 2.4, 0.55);
    }
    if (S.Audio && S.Audio.heal) S.Audio.heal();
    if (g && g.addFloater) g.addFloater(p.x, p.y - 32, '太阳祷告 +' + healAmt, 'rgba(255,224,148,0.95)');
    return true;                            // 非 false 即清零充能并触发 activeUse 事件
  },

  /* 步骤 3（可选占位）：施法时间轴结构（供后续引导动画/延迟施法扩展，无需时填 null） */
  cast: null,
  /* 若需占位时间轴可写为：{ dur: 0.6, events: [{ at: 0.3, fn: function () {} }], tick: null } */

  modifiers: [],                            // 持有期间附带的被动属性修正（可选）
  hooks: {}                                 // 持有期间事件钩子（可选）
});
```

---

### 示例 3：如何新增一把「主武器」（`kind: 'weapon'`）
> 适用：替换玩家轻/重击动作参数（前摇/有效帧/后摇/攻击距离/扇角/基础伤害/削韧/精力消耗/前冲步幅），由 `Player.startAttack` 按 `st.attackDistance` 与 `st.attackPower` 自动缩放。

```js
/* 步骤 1：在 js/content.js 末尾调用 S.Content.register 注册主武器 */
S.Content.register({
  id: 'claymore_greatsword',
  kind: 'weapon',                           // 固定类型 'weapon'
  name: { zh: '大剑 · 巨刃', en: 'CLAYMORE' },
  desc: { zh: '沉重的双手大剑，攻速较慢但攻击距离更远、削韧极高。' },
  tags: ['weapon', 'greatsword'],
  pools: ['treasure', 'shop'],
  weight: 1,
  icon: 'claymore_greatsword',
  weaponType: 'greatsword',                 // 武器模组类别（默认 'straight_sword'）

  /* 步骤 2（必填）：完整 9 字段 light / heavy 招式规格（与 S.ATTACKS 同结构） */
  moveset: {
    light: {
      windup: 0.16, active: 0.12, recover: 0.24,
      range: 128, arc: 2.25, dmg: 34, poise: 32, stam: 20, step: 2.4
    },
    heavy: {
      windup: 0.44, active: 0.15, recover: 0.48,
      range: 156, arc: 1.75, dmg: 68, poise: 72, stam: 38, step: 3.4
    }
  },

  /* 步骤 3（可选）：能力补正评级标识（'S'|'A'|'B'|'C'|'D'|'E'|null） */
  scaling: { strength: 'B', dexterity: 'D', arcane: null },

  /* 步骤 4（可选）：装备该武器期间的额外修正或钩子 */
  modifiers: [
    { stat: 'poise', op: 'add', value: 12 }
  ],
  hooks: {}
});
```

---

### 示例 4：如何新增一件「消耗品」（`kind: 'consumable'`）
> 适用：商店可购买或拾取囤积的一次性道具（药瓶 / 飞刀 / 灵魂袋等），通过 `run.useConsumable(id, ctx)` 触发并自动扣减库存。

```js
/* 步骤 1：在 js/content.js 末尾调用 S.Content.register 注册消耗品 */
S.Content.register({
  id: 'estus_flask_shard',
  kind: 'consumable',                       // 固定类型 'consumable'
  name: { zh: '微光余火露', en: 'EMBER DEW' },
  desc: { zh: '饮下后立即回复 40 点生命值。' },
  tags: ['consumable', 'heal'],
  pools: ['shop'],                          // 放入商店道具池
  weight: 1,
  icon: 'estus_flask_shard',
  price: 65,                                // 商店余魂定价（整数 >= 0，默认 50）
  maxStack: 3,                              // 最大持有上限（整数 >= 1，默认 3）

  /* 步骤 2（必填）：使用回调；返回 false 则使用失败（不扣减数量） */
  onUse: function (ctx) {
    var g = ctx.game || S.Game;
    var p = ctx.player || (g && g.player);
    if (!p || p.dead || p.hp >= p.hpMax) return false;

    var healAmt = 40;
    p.hp = Math.min(p.hpMax, p.hp + healAmt);
    if (S.Audio && S.Audio.heal) S.Audio.heal();
    if (S.fx) S.fx.burst(p.x, p.y, 18, 'rgba(255,196,104,0.92)', 240, 2.0, 0.55);
    if (g && g.addFloater) g.addFloater(p.x, p.y - 30, '回复 +' + healAmt, 'rgba(255,214,132,0.96)');
    return true;                            // 成功使用，S.Run.useConsumable 将自动移除 1 个
  }
});
```

---

## 3. v0.2.0~v0.3.3 既有系统速查（数值、出身、渲染与地图）

### 3.1 魂系 5 维属性与 4 大出身职业（`js/core.js` & `js/entities.js`）
- **5 大核心点数（`S.ATTRIBUTES`）**：`vigor`（生命 VIG）、`endurance`（耐力 END）、`strength`（力量 STR）、`dexterity`（灵巧 DEX）、`arcane`（感应 ARC）。全 10 点精准还原 `v0.2.0` 基准值，每项点数驱动 3~6 项衍生属性。
- **4 个出身职业（`S.CLASSES`）**：
  - `vagabond`（流浪骑士 · 均衡重装）：`15 / 11 / 14 / 13 / 7`
  - `hero`（勇者 · 狂战巨力）：`14 / 12 / 16 / 9 / 11`
  - `warrior`（剑士 · 疾风灵巧）：`11 / 11 / 10 / 16 / 9`
  - `bandit`（盗贼 · 诡谲感应）：`10 / 10 / 9 / 13 / 14`
- **无初始装备差异**：全部职业均从 `'default_blade'` 起手、不持有 `'cloud_sword'`。
- **感应异常钩子（Hook-only）**：`player.getStatusProcHook()` 暴露当前积蓄值与触发率并在 `playerHitArc` 中透传给敌人 `takeDamage`（记录 `lastStatusHook`），当前尚未激活流血/剧毒等具体异常效果。

### 3.2 出身立绘、差异化外观与敌人韧性条（`js/renderer.js`、`js/hud.js`）
- **`S.Renderer.drawClassPortrait`**：同时用于出身选择卡、状态面板与局内左上角 `S.HUD.HUD_PORTRAIT_RECT`（点击立绘可开关状态面板）。
- **`S.Renderer.drawPlayer`**：按 `player.classId` 区分披风、盔帽、武器与盾牌轮廓；持有 `'cloud_sword'` 时剑身与刀光呈现青白流云光效。
- **`S.Renderer.drawPoiseBar` / `S.poiseBar`**：普通敌人头顶血条下方与 Boss 底部大血条下方实时显示琥珀金韧性条与破韧倒计时。

### 3.3 HiDPI 渲染、状态流转与九大地图分支（`js/game.js` & `js/world.js` & `js/biomes.js`）
- **HiDPI 适配**：`S.Game.syncCanvasSize()` 动态同步 `canvas.width` / `canvas.height`（`clamp(dpr, 1, 3)`）；`S.Renderer.setRenderScale()` 以最高 `2.5×` 高清重烘地面纹理。
- **7 态状态机**：`title` ↔ `class_select` → `play`（含 `statusOpen` 冻结面板与 `S.Debug.open` 冻结面板）↔ `paused` / `dead`（死亡后返回 `class_select` 重选出身）/ `ending_choice`（传火 `link` / 灭火 `extinguish`）→ `victory`。
- **九大经典地图分支**：
  - 第 1 层：`lothric`（洛斯里克高墙） → `blighttown`（病村） / `siofra`（希芙拉河）
  - 第 2 层：`blighttown` / `siofra` → `irithyll`（冷冽谷的伊鲁席尔） / `iron_keep`（熔铁城）
  - 第 3 层：`irithyll` / `iron_keep` → `anor_londo`（亚诺尔隆德）
  - 第 4 层：`anor_londo` → 三门同开：`ash_lake`（秘境 · 灰烬湖 → `kiln`）/ `kiln`（终焉 · 初始火炉）/ `untended_graves`（秘境 · 无主墓地 → `kiln`）
  - 第 5 层：`kiln`（初始火炉） → 击败最终 Boss 抉择 **传火** 或 **灭火**。
- **操作按键速查**：`WASD`/方向键移动、`鼠标` 瞄准、`左/右键` 轻重击、`空格` 翻滚、`Shift` 格挡/弹反、`E` 互动/处决/商店赐福、`Q` 主动道具、`R` 使用消耗品、`F`/滚轮 切换消耗品、`C` / `Tab` 角色状态面板、`F2` 切换像素/矢量渲染、`` ` `` 调试作弊菜单、`Esc` 暂停/关闭面板、`M` 静音。

---

## 4. 测试与验证清单

```powershell
node tools/check_assets.cjs
node _test/smoke.cjs
node _test/map_audit.cjs
node _test/soul_audit.cjs
```

- `tools/check_assets.cjs`：纯 Node `zlib` 解码全部 `art/export/*.png`，校验 `master.json` / `lothric.json` 子色板范围、二值 alpha、帧尺寸统一性、`pivot`/`hand` 切片、必备动画标签与 `strikeFrame` 合法性。
- `_test/smoke.cjs`：覆盖版本号（`0.8.0`）、13 模块结构、9 大地图配置与全分支/双秘境/双结局流程、战斗循环与顿帧输入缓冲、死亡返回 `class_select`、5 维属性与 4 出身立绘/韧性条、v0.4.0 框架 10 项测试组、v0.5.0 赐福/消耗品 10 项测试组、v0.6.0/v0.7.0 末影剑/库仑定律/双 Boss 回归组，以及 **v0.8.0 像素系统 5 项测试组**（无头自动降级与资源包挂载、`resolveFacing` 四向与镜像、动画播放器 `strikeFrame` 玩法阶段及 `attackSpeed` 缩放映射、三档可视区域边界钳制与双向反投影、`toggleRenderMode` 不改变任何玩法状态）。
- `_test/map_audit.cjs`：验证仅加载前三模块（`core.js → biomes.js → world.js`）可独立运行，并完成 90 张跨层全区域随机地图 549 万+ 边界采样点的零漏缝/零重叠/单邻居不变量审计。
- `_test/soul_audit.cjs`：无头调研第 1~5 层（含双分支与双秘境，每区域 200 局样本）平均魂收入，并打印当前 `S.Blessing.CONFIG` 模拟等级进度与 `Lv1~Lv30` 单级/累计升级价格表。
- `_test/diag.html` / `_test/shot.html`：已同步更新 13 模块 `<script>` 加载顺序并接入 `S.Sprites.preload` 等待门禁；`diag.html` 在像素 `512×288` 下自动自检 HiDPI 物理像素、9 大地图亮度、云剑/双 Boss 与 `< 16ms` 帧耗时（已修复外墙像素采样误命中砖缝或隔墙的问题）。
- `_test/screenshots/v0.8.0/`：存档同位置像素 vs 矢量对比截图、三档可视区域对比图与流浪骑士/亡者士兵全部动作 4× 放大 GIF / contact sheet。

---

## 5. 已知待办与后续 Roadmap

1. **拍板像素化铺开与外观/平衡决策（P0 · 见 `TODO.md`）**：由负责人评审 `_test/screenshots/v0.8.0/` 与 `art/ref/REFERENCES.md` 后决定：是否全面像素化其余 3 出身/敌人/Boss/8 大区域、艾尔登法环 Wiki 与现行立绘出入如何取舍、以及 `512×288` 视口下骨弓手（射程 `430`）南北向屏外开火是否需补充屏幕边缘方向警示。
2. **拍板占位数值（P0 · 见 `TODO.md` 占位项）**：由负责人结合 `_test/soul_audit.cjs` 调研数据敲定 `S.Blessing.CONFIG`、`S.Difficulty.CONFIG` 与 `S.ConsumableConfig` 正式曲线与数值。
3. **商店货架与正式内容填充（P0 · 基于 v0.4.0 / v0.5.0 框架）**：在商店房实装货架购买交互（复用 `run.spendSouls(price, 'shop')`），并在 `js/content.js` 批量补充正式被动遗物、主武器、主动法术/祷告与消耗品，丰富 `'treasure'` / `'shop'` / `'boss'` / `'secret'` 道具池。
4. **激活「感应」异常状态效果（P1）**：利用现有 `player.getStatusProcHook()` 与 `enemy.lastStatusHook` 遥测通道，实装出血/剧毒/冻伤等具体异常状态逻辑与提示。
5. **分区域敌人 / Boss 变体与多样化房型（P1）**：通过 `S.Content` 注册 `'enemy'` / `'boss'` 分区域变体并接入 `S.Difficulty` 跨层曲线。
6. **通用动作预输入缓冲与可选地形机制（P2）**：扩展攻击/翻滚后摇末尾 `0.12s` 预输入缓冲，并在 `biomes.js` 挂载毒沼/熔岩等可选地形钩子。
