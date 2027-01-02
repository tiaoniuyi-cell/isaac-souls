/* =====================================================================
 *  灰烬余火 · ASHES REMAIN
 *  tools/build_assets.cjs —— 将 art/export/* 与 art/src/*.anim.json 打包为 js/assets.js
 *  约束：仅使用 Node.js 内置模块（fs, path, zlib），严禁打包 art/ref/
 * ===================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const EXPORT_DIR = path.join(ROOT, 'art', 'export');
const SRC_DIR = path.join(ROOT, 'art', 'src');
const OUT_FILE = path.join(ROOT, 'js', 'assets.js');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function readPngDimensions(pngBuf) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (pngBuf.length < 24 || !pngBuf.subarray(0, 8).equals(sig)) {
    throw new Error('非有效的 PNG 文件头');
  }
  const chunkType = pngBuf.subarray(12, 16).toString('ascii');
  if (chunkType !== 'IHDR') {
    throw new Error('PNG 首个块不是 IHDR');
  }
  return {
    width: pngBuf.readUInt32BE(16),
    height: pngBuf.readUInt32BE(20)
  };
}

function parseFrames(exportJson) {
  const raw = exportJson.frames;
  const out = [];
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i++) {
      const f = raw[i];
      out.push({
        key: f.filename || String(i),
        x: f.frame.x,
        y: f.frame.y,
        w: f.frame.w,
        h: f.frame.h,
        duration: typeof f.duration === 'number' ? f.duration : 100
      });
    }
  } else if (raw && typeof raw === 'object') {
    const keys = Object.keys(raw);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const f = raw[key];
      out.push({
        key: key,
        x: f.frame.x,
        y: f.frame.y,
        w: f.frame.w,
        h: f.frame.h,
        duration: typeof f.duration === 'number' ? f.duration : 100
      });
    }
  }
  return out;
}

function stripDirSuffix(tagName) {
  return String(tagName || '').replace(/_(down|up|side|left|right)$/, '');
}

function parseTags(exportJson, animJson) {
  const tags = {};
  const metaTags = (exportJson.meta && Array.isArray(exportJson.meta.frameTags))
    ? exportJson.meta.frameTags
    : [];
  const animTags = (animJson && animJson.tags && typeof animJson.tags === 'object')
    ? animJson.tags
    : {};

  for (let i = 0; i < metaTags.length; i++) {
    const mt = metaTags[i];
    const baseName = stripDirSuffix(mt.name);
    const baseCfg = animTags[baseName] || {};
    const exactCfg = animTags[mt.name] || {};
    const merged = Object.assign({}, baseCfg, exactCfg);
    const entry = {
      name: mt.name,
      from: mt.from,
      to: mt.to,
      direction: mt.direction || 'forward',
      loop: merged.loop !== undefined ? !!merged.loop : true
    };
    if (typeof merged.strikeFrame === 'number') {
      entry.strikeFrame = merged.strikeFrame;
    }
    if (Array.isArray(merged.events)) {
      entry.events = merged.events.slice();
    }
    tags[mt.name] = entry;
  }

  return tags;
}

function normalizeSliceRecord(rawSlice) {
  if (!rawSlice || typeof rawSlice !== 'object') return null;

  // Aseprite meta.slices format: { name, keys: [{ frame, bounds: {x,y,w,h}, pivot?: {x,y} }] }
  if (Array.isArray(rawSlice.keys) && rawSlice.keys.length > 0) {
    const k0 = rawSlice.keys[0];
    const b = k0.bounds || { x: 0, y: 0, w: 1, h: 1 };
    const pv = k0.pivot || null;
    const x = pv ? (b.x + pv.x) : b.x;
    const y = pv ? (b.y + pv.y) : b.y;
    return {
      x: x,
      y: y,
      bounds: { x: b.x, y: b.y, w: b.w, h: b.h },
      pivot: pv ? { x: pv.x, y: pv.y } : undefined
    };
  }

  // list_slices / anim.json bounds+pivot format: { x, y, width, height, pivot: {x,y} }
  if (rawSlice.pivot && typeof rawSlice.pivot.x === 'number' && typeof rawSlice.pivot.y === 'number') {
    const bx = typeof rawSlice.x === 'number' ? rawSlice.x : 0;
    const by = typeof rawSlice.y === 'number' ? rawSlice.y : 0;
    const bw = typeof rawSlice.width === 'number' ? rawSlice.width : (typeof rawSlice.w === 'number' ? rawSlice.w : 1);
    const bh = typeof rawSlice.height === 'number' ? rawSlice.height : (typeof rawSlice.h === 'number' ? rawSlice.h : 1);
    return {
      x: bx + rawSlice.pivot.x,
      y: by + rawSlice.pivot.y,
      bounds: { x: bx, y: by, w: bw, h: bh },
      pivot: { x: rawSlice.pivot.x, y: rawSlice.pivot.y }
    };
  }

  // Compact point format: { x, y }
  if (typeof rawSlice.x === 'number' && typeof rawSlice.y === 'number') {
    const bw = typeof rawSlice.width === 'number' ? rawSlice.width : (typeof rawSlice.w === 'number' ? rawSlice.w : 1);
    const bh = typeof rawSlice.height === 'number' ? rawSlice.height : (typeof rawSlice.h === 'number' ? rawSlice.h : 1);
    return {
      x: rawSlice.x,
      y: rawSlice.y,
      bounds: { x: rawSlice.x, y: rawSlice.y, w: bw, h: bh }
    };
  }

  return null;
}

function parseSlices(exportJson, animJson) {
  const out = {};

  if (exportJson.meta && Array.isArray(exportJson.meta.slices)) {
    for (let i = 0; i < exportJson.meta.slices.length; i++) {
      const s = exportJson.meta.slices[i];
      if (!s || !s.name) continue;
      const norm = normalizeSliceRecord(s);
      if (norm) out[s.name] = norm;
    }
  }

  if (animJson && animJson.slices && typeof animJson.slices === 'object') {
    if (Array.isArray(animJson.slices)) {
      for (let i = 0; i < animJson.slices.length; i++) {
        const s = animJson.slices[i];
        if (!s || !s.name) continue;
        const norm = normalizeSliceRecord(s);
        if (norm) out[s.name] = norm;
      }
    } else {
      const names = Object.keys(animJson.slices);
      for (let i = 0; i < names.length; i++) {
        const name = names[i];
        const norm = normalizeSliceRecord(animJson.slices[name]);
        if (norm) out[name] = norm;
      }
    }
  }

  return out;
}

function build() {
  if (!fs.existsSync(EXPORT_DIR)) {
    throw new Error('缺少导出目录: ' + EXPORT_DIR);
  }

  const files = fs.readdirSync(EXPORT_DIR).filter((f) => f.endsWith('.json')).sort();
  const entries = {};

  for (let i = 0; i < files.length; i++) {
    const jsonFile = files[i];
    const id = jsonFile.slice(0, -5);
    const jsonPath = path.join(EXPORT_DIR, jsonFile);
    const pngPath = path.join(EXPORT_DIR, id + '.png');
    const animPath = path.join(SRC_DIR, id + '.anim.json');

    if (!fs.existsSync(pngPath)) {
      throw new Error('缺少配对 PNG 文件: ' + pngPath);
    }

    const exportJson = readJson(jsonPath);
    const pngBuf = fs.readFileSync(pngPath);
    const dims = readPngDimensions(pngBuf);
    const animJson = fs.existsSync(animPath) ? readJson(animPath) : null;

    const frames = parseFrames(exportJson);
    if (!frames.length) {
      throw new Error('精灵未包含任何帧: ' + jsonPath);
    }

    const frameWidth = (animJson && typeof animJson.frameWidth === 'number')
      ? animJson.frameWidth
      : frames[0].w;
    const frameHeight = (animJson && typeof animJson.frameHeight === 'number')
      ? animJson.frameHeight
      : frames[0].h;

    const tags = parseTags(exportJson, animJson);
    const slices = parseSlices(exportJson, animJson);
    const type = (animJson && animJson.type) ? animJson.type : 'prop';

    entries[id] = {
      id: id,
      type: type,
      imageDataUri: 'data:image/png;base64,' + pngBuf.toString('base64'),
      width: dims.width,
      height: dims.height,
      frameWidth: frameWidth,
      frameHeight: frameHeight,
      frames: frames,
      tags: tags,
      slices: slices,
      anim: animJson || null
    };
  }

  const payload = {
    version: '0.8.0',
    generatedAt: new Date().toISOString(),
    entries: entries
  };

  const output = [
    '/* 自动生成，请勿手改 — 由 node tools/build_assets.cjs 生成 */',
    'var S = (window.S = window.S || {});',
    '',
    'S.ASSETS = ' + JSON.stringify(payload, null, 2) + ';',
    ''
  ].join('\n');

  fs.writeFileSync(OUT_FILE, output, 'utf8');
  console.log('[build_assets] 已打包 ' + Object.keys(entries).length + ' 个资产 -> ' + path.relative(ROOT, OUT_FILE));
}

try {
  build();
} catch (err) {
  console.error('[build_assets] 失败:', err.message);
  process.exit(1);
}
