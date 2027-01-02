# 更新日志 · CHANGELOG

本文档记录《灰烬余火 · Ashes Remain》每个版本的功能新增、改动与 Bug 修复，方便多人协作追踪演进历史。

## 版本号规范（SemVer `MAJOR.MINOR.PATCH`）

- **`MAJOR`（主版本，当前 `0`）**：正式发布 `1.0.0` 或底层架构/玩法大改时递增。
- **`MINOR`（次版本，如 `0.2.0`）**：新增核心玩法或成块内容（例如通用道具系统、商店、新敌人/Boss、新房型模板、跨层难度曲线）时递增，同时修订号归零。
- **`PATCH`（修订号，如 `0.1.1`）**：Bug 修复、手感与数值微调、文档/测试维护时递增。

### 每次发版 4 步检查

1. 在 `js/core.js` 顶部更新 `S.VERSION` 与 `S.VERSION_DATE`（标题页、局内 HUD、暂停界面与浏览器标签页会自动同步显示）。
2. 在本文件将 `[未发布]` 中的记录归档到新版本号标题 `## [vX.Y.Z] - YYYY-MM-DD` 下，并同步更新 `HANDOVER.md`（如有架构或待办变化）。
3. 运行 `node _test/smoke.cjs` 与 `node _test/map_audit.cjs` 确认全部通过（`smoke.cjs` 会自动校验 `S.VERSION` 格式及本文件是否已有对应版本记录）。
4. 推送更新至 GitHub `main` 分支后，**必须同步创建对应的 `vX.Y.Z` GitHub Release** 并附上本版本更新日志（保持每个版本均有独立 Release 页面可追溯）。

---

## [未发布]

### 计划中
- 基于 v0.4.0 / v0.5.0 底层框架填充正式被动遗物、主武器、主动法术与消耗品内容
- 商店货架购买系统（为「余魂」提供购买消耗品与商店道具出口，复用 `run.spendSouls`）
- 敲定 `TODO.md` 占位数值：赐福价格曲线、跨层难度缩放系数、消耗品参数与异常状态效果（流血 / 剧毒 / 冻伤）
- 视负责人对 `v0.8.0` 洛斯里克高墙小样的对比评审结果，决定是否推进其余 3 出身、敌人/Boss 与 8 大区域的全面像素化

---

## [v0.8.0] - 2027-01-02

> **发版说明**：`v0.8.0`（`Pixel Wall Sample`）已完成发版检查全部 4 步，已推送至 GitHub `main` 分支（排除 `art/ref/` 本地参考图）并同步发布 `v0.8.0` Release。

### 新增与架构实现
- **美术规格与色板体系（`docs/ART_SPEC.md`、`art/palette/`）**：
  - 定稿 `docs/ART_SPEC.md`，确立 `1 美术像素 = 2 逻辑单位`、`20×20` 像素地砖（`40×40` 逻辑单位，保持玩法数值与碰撞几何零变更）、斜 45° 墙体/柱头/门垛/雾门几何、左上固定主光源与 `< 32px` 禁抖动/禁抗锯齿/二值透明通道规范。
  - 建立全局总色板 `art/palette/master.json`（47 色，含统一暗石黑紫描边 `#141218`、深影 `#0d0c12`、雾门基础 `#bfc9dc` 及 12 组材质色阶）与洛斯里克区域子色板 `art/palette/lothric.json`（46 色，为 `master.json` 严格子集）。
- **零 npm 依赖资产管线（`tools/build_assets.cjs`、`tools/check_assets.cjs`、`art/src/`、`art/export/`、`js/assets.js`）**：
  - 编写纯 Node 内置模块打包脚本 `tools/build_assets.cjs`（汇总 `art/export/*.png` + `*.json` 与 `art/src/*.anim.json` 生成带禁止手改头部的离线 base64 内嵌图集 `js/assets.js`，兼容双击 `file://` 直接运行，严禁打包 `art/ref/`）与合规校验脚本 `tools/check_assets.cjs`（内置 `zlib` PNG 解码、校验帧尺寸一致性、`pivot`/`hand` 切片、动画标签、`strikeFrame` 范围、二值 alpha 与色板子集）。
  - 先行通过 Aseprite MCP 完成 `20×20` 测试物件 `crate`（木箱）并跑通「绘图 → 导出 → `check_assets.cjs` → `build_assets.cjs` → 游戏内显示」全流程闭环。
- **运行时精灵系统与 13 模块加载架构（`js/sprites.js`、`js/core.js`、`js/content.js`、`index.html`）**：
  - 新增 `js/sprites.js`（`S.Sprites`），实现全资源异步预加载（`preload` / `isReady`，在 `S.boot()` 及测试页就绪前阻塞开局）、四方向解析 `resolveFacing`（`down` / `up` / `side` + 左右水平镜像 `flipX`）、动画播放器 `createPlayer` / `resolveFrame` / `updateAnim`（支持自由时间循环、单次定格、帧事件与 `strikeFrame` 玩法阶段映射 `windup`/`active`/`recover`）、纯白受击剪影 `flashCanvas` 与精英换色 `recolorSheet` 离屏缓存，以及 `resolveAnchor` 手部挂点非镜像独立旋转。
  - 更新 `index.html`、`_test/shot.html`、`_test/diag.html` 与 `_test/smoke.cjs` 为 13 模块严格单向加载序列（`core → content → effects → blessing → biomes → world → assets → sprites → renderer → entities → hud → game → debug`）；`S.Content` / `S.CLASSES` / `S.ENEMY_STATS` 支持可选 `sprite` 字段。
