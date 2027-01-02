/* =====================================================================
 *  灰烬余火 · ASHES REMAIN
 *  sprites.js —— 像素精灵预加载 / 朝向解析 / 动画播放器 / 离屏缓存
 * ===================================================================== */
var S = (window.S = window.S || {});

(function () {
  'use strict';

  var ready = false;
  var loading = false;
  var headless = false;
  var callbacks = [];
  var cache = Object.create(null);

  function flushCallbacks() {
    var list = callbacks.slice();
    callbacks.length = 0;
    for (var i = 0; i < list.length; i++) {
      try {
        list[i]();
      } catch (err) {
        if (typeof console !== 'undefined' && console.error) {
          console.error('[S.Sprites] preload callback error:', err);
        }
      }
    }
  }

  function makeFlashCanvas(img, w, h) {
    if (typeof document === 'undefined' || !img || !w || !h) return null;
    try {
      var c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      var ctx = c.getContext('2d');
      if (!ctx) return null;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      return c;
    } catch (e) {
      return null;
    }
  }

  function parseHexRgb(hex) {
    if (Array.isArray(hex) && hex.length >= 3) {
      return [hex[0] | 0, hex[1] | 0, hex[2] | 0];
    }
    var s = String(hex || '').trim().toLowerCase();
    if (s.charAt(0) === '#') s = s.slice(1);
    if (s.length === 3) {
      s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
    }
    if (s.length !== 6) return null;
    var n = parseInt(s, 16);
    if (!isFinite(n)) return null;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function toHexKey(r, g, b) {
    var hr = r.toString(16); if (hr.length < 2) hr = '0' + hr;
    var hg = g.toString(16); if (hg.length < 2) hg = '0' + hg;
    var hb = b.toString(16); if (hb.length < 2) hb = '0' + hb;
    return '#' + hr + hg + hb;
  }

  function buildPack(entry, img) {
    var w = (img && (img.naturalWidth || img.width)) || entry.width || entry.frameWidth;
    var h = (img && (img.naturalHeight || img.height)) || entry.height || entry.frameHeight;
    var flashCanvas = img ? makeFlashCanvas(img, w, h) : null;
    return {
      id: entry.id,
      type: entry.type || 'prop',
      img: img || null,
      flashCanvas: flashCanvas,
      eliteCanvas: null,
      recolorCache: Object.create(null),
      width: w,
      height: h,
      frameWidth: entry.frameWidth || (entry.frames && entry.frames[0] ? entry.frames[0].w : w),
      frameHeight: entry.frameHeight || (entry.frames && entry.frames[0] ? entry.frames[0].h : h),
      frames: entry.frames || [],
      tags: entry.tags || {},
      slices: entry.slices || {},
      anim: entry.anim || null
    };
  }

  function normalizeAngle(angle) {
    var a = Number(angle);
    if (!isFinite(a)) return 0;
    while (a > Math.PI) a -= S.TAU;
    while (a < -Math.PI) a += S.TAU;
    return a;
  }

  function findTag(pack, animName, dir) {
    if (!pack || !pack.tags) return null;
    var tags = pack.tags;
    var candidates = [];
    if (animName && dir) candidates.push(animName + '_' + dir);
    if (animName) candidates.push(animName);
    if (animName && dir !== 'down') candidates.push(animName + '_down');
    if (dir) candidates.push('idle_' + dir);
    candidates.push('idle');

    for (var i = 0; i < candidates.length; i++) {
      var k = candidates[i];
      if (tags[k]) return { key: k, tag: tags[k] };
    }
    return null;
  }

  function cloneSlicePoint(pt, defaultZ) {
    if (!pt) return null;
    return {
      x: typeof pt.x === 'number' ? pt.x : 0,
      y: typeof pt.y === 'number' ? pt.y : 0,
      z: pt.z || defaultZ || 'front'
    };
  }

  S.Sprites = {
    preload: function (cb) {
      if (typeof cb === 'function') callbacks.push(cb);

      if (ready) {
        flushCallbacks();
        return;
      }

      if (typeof Image === 'undefined') {
        headless = true;
        ready = true;
        loading = false;
        var entriesH = (S.ASSETS && S.ASSETS.entries) ? S.ASSETS.entries : {};
        var hKeys = Object.keys(entriesH);
        for (var hi = 0; hi < hKeys.length; hi++) {
          var hk = hKeys[hi];
          cache[hk] = buildPack(entriesH[hk], null);
        }
        flushCallbacks();
        return;
      }

      if (loading) return;
      loading = true;

      var entries = (S.ASSETS && S.ASSETS.entries) ? S.ASSETS.entries : {};
      var keys = Object.keys(entries);
      if (!keys.length) {
        ready = true;
        loading = false;
        flushCallbacks();
        return;
      }

      var pending = keys.length;
      function onOneDone() {
        pending--;
        if (pending <= 0) {
          ready = true;
          loading = false;
          flushCallbacks();
        }
      }

      for (var i = 0; i < keys.length; i++) {
        (function (id, entry) {
          if (!entry || !entry.imageDataUri) {
            cache[id] = buildPack(entry || { id: id }, null);
            onOneDone();
            return;
          }
          var img = new Image();
          img.onload = function () {
            cache[id] = buildPack(entry, img);
            onOneDone();
          };
          img.onerror = function () {
            if (typeof console !== 'undefined' && console.warn) {
              console.warn('[S.Sprites] 图片解码失败: ' + id);
            }
            cache[id] = buildPack(entry, null);
            onOneDone();
          };
          img.src = entry.imageDataUri;
        })(keys[i], entries[keys[i]]);
      }
    },

    isReady: function () {
      return ready;
    },

    isHeadless: function () {
      return headless;
    },

    get: function (id) {
      if (!ready || !id) return null;
      return cache[id] || null;
    },

    has: function (id, animKey) {
      var pack = this.get(id);
      if (!pack) return false;
      if (!animKey) return true;
      if (pack.tags && pack.tags[animKey]) return true;
      if (pack.tags && (pack.tags[animKey + '_down'] || pack.tags[animKey + '_up'] || pack.tags[animKey + '_side'])) {
        return true;
      }
      if (pack.anim && pack.anim.tiles && pack.anim.tiles[animKey]) return true;
      return false;
    },

    resolveFacing: function (angle) {
      var a = normalizeAngle(angle);
      var q1 = Math.PI * 0.25;
      var q3 = Math.PI * 0.75;
      if (Math.abs(a) <= q1) return { dir: 'side', flipX: false };
      if (a > q1 && a < q3) return { dir: 'down', flipX: false };
      if (a < -q1 && a > -q3) return { dir: 'up', flipX: false };
      return { dir: 'side', flipX: true };
    },

    createPlayer: function (spriteId) {
      return {
        spriteId: spriteId,
        action: 'idle',
        dir: 'down',
        flipX: false,
        elapsed: 0,
        frameIndex: 0,
        frameDuration: 0.1,
        loop: true,
        finished: false,
        firedEvents: Object.create(null)
      };
    },

    resolveFrame: function (spriteId, animName, dir, elapsedOrPhase) {
      var pack = this.get(spriteId);
      if (!pack || !pack.frames || !pack.frames.length) return null;
      var found = findTag(pack, animName, dir);
      if (!found) return null;

      var tag = found.tag;
      var from = Math.max(0, tag.from | 0);
      var to = Math.min(pack.frames.length - 1, tag.to | 0);
      if (to < from) to = from;
      var count = to - from + 1;
      var loop = tag.loop !== undefined ? !!tag.loop : true;
      var frameInTag = 0;
      var finished = false;
      var elapsed = 0;

      if (elapsedOrPhase && typeof elapsedOrPhase === 'object') {
        var phase = elapsedOrPhase.phase || 'progress';
        var t = Math.max(0, Number(elapsedOrPhase.t) || 0);
        var dur = Math.max(0, Number(elapsedOrPhase.dur) || 0);
        var sf = (typeof tag.strikeFrame === 'number')
          ? S.clamp(Math.floor(tag.strikeFrame), 0, count - 1)
          : Math.floor(count / 2);

        if (phase === 'windup') {
          var wp = dur > 0 ? S.clamp(t / dur, 0, 0.9999) : 0;
          frameInTag = sf > 0 ? Math.floor(wp * sf) : 0;
        } else if (phase === 'active') {
          frameInTag = sf;
        } else if (phase === 'recover') {
          var rem = count - 1 - sf;
          if (rem > 0) {
            var rp = dur > 0 ? S.clamp(t / dur, 0, 0.9999) : 0;
            frameInTag = sf + 1 + Math.floor(rp * rem);
          } else {
            frameInTag = sf;
          }
          if (dur > 0 && t >= dur) {
            frameInTag = count - 1;
            finished = true;
          }
        } else {
          if (!loop && dur > 0 && t >= dur) {
            frameInTag = count - 1;
            finished = true;
          } else if (dur > 0) {
            var prog = loop ? ((t / dur) % 1) : S.clamp(t / dur, 0, 0.9999);
            frameInTag = Math.floor(prog * count);
          } else {
            frameInTag = 0;
          }
        }
      } else {
        elapsed = Math.max(0, Number(elapsedOrPhase) || 0);
        var total = 0;
        var durs = [];
        for (var i = 0; i < count; i++) {
          var fd = ((pack.frames[from + i] && pack.frames[from + i].duration) || 100) / 1000;
          if (!(fd > 0)) fd = 0.1;
          durs.push(fd);
          total += fd;
        }
        if (total <= 0) total = 0.1;
        if (!loop && elapsed >= total) {
          frameInTag = count - 1;
          finished = true;
        } else {
          var cur = loop ? (elapsed % total) : elapsed;
          var acc = 0;
          for (var j = 0; j < count; j++) {
            acc += durs[j];
            if (cur < acc || j === count - 1) {
              frameInTag = j;
              break;
            }
          }
        }
      }

      frameInTag = S.clamp(frameInTag, 0, count - 1);
      var frameIdx = from + frameInTag;
      var frame = pack.frames[frameIdx];
      return {
        pack: pack,
        tagKey: found.key,
        tag: tag,
        frameInTag: frameInTag,
        frameIdx: frameIdx,
        frame: frame,
        frameDuration: ((frame && frame.duration) || 100) / 1000,
        loop: loop,
        finished: finished,
        elapsed: elapsed
      };
    },

    updateAnim: function (animState, dt, opts) {
      if (!animState) return null;
      opts = opts || {};
      var nextAction = opts.action || animState.action || 'idle';
      var nextDir = opts.dir || animState.dir || 'down';
      var nextFlipX = opts.flipX !== undefined ? !!opts.flipX : !!animState.flipX;

      if (nextAction !== animState.action || nextDir !== animState.dir) {
        animState.action = nextAction;
        animState.dir = nextDir;
        animState.elapsed = 0;
        animState.finished = false;
        animState.firedEvents = Object.create(null);
      }
      animState.flipX = nextFlipX;

      var res;
      if (opts.phase) {
        res = this.resolveFrame(animState.spriteId, animState.action, animState.dir, {
          phase: opts.phase,
          t: opts.t,
          dur: opts.dur
        });
      } else {
        var stepDt = Math.max(0, Number(dt) || 0);
        var prevElapsed = animState.elapsed;
        animState.elapsed += stepDt;
        res = this.resolveFrame(animState.spriteId, animState.action, animState.dir, animState.elapsed);
        if (res && res.loop && stepDt > 0) {
          var pack = res.pack;
          var from = res.tag.from | 0;
          var to = res.tag.to | 0;
          var total = 0;
          for (var i = from; i <= to; i++) {
            total += (((pack.frames[i] && pack.frames[i].duration) || 100) / 1000);
          }
          if (total > 0 && Math.floor(prevElapsed / total) !== Math.floor(animState.elapsed / total)) {
            animState.firedEvents = Object.create(null);
          }
        }
      }

      if (!res) return null;
      animState.frameIndex = res.frameIdx;
      animState.frameDuration = res.frameDuration;
      animState.loop = res.loop;
      animState.finished = res.finished;

      if (res.tag && Array.isArray(res.tag.events)) {
        for (var ei = 0; ei < res.tag.events.length; ei++) {
          var ev = res.tag.events[ei];
          if (!ev || typeof ev.frame !== 'number') continue;
          if (res.frameInTag >= ev.frame && !animState.firedEvents[ev.name + '@' + ev.frame]) {
            animState.firedEvents[ev.name + '@' + ev.frame] = true;
            if (typeof opts.onEvent === 'function') {
              opts.onEvent(ev.name, res.frameIdx, res.frameInTag);
            }
          }
        }
      }
      return res;
    },

    recolorSheet: function (spriteId, paletteMap) {
      var pack = this.get(spriteId);
      if (!pack || !pack.img || typeof document === 'undefined' || !paletteMap) return null;
      var mapKeys = Object.keys(paletteMap).sort();
      if (!mapKeys.length) return pack.img;

      var cacheKey = '';
      var rgbMap = Object.create(null);
      for (var i = 0; i < mapKeys.length; i++) {
        var srcRgb = parseHexRgb(mapKeys[i]);
        var dstRgb = parseHexRgb(paletteMap[mapKeys[i]]);
        if (!srcRgb || !dstRgb) continue;
        var sk = toHexKey(srcRgb[0], srcRgb[1], srcRgb[2]);
        var dk = toHexKey(dstRgb[0], dstRgb[1], dstRgb[2]);
        rgbMap[sk] = dstRgb;
        cacheKey += sk + '>' + dk + ';';
      }
      if (!cacheKey) return pack.img;
      if (pack.recolorCache[cacheKey]) return pack.recolorCache[cacheKey];

      var c = document.createElement('canvas');
      c.width = pack.width;
      c.height = pack.height;
      var ctx = c.getContext('2d');
      if (!ctx) return null;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(pack.img, 0, 0);
      var imgData = ctx.getImageData(0, 0, c.width, c.height);
      var data = imgData.data;
      for (var p = 0; p < data.length; p += 4) {
        if (data[p + 3] === 0) continue;
        var hex = toHexKey(data[p], data[p + 1], data[p + 2]);
        var rep = rgbMap[hex];
        if (rep) {
          data[p] = rep[0];
          data[p + 1] = rep[1];
          data[p + 2] = rep[2];
        }
      }
      ctx.putImageData(imgData, 0, 0);
      pack.recolorCache[cacheKey] = c;
      return c;
    },

    resolveAnchor: function (entry, action, dir, frameInTag, flipX) {
      if (!entry) return null;
      var fw = entry.frameWidth || 24;
      var fh = entry.frameHeight || 32;
      var baseHand = (entry.slices && entry.slices.hand)
        ? cloneSlicePoint(entry.slices.hand, 'front')
        : { x: Math.round(fw * 0.65), y: Math.round(fh * 0.65), z: 'front' };
      var baseOffhand = (entry.slices && entry.slices.offhand)
        ? cloneSlicePoint(entry.slices.offhand, 'front')
        : { x: Math.round(fw * 0.35), y: Math.round(fh * 0.65), z: 'front' };

      var anchors = entry.anim && entry.anim.anchors;
      var actCfg = anchors && (anchors[action] || anchors.idle);
      var dirCfg = actCfg && (actCfg[dir] || actCfg.down || actCfg.side);

      var hand = cloneSlicePoint(baseHand, 'front');
      var offhand = cloneSlicePoint(baseOffhand, 'front');

      if (dirCfg) {
        if (dirCfg.hand) hand = cloneSlicePoint(dirCfg.hand, hand.z);
        if (dirCfg.offhand) offhand = cloneSlicePoint(dirCfg.offhand, offhand.z);
        if (Array.isArray(dirCfg.frames) && dirCfg.frames.length > 0) {
          var idx = S.clamp(frameInTag | 0, 0, dirCfg.frames.length - 1);
          var fCfg = dirCfg.frames[idx];
          if (fCfg) {
            if (fCfg.hand) hand = cloneSlicePoint(fCfg.hand, hand.z);
            if (fCfg.offhand) offhand = cloneSlicePoint(fCfg.offhand, offhand.z);
          }
        }
      }

      if (flipX) {
        hand.x = fw - hand.x;
        offhand.x = fw - offhand.x;
      }

      return { hand: hand, offhand: offhand };
    },

    drawProp: function (ctx, id, wx, wy, frameIdx) {
      if (!ctx) return false;
      var pack = this.get(id);
      if (!pack || !pack.img || !pack.frames || !pack.frames.length) return false;
      var idx = S.clamp(frameIdx | 0, 0, pack.frames.length - 1);
      var f = pack.frames[idx];
      if (!f) return false;
      var pivot = (pack.slices && pack.slices.pivot)
        ? pack.slices.pivot
        : { x: Math.round(f.w / 2), y: f.h };
      var sx = Math.round(wx / 2) * 2;
      var sy = Math.round(wy / 2) * 2;
      ctx.drawImage(
        pack.img,
        f.x, f.y, f.w, f.h,
        sx - pivot.x * 2, sy - pivot.y * 2, f.w * 2, f.h * 2
      );
      return true;
    }
  };
})();
