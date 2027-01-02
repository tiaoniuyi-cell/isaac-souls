# 《灰烬余火 · Ashes Remain》像素美术规格与资产管线规范（ART_SPEC）

> **适用版本**：`v0.8.0+`（`Pixel Wall Sample`）  
> **核心原则**：1 美术像素 = 2 逻辑单位；玩法数值与碰撞几何零变更；全部像素画通过 Aseprite MCP 绘制与导出；高清 UI（`1280×720` + DPR）与像素游戏世界严格分层。

---

## 1. 坐标尺度、地牢几何与三档可视区域

### 1.1 固定像素比例与地牢对齐
- **固定换算比例**：**`1` 美术像素（art px） = `2` 逻辑单位（logical units）**，在所有视口预设下保持恒定，确保角色、墙砖与特效的相对比例一致。
- **标准地砖尺寸**：**`20 × 20` 美术像素**（即 `40 × 40` 逻辑单位，恰好等于 `S.World.WALL`）。
- **既有地牢几何对齐校验**（`js/world.js` 只读不改）：
  - 房间中心间距 `S.World.PITCH = 920` 逻辑单位 = `460` 美术像素 = `23` 格。
  - 墙体厚度 `S.World.WALL = 40` 逻辑单位 = `20` 美术像素 = `1` 格。
  - 门洞宽度 `S.World.DOOR = 200` 逻辑单位 = `100` 美术像素 = `5` 格。
  - 房间室内面积：`880 × 880` 逻辑单位 = `440 × 440` 美术像素 = `22 × 22` 格。
  - 房间内部起点 `room.x0 = gx * 920 + 20`（`10` 美术像素偏移）；所有墙体、拐角柱、门洞坐标均为 `20` 逻辑单位（`10` 美术像素）的整数倍，可被 `2` 整除，无半像素错位。

### 1.2 三档可配置「可视区域」预设（`S.Game.VIEWPORTS`）

| 预设 ID | 美术像素分辨率（`artW × artH`） | 逻辑世界尺寸（`viewW × viewH`） | 相对 `1280×720` 倍率 | 适用场景 |
| --- | --- | --- | --- | --- |
| `'512x288'`（**默认**） | `512 × 288` | `1024 × 576` | `1.25×` | 浏览器默认像素/矢量视野 |
| `'576x324'` | `576 × 324` | `1152 × 648` | `1.111×` | 中档视野 |
| `'640x360'` | `640 × 360` | `1280 × 720` | `1.0×` | 全视野 / Node 无头降级默认 |

---

## 2. 斜 45° 俯视墙体、柱头与雾门渲染几何

碰撞体积继续沿用 `js/world.js` 原样矩形（墙段 `{ x, y, w, h }`、拐角柱 `{ x, y, w: 40, h: 40 }`、门洞 `doorRect` `200×40`/`40×200`、雾门 `S.World.gates`）。渲染层必须满足三条几何不变量：
1. **零侵入**：任何墙顶（`wallTop`）或墙面（`wallFace`）不得侵入 `doorRect`（`[360..560]`）。
2. **零重叠**：墙段与 `S.World.posts` 拐角柱绘制边界严丝合缝，不产生 Z-fighting 或重复叠加。
3. **外墙覆盖**：必须完整覆盖外墙采样点（`extRoom.y0 - 20`、`extRoom.y1 + 20`、`extRoom.x0 - 20`、`extRoom.x1 + 20`）。