- **像素渲染管线、高清覆盖层与可配置可视区域（`js/renderer.js`、`js/game.js`、`js/core.js`、`js/debug.js`）**：
  - 实现低清世界与高清 UI 分离渲染管线：世界画布 `pixelCanvas`（`artW×artH`，`imageSmoothingEnabled = false`，镜头位置按 `Math.round(ox / 2)` 取整到美术像素）→ 离屏动态光照与天气暗角 → 两段式锐利缩放（最近邻整数倍放大至 `sharpCanvas` 后高质量平滑缩小至主画布）→ `1280×720` + DPR 逻辑变换下由 `S.Renderer.drawWorldOverlay` 绘制高清操作指引文字、门牌、铭牌、敌人/Boss 血条韧性条、电荷标记与飘字，并按现有高清画法绘制 HUD 与出身立绘。
  - 实现斜 45° 墙顶/墙面、8.5 格门垛半砖裁剪、拐角柱衔接、垂直墙逐格切片与 5×1 / 1×5 雾门同实体 Y 排序遮挡；`roomCache` 缓存键区分 `px:` 与 `vec:` 前缀。
  - 新增 `F2` 快捷键与调试面板一键切换「像素 / 矢量」模式及三档可视区域预设（`512×288` 默认 `1.25×`、`576×324` `1.11×`、`640×360` `1.0×`），同步更新 `S.Camera.setViewport` / `screenToWorld` / `worldToScreen` 与 `S.Input.aimAngle`；Node 无头环境（`typeof Image === 'undefined'`）自动降级为 `vector` + `640×360` 且零报错。
- **参考资料收集与洛斯里克高墙小样美术（`art/ref/`、`art/src/`、`art/export/`）**：
  - 收集 56 张参考图并编写 `art/ref/REFERENCES.md`（覆盖艾尔登法环四出身、黑魂 3 亡者士兵及 21 张洛斯里克高墙场景图、像素化要点、推荐子色板及 Wiki 与现行立绘设定出入报告；`art/ref/` 严禁打包或上传 GitHub）。
  - 通过 Aseprite MCP 完成洛斯里克小样绘制与导出：`lothric_tiles`（`20×20` 地板变体、墙顶、墙面、墙角、柱头、门槛、4 帧循环雾门、4 帧循环火把与阴影）、`humanoid_base` 通用人形素体 + `vagabond` 流浪骑士身体与装备合层精灵 + 独立挂点武器 `vagabond_sword` 与盾牌 `vagabond_shield`、`hollow_soldier` 亡者士兵 4 方向完整动作（含前摇保护不覆盖受击动画）；其余出身（`hero`/`warrior`/`bandit`）、敌人/Boss（`archer`/`elite`/`boss`/`duo`）、`ender_sword` / `use_item` / `riposte` 及其余 8 大区域保持矢量后备。
- **文档补全**：新增 `docs/ARCHITECTURE_v0.8.md` 简要说明 13 模块加载、`S.Sprites` 运行时契约、视口反投影、两段式锐利缩放与高清覆盖层分离机制。

### 测试与截图
- `_test/smoke.cjs` 新增 `v0.8.0` 5 组回归测试（无头自动降级与资源包挂载、`resolveFacing` 四方向/临界值/越界角度解析、动画播放器 `strikeFrame` 玩法阶段及 `attackSpeed` 缩放映射、三档可视区域镜头钳制与双向反投影、`toggleRenderMode` 切换不改变任何玩法状态）。
- 修复 `_test/diag.html` 实心外墙像素采样点在贴近砖缝或隔墙时的误判并扩展多随机种子校验，确认本地静态服务器与 `file://` 下控制台零报错且像素模式单帧耗时满足 `< 16ms` 约束。
- 在 `_test/screenshots/v0.8.0/` 归档同位置像素 vs 矢量对比截图（起始房、战斗中、雾门、火把光照）、三档可视区域截图以及流浪骑士/亡者士兵全部动作 4× 放大 GIF 与 contact sheet。
- 更新 `js/core.js` 版本号为 `0.8.0`（`2027-01-02` · `Pixel Wall Sample`），同步更新 `CHANGELOG.md`、`HANDOVER.md`、`README.md` 与 `TODO.md`（含镜头拉近后骨弓手屏外开火观察数据与待负责人决策项）。

---

## [v0.7.0] - 2027-01-01

### 新增与功能实现
- **雷公电母双 Boss（`js/entities.js`、`js/renderer.js`、`js/hud.js`、`js/game.js`、`js/content.js`、`js/debug.js`）**：
  - 每层 Boss 随机生成：灰烬之王 / 雷公电母（各 50%，`S.RNG.derive('boss', floor)` 保证种子复现）；`game.boss` 升级为兼容单 Boss 的 Boss 组。
  - 登场动画：进 Boss 房锁雾门后正负电荷环绕 → 分开 → 化形为雷公、电母（约 `3s`，期间无敌）。
  - 双 Boss 各自独立血条、不复活；先死的一只化为电荷球，两只都死亡后播放正负电荷相吸抵消动画（`2.5s`），动画结束才一次性结算魂与传送门 / 初始之火。
  - **雷公**：近战，命中附加 10 点电击并给玩家挂随机电荷；若被云剑格挡则电荷蓄在云剑上（下次掷末影剑时转移到剑上）。
  - **电母**：远程，发射电荷弹落地生成半径 `160` 的负电荷电场（`6s`、每 `0.5s` `6` 点电击）；玩家带正电荷进入电场会被按距离眩晕一次并消耗电荷，同极不眩晕。
  - **跨道具联动**：云剑蓄电（雷公格挡）后进入电场，当前装备武器会被电场吸走落在电场随机位置（每个电场一次），效果等同掷出末影剑（离手期间无法攻击/格挡），走过去捡回即可恢复；装备末影剑时还可右键瞬移过去。掷出的末影剑若带电荷也会被电场吸到随机位置。
  - HUD 新增双 Boss 独立血条与韧性条；换层自动清理电荷与武器失手状态；调试菜单清房兼容双 Boss。

### 测试与文档
- `_test/smoke.cjs` 新增双 Boss 回归组（`v0.5.0-12`），并将版本断言同步至 `0.7.0`；`_test/diag.html` 新增双 Boss 渲染 / 动画 / 结算自检。
- 将 `js/core.js` 版本号归档至 `0.7.0`（`2027-01-01` · `Thunder & Lightning`），同步更新 `README.md` 与 `HANDOVER.md`，推送至 GitHub `main` 分支并发布 `v0.7.0` Release。

---

## [v0.6.0] - 2027-01-01

