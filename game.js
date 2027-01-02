// ============================================================
// game.js - ゲーム状態・自動バトル・タイマー・ガチャ制御・トロフィー記録・ドット絵レンダラー
// ============================================================
window.Game = (() => {
  const SAVE_KEY = 'work_hero_rpg_save_v1';
  const APP_VERSION = 'v1.4.2';
  const ACHIEVEMENTS = [
    { id: 'early_bird',  name: '朝活の勇者',     icon: '☀', desc: '朝9時前に集中セッションを完了' },
    { id: 'night_owl',   name: '夜更かし賢者',   icon: '☾', desc: '22時以降に集中セッションを完了' },
    { id: 'streak_3',    name: '三日坊主突破',   icon: '🔥', desc: 'デイリー目標を3日連続達成' },
    { id: 'streak_7',    name: '一週間の覇者',   icon: '👑', desc: 'デイリー目標を7日連続達成' },
    { id: 'no_cancel_5', name: '不動の集中力',   icon: '🛡', desc: 'ノー中断で5回連続完了' },
    { id: 'day_120',     name: '鉄人の120分',    icon: '⏱', desc: '1日に合計120分以上集中' },
    { id: 'sessions_10', name: '熟練ワーカー',   icon: '⭐', desc: '累計10回の集中を完了' },
    { id: 'tasks_10',    name: 'タスク討伐者',   icon: '✓', desc: 'サブタスクを累計10個完了' }
  ];

  function dateStrFromOffset(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function currentWeekKey() {
    const d = new Date();
    const day = d.getDay() || 7; // Mon=1..Sun=7
    d.setDate(d.getDate() - day + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  const D = window.GameData;
  const S = window.Sprites;
  const FX = window.SoundFX;

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function createInitialState() {
    return {
      version: 1,
      initialized: false,
      lastTickAt: Date.now(),
      gold: 0,
      heroLv: 1,
      heroExp: 0,
      sp: 0, // 厳格ルール：SPは仕事集中タイマー完了報酬のみ
      gachaKeys: 0, // 厳格ルール：タイマー完了時のみ獲得！
      statusLv: {
        atk: 1, hp: 1, regen: 1, aspd: 1, crit: 1, critDmg: 1, dbl: 1, tpl: 1
      },
      // 所有アイテム { id: { lv: 1, copies: 0 } }
      ownedEquip: {
        w_wood: { lv: 1, copies: 0 },
        a_cloth: { lv: 1, copies: 0 }
      },
      equippedEquip: {
        weapon: 'w_wood',
        armor: 'a_cloth',
        acc: null
      },
      ownedSkills: {
        s_slash: { lv: 1, copies: 0 }
      },
      equippedSkills: ['s_slash', null, null, null],
      ownedComp: {
        p_slime: { lv: 1, copies: 0 }
      },
      equippedComp: ['p_slime', null, null, null],
      // スキルツリー { nodeId: level }
      skillTree: {},
      // ガチャLv { equip/skill/comp: { lv, exp } }
      gacha: {
        equip: { lv: 1, exp: 0 },
        skill: { lv: 1, exp: 0 },
        comp:  { lv: 1, exp: 0 }
      },
      // 現在のダンジョン
      dungeon: {
        id: '',
        baseName: '',
        clearCount: 0,
        wave: 1, // 1..9 通常敵, 10 魔王
        killsInWave: 0, // 通常Waveは3体倒すと次へ
        farmingPrev: false, // 敗北時: 一つ前の敵を倒し続けるモード
        failedWave: null,   // 負けたWave番号（再挑戦用）
        focusMinutes: 0,
        startedAt: Date.now(),
        subtasks: [] // { id, text, done, rewarded }
      },
      // コレクションされたトロフィー
      trophies: [],
      // 仕事集中タイマー（Date.nowベースでタブ切替・スリープでも正確）
      timer: {
        running: false,
        paused: false,
        pausedRemainingMs: 0,
        mode: 'focus', // 'focus' | 'break'
        durationSec: 25 * 60,
        endAt: 0,
        startedAt: 0,
        presetMinutes: 25
      },
      // 累計記録・日別ログ・作業別ログ・バックアップ管理
      stats: {
        totalKills: 0,
        totalBossKills: 0,
        totalFocusMinutes: 0,
        completedSessions: 0,
        todayDate: todayStr(),
        todayMinutes: 0,
        totalGachaPulls: 0,
        dailyLogs: {},    // { "YYYY-MM-DD": minutes }
        workLogs: {},     // { "ダンジョン名": minutes }
        hourlyLogs: {},   // { "0".."23": minutes }
        sessionLogs: [],  // [{ date, time, dungeon, kind, minutes, completedTasks, memo }]
        nextMemo: '',
        noCancelStreak: 0,
        totalTasksDone: 0,
        unlockedBadges: {}, // { badgeId: isoDate }
        streak: {
          count: 0,
          lastAchievedDate: null,
          shieldWeek: currentWeekKey(),
          shieldUsed: false
        },
        lastExportAt: null,
        sessionsSinceExport: 0,
        minutesSinceExport: 0
      },
      templates: [], // [{ id, name, subtasks: [] }]
      settings: {
        sound: true,
        volume: 0.25,
        notifications: false,
        autoBreak: false,
        autoRetryBoss: true,
        autoUpgradeStatus: true,
        autoUpgradeSkill: false,
        autoUpgradeTree: false,
        dailyGoalMinutes: 60,
        ambient: { enabled: true, noise: 0, rain: 0, fire: 0, bgm: 0 },
        calmMode: false,
        buyMult: 1
      }
    };
  }

  let state = createInitialState();
  let callbacks = {};
  let saveTimer = 0;

  // ランタイムバトル状態（セーブ不要）
  const battle = {
    canvas: null,
    ctx: null,
    width: 640,
    height: 240,
    scrollX: 0,
    heroX: 110,
    heroHp: 100,
    heroMaxHp: 100,
    heroAtkCd: 0,
    heroAtkAnim: 0,
    heroHurtAnim: 0,
    runCycle: 0,
    hasteTimer: 0,
    atkBuffTimer: 0,
    bossTimer: 30,
    enemies: [],
    projectiles: [],
    coins: [],
    texts: [],
    particles: [],
    vfx: [],
    compCds: [0, 0, 0, 0],
    compAnims: [0, 0, 0, 0],
    skillCds: [0, 0, 0, 0],
    shakeTime: 0,
    shakeMag: 0,
    bannerText: '',
    bannerColor: '#f0b429',
    bannerTimer: 0,
    heroWalking: true,
    waveSpawnDelay: 0,
    isBossWave: false,
    currentBoss: null,
    regenAcc: 0
  };

  let lastFrame = performance.now();
  let rafId = null;
  let autoUpgradeTimer = 0;
  let timerIntervalId = null;
  let timerWorker = null;

  function isFocusActive() {
    return Boolean(state.timer.running && !state.timer.paused && state.timer.mode === 'focus');
  }

  function isTimerRunning() {
    return Boolean(state.timer.running);
  }

  // ===== 計算ヘルパー =====
  function getExpRequired(lv) {
    return Math.round(30 * Math.pow(lv, 1.38));
  }

  function getStatusCost(statId, currentLv) {
    const def = D.STATUS_UPGRADES.find(s => s.id === statId);
    if (!def) return 999999;
    return Math.round(def.baseCost * Math.pow(def.costMult, currentLv - 1));
  }

  function getBulkStatusCost(statId, count) {
    const def = D.STATUS_UPGRADES.find(s => s.id === statId);
    const cur = state.statusLv[statId] || 1;
    let total = 0;
    let bought = 0;
    const limit = Math.min(count, def.maxLv - cur);
    for (let i = 0; i < limit; i++) {
      const c = getStatusCost(statId, cur + i);
      if (count === 'MAX' || total + c <= state.gold || i === 0) {
        if (count === 'MAX' && total + c > state.gold) break;
        total += c;
        bought++;
      } else {
        total += c;
        bought++;
      }
    }
    return { total, bought };
  }

  function getMaxStatusAffordable(statId) {
    const def = D.STATUS_UPGRADES.find(s => s.id === statId);
    const cur = state.statusLv[statId] || 1;
    let total = 0;
    let bought = 0;
    for (let i = 0; i < Math.min(100, def.maxLv - cur); i++) {
      const c = getStatusCost(statId, cur + i);
      if (total + c > state.gold) break;
      total += c;
      bought++;
    }
    return { total, bought };
  }

  function getItemMergeNeed(lv) {
    return lv <= 1 ? 2 : Math.min(18, lv + 1);
  }

  function getItemGoldEnhanceCost(rarityId, lv) {
    const r = D.RARITY_MAP[rarityId] || D.RARITY_MAP.N;
    return Math.round(45 * r.mult * Math.pow(1.28, lv - 1));
  }

  function getDungeonDisplayName(baseName, clearCount) {
    const name = (baseName || 'はじまりのダンジョン').trim();
    return clearCount > 0 ? `${name} ★${clearCount}` : name;
  }

  function getCurrentBiome() {
    const idx = state.dungeon.clearCount % D.BIOMES.length;
    return D.BIOMES[idx];
  }

  function getCurrentDemonLord() {
    // ダンジョン名からのハッシュ + クリア数で固有の魔王を選出
    let hash = 0;
    const str = state.dungeon.baseName || 'quest';
    for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    const idx = (hash + state.dungeon.clearCount) % D.DEMON_LORDS.length;
    const boss = D.DEMON_LORDS[idx];
    return {
      ...boss,
      fullName: state.dungeon.clearCount > 0
        ? `真・${boss.name} Lv.${state.dungeon.clearCount + 1}`
        : boss.name
    };
  }

  function getTreeTotals(treeObj = state.skillTree) {
    const t = {
      atkPct: 0, hpPct: 0, regenPct: 0, aspdPct: 0,
      crit: 0, critDmg: 0, dblBonus: 0, tplBonus: 0,
      goldPct: 0, expPct: 0, focusGoldPct: 0,
      bossDmgPct: 0, compAtkPct: 0, skillDmgPct: 0, cdRedPct: 0,
      spSpent: 0
    };
    for (const node of D.SKILL_TREE) {
      const lv = treeObj[node.id] || 0;
      if (lv <= 0) continue;
      t.spSpent += lv * node.cost;
      for (const [k, v] of Object.entries(node.effect)) {
        t[k] = (t[k] || 0) + v * lv;
      }
    }
    return t;
  }

  function calculateStats() {
    const lv = state.heroLv;
    const sLv = state.statusLv;
    const tree = getTreeTotals();

    // 所持効果の集計（勇者ランキングの特徴！）
    let ownAtkPct = 0;
    let ownHpPct = 0;
    let ownGoldPct = 0;

    let eqAtk = 0;
    let eqHp = 0;

    for (const eq of D.EQUIPMENTS) {
      const ow = state.ownedEquip[eq.id];
      if (!ow) continue;
      const mult = 1 + (ow.lv - 1) * 0.28;
      if (eq.ownAtkPct) ownAtkPct += eq.ownAtkPct * (1 + (ow.lv - 1) * 0.12);
      if (eq.ownHpPct) ownHpPct += eq.ownHpPct * (1 + (ow.lv - 1) * 0.12);
      if (eq.ownGoldPct) ownGoldPct += eq.ownGoldPct * (1 + (ow.lv - 1) * 0.12);
      if (state.equippedEquip[eq.slot] === eq.id) {
        if (eq.atk) eqAtk += eq.atk * mult;
        if (eq.hp) eqHp += eq.hp * mult;
      }
    }

    for (const sk of D.SKILLS) {
      const ow = state.ownedSkills[sk.id];
      if (!ow) continue;
      if (sk.ownAtkPct) ownAtkPct += sk.ownAtkPct * (1 + (ow.lv - 1) * 0.12);
      if (sk.ownHpPct) ownHpPct += sk.ownHpPct * (1 + (ow.lv - 1) * 0.12);
      if (sk.ownGoldPct) ownGoldPct += sk.ownGoldPct * (1 + (ow.lv - 1) * 0.12);
    }

    let compAtkBonusPct = 0;
    let compHpBonusPct = 0;
    let compCritBonus = 0;
    let compCritDmgBonus = 0;
    let compRegenBonusPct = 0;
    let compSkillBonusPct = 0;
    let compGoldBonusPct = 0;
    let compBossBonusPct = 0;

    for (const cp of D.COMPANIONS) {
      const ow = state.ownedComp[cp.id];
      if (!ow) continue;
      if (cp.ownAtkPct) ownAtkPct += cp.ownAtkPct * (1 + (ow.lv - 1) * 0.12);
      if (state.equippedComp.includes(cp.id)) {
        const bMult = 1 + (ow.lv - 1) * 0.08;
        if (cp.atkBonus) compAtkBonusPct += cp.atkBonus * bMult;
        if (cp.hpBonus) compHpBonusPct += cp.hpBonus * bMult;
        if (cp.critBonus) compCritBonus += cp.critBonus;
        if (cp.critDmgBonus) compCritDmgBonus += cp.critDmgBonus * bMult;
        if (cp.regenBonus) compRegenBonusPct += cp.regenBonus * bMult;
        if (cp.skillBonus) compSkillBonusPct += cp.skillBonus * bMult;
        if (cp.goldBonus) compGoldBonusPct += cp.goldBonus * bMult;
        if (cp.bossBonus) compBossBonusPct += cp.bossBonus * bMult;
      }
    }

    const baseAtk = (12 + (lv - 1) * 6 + (sLv.atk - 1) * 5 + Math.pow(sLv.atk - 1, 1.32) * 0.9) + eqAtk;
    const baseHp  = (120 + (lv - 1) * 32 + (sLv.hp - 1) * 32 + Math.pow(sLv.hp - 1, 1.3) * 4.5) + eqHp;
    const baseRegen = (3 + (sLv.regen - 1) * 4.5 + Math.pow(sLv.regen - 1, 1.24) * 0.8);

    const atkBuffMult = battle.atkBuffTimer > 0 ? 1.25 : 1.0;
    const atk = Math.round(baseAtk * (1 + (ownAtkPct + tree.atkPct + compAtkBonusPct) / 100) * atkBuffMult);
    const maxHp = Math.round(baseHp * (1 + (ownHpPct + tree.hpPct + compHpBonusPct) / 100));
    const regen = Math.round(baseRegen * (1 + (tree.regenPct + compRegenBonusPct) / 100));

    const hasteMult = battle.hasteTimer > 0 ? 1.5 : 1.0;
    const aspd = Math.min(6.0, (1.15 + (sLv.aspd - 1) * 0.055) * (1 + tree.aspdPct / 100) * hasteMult);
    const crit = Math.min(100, 5 + (sLv.crit - 1) * 0.95 + tree.crit + compCritBonus);
    const critDmg = 150 + (sLv.critDmg - 1) * 8 + tree.critDmg + compCritDmgBonus;
    const dbl = Math.min(100, (sLv.dbl - 1) * 1.0 + tree.dblBonus);
    const tpl = Math.min(100, (sLv.tpl - 1) * 0.85 + tree.tplBonus);

    // 仕事集中バフ：集中タイマー稼働中（一時停止除く）のみGOLD+50%・EXP+50%！
    const focusActive = isFocusActive();
    const goldMult = (1 + (ownGoldPct + tree.goldPct + compGoldBonusPct) / 100) *
      (focusActive ? 1.5 + tree.focusGoldPct / 100 : 1.0);
    const expMult = (1 + tree.expPct / 100) * (focusActive ? 1.5 : 1.0);

    const bossDmgMult = 1 + (tree.bossDmgPct + compBossBonusPct) / 100;
    const skillDmgMult = 1 + (tree.skillDmgPct + compSkillBonusPct) / 100;
    const compAtkMult = 1 + tree.compAtkPct / 100;
    const cdMult = Math.max(0.45, 1 - tree.cdRedPct / 100);

    // 戦闘力スコア
    const power = Math.round(
      atk * aspd * (1 + (crit / 100) * (critDmg / 100 - 1)) * (1 + (dbl + tpl) / 200) * 2.5 +
      maxHp * 0.4 +
      regen * 3
    );

    return {
      atk, maxHp, regen, aspd, crit, critDmg, dbl, tpl,
      goldMult, expMult, bossDmgMult, skillDmgMult, compAtkMult, cdMult,
      ownAtkPct, ownHpPct, ownGoldPct, power, focusActive
    };
  }

  // ===== 敵スケーリング（周回数＆Wave） =====
  function getEnemyStats(clearCount, wave) {
    const isBoss = wave >= 10;
    const loopHpScale = Math.pow(2.9, clearCount);
    const loopAtkScale = Math.pow(2.05, clearCount);
    const loopGoldScale = Math.pow(2.35, clearCount);
    const loopExpScale = Math.pow(1.75, clearCount);

    const waveHpScale = Math.pow(1.38, wave - 1);
    const waveAtkScale = Math.pow(1.26, wave - 1);
    const waveGoldScale = Math.pow(1.32, wave - 1);
    const waveExpScale = Math.pow(1.2, wave - 1);

    const hp = Math.round((isBoss ? 190 : 34) * waveHpScale * loopHpScale);
    const atk = Math.round((isBoss ? 22 : 8) * waveAtkScale * loopAtkScale);
    const gold = Math.round((isBoss ? 120 : 14) * waveGoldScale * loopGoldScale);
    const exp = Math.round((isBoss ? 85 : 14) * waveExpScale * loopExpScale);
    return { hp, atk, gold, exp, isBoss };
  }

  // ===== 敵スポーン =====
  function spawnWave() {
    battle.enemies = [];
    battle.currentBoss = null;
    battle.isBossWave = state.dungeon.wave >= 10;

    if (battle.isBossWave) {
      const bossDef = getCurrentDemonLord();
      const base = getEnemyStats(state.dungeon.clearCount, 10);
      const boss = {
        id: 'boss_' + Date.now(),
        name: bossDef.fullName,
        sprite: bossDef.sprite,
        isBoss: true,
        maxHp: base.hp,
        hp: base.hp,
        atk: base.atk,
        gold: base.gold,
        exp: base.exp,
        x: battle.width + 48,
        targetX: Math.max(battle.width * 0.66, 260),
        scale: 3.1,
        atkCd: 1.5,
        hurtAnim: 0,
        bob: 0
      };
      battle.enemies.push(boss);
      battle.currentBoss = boss;
      battle.bossTimer = 30.0;
      FX.bossWarn();
      showBanner(`魔王出現！ ${bossDef.fullName}`, '#e05353', 2.4);
    } else {
      const wIdx = (state.dungeon.wave - 1 + state.dungeon.clearCount * 2) % D.ENEMIES.length;
      const eDef = D.ENEMIES[wIdx];
      const base = getEnemyStats(state.dungeon.clearCount, state.dungeon.wave);
      const count = state.dungeon.farmingPrev ? 2 : (Math.random() < 0.35 ? 2 : 1);
      for (let i = 0; i < count; i++) {
        const hp = Math.round(base.hp * eDef.hpMult);
        battle.enemies.push({
          id: 'en_' + Date.now() + '_' + i,
          name: eDef.name,
          sprite: eDef.sprite,
          isBoss: false,
          maxHp: hp,
          hp: hp,
          atk: Math.round(base.atk * eDef.atkMult),
          gold: Math.round(base.gold * eDef.goldMult),
          exp: base.exp,
          x: battle.width + 24 + i * 54,
          targetX: Math.max(battle.width * 0.62, 230) + i * 48,
          scale: 2.6,
          atkCd: 1.2 + i * 0.35,
          hurtAnim: 0,
          bob: i * 1.4
        });
      }
    }
    notifyUI('wave');
  }

  function showBanner(text, color = '#f0b429', dur = 1.8) {
    battle.bannerText = text;
    battle.bannerColor = color;
    battle.bannerTimer = dur;
  }

  function addDamageText(x, y, text, color = '#eef1f5', big = false) {
    if (battle.texts.length > 26) battle.texts.shift();
    battle.texts.push({
      x: x + (Math.random() - 0.5) * 20,
      y: y + (Math.random() - 0.5) * 10,
      vy: big ? -52 : -36,
      text,
      color,
      big,
      life: big ? 0.95 : 0.72,
      maxLife: big ? 0.95 : 0.72
    });
  }

  function spawnParticles(x, y, color, count = 6, speed = 80) {
    if (state.settings.calmMode) count = Math.max(1, Math.floor(count / 2));
    for (let i = 0; i < count; i++) {
      if (battle.particles.length > 60) break;
      const a = Math.random() * Math.PI * 2;
      const sp = (0.4 + Math.random() * 0.8) * speed;
      battle.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 25,
        color,
        size: Math.random() < 0.5 ? 3 : 4,
        life: 0.32 + Math.random() * 0.25,
        maxLife: 0.55
      });
    }
  }

  function spawnCoinBurst(x, y, amount) {
    const count = Math.min(5, Math.max(2, Math.floor(Math.log10(Math.max(10, amount)))));
    for (let i = 0; i < count; i++) {
      battle.coins.push({
        x, y,
        vx: (Math.random() - 0.3) * 80,
        vy: -95 - Math.random() * 65,
        life: 0.95,
        magnet: false,
        amount: i === 0 ? amount : 0
      });
    }
  }

  function getGroundY() {
    return battle.height - 46;
  }

  // ===== ダメージ・討伐・クリア・敗北処理 =====
  function dealDamage(enemy, rawDmg, opts = {}) {
    if (!enemy || enemy.hp <= 0) return;
    const stats = calculateStats();
    let dmg = rawDmg;
    let isCrit = false;
    if (!opts.noCrit && Math.random() * 100 < stats.crit) {
      isCrit = true;
      dmg *= stats.critDmg / 100;
    }
    if (enemy.isBoss) dmg *= stats.bossDmgMult;
    dmg = Math.max(1, Math.round(dmg));
    enemy.hp -= dmg;
    enemy.hurtAnim = 0.14;

    const ex = enemy.x + (enemy.isBoss ? 30 : 18);
    const ey = getGroundY() - (enemy.isBoss ? 56 : 32);
    addDamageText(ex, ey, isCrit ? `${D.formatNum(dmg)}!` : D.formatNum(dmg),
      opts.color || (isCrit ? '#ffd15c' : '#f5f7fa'), isCrit || opts.big);

    if (isCrit) {
      FX.crit();
      battle.shakeTime = Math.max(battle.shakeTime, 0.12);
      battle.shakeMag = Math.max(battle.shakeMag, 3);
      spawnParticles(ex, ey + 14, '#ffd15c', 6, 95);
    } else {
      FX.hit();
      spawnParticles(ex, ey + 14, opts.color || '#f5f7fa', 3, 60);
    }

    if (enemy.hp <= 0) {
      onEnemyKilled(enemy);
    }
  }

  function onEnemyKilled(enemy) {
    const stats = calculateStats();
    const goldDrop = Math.max(1, Math.round(enemy.gold * stats.goldMult));
    const expDrop = Math.max(1, Math.round(enemy.exp * stats.expMult));
    const ex = enemy.x + (enemy.isBoss ? 30 : 18);
    const ey = getGroundY() - 20;

    state.gold += goldDrop;
    gainExp(expDrop);
    state.stats.totalKills++;
    spawnCoinBurst(ex, ey, goldDrop);
    spawnParticles(ex, ey, enemy.isBoss ? '#f5c747' : '#e05353', enemy.isBoss ? 24 : 10, 120);
    FX.coin();

    if (enemy.isBoss) {
      onDemonLordDefeated(enemy);
      return;
    }

    // 通常の敵撃破 → 残り敵チェック
    const alive = battle.enemies.filter(e => e.hp > 0);
    if (alive.length === 0) {
      battle.enemies = [];
      battle.waveSpawnDelay = 0.55;
      if (state.dungeon.farmingPrev) {
        // 敗北後の「一つ前の敵を倒し続ける」モード：Waveを進めず同じ敵を無限周回！
        if (state.settings.autoRetryBoss && state.dungeon.failedWave) {
          state.dungeon.killsInWave++;
          if (state.dungeon.killsInWave >= 4) {
            state.dungeon.killsInWave = 0;
            retryFailedWave();
          }
        }
      } else {
        state.dungeon.killsInWave++;
        if (state.dungeon.killsInWave >= 3) {
          state.dungeon.killsInWave = 0;
          state.dungeon.wave = Math.min(10, state.dungeon.wave + 1);
        }
      }
      saveDebounced();
      notifyUI('resource');
    }
  }

  function gainExp(amount) {
    state.heroExp += amount;
    let leveled = false;
    while (state.heroExp >= getExpRequired(state.heroLv)) {
      state.heroExp -= getExpRequired(state.heroLv);
      state.heroLv++;
      leveled = true;
    }
    if (leveled) {
      FX.levelUp();
      const s = calculateStats();
      battle.heroMaxHp = s.maxHp;
      battle.heroHp = s.maxHp;
      spawnParticles(battle.heroX + 16, getGroundY() - 24, '#ffd15c', 16, 110);
      addDamageText(battle.heroX + 16, getGroundY() - 56, `LV.${state.heroLv}!`, '#52e09c', true);
      notifyUI('levelup');
    }
  }

  function makeDungeonId(startedAt = Date.now()) {
    return `dg_${startedAt}_${Math.floor(Math.random() * 1000)}`;
  }

  function getCurrentDungeonId() {
    if (!state.dungeon.id) {
      state.dungeon.id = `dg_${Number(state.dungeon.startedAt) || 0}`;
    }
    return state.dungeon.id;
  }

  function isTrophyFromCurrentDungeon(trophy, dungeonId, baseName, startedAt) {
    if (!trophy || typeof trophy !== 'object') return false;
    if (trophy.dungeonId) return trophy.dungeonId === dungeonId;
    if (!startedAt) return false;
    const ts = Date.parse(trophy.updatedAt || trophy.createdAt);
    return trophy.dungeonBaseName === baseName && Number.isFinite(ts) && ts >= startedAt - 1000;
  }

  function recordTrophy(type) {
    const clearNum = state.dungeon.clearCount;
    const baseName = state.dungeon.baseName || 'はじまりのダンジョン';
    const dungeonId = getCurrentDungeonId();
    const startedAt = Number(state.dungeon.startedAt) || 0;
    const boss = getCurrentDemonLord();

    // 同じダンジョンに紐づく既存トロフィーがあれば1個に統合・更新する
    const matching = [];
    const others = [];
    for (const t of state.trophies) {
      if (isTrophyFromCurrentDungeon(t, dungeonId, baseName, startedAt)) matching.push(t);
      else others.push(t);
    }
    const existing = matching.find(t => t.type === 'clear') || matching[0] || null;

    const treeCopy = {};
    let spSpent = 0;
    for (const node of D.SKILL_TREE) {
      const lv = state.skillTree[node.id] || 0;
      if (lv > 0) {
        treeCopy[node.id] = lv;
        spSpent += lv * node.cost;
      }
    }

    const nowIso = new Date().toISOString();
    const existingClearCount = existing ? (existing.clearCount || 0) : 0;
    const finalType = (existing && existing.type === 'clear') ? 'clear' : type;
    const finalClearCount = Math.max(clearNum, existingClearCount);
    const curMaxWave = Math.max(state.dungeon.wave || 1, state.dungeon.failedWave || 0);
    const finalWaveReached = finalType === 'clear'
      ? 10
      : Math.max(existing ? (existing.waveReached || 1) : 1, curMaxWave);
    const keepClearedBoss = type === 'end' && existing && existing.type === 'clear';

    const trophy = {
      id: existing ? existing.id : ('tr_' + Date.now() + '_' + Math.floor(Math.random() * 1000)),
      dungeonId,
      type: finalType, // 'clear' | 'end'
      dungeonBaseName: baseName,
      displayName: finalType === 'clear'
        ? `${baseName}（クリア${finalClearCount}）`
        : `${baseName}（到達W${finalWaveReached}）`,
      clearCount: finalClearCount,
      reachedLevel: Math.max(state.heroLv, existing ? (existing.reachedLevel || 1) : 1),
      waveReached: finalWaveReached,
      demonLordName: keepClearedBoss ? existing.demonLordName : boss.fullName,
      demonLordSprite: keepClearedBoss ? existing.demonLordSprite : boss.sprite,
      focusMinutes: Math.round(state.dungeon.focusMinutes * 10) / 10,
      spSpent,
      skillTree: treeCopy,
      createdAt: existing && existing.createdAt ? existing.createdAt : nowIso,
      updatedAt: nowIso
    };
    state.trophies = [trophy, ...others];
    if (state.trophies.length > 100) state.trophies.length = 100;
    return trophy;
  }

  function onDemonLordDefeated(boss) {
    state.stats.totalBossKills++;
    state.dungeon.clearCount++;
    const bonusGold = boss.gold * 2;
    state.gold += bonusGold;

    // トロフィー刻印（ダンジョン名＋クリア数＋到達Lv＋スキルツリー情報）
    const trophy = recordTrophy('clear');

    FX.clear();
    battle.shakeTime = 0.25;
    battle.shakeMag = 5;
    const dispName = getDungeonDisplayName(state.dungeon.baseName, state.dungeon.clearCount);
    showBanner(`クリア！ ${dispName}`, '#ffd15c', 3.2);

    // 敵が強化されてWave 1から再開！
    state.dungeon.wave = 1;
    state.dungeon.killsInWave = 0;
    state.dungeon.farmingPrev = false;
    state.dungeon.failedWave = null;
    battle.enemies = [];
    battle.currentBoss = null;
    battle.waveSpawnDelay = 1.6;
    const s = calculateStats();
    battle.heroHp = s.maxHp;

    save();
    notifyUI('clear', trophy);
  }

  // 敗北時：最初からではなく「負ける一つ前の敵」を倒し続ける！
  function onHeroDefeated(reason) {
    const failedWave = state.dungeon.wave;
    const prevWave = Math.max(1, failedWave - 1);
    FX.defeat();
    state.dungeon.farmingPrev = true;
    state.dungeon.failedWave = failedWave;
    state.dungeon.wave = prevWave;
    state.dungeon.killsInWave = 0;

    const s = calculateStats();
    battle.heroMaxHp = s.maxHp;
    battle.heroHp = s.maxHp;
    battle.enemies = [];
    battle.currentBoss = null;
    battle.isBossWave = false;
    battle.waveSpawnDelay = 0.9;

    const msg = reason === 'timeout'
      ? `時間切れ… W${prevWave}を周回中`
      : `敗北… W${prevWave}を周回中`;
    showBanner(msg, '#ff8575', 2.4);
    save();
    notifyUI('defeat', { failedWave, prevWave, reason });
  }

  function retryFailedWave() {
    if (!state.dungeon.farmingPrev && !state.dungeon.failedWave) return;
    const target = state.dungeon.failedWave || Math.min(10, state.dungeon.wave + 1);
    state.dungeon.wave = target;
    state.dungeon.farmingPrev = false;
    state.dungeon.failedWave = null;
    state.dungeon.killsInWave = 0;
    const s = calculateStats();
    battle.heroHp = s.maxHp;
    battle.enemies = [];
    battle.currentBoss = null;
    battle.waveSpawnDelay = 0.35;
    showBanner(target >= 10 ? '魔王へ再挑戦！' : `W${target}へ再挑戦！`, '#4db8e8', 1.6);
    FX.click();
    save();
    notifyUI('wave');
  }

  // ===== スキル発動 =====
  function castSkill(slotIdx) {
    const skId = state.equippedSkills[slotIdx];
    if (!skId) return;
    const sk = D.SKILLS.find(x => x.id === skId);
    const ow = state.ownedSkills[skId];
    if (!sk || !ow) return;
    const stats = calculateStats();
    const lvMult = 1 + (ow.lv - 1) * 0.25;
    const alive = battle.enemies.filter(e => e.hp > 0);

    if (sk.type === 'heal') {
      const heal = Math.round(stats.maxHp * Math.min(0.9, sk.mult * (1 + (ow.lv - 1) * 0.08)));
      battle.heroHp = Math.min(stats.maxHp, battle.heroHp + heal);
      if (sk.id === 's_sanct') battle.atkBuffTimer = 6.0;
      addDamageText(battle.heroX + 16, getGroundY() - 52, `+${D.formatNum(heal)}`, '#52e09c', true);
      spawnParticles(battle.heroX + 16, getGroundY() - 24, sk.color, 10, 75);
      battle.vfx.push({ type: 'ring', x: battle.heroX + 16, y: getGroundY() - 18, color: sk.color, life: 0.45, maxLife: 0.45 });
      return;
    }
    if (sk.type === 'buff') {
      battle.hasteTimer = 5.0 + (ow.lv - 1) * 0.3;
      addDamageText(battle.heroX + 16, getGroundY() - 54, '加速！', sk.color, true);
      spawnParticles(battle.heroX + 16, getGroundY() - 22, sk.color, 10, 80);
      return;
    }
    if (alive.length === 0) return;

    const baseDmg = stats.atk * sk.mult * lvMult * stats.skillDmgMult;
    if (sk.type === 'aoe') {
      alive.forEach(en => {
        dealDamage(en, baseDmg, { color: sk.color, big: true });
        battle.vfx.push({
          type: sk.id === 's_thunder' ? 'bolt' : sk.id === 's_ice' ? 'pillar' : 'meteor',
          x: en.x + (en.isBoss ? 30 : 18),
          y: getGroundY(),
          color: sk.color,
          life: 0.42,
          maxLife: 0.42
        });
      });
      battle.shakeTime = 0.16;
      battle.shakeMag = 3.5;
    } else if (sk.type === 'gold') {
      const target = alive[0];
      dealDamage(target, baseDmg, { color: sk.color, big: true });
      const bonus = Math.round(target.gold * 1.4 * stats.goldMult);
      state.gold += bonus;
      spawnCoinBurst(target.x + 18, getGroundY() - 26, bonus);
      addDamageText(target.x + 18, getGroundY() - 72, `+${D.formatNum(bonus)}G`, '#ffd15c', true);
    } else {
      const target = alive[0];
      dealDamage(target, baseDmg, { color: sk.color, big: true });
      battle.vfx.push({ type: 'slash', x: target.x + (target.isBoss ? 24 : 16), y: getGroundY() - 24, color: sk.color, life: 0.28, maxLife: 0.28 });
    }
  }

  // ===== 戦闘シミュレーション =====
  function updateBattle(dt) {
    const stats = calculateStats();
    battle.heroMaxHp = stats.maxHp;
    if (battle.heroHp > stats.maxHp) battle.heroHp = stats.maxHp;

    // 画面揺れ・バナー減衰
    if (battle.shakeTime > 0) battle.shakeTime = Math.max(0, battle.shakeTime - dt);
    if (battle.bannerTimer > 0) battle.bannerTimer = Math.max(0, battle.bannerTimer - dt);
    if (battle.hasteTimer > 0) battle.hasteTimer = Math.max(0, battle.hasteTimer - dt);
    if (battle.atkBuffTimer > 0) battle.atkBuffTimer = Math.max(0, battle.atkBuffTimer - dt);
    if (battle.heroAtkAnim > 0) battle.heroAtkAnim = Math.max(0, battle.heroAtkAnim - dt);
    if (battle.heroHurtAnim > 0) battle.heroHurtAnim = Math.max(0, battle.heroHurtAnim - dt);

    // HP自動回復
    battle.regenAcc += stats.regen * dt;
    if (battle.regenAcc >= 1) {
      const add = Math.floor(battle.regenAcc);
      battle.regenAcc -= add;
      battle.heroHp = Math.min(stats.maxHp, battle.heroHp + add);
    }

    // 敵スポーン待機
    const alive = battle.enemies.filter(e => e.hp > 0);
    if (alive.length === 0) {
      battle.heroWalking = true;
      battle.waveSpawnDelay -= dt;
      if (battle.waveSpawnDelay <= 0) {
        spawnWave();
      }
    } else {
      const front = alive[0];
      const moving = front.x > front.targetX + 2;
      battle.heroWalking = moving;
      for (const e of alive) {
        e.bob += dt * (e.isBoss ? 3.2 : 5.5);
        if (e.hurtAnim > 0) e.hurtAnim = Math.max(0, e.hurtAnim - dt);
        if (e.x > e.targetX) {
          e.x = Math.max(e.targetX, e.x - 115 * dt);
        }
      }
    }

    // スクロール速度（集中省電力モードは穏やかに）
    const speedMult = state.settings.calmMode ? 0.55 : 1.0;
    const scrollSpd = battle.heroWalking ? 86 * speedMult : 0;
    battle.scrollX += scrollSpd * dt;
    battle.runCycle += dt * (battle.heroWalking ? 8.5 : 3.2);

    // ボス制限時間
    if (battle.isBossWave && battle.currentBoss && battle.currentBoss.hp > 0) {
      battle.bossTimer -= dt;
      if (battle.bossTimer <= 0) {
        onHeroDefeated('timeout');
        return;
      }
    }

    // 勇者の自動攻撃（勇者ランキング風の剣投擲・ダブル／トリプルアタック！）
    battle.heroAtkCd -= dt;
    if (alive.length > 0 && alive[0].x <= alive[0].targetX + 120 && battle.heroAtkCd <= 0) {
      battle.heroAtkCd = 1 / stats.aspd;
      battle.heroAtkAnim = 0.16;
      const target = alive[0];
      const wpDef = D.EQUIPMENTS.find(e => e.id === state.equippedEquip.weapon) || D.EQUIPMENTS[0];
      let shots = 1;
      if (Math.random() * 100 < stats.dbl) shots++;
      if (Math.random() * 100 < stats.tpl) shots++;
      for (let i = 0; i < shots; i++) {
        battle.projectiles.push({
          sprite: wpDef.sprite,
          x: battle.heroX + 26,
          y: getGroundY() - 28 - i * 8,
          vy: (i - (shots - 1) / 2) * 28,
          vx: 360 + i * 25,
          target,
          dmg: stats.atk,
          isSword: true,
          rot: 0
        });
      }
    }

    // 仲間の自動攻撃
    for (let i = 0; i < 4; i++) {
      const cpId = state.equippedComp[i];
      if (!cpId) continue;
      const cpDef = D.COMPANIONS.find(c => c.id === cpId);
      const ow = state.ownedComp[cpId];
      if (!cpDef || !ow) continue;
      if (battle.compAnims[i] > 0) battle.compAnims[i] = Math.max(0, battle.compAnims[i] - dt);
      battle.compCds[i] -= dt;
      if (alive.length > 0 && battle.compCds[i] <= 0) {
        battle.compCds[i] = cpDef.rate;
        battle.compAnims[i] = 0.2;
        const t = alive[i % alive.length];
        const dmg = stats.atk * cpDef.atkRatio * (1 + (ow.lv - 1) * 0.22) * stats.compAtkMult;
        const pos = getCompPos(i);
        battle.projectiles.push({
          color: D.RARITY_MAP[cpDef.rarity].color,
          x: pos.x + 18,
          y: pos.y + 10,
          vy: -15,
          vx: 300,
          target: t,
          dmg,
          isSword: false,
          size: cpDef.rarity === 'UR' || cpDef.rarity === 'SSR' ? 6 : 4
        });
      }
    }

    // スキル自動発動
    for (let i = 0; i < 4; i++) {
      const skId = state.equippedSkills[i];
      if (!skId) { battle.skillCds[i] = 0; continue; }
      const sk = D.SKILLS.find(x => x.id === skId);
      if (!sk) continue;
      battle.skillCds[i] = Math.max(0, battle.skillCds[i] - dt);
      if (battle.skillCds[i] <= 0) {
        const shouldCast = sk.type === 'heal'
          ? (battle.heroHp < stats.maxHp * 0.85 && alive.length > 0)
          : alive.length > 0;
        if (shouldCast) {
          castSkill(i);
          battle.skillCds[i] = sk.cd * stats.cdMult;
        }
      }
    }

    // 敵の攻撃
    for (const e of alive) {
      if (e.x > e.targetX + 10) continue;
      e.atkCd -= dt;
      if (e.atkCd <= 0) {
        e.atkCd = e.isBoss ? 1.65 : 1.9;
        const dmg = Math.max(1, Math.round(e.atk * (0.9 + Math.random() * 0.2)));
        battle.heroHp -= dmg;
        battle.heroHurtAnim = 0.16;
        addDamageText(battle.heroX + 16, getGroundY() - 42, `-${D.formatNum(dmg)}`, '#ff7b6b', false);
        if (battle.heroHp <= 0) {
          battle.heroHp = 0;
          onHeroDefeated('hp');
          return;
        }
      }
    }

    // 飛翔体更新
    for (let i = battle.projectiles.length - 1; i >= 0; i--) {
      const p = battle.projectiles[i];
      const tgt = p.target && p.target.hp > 0 ? p.target : battle.enemies.find(e => e.hp > 0);
      if (!tgt) {
        battle.projectiles.splice(i, 1);
        continue;
      }
      const tx = tgt.x + (tgt.isBoss ? 26 : 16);
      const ty = getGroundY() - (tgt.isBoss ? 32 : 18);
      const dx = tx - p.x;
      const dy = ty - p.y;
      const dist = Math.hypot(dx, dy);
      const spd = p.vx;
      if (dist < 18) {
        dealDamage(tgt, p.dmg, { color: p.color });
        battle.projectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * spd * dt;
        p.y += (dy / dist) * spd * dt;
        p.rot = (p.rot || 0) + dt * 18;
      }
    }

    // ドロップコイン物理
    for (let i = battle.coins.length - 1; i >= 0; i--) {
      const c = battle.coins[i];
      c.life -= dt;
      if (c.life < 0.45) c.magnet = true;
      if (c.magnet) {
        const dx = battle.heroX + 14 - c.x;
        const dy = getGroundY() - 22 - c.y;
        c.x += dx * Math.min(1, dt * 11);
        c.y += dy * Math.min(1, dt * 11);
      } else {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vy += 310 * dt;
        if (c.y > getGroundY() - 8) {
          c.y = getGroundY() - 8;
          c.vy *= -0.45;
          c.vx *= 0.7;
        }
      }
      if (c.life <= 0) battle.coins.splice(i, 1);
    }

    // ダメージテキスト
    for (let i = battle.texts.length - 1; i >= 0; i--) {
      const t = battle.texts[i];
      t.y += t.vy * dt;
      t.vy *= 0.92;
      t.life -= dt;
      if (t.life <= 0) battle.texts.splice(i, 1);
    }

    // パーティクル
    for (let i = battle.particles.length - 1; i >= 0; i--) {
      const pt = battle.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 200 * dt;
      pt.life -= dt;
      if (pt.life <= 0) battle.particles.splice(i, 1);
    }

    // スキルVFX
    for (let i = battle.vfx.length - 1; i >= 0; i--) {
      battle.vfx[i].life -= dt;
      if (battle.vfx[i].life <= 0) battle.vfx.splice(i, 1);
    }
  }

  function getCompPos(slotIdx) {
    const gy = getGroundY();
    const offsets = [
      { dx: -40, dy: 0 },
      { dx: -74, dy: -4 },
      { dx: -26, dy: -36 },
      { dx: -64, dy: -38 }
    ];
    const o = offsets[slotIdx] || offsets[0];
    const bob = Math.abs(Math.sin(battle.runCycle + slotIdx * 1.1)) * (battle.heroWalking ? 4 : 2);
    return { x: Math.max(8, battle.heroX + o.dx), y: gy - 26 + o.dy - bob };
  }

  // ===== ドット絵横スクロール描画 =====
  function render() {
    const canvas = battle.canvas;
    const ctx = battle.ctx;
    if (!canvas || !ctx) return;

    const W = battle.width;
    const H = battle.height;
    const gy = getGroundY();
    const biome = getCurrentBiome();

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // マイクロスクリーンシェイク
    if (battle.shakeTime > 0 && !state.settings.calmMode) {
      const mag = battle.shakeMag;
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // 1. レトロバンド状スカイ
    const bands = 6;
    for (let i = 0; i < bands; i++) {
      ctx.fillStyle = i < 2 ? biome.skyTop : i < 4 ? mixHex(biome.skyTop, biome.skyBot, 0.5) : biome.skyBot;
      ctx.fillRect(0, Math.floor((gy * i) / bands), W, Math.ceil(gy / bands) + 1);
    }

    // 太陽/月ドット
    const orbX = Math.floor(W * 0.78);
    const orbY = Math.floor(H * 0.22);
    ctx.fillStyle = biome.id === 'forest' ? '#e8f0ff' : biome.id === 'volcano' ? '#ff8b4a' : '#ffe696';
    ctx.fillRect(orbX - 14, orbY - 14, 28, 28);
    ctx.fillRect(orbX - 18, orbY - 10, 36, 20);
    ctx.fillRect(orbX - 10, orbY - 18, 20, 36);

    // 星空（月夜/火山）
    if (biome.id === 'forest' || biome.id === 'volcano') {
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 18; i++) {
        const sx = (i * 97 + Math.floor(battle.scrollX * 0.03)) % W;
        const sy = (i * 37) % Math.max(40, gy - 60);
        ctx.fillRect(W - sx, sy, i % 3 === 0 ? 3 : 2, i % 3 === 0 ? 3 : 2);
      }
    }

    // 2. ドット雲（遠景）
    ctx.fillStyle = biome.id === 'forest' ? 'rgba(180,205,240,0.2)' : 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 5; i++) {
      const cw = 48 + (i % 2) * 20;
      const cx = ((i * 185 - battle.scrollX * 0.08) % (W + 120) + (W + 120)) % (W + 120) - 60;
      const cy = 22 + (i % 3) * 20;
      ctx.fillRect(Math.floor(cx), cy, cw, 10);
      ctx.fillRect(Math.floor(cx + 10), cy - 8, cw - 20, 8);
    }

    // 3. 遠景の山脈（パララックス 0.16x）
    ctx.fillStyle = biome.farMtn;
    const mSpan = 140;
    const mStart = -((battle.scrollX * 0.16) % mSpan);
    for (let x = mStart - mSpan; x < W + mSpan; x += mSpan) {
      const px = Math.floor(x);
      ctx.fillRect(px + 20, gy - 68, 100, 68);
      ctx.fillRect(px + 38, gy - 84, 64, 16);
      ctx.fillRect(px + 54, gy - 96, 32, 12);
    }

    // 4. 中景の丘と木/遺跡/松明（パララックス 0.42x）
    ctx.fillStyle = biome.midHill;
    const hSpan = 120;
    const hStart = -((battle.scrollX * 0.42) % hSpan);
    for (let x = hStart - hSpan; x < W + hSpan; x += hSpan) {
      const px = Math.floor(x);
      ctx.fillRect(px, gy - 26, 98, 26);
      ctx.fillRect(px + 16, gy - 36, 66, 10);
      // バイオーム別ドット背景オブジェクト
      const tx = px + 44;
      if (biome.prop === 'tree' || biome.prop === 'pine') {
        ctx.fillStyle = '#5c3c24';
        ctx.fillRect(tx, gy - 44, 8, 22);
        ctx.fillStyle = biome.prop === 'pine' ? '#416970' : '#2f7045';
        ctx.fillRect(tx - 12, gy - 64, 32, 22);
        ctx.fillRect(tx - 6, gy - 76, 20, 12);
      } else if (biome.prop === 'torch') {
        ctx.fillStyle = '#3d3538';
        ctx.fillRect(tx, gy - 48, 8, 26);
        ctx.fillStyle = (Math.floor(performance.now() / 160) % 2 === 0) ? '#ff9d3b' : '#ffe066';
        ctx.fillRect(tx - 2, gy - 58, 12, 10);
      } else {
        ctx.fillStyle = '#6c7380';
        ctx.fillRect(tx - 4, gy - 60, 14, 38);
        ctx.fillRect(tx - 8, gy - 64, 22, 6);
      }
      ctx.fillStyle = biome.midHill;
    }

    // 5. 地面タイル（パララックス 1.0x）
    ctx.fillStyle = biome.ground;
    ctx.fillRect(0, gy, W, 12);
    ctx.fillStyle = biome.dirt;
    ctx.fillRect(0, gy + 12, W, H - gy);
    // 地面のドット模様
    const tile = 24;
    const tOff = -(Math.floor(battle.scrollX) % tile);
    for (let x = tOff; x < W + tile; x += tile) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(x, gy + 12, tile - 2, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x + 2, gy + 2, 8, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x + 6, gy + 24, 10, 6);
      ctx.fillRect(x + 14, gy + 36, 8, 4);
    }

    // 6. 仲間描画
    for (let i = 3; i >= 0; i--) {
      const cpId = state.equippedComp[i];
      if (!cpId) continue;
      const cpDef = D.COMPANIONS.find(c => c.id === cpId);
      if (!cpDef) continue;
      const p = getCompPos(i);
      const lunge = battle.compAnims[i] > 0 ? 8 : 0;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(Math.floor(p.x + 4), gy - 2, 20, 5);
      S.draw(ctx, cpDef.sprite, p.x + lunge, p.y, 2);
    }

    // 7. 勇者描画
    const heroBob = battle.heroWalking ? Math.abs(Math.sin(battle.runCycle)) * 4 : Math.sin(battle.runCycle) * 1.5;
    const hFrame = battle.heroAtkAnim > 0 ? 'hero_atk' : (Math.floor(battle.runCycle) % 2 === 0 ? 'hero_1' : 'hero_2');
    const hx = battle.heroX;
    const hy = gy - 44 - heroBob;

    // 接地シャドウ
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(Math.floor(hx + 8), gy - 2, 30, 6);

    // 加速バフオーラ
    if (battle.hasteTimer > 0) {
      ctx.fillStyle = 'rgba(245, 199, 71, 0.25)';
      ctx.fillRect(hx + 4, hy + 2, 40, 42);
    }
    S.draw(ctx, hFrame, hx, hy, 2.8);
    // 装備武器アイコンを勇者の横に構える
    const wp = D.EQUIPMENTS.find(e => e.id === state.equippedEquip.weapon);
    if (wp) {
      const swing = battle.heroAtkAnim > 0 ? 10 : 0;
      S.draw(ctx, wp.sprite, hx + 28 + swing, hy + 8, 1.8);
    }
    if (battle.heroHurtAnim > 0) {
      ctx.fillStyle = 'rgba(224,79,79,0.45)';
      ctx.fillRect(hx + 6, hy + 4, 34, 36);
    }

    // 8. 敵 & 魔王描画
    for (const e of battle.enemies) {
      if (e.hp <= 0) continue;
      const sprW = e.isBoss ? 20 * e.scale : 14 * e.scale;
      const sprH = e.isBoss ? 20 * e.scale : 14 * e.scale;
      const bobY = Math.abs(Math.sin(e.bob)) * (e.isBoss ? 4 : 5);
      const ex = Math.floor(e.x);
      const ey = Math.floor(gy - sprH + 4 - bobY);

      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(ex + 6, gy - 2, sprW - 12, e.isBoss ? 8 : 5);

      S.draw(ctx, e.sprite, ex, ey, e.scale, true);
      if (e.hurtAnim > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(ex + 6, ey + 6, sprW - 12, sprH - 12);
      }

      // 通常敵HPバー
      if (!e.isBoss) {
        const bw = 36;
        const bx = ex + (sprW - bw) / 2;
        const by = ey - 8;
        ctx.fillStyle = '#181a21';
        ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
        ctx.fillStyle = '#e05353';
        ctx.fillRect(bx, by, Math.max(0, Math.round(bw * (e.hp / e.maxHp))), 4);
      }
    }

    // 9. コイン描画
    for (const c of battle.coins) {
      S.draw(ctx, 'coin', c.x - 6, c.y - 6, 1.3);
    }

    // 10. 飛翔体（剣・仲間弾）
    for (const p of battle.projectiles) {
      if (p.isSword) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        S.draw(ctx, p.sprite, -10, -10, 1.8);
        ctx.restore();
      } else {
        ctx.fillStyle = '#181a21';
        ctx.fillRect(p.x - p.size - 1, p.y - p.size - 1, p.size * 2 + 2, p.size * 2 + 2);
        ctx.fillStyle = p.color || '#63d2ff';
        ctx.fillRect(p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
      }
    }

    // 11. スキルVFX
    for (const v of battle.vfx) {
      const a = Math.max(0, v.life / v.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      if (v.type === 'bolt') {
        ctx.fillStyle = v.color;
        ctx.fillRect(v.x - 6, 0, 12, v.y);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(v.x - 2, 0, 4, v.y);
      } else if (v.type === 'pillar') {
        ctx.fillStyle = v.color;
        ctx.fillRect(v.x - 14, v.y - 110 * a, 28, 110 * a);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(v.x - 6, v.y - 110 * a, 12, 110 * a);
      } else if (v.type === 'meteor') {
        const py = v.y - 120 * a;
        ctx.fillStyle = v.color;
        ctx.fillRect(v.x - 14, py - 24, 28, 28);
        ctx.fillStyle = '#ffe680';
        ctx.fillRect(v.x - 8, py - 18, 16, 16);
      } else if (v.type === 'slash') {
        ctx.fillStyle = v.color;
        ctx.fillRect(v.x - 24, v.y - 4, 48, 8);
        ctx.fillRect(v.x - 14, v.y - 14, 28, 6);
      } else if (v.type === 'ring') {
        ctx.strokeStyle = v.color;
        ctx.lineWidth = 4;
        const r = 18 + (1 - a) * 32;
        ctx.strokeRect(v.x - r, v.y - r * 0.5, r * 2, r);
      }
      ctx.restore();
    }

    // 12. パーティクル
    for (const pt of battle.particles) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.floor(pt.x), Math.floor(pt.y), pt.size, pt.size);
    }

    // 13. ダメージ数値
    ctx.textAlign = 'center';
    for (const t of battle.texts) {
      const a = Math.min(1, t.life / (t.maxLife * 0.45));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = t.big ? 'bold 16px "DotGothic16", monospace' : 'bold 12px "DotGothic16", monospace';
      ctx.fillStyle = '#181a21';
      ctx.fillText(t.text, Math.floor(t.x) + 1.5, Math.floor(t.y) + 1.5);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, Math.floor(t.x), Math.floor(t.y));
      ctx.restore();
    }

    // 14. 勇者頭上HPバー（コンパクト）
    const hbw = 44;
    const hbx = hx + 2;
    const hby = gy - 54;
    ctx.fillStyle = '#181a21';
    ctx.fillRect(hbx - 1, hby - 1, hbw + 2, 7);
    const hpRatio = Math.max(0, Math.min(1, battle.heroHp / Math.max(1, battle.heroMaxHp)));
    ctx.fillStyle = hpRatio > 0.35 ? '#38b87c' : '#e05353';
    ctx.fillRect(hbx, hby, Math.round(hbw * hpRatio), 5);

    // 15. イベントバナー（魔王出現・クリア・敗北周回）
    if (battle.bannerTimer > 0 && battle.bannerText) {
      ctx.save();
      const a = Math.min(1, battle.bannerTimer * 2);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(20, 23, 30, 0.88)';
      ctx.fillRect(W / 2 - 140, 18, 280, 32);
      ctx.strokeStyle = battle.bannerColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 140, 18, 280, 32);
      ctx.font = 'bold 14px "DotGothic16", monospace';
      ctx.fillStyle = battle.bannerColor;
      ctx.textAlign = 'center';
      ctx.fillText(battle.bannerText, W / 2, 39);
      ctx.restore();
    }

    ctx.restore();
  }

  function mixHex(a, b, t) {
    const ah = parseInt(a.slice(1), 16), bh = parseInt(b.slice(1), 16);
    const ar = (ah >> 16) & 255, ag = (ah >> 8) & 255, ab = ah & 255;
    const br = (bh >> 16) & 255, bg = (bh >> 8) & 255, bb = bh & 255;
    const rr = Math.round(ar + (br - ar) * t);
    const rg = Math.round(ag + (bg - ag) * t);
    const rb = Math.round(ab + (bb - ab) * t);
    return `rgb(${rr},${rg},${rb})`;
  }

  // ===== ストリーク・休息シールド・実績バッジ =====
  function ensureStreakWeek() {
    if (!isPlainObject(state.stats.streak)) {
      state.stats.streak = { count: 0, lastAchievedDate: null, shieldWeek: currentWeekKey(), shieldUsed: false };
    }
    const wk = currentWeekKey();
    if (state.stats.streak.shieldWeek !== wk) {
      state.stats.streak.shieldWeek = wk;
      state.stats.streak.shieldUsed = false;
    }
  }

  function evaluateStreakRollover() {
    ensureStreakWeek();
    const st = state.stats.streak;
    if (!st.lastAchievedDate || st.count <= 0) return;
    const today = todayStr();
    const yesterday = dateStrFromOffset(-1);
    const twoDaysAgo = dateStrFromOffset(-2);
    if (st.lastAchievedDate === today || st.lastAchievedDate === yesterday) return;
    // 1日だけ空いていて今週の休息シールド未使用なら自動保護
    if (st.lastAchievedDate === twoDaysAgo && !st.shieldUsed) {
      st.shieldUsed = true;
      st.lastAchievedDate = yesterday;
      return;
    }
    st.count = 0;
  }

  function updateStreakOnFocus() {
    evaluateStreakRollover();
    const goal = Math.max(5, Number(state.settings.dailyGoalMinutes) || 60);
    const today = todayStr();
    const todayM = Number(state.stats.todayMinutes) || 0;
    const st = state.stats.streak;
    if (todayM >= goal && st.lastAchievedDate !== today) {
      const yesterday = dateStrFromOffset(-1);
      if (st.lastAchievedDate === yesterday) st.count = (st.count || 0) + 1;
      else st.count = 1;
      st.lastAchievedDate = today;
      showBanner(`🔥 デイリー目標達成！${st.count}日連続！`, '#f0b429', 2.8);
    }
  }

  function unlockBadge(badgeId) {
    if (!isPlainObject(state.stats.unlockedBadges)) state.stats.unlockedBadges = {};
    if (state.stats.unlockedBadges[badgeId]) return false;
    state.stats.unlockedBadges[badgeId] = new Date().toISOString();
    const def = ACHIEVEMENTS.find(a => a.id === badgeId);
    if (def) notifyUI('badgeUnlocked', def);
    return true;
  }

  function checkAchievements(hour = new Date().getHours()) {
    if (hour < 9) unlockBadge('early_bird');
    if (hour >= 22) unlockBadge('night_owl');
    if ((state.stats.streak?.count || 0) >= 3) unlockBadge('streak_3');
    if ((state.stats.streak?.count || 0) >= 7) unlockBadge('streak_7');
    if ((state.stats.noCancelStreak || 0) >= 5) unlockBadge('no_cancel_5');
    if ((state.stats.todayMinutes || 0) >= 120) unlockBadge('day_120');
    if ((state.stats.completedSessions || 0) >= 10) unlockBadge('sessions_10');
    if ((state.stats.totalTasksDone || 0) >= 10) unlockBadge('tasks_10');
  }

  function canUseShield() {
    ensureStreakWeek();
    return !state.stats.streak.shieldUsed && state.stats.streak.count > 0 && state.stats.streak.lastAchievedDate !== todayStr();
  }

  function useRestShield() {
    if (!canUseShield()) return false;
    state.stats.streak.shieldUsed = true;
    state.stats.streak.lastAchievedDate = todayStr();
    FX.upgrade();
    save();
    notifyUI('streak');
    return true;
  }

  // ===== 日次・作業別・時間帯ログ & CSV出力 =====
  function recordFocusLog(minutes, dungeonName = '', kind = 'complete', memo = '') {
    const m = Math.max(0, Math.round(minutes * 10) / 10);
    if (m <= 0) return;
    const now = new Date();
    const td = todayStr();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (state.stats.todayDate !== td) {
      state.stats.todayDate = td;
      state.stats.todayMinutes = 0;
    }
    state.stats.todayMinutes = Math.round((state.stats.todayMinutes + m) * 10) / 10;
    state.stats.totalFocusMinutes = Math.round((state.stats.totalFocusMinutes + m) * 10) / 10;
    if (!isPlainObject(state.stats.dailyLogs)) state.stats.dailyLogs = {};
    state.stats.dailyLogs[td] = Math.round(((Number(state.stats.dailyLogs[td]) || 0) + m) * 10) / 10;
    const dKeys = Object.keys(state.stats.dailyLogs).sort();
    while (dKeys.length > 120) delete state.stats.dailyLogs[dKeys.shift()];

    const wName = String(dungeonName || state.dungeon.baseName || '作業').trim().slice(0, 24) || '作業';
    if (!isPlainObject(state.stats.workLogs)) state.stats.workLogs = {};
    state.stats.workLogs[wName] = Math.round(((Number(state.stats.workLogs[wName]) || 0) + m) * 10) / 10;

    // 時間帯ヒートマップ
    if (!isPlainObject(state.stats.hourlyLogs)) state.stats.hourlyLogs = {};
    const hKey = String(now.getHours());
    state.stats.hourlyLogs[hKey] = Math.round(((Number(state.stats.hourlyLogs[hKey]) || 0) + m) * 10) / 10;

    // CSV出力用セッションログ
    const doneTasks = Array.isArray(state.dungeon.subtasks)
      ? state.dungeon.subtasks.filter(t => t.done).length
      : 0;
    if (!Array.isArray(state.stats.sessionLogs)) state.stats.sessionLogs = [];
    state.stats.sessionLogs.unshift({
      date: td,
      time: timeStr,
      dungeon: wName,
      kind,
      minutes: m,
      completedTasks: doneTasks,
      memo: safeStr(memo, 80)
    });
    if (state.stats.sessionLogs.length > 500) state.stats.sessionLogs.length = 500;

    state.stats.minutesSinceExport = Math.round(((Number(state.stats.minutesSinceExport) || 0) + m) * 10) / 10;
    updateStreakOnFocus();
    checkAchievements(now.getHours());
  }

  function setNextMemo(text) {
    const clean = safeStr(text, 80);
    state.stats.nextMemo = clean;
    if (Array.isArray(state.stats.sessionLogs) && state.stats.sessionLogs.length > 0 && clean) {
      state.stats.sessionLogs[0].memo = clean;
    }
    save();
    notifyUI('memo');
  }

  function csvCell(val) {
    let s = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function exportLogsCSV() {
    const header = ['日付', '時刻', 'ダンジョン名', '種別', '集中分数', '完了タスク数', 'ひとことメモ'];
    const rows = [header.map(csvCell).join(',')];
    const logs = Array.isArray(state.stats.sessionLogs) ? state.stats.sessionLogs : [];
    if (logs.length > 0) {
      for (const l of logs) {
        rows.push([
          l.date,
          l.time || '',
          l.dungeon || '',
          l.kind === 'cancel' ? '中断' : '完了',
          l.minutes,
          l.completedTasks || 0,
          l.memo || ''
        ].map(csvCell).join(','));
      }
    } else {
      for (const [d, m] of Object.entries(state.stats.dailyLogs || {}).sort()) {
        rows.push([d, '', '（日次集計）', '集計', m, 0, ''].map(csvCell).join(','));
      }
    }
    return '\uFEFF' + rows.join('\r\n');
  }

  // ===== 定型業務テンプレート管理 =====
  function saveCurrentAsTemplate(customName = '') {
    const name = safeStr(customName || state.dungeon.baseName, 24);
    if (!name) return null;
    if (!Array.isArray(state.templates)) state.templates = [];
    const subtasks = (Array.isArray(state.dungeon.subtasks) ? state.dungeon.subtasks : [])
      .map(t => safeStr(t.text, 40)).filter(Boolean).slice(0, 10);
    const existing = state.templates.find(t => t.name === name);
    if (existing) {
      existing.subtasks = subtasks;
      save();
      notifyUI('template');
      return existing;
    }
    const tpl = {
      id: 'tpl_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      name,
      subtasks
    };
    state.templates.unshift(tpl);
    if (state.templates.length > 20) state.templates.length = 20;
    save();
    notifyUI('template');
    return tpl;
  }

  function deleteTemplate(id) {
    if (!Array.isArray(state.templates)) return;
    state.templates = state.templates.filter(t => t.id !== id);
    save();
    notifyUI('template');
  }

  function applyTemplate(id, savePrevTrophy = true) {
    if (!Array.isArray(state.templates)) return null;
    const tpl = state.templates.find(t => t.id === id);
    if (!tpl) return null;
    const awarded = startNewDungeon(tpl.name, savePrevTrophy);
    state.dungeon.subtasks = (tpl.subtasks || []).slice(0, 10).map((text, idx) => ({
      id: 'st_' + Date.now() + '_' + idx,
      text: safeStr(text, 40),
      done: false,
      rewarded: false
    }));
    save();
    notifyUI('subtask');
    return { tpl, awarded };
  }

  function getRecentDailyLogs(days = 7) {
    const out = [];
    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = `${d.getMonth() + 1}/${d.getDate()}`;
      out.push({ date: key, label, minutes: Math.round(Number(state.stats.dailyLogs?.[key]) || 0) });
    }
    return out;
  }

  function shouldRemindBackup() {
    return (Number(state.stats.sessionsSinceExport) || 0) >= 5 ||
           (Number(state.stats.minutesSinceExport) || 0) >= 120;
  }

  // ===== 集中タイマー・休憩タイマー（Date.nowベース＋独立タイマーで定刻通知） =====
  function sendDesktopNotification(title, body, onClickEvent = 'openGachaTab') {
    if (!state.settings.notifications || !('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      const n = new Notification(title, { body });
      n.onclick = () => {
        try { window.focus(); } catch (_) {}
        if (onClickEvent) notifyUI(onClickEvent);
        n.close();
      };
    } catch (_) {}
  }

  function checkTimerCompletion() {
    if (!state.timer.running || state.timer.paused) return false;
    if (Date.now() >= state.timer.endAt) {
      const mode = state.timer.mode || 'focus';
      const minutes = Math.max(1, Math.round((state.timer.durationSec / 60) * 10) / 10);
      state.timer.running = false;
      state.timer.paused = false;
      state.timer.pausedRemainingMs = 0;
      state.timer.endAt = 0;

      if (mode === 'break') {
        state.timer.mode = 'focus';
        FX.timerComplete();
        showBanner('休憩終了！次の集中へ出発しよう', '#4db8e8', 3.4);
        sendDesktopNotification(
          '休憩タイマー終了！',
          'リフレッシュできましたか？クリックして次の集中を始めましょう。',
          'focusPrompt'
        );
        save();
        notifyUI('breakComplete', { minutes });
        return true;
      }

      const reward = D.getKeysForMinutes(minutes);
      state.gachaKeys += reward.keys;
      state.sp += reward.sp;
      state.dungeon.focusMinutes = Math.round((state.dungeon.focusMinutes + minutes) * 10) / 10;
      state.stats.completedSessions++;
      state.stats.noCancelStreak = (Number(state.stats.noCancelStreak) || 0) + 1;
      state.stats.sessionsSinceExport = (Number(state.stats.sessionsSinceExport) || 0) + 1;
      recordFocusLog(minutes, state.dungeon.baseName, 'complete', '');

      FX.timerComplete();
      showBanner(`集中完了！ 召喚キー+${reward.keys} SP+${reward.sp}`, '#38b87c', 3.4);
      sendDesktopNotification(
        '勇者タイマー完了！',
        `お疲れさまでした！召喚キー +${reward.keys}本・SP +${reward.sp} を獲得。クリックでガチャへ！`,
        'openGachaTab'
      );

      if (state.settings.autoBreak) {
        startBreakTimer(5, true);
      } else {
        save();
      }
      notifyUI('timerComplete', {
        minutes,
        keys: reward.keys,
        sp: reward.sp,
        autoBreakStarted: Boolean(state.settings.autoBreak)
      });
      return true;
    }
    return false;
  }

  function startTimer(minutes) {
    const m = Math.max(1, Math.min(240, Math.round(Number(minutes) || 25)));
    state.timer.running = true;
    state.timer.paused = false;
    state.timer.pausedRemainingMs = 0;
    state.timer.mode = 'focus';
    state.timer.presetMinutes = m;
    state.timer.durationSec = m * 60;
    state.timer.startedAt = Date.now();
    state.timer.endAt = Date.now() + m * 60 * 1000;
    FX.timerStart();
    save();
    notifyUI('timer');
  }

  function startBreakTimer(minutes = 5, silent = false) {
    const m = Math.max(1, Math.min(60, Math.round(Number(minutes) || 5)));
    state.timer.running = true;
    state.timer.paused = false;
    state.timer.pausedRemainingMs = 0;
    state.timer.mode = 'break';
    state.timer.durationSec = m * 60;
    state.timer.startedAt = Date.now();
    state.timer.endAt = Date.now() + m * 60 * 1000;
    if (!silent) FX.timerStart();
    save();
    notifyUI('timer');
  }

  function pauseTimer() {
    if (!state.timer.running || state.timer.paused) return false;
    state.timer.paused = true;
    state.timer.pausedRemainingMs = Math.max(1000, state.timer.endAt - Date.now());
    state.timer.endAt = 0;
    FX.click();
    save();
    notifyUI('timer');
    return true;
  }

  function resumeTimer() {
    if (!state.timer.running || !state.timer.paused) return false;
    const rem = Math.max(1000, Number(state.timer.pausedRemainingMs) || 1000);
    state.timer.paused = false;
    state.timer.pausedRemainingMs = 0;
    state.timer.endAt = Date.now() + rem;
    FX.click();
    save();
    notifyUI('timer');
    return true;
  }

  function togglePauseTimer() {
    if (!state.timer.running) return false;
    return state.timer.paused ? resumeTimer() : pauseTimer();
  }

  function getTimerRemainingSec() {
    if (!state.timer.running) return 0;
    if (state.timer.paused) return Math.max(0, Math.ceil((Number(state.timer.pausedRemainingMs) || 0) / 1000));
    return Math.max(0, Math.ceil((state.timer.endAt - Date.now()) / 1000));
  }

  function getTimerElapsedMinutes() {
    if (!state.timer.running) return 0;
    const remSec = getTimerRemainingSec();
    return Math.max(0, (state.timer.durationSec - remSec) / 60);
  }

  function getCancelPartialReward() {
    if (!state.timer.running || state.timer.mode !== 'focus') return { minutes: 0, keys: 0, sp: 0 };
    const elapsedMin = Math.floor(getTimerElapsedMinutes());
    if (elapsedMin < 1) return { minutes: 0, keys: 0, sp: 0 };
    const full = D.getKeysForMinutes(elapsedMin);
    return {
      minutes: elapsedMin,
      keys: Math.max(1, Math.floor(full.keys * 0.5)),
      sp: Math.floor(full.sp * 0.5)
    };
  }

  function cancelTimer(grantPartial = false) {
    if (!state.timer.running) return null;
    const partial = grantPartial ? getCancelPartialReward() : { minutes: 0, keys: 0, sp: 0 };
    state.timer.running = false;
    state.timer.paused = false;
    state.timer.pausedRemainingMs = 0;
    state.timer.endAt = 0;
    state.timer.mode = 'focus';
    if (partial.minutes > 0) {
      state.stats.noCancelStreak = 0;
      state.gachaKeys += partial.keys;
      state.sp += partial.sp;
      state.dungeon.focusMinutes = Math.round((state.dungeon.focusMinutes + partial.minutes) * 10) / 10;
      recordFocusLog(partial.minutes, state.dungeon.baseName, 'cancel', '');
      showBanner(`中断（端数報酬）：キー+${partial.keys} SP+${partial.sp}`, '#f0b429', 2.4);
    }
    save();
    notifyUI('timer');
    return partial;
  }

  // ===== サブタスク（ToDo）管理 =====
  function addSubtask(rawText) {
    const text = String(rawText || '').trim().slice(0, 40);
    if (!text) return null;
    if (!Array.isArray(state.dungeon.subtasks)) state.dungeon.subtasks = [];
    if (state.dungeon.subtasks.length >= 10) return null;
    const task = {
      id: 'st_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      text,
      done: false,
      rewarded: false
    };
    state.dungeon.subtasks.push(task);
    save();
    notifyUI('subtask');
    return task;
  }

  function toggleSubtask(id) {
    if (!Array.isArray(state.dungeon.subtasks)) return null;
    const task = state.dungeon.subtasks.find(t => t.id === id);
    if (!task) return null;
    task.done = !task.done;
    let reward = null;
    if (task.done && !task.rewarded) {
      task.rewarded = true;
      state.stats.totalTasksDone = (Number(state.stats.totalTasksDone) || 0) + 1;
      checkAchievements();
      const eStat = getEnemyStats(state.dungeon.clearCount, Math.min(9, state.dungeon.wave));
      const goldBonus = Math.max(20, Math.round(eStat.gold * 2));
      const expBonus = Math.max(15, Math.round(eStat.exp * 2));
      state.gold += goldBonus;
      gainExp(expBonus);
      spawnCoinBurst(battle.heroX + 20, getGroundY() - 36, goldBonus);
      spawnParticles(battle.heroX + 18, getGroundY() - 28, '#52e09c', 12, 95);
      addDamageText(battle.heroX + 18, getGroundY() - 62, `TASK +${D.formatNum(goldBonus)}G`, '#52e09c', true);
      showBanner(`タスク完了！ +${D.formatNum(goldBonus)}G / EXP+${D.formatNum(expBonus)}`, '#38b87c', 2.2);
      FX.levelUp();
      reward = { gold: goldBonus, exp: expBonus };
    } else {
      FX.click();
    }
    save();
    notifyUI('subtask', reward);
    return reward;
  }

  function deleteSubtask(id) {
    if (!Array.isArray(state.dungeon.subtasks)) return;
    state.dungeon.subtasks = state.dungeon.subtasks.filter(t => t.id !== id);
    FX.click();
    save();
    notifyUI('subtask');
  }

  // ===== 厳格ガチャ判定＆実行 =====
  function canPullGacha() {
    const focusRunning = state.timer.running && state.timer.mode === 'focus';
    return !focusRunning && state.gachaKeys > 0;
  }

  function getGachaLockReason() {
    if (state.timer.running && state.timer.mode === 'focus') {
      return 'timer_running';
    }
    if (state.gachaKeys <= 0) {
      return 'no_keys';
    }
    return null;
  }

  function pullGacha(category, count) {
    if (!canPullGacha()) return { ok: false, reason: getGachaLockReason() };
    const n = Math.min(count, state.gachaKeys);
    if (n <= 0) return { ok: false, reason: 'no_keys' };

    const gObj = state.gacha[category];
    const poolAll = category === 'equip' ? D.EQUIPMENTS : category === 'skill' ? D.SKILLS : D.COMPANIONS;
    const ownedMap = category === 'equip' ? state.ownedEquip : category === 'skill' ? state.ownedSkills : state.ownedComp;

    state.gachaKeys -= n;
    state.stats.totalGachaPulls += n;

    const results = [];
    let bestRarityIdx = 0;
    let leveledUp = false;

    for (let i = 0; i < n; i++) {
      const rates = D.getGachaRates(gObj.lv);
      let roll = Math.random() * 100;
      let rarityId = 'N';
      for (const r of rates) {
        roll -= r.pct;
        if (roll <= 0) { rarityId = r.id; break; }
      }
      const candidates = poolAll.filter(x => x.rarity === rarityId);
      const picked = candidates[Math.floor(Math.random() * candidates.length)] || poolAll[0];
      const isNew = !ownedMap[picked.id];
      if (isNew) {
        ownedMap[picked.id] = { lv: 1, copies: 0 };
      } else {
        ownedMap[picked.id].copies += 1;
      }
      const rIdx = D.RARITIES.findIndex(r => r.id === picked.rarity);
      if (rIdx > bestRarityIdx) bestRarityIdx = rIdx;
      results.push({ item: picked, isNew });

      gObj.exp += 1;
      while (gObj.exp >= D.getGachaExpRequired(gObj.lv) && gObj.lv < 20) {
        gObj.exp -= D.getGachaExpRequired(gObj.lv);
        gObj.lv++;
        leveledUp = true;
      }
    }

    if (bestRarityIdx >= 3) FX.gachaRare();
    else FX.gachaOpen();

    save();
    notifyUI('gacha');
    return { ok: true, results, leveledUp, newLv: gObj.lv, category };
  }

  // ===== 強化・合成・編成 =====
  function buyStatus(statId, mode = 1) {
    const def = D.STATUS_UPGRADES.find(s => s.id === statId);
    if (!def) return 0;
    const cur = state.statusLv[statId] || 1;
    let count = 0;
    if (mode === 'MAX') {
      while (cur + count < def.maxLv && count < 100) {
        const c = getStatusCost(statId, cur + count);
        if (state.gold < c) break;
        state.gold -= c;
        count++;
      }
    } else {
      const target = Math.min(mode, def.maxLv - cur);
      for (let i = 0; i < target; i++) {
        const c = getStatusCost(statId, cur + count);
        if (state.gold < c) break;
        state.gold -= c;
        count++;
      }
    }
    if (count > 0) {
      state.statusLv[statId] = cur + count;
      FX.upgrade();
      saveDebounced();
      notifyUI('status');
    }
    return count;
  }

  function getSkillSpEnhanceCost(rarity, lv) {
    // スキル強化はSPのみ（Lv1→2: 1SP, Lv3→4: 2SP ...）
    return Math.max(1, 1 + Math.floor((lv - 1) / 2));
  }

  function enhanceSkillWithSp(itemId) {
    const def = D.SKILLS.find(x => x.id === itemId);
    const ow = state.ownedSkills[itemId];
    if (!def || !ow) return false;
    const cost = getSkillSpEnhanceCost(def.rarity, ow.lv);
    if (state.sp < cost) return false;
    state.sp -= cost;
    ow.lv++;
    FX.upgrade();
    saveDebounced();
    notifyUI('inventory');
    return true;
  }

  function enhanceItemGold(category, itemId) {
    if (category === 'skill') return false; // スキル強化はSPのみ
    const pool = category === 'equip' ? D.EQUIPMENTS : category === 'skill' ? D.SKILLS : D.COMPANIONS;
    const ownedMap = category === 'equip' ? state.ownedEquip : category === 'skill' ? state.ownedSkills : state.ownedComp;
    const def = pool.find(x => x.id === itemId);
    const ow = ownedMap[itemId];
    if (!def || !ow) return false;
    const cost = getItemGoldEnhanceCost(def.rarity, ow.lv);
    if (state.gold < cost) return false;
    state.gold -= cost;
    ow.lv++;
    FX.upgrade();
    saveDebounced();
    notifyUI('inventory');
    return true;
  }

  function mergeAll(category) {
    if (category === 'skill') return 0; // スキル強化はSPのみ
    const ownedMap = category === 'equip' ? state.ownedEquip : category === 'skill' ? state.ownedSkills : state.ownedComp;
    let totalUps = 0;
    for (const ow of Object.values(ownedMap)) {
      while (ow.copies >= getItemMergeNeed(ow.lv)) {
        ow.copies -= getItemMergeNeed(ow.lv);
        ow.lv++;
        totalUps++;
      }
    }
    if (totalUps > 0) {
      FX.levelUp();
      save();
      notifyUI('inventory');
    }
    return totalUps;
  }

  function equipBestEquip() {
    const rank = (eq) => {
      const ow = state.ownedEquip[eq.id];
      if (!ow) return -1;
      const mult = 1 + (ow.lv - 1) * 0.28;
      return ((eq.atk || 0) * 4 + (eq.hp || 0) * 0.5) * mult;
    };
    for (const slot of ['weapon', 'armor', 'acc']) {
      const candidates = D.EQUIPMENTS.filter(e => e.slot === slot && state.ownedEquip[e.id]);
      if (candidates.length === 0) continue;
      candidates.sort((a, b) => rank(b) - rank(a));
      state.equippedEquip[slot] = candidates[0].id;
    }
    FX.click();
    save();
    notifyUI('inventory');
  }

  function equipBestSkills() {
    const owned = D.SKILLS.filter(s => state.ownedSkills[s.id]);
    owned.sort((a, b) => {
      const ra = D.RARITIES.findIndex(r => r.id === a.rarity) * 100 + state.ownedSkills[a.id].lv;
      const rb = D.RARITIES.findIndex(r => r.id === b.rarity) * 100 + state.ownedSkills[b.id].lv;
      return rb - ra;
    });
    for (let i = 0; i < 4; i++) {
      state.equippedSkills[i] = owned[i] ? owned[i].id : null;
    }
    FX.click();
    save();
    notifyUI('inventory');
  }

  function equipBestComp() {
    const owned = D.COMPANIONS.filter(c => state.ownedComp[c.id]);
    owned.sort((a, b) => {
      const sa = a.atkRatio * (1 + (state.ownedComp[a.id].lv - 1) * 0.22);
      const sb = b.atkRatio * (1 + (state.ownedComp[b.id].lv - 1) * 0.22);
      return sb - sa;
    });
    for (let i = 0; i < 4; i++) {
      state.equippedComp[i] = owned[i] ? owned[i].id : null;
    }
    FX.click();
    save();
    notifyUI('inventory');
  }

  function mergeAndEquipAll() {
    const eqMerges = mergeAll('equip');
    const cpMerges = mergeAll('comp');
    equipBestEquip();
    equipBestSkills();
    equipBestComp();
    save();
    notifyUI('inventory');
    return { eqMerges, cpMerges, totalMerges: eqMerges + cpMerges };
  }

  function toggleEquipItem(id) {
    const eq = D.EQUIPMENTS.find(x => x.id === id);
    if (!eq || !state.ownedEquip[id]) return;
    state.equippedEquip[eq.slot] = id;
    FX.click();
    save();
    notifyUI('inventory');
  }

  function toggleEquipSkill(id) {
    if (!state.ownedSkills[id]) return;
    const idx = state.equippedSkills.indexOf(id);
    if (idx !== -1) {
      state.equippedSkills[idx] = null;
    } else {
      const empty = state.equippedSkills.indexOf(null);
      if (empty !== -1) state.equippedSkills[empty] = id;
      else state.equippedSkills[3] = id;
    }
    FX.click();
    save();
    notifyUI('inventory');
  }

  function toggleEquipComp(id) {
    if (!state.ownedComp[id]) return;
    const idx = state.equippedComp.indexOf(id);
    if (idx !== -1) {
      state.equippedComp[idx] = null;
    } else {
      const empty = state.equippedComp.indexOf(null);
      if (empty !== -1) state.equippedComp[empty] = id;
      else state.equippedComp[3] = id;
    }
    FX.click();
    save();
    notifyUI('inventory');
  }

  // ===== スキルツリー =====
  function canLearnTreeNode(nodeId) {
    const node = D.SKILL_TREE.find(n => n.id === nodeId);
    if (!node) return { ok: false, reason: 'invalid' };
    const lv = state.skillTree[nodeId] || 0;
    if (lv >= node.maxLv) return { ok: false, reason: 'max' };
    // 隣接（前提）ノードのいずれか（or全指定）が1以上なら解放可能
    const reqMet = node.req.length === 0 || node.req.every(rid => (state.skillTree[rid] || 0) >= 1);
    if (!reqMet) return { ok: false, reason: 'locked' };
    if (state.sp < node.cost) return { ok: false, reason: 'sp' };
    return { ok: true, reason: '' };
  }

  function learnTreeNode(nodeId) {
    const chk = canLearnTreeNode(nodeId);
    if (!chk.ok) return false;
    const node = D.SKILL_TREE.find(n => n.id === nodeId);
    state.sp -= node.cost;
    state.skillTree[nodeId] = (state.skillTree[nodeId] || 0) + 1;
    FX.upgrade();
    save();
    notifyUI('tree');
    return true;
  }

  // ===== ダンジョン設定・終了・新規開始 =====
  function startNewDungeon(rawName, savePrevTrophy = false) {
    const name = (rawName || '').trim().slice(0, 24) || 'はじまりのダンジョン';
    let awarded = null;
    if (savePrevTrophy && state.initialized && state.dungeon.baseName) {
      awarded = recordTrophy('end');
    }
    const startedAt = Date.now();
    state.initialized = true;
    state.dungeon = {
      id: makeDungeonId(startedAt),
      baseName: name,
      clearCount: 0,
      wave: 1,
      killsInWave: 0,
      farmingPrev: false,
      failedWave: null,
      focusMinutes: 0,
      startedAt,
      subtasks: []
    };
    const s = calculateStats();
    battle.heroHp = s.maxHp;
    battle.enemies = [];
    battle.currentBoss = null;
    battle.waveSpawnDelay = 0.4;
    showBanner(`${name} 突入！`, '#f0b429', 2.0);
    save();
    notifyUI('dungeon', awarded);
    return awarded;
  }

  // ===== セーブ／ロード（厳格な型・数値チェック＋XSSサニタイズ） =====
  function isPlainObject(v) {
    return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  }

  function safeNum(v, fallback = 0, min = 0, max = 1e15) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function safeInt(v, fallback = 0, min = 0, max = 1e12) {
    return Math.floor(safeNum(v, fallback, min, max));
  }

  function safeStr(v, maxLen = 64, fallback = '') {
    if (typeof v !== 'string') return fallback;
    return v.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
  }

  const VALID_EQUIP_IDS = new Set(D.EQUIPMENTS.map(x => x.id));
  const VALID_SKILL_IDS = new Set(D.SKILLS.map(x => x.id));
  const VALID_COMP_IDS = new Set(D.COMPANIONS.map(x => x.id));
  const VALID_TREE_IDS = new Set(D.SKILL_TREE.map(x => x.id));
  const VALID_SPRITES = new Set(D.DEMON_LORDS.map(x => x.sprite));

  function sanitizeOwnedMap(raw, validIds, fallbackMap) {
    const out = {};
    if (isPlainObject(raw)) {
      for (const [k, v] of Object.entries(raw)) {
        if (!validIds.has(k) || !isPlainObject(v)) continue;
        out[k] = {
          lv: safeInt(v.lv, 1, 1, 999),
          copies: safeInt(v.copies, 0, 0, 999999)
        };
      }
    }
    for (const [k, v] of Object.entries(fallbackMap)) {
      if (!out[k]) out[k] = { ...v };
    }
    return out;
  }

  function sanitizeSlotList(raw, validIds, ownedMap, len = 4, fallback = []) {
    const arr = Array.isArray(raw) ? raw.slice(0, len) : [...fallback];
    const out = [];
    for (let i = 0; i < len; i++) {
      const id = arr[i];
      if (typeof id === 'string' && validIds.has(id) && ownedMap[id] && !out.includes(id)) {
        out.push(id);
      } else {
        out.push(null);
      }
    }
    return out;
  }

  function sanitizeSubtasks(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (const t of raw.slice(0, 10)) {
      if (!isPlainObject(t)) continue;
      const text = safeStr(t.text, 40);
      if (!text) continue;
      out.push({
        id: safeStr(t.id, 40) || ('st_' + Date.now() + '_' + out.length),
        text,
        done: Boolean(t.done),
        rewarded: Boolean(t.rewarded)
      });
    }
    return out;
  }

  function sanitizeDailyLogs(raw) {
    const out = {};
    if (!isPlainObject(raw)) return out;
    const dateRe = /^\d{4}-\d{2}-\d{2}$/;
    const keys = Object.keys(raw).filter(k => dateRe.test(k)).sort().slice(-120);
    for (const k of keys) {
      out[k] = Math.round(safeNum(raw[k], 0, 0, 1440) * 10) / 10;
    }
    return out;
  }

  function sanitizeWorkLogs(raw) {
    const out = {};
    if (!isPlainObject(raw)) return out;
    for (const [k, v] of Object.entries(raw).slice(0, 200)) {
      const name = safeStr(k, 24);
      if (!name) continue;
      out[name] = Math.round(safeNum(v, 0, 0, 1e6) * 10) / 10;
    }
    return out;
  }

  function sanitizeTrophies(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (const t of raw.slice(0, 100)) {
      if (!isPlainObject(t)) continue;
      const tree = {};
      if (isPlainObject(t.skillTree)) {
        for (const [nid, nlv] of Object.entries(t.skillTree)) {
          if (VALID_TREE_IDS.has(nid)) tree[nid] = safeInt(nlv, 0, 0, 20);
        }
      }
      const createdAt = (typeof t.createdAt === 'string' && Number.isFinite(Date.parse(t.createdAt)))
        ? new Date(Date.parse(t.createdAt)).toISOString()
        : new Date().toISOString();
      const updatedAt = (typeof t.updatedAt === 'string' && Number.isFinite(Date.parse(t.updatedAt)))
        ? new Date(Date.parse(t.updatedAt)).toISOString()
        : createdAt;
      out.push({
        id: safeStr(t.id, 64) || ('tr_' + Date.now() + '_' + out.length),
        dungeonId: safeStr(t.dungeonId, 64),
        type: t.type === 'clear' ? 'clear' : 'end',
        dungeonBaseName: safeStr(t.dungeonBaseName, 24, 'はじまりのダンジョン'),
        displayName: safeStr(t.displayName, 48, 'はじまりのダンジョン'),
        clearCount: safeInt(t.clearCount, 0, 0, 9999),
        reachedLevel: safeInt(t.reachedLevel, 1, 1, 99999),
        waveReached: safeInt(t.waveReached, 1, 1, 10),
        demonLordName: safeStr(t.demonLordName, 48, '魔王'),
        demonLordSprite: VALID_SPRITES.has(t.demonLordSprite) ? t.demonLordSprite : D.DEMON_LORDS[0].sprite,
        focusMinutes: Math.round(safeNum(t.focusMinutes, 0, 0, 1e6) * 10) / 10,
        spSpent: safeInt(t.spSpent, 0, 0, 999999),
        skillTree: tree,
        createdAt,
        updatedAt
      });
    }
    return out;
  }

  function applyParsedSave(parsed) {
    const fresh = createInitialState();
    const rawDg = isPlainObject(parsed.dungeon) ? parsed.dungeon : {};
    const startedAt = safeInt(rawDg.startedAt, Date.now(), 0, 4e12);
    const mergedDungeon = {
      id: safeStr(rawDg.id, 64) || (parsed.initialized ? `dg_${startedAt}` : ''),
      baseName: safeStr(rawDg.baseName, 24),
      clearCount: safeInt(rawDg.clearCount, 0, 0, 9999),
      wave: safeInt(rawDg.wave, 1, 1, 10),
      killsInWave: safeInt(rawDg.killsInWave, 0, 0, 10),
      farmingPrev: Boolean(rawDg.farmingPrev),
      failedWave: rawDg.failedWave == null ? null : safeInt(rawDg.failedWave, 1, 1, 10),
      focusMinutes: Math.round(safeNum(rawDg.focusMinutes, 0, 0, 1e6) * 10) / 10,
      startedAt,
      subtasks: sanitizeSubtasks(rawDg.subtasks)
    };

    const ownedEquip = sanitizeOwnedMap(parsed.ownedEquip, VALID_EQUIP_IDS, fresh.ownedEquip);
    const ownedSkills = sanitizeOwnedMap(parsed.ownedSkills, VALID_SKILL_IDS, fresh.ownedSkills);
    const ownedComp = sanitizeOwnedMap(parsed.ownedComp, VALID_COMP_IDS, fresh.ownedComp);

    const rawEq = isPlainObject(parsed.equippedEquip) ? parsed.equippedEquip : {};
    const equippedEquip = {
      weapon: (VALID_EQUIP_IDS.has(rawEq.weapon) && ownedEquip[rawEq.weapon]) ? rawEq.weapon : fresh.equippedEquip.weapon,
      armor:  (VALID_EQUIP_IDS.has(rawEq.armor)  && ownedEquip[rawEq.armor])  ? rawEq.armor  : fresh.equippedEquip.armor,
      acc:    (VALID_EQUIP_IDS.has(rawEq.acc)    && ownedEquip[rawEq.acc])    ? rawEq.acc    : null
    };

    const statusLv = { ...fresh.statusLv };
    if (isPlainObject(parsed.statusLv)) {
      for (const u of D.STATUS_UPGRADES) {
        statusLv[u.id] = safeInt(parsed.statusLv[u.id], 1, 1, u.maxLv);
      }
    }

    const skillTree = {};
    if (isPlainObject(parsed.skillTree)) {
      for (const n of D.SKILL_TREE) {
        const lv = safeInt(parsed.skillTree[n.id], 0, 0, n.maxLv);
        if (lv > 0) skillTree[n.id] = lv;
      }
    }

    const rawTimer = isPlainObject(parsed.timer) ? parsed.timer : {};
    const rawStats = isPlainObject(parsed.stats) ? parsed.stats : {};
    const rawSet = isPlainObject(parsed.settings) ? parsed.settings : {};

    const today = todayStr();
    const dailyLogs = sanitizeDailyLogs(rawStats.dailyLogs);
    const todayDate = (typeof rawStats.todayDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawStats.todayDate))
      ? rawStats.todayDate : today;
    const todayMinutes = todayDate === today ? Math.round(safeNum(rawStats.todayMinutes, 0, 0, 1440) * 10) / 10 : 0;
    if (todayMinutes > 0 && !dailyLogs[today]) {
      dailyLogs[today] = todayMinutes;
    }

    const lastExportAt = (typeof rawStats.lastExportAt === 'string' && Number.isFinite(Date.parse(rawStats.lastExportAt)))
      ? new Date(Date.parse(rawStats.lastExportAt)).toISOString()
      : null;

    const hourlyLogs = {};
    if (isPlainObject(rawStats.hourlyLogs)) {
      for (let h = 0; h < 24; h++) {
        const val = Math.round(safeNum(rawStats.hourlyLogs[String(h)], 0, 0, 1e6) * 10) / 10;
        if (val > 0) hourlyLogs[String(h)] = val;
      }
    }

    const sessionLogs = [];
    if (Array.isArray(rawStats.sessionLogs)) {
      const dateRe = /^\d{4}-\d{2}-\d{2}$/;
      for (const l of rawStats.sessionLogs.slice(0, 500)) {
        if (!isPlainObject(l)) continue;
        const dStr = (typeof l.date === 'string' && dateRe.test(l.date)) ? l.date : today;
        sessionLogs.push({
          date: dStr,
          time: safeStr(l.time, 8),
          dungeon: safeStr(l.dungeon, 24),
          kind: l.kind === 'cancel' ? 'cancel' : 'complete',
          minutes: Math.round(safeNum(l.minutes, 0, 0, 1440) * 10) / 10,
          completedTasks: safeInt(l.completedTasks, 0, 0, 100),
          memo: safeStr(l.memo, 80)
        });
      }
    }

    const unlockedBadges = {};
    if (isPlainObject(rawStats.unlockedBadges)) {
      const validBadges = new Set(ACHIEVEMENTS.map(a => a.id));
      for (const [bid, bts] of Object.entries(rawStats.unlockedBadges)) {
        if (validBadges.has(bid) && typeof bts === 'string' && Number.isFinite(Date.parse(bts))) {
          unlockedBadges[bid] = new Date(Date.parse(bts)).toISOString();
        }
      }
    }

    const rawStreak = isPlainObject(rawStats.streak) ? rawStats.streak : {};
    const streak = {
      count: safeInt(rawStreak.count, 0, 0, 99999),
      lastAchievedDate: (typeof rawStreak.lastAchievedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawStreak.lastAchievedDate))
        ? rawStreak.lastAchievedDate : null,
      shieldWeek: (typeof rawStreak.shieldWeek === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawStreak.shieldWeek))
        ? rawStreak.shieldWeek : currentWeekKey(),
      shieldUsed: Boolean(rawStreak.shieldUsed)
    };

    const templates = [];
    if (Array.isArray(parsed.templates)) {
      for (const t of parsed.templates.slice(0, 20)) {
        if (!isPlainObject(t)) continue;
        const name = safeStr(t.name, 24);
        if (!name) continue;
        const subtasks = Array.isArray(t.subtasks)
          ? t.subtasks.slice(0, 10).map(s => safeStr(s, 40)).filter(Boolean)
          : [];
        templates.push({
          id: safeStr(t.id, 40) || ('tpl_' + Date.now() + '_' + templates.length),
          name,
          subtasks
        });
      }
    }

    const rawAmb = isPlainObject(rawSet.ambient) ? rawSet.ambient : {};
    const ambient = {
      enabled: rawAmb.enabled !== undefined ? Boolean(rawAmb.enabled) : true,
      noise: safeNum(rawAmb.noise, 0, 0, 1),
      rain: safeNum(rawAmb.rain, 0, 0, 1),
      fire: safeNum(rawAmb.fire, 0, 0, 1),
      bgm: safeNum(rawAmb.bgm, 0, 0, 1)
    };

    state = {
      version: 3,
      initialized: Boolean(parsed.initialized),
      lastTickAt: safeInt(parsed.lastTickAt, Date.now(), 0, 4e12),
      gold: safeInt(parsed.gold, 0, 0, 1e15),
      heroLv: safeInt(parsed.heroLv, 1, 1, 99999),
      heroExp: safeInt(parsed.heroExp, 0, 0, 1e15),
      sp: safeInt(parsed.sp, 0, 0, 999999),
      gachaKeys: safeInt(parsed.gachaKeys, 0, 0, 999999),
      statusLv,
      ownedEquip,
      equippedEquip,
      ownedSkills,
      equippedSkills: sanitizeSlotList(parsed.equippedSkills, VALID_SKILL_IDS, ownedSkills, 4, fresh.equippedSkills),
      ownedComp,
      equippedComp: sanitizeSlotList(parsed.equippedComp, VALID_COMP_IDS, ownedComp, 4, fresh.equippedComp),
      skillTree,
      trophies: sanitizeTrophies(parsed.trophies),
      gacha: {
        equip: { lv: safeInt(parsed.gacha?.equip?.lv, 1, 1, 20), exp: safeInt(parsed.gacha?.equip?.exp, 0, 0, 999999) },
        skill: { lv: safeInt(parsed.gacha?.skill?.lv, 1, 1, 20), exp: safeInt(parsed.gacha?.skill?.exp, 0, 0, 999999) },
        comp:  { lv: safeInt(parsed.gacha?.comp?.lv,  1, 1, 20), exp: safeInt(parsed.gacha?.comp?.exp,  0, 0, 999999) }
      },
      dungeon: mergedDungeon,
      timer: {
        running: Boolean(rawTimer.running),
        paused: Boolean(rawTimer.paused),
        pausedRemainingMs: safeInt(rawTimer.pausedRemainingMs, 0, 0, 240 * 60 * 1000),
        mode: rawTimer.mode === 'break' ? 'break' : 'focus',
        durationSec: safeInt(rawTimer.durationSec, 25 * 60, 60, 240 * 60),
        endAt: safeInt(rawTimer.endAt, 0, 0, 4e12),
        startedAt: safeInt(rawTimer.startedAt, 0, 0, 4e12),
        presetMinutes: safeInt(rawTimer.presetMinutes, 25, 1, 240)
      },
      stats: {
        totalKills: safeInt(rawStats.totalKills, 0, 0, 1e12),
        totalBossKills: safeInt(rawStats.totalBossKills, 0, 0, 1e9),
        totalFocusMinutes: Math.round(safeNum(rawStats.totalFocusMinutes, 0, 0, 1e7) * 10) / 10,
        completedSessions: safeInt(rawStats.completedSessions, 0, 0, 1e9),
        todayDate: today,
        todayMinutes,
        totalGachaPulls: safeInt(rawStats.totalGachaPulls, 0, 0, 1e9),
        dailyLogs,
        workLogs: sanitizeWorkLogs(rawStats.workLogs),
        hourlyLogs,
        sessionLogs,
        nextMemo: safeStr(rawStats.nextMemo, 80),
        noCancelStreak: safeInt(rawStats.noCancelStreak, 0, 0, 99999),
        totalTasksDone: safeInt(rawStats.totalTasksDone, 0, 0, 999999),
        unlockedBadges,
        streak,
        lastExportAt,
        sessionsSinceExport: safeInt(rawStats.sessionsSinceExport, 0, 0, 1e6),
        minutesSinceExport: Math.round(safeNum(rawStats.minutesSinceExport, 0, 0, 1e6) * 10) / 10
      },
      templates,
      settings: {
        sound: rawSet.sound !== undefined ? Boolean(rawSet.sound) : true,
        volume: safeNum(rawSet.volume, 0.25, 0, 1),
        notifications: Boolean(rawSet.notifications),
        autoBreak: Boolean(rawSet.autoBreak),
        autoRetryBoss: rawSet.autoRetryBoss !== undefined ? Boolean(rawSet.autoRetryBoss) : true,
        autoUpgradeStatus: rawSet.autoUpgradeStatus !== undefined ? Boolean(rawSet.autoUpgradeStatus) : true,
        autoUpgradeSkill: Boolean(rawSet.autoUpgradeSkill),
        autoUpgradeTree: Boolean(rawSet.autoUpgradeTree),
        dailyGoalMinutes: safeInt(rawSet.dailyGoalMinutes, 60, 5, 480),
        ambient,
        calmMode: Boolean(rawSet.calmMode),
        buyMult: (rawSet.buyMult === 1 || rawSet.buyMult === 10 || rawSet.buyMult === 'MAX') ? rawSet.buyMult : 1
      }
    };

    evaluateStreakRollover();
    FX.setEnabled(state.settings.sound);
    FX.setVolume(state.settings.volume);
    if (FX.setAmbientConfig) FX.setAmbientConfig(state.settings.ambient);
    return null;
  }

  function save() {
    try {
      state.lastTickAt = Date.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function saveDebounced() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = 0;
      save();
    }, 600);
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!isPlainObject(parsed)) return null;
      return applyParsedSave(parsed);
    } catch (_) {
      return null;
    }
  }

  function exportSaveJSON() {
    state.lastTickAt = Date.now();
    state.stats.lastExportAt = new Date().toISOString();
    state.stats.sessionsSinceExport = 0;
    state.stats.minutesSinceExport = 0;
    save();
    return JSON.stringify(state, null, 2);
  }

  function importSaveJSON(jsonStr) {
    try {
      const cleaned = String(jsonStr || '').replace(/^\uFEFF/, '').trim();
      const parsed = JSON.parse(cleaned);
      if (!isPlainObject(parsed) || !isPlainObject(parsed.dungeon)) {
        return false;
      }
      applyParsedSave(parsed);
      save();
      battle.projectiles = [];
      battle.coins = [];
      battle.texts = [];
      battle.particles = [];
      battle.vfx = [];
      battle.currentBoss = null;
      battle.isBossWave = false;
      battle.skillCds = [0, 0, 0, 0];
      battle.compCds = [0, 0, 0, 0];
      battle.hasteTimer = 0;
      battle.atkBuffTimer = 0;
      battle.bannerTimer = 0;
      checkTimerCompletion();
      const s = calculateStats();
      battle.heroMaxHp = s.maxHp;
      battle.heroHp = s.maxHp;
      battle.enemies = [];
      battle.waveSpawnDelay = 0.4;
      notifyUI('full');
      return true;
    } catch (_) {
      return false;
    }
  }

  function resetSave() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch (_) {}
    state = createInitialState();
    battle.enemies = [];
    battle.projectiles = [];
    battle.coins = [];
    battle.texts = [];
    battle.particles = [];
    battle.vfx = [];
    battle.currentBoss = null;
    battle.isBossWave = false;
    battle.skillCds = [0, 0, 0, 0];
    battle.compCds = [0, 0, 0, 0];
    battle.hasteTimer = 0;
    battle.atkBuffTimer = 0;
    battle.bannerTimer = 0;
    const s = calculateStats();
    battle.heroMaxHp = s.maxHp;
    battle.heroHp = s.maxHp;
    notifyUI('full');
  }

  // ===== メインループ =====
  function attachCanvas(canvas) {
    battle.canvas = canvas;
    battle.ctx = canvas.getContext('2d');
    resizeCanvas();
  }

  function resizeCanvas() {
    const c = battle.canvas;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width || 600));
    const h = Math.max(180, Math.floor(rect.height || 230));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    battle.width = w;
    battle.height = h;
    battle.heroX = Math.max(76, Math.min(130, Math.floor(w * 0.24)));
    c.width = Math.floor(w * dpr);
    c.height = Math.floor(h * dpr);
    battle.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    battle.ctx.imageSmoothingEnabled = false;
  }

  function runAutoUpgrades() {
    let didStatus = false;
    let didSkill = false;
    let didTree = false;

    // 1. 強化タブ（ステータス）をゴールドの安い順に自動強化（設定ON時）
    if (state.settings.autoUpgradeStatus) {
      for (let i = 0; i < 5; i++) {
        let best = null;
        let bestCost = Infinity;
        for (const def of D.STATUS_UPGRADES) {
          const cur = state.statusLv[def.id] || 1;
          if (cur >= def.maxLv) continue;
          const c = getStatusCost(def.id, cur);
          if (c <= state.gold && c < bestCost) {
            best = def;
            bestCost = c;
          }
        }
        if (!best) break;
        if (buyStatusSilent(best.id)) didStatus = true;
        else break;
      }
    }

    // 2. アクティブスキルをSP自動強化（設定ON時のみ）
    if (state.settings.autoUpgradeSkill && state.sp > 0) {
      const ownedDefs = D.SKILLS.filter(sk => state.ownedSkills[sk.id]);
      ownedDefs.sort((a, b) => {
        const eqA = state.equippedSkills.includes(a.id) ? 0 : 1;
        const eqB = state.equippedSkills.includes(b.id) ? 0 : 1;
        if (eqA !== eqB) return eqA - eqB;
        const ca = getSkillSpEnhanceCost(a.rarity, state.ownedSkills[a.id].lv);
        const cb = getSkillSpEnhanceCost(b.rarity, state.ownedSkills[b.id].lv);
        return ca - cb;
      });
      for (const sk of ownedDefs) {
        const ow = state.ownedSkills[sk.id];
        const cost = getSkillSpEnhanceCost(sk.rarity, ow.lv);
        if (state.sp >= cost) {
          state.sp -= cost;
          ow.lv++;
          didSkill = true;
          break;
        }
      }
    }

    // 3. スキルツリーをSP自動習得・強化（設定ON時のみ）
    if (state.settings.autoUpgradeTree && state.sp > 0) {
      const learnable = D.SKILL_TREE.filter(n => canLearnTreeNode(n.id).ok);
      if (learnable.length > 0) {
        learnable.sort((a, b) => a.cost - b.cost || (state.skillTree[a.id] || 0) - (state.skillTree[b.id] || 0));
        const target = learnable[0];
        state.sp -= target.cost;
        state.skillTree[target.id] = (state.skillTree[target.id] || 0) + 1;
        didTree = true;
      }
    }

    if (didStatus || didSkill || didTree) {
      saveDebounced();
      if (didStatus) notifyUI('status');
      if (didSkill) notifyUI('inventory');
      if (didTree) notifyUI('tree');
    }
  }

  function buyStatusSilent(statId) {
    const def = D.STATUS_UPGRADES.find(s => s.id === statId);
    if (!def) return false;
    const cur = state.statusLv[statId] || 1;
    if (cur >= def.maxLv) return false;
    const c = getStatusCost(statId, cur);
    if (state.gold < c) return false;
    state.gold -= c;
    state.statusLv[statId] = cur + 1;
    return true;
  }

  function loop(now) {
    const rawDt = (now - lastFrame) / 1000;
    lastFrame = now;
    const dt = Math.min(0.08, Math.max(0.001, rawDt));

    checkTimerCompletion();
    if (FX.setAmbientActive) FX.setAmbientActive(isFocusActive());
    if (state.initialized && isFocusActive()) {
      updateBattle(dt);
      autoUpgradeTimer += dt;
      if (autoUpgradeTimer >= 0.75) {
        autoUpgradeTimer = 0;
        runAutoUpgrades();
      }
    } else {
      autoUpgradeTimer = 0;
      // 非集中時は戦闘停止（背景と勇者モーションだけ穏やかに表示）
      battle.heroWalking = false;
      battle.scrollX += (state.settings.calmMode ? 0 : 10) * dt;
      battle.runCycle += dt * 2.2;
      if (battle.shakeTime > 0) battle.shakeTime = Math.max(0, battle.shakeTime - dt);
      if (battle.bannerTimer > 0) battle.bannerTimer = Math.max(0, battle.bannerTimer - dt);
      for (let i = battle.texts.length - 1; i >= 0; i--) {
        const t = battle.texts[i];
        t.y += t.vy * dt;
        t.vy *= 0.92;
        t.life -= dt;
        if (t.life <= 0) battle.texts.splice(i, 1);
      }
      for (let i = battle.particles.length - 1; i >= 0; i--) {
        const pt = battle.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 200 * dt;
        pt.life -= dt;
        if (pt.life <= 0) battle.particles.splice(i, 1);
      }
      for (let i = battle.coins.length - 1; i >= 0; i--) {
        const c = battle.coins[i];
        c.life -= dt;
        if (c.life <= 0) battle.coins.splice(i, 1);
      }
    }
    render();

    // 定期HUD通知（約6fps）
    if (Math.floor(now / 180) !== Math.floor((now - rawDt * 1000) / 180)) {
      notifyUI('tick');
    }
    rafId = requestAnimationFrame(loop);
  }

  function notifyUI(event, payload) {
    if (callbacks.onEvent) callbacks.onEvent(event, payload);
  }

  function init(cb = {}) {
    callbacks = cb;
    const offline = load();
    // ロード直後にタイマーが既に終了していたら即付与！
    checkTimerCompletion();
    const s = calculateStats();
    battle.heroMaxHp = s.maxHp;
    battle.heroHp = s.maxHp;
    if (state.initialized) {
      spawnWave();
    }
    lastFrame = performance.now();
    if (!rafId) rafId = requestAnimationFrame(loop);

    // バックグラウンドタブでも定刻に通知・SEが鳴るように独立タイマーを起動
    if (!timerIntervalId) {
      timerIntervalId = setInterval(() => {
        checkTimerCompletion();
        if (state.timer.running) notifyUI('tick');
      }, 1000);
    }
    if (!timerWorker && typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
      try {
        const workerCode = 'setInterval(function(){ postMessage("t"); }, 1000);';
        const blob = new Blob([workerCode], { type: 'application/javascript' });
        const url = URL.createObjectURL(blob);
        timerWorker = new Worker(url);
        timerWorker.onmessage = () => {
          checkTimerCompletion();
          if (state.timer.running) notifyUI('tick');
        };
      } catch (_) {}
    }

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        checkTimerCompletion();
        notifyUI('tick');
      }
    });
    window.addEventListener('beforeunload', () => save());
    setInterval(() => save(), 15000);
    return offline;
  }

  return {
    init,
    attachCanvas,
    resizeCanvas,
    getVersion: () => APP_VERSION,
    getState: () => state,
    getBattle: () => battle,
    calculateStats,
    getTreeTotals,
    getExpRequired,
    getStatusCost,
    getMaxStatusAffordable,
    getItemMergeNeed,
    getItemGoldEnhanceCost,
    getSkillSpEnhanceCost,
    getDungeonDisplayName,
    getCurrentBiome,
    getCurrentDemonLord,
    buyStatus,
    enhanceItemGold,
    enhanceSkillWithSp,
    mergeAll,
    equipBestEquip,
    equipBestSkills,
    equipBestComp,
    toggleEquipItem,
    toggleEquipSkill,
    toggleEquipComp,
    canLearnTreeNode,
    learnTreeNode,
    isFocusActive,
    isTimerRunning,
    startTimer,
    startBreakTimer,
    pauseTimer,
    resumeTimer,
    togglePauseTimer,
    cancelTimer,
    getTimerRemainingSec,
    getCancelPartialReward,
    addSubtask,
    toggleSubtask,
    deleteSubtask,
    ACHIEVEMENTS,
    getRecentDailyLogs,
    canUseShield,
    useRestShield,
    setNextMemo,
    exportLogsCSV,
    saveCurrentAsTemplate,
    deleteTemplate,
    applyTemplate,
    shouldRemindBackup,
    mergeAndEquipAll,
    canPullGacha,
    getGachaLockReason,
    pullGacha,
    retryFailedWave,
    startNewDungeon,
    exportSaveJSON,
    importSaveJSON,
    resetSave,
    save
  };
})();