### 2.1 水平墙（`w >= h, h = 40`）与 8.5 格门垛裁剪
- **墙高**：`Z = 40` 逻辑单位 = `20` 美术像素 = `1` 格。
- **墙面（`wallFace`）**：绘制在 `[w.x, w.y, w.w, 40]`，底沿 `w.y + 40` 紧贴南侧地面 `room.y0`，覆盖墙体碰撞中线。
- **墙顶（`wallTop`）**：绘制在 `[w.x, w.y - 40, w.w, 40]`，位于墙面正上方，向北侧房间地面探出 `1` 格形成 2.5D 遮挡。
- **Y 排序基准**：`sortY = w.y + 40`（南侧实体 `y >= w.y + 59 > sortY` 绘于墙前；北侧实体 `y <= w.y - 19 < sortY` 脚部被墙顶遮挡）。
- **门洞两侧 `340` 逻辑单位（`8.5` 格）水平墙段裁剪规则**：
  - **左门垛段（`[20..360]`）**：从左向右铺 `8` 块完整 `40×40`（源 `20×20` px）砖覆盖 `[20..340]`，末尾 `1` 块裁剪为 `20×40` 逻辑尺寸（源像素取左半 `sx=0, sw=10`）覆盖 `[340..360]`。
  - **右门垛段（`[560..900]`）**：起始 `1` 块裁剪为 `20×40`（源像素取右半 `sx=10, sw=10`）覆盖 `[560..580]`，随后铺 `8` 块完整 `40×40` 砖覆盖 `[580..900]`。

### 2.2 拐角柱（`p = { x, y, w: 40, h: 40 }`，`p.x = gx*920 - 20, p.y = gy*920 - 20`）
- **上冠格 `[p.x, p.y - 40, 40, 40]`**：恒定绘制 `wallTop` / `pillar_cap`，与左右水平墙 `wallTop` 等高平齐。
- **基座格 `[p.x, p.y, 40, 40]`**：
  - 若正下方存在垂直墙（即 `grid[gx - 1, gy]` 或 `grid[gx, gy]` 存在），绘制 `wallTop`，无缝衔接垂直侧墙顶面；
  - 否则绘制 `wallFace`（或 `wall_corner`），与水平墙 `wallFace` 平齐。
- **Y 排序基准**：`sortY = p.y + 40`。

### 2.3 垂直墙（`w.w = 40, w.h > 40`）逐格切片
- 垂直墙整体**不上移 `-40`**，绘制区域严格限制在 `[w.x, w.y, 40, Math.min(w.y + w.h, southBound) - w.y]`：
  - **底端接拐角柱**（非门洞，例如闭墙 `[20..900]` 或下门垛 `[560..900]`）：底端在 `southPostTopY = w.y + w.h - 40`（即 `860`）处截断，由南侧拐角柱 `[860..900]` 衔接（零重叠）。其中闭墙 `[20..860]` 共 `840` 单位（`21` 格）全绘 `wallTop`；下门垛 `[560..860]` 共 `300` 单位（`7.5` 格），首格 `[560..580]` 半砖裁剪 `sy=10, sh=10`，其余全绘 `wallTop`。
  - **底端接东西门洞上沿**（即上门垛 `[20..360]`，`w.y + w.h === cy - 100 = 360`）：`[20..320]`（`300` 单位 = `7.5` 格，末格 `[300..320]` 半砖裁剪 `sy=0, sh=10`）绘制 `wallTop`，末端 `[320..360]`（`40×40`）绘制南向门垛 `wallFace`。
- **逐格 Y 排序**：垂直墙按每格高度（`<= 40` 逻辑单位）切片推入 Y 排序队列，切片 `[ty, ty + th]` 的 `sortY = ty + th`，使穿过门洞或贴近东西墙的角色获得精确的逐格前后遮挡，且 `0px` 侵入 `[360..560]` 门洞。

### 2.4 雾门平铺（`S.World.gates`）
- **水平雾门（`200 × 40`）**：按 `5 × 1` 格（每格 `40×40` 逻辑 = `20×20` 美术像素）水平平铺 4 帧循环雾门精灵，`sortY = g.y + 40`。
- **垂直雾门（`40 × 200`）**：按 `1 × 5` 格纵向切分为 5 块 `40×40`（可旋转或平铺垂直雾门纹理），每块 `ty` 独立以 `sortY = ty + 40` 参与 Y 排序。

---

## 3. 锐利缩放（Sharp Scaling）、镜头取整与高清层分离

