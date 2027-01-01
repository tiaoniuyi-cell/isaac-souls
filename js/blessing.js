/* =====================================================================
 *  灰烬余火 · ASHES REMAIN
 *  blessing.js —— 赐福升级系统（S.Blessing）与跨层难度缩放（S.Difficulty）
 * ===================================================================== */
var S = (window.S = window.S || {});

(function () {
  'use strict';

  function getAttrOrder() {
    return (S.ATTRIBUTES && Array.isArray(S.ATTRIBUTES.ORDER))
      ? S.ATTRIBUTES.ORDER
      : ['vigor', 'endurance', 'strength', 'dexterity', 'arcane'];
  }

  function isValidAttr(attrKey) {
    return typeof attrKey === 'string' && getAttrOrder().indexOf(attrKey) >= 0;
  }

  function normalizeLevel(level) {
    if (typeof level === 'number' && isFinite(level)) {
      return Math.max(1, Math.floor(level));
    }
    return 1;
  }

  /* ===================================================================
   *  赐福升级：S.Blessing
   * =================================================================== */
  S.Blessing = {
    /* 占位，待负责人调整：赐福升级数值配置 */
    CONFIG: {
      attrCap: 99,      /* 占位，待负责人调整：单项属性上限 */
      baseCost: 120,    /* 占位，待负责人调整：Lv1 -> Lv2 基础魂耗 */
      linearCost: 30,   /* 占位，待负责人调整：每级线性增量 */
      quadCost: 10      /* 占位，待负责人调整：每级二次递增系数 */
    },

    /**
     * 返回从当前等级 level 升到 level + 1 所需的魂数（严格单调递增）
     */
    cost: function (level) {
      var lv = normalizeLevel(level);
      var n = lv - 1;
      var cfg = this.CONFIG;
      return Math.max(1, Math.round(cfg.baseCost + cfg.linearCost * n + cfg.quadCost * n * n));
    },

    /**
     * 返回从当前等级 level 连升 steps 级（steps >= 0）所需的累计魂数
     */
    totalCost: function (level, steps) {
      var lv = normalizeLevel(level);
      var st = (typeof steps === 'number' && isFinite(steps)) ? Math.max(0, Math.floor(steps)) : 0;
      var total = 0;
      for (var i = 0; i < st; i++) {
        total += this.cost(lv + i);
      }
      return total;
    },

    /**
     * 校验能否升级指定属性（pendingLevelOffset 默认 0，供预分配逐点校验）
     */
    canLevelUp: function (run, attrKey, pendingLevelOffset) {
      if (!run || !run.baseAttrs) {
        return { ok: false, reason: 'invalid_run', cost: 0, attrVal: 0, nextAttrVal: 0, level: 1 };
      }
      var curLv = normalizeLevel(run.level);
      if (!isValidAttr(attrKey)) {
        return { ok: false, reason: 'invalid_attr', cost: 0, attrVal: 0, nextAttrVal: 0, level: curLv };
      }
      var offset = (typeof pendingLevelOffset === 'number' && isFinite(pendingLevelOffset))
        ? Math.max(0, Math.floor(pendingLevelOffset))
        : 0;
      var effLv = curLv + offset;
      var stepCost = this.cost(effLv);
      var totalNeeded = this.totalCost(curLv, offset + 1);
      var rawVal = Number(run.baseAttrs[attrKey]);
      var attrVal = isFinite(rawVal) ? Math.max(1, Math.round(rawVal)) : 10;

      if (attrVal >= this.CONFIG.attrCap) {
        return {
          ok: false,
          reason: 'attr_capped',
          cost: stepCost,
          attrVal: attrVal,
          nextAttrVal: attrVal,
          level: effLv
        };
      }

      var souls = (typeof run.souls === 'number' && isFinite(run.souls)) ? run.souls : 0;
      if (souls < totalNeeded) {
        return {
          ok: false,
          reason: 'insufficient_souls',
          cost: stepCost,
          attrVal: attrVal,
          nextAttrVal: attrVal + 1,
          level: effLv
        };
      }

      return {
        ok: true,
        cost: stepCost,
        attrVal: attrVal,
        nextAttrVal: attrVal + 1,
        level: effLv
      };
    },

    /**
     * 实际执行升 1 级（供脚本、调试或单点调用）
     */
    levelUp: function (run, attrKey) {
      var chk = this.canLevelUp(run, attrKey, 0);
      if (!chk.ok) return false;

      var c = chk.cost;
      if (typeof run.spendSouls !== 'function' || !run.spendSouls(c, 'blessing')) {
        return false;
      }

      var from = chk.attrVal;
      var to = from + 1;
      run.baseAttrs[attrKey] = to;
      run.level = normalizeLevel(run.level) + 1;

      if (S.Game && S.Game.run === run && S.Game.player) {
        S.Game.player.attrs = S.Stats
          ? S.Stats.sanitizeAttrs(run.baseAttrs)
          : Object.assign({}, run.baseAttrs);
        if (typeof S.Game.player.recalcStats === 'function') {
          S.Game.player.recalcStats();
        }
      }

      if (S.Events) {
        S.Events.emit('levelUp', {
          run: run,
          attr: attrKey,
          from: from,
          to: to,
          level: run.level,
          cost: c
        });
      }

      return {
        ok: true,
        attr: attrKey,
        from: from,
        to: to,
        level: run.level,
        cost: c
      };
    },

    /**
     * 批量确认预分配（供 HUD 升级界面「确认」按钮调用）
     */
    applyBatch: function (run, pendingAdds) {
      if (!run || !run.baseAttrs || !pendingAdds || typeof pendingAdds !== 'object') return false;
      var order = getAttrOrder();
      var cap = this.CONFIG.attrCap;
      var adds = {};
      var addedLevels = 0;
      var i, k;

      for (i = 0; i < order.length; i++) {
        k = order[i];
        var rawAdd = Number(pendingAdds[k] || 0);
        var add = isFinite(rawAdd) ? Math.max(0, Math.floor(rawAdd)) : 0;
        var curRaw = Number(run.baseAttrs[k]);
        var curVal = isFinite(curRaw) ? Math.max(1, Math.round(curRaw)) : 10;
        if (curVal + add > cap) return false;
        adds[k] = add;
        addedLevels += add;
      }

      if (addedLevels <= 0) return false;

      var curLv = normalizeLevel(run.level);
      var totalCost = this.totalCost(curLv, addedLevels);
      if (typeof run.spendSouls !== 'function' || !run.spendSouls(totalCost, 'blessing')) {
        return false;
      }

      run.level = curLv;
      for (i = 0; i < order.length; i++) {
        k = order[i];
        var count = adds[k];
        for (var j = 0; j < count; j++) {
          var stepCost = this.cost(run.level);
          var from = Math.max(1, Math.round(Number(run.baseAttrs[k]) || 10));
          var to = from + 1;
          run.baseAttrs[k] = to;
          run.level += 1;
          if (S.Events) {
            S.Events.emit('levelUp', {
              run: run,
              attr: k,
              from: from,
              to: to,
              level: run.level,
              cost: stepCost
            });
          }
        }
      }

      if (S.Game && S.Game.run === run && S.Game.player) {
        S.Game.player.attrs = S.Stats
          ? S.Stats.sanitizeAttrs(run.baseAttrs)
          : Object.assign({}, run.baseAttrs);
        if (typeof S.Game.player.recalcStats === 'function') {
          S.Game.player.recalcStats();
        }
      }

      return {
        ok: true,
        totalCost: totalCost,
        addedLevels: addedLevels,
        level: run.level
      };
    },

    /**
     * 只读预览（绝不修改 run、player 或 S.Mods._lastResult 缓存）
     */
    previewStats: function (run, pendingAdds) {
      var order = getAttrOrder();
      var cap = this.CONFIG.attrCap;
      var baseAttrs = S.Stats
        ? S.Stats.sanitizeAttrs(run ? run.baseAttrs : null)
        : { vigor: 10, endurance: 10, strength: 10, dexterity: 10, arcane: 10 };
      var previewAttrs = {};
      var addedLevels = 0;

      for (var i = 0; i < order.length; i++) {
        var k = order[i];
        var rawAdd = pendingAdds ? Number(pendingAdds[k] || 0) : 0;
        var want = isFinite(rawAdd) ? Math.max(0, Math.floor(rawAdd)) : 0;
        var maxAllow = Math.max(0, cap - baseAttrs[k]);
        var actualAdd = Math.min(want, maxAllow);
        previewAttrs[k] = baseAttrs[k] + actualAdd;
        addedLevels += actualAdd;
      }

      var baseStats = S.Stats ? S.Stats.computePlayerStats(previewAttrs) : {};
      var mods = (run && S.Mods && S.Mods.collectFromRun) ? S.Mods.collectFromRun(run) : [];
      var finalStats = (S.Mods && S.Mods.apply) ? S.Mods.apply(baseStats, mods).stats : baseStats;

      var currentLevel = normalizeLevel(run ? run.level : 1);
      var nextLevel = currentLevel + addedLevels;
      var totalCost = this.totalCost(currentLevel, addedLevels);
      var souls = (run && typeof run.souls === 'number' && isFinite(run.souls)) ? run.souls : 0;

      return {
        attrs: previewAttrs,
        stats: finalStats,
        totalCost: totalCost,
        currentLevel: currentLevel,
        nextLevel: nextLevel,
        addedLevels: addedLevels,
        canAfford: souls >= totalCost
      };
    }
  };

  /* ===================================================================
   *  跨层难度缩放：S.Difficulty
   * =================================================================== */
  S.Difficulty = {
    /* 占位，待负责人调整：跨层难度缩放与掉魂倍率配置（默认全 0 即倍率全返回 1） */
    CONFIG: {
      hpMulPerFloor: 0,     /* 占位，待负责人调整：每层敌人生命增量系数 */
      dmgMulPerFloor: 0,    /* 占位，待负责人调整：每层敌人伤害增量系数 */
      poiseMulPerFloor: 0,  /* 占位，待负责人调整：每层敌人韧性增量系数 */
      soulsMulPerFloor: 0   /* 占位，待负责人调整：每层掉魂增量系数 */
    },

    _calcMul: function (floor, perFloor) {
      var fl = (typeof floor === 'number' && isFinite(floor)) ? Math.max(1, Math.floor(floor)) : 1;
      var rate = (typeof perFloor === 'number' && isFinite(perFloor)) ? perFloor : 0;
      return Math.max(0.1, 1 + Math.max(0, fl - 1) * rate);
    },

    enemyHpMul: function (floor) {
      return this._calcMul(floor, this.CONFIG.hpMulPerFloor);
    },

    enemyDmgMul: function (floor) {
      return this._calcMul(floor, this.CONFIG.dmgMulPerFloor);
    },

    enemyPoiseMul: function (floor) {
      return this._calcMul(floor, this.CONFIG.poiseMulPerFloor);
    },

    soulsMul: function (floor) {
      return this._calcMul(floor, this.CONFIG.soulsMulPerFloor);
    }
  };
})();
