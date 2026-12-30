# 《灰烬余火 · Ashes Remain》开发交接文档

> **当前版本**：`v0.3.3`（`2026-12-30` · `Ashen Origins`）  
> **更新日期**：2026-12-30  
> **项目定位**：类以撒（房间制随机地牢 / 分支路线）× 类魂（体力管理 / 弹反 / 削韧 / 处决 / 传火与灭火终局）的 2D 斜俯视动作肉鸽  
> **技术栈**：纯离线 HTML5 Canvas 2D（逻辑 `1280×720` + DPR 自适应物理画布）+ 原生 JS 7 模块架构（全局命名空间 `window.S`，零构建工具、100% 兼容双击 `file://` 打开 `index.html`）  
> **版本日志**：完整逐版本记录与发版 4 步流程（含每版本必发 GitHub Release 规范）见 `CHANGELOG.md`（单一版本源在 `js/core.js` 顶部）  
> **远端仓库**：GitHub `tiaoniuyi-cell/isaac-souls`（`main` 分支，远端含 `v0.2.0.rar` 历史归档包，同步时须保留；每次版本推送后须同步创建对应 `vX.Y.Z` Release）；本地目录未初始化 `.git`（无本地 `git.exe`）。

---

## 1. v0.3.0~v0.3.2 数值体系、出身立绘、韧性条与高清渲染总览

### 1.1 魂系数值模型与 5 大核心点数（`js/core.js` & `js/entities.js`）
- **版本源**：`S.VERSION = '0.3.3'`、`S.VERSION_DATE = '2026-12-30'`、`S.VERSION_TAG = 'Ashen Origins'`。
- **5 大核心点数（`S.ATTRIBUTES`）**：`vigor`（生命 VIG）、`endurance`（耐力 END）、`strength`（力量 STR）、`dexterity`（灵巧 DEX）、`arcane`（感应 ARC）。全 10 点精准还原 `v0.2.0` 基准值，每项点数均驱动 3 项及以上衍生属性（如耐力同时提升生命上限、精力上限、精力回复、伤害减免、移速与强韧度）。
- **衍生数值计算（`S.Stats.computePlayerStats`）**：输出 `maxHp`、`maxStamina`、`staminaRegen`、`moveSpeed`、`attackSpeed`、`attackPower`、`attackDistance`、`attackRange`、`sectorArea`、`damageReduction`、`poise`、`riposteMul`、`statusBuildup`、`statusProcChance`、`statusHookActive: false`。
- **感应异常钩子（Hook-only）**：`player.getStatusProcHook()` 暴露当前积蓄值与触发率并在 `playerHitArc` 中透传给敌人 `takeDamage`（记录 `lastStatusHook`），**当前版本尚未激活中毒/出血等实际异常效果**。
- **敌人统一数值配置（`S.ENEMY_STATS`）**：`hollow`、`archer`、`elite`、`boss` 统一具备移动、精力、攻速、攻击距离/扇区面积、攻击力、减伤、强韧与异常抗性字段并接入实时 AI 与多招式缩放。

### 1.2 4 大出身职业、局内立绘与差异化角色外观（`S.CLASSES`、`js/renderer.js`、`js/hud.js`）
参考《艾尔登法环》Wiki 选取 4 个经典出身，仅在初始 5 维点数与视觉外观上区分（**无初始装备数值差异**，全职业 `cloudSword` 均以 `false` 开局；**商店加点机未在本版本实现**）：
- `vagabond`（流浪骑士 · 均衡重装）：`15 / 11 / 14 / 13 / 7`
- `hero`（勇者 · 狂战巨力）：`14 / 12 / 16 / 9 / 11`
- `warrior`（剑士 · 疾风灵巧）：`11 / 11 / 10 / 16 / 9`
- `bandit`（盗贼 · 诡谲感应）：`10 / 10 / 9 / 13 / 14`
- **选角/状态面板/局内 HUD 立绘**：`S.Renderer.drawClassPortrait(ctx, classId, x, y, w, h, selected, time)` 同时用于出身选择卡、角色状态面板与局内左上角 `S.HUD.HUD_PORTRAIT_RECT`（含职业名铭牌、受击/低血红框警示，点击立绘同样开关角色状态面板）。
- **局内角色模型差异化（`S.Renderer.drawPlayer`）**：根据 `player.classId` 绘制对应披风/毛领/围巾、盔帽（沙拉盔/双角铁盔/游牧尖兜帽/暗影兜帽）、武器轮廓（直剑/战斧/弯刀/曲匕）与盾牌造型；拾取云剑后所有职业武器均呈现青白流云光效。