### 新增与联动
- **从 v0.4.0 移植两件宝箱房道具（`js/content.js`、`js/entities.js`、`js/game.js`、`js/hud.js`、`js/renderer.js`）**：
  - **末影剑**（`ender_sword`，武器，treasure 池）：右键重击改为蓄力——光圈沿朝向推进（可穿过开启的门进入已清理房间，被墙体 / 雾门 / 未清理房间挡住，最远 480px），蓄力消耗精力且蓄满后不再自动投出；松手 / 体力耗尽 / 受击时掷剑，落点小范围伤害与击退；剑离手期间不能攻击/格挡，再按右键可瞬移到剑旁（同房间或经已清理房间连通），掷剑后 0.8s 冷却；走到剑上可直接拾回，进入无法到达的房间时自动回手；盗贼在剑离手时可改用随身小刀攻击并获得 35% 移速。
  - **库仑定律**（`coulomb_law`，被动，treasure 池）：造成伤害时附带电击并沿附近敌人链式传导（总共至多 3 个目标、每跳伤害递减、不穿墙）；与云剑联动：格挡不视为伤害，但给被格挡敌人挂随机正/负电荷（同号相斥、异号相吸）；与末影剑联动：剑掷出后生成半径 220 的圆形电场，范围内敌人受电击，带电敌人按离中心距离被眩晕（0.5~1.6s）。
  - 宝箱房现为 **云剑 / 末影剑 / 库仑定律** 三选一随机 1 件。
  - 同步更新 `_test/smoke.cjs`（宝箱房三件道具随机抽取 + 两件道具的回归用例）、`README.md` 与三件道具的绘制/提示。

---

## [v0.5.0] - 2027-01-01

### 新增与功能实现
- **11 模块严格单向依赖架构与契约文档（`docs/ARCHITECTURE_v0.5.md`、`js/blessing.js`）**：
  - 新增 `js/blessing.js`（挂载 `S.Blessing` 与 `S.Difficulty`），将加载序列升级为 11 模块：`core.js → content.js → effects.js → blessing.js → biomes.js → world.js → renderer.js → entities.js → hud.js → game.js → debug.js`（同步更新 `index.html`、`_test/shot.html`、`_test/diag.html` 与 `_test/smoke.cjs`）。
- **赐福升级系统与商店赐福点（`js/blessing.js`、`js/world.js`、`js/renderer.js`、`js/hud.js`、`js/game.js`）**：
  - 实现 `S.Blessing` 集中配置（`CONFIG`: `attrCap=99`, `baseCost=120`, `linearCost=30`, `quadCost=10`）、严格递增价格公式 `cost(level)`、`totalCost`、`canLevelUp`、`levelUp`、`applyBatch` 与只读 `previewStats`。
  - 每层商店房中央生成 `S.World.blessingPoint`，由 `S.Renderer.drawBlessingPoint` 绘制艾尔登法环风格金色光柱与地面同心光环（附暖金动态点光源），靠近显示 `[E] 赐福` 提示，门外提示牌保持不变。
  - 实现 `S.HUD.drawBlessingPanel`「先预分配、实时预览全部 20 项衍生数值对比（变化项高亮）、再确认生效 / 取消放弃」界面，开启 `blessingOpen` 时冻结战斗、AI 与计时；角色状态面板（`C` / `Tab`）同步显示 `等级：Lv.X`。
- **花魂统一入口、HP/精力按比例缩放与新增事件（`js/effects.js`、`js/entities.js`）**：
  - `S.Run` 新增 `spendSouls(amount, reason)` 统一花魂入口及 `addSouls(amount, source)`，供赐福与后续商店货架复用。
  - `S.Player.prototype.recalcStats()` 正式将 `maxHp` / `maxStamina` 变动规则从「等额增减」切换为「按比例缩放」（`Math.round(old / oldMax * newMax)`，存活至少保留 1，死亡不复活）。
  - 事件总线新增 3 个核心事件：`17. levelUp`、`18. soulsSpend`、`19. consumableUse`（总计 19 个核心事件 + `beforePlayerHurt` 前置拦截钩子）。
- **跨层难度缩放钩子 `S.Difficulty`（`js/blessing.js`、`js/entities.js`、`js/game.js`）**：
  - 提供 `enemyHpMul(floor)`、`enemyDmgMul(floor)`、`enemyPoiseMul(floor)`、`soulsMul(floor)` 并接入 `S.Enemy`、`S.Boss` 构造及 `onEnemyKilled` / `onBossKilled` 掉魂结算；当前增量系数全部默认 `0`（倍率全返回 `1`），保持数值零回归。
- **消耗品栏、通用使用状态机与血瓶占位（`js/core.js`、`js/content.js`、`js/effects.js`、`js/entities.js`、`js/hud.js`、`js/game.js`）**：
  - 集中配置 `S.ConsumableConfig`（`maxSlots=4`、`KeyR` 使用、`KeyF` / 鼠标滚轮切换、默认 `useTime=0.35` / `moveMul=0.5` / `interruptible=true`）；`S.Input` 新增 `wheelDelta` 监听。
  - `S.Run` 新增 `consumableOrder` / `consumableIndex` 槽位管理与 `getConsumableSlots`、`getSelectedConsumable`、`cycleConsumable`，支持跨层保留与 `serialize` / `deserialize` 往返一致。
  - `S.Player` 新增 `use_item` 状态机：使用期间不可攻击/翻滚/格挡/处决并按 `moveMul` 减速，读条结束才扣除消耗并生效，受击打断（`interruptible: true`）时不消耗也不生效。
  - 注册血瓶 `blood_vial`（`pools: ['shop']`，回复 40% 最大生命、`maxStack=20`、`useTime=0.35`、`moveMul=0.5`、`price=60`）与调试精力露 `debug_stamina_tonic`（`tags: ['debug'], pools: []`）。
  - `S.HUD.drawConsumableBar` 在左下角渲染魂系快捷消耗品栏（图标占位、数量、名称、按键提示、读条进度与 4 槽位指示，无消耗品时显示「空」）。
- **调试菜单扩展（`js/debug.js`）**：
  - 新增 `S.Debug.levelUp(attrKey, free)` 与 `S.Debug.resetLevel()` 接口及「赐福调试行」快捷按钮（支持任选属性免魂升级与一键重置至 Lv.1）。

