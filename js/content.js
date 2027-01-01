/* =====================================================================
 *  灰烬余火 · ASHES REMAIN
 *  content.js —— 内容注册表 / 道具池 / 预设内容（默认武器与云剑迁移）
 * ===================================================================== */
var S = (window.S = window.S || {});

/* 占位，待负责人调整：消耗品栏与使用流程统一配置 */
S.ConsumableConfig = {
  maxSlots: 4,                /* 占位，待负责人调整：消耗品栏最多同时持有的种类数 */
  keys: {
    use: 'KeyR',              /* 占位，待负责人调整：使用当前选中消耗品 */
    cycle: 'KeyF',            /* 占位，待负责人调整：切换消耗品 */
    wheel: true               /* 占位，待负责人调整：是否启用鼠标滚轮切换 */
  },
  defaultUseTime: 0.35,       /* 占位，待负责人调整：默认使用时长（秒） */
  defaultMoveMul: 0.5,        /* 占位，待负责人调整：默认使用期间移速倍率 */
  defaultInterruptible: true, /* 占位，待负责人调整：受击是否打断使用 */
  bloodVial: {
    healRatio: 0.40,          /* 占位，待负责人调整：采血瓶回复最大生命比例 */
    maxStack: 20,             /* 占位，待负责人调整：采血瓶最大持有数 */
    useTime: 0.35,            /* 占位，待负责人调整：采血瓶使用时长（秒） */
    moveMul: 0.5,             /* 占位，待负责人调整：采血瓶使用期间移速倍率 */
    interruptible: true,      /* 占位，待负责人调整：采血瓶受击是否打断 */
    price: 60                 /* 占位，待负责人调整：采血瓶商店魂价 */
  }
};

