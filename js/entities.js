/* =====================================================================
 *  灰烬余火 · ASHES REMAIN
 *  entities.js —— 玩家 / 敌人 / 灰烬之王 / 弹道 / 地面陷阱（逻辑与战斗状态机）
 *
 *  说明：本模块保留 v0.1.4 全部战斗参数与手感；所有角色/特效绘制委托给 S.Renderer。
 * ===================================================================== */
var S = (window.S = window.S || {});

S.shadow = function (ctx, x, y, r) {
  if (S.Renderer) S.Renderer.drawShadow(ctx, x, y, r);
};

S.hpBar = function (ctx, x, y, w, h, ratio, color) {
  if (S.Renderer) S.Renderer.drawHpBar(ctx, x, y, w, h, ratio, color);
};

S.poiseBar = function (ctx, x, y, w, h, ratio, opts) {
  if (S.Renderer && S.Renderer.drawPoiseBar) S.Renderer.drawPoiseBar(ctx, x, y, w, h, ratio, opts);
};

/* =====================================================================
 *  玩家
 * ===================================================================== */
S.ATTACKS = {
  light: { windup: 0.10, active: 0.10, recover: 0.16, range: 100, arc: 2.0, dmg: 24, poise: 20, stam: 14, step: 2.0 },
  heavy: { windup: 0.34, active: 0.13, recover: 0.40, range: 126, arc: 1.55, dmg: 50, poise: 50, stam: 30, step: 3.0 }
};

/* 盗贼专属：末影剑掷出后改用随身小刀，范围与伤害都低于普通轻击 */
S.KNIFE_ATTACK = { windup: 0.08, active: 0.08, recover: 0.14, range: 55, arc: 1.9, dmg: 9, poise: 8, stam: 6, step: 1.2 };

