/* =====================================================================
 *  灰烬余火 · ASHES REMAIN
 *  effects.js —— 数值修正管线（S.Mods）/ 事件总线（S.Events）/ 局状态（S.Run）
 *
 *  =====================================================================
 *  事件总线（S.Events）16 个核心事件 + 受击前置拦截钩子清单与载荷说明：
 *
 *  1. runStart
 *     触发时机：S.Game.startRun 开局初始化完成、进入首层后触发。
 *     载荷：{ run, seed, classId, biomeId, floor }
 *
 *  2. floorEnter
 *     触发时机：S.Game.enterFloor 生成楼层与实体后触发（含首层与跨层）。
 *     载荷：{ run, floor, biomeId, isSecret, fresh }
 *
 *  3. roomEnter
 *     触发时机：S.Game.update 玩家切换进入新房间（room && room !== currentRoom）时触发。
 *     载荷：{ run, room, floor, biomeId, firstVisit }
 *
 *  4. roomClear
 *     触发时机：S.Game.onEnemyKilled 普通战斗房最后一名敌人死亡且 !room.cleared 时触发一次。
 *     载荷：{ run, room, floor, biomeId }
 *
 *  5. enemyHit
 *     触发时机：S.Enemy.takeDamage / S.Boss.takeDamage 敌人受击扣血时触发。
 *     载荷：{ run, enemy, dmg, poiseDmg, riposte, isBoss, player }
 *
 *  6. enemyKill
 *     触发时机：S.Game.onEnemyKilled 普通敌人死亡结算时触发。
 *     载荷：{ run, enemy, souls, x, y }
 *
 *  7. bossKill
 *     触发时机：S.Game.onBossKilled 灰烬之王死亡结算时触发。
 *     载荷：{ run, boss, souls, biomeId, floor }
 *
 *  8. playerHurt
 *     触发时机：S.Player.takeDamage 实际扣血（dmg > 0）后触发（含致死命中，位于 this.die() 之前）。
 *     载荷：{ run, player, dmg, rawDmg, source, blocked, unblockable, heavy }
 *
 *  9. playerBlock
 *     触发时机：S.Player.takeDamage 举盾格挡或体力不足破防分支均会触发。
 *     载荷：{ run, player, dmg, staminaCost, guardBreak, source }
 *
 *  10. playerParry
 *     触发时机：S.Game.onParry 弹反成功时触发。
 *     载荷：{ run, player, source }
 *
 *  11. playerRoll
 *     触发时机：S.Player.startRoll 玩家起手翻滚时触发。
 *     载荷：{ run, player, dir }
 *
 *  12. riposte
 *     触发时机：S.Player.updateRiposte 处决命中目标瞬间触发。
 *     载荷：{ run, player, target, dmg }
 *
 *  13. itemGain
 *     触发时机：S.Run.prototype.addItem 成功获得或叠加道具/武器/主动/消耗品时触发。
 *     载荷：{ run, id, def, count, kind }
 *
 *  14. itemLose
 *     触发时机：S.Run.prototype.removeItem 移除或消耗道具导致数量减少/归零时触发。
 *     载荷：{ run, id, def, count, kind }
 *
 *  15. activeUse
 *     触发时机：S.Run.prototype.useActive 主动道具满充能施放成功、充能清零后触发。
 *     载荷：{ run, player, id, def, result }
 *
 * 16. soulsGain
 *     触发时机：S.Game.addSouls / S.Run.addSouls 增加余魂时触发（杀敌、杀 Boss、弹反、灵魂台座、调试加魂等）。
 *     载荷：{ run, amount, total, source }
 *
 * 17. levelUp
 *     触发时机：S.Blessing.levelUp / applyBatch 每升 1 级触发。
 *     载荷：{ run, attr, from, to, level, cost }
 *
 * 18. soulsSpend
 *     触发时机：S.Run.prototype.spendSouls 成功扣除余魂后触发。
 *     载荷：{ run, amount, total, reason }
 *
 * 19. consumableUse
 *     触发时机：S.Run.prototype.useConsumable 消耗品生效并扣除库存后触发。
 *     载荷：{ run, player, id, def, remaining }
 *
 *
 *  [前置受击拦截钩子] beforePlayerHurt
 *     触发时机：S.Player.takeDamage 判定死亡与无敌帧之后、弹反与格挡之前触发。
 *     载荷：{ run, player, dmg, sx, sy, from, opt, prevented: false }
 *     说明：监听函数可将 payload.prevented 设为 true 以免除本次伤害并中断后续受击流程。
 * ===================================================================== */