### 修复
- **3 处 UI 排版重叠修复（`js/debug.js`、`js/hud.js`）**：
  1. 修复调试菜单标题「调试作弊菜单 · DEBUG」与「种子 #xx」重叠（种子文本与快捷按钮右移）。
  2. 修复调试菜单右下角「第 X / Y 页」与关闭提示文字重叠（同步调整 `mods_prev` / `mods_next` 点击热区与页码横坐标，操作回执迁至赐福调试行右侧）。
  3. 修复进宝箱房等区域时顶部目标提示与大号房间标题（如「骑士宝库」）垂直挤叠问题（`S.HUD.drawHUD` 消息渲染改用动态垂直游标累加间距）。

### 测试与文档
- 新增 `_test/soul_audit.cjs` 无头魂收入调研脚本，实测第 1~5 层（含分支与秘境）平均魂收入并输出 `Lv1~Lv30` 升级价格表。
- 更新 `js/core.js` 版本号为 `0.5.0`（`2027-01-01` · `Blessing & Flask`）；新建 `docs/ARCHITECTURE_v0.5.md`，更新 `CHANGELOG.md`、`HANDOVER.md`、`README.md` 与 `TODO.md`（勾掉 `maxHp` 规则已定项并登记全部 7 类占位项）。

---

## [v0.4.0] - 2026-12-30

### 架构升级与新增
- **10 模块严格单向依赖架构与契约文档**：
  - 保留 100% 离线双击 `index.html`（`file://`）直接运行能力，将前端脚本升级为 10 模块严格加载顺序：`core.js → content.js → effects.js → biomes.js → world.js → renderer.js → entities.js → hud.js → game.js → debug.js`（同步更新 `index.html`、`_test/shot.html`、`_test/diag.html` 与 `_test/smoke.cjs`）；`_test/map_audit.cjs` 前三模块（`core.js → biomes.js → world.js`）独立运行通过 `S.Pools` 存在性守卫保持兼容。
  - 新增底层接口契约文档 `docs/ARCHITECTURE_v0.4.md`，明确 `S.RNG`、`S.Content`、`S.Pools`、`S.Mods`、`S.Events`、`S.Run` 与 `S.Debug` 公开接口与零基线回归约束。
- **种子流随机数系统 `S.RNG`（`js/core.js`、`js/world.js`、`js/entities.js`、`js/game.js`、`js/hud.js`）**：
  - 基于 FNV-1a 哈希 + Murmur3 Avalanche 混淆与 `S.mulberry32` 实现 `S.RNG`，支持 `normalizeSeed`（精确识别数字 `0` 与字符串 `'0'`，不被假值吞没）、`setSeed`、`getSeed`、`stream(name)` 与 `derive(name, salt)`。
  - 划分 `'map'`、`'loot'`、`'combat'` 三条互不干扰的玩法随机流（粒子/刀光/音效/震屏/天气等纯表现仍使用 `Math.random()`，不污染复现流）。
  - 支持 `?seed=<值>` URL 查询参数指定开局种子，并在暂停界面与角色状态面板（`drawStatusPanel`）显示当前局 `种子 #<seed>`。
- **内容注册表与道具池 `js/content.js`（`S.Content` / `S.Pools`）**：
  - 支持 `passive`、`active`、`weapon`、`consumable`、`boss`、`enemy` 6 类条目注册与严格校验（唯一 `id`、中英文 `name`、`desc`、`tags`、`unlocked`、`pools`、`weight` 与各类型专属 Schema）。
  - 实现 `S.Pools.getPool` 与 `S.Pools.draw` 加权抽取（自动过滤未解锁与本局 `seenItems` 已出现条目，池空严格返回 `null`）。
  - 预设注册 3 条基准/迁移/调试条目：默认武器 `'default_blade'`（与 `v0.3.3` `S.ATTACKS` 逐字段全等）、迁移后的第一件被动遗物 `'cloud_sword'`，以及带 `tags: ['debug']` 且不入任何正式池的调试主动道具 `'debug_ember_orb'`。
- **数值修正管线、事件总线与局状态托管 `js/effects.js`（`S.Mods` / `S.Events` / `S.Run`）**：
  - **`S.Mods`**：按 `基础值（S.Stats.computePlayerStats）→ add → mul → override → CAPS 上限钳制 → 整数/扇区面积联动` 计算最终属性，提供 `collectFromRun`、`apply`、`compute` 与 `explain(stat)`（完整追溯修改条目与来源）；`S.Player.prototype.recalcStats()` 同步重算生命/精力/攻速/范围/减伤/强韧，无道具与默认武器下与 `v0.3.3` 保持 100% 数值零回归。
  - **`S.Events`**：实现 `on` / `off` / `offByTag` / `emit` / `clear` / `clearRun` / `listenerCount`；完整接入 `runStart`、`floorEnter`、`roomEnter`、`roomClear`、`enemyHit`、`enemyKill`、`bossKill`、`playerHurt`、`playerBlock`、`playerParry`、`playerRoll`、`riposte`、`itemGain`、`itemLose`、`activeUse`、`soulsGain` 共 **16 个核心事件**，以及受击前免伤拦截钩子 `beforePlayerHurt`；`startRun()` 自动调用 `clearRun()`、`openClassSelect()` / `toTitle()` 调用 `clear()` 防止跨局监听器泄漏。
  - **`S.Run`**：集中托管 `seed`、`classId`、`baseAttrs`、`level`、`souls`、`kills`、`time`、`route`、`floor`、`passives`、`active`、`weapons`、`equippedWeapon`、`consumables`、`seenItems`、`flags` 共 16 项状态，提供 `addItem`、`removeItem`、`hasItem`、`itemCount`、`chargeActive`、`useActive`、`useConsumable`、`getEquippedWeapon`、`bindHooks`、`serialize()` 与 `S.Run.deserialize(json)`（完整保留非满充能并去重重绑钩子）。
  - **`S.Game` 向后兼容代理**：将 `souls`、`kills`、`time`、`floor`、`route`、`seed` 与 `cloudSword` 代理至 `this.run`（局外自动读写私有后备字段）。