S.Player = class Player {
  constructor(x, y, classId) {
    var cls = (S.CLASSES && S.CLASSES.get) ? S.CLASSES.get(classId) : null;
    var rawAttrs = cls ? cls.attrs : { vigor: 10, endurance: 10, strength: 10, dexterity: 10, arcane: 10 };
    var stats = S.Stats.computePlayerStats(rawAttrs);

    this.x = x; this.y = y;
    this.r = 19;
    this.vx = 0; this.vy = 0;
    this.classId = cls ? cls.id : 'vagabond';
    this.classInfo = cls;
    this.attrs = S.Stats.sanitizeAttrs(rawAttrs);
    this.stats = stats;

    this.hpMax = stats.maxHp;
    this.hp = this.hpMax;
    this.stMax = stats.maxStamina;
    this.st = this.stMax;
    this.stRegen = stats.staminaRegen;
    this.speed = stats.moveSpeed;
    this.guardSpeed = stats.guardSpeed;
    this.baseRange = stats.attackDistance;
    this.baseArc = stats.attackRange;
    this.poiseMax = stats.poise;
    this.poise = this.poiseMax;
    this.damageReduction = stats.damageReduction;

    this.face = -Math.PI / 2;
    this.aim = this.face;
    this.state = 'idle';
    this.t = 0;
    this.dead = false;
    this.deathT = 0;
    this.invuln = 0;
    this.parryT = 0;
    this.stDelay = 0;
    this.attack = null;
    this.attackType = null;
    this.attackHits = null;
    this.didSwing = false;
    this.didRiposte = false;
    this.rollDir = 0;
    this.normalHurtDur = +Math.max(0.16, 0.36 - (stats.poise - 40) * 0.004).toFixed(3);
    this.hurtDur = this.normalHurtDur;
    this.flash = 0;
    this.hurtFlash = 0;
    this.riposteTarget = null;
    this.useItem = null;
    this.blocking = false;
    this.walkT = Math.random() * 10;
    this.footT = 0;

    /* 末影剑：蓄力 / 掷剑 / 瞬移 / 拾回状态 */
    this.chargeDist = 0;
    this.fxT = 0;
    this.swordOut = false;
    this.swordX = 0;
    this.swordY = 0;
    this.blinkCd = 0;
    this.swordPickT = 0;

    /* 雷公电母：玩家电荷 / 云剑电荷 / 剑电荷 / 电麻痹 */
    this.charge = null;
    this.cloudCharge = null;
    this.swordCharge = null;
    this.stunT = 0;
    this.swordWeaponId = null;

    if (S.Mods) this.recalcStats();
  }

  recalcStats() {
    var oldHp = this.hp;
    var oldMaxHp = this.hpMax || 0;
    var oldSt = this.st;
    var oldMaxSt = this.stMax || 0;
    var base = S.Stats.computePlayerStats(this.attrs);
    var run = (S.Game && S.Game.run) ? S.Game.run : null;
    var stats = (S.Mods && S.Mods.compute) ? S.Mods.compute(base, run).stats : base;
    this.stats = stats;

    /* 最大生命变化时按比例缩放当前生命（存活至少保留 1，死亡不复活） */
    var newMaxHp = Math.max(1, stats.maxHp);
    if (this.dead || oldHp <= 0) {
      this.hp = 0;
    } else if (oldMaxHp <= 0) {
      this.hp = newMaxHp;
    } else {
      this.hp = S.clamp(Math.max(1, Math.round((oldHp / oldMaxHp) * newMaxHp)), 1, newMaxHp);
    }
    this.hpMax = newMaxHp;

    /* 精力上限变化时按比例缩放当前精力 */
    var newMaxSt = Math.max(1, stats.maxStamina);
    if (oldSt <= 0) {
      this.st = 0;
    } else if (oldMaxSt <= 0) {
      this.st = newMaxSt;
    } else {
      this.st = S.clamp(Math.max(1, Math.round((oldSt / oldMaxSt) * newMaxSt)), 1, newMaxSt);
    }
    this.stMax = newMaxSt;

    this.stRegen = stats.staminaRegen;
    this.speed = stats.moveSpeed;
    this.guardSpeed = stats.guardSpeed;
    this.baseRange = stats.attackDistance;
    this.baseArc = stats.attackRange;
    this.poiseMax = stats.poise;
    this.poise = (typeof this.poise === 'number') ? Math.min(this.poise, this.poiseMax) : this.poiseMax;
    this.damageReduction = stats.damageReduction;
    this.normalHurtDur = +Math.max(0.16, 0.36 - (stats.poise - 40) * 0.004).toFixed(3);
    if (this.state !== 'hurt' || this.hurtDur <= 0.5) {
      this.hurtDur = this.normalHurtDur;
    }
    return stats;
  }

  getMoveset() {
    var w = (S.Game && S.Game.run && S.Game.run.getEquippedWeapon)
      ? S.Game.run.getEquippedWeapon()
      : null;
    return (w && w.moveset) ? w.moveset : S.ATTACKS;
  }

  get alive() { return !this.dead; }

  getStatusProcHook(baseBuildup) {
    var mul = (baseBuildup === undefined || baseBuildup === null) ? 1 : Number(baseBuildup);
    if (!isFinite(mul)) mul = 1;
    return {
      buildup: +(this.stats.statusBuildup * mul).toFixed(1),
      procChance: this.stats.statusProcChance,
      active: false
    };
  }

  canAct() {
    return this.state === 'idle' || this.state === 'guard';
  }

  update(dt) {
    if (this.dead) { this.deathT += dt; return; }

    this.t += dt;
    this.walkT += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.parryT = Math.max(0, this.parryT - dt);
    this.stDelay = Math.max(0, this.stDelay - dt);
    this.flash = Math.max(0, this.flash - dt * 4);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.6);
    this.blinkCd = Math.max(0, this.blinkCd - dt);
    this.swordPickT = Math.max(0, this.swordPickT - dt);

    if (this.charge) {
      this.charge.t -= dt;
      if (this.charge.t <= 0) this.charge = null;
    }
    if (this.cloudCharge) {
      this.cloudCharge.t -= dt;
      if (this.cloudCharge.t <= 0) this.cloudCharge = null;
    }
    if (this.stunT > 0) {
      this.stunT -= dt;
      this.vx *= Math.pow(0.01, dt);
      this.vy *= Math.pow(0.01, dt);
      S.World.moveCircle(this, this.vx * dt, this.vy * dt);
      if (S.fx && Math.random() < dt * 22) {
        S.fx.spark(this.x + S.rand(-14, 14), this.y + S.rand(-20, 4),
          S.rand(-50, 50), S.rand(-90, -20), 0.28, 1.7, 'rgba(170,220,255,0.9)');
      }
      if (this.stunT <= 0) {
        this.stunT = 0;
        this.state = 'idle';
        this.t = 0;
      }
      return;
    }

    var inp = S.Input;
    var aim = inp.aimAngle(this.x, this.y);
    this.aim = aim;

    /* 体力自动回复：出手 / 翻滚后稍作停顿即开始恢复 */
    if (this.stDelay <= 0 && this.state !== 'roll' && this.state !== 'attack' && this.state !== 'riposte' && this.state !== 'charge') {
      this.st = Math.min(this.stMax, this.st + this.stRegen * dt);
    }

    switch (this.state) {
      case 'idle': this.updateIdle(dt, aim); break;
      case 'guard': this.updateGuard(dt, aim); break;
      case 'roll': this.updateRoll(dt); break;
      case 'attack': this.updateAttack(dt); break;
      case 'riposte': this.updateRiposte(dt); break;
      case 'use_item': this.updateUseItem(dt); break;
      case 'charge': this.updateCharge(dt); break;
      case 'hurt': this.updateHurt(dt); break;
    }

    S.World.moveCircle(this, this.vx * dt, this.vy * dt);
    S.World.eject(this);

    /* 走到插在地上的末影剑上会自动拾回（不一定要右键瞬移） */
    if (this.swordOut && this.swordPickT <= 0 &&
        S.dist(this.x, this.y, this.swordX, this.swordY) < 38) {
      this.pickSword();
    }

  }

  walk(dt, speed) {
    var inp = S.Input;
    var ix = inp.moveX(), iy = inp.moveY();
    var len = Math.sqrt(ix * ix + iy * iy);
    var tx = 0, ty = 0;
    if (len > 0) { tx = ix / len * speed; ty = iy / len * speed; }
    this.vx = S.approach(this.vx, tx, 2800 * dt);
    this.vy = S.approach(this.vy, ty, 2800 * dt);

    if (len > 0 && speed > 150) {
      this.footT -= dt;
      if (this.footT <= 0) {
        this.footT = 0.16;
        S.fx.dot(
          this.x + S.rand(-7, 7), this.y + 11,
          S.rand(-10, 10), S.rand(-18, -4),
          0.45, S.rand(0.8, 2), 'rgba(155,152,158,0.24)', { drag: 1 }
        );
      }
    }
  }

  updateIdle(dt, aim) {
    var inp = S.Input;
    var ms = this.getMoveset();
    this.face = aim;
    this.blocking = false;

    /* 末影剑离手：只能移动 / 翻滚 / 互动，右键瞬移（不能格挡）；
     * 盗贼例外：可以用随身小刀攻击，并且移速更快 */
    if (this.swordOut) {
      var disarmedEnder = this.hasEnderSword();
      var bandit = this.classId === 'bandit' && disarmedEnder;
      if (bandit && inp.mouse.leftHit && this.st >= S.KNIFE_ATTACK.stam) { this.startKnifeAttack(aim); return; }
      if (inp.mouse.rightHit) { if (disarmedEnder) this.tryBlink(); return; }
      if (inp.justPressed('Space') && this.st >= 20) { this.startRoll(); return; }
      if (inp.justPressed('KeyE')) { S.Game.interact(); return; }
      if (inp.justPressed('KeyQ') && S.Game && S.Game.useActiveItem) { S.Game.useActiveItem(); }
      var swordUseKey = (S.ConsumableConfig && S.ConsumableConfig.keys && S.ConsumableConfig.keys.use) || 'KeyR';
      if (inp.justPressed(swordUseKey) && this.startUseConsumable()) { return; }
      this.walk(dt, bandit ? this.speed * 1.35 : this.speed);
      return;
    }

    if ((inp.justPressed('ShiftLeft') || inp.justPressed('ShiftRight')) && this.st > 0) {
      this.parryT = 0.17;
      S.fx.ring(this.x, this.y, 24, 70, 0.22, 'rgba(190,215,255,0.45)', 2);
    }
    if (inp.shift() && this.st > 0) { this.state = 'guard'; this.t = 0; return; }

    if (inp.justPressed('Space') && this.st >= 20) { this.startRoll(); return; }
    if (inp.mouse.leftHit && this.st >= ms.light.stam * 0.6) { this.startAttack('light', aim); return; }
    if (inp.mouse.rightHit && this.hasEnderSword()) { this.startCharge(aim); return; }
    if (inp.mouse.rightHit && !this.hasEnderSword() && this.st >= ms.heavy.stam * 0.6) { this.startAttack('heavy', aim); return; }
    if (inp.justPressed('KeyE')) { S.Game.interact(); return; }
    if (inp.justPressed('KeyQ') && S.Game && S.Game.useActiveItem) { S.Game.useActiveItem(); }
    var useItemKey = (S.ConsumableConfig && S.ConsumableConfig.keys && S.ConsumableConfig.keys.use) || 'KeyR';
    if (inp.justPressed(useItemKey) && this.startUseConsumable()) { return; }

    this.walk(dt, this.speed);
  }

  updateGuard(dt, aim) {
    var inp = S.Input;
    var ms = this.getMoveset();
    this.face = aim;
    this.blocking = true;

    if (this.swordOut) {
      this.state = 'idle';
      this.blocking = false;
      this.updateIdle(dt, aim);
      return;
    }
    if (!inp.shift()) {
      this.state = 'idle';
      this.t = 0;
      this.blocking = false;
      this.updateIdle(dt, aim);
      return;
    }
    if (inp.justPressed('Space') && this.st >= 20) { this.startRoll(); return; }
    if (inp.mouse.leftHit && this.st >= ms.light.stam * 0.6) { this.startAttack('light', aim); return; }
    if (inp.mouse.rightHit && this.hasEnderSword()) { this.startCharge(aim); return; }
    if (inp.mouse.rightHit && !this.hasEnderSword() && this.st >= ms.heavy.stam * 0.6) { this.startAttack('heavy', aim); return; }
    if (inp.justPressed('KeyE')) { S.Game.interact(); return; }
    if (inp.justPressed('KeyQ') && S.Game && S.Game.useActiveItem) { S.Game.useActiveItem(); }
    var useItemKey = (S.ConsumableConfig && S.ConsumableConfig.keys && S.ConsumableConfig.keys.use) || 'KeyR';
    if (inp.justPressed(useItemKey) && this.startUseConsumable()) { return; }

    this.walk(dt, this.guardSpeed);
  }

  startUseConsumable(id) {
    if (!this.alive || (this.state !== 'idle' && this.state !== 'guard')) return false;
    var run = (S.Game && S.Game.run) ? S.Game.run : null;
    if (!run) return false;

    var targetId = id;
    var def = null;
    if (typeof targetId === 'string' && targetId) {
      if (!(run.consumables && run.consumables[targetId] > 0)) return false;
      def = S.Content ? S.Content.get(targetId) : null;
    } else {
      var sel = typeof run.getSelectedConsumable === 'function' ? run.getSelectedConsumable() : null;
      if (!sel || !(sel.count > 0)) return false;
      targetId = sel.id;
      def = sel.def || (S.Content ? S.Content.get(targetId) : null);
    }
    if (!def || def.kind !== 'consumable') return false;

    var cfg = S.ConsumableConfig || {};
    var dur = (typeof def.useTime === 'number' && isFinite(def.useTime) && def.useTime >= 0)
      ? def.useTime
      : (typeof cfg.defaultUseTime === 'number' ? cfg.defaultUseTime : 0.35);
    var moveMul = (typeof def.moveMul === 'number' && isFinite(def.moveMul) && def.moveMul >= 0)
      ? def.moveMul
      : (typeof cfg.defaultMoveMul === 'number' ? cfg.defaultMoveMul : 0.5);
    var interruptible = (def.interruptible !== undefined)
      ? !!def.interruptible
      : (cfg.defaultInterruptible !== undefined ? !!cfg.defaultInterruptible : true);

    this.state = 'use_item';
    this.t = 0;
    this.blocking = false;
    this.parryT = 0;
    this.useItem = {
      id: targetId,
      def: def,
      dur: dur,
      moveMul: moveMul,
      interruptible: interruptible
    };
    return true;
  }

  updateUseItem(dt) {
    var u = this.useItem;
    if (!u) {
      this.state = 'idle';
      this.t = 0;
      return;
    }
    this.face = this.aim;
    this.blocking = false;
    /* 使用期间禁止攻击、翻滚、举盾、弹反、处决，按 moveMul 减速移动 */
    this.walk(dt, this.speed * u.moveMul);

    if (this.t >= u.dur) {
      var useId = u.id;
      this.useItem = null;
      this.state = 'idle';
      this.t = 0;
      var run = (S.Game && S.Game.run) ? S.Game.run : null;
      if (run && typeof run.useConsumable === 'function') {
        run.useConsumable(useId, {
          run: run,
          game: S.Game || null,
          player: this,
          world: S.World || null
        });
      }
    }
  }

  startRoll() {
    var inp = S.Input;
    var ix = inp.moveX(), iy = inp.moveY();
    this.rollDir = (ix || iy) ? Math.atan2(iy, ix) : this.face + Math.PI;
    this.state = 'roll';
    this.t = 0;
    this.face = this.rollDir;
    this.invuln = 0.30;
    this.st -= 20;
    if (this.st < 0) this.st = 0;
    this.stDelay = 0.55;
    this.blocking = false;
    this.vx = Math.cos(this.rollDir) * 660;
    this.vy = Math.sin(this.rollDir) * 660;
    S.Audio.roll();
    for (var i = 0; i < 9; i++) {
      var a = this.rollDir + Math.PI + S.rand(-0.7, 0.7);
      S.fx.dot(
        this.x, this.y + 8,
        Math.cos(a) * S.rand(20, 90), Math.sin(a) * S.rand(20, 90) - 20,
        S.rand(0.3, 0.6), S.rand(1.5, 3.5), 'rgba(155,155,165,0.24)', { drag: 2 }
      );
    }
    if (S.Events) {
      S.Events.emit('playerRoll', {
        run: (S.Game && S.Game.run) ? S.Game.run : null,
        player: this,
        dir: this.rollDir
      });
    }
  }

  updateRoll(dt) {
    this.vx *= Math.pow(0.012, dt);
    this.vy *= Math.pow(0.012, dt);
    this.face = this.rollDir;
    if (this.t < 0.24 && Math.random() < 0.6) {
      S.fx.dot(this.x + S.rand(-8, 8), this.y + 9, S.rand(-16, 16), S.rand(-20, 0), 0.4, S.rand(1, 2.6), 'rgba(160,160,170,0.22)', { drag: 2 });
    }
    if (this.t >= 0.34) {
      this.state = 'idle';
      this.t = 0;
      this.vx *= 0.35;
      this.vy *= 0.35;
    }
  }

  startAttack(type, aim) {
    var ms = this.getMoveset();
    var base = ms[type] || S.ATTACKS[type];
    var st = this.stats;
    var atkSpd = Math.max(0.4, st.attackSpeed || 1);
    var isHeavy = type === 'heavy';
    var a = {
      windup: +Math.max(0.05, base.windup / atkSpd).toFixed(4),
      active: +Math.max(0.06, base.active / atkSpd).toFixed(4),
      recover: +Math.max(0.06, base.recover / atkSpd).toFixed(4),
      dur: +Math.max(0.06, 0.16 / atkSpd).toFixed(4),
      range: Math.round((isHeavy ? st.heavyAttackDistance : st.attackDistance) * (base.range / (isHeavy ? 126 : 100))),
      arc: +((isHeavy ? st.heavyAttackRange : st.attackRange) * (base.arc / (isHeavy ? 1.55 : 2.0))).toFixed(3),
      dmg: Math.round(base.dmg * st.attackPower),
      poise: base.poise,
      stam: base.stam,
      step: base.step
    };
    this.state = 'attack';
    this.t = 0;
    this.attack = a;
    this.attackType = type;
    this.attackHits = [];
    this.didSwing = false;
    this.st -= a.stam;
    if (this.st < 0) this.st = 0;
    this.stDelay = 0.5;
    this.blocking = false;
    this.face = aim;
    this.vx *= 0.15;
    this.vy *= 0.15;
    S.Audio.slash(isHeavy);
  }

  /* 盗贼专属：末影剑离手后的小刀攻击（范围 / 伤害均低于普通轻击） */
  startKnifeAttack(aim) {
    var base = S.KNIFE_ATTACK;
    var st = this.stats;
    var atkSpd = Math.max(0.4, st.attackSpeed || 1);
    var a = {
      windup: +Math.max(0.05, base.windup / atkSpd).toFixed(4),
      active: +Math.max(0.06, base.active / atkSpd).toFixed(4),
      recover: +Math.max(0.06, base.recover / atkSpd).toFixed(4),
      dur: +Math.max(0.06, 0.12 / atkSpd).toFixed(4),
      range: Math.round(st.attackDistance * (base.range / 100)),
      arc: +Math.min(2.0, (st.attackRange || 2.0) * (base.arc / 2.0)).toFixed(3),
      dmg: Math.round(base.dmg * st.attackPower),
      poise: base.poise,
      stam: base.stam,
      step: base.step
    };
    this.state = 'attack';
    this.t = 0;
    this.attack = a;
    this.attackType = 'knife';
    this.attackHits = [];
    this.didSwing = false;
    this.st -= a.stam;
    if (this.st < 0) this.st = 0;
    this.stDelay = 0.5;
    this.blocking = false;
    this.face = aim;
    this.vx *= 0.15;
    this.vy *= 0.15;
    S.Audio.slash(false);
  }

  updateAttack(dt) {
    var a = this.attack;
    if (!a) { this.state = 'idle'; return; }

    var lunge = 0;
    if (this.t < a.windup + a.active) lunge = a.step * 60;
    this.vx = Math.cos(this.face) * lunge;
    this.vy = Math.sin(this.face) * lunge;

    if (!this.didSwing && this.t >= a.windup) {
      this.didSwing = true;
      var hasCloud = !!(S.Game && S.Game.run && S.Game.run.hasItem('cloud_sword'));
      var col = this.attackType === 'heavy'
        ? (hasCloud ? 'rgba(182,236,255,0.96)' : 'rgba(255,214,160,0.95)')
        : (hasCloud ? 'rgba(168,228,255,0.95)' : 'rgba(232,240,255,0.95)');
      S.fx.swing(
        this.x + Math.cos(this.face) * 16,
        this.y + Math.sin(this.face) * 16,
        this.face, a.arc, a.range * 0.95, a.dur || 0.16, col
      );
      S.Camera.shake(this.attackType === 'heavy' ? 3.5 : 1.6, 0.12);
      for (var i = 0; i < 5; i++) {
        var ang = this.face + S.rand(-a.arc / 2, a.arc / 2);
        S.fx.spark(
          this.x + Math.cos(ang) * a.range * 0.5, this.y + Math.sin(ang) * a.range * 0.5,
          Math.cos(ang) * S.rand(40, 160), Math.sin(ang) * S.rand(40, 160),
          S.rand(0.1, 0.22), 1.3, hasCloud ? 'rgba(190,238,255,0.9)' : 'rgba(255,245,220,0.85)'
        );
      }
    }

    if (this.t >= a.windup && this.t <= a.windup + a.active) {
      S.Game.playerHitArc(this, this.face, a.range, a.arc, a.dmg, a.poise, this.attackHits);
    }

    if (this.t >= a.windup + a.active + a.recover) {
      this.state = 'idle';
      this.t = 0;
      this.attack = null;
      this.vx *= 0.2;
      this.vy *= 0.2;
    }
  }

  startRiposte(target) {
    this.state = 'riposte';
    this.t = 0;
    this.riposteTarget = target;
    this.didRiposte = false;
    this.invuln = 0.5;
    this.blocking = false;
    this.face = Math.atan2(target.y - this.y, target.x - this.x);
    this.vx = 0; this.vy = 0;
    S.Audio.slash(true);
  }

  updateRiposte(dt) {
    var e = this.riposteTarget;
    if (e && !e.dead) {
      var d = S.dist(this.x, this.y, e.x, e.y);
      var ang = Math.atan2(e.y - this.y, e.x - this.x);
      this.face = ang;
      if (d > 56) {
        this.vx = Math.cos(ang) * 320;
        this.vy = Math.sin(ang) * 320;
      } else {
        this.vx = 0; this.vy = 0;
      }
      if (!this.didRiposte && this.t > 0.24) {
        this.didRiposte = true;
        if (S.dist(this.x, this.y, e.x, e.y) < 145) {
          var riposteDmg = Math.round((e.riposteDamage || 100) * (this.stats.riposteMul || 1));
          e.takeDamage(riposteDmg, 100, this.x, this.y, { riposte: true, statusHook: this.getStatusProcHook(1.4) });
          if (S.Events) {
            S.Events.emit('riposte', {
              run: (S.Game && S.Game.run) ? S.Game.run : null,
              player: this,
              target: e,
              dmg: riposteDmg
            });
          }
          S.fx.burst(e.x, e.y, 34, 'rgba(255,90,60,0.95)', 420, 2.6, 0.75);
          S.fx.ring(e.x, e.y, 12, 220, 0.45, 'rgba(255,200,140,0.7)', 3);
          S.Camera.shake(10, 0.32);
          S.Game.hitstop = Math.max(S.Game.hitstop, 0.1);
          S.Audio.hit(true);
        }
      }
    } else {
      this.vx = 0; this.vy = 0;
    }
    if (this.t > 0.7) {
      this.state = 'idle';
      this.t = 0;
      this.riposteTarget = null;
    }
  }

  updateHurt(dt) {
    this.vx *= Math.pow(0.01, dt);
    this.vy *= Math.pow(0.01, dt);
    if (this.t >= this.hurtDur) {
      this.state = 'idle';
      this.t = 0;
      this.hurtDur = this.normalHurtDur;
    }
  }

  /* ===================== 末影剑：蓄力 / 掷剑 / 瞬移 ===================== */

  hasEnderSword() {
    var run = (S.Game && S.Game.run) ? S.Game.run : null;
    return !!(run && run.equippedWeapon === 'ender_sword');
  }

  startCharge(aim) {
    if (this.swordOut) return false;
    if (this.st < 20) {
      if (S.Game && S.Game.msg) S.Game.msg('体力不足 · 无法蓄力', 'warn', 1.2);
      return false;
    }
    this.state = 'charge';
    this.t = 0;
    this.chargeDist = 0;
    this.face = aim;
    this.aim = aim;
    this.blocking = false;
    this.attack = null;
    this.attackHits = null;
    this.vx *= 0.3;
    this.vy *= 0.3;
    this.stDelay = 0;
    if (S.Audio && S.Audio.tone) S.Audio.tone(220, 0.18, 'sine', 0.08, 330);
    if (S.fx) S.fx.ring(this.x, this.y, 12, 120, 0.35, 'rgba(178,142,255,0.55)', 2);
    return true;
  }

  updateCharge(dt) {
    var inp = S.Input;
    this.face = this.aim;
    this.blocking = false;
    this.walk(dt, this.speed * 0.72);

    /* 光圈沿朝向推进：最远 480，且被墙体/雾门/未清理房间卡住 */
    var maxD = this.chargeMaxDist();
    this.chargeDist = Math.min(this.chargeDist + 430 * dt, maxD, 480);
    var fully = this.chargeDist >= maxD - 0.5;

    /* 蓄力持续消耗体力（绿的精力条）；蓄满光圈之后不再继续扣体力 */
    if (!fully) {
      this.st -= 34 * dt;
      if (this.st <= 0) {
        this.st = 0;
        this.throwSword();
        return;
      }
    }

    /* 光圈处拖出余烬 */
    this.fxT -= dt;
    if (this.fxT <= 0 && S.fx) {
      this.fxT = 0.05;
      var rp = this.chargePoint();
      S.fx.dot(
        rp.x + S.rand(-16, 16), rp.y + S.rand(-10, 10),
        S.rand(-10, 10), S.rand(-26, -8),
        S.rand(0.3, 0.6), S.rand(1, 2.2), 'rgba(178,142,255,0.8)', { drag: 2 }
      );
    }

    /* 蓄满后不再自动投出，只有松手（或体力耗尽 / 受击）才会掷剑 */
    if (!inp.mouse.right) this.throwSword();
  }

  chargeRoom() {
    var room = (S.World && S.World.roomAt) ? S.World.roomAt(this.x, this.y) : null;
    if (!room && S.Game) room = S.Game.currentRoom;
    return room || null;
  }

  /* 房间是否已经清理干净（没有活着的敌人 / Boss） */
  isRoomCleared(room) {
    if (!room) return false;
    var game = S.Game;
    if (game && game.roomHasEnemies && game.roomHasEnemies(room)) return false;
    if (room === S.World.bossRoom && game && game.boss && !game.boss.dead && !game.bossDefeated) return false;
    return true;
  }

  /* 两个房间之间是否存在一条“只经过已清理房间与开启的门”的通路 */
  roomsConnected(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    if (!this.isRoomCleared(a) || !this.isRoomCleared(b)) return false;
    var seen = Object.create(null);
    var keyOf = function (r) { return r.gx + ',' + r.gy; };
    var queue = [a];
    seen[keyOf(a)] = true;
    while (queue.length) {
      var r = queue.shift();
      for (var i = 0; i < r.links.length; i++) {
        var nb = r.links[i];
        var k = keyOf(nb);
        if (seen[k]) continue;
        if (!this.isRoomCleared(nb)) continue;
        if (nb === b) return true;
        seen[k] = true;
        queue.push(nb);
      }
    }
    return false;
  }

  /* 光圈沿朝向推进：可以穿过开启的门进入已清理的房间，但会被
   * 墙体、雾门（封印中的门）以及还没清理的房间挡住，最远 480。 */
  chargeMaxDist() {
    var room = this.chargeRoom();
    if (!room) return 0;
    var dx = Math.cos(this.face), dy = Math.sin(this.face);
    var maxD = 0;
    var lastInside = 0;
    var curRoom = room;
    var blockedByRoom = false;
    for (var d = 0; d <= 480; d += 4) {
      var x = this.x + dx * d;
      var y = this.y + dy * d;
      if (S.World.circleHitsWall && S.World.circleHitsWall(x, y, 10)) break;
      var r = (S.World.roomAt) ? S.World.roomAt(x, y) : null;
      if (r) {
        if (r !== curRoom) {
          if (!this.isRoomCleared(r)) { blockedByRoom = true; break; }
          curRoom = r;
        }
        lastInside = d;
      }
      maxD = d;
    }
    return Math.min(480, blockedByRoom ? lastInside : maxD);
  }

  chargePoint() {
    var d = Math.max(0, Math.min(this.chargeDist || 0, this.chargeMaxDist()));
    return { x: this.x + Math.cos(this.face) * d, y: this.y + Math.sin(this.face) * d, d: d };
  }

  throwSword() {
    var pt = this.chargePoint();
    var room = this.chargeRoom();
    if (pt.d < 40 && room) {
      var d2 = Math.min(80, this.chargeMaxDist());
      pt = { x: this.x + Math.cos(this.face) * d2, y: this.y + Math.sin(this.face) * d2, d: d2 };
    }
    this.swordOut = true;
    this.swordWeaponId = 'ender_sword';
    this.swordX = pt.x;
    this.swordY = pt.y;
    this.blinkCd = 0.8;
    if (S.Game) S.Game.elecFieldId = (S.Game.elecFieldId || 0) + 1;
    this.swordPickT = 0.25;
    if (this.cloudCharge) {
      this.swordCharge = { polarity: this.cloudCharge.polarity };
      this.cloudCharge = null;
      if (S.fx) S.fx.ring(pt.x, pt.y, 8, 130, 0.32, 'rgba(160,220,255,0.9)', 2);
    }
    this.state = 'idle';
    this.t = 0;
    this.attack = null;
    this.chargeDist = 0;
    this.blocking = false;
    this.stDelay = 0.35;
    if (S.Audio && S.Audio.slash) S.Audio.slash(true);
    if (S.fx) {
      S.fx.burst(this.x + Math.cos(this.face) * 18, this.y + Math.sin(this.face) * 18, 16, 'rgba(170,132,255,0.92)', 340, 2.2, 0.5);
      S.fx.ring(pt.x, pt.y, 10, 160, 0.4, 'rgba(178,142,255,0.7)', 3);
      S.fx.burst(pt.x, pt.y, 18, 'rgba(196,160,255,0.9)', 260, 2.2, 0.55);
    }
    if (S.Camera && S.Camera.shake) S.Camera.shake(4, 0.16);
    this.enderLandingHit(pt.x, pt.y);
    if (S.Game && S.Game.msg) S.Game.msg('末影剑 · 掷出', 'rest', 1.2);
  }

  /* 落点小范围击退 + 少量伤害 */
  enderLandingHit(x, y) {
    var game = S.Game;
    if (!game) return;
    var room = (S.World && S.World.roomAt) ? S.World.roomAt(x, y) : null;
    if (!room) return;
    var list = [];
    for (var i = 0; i < game.enemies.length; i++) if (!game.enemies[i].dead) list.push(game.enemies[i]);
    if (game.boss && !game.boss.dead && game.boss.active) list.push(game.boss);
    for (var k = 0; k < list.length; k++) {
      var e = list[k];
      if (e.room && e.room !== room) continue;
      if (S.dist(x, y, e.x, e.y) > 78 + e.r) continue;
      e.takeDamage(10, 20, x, y, {});
      var ka = Math.atan2(e.y - y, e.x - x) + S.rand(-0.4, 0.4);
      e.vx = Math.cos(ka) * 420;
      e.vy = Math.sin(ka) * 420;
      e.knockT = 0.45;
      if (e.act !== undefined) e.act = null;
    }
  }

  tryBlink() {
    if (!this.swordOut) return false;
    var game = S.Game;
    if (this.blinkCd > 0) {
      if (game && game.msg) game.msg('瞬移冷却中', 'warn', 0.9);
      return false;
    }
    var swordRoom = (S.World && S.World.roomAt) ? S.World.roomAt(this.swordX, this.swordY) : null;
    var myRoom = this.chargeRoom();
    /* 允许跨房间瞬移，但只能经过“已清理房间 + 开启的门” */
    if (!swordRoom || !myRoom || !this.roomsConnected(myRoom, swordRoom)) {
      if (game && game.msg) game.msg('雾门阻挡 · 无法瞬移', 'warn', 1.4);
      return false;
    }

    var spot = this.findBlinkSpot(swordRoom);
    var ox = this.x, oy = this.y;
    this.x = spot.x;
    this.y = spot.y;
    this.vx = 0;
    this.vy = 0;
    this.state = 'idle';
    this.t = 0;
    this.swordOut = false;
    this.blinkCd = 0.5;
    this.invuln = Math.max(this.invuln, 0.18);
    if (S.World && S.World.eject) S.World.eject(this);
    if (S.fx) {
      S.fx.burst(ox, oy, 22, 'rgba(150,110,230,0.85)', 300, 2.4, 0.55);
      S.fx.ring(ox, oy, 10, 220, 0.35, 'rgba(160,120,240,0.7)', 3);
      S.fx.burst(this.x, this.y, 26, 'rgba(196,160,255,0.95)', 340, 2.4, 0.6);
      S.fx.ring(this.x, this.y, 12, 260, 0.4, 'rgba(210,180,255,0.8)', 3);
    }
    if (S.Audio && S.Audio.tone) S.Audio.tone(520, 0.18, 'triangle', 0.1, 900);
    if (S.Camera && S.Camera.shake) S.Camera.shake(5, 0.18);
    if (game && game.msg) game.msg('末影剑 · 瞬移', 'rest', 1.0);
    return true;
  }

  /* 在剑周围找一个能站的落点，优先靠近玩家这一侧 */
  findBlinkSpot(room) {
    var base = Math.atan2(this.y - this.swordY, this.x - this.swordX);
    for (var d = 26; d <= 120; d += 18) {
      for (var k = 0; k < 16; k++) {
        var a = base + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) / 8 * Math.PI;
        var x = this.swordX + Math.cos(a) * d;
        var y = this.swordY + Math.sin(a) * d;
        if (x < room.x0 + this.r || x > room.x1 - this.r) continue;
        if (y < room.y0 + this.r || y > room.y1 - this.r) continue;
        if (S.World.circleHitsWall && S.World.circleHitsWall(x, y, this.r)) continue;
        return { x: x, y: y };
      }
    }
    return { x: this.swordX, y: this.swordY };
  }

  /* 收剑回手的公共逻辑 */
  stowSword(message) {
    if (!this.swordOut) return false;
    this.swordOut = false;
    this.chargeDist = 0;
    this.blinkCd = 0;
    this.swordPickT = 0;
    this.swordCharge = null;
    this.swordWeaponId = null;
    this.stDelay = Math.max(this.stDelay, 0.2);
    if (this.state === 'charge') {
      this.state = 'idle';
      this.t = 0;
    }
    if (S.fx) S.fx.ring(this.x, this.y, 10, 140, 0.35, 'rgba(180,140,255,0.6)', 2);
    if (S.Audio && S.Audio.tone) S.Audio.tone(520, 0.12, 'triangle', 0.08, 760);
    if (message && S.Game && S.Game.msg) S.Game.msg(message, 'rest', 1.2);
    return true;
  }

  /* 走进新房间时自动收剑回手，避免空手卡关 */
  recallSword(silent) {
    return this.stowSword(silent ? '' : '末影剑 · 自动回手');
  }

  /* 走到插在地上的剑上把它捡回来 */
  pickSword() {
    if (!this.swordOut) return false;
    if (S.fx) S.fx.burst(this.swordX, this.swordY, 16, 'rgba(196,160,255,0.9)', 240, 2, 0.5);
    return this.stowSword(this.swordWeaponId === 'ender_sword' ? '拾回末影剑' : '拾回武器');
  }

  takeDamage(dmg, sx, sy, opt) {
    if (this.dead) return 0;
    if (this.invuln > 0) return 0;
    opt = opt || {};
    var rawDmg = dmg;
    var g = S.Game;
    var from = Math.atan2(sy - this.y, sx - this.x);
    var facing = Math.abs(S.angDiff(from, this.face)) < 1.4;

    /* 受击前置拦截钩子（云剑等格挡/免伤道具在此生效） */
    if (S.Events) {
      var pre = S.Events.emit('beforePlayerHurt', {
        run: g ? g.run : null,
        game: g,
        player: this,
        dmg: dmg,
        rawDmg: rawDmg,
        sx: sx,
        sy: sy,
        opt: opt,
        from: from,
        prevented: false
      });
      if (pre && pre.prevented) return 0;
    }

    /* 末影剑蓄力中受击：先把剑掷到光圈处再结算伤害 */
    if (this.state === 'charge') this.throwSword();

    /* 弹反判定 */
    if (this.state === 'guard' && facing && this.parryT > 0 && !opt.unblockable) {
      this.parryT = 0;
      this.invuln = 0.35;
      S.Audio.parry();
      S.fx.burst(this.x + Math.cos(from) * 22, this.y + Math.sin(from) * 22, 24, 'rgba(255,236,180,1)', 460, 2.2, 0.6);
      S.fx.ring(this.x + Math.cos(from) * 20, this.y + Math.sin(from) * 20, 8, 260, 0.35, 'rgba(255,240,200,0.8)', 3);
      S.Camera.shake(9, 0.3);
      g.hitstop = Math.max(g.hitstop, 0.12);
      g.onParry(opt.source || null);
      return 0;
    }

    var dr = this.stats ? (this.stats.damageReduction || 0) : 0;

    /* 格挡减伤 */
    var blocked = false;
    if (this.state === 'guard' && facing && !opt.unblockable) {
      var cost = dmg * 1.35;
      if (this.st >= cost) {
        blocked = true;
        this.st -= cost;
        this.stDelay = 0.7;
        dmg = Math.max(3, dmg * 0.22 * (1 - dr));
        this.vx -= Math.cos(from) * 150;
        this.vy -= Math.sin(from) * 150;
        S.Audio.block();
        S.fx.burst(this.x + Math.cos(from) * 18, this.y + Math.sin(from) * 18, 10, 'rgba(205,225,255,0.9)', 260, 1.6, 0.3);
        S.Camera.shake(4, 0.18);
        if (S.Events) {
          S.Events.emit('playerBlock', {
            run: g ? g.run : null,
            player: this,
            dmg: dmg,
            staminaCost: cost,
            guardBreak: false,
            source: opt.source || null
          });
        }
      } else {
        var prevSt = this.st;
        this.st = 0;
        this.stDelay = 0.9;
        dmg = dmg * 0.55 * (1 - dr);
        this.state = 'hurt';
        this.hurtDur = 0.9;
        this.t = 0;
        this.blocking = false;
        S.Audio.block();
        g.msg('破防！', 'warn');
        S.Camera.shake(9, 0.35);
        if (S.Events) {
          S.Events.emit('playerBlock', {
            run: g ? g.run : null,
            player: this,
            dmg: dmg,
            staminaCost: prevSt,
            guardBreak: true,
            source: opt.source || null
          });
        }
      }
    } else {
      dmg = dmg * (1 - dr);
    }

    this.hp -= dmg;
    g.hpGhostWait = 0.32;
    this.flash = blocked ? 0.45 : 1;
    this.hurtFlash = blocked ? 0.35 : 1;
    g.hitstop = Math.max(g.hitstop, opt.heavy ? 0.07 : 0.04);
    if (!blocked) {
      S.Camera.shake(6 + dmg * 0.16, 0.3);
      S.Audio.hurt();
      S.fx.burst(this.x, this.y, 12, 'rgba(190,40,35,0.9)', 260, 2.2, 0.5);
    }

    if (dmg > 0 && S.Events) {
      S.Events.emit('playerHurt', {
        run: g ? g.run : null,
        player: this,
        dmg: dmg,
        rawDmg: rawDmg,
        source: opt.source || null,
        blocked: blocked,
        unblockable: !!opt.unblockable,
        heavy: !!opt.heavy
      });
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
      return dmg;
    }

    if (this.state === 'use_item' && this.useItem && this.useItem.interruptible !== false) {
      this.useItem = null;
    }

    if (!blocked && this.state !== 'roll' && this.state !== 'riposte' &&
        !(this.state === 'use_item' && this.useItem && this.useItem.interruptible === false)) {
      if (!(this.state === 'hurt' && this.hurtDur > 0.5)) this.hurtDur = this.normalHurtDur;
      this.state = 'hurt';
      this.t = 0;
      this.vx = -Math.cos(from) * (130 + dmg * 2.2);
      this.vy = -Math.sin(from) * (130 + dmg * 2.2);
    }
    return dmg;
  }

  die() {
    if (this.dead) return;
    this.dead = true;
    this.deathT = 0;
    this.state = 'dead';
    this.useItem = null;
    this.blocking = false;
    this.vx = 0; this.vy = 0;
    S.Audio.death();
    S.fx.burst(this.x, this.y, 30, 'rgba(150,30,25,0.9)', 320, 2.6, 1.0);
    S.Game.onPlayerDeath();
  }

  draw(ctx, opts) {
    if (S.Renderer) S.Renderer.drawPlayer(ctx, this, S.Game, opts);
  }
};

