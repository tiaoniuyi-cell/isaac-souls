/* =====================================================================
 *  灰烬余火 · ASHES REMAIN
 *  tools/check_assets.cjs —— 像素资产合规校验工具
 *  约束：仅使用 Node.js 内置模块（fs, path, zlib）
 * ===================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const EXPORT_DIR = path.join(ROOT, 'art', 'export');
const SRC_DIR = path.join(ROOT, 'art', 'src');
const PALETTE_DIR = path.join(ROOT, 'art', 'palette');

let errors = 0;
function fail(msg) {
  errors++;
  console.error('  [FAIL] ' + msg);
}

function ok(msg) {
  console.log('  [OK]   ' + msg);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function toHexRgb(r, g, b) {
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

/* ---------------- 纯 Node zlib PNG 解码器（支持 RGB / RGBA / Indexed PLTE+tRNS / Grayscale） ---------------- */
function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buf) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 8 || !buf.subarray(0, 8).equals(sig)) {
    throw new Error('非有效 PNG 文件头');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let plte = null;
  let trns = null;
  const idatChunks = [];
  let sawEnd = false;

  while (offset + 12 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > buf.length) throw new Error('PNG chunk 越界: ' + type);
    const data = buf.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      const compression = data[10];
      const filter = data[11];
      interlace = data[12];
      if (compression !== 0 || filter !== 0) {
        throw new Error('不支持的 PNG 压缩/滤波方法');
      }
      if (interlace !== 0) {
        throw new Error('不支持隔行扫描 PNG（interlace=' + interlace + '）');
      }
    } else if (type === 'PLTE') {
      plte = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      sawEnd = true;
      break;
    }
    offset = dataEnd + 4;
  }

  if (!sawEnd || width <= 0 || height <= 0) {
    throw new Error('PNG 缺少 IHDR/IEND 或尺寸无效');
  }

  let channels;
  if (colorType === 0) channels = 1;
  else if (colorType === 2) channels = 3;
  else if (colorType === 3) channels = 1;
  else if (colorType === 4) channels = 2;
  else if (colorType === 6) channels = 4;
  else throw new Error('不支持的 PNG colorType=' + colorType);

  if (bitDepth !== 8 && !(colorType === 3 && (bitDepth === 1 || bitDepth === 2 || bitDepth === 4))) {
    throw new Error('不支持的 PNG bitDepth=' + bitDepth + ' (colorType=' + colorType + ')');
  }

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const rowBytes = Math.ceil((width * channels * bitDepth) / 8);
  const bpp = Math.max(1, Math.ceil((channels * bitDepth) / 8));
  const expectedLen = height * (1 + rowBytes);
  if (raw.length < expectedLen) {
    throw new Error('解压后的 PNG 数据长度不足');
  }

  const unpacked = Buffer.alloc(height * rowBytes);
  for (let y = 0; y < height; y++) {
    const srcRow = y * (1 + rowBytes);
    const dstRow = y * rowBytes;
    const filterType = raw[srcRow];
    for (let i = 0; i < rowBytes; i++) {
      const x = raw[srcRow + 1 + i];
      const a = i >= bpp ? unpacked[dstRow + i - bpp] : 0;
      const b = y > 0 ? unpacked[dstRow - rowBytes + i] : 0;
      const c = (y > 0 && i >= bpp) ? unpacked[dstRow - rowBytes + i - bpp] : 0;
      let val;
      if (filterType === 0) val = x;
      else if (filterType === 1) val = (x + a) & 0xff;
      else if (filterType === 2) val = (x + b) & 0xff;
      else if (filterType === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (filterType === 4) val = (x + paethPredictor(a, b, c)) & 0xff;
      else throw new Error('未知 PNG 滤波类型: ' + filterType);
      unpacked[dstRow + i] = val;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const rowOff = y * rowBytes;
    for (let x = 0; x < width; x++) {
      const outIdx = (y * width + x) * 4;
      let r = 0, g = 0, b = 0, a = 255;
      if (colorType === 6) {
        const p = rowOff + x * 4;
        r = unpacked[p]; g = unpacked[p + 1]; b = unpacked[p + 2]; a = unpacked[p + 3];
      } else if (colorType === 2) {
        const p = rowOff + x * 3;
        r = unpacked[p]; g = unpacked[p + 1]; b = unpacked[p + 2];
        if (trns && trns.length >= 6) {
          const tr = trns.readUInt16BE(0);
          const tg = trns.readUInt16BE(2);
          const tb = trns.readUInt16BE(4);
          if (r === tr && g === tg && b === tb) a = 0;
        }
      } else if (colorType === 3) {
        if (!plte) throw new Error('Indexed PNG 缺少 PLTE');
        let idx;
        if (bitDepth === 8) {
          idx = unpacked[rowOff + x];
        } else {
          const perByte = 8 / bitDepth;
          const byteVal = unpacked[rowOff + Math.floor(x / perByte)];
          const shift = (perByte - 1 - (x % perByte)) * bitDepth;
          idx = (byteVal >> shift) & ((1 << bitDepth) - 1);
        }
        const pi = idx * 3;
        if (pi + 2 >= plte.length) throw new Error('PLTE 索引越界: ' + idx);
        r = plte[pi]; g = plte[pi + 1]; b = plte[pi + 2];
        a = (trns && idx < trns.length) ? trns[idx] : 255;
      } else if (colorType === 0) {
        const v = unpacked[rowOff + x];
        r = g = b = v;
        if (trns && trns.length >= 2 && v === trns.readUInt16BE(0)) a = 0;
      } else if (colorType === 4) {
        const p = rowOff + x * 2;
        r = g = b = unpacked[p];
        a = unpacked[p + 1];
      }
      rgba[outIdx] = r;
      rgba[outIdx + 1] = g;
      rgba[outIdx + 2] = b;
      rgba[outIdx + 3] = a;
    }
  }

  return { width, height, colorType, bitDepth, rgba };
}

/* ---------------- 色板校验 ---------------- */
function loadPalettes() {
  const masterPath = path.join(PALETTE_DIR, 'master.json');
  if (!fs.existsSync(masterPath)) {
    fail('缺少总色板 art/palette/master.json');
    return null;
  }
  const master = readJson(masterPath);
  if (!Array.isArray(master.colors) || master.colors.length < 32 || master.colors.length > 48) {
    fail('master.json colors 数量必须在 32~48 之间，当前为 ' + (master.colors ? master.colors.length : 0));
  } else {
    ok('master.json 色板数量合规 (' + master.colors.length + ' 色)');
  }

  const hexRe = /^#[0-9a-f]{6}$/;
  const masterSet = new Set();
  for (const c of (master.colors || [])) {
    const norm = String(c).toLowerCase();
    if (!hexRe.test(norm)) fail('master.json 含非法十六进制色值: ' + c);
    if (masterSet.has(norm)) fail('master.json 存在重复色值: ' + norm);
    masterSet.add(norm);
  }

  const palettes = { master: masterSet, byPath: {} };
  palettes.byPath['art/palette/master.json'] = masterSet;

  const palFiles = fs.readdirSync(PALETTE_DIR).filter((f) => f.endsWith('.json') && f !== 'master.json').sort();
  for (const pf of palFiles) {
    const full = path.join(PALETTE_DIR, pf);
    const rel = 'art/palette/' + pf;
    const sub = readJson(full);
    const subSet = new Set();
    let bad = false;
    if (!Array.isArray(sub.colors) || sub.colors.length === 0) {
      fail(rel + ' 缺少有效的 colors 数组');
      continue;
    }
    for (const c of sub.colors) {
      const norm = String(c).toLowerCase();
      if (!hexRe.test(norm)) {
        fail(rel + ' 含非法十六进制色值: ' + c);
        bad = true;
      } else if (!masterSet.has(norm)) {
        fail(rel + ' 色值 ' + norm + ' 不在 master.json 中（非严格子集）');
        bad = true;
      }
      subSet.add(norm);
    }
    if (subSet.size >= masterSet.size) {
      fail(rel + ' 必须为 master.json 的严格子集（当前 ' + subSet.size + ' >= ' + masterSet.size + '）');
      bad = true;
    }
    if (!bad) ok(rel + ' 严格子集校验通过 (' + subSet.size + ' / ' + masterSet.size + ' 色)');
    palettes.byPath[rel] = subSet;
  }

  return palettes;
}

/* ---------------- 帧/切片/标签辅助 ---------------- */
function extractFrames(exportJson) {
  const raw = exportJson.frames;
  const list = [];
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i++) {
      list.push({ key: raw[i].filename || String(i), data: raw[i] });
    }
  } else if (raw && typeof raw === 'object') {
    for (const k of Object.keys(raw)) {
      list.push({ key: k, data: raw[k] });
    }
  }
  return list;
}