### 1.3 敌人与 Boss 局内韧性条显示（`js/renderer.js`、`js/hud.js`、`js/entities.js`）
- **统一韧性条绘制（`S.Renderer.drawPoiseBar` / `S.poiseBar`）**：琥珀金渐变条（区分红血条与绿精力条），支持三种状态：常规剩余韧性（含 Boss 宽条分段刻度）、脱离受击开始回韧时的末端微光、破韧 `stagger` 时的脉冲金白处决窗口倒计时。
- **普通敌人与 Boss 展示位置**：当前战斗房间或交战/受击/削韧/硬直敌人头顶在血条正下方叠加韧性条（重甲亡者略宽）；Boss 在底部大血条正下方展示宽幅雕花韧性条（附 `韧性`/`破韧` 标签与 `当前/上限` 或 `可处决` 文本），头顶亦同步展示小型韧性条。
- **韧性状态收敛**：`S.Enemy` 与 `S.Boss` 受削韧时 `poise` 钳位 `>= 0`，`stagger` 期间暂停被动回韧（硬直结束回满），弹反或破韧刷新 `barT` 确保满血弹反亦可即时看见韧性条。

### 1.4 出身选择、死亡重开流转与局内状态面板（`js/hud.js` & `js/game.js`）
- **状态流转**：
  - `title` → 任意非静音/修饰键或鼠标点击 → `class_select`（`openClassSelect()`，含 `0.15s` 防误触确认保护；`A/D`/`1-4`/鼠标选卡，`Enter`/`Space`/`E`/确认按钮/双击已选卡开局 `startRun(null, classId)`，`Esc`/返回按钮回标题）→ `play`。
  - `dead` → 死亡 `deadT > 1.2s` 后按任意非静音键或点击（提示 `'按任意键或点击，重新选择出身'`）→ 调用 `openClassSelect()` 返回 `class_select`（保留上一局 `selectedClassId` 为默认高亮卡片，并清理残余 `hurtFlash`、`hitstop`、`hitstopBuf`、`S.fx`、`banner`/`msgs`/`floaters`、`statusOpen` 与雾门锁闭状态）。`victory` 通关结算后仍按任意键直接开启新周目。
- **局内状态面板（`game.statusOpen`）**：在 `play` 状态下按 `C` / `Tab` 或点击左上角立绘框 / `[C] 属性` 按钮开关（按 `C` / `Tab` / `Esc` / 关闭按钮 / 面板外点击关闭），开启时冻结主循环计时、玩家动作、AI 与特效；切层、死亡、回标题与终局抉择时自动复位为关闭。

### 1.5 原生高分清晰度与 HiDPI 离屏缓存（`js/game.js` & `js/renderer.js`）
- **动态 DPR 后备缓冲区（`S.Game.syncCanvasSize()`）**：在 `init()`、`window.resize` 与每帧 `draw()` 顶部读取 `canvas.getBoundingClientRect()` 与 `clamp(window.devicePixelRatio, 1, 3)`，仅在目标物理尺寸变化时更新 `canvas.width` / `canvas.height` 并同步 `renderScaleX` / `renderScaleY`；`draw()` 使用 `ctx.setTransform(renderScaleX, 0, 0, renderScaleY, 0, 0)` 与 `imageSmoothingQuality = 'high'` 将逻辑 `1280×720` 渲染至原生物理像素，所有布局、摄像机与鼠标逻辑坐标命中判定保持不变。
- **HiDPI 房间地板预烘焙（`S.Renderer.setRenderScale()` / `cacheScale`）**：`syncCanvasSize()` 同步将 `Math.max(renderScaleX, renderScaleY)` 传入 `S.Renderer.setRenderScale(scale)`（区间 `[1, 2.5]`）；当缩放比例变化超过 `0.01` 时更新 `cacheScale` 并清空 `roomCache`，`getRoomCanvas()` 按 `room.w * cacheScale × room.h * cacheScale` 离屏高清烘焙地面材质与起始房操作指引，再由 `drawWorld()` 以逻辑尺寸 `(r.w, r.h)` 绘制到主画布。

---

## 2. v0.2.0~v0.3.0 模块架构总览

### 2.1 JS 全量模块化重构（7 模块严格解耦）
彻底拆分原单体 `js/main.js` 并清除混合在 `world.js` / `entities.js` 中的绘制代码，形成单向依赖链（`index.html` 按以下顺序加载）：