/* =====================================================================
 *  敌人
 * ===================================================================== */
S.ENEMY_STATS = {
  hollow: {
    name: '亡者士兵',
    sprite: 'hollow_soldier',
    maxHp: 65, r: 19, moveSpeed: 124,
    maxStamina: 60, staminaRegen: 20, staminaCost: 16,
    attackSpeed: 1.0, attackDistance: 76, attackRange: 2.1, sectorArea: 6065,
    attackPower: 15, damageReduction: 0, poise: 46,
    aggro: 430, windup: 0.46, rec: 0.42, cool: 0.75, souls: 30,
    statusBuildup: 0, statusProcChance: 0, statusResistance: 1.0, statusHookActive: false
  },
  archer: {
    name: '骨弓手',
    maxHp: 50, r: 18, moveSpeed: 104,
    maxStamina: 50, staminaRegen: 20, staminaCost: 14,
    attackSpeed: 1.0, attackDistance: 430, attackRange: 0, sectorArea: 0,
    attackPower: 14, damageReduction: 0, poise: 26,
    aggro: 560, windup: 0.85, rec: 0.5, cool: 1.7, souls: 25,
    statusBuildup: 0, statusProcChance: 0, statusResistance: 0.9, statusHookActive: false
  },
  elite: {
    name: '重甲亡者',
    maxHp: 185, r: 24, moveSpeed: 134,
    maxStamina: 110, staminaRegen: 24, staminaCost: 26,
    attackSpeed: 1.0, attackDistance: 94, attackRange: 2.35, sectorArea: 10382,
    attackPower: 27, damageReduction: 0.12, poise: 120,
    aggro: 520, windup: 0.72, rec: 0.5, cool: 1.0, souls: 95,
    statusBuildup: 0, statusProcChance: 0, statusResistance: 1.35, statusHookActive: false
  },
  boss: {
    name: '灰烬之王 · 余焰',
    maxHp: 560, r: 42, moveSpeed: 115,
    maxStamina: 240, staminaRegen: 32, staminaCost: 36,
    attackSpeed: 1.0, attackDistance: 168, attackRange: 2.6, sectorArea: 36691,
    attackPower: 24, damageReduction: 0.15, poise: 240,
    aggro: 900, windup: 0.55, rec: 0.95, cool: 1.2, souls: 600,
    statusBuildup: 0, statusProcChance: 0, statusResistance: 1.6, statusHookActive: false
  }
};