### 3.1 镜头与实体像素取整
- 为消除镜头亚像素移动造成的闪烁与砖缝蠕动，每帧渲染前将逻辑摄像机偏移取整到美术像素网格：
  ```js
  var camArtX = Math.round(S.Camera.ox / 2);
  var camArtY = Math.round(S.Camera.oy / 2);
  S.Camera.renderOx = camArtX * 2;
  S.Camera.renderOy = camArtY * 2;
  ```
- 低分辨率世界离屏画布 `pixelCanvas`（尺寸 `artW × artH`）关闭平滑：`pixelCtx.imageSmoothingEnabled = false`，设置变换矩阵：
  ```js
  pixelCtx.setTransform(0.5, 0, 0, 0.5, -camArtX, -camArtY);
  ```
- 实体及挂点坐标在像素通道内对齐到 `2` 逻辑单位网格：`Math.round(x / 2) * 2`、`Math.round(y / 2) * 2`。

### 3.2 两段式锐利缩放（Sharp Scaling）
1. 设主画布物理像素尺寸为 `destW = canvas.width`、`destH = canvas.height`（由 `clamp(dpr, 1, 3)` 计算）。
2. 计算覆盖目标尺寸的最小整数放大倍数：
   `N = Math.max(1, Math.ceil(Math.max(destW / artW, destH / artH)))`。
3. 在中间画布 `sharpCanvas`（尺寸 `(artW * N) × (artH * N)`）中关闭平滑，最近邻整数倍放大 `pixelCanvas`：
   ```js
   sharpCtx.imageSmoothingEnabled = false;
   sharpCtx.drawImage(pixelCanvas, 0, 0, artW, artH, 0, 0, artW * N, artH * N);
   ```
4. 主画布 `ctx` 复位为单位矩阵 `setTransform(1, 0, 0, 1, 0, 0)`，开启 `imageSmoothingEnabled = true` 与 `imageSmoothingQuality = 'high'`，将 `sharpCanvas` 平滑缩小绘制到 `(0, 0, destW, destH)`。既保留硬朗的像素边缘，又消除非整数倍显示时的像素大小不均。

### 3.3 高清覆盖层（`drawWorldOverlay`）与 UI 分离
- 像素世界通道内**禁止烘焙或绘制任何文字/矢量血条**（包括起始房地板指引文字、门牌、铭牌、血条、韧性条、电荷 `+`/`-` 标记、飘字）。
- 主画布锐利缩放完成后，恢复逻辑坐标变换 `setTransform(renderScaleX, 0, 0, renderScaleY, 0, 0)`（基于 `1280×720`），通过 `S.Camera.worldToScreen(wx, wy)` 将世界坐标反投影到高清屏幕空间绘制上述文字、血条、HUD 与面板，确保中文与 UI 始终保持 DPR 级锐利清晰。

---

## 4. 色板、光照与像素风格铁律

### 4.1 色板体系（`art/palette/`）
- **`art/palette/master.json`**：全局总色板，共 **44 色**（严格在 `32 ~ 48` 色区间内），采用低饱和暗黑哥特基调，包含：
  - 统一描边与深影/雾门基础（`#0d0c12` 深影、`#141218` 暗石黑紫统一描边、`#1d212b` 石缝、`#bfc9dc` 苍白雾气）；
  - 10 组材质色阶（每组 3~5 阶色相偏移色阶）：洛斯里克冷灰石材、风化暖灰古石、黑铁钢甲、陈旧镀金、皮革、暗红织物、风化木板、亡者枯肤/白骨、火把余烬、石苔点缀。
  - **严禁使用高饱和纯荧光刺眼色**（如 `#ff00ff`、`#00ff00`、`#ffffff`）。
- **`art/palette/lothric.json`**：洛斯里克高墙子色板（**39 色**），必须为 `master.json` 的**严格子集**，与 `js/biomes.js` 中 `lothric` 配色体系一致。