function collectSlices(exportJson, animJson) {
  const slices = {};
  if (exportJson.meta && Array.isArray(exportJson.meta.slices)) {
    for (const s of exportJson.meta.slices) {
      if (!s || !s.name) continue;
      if (Array.isArray(s.keys) && s.keys.length > 0) {
        const k0 = s.keys[0];
        const b = k0.bounds || { x: 0, y: 0, w: 1, h: 1 };
        const pv = k0.pivot || null;
        slices[s.name] = { x: pv ? b.x + pv.x : b.x, y: pv ? b.y + pv.y : b.y };
      } else if (s.pivot) {
        slices[s.name] = { x: (s.x || 0) + s.pivot.x, y: (s.y || 0) + s.pivot.y };
      }
    }
  }
  if (animJson && animJson.slices && typeof animJson.slices === 'object') {
    for (const name of Object.keys(animJson.slices)) {
      const s = animJson.slices[name];
      if (!s || typeof s !== 'object') continue;
      if (s.pivot && typeof s.pivot.x === 'number' && typeof s.pivot.y === 'number') {
        slices[name] = { x: (s.x || 0) + s.pivot.x, y: (s.y || 0) + s.pivot.y };
      } else if (typeof s.x === 'number' && typeof s.y === 'number') {
        slices[name] = { x: s.x, y: s.y };
      }
    }
  }
  return slices;
}