S.Enemy = class Enemy {
  constructor(spawn) {
    var stRaw = S.ENEMY_STATS[spawn.type];
    if (!stRaw) stRaw = S.ENEMY_STATS.hollow;
    var floor = spawn.floor || (S.Game && S.Game.floor) || 1;
    var st = Object.assign({}, stRaw);
    var hpMul = (S.Difficulty && S.Difficulty.enemyHpMul) ? S.Difficulty.enemyHpMul(floor) : 1;
    var dmgMul = (S.Difficulty && S.Difficulty.enemyDmgMul) ? S.Difficulty.enemyDmgMul(floor) : 1;
    var poiseMul = (S.Difficulty && S.Difficulty.enemyPoiseMul) ? S.Difficulty.enemyPoiseMul(floor) : 1;
    st.maxHp = Math.max(1, Math.round(st.maxHp * hpMul));
    st.attackPower = Math.max(0, Math.round(st.attackPower * dmgMul));
    st.poise = Math.max(1, Math.round(st.poise * poiseMul));

    this.type = spawn.type;
    this.stats = st;
    this.spawn = { x: spawn.x, y: spawn.y };
    this.room = spawn.room || null;
    this.x = spawn.x;
    this.y = spawn.y;
    this.r = st.r;
    this.hpMax = st.maxHp;
    this.hp = st.maxHp;
    this.stMax = st.maxStamina;
    this.st = st.maxStamina;
    this.stRegen = st.staminaRegen;
    this.stDelay = 0;
    this.staminaCost = st.staminaCost;
    this.poiseMax = st.poise;
    this.poise = st.poise;
    this.poiseT = 0;
    this.souls = st.souls;
    this.name = st.name;
    this.speed = st.moveSpeed;
    this.range = st.attackDistance;
    this.arc = st.attackRange;
    this.dmg = st.attackPower;
    this.damageReduction = st.damageReduction;
    this.statusResistance = st.statusResistance;
    this.lastStatusHook = null;
    this.face = Math.PI;
    this.state = 'idle';
    this.t = 0;
    var combatRng = (S.RNG && S.RNG.stream) ? S.RNG.stream('combat') : null;
    this.windup = Math.max(0.06, st.windup / Math.max(0.4, st.attackSpeed || 1));
    this.cool = combatRng ? combatRng.range(0.2, 1.1) : S.rand(0.2, 1.1);
    this.dead = false;
    this.deathT = 0;
    this.flash = 0;
    this.hitAnimT = 0;
    this.barT = 0;
    this.staggerDur = 2.0;
    this.vx = 0;
    this.vy = 0;
    this.walkT = Math.random() * 10;
    this.aggroed = false;
    this.riposteDamage = 95;
    this.knockT = 0;
    this.charge = 0;
    this.chargeT = 0;
    this.paralyzeT = 0;
    this.elecStunField = 0;
    this.coulombCd = 0;
  }

  get alive() { return !this.dead; }

  reset() {
    this.x = this.spawn.x;
    this.y = this.spawn.y;
    this.hp = this.hpMax;
    this.st = this.stMax;
    this.stDelay = 0;
    this.poise = this.poiseMax;
    this.lastStatusHook = null;
    var combatRng = (S.RNG && S.RNG.stream) ? S.RNG.stream('combat') : null;
    this.state = 'idle';
    this.t = 0;
    this.cool = combatRng ? combatRng.range(0.2, 1.2) : S.rand(0.2, 1.2);
    this.dead = false;
    this.deathT = 0;
    this.flash = 0;
    this.hitAnimT = 0;
    this.barT = 0;
    this.vx = 0; this.vy = 0;
    this.aggroed = false;
    this.face = Math.PI;
    this.knockT = 0;
    this.charge = 0;
    this.chargeT = 0;
    this.paralyzeT = 0;
    this.elecStunField = 0;
    this.coulombCd = 0;
  }

  update(dt, g) {
    if (this.dead) { this.deathT += dt; return; }
    this.t += dt;
    this.walkT += dt;
    this.cool -= dt;
    this.stDelay = Math.max(0, this.stDelay - dt);
    this.flash = Math.max(0, this.flash - dt * 5);
    this.hitAnimT = Math.max(0, (this.hitAnimT || 0) - dt);
    this.barT = Math.max(0, this.barT - dt);

    if (this.stDelay <= 0 && this.state !== 'windup' && this.state !== 'strike') {
      this.st = Math.min(this.stMax, this.st + this.stRegen * dt);
    }

    if (this.state !== 'stagger' && this.poise < this.poiseMax) {
      this.poiseT -= dt;
      if (this.poiseT <= 0) this.poise = Math.min(this.poiseMax, this.poise + 16 * dt);
    }

    /* 库仑定律：电麻痹（不能行动，优先于击退） */
    if (this.paralyzeT > 0) {
      this.paralyzeT -= dt;
      this.vx *= Math.pow(0.04, dt);
      this.vy *= Math.pow(0.04, dt);
      S.World.moveCircle(this, this.vx * dt, this.vy * dt);
      if (this.paralyzeT <= 0) {
        this.paralyzeT = 0;
        this.state = 'idle';
        this.t = 0;
        this.cool = Math.max(this.cool, 0.3);
      }
      return;
    }

    if (this.knockT > 0) {
      this.knockT -= dt;
      this.vx *= Math.pow(0.02, dt);
      this.vy *= Math.pow(0.02, dt);
      S.World.moveCircle(this, this.vx * dt, this.vy * dt);
      if (this.knockT <= 0) {
        this.knockT = 0;
        this.state = 'idle';
        this.t = 0;
        this.cool = 0.55;
      }
      return;
    }

    var p = g.player;
    var d = S.dist(this.x, this.y, p.x, p.y);
    var ang = Math.atan2(p.y - this.y, p.x - this.x);
    var here = !this.room || this.room === g.currentRoom;
    var atkSpd = Math.max(0.4, (this.stats && this.stats.attackSpeed) || 1);

    switch (this.state) {
      case 'idle':
        this.vx = S.approach(this.vx, 0, 900 * dt);
        this.vy = S.approach(this.vy, 0, 900 * dt);
        this.face = S.turnToward(this.face, this.face + Math.sin(this.walkT) * 0.3, 0.6 * dt);
        if (p.alive && here && d < this.stats.aggro) { this.state = 'chase'; this.t = 0; this.aggroed = true; }
        break;

      case 'chase':
        this.face = S.turnToward(this.face, ang, 6.5 * dt);
        if (!p.alive || !here || d > this.stats.aggro * 1.9) { this.state = 'idle'; this.t = 0; this.aggroed = false; break; }
        if (this.type === 'archer') {
          var ideal = Math.round(this.range * 0.70);
          var toward = 0;
          if (d > ideal + 60) toward = 1;
          else if (d < ideal - 80) toward = -1;
          var strafe = Math.sin(this.walkT * 1.1) > 0 ? 1 : -1;
          var tvx = Math.cos(ang) * toward * this.speed + Math.cos(ang + Math.PI / 2) * strafe * this.speed * 0.4;
          var tvy = Math.sin(ang) * toward * this.speed + Math.sin(ang + Math.PI / 2) * strafe * this.speed * 0.4;
          this.vx = S.approach(this.vx, tvx, 1100 * dt);
          this.vy = S.approach(this.vy, tvy, 1100 * dt);
          if (this.cool <= 0 && d <= this.range && this.st >= this.staminaCost * 0.5) { this.startWindup(); }
        } else {
          if (d > this.range * 0.85) {
            this.vx = S.approach(this.vx, Math.cos(ang) * this.speed, 1000 * dt);
            this.vy = S.approach(this.vy, Math.sin(ang) * this.speed, 1000 * dt);
          } else {
            this.vx = S.approach(this.vx, 0, 1600 * dt);
            this.vy = S.approach(this.vy, 0, 1600 * dt);
            if (this.cool <= 0 && this.st >= this.staminaCost * 0.5) this.startWindup();
          }
        }
        break;

      case 'windup':
        this.vx = S.approach(this.vx, 0, 1600 * dt);
        this.vy = S.approach(this.vy, 0, 1600 * dt);
        if (this.t < this.windup * 0.8) this.face = S.turnToward(this.face, ang, 7 * dt);
        if (this.t >= this.windup) {
          this.state = 'strike';
          this.t = 0;
          if (this.type === 'archer') {
            var combatRng = (S.RNG && S.RNG.stream) ? S.RNG.stream('combat') : null;
            var a = this.face + (combatRng ? combatRng.range(-0.05, 0.05) : S.rand(-0.05, 0.05));
            g.spawnProjectile(this.x + Math.cos(a) * 22, this.y + Math.sin(a) * 22, a, 400, this.dmg, { r: 8, kind: 'arrow' });
            S.Audio.noise(0.2, 950, 1.3, 0.09);
            this.vx = -Math.cos(a) * 70;
            this.vy = -Math.sin(a) * 70;
          } else {
            var hit = this.arcHit(p);
            this.vx = Math.cos(this.face) * 220;
            this.vy = Math.sin(this.face) * 220;
            S.fx.swing(this.x, this.y, this.face, this.arc, this.range * 1.1, 0.16, 'rgba(255,170,150,0.9)');
            S.Audio.slash(this.type === 'elite');
            S.Camera.shake(this.type === 'elite' ? 3 : 1.4, 0.12);
            if (hit) p.takeDamage(this.dmg, this.x, this.y, { source: this, heavy: this.type === 'elite' });
          }
        }
        break;

      case 'strike':
        this.vx *= Math.pow(0.02, dt);
        this.vy *= Math.pow(0.02, dt);
        if (this.t > 0.18) { this.state = 'recover'; this.t = 0; }
        break;

      case 'recover':
        this.vx *= Math.pow(0.01, dt);
        this.vy *= Math.pow(0.01, dt);
        var recDur = Math.max(0.06, (this.stats.rec || 0.45) / atkSpd);
        if (this.t > recDur) {
          var combatRngR = (S.RNG && S.RNG.stream) ? S.RNG.stream('combat') : null;
          this.state = 'chase';
          this.t = 0;
          this.cool = ((this.stats.cool || 0.8) * (combatRngR ? combatRngR.range(0.85, 1.15) : S.rand(0.85, 1.15))) / atkSpd;
        }
        break;

      case 'stagger':
        this.vx *= Math.pow(0.01, dt);
        this.vy *= Math.pow(0.01, dt);
        if (this.t > this.staggerDur) {
          this.state = 'recover';
          this.t = 0;
          this.poise = this.poiseMax;
          this.cool = 0.25 / atkSpd;
        }
        break;
    }

    S.World.moveCircle(this, this.vx * dt, this.vy * dt);
  }

  startWindup() {
    var atkSpd = Math.max(0.4, (this.stats && this.stats.attackSpeed) || 1);
    var combatRng = (S.RNG && S.RNG.stream) ? S.RNG.stream('combat') : null;
    this.state = 'windup';
    this.t = 0;
    this.windup = Math.max(0.06, this.stats.windup * (combatRng ? combatRng.range(0.9, 1.15) : S.rand(0.9, 1.15)) / atkSpd);
    this.st = Math.max(0, this.st - this.staminaCost);
    this.stDelay = 0.45;
    this.cool = 99;
  }

  arcHit(p) {
    if (!p.alive) return false;
    var d = S.dist(this.x, this.y, p.x, p.y);
    if (d > this.range + p.r) return false;
    var ang = Math.atan2(p.y - this.y, p.x - this.x);
    return Math.abs(S.angDiff(ang, this.face)) <= this.arc / 2;
  }

  takeDamage(dmg, poiseDmg, sx, sy, opt) {
    if (this.dead) return;
    opt = opt || {};
    var dr = this.damageReduction || 0;
    dmg = opt.riposte ? dmg : Math.max(1, Math.round(dmg * (1 - dr)));
    if (opt.statusHook) {
      var res = Math.max(0.1, this.statusResistance || 1.0);
      this.lastStatusHook = {
        buildup: +(opt.statusHook.buildup / res).toFixed(2),
        rawBuildup: opt.statusHook.buildup,
        procChance: opt.statusHook.procChance,
        resistance: res,
        active: false
      };
    }
    this.hp -= dmg;
    this.flash = 1;
    this.hitAnimT = 0.22;
    this.barT = 5;
    this.poise = Math.max(0, this.poise - poiseDmg);
    this.poiseT = 3;

    S.fx.burst(this.x, this.y, opt.riposte ? 26 : 9, 'rgba(170,36,30,0.85)', 300, 2.2, 0.5);
    for (var i = 0; i < 5; i++) {
      var a = Math.random() * S.TAU;
      S.fx.spark(this.x, this.y, Math.cos(a) * S.rand(80, 260), Math.sin(a) * S.rand(80, 260), S.rand(0.1, 0.25), 1.4, 'rgba(255,240,210,0.9)');
    }

    if (S.Events) {
      S.Events.emit('enemyHit', {
        run: (S.Game && S.Game.run) ? S.Game.run : null,
        enemy: this,
        dmg: dmg,
        poiseDmg: poiseDmg,
        riposte: !!opt.riposte,
        electric: !!opt.electric,
        isBoss: false,
        player: S.Game ? S.Game.player : null
      });
    }

    if (this.hp <= 0) { this.die(S.Game); return; }

    var from = Math.atan2(this.y - sy, this.x - sx);
    if (!opt.riposte) {
      this.vx += Math.cos(from) * (poiseDmg > 30 ? 150 : 70);
      this.vy += Math.sin(from) * (poiseDmg > 30 ? 150 : 70);
    }

    if (this.poise <= 0 && this.state !== 'stagger') {
      this.stagger();
    } else if (this.state === 'windup' && poiseDmg >= 30) {
      this.state = 'recover';
      this.t = 0;
      this.cool = 0.45 / Math.max(0.4, (this.stats && this.stats.attackSpeed) || 1);
    }
  }

  stagger() {
    this.state = 'stagger';
    this.t = 0;
    this.poise = 0;
    this.barT = Math.max(this.barT, 5);
    this.vx = 0;
    this.vy = 0;
    S.Audio.hit(true);
    S.fx.ring(this.x, this.y, 14, 150, 0.45, 'rgba(255,220,150,0.5)', 2);
    S.Camera.shake(5, 0.2);
  }

  die(g) {
    if (this.dead) return;
    this.dead = true;
    this.state = 'dead';
    this.deathT = 0;
    this.vx = 0; this.vy = 0;
    S.fx.burst(this.x, this.y, 28, 'rgba(170,36,30,0.9)', 340, 2.6, 0.85);
    S.fx.ring(this.x, this.y, 8, 190, 0.5, 'rgba(200,70,50,0.55)', 2);
    S.Audio.hit(true);
    g.onEnemyKilled(this);
  }

  draw(ctx, opts) {
    if (S.Renderer) S.Renderer.drawEnemy(ctx, this, opts);
  }
};

