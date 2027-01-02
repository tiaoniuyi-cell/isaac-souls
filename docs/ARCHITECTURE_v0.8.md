# 《灰烬余火 · Ashes Remain》v0.8.0 运行时像素管线与 13 模块架构说明（ARCHITECTURE v0.8）

> **文档定位**：本文档为 `docs/ART_SPEC.md`（美术规格与离线打包规范）的运行时姊妹篇，简要说明 `v0.8.0`（`Pixel Wall Sample`）新增的 13 模块加载顺序、`S.Sprites` 运行时契约、可配置视口与反投影公式、两段式锐利缩放与高清覆盖层分离机制，以及无头/矢量后备不变量。

---

## 1. 13 模块严格单向加载序列

`index.html`、`_test/shot.html`、`_test/diag.html` 与 `_test/smoke.cjs`（`MODULES`）均按以下固定顺序通过经典 `<script>` 挂载到 `window.S`（零 ES Module、零构建工具、零本地 `fetch`）：

```
1.  js/core.js       版本号（0.8.0 / 2027-01-02 / Pixel Wall Sample）、S.RNG、S.Camera（三档视口与反投影）、S.Input（aimAngle）、S.CLASSES（可选 sprite）
2.  js/content.js    S.ConsumableConfig、S.Content（normalizeSprite 支持可选 sprite）、S.Pools、预设条目
3.  js/effects.js    S.Events（19 核心事件 + beforePlayerHurt）、S.Mods、S.Run
4.  js/blessing.js   S.Blessing、S.Difficulty
5.  js/biomes.js     S.Biomes（9 大区域配置）
6.  js/world.js      S.World（纯地形拓扑、碰撞、房间与雾门元数据）
7.  js/assets.js     [自动生成] S.ASSETS（base64 PNG 图集与标签/切片/anim.json 元数据，严禁手改）
8.  js/sprites.js    [v0.8.0 新增] S.Sprites（预加载、四向解析、strikeFrame 动画播放器、离屏闪白/换色缓存、手部挂点解析）
9.  js/renderer.js   S.Renderer（drawPixelFrame、斜 45° 墙体/雾门 Y 排序、drawWorldOverlay、2.5D 矢量后备与立绘）
10. js/entities.js   S.Player、S.ENEMY_STATS（hollow 关联 sprite）、S.Enemy、S.Boss、S.BossDuo、S.Projectile、S.Hazard
11. js/hud.js        S.HUD（1280×720 高清血条/韧性条/消耗品栏/赐福/状态/双结局界面）
12. js/game.js       S.Game（VIEWPORTS、renderMode、F2 切换、S.Sprites.preload 启动门禁、主循环）
13. js/debug.js      S.Debug（反引号 ` 调试面板：renderMode 与 512/576/640 视口快捷按钮及 API）
```

> **三模块地形审计兼容性**：`_test/map_audit.cjs` 保持仅加载 `core.js → biomes.js → world.js`，`js/world.js` 对 `S.Pools` 保留存在性守卫，且不无守卫地依赖 `S.ASSETS` 或 `S.Sprites`。

---

## 2. `S.Sprites` 运行时契约（`js/sprites.js`）

### 2.1 预加载门禁与无头降级
- `S.Sprites.preload(cb)`：
  - **浏览器环境**：遍历 `S.ASSETS.entries` 解码全部 `imageDataUri`，完成后为每份带图资源生成纯白剪影离屏画布 `flashCanvas`（`globalCompositeOperation = 'source-in'` 填充 `#ffffff`，保留原始 alpha，避免运行期逐像素遍历），标记 `ready = true` 并刷新回调队列（幂等）。
  - **Node 无头环境（`typeof Image === 'undefined'`）**：标记 `headless = true` 与 `ready = true`，加载仅元数据（`img = null`）并**同步**执行 `cb()`，零报错。
- **启动门禁**：`S.boot()`（`js/game.js`）、`_test/diag.html` 与 `_test/shot.html` 均在 `S.Sprites.preload(...)` 回调内初始化与开局，防止图片解码竞态导致首帧闪回矢量；`S.Game.init(canvas)` 本身保持可被无头测试同步调用。
- `S.Content` 可选 `sprite` 字段（`js/content.js`）：支持 `null`、非空字符串或 `{ id, ... }` 对象；`S.CLASSES.vagabond` 与 `S.ENEMY_STATS.hollow` 分别关联 `'vagabond'` 与 `'hollow_soldier'`。

### 2.2 核心接口摘要