var S = (window.S = window.S || {});

(function () {
  'use strict';

  /* =====================================================================
   *  事件总线：S.Events
   * ===================================================================== */
  var listeners = Object.create(null);

  S.Events = {
    on: function (event, fn, tag) {
      if (typeof event !== 'string' || !event || typeof fn !== 'function') {
        return function () {};
      }
      if (!listeners[event]) listeners[event] = [];
      var entry = { fn: fn, tag: tag || null };
      listeners[event].push(entry);

      return function unsubscribe() {
        var list = listeners[event];
        if (!list) return;
        var idx = list.indexOf(entry);
        if (idx >= 0) list.splice(idx, 1);
        if (!list.length) delete listeners[event];
      };
    },

    off: function (event, fn) {
      if (typeof event !== 'string' || !listeners[event]) return;
      var list = listeners[event];
      for (var i = list.length - 1; i >= 0; i--) {
        if (list[i].fn === fn) list.splice(i, 1);
      }
      if (!list.length) delete listeners[event];
    },

    offByTag: function (tag) {
      if (!tag) return;
      for (var ev in listeners) {
        if (!Object.prototype.hasOwnProperty.call(listeners, ev)) continue;
        var list = listeners[ev];
        for (var i = list.length - 1; i >= 0; i--) {
          if (list[i].tag === tag) list.splice(i, 1);
        }
        if (!list.length) delete listeners[ev];
      }
    },

    offByTagPrefix: function (prefix) {
      if (typeof prefix !== 'string' || !prefix) return;
      for (var ev in listeners) {
        if (!Object.prototype.hasOwnProperty.call(listeners, ev)) continue;
        var list = listeners[ev];
        for (var i = list.length - 1; i >= 0; i--) {
          if (typeof list[i].tag === 'string' && list[i].tag.indexOf(prefix) === 0) {
            list.splice(i, 1);
          }
        }
        if (!list.length) delete listeners[ev];
      }
    },

    emit: function (event, payload) {
      var list = listeners[event];
      if (!list || !list.length) return payload;
      var snapshot = list.slice();
      for (var i = 0; i < snapshot.length; i++) {
        snapshot[i].fn(payload);
      }
      return payload;
    },

    clear: function (eventOrTag) {
      if (eventOrTag === undefined || eventOrTag === null) {
        listeners = Object.create(null);
        return;
      }
      if (listeners[eventOrTag]) delete listeners[eventOrTag];
      this.offByTag(eventOrTag);
    },

    clearRun: function () {
      for (var ev in listeners) {
        if (!Object.prototype.hasOwnProperty.call(listeners, ev)) continue;
        var list = listeners[ev];
        for (var i = list.length - 1; i >= 0; i--) {
          if (list[i].tag !== 'global') list.splice(i, 1);
        }
        if (!list.length) delete listeners[ev];
      }
    },

    listenerCount: function (event) {
      if (event !== undefined && event !== null) {
        return listeners[event] ? listeners[event].length : 0;
      }
      var total = 0;
      for (var ev in listeners) {
        if (Object.prototype.hasOwnProperty.call(listeners, ev)) {
          total += listeners[ev].length;
        }
      }
      return total;
    }
  };

  /* =====================================================================
   *  数值修正管线：S.Mods
   * ===================================================================== */
  var INT_STATS = {
    maxHp: 1,
    maxStamina: 1,
    moveSpeed: 1,
    guardSpeed: 1,
    attackDistance: 1,
    heavyAttackDistance: 1,
    poise: 1
  };

  function cloneBaseStats(baseStats) {
    var out = {};
    if (!baseStats) return out;
    for (var k in baseStats) {
      if (!Object.prototype.hasOwnProperty.call(baseStats, k)) continue;
      if (k === 'attrs' && baseStats.attrs && typeof baseStats.attrs === 'object') {
        var aCopy = {};
        for (var ak in baseStats.attrs) {
          if (Object.prototype.hasOwnProperty.call(baseStats.attrs, ak)) {
            aCopy[ak] = baseStats.attrs[ak];
          }
        }
        out.attrs = aCopy;
      } else {
        out[k] = baseStats[k];
      }
    }
    return out;
  }

  function cleanDelta(finalVal, baseVal) {
    var d = finalVal - baseVal;
    return d === 0 ? 0 : +d.toFixed(6);
  }

  function pushDefModifiers(out, def, repeat, fallbackSource) {
    if (!def || !Array.isArray(def.modifiers) || !def.modifiers.length) return;
    var src = (def.name && def.name.zh) ? def.name.zh : (def.id || fallbackSource || '未知来源');
    var count = repeat || 1;
    for (var c = 0; c < count; c++) {
      for (var i = 0; i < def.modifiers.length; i++) {
        var m = def.modifiers[i];
        out.push({
          stat: m.stat,
          op: m.op,
          value: m.value,
          source: src
        });
      }
    }
  }

  S.Mods = {
    /* 待负责人调整：衍生数值钳制上下限占位表 */
    CAPS: {
      maxHp: { min: 1, max: 9999 },
      maxStamina: { min: 10, max: 999 },
      staminaRegen: { min: 1, max: 200 },
      moveSpeed: { min: 60, max: 520 },
      guardSpeed: { min: 20, max: 300 },
      attackSpeed: { min: 0.4, max: 3.0 },
      attackPower: { min: 0.1, max: 10.0 },
      reachMul: { min: 0.5, max: 2.5 },
      arcMul: { min: 0.5, max: 2.5 },
      attackDistance: { min: 30, max: 360 },
      heavyAttackDistance: { min: 40, max: 450 },
      attackRange: { min: 0.4, max: S.TAU },
      heavyAttackRange: { min: 0.4, max: S.TAU },
      damageReduction: { min: 0, max: 0.80 },
      poise: { min: 1, max: 500 },
      riposteMul: { min: 0.5, max: 5.0 },
      statusBuildup: { min: 0, max: 500 },
      statusProcChance: { min: 0.01, max: 0.95 }
    },

    _lastResult: null,
    _lastBase: null,

    collectFromRun: function (run) {
      var list = [];
      if (!run || !S.Content) return list;

      var i;
      if (Array.isArray(run.passives)) {
        for (i = 0; i < run.passives.length; i++) {
          var p = run.passives[i];
          if (!p || !p.id || !(p.count > 0)) continue;
          pushDefModifiers(list, S.Content.get(p.id), p.count, p.id);
        }
      }

      if (run.active && run.active.id) {
        pushDefModifiers(list, S.Content.get(run.active.id), 1, run.active.id);
      }

      var weaponId = run.equippedWeapon || S.Content.DEFAULT_WEAPON_ID;
      if (weaponId) {
        pushDefModifiers(list, S.Content.get(weaponId), 1, weaponId);
      }

      return list;
    },

    apply: function (baseStats, modifiers) {
      var stats = cloneBaseStats(baseStats);
      var traces = Object.create(null);
      var mods = Array.isArray(modifiers) ? modifiers : [];
      var byStat = Object.create(null);
      var statOrder = [];
      var i, m, stat;

      for (i = 0; i < mods.length; i++) {
        m = mods[i];
        if (!m || typeof m.stat !== 'string' || !m.stat) continue;
        if (!byStat[m.stat]) {
          byStat[m.stat] = [];
          statOrder.push(m.stat);
        }
        byStat[m.stat].push({
          stat: m.stat,
          op: m.op,
          value: m.value,
          source: m.source || '未命名来源'
        });
      }

      for (i = 0; i < statOrder.length; i++) {
        stat = statOrder[i];
        var entries = byStat[stat];
        var baseVal = (typeof stats[stat] === 'number' && isFinite(stats[stat])) ? stats[stat] : 0;
        var addSum = 0;
        var mulProd = 1;
        var hasOverride = false;
        var overrideVal = baseVal;

        for (var j = 0; j < entries.length; j++) {
          var e = entries[j];
          if (e.op === 'add') addSum += e.value;
          else if (e.op === 'mul') mulProd *= e.value;
          else if (e.op === 'override') {
            hasOverride = true;
            overrideVal = e.value;
          }
        }

        var val = hasOverride ? overrideVal : (baseVal + addSum) * mulProd;
        var cap = this.CAPS[stat];
        var capped = false;
        if (cap) {
          var clamped = S.clamp(val, cap.min, cap.max);
          if (clamped !== val) capped = true;
          val = clamped;
        }
        if (INT_STATS[stat]) {
          val = Math.round(val);
        }

        stats[stat] = val;
        traces[stat] = {
          stat: stat,
          base: baseVal,
          final: val,
          capped: capped,
          entries: entries,
          delta: cleanDelta(val, baseVal)
        };
      }

      /* 攻击距离或张角发生修正时，联动重算攻击扇区面积 */
      if ((byStat.attackDistance || byStat.attackRange) && !byStat.sectorArea &&
          typeof stats.attackDistance === 'number' && typeof stats.attackRange === 'number') {
        var oldArea = typeof stats.sectorArea === 'number' ? stats.sectorArea : 0;
        var newArea = Math.round(0.5 * stats.attackDistance * stats.attackDistance * stats.attackRange);
        stats.sectorArea = newArea;
        traces.sectorArea = {
          stat: 'sectorArea',
          base: oldArea,
          final: newArea,
          capped: false,
          entries: [],
          delta: cleanDelta(newArea, oldArea)
        };
      }

      if ((byStat.heavyAttackDistance || byStat.heavyAttackRange) && !byStat.heavySectorArea &&
          typeof stats.heavyAttackDistance === 'number' && typeof stats.heavyAttackRange === 'number') {
        var oldHeavyArea = typeof stats.heavySectorArea === 'number' ? stats.heavySectorArea : 0;
        var newHeavyArea = Math.round(0.5 * stats.heavyAttackDistance * stats.heavyAttackDistance * stats.heavyAttackRange);
        stats.heavySectorArea = newHeavyArea;
        traces.heavySectorArea = {
          stat: 'heavySectorArea',
          base: oldHeavyArea,
          final: newHeavyArea,
          capped: false,
          entries: [],
          delta: cleanDelta(newHeavyArea, oldHeavyArea)
        };
      }

      return { stats: stats, traces: traces };
    },

    compute: function (baseStats, run) {
      var targetRun = run !== undefined ? run : (S.Game && S.Game.run ? S.Game.run : null);
      var mods = targetRun ? this.collectFromRun(targetRun) : [];
      var res = this.apply(baseStats, mods);
      this._lastBase = cloneBaseStats(baseStats);
      this._lastResult = res;
      return res;
    },

    explain: function (stat, modifiersOrRun) {
      var res = null;
      if (modifiersOrRun !== undefined) {
        if (Array.isArray(modifiersOrRun)) {
          var attrs = (S.Game && S.Game.player && S.Game.player.attrs)
            ? S.Game.player.attrs
            : ((S.Game && S.Game.run && S.Game.run.baseAttrs) ? S.Game.run.baseAttrs : {});
          var base = S.Stats ? S.Stats.computePlayerStats(attrs) : {};
          res = this.apply(base, modifiersOrRun);
        } else {
          var runAttrs = modifiersOrRun.baseAttrs || {};
          var runBase = S.Stats ? S.Stats.computePlayerStats(runAttrs) : {};
          res = this.apply(runBase, this.collectFromRun(modifiersOrRun));
        }
      } else if (this._lastResult) {
        res = this._lastResult;
      } else {
        var gRun = (S.Game && S.Game.run) ? S.Game.run : null;
        var gAttrs = (S.Game && S.Game.player && S.Game.player.attrs)
          ? S.Game.player.attrs
          : (gRun ? gRun.baseAttrs : {});
        var gBase = S.Stats ? S.Stats.computePlayerStats(gAttrs) : {};
        res = this.apply(gBase, gRun ? this.collectFromRun(gRun) : []);
      }

      if (res.traces && res.traces[stat]) {
        var t = res.traces[stat];
        return {
          stat: t.stat,
          base: t.base,
          final: t.final,
          capped: t.capped,
          entries: t.entries.slice(),
          delta: t.delta
        };
      }
      var v = (res.stats && typeof res.stats[stat] === 'number') ? res.stats[stat] : 0;
      return {
        stat: stat,
        base: v,
        final: v,
        capped: false,
        entries: [],
        delta: 0
      };
    }
  };

  /* =====================================================================
   *  局状态管理：S.Run
   * ===================================================================== */
  function clonePassivesList(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (!p || typeof p.id !== 'string' || !p.id) continue;
      var cnt = Math.max(1, Math.floor(Number(p.count) || 1));
      out.push({ id: p.id, count: cnt });
    }
    return out;
  }

  function cloneConsumablesMap(obj) {
    var out = {};
    if (!obj || typeof obj !== 'object') return out;
    for (var k in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
      var cnt = Math.floor(Number(obj[k]) || 0);
      if (cnt > 0) out[k] = cnt;
    }
    return out;
  }

  function clonePlainData(obj) {
    if (!obj || typeof obj !== 'object') return {};
    return JSON.parse(JSON.stringify(obj));
  }

  S.Run = class Run {
    constructor(opts) {
      opts = opts || {};
      var defaultClassId = (S.CLASSES && S.CLASSES.DEFAULT_ID) || 'vagabond';
      var classId = opts.classId || defaultClassId;
      var cls = (S.CLASSES && S.CLASSES.get) ? S.CLASSES.get(classId) : null;
      var rawAttrs = opts.baseAttrs || (cls ? cls.attrs : null);

      this.seed = (opts.seed !== undefined && opts.seed !== null)
        ? opts.seed
        : ((S.RNG && S.RNG.getSeed) ? S.RNG.getSeed() : 0);
      this.classId = cls ? cls.id : classId;
      this.baseAttrs = S.Stats ? S.Stats.sanitizeAttrs(rawAttrs) : { vigor: 10, endurance: 10, strength: 10, dexterity: 10, arcane: 10 };
      this.level = (opts.level !== undefined && isFinite(Number(opts.level))) ? Math.max(1, Math.floor(Number(opts.level))) : 1;
      this.souls = (opts.souls !== undefined && isFinite(Number(opts.souls))) ? Number(opts.souls) : 0;
      this.kills = (opts.kills !== undefined && isFinite(Number(opts.kills))) ? Number(opts.kills) : 0;
      this.time = (opts.time !== undefined && isFinite(Number(opts.time))) ? Number(opts.time) : 0;
      this.route = Array.isArray(opts.route) ? opts.route.slice() : [];
      this.floor = (opts.floor !== undefined && isFinite(Number(opts.floor))) ? Number(opts.floor) : 1;
      this.passives = clonePassivesList(opts.passives);
      this.active = (opts.active && typeof opts.active.id === 'string' && opts.active.id)
        ? { id: opts.active.id, charge: Math.max(0, Math.floor(Number(opts.active.charge) || 0)) }
        : null;
      this.weapons = Array.isArray(opts.weapons) ? opts.weapons.slice() : [];
      this.equippedWeapon = (typeof opts.equippedWeapon === 'string' && opts.equippedWeapon) ? opts.equippedWeapon : null;
      this.consumables = cloneConsumablesMap(opts.consumables);
      this.consumableOrder = [];
      this.consumableIndex = 0;
      this._initConsumableSlots(opts);
      this.seenItems = Array.isArray(opts.seenItems) ? opts.seenItems.slice() : [];
      this.flags = clonePlainData(opts.flags);

      this.bindHooks();
    }

    _getMaxConsumableSlots() {
      return (S.ConsumableConfig && typeof S.ConsumableConfig.maxSlots === 'number' &&
        isFinite(S.ConsumableConfig.maxSlots) && S.ConsumableConfig.maxSlots >= 1)
        ? Math.floor(S.ConsumableConfig.maxSlots)
        : 4;
    }

    _initConsumableSlots(opts) {
      var maxSlots = this._getMaxConsumableSlots();
      var order = [];
      var seen = Object.create(null);
      var i, id;
      if (opts && Array.isArray(opts.consumableOrder)) {
        for (i = 0; i < opts.consumableOrder.length; i++) {
          id = opts.consumableOrder[i];
          if (typeof id === 'string' && id && !seen[id] && this.consumables[id] > 0) {
            if (order.length < maxSlots) {
              seen[id] = 1;
              order.push(id);
            }
          }
        }
      }
      for (id in this.consumables) {
        if (!Object.prototype.hasOwnProperty.call(this.consumables, id)) continue;
        if (!(this.consumables[id] > 0) || seen[id]) continue;
        if (order.length < maxSlots) {
          seen[id] = 1;
          order.push(id);
        } else {
          delete this.consumables[id];
        }
      }
      this.consumableOrder = order;
      var rawIdx = (opts && opts.consumableIndex !== undefined && isFinite(Number(opts.consumableIndex)))
        ? Math.floor(Number(opts.consumableIndex))
        : 0;
      this.consumableIndex = order.length > 0 ? S.clamp(rawIdx, 0, order.length - 1) : 0;
    }

    _syncPlayerStats() {
      if (S.Game && S.Game.run === this && S.Game.player && typeof S.Game.player.recalcStats === 'function') {
        S.Game.player.recalcStats();
      }
    }

    _bindItemHooks(id) {
      if (!id || !S.Content) return;
      var def = S.Content.get(id);
      if (!def || !def.hooks) return;
      var tag = 'item:' + id;
      S.Events.offByTag(tag);
      for (var ev in def.hooks) {
        if (!Object.prototype.hasOwnProperty.call(def.hooks, ev)) continue;
        if (typeof def.hooks[ev] === 'function') {
          S.Events.on(ev, def.hooks[ev], tag);
        }
      }
    }

    bindHooks() {
      var self = this;
      S.Events.offByTag('run:core');
      S.Events.offByTagPrefix('item:');
      S.Events.on('roomClear', function (payload) {
        if (payload && payload.run && payload.run !== self) return;
        self.chargeActive(1);
      }, 'run:core');

      var i;
      for (i = 0; i < this.passives.length; i++) {
        this._bindItemHooks(this.passives[i].id);
      }
      if (this.active && this.active.id) {
        this._bindItemHooks(this.active.id);
      }
      if (this.equippedWeapon) {
        this._bindItemHooks(this.equippedWeapon);
      }
    }

    addItem(id) {
      if (!S.Content) return false;
      var def = S.Content.get(id);
      if (!def) return false;

      if (this.seenItems.indexOf(id) < 0) this.seenItems.push(id);

      var i;
      var newCount = 0;

      if (def.kind === 'passive') {
        var existing = null;
        for (i = 0; i < this.passives.length; i++) {
          if (this.passives[i].id === id) { existing = this.passives[i]; break; }
        }
        if (existing) {
          if (!def.stackable) return false;
          var maxP = def.maxStack || 99;
          if (existing.count >= maxP) return false;
          existing.count += 1;
          newCount = existing.count;
        } else {
          this.passives.push({ id: id, count: 1 });
          newCount = 1;
          this._bindItemHooks(id);
        }
      } else if (def.kind === 'active') {
        if (this.active && this.active.id) {
          this.removeItem(this.active.id);
        }
        this.active = {
          id: id,
          charge: def.charge !== undefined ? def.charge : 0
        };
        newCount = 1;
        this._bindItemHooks(id);
      } else if (def.kind === 'weapon') {
        if (this.weapons.indexOf(id) < 0) this.weapons.push(id);
        if (this.equippedWeapon && this.equippedWeapon !== id) {
          S.Events.offByTag('item:' + this.equippedWeapon);
        }
        this.equippedWeapon = id;
        newCount = 1;
        this._bindItemHooks(id);
      } else if (def.kind === 'consumable') {
        var cur = this.consumables[id] || 0;
        var maxC = def.maxStack || 3;
        if (cur <= 0 && this.consumableOrder.length >= this._getMaxConsumableSlots()) {
          return false;
        }
        if (cur >= maxC) return false;
        this.consumables[id] = cur + 1;
        if (cur <= 0) {
          this.consumableOrder.push(id);
          if (this.consumableOrder.length === 1) this.consumableIndex = 0;
        }
        newCount = this.consumables[id];
      } else {
        return false;
      }

      this._syncPlayerStats();
      S.Events.emit('itemGain', {
        run: this,
        id: id,
        def: def,
        count: newCount,
        kind: def.kind
      });
      return true;
    }

    removeItem(id) {
      if (typeof id !== 'string' || !id) return false;
      var def = S.Content ? S.Content.get(id) : null;
      var removed = false;
      var remaining = 0;

      for (var i = 0; i < this.passives.length; i++) {
        if (this.passives[i].id === id) {
          this.passives[i].count -= 1;
          remaining = Math.max(0, this.passives[i].count);
          if (this.passives[i].count <= 0) {
            this.passives.splice(i, 1);
            S.Events.offByTag('item:' + id);
          }
          removed = true;
          break;
        }
      }

      if (!removed && this.active && this.active.id === id) {
        this.active = null;
        remaining = 0;
        S.Events.offByTag('item:' + id);
        removed = true;
      }

      if (!removed) {
        var wIdx = this.weapons.indexOf(id);
        if (wIdx >= 0) {
          this.weapons.splice(wIdx, 1);
          S.Events.offByTag('item:' + id);
          if (this.equippedWeapon === id) {
            this.equippedWeapon = this.weapons.length ? this.weapons[this.weapons.length - 1] : null;
            if (this.equippedWeapon) this._bindItemHooks(this.equippedWeapon);
          }
          remaining = 0;
          removed = true;
        }
      }

      if (!removed && this.consumables[id] > 0) {
        this.consumables[id] -= 1;
        remaining = Math.max(0, this.consumables[id]);
        if (this.consumables[id] <= 0) {
          delete this.consumables[id];
          var oIdx = this.consumableOrder.indexOf(id);
          if (oIdx >= 0) this.consumableOrder.splice(oIdx, 1);
          this.consumableIndex = this.consumableOrder.length > 0
            ? S.clamp(this.consumableIndex, 0, this.consumableOrder.length - 1)
            : 0;
        }
        removed = true;
      }

      if (!removed) return false;

      this._syncPlayerStats();
      S.Events.emit('itemLose', {
        run: this,
        id: id,
        def: def,
        count: remaining,
        kind: def ? def.kind : null
      });
      return true;
    }

    hasItem(id) {
      return this.itemCount(id) > 0;
    }

    itemCount(id) {
      if (typeof id !== 'string' || !id) return 0;
      for (var i = 0; i < this.passives.length; i++) {
        if (this.passives[i].id === id) return this.passives[i].count;
      }
      if (this.active && this.active.id === id) return 1;
      if (this.weapons.indexOf(id) >= 0) return 1;
      if (this.consumables[id] > 0) return this.consumables[id];
      return 0;
    }

    chargeActive(n) {
      if (!this.active || !this.active.id) return 0;
      var step = (n === undefined || n === null) ? 1 : Number(n);
      if (!isFinite(step)) step = 1;
      var def = S.Content ? S.Content.get(this.active.id) : null;
      var maxCharge = (def && def.charge !== undefined) ? def.charge : 0;
      this.active.charge = S.clamp((this.active.charge || 0) + step, 0, maxCharge);
      return this.active.charge;
    }

    useActive(ctx) {
      if (!this.active || !this.active.id || !S.Content) return false;
      var def = S.Content.get(this.active.id);
      if (!def || def.kind !== 'active' || typeof def.onUse !== 'function') return false;
      var maxCharge = def.charge !== undefined ? def.charge : 0;
      if ((this.active.charge || 0) < maxCharge) return false;

      var useCtx = {};
      if (ctx && typeof ctx === 'object') {
        for (var k in ctx) {
          if (Object.prototype.hasOwnProperty.call(ctx, k)) useCtx[k] = ctx[k];
        }
      }
      useCtx.run = this;
      useCtx.game = useCtx.game || S.Game || null;
      useCtx.player = useCtx.player || (useCtx.game && useCtx.game.player) || null;
      useCtx.world = useCtx.world || S.World || null;
      useCtx.def = def;
      useCtx.item = this.active;

      var result = def.onUse(useCtx);
      if (result === false) return false;

      this.active.charge = 0;
      S.Events.emit('activeUse', {
        run: this,
        player: useCtx.player,
        id: def.id,
        def: def,
        result: result
      });
      return true;
    }

    getConsumableSlots() {
      var out = [];
      for (var i = 0; i < this.consumableOrder.length; i++) {
        var id = this.consumableOrder[i];
        var cnt = this.consumables[id] || 0;
        if (cnt <= 0) continue;
        out.push({
          id: id,
          count: cnt,
          def: S.Content ? S.Content.get(id) : null
        });
      }
      return out;
    }

    getSelectedConsumable() {
      if (!this.consumableOrder.length) return null;
      var idx = S.clamp(this.consumableIndex || 0, 0, this.consumableOrder.length - 1);
      this.consumableIndex = idx;
      var id = this.consumableOrder[idx];
      var cnt = this.consumables[id] || 0;
      if (cnt <= 0) return null;
      return {
        id: id,
        count: cnt,
        def: S.Content ? S.Content.get(id) : null,
        index: idx
      };
    }

    cycleConsumable(dir) {
      var len = this.consumableOrder.length;
      if (len === 0) {
        this.consumableIndex = 0;
        return null;
      }
      if (len === 1) {
        this.consumableIndex = 0;
        return this.getSelectedConsumable();
      }
      var step = (dir === undefined || dir >= 0) ? 1 : -1;
      var cur = S.clamp(this.consumableIndex || 0, 0, len - 1);
      this.consumableIndex = ((cur + step) % len + len) % len;
      return this.getSelectedConsumable();
    }

    useConsumable(id, ctx) {
      if (!(this.consumables[id] > 0) || !S.Content) return false;
      var def = S.Content.get(id);
      if (!def || def.kind !== 'consumable' || typeof def.onUse !== 'function') return false;

      var useCtx = {};
      if (ctx && typeof ctx === 'object') {
        for (var k in ctx) {
          if (Object.prototype.hasOwnProperty.call(ctx, k)) useCtx[k] = ctx[k];
        }
      }
      useCtx.run = this;
      useCtx.game = useCtx.game || S.Game || null;
      useCtx.player = useCtx.player || (useCtx.game && useCtx.game.player) || null;
      useCtx.world = useCtx.world || S.World || null;
      useCtx.def = def;
      useCtx.count = this.consumables[id];

      var result = def.onUse(useCtx);
      if (result === false) return false;

      this.removeItem(id);
      if (S.Events) {
        S.Events.emit('consumableUse', {
          run: this,
          player: useCtx.player || null,
          id: id,
          def: def,
          remaining: this.consumables[id] || 0
        });
      }
      return true;
    }

    addSouls(amount, source) {
      var amt = Number(amount) || 0;
      if (!isFinite(amt) || amt <= 0) return this.souls;
      this.souls += amt;
      if (S.Events) {
        S.Events.emit('soulsGain', {
          run: this,
          amount: amt,
          total: this.souls,
          source: source || 'unknown'
        });
      }
      return this.souls;
    }

    spendSouls(amount, reason) {
      var amt = Math.round(Number(amount));
      if (!isFinite(amt) || amt <= 0 || this.souls < amt) return false;
      this.souls -= amt;
      if (S.Events) {
        S.Events.emit('soulsSpend', {
          run: this,
          amount: amt,
          total: this.souls,
          reason: reason || 'unknown'
        });
      }
      return true;
    }

    getEquippedWeapon() {
      if (!S.Content) return null;
      var def = this.equippedWeapon ? S.Content.get(this.equippedWeapon) : null;
      if (def && def.kind === 'weapon') return def;
      return S.Content.get(S.Content.DEFAULT_WEAPON_ID);
    }

    serialize() {
      return JSON.stringify({
        seed: this.seed,
        classId: this.classId,
        baseAttrs: this.baseAttrs,
        level: this.level,
        souls: this.souls,
        kills: this.kills,
        time: this.time,
        route: this.route,
        floor: this.floor,
        passives: this.passives,
        active: this.active,
        weapons: this.weapons,
        equippedWeapon: this.equippedWeapon,
        consumables: this.consumables,
        consumableOrder: this.consumableOrder,
        consumableIndex: this.consumableIndex,
        seenItems: this.seenItems,
        flags: this.flags
      });
    }

    static deserialize(json) {
      var data = typeof json === 'string' ? JSON.parse(json) : json;
      if (!data || typeof data !== 'object') {
        throw new Error('局状态反序列化失败：无效的 JSON 数据');
      }
      return new Run(data);
    }
  };
})();
