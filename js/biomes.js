/* =====================================================================
 *  灰烬余火 · ASHES REMAIN
 *  biomes.js —— 九大魂系 / 艾尔登法环经典地图视觉体系与分支流程配置
 *
 *  主线分支与秘境路线：
 *    第 1 层：洛斯里克高墙
 *      ├─► 第 2 层分支：病村  /  希芙拉河
 *      ├─► 第 3 层分支：冷冽谷的伊鲁席尔  /  熔铁城
 *      ├─► 第 4 层汇合：亚诺尔隆德
 *      │     ├─► 可选秘境（左）：灰烬湖 ──► 初始火炉
 *      │     ├─► 主线终焉（中）：初始火炉
 *      │     └─► 可选秘境（右）：无主墓地 ──► 初始火炉
 *      └─► 第 5 层终焉：初始火炉（击败 Boss 后抉择：传火 / 灭火）
 * ===================================================================== */
var S = (window.S = window.S || {});

S.Biomes = {
  START_ID: 'lothric',
  FINALE_ID: 'kiln',

  ORDER: [
    'lothric',
    'blighttown',
    'siofra',
    'irithyll',
    'iron_keep',
    'anor_londo',
    'ash_lake',
    'untended_graves',
    'kiln'
  ],

  MAP: {
    /* ----------------------------------------------------------------
     *  第 1 层：洛斯里克高墙（黑暗之魂3）
     *  苍灰冷青哥特城堡 · 阴云石垛 · 铁盆余火 · 零星飘灰
     * ---------------------------------------------------------------- */
    lothric: {
      id: 'lothric',
      name: '洛斯里克高墙',
      en: 'HIGH WALL OF LOTHRIC',
      source: '黑暗之魂3',
      tier: 1,
      isSecret: false,
      isFinale: false,
      next: ['blighttown', 'siofra'],
      roomNames: {
        start: '高墙塔楼',
        normal: '城垛回廊',
        treasure: '骑士宝库',
        shop: '老妪暗室',
        boss: '洛斯里克王座厅'
      },
      palette: {
        voidBg: ['#070a12', '#0d121f', '#06080e'],
        voidAccent: '#253147',
        voidStyle: 'towers',
        floorStyle: 'ashlar',
        floorBase: [54, 58, 68],
        floorVar: [12, 12, 14],
        floorGrout: 'rgba(14,17,24,0.52)',
        floorHighlight: 'rgba(190,206,232,0.065)',
        floorAccent: 'rgba(66,86,74,0.18)',
        carpetColor: '#56242b',
        carpetTrim: '#b8965a',
        wallTop: ['#4a5263', '#39404f'],
        wallFace: ['#3c4352', '#2d3340', '#1d212b'],
        wallRim: 'rgba(196,214,242,0.22)',
        wallTrim: 'rgba(170,145,98,0.28)',
        wallStyle: 'gothic',
        doorBase: '#202531',
        doorTrim: '#7e8ba3',
        ambientDark: 0.36,
        ambientColor: [6, 8, 15],
        glowColor: [255, 160, 76],
        glowStrength: 0.16,
        torchStyle: 'brazier',
        flameCore: 'rgba(255,244,205,0.96)',
        flameMid: 'rgba(255,162,72,0.72)',
        flameOuter: 'rgba(255,84,22,0)',
        portalColor: ['#dbe4f2', '#7e93b8', 'rgba(130,158,204,0)'],
        bannerColor: '#d8ceb8',
        bannerGlow: 'rgba(180,196,226,0.34)',
        minimapColor: '#414c61',
        weather: {
          type: 'ash',
          count: 42,
          color: 'rgba(205,212,226,0.38)',
          color2: 'rgba(255,176,102,0.36)',
          vx: -18,
          vy: 14,
          size: [1.0, 2.3],
          add: false
        }
      }
    },

    /* ----------------------------------------------------------------
     *  第 2 层（左分支）：病村（黑暗之魂1）
     *  腐烂木栈道与苔藓石墩 · 暗绿瘴气深渊 · 磷火孢子
     * ---------------------------------------------------------------- */
    blighttown: {
      id: 'blighttown',
      name: '病村',
      en: 'BLIGHTTOWN',
      source: '黑暗之魂1',
      tier: 2,
      isSecret: false,
      isFinale: false,
      next: ['irithyll', 'iron_keep'],
      roomNames: {
        start: '朽木入口',
        normal: '栈道深坑',
        treasure: '沼底遗匣',
        shop: '隐居商棚',
        boss: '病村深窟'
      },
      palette: {
        voidBg: ['#050a06', '#0c180e', '#050906'],
        voidAccent: '#254a2c',
        voidStyle: 'swamp',
        floorStyle: 'timber',
        floorBase: [54, 52, 38],
        floorVar: [14, 13, 9],
        floorGrout: 'rgba(14,18,10,0.64)',
        floorHighlight: 'rgba(182,196,130,0.06)',
        floorAccent: 'rgba(72,158,84,0.22)',
        carpetColor: '#364a30',
        carpetTrim: '#8da865',
        wallTop: ['#524432', '#3c3124'],
        wallFace: ['#453a2a', '#31291e', '#1e1912'],
        wallRim: 'rgba(182,192,132,0.18)',
        wallTrim: 'rgba(116,178,92,0.30)',
        wallStyle: 'scaffold',
        doorBase: '#232419',
        doorTrim: '#758255',
        ambientDark: 0.42,
        ambientColor: [6, 12, 8],
        glowColor: [182, 224, 108],
        glowStrength: 0.16,
        torchStyle: 'swamp_post',
        flameCore: 'rgba(248,255,205,0.94)',
        flameMid: 'rgba(164,220,96,0.72)',
        flameOuter: 'rgba(64,148,54,0)',
        portalColor: ['#d2f29c', '#6ab05a', 'rgba(70,150,65,0)'],
        bannerColor: '#c8d6a0',
        bannerGlow: 'rgba(120,196,92,0.38)',
        minimapColor: '#48583c',
        weather: {
          type: 'spores',
          count: 48,
          color: 'rgba(154,224,114,0.44)',
          color2: 'rgba(218,198,118,0.34)',
          vx: 8,
          vy: -14,
          size: [1.1, 2.6],
          add: true
        }
      }
    },

    /* ----------------------------------------------------------------
     *  第 2 层（右分支）：希芙拉河（艾尔登法环）
     *  地底群星夜空 · 苍银大理石神殿 · 灵火青蓝星辉
     * ---------------------------------------------------------------- */
    siofra: {
      id: 'siofra',
      name: '希芙拉河',
      en: 'SIOFRA RIVER',
      source: '艾尔登法环',
      tier: 2,
      isSecret: false,
      isFinale: false,
      next: ['irithyll', 'iron_keep'],
      roomNames: {
        start: '井底圣坛',
        normal: '星河列柱廊',
        treasure: '祖灵遗藏',
        shop: '流浪商营',
        boss: '角骸圣殿'
      },
      palette: {
        voidBg: ['#040716', '#0a1230', '#05091b'],
        voidAccent: '#48c8d8',
        voidStyle: 'cosmos',
        floorStyle: 'marble_inlay',
        floorBase: [48, 56, 76],
        floorVar: [11, 13, 16],
        floorGrout: 'rgba(12,18,36,0.55)',
        floorHighlight: 'rgba(150,224,242,0.085)',
        floorAccent: 'rgba(76,204,220,0.22)',
        carpetColor: '#1d3952',
        carpetTrim: '#7cd8e6',
        wallTop: ['#526082', '#3c4866'],
        wallFace: ['#465374', '#313c58', '#1e253b'],
        wallRim: 'rgba(164,228,248,0.26)',
        wallTrim: 'rgba(92,212,232,0.34)',
        wallStyle: 'temple',
        doorBase: '#1b243b',
        doorTrim: '#7ec4d8',
        ambientDark: 0.37,
        ambientColor: [5, 9, 24],
        glowColor: [96, 224, 240],
        glowStrength: 0.18,
        torchStyle: 'ghostflame',
        flameCore: 'rgba(232,255,255,0.98)',
        flameMid: 'rgba(96,226,242,0.75)',
        flameOuter: 'rgba(38,128,196,0)',
        portalColor: ['#ccf8ff', '#58c8e2', 'rgba(60,150,210,0)'],
        bannerColor: '#cbeaf6',
        bannerGlow: 'rgba(96,216,242,0.44)',
        minimapColor: '#3a5474',
        weather: {
          type: 'stars',
          count: 52,
          color: 'rgba(160,240,255,0.56)',
          color2: 'rgba(210,192,255,0.40)',
          vx: 6,
          vy: -12,
          size: [0.9, 2.2],
          add: true
        }
      }
    },

    /* ----------------------------------------------------------------
     *  第 3 层（左分支）：冷冽谷的伊鲁席尔（黑暗之魂3）
     *  冷月幽蓝大理石 · 暗铁雕花尖顶 · 青白街灯 · 飘雪寒雾
     * ---------------------------------------------------------------- */
    irithyll: {
      id: 'irithyll',
      name: '冷冽谷的伊鲁席尔',
      en: 'IRITHYLL OF THE BOREAL VALLEY',
      source: '黑暗之魂3',
      tier: 3,
      isSecret: false,
      isFinale: false,
      next: ['anor_londo'],
      roomNames: {
        start: '结界石桥',
        normal: '月映冷巷',
        treasure: '教宗秘匣',
        shop: '幽谷书斋',
        boss: '冷冽谷大教堂'
      },
      palette: {
        voidBg: ['#040917', '#0e1d3a', '#061022'],
        voidAccent: '#78b8e8',
        voidStyle: 'spires',
        floorStyle: 'frost_cobble',
        floorBase: [56, 68, 88],
        floorVar: [12, 14, 18],
        floorGrout: 'rgba(14,22,38,0.54)',
        floorHighlight: 'rgba(206,232,255,0.11)',
        floorAccent: 'rgba(154,218,255,0.20)',
        carpetColor: '#253959',
        carpetTrim: '#b4d8f2',
        wallTop: ['#5d6f8e', '#465672'],
        wallFace: ['#4c5d7a', '#36445d', '#212b3d'],
        wallRim: 'rgba(214,236,255,0.30)',
        wallTrim: 'rgba(148,208,248,0.35)',
        wallStyle: 'filigree',
        doorBase: '#1e2a3f',
        doorTrim: '#9cc2e4',
        ambientDark: 0.34,
        ambientColor: [6, 13, 28],
        glowColor: [132, 212, 255],
        glowStrength: 0.17,
        torchStyle: 'streetlamp',
        flameCore: 'rgba(238,252,255,0.98)',
        flameMid: 'rgba(128,208,255,0.72)',
        flameOuter: 'rgba(64,132,220,0)',
        portalColor: ['#e0f4ff', '#7cbce8', 'rgba(84,150,224,0)'],
        bannerColor: '#d8ecfc',
        bannerGlow: 'rgba(130,206,255,0.44)',
        minimapColor: '#486082',
        weather: {
          type: 'snow',
          count: 58,
          color: 'rgba(226,242,255,0.62)',
          color2: 'rgba(162,214,255,0.40)',
          vx: -26,
          vy: 38,
          size: [1.1, 2.6],
          add: false
        }
      }
    },

    /* ----------------------------------------------------------------
     *  第 3 层（右分支）：熔铁城（黑暗之魂2）
     *  沉没熔岩中的黑铁和风城砦 · 朱漆椽饰 · 锻炉烈焰与火花
     * ---------------------------------------------------------------- */
    iron_keep: {
      id: 'iron_keep',
      name: '熔铁城',
      en: 'IRON KEEP',
      source: '黑暗之魂2',
      tier: 3,
      isSecret: false,
      isFinale: false,
      next: ['anor_londo'],
      roomNames: {
        start: '熔岩铁桥',
        normal: '黑铁回廊',
        treasure: '熔炉藏库',
        shop: '铁匠密室',
        boss: '铁王天守'
      },
      palette: {
        voidBg: ['#110504', '#260b06', '#140604'],
        voidAccent: '#ff6e24',
        voidStyle: 'lava',
        floorStyle: 'iron_plate',
        floorBase: [48, 42, 46],
        floorVar: [10, 9, 10],
        floorGrout: 'rgba(12,8,10,0.68)',
        floorHighlight: 'rgba(255,156,92,0.08)',
        floorAccent: 'rgba(255,104,36,0.28)',
        carpetColor: '#661d19',
        carpetTrim: '#d48b44',
        wallTop: ['#4d3d3f', '#382c2e'],
        wallFace: ['#3c2f32', '#2b2022', '#1b1315'],
        wallRim: 'rgba(255,164,98,0.24)',
        wallTrim: 'rgba(196,64,46,0.52)',
        wallStyle: 'pagoda',
        doorBase: '#241a1c',
        doorTrim: '#b8543c',
        ambientDark: 0.35,
        ambientColor: [18, 6, 4],
        glowColor: [255, 118, 40],
        glowStrength: 0.21,
        torchStyle: 'furnace',
        flameCore: 'rgba(255,244,194,0.98)',
        flameMid: 'rgba(255,118,36,0.80)',
        flameOuter: 'rgba(220,42,10,0)',
        portalColor: ['#ffe0a8', '#f06e2c', 'rgba(220,56,16,0)'],
        bannerColor: '#f2c294',
        bannerGlow: 'rgba(255,114,42,0.48)',
        minimapColor: '#663c38',
        weather: {
          type: 'embers',
          count: 54,
          color: 'rgba(255,154,64,0.72)',
          color2: 'rgba(255,220,126,0.58)',
          vx: 14,
          vy: -44,
          size: [1.0, 2.4],
          add: true
        }
      }
    },

    /* ----------------------------------------------------------------
     *  第 4 层（汇合）：亚诺尔隆德（黑暗之魂1）
     *  米兰大教堂琥珀橙黄昏 · 象牙大理石 · 猩红金纹地毯 · 鎏金烛台
     * ---------------------------------------------------------------- */
    anor_londo: {
      id: 'anor_londo',
      name: '亚诺尔隆德',
      en: 'ANOR LONDO',
      source: '黑暗之魂1',
      tier: 4,
      isSecret: false,
      isFinale: false,
      next: ['ash_lake', 'kiln', 'untended_graves'],
      roomNames: {
        start: '日落长廊',
        normal: '神殿圣廊',
        treasure: '太阳王女宝库',
        shop: '巨人锻房',
        boss: '神殿大圣堂'
      },
      palette: {
        voidBg: ['#1a0e07', '#381e0e', '#1e1008'],
        voidAccent: '#e28836',
        voidStyle: 'cathedral',
        floorStyle: 'sun_marble',
        floorBase: [88, 74, 56],
        floorVar: [14, 12, 10],
        floorGrout: 'rgba(38,26,16,0.44)',
        floorHighlight: 'rgba(255,226,168,0.13)',
        floorAccent: 'rgba(218,170,84,0.22)',
        carpetColor: '#751c22',
        carpetTrim: '#e4be66',
        wallTop: ['#8c7454', '#6d583e'],
        wallFace: ['#755e43', '#594631', '#3b2d1f'],
        wallRim: 'rgba(255,222,158,0.34)',
        wallTrim: 'rgba(232,188,96,0.46)',
        wallStyle: 'milan',
        doorBase: '#3d3022',
        doorTrim: '#d8b468',
        ambientDark: 0.24,
        ambientColor: [24, 12, 5],
        glowColor: [255, 192, 92],
        glowStrength: 0.20,
        torchStyle: 'candelabra',
        flameCore: 'rgba(255,250,224,0.98)',
        flameMid: 'rgba(255,190,82,0.76)',
        flameOuter: 'rgba(235,118,28,0)',
        portalColor: ['#fff0c4', '#e5a44c', 'rgba(218,132,42,0)'],
        bannerColor: '#f5dc9e',
        bannerGlow: 'rgba(255,180,74,0.48)',
        minimapColor: '#856b48',
        weather: {
          type: 'golddust',
          count: 46,
          color: 'rgba(255,224,148,0.46)',
          color2: 'rgba(255,176,92,0.36)',
          vx: 10,
          vy: -10,
          size: [1.0, 2.4],
          add: true
        }
      }
    },

    /* ----------------------------------------------------------------
     *  秘境（左）：灰烬湖（黑暗之魂1）
     *  亮白苍灰砂洲 · 深邃青绿古海 · 巨型古树剪影 · 苍白迷雾
     * ---------------------------------------------------------------- */
    ash_lake: {
      id: 'ash_lake',
      name: '灰烬湖',
      en: 'ASH LAKE',
      source: '黑暗之魂1',
      tier: 4,
      isSecret: true,
      isFinale: false,
      next: ['kiln'],
      roomNames: {
        start: '古树根洲',
        normal: '苍白灰洲',
        treasure: '古龙遗石',
        shop: '湖畔残碑',
        boss: '永恒古龙圣坛'
      },
      palette: {
        voidBg: ['#041a20', '#0b353e', '#051f26'],
        voidAccent: '#48a8a8',
        voidStyle: 'archtrees',
        floorStyle: 'ash_sand',
        floorBase: [112, 116, 118],
        floorVar: [14, 14, 14],
        floorGrout: 'rgba(42,56,60,0.26)',
        floorHighlight: 'rgba(244,252,252,0.18)',
        floorAccent: 'rgba(44,126,128,0.20)',
        carpetColor: '#254f54',
        carpetTrim: '#c8dede',
        wallTop: ['#68787c', '#4e5f64'],
        wallFace: ['#54666c', '#3c4e54', '#26343a'],
        wallRim: 'rgba(232,248,248,0.32)',
        wallTrim: 'rgba(126,204,198,0.34)',
        wallStyle: 'monolith',
        doorBase: '#33454a',
        doorTrim: '#a8c6c6',
        ambientDark: 0.22,
        ambientColor: [8, 22, 26],
        glowColor: [176, 238, 230],
        glowStrength: 0.16,
        torchStyle: 'obelisk',
        flameCore: 'rgba(244,255,254,0.96)',
        flameMid: 'rgba(154,228,220,0.68)',
        flameOuter: 'rgba(64,158,158,0)',
        portalColor: ['#eefcfc', '#76c8c4', 'rgba(54,148,148,0)'],
        bannerColor: '#e4f2f2',
        bannerGlow: 'rgba(128,214,210,0.44)',
        minimapColor: '#5c7e82',
        weather: {
          type: 'ashmist',
          count: 46,
          color: 'rgba(232,244,244,0.48)',
          color2: 'rgba(148,218,214,0.32)',
          vx: 16,
          vy: 8,
          size: [1.1, 2.8],
          add: false
        }
      }
    },

    /* ----------------------------------------------------------------
     *  秘境（右）：无主墓地（黑暗之魂3）
     *  无火漆黑镜像祭祀场 · 冷月幽晦 · 墓碑湿石 · 苍冷灵尘
     * ---------------------------------------------------------------- */
    untended_graves: {
      id: 'untended_graves',
      name: '无主墓地',
      en: 'UNTENDED GRAVES',
      source: '黑暗之魂3',
      tier: 4,
      isSecret: true,
      isFinale: false,
      next: ['kiln'],
      roomNames: {
        start: '无火棺椁',
        normal: '漆黑墓径',
        treasure: '无主遗龛',
        shop: '幽影祭坛',
        boss: '英雄古达墓场'
      },
      palette: {
        voidBg: ['#020306', '#05070e', '#010204'],
        voidAccent: '#485878',
        voidStyle: 'graves',
        floorStyle: 'wet_slate',
        floorBase: [38, 42, 50],
        floorVar: [10, 11, 13],
        floorGrout: 'rgba(6,8,14,0.68)',
        floorHighlight: 'rgba(168,186,220,0.08)',
        floorAccent: 'rgba(110,128,162,0.16)',
        carpetColor: '#222634',
        carpetTrim: '#8a96b2',
        wallTop: ['#3a404e', '#282d38'],
        wallFace: ['#2e3340', '#20242e', '#13161e'],
        wallRim: 'rgba(172,190,224,0.20)',
        wallTrim: 'rgba(130,148,184,0.26)',
        wallStyle: 'crypt',
        doorBase: '#161922',
        doorTrim: '#6c7790',
        ambientDark: 0.56,
        ambientColor: [2, 4, 10],
        glowColor: [152, 178, 224],
        glowStrength: 0.14,
        torchStyle: 'tomb_lantern',
        flameCore: 'rgba(226,236,255,0.90)',
        flameMid: 'rgba(138,164,212,0.58)',
        flameOuter: 'rgba(54,72,120,0)',
        portalColor: ['#d6dff2', '#6f7fa6', 'rgba(54,68,108,0)'],
        bannerColor: '#c4cede',
        bannerGlow: 'rgba(134,158,208,0.36)',
        minimapColor: '#303647',
        weather: {
          type: 'darkwisp',
          count: 42,
          color: 'rgba(168,188,228,0.34)',
          color2: 'rgba(102,118,154,0.28)',
          vx: -10,
          vy: -14,
          size: [1.0, 2.5],
          add: true
        }
      }
    },

    /* ----------------------------------------------------------------
     *  第 5 层（终焉）：初始火炉（黑暗之魂1 / 黑暗之魂3）
     *  黑环日蚀苍穹 · 焦灰余烬裂石 · 剑冢残垣 · 薪王终局
     * ---------------------------------------------------------------- */
    kiln: {
      id: 'kiln',
      name: '初始火炉',
      en: 'KILN OF THE FIRST FLAME',
      source: '黑暗之魂1 / 3',
      tier: 5,
      isSecret: false,
      isFinale: true,
      next: [],
      roomNames: {
        start: '传火祭坛',
        normal: '余烬焦原',
        treasure: '薪王遗剑',
        shop: '灰烬残碑',
        boss: '初始之火王座'
      },
      palette: {
        voidBg: ['#0e0506', '#240b09', '#0b0405'],
        voidAccent: '#f0622a',
        voidStyle: 'eclipse',
        floorStyle: 'scorched_cinder',
        floorBase: [52, 46, 48],
        floorVar: [12, 10, 10],
        floorGrout: 'rgba(16,8,8,0.62)',
        floorHighlight: 'rgba(244,210,176,0.09)',
        floorAccent: 'rgba(255,116,46,0.30)',
        carpetColor: '#5c1a16',
        carpetTrim: '#e6a856',
        wallTop: ['#564240', '#3d2d2c'],
        wallFace: ['#463331', '#302221', '#1c1313'],
        wallRim: 'rgba(255,176,106,0.28)',
        wallTrim: 'rgba(235,116,52,0.46)',
        wallStyle: 'cinder',
        doorBase: '#241818',
        doorTrim: '#c87246',
        ambientDark: 0.34,
        ambientColor: [18, 6, 6],
        glowColor: [255, 138, 56],
        glowStrength: 0.22,
        torchStyle: 'cinder_sword',
        flameCore: 'rgba(255,248,208,0.98)',
        flameMid: 'rgba(255,134,44,0.82)',
        flameOuter: 'rgba(215,38,12,0)',
        portalColor: ['#ffe4b0', '#f07434', 'rgba(220,52,18,0)'],
        bannerColor: '#f4c890',
        bannerGlow: 'rgba(255,118,46,0.52)',
        minimapColor: '#69403a',
        weather: {
          type: 'eclipse_ash',
          count: 62,
          color: 'rgba(255,158,72,0.68)',
          color2: 'rgba(228,218,208,0.46)',
          vx: -14,
          vy: -32,
          size: [1.0, 2.5],
          add: true
        }
      }
    }
  },

  get: function (id) {
    return this.MAP[id] || this.MAP[this.START_ID];
  },

  all: function () {
    var out = [];
    for (var i = 0; i < this.ORDER.length; i++) out.push(this.MAP[this.ORDER[i]]);
    return out;
  },

  ids: function () {
    return this.ORDER.slice();
  },

  nextOf: function (id) {
    var b = this.get(id);
    var out = [];
    for (var i = 0; i < b.next.length; i++) {
      var nb = this.MAP[b.next[i]];
      if (nb) out.push(nb);
    }
    return out;
  },

  /* 返回当前楼层/秘境的中文阶段标签 */
  floorTag: function (biomeId, floor) {
    var b = this.get(biomeId);
    if (b.isSecret) return '秘境 · ' + b.name;
    if (b.isFinale) return '第 ' + (floor || b.tier) + ' 层 · 终焉 · ' + b.name;
    return '第 ' + (floor || b.tier) + ' 层 · ' + b.name;
  },

  /* 根据目标列表在王座厅中央排布 1 / 2 / 3 座传送门 */
  makePortals: function (biomeId, cx, cy) {
    var nexts = this.nextOf(biomeId);
    var count = nexts.length;
    if (!count) return [];

    var offsets;
    if (count === 1) {
      offsets = [{ dx: 0, dy: 0 }];
    } else if (count === 2) {
      offsets = [{ dx: -150, dy: 0 }, { dx: 150, dy: 0 }];
    } else {
      /* 亚诺尔隆德三门：左秘境（灰烬湖）、中终焉（初始火炉）、右秘境（无主墓地） */
      offsets = [{ dx: -215, dy: 22 }, { dx: 0, dy: -26 }, { dx: 215, dy: 22 }];
    }

    var portals = [];
    for (var i = 0; i < count; i++) {
      var target = nexts[i];
      var off = offsets[i] || { dx: (i - (count - 1) / 2) * 180, dy: 0 };
      var tag = target.isSecret ? '秘境' : (target.isFinale ? '终焉' : '第 ' + target.tier + ' 层');
      portals.push({
        x: cx + off.dx,
        y: cy + off.dy,
        biomeId: target.id,
        name: target.name,
        en: target.en,
        tag: tag,
        isSecret: target.isSecret,
        isFinale: target.isFinale,
        color: target.palette.portalColor
      });
    }
    return portals;
  }
};