### 4.2 光照与绘制铁律
1. **固定左上主光源**：亮面与高光集中在左上边缘，暗面在右下及头盔下沿、披风折皱与手臂遮挡下方。
2. **禁止枕头阴影（Pillow Shading）**：禁止围绕轮廓均匀一圈暗边、中间泛亮的对称立体假象。
3. **统一深色轮廓**：使用 `#141218`（或材质最暗阶）做外轮廓，**严禁出现亮于填充色的外描边**。
4. **`< 32px` 精灵铁律**：
   - **严禁抖动（Dithering）**与**抗锯齿（Anti-Aliasing）**；
   - **透明通道必须严格二值化**（`alpha === 0 || alpha === 255`），不得出现半透明锯齿边缘；
   - `tileset`（如 `lothric_tiles` 中的影子 `shadow` 与雾门 `fog_gate`）允许半透明（`0 < alpha < 255`），但非透明像素（`alpha > 0`）的 RGB 值仍必须落在所属色板内。
5. **孤立像素与杂色检查**：每完成一层绘制即在 Aseprite MCP 执行 `view_sprite`、`get_color_stats`、`lint_sprite`，清理孤立像素（`lone_pixels`）、游离像素（`detached`）与非预期杂色（`orphan_pixels`）。

---

## 5. 角色、武器、切片、`anchors` 与镜像公式

### 5.1 精灵画布尺寸与合层约定
- **人形角色**：基准画布 **`24 × 32` 美术像素**（若挥砍或重甲需要伸展，允许最大 `32 × 36`，但**同一精灵文件全帧必须尺寸完全一致**）。
- **`humanoid_base` 与职业合层导出**：
  - `art/src/humanoid_base.aseprite` 为通用人形四方向素体模板，供新职业复用；
  - `art/src/vagabond.aseprite` 在素体上叠加流浪骑士盔甲/披风/头盔图层，**导出时隐藏参考层并合层导出为单张 `art/export/vagabond.png` + `vagabond.json`**（不含武器和盾牌），运行时直接绘制单张精灵，避免双层叠加导致描边断裂或绘制次数翻倍。
- **独立武器/副手资产**：
  - `vagabond_sword`（初始直剑）与 `vagabond_shield`（初始鸢盾）为独立精灵文件；
  - `vagabond_sword` 在画布内刀尖朝**正右（`0 rad`）**，`pivot` 切片位于剑柄握持处；
  - `vagabond_shield` 为正面微侧盾面，`pivot` 位于盾心握把。

### 5.2 命名切片（`slices`）规范
必须在 Aseprite 中使用 `create_slice` + `set_slice_pivot` 创建命名切片：
- `pivot`（角色、敌人、武器、物件必备）：
  - 角色/敌人/物件：`pivot` 为脚底中心锚点（如 `24×32` 角色建议 `(12, 29)`，`20×20` 地面物件建议 `(10, 18)`），运行时与逻辑碰撞圆心 `(e.x, e.y)` 对齐。
  - 武器/盾牌：`pivot` 为握柄/盾心挂点。
- `hand`（角色/持武敌人必备）：提供默认持武手部静态基准位置（`meta.slices` / `.anim.json` 中记录，用于校验与回退）。

### 5.3 四方向与镜像规则
- 身体与动画标签仅需制作 **3 个方向**：
  - `down`：面向正下（玩家向南）
  - `up`：面向正上（玩家向北）
  - `side`：面向**正右**（玩家向东；**`sideDefaultFacing: "right"`**）
- 朝左（向西）由运行时设置 `flipX = true`（水平镜像 `scale(-1, 1)`）自动生成。
- **角度解析规则（`S.Sprites.resolveFacing(angle)`）**：
  - `|a| <= π/4` → `{ dir: 'side', flipX: false }`（右）
  - `π/4 < a < 3π/4` → `{ dir: 'down', flipX: false }`（下）
  - `-3π/4 < a < -π/4` → `{ dir: 'up', flipX: false }`（上）
  - `|a| >= 3π/4` → `{ dir: 'side', flipX: true }`（左，水平镜像）

