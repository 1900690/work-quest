import { ALLY_DEFS, EQUIPMENT_DEFS, SKILL_DEFS, SKILL_TREE_NODES } from './data.ts';
import type { GameSave, OwnedItemState } from './types.ts';

const SAVE_KEY = 'work_quest_save_v1';

function createInitialMap(ids: string[], starterId?: string): Record<string, OwnedItemState> {
  const map: Record<string, OwnedItemState> = {};
  for (const id of ids) {
    const isStarter = id === starterId;
    map[id] = {
      level: 1,
      copies: 0,
      owned: isStarter,
    };
  }
  return map;
}

export function createDefaultSave(): GameSave {
  const skillTree: Record<string, number> = {};
  for (const node of SKILL_TREE_NODES) {
    skillTree[node.id] = node.id === 'root' ? 1 : 0;
  }

  return {
    version: 1,
    savedAtMs: Date.now(),
    soundEnabled: true,
    dungeon: {
      initialized: false,
      baseName: '',
      biome: 'meadow',
      clearCount: 0,
      step: 1,
      highestStepThisRun: 1,
      farmMode: false,
      farmReturnStep: null,
      enemiesDefeatedInWave: 0,
      totalDefeated: 0,
    },
    hero: {
      level: 1,
      exp: 0,
      gold: 30,
      sp: 1,
      statLevels: {
        atk: 1,
        hp: 1,
        regen: 1,
        aspd: 1,
        critRate: 1,
        critDmg: 1,
      },
      buyMode: 1,
      equippedWeapon: 'w_wood',
      equippedArmor: 'a_tunic',
      equippedAccessory: 'r_copper',
      equippedSkills: ['sk_slash', null, null, null],
      equippedAllies: ['al_slime', null, null, null],
      autoSkill: true,
      skillTree,
      equipment: {
        ...createInitialMap(EQUIPMENT_DEFS.map((e) => e.id)),
        w_wood: { level: 1, copies: 0, owned: true },
        a_tunic: { level: 1, copies: 0, owned: true },
        r_copper: { level: 1, copies: 0, owned: true },
      },
      skills: createInitialMap(SKILL_DEFS.map((s) => s.id), 'sk_slash'),
      allies: createInitialMap(ALLY_DEFS.map((a) => a.id), 'al_slime'),
    },
    timer: {
      mode: 'work',
      durationSec: 25 * 60,
      remainingSec: 25 * 60,
      running: false,
      endAtMs: null,
      selectedWorkMin: 25,
      tickets: 0, // Strictly 0 until a real work timer completes!
      completedSessions: 0,
      totalWorkMinutes: 0,
      dungeonWorkMinutes: 0,
      lastRewardSummary: null,
    },
    gacha: {
      skill: { pulls: 0, level: 1 },
      equip: { pulls: 0, level: 1 },
      ally: { pulls: 0, level: 1 },
    },
    trophies: [],
  };
}

function hydrateSave(raw: Partial<GameSave>): GameSave {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;

  const merged: GameSave = {
    ...base,
    ...raw,
    dungeon: { ...base.dungeon, ...(raw.dungeon ?? {}) },
    hero: {
      ...base.hero,
      ...(raw.hero ?? {}),
      statLevels: { ...base.hero.statLevels, ...(raw.hero?.statLevels ?? {}) },
      skillTree: { ...base.hero.skillTree, ...(raw.hero?.skillTree ?? {}) },
      equipment: { ...base.hero.equipment, ...(raw.hero?.equipment ?? {}) },
      skills: { ...base.hero.skills, ...(raw.hero?.skills ?? {}) },
      allies: { ...base.hero.allies, ...(raw.hero?.allies ?? {}) },
      equippedSkills: raw.hero?.equippedSkills?.length === 4 ? raw.hero.equippedSkills : base.hero.equippedSkills,
      equippedAllies: raw.hero?.equippedAllies?.length === 4 ? raw.hero.equippedAllies : base.hero.equippedAllies,
    },
    timer: { ...base.timer, ...(raw.timer ?? {}) },
    gacha: {
      skill: { ...base.gacha.skill, ...(raw.gacha?.skill ?? {}) },
      equip: { ...base.gacha.equip, ...(raw.gacha?.equip ?? {}) },
      ally: { ...base.gacha.ally, ...(raw.gacha?.ally ?? {}) },
    },
    trophies: Array.isArray(raw.trophies) ? raw.trophies : [],
  };

  // Ensure root node is always at least 1
  if (!merged.hero.skillTree.root || merged.hero.skillTree.root < 1) {
    merged.hero.skillTree.root = 1;
  }

  return merged;
}

export function loadSave(): GameSave {
  try {
    const str = localStorage.getItem(SAVE_KEY);
    if (!str) return createDefaultSave();
    const parsed = JSON.parse(str) as Partial<GameSave>;
    return hydrateSave(parsed);
  } catch {
    return createDefaultSave();
  }
}

export function saveGame(state: GameSave): void {
  try {
    state.savedAtMs = Date.now();
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function exportSaveJson(state: GameSave): string {
  return JSON.stringify(state);
}

export function importSaveJson(json: string): GameSave | null {
  try {
    const parsed = JSON.parse(json) as Partial<GameSave>;
    if (!parsed || typeof parsed !== 'object' || !parsed.hero || !parsed.dungeon) {
      return null;
    }
    return hydrateSave(parsed);
  } catch {
    return null;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // noop
  }
}