/* =====================================================================
 *  灰烬之王 · 余焰
 * ===================================================================== */
S.Boss = class Boss {
  constructor(x, y, floor) {
    var stRaw = S.ENEMY_STATS.boss;
    var fl = floor || (S.Game && S.Game.floor) || 1;
    var st = Object.assign({}, stRaw);
    var hpMul = (S.Difficulty && S.Difficulty.enemyHpMul) ? S.Difficulty.enemyHpMul(fl) : 1;
    var dmgMul = (S.Difficulty && S.Difficulty.enemyDmgMul) ? S.Difficulty.enemyDmgMul(fl) : 1;
    var poiseMul = (S.Difficulty && S.Difficulty.enemyPoiseMul) ? S.Difficulty.enemyPoiseMul(fl) : 1;
    st.maxHp = Math.max(1, Math.round(st.maxHp * hpMul));
    st.attackPower = Math.max(0, Math.round(st.attackPower * dmgMul));
    st.poise = Math.max(1, Math.round(st.poise * poiseMul));

    this.stats = st;
    this.x = x;
    this.y = y;
    this.r = st.r;
    this.hpMax = st.maxHp;
    this.hp = this.hpMax;
    this.stMax = st.maxStamina;
    this.st = this.stMax;
    this.stRegen = st.staminaRegen;
    this.stDelay = 0;
    this.staminaCost = st.staminaCost;
    this.speed = st.moveSpeed;
    this.range = st.attackDistance;
    this.arc = st.attackRange;
    this.dmg = st.attackPower;
    this.damageReduction = st.damageReduction;
    this.poiseMax = st.poise;
    this.poise = this.poiseMax;
    this.poiseT = 0;
    this.statusResistance = st.statusResistance;
    this.lastStatusHook = null;
    this.name = st.name;
    this.souls = st.souls;
    this.face = Math.PI;
    this.state = 'sleep';
    this.t = 0;
    this.act = null;
    this.cool = st.cool;
    this.dead = false;
    this.deathT = 0;
    this.flash = 0;
    this.hitAnimT = 0;
    this.barT = 0;
    this.phase = 1;
    this.active = false;
    this.vx = 0;
    this.vy = 0;
    this.walkT = 0;
    this.invuln = 0;
    this.riposteDamage = 140;
    this.staggerDur = 2.4;
    this.dashHit = false;
    this.emberT = 0;
    this.room = null;
    this.knockT = 0;
    this.charge = 0;
    this.chargeT = 0;
    this.paralyzeT = 0;
    this.elecStunField = 0;
    this.coulombCd = 0;
  }

  get alive() { return !this.dead; }

  reset() {
    this.x = S.World.bossSpawn.x;
    this.y = S.World.bossSpawn.y;
    this.hp = this.hpMax;
    this.st = this.stMax;
    this.stDelay = 0;
    this.poise = this.poiseMax;
    this.lastStatusHook = null;
    this.state = 'sleep';
    this.t = 0;
    this.act = null;
    this.cool = this.stats.cool;
    this.dead = false;
    this.deathT = 0;
    this.flash = 0;
    this.hitAnimT = 0;
    this.barT = 0;
    this.phase = 1;
    this.active = false;
    this.vx = 0; this.vy = 0;
    this.invuln = 0;
    this.face = Math.PI;
    this.knockT = 0;
    this.charge = 0;
    this.chargeT = 0;
    this.paralyzeT = 0;
    this.elecStunField = 0;
    this.coulombCd = 0;
  }

  activate(g) {
    this.active = true;
    this.state = 'chase';
    this.t = 0;
    this.cool = 1.0;
    S.Audio.roar();
    S.Camera.shake(14, 0.8);
    g.msg('灰烬之王 · 余焰', 'boss');
    S.fx.ring(this.x, this.y, 20, 700, 0.9, 'rgba(255,120,60,0.5)', 4);
    for (var i = 0; i < 40; i++) {
      var a = Math.random() * S.TAU;
      S.fx.spark(this.x, this.y, Math.cos(a) * S.rand(100, 500), Math.sin(a) * S.rand(100, 500), S.rand(0.3, 0.8), 2, 'rgba(255,140,70,0.9)');
    }
  }

  update(dt, g) {
    if (this.dead) { this.deathT += dt; return; }
    this.t += dt;
    this.walkT += dt;
    this.flash = Math.max(0, this.flash - dt * 4);
    this.invuln = Math.max(0, this.invuln - dt);
    this.stDelay = Math.max(0, this.stDelay - dt);

    if (!this.active) return;

    if (this.stDelay <= 0 && !this.act && this.state !== 'transition' && this.state !== 'stagger') {
      this.st = Math.min(this.stMax, this.st + this.stRegen * dt);
    }

    /* 库仑定律：电麻痹 */
    if (this.paralyzeT > 0) {
      this.paralyzeT -= dt;
      this.vx *= Math.pow(0.04, dt);
      this.vy *= Math.pow(0.04, dt);
      if (this.room) {
        this.x = S.clamp(this.x, this.room.x0 + this.r, this.room.x1 - this.r);
        this.y = S.clamp(this.y, this.room.y0 + this.r, this.room.y1 - this.r);
      }
      S.World.moveCircle(this, this.vx * dt, this.vy * dt);
      if (this.paralyzeT <= 0) {
        this.paralyzeT = 0;
        this.state = 'chase';
        this.t = 0;
        this.cool = Math.max(this.cool, 0.4);
      }
      return;
    }

    if (this.knockT > 0) {
      this.knockT -= dt;
      this.vx *= Math.pow(0.02, dt);
      this.vy *= Math.pow(0.02, dt);
      if (this.room) {
        this.x = S.clamp(this.x, this.room.x0 + this.r, this.room.x1 - this.r);
        this.y = S.clamp(this.y, this.room.y0 + this.r, this.room.y1 - this.r);
      }
      S.World.moveCircle(this, this.vx * dt, this.vy * dt);
      if (this.knockT <= 0) {
        this.knockT = 0;
        this.state = 'chase';
        this.t = 0;
        this.cool = 0.5;
      }
      return;
    }

    if (this.state !== 'stagger' && this.poise < this.poiseMax) {
      this.poiseT -= dt;
      if (this.poiseT <= 0) this.poise = Math.min(this.poiseMax, this.poise + 14 * dt);
    }

    if (this.phase === 1 && this.hp <= this.hpMax * 0.55 && this.state !== 'transition') {
      this.startTransition(g);
      return;
    }

    if (this.state === 'transition') {
      this.vx = 0; this.vy = 0;
      if (this.t > 2.2) {
        this.phase = 2;
        this.state = 'chase';
        this.t = 0;
        this.cool = 0.5;
        S.Camera.shake(12, 0.6);
        g.msg('余焰复燃', 'boss');
      }
      return;
    }

    if (this.state === 'stagger') {
      this.vx *= Math.pow(0.01, dt);
      this.vy *= Math.pow(0.01, dt);
      if (this.t > this.staggerDur) {
        this.state = 'chase';
        this.t = 0;
        this.poise = this.poiseMax;
        this.cool = 0.3;
      }
      S.World.moveCircle(this, this.vx * dt, this.vy * dt);
      return;
    }

    var p = g.player;
    var d = S.dist(this.x, this.y, p.x, p.y);

    if (this.act) {
      this.runAct(dt, g);
    } else {
      this.cool -= dt;
      if (p.alive) this.face = S.turnToward(this.face, Math.atan2(p.y - this.y, p.x - this.x), 2.8 * dt);
      if (this.cool <= 0 && p.alive && this.st >= this.staminaCost * 0.4) {
        this.chooseAttack(g, d);
      } else {
        this.approach(dt, p, this.speed);
      }
    }

    if (this.room) {
      this.x = S.clamp(this.x, this.room.x0 + this.r, this.room.x1 - this.r);
      this.y = S.clamp(this.y, this.room.y0 + this.r, this.room.y1 - this.r);
    }
    S.World.moveCircle(this, this.vx * dt, this.vy * dt);

    if (this.phase === 2 && this.alive) {
      this.emberT -= dt;
      if (this.emberT <= 0) {
        this.emberT = 0.05;
        S.fx.dot(this.x + S.rand(-30, 30), this.y + S.rand(-26, 26), S.rand(-14, 14), S.rand(-60, -20), S.rand(0.4, 0.9), S.rand(1, 2.4), 'rgba(255,140,60,0.85)', { drag: 1, add: true });
      }
    }
  }

  approach(dt, p, speed) {
    var ang = Math.atan2(p.y - this.y, p.x - this.x);
    var d = S.dist(this.x, this.y, p.x, p.y);
    if (d > 90) {
      this.vx = S.approach(this.vx, Math.cos(ang) * speed, 700 * dt);
      this.vy = S.approach(this.vy, Math.sin(ang) * speed, 700 * dt);
    } else {
      this.vx = S.approach(this.vx, 0, 1000 * dt);
      this.vy = S.approach(this.vy, 0, 1000 * dt);
    }
  }

  aimAt(g) {
    var p = g.player;
    return Math.atan2(p.y - this.y, p.x - this.x);
  }

  chooseAttack(g, d) {
    var pool;
    if (d < 210) pool = ['combo', 'combo', 'slam', 'dash'];
    else if (d < 520) pool = ['dash', 'combo', 'dash', 'slam'];
    else pool = ['dash', 'dash', 'nova'];
    if (this.phase === 2) {
      pool = pool.concat(['nova', 'rain', 'rain']);
      if (d < 240) pool.push('slam');
    }
    var combatRng = (S.RNG && S.RNG.stream) ? S.RNG.stream('combat') : null;
    this.startAct(combatRng ? combatRng.pick(pool) : pool[S.randInt(0, pool.length - 1)], g);
  }

  startAct(name, g) {
    var self = this;
    var st = this.stats;
    var atkSpd = Math.max(0.4, st.attackSpeed || 1);
    var reachScale = st.attackDistance / 168;
    var arcScale = st.attackRange / 2.6;
    var dmgScale = st.attackPower / 24;

    this.st = Math.max(0, this.st - this.staminaCost);
    this.stDelay = 0.5;
    this.act = { name: name, t: 0, i: 0, events: [], dur: 1 / atkSpd, tick: null };
    this.vx = 0;
    this.vy = 0;
    var p = g.player;
    var dir = Math.atan2(p.y - this.y, p.x - this.x);

    if (name === 'combo') {
      this.act.dur = 2.15 / atkSpd;
      this.face = dir;
      var comboArc = 2.6 * arcScale;
      var comboRange = 168 * reachScale;
      var comboDmg = Math.round(24 * dmgScale);
      this.act.events = [
        { at: 0.55 / atkSpd, fn: function () { self.doSwing(g, comboArc, comboRange, comboDmg); } },
        { at: 0.98 / atkSpd, fn: function () { self.doSwing(g, comboArc, comboRange, comboDmg); } },
        { at: 1.41 / atkSpd, fn: function () { self.doSwing(g, comboArc, comboRange, comboDmg); } }
      ];
    } else if (name === 'dash') {
      this.act.dur = 1.9 / atkSpd;
      this.face = dir;
      var dashStart = 0.66 / atkSpd;
      var dashEnd = Math.max(dashStart + 0.06, 1.02 / atkSpd);
      var dashDmg = Math.round(32 * dmgScale);
      var dashPad = 14 * reachScale;
      this.act.events = [
        {
          at: dashStart, fn: function () {
            self.face = self.aimAt(g);
            self.dashHit = false;
            S.Audio.slash(true);
            S.fx.swing(self.x, self.y, self.face, 1.5 * arcScale, 120 * reachScale, 0.3 / atkSpd, 'rgba(255,130,70,0.85)');
            for (var i = 0; i < 12; i++) {
              var a = self.face + Math.PI + S.rand(-0.6, 0.6);
              S.fx.dot(self.x, self.y + 10, Math.cos(a) * S.rand(60, 220), Math.sin(a) * S.rand(60, 220), S.rand(0.3, 0.6), S.rand(2, 5), 'rgba(130,120,130,0.2)', { drag: 2 });
            }
          }
        }
      ];
      this.act.tick = function (dt) {
        if (self.act && self.act.t > dashStart && self.act.t < dashEnd) {
          self.vx = Math.cos(self.face) * 940;
          self.vy = Math.sin(self.face) * 940;
          if (!self.dashHit) {
            var pl = g.player;
            if (S.dist(self.x, self.y, pl.x, pl.y) < self.r + pl.r + dashPad) {
              self.dashHit = true;
              pl.takeDamage(dashDmg, self.x, self.y, { source: self, heavy: true });
            }
          }
          if (Math.random() < dt * 30) {
            S.fx.dot(self.x + S.rand(-12, 12), self.y + S.rand(0, 20), S.rand(-20, 20), S.rand(-30, 10), 0.4, S.rand(1.5, 3), 'rgba(150,140,140,0.2)', { drag: 2 });
          }
        } else {
          self.vx *= Math.pow(0.05, dt);
          self.vy *= Math.pow(0.05, dt);
        }
      };
    } else if (name === 'slam') {
      this.act.dur = 2.2 / atkSpd;
      this.face = dir;
      var slamRange = 250 * reachScale;
      var slamDmg = Math.round(36 * dmgScale);
      this.act.events = [
        {
          at: 0.95 / atkSpd, fn: function () {
            self.vx = 0; self.vy = 0;
            var pl = g.player;
            if (pl.alive && S.dist(self.x, self.y, pl.x, pl.y) < slamRange + pl.r) {
              pl.takeDamage(slamDmg, self.x, self.y, { source: self, unblockable: true, heavy: true });
            }
            S.fx.ring(self.x, self.y, 30, 950, 0.5, 'rgba(255,150,80,0.9)', 5);
            S.fx.burst(self.x, self.y, 40, 'rgba(255,160,80,0.9)', 520, 3, 0.7);
            S.Camera.shake(16, 0.5);
            S.Audio.boom();
            g.hitstop = Math.max(g.hitstop, 0.05);
          }
        }
      ];
    } else if (name === 'nova') {
      this.act.dur = 1.9 / atkSpd;
      var novaDmg = Math.round(18 * dmgScale);
      this.act.events = [
        {
          at: 1.0 / atkSpd, fn: function () {
            for (var i = 0; i < 10; i++) {
              var a = self.face + i / 10 * S.TAU;
              g.spawnProjectile(self.x + Math.cos(a) * 30, self.y + Math.sin(a) * 30, a, 300, novaDmg, { r: 10, kind: 'orb' });
            }
            S.fx.ring(self.x, self.y, 20, 300, 0.5, 'rgba(255,130,60,0.7)', 4);
            S.Audio.boom();
            S.Camera.shake(8, 0.4);
          }
        }
      ];
    } else if (name === 'rain') {
      this.act.dur = 1.85 / atkSpd;
      var rainDmg = Math.round(26 * dmgScale);
      this.act.events = [
        {
          at: 0.85 / atkSpd, fn: function () {
            var pl = g.player;
            var combatRng = (S.RNG && S.RNG.stream) ? S.RNG.stream('combat') : null;
            for (var i = 0; i < 5; i++) {
              var tx = pl.x + (combatRng ? combatRng.range(-150, 150) : S.rand(-150, 150));
              var ty = pl.y + (combatRng ? combatRng.range(-150, 150) : S.rand(-150, 150));
              if (self.room) {
                tx = S.clamp(tx, self.room.x0 + 60, self.room.x1 - 60);
                ty = S.clamp(ty, self.room.y0 + 60, self.room.y1 - 60);
              }
              g.spawnHazard(tx, ty, 52, (0.85 + i * 0.13) / atkSpd, rainDmg);
            }
            S.Audio.noise(0.6, 300, 0.8, 0.15);
          }
        }
      ];
    }
  }

  doSwing(g, arc, range, dmg) {
    this.face = S.turnToward(this.face, this.aimAt(g), 0.5);
    S.fx.swing(this.x, this.y, this.face, arc, range * 0.95, 0.2, 'rgba(255,160,90,0.95)');
    S.Audio.slash(true);
    S.Camera.shake(5, 0.15);
    this.vx = Math.cos(this.face) * 260;
    this.vy = Math.sin(this.face) * 260;
    var p = g.player;
    if (!p.alive) return;
    var d = S.dist(this.x, this.y, p.x, p.y);
    if (d > range + p.r) return;
    var ang = Math.atan2(p.y - this.y, p.x - this.x);
    if (Math.abs(S.angDiff(ang, this.face)) > arc / 2) return;
    p.takeDamage(dmg, this.x, this.y, { source: this, heavy: true });
  }

  runAct(dt, g) {
    var a = this.act;
    if (!a) return;
    if (a.name !== 'dash') {
      this.vx *= Math.pow(0.04, dt);
      this.vy *= Math.pow(0.04, dt);
    }
    a.t += dt;
    while (a.i < a.events.length && a.t >= a.events[a.i].at) {
      var ev = a.events[a.i];
      a.i++;
      ev.fn();
    }
    if (a.tick) a.tick(dt);
    if (a.t >= a.dur) {
      var atkSpd = Math.max(0.4, (this.stats && this.stats.attackSpeed) || 1);
      var combatRng = (S.RNG && S.RNG.stream) ? S.RNG.stream('combat') : null;
      this.act = null;
      this.state = 'chase';
      this.t = 0;
      this.cool = (this.phase === 2
        ? (combatRng ? combatRng.range(0.5, 0.95) : S.rand(0.5, 0.95))
        : (combatRng ? combatRng.range(0.8, 1.35) : S.rand(0.8, 1.35))) / atkSpd;
    }
  }

  startTransition(g) {
    this.state = 'transition';
    this.t = 0;
    this.act = null;
    this.invuln = 2.4;
    this.vx = 0;
    this.vy = 0;
    S.Audio.roar();
    S.Camera.shake(16, 1.0);
    S.fx.ring(this.x, this.y, 30, 800, 0.9, 'rgba(255,120,50,0.8)', 6);
    var p = g.player;
    if (p.alive && p.invuln <= 0 && p.state !== 'riposte') {
      var a = Math.atan2(p.y - this.y, p.x - this.x);
      p.vx = Math.cos(a) * 520;
      p.vy = Math.sin(a) * 520;
      p.state = 'hurt';
      p.hurtDur = 0.5;
      p.t = 0;
    }
    g.msg('灰烬之王 · 二阶段', 'boss');
  }

  takeDamage(dmg, poiseDmg, sx, sy, opt) {
    if (this.dead || this.invuln > 0) return;
    opt = opt || {};
    var dr = this.damageReduction || 0;
    dmg = opt.riposte ? dmg : Math.max(1, Math.round(dmg * (1 - dr)));
    if (opt.statusHook) {
      var res = Math.max(0.1, this.statusResistance || 1.0);
      this.lastStatusHook = {
        buildup: +(opt.statusHook.buildup / res).toFixed(2),
        rawBuildup: opt.statusHook.buildup,
        procChance: opt.statusHook.procChance,
        resistance: res,
        active: false
      };
    }
    this.hp -= dmg;
    if (S.Game) S.Game.bossHpGhostWait = 0.35;
    this.flash = 1;
    this.barT = 5;
    this.poise = Math.max(0, this.poise - poiseDmg);
    this.poiseT = 4;

    S.fx.burst(this.x, this.y, 14, 'rgba(190,44,32,0.9)', 340, 2.6, 0.55);
    for (var i = 0; i < 6; i++) {
      var ang = Math.random() * S.TAU;
      S.fx.spark(this.x, this.y, Math.cos(ang) * S.rand(100, 300), Math.sin(ang) * S.rand(100, 300), S.rand(0.12, 0.3), 1.6, 'rgba(255,240,210,0.9)');
    }

    if (S.Events) {
      S.Events.emit('enemyHit', {
        run: (S.Game && S.Game.run) ? S.Game.run : null,
        enemy: this,
        dmg: dmg,
        poiseDmg: poiseDmg,
        riposte: !!opt.riposte,
        electric: !!opt.electric,
        isBoss: true,
        player: S.Game ? S.Game.player : null
      });
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.die(S.Game);
      return;
    }

    if (this.poise <= 0 && this.state !== 'stagger' && this.state !== 'transition') {
      this.state = 'stagger';
      this.t = 0;
      this.poise = 0;
      this.act = null;
      this.vx = 0;
      this.vy = 0;
      S.Audio.hit(true);
      S.fx.ring(this.x, this.y, 20, 260, 0.6, 'rgba(255,220,150,0.7)', 3);
      S.Camera.shake(8, 0.3);
    }
  }

  die(g) {
    if (this.dead) return;
    this.dead = true;
    this.state = 'dead';
    this.deathT = 0;
    this.act = null;
    S.Audio.roar();
    S.Camera.shake(18, 1.2);
    S.fx.burst(this.x, this.y, 70, 'rgba(255,150,70,0.95)', 620, 3.4, 1.4);
    S.fx.ring(this.x, this.y, 30, 1200, 0.9, 'rgba(255,170,90,0.8)', 6);
    g.onBossKilled(this);
  }

  draw(ctx, opts) {
    if (S.Renderer) S.Renderer.drawBoss(ctx, this, opts);
  }
};