- **云剑迁移、通用道具台座、主动槽位与状态面板扩展（`js/world.js`、`js/renderer.js`、`js/entities.js`、`js/hud.js`、`js/game.js`）**：
  - 将原 `game.cloudSword` 硬编码分支迁移为 `cloud_sword` 被动道具的 `beforePlayerHurt` 钩子，清除其余源码对 `cloudSword` 的直接依赖。
  - `S.World.placeContent()` 宝箱房改为通过 `S.Pools.draw('treasure')` 抽取通用道具台座（`S.World.items` / `S.World.item`），池空时自动生成 `'souls'`（`+50 魂`）余魂残渣兜底；`S.Renderer.drawItem` 保留云剑流云光效并新增通用圣物台座与余魂残渣绘制。
  - `S.Player` 接入 `[Q]`（`KeyQ`）主动道具施放（清房自动充能 `+1`）与基于 `equippedWeapon.moveset` 的攻击前摇/范围比例缩放。
  - `S.HUD` 左上角在持有主动道具时动态展示 `[Q] 道具名 (当前/上限)` 槽位；角色状态面板（`STATUS_PANEL_RECT`）新增「已持有道具（ITEMS）」分区并在衍生数值旁标注 `S.Mods.explain` 的差值与来源。
- **调试作弊菜单 `js/debug.js`（`S.Debug`）**：
  - 新增反引号（`` ` ``）开关的局内调试面板（开启时冻结战斗与计时，按 `Esc` 优先关闭面板），支持切换/重随/输入种子、快捷加魂/回满血精/主动充满/清当前房/传送至 Boss/商店/宝箱/起始房、浏览全部注册内容并一键给予或移除，以及分页查看全部 20 项衍生属性与 `S.Mods.explain` 来源明细。
  - 同步暴露 `S.Debug.toggle` / `setOpen` / `give` / `remove` / `souls` / `heal` / `charge` / `tp` / `clearRoom` / `seed` / `mods` / `listContent` 控制台 API（`window.__SOULS_TEST__` 模式下禁用按键热键但保留完整 API 调用）。

### 测试与文档
- 扩展 `_test/smoke.cjs` 新增 **10 项 v0.4.0 框架测试组**：种子可复现与流隔离（含 `seed = 0`）、注册表校验、道具池权重/过滤/抽空兜底、数值修正管线顺序与 `explain`、`v0.3.3` 四职业真值零回归、16 个核心事件 + `beforePlayerHurt` 触发与防泄漏校验、云剑迁移、主动充能与 `KeyQ` 施放、`S.Run` 序列化往返、以及 `S.Debug` API。
- 同步更新 `S.VERSION`（`0.4.0` · `2026-12-30` · `Relic Framework`）、`CHANGELOG.md`、`HANDOVER.md`、`README.md` 与 `docs/ARCHITECTURE_v0.4.md`。

---

## [v0.3.3] - 2026-12-30

### 修复
- **地牢房间邻接无门堵墙与类以撒树形扩张修复（`js/world.js`）**：
  - **根因排查**：`v0.3.2` 中 `S.World.attempt()` 允许已存在 2 个及以上相邻房间的空格继续扩张（仅按 `0.5^(adj-1)` 衰减概率），易在第 1 层等紧凑小图形成 2×2 房团并耗尽单邻居（`adj === 1`）死胡同空位；同时 `S.World.assignSpecial()` 仅用 `-8 * (adj - 1)` 软惩罚且保留 `adj >= 2` / 相邻特殊房兜底逻辑，还将 `boss` / `treasure` / `shop` 放在同一份旧快照上计算 `adj`。当 `shop` 等特殊房落入 `adj >= 2` 空格并只连接 `best.parent` 单门时，其余紧邻方向会留下一堵与邻房共用的实墙却没有门（如第 1 层商店与相邻普通房紧贴但无门连通）。
  - **`S.World.attempt(limit)`**：遵循《以撒的结合》BFS 扩张规则，在扩张普通房时对已有 `adj > 1` 个正交相邻房间的候选格直接 `continue` 放弃，保持基础地牢为无环树形结构并自动补充多轮洗牌重排兜底（`pass < 8`），稳定达到 `roomRange(floor)` 房间数。
  - **`S.World.assignSpecial()`**：改为每次放置前基于当前实时 `this.grid` 重新扫描 `base` 房间周边空位，强制硬约束 `adj === 1` 且 `!this.touchesSpecial(nx, ny)`（优先非起始房父节点 `nonStartBonus = -100` 与更深 BFS 距离 `dist`），移除所有 `adj >= 2` 或相邻特殊房的违规兜底；任一特殊房无法安放即返回 `false`。
  - **`S.World.generate(floor, biomeId)`**：联合重试整层生成（最多 240 次，并重采样区间目标数）直至同时满足 `rooms.length ∈ [range.min, range.max]` 且 `assignSpecial() === true`；若重试耗尽则退化为确定性直线树链 + `assignSpecial()` 兜底，彻底杜绝任意正交相邻房间无门贴墙的情况，同时保持随层数 `n` 递增的房间规模。

### 测试与文档
- 同步更新 `_test/smoke.cjs` 与 `_test/map_audit.cjs` 新增零「相邻无门」实墙与特殊房严格单邻居（`adj === 1`）网格断言。
- 同步更新 `S.VERSION`（`0.3.3`）、`CHANGELOG.md`、`HANDOVER.md` 与 `README.md`。

---

## [v0.3.2] - 2026-12-30

### 新增
- **局内出身立绘与差异化角色外观（`js/hud.js`、`js/renderer.js`、`js/game.js`）**：
  - 在局内 HUD 左上角血条与精力条左侧新增出身半身立绘框（`S.HUD.HUD_PORTRAIT_RECT`，复用 `S.Renderer.drawClassPortrait` 实时展示当前所选出身，附带职业名铭牌、受击/低血红框警示，并支持鼠标点击直接开关角色状态面板）；同步右移血条、精力条、`[C] 属性` 按钮与云剑提示以保持左上角排版紧凑无重叠。
  - 更新 `S.Renderer.drawPlayer` 按 `player.classId` 差异化绘制局内角色模型：流浪骑士（钢蓝披风/沙拉盔/直剑/鸢盾）、勇者（兽皮毛领/双角铁盔/战斧/圆盾）、剑士（青蓝游牧披风与围巾/尖兜帽/弯刀/轻盾）、盗贼（暗红紫锯齿斗篷/暗影兜帽/曲匕/小圆盾），保留「无初始装备数值差异」设定，且拾取云剑后所有职业武器均同步泛起青白流云光效。
- **敌人与 Boss 局内韧性条显示（`js/renderer.js`、`js/hud.js`、`js/entities.js`、`js/game.js`）**：
  - 新增 `S.Renderer.drawPoiseBar`（及 `S.poiseBar` 包装），以琥珀金渐变区分于红血条与绿精力条：常规状态显示当前剩余韧性，脱离受击开始回韧时在末端显示恢复微光，破韧进入 `stagger` 硬直后切换为脉冲金白倒计时条直观指示处决窗口。
  - 普通敌人（亡者士兵 / 骨弓手 / 重甲亡者）在当前战斗房间或交战/受击/削韧/硬直状态下，于头顶血条正下方同步显示韧性条；Boss（灰烬之王 · 余焰）在底部大血条正下方新增带分段刻度、`韧性 / 破韧` 标识与数值（`当前/上限` 或 `可处决`）的宽幅韧性条，并在头顶同步显示小型韧性条。
  - 完善韧性状态边界：在 `S.Enemy` / `S.Boss` 削韧时将 `poise` 钳位至 `>= 0`、硬直期间禁止被动回韧（直至硬直结束再回满），并在 `stagger()` 与 `onParry()` 刷新 `barT` 确保满血弹反同样显示韧性条。

### 测试与文档
- 同步更新 `_test/smoke.cjs` 覆盖局内立绘点击开关、4 职业局内渲染与敌人/Boss 韧性条及硬直边界测试。
- 同步更新 `S.VERSION`（`0.3.2`）、`CHANGELOG.md`、`HANDOVER.md` 与 `README.md`。

---

## [v0.3.1] - 2026-12-30

### 修复
- **死亡后重开返回出身选择界面（`js/game.js`、`js/hud.js`）**：
  - 修复局内死亡结算（`state === 'dead'`）后按任意键或点击直接以旧出身调用 `startRun(null, this.selectedClassId)` 开始新局、绕过出身选择的问题；现改由 `S.Game.update` 调用 `this.openClassSelect()` 返回 `class_select` 界面（保留上一局所选 `selectedClassId` 作为默认高亮卡片，并触发 `0.15s` 防误触保护）。
  - 在 `S.Game.openClassSelect()` 中补充残留状态清理（重置 `statusOpen`、`hurtFlash`、`hitstop`、`banner`/`msgs`/`floaters`、清空 `hitstopBuf` 与 `S.fx` 粒子并调用 `S.World.unsealAll()`），避免死亡画面残余特效带入出身选择界面。
  - 更新 `S.HUD.drawOverlays` 死亡界面底部提示文案为 `'按任意键或点击，重新选择出身'`。
- **全界面与地牢地板原生高分清晰度渲染（`js/game.js`、`js/renderer.js`）**：
  - 修复固定 `1280×720` 画布后备缓冲区在大尺寸视口与高 `devicePixelRatio` 屏幕上被双线性拉伸模糊的问题：在 `S.Game` 新增 `syncCanvasSize()` 与 `renderScaleX` / `renderScaleY`，按画布实际 CSS 尺寸与 `clamp(devicePixelRatio, 1, 3)` 动态同步 `canvas.width` / `canvas.height`，在 `draw()` 中设置逻辑 `1280×720` 到物理像素的 `ctx.setTransform(renderScaleX, 0, 0, renderScaleY, 0, 0)`（并启用 `imageSmoothingQuality = 'high'`），兼顾标题页、出身选择、主玩法、HUD 锐利度与鼠标逻辑坐标一致性。
  - 在 `S.Renderer` 新增 `cacheScale` 与 `setRenderScale(scale)`（上限 `2.5×`），使离屏预烘焙房间地面纹理与起始房地板操作指引（`getRoomCanvas` / `drawWorld`）随渲染倍率高清重烘并按逻辑尺寸贴回主画布。

### 测试与文档
- 同步更新 `_test/smoke.cjs` 与 `_test/diag.html`：校验死亡后先返回 `class_select` 再确认开局的完整流转；修复 `_test/diag.html` 的 `px(x, y)` 像素采样在 HiDPI 物理画布下的坐标换算，并新增 DPR 后备缓冲区尺寸自检。
- 同步更新 `S.VERSION`（`0.3.1`）、`CHANGELOG.md` 与 `HANDOVER.md`。

---

## [v0.3.0] - 2026-12-30

### 新增
- **魂系数值属性体系与 5 大核心点数（`S.ATTRIBUTES` / `S.Stats`）**：
  - 定义不超过 5 项核心角色属性：**生命（Vigor / VIG）**、**耐力（Endurance / END）**、**力量（Strength / STR）**、**灵巧（Dexterity / DEX）**、**感应（Arcane / ARC）**。
  - 每项核心点数均采用多维度衍生缩放公式（如耐力同时提升生命上限、精力上限、精力回复、伤害减免、移速与强韧度；生命提升生命上限、伤害减免与强韧度；力量提升攻击倍率、攻击距离、攻击扇区张角/面积与精力上限；灵巧提升攻速、移速、攻击倍率、攻击距离与感应积蓄；感应提升异常状态积蓄/触发率、精力回复、攻速与处决倍率）。
  - 统一玩家与敌人属性面板结构（`maxHp`、`maxStamina`、`staminaRegen`、`moveSpeed`、`attackSpeed`、`attackDistance`、`attackRange`、`sectorArea`、`attackPower`、`damageReduction`、`poise`、`statusBuildup`、`statusProcChance`、`statusResistance`、`statusHookActive`），并全面接入玩家与 `hollow`/`archer`/`elite`/`boss` 实时移动、精力、攻击前摇/后摇/冷却、多段招式范围与减伤计算。
  - **「感应」异常钩子预留**：`player.getStatusProcHook()` 与 `playerHitArc` / `takeDamage` 已计算并传递异常积蓄与触发概率遥测（敌人侧按 `statusResistance` 记录 `lastStatusHook`），暂不激活实际异常状态效果。
- **4 个《艾尔登法环》风格出身职业与独立半身立绘（`S.CLASSES` / `S.Renderer.drawClassPortrait`）**：
  - 新增 **流浪骑士（VAGABOND · 均衡重装）**、**勇者（HERO · 狂战巨力）**、**剑士（WARRIOR · 疾风灵巧）**、**盗贼（BANDIT · 诡谲感应）** 4 个出身，各有差异化初始五维点数分布（按设计约定无初始装备差异，亦未开放商店升级加点机）。
  - 在 `js/renderer.js` 为 4 个出身绘制专属暗黑雕花半身立绘。
- **出身选择界面（`state === 'class_select'`）**：
  - 标题界面任意键/点击后进入出身选择界面，支持 `A/D`、`方向键`、`1-4` 及鼠标选择与确认，展示各出身立绘、名称、五维点数条与核心衍生亮点。
- **局内可开关角色状态面板（`game.statusOpen` / `S.HUD.drawStatusPanel`）**：
  - 局内左上角新增 `[C] 属性` 按钮，支持按 `C` / `Tab` 或鼠标点击开关角色状态面板（打开时自动冻结计时、战斗与 AI），实时显示当前出身、巡礼进度、5 项核心点数与全部衍生数值（含 `[未激活]` 标记的感应积蓄/触发率）。

### 变更
- 起始房间地板操作指引新增 `C / Tab 属性面板`；骨弓手前摇瞄准线长度改由实体 `e.range`（`stats.attackDistance`）驱动。
- 更新 `HANDOVER.md` 与 `CHANGELOG.md` 同步 `v0.3.0` 数值架构与按键说明。

---

## [v0.2.0] - 2026-12-29

### 重构与架构升级
- **JS 全量模块化重构**：保留 100% 离线 `file://` 双击 `index.html` 直接运行能力，移除原单体 `js/main.js`，按职责彻底解耦为 7 个有序模块：
  - `js/core.js`（版本源 / 数学颜色 / 音效合成 / 刀光粒子 / 摄像机 / 输入 / 雕花边框）
  - `js/biomes.js`（9 大魂系与艾尔登法环经典区域配色、建筑样式、天气与分支路线表）
  - `js/world.js`（纯地牢拓扑、墙体与柱头几何、碰撞脱困与房间内容元数据）
  - `js/renderer.js`（2.5D 斜俯视建筑渲染、房间离屏预烘焙纹理、墙外深渊远景、离屏动态光照与区域辉光、角色/敌人/Boss 全量手工质感重绘）
  - `js/entities.js`（保留 `v0.1.4` 全部战斗参数与手感，纯逻辑状态机并委托渲染给 `S.Renderer`）
  - `js/hud.js`（魂系雕花 HUD、玩家与 Boss 延迟掉血残影、区域入场双语横幅、小地图、标题页、暂停/死亡/结局抉择与通关结算界面）
  - `js/game.js`（主循环、分支传送门管理、秘境流转、第 5 层初始之火与传火/灭火结局状态机）