1. **`js/core.js`**：版本源（`S.VERSION='0.3.3'`、`S.ATTRIBUTES`、`S.CLASSES`、`S.Stats`）、古典暗黑衬线字体栈、数学与颜色工具、可复现 PRNG（`mulberry32`）、WebAudio 合成音效（含传送门与传火/灭火结局和弦）、增强型粒子与新月刀光（`S.fx`）、摄像机（`S.Camera`）、键鼠输入（`S.Input`）及通用暗黑雕花边框（`S.drawFiligreeFrame`）。
2. **`js/biomes.js`**：`S.Biomes` 注册全部 9 大魂系 / 艾尔登法环地图（配色、地板材质、2.5D 墙体雕饰、墙外远景风格、火盆/街灯/烛台风格、环境暗度、区域辉光色、天气粒子、房间命名、传送门排布与分支图谱）。
3. **`js/world.js`**：纯数据与几何模块 `S.World`（`PITCH=920`、`WALL=40`、`DOOR=200`、按层数约束房间数 `roomRange(floor)`、类以撒 BFS + `adj <= 1` 严格无环树扩张与多轮兜底、三间严格实时单邻居 `adj === 1` 死胡同特殊房 + `entryDir` 入口朝向、整层重试与直线树链兜底、严丝合缝墙体与拐角柱、碰撞与 `eject()` 脱困）。全图满足任意正交相邻房间必有双向门连通（零无门相邻实墙）。
4. **`js/renderer.js`**：2.5D 斜俯视渲染引擎 `S.Renderer`：
   - **HiDPI 单房间离屏预烘焙缓存**（`getRoomCanvas` / `setRenderScale` / `cacheScale`，按 `genId` 与渲染倍率自动失效清理）：以 `cacheScale`（最高 `2.5×`）高清绘制砖石/木板/大理石/冰砖/黑铁铆钉/灰洲砂纹/焦灰裂石、装饰污迹水洼、特殊房地毯与仪式法阵、起始房石板操作指引（含 `C / Tab 属性面板`）与 2.5D 墙脚环境光遮蔽（AO）。
   - **9 种墙外深渊远景**（洛斯里克高塔、病村毒沼、希芙拉河群星、伊鲁席尔尖顶、熔铁城熔岩河、亚诺尔隆德日落大教堂、灰烬湖青绿古海与古树、无主墓地漆黑墓雾、初始火炉暗环日蚀）。
   - **四分之一分辨率离屏动态光照与局部直绘辉光**（`lightCanvas` `320×180` 柔和暗罩 + 局部点光源直绘辉光与预烘焙火把光晕，无全屏离屏加法回读开销，软件渲染单帧耗时稳定 `< 6ms`）。
   - **全量实体与场景重绘 + 出身半身立绘**：玩家（飘动双层披风、凹槽钢甲、云剑青白剑身特效、举盾鸢盾）、亡者士兵、骨弓手（拉弓满弦蓄力火焰箭且前摇瞄准线跟随 `e.range`）、重甲亡者、灰烬之王 · 余焰、雾门、多分支雕石传送门、初始之火螺旋剑祭坛，以及 `drawClassPortrait` 4 职业立绘。
5. **`js/entities.js`**：`S.ATTACKS`、`S.Player(x, y, classId)`、`S.ENEMY_STATS`、`S.Enemy`、`S.Boss`、`S.Projectile`、`S.Hazard`，全量接入 5 维点数衍生数值、精力消耗、攻速缩放与感应钩子遥测；绘制委托给 `S.Renderer`。
6. **`js/hud.js`**：`S.HUD`，保持 `v0.1.4` 放大后的血条/体力条/小地图尺寸（`MINIMAP.cell=24`），新增 `drawClassSelect` 出身选择界面、`drawStatusPanel` 局内状态面板与 `[C] 属性` 按钮，保留延迟掉血残影、双语横幅、极简标题页、暂停/死亡/结局抉择（`ending_choice`）与通关结算界面（`victory`）。
7. **`js/game.js`**：`S.Game` 主循环、7 态状态机（`title`/`class_select`/`play`/`paused`/`dead`/`ending_choice`/`victory`，含 `dead` → `openClassSelect()` 返回出身选择及残余状态清理）、`syncCanvasSize()` DPR 画布同步、`statusOpen` 冻结面板控制、分支传送门与秘境流转（`portals` / `descend` / `route`）、顿帧输入保留（`hitstopBuf`）与启动入口。

### 2.2 九大经典地图与分支巡礼拓扑
- **第 1 层**：`lothric`（洛斯里克高墙） → Boss 后开 2 门：`blighttown`（病村） / `siofra`（希芙拉河）
- **第 2 层**：`blighttown` / `siofra` → Boss 后开 2 门：`irithyll`（冷冽谷的伊鲁席尔） / `iron_keep`（熔铁城）
- **第 3 层**：`irithyll` / `iron_keep` → Boss 后开 1 门：`anor_londo`（亚诺尔隆德）
- **第 4 层**：`anor_londo`（亚诺尔隆德） → Boss 后**三门同开**：
  - 左：`ash_lake`（秘境 · 灰烬湖） → Boss 后直通 `kiln`
  - 中：`kiln`（终焉 · 初始火炉）
  - 右：`untended_graves`（秘境 · 无主墓地） → Boss 后直通 `kiln`