### 5.4 手部挂点 `anchors` Schema 与非镜像武器旋转公式
为追踪奔跑、举盾与挥砍时移动的双手坐标，`art/src/<id>.anim.json` 使用 `anchors[action][dir]`（可配置静态 `{ hand, offhand }` 或逐帧 `frames` 数组覆盖，缺失时回退到 `slices.hand`）：

```json
"anchors": {
  "idle": {
    "down": { "hand": { "x": 16, "y": 21, "z": "front" }, "offhand": { "x": 7, "y": 21, "z": "front" } },
    "up":   { "hand": { "x": 17, "y": 19, "z": "behind" }, "offhand": { "x": 6, "y": 19, "z": "behind" } },
    "side": { "hand": { "x": 15, "y": 20, "z": "front" }, "offhand": { "x": 12, "y": 20, "z": "behind" } }
  },
  "attack_light": {
    "side": {
      "frames": [
        { "hand": { "x": 10, "y": 18, "z": "behind" } },
        { "hand": { "x": 13, "y": 19, "z": "front" } },
        { "hand": { "x": 18, "y": 20, "z": "front" } },
        { "hand": { "x": 16, "y": 22, "z": "front" } }
      ]
    }
  }
}
```

- **水平镜像与世界挂点换算**：
  - 若 `flipX === false`：`localHandX = hand.x`；
  - 若 `flipX === true`：`localHandX = frameWidth - hand.x`；
  - 挂点在逻辑世界中的对齐坐标（`1 art px = 2 logical units`）：
    ```js
    var wx = Math.round(e.x / 2) * 2 + (localHandX - bodyPivot.x) * 2;
    var wy = Math.round(e.y / 2) * 2 + (hand.y - bodyPivot.y) * 2;
    ```
- **严禁在 `scale(-1, 1)` 矩阵内旋转武器**：必须在**独立未镜像**的上下文中平移至 `(wx, wy)`，再执行 `rotate(weaponAngle)` 并按武器自身 `pivot` 绘制：
  - `idle` / `run`：随鼠标瞄准角 `p.aim` 旋转（附带轻微呼吸摆动）；
  - `guard`：`vagabond_shield` 移至副手/身前挂点（`parryT > 0` 叠加金光描边），直剑微收；
  - `attack_light` / `attack_heavy`：以 `p.face` 为中心沿挥砍弧度插值旋转，与 `S.fx.swing` 刀光同步。
- **前后遮挡层级（`z`）**：`z === 'behind'` 时先绘武器再绘身体；`z === 'front'` 时先绘身体再绘武器。

---

## 6. 动画帧预算、标签命名与「出手帧」玩法映射

### 6.1 标签命名与帧预算
- **标签命名格式**：严格使用 **`<action>_<dir>`**（全小写蛇形命名），例如 `idle_down`、`idle_up`、`idle_side`、`run_down`、`attack_light_side`、`death_down`。
- **玩家角色帧预算**：
  - `idle`：`4` 帧（循环）
  - `run`：`6` 帧（循环）
  - `attack_light`：`4 ~ 5` 帧（单次，含 `strikeFrame`）
  - `attack_heavy`：`6` 帧（单次，含 `strikeFrame`）
  - `roll`：`5` 帧（单次）
  - `block`：`1 ~ 2` 帧（举盾保持/受击）
  - `hit`：`2` 帧（受击）
  - `death`：`6` 帧（单次，仅做 `death_down` 即可）
  - *施法、使用物品、末影剑、其余职业本次不画，保持矢量回退。*
- **亡者士兵（`hollow_soldier`）帧预算**：
  - `idle`（4 帧）、`run`（6 帧）、`attack`（5 ~ 6 帧，含 `strikeFrame`）、`stagger`（2 ~ 4 帧循环）、`hit`（2 帧）、`death`（6 帧，仅 `death_down`）。

### 6.2 `anim.json` 出手帧标注规范
`art/src/<id>.anim.json` 为管线打包、校验与运行时播放的权威元数据文件。`strikeFrame` 为 **0 起始的标签内帧索引**，且必须满足 `1 <= strikeFrame < tagFrameCount - 1`（保证至少有前摇帧与后摇帧）：

