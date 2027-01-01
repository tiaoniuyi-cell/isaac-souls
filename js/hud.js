/* =====================================================================
 *  灰烬余火 · ASHES REMAIN
 *  hud.js —— 魂系 HUD / 延迟扣血条 / 区域横幅 / 小地图 / 标题与结局界面
 * ===================================================================== */
var S = (window.S = window.S || {});

S.HUD = {
  ENDING_CARDS: [
    { id: 'link', x: 170, y: 230, w: 430, h: 270 },
    { id: 'extinguish', x: 680, y: 230, w: 430, h: 270 }
  ],

  CLASS_CARDS: [
    { id: 'vagabond', x: 88, y: 158, w: 256, h: 420 },
    { id: 'hero', x: 370, y: 158, w: 256, h: 420 },
    { id: 'warrior', x: 652, y: 158, w: 256, h: 420 },
    { id: 'bandit', x: 934, y: 158, w: 256, h: 420 }
  ],
  CLASS_CONFIRM_BTN: { x: 490, y: 616, w: 300, h: 48 },
  CLASS_BACK_BTN: { x: 40, y: 36, w: 120, h: 36 },

  HUD_PORTRAIT_RECT: { x: 22, y: 20, w: 78, h: 80 },
  STATUS_TOGGLE_BTN: { x: 109, y: 84, w: 112, h: 26 },
  STATUS_PANEL_RECT: { x: 160, y: 80, w: 960, h: 560 },
  STATUS_CLOSE_BTN: { x: 1076, y: 92, w: 32, h: 32 },

  CONSUMABLE_BAR_RECT: { x: 22, y: 612, w: 158, h: 86 },

  BLESSING_PANEL_RECT: { x: 160, y: 74, w: 960, h: 572 },
  BLESSING_CLOSE_BTN: { x: 1076, y: 86, w: 32, h: 32 },
  BLESSING_CONFIRM_BTN: { x: 188, y: 564, w: 176, h: 38 },
  BLESSING_CANCEL_BTN: { x: 384, y: 564, w: 176, h: 38 },
  BLESSING_ATTR_BTNS: [
    { key: 'vigor',     row: { x: 184, y: 248, w: 382, h: 52 }, minus: { x: 486, y: 260, w: 28, h: 28 }, plus: { x: 528, y: 260, w: 28, h: 28 } },
    { key: 'endurance', row: { x: 184, y: 308, w: 382, h: 52 }, minus: { x: 486, y: 320, w: 28, h: 28 }, plus: { x: 528, y: 320, w: 28, h: 28 } },
    { key: 'strength',  row: { x: 184, y: 368, w: 382, h: 52 }, minus: { x: 486, y: 380, w: 28, h: 28 }, plus: { x: 528, y: 380, w: 28, h: 28 } },
    { key: 'dexterity', row: { x: 184, y: 428, w: 382, h: 52 }, minus: { x: 486, y: 440, w: 28, h: 28 }, plus: { x: 528, y: 440, w: 28, h: 28 } },
    { key: 'arcane',    row: { x: 184, y: 488, w: 382, h: 52 }, minus: { x: 486, y: 500, w: 28, h: 28 }, plus: { x: 528, y: 500, w: 28, h: 28 } }
  ],

  _attrMeta: function (key) {
    var fallback = {
      vigor: { zh: '生命', en: 'VIGOR', short: 'VIG', desc: '生命上限 / 减伤 / 强韧' },
      endurance: { zh: '耐力', en: 'ENDURANCE', short: 'END', desc: '精力 / 减伤 / 生命 / 回复 / 移速 / 强韧' },
      strength: { zh: '力量', en: 'STRENGTH', short: 'STR', desc: '攻击倍率 / 攻击距离 / 扇区张角 / 精力' },
      dexterity: { zh: '灵巧', en: 'DEXTERITY', short: 'DEX', desc: '攻速 / 移速 / 攻击 / 距离 / 感应' },
      arcane: { zh: '感应', en: 'ARCANE', short: 'ARC', desc: '异常积蓄与触发 / 精力回复 / 攻速 / 处决' }
    };
    var A = S.ATTRIBUTES;
    var def = A && ((A.MAP && A.MAP[key]) || A[key]);
    var fb = fallback[key] || { zh: key, en: key.toUpperCase(), short: key.slice(0, 3).toUpperCase(), desc: '' };
    if (!def) return fb;
    return {
      zh: def.zh || def.name || fb.zh,
      en: def.en || fb.en,
      short: def.short || fb.short,
      desc: def.desc || def.scalingDesc || fb.desc
    };
  },

  _classList: function () {
    var C = S.CLASSES;
    var order = (C && C.ORDER) || ['vagabond', 'hero', 'warrior', 'bandit'];
    var out = [];
    for (var i = 0; i < order.length; i++) {
      var id = order[i];
      var cls = C && C.get ? C.get(id) : (C && C.MAP && C.MAP[id]);
      if (cls) out.push(cls);
    }
    return out;
  },

  _computeStats: function (attrs) {
    if (S.Stats && typeof S.Stats.computePlayerStats === 'function') {
      return S.Stats.computePlayerStats(attrs);
    }
    var a = attrs || {};
    var v = a.vigor || 10, e = a.endurance || 10, s = a.strength || 10, d = a.dexterity || 10, ar = a.arcane || 10;
    var reachMul = +(0.90 + s * 0.007 + d * 0.003).toFixed(3);
    var arcMul = +(0.94 + s * 0.006).toFixed(3);
    var attackDistance = Math.round(100 * reachMul);
    var attackRange = +(2.0 * arcMul).toFixed(3);
    return {
      maxHp: Math.round(30 + v * 6 + e * 2),
      maxStamina: Math.round(56 + e * 3.4 + s * 1.0),
      staminaRegen: +(31 + e * 1.5 + ar * 0.6).toFixed(1),
      moveSpeed: Math.round(206 + d * 2.8 + e * 0.6),
      attackSpeed: +(0.83 + d * 0.014 + ar * 0.003).toFixed(3),
      attackPower: +(0.54 + s * 0.036 + d * 0.010).toFixed(3),
      reachMul: reachMul,
      arcMul: arcMul,
      attackDistance: attackDistance,
      attackRange: attackRange,
      sectorArea: Math.round(0.5 * attackDistance * attackDistance * attackRange),
      damageReduction: +S.clamp(v * 0.003 + e * 0.009 - 0.05, 0.01, 0.60).toFixed(4),
      poise: Math.round(10 + v * 1.5 + e * 1.5),
      riposteMul: +(0.90 + ar * 0.010).toFixed(3),
      statusBuildup: +(4 + ar * 1.4 + d * 0.2).toFixed(1),
      statusProcChance: +S.clamp(0.03 + ar * 0.015 + d * 0.002, 0.05, 0.75).toFixed(4),
      statusHookActive: false
    };
  },

  /* ---------------- 局内 HUD ---------------- */
  drawHUD: function (ctx, game) {
    var p = game.player;
    if (!p) return;
    var biome = S.Biomes.get(game.biomeId);
    var pr = this.HUD_PORTRAIT_RECT;
    var cls = (S.CLASSES && S.CLASSES.get) ? S.CLASSES.get(p.classId || game.selectedClassId) : null;
    var classId = (cls && cls.id) || p.classId || game.selectedClassId || 'vagabond';
    var className = (cls && (cls.name || cls.zh)) || '流浪骑士';
    var x = 114, y = 26, w = 356, h = 20;
    var i;

    ctx.save();

    /* 左上角局内出身立绘框（悬停高亮，点击可开关角色状态面板） */
    var pHover = S.Input.mouse.x >= pr.x && S.Input.mouse.x <= pr.x + pr.w &&
                 S.Input.mouse.y >= pr.y && S.Input.mouse.y <= pr.y + pr.h;
    var pActive = !!game.statusOpen || pHover;
    if (S.Renderer && S.Renderer.drawClassPortrait) {
      S.Renderer.drawClassPortrait(ctx, classId, pr.x, pr.y, pr.w, pr.h, pActive, game.time);
    }
    if (p.hurtFlash > 0.05 || (p.alive && p.hp / p.hpMax < 0.32)) {
      var dmgAlpha = Math.max(p.hurtFlash * 0.55, p.hp / p.hpMax < 0.32 ? (0.24 + Math.sin(game.time * 5.2) * 0.14) : 0);
      ctx.save();
      ctx.strokeStyle = 'rgba(224,62,48,' + S.clamp(dmgAlpha, 0, 0.85) + ')';
      ctx.lineWidth = 2;
      S.roundRect(ctx, pr.x + 1, pr.y + 1, pr.w - 2, pr.h - 2, 6);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '600 11px ' + S.SERIF;
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.fillText(className, pr.x + pr.w / 2 + 1, pr.y + pr.h - 6);
    ctx.fillStyle = pActive ? '#fff0cc' : 'rgba(232,218,188,0.92)';
    ctx.fillText(className, pr.x + pr.w / 2, pr.y + pr.h - 7);
    ctx.restore();

    /* 玩家血条（雕花双线框 + 延迟金黄掉血残影 + 殷红渐变） */
    S.drawFiligreeFrame(ctx, x - 5, y - 5, w + 10, h + 10, {
      bg: 'rgba(6,7,10,0.72)',
      border: 'rgba(212,186,140,0.40)',
      inner: 'rgba(255,235,195,0.08)',
      corner: 'rgba(226,198,142,0.72)',
      diamond: 3
    });
    var ghost = S.clamp(game.hpGhost / p.hpMax, 0, 1);
    ctx.fillStyle = 'rgba(232,188,108,0.52)';
    ctx.fillRect(x, y, w * ghost, h);
    var hpRatio = S.clamp(p.hp / p.hpMax, 0, 1);
    var hpGrad = ctx.createLinearGradient(x, y, x, y + h);
    hpGrad.addColorStop(0, '#d24d3e');
    hpGrad.addColorStop(0.55, '#9d271e');
    hpGrad.addColorStop(1, '#681410');
    ctx.fillStyle = hpGrad;
    ctx.fillRect(x, y, w * hpRatio, h);
    ctx.fillStyle = 'rgba(255,230,210,0.16)';
    ctx.fillRect(x, y, w * hpRatio, 4);

    /* 玩家体力条 */
    var sy2 = y + 34, sw = 296, sh = 12;
    S.drawFiligreeFrame(ctx, x - 5, sy2 - 4, sw + 10, sh + 8, {
      bg: 'rgba(6,7,10,0.70)',
      border: 'rgba(186,174,136,0.34)',
      inner: 'rgba(255,255,255,0.05)',
      corner: 'rgba(196,184,138,0.58)',
      diamond: 2.2
    });
    var stRatio = S.clamp(p.st / p.stMax, 0, 1);
    var stGrad = ctx.createLinearGradient(x, sy2, x, sy2 + sh);
    stGrad.addColorStop(0, '#a6c46a');
    stGrad.addColorStop(0.55, '#769444');
    stGrad.addColorStop(1, '#4b6329');
    ctx.fillStyle = stGrad;
    ctx.fillRect(x, sy2, sw * stRatio, sh);
    ctx.fillStyle = 'rgba(240,255,215,0.15)';
    ctx.fillRect(x, sy2, sw * stRatio, 3);
    if (p.st < 20) {
      ctx.fillStyle = 'rgba(255,120,90,' + (0.25 + Math.sin(game.time * 14) * 0.2) + ')';
      ctx.fillRect(x, sy2, sw * stRatio, sh);
    }

    /* 人物属性面板按钮（位于精力条下方、立绘框右侧） */
    var sb = this.STATUS_TOGGLE_BTN;
    var sHover = S.Input.mouse.x >= sb.x && S.Input.mouse.x <= sb.x + sb.w &&
                 S.Input.mouse.y >= sb.y && S.Input.mouse.y <= sb.y + sb.h;
    var sActive = !!game.statusOpen || sHover;
    S.drawFiligreeFrame(ctx, sb.x, sb.y, sb.w, sb.h, {
      bg: game.statusOpen ? 'rgba(26,22,16,0.88)' : 'rgba(6,7,10,0.72)',
      border: sActive ? 'rgba(226,196,136,0.68)' : 'rgba(186,170,136,0.34)',
      corner: sActive ? '#eed294' : 'rgba(196,178,136,0.58)',
      diamond: 2.2,
      r: 4
    });
    ctx.textAlign = 'center';
    ctx.font = '600 13px ' + S.UI_FONT;
    ctx.fillStyle = sActive ? '#f2dfb6' : 'rgba(216,204,178,0.86)';
    ctx.fillText('[C] 属性', sb.x + sb.w / 2, sb.y + 18);
    ctx.textAlign = 'left';

    /* 云剑状态提示（位于属性按钮右侧，与精力条齐平互不遮挡） */
    var hasCloud = !!(game && game.run && game.run.hasItem('cloud_sword'));
    if (hasCloud) {
      var csX = sb.x + sb.w + 14;
      var csY = sb.y + sb.h / 2;
      ctx.fillStyle = 'rgba(162,226,255,0.92)';
      ctx.beginPath();
      ctx.moveTo(csX, csY - 5);
      ctx.lineTo(csX + 5, csY);
      ctx.lineTo(csX, csY + 5);
      ctx.lineTo(csX - 5, csY);
      ctx.closePath();
      ctx.fill();
      ctx.font = '600 14px ' + S.UI_FONT;
      ctx.fillStyle = 'rgba(168,224,255,0.90)';
      ctx.fillText('云剑 · 出刀格挡来袭', csX + 11, csY + 5);
    }

    /* 末影剑 / 库仑定律状态提示（与云剑提示错行，避免重叠） */
    var hintX = sb.x + sb.w + 14;
    var hintY = sb.y + sb.h / 2;
    var hasEnder = !!(game && game.run && game.run.equippedWeapon === 'ender_sword');
    if (hasEnder) {
      var esLabel;
      if (game.player && game.player.swordOut) {
        if (game.player.classId === 'bandit') {
          esLabel = '末影剑离手 · 左键小刀 · 移速提升';
        } else {
          esLabel = game.player.blinkCd > 0
            ? '末影剑离手 · 瞬移冷却 ' + game.player.blinkCd.toFixed(1) + 's · 走近拾回'
            : '末影剑离手 · 右键瞬移 / 走近拾回';
        }
      } else {
        esLabel = '末影剑 · 右键蓄力投剑';
      }
      ctx.font = '600 13px ' + S.UI_FONT;
      ctx.fillStyle = 'rgba(198,162,255,0.90)';
      ctx.fillText(esLabel, hintX, hintY + 20);
    }
    if (game && game.run && typeof game.run.hasItem === 'function' && game.run.hasItem('coulomb_law')) {
      ctx.font = '600 13px ' + S.UI_FONT;
      ctx.fillStyle = 'rgba(150,205,255,0.90)';
      ctx.fillText('库仑定律 · 命中链电（至多 3 目标）', hintX, hintY + (hasEnder ? 40 : 20));
    }

    /* 主动道具槽位（仅在持有主动道具时于左上角展示 [Q] 槽位，未持有时保持与 v0.3.3 一致） */
    if (game.run && game.run.active && game.run.active.id) {
      var act = game.run.active;
      var actDef = S.Content ? S.Content.get(act.id) : null;
      var actName = (actDef && actDef.name && actDef.name.zh) ? actDef.name.zh : act.id;
      var actMax = (actDef && actDef.charge !== undefined) ? actDef.charge : 0;
      var actCharge = Math.min(actMax, Math.max(0, act.charge || 0));
      var actReady = actCharge >= actMax;
      var actLabel = '[Q] ' + actName + ' (' + actCharge + '/' + actMax + ')';
      ctx.font = '600 13px ' + S.UI_FONT;
      var aw = Math.max(180, Math.ceil(ctx.measureText(actLabel).width) + 24);
      var ax = 22, ay = 114, ah = 28;
      S.drawFiligreeFrame(ctx, ax, ay, aw, ah, {
        bg: actReady ? 'rgba(34,24,14,0.86)' : 'rgba(6,7,10,0.74)',
        border: actReady ? 'rgba(255,196,104,0.82)' : 'rgba(182,166,134,0.38)',
        corner: actReady ? '#ffe2a6' : 'rgba(196,178,136,0.58)',
        diamond: 2.2,
        r: 4
      });
      ctx.fillStyle = actReady ? '#ffe8b8' : 'rgba(216,204,178,0.86)';
      ctx.fillText(actLabel, ax + 12, ay + 19);
    }

    /* 右上角：余魂计数 + 当前层数与魂系区域名 */
    ctx.textAlign = 'right';
    ctx.font = '600 28px ' + S.SERIF;
    ctx.fillStyle = '#e0d2b2';
    ctx.fillText(String(game.souls), S.W - 56, 46);
    ctx.font = '600 16px ' + S.UI_FONT;
    ctx.fillStyle = 'rgba(202,182,146,0.78)';
    ctx.fillText('魂', S.W - 30, 46);

    ctx.font = '600 17px ' + S.SERIF;
    ctx.fillStyle = biome.palette.bannerColor || 'rgba(220,204,170,0.86)';
    ctx.fillText(S.Biomes.floorTag(game.biomeId, game.floor), S.W - 30, 74);
    ctx.textAlign = 'left';

    /* 右上角小地图 */
    this.drawMinimap(ctx, game, biome);

    /* 左下角魂系快捷消耗品栏 */
    this.drawConsumableBar(ctx, game);

    /* 底部 Boss 血条与韧性条（带延迟掉血残影、破韧倒计时与二阶段余焰框） */
    if (game.boss && game.bossActive && !game.bossDefeated) {
      var boss = game.boss;
      if (boss.members) {
        this.drawDuoBossBars(ctx, boss, game);
      } else {
      var bw = 820, bh = 18;
      var bx = (S.W - bw) / 2, by = S.H - 72;
      var p2 = boss.phase === 2;
      S.drawFiligreeFrame(ctx, bx - 6, by - 5, bw + 12, bh + 10, {
        bg: 'rgba(6,6,10,0.76)',
        border: p2 ? 'rgba(255,154,74,0.68)' : 'rgba(232,196,148,0.44)',
        corner: p2 ? '#ffb868' : '#e6c88e',
        diamond: 3.6
      });
      var bGhost = S.clamp((game.bossHpGhost || boss.hp) / boss.hpMax, 0, 1);
      ctx.fillStyle = 'rgba(244,202,118,0.48)';
      ctx.fillRect(bx, by, bw * bGhost, bh);

      var bRatio = S.clamp(boss.hp / boss.hpMax, 0, 1);
      var bGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
      bGrad.addColorStop(0, p2 ? '#e68436' : '#d1682e');
      bGrad.addColorStop(0.55, '#a83c1c');
      bGrad.addColorStop(1, '#681c0f');
      ctx.fillStyle = bGrad;
      ctx.fillRect(bx, by, bw * bRatio, bh);
      ctx.fillStyle = 'rgba(255,232,192,0.16)';
      ctx.fillRect(bx, by, bw * bRatio, 4);

      /* Boss 韧性条（紧贴血条正下方） */
      var pby = by + bh + 9, pbh = 9;
      var bStag = boss.state === 'stagger';
      var bPoiseRatio = boss.poiseMax > 0 ? boss.poise / boss.poiseMax : 0;
      var bStagRem = bStag ? S.clamp(1 - boss.t / Math.max(0.01, boss.staggerDur || 2.4), 0, 1) : 0;
      S.drawFiligreeFrame(ctx, bx - 6, pby - 3, bw + 12, pbh + 6, {
        bg: 'rgba(6,6,10,0.74)',
        border: bStag ? 'rgba(255,232,150,0.88)' : 'rgba(218,186,118,0.44)',
        inner: 'rgba(255,244,206,0.06)',
        corner: bStag ? '#fff0ba' : '#e2be74',
        diamond: 2.2,
        r: 3
      });
      if (S.Renderer && S.Renderer.drawPoiseBar) {
        S.Renderer.drawPoiseBar(ctx, bx, pby, bw, pbh, bPoiseRatio, {
          staggered: bStag,
          staggerRemain: bStagRem,
          recovering: !bStag && boss.poise < boss.poiseMax && boss.poiseT <= 0,
          time: game.time,
          ticks: 4,
          borderless: true
        });
      }
      ctx.font = '600 12px ' + S.UI_FONT;
      ctx.textAlign = 'right';
      ctx.fillStyle = bStag ? '#ffebb0' : 'rgba(228,202,140,0.86)';
      ctx.fillText(bStag ? '破韧' : '韧性', bx - 14, pby + 8);
      ctx.textAlign = 'left';
      ctx.fillStyle = bStag ? '#ffebb0' : 'rgba(216,196,152,0.80)';
      ctx.fillText(bStag ? '可处决' : (Math.ceil(boss.poise) + '/' + boss.poiseMax), bx + bw + 14, pby + 8);

      ctx.textAlign = 'center';
      ctx.font = '600 20px ' + S.SERIF;
      ctx.fillStyle = 'rgba(238,218,184,0.94)';
      ctx.fillText(boss.name, S.W / 2, by - 14);
      ctx.textAlign = 'left';
      }
    }

    /* 交互提示（打开面板时不显示） */
    var prompt = null;
    if (p.alive && game.state === 'play' && !game.blessingOpen && !game.statusOpen) {
      if (game.riposteTarget()) {
        prompt = '处决';
      } else if (game.endingAltar && S.dist(p.x, p.y, game.endingAltar.x, game.endingAltar.y) < 115) {
        prompt = '面对初始之火（传火 / 灭火）';
      } else {
        var nearPortal = game.nearestPortal();
        if (nearPortal) {
          prompt = (nearPortal.isSecret ? '踏入秘境 · ' : (nearPortal.isFinale ? '前往终焉 · ' : '前往 ')) + nearPortal.name;
        } else if (game.nearestBlessingPoint && game.nearestBlessingPoint()) {
          prompt = '赐福';
        }
      }
    }
    if (prompt) this.drawPrompt(ctx, prompt, S.H - 126);

    /* 魂系区域入场 / 重大事件横幅 */
    if (game.banner) this.drawBanner(ctx, game.banner, game);

    /* 普通系统消息（动态垂直游标：大号字体消息上下留白，避免与行内提示挤叠） */
    var curMsgY = 84;
    for (i = 0; i < game.msgs.length; i++) {
      var m = game.msgs[i];
      var a = Math.min(1, m.t / 0.25) * Math.min(1, Math.max(0, (m.dur - m.t) / 0.55));
      if (a <= 0) continue;
      var isLarge = (m.style === 'area' || m.style === 'boss' || m.style === 'big');
      if (isLarge && curMsgY > 84) curMsgY += 12;
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      var my = curMsgY;
      if (isLarge) {
        ctx.font = '600 32px ' + S.SERIF;
        ctx.fillStyle = m.style === 'boss' ? '#dfa258' : (m.style === 'big' ? '#e0d2ae' : '#d2c4a6');
        ctx.shadowColor = 'rgba(255,150,70,0.35)';
        ctx.shadowBlur = 18;
        S.spacedText(ctx, m.text, S.W / 2, my, 7);
        ctx.shadowBlur = 0;
      } else if (m.style === 'warn') {
        ctx.font = '600 20px ' + S.UI_FONT;
        ctx.fillStyle = '#d96e46';
        ctx.fillText(m.text, S.W / 2, my);
      } else if (m.style === 'parry') {
        ctx.font = '600 26px ' + S.SERIF;
        ctx.fillStyle = '#ffe2a2';
        S.spacedText(ctx, m.text, S.W / 2, my, 6);
      } else if (m.style === 'rest') {
        ctx.font = '22px ' + S.SERIF;
        ctx.fillStyle = '#e6c88c';
        S.spacedText(ctx, m.text, S.W / 2, my, 4);
      } else {
        ctx.font = '18px ' + S.UI_FONT;
        ctx.fillStyle = '#d4c9b2';
        ctx.fillText(m.text, S.W / 2, my);
      }
      curMsgY += isLarge ? 44 : 28;
      ctx.globalAlpha = 1;
    }
    ctx.textAlign = 'left';
    ctx.restore();
    this.drawVersion(ctx, false);
    if (game.statusOpen && game.state === 'play') {
      this.drawStatusPanel(ctx, game);
    }
    if (game.blessingOpen && game.state === 'play') {
      this.drawBlessingPanel(ctx, game);
    }
  },

  /* 经典魂游区域标题横幅（渐隐双金线 + 宽字距衬线中英双标） */
  drawBanner: function (ctx, b, game) {
    var a = Math.min(1, b.t / 0.45) * Math.min(1, Math.max(0, (b.dur - b.t) / 0.75));
    if (a <= 0.01) return;

    /* 非 Boss 战时置于中下黄金视觉带，避免遮挡起始房地板指引与顶部 HUD */
    var cy = (game && game.bossActive) ? 148 : 510;
    ctx.save();
    ctx.globalAlpha = a;

    /* 柔和横幅压暗带 */
    var band = ctx.createLinearGradient(0, cy - 48, 0, cy + 44);
    band.addColorStop(0, 'rgba(4,5,8,0)');
    band.addColorStop(0.5, 'rgba(4,5,8,0.48)');
    band.addColorStop(1, 'rgba(4,5,8,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, cy - 48, S.W, 92);

    /* 上下淡出细线 */
    var lineW = 360 * Math.min(1, b.t / 0.55);
    var lg = ctx.createLinearGradient(S.W / 2 - lineW, 0, S.W / 2 + lineW, 0);
    lg.addColorStop(0, 'rgba(218,194,148,0)');
    lg.addColorStop(0.5, 'rgba(218,194,148,0.52)');
    lg.addColorStop(1, 'rgba(218,194,148,0)');
    ctx.strokeStyle = lg;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(S.W / 2 - lineW, cy - 34);
    ctx.lineTo(S.W / 2 + lineW, cy - 34);
    ctx.moveTo(S.W / 2 - lineW, cy + 28);
    ctx.lineTo(S.W / 2 + lineW, cy + 28);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '600 38px ' + S.SERIF;
    ctx.fillStyle = b.color || '#e0d3b6';
    ctx.shadowColor = b.glow || 'rgba(255,170,90,0.42)';
    ctx.shadowBlur = 22;
    S.spacedText(ctx, b.title, S.W / 2, cy + 4, 10);
    ctx.shadowBlur = 0;

    if (b.sub) {
      ctx.font = '600 13px ' + S.SERIF;
      ctx.fillStyle = 'rgba(210,196,170,0.72)';
      S.spacedText(ctx, b.sub, S.W / 2, cy + 22, 5);
    }
    ctx.restore();
  },

  drawVersion: function (ctx, detailed) {
    if (!S.VERSION) return;
    var text = detailed
      ? S.versionLabel() + (S.VERSION_DATE ? ' · ' + S.VERSION_DATE : '')
      : S.versionLabel();
    ctx.save();
    ctx.textAlign = 'right';
    ctx.font = '14px ' + S.UI_FONT;
    ctx.fillStyle = detailed ? 'rgba(196,178,144,0.64)' : 'rgba(196,178,144,0.48)';
    ctx.fillText(text, S.W - 22, S.H - 16);
    ctx.restore();
  },

  /* 雷公电母：双 Boss 独立血条 */
  drawDuoBossBars: function (ctx, duo, game) {
    var n = duo.members.length;
    var gap = 16;
    var bw = 400;
    var bh = 14;
    var totalW = n * bw + (n - 1) * gap;
    var x0 = (S.W - totalW) / 2;
    var by = S.H - 58;
    for (var i = 0; i < n; i++) {
      var m = duo.members[i];
      var bx = x0 + i * (bw + gap);
      var isLei = m.id === 'lei';
      S.drawFiligreeFrame(ctx, bx - 5, by - 5, bw + 10, bh + 10, {
        bg: 'rgba(6,6,10,0.76)',
        border: m.dead ? 'rgba(90,92,104,0.42)' : (isLei ? 'rgba(255,172,112,0.62)' : 'rgba(150,212,255,0.62)'),
        corner: m.dead ? 'rgba(120,122,132,0.6)' : (isLei ? '#ffd2a2' : '#c4e9ff'),
        diamond: 3
      });
      var ratio = m.hpMax > 0 ? S.clamp(m.hp / m.hpMax, 0, 1) : 0;
      ctx.fillStyle = 'rgba(28,30,40,0.9)';
      ctx.fillRect(bx, by, bw, bh);
      var grd = ctx.createLinearGradient(bx, by, bx, by + bh);
      if (isLei) {
        grd.addColorStop(0, '#ffb874');
        grd.addColorStop(0.55, '#d07a2e');
        grd.addColorStop(1, '#7c3a10');
      } else {
        grd.addColorStop(0, '#a9dcff');
        grd.addColorStop(0.55, '#4f96d8');
        grd.addColorStop(1, '#1d4a80');
      }
      ctx.fillStyle = grd;
      ctx.fillRect(bx, by, bw * ratio, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(bx, by, bw * ratio, 3);

      /* 韧性细条 */
      var pr2 = m.poiseMax > 0 ? S.clamp(m.poise / m.poiseMax, 0, 1) : 0;
      ctx.fillStyle = 'rgba(52,44,28,0.86)';
      ctx.fillRect(bx, by + bh + 4, bw, 5);
      ctx.fillStyle = m.state === 'stagger' ? 'rgba(255,232,150,0.92)' : 'rgba(214,178,112,0.78)';
      ctx.fillRect(bx, by + bh + 4, bw * pr2, 5);

      ctx.textAlign = 'center';
      ctx.font = '600 14px ' + S.UI_FONT;
      ctx.fillStyle = m.dead ? 'rgba(150,152,162,0.72)' : (isLei ? '#ffd8b0' : '#d2eeff');
      ctx.fillText(m.name + (m.dead ? ' · 已陨落' : ''), bx + bw / 2, by - 10);
    }
    ctx.textAlign = 'center';
    ctx.font = '600 18px ' + S.SERIF;
    ctx.fillStyle = 'rgba(238,220,190,0.94)';
    ctx.fillText(duo.name, S.W / 2, by - 30);
    ctx.textAlign = 'left';
  },

  drawMinimap: function (ctx, game, biome) {
    var rooms = S.World.rooms;
    if (!rooms.length) return;
    var minGx = 1e9, maxGx = -1e9, minGy = 1e9, maxGy = -1e9;
    var i, r;
    for (i = 0; i < rooms.length; i++) {
      r = rooms[i];
      if (r.gx < minGx) minGx = r.gx;
      if (r.gx > maxGx) maxGx = r.gx;
      if (r.gy < minGy) minGy = r.gy;
      if (r.gy > maxGy) maxGy = r.gy;
    }

    var mm = game.MINIMAP;
    var cell = mm.cell;
    var pad = mm.pad;
    var cols = maxGx - minGx + 1;
    var rows = maxGy - minGy + 1;
    var w = cols * cell;
    var h = rows * cell;
    var ox = S.W - mm.right - w;
    var oy = mm.top;

    ctx.save();
    S.drawFiligreeFrame(ctx, ox - pad, oy - pad, w + pad * 2, h + pad * 2, {
      bg: 'rgba(5,7,11,0.64)',
      border: 'rgba(182,166,136,0.32)',
      corner: 'rgba(218,194,146,0.58)',
      diamond: 2.5,
      r: 6
    });

    var colors = {
      start: '#c08a44',
      boss: '#a83c2e',
      treasure: '#c4a658',
      shop: '#5d8f72',
      normal: (biome && biome.palette.minimapColor) || '#3b4557'
    };

    for (i = 0; i < rooms.length; i++) {
      r = rooms[i];
      var rx = ox + (r.gx - minGx) * cell;
      var ry = oy + (r.gy - minGy) * cell;

      if (!r.visited) {
        var near = false;
        for (var j = 0; j < r.links.length; j++) if (r.links[j].visited) near = true;
        if (near) {
          ctx.fillStyle = 'rgba(170,158,138,0.32)';
          ctx.fillRect(rx + cell / 2 - 3, ry + cell / 2 - 3, 6, 6);
        }
        continue;
      }

      ctx.fillStyle = colors[r.type] || colors.normal;
      ctx.fillRect(rx + 2, ry + 2, cell - 4, cell - 4);

      ctx.fillStyle = 'rgba(222,204,170,0.55)';
      if (r.doors.n) ctx.fillRect(rx + cell / 2 - 2, ry - 2.5, 4, 5);
      if (r.doors.s) ctx.fillRect(rx + cell / 2 - 2, ry + cell - 2.5, 4, 5);
      if (r.doors.w) ctx.fillRect(rx - 2.5, ry + cell / 2 - 2, 5, 4);
      if (r.doors.e) ctx.fillRect(rx + cell - 2.5, ry + cell / 2 - 2, 5, 4);
    }

    if (game.currentRoom) {
      var crx = ox + (game.currentRoom.gx - minGx) * cell;
      var cry = oy + (game.currentRoom.gy - minGy) * cell;
      ctx.strokeStyle = 'rgba(246,220,152,' + (0.65 + Math.sin(game.time * 4) * 0.25) + ')';
      ctx.lineWidth = 2;
      ctx.strokeRect(crx + 1, cry + 1, cell - 2, cell - 2);
    }
    ctx.restore();
  },

  drawPrompt: function (ctx, label, y) {
    ctx.save();
    ctx.font = '600 17px ' + S.UI_FONT;
    var tw = ctx.measureText(label).width;
    var bw = tw + 72;
    var bx = (S.W - bw) / 2;

    S.drawFiligreeFrame(ctx, bx, y - 20, bw, 40, {
      bg: 'rgba(8,10,14,0.82)',
      border: 'rgba(212,180,122,0.48)',
      corner: 'rgba(232,200,140,0.75)',
      diamond: 2.8,
      r: 6
    });

    ctx.fillStyle = 'rgba(210,176,116,0.18)';
    S.roundRect(ctx, bx + 10, y - 13, 26, 26, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(210,176,116,0.55)';
    ctx.strokeRect(bx + 10.5, y - 12.5, 25, 25);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ead8b2';
    ctx.font = '600 14px ' + S.UI_FONT;
    ctx.fillText('E', bx + 23, y + 5);

    ctx.textAlign = 'left';
    ctx.font = '600 17px ' + S.UI_FONT;
    ctx.fillStyle = '#ddd0b6';
    ctx.fillText(label, bx + 46, y + 6);
    ctx.restore();
  },

  routeText: function (game) {
    var r = game.route || [];
    var names = [];
    for (var i = 0; i < r.length; i++) names.push(S.Biomes.get(r[i]).name);
    return names.join(' → ');
  },

  /* ---------------- 各类遮罩与结局界面 ---------------- */
  drawOverlays: function (ctx, game) {
    if (game.state === 'dead') {
      var k = S.clamp(game.deadT / 0.9, 0, 1);
      ctx.fillStyle = 'rgba(0,0,0,' + (0.58 * k) + ')';
      ctx.fillRect(0, 0, S.W, S.H);

      /* 经典魂系黑色横幅底带 */
      var band = ctx.createLinearGradient(0, 260, 0, 395);
      band.addColorStop(0, 'rgba(0,0,0,0)');
      band.addColorStop(0.5, 'rgba(0,0,0,' + (0.78 * k) + ')');
      band.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = band;
      ctx.fillRect(0, 260, S.W, 135);

      ctx.save();
      ctx.globalAlpha = k;
      ctx.textAlign = 'center';
      ctx.font = '600 88px ' + S.SERIF;
      ctx.fillStyle = '#921d17';
      ctx.shadowColor = 'rgba(160,22,12,0.75)';
      ctx.shadowBlur = 42;
      S.spacedText(ctx, 'YOU DIED', S.W / 2, 350, 10);
      ctx.shadowBlur = 0;

      ctx.globalAlpha = S.clamp((game.deadT - 1.2) / 0.6, 0, 1);
      ctx.font = '17px ' + S.UI_FONT;
      ctx.fillStyle = 'rgba(210,196,168,0.85)';
      ctx.fillText(
        S.Biomes.floorTag(game.biomeId, game.floor) + ' · 击杀 ' + game.kills + ' · 魂 ' + game.souls + ' · 用时 ' + game.formatTime(game.time),
        S.W / 2, 412
      );
      ctx.font = '14px ' + S.UI_FONT;
      ctx.fillStyle = 'rgba(176,162,138,0.68)';
      ctx.fillText('巡礼路线：' + this.routeText(game), S.W / 2, 444);
      ctx.font = '18px ' + S.SERIF;
      ctx.fillStyle = 'rgba(232,214,178,0.92)';
      ctx.fillText('按任意键或点击，重新选择出身', S.W / 2, 492);
      ctx.restore();
      ctx.textAlign = 'left';
      return;
    }

    if (game.state === 'paused') {
      ctx.fillStyle = 'rgba(4,5,8,0.68)';
      ctx.fillRect(0, 0, S.W, S.H);
      S.drawFiligreeFrame(ctx, S.W / 2 - 280, S.H / 2 - 108, 560, 216, {
        bg: 'rgba(8,10,14,0.88)',
        border: 'rgba(206,180,132,0.44)',
        corner: '#e2c288',
        diamond: 4
      });
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '600 40px ' + S.SERIF;
      ctx.fillStyle = '#e0d2b6';
      S.spacedText(ctx, '已 暂 停', S.W / 2, S.H / 2 - 36, 8);
      ctx.font = '16px ' + S.SERIF;
      ctx.fillStyle = 'rgba(218,198,158,0.82)';
      ctx.fillText(S.Biomes.floorTag(game.biomeId, game.floor), S.W / 2, S.H / 2 + 8);
      ctx.font = '15px ' + S.UI_FONT;
      ctx.fillStyle = 'rgba(190,180,160,0.72)';
      ctx.fillText('按 Esc 继续 · M 静音 · 关闭页面即退出', S.W / 2, S.H / 2 + 44);
      if (S.VERSION) {
        ctx.font = '13px ' + S.UI_FONT;
        ctx.fillStyle = 'rgba(170,158,136,0.58)';
        ctx.fillText('当前版本 ' + S.versionLabel() + (S.VERSION_DATE ? '（' + S.VERSION_DATE + '）' : ''), S.W / 2, S.H / 2 + 78);
      }
      if (game.seed !== undefined && game.seed !== null) {
        ctx.textAlign = 'right';
        ctx.font = '13px ' + S.UI_FONT;
        ctx.fillStyle = 'rgba(196,178,144,0.72)';
        ctx.fillText('种子 #' + (game.seed >>> 0), S.W / 2 + 262, S.H / 2 - 82);
      }
      ctx.restore();
      ctx.textAlign = 'left';
      return;
    }

    if (game.state === 'ending_choice') {
      this.drawEndingChoice(ctx, game);
      return;
    }

    if (game.state === 'victory') {
      this.drawVictory(ctx, game);
    }
  },

  /* 初始火炉终焉抉择：传火 / 灭火 */
  drawEndingChoice: function (ctx, game) {
    var k = S.clamp(game.endingChoiceT / 0.55, 0, 1);
    ctx.save();
    ctx.fillStyle = 'rgba(4,3,5,' + (0.78 * k) + ')';
    ctx.fillRect(0, 0, S.W, S.H);

    ctx.globalAlpha = k;
    ctx.textAlign = 'center';
    ctx.font = '600 44px ' + S.SERIF;
    ctx.fillStyle = '#ead8b6';
    ctx.shadowColor = 'rgba(255,144,58,0.42)';
    ctx.shadowBlur = 24;
    S.spacedText(ctx, '初 始 之 火 的 抉 择', S.W / 2, 134, 10);
    ctx.shadowBlur = 0;

    ctx.font = '16px ' + S.SERIF;
    ctx.fillStyle = 'rgba(208,192,164,0.76)';
    ctx.fillText('灰烬之王已归于尘土，余火在你眼前摇曳。你将如何裁决这个时代的终局？', S.W / 2, 178);

    var cards = this.ENDING_CARDS;
    var defs = [
      {
        key: '1',
        title: '传 火',
        sub: 'LINK THE FIRST FLAME',
        desc1: '以身饲火，继承初始之火',
        desc2: '令光之时代在灼痛与灰烬中延续',
        border: 'rgba(255,176,82,0.82)',
        idleBorder: 'rgba(210,148,76,0.42)',
        glow: 'rgba(255,142,48,0.22)',
        titleColor: '#ffe4ad',
        subColor: '#e6a056'
      },
      {
        key: '2',
        title: '灭 火',
        sub: 'THE END OF FIRE',
        desc1: '静待余烬熄灭，告别火之轮回',
        desc2: '在漆黑深暗的静谧中静候遥远微光',
        border: 'rgba(176,204,248,0.82)',
        idleBorder: 'rgba(126,148,186,0.42)',
        glow: 'rgba(120,158,224,0.18)',
        titleColor: '#dce8fc',
        subColor: '#98b4dc'
      }
    ];

    for (var i = 0; i < 2; i++) {
      var c = cards[i];
      var d = defs[i];
      var sel = game.endingChoiceIndex === i;

      if (sel) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var cg = ctx.createRadialGradient(c.x + c.w / 2, c.y + c.h / 2, 20, c.x + c.w / 2, c.y + c.h / 2, 260);
        cg.addColorStop(0, d.glow);
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cg;
        ctx.fillRect(c.x - 40, c.y - 40, c.w + 80, c.h + 80);
        ctx.restore();
      }

      S.drawFiligreeFrame(ctx, c.x, c.y, c.w, c.h, {
        bg: sel ? 'rgba(16,14,18,0.92)' : 'rgba(8,9,12,0.84)',
        border: sel ? d.border : d.idleBorder,
        corner: sel ? d.titleColor : d.subColor,
        diamond: sel ? 4.5 : 3
      });

      var cx = c.x + c.w / 2;
      /* 顶部徽记 */
      ctx.save();
      ctx.translate(cx, c.y + 52);
      if (i === 0) {
        /* 初火日环纹章 */
        ctx.strokeStyle = d.border;
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(0, 0, 18, 0, S.TAU); ctx.stroke();
        ctx.fillStyle = 'rgba(255,156,58,0.35)';
        ctx.beginPath(); ctx.arc(0, 0, 11, 0, S.TAU); ctx.fill();
      } else {
        /* 暗蚀新月纹章 */
        ctx.fillStyle = sel ? 'rgba(208,226,255,0.88)' : 'rgba(154,178,218,0.72)';
        ctx.beginPath(); ctx.arc(0, 0, 17, 0, S.TAU); ctx.fill();
        ctx.fillStyle = sel ? 'rgba(16,14,18,1)' : 'rgba(8,9,12,1)';
        ctx.beginPath(); ctx.arc(7, -3, 14.5, 0, S.TAU); ctx.fill();
        ctx.strokeStyle = sel ? 'rgba(176,204,248,0.42)' : 'rgba(126,148,186,0.26)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(0, 0, 21, 0, S.TAU); ctx.stroke();
      }
      ctx.restore();

      ctx.font = '600 38px ' + S.SERIF;
      ctx.fillStyle = d.titleColor;
      S.spacedText(ctx, d.title, cx, c.y + 124, 14);

      ctx.font = '600 12px ' + S.SERIF;
      ctx.fillStyle = d.subColor;
      S.spacedText(ctx, d.sub, cx, c.y + 150, 4);

      ctx.font = '16px ' + S.UI_FONT;
      ctx.fillStyle = 'rgba(222,212,194,0.88)';
      ctx.fillText(d.desc1, cx, c.y + 196);
      ctx.font = '14px ' + S.UI_FONT;
      ctx.fillStyle = 'rgba(182,172,154,0.72)';
      ctx.fillText(d.desc2, cx, c.y + 224);

      ctx.font = '600 13px ' + S.UI_FONT;
      ctx.fillStyle = sel ? d.titleColor : 'rgba(180,170,152,0.58)';
      ctx.fillText('按 [' + d.key + '] 或点击选择', cx, c.y + 254);
    }

    ctx.font = '14px ' + S.UI_FONT;
    ctx.fillStyle = 'rgba(176,164,142,0.62)';
    ctx.fillText('按键 1 / 2 或鼠标点击抉择 · 按 Esc 返回火炉', S.W / 2, 558);
    ctx.restore();
    ctx.textAlign = 'left';
  },

  /* 通关结局与周目结算界面 */
  drawVictory: function (ctx, game) {
    var link = game.ending !== 'extinguish';
    var k = S.clamp(game.victoryT / 1.1, 0, 1);

    ctx.save();
    /* 全不透明结局底幕，彻底隔绝场景底图透出 */
    ctx.fillStyle = link ? 'rgba(6,3,3,' + k + ')' : 'rgba(2,3,6,' + k + ')';
    ctx.fillRect(0, 0, S.W, S.H);

    var bg = ctx.createRadialGradient(S.W / 2, S.H * 0.36, 40, S.W / 2, S.H * 0.48, S.W * 0.72);
    if (link) {
      bg.addColorStop(0, 'rgba(72,30,12,' + (0.85 * k) + ')');
      bg.addColorStop(0.5, 'rgba(24,10,6,' + (0.65 * k) + ')');
      bg.addColorStop(1, 'rgba(5,3,4,0)');
    } else {
      bg.addColorStop(0, 'rgba(18,26,48,' + (0.82 * k) + ')');
      bg.addColorStop(0.55, 'rgba(7,10,18,' + (0.60 * k) + ')');
      bg.addColorStop(1, 'rgba(2,2,4,0)');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S.W, S.H);

    /* 结局象征图腾置顶加冕（不与主标题文字重叠） */
    ctx.save();
    ctx.globalAlpha = k;
    ctx.globalCompositeOperation = 'lighter';
    if (link) {
      var fl = ctx.createRadialGradient(S.W / 2, 136, 10, S.W / 2, 136, 175);
      fl.addColorStop(0, 'rgba(255,228,164,0.48)');
      fl.addColorStop(0.45, 'rgba(255,126,38,0.22)');
      fl.addColorStop(1, 'rgba(200,48,12,0)');
      ctx.fillStyle = fl;
      ctx.beginPath(); ctx.arc(S.W / 2, 136, 175, 0, S.TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,182,88,0.72)';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(S.W / 2, 136, 42, 0, S.TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,232,174,0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(S.W / 2, 136, 52, 0, S.TAU); ctx.stroke();
    } else {
      var spark = ctx.createRadialGradient(S.W / 2, 136, 4, S.W / 2, 136, 128);
      spark.addColorStop(0, 'rgba(206,224,255,0.40)');
      spark.addColorStop(0.4, 'rgba(110,140,204,0.16)');
      spark.addColorStop(1, 'rgba(20,30,54,0)');
      ctx.fillStyle = spark;
      ctx.beginPath(); ctx.arc(S.W / 2, 136, 128, 0, S.TAU); ctx.fill();

      /* 切换回正常混合以准确绘制暗蚀新月剪影 */
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(204,222,250,0.88)';
      ctx.beginPath(); ctx.arc(S.W / 2, 136, 34, 0, S.TAU); ctx.fill();
      ctx.fillStyle = '#060a14';
      ctx.beginPath(); ctx.arc(S.W / 2 + 13, 130, 30, 0, S.TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(176,204,248,0.34)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(S.W / 2, 136, 46, 0, S.TAU); ctx.stroke();
    }
    ctx.restore();

    S.fx.draw(ctx);

    ctx.globalAlpha = k;
    ctx.textAlign = 'center';

    ctx.font = '600 72px ' + S.SERIF;
    ctx.fillStyle = link ? '#f6d89c' : '#cfdcf2';
    ctx.shadowColor = link ? 'rgba(255,148,54,0.6)' : 'rgba(130,164,226,0.45)';
    ctx.shadowBlur = 34;
    S.spacedText(ctx, link ? '初 火 已 续' : '余 火 终 熄', S.W / 2, 276, 16);
    ctx.shadowBlur = 0;

    ctx.font = '600 15px ' + S.SERIF;
    ctx.fillStyle = link ? 'rgba(232,182,118,0.78)' : 'rgba(164,186,222,0.72)';
    S.spacedText(ctx, link ? 'FIRST FLAME LINKED' : 'THE END OF FIRE', S.W / 2, 314, 8);

    ctx.font = '18px ' + S.SERIF;
    ctx.fillStyle = 'rgba(224,212,190,0.86)';
    ctx.fillText(
      link
        ? '你以灰烬之躯接续了渐熄的初火，光与影的轮回再度苏醒。'
        : '最后一缕火焰没入掌心。漆黑归于宁静，唯有遥远深处仍将有微火再燃。',
      S.W / 2, 358
    );

    /* 结算雕花框 */
    var sw = 760, sh = 152;
    S.drawFiligreeFrame(ctx, S.W / 2 - sw / 2, 396, sw, sh, {
      bg: 'rgba(8,9,13,0.72)',
      border: link ? 'rgba(232,184,110,0.48)' : 'rgba(154,176,216,0.42)',
      corner: link ? '#f4d28c' : '#c6d8f6',
      diamond: 3.5
    });

    ctx.font = '600 18px ' + S.SERIF;
    ctx.fillStyle = link ? '#f0cb88' : '#cadbf4';
    ctx.fillText(
      '结局：' + (link ? '传火' : '灭火') + '  ·  击杀 ' + game.kills + '  ·  余魂 ' + game.souls + '  ·  用时 ' + game.formatTime(game.time),
      S.W / 2, 444
    );

    ctx.font = '15px ' + S.UI_FONT;
    ctx.fillStyle = 'rgba(204,192,168,0.82)';
    ctx.fillText('踏破巡礼：' + this.routeText(game), S.W / 2, 488);

    var visitedSecret = (game.route || []).some(function (id) { return S.Biomes.get(id).isSecret; });
    ctx.font = '13px ' + S.UI_FONT;
    ctx.fillStyle = 'rgba(176,164,142,0.66)';
    ctx.fillText(
      visitedSecret ? '已踏足隐秘秘境并抵达初始火炉' : '可于第 4 层亚诺尔隆德探索「灰烬湖」与「无主墓地」双秘境',
      S.W / 2, 524
    );

    ctx.globalAlpha = S.clamp((game.victoryT - 1.2) / 0.6, 0, 1);
    ctx.font = '600 19px ' + S.SERIF;
    ctx.fillStyle = link ? '#ffe5b0' : '#dce8fc';
    ctx.fillText('按任意键或点击，开启新周目', S.W / 2, 608);

    ctx.restore();
    ctx.textAlign = 'left';
    this.drawVersion(ctx, true);
  },

  /* ---------------- 标题界面（保留 v0.1.2 极简纯净构图） ---------------- */
  drawTitle: function (ctx, game) {
    var bg = ctx.createRadialGradient(S.W / 2, S.H * 0.42, 60, S.W / 2, S.H * 0.56, S.W * 0.78);
    bg.addColorStop(0, '#1a1216');
    bg.addColorStop(0.48, '#0c0b12');
    bg.addColorStop(1, '#030407');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S.W, S.H);

    /* 远景暗环微光与哥特尖顶剪影 */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var ec = ctx.createRadialGradient(S.W / 2, 235, 38, S.W / 2, 235, 240);
    ec.addColorStop(0, 'rgba(255,118,46,0.12)');
    ec.addColorStop(0.55, 'rgba(180,52,20,0.05)');
    ec.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ec;
    ctx.beginPath(); ctx.arc(S.W / 2, 235, 240, 0, S.TAU); ctx.fill();

    var fl = ctx.createRadialGradient(S.W / 2, S.H + 40, 20, S.W / 2, S.H + 40, 520);
    fl.addColorStop(0, 'rgba(255,126,42,0.24)');
    fl.addColorStop(0.55, 'rgba(220,76,22,0.08)');
    fl.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = fl;
    ctx.fillRect(0, 0, S.W, S.H);
    ctx.restore();

    /* 底部远景哥特废墟轮廓 */
    ctx.save();
    ctx.fillStyle = 'rgba(6,6,10,0.78)';
    var peaks = [
      [0, 720], [0, 625], [85, 610], [115, 520], [132, 615], [240, 635],
      [285, 560], [312, 632], [470, 660], [640, 678], [810, 660],
      [968, 632], [995, 555], [1040, 635], [1148, 615], [1165, 515], [1195, 610], [1280, 625], [1280, 720]
    ];
    ctx.beginPath();
    ctx.moveTo(peaks[0][0], peaks[0][1]);
    for (var i = 1; i < peaks.length; i++) ctx.lineTo(peaks[i][0], peaks[i][1]);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    S.fx.draw(ctx);

    ctx.save();
    ctx.textAlign = 'center';

    ctx.font = '600 84px ' + S.SERIF;
    ctx.fillStyle = '#decda9';
    ctx.shadowColor = 'rgba(255,150,70,0.44)';
    ctx.shadowBlur = 36;
    S.spacedText(ctx, '灰烬余火', S.W / 2, 344, 18);
    ctx.shadowBlur = 0;

    ctx.font = '600 16px ' + S.SERIF;
    ctx.fillStyle = 'rgba(194,174,140,0.72)';
    S.spacedText(ctx, 'ASHES REMAIN', S.W / 2, 392, 8);

    var lineGrad = ctx.createLinearGradient(S.W / 2 - 230, 0, S.W / 2 + 230, 0);
    lineGrad.addColorStop(0, 'rgba(196,162,108,0)');
    lineGrad.addColorStop(0.5, 'rgba(216,184,126,0.48)');
    lineGrad.addColorStop(1, 'rgba(196,162,108,0)');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(S.W / 2 - 230, 418);
    ctx.lineTo(S.W / 2 + 230, 418);
    ctx.stroke();

    ctx.restore();
    ctx.textAlign = 'left';
    this.drawVersion(ctx, true);
  },

  /* ---------------- 出身选择界面 ---------------- */
  drawClassSelect: function (ctx, game) {
    var bg = ctx.createRadialGradient(S.W / 2, S.H * 0.38, 60, S.W / 2, S.H * 0.55, S.W * 0.8);
    bg.addColorStop(0, '#181217');
    bg.addColorStop(0.55, '#0b0b12');
    bg.addColorStop(1, '#030407');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S.W, S.H);

    S.fx.draw(ctx);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '600 40px ' + S.SERIF;
    ctx.fillStyle = '#e6d6b4';
    ctx.shadowColor = 'rgba(255,150,70,0.34)';
    ctx.shadowBlur = 22;
    S.spacedText(ctx, '选 择 出 身', S.W / 2, 74, 12);
    ctx.shadowBlur = 0;

    ctx.font = '13px ' + S.SERIF;
    ctx.fillStyle = 'rgba(196,178,144,0.72)';
    S.spacedText(ctx, 'CHOOSE YOUR ORIGIN · INITIAL ATTRIBUTES ONLY', S.W / 2, 102, 4);

    ctx.font = '14px ' + S.UI_FONT;
    ctx.fillStyle = 'rgba(186,174,152,0.72)';
    ctx.fillText('四位出身仅初始五维点数与风貌不同，无装备差异；生命与耐力等点数共同影响多项衍生能力', S.W / 2, 130);

    /* 返回按钮 */
    var bb = this.CLASS_BACK_BTN;
    var mx = S.Input.mouse.x, my = S.Input.mouse.y;
    var bHover = mx >= bb.x && mx <= bb.x + bb.w && my >= bb.y && my <= bb.y + bb.h;
    S.drawFiligreeFrame(ctx, bb.x, bb.y, bb.w, bb.h, {
      bg: bHover ? 'rgba(22,19,16,0.9)' : 'rgba(8,10,14,0.76)',
      border: bHover ? 'rgba(228,198,138,0.72)' : 'rgba(182,164,130,0.38)',
      corner: bHover ? '#f0d494' : 'rgba(204,182,140,0.6)',
      diamond: 2.4,
      r: 5
    });
    ctx.font = '600 14px ' + S.UI_FONT;
    ctx.fillStyle = bHover ? '#f4e0b6' : '#cfc2a6';
    ctx.fillText('Esc 返回', bb.x + bb.w / 2, bb.y + 23);

    var classes = this._classList();
    var attrOrder = (S.ATTRIBUTES && S.ATTRIBUTES.ORDER) || ['vigor', 'endurance', 'strength', 'dexterity', 'arcane'];
    var cards = this.CLASS_CARDS;
    var accents = {
      vagabond: { border: 'rgba(144,188,232,0.88)', glow: 'rgba(104,158,224,0.20)', title: '#dceaff', sub: '#8ab4e0' },
      hero: { border: 'rgba(238,136,78,0.88)', glow: 'rgba(232,110,48,0.22)', title: '#ffe2c2', sub: '#e89056' },
      warrior: { border: 'rgba(116,210,238,0.88)', glow: 'rgba(86,198,236,0.20)', title: '#d8f6ff', sub: '#76c8e4' },
      bandit: { border: 'rgba(189,128,235,0.88)', glow: 'rgba(164,96,220,0.20)', title: '#edd8ff', sub: '#bb86e4' }
    };

    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      var cls = classes[i];
      if (!cls) continue;
      var sel = game.classSelectIndex === i;
      var st = this._computeStats(cls.attrs);
      var ac = accents[cls.id] || accents.vagabond;

      if (sel) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var cg = ctx.createRadialGradient(c.x + c.w / 2, c.y + c.h / 2, 24, c.x + c.w / 2, c.y + c.h / 2, 240);
        cg.addColorStop(0, ac.glow);
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cg;
        ctx.fillRect(c.x - 28, c.y - 28, c.w + 56, c.h + 56);
        ctx.restore();
      }

      S.drawFiligreeFrame(ctx, c.x, c.y, c.w, c.h, {
        bg: sel ? 'rgba(16,15,20,0.94)' : 'rgba(8,9,13,0.84)',
        border: sel ? ac.border : 'rgba(176,158,126,0.34)',
        corner: sel ? ac.title : 'rgba(184,166,132,0.52)',
        diamond: sel ? 4.2 : 2.6,
        r: 7
      });

      /* 简略半身立绘 */
      var px = c.x + 28, py = c.y + 16, pw = c.w - 56, ph = 138;
      if (S.Renderer && S.Renderer.drawClassPortrait) {
        S.Renderer.drawClassPortrait(ctx, cls.id, px, py, pw, ph, sel, game.time);
      }

      /* 左上角数字热键标记 */
      ctx.textAlign = 'left';
      ctx.font = '600 12px ' + S.UI_FONT;
      ctx.fillStyle = sel ? ac.title : 'rgba(190,178,154,0.65)';
      ctx.fillText('[' + (i + 1) + ']', c.x + 12, c.y + 24);

      /* 职业名 + 英文副标 + 定位标签 */
      var midX = c.x + c.w / 2;
      ctx.textAlign = 'center';
      ctx.font = '600 24px ' + S.SERIF;
      ctx.fillStyle = sel ? ac.title : '#e0d2b6';
      ctx.fillText(cls.name || cls.zh || cls.id, midX, c.y + 182);

      ctx.font = '600 11px ' + S.SERIF;
      ctx.fillStyle = sel ? ac.sub : 'rgba(180,166,142,0.72)';
      S.spacedText(ctx, (cls.en || cls.id.toUpperCase()) + (cls.tag ? ' · ' + cls.tag : ''), midX, c.y + 202, 2);

      /* 5 项核心点数 */
      var barY0 = c.y + 224;
      for (var ai = 0; ai < attrOrder.length; ai++) {
        var ak = attrOrder[ai];
        var meta = this._attrMeta(ak);
        var val = (cls.attrs && cls.attrs[ak]) || 10;
        var ry = barY0 + ai * 23;

        ctx.textAlign = 'left';
        ctx.font = '600 13px ' + S.UI_FONT;
        ctx.fillStyle = 'rgba(216,204,180,0.88)';
        ctx.fillText(meta.zh, c.x + 20, ry);

        var bx = c.x + 64, bw = 132, bh = 8, by = ry - 8;
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        S.roundRect(ctx, bx, by, bw, bh, 3);
        ctx.fill();

        var fillW = bw * S.clamp(val / 20, 0.1, 1);
        ctx.fillStyle = sel ? ac.sub : 'rgba(198,174,126,0.78)';
        S.roundRect(ctx, bx, by, fillW, bh, 3);
        ctx.fill();

        ctx.textAlign = 'right';
        ctx.font = '600 14px ' + S.SERIF;
        ctx.fillStyle = sel ? '#fff2d8' : '#d6c8ac';
        ctx.fillText(String(val), c.x + c.w - 20, ry);
      }

      /* 关键衍生亮点（纯属性派生，无装备差异） */
      ctx.strokeStyle = 'rgba(206,184,138,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(c.x + 18, c.y + 340);
      ctx.lineTo(c.x + c.w - 18, c.y + 340);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '13px ' + S.UI_FONT;
      ctx.fillStyle = 'rgba(214,202,178,0.86)';
      ctx.fillText('生命 ' + st.maxHp + ' · 精力 ' + st.maxStamina + ' · 移速 ' + st.moveSpeed, midX, c.y + 362);
      ctx.fillStyle = 'rgba(198,184,158,0.78)';
      ctx.fillText('攻击 ' + st.attackPower.toFixed(2) + 'x · 攻速 ' + st.attackSpeed.toFixed(2) + 'x · 减伤 ' + (st.damageReduction * 100).toFixed(1) + '%', midX, c.y + 383);
      ctx.fillStyle = sel ? ac.sub : 'rgba(176,162,138,0.70)';
      ctx.fillText('感应积蓄 ' + st.statusBuildup.toFixed(1) + ' (' + (st.statusProcChance * 100).toFixed(1) + '%)', midX, c.y + 404);
    }

    /* 确认出身按钮 */
    var cb = this.CLASS_CONFIRM_BTN;
    var cHover = mx >= cb.x && mx <= cb.x + cb.w && my >= cb.y && my <= cb.y + cb.h;
    S.drawFiligreeFrame(ctx, cb.x, cb.y, cb.w, cb.h, {
      bg: cHover ? 'rgba(38,24,16,0.94)' : 'rgba(18,14,14,0.88)',
      border: cHover ? 'rgba(255,196,108,0.88)' : 'rgba(220,180,118,0.62)',
      corner: cHover ? '#ffe8b8' : '#e4c486',
      diamond: 3.6,
      r: 6
    });
    ctx.textAlign = 'center';
    ctx.font = '600 18px ' + S.SERIF;
    ctx.fillStyle = cHover ? '#fff0cc' : '#ead4aa';
    S.spacedText(ctx, '踏入灰烬 · 确认出身', cb.x + cb.w / 2, cb.y + 30, 3);

    ctx.font = '13px ' + S.UI_FONT;
    ctx.fillStyle = 'rgba(176,164,142,0.64)';
    ctx.fillText('A/D 或 1-4 切换 · Enter / 双击卡片 确认 · Esc 返回', S.W / 2, 692);

    ctx.restore();
    ctx.textAlign = 'left';
    this.drawVersion(ctx, true);
  },

  /* ---------------- 局内可开关角色状态面板 ---------------- */
  drawStatusPanel: function (ctx, game) {
    var p = game.player;
    if (!p) return;
    var pr = this.STATUS_PANEL_RECT;
    var cls = (S.CLASSES && S.CLASSES.get) ? S.CLASSES.get(p.classId || game.selectedClassId) : null;
    var classId = (cls && cls.id) || p.classId || game.selectedClassId || 'vagabond';
    var className = (cls && (cls.name || cls.zh)) || '流浪骑士';
    var classEn = (cls && cls.en) || classId.toUpperCase();
    var classTag = (cls && cls.tag) || '';
    var attrs = p.attrs || (cls && cls.attrs) || { vigor: 10, endurance: 10, strength: 10, dexterity: 10, arcane: 10 };
    var stats = p.stats || this._computeStats(attrs);
    var attrOrder = (S.ATTRIBUTES && S.ATTRIBUTES.ORDER) || ['vigor', 'endurance', 'strength', 'dexterity', 'arcane'];

    ctx.save();
    ctx.fillStyle = 'rgba(3,4,8,0.74)';
    ctx.fillRect(0, 0, S.W, S.H);

    S.drawFiligreeFrame(ctx, pr.x, pr.y, pr.w, pr.h, {
      bg: 'rgba(9,10,15,0.95)',
      border: 'rgba(218,188,132,0.62)',
      inner: 'rgba(255,236,196,0.10)',
      corner: '#ecd094',
      diamond: 4.5,
      r: 8
    });

    /* 标题栏与关闭按钮 */
    ctx.textAlign = 'center';
    ctx.font = '600 24px ' + S.SERIF;
    ctx.fillStyle = '#ead8b4';
    S.spacedText(ctx, '角 色 状 态 · STATUS', pr.x + pr.w / 2, pr.y + 38, 5);

    if (game.seed !== undefined && game.seed !== null) {
      ctx.textAlign = 'left';
      ctx.font = '13px ' + S.UI_FONT;
      ctx.fillStyle = 'rgba(196,178,144,0.72)';
      ctx.fillText('种子 #' + (game.seed >>> 0), pr.x + 26, pr.y + 35);
      ctx.textAlign = 'center';
    }

    var closeB = this.STATUS_CLOSE_BTN;
    var mx = S.Input.mouse.x, my = S.Input.mouse.y;
    var clHover = mx >= closeB.x && mx <= closeB.x + closeB.w && my >= closeB.y && my <= closeB.y + closeB.h;
    S.drawFiligreeFrame(ctx, closeB.x, closeB.y, closeB.w, closeB.h, {
      bg: clHover ? 'rgba(64,24,20,0.9)' : 'rgba(16,14,18,0.8)',
      border: clHover ? 'rgba(244,158,128,0.82)' : 'rgba(196,174,132,0.42)',
      corner: clHover ? '#ffd4c0' : '#c9b48a',
      diamond: 2,
      r: 4
    });
    ctx.font = '600 18px ' + S.UI_FONT;
    ctx.fillStyle = clHover ? '#ffe6d8' : '#d6c6a6';
    ctx.fillText('×', closeB.x + closeB.w / 2, closeB.y + 22);

    ctx.strokeStyle = 'rgba(206,184,136,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pr.x + 24, pr.y + 54);
    ctx.lineTo(pr.x + pr.w - 24, pr.y + 54);
    ctx.stroke();

    /* 左栏：出身立绘 + 巡礼信息 + 5 大核心属性点数 + 已持有道具 */
    var lx = pr.x + 28, ly = pr.y + 68;
    if (S.Renderer && S.Renderer.drawClassPortrait) {
      S.Renderer.drawClassPortrait(ctx, classId, lx, ly, 114, 120, true, game.time);
    }

    ctx.textAlign = 'left';
    ctx.font = '600 22px ' + S.SERIF;
    ctx.fillStyle = '#f0dec0';
    ctx.fillText(className, lx + 130, ly + 22);
    ctx.font = '600 11px ' + S.SERIF;
    ctx.fillStyle = 'rgba(204,184,144,0.78)';
    ctx.fillText(classEn + (classTag ? ' · ' + classTag : ''), lx + 130, ly + 42);

    ctx.font = '14px ' + S.UI_FONT;
    ctx.fillStyle = '#e6c888';
    var curLevel = (game.run && game.run.level) ? game.run.level : 1;
    ctx.fillText('等级：Lv.' + curLevel, lx + 130, ly + 60);
    ctx.fillStyle = '#d4c6a8';
    ctx.fillText('所在：' + S.Biomes.floorTag(game.biomeId, game.floor), lx + 130, ly + 80);
    ctx.fillText('余魂：' + game.souls + '   击杀：' + game.kills, lx + 130, ly + 100);
    ctx.fillText('用时：' + game.formatTime(game.time), lx + 130, ly + 120);

    ctx.font = '600 15px ' + S.SERIF;
    ctx.fillStyle = '#dfca9f';
    ctx.fillText('核心属性点数（ATTRIBUTES）', lx, ly + 146);

    for (var i = 0; i < attrOrder.length; i++) {
      var ak = attrOrder[i];
      var meta = this._attrMeta(ak);
      var val = attrs[ak] || 10;
      var ay = ly + 174 + i * 38;

      ctx.textAlign = 'left';
      ctx.font = '600 14px ' + S.UI_FONT;
      ctx.fillStyle = '#e8dac0';
      ctx.fillText(meta.zh + ' ' + meta.short, lx, ay);

      ctx.textAlign = 'right';
      ctx.font = '600 16px ' + S.SERIF;
      ctx.fillStyle = '#ffebc2';
      ctx.fillText(String(val), lx + 356, ay);

      var bbx = lx + 106, bbw = 212, bbh = 7, bby = ay - 8;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      S.roundRect(ctx, bbx, bby, bbw, bbh, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(214,178,112,0.82)';
      S.roundRect(ctx, bbx, bby, bbw * S.clamp(val / 25, 0.08, 1), bbh, 3);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.font = '11px ' + S.UI_FONT;
      ctx.fillStyle = 'rgba(176,164,142,0.72)';
      ctx.fillText(meta.desc, lx, ay + 14);
    }

    /* 已持有道具（ITEMS） */
    var itemsY = ly + 372;
    ctx.strokeStyle = 'rgba(206,184,136,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lx, itemsY - 14);
    ctx.lineTo(lx + 362, itemsY - 14);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = '600 15px ' + S.SERIF;
    ctx.fillStyle = '#dfca9f';
    ctx.fillText('已持有道具（ITEMS）', lx, itemsY + 4);

    var heldLines = [];
    var run = game.run || null;
    if (run) {
      if (Array.isArray(run.passives)) {
        for (var pi = 0; pi < run.passives.length; pi++) {
          var ps = run.passives[pi];
          var pDef = S.Content ? S.Content.get(ps.id) : null;
          var pName = (pDef && pDef.name && pDef.name.zh) ? pDef.name.zh : ps.id;
          heldLines.push({
            label: '[被动] ' + pName + (ps.count > 1 ? ' ×' + ps.count : ''),
            color: '#9ad6ff'
          });
        }
      }
      if (run.active && run.active.id) {
        var aDef = S.Content ? S.Content.get(run.active.id) : null;
        var aName = (aDef && aDef.name && aDef.name.zh) ? aDef.name.zh : run.active.id;
        var aMax = (aDef && aDef.charge !== undefined) ? aDef.charge : 0;
        heldLines.push({
          label: '[主动] ' + aName + ' (' + (run.active.charge || 0) + '/' + aMax + ')',
          color: '#ffd68e'
        });
      }
      if (Array.isArray(run.weapons)) {
        for (var wi = 0; wi < run.weapons.length; wi++) {
          var wid = run.weapons[wi];
          var wDef = S.Content ? S.Content.get(wid) : null;
          var wName = (wDef && wDef.name && wDef.name.zh) ? wDef.name.zh : wid;
          heldLines.push({
            label: '[武器] ' + wName + (run.equippedWeapon === wid ? '（已装备）' : ''),
            color: '#e8d4b0'
          });
        }
      }
      if (run.consumables) {
        for (var cid in run.consumables) {
          if (!Object.prototype.hasOwnProperty.call(run.consumables, cid) || !(run.consumables[cid] > 0)) continue;
          var cDef = S.Content ? S.Content.get(cid) : null;
          var cName = (cDef && cDef.name && cDef.name.zh) ? cDef.name.zh : cid;
          heldLines.push({
            label: '[消耗] ' + cName + ' ×' + run.consumables[cid],
            color: '#b6dfaa'
          });
        }
      }
    }

    ctx.font = '13px ' + S.UI_FONT;
    if (!heldLines.length) {
      ctx.fillStyle = 'rgba(176,164,142,0.64)';
      ctx.fillText('无', lx, itemsY + 26);
    } else {
      var maxShow = Math.min(4, heldLines.length);
      for (var hi = 0; hi < maxShow; hi++) {
        ctx.fillStyle = heldLines[hi].color;
        var textLine = (hi === maxShow - 1 && heldLines.length > maxShow)
          ? heldLines[hi].label + ' 等共 ' + heldLines.length + ' 项'
          : heldLines[hi].label;
        ctx.fillText(textLine, lx, itemsY + 25 + hi * 19);
      }
    }

    /* 中缝分隔线 */
    var divX = pr.x + 412;
    ctx.strokeStyle = 'rgba(206,184,136,0.22)';
    ctx.beginPath();
    ctx.moveTo(divX, pr.y + 68);
    ctx.lineTo(divX, pr.y + pr.h - 42);
    ctx.stroke();

    /* 右栏：全部实时衍生属性（含武器动作缩放与 S.Mods.explain 道具加成来源摘要） */
    var rx = divX + 24, rw = pr.x + pr.w - 28 - rx;
    ctx.textAlign = 'left';
    ctx.font = '600 15px ' + S.SERIF;
    ctx.fillStyle = '#dfca9f';
    ctx.fillText('实时衍生面板（DERIVED STATS）', rx, ly + 16);

    var moveset = (p.getMoveset && p.getMoveset()) ? p.getMoveset() : S.ATTACKS;
    var lightBase = (moveset && moveset.light) ? moveset.light : { dmg: 24, range: 100, arc: 2.0 };
    var heavyBase = (moveset && moveset.heavy) ? moveset.heavy : { dmg: 50, range: 126, arc: 1.55 };
    var lightDmg = Math.round(lightBase.dmg * stats.attackPower);
    var heavyDmg = Math.round(heavyBase.dmg * stats.attackPower);
    var lightDist = Math.round(stats.attackDistance * (lightBase.range / 100));
    var heavyDist = Math.round(stats.heavyAttackDistance * (heavyBase.range / 126));
    var lightArc = +(stats.attackRange * (lightBase.arc / 2.0)).toFixed(2);
    var heavyArc = +(stats.heavyAttackRange * (heavyBase.arc / 1.55)).toFixed(2);
    var lightArea = Math.round(0.5 * lightDist * lightDist * lightArc);
    var heavyArea = Math.round(0.5 * heavyDist * heavyDist * heavyArc);
    var guardSpd = stats.guardSpeed !== undefined ? stats.guardSpeed : Math.round(stats.moveSpeed * 0.383);

    var rows = [
      ['生命值 (HP)', Math.ceil(p.hp) + ' / ' + p.hpMax, null, 'maxHp'],
      ['精力 / 回复', Math.round(p.st) + ' / ' + p.stMax + '（' + stats.staminaRegen.toFixed(1) + ' /s）', null, 'maxStamina'],
      ['移动速度', stats.moveSpeed + ' px/s（举盾 ' + guardSpd + '）', null, 'moveSpeed'],
      ['攻击速度', stats.attackSpeed.toFixed(3) + 'x', null, 'attackSpeed'],
      ['攻击倍率 / 伤害', stats.attackPower.toFixed(3) + 'x（轻 ' + lightDmg + ' / 重 ' + heavyDmg + '）', null, 'attackPower'],
      ['攻击距离', '轻 ' + lightDist + ' px / 重 ' + heavyDist + ' px', null, 'attackDistance'],
      ['扇区张角与面积', '轻 ' + lightArc.toFixed(2) + ' rad（' + lightArea + ' px²）', null, 'attackRange'],
      ['重击扇区', heavyArc.toFixed(2) + ' rad（' + heavyArea + ' px²）', null, 'heavyAttackRange'],
      ['伤害减免', (stats.damageReduction * 100).toFixed(1) + '%', null, 'damageReduction'],
      ['强韧度 (Poise)', stats.poise + '（硬直 ' + (p.hurtDur ? p.hurtDur.toFixed(2) : '0.36') + 's）', null, 'poise'],
      ['处决倍率', (stats.riposteMul || 1).toFixed(3) + 'x', null, 'riposteMul'],
      ['感应积蓄 / 触发率', stats.statusBuildup.toFixed(1) + ' / ' + (stats.statusProcChance * 100).toFixed(1) + '% [未激活]', '#cba0ee', 'statusBuildup']
    ];

    for (var ri = 0; ri < rows.length; ri++) {
      var row = rows[ri];
      var ry2 = ly + 46 + ri * 34;
      if (ri % 2 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.03)';
        ctx.fillRect(rx - 6, ry2 - 17, rw + 12, 27);
      }
      ctx.textAlign = 'left';
      ctx.font = '14px ' + S.UI_FONT;
      ctx.fillStyle = 'rgba(202,190,166,0.82)';
      ctx.fillText(row[0], rx, ry2);

      ctx.textAlign = 'right';
      ctx.font = '600 14px ' + S.SERIF;
      ctx.fillStyle = row[2] || '#f0e2c4';
      ctx.fillText(row[1], rx + rw, ry2);

      if (row[3] && S.Mods && S.Mods.explain) {
        var exp = S.Mods.explain(row[3], run || undefined);
        if (exp && (exp.entries.length > 0 || exp.delta !== 0)) {
          var valW = ctx.measureText(row[1]).width;
          var sign = exp.delta > 0 ? '+' : '';
          var deltaTxt = row[3] === 'damageReduction'
            ? (sign + (exp.delta * 100).toFixed(1) + '%')
            : (sign + (Math.abs(exp.delta) < 1 ? Number(exp.delta.toFixed(3)) : Math.round(exp.delta)));
          var srcs = [];
          for (var ei = 0; ei < exp.entries.length; ei++) {
            var sn = exp.entries[ei].source;
            if (sn && srcs.indexOf(sn) < 0) srcs.push(sn);
          }
          var modNote = '[' + deltaTxt + (srcs.length ? ' ' + srcs.join('·') : '') + ']';
          ctx.font = '11px ' + S.UI_FONT;
          ctx.fillStyle = exp.delta >= 0 ? 'rgba(136,212,255,0.88)' : 'rgba(244,142,118,0.88)';
          ctx.fillText(modNote, rx + rw - valW - 8, ry2);
        }
      }
    }

    /* 底部关闭提示 */
    ctx.textAlign = 'center';
    ctx.font = '13px ' + S.UI_FONT;
    ctx.fillStyle = 'rgba(176,164,142,0.68)';
    ctx.fillText('按 C / Tab / Esc 或点击面板外区域关闭', pr.x + pr.w / 2, pr.y + pr.h - 18);

    ctx.restore();
    ctx.textAlign = 'left';
  },

  /* ---------------- 左下角魂系快捷消耗品栏 ---------------- */
  _drawConsumableIcon: function (ctx, id, ix, iy, iw, ih) {
    var cx = ix + iw / 2;
    var cy = iy + ih / 2;
    ctx.save();
    if (id === 'blood_vial') {
      /* 采血瓶占位图标：暗红药瓶与柔光 */
      var g = ctx.createRadialGradient(cx, cy + 3, 2, cx, cy + 3, 18);
      g.addColorStop(0, 'rgba(224,62,56,0.45)');
      g.addColorStop(1, 'rgba(120,16,16,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy + 3, 18, 0, S.TAU); ctx.fill();

      /* 瓶身 */
      ctx.fillStyle = '#381214';
      ctx.strokeStyle = 'rgba(232,190,148,0.82)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy - 11);
      ctx.lineTo(cx + 4, cy - 11);
      ctx.lineTo(cx + 4, cy - 6);
      ctx.quadraticCurveTo(cx + 12, cy - 1, cx + 10, cy + 12);
      ctx.quadraticCurveTo(cx, cy + 16, cx - 10, cy + 12);
      ctx.quadraticCurveTo(cx - 12, cy - 1, cx - 4, cy - 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      /* 圣血液面 */
      ctx.fillStyle = '#b92a24';
      ctx.beginPath();
      ctx.moveTo(cx - 8.5, cy + 2);
      ctx.lineTo(cx + 8.5, cy + 2);
      ctx.quadraticCurveTo(cx + 9, cy + 11, cx, cy + 13.5);
      ctx.quadraticCurveTo(cx - 9, cy + 11, cx - 8.5, cy + 2);
      ctx.closePath();
      ctx.fill();

      /* 瓶塞与高光 */
      ctx.fillStyle = '#a87d4b';
      ctx.fillRect(cx - 3.5, cy - 15, 7, 4);
      ctx.fillStyle = 'rgba(255,220,210,0.45)';
      ctx.fillRect(cx - 6, cy - 2, 2.2, 8);
    } else if (id === 'debug_stamina_tonic') {
      /* 调试精力露占位图标：翠绿棱镜药瓶 */
      var tg = ctx.createRadialGradient(cx, cy + 2, 2, cx, cy + 2, 18);
      tg.addColorStop(0, 'rgba(116,228,144,0.44)');
      tg.addColorStop(1, 'rgba(40,120,64,0)');
      ctx.fillStyle = tg;
      ctx.beginPath(); ctx.arc(cx, cy + 2, 18, 0, S.TAU); ctx.fill();

      ctx.fillStyle = '#143320';
      ctx.strokeStyle = 'rgba(176,236,184,0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - 3.5, cy - 12);
      ctx.lineTo(cx + 3.5, cy - 12);
      ctx.lineTo(cx + 10, cy + 2);
      ctx.lineTo(cx + 7, cy + 13);
      ctx.lineTo(cx - 7, cy + 13);
      ctx.lineTo(cx - 10, cy + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#4eb968';
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy + 3);
      ctx.lineTo(cx + 8, cy + 3);
      ctx.lineTo(cx + 5.5, cy + 11.5);
      ctx.lineTo(cx - 5.5, cy + 11.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#c4ae78';
      ctx.fillRect(cx - 3, cy - 15.5, 6, 3.5);
    } else {
      /* 通用消耗品药瓶占位 */
      ctx.fillStyle = '#2a2216';
      ctx.strokeStyle = 'rgba(226,194,132,0.78)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy + 3, 10, 0, S.TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c69348';
      ctx.beginPath();
      ctx.arc(cx, cy + 4, 6.5, 0, S.TAU);
      ctx.fill();
      ctx.fillRect(cx - 3, cy - 12, 6, 6);
    }
    ctx.restore();
  },

  drawConsumableBar: function (ctx, game) {
    var rect = this.CONSUMABLE_BAR_RECT;
    var run = game && game.run ? game.run : null;
    var p = game && game.player ? game.player : null;
    var slots = (run && typeof run.getConsumableSlots === 'function') ? run.getConsumableSlots() : [];
    var sel = (run && typeof run.getSelectedConsumable === 'function') ? run.getSelectedConsumable() : null;
    var maxSlots = (S.ConsumableConfig && S.ConsumableConfig.maxSlots) ? S.ConsumableConfig.maxSlots : 4;
    var usingThis = !!(p && p.state === 'use_item' && p.useItem && sel && p.useItem.id === sel.id);

    ctx.save();
    S.drawFiligreeFrame(ctx, rect.x, rect.y, rect.w, rect.h, {
      bg: 'rgba(6,7,11,0.78)',
      border: usingThis ? 'rgba(255,214,124,0.88)' : (sel ? 'rgba(212,186,138,0.48)' : 'rgba(164,152,126,0.32)'),
      inner: 'rgba(255,235,195,0.08)',
      corner: usingThis ? '#ffebb8' : 'rgba(218,192,138,0.68)',
      diamond: 2.6,
      r: 5
    });

    /* 44x44 主图标框 */
    var ix = rect.x + 10, iy = rect.y + 10, isz = 44;
    S.drawFiligreeFrame(ctx, ix, iy, isz, isz, {
      bg: 'rgba(12,13,18,0.92)',
      border: usingThis ? 'rgba(255,216,128,0.90)' : (sel ? 'rgba(216,188,132,0.58)' : 'rgba(140,132,114,0.32)'),
      corner: sel ? '#e6c888' : 'rgba(150,140,120,0.4)',
      diamond: 1.8,
      r: 4
    });

    if (sel && sel.count > 0) {
      this._drawConsumableIcon(ctx, sel.id, ix, iy, isz, isz);

      /* use_item 读条进度遮罩 */
      if (usingThis && p.useItem) {
        var dur = Math.max(0.01, p.useItem.dur || 0.35);
        var prog = S.clamp(p.t / dur, 0, 1);
        ctx.fillStyle = 'rgba(255,220,136,0.28)';
        var fillH = isz * prog;
        ctx.fillRect(ix + 1, iy + isz - fillH, isz - 2, fillH);
        ctx.strokeStyle = 'rgba(255,234,174,0.92)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(ix + 1, iy + 1, isz - 2, isz - 2);
      }

      /* 数量角标 ×N */
      ctx.textAlign = 'right';
      ctx.font = '600 12px ' + S.SERIF;
      ctx.fillStyle = 'rgba(0,0,0,0.85)';
      ctx.fillText('×' + sel.count, ix + isz - 3, iy + isz - 3);
      ctx.fillStyle = '#f8e6be';
      ctx.fillText('×' + sel.count, ix + isz - 4, iy + isz - 4);
    } else {
      ctx.textAlign = 'center';
      ctx.font = '13px ' + S.UI_FONT;
      ctx.fillStyle = 'rgba(164,154,134,0.48)';
      ctx.fillText('空', ix + isz / 2, iy + isz / 2 + 5);
    }

    /* 名称与按键提示 */
    var tx = ix + isz + 8;
    ctx.textAlign = 'left';
    var nameStr = (sel && sel.def && sel.def.name && sel.def.name.zh) ? sel.def.name.zh : '无消耗品';
    ctx.font = '600 13px ' + S.UI_FONT;
    ctx.fillStyle = sel ? '#eee0c2' : 'rgba(176,166,144,0.58)';
    if (nameStr.length > 6) nameStr = nameStr.slice(0, 6);
    ctx.fillText(nameStr, tx, iy + 15);

    ctx.font = '11px ' + S.UI_FONT;
    ctx.fillStyle = sel ? 'rgba(218,196,152,0.88)' : 'rgba(164,154,134,0.48)';
    ctx.fillText('[R] 使用', tx, iy + 31);
    ctx.fillStyle = slots.length > 1 ? 'rgba(196,184,158,0.86)' : 'rgba(164,154,134,0.48)';
    ctx.fillText('[F] 滚轮切', tx, iy + 45);

    /* 底部 4 格槽位指示 */
    var dotW = 28, dotH = 10, gap = 6;
    var startX = rect.x + 12;
    var dotY = rect.y + rect.h - 19;
    for (var si = 0; si < maxSlots; si++) {
      var sx = startX + si * (dotW + gap);
      var slot = slots[si] || null;
      var isSel = !!(sel && sel.index === si);
      ctx.fillStyle = isSel ? 'rgba(68,52,28,0.92)' : (slot ? 'rgba(26,28,34,0.9)' : 'rgba(12,13,16,0.75)');
      S.roundRect(ctx, sx, dotY, dotW, dotH, 2);
      ctx.fill();
      ctx.strokeStyle = isSel ? '#f4d28c' : (slot ? 'rgba(186,168,132,0.52)' : 'rgba(130,122,108,0.28)');
      ctx.lineWidth = isSel ? 1.4 : 1;
      ctx.stroke();
      if (slot) {
        ctx.fillStyle = slot.id === 'blood_vial' ? '#d4483e' : (slot.id === 'debug_stamina_tonic' ? '#62cb7a' : '#d8b468');
        ctx.fillRect(sx + 4, dotY + 3, dotW - 8, dotH - 6);
      }
    }

    ctx.restore();
    ctx.textAlign = 'left';
  },

  /* ---------------- 商店赐福升级界面（先预分配、实时预览、再确认） ---------------- */
  _formatPreviewStat: function (stat, val) {
    if (typeof val !== 'number' || !isFinite(val)) return String(val);
    if (stat === 'damageReduction' || stat === 'statusProcChance') return (val * 100).toFixed(1) + '%';
    if (stat === 'attackSpeed' || stat === 'attackPower' || stat === 'reachMul' || stat === 'arcMul' ||
        stat === 'riposteMul' || stat === 'attackRange' || stat === 'heavyAttackRange') {
      return val.toFixed(3).replace(/0+$/, '').replace(/\.$/, '') + (stat.indexOf('Range') >= 0 ? '' : 'x');
    }
    if (stat === 'staminaRegen' || stat === 'statusBuildup') return val.toFixed(1);
    return String(Math.round(val));
  },

  _formatPreviewDiff: function (stat, diff) {
    if (Math.abs(diff) < 1e-6) return '';
    var sign = diff > 0 ? '+' : '';
    if (stat === 'damageReduction' || stat === 'statusProcChance') return sign + (diff * 100).toFixed(1) + '%';
    if (stat === 'attackSpeed' || stat === 'attackPower' || stat === 'reachMul' || stat === 'arcMul' ||
        stat === 'riposteMul' || stat === 'attackRange' || stat === 'heavyAttackRange') {
      return sign + Number(diff.toFixed(3));
    }
    if (stat === 'staminaRegen' || stat === 'statusBuildup') return sign + Number(diff.toFixed(1));
    return sign + Math.round(diff);
  },

  drawBlessingPanel: function (ctx, game) {
    var run = game && game.run ? game.run : null;
    var p = game && game.player ? game.player : null;
    if (!run || !p || !S.Blessing) return;

    var pr = this.BLESSING_PANEL_RECT;
    var bState = game.blessingState || { cursor: 0, pendingAdds: {} };
    var pending = bState.pendingAdds || {};
    var cursor = bState.cursor || 0;
    var order = (S.ATTRIBUTES && S.ATTRIBUTES.ORDER) || ['vigor', 'endurance', 'strength', 'dexterity', 'arcane'];
    var cap = (S.Blessing.CONFIG && S.Blessing.CONFIG.attrCap) || 99;

    var curPreview = S.Blessing.previewStats(run, null);
    var nextPreview = S.Blessing.previewStats(run, pending);
    var curLv = curPreview.currentLevel;
    var nextLv = nextPreview.nextLevel;
    var addedLv = nextPreview.addedLevels;
    var totalCost = nextPreview.totalCost;
    var unitCost = S.Blessing.cost(nextLv);
    var mx = S.Input.mouse.x, my = S.Input.mouse.y;

    ctx.save();
    ctx.fillStyle = 'rgba(3,4,8,0.76)';
    ctx.fillRect(0, 0, S.W, S.H);

    S.drawFiligreeFrame(ctx, pr.x, pr.y, pr.w, pr.h, {
      bg: 'rgba(9,10,15,0.96)',
      border: 'rgba(226,194,126,0.68)',
      inner: 'rgba(255,236,196,0.12)',
      corner: '#f2d492',
      diamond: 4.5,
      r: 8
    });

    /* 标题与关闭按钮 */
    ctx.textAlign = 'center';
    ctx.font = '600 24px ' + S.SERIF;
    ctx.fillStyle = '#efe0bc';
    S.spacedText(ctx, '赐 福 升 级 · BLESSING', pr.x + pr.w / 2, pr.y + 36, 5);

    var closeB = this.BLESSING_CLOSE_BTN;
    var clHover = mx >= closeB.x && mx <= closeB.x + closeB.w && my >= closeB.y && my <= closeB.y + closeB.h;
    S.drawFiligreeFrame(ctx, closeB.x, closeB.y, closeB.w, closeB.h, {
      bg: clHover ? 'rgba(64,24,20,0.9)' : 'rgba(16,14,18,0.8)',
      border: clHover ? 'rgba(244,158,128,0.82)' : 'rgba(196,174,132,0.42)',
      corner: clHover ? '#ffd4c0' : '#c9b48a',
      diamond: 2,
      r: 4
    });
    ctx.font = '600 18px ' + S.UI_FONT;
    ctx.fillStyle = clHover ? '#ffe6d8' : '#d6c6a6';
    ctx.fillText('×', closeB.x + closeB.w / 2, closeB.y + 22);

    ctx.strokeStyle = 'rgba(206,184,136,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pr.x + 24, pr.y + 52);
    ctx.lineTo(pr.x + pr.w - 24, pr.y + 52);
    ctx.stroke();

    /* 左栏：等级与余魂概览 + 5 项属性预分配 */
    var lx = pr.x + 28;
    ctx.textAlign = 'left';
    ctx.font = '600 16px ' + S.SERIF;
    ctx.fillStyle = '#e8d8b6';
    if (addedLv > 0) {
      ctx.fillText('等级：Lv.' + curLv + '  →  ', lx, pr.y + 78);
      var lvW = ctx.measureText('等级：Lv.' + curLv + '  →  ').width;
      ctx.fillStyle = '#9ce2ff';
      ctx.fillText('Lv.' + nextLv, lx + lvW, pr.y + 78);
    } else {
      ctx.fillText('当前等级：Lv.' + curLv, lx, pr.y + 78);
    }

    ctx.textAlign = 'right';
    ctx.font = '600 15px ' + S.SERIF;
    ctx.fillStyle = '#f2d896';
    ctx.fillText('持有余魂：' + run.souls, pr.x + 406, pr.y + 78);

    ctx.textAlign = 'left';
    ctx.font = '14px ' + S.UI_FONT;
    ctx.fillStyle = addedLv > 0 ? '#ffe49c' : 'rgba(196,184,158,0.82)';
    ctx.fillText('本次总花费：' + totalCost + ' 魂', lx, pr.y + 104);

    ctx.textAlign = 'right';
    ctx.fillStyle = run.souls >= totalCost + unitCost ? 'rgba(214,202,176,0.88)' : 'rgba(224,126,108,0.86)';
    ctx.fillText('下一级所需：' + unitCost + ' 魂', pr.x + 406, pr.y + 104);

    ctx.textAlign = 'left';
    ctx.font = '600 15px ' + S.SERIF;
    ctx.fillStyle = '#dfca9f';
    ctx.fillText('核心属性分配（ATTRIBUTES）', lx, pr.y + 138);

    ctx.strokeStyle = 'rgba(206,184,136,0.18)';
    ctx.beginPath();
    ctx.moveTo(lx, pr.y + 150);
    ctx.lineTo(pr.x + 406, pr.y + 150);
    ctx.stroke();

    var attrBtns = this.BLESSING_ATTR_BTNS;
    for (var i = 0; i < attrBtns.length; i++) {
      var ab = attrBtns[i];
      var ak = ab.key || order[i];
      var meta = this._attrMeta(ak);
      var baseVal = (run.baseAttrs && run.baseAttrs[ak]) || 10;
      var addVal = Math.max(0, Math.floor(pending[ak] || 0));
      var previewVal = baseVal + addVal;
      var isSel = (cursor === i);
      var rRect = ab.row;
      var rHover = mx >= rRect.x && mx <= rRect.x + rRect.w && my >= rRect.y && my <= rRect.y + rRect.h;

      ctx.fillStyle = isSel ? 'rgba(54,44,24,0.72)' : (rHover ? 'rgba(34,30,22,0.55)' : 'rgba(255,255,255,0.03)');
      S.roundRect(ctx, rRect.x, rRect.y, rRect.w, rRect.h, 5);
      ctx.fill();
      ctx.strokeStyle = isSel ? 'rgba(236,198,124,0.78)' : 'rgba(182,164,132,0.20)';
      ctx.lineWidth = isSel ? 1.4 : 1;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.font = '600 15px ' + S.UI_FONT;
      ctx.fillStyle = isSel ? '#fff0c8' : '#e6d8bc';
      ctx.fillText(meta.zh + ' ' + meta.short, rRect.x + 12, rRect.y + 22);

      ctx.font = '11px ' + S.UI_FONT;
      ctx.fillStyle = 'rgba(176,164,142,0.75)';
      ctx.fillText(meta.desc, rRect.x + 12, rRect.y + 41);

      /* 当前值 → 预览值 */
      ctx.textAlign = 'right';
      ctx.font = '600 16px ' + S.SERIF;
      if (addVal > 0) {
        ctx.fillStyle = '#d4c6a8';
        var curStr = String(baseVal);
        var arrowStr = ' → ';
        var nextStr = String(previewVal);
        var nextW = ctx.measureText(nextStr).width;
        var arrW = ctx.measureText(arrowStr).width;
        ctx.fillStyle = '#9be2ff';
        ctx.fillText(nextStr, rRect.x + 290, rRect.y + 26);
        ctx.fillStyle = 'rgba(196,184,158,0.82)';
        ctx.fillText(arrowStr, rRect.x + 290 - nextW, rRect.y + 26);
        ctx.fillStyle = '#d4c6a8';
        ctx.fillText(curStr, rRect.x + 290 - nextW - arrW, rRect.y + 26);
      } else {
        ctx.fillStyle = baseVal >= cap ? '#e09d58' : '#f0e2c4';
        ctx.fillText(String(baseVal), rRect.x + 290, rRect.y + 26);
      }

      /* '-' 按钮 */
      var mBtn = ab.minus;
      var canMinus = addVal > 0;
      var mHover = canMinus && mx >= mBtn.x && mx <= mBtn.x + mBtn.w && my >= mBtn.y && my <= mBtn.y + mBtn.h;
      ctx.fillStyle = canMinus ? (mHover ? 'rgba(84,54,32,0.92)' : 'rgba(38,28,20,0.88)') : 'rgba(20,20,24,0.55)';
      S.roundRect(ctx, mBtn.x, mBtn.y, mBtn.w, mBtn.h, 4);
      ctx.fill();
      ctx.strokeStyle = canMinus ? (mHover ? '#ffe2a6' : 'rgba(216,184,126,0.62)') : 'rgba(120,114,104,0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = '600 18px ' + S.UI_FONT;
      ctx.fillStyle = canMinus ? '#ffefc8' : 'rgba(128,122,112,0.45)';
      ctx.fillText('-', mBtn.x + mBtn.w / 2, mBtn.y + 20);

      /* '+' 按钮 */
      var pBtn = ab.plus;
      var canPlus = (previewVal < cap) && !!(S.Blessing.canLevelUp(run, ak, addedLv).ok);
      var pHover = canPlus && mx >= pBtn.x && mx <= pBtn.x + pBtn.w && my >= pBtn.y && my <= pBtn.y + pBtn.h;
      ctx.fillStyle = canPlus ? (pHover ? 'rgba(72,58,28,0.95)' : 'rgba(34,30,20,0.9)') : 'rgba(20,20,24,0.55)';
      S.roundRect(ctx, pBtn.x, pBtn.y, pBtn.w, pBtn.h, 4);
      ctx.fill();
      ctx.strokeStyle = canPlus ? (pHover ? '#ffe8b4' : 'rgba(226,194,128,0.7)') : 'rgba(120,114,104,0.28)';
      ctx.stroke();
      ctx.fillStyle = canPlus ? '#ffefc8' : 'rgba(128,122,112,0.45)';
      ctx.fillText('+', pBtn.x + pBtn.w / 2, pBtn.y + 20);
    }

    /* 确认 / 取消按钮 */
    var cfBtn = this.BLESSING_CONFIRM_BTN;
    var cfHover = mx >= cfBtn.x && mx <= cfBtn.x + cfBtn.w && my >= cfBtn.y && my <= cfBtn.y + cfBtn.h;
    S.drawFiligreeFrame(ctx, cfBtn.x, cfBtn.y, cfBtn.w, cfBtn.h, {
      bg: addedLv > 0 ? (cfHover ? 'rgba(58,42,20,0.96)' : 'rgba(38,28,14,0.92)') : (cfHover ? 'rgba(30,28,24,0.9)' : 'rgba(18,18,22,0.84)'),
      border: addedLv > 0 ? (cfHover ? '#ffe8b4' : 'rgba(232,196,120,0.82)') : 'rgba(176,162,134,0.46)',
      corner: addedLv > 0 ? '#fff0c4' : '#c9b48a',
      diamond: 2.6,
      r: 5
    });
    ctx.textAlign = 'center';
    ctx.font = '600 15px ' + S.SERIF;
    ctx.fillStyle = addedLv > 0 ? '#fff0cc' : '#d6c8ac';
    ctx.fillText(addedLv > 0 ? ('确认赐福（-' + totalCost + '魂）') : '确认（无变更）', cfBtn.x + cfBtn.w / 2, cfBtn.y + 24);

    var ccBtn = this.BLESSING_CANCEL_BTN;
    var ccHover = mx >= ccBtn.x && mx <= ccBtn.x + ccBtn.w && my >= ccBtn.y && my <= ccBtn.y + ccBtn.h;
    S.drawFiligreeFrame(ctx, ccBtn.x, ccBtn.y, ccBtn.w, ccBtn.h, {
      bg: ccHover ? 'rgba(52,24,22,0.9)' : 'rgba(18,16,20,0.85)',
      border: ccHover ? 'rgba(236,154,132,0.78)' : 'rgba(176,158,132,0.42)',
      corner: ccHover ? '#ffd4c0' : '#c9b48a',
      diamond: 2.4,
      r: 5
    });
    ctx.fillStyle = ccHover ? '#ffe2d6' : '#d2c4a8';
    ctx.fillText('取消', ccBtn.x + ccBtn.w / 2, ccBtn.y + 24);

    /* 中缝线 */
    var divX = pr.x + 422;
    ctx.strokeStyle = 'rgba(206,184,136,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(divX, pr.y + 66);
    ctx.lineTo(divX, pr.y + pr.h - 42);
    ctx.stroke();

    /* 右栏：全部衍生数值「当前 → 预览」对比 */
    var rx = divX + 24;
    var rw = pr.x + pr.w - 28 - rx;
    ctx.textAlign = 'left';
    ctx.font = '600 15px ' + S.SERIF;
    ctx.fillStyle = '#dfca9f';
    ctx.fillText('衍生数值对比（当前 → 预览）', rx, pr.y + 78);

    var compareStats = [
      { key: 'maxHp', label: '生命上限' },
      { key: 'maxStamina', label: '精力上限' },
      { key: 'staminaRegen', label: '精力回复 (/s)' },
      { key: 'moveSpeed', label: '移动速度' },
      { key: 'guardSpeed', label: '举盾移速' },
      { key: 'attackSpeed', label: '攻击速度' },
      { key: 'attackPower', label: '攻击倍率' },
      { key: 'reachMul', label: '距离系数' },
      { key: 'arcMul', label: '扇角系数' },
      { key: 'attackDistance', label: '轻击距离 (px)' },
      { key: 'heavyAttackDistance', label: '重击距离 (px)' },
      { key: 'attackRange', label: '轻击张角 (rad)' },
      { key: 'heavyAttackRange', label: '重击张角 (rad)' },
      { key: 'sectorArea', label: '轻击扇区 (px²)' },
      { key: 'heavySectorArea', label: '重击扇区 (px²)' },
      { key: 'damageReduction', label: '伤害减免' },
      { key: 'poise', label: '强韧度' },
      { key: 'riposteMul', label: '处决倍率' },
      { key: 'statusBuildup', label: '感应积蓄' },
      { key: 'statusProcChance', label: '感应触发率' }
    ];

    var rowStartY = pr.y + 100;
    var rowStep = 22;
    for (var si = 0; si < compareStats.length; si++) {
      var stMeta = compareStats[si];
      var ry3 = rowStartY + si * rowStep;
      var cVal = curPreview.stats[stMeta.key];
      var nVal = nextPreview.stats[stMeta.key];
      var diff = (typeof nVal === 'number' && typeof cVal === 'number') ? (nVal - cVal) : 0;
      var changed = Math.abs(diff) > 1e-6;

      if (si % 2 === 0) {
        ctx.fillStyle = changed ? 'rgba(136,212,255,0.06)' : 'rgba(255,255,255,0.028)';
        ctx.fillRect(rx - 6, ry3 - 14, rw + 12, 19);
      } else if (changed) {
        ctx.fillStyle = 'rgba(136,212,255,0.045)';
        ctx.fillRect(rx - 6, ry3 - 14, rw + 12, 19);
      }

      ctx.textAlign = 'left';
      ctx.font = '13px ' + S.UI_FONT;
      ctx.fillStyle = changed ? '#e8f4ff' : 'rgba(202,190,166,0.82)';
      ctx.fillText(stMeta.label, rx, ry3);

      var curText = this._formatPreviewStat(stMeta.key, cVal);
      ctx.textAlign = 'right';
      if (changed) {
        var nextText = this._formatPreviewStat(stMeta.key, nVal);
        var diffText = '(' + this._formatPreviewDiff(stMeta.key, diff) + ')';
        ctx.font = '600 13px ' + S.SERIF;
        var diffW = ctx.measureText(diffText).width;
        ctx.fillStyle = diff > 0 ? '#9be2ff' : '#f49a86';
        ctx.fillText(diffText, rx + rw, ry3);

        var nextShow = curText + ' → ' + nextText;
        ctx.fillStyle = '#ffe8a8';
        ctx.fillText(nextShow, rx + rw - diffW - 8, ry3);
      } else {
        ctx.font = '600 13px ' + S.SERIF;
        ctx.fillStyle = '#d4c6a8';
        ctx.fillText(curText, rx + rw, ry3);
      }
    }

    ctx.textAlign = 'center';
    ctx.font = '13px ' + S.UI_FONT;
    ctx.fillStyle = 'rgba(176,164,142,0.68)';
    ctx.fillText('W/S 或 ↑/↓ 选择属性 · A/D 或 ←/→ 增减 · Enter 确认 · Esc 放弃并关闭', pr.x + pr.w / 2, pr.y + pr.h - 16);

    ctx.restore();
    ctx.textAlign = 'left';
  }
};