- **第 5 层**：`kiln`（初始火炉） → 击败最终 Boss 燃起「初始之火」，按 `E` 抉择 **传火（`link`）** 或 **灭火（`extinguish`）** 并进入通关结算，按任意键开启新周目。

### 2.3 顺带修复的既有技术债
- 跨层 `enterFloor(false)` 现已清理玩家的 `hurtFlash`、`flash`、`parryT`、`stDelay`、`blocking`。
- `S.World.pushWall` 修复竖墙风化缺口只落在顶部 `34px` 的问题。
- `S.World.assignSpecial` 增加非起始房父节点偏好，降低特殊房紧贴起点的概率。
- `S.Boss.startTransition` 尊重玩家翻滚无敌帧（`invuln > 0`）与 `riposte` 状态。
- 持有云剑时玩家持剑外观与挥刀刀光现已呈现青白流云光效。

---

## 3. 开发与协作约定速查

- **离线零构建底线**：严禁引入 ES Module `import/export` 或需要 HTTP 服务器的外部资源加载，保持 `index.html` 经典 `<script>` 顺序加载与双击 `file://` 可玩。
- **渲染与逻辑分离**：新增敌人或道具时，逻辑状态写在 `entities.js` / `game.js`，绘制方法统一写在 `renderer.js`，避免再次出现绘制逻辑耦合回数据层。
- **操作按键速查**：`WASD` 移动、`鼠标` 瞄准、`左/右键` 轻重击、`空格` 翻滚、`Shift` 格挡/弹反、`E` 互动/处决、`C` / `Tab` 开关角色状态面板、`Esc` 暂停、`M` 静音。
- **新增地图扩展方式**：只需在 `js/biomes.js` 的 `S.Biomes.MAP` 中添加一条完整配置并接入 `next` 指针，`world.js` / `renderer.js` / `hud.js` / `game.js` 均自动驱动。
- **无头测试开关**：`js/game.js` 末尾检查 `window.__SOULS_TEST__`，为真时不自动 `boot()`；`S.Game.startRun(startBiomeId, classId)` 保持向后兼容直接可调用。

---

## 4. 测试与验证清单

```powershell
node _test/smoke.cjs
node _test/map_audit.cjs
```

- `_test/smoke.cjs`：覆盖版本号（`0.3.3`）、7 模块结构、9 大地图配置与全部主线/双秘境/双结局流程、战斗循环、击退/格挡/弹反/处决/顿帧缓冲、云剑、雾门锁闭、Boss 二阶段、跨层房间约束、正交相邻房间零无门实墙/特殊房单邻居校验与死亡返回出身选择重开。
- `_test/map_audit.cjs`：覆盖全部 9 大区域与 1~8 层共 90 张随机地图、550 万+ 边界采样点的零漏缝/零重叠/门洞碰撞一致性审计，以及全图相邻房间零无门实墙与特殊房单邻居（`adj === 1`）不变量校验。
- `_test/diag.html`：真浏览器（Edge/Chrome）打开自动执行 Canvas DPR 物理像素尺寸校验与换算后的像素级读写、9 大地图亮度可读性、亚诺尔隆德三门、初始火炉结局、死亡返回 `class_select` 重开与 `< 16ms` 单帧耗时自检。
- `_test/shot.html?biome=<id>&scene=<scene>`：快速切区域/切场景视觉核对页。

---

## 5. 已知待办与后续 Roadmap

1. **升级加点机与异常状态效果实装（P0）**：当前已具备 5 项核心点数衍生缩放与「感应」异常积蓄/触发率钩子，尚未实装商店消耗「余魂」购买属性点数的升级机，也尚未激活流血/剧毒/冻伤等具体异常状态效果。
2. **通用道具 / 遗物系统与出身装备差异（P1）**：将当前单一 `game.cloudSword` 重构为多道具列表 + 事件钩子，并在后续考虑为不同出身配置差异化初始武器/护符。
3. **跨层难度与分区域敌人变体（P1）**：当前各层统一使用重绘后的三种普通怪与灰烬之王外观与数值；后续可按 `floor` 缩放血量/攻击或为特定区域增加主题敌人与专属 Boss。
4. **可选环境机关/地形机制（P2）**：当前所有区域差异聚焦纯视觉与氛围（无毒沼减速/熔岩烫伤等地形减益），后续如需加入可挂在 `biomes.js` 规则钩子上。
5. **通用动作预输入缓冲（P2）**：目前仅保留顿帧期间输入，尚未扩展到攻击/翻滚后摇末尾 `0.12s` 预输入。