```json
{
  "id": "vagabond",
  "type": "character",
  "frameWidth": 24,
  "frameHeight": 32,
  "sideDefaultFacing": "right",
  "palette": "art/palette/lothric.json",
  "slices": {
    "pivot": { "x": 12, "y": 29 },
    "hand": { "x": 16, "y": 21 }
  },
  "tags": {
    "idle":         { "loop": true },
    "run":          { "loop": true },
    "attack_light": { "loop": false, "strikeFrame": 2, "events": [{ "frame": 2, "name": "strike" }] },
    "attack_heavy": { "loop": false, "strikeFrame": 3, "events": [{ "frame": 3, "name": "strike" }] },
    "roll":         { "loop": false },
    "block":        { "loop": true },
    "hit":          { "loop": false },
    "death":        { "loop": false, "directions": ["down"] }
  }
}
```

### 6.3 运行时玩法阶段映射契约
1. **玩家状态 → 动画标签**（`S.Player` 无独立 `'run'` / `'hit'` 状态枚举）：
   - `dead` → `'death'`（`down` 方向单次 6 帧，播完定格末帧）
   - `hurt` → `'hit'`（按 `t / hurtDur` 均匀映射 2 帧）
   - `roll` → `'roll'`（按 `t / 0.34` 均匀映射 5 帧）
   - `guard` → `'block'`
   - `attack`：`attackType === 'light'` → `'attack_light'`；`attackType === 'heavy'` → `'attack_heavy'`
   - `idle` → `(p.vx * p.vx + p.vy * p.vy > 900) ? 'run' : 'idle'`
2. **玩家攻击（`S.ATTACKS` / 武器 `moveset`，经 `attackSpeed` 缩放为 `windup`, `active`, `recover`）**：
   - 前摇 `0 <= t < windup`：映射至 `[0, strikeFrame - 1]`（`Math.floor(clamp(t / windup, 0, 0.9999) * strikeFrame)`）；
   - 判定 `windup <= t <= windup + active`：锁定在 **`strikeFrame`**（与 `playerHitArc` 判定及 `S.fx.swing` 严格同步）；
   - 后摇 `windup + active < t <= windup + active + recover`：映射至 `[strikeFrame + 1, frameCount - 1]`。
3. **亡者士兵（`type === 'hollow'`）状态 → 动画标签**：
   - `dead` → `'death'`（`down` 方向按 `deathT / 0.9` 单次播放并定格）；
   - `stagger` → `'stagger'`（循环）；
   - `windup` → `'attack'` 前摇 `[0, strikeFrame - 1]`（按 `t / windup`）；
   - `strike`（`0.18s`）→ 锁定 **`strikeFrame`**；
   - `recover` → `'attack'` 后摇 `[strikeFrame + 1, frameCount - 1]`（按 `t / recDur`）；
   - **受击动画与前摇保护**：`takeDamage` 触发 `hitAnimT = 0.22`，**仅在非 `windup` / `strike` / `stagger` / `dead` 状态下播放 `'hit'` 动画**，严禁打断/覆盖攻击前摇警告；`e.flash > 0` 时始终叠加预缓存纯白剪影 `flashCanvas`；
   - `chase` 且 `vx*vx + vy*vy > 400` → `'run'`，否则 `'idle'`。

---

## 7. 文件命名、Aseprite 导出与资产管线

### 7.1 目录与命名规范
- `art/palette/`：`master.json`（总色板）、`<biome>.json`（区域子色板，如 `lothric.json`）。
- `art/src/`：Aseprite 源文件 `<id>.aseprite` 与动画/切片配置 `<id>.anim.json`。
- `art/export/`：Aseprite 导出的图集 `<id>.png` 与元数据 `<id>.json`。
- `art/ref/`：**仅作参考图收集与分析，严禁被 `build_assets.cjs` 打包，严禁上传 GitHub。**
- `js/assets.js`：由 `node tools/build_assets.cjs` 自动生成的只读资源包（含 `data:image/png;base64,...`，兼容 `file://` 直接运行）。