/* =====================================================================
 *  弹道 / 地面陷阱
 * ===================================================================== */
/* =====================================================================
 *  雷公电母：双 Boss（随机与灰烬之王二选一）
 *    - 雷公（近战）命中附加电击并给玩家挂电荷；被云剑格挡时电荷落到云剑上
 *    - 电母（远程）发射电荷弹生成负电荷电场；异性玩家电荷会被麻痹一次；
 *      带电荷的剑会被电场吸到随机位置（每个电场一次）
 * ===================================================================== */
S.BossDuoMember = class BossDuoMember {
  constructor(duo, id, name, x, y, hp, dmg, r, poise) {
    this.duo = duo;
    this.id = id;
    this.name = name;
    this.isThunderDuke = (id === 'lei');
    this.x = x;
    this.y = y;
    this.r = r;
    this.hpMax = hp;
    this.hp = hp;
    this.dmg = dmg;
    this.poiseMax = poise;
    this.poise = poise;
    this.poiseT = 0;
    this.state = 'idle';
    this.t = 0;
    this.cool = 1.0;
    this.flash = 0;
    this.barT = 0;
    this.dead = false;
    this.deathT = 0;
    this.active = false;
    this.vx = 0;
    this.vy = 0;
    this.face = Math.PI;
    this.staggerDur = 2.0;
    this.act = null;
  }

  get alive() { return !this.dead; }

  takeDamage(dmg, poiseDmg, sx, sy, opt) {
    return this.duo.memberTakeDamage(this, dmg, poiseDmg, sx, sy, opt);
  }
};