### 新增
- **九大魂系 / 艾尔登法环经典视觉地图与分支秘境流程**：
  - 第 1 层：**洛斯里克高墙**（哥特苍灰城堡、铁盆余火、飘灰）。
  - 第 2 层二选一分支：**病村**（腐朽栈道、毒沼微光、孢子） vs **希芙拉河**（地底星河夜空、银石神殿、青蓝灵火）。
  - 第 3 层二选一分支：**冷冽谷的伊鲁席尔**（月光冰蓝大理石、暗铁雕花街灯、飘雪） vs **熔铁城**（熔岩黑铁和风城砦、朱漆饰带、锻炉火星）。
  - 第 4 层汇合：**亚诺尔隆德**（米兰大教堂琥珀橙黄昏、象牙大理石、猩红金纹地毯、鎏金烛台）。
  - 第 4 层 Boss 后**三门同开**：主线终焉 **初始火炉** + 双可选秘境 **灰烬湖**（苍白灰洲、深青古海、古树剪影）与 **无主墓地**（无火漆黑镜像祭祀场、冷月墓灯）；击败任一秘境 Boss 均直通 **初始火炉**。
  - 第 5 层终焉：**初始火炉**（暗环日蚀苍穹、焦灰余烬裂石）；击败最终 Boss 后点燃「初始之火」，进入 **传火 / 灭火** 双结局抉择与完整巡礼路线通关结算界面。
