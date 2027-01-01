// ============================================================
// data.js - マスターデータ定義（装備・スキル・仲間・スキルツリー・敵・魔王・ガチャ確率）
// ============================================================
window.GameData = (() => {
  const RARITIES = [
    { id: 'N',   name: 'N',   label: 'コモン',   color: '#9aa4b5', bg: '#262c36', border: '#556072', mult: 1.0 },
    { id: 'R',   name: 'R',   label: 'レア',     color: '#52c48c', bg: '#1d3228', border: '#389668', mult: 1.8 },
    { id: 'SR',  name: 'SR',  label: 'Sレア',    color: '#4db8e8', bg: '#1b2e3b', border: '#368ab5', mult: 3.2 },
    { id: 'SSR', name: 'SSR', label: 'SSレア',   color: '#f0b429', bg: '#342b18', border: '#bd8a18', mult: 6.0 },
    { id: 'UR',  name: 'UR',  label: 'レジェンド', color: '#ff6b57', bg: '#3b1f1c', border: '#c44636', mult: 12.0 }
  ];

  const RARITY_MAP = Object.fromEntries(RARITIES.map(r => [r.id, r]));

  // ガチャLvごとの排出率（勇者ランキング風のレベルアップ式）
  function getGachaRates(level) {
    const lv = Math.max(1, Math.min(20, level));
    // Lv1はN/R中心、Lvが上がるとSSR/URが解放・上昇
    const ur  = lv < 4 ? 0 : Math.min(10, (lv - 3) * 0.65);
    const ssr = lv < 2 ? 0 : Math.min(22, (lv - 1) * 1.45);
    const sr  = Math.min(34, 6 + (lv - 1) * 1.9);
    const r   = Math.min(38, 22 + (lv - 1) * 0.9);
    const n   = Math.max(5, 100 - (ur + ssr + sr + r));
    const sum = n + r + sr + ssr + ur;
    return [
      { id: 'N',   pct: (n / sum) * 100 },
      { id: 'R',   pct: (r / sum) * 100 },
      { id: 'SR',  pct: (sr / sum) * 100 },
      { id: 'SSR', pct: (ssr / sum) * 100 },
      { id: 'UR',  pct: (ur / sum) * 100 }
    ];
  }

  function getGachaExpRequired(level) {
    return Math.round(12 + (level - 1) * 10 + Math.pow(level - 1, 1.5) * 4);
  }

  // ゴールドで強化できるステータス（勇者ランキング形式）
  const STATUS_UPGRADES = [
    { id: 'atk',     name: '攻撃力',           icon: 'sword',    baseCost: 12,  costMult: 1.19, maxLv: 9999, desc: '基本ATKが上昇', unit: '' },
    { id: 'hp',      name: '最大HP',           icon: 'heart',    baseCost: 12,  costMult: 1.18, maxLv: 9999, desc: '最大HPが上昇', unit: '' },
    { id: 'regen',   name: 'HP回復/秒',        icon: 'potion',   baseCost: 16,  costMult: 1.21, maxLv: 9999, desc: '毎秒HPを自動回復', unit: '/秒' },
    { id: 'aspd',    name: '攻撃速度',         icon: 'boot',     baseCost: 25,  costMult: 1.32, maxLv: 80,   desc: '剣を投げる速さUP', unit: '/秒' },
    { id: 'crit',    name: 'クリティカル率',   icon: 'target',   baseCost: 30,  costMult: 1.29, maxLv: 100,  desc: '最大100%で毎回会心', unit: '%' },
    { id: 'critDmg', name: 'クリティカル威力', icon: 'spark',    baseCost: 35,  costMult: 1.23, maxLv: 999,  desc: '会心ダメージ倍率UP', unit: '%' },
    { id: 'dbl',     name: 'ダブルアタック',   icon: 'twin',     baseCost: 60,  costMult: 1.31, maxLv: 100,  desc: '一定確率で剣を2本投擲', unit: '%' },
    { id: 'tpl',     name: 'トリプルアタック', icon: 'triple',   baseCost: 180, costMult: 1.34, maxLv: 100,  desc: '一定確率で剣を3本投擲', unit: '%' }
  ];

  // 武器 (weapon) / 防具 (armor) / 装飾 (acc)
  const EQUIPMENTS = [
    // 武器
    { id: 'w_wood',    slot: 'weapon', rarity: 'N',   name: '木の剣',         sprite: 'wp_wood',    atk: 10,   ownAtkPct: 3,   proj: 'wood' },
    { id: 'w_iron',    slot: 'weapon', rarity: 'N',   name: '鉄の剣',         sprite: 'wp_iron',    atk: 18,   ownAtkPct: 5,   proj: 'iron' },
    { id: 'w_bronze',  slot: 'weapon', rarity: 'R',   name: 'ブロンズブレード', sprite: 'wp_bronze', atk: 34,  ownAtkPct: 8,   proj: 'iron' },
    { id: 'w_silver',  slot: 'weapon', rarity: 'R',   name: '銀の細剣',       sprite: 'wp_silver',  atk: 48,   ownAtkPct: 12,  proj: 'silver' },
    { id: 'w_ice',     slot: 'weapon', rarity: 'SR',  name: '蒼氷の剣',       sprite: 'wp_ice',     atk: 90,   ownAtkPct: 18,  proj: 'ice' },
    { id: 'w_wind',    slot: 'weapon', rarity: 'SR',  name: '疾風の刃',       sprite: 'wp_wind',    atk: 115,  ownAtkPct: 24,  proj: 'wind' },
    { id: 'w_flame',   slot: 'weapon', rarity: 'SSR', name: '紅蓮の魔剣',     sprite: 'wp_flame',   atk: 240,  ownAtkPct: 38,  proj: 'flame' },
    { id: 'w_thunder', slot: 'weapon', rarity: 'SSR', name: '雷神の太刀',     sprite: 'wp_thunder', atk: 290,  ownAtkPct: 45,  proj: 'thunder' },
    { id: 'w_holy',    slot: 'weapon', rarity: 'UR',  name: '暁光の聖剣',     sprite: 'wp_holy',    atk: 620,  ownAtkPct: 80,  proj: 'holy' },
    { id: 'w_star',    slot: 'weapon', rarity: 'UR',  name: '星辰の覇王剣',   sprite: 'wp_star',    atk: 780,  ownAtkPct: 100, proj: 'star' },
    // 防具
    { id: 'a_cloth',   slot: 'armor',  rarity: 'N',   name: '旅人の服',       sprite: 'ar_cloth',   hp: 80,    ownHpPct: 3 },
    { id: 'a_leather', slot: 'armor',  rarity: 'N',   name: '革の鎧',         sprite: 'ar_leather', hp: 140,   ownHpPct: 5 },
    { id: 'a_chain',   slot: 'armor',  rarity: 'R',   name: '鎖帷子',         sprite: 'ar_chain',   hp: 260,   ownHpPct: 8 },
    { id: 'a_iron',    slot: 'armor',  rarity: 'R',   name: '騎士の胸当て',   sprite: 'ar_iron',    hp: 380,   ownHpPct: 12 },
    { id: 'a_ice',     slot: 'armor',  rarity: 'SR',  name: '氷晶のメイル',   sprite: 'ar_ice',     hp: 720,   ownHpPct: 18 },
    { id: 'a_jade',    slot: 'armor',  rarity: 'SR',  name: '翡翠の守護衣',   sprite: 'ar_jade',    hp: 920,   ownHpPct: 24 },
    { id: 'a_flame',   slot: 'armor',  rarity: 'SSR', name: '炎竜の甲冑',     sprite: 'ar_flame',   hp: 1900,  ownHpPct: 38 },
    { id: 'a_gilded',  slot: 'armor',  rarity: 'SSR', name: '黄金の聖鎧',     sprite: 'ar_gilded',  hp: 2400,  ownHpPct: 48 },
    { id: 'a_aegis',   slot: 'armor',  rarity: 'UR',  name: '神盾イージス鎧', sprite: 'ar_aegis',   hp: 5200,  ownHpPct: 85 },
    // 装飾
    { id: 'c_ring',    slot: 'acc',    rarity: 'N',   name: '銅の指輪',       sprite: 'ac_ring',    atk: 5,  hp: 30,   ownGoldPct: 4 },
    { id: 'c_badge',   slot: 'acc',    rarity: 'N',   name: '見習いの徽章',   sprite: 'ac_badge',   atk: 9,  hp: 50,   ownGoldPct: 6 },
    { id: 'c_clover',  slot: 'acc',    rarity: 'R',   name: '幸運の四葉',     sprite: 'ac_clover',  atk: 18, hp: 100,  ownGoldPct: 10 },
    { id: 'c_feather', slot: 'acc',    rarity: 'R',   name: '蒼羽のお守り',   sprite: 'ac_feather', atk: 24, hp: 140,  ownGoldPct: 14 },
    { id: 'c_sapph',   slot: 'acc',    rarity: 'SR',  name: 'サファイア首飾', sprite: 'ac_sapph',   atk: 52, hp: 280,  ownGoldPct: 20 },
    { id: 'c_hourglass', slot: 'acc',  rarity: 'SR',  name: '集中の砂時計',   sprite: 'ac_hour',    atk: 65, hp: 340,  ownGoldPct: 25 },
    { id: 'c_crown',   slot: 'acc',    rarity: 'SSR', name: '覇者の小冠',     sprite: 'ac_crown',   atk: 150, hp: 720, ownGoldPct: 40 },
    { id: 'c_phoenix', slot: 'acc',    rarity: 'SSR', name: '不死鳥の紋章',   sprite: 'ac_phoenix', atk: 190, hp: 900, ownGoldPct: 50 },
    { id: 'c_chronos', slot: 'acc',    rarity: 'UR',  name: '刻神のクロノス', sprite: 'ac_chronos', atk: 420, hp: 2000, ownGoldPct: 90 }
  ];

  // アクティブスキル（自動発動・スロット最大4）
  const SKILLS = [
    { id: 's_slash',    rarity: 'N',   name: 'パワー斬撃',     sprite: 'sk_slash',    cd: 6.0,  mult: 2.6, type: 'damage', color: '#eef1f5', ownAtkPct: 4,  desc: '前方の敵に強力な斬撃' },
    { id: 's_heal',     rarity: 'N',   name: '応急手当',       sprite: 'sk_heal',     cd: 10.0, mult: 0.25, type: 'heal',  color: '#52c48c', ownHpPct: 5,  desc: '最大HPの25%を即座に回復' },
    { id: 's_stone',    rarity: 'R',   name: 'ロックランス',   sprite: 'sk_stone',    cd: 7.5,  mult: 4.0, type: 'damage', color: '#b58d63', ownAtkPct: 8,  desc: '岩の槍で敵を貫く' },
    { id: 's_haste',    rarity: 'R',   name: '気合いの鼓舞',   sprite: 'sk_haste',    cd: 14.0, mult: 1.5, type: 'buff',   color: '#f0b429', ownAtkPct: 10, desc: '5秒間 攻撃速度+50%' },
    { id: 's_ice',      rarity: 'SR',  name: 'アイスピラー',   sprite: 'sk_ice',      cd: 8.0,  mult: 6.2, type: 'aoe',    color: '#63d2ff', ownAtkPct: 16, desc: '氷柱を降らせ全体攻撃' },
    { id: 's_coin',     rarity: 'SR',  name: '黄金の閃光',     sprite: 'sk_coin',     cd: 12.0, mult: 5.0, type: 'gold',   color: '#ffd15c', ownGoldPct: 15, desc: '敵を斬り追加ゴールド獲得' },
    { id: 's_thunder',  rarity: 'SSR', name: 'サンダーボルト', sprite: 'sk_thunder',  cd: 7.0,  mult: 10.5, type: 'aoe',   color: '#ffe066', ownAtkPct: 30, desc: '落雷を落とし敵全体を強襲' },
    { id: 's_flame',    rarity: 'SSR', name: '紅蓮メテオ',     sprite: 'sk_flame',    cd: 9.5,  mult: 13.8, type: 'aoe',   color: '#ff7043', ownAtkPct: 36, desc: '炎の隕石が戦場を焼く' },
    { id: 's_sanct',    rarity: 'SSR', name: '聖なる加護',     sprite: 'sk_sanct',    cd: 15.0, mult: 0.45, type: 'heal',  color: '#7ef2c2', ownHpPct: 35, desc: 'HP45%回復＆ATKバフ' },
    { id: 's_star',     rarity: 'UR',  name: 'メテオストーム', sprite: 'sk_star',     cd: 8.5,  mult: 24.0, type: 'aoe',   color: '#ff8a65', ownAtkPct: 68, desc: '無数の流星が敵を粉砕' },
    { id: 's_nova',     rarity: 'UR',  name: 'ブレイブノヴァ', sprite: 'sk_nova',     cd: 11.0, mult: 30.0, type: 'aoe',   color: '#ffd54f', ownAtkPct: 80, desc: '勇者の闘気を爆発させる' }
  ];

  // 仲間（最大4体パーティ編成して横スクロール画面を一緒に走る！）
  const COMPANIONS = [
    { id: 'p_slime',    rarity: 'N',   name: 'ポロン',         role: 'スライム',   sprite: 'cp_slime',    atkRatio: 0.35, rate: 1.5, ownAtkPct: 4,  buff: 'なし',           proj: 'slime' },
    { id: 'p_pup',      rarity: 'N',   name: 'コロ',           role: '旅犬',       sprite: 'cp_dog',      atkRatio: 0.42, rate: 1.3, ownAtkPct: 5,  buff: 'なし',           proj: 'bite' },
    { id: 'p_archer',   rarity: 'R',   name: 'リネア',         role: '森の弓手',   sprite: 'cp_archer',   atkRatio: 0.65, rate: 1.2, ownAtkPct: 10, buff: 'CRIT+3%',        critBonus: 3, proj: 'arrow' },
    { id: 'p_mage',     rarity: 'R',   name: 'ミュウ',         role: '見習い魔道', sprite: 'cp_mage',     atkRatio: 0.72, rate: 1.4, ownAtkPct: 11, buff: 'スキル威力+8%',  skillBonus: 8, proj: 'fire' },
    { id: 'p_knight',   rarity: 'SR',  name: 'バルガス',       role: '盾騎士',     sprite: 'cp_knight',   atkRatio: 0.95, rate: 1.35, ownAtkPct: 20, buff: 'HP+12%',        hpBonus: 12, proj: 'iron' },
    { id: 'p_fairy',    rarity: 'SR',  name: 'ルミ',           role: '光の妖精',   sprite: 'cp_fairy',    atkRatio: 0.85, rate: 1.15, ownAtkPct: 18, buff: '回復+15%',      regenBonus: 15, proj: 'light' },
    { id: 'p_cat',      rarity: 'SR',  name: 'クロノ',         role: '盗賊猫',     sprite: 'cp_cat',      atkRatio: 1.05, rate: 0.95, ownAtkPct: 22, buff: 'GOLD+12%',      goldBonus: 12, proj: 'dagger' },
    { id: 'p_golem',    rarity: 'SSR', name: 'タイタン',       role: '岩ゴーレム', sprite: 'cp_golem',    atkRatio: 1.75, rate: 1.55, ownAtkPct: 38, buff: 'ATK+18%',       atkBonus: 18, proj: 'rock' },
    { id: 'p_dragon',   rarity: 'SSR', name: 'フレイム',       role: '仔ドラゴン', sprite: 'cp_dragon',   atkRatio: 2.05, rate: 1.25, ownAtkPct: 45, buff: 'CRIT威力+35%',  critDmgBonus: 35, proj: 'flame' },
    { id: 'p_phoenix',  rarity: 'UR',  name: 'アーク',         role: '不死鳥',     sprite: 'cp_phoenix',  atkRatio: 3.40, rate: 1.1,  ownAtkPct: 85, buff: '全ステ+20%',    atkBonus: 20, hpBonus: 20, proj: 'holy' },
    { id: 'p_valkyrie', rarity: 'UR',  name: 'セレナ',         role: '戦乙女',     sprite: 'cp_valkyrie', atkRatio: 3.80, rate: 0.9,  ownAtkPct: 95, buff: 'ボス威力+30%',  bossBonus: 30, proj: 'star' }
  ];

  // スキルツリー（勇者ランキング「潜在能力」式の隣接解放ノード・SVGで可視化！）
  // x, y は論理グリッド座標 (0..4, 0..4)
  const SKILL_TREE = [
    { id: 't_root',      name: '勇者の覚悟',   branch: 'core', x: 2, y: 0, maxLv: 5, req: [], cost: 1, icon: 'star',   effect: { atkPct: 8, hpPct: 8 },          desc: 'Lvごとに ATK+8% / HP+8%' },

    // 左枝：剛剣（火力）
    { id: 't_atk1',      name: '剛力の鍛錬',   branch: 'atk',  x: 1, y: 1, maxLv: 5, req: ['t_root'], cost: 1, icon: 'sword', effect: { atkPct: 14 },                desc: 'Lvごとに ATK+14%' },
    { id: 't_crit1',     name: '急所の見切り', branch: 'atk',  x: 0, y: 2, maxLv: 5, req: ['t_atk1'], cost: 1, icon: 'target', effect: { crit: 4, critDmg: 15 },    desc: 'Lvごとに CRIT+4% / 威力+15%' },
    { id: 't_aspd1',     name: '疾風連撃',     branch: 'atk',  x: 1, y: 2, maxLv: 5, req: ['t_atk1'], cost: 1, icon: 'boot',  effect: { aspdPct: 8 },                desc: 'Lvごとに 攻撃速度+8%' },
    { id: 't_boss1',     name: '魔王殺し',     branch: 'atk',  x: 0, y: 3, maxLv: 5, req: ['t_crit1'], cost: 2, icon: 'skull', effect: { bossDmgPct: 18 },           desc: 'Lvごとに 魔王ダメージ+18%' },
    { id: 't_multi1',    name: '剣雨の極意',   branch: 'atk',  x: 1, y: 3, maxLv: 5, req: ['t_aspd1'], cost: 2, icon: 'twin',  effect: { dblBonus: 6, tplBonus: 4 }, desc: 'Lvごとに 2連+6% / 3連+4%' },
    { id: 't_sword_max', name: '覇王の閃刃',   branch: 'atk',  x: 0, y: 4, maxLv: 3, req: ['t_boss1', 't_multi1'], cost: 3, icon: 'flame', effect: { atkPct: 40, critDmg: 45 }, desc: 'Lvごとに ATK+40% / 会心威力+45%' },

    // 中央枝：黄金＆集中（経済・タイマー）
    { id: 't_gold1',     name: '黄金の嗅覚',   branch: 'gold', x: 2, y: 1, maxLv: 5, req: ['t_root'], cost: 1, icon: 'coin',  effect: { goldPct: 16 },               desc: 'Lvごとに 獲得GOLD+16%' },
    { id: 't_exp1',      name: '勤勉の心得',   branch: 'gold', x: 2, y: 2, maxLv: 5, req: ['t_gold1'], cost: 1, icon: 'book',  effect: { expPct: 20 },                desc: 'Lvごとに 獲得EXP+20%' },
    { id: 't_focus1',    name: 'ゾーン状態',   branch: 'gold', x: 2, y: 3, maxLv: 5, req: ['t_exp1'], cost: 2, icon: 'clock',  effect: { focusGoldPct: 20 },          desc: 'タイマー稼働中 GOLDさらに+20%/Lv' },
    { id: 't_crown',     name: '栄光の王冠',   branch: 'gold', x: 2, y: 4, maxLv: 3, req: ['t_focus1'], cost: 3, icon: 'crown', effect: { atkPct: 25, goldPct: 35, bossDmgPct: 25 }, desc: '全能力・金策・ボス火力大幅UP' },

    // 右枝：鉄壁＆統率（生存・仲間・スキル）
    { id: 't_hp1',       name: '鉄壁の体躯',   branch: 'def',  x: 3, y: 1, maxLv: 5, req: ['t_root'], cost: 1, icon: 'shield', effect: { hpPct: 18, regenPct: 12 }, desc: 'Lvごとに HP+18% / 回復+12%' },
    { id: 't_comp1',     name: '仲間の絆',     branch: 'def',  x: 3, y: 2, maxLv: 5, req: ['t_hp1'], cost: 1, icon: 'party',  effect: { compAtkPct: 22 },           desc: 'Lvごとに 仲間ATK+22%' },
    { id: 't_skill1',    name: '魔導の探求',   branch: 'def',  x: 4, y: 2, maxLv: 5, req: ['t_hp1'], cost: 1, icon: 'spark',  effect: { skillDmgPct: 22 },          desc: 'Lvごとに スキル威力+22%' },
    { id: 't_cd1',       name: '高速詠唱',     branch: 'def',  x: 4, y: 3, maxLv: 5, req: ['t_skill1'], cost: 2, icon: 'bolt', effect: { cdRedPct: 6 },              desc: 'Lvごとに スキルCT-6%' },
    { id: 't_regen2',    name: '不屈の再生',   branch: 'def',  x: 3, y: 3, maxLv: 5, req: ['t_comp1'], cost: 2, icon: 'heart',  effect: { hpPct: 25, regenPct: 20 },  desc: 'Lvごとに HP+25% / 回復+20%' },
    { id: 't_aegis',     name: '賢王の統率',   branch: 'def',  x: 4, y: 4, maxLv: 3, req: ['t_cd1', 't_regen2'], cost: 3, icon: 'gem', effect: { compAtkPct: 45, skillDmgPct: 45, hpPct: 30 }, desc: '仲間とスキルを極限強化' }
  ];

  // バイオーム（クリア数ごとに背景パレットが変化！）
  const BIOMES = [
    { id: 'meadow', name: '草原の街道',   skyTop: '#3c71a8', skyBot: '#8bc1e8', farMtn: '#4f7a8f', midHill: '#3f7c54', ground: '#5e9643', dirt: '#7d5a3b', prop: 'tree' },
    { id: 'sunset', name: '夕暮れの荒野', skyTop: '#6e3a4a', skyBot: '#e38d58', farMtn: '#63414c', midHill: '#7a4d3b', ground: '#9c663b', dirt: '#5c3c28', prop: 'pillar' },
    { id: 'forest', name: '遺跡の月夜',   skyTop: '#1c2b45', skyBot: '#395778', farMtn: '#253954', midHill: '#224742', ground: '#2e5c4c', dirt: '#3e3d47', prop: 'ruin' },
    { id: 'volcano', name: '紅蓮の渓谷',  skyTop: '#3b1c22', skyBot: '#8f3932', farMtn: '#4d2326', midHill: '#382224', ground: '#5c3530', dirt: '#2e2020', prop: 'torch' },
    { id: 'snow',   name: '氷結晶の峠',   skyTop: '#2f4e78', skyBot: '#a3c8e6', farMtn: '#5c7c9e', midHill: '#7a9ab8', ground: '#d5e4f0', dirt: '#5b6c80', prop: 'pine' }
  ];

  // 通常敵（Wave 1〜9）
  const ENEMIES = [
    { id: 'e_slime',    name: 'グリーンスライム', sprite: 'en_slime',    hpMult: 1.0, atkMult: 0.85, goldMult: 1.0 },
    { id: 'e_bat',      name: 'ケイブコウモリ',   sprite: 'en_bat',      hpMult: 0.9, atkMult: 1.05, goldMult: 1.05 },
    { id: 'e_goblin',   name: 'ゴブリン',         sprite: 'en_goblin',   hpMult: 1.15, atkMult: 1.0, goldMult: 1.15 },
    { id: 'e_shroom',   name: 'ドクキノコ',       sprite: 'en_shroom',   hpMult: 1.25, atkMult: 0.95, goldMult: 1.2 },
    { id: 'e_skeleton', name: 'スケルトン',       sprite: 'en_skeleton', hpMult: 1.35, atkMult: 1.15, goldMult: 1.3 },
    { id: 'e_wolf',     name: 'シャドウウルフ',   sprite: 'en_wolf',     hpMult: 1.2, atkMult: 1.25, goldMult: 1.3 },
    { id: 'e_wizard',   name: 'ゴブリン魔道士',   sprite: 'en_wizard',   hpMult: 1.1, atkMult: 1.35, goldMult: 1.4 },
    { id: 'e_knight',   name: '暗黒騎士',         sprite: 'en_knight',   hpMult: 1.6, atkMult: 1.2, goldMult: 1.5 },
    { id: 'e_golem',    name: 'ストーンゴーレム', sprite: 'en_golem',    hpMult: 1.9, atkMult: 1.1, goldMult: 1.65 }
  ];

  // 魔王（Wave 10、ダンジョンごと＆周回ごとに登場）
  const DEMON_LORDS = [
    { id: 'b_sloth',   name: '怠惰の魔王スロース',       sprite: 'bs_sloth',   title: 'やる気を奪う者' },
    { id: 'b_scroll',  name: '誘惑の魔王スクロール',     sprite: 'bs_scroll',  title: '時間を溶かす者' },
    { id: 'b_noise',   name: '雑念の魔王ノイズ',         sprite: 'bs_noise',   title: '集中を乱す者' },
    { id: 'b_dead',    name: '締切の魔王デッドライン',   sprite: 'bs_dead',    title: '焦りを呼ぶ者' },
    { id: 'b_chaos',   name: '混沌の魔王カオス',         sprite: 'bs_chaos',   title: '秩序を壊す者' },
    { id: 'b_eternal', name: '無限の魔王エターニティ',   sprite: 'bs_eternal', title: '深淵に君臨する者' }
  ];

  // タイマープリセット（終了時にのみ召喚キー付与！）
  const TIMER_PRESETS = [
    { minutes: 1,  label: '1分',  tag: 'お試し',     keys: 3,  sp: 1 },
    { minutes: 5,  label: '5分',  tag: '小休止前',   keys: 10, sp: 1 },
    { minutes: 15, label: '15分', tag: '短集中',     keys: 22, sp: 2 },
    { minutes: 25, label: '25分', tag: 'ポモドーロ', keys: 38, sp: 3 },
    { minutes: 45, label: '45分', tag: '深集中',     keys: 65, sp: 5 },
    { minutes: 60, label: '60分', tag: '完遂',       keys: 90, sp: 8 }
  ];

  function getKeysForMinutes(min) {
    const m = Math.max(1, Math.round(min));
    const preset = TIMER_PRESETS.find(p => p.minutes === m);
    if (preset) return { keys: preset.keys, sp: preset.sp };
    return {
      keys: Math.max(3, Math.round(m * 1.45)),
      sp: Math.max(1, Math.floor(m / 8) + (m >= 5 ? 1 : 0))
    };
  }

  // 初回ダンジョン名の候補
  const DUNGEON_SUGGESTIONS = [
    '資料作成の迷宮',
    'コーディング砦',
    '英語学習の塔',
    '企画開発ダンジョン',
    '事務処理の森',
    '読書探求の遺跡'
  ];

  // 数値フォーマット (1.2K, 3.4M, 5.6B, 7.8T...)
  function formatNum(n) {
    if (!Number.isFinite(n)) return '0';
    const abs = Math.abs(n);
    if (abs < 1000) return Math.floor(n).toString();
    const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc'];
    let u = -1;
    let v = abs;
    while (v >= 1000 && u < units.length - 1) {
      v /= 1000;
      u++;
    }
    const str = v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
    return (n < 0 ? '-' : '') + str + units[u];
  }

  return {
    RARITIES,
    RARITY_MAP,
    getGachaRates,
    getGachaExpRequired,
    STATUS_UPGRADES,
    EQUIPMENTS,
    SKILLS,
    COMPANIONS,
    SKILL_TREE,
    BIOMES,
    ENEMIES,
    DEMON_LORDS,
    TIMER_PRESETS,
    getKeysForMinutes,
    DUNGEON_SUGGESTIONS,
    formatNum
  };
})();