S.BossDuo = class BossDuo {
  constructor(x, y, floor) {
    var fl = floor || (S.Game && S.Game.floor) || 1;
    var hpMul = (S.Difficulty && S.Difficulty.enemyHpMul) ? S.Difficulty.enemyHpMul(fl) : 1;
    var dmgMul = (S.Difficulty && S.Difficulty.enemyDmgMul) ? S.Difficulty.enemyDmgMul(fl) : 1;
    var poiseMul = (S.Difficulty && S.Difficulty.enemyPoiseMul) ? S.Difficulty.enemyPoiseMul(fl) : 1;

    this.x = x;
    this.y = y;
    this.room = null;
    this.floor = fl;
    this.name = '雷公电母';
    this.killTitle = '雷公电母 已消散';
    this.killSub = 'THUNDER & LIGHTNING VANQUISHED';
    this.souls = 650;
    this.phase = 1;
    this.active = false;
    this.state = 'sleep';
    this.t = 0;
    this.dead = false;
    this.deathT = 0;
    this.introT = 0;
    this.annihilateT = 0;
    this.members = [];
    this.orbs = [];
    this.bolts = [];
    this.fields = [];

    var hpLei = Math.max(1, Math.round(900 * hpMul));
    var hpDian = Math.max(1, Math.round(700 * hpMul));
    this.members.push(new S.BossDuoMember(this, 'lei', '雷公', x - 110, y, hpLei, 30 * dmgMul, 26, Math.round(140 * poiseMul)));
    this.members.push(new S.BossDuoMember(this, 'dian', '电母', x + 110, y, hpDian, 26 * dmgMul, 24, Math.round(110 * poiseMul)));
    this.syncHp();
  }

  syncHp() {
    var hp = 0, hpMax = 0;
    for (var i = 0; i < this.members.length; i++) {
      hp += Math.max(0, this.members[i].hp);
      hpMax += this.members[i].hpMax;
    }
    this.hp = hp;
    this.hpMax = hpMax;
  }

  activate(g) {
    this.active = true;
    this.state = 'intro';
    this.t = 0;
    this.introT = 3.0;
    if (S.Audio && S.Audio.roar) S.Audio.roar();
    if (S.Camera && S.Camera.shake) S.Camera.shake(12, 0.8);
    if (g && g.msg) g.msg('雷公电母 · 两极显形', 'boss', 3.0);
    if (S.fx) {
      S.fx.ring(this.x, this.y, 20, 620, 0.9, 'rgba(150,210,255,0.55)', 4);
      for (var i = 0; i < 44; i++) {
        var a = Math.random() * S.TAU;
        S.fx.spark(this.x, this.y, Math.cos(a) * S.rand(80, 420), Math.sin(a) * S.rand(80, 420),
          S.rand(0.3, 0.9), 2, i % 2 ? 'rgba(150,215,255,0.95)' : 'rgba(255,170,110,0.9)');
      }
    }
  }

  update(dt, g) {
    if (this.dead) { this.deathT += dt; return; }
    this.t += dt;

    if (this.state === 'intro') {
      this.introT -= dt;
      if (this.introT <= 0) {
        this.introT = 0;
        this.state = 'fight';
        for (var i = 0; i < this.members.length; i++) this.members[i].active = true;
        if (S.Camera && S.Camera.shake) S.Camera.shake(8, 0.4);
      }
      return;
    }

    if (this.state === 'annihilate') {
      this.annihilateT += dt;
      if (this.annihilateT >= 2.5) {
        this.dead = true;
        this.deathT = 0;
        this.fields.length = 0;
        this.bolts.length = 0;
        if (g && g.onBossKilled) g.onBossKilled(this);
      }
      return;
    }

    if (this.state !== 'fight' && this.state !== 'one_down') return;

    for (var j = 0; j < this.members.length; j++) {
      var m = this.members[j];
      if (m.dead) { m.deathT += dt; continue; }
      this.updateMember(m, dt, g);
    }
    this.updateBolts(dt, g);
    this.updateFields(dt, g);
    this.syncHp();
  }

  updateMember(m, dt, g) {
    var p = g.player;
    m.t += dt;
    m.flash = Math.max(0, m.flash - dt * 4);
    m.barT = Math.max(0, m.barT - dt);
    m.cool -= dt;
    if (m.poise < m.poiseMax) {
      m.poiseT -= dt;
      if (m.poiseT <= 0) m.poise = Math.min(m.poiseMax, m.poise + 14 * dt);
    }
    if (m.state === 'stagger') {
      m.vx *= Math.pow(0.01, dt);
      m.vy *= Math.pow(0.01, dt);
      if (m.t > m.staggerDur) {
        m.state = 'chase';
        m.t = 0;
        m.poise = m.poiseMax;
        m.cool = 0.4;
      }
      this.moveMember(m, dt);
      return;
    }
    if (!p || !p.alive) { this.moveMember(m, dt); return; }
    if (m.id === 'lei') this.updateLei(m, dt, g, p);
    else this.updateDian(m, dt, g, p);
    this.moveMember(m, dt);
  }

  moveMember(m, dt) {
    if (this.room) {
      m.x = S.clamp(m.x, this.room.x0 + m.r, this.room.x1 - m.r);
      m.y = S.clamp(m.y, this.room.y0 + m.r, this.room.y1 - m.r);
    }
    S.World.moveCircle(m, m.vx * dt, m.vy * dt);
    if (this.room) {
      m.x = S.clamp(m.x, this.room.x0 + m.r, this.room.x1 - m.r);
      m.y = S.clamp(m.y, this.room.y0 + m.r, this.room.y1 - m.r);
    }
  }

  /* ---------------- 雷公：近战 ---------------- */
  updateLei(m, dt, g, p) {
    var d = S.dist(m.x, m.y, p.x, p.y);
    var ang = Math.atan2(p.y - m.y, p.x - m.x);
    m.face = ang;

    if (m.state === 'windup') {
      m.vx = S.approach(m.vx, 0, 1400 * dt);
      m.vy = S.approach(m.vy, 0, 1400 * dt);
      if (m.t >= 0.55) {
        m.state = 'strike';
        m.t = 0;
        if (S.fx) S.fx.swing(m.x, m.y, m.face, 1.9, 120, 0.22, 'rgba(160,215,255,0.9)');
        S.Audio.slash(false);
        if (p.alive && S.dist(m.x, m.y, p.x, p.y) <= 118 + p.r) {
          var dealt = p.takeDamage(Math.round(m.dmg), m.x, m.y, { source: m, heavy: true, thunder: true });
          if (dealt > 0) {
            /* 命中附加电击 + 给玩家挂随机电荷 */
            p.takeDamage(10, m.x, m.y, { source: m, electric: true, unblockable: true });
            p.charge = { polarity: (Math.random() < 0.5 ? 1 : -1), t: 10 };
            if (S.fx) S.fx.burst(p.x, p.y, 12, 'rgba(150,215,255,0.9)', 260, 1.8, 0.4);
            if (g.addElecArc) g.addElecArc(m.x, m.y, p.x, p.y);
            if (g.addFloater) g.addFloater(p.x, p.y - 42,
              '雷击 · 电荷' + (p.charge.polarity > 0 ? ' +' : ' −'),
              'rgba(150,215,255,0.95)');
          }
        }
      }
      return;
    }
    if (m.state === 'strike') {
      m.vx *= Math.pow(0.02, dt);
      m.vy *= Math.pow(0.02, dt);
      if (m.t > 0.22) { m.state = 'recover'; m.t = 0; }
      return;
    }
    if (m.state === 'recover') {
      m.vx *= Math.pow(0.02, dt);
      m.vy *= Math.pow(0.02, dt);
      if (m.t > 0.5) { m.state = 'chase'; m.t = 0; m.cool = Math.max(m.cool, 0.9); }
      return;
    }
    if (d > 100) {
      m.vx = S.approach(m.vx, Math.cos(ang) * 155, 900 * dt);
      m.vy = S.approach(m.vy, Math.sin(ang) * 155, 900 * dt);
    } else {
      m.vx = S.approach(m.vx, 0, 1500 * dt);
      m.vy = S.approach(m.vy, 0, 1500 * dt);
    }
    if (m.cool <= 0 && d < 125) { m.state = 'windup'; m.t = 0; m.cool = 2.0; }
  }

  /* ---------------- 电母：远程 + 电场 ---------------- */
  updateDian(m, dt, g, p) {
    var d = S.dist(m.x, m.y, p.x, p.y);
    var ang = Math.atan2(p.y - m.y, p.x - m.x);
    m.face = ang;

    if (m.state === 'windup') {
      m.vx = S.approach(m.vx, 0, 1500 * dt);
      m.vy = S.approach(m.vy, 0, 1500 * dt);
      if (m.t >= 0.7) {
        m.state = 'recover';
        m.t = 0;
        m.cool = 3.2;
        this.fireBolt(m, g, p);
      }
      return;
    }
    if (m.state === 'recover') {
      m.vx *= Math.pow(0.02, dt);
      m.vy *= Math.pow(0.02, dt);
      if (m.t > 0.45) { m.state = 'chase'; m.t = 0; }
      return;
    }

    var ideal = 300;
    var dir = d < ideal - 70 ? -1 : (d > ideal + 70 ? 1 : 0);
    var strafe = Math.sin(this.t * 1.4) > 0 ? 1 : -1;
    var tvx = Math.cos(ang) * dir * 115 + Math.cos(ang + Math.PI / 2) * strafe * 65;
    var tvy = Math.sin(ang) * dir * 115 + Math.sin(ang + Math.PI / 2) * strafe * 65;
    m.vx = S.approach(m.vx, tvx, 800 * dt);
    m.vy = S.approach(m.vy, tvy, 800 * dt);
    if (m.cool <= 0) { m.state = 'windup'; m.t = 0; m.cool = 3.2; }
  }

  fireBolt(m, g, p) {
    if (!p || !p.alive) return;
    var tx = p.x + S.rand(-30, 30);
    var ty = p.y + S.rand(-30, 30);
    this.bolts.push({ x: m.x, y: m.y - 24, tx: tx, ty: ty, t: 0, dur: 0.75 });
    if (S.fx) S.fx.ring(m.x, m.y, 10, 90, 0.3, 'rgba(160,215,255,0.8)', 2);
    S.Audio.tone ? S.Audio.tone(880, 0.15, 'triangle', 0.08, 620) : null;
  }

  updateBolts(dt, g) {
    for (var i = this.bolts.length - 1; i >= 0; i--) {
      var b = this.bolts[i];
      b.t += dt;
      if (b.t >= b.dur) {
        this.spawnField(b.tx, b.ty);
        this.bolts.splice(i, 1);
      }
    }
  }

  spawnField(x, y) {
    this.fields.push({
      x: x, y: y, r: 160, t: 6, tickT: 0.5,
      polarity: -1, stunDone: false, swordDone: false, cloudDone: false
    });
    if (S.fx) {
      S.fx.ring(x, y, 10, 230, 0.5, 'rgba(150,210,255,0.8)', 3);
      S.fx.burst(x, y, 18, 'rgba(150,210,255,0.9)', 300, 2.2, 0.5);
    }
    if (S.Audio && S.Audio.tone) S.Audio.tone(160, 0.3, 'sine', 0.1, 90);
  }

  updateFields(dt, g) {
    var p = g.player;
    for (var i = this.fields.length - 1; i >= 0; i--) {
      var f = this.fields[i];
      f.t -= dt;
      if (f.t <= 0) { this.fields.splice(i, 1); continue; }
      f.tickT -= dt;
      if (f.tickT > 0) continue;
      f.tickT += 0.5;
      if (!p || !p.alive) continue;

      var d = S.dist(p.x, p.y, f.x, f.y);
      if (d <= f.r) {
        p.takeDamage(6, f.x, f.y, { electric: true });
        if (g.addElecArc) g.addElecArc(f.x, f.y, p.x, p.y);
        if (p.charge && p.charge.polarity !== f.polarity && !f.stunDone) {
          f.stunDone = true;
          var k = 1 - Math.min(1, d / f.r);
          var stun = 0.5 + 1.1 * k;
          if (p.state === 'charge') p.throwSword();
          p.state = 'idle';
          p.t = 0;
          p.attack = null;
          p.blocking = false;
          p.stunT = Math.max(p.stunT, stun);
          p.charge = null;
          if (S.fx) S.fx.ring(p.x, p.y, 10, 150, 0.4, 'rgba(190,235,255,0.95)', 3);
          if (g.addFloater) g.addFloater(p.x, p.y - 46, '异性相吸 · 麻痹', 'rgba(190,235,255,0.95)');
        }

        /* 云剑蓄电：玩家在电场内时，电场把当前装备的武器吸走（每个电场一次），效果等同掷剑 */
        if (p.cloudCharge && !f.cloudDone && !p.swordOut) {
          var cloudRun = (g && g.run) ? g.run : null;
          if (cloudRun && typeof cloudRun.hasItem === 'function' && cloudRun.hasItem('cloud_sword')) {
            f.cloudDone = true;
            var yx = f.x, yy = f.y;
            for (var yk = 0; yk < 20; yk++) {
              var ya = Math.random() * S.TAU;
              var yr = Math.random() * (f.r - 24);
              var ypx = f.x + Math.cos(ya) * yr;
              var ypy = f.y + Math.sin(ya) * yr;
              if (!S.World.circleHitsWall || !S.World.circleHitsWall(ypx, ypy, 12)) { yx = ypx; yy = ypy; break; }
            }
            if (g.addElecArc) g.addElecArc(p.x, p.y, yx, yy);
            p.cloudCharge = null;
            p.state = 'idle';
            p.t = 0;
            p.attack = null;
            p.attackHits = null;
            p.useItem = null;
            p.blocking = false;
            p.swordOut = true;
            p.swordWeaponId = cloudRun.equippedWeapon || 'default_blade';
            p.swordX = yx;
            p.swordY = yy;
            p.swordPickT = 0.25;
            p.blinkCd = 0.8;
            if (S.fx) {
              S.fx.burst(yx, yy, 18, 'rgba(200,240,255,0.95)', 280, 2.2, 0.55);
              S.fx.ring(yx, yy, 10, 160, 0.4, 'rgba(170,220,255,0.85)', 3);
            }
            if (S.Camera && S.Camera.shake) S.Camera.shake(5, 0.2);
            if (g.addFloater) g.addFloater(yx, yy - 30, '武器被电场吸走', 'rgba(190,235,255,0.95)');
          }
        }
      }

      if (p.swordOut && p.swordCharge && !f.swordDone) {
        var sd = S.dist(p.swordX, p.swordY, f.x, f.y);
        if (sd <= f.r) {
          f.swordDone = true;
          var sx = f.x, sy = f.y;
          for (var k2 = 0; k2 < 20; k2++) {
            var ra = Math.random() * S.TAU;
            var rr = Math.random() * (f.r - 24);
            var px = f.x + Math.cos(ra) * rr;
            var py = f.y + Math.sin(ra) * rr;
            if (!S.World.circleHitsWall || !S.World.circleHitsWall(px, py, 12)) { sx = px; sy = py; break; }
          }
          if (g.addElecArc) g.addElecArc(p.swordX, p.swordY, sx, sy);
          p.swordX = sx;
          p.swordY = sy;
          p.swordPickT = 0.25;
          p.swordCharge = null;
          if (S.fx) S.fx.burst(sx, sy, 16, 'rgba(170,220,255,0.95)', 260, 2, 0.5);
          if (g.addFloater) g.addFloater(sx, sy - 30, '剑被电场吸引', 'rgba(170,220,255,0.95)');
        }
      }
    }
  }

  /* ---------------- 受击 / 死亡 ---------------- */
  memberTakeDamage(m, dmg, poiseDmg, sx, sy, opt) {
    if (!m || m.dead || !m.active) return 0;
    opt = opt || {};
    var finalDmg = Math.max(1, Math.round(dmg * 0.92));
    m.hp -= finalDmg;
    m.flash = 1;
    m.barT = 5;
    m.poise = Math.max(0, m.poise - (poiseDmg || 0));
    m.poiseT = 3;
    if (S.fx) S.fx.burst(m.x, m.y, 9, 'rgba(170,36,30,0.85)', 300, 2.2, 0.5);
    if (m.hp <= 0) {
      m.hp = 0;
      this.killMember(m, S.Game);
      return finalDmg;
    }
    if (m.poise <= 0 && m.state !== 'stagger') {
      m.state = 'stagger';
      m.t = 0;
      m.staggerDur = 2.0;
      m.act = null;
    }
    this.syncHp();
    return finalDmg;
  }

  killMember(m, g) {
    if (m.dead) return;
    m.dead = true;
    m.deathT = 0;
    m.state = 'dead';
    m.vx = 0;
    m.vy = 0;
    this.orbs.push({ x: m.x, y: m.y, polarity: (m.id === 'lei' ? 1 : -1), t: 0 });
    if (S.fx) {
      S.fx.burst(m.x, m.y, 30, m.id === 'lei' ? 'rgba(255,170,110,0.95)' : 'rgba(150,215,255,0.95)', 380, 2.6, 0.7);
      S.fx.ring(m.x, m.y, 16, 320, 0.6, m.id === 'lei' ? 'rgba(255,180,120,0.8)' : 'rgba(160,220,255,0.8)', 3);
    }
    if (S.Camera && S.Camera.shake) S.Camera.shake(12, 0.5);
    if (S.Audio && S.Audio.tone) S.Audio.tone(120, 0.5, 'sine', 0.12);
    var alive = 0;
    for (var i = 0; i < this.members.length; i++) if (!this.members[i].dead) alive++;
    this.syncHp();
    if (alive === 0) {
      this.state = 'annihilate';
      this.annihilateT = 0;
      this.bolts.length = 0;
      this.fields.length = 0;
      if (g && g.msg) g.msg('两极相消 · 雷公电母归于寂静', 'boss', 3.0);
    } else {
      this.state = 'one_down';
      if (g && g.msg) g.msg(m.name + ' 化为' + (m.id === 'lei' ? '正' : '负') + '电荷', 'boss', 2.4);
    }
  }

  /* 供玩家处决 / 弹反等逻辑使用 */
  getMemberAt(x, y, pad) {
    for (var i = 0; i < this.members.length; i++) {
      var m = this.members[i];
      if (m.dead || !m.active) continue;
      if (S.dist(x, y, m.x, m.y) <= (pad || 0) + m.r) return m;
    }
    return null;
  }

  /* 兼容单 Boss 的“群体受击”调用：转发给最近的存活成员 */
  takeDamage(dmg, poiseDmg, sx, sy, opt) {
    var best = null, bd = 1e9;
    for (var i = 0; i < this.members.length; i++) {
      var m = this.members[i];
      if (m.dead || !m.active) continue;
      var d = S.dist(sx, sy, m.x, m.y);
      if (d < bd) { bd = d; best = m; }
    }
    if (best) return best.takeDamage(dmg, poiseDmg, sx, sy, opt);
    return 0;
  }

  draw(ctx) {
    if (S.Renderer && S.Renderer.drawBossDuo) S.Renderer.drawBossDuo(ctx, this);
  }
};