function validateStrikeFrame(id, tagMap, animJson, baseAction) {
  const cfg = animJson.tags && animJson.tags[baseAction];
  if (!cfg || typeof cfg.strikeFrame !== 'number' || !Number.isInteger(cfg.strikeFrame)) {
    fail(id + ' anim.json 缺少整数 tags.' + baseAction + '.strikeFrame');
    return;
  }
  const sf = cfg.strikeFrame;
  for (const dir of ['down', 'up', 'side']) {
    const tName = baseAction + '_' + dir;
    const t = tagMap[tName];
    if (!t) continue;
    const len = t.to - t.from + 1;
    if (sf < 1 || sf >= len - 1) {
      fail(id + ' 标签 ' + tName + ' 的 strikeFrame=' + sf + ' 越界（须满足 1 <= strikeFrame < ' + (len - 1) + '，总帧数=' + len + '）');
    }
  }
}

/* ---------------- 单个导出资产校验 ---------------- */
function checkAssets() {
  console.log('=== [check_assets] 开始校验 ===');
  const palettes = loadPalettes();
  if (!palettes) return;

  if (!fs.existsSync(EXPORT_DIR)) {
    fail('缺少目录: art/export');
    return;
  }

  const allFiles = fs.readdirSync(EXPORT_DIR);
  const pngIds = new Set(allFiles.filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)));
  const jsonIds = new Set(allFiles.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));

  for (const id of pngIds) {
    if (!jsonIds.has(id)) fail('art/export/' + id + '.png 缺少配对的 ' + id + '.json');
  }
  for (const id of jsonIds) {
    if (!pngIds.has(id)) fail('art/export/' + id + '.json 缺少配对的 ' + id + '.png');
  }

  const ids = Array.from(jsonIds).filter((id) => pngIds.has(id)).sort();
  if (!ids.length) {
    fail('art/export/ 内未找到任何可校验资产');
    return;
  }

  for (const id of ids) {
    const jsonPath = path.join(EXPORT_DIR, id + '.json');
    const pngPath = path.join(EXPORT_DIR, id + '.png');
    const animPath = path.join(SRC_DIR, id + '.anim.json');

    let exportJson, png;
    try {
      exportJson = readJson(jsonPath);
    } catch (e) {
      fail('art/export/' + id + '.json 解析失败: ' + e.message);
      continue;
    }
    try {
      png = decodePng(fs.readFileSync(pngPath));
    } catch (e) {
      fail('art/export/' + id + '.png 解码失败: ' + e.message);
      continue;
    }

    if (exportJson.meta && exportJson.meta.size) {
      if (exportJson.meta.size.w !== png.width || exportJson.meta.size.h !== png.height) {
        fail(id + ' PNG 尺寸 (' + png.width + 'x' + png.height + ') 与 meta.size (' +
          exportJson.meta.size.w + 'x' + exportJson.meta.size.h + ') 不匹配');
      }
    }

    const frames = extractFrames(exportJson);
    if (!frames.length) {
      fail(id + '.json 未包含任何帧');
      continue;
    }

    const fw = frames[0].data.sourceSize ? frames[0].data.sourceSize.w : frames[0].data.frame.w;
    const fh = frames[0].data.sourceSize ? frames[0].data.sourceSize.h : frames[0].data.frame.h;
    let uniformOk = true;
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i].data;
      if (!f.frame || !f.sourceSize) {
        fail(id + ' 帧[' + i + '] 缺少 frame 或 sourceSize');
        uniformOk = false;
        break;
      }
      if (f.trimmed) {
        fail(id + ' 帧[' + i + '] trimmed=true，导出必须使用 trim: false');
        uniformOk = false;
      }
      if (f.frame.w !== fw || f.frame.h !== fh || f.sourceSize.w !== fw || f.sourceSize.h !== fh) {
        fail(id + ' 帧[' + i + '] 尺寸不一致（期望 ' + fw + 'x' + fh + '，实际 frame=' +
          f.frame.w + 'x' + f.frame.h + ', sourceSize=' + f.sourceSize.w + 'x' + f.sourceSize.h + '）');
        uniformOk = false;
      }
      if (f.frame.x + f.frame.w > png.width || f.frame.y + f.frame.h > png.height) {
        fail(id + ' 帧[' + i + '] 区域超出 PNG 边界');
        uniformOk = false;
      }
    }

    if (!fs.existsSync(animPath)) {
      fail(id + ' 缺少配置文件 art/src/' + id + '.anim.json');
      continue;
    }
    let animJson;
    try {
      animJson = readJson(animPath);
    } catch (e) {
      fail('art/src/' + id + '.anim.json 解析失败: ' + e.message);
      continue;
    }

    if (typeof animJson.frameWidth === 'number' && animJson.frameWidth !== fw) {
      fail(id + ' anim.json frameWidth=' + animJson.frameWidth + ' 与实际帧宽 ' + fw + ' 不符');
    }
    if (typeof animJson.frameHeight === 'number' && animJson.frameHeight !== fh) {
      fail(id + ' anim.json frameHeight=' + animJson.frameHeight + ' 与实际帧高 ' + fh + ' 不符');
    }

    const metaTags = (exportJson.meta && Array.isArray(exportJson.meta.frameTags)) ? exportJson.meta.frameTags : [];
    const tagMap = {};
    for (const t of metaTags) {
      if (t.from < 0 || t.to >= frames.length || t.from > t.to) {
        fail(id + ' 标签 ' + t.name + ' 帧范围越界 [' + t.from + '..' + t.to + '] (总帧数 ' + frames.length + ')');
      }
      tagMap[t.name] = t;
    }

    const slices = collectSlices(exportJson, animJson);
    for (const sName of Object.keys(slices)) {
      const s = slices[sName];
      if (s.x < 0 || s.x > fw || s.y < 0 || s.y > fh) {
        fail(id + ' 切片 ' + sName + ' 坐标 (' + s.x + ',' + s.y + ') 超出帧范围 ' + fw + 'x' + fh);
      }
    }

    const type = animJson.type;
    let allowTranslucent = false;
    let requireBinaryAlpha = false;

    if (type === 'character') {
      requireBinaryAlpha = true;
      if (!slices.pivot) fail(id + ' (character) 缺少 pivot 切片');
      if (!slices.hand) fail(id + ' (character) 缺少 hand 切片');

      const isEnemy = (id === 'hollow_soldier' || animJson.role === 'enemy');
      const reqActions = isEnemy
        ? ['idle', 'run', 'attack', 'stagger', 'hit']
        : ['idle', 'run', 'attack_light', 'attack_heavy', 'roll', 'block', 'hit'];
      for (const act of reqActions) {
        for (const dir of ['down', 'up', 'side']) {
          const tName = act + '_' + dir;
          if (!tagMap[tName]) fail(id + ' 缺少必备动画标签: ' + tName);
        }
      }
      if (!tagMap.death_down) fail(id + ' 缺少必备动画标签: death_down');

      if (isEnemy) {
        validateStrikeFrame(id, tagMap, animJson, 'attack');
      } else {
        validateStrikeFrame(id, tagMap, animJson, 'attack_light');
        validateStrikeFrame(id, tagMap, animJson, 'attack_heavy');
      }
    } else if (type === 'weapon') {
      requireBinaryAlpha = true;
      if (!slices.pivot) fail(id + ' (weapon) 缺少 pivot 切片');
    } else if (type === 'tileset') {
      allowTranslucent = true;
      if (fw !== 20 || fh !== 20) {
        fail(id + ' (tileset) 帧尺寸必须为 20x20，实际为 ' + fw + 'x' + fh);
      }
      const animTiles = (animJson.tiles && typeof animJson.tiles === 'object') ? animJson.tiles : {};
      const requiredTiles = [
        'floor_0', 'floor_1', 'floor_2',
        'wall_top', 'wall_face', 'wall_corner', 'pillar_cap', 'threshold',
        'fog_gate', 'torch', 'shadow'
      ];
      for (const rt of requiredTiles) {
        const tTag = tagMap[rt];
        const tCfg = animTiles[rt];
        if (!tTag && !tCfg) {
          fail(id + ' (tileset) 缺少必备地砖定义: ' + rt);
          continue;
        }
        if (rt === 'fog_gate' || rt === 'torch') {
          const len = tTag
            ? (tTag.to - tTag.from + 1)
            : (Array.isArray(tCfg.frames) ? tCfg.frames.length : (tCfg.to !== undefined ? (tCfg.to - tCfg.from + 1) : 0));
          if (len !== 4) {
            fail(id + ' (tileset) ' + rt + ' 必须包含 4 帧，实际为 ' + len);
          }
        }
      }
    } else if (type === 'prop') {
      if (!slices.pivot) fail(id + ' (prop) 缺少 pivot 切片');
      if (fw !== 20 || fh !== 20) {
        fail(id + ' (prop) 帧尺寸应为 20x20，实际为 ' + fw + 'x' + fh);
      }
      if (fw < 32 && fh < 32) requireBinaryAlpha = true;
    } else {
      fail(id + ' 未知的 anim.json type: ' + type);
    }

    // 像素级校验：二值 alpha 与色板子集
    let subPalette = palettes.master;
    if (animJson.palette) {
      const pRel = String(animJson.palette).replace(/\\/g, '/');
      if (!palettes.byPath[pRel]) {
        fail(id + ' anim.json 指定的色板不存在或未通过校验: ' + pRel);
      } else {
        subPalette = palettes.byPath[pRel];
      }
    }

    let nonBinaryCount = 0;
    let firstNonBinary = null;
    let badMasterCount = 0;
    let firstBadMaster = null;
    let badSubCount = 0;
    let firstBadSub = null;

    const rgba = png.rgba;
    for (let y = 0; y < png.height; y++) {
      for (let x = 0; x < png.width; x++) {
        const idx = (y * png.width + x) * 4;
        const r = rgba[idx];
        const g = rgba[idx + 1];
        const b = rgba[idx + 2];
        const a = rgba[idx + 3];

        if (!allowTranslucent && requireBinaryAlpha && a !== 0 && a !== 255) {
          nonBinaryCount++;
          if (!firstNonBinary) firstNonBinary = '(' + x + ',' + y + ') a=' + a;
        }
        if (a > 0) {
          const hex = toHexRgb(r, g, b);
          if (!palettes.master.has(hex)) {
            badMasterCount++;
            if (!firstBadMaster) firstBadMaster = '(' + x + ',' + y + ') ' + hex;
          } else if (!subPalette.has(hex)) {
            badSubCount++;
            if (!firstBadSub) firstBadSub = '(' + x + ',' + y + ') ' + hex;
          }
        }
      }
    }

    if (nonBinaryCount > 0) {
      fail(id + ' 存在 ' + nonBinaryCount + ' 个非二值 alpha 像素（严禁 AA/半透明），首个: ' + firstNonBinary);
    }
    if (badMasterCount > 0) {
      fail(id + ' 存在 ' + badMasterCount + ' 个超出 master.json 色板的像素，首个: ' + firstBadMaster);
    }
    if (badSubCount > 0) {
      fail(id + ' 存在 ' + badSubCount + ' 个超出区域子色板 (' + animJson.palette + ') 的像素，首个: ' + firstBadSub);
    }

    if (uniformOk && nonBinaryCount === 0 && badMasterCount === 0 && badSubCount === 0) {
      ok(id + ' (' + type + ', ' + fw + 'x' + fh + ', ' + frames.length + '帧) 像素/色板/结构校验通过');
    }
  }
}

checkAssets();

if (errors > 0) {
  console.error('=== [check_assets] 校验失败，共 ' + errors + ' 项错误 ===');
  process.exit(1);
}
console.log('=== [check_assets] 全部资产校验通过 ===');