### 7.2 Aseprite MCP 导出参数铁律
调用 `export_spritesheet` 时必须使用以下参数：
- `sheet_type`: `"horizontal"`（或 `"rows"`）
- `padding`: `0`
- `scale`: `1`
- `trim`: `false`
- `data_format`: `"json-hash"`
- `list_tags`: `true`
- `output_filename`: `"art/export/<id>.png"`
- `data_filename`: `"art/export/<id>.json"`

> **切片同步说明**：Aseprite MCP 的 `export_spritesheet` 在默认配置下可能不在 `export/<id>.json` 的 `meta.slices` 中写入切片数据。导出后务必调用 `list_slices` 读取切片坐标与 `pivot`，并同步写入 `art/src/<id>.anim.json` 的 `slices` 字段；`tools/build_assets.cjs` 与 `tools/check_assets.cjs` 会优先合并读取 `meta.slices` 与 `anim.json` 的 `slices`。

### 7.3 打包与合规校验命令
```powershell
# 打包 art/export/* + art/src/*.anim.json -> js/assets.js
node tools/build_assets.cjs

# 解码 PNG 并校验尺寸、标签、切片、strikeFrame、二值 alpha 与色板
node tools/check_assets.cjs
```

---

## 8. 新增角色 / 资产标准流程与矢量回退规则

### 8.1 新增一个像素角色的分步流程
1. **建立画布与色板**：复制或基于 `art/src/humanoid_base.aseprite` 新建 `art/src/<id>.aseprite`，调用 `set_palette` 载入对应区域子色板（如 `art/palette/lothric.json`）。
2. **规划像素框与剪影**：先划分头/躯干/腿像素盒并留 1~2px 边距，绘制单色剪影确认辨识度。
3. **分材质上色与明暗**：使用 `generate_color_ramp` / 色板阶梯铺平色，按左上光源刻画高光与阴影，最后用 `#141218` 描边。每层后运行 `view_sprite`、`get_color_stats`、`lint_sprite`。
4. **分向逐帧动画**：按 `action_dir`（`down`、`up`、`side` 朝右，`death_down`）逐帧重画关键姿势并设置帧时长与 `set_tag`，用 `animation_contact_sheet`、`check_loop_continuity` 验收。
5. **设置切片与配置**：用 `create_slice` + `set_slice_pivot` 创建 `pivot` 与 `hand`，编写 `art/src/<id>.anim.json`（含 `type`、`palette`、`slices`、`tags.strikeFrame`、`anchors`）。
6. **合层导出与校验**：隐藏所有参考图层，执行 `export_spritesheet`，运行 `node tools/check_assets.cjs` 与 `node tools/build_assets.cjs`。
7. **接入运行时**：在 `js/content.js` / `js/core.js` 配置对应 `sprite` 字段，并确认矢量后备路径仍可用。

### 8.2 矢量后备规则（Fallback）
> **项目铁律**：今后新增任何可见实体，必须同时提供精灵图与矢量后备，或明确标注暂用矢量。

满足以下任一条件时，运行时自动平滑回退到现有矢量绘制（不得报错或空白）：
1. 处于 Node 无头环境（`typeof Image === 'undefined'`），或 `S.Sprites.isReady()` 为 `false` / `S.Sprites.get(id)` 为 `null`。
2. 玩家处于 `F2` 切换的 `'vector'` 矢量模式。
3. 当前生物群落尚未制作像素地砖（除 `lothric` 外的其余 8 个生物群落）。
4. 未绘制像素小样的角色/敌人/Boss：`hero`、`warrior`、`bandit`、`archer`、`elite`、`boss`、`duo`。
5. 玩家当前状态/装备属于本次未绘制范围：`use_item`、`riposte`、`charge`、`stunT > 0`、`attackType === 'knife'`、或当前装备武器为 `'ender_sword'`（整人回退 `drawPlayer` 矢量绘制）。
6. 找不到目标动作标签（如某状态未提供对应 `action_dir` 标签）时，单实体安全回退矢量绘制。