| 接口 | 职责与行为 |
| --- | --- |
| `isReady()` / `isHeadless()` | 查询资源是否预加载完成 / 是否处于无 `Image` 无头降级态。 |
| `get(id)` | 返回已解析资源包 `{ id, type, img, flashCanvas, eliteCanvas, recolorCache, width, height, frameWidth, frameHeight, frames, tags, slices, anim }`；未就绪或不存在返回 `null`。 |
| `has(id, animKey?)` | 校验资源包及可选动画标签/地砖键（支持完整标签 `attack_light_side` 或动作前缀 `attack_light`）是否存在。 |
| `resolveFacing(angle)` | 弧度归一化至 `[-π, π]`：`\|a\| <= π/4` → `{ dir: 'side', flipX: false }`；`π/4 < a < 3π/4` → `{ dir: 'down', flipX: false }`；`-3π/4 < a < -π/4` → `{ dir: 'up', flipX: false }`；其余 → `{ dir: 'side', flipX: true }`。 |
| `createPlayer(spriteId)` | 创建独立动画状态机 `{ spriteId, action, dir, flipX, elapsed, frameIndex, frameDuration, loop, finished, firedEvents }`。 |
| `resolveFrame(id, anim, dir, elapsedOrPhase)` | 支持自由时间（秒）及玩法阶段对象 `{ phase: 'windup' \| 'active' \| 'recover' \| 'progress', t, dur }`；攻击阶段严格围绕 `tag.strikeFrame` 切分前摇 `[0, sf-1]`、判定 `sf`、后摇 `[sf+1, count-1]`，保证受 `attackSpeed` 缩放后判定帧依然精确对齐。 |
| `updateAnim(animState, dt, opts)` | 推进自由时间或玩法阶段播放；动作/方向切换时自动重置进度，循环回绕时重置 `firedEvents`，经过 `tag.events` 指定帧时触发 `opts.onEvent(name, frameIdx, frameInTag)`。 |
| `recolorSheet(spriteId, paletteMap)` | 按十六进制颜色映射表生成并按排序键缓存换色离屏 Canvas（供精英/变体复用）。 |
| `resolveAnchor(entry, action, dir, frameInTag, flipX)` | 结合 `anim.anchors[action][dir]`（含逐帧 `frames` 覆盖）与 `slices.hand`/`offhand` 计算挂点；`flipX === true` 时自动做 `frameWidth - x` 水平镜像。 |
| `drawProp(ctx, id, wx, wy, frameIdx)` | 按 `1 art px = 2 logical units` 与 `slices.pivot` 在像素网格对齐位置绘制道具/测试物件（如 `crate`）。 |

---

## 3. 摄像机视口、像素取整与双向坐标反投影（`js/core.js` & `js/game.js`）

### 3.1 可配置可视区域（`S.Game.VIEWPORTS`）
固定比例 **`1 美术像素 = 2 逻辑单位`**（即 `viewW = artW * 2`、`viewH = artH * 2`）：
- `'512x288'`（**浏览器默认**）：`512 × 288` 美术像素 = `1024 × 576` 逻辑单位（相对 `1280×720` 为 `1.25×`）。
- `'576x324'`：`576 × 324` 美术像素 = `1152 × 648` 逻辑单位（`1.111×`）。
- `'640x360'`（**无头降级默认**）：`640 × 360` 美术像素 = `1280 × 720` 逻辑单位（`1.0×`）。

### 3.2 跟随钳制与双向反投影公式
- `S.Camera.setViewport(vw, vh)` 更新 `viewW` / `viewH`；`snap` 与 `follow` 均以 `this.viewW` / `this.viewH` 代替 `S.W` / `S.H` 做地图边界钳制，`S.Game` 的前瞻偏移 `lead` 按 `78 * (S.Camera.viewW / S.W)` 同比例缩放。
- **像素对齐锚点**：像素帧渲染前将摄像机取整到美术像素网格：
  ```js
  var camArtX = Math.round(S.Camera.ox / 2);
  var camArtY = Math.round(S.Camera.oy / 2);
  S.Camera.renderOx = camArtX * 2;
  S.Camera.renderOy = camArtY * 2;
  ```
- **屏幕 ↔ 世界双向映射**（屏幕坐标系恒为逻辑 `1280×720`）：
  - `screenToWorld(sx, sy)`：`{ x: ox + (sx / S.W) * viewW, y: oy + (sy / S.H) * viewH }`（`S.Input.aimAngle` 由此计算鼠标瞄准角度）。
  - `worldToScreen(wx, wy)`：优先使用本帧已对齐的 `renderOx` / `renderOy`，返回 `{ x: ((wx - ox) / viewW) * S.W, y: ((wy - oy) / viewH) * S.H }`（供 `drawWorldOverlay`、`ambient` 与 `_test/diag.html` 使用，确保高清文字/血条与像素世界零漂移）。