(function () {
  'use strict';

  var KINDS = ['passive', 'active', 'weapon', 'consumable', 'boss', 'enemy'];
  var POOL_NAMES = ['treasure', 'shop', 'boss', 'secret'];
  var DEFAULT_WEAPON_ID = 'default_blade';
  var ATTACK_SPEC_KEYS = ['windup', 'active', 'recover', 'range', 'arc', 'dmg', 'poise', 'stam', 'step'];
  var VALID_OPS = { add: 1, mul: 1, override: 1 };
  var VALID_GRADES = { S: 1, A: 1, B: 1, C: 1, D: 1, E: 1 };

  var registry = Object.create(null);
  var registryOrder = [];

  function isPlainObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  function cloneStringArray(arr, fieldName, id) {
    if (arr === undefined) return [];
    if (!Array.isArray(arr)) throw new Error('内容注册失败 [' + id + ']：' + fieldName + ' 必须为数组');
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      if (typeof arr[i] !== 'string' || !arr[i]) {
        throw new Error('内容注册失败 [' + id + ']：' + fieldName + '[' + i + '] 必须为非空字符串');
      }
      out.push(arr[i]);
    }
    return out;
  }

  function cloneModifiers(mods, id) {
    if (mods === undefined) return [];
    if (!Array.isArray(mods)) throw new Error('内容注册失败 [' + id + ']：modifiers 必须为数组');
    var out = [];
    for (var i = 0; i < mods.length; i++) {
      var m = mods[i];
      if (!isPlainObject(m) || typeof m.stat !== 'string' || !m.stat || !VALID_OPS[m.op] ||
          typeof m.value !== 'number' || !isFinite(m.value)) {
        throw new Error('内容注册失败 [' + id + ']：modifiers[' + i + '] 格式非法');
      }
      out.push({ stat: m.stat, op: m.op, value: m.value });
    }
    return out;
  }

  function cloneHooks(hooks, id) {
    if (hooks === undefined) return {};
    if (!isPlainObject(hooks)) throw new Error('内容注册失败 [' + id + ']：hooks 必须为对象');
    var out = {};
    for (var ev in hooks) {
      if (!Object.prototype.hasOwnProperty.call(hooks, ev)) continue;
      if (typeof hooks[ev] !== 'function') {
        throw new Error('内容注册失败 [' + id + ']：hooks.' + ev + ' 必须为函数');
      }
      out[ev] = hooks[ev];
    }
    return out;
  }

  function cloneAttackSpec(spec, label, id) {
    if (!isPlainObject(spec)) {
      throw new Error('内容注册失败 [' + id + ']：moveset.' + label + ' 必须为对象');
    }
    var out = {};
    for (var i = 0; i < ATTACK_SPEC_KEYS.length; i++) {
      var k = ATTACK_SPEC_KEYS[i];
      var v = spec[k];
      if (typeof v !== 'number' || !isFinite(v)) {
        throw new Error('内容注册失败 [' + id + ']：moveset.' + label + '.' + k + ' 必须为有限数字');
      }
      out[k] = v;
    }
    return out;
  }

  function normalizeGrade(g, id, attrName) {
    if (g === undefined || g === null) return null;
    if (typeof g === 'string' && VALID_GRADES[g]) return g;
    throw new Error('内容注册失败 [' + id + ']：scaling.' + attrName + ' 等级非法');
  }

  function cloneEntry(entry) {
    var copy = {
      id: entry.id,
      kind: entry.kind,
      name: { zh: entry.name.zh, en: entry.name.en },
      desc: { zh: entry.desc.zh },
      tags: entry.tags.slice(),
      unlocked: entry.unlocked,
      pools: entry.pools.slice(),
      weight: entry.weight,
      icon: entry.icon
    };
    if (entry.kind === 'passive') {
      copy.modifiers = cloneModifiers(entry.modifiers, entry.id);
      copy.hooks = cloneHooks(entry.hooks, entry.id);
      copy.stackable = entry.stackable;
      copy.maxStack = entry.maxStack;
    } else if (entry.kind === 'active') {
      copy.charge = entry.charge;
      copy.scaling = entry.scaling;
      copy.onUse = entry.onUse;
      copy.cast = entry.cast ? {
        dur: entry.cast.dur,
        events: entry.cast.events ? entry.cast.events.slice() : [],
        tick: entry.cast.tick || null
      } : null;
      copy.modifiers = cloneModifiers(entry.modifiers, entry.id);
      copy.hooks = cloneHooks(entry.hooks, entry.id);
    } else if (entry.kind === 'weapon') {
      copy.weaponType = entry.weaponType;
      copy.moveset = {
        light: cloneAttackSpec(entry.moveset.light, 'light', entry.id),
        heavy: cloneAttackSpec(entry.moveset.heavy, 'heavy', entry.id)
      };
      copy.scaling = {
        strength: entry.scaling.strength,
        dexterity: entry.scaling.dexterity,
        arcane: entry.scaling.arcane
      };
      copy.modifiers = cloneModifiers(entry.modifiers, entry.id);
      copy.hooks = cloneHooks(entry.hooks, entry.id);
    } else if (entry.kind === 'consumable') {
      copy.price = entry.price;
      copy.maxStack = entry.maxStack;
      copy.useTime = entry.useTime;
      copy.moveMul = entry.moveMul;
      copy.interruptible = entry.interruptible;
      copy.onUse = entry.onUse;
    } else {
      copy.stats = isPlainObject(entry.stats) ? JSON.parse(JSON.stringify(entry.stats)) : {};
      copy.ai = isPlainObject(entry.ai) ? JSON.parse(JSON.stringify(entry.ai)) : {};
      copy.actions = Array.isArray(entry.actions) ? entry.actions.slice() : [];
    }
    return copy;
  }

  /* ------------------------------ 内容注册表 ------------------------------ */
  S.Content = {
    KINDS: KINDS.slice(),
    DEFAULT_WEAPON_ID: DEFAULT_WEAPON_ID,

    register: function (def) {
      if (!isPlainObject(def)) {
        throw new Error('内容注册失败：条目定义必须为对象');
      }
      if (typeof def.id !== 'string' || !def.id.trim()) {
        throw new Error('内容注册失败：缺少有效的非空字符串 id');
      }
      var id = def.id;
      if (registry[id]) {
        throw new Error('内容注册失败：重复的条目 id "' + id + '"');
      }
      if (typeof def.kind !== 'string' || KINDS.indexOf(def.kind) < 0) {
        throw new Error('内容注册失败 [' + id + ']：不支持的 kind "' + def.kind + '"');
      }
      if (!isPlainObject(def.name) || typeof def.name.zh !== 'string' || !def.name.zh.trim()) {
        throw new Error('内容注册失败 [' + id + ']：缺少有效的 name.zh');
      }
      if (!isPlainObject(def.desc) || typeof def.desc.zh !== 'string') {
        throw new Error('内容注册失败 [' + id + ']：缺少有效的 desc.zh');
      }

      var weight = def.weight === undefined ? 1 : def.weight;
      if (typeof weight !== 'number' || !isFinite(weight) || weight < 0) {
        throw new Error('内容注册失败 [' + id + ']：weight 必须为非负有限数字');
      }

      var entry = {
        id: id,
        kind: def.kind,
        name: {
          zh: def.name.zh,
          en: (typeof def.name.en === 'string' && def.name.en) ? def.name.en : id.toUpperCase()
        },
        desc: { zh: def.desc.zh },
        tags: cloneStringArray(def.tags, 'tags', id),
        unlocked: def.unlocked === undefined ? true : !!def.unlocked,
        pools: cloneStringArray(def.pools, 'pools', id),
        weight: weight,
        icon: (typeof def.icon === 'string' && def.icon) ? def.icon : id
      };

      if (def.kind === 'passive') {
        var stackable = !!def.stackable;
        var maxStack = def.maxStack === undefined ? (stackable ? 99 : 1) : def.maxStack;
        if (typeof maxStack !== 'number' || !isFinite(maxStack) || maxStack < 1) {
          throw new Error('内容注册失败 [' + id + ']：passive.maxStack 必须 >= 1');
        }
        entry.modifiers = cloneModifiers(def.modifiers, id);
        entry.hooks = cloneHooks(def.hooks, id);
        entry.stackable = stackable;
        entry.maxStack = Math.floor(maxStack);
      } else if (def.kind === 'active') {
        if (typeof def.onUse !== 'function') {
          throw new Error('内容注册失败 [' + id + ']：active 必须提供 onUse(ctx) 函数');
        }
        var charge = def.charge === undefined ? 3 : def.charge;
        if (typeof charge !== 'number' || !isFinite(charge) || charge < 0) {
          throw new Error('内容注册失败 [' + id + ']：active.charge 必须为 >= 0 的有限数字');
        }
        var cast = null;
        if (def.cast !== undefined && def.cast !== null) {
          if (!isPlainObject(def.cast) || typeof def.cast.dur !== 'number' || !isFinite(def.cast.dur)) {
            throw new Error('内容注册失败 [' + id + ']：active.cast 格式非法');
          }
          cast = {
            dur: def.cast.dur,
            events: Array.isArray(def.cast.events) ? def.cast.events.slice() : [],
            tick: typeof def.cast.tick === 'function' ? def.cast.tick : null
          };
        }
        entry.charge = Math.floor(charge);
        entry.scaling = (typeof def.scaling === 'string' && def.scaling) ? def.scaling : 'arcane';
        entry.onUse = def.onUse;
        entry.cast = cast;
        entry.modifiers = cloneModifiers(def.modifiers, id);
        entry.hooks = cloneHooks(def.hooks, id);
      } else if (def.kind === 'weapon') {
        if (!isPlainObject(def.moveset)) {
          throw new Error('内容注册失败 [' + id + ']：weapon 必须提供 moveset');
        }
        var sc = isPlainObject(def.scaling) ? def.scaling : { strength: 'C', dexterity: 'C', arcane: null };
        entry.weaponType = (typeof def.weaponType === 'string' && def.weaponType) ? def.weaponType : 'straight_sword';
        entry.moveset = {
          light: cloneAttackSpec(def.moveset.light, 'light', id),
          heavy: cloneAttackSpec(def.moveset.heavy, 'heavy', id)
        };
        entry.scaling = {
          strength: normalizeGrade(sc.strength, id, 'strength'),
          dexterity: normalizeGrade(sc.dexterity, id, 'dexterity'),
          arcane: normalizeGrade(sc.arcane, id, 'arcane')
        };
        entry.modifiers = cloneModifiers(def.modifiers, id);
        entry.hooks = cloneHooks(def.hooks, id);
      } else if (def.kind === 'consumable') {
        if (typeof def.onUse !== 'function') {
          throw new Error('内容注册失败 [' + id + ']：consumable 必须提供 onUse(ctx) 函数');
        }
        var price = def.price === undefined ? 50 : def.price;
        if (typeof price !== 'number' || !isFinite(price) || price < 0) {
          throw new Error('内容注册失败 [' + id + ']：consumable.price 必须为 >= 0 的有限数字');
        }
        var cMaxStack = def.maxStack === undefined ? 3 : def.maxStack;
        if (typeof cMaxStack !== 'number' || !isFinite(cMaxStack) || cMaxStack < 1) {
          throw new Error('内容注册失败 [' + id + ']：consumable.maxStack 必须 >= 1');
        }
        var cCfg = S.ConsumableConfig || {};
        var useTime = def.useTime === undefined
          ? (typeof cCfg.defaultUseTime === 'number' ? cCfg.defaultUseTime : 0.35)
          : def.useTime;
        if (typeof useTime !== 'number' || !isFinite(useTime) || useTime < 0) {
          throw new Error('内容注册失败 [' + id + ']：consumable.useTime 必须为 >= 0 的有限数字');
        }
        var moveMul = def.moveMul === undefined
          ? (typeof cCfg.defaultMoveMul === 'number' ? cCfg.defaultMoveMul : 0.5)
          : def.moveMul;
        if (typeof moveMul !== 'number' || !isFinite(moveMul) || moveMul < 0) {
          throw new Error('内容注册失败 [' + id + ']：consumable.moveMul 必须为 >= 0 的有限数字');
        }
        var interruptible = def.interruptible === undefined
          ? (cCfg.defaultInterruptible !== undefined ? !!cCfg.defaultInterruptible : true)
          : !!def.interruptible;
        entry.price = Math.floor(price);
        entry.maxStack = Math.floor(cMaxStack);
        entry.useTime = useTime;
        entry.moveMul = moveMul;
        entry.interruptible = interruptible;
        entry.onUse = def.onUse;
      } else {
        /* boss / enemy 占位空格式，供后续扩展 */
        entry.stats = isPlainObject(def.stats) ? JSON.parse(JSON.stringify(def.stats)) : {};
        entry.ai = isPlainObject(def.ai) ? JSON.parse(JSON.stringify(def.ai)) : {};
        entry.actions = Array.isArray(def.actions) ? def.actions.slice() : [];
      }

      registry[id] = entry;
      registryOrder.push(id);
      return cloneEntry(entry);
    },

    get: function (id) {
      if (typeof id !== 'string' || !id) return null;
      return registry[id] || null;
    },

    has: function (id) {
      return !!(typeof id === 'string' && id && registry[id]);
    },

    list: function (kind, filterFn) {
      var wantAll = (kind === undefined || kind === null || kind === 'all');
      var hasFilter = typeof filterFn === 'function';
      var out = [];
      for (var i = 0; i < registryOrder.length; i++) {
        var entry = registry[registryOrder[i]];
        if (!wantAll && entry.kind !== kind) continue;
        if (hasFilter && !filterFn(entry)) continue;
        out.push(entry);
      }
      return out;
    }
  };

  /* ------------------------------ 道具池 ------------------------------ */
  function toExcludeLookup(excludeIds) {
    var map = Object.create(null);
    if (!excludeIds) return map;
    if (Array.isArray(excludeIds)) {
      for (var i = 0; i < excludeIds.length; i++) map[excludeIds[i]] = 1;
    } else if (typeof excludeIds.forEach === 'function') {
      excludeIds.forEach(function (v) { map[v] = 1; });
    }
    return map;
  }

  S.Pools = {
    NAMES: POOL_NAMES.slice(),

    getPool: function (poolName, opts) {
      opts = opts || {};
      if (typeof poolName !== 'string' || !poolName) return [];
      var targetRun = opts.run !== undefined ? opts.run : (S.Game && S.Game.run ? S.Game.run : null);
      var includeSeen = !!opts.includeSeen;
      var includeLocked = !!opts.includeLocked;
      var excludeMap = toExcludeLookup(opts.excludeIds);
      var filterKind = (typeof opts.kind === 'string' && opts.kind) ? opts.kind : null;
      var filterFn = typeof opts.filterFn === 'function' ? opts.filterFn : null;
      var seenList = (targetRun && Array.isArray(targetRun.seenItems)) ? targetRun.seenItems : null;

      var out = [];
      for (var i = 0; i < registryOrder.length; i++) {
        var entry = registry[registryOrder[i]];
        if (entry.pools.indexOf(poolName) < 0) continue;
        if (!includeLocked && !entry.unlocked) continue;
        if (!includeSeen && seenList && seenList.indexOf(entry.id) >= 0) continue;
        if (excludeMap[entry.id]) continue;
        if (filterKind && entry.kind !== filterKind) continue;
        if (filterFn && !filterFn(entry)) continue;
        out.push(entry);
      }
      return out;
    },

    draw: function (poolName, opts) {
      opts = opts || {};
      var candidates = this.getPool(poolName, opts);
      if (!candidates.length) return null;

      var totalWeight = 0;
      var i;
      for (i = 0; i < candidates.length; i++) {
        if (candidates[i].weight > 0) totalWeight += candidates[i].weight;
      }
      if (!(totalWeight > 0) || !isFinite(totalWeight)) return null;

      var rng = opts.rng || (S.RNG && S.RNG.stream ? S.RNG.stream('loot') : null);
      var roll01;
      if (typeof rng === 'function') roll01 = rng();
      else if (rng && typeof rng.float === 'function') roll01 = rng.float();
      else roll01 = Math.random();

      var cursor = roll01 * totalWeight;
      var chosen = null;
      var lastPositive = null;
      for (i = 0; i < candidates.length; i++) {
        var item = candidates[i];
        if (!(item.weight > 0)) continue;
        lastPositive = item;
        cursor -= item.weight;
        if (cursor <= 0) {
          chosen = item;
          break;
        }
      }
      if (!chosen) chosen = lastPositive;
      if (!chosen) return null;

      var markSeen = opts.markSeen !== false;
      var targetRun = opts.run !== undefined ? opts.run : (S.Game && S.Game.run ? S.Game.run : null);
      if (markSeen && targetRun && Array.isArray(targetRun.seenItems) && targetRun.seenItems.indexOf(chosen.id) < 0) {
        targetRun.seenItems.push(chosen.id);
      }
      return chosen;
    }
  };

  /* ------------------------------ v0.4.0 预设条目 ------------------------------ */
  /* 1. 默认武器：与 v0.3.3 S.ATTACKS 逐字段全等 */
  S.Content.register({
    id: DEFAULT_WEAPON_ID,
    kind: 'weapon',
    name: { zh: '余烬铁剑', en: 'DEFAULT BLADE' },
    desc: { zh: '灰烬行者随身携带的朴素铁剑，攻守平衡。' },
    tags: ['default'],
    pools: [],
    weight: 0,
    icon: 'default_blade',
    weaponType: 'default',
    moveset: {
      light: { windup: 0.10, active: 0.10, recover: 0.16, range: 100, arc: 2.0, dmg: 24, poise: 20, stam: 14, step: 2.0 },
      heavy: { windup: 0.34, active: 0.13, recover: 0.40, range: 126, arc: 1.55, dmg: 50, poise: 50, stam: 30, step: 3.0 }
    },
    scaling: { strength: 'C', dexterity: 'C', arcane: null }
  });

  /* 2. 迁移第一件被动道具「云剑」 */
  S.Content.register({
    id: 'cloud_sword',
    kind: 'passive',
    name: { zh: '云剑', en: 'CLOUD SWORD' },
    desc: { zh: '出刀时格挡面前来袭近战，并将敌人击飞。' },
    tags: ['relic'],
    pools: ['treasure'],
    weight: 1,
    icon: 'cloud_sword',
    stackable: false,
    maxStack: 1,
    modifiers: [],
    hooks: {
      beforePlayerHurt: function (payload) {
        if (!payload || payload.prevented) return;
        var player = payload.player;
        if (!player || player.state !== 'attack') return;
        var opt = payload.opt || {};
        if (!opt.source || opt.projectile || opt.unblockable) return;

        var from = payload.from !== undefined
          ? payload.from
          : Math.atan2(payload.sy - player.y, payload.sx - player.x);
        if (Math.abs(S.angDiff(from, player.face)) >= 1.15) return;

        var g = payload.game || S.Game;
        var foe = opt.source;
        var combatRng = (S.RNG && S.RNG.stream) ? S.RNG.stream('combat') : null;
        var ka = (combatRng && typeof combatRng.range === 'function')
          ? combatRng.range(0, S.TAU)
          : Math.random() * S.TAU;
        var kp = (g && foe === g.boss) ? 320 : 480;

        foe.vx = Math.cos(ka) * kp;
        foe.vy = Math.sin(ka) * kp;
        foe.knockT = 0.45;
        if (foe.act !== undefined) foe.act = null;
        player.invuln = Math.max(player.invuln || 0, 0.3);

        if (S.Audio && S.Audio.parry) S.Audio.parry();
        if (S.fx) {
          S.fx.burst(
            player.x + Math.cos(from) * 24,
            player.y + Math.sin(from) * 24,
            22, 'rgba(185,232,255,0.95)', 420, 2.2, 0.6
          );
          S.fx.ring(
            player.x + Math.cos(from) * 18,
            player.y + Math.sin(from) * 18,
            8, 260, 0.35, 'rgba(170,225,255,0.8)', 3
          );
        }
        if (S.Camera && S.Camera.shake) S.Camera.shake(9, 0.3);
        if (g) {
          g.hitstop = Math.max(g.hitstop || 0, 0.1);
          if (g.addFloater) {
            g.addFloater(player.x, player.y - 30, '云剑 · 格挡', 'rgba(180,230,255,0.95)');
          }
        }
        payload.prevented = true;
      }
    }
  });

  /* 3. 调试用主动道具：用于验证房间充能、施放与 activeUse 事件链路 */
  S.Content.register({
    id: 'debug_ember_orb',
    kind: 'active',
    name: { zh: '调试余烬宝珠', en: 'DEBUG EMBER ORB' },
    desc: { zh: '调试用主动道具：释放余火冲击波并小幅回复生命。' },
    tags: ['debug'],
    pools: [],
    weight: 0,
    icon: 'debug_ember_orb',
    charge: 3,
    scaling: 'arcane',
    onUse: function (ctx) {
      ctx = ctx || {};
      var g = ctx.game || S.Game;
      var p = ctx.player || (g && g.player);
      if (!p || p.dead) return false;

      var arc = (p.attrs && typeof p.attrs.arcane === 'number') ? p.attrs.arcane : 10;
      var healAmt = Math.round(12 + arc * 0.8);
      p.hp = Math.min(p.hpMax, p.hp + healAmt);

      if (S.fx) {
        S.fx.ring(p.x, p.y, 18, 360, 0.45, 'rgba(255,150,70,0.9)', 3);
        S.fx.burst(p.x, p.y, 24, 'rgba(255,172,88,0.95)', 320, 2.4, 0.6);
      }
      if (S.Audio && S.Audio.heal) S.Audio.heal();
      if (g && g.addFloater) {
        g.addFloater(p.x, p.y - 30, '余烬复苏 +' + healAmt, 'rgba(255,190,110,0.95)');
      }
      return true;
    }
  });

  /* 4. 采血瓶（v0.5.0 占位消耗品条目，进入商店池） */
  var bvCfg = S.ConsumableConfig.bloodVial;
  S.Content.register({
    id: 'blood_vial',
    kind: 'consumable',
    name: { zh: '采血瓶', en: 'BLOOD VIAL' },
    desc: { zh: '封存圣血的小瓶，饮下后按最大生命比例回复生命（使用期间减速，受击可打断）。' },
    tags: ['consumable', 'heal'],
    pools: ['shop'],
    weight: 1,
    icon: 'blood_vial',
    price: bvCfg.price,
    maxStack: bvCfg.maxStack,
    useTime: bvCfg.useTime,
    moveMul: bvCfg.moveMul,
    interruptible: bvCfg.interruptible,
    onUse: function (ctx) {
      ctx = ctx || {};
      var g = ctx.game || S.Game;
      var p = ctx.player || (g && g.player);
      if (!p || p.dead) return false;

      var cfg = (S.ConsumableConfig && S.ConsumableConfig.bloodVial) || bvCfg;
      var heal = Math.max(1, Math.round(p.hpMax * cfg.healRatio));
      var before = p.hp;
      p.hp = Math.min(p.hpMax, p.hp + heal);
      var gained = Math.max(0, p.hp - before);

      if (S.Audio && S.Audio.heal) S.Audio.heal();
      if (S.fx) {
        S.fx.ring(p.x, p.y, 12, 180, 0.38, 'rgba(220,76,72,0.88)', 2.5);
        S.fx.burst(p.x, p.y, 18, 'rgba(235,96,86,0.92)', 220, 2.0, 0.55);
      }
      if (g && g.addFloater) {
        g.addFloater(
          p.x, p.y - 30,
          gained > 0 ? ('采血瓶 +' + gained) : '采血瓶（生命已满）',
          'rgba(244,128,120,0.96)'
        );
      }
      return true;
    }
  });

  /* 5. 调试用消耗品：回满精力（不进任何正式池） */
  S.Content.register({
    id: 'debug_stamina_tonic',
    kind: 'consumable',
    name: { zh: '调试精力露', en: 'DEBUG TONIC' },
    desc: { zh: '调试用消耗品：饮下后立即回满精力。' },
    tags: ['debug'],
    pools: [],
    weight: 0,
    icon: 'stamina_tonic',
    price: 0,
    maxStack: 10,
    useTime: 0.25,
    moveMul: 0.6,
    interruptible: true,
    onUse: function (ctx) {
      ctx = ctx || {};
      var g = ctx.game || S.Game;
      var p = ctx.player || (g && g.player);
      if (!p || p.dead) return false;

      p.st = p.stMax;
      if (S.Audio && S.Audio.heal) S.Audio.heal();
      if (S.fx) {
        S.fx.ring(p.x, p.y, 12, 170, 0.36, 'rgba(110,210,136,0.88)', 2.5);
        S.fx.burst(p.x, p.y, 16, 'rgba(136,226,158,0.92)', 200, 1.9, 0.5);
      }
      if (g && g.addFloater) {
        g.addFloater(p.x, p.y - 30, '精力回满', 'rgba(136,226,158,0.96)');
      }
      return true;
    }
  });
})();