- **视觉全面重绘**：
  - 2.5D 斜俯视建筑立体墙面与柱头、预烘焙房间纹理（砌石/木板/大理石/冰砖/黑铁铆钉/灰洲砂纹/焦灰裂纹）、墙脚环境光遮蔽（AO）、9 种区域定制火盆/灯座与雾门。
  - 全量重绘玩家（多层飘动披风、凹槽钢甲、持有云剑时剑身泛起青白流云光效、举盾现鸢盾与弹反金环）、亡者士兵、骨弓手（拉弓满弦蓄力火焰箭）、重甲亡者、灰烬之王 · 余焰及新月多层刀光。

### 修复
- 修复跨层进入新地图时未清理玩家残余 `hurtFlash` / `flash` / `parryT` / `stDelay` / `blocking` 状态的问题。
- 修复 `S.World.pushWall` 中竖墙风化缺口仅集中在顶部 `34px` 内的问题。
- 优化 `S.Boss.startTransition` 震退判定，尊重玩家翻滚无敌帧与处决状态。

### 测试
- 更新 `_test/smoke.cjs`、`_test/map_audit.cjs`、`_test/diag.html` 与 `_test/shot.html`，新增 9 大地图完整性、全部分支路线、第 4 层三门与双秘境直通初始火炉、以及第 5 层传火/灭火双结局与新周目回归校验。

---

## [v0.1.4] - 2026-12-29

### 变更
- **HUD 面积与可读性增强**（`js/main.js`、`js/entities.js`）：
  - 放大右上角「魂」计数（`20px -> 28px`）、单位/层数文字（`12px -> 16~17px`）以及小地图（单格 `15px -> 24px`，格子面积约 `2.56×`，外框与门标记同步放大）。
  - 放大左上角玩家血条（`300×14 -> 368×20`，面积 `+75%`）、体力条（`252×8 -> 308×12`，面积 `+83%`）、云剑提示（`12px -> 15px`）、底部 Boss 血条（`780×15 -> 820×20`、名称 `15px -> 19px`）与怪物头顶血条。
- **房间缩小约 15% + 角色与怪物放大**（`js/world.js`、`js/entities.js`）：
  - 房间中心间距 `PITCH` 由 `1000` 调整为 `920`（室内有效面积由 `960×960` 缩至 `880×880`，缩小约 **16.0%**）。
  - 玩家（`r: 15 -> 19`，绘制 `1.26×`）、三种普通怪（`hollow 15->19`、`archer 14->18`、`elite 19->24`）及 Boss（`r: 34 -> 42`，绘制 `1.24×`）统一放大体积，并按比例同步近战攻击/处决/拾取判定距离。