S.Projectile = class Projectile {
  constructor(x, y, angle, speed, dmg, opts) {
    opts = opts || {};
    this.x = x; this.y = y;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.angle = angle;
    this.r = opts.r || 9;
    this.dmg = dmg;
    this.life = opts.life || 3.2;
    this.hostile = opts.hostile !== false;
    this.kind = opts.kind || 'orb';
    this.dead = false;
    this.trailT = 0;
    this.color = opts.color || 'rgba(255,140,60,1)';
  }

  update(dt, g) {
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.trailT += dt;
    if (this.trailT > 0.016) {
      this.trailT = 0;
      S.fx.dot(this.x + S.rand(-4, 4), this.y + S.rand(-4, 4), S.rand(-20, 20), S.rand(-20, 20), S.rand(0.2, 0.4), this.r * 0.55, 'rgba(255,150,70,0.55)', { drag: 2, add: true });
    }
    if (S.World.pointInWall(this.x, this.y, this.r * 0.5)) { this.explode(g); return; }
    var p = g.player;
    if (this.hostile && p.alive && S.dist(this.x, this.y, p.x, p.y) < p.r + this.r) {
      p.takeDamage(this.dmg, this.x - this.vx * 0.02, this.y - this.vy * 0.02, {});
      this.explode(g);
    }
  }

  explode() {
    if (this.dead) return;
    this.dead = true;
    S.fx.burst(this.x, this.y, 14, 'rgba(255,150,70,0.9)', 260, 2.4, 0.5);
    S.fx.ring(this.x, this.y, 4, 160, 0.3, 'rgba(255,180,100,0.6)', 2);
  }

  draw(ctx) {
    if (S.Renderer) S.Renderer.drawProjectile(ctx, this);
  }
};

S.Hazard = class Hazard {
  constructor(x, y, r, delay, dmg) {
    this.x = x;
    this.y = y;
    this.r = r;
    this.delay = delay;
    this.dmg = dmg;
    this.t = 0;
    this.exploded = false;
    this.dead = false;
    this.after = 0;
  }

  update(dt, g) {
    this.t += dt;
    if (!this.exploded && this.t >= this.delay) {
      this.exploded = true;
      var p = g.player;
      if (p.alive && S.dist(this.x, this.y, p.x, p.y) < this.r + p.r) {
        p.takeDamage(this.dmg, this.x, this.y, { unblockable: true, heavy: true });
      }
      S.fx.ring(this.x, this.y, this.r * 0.2, 700, 0.35, 'rgba(255,150,70,0.85)', 4);
      S.fx.burst(this.x, this.y, 18, 'rgba(255,170,90,0.9)', 340, 2.6, 0.5);
      S.Camera.shake(6, 0.3);
      S.Audio.boom();
    }
    if (this.exploded) {
      this.after += dt;
      if (this.after > 0.45) this.dead = true;
    }
  }

  draw(ctx) {
    if (S.Renderer) S.Renderer.drawHazard(ctx, this);
  }
};
