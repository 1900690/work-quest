import {
  ALLY_DEFS,
  BIOMES,
  EQUIPMENT_DEFS,
  ENEMIES,
  MINI_BOSSES,
  RARITY_ORDER,
  SKILL_DEFS,
  SKILL_TREE_NODES,
  STAT_META,
  TOTAL_STEPS,
  copiesNeededForUpgrade,
  getAllyById,
  getEquipById,
  getGachaRates,
  getPullsNeededForLevel,
  getSkillById,
  getStepLabel,
  getTreeNodeById,
  goldNeededForUpgrade,
  isBossStep,
  isDemonKingStep,
} from './data.ts';
import type {
  ActiveEnemy,
  BuyMode,
  ComputedStats,
  GachaPullResult,
  GachaType,
  GameSave,
  Rarity,
  StatBonus,
  StatKey,
  TrophyRecord,
} from './types.ts';

export function formatNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs < 1000) return Math.floor(n).toLocaleString('ja-JP');
  if (abs < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}K`;
  if (abs < 1_000_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  return `${(n / 1_000_000_000).toFixed(2)}B`;
}

export function getDungeonDisplayName(save: GameSave): string {
  const base = save.dungeon.baseName || 'はじまりのダンジョン';
  return save.dungeon.clearCount > 0 ? `${base} +${save.dungeon.clearCount}` : base;
}

export function getExpNeeded(level: number): number {
  return Math.round(28 * Math.pow(1.24, level - 1));
}

export function getStatCost(key: StatKey, currentLevel: number): number {
  const meta = STAT_META[key];
  return Math.floor(meta.baseCost * Math.pow(meta.costMult, currentLevel - 1));
}

export function calcBulkUpgrade(
  key: StatKey,
  currentLevel: number,
  gold: number,
  mode: BuyMode,
): { count: number; totalCost: number } {
  let maxBuy = mode === 'max' ? 500 : mode;
  let count = 0;
  let totalCost = 0;
  let lv = currentLevel;
  let budget = gold;

  while (count < maxBuy) {
    // Cap critRate gold level gently at 65, aspd at 85
    if (key === 'critRate' && lv >= 65) break;
    if (key === 'aspd' && lv >= 85) break;
    const c = getStatCost(key, lv);
    if (budget < c) break;
    budget -= c;
    totalCost += c;
    lv += 1;
    count += 1;
  }

  if (count === 0) {
    return { count: 0, totalCost: getStatCost(key, currentLevel) };
  }
  return { count, totalCost };
}

function addBonus(target: Required<StatBonus>, bonus: StatBonus, mult = 1): void {
  target.atkPct += (bonus.atkPct ?? 0) * mult;
  target.hpPct += (bonus.hpPct ?? 0) * mult;
  target.regenPct += (bonus.regenPct ?? 0) * mult;
  target.aspdPct += (bonus.aspdPct ?? 0) * mult;
  target.critRate += (bonus.critRate ?? 0) * mult;
  target.critDmg += (bonus.critDmg ?? 0) * mult;
  target.goldPct += (bonus.goldPct ?? 0) * mult;
  target.expPct += (bonus.expPct ?? 0) * mult;
  target.skillCdPct += (bonus.skillCdPct ?? 0) * mult;
  target.allyDmgPct += (bonus.allyDmgPct ?? 0) * mult;
  target.bossDmgPct += (bonus.bossDmgPct ?? 0) * mult;
  target.dmgReducePct += (bonus.dmgReducePct ?? 0) * mult;
  target.killHealPct += (bonus.killHealPct ?? 0) * mult;
  target.focusBonusPct += (bonus.focusBonusPct ?? 0) * mult;
}

export function computeStats(save: GameSave, hasteBuffActive = false): ComputedStats {
  const { hero, trophies } = save;
  const lv = hero.level;
  const lvMult = 1 + (lv - 1) * 0.05;

  const baseAtk = (10 + (hero.statLevels.atk - 1) * 4.2 + Math.pow(hero.statLevels.atk - 1, 1.38) * 1.15) * lvMult;
  const baseHp = (120 + (hero.statLevels.hp - 1) * 38 + Math.pow(hero.statLevels.hp - 1, 1.35) * 9.5) * lvMult;
  const baseRegen = (3.2 + (hero.statLevels.regen - 1) * 2.1 + Math.pow(hero.statLevels.regen - 1, 1.25) * 0.65) * lvMult;
  const baseAspd = 1.15 + Math.min(84, hero.statLevels.aspd - 1) * 0.036;
  const baseCritRate = 8 + Math.min(64, hero.statLevels.critRate - 1) * 1.0;
  const baseCritDmg = 150 + (hero.statLevels.critDmg - 1) * 8;

  const bonus: Required<StatBonus> = {
    atkPct: 0,
    hpPct: 0,
    regenPct: 0,
    aspdPct: 0,
    critRate: 0,
    critDmg: 0,
    goldPct: 0,
    expPct: 0,
    skillCdPct: 0,
    allyDmgPct: 0,
    bossDmgPct: 0,
    dmgReducePct: 0,
    killHealPct: 0,
    focusBonusPct: 0,
  };

  // Trophy permanent collection bonus
  bonus.atkPct += trophies.length * 4;
  bonus.goldPct += trophies.length * 5;

  // Skill tree bonuses
  for (const node of SKILL_TREE_NODES) {
    const nodeLv = hero.skillTree[node.id] ?? 0;
    if (nodeLv > 0) {
      addBonus(bonus, node.perLevel, nodeLv);
    }
  }

  // Equipment bonuses (equipped + owned passive!)
  for (const def of EQUIPMENT_DEFS) {
    const state = hero.equipment[def.id];
    if (!state?.owned) continue;
    const scale = 1 + (state.level - 1) * def.perLevelScale;
    addBonus(bonus, def.ownedBonus, scale);
    if (
      hero.equippedWeapon === def.id ||
      hero.equippedArmor === def.id ||
      hero.equippedAccessory === def.id
    ) {
      addBonus(bonus, def.equipBonus, scale);
    }
  }

  // Owned Skill passive ATK bonus
  for (const def of SKILL_DEFS) {
    const state = hero.skills[def.id];
    if (!state?.owned) continue;
    bonus.atkPct += def.ownedAtkPct * (1 + (state.level - 1) * 0.3);
  }

  // Owned Ally passive HP & ATK bonus
  for (const def of ALLY_DEFS) {
    const state = hero.allies[def.id];
    if (!state?.owned) continue;
    const scale = 1 + (state.level - 1) * 0.32;
    bonus.hpPct += def.ownedHpPct * scale;
    bonus.atkPct += def.ownedAtkPct * scale;
  }

  if (hasteBuffActive) {
    bonus.aspdPct += 60;
    bonus.atkPct += 25;
  }

  return {
    atk: Math.max(1, Math.round(baseAtk * (1 + bonus.atkPct / 100))),
    maxHp: Math.max(20, Math.round(baseHp * (1 + bonus.hpPct / 100))),
    regen: Math.max(0.5, Number((baseRegen * (1 + bonus.regenPct / 100)).toFixed(1))),
    aspd: Math.min(5.5, Number((baseAspd * (1 + bonus.aspdPct / 100)).toFixed(2))),
    critRate: Math.min(100, Number((baseCritRate + bonus.critRate).toFixed(1))),
    critDmg: Math.round(baseCritDmg + bonus.critDmg),
    goldMult: 1 + bonus.goldPct / 100,
    expMult: 1 + bonus.expPct / 100,
    skillCdMult: Math.max(0.45, 1 - bonus.skillCdPct / 100),
    allyDmgMult: 1 + bonus.allyDmgPct / 100,
    bossDmgMult: 1 + bonus.bossDmgPct / 100,
    dmgReduceMult: Math.max(0.4, 1 - bonus.dmgReducePct / 100),
    killHealPct: Math.min(30, bonus.killHealPct),
    focusBonusMult: 1 + bonus.focusBonusPct / 100,
  };
}

export function getSkillEffectValue(skillId: string, level: number): number {
  const def = getSkillById(skillId);
  if (!def) return 1;
  return def.powerMult * (1 + (level - 1) * 0.22);
}

export function getAllyAtkValue(allyId: string, level: number, stats: ComputedStats): number {
  const def = getAllyById(allyId);
  if (!def) return 1;
  return Math.max(1, Math.round(stats.atk * def.atkRatio * (1 + (level - 1) * 0.26) * stats.allyDmgMult));
}

export function getWaveBaseMetrics(step: number, clearCount: number): {
  hp: number;
  atk: number;
  gold: number;
  exp: number;
} {
  const clearHpMult = Math.pow(1.9, clearCount);
  const clearAtkMult = Math.pow(1.52, clearCount);
  const clearGoldMult = Math.pow(1.75, clearCount);
  const clearExpMult = Math.pow(1.4, clearCount);

  const hp = Math.round(34 * Math.pow(1.25, step - 1) * clearHpMult);
  const atk = Math.round(6 * Math.pow(1.18, step - 1) * clearAtkMult);
  const gold = Math.round(10 * Math.pow(1.22, step - 1) * clearGoldMult);
  const exp = Math.round(9 * Math.pow(1.16, step - 1) * clearExpMult);
  return { hp, atk, gold, exp };
}

let enemyUidCounter = 1;

export function spawnWaveEnemies(save: GameSave, canvasWidth = 480): ActiveEnemy[] {
  const step = Math.max(1, Math.min(TOTAL_STEPS, save.dungeon.step));
  const clearCount = save.dungeon.clearCount;
  const biome = BIOMES[save.dungeon.biome];
  const base = getWaveBaseMetrics(step, clearCount);
  const stats = computeStats(save);

  const groundY = 152;
  const enemies: ActiveEnemy[] = [];

  if (isDemonKingStep(step)) {
    enemies.push({
      uid: enemyUidCounter++,
      defId: `demon_${biome.id}`,
      name: clearCount > 0 ? `${biome.demonKingName} Lv.${clearCount + 1}` : biome.demonKingName,
      spriteKey: 'demon_king',
      isBoss: true,
      isDemonKing: true,
      x: canvasWidth - 65,
      y: groundY,
      vx: -30,
      maxHp: Math.round(base.hp * 6.5),
      hp: Math.round(base.hp * 6.5),
      atk: Math.round(base.atk * 2.15),
      attackTimer: 1.0,
      attackInterval: 1.45,
      goldDrop: Math.round(base.gold * 12 * stats.goldMult),
      expDrop: Math.round(base.exp * 9 * stats.expMult),
      hitFlash: 0,
      animOffset: 0,
      scale: 2.35,
      tint: biome.demonKingTint,
      accent: biome.demonKingAccent,
    });
    return enemies;
  }

  if (isBossStep(step)) {
    const areaIdx = Math.floor((step - 1) / 5);
    const bossDef = MINI_BOSSES[areaIdx % MINI_BOSSES.length];
    enemies.push({
      uid: enemyUidCounter++,
      defId: bossDef.id,
      name: bossDef.name,
      spriteKey: bossDef.spriteKey,
      isBoss: true,
      isDemonKing: false,
      x: canvasWidth - 50,
      y: groundY,
      vx: -34,
      maxHp: Math.round(base.hp * bossDef.hpFactor),
      hp: Math.round(base.hp * bossDef.hpFactor),
      atk: Math.round(base.atk * bossDef.atkFactor),
      attackTimer: 0.9,
      attackInterval: 1.3,
      goldDrop: Math.round(base.gold * 4.8 * stats.goldMult),
      expDrop: Math.round(base.exp * 3.8 * stats.expMult),
      hitFlash: 0,
      animOffset: 0,
      scale: bossDef.scale * 1.45,
      tint: bossDef.tint,
      accent: bossDef.accent,
    });
    return enemies;
  }

  const count = step <= 3 ? 2 : 3;
  for (let i = 0; i < count; i++) {
    const maxPool = Math.min(ENEMIES.length, 3 + Math.floor(step / 3));
    const idx = (step + i + Math.floor(Math.random() * 2)) % maxPool;
    const def = ENEMIES[idx];
    enemies.push({
      uid: enemyUidCounter++,
      defId: def.id,
      name: def.name,
      spriteKey: def.spriteKey,
      isBoss: false,
      isDemonKing: false,
      x: canvasWidth - 35 + i * 54,
      y: def.spriteKey === 'bat' ? groundY - 22 : groundY,
      vx: -40,
      maxHp: Math.round(base.hp * def.hpFactor),
      hp: Math.round(base.hp * def.hpFactor),
      atk: Math.round(base.atk * def.atkFactor),
      attackTimer: 0.7 + i * 0.25,
      attackInterval: 1.35 + (i % 2) * 0.2,
      goldDrop: Math.round(base.gold * stats.goldMult * (0.9 + Math.random() * 0.25)),
      expDrop: Math.round(base.exp * stats.expMult),
      hitFlash: 0,
      animOffset: i * 0.8 + Math.random(),
      scale: def.scale * 1.45,
      tint: def.tint,
      accent: def.accent,
    });
  }
  return enemies;
}

export function grantExp(save: GameSave, amount: number): number {
  save.hero.exp += Math.max(0, Math.round(amount));
  let levelsGained = 0;
  while (save.hero.exp >= getExpNeeded(save.hero.level)) {
    save.hero.exp -= getExpNeeded(save.hero.level);
    save.hero.level += 1;
    save.hero.sp += 1;
    levelsGained += 1;
  }
  return levelsGained;
}

export function canUnlockTreeNode(save: GameSave, nodeId: string): boolean {
  const def = getTreeNodeById(nodeId);
  if (!def) return false;
  const current = save.hero.skillTree[nodeId] ?? 0;
  if (current >= def.maxLevel) return false;
  if (save.hero.sp < def.costPerLevel) return false;
  if (def.parentIds.length === 0) return true;
  return def.parentIds.every((pid) => (save.hero.skillTree[pid] ?? 0) >= 1);
}

export function upgradeTreeNode(save: GameSave, nodeId: string): boolean {
  if (!canUnlockTreeNode(save, nodeId)) return false;
  const def = getTreeNodeById(nodeId)!;
  save.hero.sp -= def.costPerLevel;
  save.hero.skillTree[nodeId] = (save.hero.skillTree[nodeId] ?? 0) + 1;
  return true;
}

export function resetSkillTree(save: GameSave): number {
  let refunded = 0;
  for (const node of SKILL_TREE_NODES) {
    if (node.id === 'root') continue;
    const lv = save.hero.skillTree[node.id] ?? 0;
    if (lv > 0) {
      refunded += lv * node.costPerLevel;
      save.hero.skillTree[node.id] = 0;
    }
  }
  save.hero.sp += refunded;
  return refunded;
}

export function createTrophySnapshot(
  save: GameSave,
  reason: 'clear' | 'retire',
  clearCountOverride?: number,
): TrophyRecord {
  const clearCount = clearCountOverride ?? save.dungeon.clearCount;
  const tier: TrophyRecord['tier'] =
    reason === 'clear'
      ? clearCount >= 3
        ? 'crown'
        : 'gold'
      : clearCount >= 1
        ? 'gold'
        : save.dungeon.highestStepThisRun >= 11
          ? 'silver'
          : 'bronze';

  const baseName = save.dungeon.baseName || 'はじまりのダンジョン';
  const displayName = clearCount > 0 ? `${baseName} +${clearCount}` : baseName;

  let skillPointsSpent = 0;
  const skillTreeNodes = SKILL_TREE_NODES.map((node) => {
    const level = save.hero.skillTree[node.id] ?? 0;
    if (node.id !== 'root') skillPointsSpent += level * node.costPerLevel;
    return {
      id: node.id,
      name: node.name,
      branch: node.branch,
      level,
      maxLevel: node.maxLevel,
      x: node.x,
      y: node.y,
    };
  });

  return {
    id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    dungeonBaseName: baseName,
    dungeonDisplayName: displayName,
    biome: save.dungeon.biome,
    tier,
    reason,
    clearCount,
    reachedStep: reason === 'clear' ? TOTAL_STEPS : save.dungeon.highestStepThisRun,
    reachedLevel: save.hero.level,
    totalFocusMinutes: save.timer.dungeonWorkMinutes,
    acquiredAt: new Date().toISOString(),
    skillPointsSpent,
    skillTreeNodes,
  };
}

export function getWorkTimerRewards(save: GameSave, minutes: number): {
  tickets: number;
  gold: number;
  sp: number;
} {
  const stats = computeStats(save);
  const rawTickets = minutes <= 4 ? 3 : Math.round(minutes + (minutes >= 30 ? minutes * 0.1 : 0));
  const tickets = Math.max(3, Math.round(rawTickets * stats.focusBonusMult));
  const metrics = getWaveBaseMetrics(save.dungeon.step, save.dungeon.clearCount);
  const gold = Math.round(metrics.gold * (4.5 * Math.max(1, minutes)) * stats.goldMult * stats.focusBonusMult);
  const sp = minutes >= 45 ? 2 : minutes >= 15 ? 1 : 0;
  return { tickets, gold, sp };
}

export function canPullGacha(save: GameSave, count: number): boolean {
  return !save.timer.running && save.timer.tickets >= count;
}

function rollRarity(rates: Record<Rarity, number>): Rarity {
  const roll = Math.random() * 100;
  let acc = 0;
  for (const r of RARITY_ORDER) {
    acc += rates[r];
    if (roll <= acc) return r;
  }
  return 'N';
}

export function performGachaPull(save: GameSave, type: GachaType, count: number): GachaPullResult[] {
  if (!canPullGacha(save, count)) return [];

  save.timer.tickets -= count;
  const banner = save.gacha[type];
  const results: GachaPullResult[] = [];

  for (let i = 0; i < count; i++) {
    const rates = getGachaRates(banner.level);
    const rarity = rollRarity(rates);

    if (type === 'equip') {
      let pool = EQUIPMENT_DEFS.filter((e) => e.rarity === rarity);
      if (pool.length === 0) pool = EQUIPMENT_DEFS;
      const picked = pool[Math.floor(Math.random() * pool.length)];
      const entry = save.hero.equipment[picked.id] ?? { level: 1, copies: 0, owned: false };
      const isNew = !entry.owned;
      if (isNew) {
        entry.owned = true;
      } else {
        entry.copies += 1;
      }
      save.hero.equipment[picked.id] = entry;
      results.push({
        type,
        id: picked.id,
        name: picked.name,
        rarity: picked.rarity,
        isNew,
        color: picked.color,
        accent: picked.accent,
        spriteKey: picked.spriteKey,
        slot: picked.slot,
      });
    } else if (type === 'skill') {
      let pool = SKILL_DEFS.filter((s) => s.rarity === rarity);
      if (pool.length === 0) pool = SKILL_DEFS;
      const picked = pool[Math.floor(Math.random() * pool.length)];
      const entry = save.hero.skills[picked.id] ?? { level: 1, copies: 0, owned: false };
      const isNew = !entry.owned;
      if (isNew) {
        entry.owned = true;
        // Auto-equip into empty slot if available
        const emptyIdx = save.hero.equippedSkills.findIndex((s) => s === null);
        if (emptyIdx !== -1) save.hero.equippedSkills[emptyIdx] = picked.id;
      } else {
        entry.copies += 1;
      }
      save.hero.skills[picked.id] = entry;
      results.push({
        type,
        id: picked.id,
        name: picked.name,
        rarity: picked.rarity,
        isNew,
        color: picked.color,
        accent: picked.accent,
        spriteKey: picked.spriteKey,
      });
    } else {
      let pool = ALLY_DEFS.filter((a) => a.rarity === rarity);
      if (pool.length === 0) pool = ALLY_DEFS;
      const picked = pool[Math.floor(Math.random() * pool.length)];
      const entry = save.hero.allies[picked.id] ?? { level: 1, copies: 0, owned: false };
      const isNew = !entry.owned;
      if (isNew) {
        entry.owned = true;
        const emptyIdx = save.hero.equippedAllies.findIndex((a) => a === null);
        if (emptyIdx !== -1) save.hero.equippedAllies[emptyIdx] = picked.id;
      } else {
        entry.copies += 1;
      }
      save.hero.allies[picked.id] = entry;
      results.push({
        type,
        id: picked.id,
        name: picked.name,
        rarity: picked.rarity,
        isNew,
        color: picked.color,
        accent: picked.accent,
        spriteKey: picked.spriteKey,
        role: picked.role,
      });
    }

    banner.pulls += 1;
    while (banner.level < 10 && banner.pulls >= getPullsNeededForLevel(banner.level)) {
      banner.pulls -= getPullsNeededForLevel(banner.level);
      banner.level += 1;
    }
  }

  return results;
}

export function upgradeOwnedEntity(
  save: GameSave,
  kind: 'equip' | 'skill' | 'ally',
  id: string,
): boolean {
  const map = kind === 'equip' ? save.hero.equipment : kind === 'skill' ? save.hero.skills : save.hero.allies;
  const def = kind === 'equip' ? getEquipById(id) : kind === 'skill' ? getSkillById(id) : getAllyById(id);
  const entry = map[id];
  if (!def || !entry?.owned) return false;
  const needCopies = copiesNeededForUpgrade(entry.level);
  const needGold = goldNeededForUpgrade(entry.level, def.rarity);
  if (entry.copies < needCopies || save.hero.gold < needGold) return false;
  entry.copies -= needCopies;
  save.hero.gold -= needGold;
  entry.level += 1;
  return true;
}

export function upgradeAllPossible(save: GameSave, kind: 'equip' | 'skill' | 'ally'): number {
  const defs = kind === 'equip' ? EQUIPMENT_DEFS : kind === 'skill' ? SKILL_DEFS : ALLY_DEFS;
  let upgraded = 0;
  let changed = true;
  while (changed) {
    changed = false;
    for (const def of defs) {
      if (upgradeOwnedEntity(save, kind, def.id)) {
        upgraded += 1;
        changed = true;
      }
    }
  }
  return upgraded;
}

export function computeOfflineReward(save: GameSave, elapsedSec: number): {
  seconds: number;
  gold: number;
  exp: number;
  kills: number;
} | null {
  if (!save.dungeon.initialized) return null;
  const capped = Math.min(elapsedSec, 8 * 3600);
  if (capped < 25) return null;
  const stats = computeStats(save);
  const metrics = getWaveBaseMetrics(save.dungeon.step, save.dungeon.clearCount);
  const killsPerMin = Math.max(4, Math.min(30, Math.round((stats.atk * stats.aspd) / Math.max(1, metrics.hp) * 35)));
  const kills = Math.max(1, Math.floor((capped / 60) * killsPerMin * 0.65));
  const gold = Math.round(kills * metrics.gold * stats.goldMult * 0.6);
  const exp = Math.round(kills * metrics.exp * stats.expMult * 0.5);
  return { seconds: Math.round(capped), gold, exp, kills };
}

export function formatBonusSummary(bonus: StatBonus, scale = 1): string[] {
  const out: string[] = [];
  if (bonus.atkPct) out.push(`ATK +${Math.round(bonus.atkPct * scale)}%`);
  if (bonus.hpPct) out.push(`HP +${Math.round(bonus.hpPct * scale)}%`);
  if (bonus.regenPct) out.push(`回復 +${Math.round(bonus.regenPct * scale)}%`);
  if (bonus.aspdPct) out.push(`攻速 +${Math.round(bonus.aspdPct * scale)}%`);
  if (bonus.critRate) out.push(`クリ率 +${Number((bonus.critRate * scale).toFixed(1))}%`);
  if (bonus.critDmg) out.push(`クリ威力 +${Math.round(bonus.critDmg * scale)}%`);
  if (bonus.goldPct) out.push(`G +${Math.round(bonus.goldPct * scale)}%`);
  if (bonus.expPct) out.push(`EXP +${Math.round(bonus.expPct * scale)}%`);
  if (bonus.skillCdPct) out.push(`CT -${Math.round(bonus.skillCdPct * scale)}%`);
  if (bonus.allyDmgPct) out.push(`仲間 +${Math.round(bonus.allyDmgPct * scale)}%`);
  if (bonus.bossDmgPct) out.push(`魔王/ボス +${Math.round(bonus.bossDmgPct * scale)}%`);
  if (bonus.dmgReducePct) out.push(`被ダメ -${Math.round(bonus.dmgReducePct * scale)}%`);
  if (bonus.focusBonusPct) out.push(`集中報酬 +${Math.round(bonus.focusBonusPct * scale)}%`);
  return out;
}

export function formatStepBadge(save: GameSave): string {
  const label = getStepLabel(save.dungeon.step);
  if (isDemonKingStep(save.dungeon.step)) return `${label} 魔王戦`;
  if (isBossStep(save.dungeon.step)) return `${label} エリアボス`;
  return `STAGE ${label}`;
}