- **自检页同步**（`_test/diag.html`）：小地图采样改读 `S.Game.MINIMAP` 配置，避免硬编码像素漂移。

---

## [v0.1.3] - 2026-12-29

### 变更
- **按层数约束房间数量**（`js/world.js`、`js/main.js`）：保持原有 BFS + 邻居数量衰减概率扩张和三间特殊房间（宝箱房/商店/Boss 房）生成规则不变，新增 `S.World.roomRange(n)` 与 `S.World.generate(floor)`：
  - 基础房间（起始房 + 普通房，不含 3 间特殊房）按层数 `n` 计算区间：`min = min(12, 2 + 2n)`、`max = min(16, 4 + 2n)`，并在该区间内随机抽取目标数进行受控扩张。
  - 第 1 层总房间精简为 **7~9 间**（3~5 间战斗房 + 起始 + 3 间特殊房），第 2 层 **9~11 间**，第 3 层 **11~13 间**，第 4 层 **13~15 间**，第 5 层 **15~17 间**，第 6 层起封顶 **15~19 间**。
  - `S.Game.enterFloor()` 改为传入当前 `this.floor` 驱动每层地图规模。

### 测试
- `_test/smoke.cjs` 新增 `【按层数约束房间数量】` 测试组（校验 1/2/3/5/8 层房间总数区间、随层递增、第 1 层精简、全图连通及特殊房规则保持不变）。
- `_test/map_audit.cjs` 扩展为 80 张跨 1~8 层地图的逐房间几何与碰撞审计。

---

## [v0.1.2] - 2026-12-29

### 变更
- **界面精简**：删除页面底部 `#tips` 静态按键提示栏（并放开舞台高度占满视口）；清空主标题界面中除游戏标题（`灰烬余火` / `ASHES REMAIN`）与角落版本号外的提示文字与操作说明列表，并将主标题居中构图。
- **字体风格统一**：移除全项目的 `Microsoft YaHei` / `Noto Sans SC` 现代无衬线字体，在 `js/core.js` 与 `style.css` 统一替换为更贴合暗黑魂系石窟主题的古典衬线字体栈（`Palatino Linotype` / `Baskerville Old Face` / `Garamond` + `Noto Serif SC` / `STZhongsong` / `FangSong`）。

---

## [v0.1.1] - 2026-12-29

### 新增
- **版本号体系**：在 `js/core.js` 定义单一版本源（`S.VERSION`、`S.VERSION_DATE`、`S.VERSION_TAG`、`S.versionLabel()`），并在标题页右下角、局内 HUD 右下角、暂停界面居中以及浏览器标签页同步展示当前版本。
- **文档体系**：新增 `CHANGELOG.md`（更新日志与发版流程）与 `HANDOVER.md`（开发交接文档）。
- **顿帧输入保留**：在 `js/main.js` 新增 `hitstopBuf`（`captureHitstopInput` / `flushHitstopInput`），保留顿帧期间按下的翻滚、互动/处决、格挡/弹反与轻重击输入，顿帧结束后首帧立即执行；暂停/切层/死亡/回标题时自动清空。

### 修复
- **击退方向修正**（`js/entities.js`）：修复玩家受击、格挡、破防时速度沿攻击者方向叠加导致被“拉向敌人”的问题，现统一向远离攻击源方向震退。
- **成功格挡状态保持**（`js/entities.js`）：修复体力足够格挡后仍落入 `hurt` 硬直并覆盖格挡震退速度的问题；成功格挡现保持 `guard` 状态与盾击反馈（削血致死仍正常死亡）。
- **松开 Shift 同帧吞输入**（`js/entities.js`）：修复 `updateGuard` 松开 `Shift` 时提前 `return` 导致同帧（或弹反顿帧后）按键丢失的问题。
- **文档勘误**（`README.md`）：修正宝箱房已刷出云剑（仅商店为空）、下一层门需按 `E`、云剑状态位于 HUD 左上角三处描述，并同步文件结构树。

### 测试
- `_test/smoke.cjs` 新增受击/格挡/破防击退方向、成功格挡保盾、弹反顿帧松开 `Shift` 按 `E` 处决、顿帧按空格翻滚、顿帧按 `Esc` 暂停清缓冲，以及版本号格式与 `CHANGELOG.md` 同步校验。

---

## [v0.1.0] - 2026-12-29

### 新增
- **核心引擎与离线单页架构**：纯 HTML5 Canvas（`1280×720`）+ 原生 JS（`core.js` / `world.js` / `entities.js` / `main.js`），内置 WebAudio 实时合成音效、粒子/刀光系统、摄像机追踪与震屏、离屏动态光照与暖色火把辉光。
- **随机房间地牢**：相同大小正方形房间按邻居衰减概率扩张（`8~16` 间普通房），额外挂载三间单门死胡同特殊房（宝箱房、商店、王座厅 Boss 房），带门前提示牌、起始房地板操作指引、未清房雾门锁闭与右上角探索小地图。
- **魂游战斗系统**：轻击/重击、翻滚无敌帧、体力消耗与自动恢复、举盾格挡/破防、起手 `0.17s` 弹反窗口、削韧硬直与 `E` 键处决。
- **道具**：宝箱房随机刷出「云剑」（面向来袭近战敌人出刀时格挡并随机方向击退敌人）。
- **敌人与 Boss**：亡者士兵、骨弓手、重甲亡者，以及两阶段 Boss「灰烬之王 · 余焰」（三连斩、突进斩、不可格挡跳劈震地、二阶段火焰新星与天火坠落）。
- **肉鸽流程**：无回血机制，击杀 Boss 后王座厅开启下一层之门（保留生命/魂/击杀并重新生成地图），死亡直接结算并一键开启新局。
- **自动化与可视化测试**：Node 无头冒烟测试（`_test/smoke.cjs`）、60 张随机地图几何与碰撞审计（`_test/map_audit.cjs`）、浏览器像素自检（`_test/diag.html`）与场景截图页（`_test/shot.html`）。
