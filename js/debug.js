/* =====================================================================
 *  灰烬余火 · ASHES REMAIN
 *  debug.js —— 调试作弊菜单与控制台 API（离线开发与测试辅助）
 * ===================================================================== */
var S = (window.S = window.S || {});

(function () {
  'use strict';

  var PANEL = { x: 64, y: 40, w: 1152, h: 640 };
  var DERIVED_STATS = [
    { key: 'maxHp', label: '生命上限' },
    { key: 'maxStamina', label: '精力上限' },
    { key: 'staminaRegen', label: '精力回复' },
    { key: 'moveSpeed', label: '移动速度' },
    { key: 'guardSpeed', label: '举盾移速' },
    { key: 'attackSpeed', label: '攻击速度' },
    { key: 'attackPower', label: '攻击倍率' },
    { key: 'reachMul', label: '距离系数' },
    { key: 'arcMul', label: '扇角系数' },
    { key: 'attackDistance', label: '轻击距离' },
    { key: 'heavyAttackDistance', label: '重击距离' },
    { key: 'attackRange', label: '轻击张角' },
    { key: 'heavyAttackRange', label: '重击张角' },
    { key: 'sectorArea', label: '轻击扇区' },
    { key: 'heavySectorArea', label: '重击扇区' },
    { key: 'damageReduction', label: '伤害减免' },
    { key: 'poise', label: '强韧度' },
    { key: 'riposteMul', label: '处决倍率' },
    { key: 'statusBuildup', label: '异常积蓄' },
    { key: 'statusProcChance', label: '异常触发' }
  ];

  var KIND_LABELS = {
    all: '全部',
    passive: '被动',
    active: '主动',
    weapon: '武器',
    consumable: '消耗'
  };

  var KIND_TABS = ['all', 'passive', 'active', 'weapon', 'consumable'];
  var ATTR_ORDER = ['vigor', 'endurance', 'strength', 'dexterity', 'arcane'];
  var ATTR_NAMES = {
    vigor: '生命 VIG',
    endurance: '耐力 END',
    strength: '力量 STR',
    dexterity: '灵巧 DEX',
    arcane: '感应 ARC'
  };

  var uiState = {
    kindFilter: 'all',
    contentPage: 0,
    modsPage: 0,
    blessingAttrIdx: 0,
    lastMsg: '',
    buttons: [],
    toggledInKeydown: false
  };

  function getGame() {
    return S.Game || null;
  }

  function isInGameState(g) {
    if (!g) return false;
    return g.state === 'play' || g.state === 'paused';
  }

  function clearInputKey(code) {
    if (!S.Input) return;
    if (S.Input.pressed) delete S.Input.pressed[code];
    if (S.Input.keys) delete S.Input.keys[code];
    if (code === 'Escape') S.Input.anyPressed = false;
  }

  function formatModVal(stat, val) {
    if (typeof val !== 'number' || !isFinite(val)) return String(val);
    if (stat === 'damageReduction' || stat === 'statusProcChance') {
      return (val * 100).toFixed(1) + '%';
    }
    if (Math.abs(val - Math.round(val)) < 1e-6) return String(Math.round(val));
    return Number(val.toFixed(3)).toString();
  }

  function buildButtons() {
    var btns = [];
    var px = PANEL.x, py = PANEL.y, pw = PANEL.w, ph = PANEL.h;

    /* 关闭按钮 */
    btns.push({
      id: 'close',
      x: px + pw - 48,
      y: py + 12,
      w: 32,
      h: 32,
      label: '×',
      action: function () { S.Debug.setOpen(false); }
    });

    /* 种子快捷按钮 */
    var seedBtns = [
      { label: '#1001', val: 1001 },
      { label: '#2026', val: 2026 },
      { label: '#0', val: 0 },
      { label: '重随种子', val: null },
      { label: '输入种子', val: 'prompt' }
    ];
    var sx = px + 444;
    for (var si = 0; si < seedBtns.length; si++) {
      (function (sb, idx) {
        var bw = sb.val === 'prompt' || sb.val === null ? 84 : 62;
        btns.push({
          id: 'seed_' + idx,
          x: sx,
          y: py + 14,
          w: bw,
          h: 28,
          label: sb.label,
          action: function () {
            if (sb.val === 'prompt') {
              if (typeof window !== 'undefined' && typeof window.prompt === 'function') {
                var cur = S.Debug.seed();
                var input = window.prompt('请输入种子（数字或字符串，留空取消）：', String(cur));
                if (input !== null && input.trim() !== '') {
                  var nextSeed = S.Debug.seed(input.trim());
                  uiState.lastMsg = '已使用种子 #' + nextSeed + ' 重开';
                }
              }
            } else if (sb.val === null) {
              var g = getGame();
              var cls = (g && (g.selectedClassId || (g.run && g.run.classId))) || 'vagabond';
              if (g && g.startRun) {
                g.startRun(null, cls);
                uiState.lastMsg = '已重随新种子 #' + g.seed;
              }
            } else {
              var next = S.Debug.seed(sb.val);
              uiState.lastMsg = '已切换至种子 #' + next;
            }
          }
        });
        sx += bw + 8;
      })(seedBtns[si], si);
    }

    /* 渲染模式切换 & 三档视口预设按钮 */
    var curGame = getGame();
    var isPixelMode = !curGame || curGame.renderMode === 'pixel';
    btns.push({
      id: 'render_mode',
      x: px + 842,
      y: py + 14,
      w: 68,
      h: 28,
      label: isPixelMode ? '[F2] 像素' : '[F2] 矢量',
      isActive: isPixelMode,
      action: function () {
        var next = S.Debug.renderMode(isPixelMode ? 'vector' : 'pixel');
        uiState.lastMsg = '渲染模式已切换为：' + (next === 'pixel' ? '像素' : '矢量');
      }
    });
    var vpPresets = [
      { id: '512x288', label: '512', x: px + 916 },
      { id: '576x324', label: '576', x: px + 976 },
      { id: '640x360', label: '640', x: px + 1036 }
    ];
    for (var vi = 0; vi < vpPresets.length; vi++) {
      (function (vp) {
        btns.push({
          id: 'vp_' + vp.label,
          x: vp.x,
          y: py + 14,
          w: 54,
          h: 28,
          label: vp.label,
          isViewport: vp.id,
          action: function () {
            var res = S.Debug.viewport(vp.id);
            uiState.lastMsg = '可视区域已切换为：' + (res ? res.label : vp.id);
          }
        });
      })(vpPresets[vi]);
    }

    /* 快捷作弊按钮行 */
    var quick = [
      { id: 'souls', label: '+1000 魂', fn: function () { var t = S.Debug.souls(1000); uiState.lastMsg = '当前余魂：' + t; } },
      { id: 'heal', label: '回满血精', fn: function () { S.Debug.heal(); uiState.lastMsg = '已回满生命与精力'; } },
      { id: 'charge', label: '主动充满', fn: function () { uiState.lastMsg = S.Debug.charge() ? '主动道具已充满' : '当前未持有主动道具'; } },
      { id: 'clear', label: '清当前房', fn: function () { S.Debug.clearRoom(); uiState.lastMsg = '已清空当前房间敌人'; } },
      { id: 'tp_boss', label: '传 Boss 房', fn: function () { uiState.lastMsg = S.Debug.tp('boss') ? '已传送至 Boss 房' : '未找到 Boss 房'; } },
      { id: 'tp_shop', label: '传商店', fn: function () { uiState.lastMsg = S.Debug.tp('shop') ? '已传送至商店' : '未找到商店'; } },
      { id: 'tp_treasure', label: '传宝箱房', fn: function () { uiState.lastMsg = S.Debug.tp('treasure') ? '已传送至宝箱房' : '未找到宝箱房'; } },
      { id: 'tp_start', label: '传起始房', fn: function () { uiState.lastMsg = S.Debug.tp('start') ? '已传送至起始房' : '未找到起始房'; } }
    ];
    var qx = px + 24;
    var qy = py + 58;
    var qw = Math.floor((pw - 48 - 7 * 10) / 8);
    for (var qi = 0; qi < quick.length; qi++) {
      (function (q, idx) {
        btns.push({
          id: 'quick_' + q.id,
          x: qx + idx * (qw + 10),
          y: qy,
          w: qw,
          h: 32,
          label: q.label,
          action: q.fn
        });
      })(quick[qi], qi);
    }

    /* 赐福调试行（by = py + 96, h = 28） */
    var by = py + 96;
    var curAttr = ATTR_ORDER[uiState.blessingAttrIdx % ATTR_ORDER.length];
    btns.push({
      id: 'blessing_attr',
      x: px + 24,
      y: by,
      w: 136,
      h: 28,
      label: '属性：' + (ATTR_NAMES[curAttr] || curAttr),
      action: function () {
        uiState.blessingAttrIdx = (uiState.blessingAttrIdx + 1) % ATTR_ORDER.length;
        var nextAttr = ATTR_ORDER[uiState.blessingAttrIdx];
        uiState.lastMsg = '已选择赐福属性：' + (ATTR_NAMES[nextAttr] || nextAttr);
      }
    });
    btns.push({
      id: 'blessing_up',
      x: px + 168,
      y: by,
      w: 84,
      h: 28,
      label: '升一级',
      action: function () {
        var k = ATTR_ORDER[uiState.blessingAttrIdx % ATTR_ORDER.length];
        var res = S.Debug.levelUp(k, true);
        if (res && res.ok) {
          uiState.lastMsg = '免魂升级 ' + (ATTR_NAMES[k] || k) + ' ' + res.from + '→' + res.to + '（Lv.' + res.level + '）';
        } else {
          uiState.lastMsg = '升级失败（属性已达上限或无有效局）';
        }
      }
    });
    btns.push({
      id: 'blessing_reset',
      x: px + 260,
      y: by,
      w: 92,
      h: 28,
      label: '重置等级',
      action: function () {
        var res = S.Debug.resetLevel();
        if (res && res.ok) {
          uiState.lastMsg = '已重置为出身初始属性（Lv.1）';
        } else {
          uiState.lastMsg = '重置等级失败';
        }
      }
    });

    /* 左侧内容筛选标签 */
    var lx = px + 24;
    var tabY = py + 162;
    for (var ti = 0; ti < KIND_TABS.length; ti++) {
      (function (k, idx) {
        btns.push({
          id: 'tab_' + k,
          x: lx + idx * 74,
          y: tabY,
          w: 66,
          h: 24,
          label: KIND_LABELS[k] || k,
          isTab: k,
          action: function () {
            uiState.kindFilter = k;
            uiState.contentPage = 0;
          }
        });
      })(KIND_TABS[ti], ti);
    }

    /* 左侧内容分页按钮 */
    var pageY = py + ph - 48;
    btns.push({
      id: 'content_prev',
      x: lx,
      y: pageY,
      w: 84,
      h: 28,
      label: '上一页',
      action: function () {
        if (uiState.contentPage > 0) uiState.contentPage--;
      }
    });
    btns.push({
      id: 'content_next',
      x: lx + 94,
      y: pageY,
      w: 84,
      h: 28,
      label: '下一页',
      action: function () {
        uiState.contentPage++;
      }
    });

    /* 右侧修正明细分页按钮 */
    var rx = px + 624;
    btns.push({
      id: 'mods_prev',
      x: rx,
      y: pageY,
      w: 68,
      h: 28,
      label: '上一页',
      action: function () {
        if (uiState.modsPage > 0) uiState.modsPage--;
      }
    });
    btns.push({
      id: 'mods_next',
      x: rx + 76,
      y: pageY,
      w: 68,
      h: 28,
      label: '下一页',
      action: function () {
        uiState.modsPage++;
      }
    });

    return btns;
  }

  function getFilteredContent() {
    var kind = uiState.kindFilter === 'all' ? null : uiState.kindFilter;
    return S.Debug.listContent(kind);
  }

  S.Debug = {
    open: false,
    _justClosedFrame: false,

    toggle: function () {
      return this.setOpen(!this.open);
    },

    setOpen: function (v) {
      var next = !!v;
      var wasOpen = !!this.open;
      var g = getGame();
      if (next && g && !g.player && !g.run && !isInGameState(g)) {
        return false;
      }
      this.open = next;
      if (next) {
        this._justClosedFrame = false;
      } else if (wasOpen) {
        this._justClosedFrame = true;
      }
      if (S.Input) {
        S.Input.wheelDelta = 0;
        clearInputKey('Escape');
        clearInputKey('Backquote');
        if (!next) {
          clearInputKey('KeyR');
          clearInputKey('KeyF');
          if (S.Input.mouse) {
            S.Input.mouse.leftHit = false;
            S.Input.mouse.rightHit = false;
          }
        }
      }
      if (g && g.clearHitstopBuf) g.clearHitstopBuf();
      if (S.Audio && S.Audio.ui) S.Audio.ui();
      return this.open;
    },

    pollToggle: function () {
      if (this.open && S.Input && S.Input.justPressed && S.Input.justPressed('Escape')) {
        this.setOpen(false);
        clearInputKey('Escape');
        return;
      }
      if (typeof window !== 'undefined' && window.__SOULS_TEST__) return;
      if (uiState.toggledInKeydown) {
        uiState.toggledInKeydown = false;
        clearInputKey('Backquote');
        return;
      }
      if (S.Input && S.Input.justPressed && S.Input.justPressed('Backquote')) {
        var g = getGame();
        if (isInGameState(g) || this.open) {
          this.toggle();
          clearInputKey('Backquote');
        }
      }
    },

    give: function (id) {
      var g = getGame();
      if (!g || !g.run || typeof g.run.addItem !== 'function') return false;
      if (!S.Content || !S.Content.get(id)) return false;
      return !!g.run.addItem(id);
    },

    remove: function (id) {
      var g = getGame();
      if (!g || !g.run || typeof g.run.removeItem !== 'function') return false;
      return !!g.run.removeItem(id);
    },

    souls: function (n) {
      var g = getGame();
      if (!g) return 0;
      var amt = (n === undefined || n === null) ? 1000 : Number(n);
      if (!isFinite(amt)) amt = 1000;
      if (amt > 0 && typeof g.addSouls === 'function') {
        return g.addSouls(amt, 'debug');
      }
      if (amt < 0) {
        g.souls = Math.max(0, (g.souls || 0) + amt);
      }
      return g.souls || 0;
    },

    heal: function () {
      var g = getGame();
      var p = g && g.player;
      if (!p) return false;
      p.dead = false;
      p.hp = p.hpMax;
      p.st = p.stMax;
      p.hurtFlash = 0;
      if (g) g.hpGhost = p.hp;
      return true;
    },

    charge: function () {
      var g = getGame();
      var run = g && g.run;
      if (!run || !run.active || !run.active.id || !S.Content) return false;
      var def = S.Content.get(run.active.id);
      if (!def) return false;
      run.active.charge = def.charge !== undefined ? def.charge : 0;
      return true;
    },

    tp: function (roomType) {
      var g = getGame();
      var W = S.World;
      if (!g || !g.player || !W || !Array.isArray(W.rooms)) return null;

      var want = roomType || 'boss';
      var target = null;
      if (want === 'boss') target = W.bossRoom;
      else if (want === 'shop') target = W.shopRoom;
      else if (want === 'treasure') target = W.treasureRoom;
      else if (want === 'start') target = W.startRoom;

      if (!target) {
        for (var i = 0; i < W.rooms.length; i++) {
          if (W.rooms[i].type === want) { target = W.rooms[i]; break; }
        }
      }
      if (!target) return null;

      W.unsealAll();
      g.sealedRoom = null;

      var p = g.player;
      p.x = target.cx;
      p.y = target.cy;
      p.vx = 0;
      p.vy = 0;
      if (W.eject) W.eject(p);

      g.currentRoom = target;
      target.visited = true;
      if (typeof g.enterRoom === 'function') g.enterRoom(target);
      if (S.Camera && S.Camera.snap) S.Camera.snap(p.x, p.y, g.bounds());

      if (S.Events) {
        S.Events.emit('roomEnter', {
          run: g.run,
          room: target,
          floor: g.floor,
          biomeId: g.biomeId,
          firstVisit: false
        });
      }
      return target;
    },

    clearRoom: function () {
      var g = getGame();
      var W = S.World;
      if (!g) return false;

      var room = g.currentRoom || (g.player && W && W.roomAt ? W.roomAt(g.player.x, g.player.y) : null);
      var clearedEnemies = 0;
      var clearedBoss = false;

      if (Array.isArray(g.enemies)) {
        for (var i = 0; i < g.enemies.length; i++) {
          var e = g.enemies[i];
          if (!e || e.dead) continue;
          if (!room || e.room === room) {
            e.hp = 0;
            if (typeof e.die === 'function') {
              e.die(g);
            } else {
              e.dead = true;
              e.state = 'dead';
              if (typeof g.onEnemyKilled === 'function') g.onEnemyKilled(e);
            }
            clearedEnemies++;
          }
        }
      }

      if (g.boss && !g.boss.dead && (g.bossActive || (W && room && room === W.bossRoom))) {
        if (g.boss.members) {
          for (var dmi = 0; dmi < g.boss.members.length; dmi++) {
            var dmem = g.boss.members[dmi];
            if (dmem.dead) continue;
            dmem.active = true;
            dmem.hp = 0;
            dmem.takeDamage(1, 0, dmem.x, dmem.y, {});
          }
        } else if (typeof g.boss.die === 'function') {
          g.boss.hp = 0;
          g.boss.die(g);
        } else {
          g.boss.hp = 0;
          g.boss.dead = true;
          g.boss.state = 'dead';
          if (typeof g.onBossKilled === 'function') g.onBossKilled(g.boss);
        }
        clearedBoss = true;
      }

      if (W && W.unsealAll) W.unsealAll();
      g.sealedRoom = null;

      if (room && room.type === 'normal' && !room.cleared) {
        room.cleared = true;
        if (S.Events) {
          S.Events.emit('roomClear', {
            run: g.run,
            room: room,
            floor: g.floor,
            biomeId: g.biomeId
          });
        }
      }

      return { enemies: clearedEnemies, boss: clearedBoss };
    },

    seed: function (n) {
      var g = getGame();
      if (!g) return 0;
      if (n === undefined || n === null || n === '') {
        return g.seed;
      }
      var cls = g.selectedClassId || (g.run && g.run.classId) || 'vagabond';
      if (typeof g.startRun === 'function') {
        g.startRun(null, cls, n);
      }
      return g.seed;
    },

    renderMode: function (m) {
      var g = getGame();
      if (!g) return 'vector';
      if (m === 'pixel' || m === 'vector') {
        if (g.setRenderMode) return g.setRenderMode(m);
        g.renderMode = m;
      }
      return g.renderMode || 'vector';
    },

    viewport: function (v) {
      var g = getGame();
      if (!g) return null;
      if (typeof v === 'string' && v) {
        if (v === '512') v = '512x288';
        else if (v === '576') v = '576x324';
        else if (v === '640') v = '640x360';
        if (g.setViewport) return g.setViewport(v);
      }
      return g.getViewport ? g.getViewport() : null;
    },

    mods: function (stat) {
      var g = getGame();
      var run = (g && g.run) ? g.run : undefined;
      if (!S.Mods || typeof S.Mods.explain !== 'function') {
        return stat ? null : [];
      }
      if (typeof stat === 'string' && stat) {
        return S.Mods.explain(stat, run);
      }
      var out = [];
      for (var i = 0; i < DERIVED_STATS.length; i++) {
        var meta = DERIVED_STATS[i];
        var exp = S.Mods.explain(meta.key, run);
        if (exp) {
          exp.label = meta.label;
          out.push(exp);
        }
      }
      return out;
    },

    listContent: function (kind) {
      if (!S.Content || typeof S.Content.list !== 'function') return [];
      return S.Content.list(kind);
    },

    levelUp: function (attrKey, free) {
      if (attrKey === undefined || attrKey === null || attrKey === '') attrKey = 'vigor';
      var isFree = (free === undefined) ? true : !!free;
      var g = getGame();
      var run = g && g.run;
      if (!run || !run.baseAttrs) return false;

      if (!isFree) {
        if (S.Blessing && typeof S.Blessing.levelUp === 'function') {
          return S.Blessing.levelUp(run, attrKey);
        }
        return false;
      }

      var order = (S.ATTRIBUTES && Array.isArray(S.ATTRIBUTES.ORDER)) ? S.ATTRIBUTES.ORDER : ATTR_ORDER;
      if (typeof attrKey !== 'string' || order.indexOf(attrKey) < 0) return false;

      var cap = (S.Blessing && S.Blessing.CONFIG && typeof S.Blessing.CONFIG.attrCap === 'number')
        ? S.Blessing.CONFIG.attrCap
        : 99;
      var rawVal = Number(run.baseAttrs[attrKey]);
      var from = isFinite(rawVal) ? Math.max(1, Math.round(rawVal)) : 10;
      if (from >= cap) return false;

      var to = from + 1;
      run.baseAttrs[attrKey] = to;
      var curLv = (typeof run.level === 'number' && isFinite(run.level)) ? Math.max(1, Math.floor(run.level)) : 1;
      run.level = curLv + 1;

      if (g.player) {
        g.player.attrs = S.Stats ? S.Stats.sanitizeAttrs(run.baseAttrs) : Object.assign({}, run.baseAttrs);
        if (typeof g.player.recalcStats === 'function') g.player.recalcStats();
      }
      if (S.Events) {
        S.Events.emit('levelUp', {
          run: run,
          attr: attrKey,
          from: from,
          to: to,
          level: run.level,
          cost: 0
        });
      }
      return { ok: true, attr: attrKey, from: from, to: to, level: run.level, cost: 0 };
    },

    resetLevel: function () {
      var g = getGame();
      var run = g && g.run;
      if (!run || !run.baseAttrs) return false;

      var cls = (S.CLASSES && S.CLASSES.get) ? S.CLASSES.get(run.classId || g.selectedClassId) : null;
      var base = cls && cls.attrs ? cls.attrs : { vigor: 10, endurance: 10, strength: 10, dexterity: 10, arcane: 10 };
      run.baseAttrs = S.Stats ? S.Stats.sanitizeAttrs(base) : Object.assign({}, base);
      run.level = 1;

      if (g.player) {
        g.player.attrs = S.Stats ? S.Stats.sanitizeAttrs(run.baseAttrs) : Object.assign({}, run.baseAttrs);
        if (typeof g.player.recalcStats === 'function') g.player.recalcStats();
      }
      return { ok: true, level: run.level, baseAttrs: Object.assign({}, run.baseAttrs) };
    },

    update: function (dt, game) {
      if (!this.open) return;
      var inp = S.Input;
      if (!inp) return;

      if (inp.justPressed && inp.justPressed('Escape')) {
        this.setOpen(false);
        clearInputKey('Escape');
        return;
      }

      if (!inp.mouse || !inp.mouse.leftHit) return;

      var mx = inp.mouse.x, my = inp.mouse.y;
      var btns = buildButtons();
      var i, b;

      for (i = 0; i < btns.length; i++) {
        b = btns[i];
        if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
          b.action();
          if (S.Audio && S.Audio.ui) S.Audio.ui();
          return;
        }
      }

      /* 左侧内容条目 [获得]/[移除] 按钮点击判定 */
      var entries = getFilteredContent();
      var pageSize = 6;
      var totalPages = Math.max(1, Math.ceil(entries.length / pageSize));
      if (uiState.contentPage >= totalPages) uiState.contentPage = totalPages - 1;
      var startIdx = uiState.contentPage * pageSize;
      var lx = PANEL.x + 24;
      var listY = PANEL.y + 196;
      var rowH = 58;

      for (i = 0; i < pageSize && startIdx + i < entries.length; i++) {
        var item = entries[startIdx + i];
        var ry = listY + i * rowH;
        var giveRect = { x: lx + 432, y: ry + 13, w: 60, h: 28 };
        var remRect = { x: lx + 500, y: ry + 13, w: 60, h: 28 };

        if (mx >= giveRect.x && mx <= giveRect.x + giveRect.w && my >= giveRect.y && my <= giveRect.y + giveRect.h) {
          var okGive = this.give(item.id);
          uiState.lastMsg = okGive ? ('已给予：' + item.name.zh) : ('无法给予：' + item.name.zh);
          if (S.Audio && S.Audio.ui) S.Audio.ui();
          return;
        }
        if (mx >= remRect.x && mx <= remRect.x + remRect.w && my >= remRect.y && my <= remRect.y + remRect.h) {
          var okRem = this.remove(item.id);
          uiState.lastMsg = okRem ? ('已移除：' + item.name.zh) : ('未持有：' + item.name.zh);
          if (S.Audio && S.Audio.ui) S.Audio.ui();
          return;
        }
      }

      /* 校验右侧修正页码上限 */
      var modList = this.mods();
      var modPageSize = 9;
      var modTotalPages = Math.max(1, Math.ceil(modList.length / modPageSize));
      if (uiState.modsPage >= modTotalPages) uiState.modsPage = modTotalPages - 1;

      /* 点击面板外关闭 */
      if (mx < PANEL.x || mx > PANEL.x + PANEL.w || my < PANEL.y || my > PANEL.y + PANEL.h) {
        this.setOpen(false);
      }
    },

    draw: function (ctx, game) {
      if (!ctx) return;
      game = game || getGame();
      var px = PANEL.x, py = PANEL.y, pw = PANEL.w, ph = PANEL.h;
      var mx = (S.Input && S.Input.mouse) ? S.Input.mouse.x : -1;
      var my = (S.Input && S.Input.mouse) ? S.Input.mouse.y : -1;
      var i;

      ctx.save();
      ctx.fillStyle = 'rgba(3,4,8,0.78)';
      ctx.fillRect(0, 0, S.W, S.H);

      if (S.drawFiligreeFrame) {
        S.drawFiligreeFrame(ctx, px, py, pw, ph, {
          bg: 'rgba(10,11,16,0.96)',
          border: 'rgba(218,188,132,0.68)',
          inner: 'rgba(255,236,196,0.10)',
          corner: '#ecd094',
          diamond: 4.5,
          r: 8
        });
      } else {
        ctx.fillStyle = 'rgba(10,11,16,0.96)';
        ctx.fillRect(px, py, pw, ph);
      }

      /* 标题与当前种子 */
      ctx.textAlign = 'left';
      ctx.font = '600 22px ' + (S.SERIF || 'serif');
      ctx.fillStyle = '#ead8b4';
      var titleText = '调试作弊菜单 · DEBUG';
      ctx.fillText(titleText, px + 24, py + 35);
      var titleW = ctx.measureText(titleText).width;

      var curSeed = game ? (game.seed >>> 0) : 0;
      ctx.font = '14px ' + (S.UI_FONT || 'serif');
      ctx.fillStyle = '#d4be8e';
      var seedX = Math.max(px + 290, px + 24 + Math.ceil(titleW) + 18);
      ctx.fillText('种子 #' + curSeed, seedX, py + 34);

      /* 绘制按钮 */
      var btns = buildButtons();
      var entries = getFilteredContent();
      var pageSize = 6;
      var totalPages = Math.max(1, Math.ceil(entries.length / pageSize));
      if (uiState.contentPage >= totalPages) uiState.contentPage = totalPages - 1;

      var modList = this.mods();
      var modPageSize = 9;
      var modTotalPages = Math.max(1, Math.ceil(modList.length / modPageSize));
      if (uiState.modsPage >= modTotalPages) uiState.modsPage = modTotalPages - 1;

      for (i = 0; i < btns.length; i++) {
        var b = btns[i];
        var hover = mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h;
        var activeTab = (b.isTab && uiState.kindFilter === b.isTab) ||
          (b.isViewport && game && game.viewportId === b.isViewport) ||
          !!b.isActive;
        if (S.drawFiligreeFrame) {
          S.drawFiligreeFrame(ctx, b.x, b.y, b.w, b.h, {
            bg: activeTab ? 'rgba(54,42,24,0.94)' : (hover ? 'rgba(40,34,24,0.92)' : 'rgba(16,17,24,0.88)'),
            border: (activeTab || hover) ? 'rgba(232,198,136,0.78)' : 'rgba(182,164,132,0.38)',
            corner: (activeTab || hover) ? '#ffe8b4' : 'rgba(196,178,138,0.5)',
            diamond: 1.8,
            r: 4
          });
        } else {
          ctx.fillStyle = hover ? '#332b1c' : '#181922';
          ctx.fillRect(b.x, b.y, b.w, b.h);
        }
        ctx.textAlign = 'center';
        ctx.font = (b.id === 'close' ? '600 18px ' : '600 13px ') + (S.UI_FONT || 'serif');
        ctx.fillStyle = (activeTab || hover) ? '#ffefc8' : '#d6c8ac';
        ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 5);
      }

      /* 赐福调试行右侧：当前等级与操作回执 */
      var run = game && game.run ? game.run : null;
      var curLv = (run && run.level) ? run.level : 1;
      ctx.textAlign = 'left';
      ctx.font = '13px ' + (S.UI_FONT || 'serif');
      ctx.fillStyle = uiState.lastMsg ? '#f4d694' : 'rgba(196,182,154,0.82)';
      var statusHint = '当前 Lv.' + curLv + (uiState.lastMsg ? (' · ' + uiState.lastMsg) : ' · 点击「升一级」免魂升级，或「重置等级」还原出身点数');
      ctx.fillText(statusHint, px + 368, py + 115);

      /* 顶部分隔线 */
      ctx.strokeStyle = 'rgba(206,184,136,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + 20, py + 132);
      ctx.lineTo(px + pw - 20, py + 132);
      ctx.stroke();

      /* 左栏：已注册内容列表 */
      var lx = px + 24;
      ctx.textAlign = 'left';
      ctx.font = '600 15px ' + (S.SERIF || 'serif');
      ctx.fillStyle = '#dfca9f';
      ctx.fillText('已注册内容（' + entries.length + ' 项）', lx, py + 150);

      var listY = py + 196;
      var rowH = 58;
      var startIdx = uiState.contentPage * pageSize;

      for (i = 0; i < pageSize && startIdx + i < entries.length; i++) {
        var item = entries[startIdx + i];
        var ry = listY + i * rowH;
        var heldCnt = (run && run.itemCount) ? run.itemCount(item.id) : 0;

        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.015)';
        ctx.fillRect(lx, ry, 568, rowH - 6);
        ctx.strokeStyle = heldCnt > 0 ? 'rgba(136,212,255,0.42)' : 'rgba(196,174,132,0.18)';
        ctx.strokeRect(lx + 0.5, ry + 0.5, 567, rowH - 7);

        ctx.textAlign = 'left';
        ctx.font = '600 15px ' + (S.SERIF || 'serif');
        ctx.fillStyle = heldCnt > 0 ? '#a8e2ff' : '#f0e2c4';
        var titleStr = item.name.zh + (heldCnt > 0 ? (' [已持有 ×' + heldCnt + ']') : '');
        ctx.fillText(titleStr, lx + 12, ry + 22);

        ctx.font = '12px ' + (S.UI_FONT || 'serif');
        ctx.fillStyle = 'rgba(196,184,162,0.78)';
        var tagsTxt = (item.tags && item.tags.length) ? ('tags:[' + item.tags.join(',') + ']') : 'tags:[]';
        var kindTxt = KIND_LABELS[item.kind] || item.kind;
        ctx.fillText('id: ' + item.id + ' · 类型: ' + kindTxt + ' · ' + tagsTxt, lx + 12, ry + 42);

        /* 获得按钮 */
        var gx = lx + 432, gy = ry + 13, gw = 60, gh = 28;
        var gHover = mx >= gx && mx <= gx + gw && my >= gy && my <= gy + gh;
        ctx.fillStyle = gHover ? 'rgba(46,78,52,0.92)' : 'rgba(26,44,30,0.85)';
        ctx.fillRect(gx, gy, gw, gh);
        ctx.strokeStyle = gHover ? '#aee6b6' : 'rgba(134,196,144,0.5)';
        ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
        ctx.textAlign = 'center';
        ctx.font = '600 13px ' + (S.UI_FONT || 'serif');
        ctx.fillStyle = '#dcf8e0';
        ctx.fillText('获得', gx + gw / 2, gy + 19);

        /* 移除按钮 */
        var rbx = lx + 500, rby = ry + 13, rbw = 60, rbh = 28;
        var rHover = mx >= rbx && mx <= rbx + rbw && my >= rby && my <= rby + rbh;
        ctx.fillStyle = rHover ? 'rgba(88,36,32,0.92)' : 'rgba(48,22,22,0.85)';
        ctx.fillRect(rbx, rby, rbw, rbh);
        ctx.strokeStyle = rHover ? '#f4a89e' : 'rgba(196,120,112,0.5)';
        ctx.strokeRect(rbx + 0.5, rby + 0.5, rbw - 1, rbh - 1);
        ctx.fillStyle = '#f8dcd8';
        ctx.fillText('移除', rbx + rbw / 2, rby + 19);
      }

      ctx.textAlign = 'left';
      ctx.font = '13px ' + (S.UI_FONT || 'serif');
      ctx.fillStyle = 'rgba(196,182,154,0.8)';
      ctx.fillText('第 ' + (uiState.contentPage + 1) + ' / ' + totalPages + ' 页', lx + 192, py + ph - 29);

      /* 中缝线 */
      var divX = px + 606;
      ctx.strokeStyle = 'rgba(206,184,136,0.22)';
      ctx.beginPath();
      ctx.moveTo(divX, py + 142);
      ctx.lineTo(divX, py + ph - 20);
      ctx.stroke();

      /* 右栏：数值修正明细 */
      var rx = px + 624;
      ctx.font = '600 15px ' + (S.SERIF || 'serif');
      ctx.fillStyle = '#dfca9f';
      ctx.fillText('数值修正与来源明细（S.Mods.explain）', rx, py + 150);

      var mStart = uiState.modsPage * modPageSize;
      var modY = py + 174;
      var modRowH = 42;
      for (i = 0; i < modPageSize && mStart + i < modList.length; i++) {
        var m = modList[mStart + i];
        var my2 = modY + i * modRowH;

        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.015)';
        ctx.fillRect(rx, my2, 504, modRowH - 4);

        ctx.textAlign = 'left';
        ctx.font = '600 13px ' + (S.UI_FONT || 'serif');
        ctx.fillStyle = '#e8dac0';
        ctx.fillText(m.label + ' (' + m.stat + ')', rx + 8, my2 + 16);

        ctx.textAlign = 'right';
        ctx.font = '600 13px ' + (S.SERIF || 'serif');
        ctx.fillStyle = m.delta !== 0 ? '#9be0ff' : '#d4c6a8';
        var valStr = formatModVal(m.stat, m.base) + ' → ' + formatModVal(m.stat, m.final);
        if (m.capped) valStr += ' [上限]';
        ctx.fillText(valStr, rx + 496, my2 + 16);

        ctx.textAlign = 'left';
        ctx.font = '11px ' + (S.UI_FONT || 'serif');
        if (m.entries && m.entries.length) {
          var srcParts = [];
          for (var ei = 0; ei < m.entries.length; ei++) {
            var en = m.entries[ei];
            srcParts.push(en.source + '(' + en.op + ':' + en.value + ')');
          }
          ctx.fillStyle = 'rgba(148,216,255,0.88)';
          ctx.fillText('来源: ' + srcParts.join('，'), rx + 8, my2 + 32);
        } else {
          ctx.fillStyle = 'rgba(176,164,142,0.58)';
          ctx.fillText('来源: 无外部修正', rx + 8, my2 + 32);
        }
      }

      ctx.textAlign = 'left';
      ctx.font = '13px ' + (S.UI_FONT || 'serif');
      ctx.fillStyle = 'rgba(196,182,154,0.8)';
      ctx.fillText('第 ' + (uiState.modsPage + 1) + ' / ' + modTotalPages + ' 页', rx + 154, py + ph - 29);

      /* 底部右侧精简关闭提示 */
      ctx.textAlign = 'right';
      ctx.font = '13px ' + (S.UI_FONT || 'serif');
      ctx.fillStyle = 'rgba(176,164,142,0.68)';
      ctx.fillText('按 ` / Esc 关闭（冻结战斗与计时）', px + pw - 24, py + ph - 29);

      ctx.restore();
      ctx.textAlign = 'left';
    }
  };

  /* 在非无头测试模式下绑定反引号键开关与 Esc 优先关闭拦截 */
  if (typeof window !== 'undefined' && !window.__SOULS_TEST__ && window.addEventListener) {
    window.addEventListener('keydown', function (e) {
      var isBackquote = (e.code === 'Backquote' || e.key === '`');
      var isEsc = (e.code === 'Escape' || e.key === 'Escape');

      if (isBackquote && !e.repeat) {
        var g = getGame();
        if (isInGameState(g) || S.Debug.open) {
          S.Debug.toggle();
          uiState.toggledInKeydown = true;
          clearInputKey('Backquote');
          e.preventDefault();
          if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        }
        return;
      }

      if (isEsc && S.Debug.open) {
        S.Debug.setOpen(false);
        clearInputKey('Escape');
        e.preventDefault();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      }
    }, true);
  }
})();