---

## 4. 两段式锐利缩放与高清覆盖层分离（`js/renderer.js` & `js/game.js`）

`S.Game.draw()` 根据 `renderMode` 分流：

1. **低清像素世界通道（`S.Renderer.drawPixelFrame(ctx, game, vp)`）**：
   - 在 `pixelCanvas`（`artW × artH`，`imageSmoothingEnabled = false`）内先按 `artW × artH` 绘制墙外远景 `drawExteriorBackdrop`，再设置 `setTransform(0.5, 0, 0, 0.5, -camArtX, -camArtY)` 绘制：
     - `getRoomCanvas(r, biome, true)`（`roomCache` 缓存键区分 `'px:'` 与 `'vec:'` 前缀，`0.5×` 缩放烘焙）；`lothric` 铺设 `20×20` 像素地砖变体与门槛，起始房仅烘焙石板底板 `bakeStartGuidePlate`（不烘焙文字）；
     - 传入 `{ pixel: true, overlaySplit: true }` 执行 `drawScene`：洛斯里克斜 45° 水平墙/拐角柱/垂直墙逐格切片、5×1 / 1×5 雾门、`drawPlayerPixel`（身体四向镜像 + 独立未镜像手部挂点旋转直剑与鸢盾）、`drawEnemyPixel`（`hollow` 士兵，前摇/判定期间保护不被受击动画覆盖）、矢量后备实体及粒子刀光，按 `sortY` 统一排序；
     - 在 `artW × artH` 分辨率上执行离屏 `drawLighting`、区域天气 `drawWeather` 与暗角 `vignette`。
2. **两段式锐利缩放（Sharp Scaling）**：
   - 取覆盖主画布物理像素 `(destW, destH)` 的最小整数倍 `N = Math.max(1, Math.ceil(Math.max(destW / artW, destH / artH)))`；
   - `sharpCtx` 关闭平滑，将 `pixelCanvas` 最近邻放大到 `sharpCanvas`（`artW * N × artH * N`）；
   - 主画布 `ctx` 复位为单位矩阵、开启 `imageSmoothingQuality = 'high'`，将 `sharpCanvas` 平滑缩小绘制到 `(0, 0, destW, destH)`。
3. **高清投影覆盖层与 UI（`S.Renderer.drawWorldOverlay(ctx, game)` + `S.HUD`）**：
   - 恢复 `ctx.setTransform(renderScaleX, 0, 0, renderScaleY, 0, 0)` 后，使用 `S.Camera.worldToScreen` 在 `1280×720` + DPR 高清坐标下绘制起始房地板指引文字、特殊房门牌、传送门/初火/赐福铭牌、敌人与 Boss 头顶血条/韧性条、`+`/`-` 电荷标记及飘字；
   - 随后绘制受击/低血红屏、`S.HUD.drawHUD`、`S.HUD.drawOverlays`（含出身半身立绘与面板）和 `S.Debug.draw`。
4. **矢量模式（`renderMode === 'vector'`）**：
   - 按 `S.W / viewW` 缩放世界上下文后直接调用原有完整矢量渲染路径（`overlaySplit: false`），在 `640×360` 下与 `v0.7.0` 全等。

---

## 5. 回退与兼容不变量（Fallback Invariants）

> **项目铁律**：**今后新增任何可见实体，必须同时提供精灵图和矢量后备，或明确标注暂用矢量**。

以下任一情形均保证自动平滑回退至现有矢量绘制且零报错：
1. Node 无头环境（`typeof Image === 'undefined'`）：强制 `renderMode = 'vector'`、`viewportId = '640x360'`（`1280×720`），并拒绝 `setRenderMode('pixel')`。
2. 运行时通过 `F2` 或 `S.Debug.renderMode('vector')` 切换至矢量模式（不修改任何玩法/实体/摄像机状态）。
3. `S.Sprites.isReady()` 为 `false` 或目标资源 `S.Sprites.get(id)` / 动画标签缺失。
4. 尚未像素化的范围：除 `lothric` 外的其余 8 个生物群落、其余 3 个出身（`hero` / `warrior` / `bandit`）、其余敌人与 Boss（`archer` / `elite` / `boss` / `duo`），以及玩家未绘制状态/武器（`use_item`、`riposte`、`charge`、`stunT > 0`、`attackType === 'knife'`、装备 `'ender_sword'`）。
