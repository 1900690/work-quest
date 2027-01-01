import { audio } from '../game/audio.ts';
import {
  ALLY_DEFS,
  BIOME_LIST,
  BIOMES,
  DUNGEON_PRESETS,
  EQUIPMENT_DEFS,
  RARITY_COLORS,
  SKILL_DEFS,
  STAT_META,
  TIMER_PRESETS,
  TOTAL_STEPS,
  copiesNeededForUpgrade,
  getAllyById,
  getEquipById,
  getGachaRates,
  getPullsNeededForLevel,
  getSkillById,
  getStepLabel,
  goldNeededForUpgrade,
  isBossStep,
  isDemonKingStep,
} from '../game/data.ts';
import {
  calcBulkUpgrade,
  canPullGacha,
  computeOfflineReward,
  computeStats,
  createTrophySnapshot,
  formatBonusSummary,
  formatNum,
  formatStepBadge,
  getAllyAtkValue,
  getDungeonDisplayName,
  getExpNeeded,
  getSkillEffectValue,
  getWorkTimerRewards,
  grantExp,
  performGachaPull,
  resetSkillTree,
  spawnWaveEnemies,
  upgradeAllPossible,
  upgradeOwnedEntity,
  upgradeTreeNode,
} from '../game/engine.ts';
import { CANVAS_W, GROUND_Y, HERO_X, PixelRenderer } from '../game/renderer.ts';
import { getEntityIconUrl } from '../game/sprites.ts';
import { exportSaveJson, importSaveJson, loadSave, saveGame } from '../game/storage.ts';
import type {
  ActiveEnemy,
  BiomeId,
  BuyMode,
  CoinDrop,
  FloatingText,
  GachaPullResult,
  GachaType,
  GameSave,
  Particle,
  Projectile,
  SkillEffect,
  StatKey,
  TabId,
  TrophyRecord,
} from '../game/types.ts';
import { renderSkillTreeHtml } from './skillTreeView.ts';
import { escapeHtml, renderTrophyModalHtml, renderTrophyTabHtml } from './trophyView.ts';

const STAT_KEYS: StatKey[] = ['atk', 'hp', 'regen', 'aspd', 'critRate', 'critDmg'];

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'stats', label: '育成', icon: '▲' },
  { id: 'tree', label: 'スキル木', icon: '❖' },
  { id: 'equip', label: '装備', icon: '剣' },
  { id: 'skills', label: 'スキル', icon: '炎' },
  { id: 'allies', label: '仲間', icon: '友' },
  { id: 'gacha', label: 'ガチャ', icon: '箱' },
  { id: 'trophy', label: 'トロフィー', icon: '杯' },
];

export class WorkQuestApp {
  private root: HTMLElement;
  private save: GameSave;
  private renderer!: PixelRenderer;
  private activeTab: TabId = 'stats';
  private selectedTreeNode = 'root';
  private openTrophy: TrophyRecord | null = null;
  private gachaResults: GachaPullResult[] | null = null;
  private timerCompletedModal: { tickets: number; gold: number; sp: number; minutes: number } | null = null;
  private clearModalTrophy: TrophyRecord | null = null;
  private showNewDungeonModal = false;
  private newDungeonName = '';
  private newDungeonBiome: BiomeId = 'meadow';
  private showEndConfirm = false;
  private showSaveModal: 'export' | 'import' | null = null;
  private equipFilter: 'all' | 'weapon' | 'armor' | 'accessory' = 'all';

  // Live simulation state
  private lastFrameMs = 0;
  private saveAccum = 0;
  private uiAccum = 0;
  private timerTickAccum = 0;

  private scrollX = 0;
  private heroAnimTime = 0;
  private heroHp = 120;
  private heroAttackCd = 0;
  private heroSlashTimer = 0;
  private heroHitFlash = 0;
  private hasteTimer = 0;
  private skillCooldowns: number[] = [0, 0, 0, 0];
  private allyTimers: number[] = [0, 0, 0, 0];
  private bossTimerLeft: number | null = null;
  private bossTimerMax = 30;
  private enemies: ActiveEnemy[] = [];
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private coins: CoinDrop[] = [];
  private floatingTexts: FloatingText[] = [];
  private skillEffects: SkillEffect[] = [];
  private shakeTimer = 0;
  private shakeStrength = 0;
  private bannerText: string | null = null;
  private bannerColor = '#ffd966';
  private bannerTimer = 0;
  private waveRespawnDelay = 0;

  constructor(root: HTMLElement) {
    this.root = root;
    this.save = loadSave();
    audio.enabled = this.save.soundEnabled;

    // Reconcile running timer across reload
    if (this.save.timer.running && this.save.timer.endAtMs) {
      const rem = Math.max(0, Math.ceil((this.save.timer.endAtMs - Date.now()) / 1000));
      this.save.timer.remainingSec = rem;
      if (rem === 0) {
        this.completeTimer();
      }
    }

    const stats = computeStats(this.save);
    this.heroHp = stats.maxHp;

    if (!this.save.dungeon.initialized) {
      this.showNewDungeonModal = true;
      this.newDungeonBiome = 'meadow';
    }
  }

  start(): void {
    this.mountShell();
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.renderer = new PixelRenderer(canvas);

    // Offline catchup if returning after closing tab
    if (this.save.dungeon.initialized) {
      const elapsedSec = (Date.now() - this.save.savedAtMs) / 1000;
      const offline = computeOfflineReward(this.save, elapsedSec);
      if (offline) {
        this.save.hero.gold += offline.gold;
        grantExp(this.save, offline.exp);
        this.showToast(`おかえり！放置報酬 +${formatNum(offline.gold)}G / ${offline.kills}体撃破`);
      }
    }

    this.spawnCurrentWave();
    this.updateAllUi();

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        saveGame(this.save);
      } else {
        this.syncWallClockTimer();
      }
    });
    window.addEventListener('beforeunload', () => saveGame(this.save));

    this.lastFrameMs = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  private mountShell(): void {
    const logoUrl = getEntityIconUrl('sword', '#ffd966', '#fff7d6', 2);
    this.root.innerHTML = `
      <div class="app-shell">
        <header class="top-bar">
          <div class="brand-group">
            <img src="${logoUrl}" alt="" class="brand-logo pixel-icon" />
            <div style="min-width:0">
              <h1 class="brand-title">ワーククエスト</h1>
              <div class="dungeon-name-line" id="header-dungeon-line"></div>
            </div>
          </div>
          <div class="top-resources">
            <div class="res-pill gold">
              <span class="res-label">GOLD</span>
              <span class="res-val" id="res-gold">0</span>
            </div>
            <div class="res-pill ticket">
              <span class="res-label">ガチャ券</span>
              <span class="res-val" id="res-tickets">0</span>
            </div>
            <button class="icon-btn" id="btn-sound-toggle" title="サウンド切替">音ON</button>
          </div>
        </header>

        <div class="main-grid">
          <section class="left-col">
            <div class="stage-card">
              <div class="stage-hud" id="stage-hud"></div>
              <div class="canvas-frame">
                <canvas id="game-canvas" width="${CANVAS_W}" height="200" aria-label="横スクロールドット絵バトル画面"></canvas>
              </div>
              <div class="battle-bottom-bar">
                <div class="skill-slots-row" id="battle-skill-slots"></div>
                <button class="auto-toggle-btn" id="btn-auto-skill">AUTO</button>
              </div>
            </div>

            <div class="hero-summary-strip" id="hero-summary-strip"></div>

            <div class="timer-card" id="timer-card"></div>
          </section>

          <section class="right-col">
            <nav class="desktop-tabs" id="desktop-tabs" aria-label="メニュー"></nav>
            <div class="tab-panel" id="tab-panel"></div>
          </section>
        </div>

        <nav class="mobile-nav" id="mobile-nav" aria-label="モバイルメニュー"></nav>
        <div id="modal-root"></div>
        <div class="toast-container" id="toast-container"></div>
      </div>
    `;

    this.bindStaticShellEvents();
  }

  private bindStaticShellEvents(): void {
    document.getElementById('btn-sound-toggle')?.addEventListener('click', () => {
      this.save.soundEnabled = !this.save.soundEnabled;
      audio.enabled = this.save.soundEnabled;
      this.updateHeader();
      saveGame(this.save);
    });

    document.getElementById('btn-auto-skill')?.addEventListener('click', () => {
      this.save.hero.autoSkill = !this.save.hero.autoSkill;
      this.updateSkillBar();
      saveGame(this.save);
    });

    const handleTabClick = (e: Event) => {
      const btn = (e.target as HTMLElement).closest('[data-tab]') as HTMLElement | null;
      if (!btn) return;
      const tab = btn.dataset.tab as TabId;
      if (tab && tab !== this.activeTab) {
        this.activeTab = tab;
        this.updateTabs();
        this.renderActiveTab();
      }
    };

    document.getElementById('desktop-tabs')?.addEventListener('click', handleTabClick);
    document.getElementById('mobile-nav')?.addEventListener('click', handleTabClick);

    document.getElementById('stage-hud')?.addEventListener('click', (e) => {
      const retry = (e.target as HTMLElement).closest('#btn-retry-stage');
      if (retry && this.save.dungeon.farmReturnStep !== null) {
        this.save.dungeon.step = this.save.dungeon.farmReturnStep;
        this.save.dungeon.farmMode = false;
        this.save.dungeon.farmReturnStep = null;
        this.heroHp = computeStats(this.save).maxHp;
        this.spawnCurrentWave();
        this.showBanner(`${getStepLabel(this.save.dungeon.step)} に再挑戦！`, '#ffd966', 1.8);
        this.updateStageHud();
        saveGame(this.save);
      }
    });

    document.getElementById('battle-skill-slots')?.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('[data-cast-slot]') as HTMLElement | null;
      if (!btn) return;
      const idx = Number(btn.dataset.castSlot);
      this.tryCastSkill(idx);
    });

    // Event delegation for timer card
    document.getElementById('timer-card')?.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const preset = target.closest('[data-timer-min]') as HTMLElement | null;
      if (preset && !this.save.timer.running) {
        const min = Number(preset.dataset.timerMin);
        this.selectWorkMinutes(min);
        return;
      }
      if (target.closest('#btn-timer-start')) {
        this.startTimer('work');
        return;
      }
      if (target.closest('#btn-timer-break')) {
        this.startTimer('break');
        return;
      }
      if (target.closest('#btn-timer-cancel')) {
        this.cancelTimer();
        return;
      }
      if (target.closest('#btn-goto-gacha')) {
        this.activeTab = 'gacha';
        this.updateTabs();
        this.renderActiveTab();
      }
    });

    document.getElementById('timer-card')?.addEventListener('change', (e) => {
      const input = (e.target as HTMLElement).closest('#input-custom-min') as HTMLInputElement | null;
      if (input && !this.save.timer.running) {
        const val = Math.max(1, Math.min(120, Math.round(Number(input.value) || 25)));
        this.selectWorkMinutes(val);
      }
    });

    // Event delegation for right tab panel
    document.getElementById('tab-panel')?.addEventListener('click', (e) => this.handleTabPanelClick(e));

    // Event delegation for modals
    document.getElementById('modal-root')?.addEventListener('click', (e) => this.handleModalClick(e));
    document.getElementById('modal-root')?.addEventListener('input', (e) => {
      const inp = (e.target as HTMLElement).closest('#input-dungeon-name') as HTMLInputElement | null;
      if (inp) this.newDungeonName = inp.value;
    });
    document.getElementById('modal-root')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.target as HTMLElement).id === 'input-dungeon-name') {
        this.confirmStartDungeon();
      }
    });
  }

  private handleTabPanelClick(e: Event): void {
    const target = e.target as HTMLElement;

    // Stat buy mode toggle
    const modeBtn = target.closest('[data-buy-mode]') as HTMLElement | null;
    if (modeBtn) {
      const raw = modeBtn.dataset.buyMode;
      this.save.hero.buyMode = (raw === 'max' ? 'max' : Number(raw)) as BuyMode;
      this.renderActiveTab();
      saveGame(this.save);
      return;
    }

    // Stat upgrade
    const statBtn = target.closest('[data-buy-stat]') as HTMLElement | null;
    if (statBtn) {
      const key = statBtn.dataset.buyStat as StatKey;
      const calc = calcBulkUpgrade(key, this.save.hero.statLevels[key], this.save.hero.gold, this.save.hero.buyMode);
      if (calc.count > 0) {
        const oldMax = computeStats(this.save).maxHp;
        this.save.hero.gold -= calc.totalCost;
        this.save.hero.statLevels[key] += calc.count;
        const newMax = computeStats(this.save).maxHp;
        if (newMax > oldMax) this.heroHp += newMax - oldMax;
        audio.upgrade();
        this.updateHeader();
        this.updateHeroStrip();
        this.renderActiveTab();
        saveGame(this.save);
      }
      return;
    }

    // Skill tree selection & actions
    const treeNode = target.closest('[data-tree-node]') as HTMLElement | null;
    if (treeNode) {
      this.selectedTreeNode = treeNode.dataset.treeNode ?? 'root';
      this.renderActiveTab();
      return;
    }
    if (target.closest('#btn-upgrade-tree-node')) {
      const id = (target.closest('#btn-upgrade-tree-node') as HTMLElement).dataset.nodeId!;
      if (upgradeTreeNode(this.save, id)) {
        audio.upgrade();
        this.updateHeroStrip();
        this.updateTabs();
        this.renderActiveTab();
        saveGame(this.save);
      }
      return;
    }
    if (target.closest('#btn-reset-tree')) {
      const refunded = resetSkillTree(this.save);
      if (refunded > 0) {
        this.showToast(`SP ${refunded} を振り直しました`);
        this.updateHeroStrip();
        this.updateTabs();
        this.renderActiveTab();
        saveGame(this.save);
      }
      return;
    }

    // Equip filter
    const eqFilter = target.closest('[data-eq-filter]') as HTMLElement | null;
    if (eqFilter) {
      this.equipFilter = eqFilter.dataset.eqFilter as typeof this.equipFilter;
      this.renderActiveTab();
      return;
    }

    // Equip item
    const eqBtn = target.closest('[data-equip-id]') as HTMLElement | null;
    if (eqBtn) {
      const id = eqBtn.dataset.equipId!;
      const def = getEquipById(id);
      if (def && this.save.hero.equipment[id]?.owned) {
        if (def.slot === 'weapon') this.save.hero.equippedWeapon = id;
        else if (def.slot === 'armor') this.save.hero.equippedArmor = id;
        else this.save.hero.equippedAccessory = id;
        audio.upgrade();
        this.updateHeroStrip();
        this.renderActiveTab();
        saveGame(this.save);
      }
      return;
    }

    // Upgrade single equip / skill / ally
    const upgBtn = target.closest('[data-upgrade-kind]') as HTMLElement | null;
    if (upgBtn) {
      const kind = upgBtn.dataset.upgradeKind as 'equip' | 'skill' | 'ally';
      const id = upgBtn.dataset.upgradeId!;
      if (upgradeOwnedEntity(this.save, kind, id)) {
        audio.upgrade();
        this.updateHeader();
        this.updateHeroStrip();
        this.renderActiveTab();
        saveGame(this.save);
      }
      return;
    }

    // Upgrade ALL
    const upgAllBtn = target.closest('[data-upgrade-all]') as HTMLElement | null;
    if (upgAllBtn) {
      const kind = upgAllBtn.dataset.upgradeAll as 'equip' | 'skill' | 'ally';
      const count = upgradeAllPossible(this.save, kind);
      if (count > 0) {
        audio.levelUp();
        this.showToast(`${count}件をまとめて強化しました！`);
        this.updateHeader();
        this.updateHeroStrip();
        this.renderActiveTab();
        saveGame(this.save);
      } else {
        this.showToast('強化できる対象がありません');
      }
      return;
    }

    // Equip/unequip active skill
    const skToggle = target.closest('[data-toggle-skill]') as HTMLElement | null;
    if (skToggle) {
      const id = skToggle.dataset.toggleSkill!;
      const slots = this.save.hero.equippedSkills;
      const existing = slots.indexOf(id);
      if (existing !== -1) {
        slots[existing] = null;
        this.skillCooldowns[existing] = 0;
      } else {
        const empty = slots.indexOf(null);
        const targetIdx = empty !== -1 ? empty : 3;
        slots[targetIdx] = id;
        this.skillCooldowns[targetIdx] = 0;
      }
      audio.upgrade();
      this.updateSkillBar();
      this.renderActiveTab();
      saveGame(this.save);
      return;
    }

    // Equip/unequip ally
    const alToggle = target.closest('[data-toggle-ally]') as HTMLElement | null;
    if (alToggle) {
      const id = alToggle.dataset.toggleAlly!;
      const slots = this.save.hero.equippedAllies;
      const existing = slots.indexOf(id);
      if (existing !== -1) {
        slots[existing] = null;
      } else {
        const empty = slots.indexOf(null);
        const targetIdx = empty !== -1 ? empty : 3;
        slots[targetIdx] = id;
        this.allyTimers[targetIdx] = 0.2;
      }
      audio.upgrade();
      this.renderActiveTab();
      saveGame(this.save);
      return;
    }

    // Pull gacha (STRICT timer-gated!)
    const gachaBtn = target.closest('[data-pull-gacha]') as HTMLElement | null;
    if (gachaBtn) {
      const type = gachaBtn.dataset.pullGacha as GachaType;
      const count = Number(gachaBtn.dataset.pullCount);
      if (!canPullGacha(this.save, count)) {
        this.showToast('作業タイマー終了後のみ引けます');
        return;
      }
      const res = performGachaPull(this.save, type, count);
      if (res.length > 0) {
        const hasHigh = res.some((r) => r.rarity === 'SSR' || r.rarity === 'UR');
        audio.gachaReveal(hasHigh);
        this.gachaResults = res;
        this.updateHeader();
        this.updateHeroStrip();
        this.updateTimerCard();
        this.updateSkillBar();
        this.updateTabs();
        this.renderActiveTab();
        this.renderModals();
        saveGame(this.save);
      }
      return;
    }

    // Trophy open
    const trBtn = target.closest('[data-open-trophy]') as HTMLElement | null;
    if (trBtn) {
      const id = trBtn.dataset.openTrophy!;
      const found = this.save.trophies.find((t) => t.id === id);
      if (found) {
        this.openTrophy = found;
        this.renderModals();
      }
      return;
    }

    // End current dungeon -> mint trophy & start a newly named one
    if (target.closest('#btn-end-dungeon')) {
      this.showEndConfirm = true;
      this.renderModals();
      return;
    }

    if (target.closest('#btn-export-save')) {
      this.showSaveModal = 'export';
      this.renderModals();
      return;
    }

    if (target.closest('#btn-import-save')) {
      this.showSaveModal = 'import';
      this.renderModals();
      return;
    }
  }

  private handleModalClick(e: Event): void {
    const target = e.target as HTMLElement;

    // Preset dungeon name chip
    const preset = target.closest('[data-dungeon-preset]') as HTMLElement | null;
    if (preset) {
      this.newDungeonName = preset.dataset.dungeonPreset ?? '';
      const inp = document.getElementById('input-dungeon-name') as HTMLInputElement | null;
      if (inp) inp.value = this.newDungeonName;
      return;
    }

    // Biome selection
    const biomeBtn = target.closest('[data-pick-biome]') as HTMLElement | null;
    if (biomeBtn) {
      this.newDungeonBiome = biomeBtn.dataset.pickBiome as BiomeId;
      this.renderModals();
      return;
    }

    if (target.closest('#btn-confirm-dungeon')) {
      this.confirmStartDungeon();
      return;
    }

    // Close trophy detail modal
    if (
      target.closest('#btn-close-trophy-modal') ||
      target.closest('#btn-close-trophy-modal-footer') ||
      target.id === 'trophy-detail-modal'
    ) {
      this.openTrophy = null;
      this.renderModals();
      return;
    }

    // Close gacha modal
    if (
      target.closest('#btn-close-gacha-modal') ||
      target.closest('#btn-ok-gacha-modal') ||
      target.id === 'gacha-result-modal'
    ) {
      this.gachaResults = null;
      this.renderModals();
      return;
    }

    // Close timer complete modal
    if (target.closest('#btn-close-timer-modal') || target.id === 'timer-complete-modal') {
      this.timerCompletedModal = null;
      this.renderModals();
      return;
    }
    if (target.closest('#btn-timer-modal-gacha')) {
      this.timerCompletedModal = null;
      this.activeTab = 'gacha';
      this.updateTabs();
      this.renderActiveTab();
      this.renderModals();
      return;
    }
    if (target.closest('#btn-timer-modal-break')) {
      this.timerCompletedModal = null;
      this.startTimer('break');
      this.renderModals();
      return;
    }

    // Clear modal (Demon King defeated)
    if (target.closest('#btn-close-clear-modal') || target.id === 'clear-trophy-modal') {
      this.clearModalTrophy = null;
      this.renderModals();
      return;
    }
    if (target.closest('#btn-clear-view-trophy')) {
      this.openTrophy = this.clearModalTrophy;
      this.clearModalTrophy = null;
      this.renderModals();
      return;
    }

    // Retire / end dungeon confirm
    if (target.closest('#btn-cancel-end-dungeon') || target.id === 'end-dungeon-modal') {
      this.showEndConfirm = false;
      this.renderModals();
      return;
    }
    if (target.closest('#btn-confirm-end-dungeon')) {
      const trophy = createTrophySnapshot(this.save, 'retire');
      this.save.trophies.push(trophy);
      this.showEndConfirm = false;
      this.openTrophy = trophy;
      this.newDungeonName = '';
      this.newDungeonBiome = BIOME_LIST[(BIOME_LIST.findIndex((b) => b.id === this.save.dungeon.biome) + 1) % BIOME_LIST.length].id;

      // Reset dungeon-scoped run state so next dungeon starts fresh with its own Lv & Skill Tree!
      // Equipment, Skills, Allies, Gacha levels, Tickets, and Trophies carry over!
      this.save.dungeon.initialized = false;
      this.save.dungeon.baseName = '';
      this.save.dungeon.clearCount = 0;
      this.save.dungeon.step = 1;
      this.save.dungeon.highestStepThisRun = 1;
      this.save.dungeon.farmMode = false;
      this.save.dungeon.farmReturnStep = null;
      this.save.dungeon.enemiesDefeatedInWave = 0;
      this.save.timer.dungeonWorkMinutes = 0;

      this.save.hero.level = 1;
      this.save.hero.exp = 0;
      this.save.hero.gold = 40;
      this.save.hero.sp = 1;
      this.save.hero.statLevels = { atk: 1, hp: 1, regen: 1, aspd: 1, critRate: 1, critDmg: 1 };
      for (const k of Object.keys(this.save.hero.skillTree)) {
        this.save.hero.skillTree[k] = k === 'root' ? 1 : 0;
      }

      this.heroHp = computeStats(this.save).maxHp;
      this.enemies = [];
      this.projectiles = [];
      this.particles = [];
      this.coins = [];
      this.floatingTexts = [];
      this.skillEffects = [];
      this.bossTimerLeft = null;
      this.waveRespawnDelay = 0;
      this.hasteTimer = 0;
      this.skillCooldowns = [0, 0, 0, 0];
      this.showNewDungeonModal = true;
      this.showToast(`トロフィー「${trophy.dungeonDisplayName}」を刻印しました！`);
      this.updateAllUi();
      saveGame(this.save);
      return;
    }

    // Save export/import modal
    if (target.closest('#btn-close-save-modal') || target.id === 'save-io-modal') {
      this.showSaveModal = null;
      this.renderModals();
      return;
    }
    if (target.closest('#btn-copy-export')) {
      const ta = document.getElementById('save-io-text') as HTMLTextAreaElement | null;
      if (ta) {
        ta.select();
        navigator.clipboard?.writeText(ta.value).catch(() => {});
        this.showToast('セーブコードをコピーしました');
      }
      return;
    }
    if (target.closest('#btn-do-import')) {
      const ta = document.getElementById('save-io-text') as HTMLTextAreaElement | null;
      if (ta) {
        const imported = importSaveJson(ta.value.trim());
        if (imported) {
          this.save = imported;
          audio.enabled = imported.soundEnabled;
          this.heroHp = computeStats(this.save).maxHp;
          this.showSaveModal = null;
          this.showNewDungeonModal = !this.save.dungeon.initialized;
          this.spawnCurrentWave();
          this.updateAllUi();
          saveGame(this.save);
          this.showToast('セーブデータを読み込みました！');
        } else {
          this.showToast('セーブコードが正しくありません');
        }
      }
    }
  }

  private confirmStartDungeon(): void {
    const clean = (this.newDungeonName || '').trim().slice(0, 20) || '名もなき迷宮';
    this.save.dungeon.initialized = true;
    this.save.dungeon.baseName = clean;
    this.save.dungeon.biome = this.newDungeonBiome;
    this.save.dungeon.clearCount = 0;
    this.save.dungeon.step = 1;
    this.save.dungeon.highestStepThisRun = 1;
    this.save.dungeon.farmMode = false;
    this.save.dungeon.farmReturnStep = null;
    this.save.timer.dungeonWorkMinutes = 0;
    this.showNewDungeonModal = false;
    this.heroHp = computeStats(this.save).maxHp;
    this.spawnCurrentWave();
    this.showBanner(`『${clean}』探索開始！`, '#ffe082', 2.4);
    this.updateAllUi();
    saveGame(this.save);
  }

  // ===== FOCUS TIMER =====
  private selectWorkMinutes(min: number): void {
    this.save.timer.selectedWorkMin = min;
    this.save.timer.mode = 'work';
    this.save.timer.durationSec = min * 60;
    this.save.timer.remainingSec = min * 60;
    this.updateTimerCard();
    saveGame(this.save);
  }

  private startTimer(mode: 'work' | 'break'): void {
    if (this.save.timer.running) return;
    const min = mode === 'work' ? this.save.timer.selectedWorkMin : 5;
    this.save.timer.mode = mode;
    this.save.timer.durationSec = min * 60;
    this.save.timer.remainingSec = min * 60;
    this.save.timer.running = true;
    this.save.timer.endAtMs = Date.now() + min * 60 * 1000;
    this.showToast(mode === 'work' ? `集中タイマー開始！(${min}分)` : '休憩タイマー開始！(5分)');
    this.updateTimerCard();
    this.updateTabs();
    if (this.activeTab === 'gacha') this.renderActiveTab();
    saveGame(this.save);
  }

  private cancelTimer(): void {
    this.save.timer.running = false;
    this.save.timer.endAtMs = null;
    this.save.timer.mode = 'work';
    this.save.timer.durationSec = this.save.timer.selectedWorkMin * 60;
    this.save.timer.remainingSec = this.save.timer.durationSec;
    this.showToast('タイマーを中断しました（ガチャは解放されません）');
    this.updateTimerCard();
    if (this.activeTab === 'gacha') this.renderActiveTab();
    saveGame(this.save);
  }

  private syncWallClockTimer(): void {
    if (!this.save.timer.running || !this.save.timer.endAtMs) return;
    const rem = Math.max(0, Math.ceil((this.save.timer.endAtMs - Date.now()) / 1000));
    this.save.timer.remainingSec = rem;
    if (rem <= 0) {
      this.completeTimer();
    }
  }

  private completeTimer(): void {
    const mode = this.save.timer.mode;
    const minutes = Math.max(1, Math.round(this.save.timer.durationSec / 60));
    this.save.timer.running = false;
    this.save.timer.endAtMs = null;
    this.save.timer.mode = 'work';
    this.save.timer.durationSec = this.save.timer.selectedWorkMin * 60;
    this.save.timer.remainingSec = this.save.timer.durationSec;

    if (mode === 'work') {
      const reward = getWorkTimerRewards(this.save, minutes);
      this.save.timer.tickets += reward.tickets;
      this.save.timer.completedSessions += 1;
      this.save.timer.totalWorkMinutes += minutes;
      this.save.timer.dungeonWorkMinutes += minutes;
      this.save.hero.gold += reward.gold;
      this.save.hero.sp += reward.sp;
      this.save.timer.lastRewardSummary = {
        tickets: reward.tickets,
        gold: reward.gold,
        sp: reward.sp,
        minutes,
        atMs: Date.now(),
      };
      this.timerCompletedModal = {
        tickets: reward.tickets,
        gold: reward.gold,
        sp: reward.sp,
        minutes,
      };
      audio.timerComplete();
      this.showBanner('タイマー完了！ガチャ解放！', '#7ee3a8', 3.0);
    } else {
      audio.upgrade();
      this.showToast('休憩終了！次の集中を始めましょう');
    }

    this.updateHeader();
    this.updateHeroStrip();
    this.updateTimerCard();
    this.updateTabs();
    if (this.activeTab === 'gacha' || this.activeTab === 'tree') this.renderActiveTab();
    this.renderModals();
    saveGame(this.save);
  }

  // ===== BATTLE SIMULATION LOOP =====
  private loop(nowMs: number): void {
    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;
    const dt = Math.min(0.1, Math.max(0.001, rawDt));

    this.stepSimulation(dt);
    this.renderer.render(
      {
        save: this.save,
        heroHp: this.heroHp,
        heroMaxHp: computeStats(this.save, this.hasteTimer > 0).maxHp,
        scrollX: this.scrollX,
        heroAnimTime: this.heroAnimTime,
        heroSlashTimer: this.heroSlashTimer,
        heroHitFlash: this.heroHitFlash,
        hasteTimer: this.hasteTimer,
        bossTimerLeft: this.bossTimerLeft,
        bossTimerMax: this.bossTimerMax,
        enemies: this.enemies,
        projectiles: this.projectiles,
        particles: this.particles,
        coins: this.coins,
        floatingTexts: this.floatingTexts,
        skillEffects: this.skillEffects,
        shakeTimer: this.shakeTimer,
        shakeStrength: this.shakeStrength,
        bannerText: this.bannerText,
        bannerColor: this.bannerColor,
        bannerTimer: this.bannerTimer,
      },
      dt,
    );

    this.saveAccum += dt;
    if (this.saveAccum >= 3.5) {
      this.saveAccum = 0;
      saveGame(this.save);
    }

    this.uiAccum += dt;
    if (this.uiAccum >= 0.14) {
      this.uiAccum = 0;
      this.updateHeader();
      this.updateHeroStrip();
      this.updateSkillCooldownUi();
    }

    this.timerTickAccum += dt;
    if (this.timerTickAccum >= 0.25) {
      this.timerTickAccum = 0;
      if (this.save.timer.running) {
        this.syncWallClockTimer();
        this.updateTimerClockOnly();
      }
    }

    requestAnimationFrame((t) => this.loop(t));
  }

  private stepSimulation(dt: number): void {
    this.heroAnimTime += dt;
    if (this.heroSlashTimer > 0) this.heroSlashTimer = Math.max(0, this.heroSlashTimer - dt);
    if (this.heroHitFlash > 0) this.heroHitFlash = Math.max(0, this.heroHitFlash - dt);
    if (this.hasteTimer > 0) this.hasteTimer = Math.max(0, this.hasteTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);

    const stats = computeStats(this.save, this.hasteTimer > 0);
    // Keep HP bounded and regenerate smoothly
    this.heroHp = Math.min(stats.maxHp, this.heroHp + stats.regen * dt);

    // Cooldowns tick down
    for (let i = 0; i < 4; i++) {
      if (this.skillCooldowns[i] > 0) this.skillCooldowns[i] = Math.max(0, this.skillCooldowns[i] - dt);
    }

    // Update particles / coins / floating text / effects
    this.updateVfx(dt);

    // Wait on dungeon onboarding modal so world scrolls peacefully
    if (!this.save.dungeon.initialized) {
      this.scrollX += 46 * dt;
      return;
    }

    // Handle respawn delay after wave clear
    if (this.waveRespawnDelay > 0) {
      this.scrollX += 88 * dt;
      this.waveRespawnDelay -= dt;
      if (this.waveRespawnDelay <= 0) {
        this.spawnCurrentWave();
      }
      return;
    }

    // Check if hero is engaged with an enemy
    const engagedEnemy = this.enemies.find((e) => e.x <= HERO_X + (e.isBoss ? 56 : 38));
    if (!engagedEnemy) {
      this.scrollX += 80 * dt;
      for (const e of this.enemies) {
        e.x -= 66 * dt;
      }
    } else {
      this.scrollX += 10 * dt;
      // Pull rear enemies slightly closer
      for (const e of this.enemies) {
        const minX = HERO_X + (e.isBoss ? 54 : 36);
        if (e.x > minX) e.x = Math.max(minX, e.x - 42 * dt);
      }
    }

    // Enemy hit flash
    for (const e of this.enemies) {
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    }

    // Hero auto attack
    if (engagedEnemy) {
      this.heroAttackCd -= dt;
      if (this.heroAttackCd <= 0) {
        this.heroAttackCd = 1 / Math.max(0.5, stats.aspd);
        this.heroSlashTimer = 0.14;
        const isCrit = Math.random() * 100 < stats.critRate;
        let dmg = stats.atk * (isCrit ? stats.critDmg / 100 : 1);
        if (engagedEnemy.isBoss) dmg *= stats.bossDmgMult;
        dmg = Math.round(dmg * (0.94 + Math.random() * 0.12));
        this.damageEnemy(engagedEnemy, dmg, isCrit ? '#ffd966' : '#fffdf7', isCrit ? 1.3 : 1.0, isCrit);
        if (isCrit) {
          audio.crit();
          this.shake(0.1, 2.5);
        } else {
          audio.slash();
        }
      }
    }

    // Auto-cast active skills when fighting
    if (this.save.hero.autoSkill && this.enemies.length > 0 && engagedEnemy) {
      for (let i = 0; i < 4; i++) {
        const skId = this.save.hero.equippedSkills[i];
        if (!skId || this.skillCooldowns[i] > 0) continue;
        const def = getSkillById(skId);
        if (def?.kind === 'heal' && this.heroHp / stats.maxHp > 0.72) continue;
        this.tryCastSkill(i);
        break;
      }
    }

    // Allies act!
    this.save.hero.equippedAllies.forEach((allyId, idx) => {
      if (!allyId) return;
      const def = getAllyById(allyId);
      const state = this.save.hero.allies[allyId];
      if (!def || !state?.owned) return;
      this.allyTimers[idx] -= dt;
      if (this.allyTimers[idx] <= 0) {
        if (def.role === 'healer') {
          if (this.heroHp < stats.maxHp) {
            const healAmt = Math.round(stats.maxHp * (0.045 + state.level * 0.01));
            this.heroHp = Math.min(stats.maxHp, this.heroHp + healAmt);
            this.spawnFloatingText(HERO_X, GROUND_Y - 38, `+${formatNum(healAmt)}`, '#7ee3a8', 0.95);
            this.allyTimers[idx] = def.attackInterval;
          } else {
            this.allyTimers[idx] = 0.5;
          }
        } else if (this.enemies.length > 0) {
          const target = this.enemies[0];
          const dmg = getAllyAtkValue(allyId, state.level, stats);
          const actualDmg = target.isBoss ? Math.round(dmg * stats.bossDmgMult) : dmg;
          if (def.role === 'ranged') {
            this.projectiles.push({
              x: HERO_X - 24 - idx * 20,
              y: GROUND_Y - 22 - (idx % 2) * 8,
              tx: target.x,
              ty: target.y - 16,
              vx: 260,
              vy: 0,
              color: def.accent,
              size: def.spriteKey === 'ally_owl' ? 4 : 3,
              life: 0.7,
              maxLife: 0.7,
              kind: def.spriteKey === 'ally_elf' ? 'arrow' : 'orb',
            });
          }
          this.damageEnemy(target, actualDmg, '#cfefff', 0.85, false);
          this.allyTimers[idx] = def.attackInterval;
        }
      }
    });

    // Enemy attacks
    for (const e of this.enemies) {
      if (e.x <= HERO_X + (e.isBoss ? 58 : 42)) {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackTimer = e.attackInterval;
          const raw = e.atk * stats.dmgReduceMult;
          const taken = Math.max(1, Math.round(raw * (0.9 + Math.random() * 0.2)));
          this.heroHp -= taken;
          this.heroHitFlash = 0.14;
          this.spawnFloatingText(HERO_X - 6, GROUND_Y - 34, `-${formatNum(taken)}`, '#ff9482', 0.9);
          if (this.heroHp <= 0) {
            this.handleDefeat('勇者が倒れた…');
            return;
          }
        }
      }
    }

    // Boss countdown timer
    if (this.bossTimerLeft !== null) {
      this.bossTimerLeft -= dt;
      if (this.bossTimerLeft <= 0) {
        this.handleDefeat('制限時間オーバー…');
        return;
      }
    }

    // Check killed enemies
    const alive: ActiveEnemy[] = [];
    let waveCleared = false;
    for (const e of this.enemies) {
      if (e.hp <= 0) {
        this.handleEnemyKilled(e, stats.killHealPct, stats.maxHp);
      } else {
        alive.push(e);
      }
    }
    this.enemies = alive;
    if (this.enemies.length === 0) {
      waveCleared = true;
    }

    if (waveCleared) {
      this.handleWaveClear();
    }
  }

  private damageEnemy(
    enemy: ActiveEnemy,
    dmg: number,
    color: string,
    scale: number,
    isCrit: boolean,
  ): void {
    enemy.hp -= dmg;
    enemy.hitFlash = 0.1;
    this.spawnFloatingText(
      enemy.x + (Math.random() - 0.5) * 18,
      enemy.y - (enemy.isBoss ? 48 : 26),
      isCrit ? `${formatNum(dmg)}!` : formatNum(dmg),
      color,
      scale,
    );
    this.spawnBurst(enemy.x, enemy.y - 14, isCrit ? '#ffd966' : enemy.accent, isCrit ? 6 : 3);
  }

  private handleEnemyKilled(e: ActiveEnemy, killHealPct: number, maxHp: number): void {
    this.save.dungeon.totalDefeated += 1;
    this.save.hero.gold += e.goldDrop;
    const lvUps = grantExp(this.save, e.expDrop);
    if (killHealPct > 0) {
      this.heroHp = Math.min(maxHp, this.heroHp + (maxHp * killHealPct) / 100);
    }

    // Bouncing gold coins!
    const coinCount = e.isDemonKing ? 10 : e.isBoss ? 6 : 3;
    for (let i = 0; i < coinCount; i++) {
      this.coins.push({
        x: e.x + (Math.random() - 0.5) * 18,
        y: e.y - 10,
        vx: (Math.random() - 0.35) * 75,
        vy: -75 - Math.random() * 55,
        life: 0.95,
        collected: false,
      });
    }
    this.spawnBurst(e.x, e.y - 12, e.tint, e.isBoss ? 18 : 10);
    audio.coin();

    if (lvUps > 0) {
      audio.levelUp();
      this.spawnFloatingText(HERO_X, GROUND_Y - 48, `LEVEL UP! +${lvUps}SP`, '#ffe066', 1.25);
      this.heroHp = computeStats(this.save).maxHp;
      this.updateTabs();
    }
  }

  private handleWaveClear(): void {
    this.bossTimerLeft = null;

    if (this.save.dungeon.farmMode) {
      // Loop farming the exact step BEFORE defeat!
      this.waveRespawnDelay = 0.45;
      return;
    }

    if (isDemonKingStep(this.save.dungeon.step)) {
      // DEMON KING DEFEATED -> Award Trophy, append clear count to name, strengthen enemies & loop!
      const newClearCount = this.save.dungeon.clearCount + 1;
      const trophy = createTrophySnapshot(this.save, 'clear', newClearCount);
      this.save.trophies.push(trophy);
      this.save.dungeon.clearCount = newClearCount;
      this.save.dungeon.step = 1;
      this.save.dungeon.highestStepThisRun = 1;
      this.save.hero.sp += 3;
      this.heroHp = computeStats(this.save).maxHp;
      this.clearModalTrophy = trophy;
      audio.bossClear();
      this.showBanner(`魔王撃破！${getDungeonDisplayName(this.save)} 開幕！`, '#ffd966', 3.5);
      this.waveRespawnDelay = 1.1;
      this.updateAllUi();
      this.renderModals();
      saveGame(this.save);
      return;
    }

    // Advance to next step
    this.save.dungeon.step = Math.min(TOTAL_STEPS, this.save.dungeon.step + 1);
    if (this.save.dungeon.step > this.save.dungeon.highestStepThisRun) {
      this.save.dungeon.highestStepThisRun = this.save.dungeon.step;
    }
    this.waveRespawnDelay = 0.55;
    this.updateStageHud();
  }

  private handleDefeat(reasonText: string): void {
    const failedStep = this.save.dungeon.step;
    const farmStep = Math.max(1, failedStep - 1);
    this.save.dungeon.farmMode = failedStep > 1;
    this.save.dungeon.farmReturnStep = failedStep > 1 ? failedStep : null;
    this.save.dungeon.step = farmStep;

    this.bossTimerLeft = null;
    this.heroHp = computeStats(this.save).maxHp;
    this.enemies = [];
    this.waveRespawnDelay = 0.7;

    audio.defeat();
    const label = getStepLabel(farmStep);
    this.showBanner(
      failedStep > 1 ? `${reasonText} ${label} を周回して強化！` : `${reasonText} 立て直して再戦！`,
      '#ff9b85',
      2.8,
    );
    this.updateStageHud();
    saveGame(this.save);
  }

  private spawnCurrentWave(): void {
    this.enemies = spawnWaveEnemies(this.save, CANVAS_W);
    if (isBossStep(this.save.dungeon.step) || isDemonKingStep(this.save.dungeon.step)) {
      this.bossTimerMax = isDemonKingStep(this.save.dungeon.step) ? 40 : 30;
      this.bossTimerLeft = this.bossTimerMax;
      if (isDemonKingStep(this.save.dungeon.step)) {
        const biome = BIOMES[this.save.dungeon.biome];
        this.showBanner(`魔王 ${biome.demonKingName} 現る！`, '#ffd966', 2.4);
      }
    } else {
      this.bossTimerLeft = null;
    }
    this.updateStageHud();
  }

  private tryCastSkill(slotIdx: number): void {
    const skillId = this.save.hero.equippedSkills[slotIdx];
    if (!skillId || this.skillCooldowns[slotIdx] > 0) return;
    const def = getSkillById(skillId);
    const entry = this.save.hero.skills[skillId];
    if (!def || !entry?.owned) return;

    const stats = computeStats(this.save, this.hasteTimer > 0);
    this.skillCooldowns[slotIdx] = def.cooldown * stats.skillCdMult;

    if (def.kind === 'heal') {
      const heal = Math.round(stats.maxHp * Math.min(0.85, getSkillEffectValue(skillId, entry.level)));
      this.heroHp = Math.min(stats.maxHp, this.heroHp + heal);
      this.skillEffects.push({
        kind: 'heal',
        x: HERO_X,
        y: GROUND_Y - 12,
        life: 0.65,
        maxLife: 0.65,
        color: def.color,
        accent: def.accent,
      });
      this.spawnFloatingText(HERO_X, GROUND_Y - 40, `+${formatNum(heal)}`, '#7ee3a8', 1.15);
      audio.upgrade();
      return;
    }

    if (def.kind === 'haste') {
      this.hasteTimer = 6.0;
      this.spawnFloatingText(HERO_X, GROUND_Y - 44, '戦意高揚！', '#ffe066', 1.15);
      audio.levelUp();
      return;
    }

    const targets = def.aoe ? this.enemies : this.enemies.slice(0, 1);
    const centerX = targets.length > 0 ? targets[0].x : HERO_X + 110;
    this.skillEffects.push({
      kind: def.kind,
      x: centerX,
      y: GROUND_Y - 18,
      life: 0.5,
      maxLife: 0.5,
      color: def.color,
      accent: def.accent,
    });
    this.shake(0.18, def.kind === 'meteor' || def.kind === 'holy' ? 4.5 : 2.5);
    audio.crit();

    const mult = getSkillEffectValue(skillId, entry.level);
    for (const enemy of targets) {
      for (let h = 0; h < def.hits; h++) {
        let dmg = stats.atk * mult;
        if (enemy.isBoss) dmg *= stats.bossDmgMult;
        this.damageEnemy(enemy, Math.round(dmg), def.accent, 1.22, true);
      }
    }

    if (def.kind === 'holy') {
      const heal = Math.round(stats.maxHp * 0.15);
      this.heroHp = Math.min(stats.maxHp, this.heroHp + heal);
      this.spawnFloatingText(HERO_X, GROUND_Y - 40, `+${formatNum(heal)}`, '#7ee3a8', 1.0);
    }
  }

  private updateVfx(dt: number): void {
    // Coins arc & magnetize to hero
    const nextCoins: CoinDrop[] = [];
    for (const c of this.coins) {
      c.life -= dt;
      if (c.life > 0.45) {
        c.x += c.vx * dt;
        c.vy += 260 * dt;
        c.y += c.vy * dt;
        if (c.y > GROUND_Y - 3) {
          c.y = GROUND_Y - 3;
          c.vy = -c.vy * 0.4;
          c.vx *= 0.7;
        }
      } else {
        c.x += (HERO_X - c.x) * Math.min(1, dt * 11);
        c.y += (GROUND_Y - 18 - c.y) * Math.min(1, dt * 11);
      }
      if (c.life > 0) nextCoins.push(c);
    }
    this.coins = nextCoins;

    // Projectiles
    this.projectiles = this.projectiles.filter((p) => {
      p.life -= dt;
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 8 || p.life <= 0) return false;
      p.x += (dx / dist) * 280 * dt;
      p.y += (dy / dist) * 280 * dt;
      return true;
    });

    // Particles
    this.particles = this.particles.filter((pt) => {
      pt.life -= dt;
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      return pt.life > 0;
    });

    // Floating damage text
    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.life -= dt;
      ft.y += ft.vy * dt;
      return ft.life > 0;
    });

    // Skill VFX
    this.skillEffects = this.skillEffects.filter((ef) => {
      ef.life -= dt;
      return ef.life > 0;
    });
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 100,
        vy: -25 - Math.random() * 80,
        size: Math.random() > 0.5 ? 3 : 2,
        color,
        life: 0.28 + Math.random() * 0.25,
        maxLife: 0.53,
        gravity: 210,
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -28,
      text,
      color,
      scale,
      life: 0.68,
      maxLife: 0.68,
    });
  }

  private shake(duration: number, strength: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeStrength = Math.max(this.shakeStrength, strength);
  }

  private showBanner(text: string, color: string, duration = 2.0): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = duration;
  }

  private showToast(msg: string): void {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  // ===== UI RENDERING (Surgical updates keep 60fps silky!) =====
  private updateAllUi(): void {
    this.updateHeader();
    this.updateStageHud();
    this.updateSkillBar();
    this.updateHeroStrip();
    this.updateTimerCard();
    this.updateTabs();
    this.renderActiveTab();
    this.renderModals();
  }

  private updateHeader(): void {
    const goldEl = document.getElementById('res-gold');
    if (goldEl) goldEl.textContent = formatNum(this.save.hero.gold);

    const tktEl = document.getElementById('res-tickets');
    if (tktEl) tktEl.textContent = `${this.save.timer.tickets}枚`;

    const soundBtn = document.getElementById('btn-sound-toggle');
    if (soundBtn) soundBtn.textContent = this.save.soundEnabled ? '音ON' : '音OFF';

    const dLine = document.getElementById('header-dungeon-line');
    if (dLine) {
      if (this.save.dungeon.initialized) {
        const displayName = escapeHtml(getDungeonDisplayName(this.save));
        dLine.innerHTML = `<span>${displayName}</span>${
          this.save.dungeon.clearCount > 0 ? `<span class="clear-chip">討伐 ${this.save.dungeon.clearCount}</span>` : ''
        }`;
      } else {
        dLine.textContent = 'ダンジョン名を入力してください';
      }
    }
  }

  private updateStageHud(): void {
    const hud = document.getElementById('stage-hud');
    if (!hud) return;
    const step = this.save.dungeon.step;
    const badgeClass = isDemonKingStep(step) ? 'is-demon' : isBossStep(step) ? 'is-boss' : '';

    // Area mini-wave dots (1..5 inside current area)
    const areaStart = Math.floor((step - 1) / 5) * 5 + 1;
    const dots = Array.from({ length: 5 }, (_, i) => {
      const s = areaStart + i;
      const cls = ['p-dot'];
      if (isBossStep(s)) cls.push('boss');
      if (s < step) cls.push('done');
      if (s === step) cls.push('now');
      return `<span class="${cls.join(' ')}"></span>`;
    }).join('');

    const farmBadge = this.save.dungeon.farmMode
      ? `<span class="farm-badge">周回中（1つ前の敵）</span>`
      : '';

    const retryBtn =
      this.save.dungeon.farmMode && this.save.dungeon.farmReturnStep !== null
        ? `<button class="btn-retry" id="btn-retry-stage">▶ ${getStepLabel(this.save.dungeon.farmReturnStep)} へ挑戦</button>`
        : `<span style="font-size:11px;color:#cfbfa6">魔王まで ${Math.max(0, TOTAL_STEPS - step)}</span>`;

    hud.innerHTML = `
      <div class="stage-hud-left">
        <span class="stage-badge ${badgeClass}">${formatStepBadge(this.save)}</span>
        <div class="progress-dots">${dots}</div>
        ${farmBadge}
      </div>
      <div>${retryBtn}</div>
    `;
  }

  private updateSkillBar(): void {
    const slotsEl = document.getElementById('battle-skill-slots');
    if (slotsEl) {
      slotsEl.innerHTML = this.save.hero.equippedSkills
        .map((skId, i) => {
          if (!skId) {
            return `<button class="active-skill-btn empty" disabled>空</button>`;
          }
          const def = getSkillById(skId)!;
          const iconUrl = getEntityIconUrl(def.spriteKey, def.color, def.accent, 2);
          return `
            <button class="active-skill-btn" data-cast-slot="${i}" title="${def.name}">
              <img src="${iconUrl}" alt="${def.name}" class="pixel-icon" />
              <span class="sk-label">${def.name}</span>
              <span class="skill-cd-overlay" id="sk-cd-${i}" style="display:none"></span>
            </button>
          `;
        })
        .join('');
    }
    const autoBtn = document.getElementById('btn-auto-skill');
    if (autoBtn) {
      autoBtn.classList.toggle('is-on', this.save.hero.autoSkill);
      autoBtn.textContent = this.save.hero.autoSkill ? 'AUTO ON' : 'AUTO OFF';
    }
    this.updateSkillCooldownUi();
  }

  private updateSkillCooldownUi(): void {
    for (let i = 0; i < 4; i++) {
      const el = document.getElementById(`sk-cd-${i}`);
      if (!el) continue;
      const cd = this.skillCooldowns[i];
      if (cd > 0.05) {
        el.style.display = 'flex';
        el.textContent = cd.toFixed(1);
      } else {
        el.style.display = 'none';
      }
    }
  }

  private updateHeroStrip(): void {
    const strip = document.getElementById('hero-summary-strip');
    if (!strip) return;
    const stats = computeStats(this.save, this.hasteTimer > 0);
    const need = getExpNeeded(this.save.hero.level);
    const pct = Math.min(100, Math.round((this.save.hero.exp / Math.max(1, need)) * 100));
    strip.innerHTML = `
      <div class="hero-lv-box">
        <span>勇者Lv.</span>
        <strong>${this.save.hero.level}</strong>
      </div>
      <div class="exp-track-wrap">
        <div class="exp-track-meta">
          <span>EXP ${formatNum(this.save.hero.exp)} / ${formatNum(need)}</span>
          <span>SP: <strong>${this.save.hero.sp}</strong></span>
        </div>
        <div class="exp-track"><div class="exp-fill" style="width:${pct}%"></div></div>
      </div>
      <div class="hero-mini-stats">
        <span>ATK <strong>${formatNum(stats.atk)}</strong></span>
        <span>HP <strong>${formatNum(Math.ceil(this.heroHp))}/${formatNum(stats.maxHp)}</strong></span>
        <span>SPD <strong>${stats.aspd}</strong></span>
      </div>
    `;
  }

  private formatClock(sec: number): string {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  private updateTimerClockOnly(): void {
    const formatted = this.formatClock(this.save.timer.remainingSec);
    const clock = document.getElementById('timer-clock');
    if (clock) clock.textContent = formatted;
    const gClock = document.getElementById('gacha-lock-clock');
    if (gClock) gClock.textContent = formatted;
  }

  private updateTimerCard(): void {
    const card = document.getElementById('timer-card');
    if (!card) return;
    const t = this.save.timer;
    const preview = getWorkTimerRewards(this.save, t.selectedWorkMin);

    card.classList.toggle('is-running', t.running);
    card.classList.toggle('has-tickets', !t.running && t.tickets > 0);

    const badge = t.running
      ? `<span class="timer-state-badge">${t.mode === 'work' ? '集中中・ガチャ待機' : '休憩中'}</span>`
      : t.tickets > 0
        ? `<span class="timer-state-badge ready">ガチャ解放中！</span>`
        : `<span class="timer-state-badge locked">タイマー終了でガチャ解放</span>`;

    const presetButtons = TIMER_PRESETS.map(
      (p) =>
        `<button class="preset-btn ${t.selectedWorkMin === p.minutes ? 'active' : ''}" data-timer-min="${p.minutes}" ${t.running ? 'disabled' : ''}>${p.label}</button>`,
    ).join('');

    card.innerHTML = `
      <div class="timer-head">
        <div class="timer-title">作業タイマー</div>
        ${badge}
      </div>

      <div class="timer-body">
        <div class="timer-clock" id="timer-clock">${this.formatClock(t.remainingSec)}</div>
        <div class="timer-reward-preview">
          完了報酬: <strong>ガチャ券 +${preview.tickets}枚</strong> / <strong>+${formatNum(preview.gold)}G</strong>${preview.sp > 0 ? ` / <strong>SP +${preview.sp}</strong>` : ''}<br/>
          <span>累計集中: ${t.totalWorkMinutes}分 (${t.completedSessions}回完了)</span>
        </div>
        <div class="timer-controls">
          ${
            t.running
              ? `<button class="btn-danger btn-sm" id="btn-timer-cancel">中断</button>`
              : `<button class="btn-primary" id="btn-timer-start">作業スタート</button>`
          }
        </div>
      </div>

      <div class="timer-presets">
        ${presetButtons}
        <label class="custom-min-wrap">
          任意
          <input id="input-custom-min" class="custom-min-input" type="number" min="1" max="120" value="${t.selectedWorkMin}" ${t.running ? 'disabled' : ''} />
          分
        </label>
      </div>

      ${
        !t.running && t.tickets > 0
          ? `<div class="timer-unlock-banner">
              <span><strong>${t.tickets}枚</strong> のガチャ券が使えます！</span>
              <div style="display:flex;gap:6px">
                <button class="btn-secondary btn-sm" id="btn-goto-gacha">ガチャを引く</button>
                <button class="btn-ghost btn-sm" id="btn-timer-break">5分休憩</button>
              </div>
            </div>`
          : ''
      }
    `;
  }

  private updateTabs(): void {
    const hasSp = this.save.hero.sp > 0;
    const hasTickets = !this.save.timer.running && this.save.timer.tickets > 0;

    const buildButtons = (isMobile: boolean) =>
      TABS.map((t) => {
        const active = t.id === this.activeTab ? 'active' : '';
        let badge = '';
        if (t.id === 'tree' && hasSp) badge = `<span class="tab-badge">${this.save.hero.sp}</span>`;
        if (t.id === 'gacha' && hasTickets) badge = `<span class="tab-dot"></span>`;
        if (isMobile) {
          return `<button class="tab-btn ${active}" data-tab="${t.id}"><span class="tab-icon">${t.icon}</span><span>${t.label}</span>${badge}</button>`;
        }
        return `<button class="tab-btn ${active}" data-tab="${t.id}"><span>${t.label}</span>${badge}</button>`;
      }).join('');

    const dt = document.getElementById('desktop-tabs');
    if (dt) dt.innerHTML = buildButtons(false);
    const mn = document.getElementById('mobile-nav');
    if (mn) mn.innerHTML = buildButtons(true);
  }

  private renderActiveTab(): void {
    const panel = document.getElementById('tab-panel');
    if (!panel) return;
    if (this.activeTab === 'stats') panel.innerHTML = this.buildStatsTab();
    else if (this.activeTab === 'tree') panel.innerHTML = renderSkillTreeHtml(this.save, this.selectedTreeNode);
    else if (this.activeTab === 'equip') panel.innerHTML = this.buildEquipTab();
    else if (this.activeTab === 'skills') panel.innerHTML = this.buildSkillsTab();
    else if (this.activeTab === 'allies') panel.innerHTML = this.buildAlliesTab();
    else if (this.activeTab === 'gacha') panel.innerHTML = this.buildGachaTab();
    else panel.innerHTML = renderTrophyTabHtml(this.save);
  }

  private buildStatsTab(): string {
    const stats = computeStats(this.save, this.hasteTimer > 0);
    const mode = this.save.hero.buyMode;
    const modeBtns: BuyMode[] = [1, 10, 'max'];

    const rows = STAT_KEYS.map((key) => {
      const meta = STAT_META[key];
      const lv = this.save.hero.statLevels[key];
      const calc = calcBulkUpgrade(key, lv, this.save.hero.gold, mode);
      const displayVal =
        key === 'atk'
          ? formatNum(stats.atk)
          : key === 'hp'
            ? formatNum(stats.maxHp)
            : key === 'regen'
              ? `${stats.regen}/s`
              : key === 'aspd'
                ? `${stats.aspd}/s`
                : key === 'critRate'
                  ? `${stats.critRate}%`
                  : `${stats.critDmg}%`;

      const isCapped = (key === 'critRate' && lv >= 65) || (key === 'aspd' && lv >= 85);
      const labelCount = mode === 'max' ? (calc.count > 0 ? `+${calc.count}` : 'MAX') : `+${calc.count || mode}`;

      return `
        <div class="stat-row">
          <div class="stat-info">
            <div class="stat-name-line">
              <span class="stat-short">${meta.short}</span>
              <span class="stat-name">${meta.name}</span>
              <span class="stat-lv">Lv.${lv}</span>
            </div>
            <div class="stat-val-line">現在: <strong>${displayVal}</strong> · ${meta.desc}</div>
          </div>
          <button
            class="btn-primary stat-buy-btn"
            data-buy-stat="${key}"
            ${isCapped || calc.count === 0 ? 'disabled' : ''}
          >
            <span>${isCapped ? '上限' : `強化 ${labelCount}`}</span>
            <span class="cost-sub">${isCapped ? 'MAX' : `${formatNum(calc.totalCost)} G`}</span>
          </button>
        </div>
      `;
    }).join('');

    return `
      <div class="panel-topbar">
        <span class="panel-heading">ステータス強化</span>
        <div class="buy-mode-group">
          ${modeBtns
            .map(
              (m) =>
                `<button class="buy-mode-btn ${mode === m ? 'active' : ''}" data-buy-mode="${m}">${m === 'max' ? 'MAX' : `×${m}`}</button>`,
            )
            .join('')}
        </div>
      </div>
      <div class="stat-list">${rows}</div>
      <div class="stat-hint-card">
        <span>ゴールド補正: <strong>×${stats.goldMult.toFixed(2)}</strong> / 魔王特攻: <strong>×${stats.bossDmgMult.toFixed(2)}</strong></span>
        <span>撃破数: <strong>${formatNum(this.save.dungeon.totalDefeated)}</strong></span>
      </div>
    `;
  }

  private buildEquipTab(): string {
    const slotLabel = { weapon: '武器', armor: '防具', accessory: '装飾' };
    const eqW = getEquipById(this.save.hero.equippedWeapon)!;
    const eqA = getEquipById(this.save.hero.equippedArmor)!;
    const eqR = getEquipById(this.save.hero.equippedAccessory)!;

    const equippedStrip = [
      { label: '武器', def: eqW },
      { label: '防具', def: eqA },
      { label: '装飾', def: eqR },
    ]
      .map(
        ({ label, def }) => `
        <div class="eq-slot-box">
          <span class="slot-type">${label}</span>
          <img src="${getEntityIconUrl(def.spriteKey, def.color, def.accent, 3)}" class="pixel-icon" alt="" />
          <span class="slot-name">${def.name}</span>
        </div>`,
      )
      .join('');

    const filters: { id: 'all' | 'weapon' | 'armor' | 'accessory'; label: string }[] = [
      { id: 'all', label: 'すべて' },
      { id: 'weapon', label: '武器' },
      { id: 'armor', label: '防具' },
      { id: 'accessory', label: '装飾' },
    ];

    const list = EQUIPMENT_DEFS.filter((d) => this.equipFilter === 'all' || d.slot === this.equipFilter)
      .map((def) => {
        const entry = this.save.hero.equipment[def.id] ?? { level: 1, copies: 0, owned: false };
        const rar = RARITY_COLORS[def.rarity];
        const isEquipped =
          this.save.hero.equippedWeapon === def.id ||
          this.save.hero.equippedArmor === def.id ||
          this.save.hero.equippedAccessory === def.id;
        const scale = 1 + (entry.level - 1) * def.perLevelScale;
        const eqText = formatBonusSummary(def.equipBonus, scale).join(' / ');
        const owText = formatBonusSummary(def.ownedBonus, scale).join(' / ');
        const needCopies = copiesNeededForUpgrade(entry.level);
        const needGold = goldNeededForUpgrade(entry.level, def.rarity);
        const canUpg = entry.owned && entry.copies >= needCopies && this.save.hero.gold >= needGold;

        return `
          <div class="item-card ${entry.owned ? '' : 'is-locked'} ${isEquipped ? 'is-equipped' : ''}">
            <div class="item-icon-frame" style="background:${rar.bg};border-color:${rar.border}">
              <span class="rarity-tag" style="background:${rar.bg};border-color:${rar.border};color:${rar.text}">${def.rarity}</span>
              <img src="${getEntityIconUrl(def.spriteKey, def.color, def.accent, 3)}" class="pixel-icon" alt="" />
            </div>
            <div class="item-body">
              <div class="item-title">
                <span>${def.name}</span>
                <span class="item-lv">${entry.owned ? `Lv.${entry.level}` : slotLabel[def.slot]}</span>
              </div>
              <div class="item-desc">装着: ${eqText}</div>
              <div class="item-owned">保有: ${owText}</div>
              ${
                entry.owned
                  ? `<div class="copy-bar"><div class="copy-fill" style="width:${Math.min(100, (entry.copies / needCopies) * 100)}%"></div></div>
                     <div class="item-owned">重複 ${entry.copies}/${needCopies} · 強化費 ${formatNum(needGold)}G</div>`
                  : `<div class="item-owned">装備ガチャで入手</div>`
              }
            </div>
            <div class="item-actions">
              ${
                entry.owned
                  ? `<button class="btn-ghost btn-sm" data-equip-id="${def.id}" ${isEquipped ? 'disabled' : ''}>${isEquipped ? '装着中' : '装着'}</button>
                     <button class="btn-primary btn-sm" data-upgrade-kind="equip" data-upgrade-id="${def.id}" ${canUpg ? '' : 'disabled'}>強化</button>`
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="panel-topbar">
        <span class="panel-heading">装備強化</span>
        <button class="btn-secondary btn-sm" data-upgrade-all="equip">一括強化</button>
      </div>
      <div class="equipped-slots-strip">${equippedStrip}</div>
      <div class="buy-mode-group" style="align-self:flex-start">
        ${filters.map((f) => `<button class="buy-mode-btn ${this.equipFilter === f.id ? 'active' : ''}" data-eq-filter="${f.id}">${f.label}</button>`).join('')}
      </div>
      <div class="item-grid">${list}</div>
    `;
  }

  private buildSkillsTab(): string {
    const equippedStrip = this.save.hero.equippedSkills
      .map((id, i) => {
        if (!id) return `<div class="eq-slot-box"><span class="slot-type">枠${i + 1}</span><span class="slot-name">空き</span></div>`;
        const def = getSkillById(id)!;
        return `
          <div class="eq-slot-box">
            <span class="slot-type">枠${i + 1}</span>
            <img src="${getEntityIconUrl(def.spriteKey, def.color, def.accent, 2)}" class="pixel-icon" alt="" />
            <span class="slot-name">${def.name}</span>
          </div>`;
      })
      .join('');

    const list = SKILL_DEFS.map((def) => {
      const entry = this.save.hero.skills[def.id] ?? { level: 1, copies: 0, owned: false };
      const rar = RARITY_COLORS[def.rarity];
      const isEquipped = this.save.hero.equippedSkills.includes(def.id);
      const needCopies = copiesNeededForUpgrade(entry.level);
      const needGold = goldNeededForUpgrade(entry.level, def.rarity);
      const canUpg = entry.owned && entry.copies >= needCopies && this.save.hero.gold >= needGold;
      const ownedAtk = Math.round(def.ownedAtkPct * (1 + (entry.level - 1) * 0.3));

      return `
        <div class="item-card ${entry.owned ? '' : 'is-locked'} ${isEquipped ? 'is-equipped' : ''}">
          <div class="item-icon-frame" style="background:${rar.bg};border-color:${rar.border}">
            <span class="rarity-tag" style="background:${rar.bg};border-color:${rar.border};color:${rar.text}">${def.rarity}</span>
            <img src="${getEntityIconUrl(def.spriteKey, def.color, def.accent, 3)}" class="pixel-icon" alt="" />
          </div>
          <div class="item-body">
            <div class="item-title">
              <span>${def.name}</span>
              <span class="item-lv">${entry.owned ? `Lv.${entry.level}` : `CT ${def.cooldown}s`}</span>
            </div>
            <div class="item-desc">${def.desc} (CT ${def.cooldown}s)</div>
            <div class="item-owned">保有効果: ATK +${ownedAtk}%</div>
            ${
              entry.owned
                ? `<div class="copy-bar"><div class="copy-fill" style="width:${Math.min(100, (entry.copies / needCopies) * 100)}%"></div></div>
                   <div class="item-owned">重複 ${entry.copies}/${needCopies} · 強化費 ${formatNum(needGold)}G</div>`
                : `<div class="item-owned">スキルガチャで入手</div>`
            }
          </div>
          <div class="item-actions">
            ${
              entry.owned
                ? `<button class="btn-ghost btn-sm" data-toggle-skill="${def.id}">${isEquipped ? '外す' : 'セット'}</button>
                   <button class="btn-primary btn-sm" data-upgrade-kind="skill" data-upgrade-id="${def.id}" ${canUpg ? '' : 'disabled'}>強化</button>`
                : ''
            }
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="panel-topbar">
        <span class="panel-heading">アクティブスキル</span>
        <button class="btn-secondary btn-sm" data-upgrade-all="skill">一括強化</button>
      </div>
      <div class="equipped-slots-strip cols-4">${equippedStrip}</div>
      <div class="item-grid">${list}</div>
    `;
  }

  private buildAlliesTab(): string {
    const equippedStrip = this.save.hero.equippedAllies
      .map((id, i) => {
        if (!id) return `<div class="eq-slot-box"><span class="slot-type">仲間${i + 1}</span><span class="slot-name">空き</span></div>`;
        const def = getAllyById(id)!;
        return `
          <div class="eq-slot-box">
            <span class="slot-type">仲間${i + 1}</span>
            <img src="${getEntityIconUrl(def.spriteKey, def.color, def.accent, 2)}" class="pixel-icon" alt="" />
            <span class="slot-name">${def.name}</span>
          </div>`;
      })
      .join('');

    const roleLabel = { melee: '近接', ranged: '遠距離', healer: '回復' };

    const list = ALLY_DEFS.map((def) => {
      const entry = this.save.hero.allies[def.id] ?? { level: 1, copies: 0, owned: false };
      const rar = RARITY_COLORS[def.rarity];
      const isEquipped = this.save.hero.equippedAllies.includes(def.id);
      const needCopies = copiesNeededForUpgrade(entry.level);
      const needGold = goldNeededForUpgrade(entry.level, def.rarity);
      const canUpg = entry.owned && entry.copies >= needCopies && this.save.hero.gold >= needGold;
      const scale = 1 + (entry.level - 1) * 0.32;

      return `
        <div class="item-card ${entry.owned ? '' : 'is-locked'} ${isEquipped ? 'is-equipped' : ''}">
          <div class="item-icon-frame" style="background:${rar.bg};border-color:${rar.border}">
            <span class="rarity-tag" style="background:${rar.bg};border-color:${rar.border};color:${rar.text}">${def.rarity}</span>
            <img src="${getEntityIconUrl(def.spriteKey, def.color, def.accent, 3)}" class="pixel-icon" alt="" />
          </div>
          <div class="item-body">
            <div class="item-title">
              <span>${def.name}</span>
              <span class="item-lv">${roleLabel[def.role]} · ${entry.owned ? `Lv.${entry.level}` : '未入手'}</span>
            </div>
            <div class="item-desc">${def.desc}</div>
            <div class="item-owned">保有: ATK +${Math.round(def.ownedAtkPct * scale)}% / HP +${Math.round(def.ownedHpPct * scale)}%</div>
            ${
              entry.owned
                ? `<div class="copy-bar"><div class="copy-fill" style="width:${Math.min(100, (entry.copies / needCopies) * 100)}%"></div></div>
                   <div class="item-owned">重複 ${entry.copies}/${needCopies} · 強化費 ${formatNum(needGold)}G</div>`
                : `<div class="item-owned">仲間ガチャで入手</div>`
            }
          </div>
          <div class="item-actions">
            ${
              entry.owned
                ? `<button class="btn-ghost btn-sm" data-toggle-ally="${def.id}">${isEquipped ? '外す' : '同行'}</button>
                   <button class="btn-primary btn-sm" data-upgrade-kind="ally" data-upgrade-id="${def.id}" ${canUpg ? '' : 'disabled'}>強化</button>`
                : ''
            }
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="panel-topbar">
        <span class="panel-heading">仲間編成・強化</span>
        <button class="btn-secondary btn-sm" data-upgrade-all="ally">一括強化</button>
      </div>
      <div class="equipped-slots-strip cols-4">${equippedStrip}</div>
      <div class="item-grid">${list}</div>
    `;
  }

  private buildGachaTab(): string {
    const running = this.save.timer.running;
    const tickets = this.save.timer.tickets;
    const unlocked = !running && tickets > 0;

    const statusHtml = running
      ? `<div class="gacha-status-card locked">
          <div>
            <strong>🔒 作業タイマー進行中</strong><br/>
            <span style="font-size:11.5px">終了するまで全ガチャがロックされます（残り <span id="gacha-lock-clock">${this.formatClock(this.save.timer.remainingSec)}</span>）</span>
          </div>
          <div class="gacha-ticket-big">${tickets}枚</div>
        </div>`
      : tickets === 0
        ? `<div class="gacha-status-card locked">
            <div>
              <strong>🔒 ガチャはタイマー終了後に解放</strong><br/>
              <span style="font-size:11.5px">左の「作業タイマー」を完走するとガチャ券がもらえます</span>
            </div>
            <div class="gacha-ticket-big">0枚</div>
          </div>`
        : `<div class="gacha-status-card unlocked">
            <div>
              <strong>ガチャ解放中！おつかれさまです！</strong><br/>
              <span style="font-size:11.5px">好きなガチャを引いて勇者をパワーアップしよう</span>
            </div>
            <div class="gacha-ticket-big">${tickets}枚</div>
          </div>`;

    const banners: { type: GachaType; title: string; sub: string; iconKey: string; color: string; accent: string }[] = [
      {
        type: 'skill',
        title: 'スキルガチャ',
        sub: '強力な必殺技・回復魔法を入手＆強化',
        iconKey: 'sk_fire',
        color: '#e86a3a',
        accent: '#ffd166',
      },
      {
        type: 'equip',
        title: '装備ガチャ',
        sub: '武器・防具・装飾でステータス大幅UP',
        iconKey: 'sword',
        color: '#c99732',
        accent: '#fff3c4',
      },
      {
        type: 'ally',
        title: '仲間ガチャ',
        sub: '画面を一緒に走るドット絵の仲間を召集',
        iconKey: 'ally_owl',
        color: '#5291c9',
        accent: '#fff3c4',
      },
    ];

    const bannersHtml = banners
      .map((b) => {
        const state = this.save.gacha[b.type];
        const rates = getGachaRates(state.level);
        const need = getPullsNeededForLevel(state.level);
        const iconUrl = getEntityIconUrl(b.iconKey, b.color, b.accent, 3);
        return `
          <div class="gacha-banner ${unlocked ? '' : 'is-locked'}">
            <div class="gacha-banner-head">
              <div class="gacha-banner-title">
                <img src="${iconUrl}" alt="" class="pixel-icon" style="width:28px;height:28px" />
                <span>${b.title}</span>
              </div>
              <span class="gacha-lv-pill">ガチャLv.${state.level}${state.level < 10 ? ` (${state.pulls}/${need})` : ' MAX'}</span>
            </div>
            <div style="font-size:12px;color:var(--ink-muted)">${b.sub}</div>
            <div class="gacha-rates-line">N:${rates.N}% / R:${rates.R}% / SR:${rates.SR}% / SSR:${rates.SSR}% / UR:${rates.UR}%</div>
            <div class="gacha-pull-row">
              <button class="btn-secondary btn-sm" data-pull-gacha="${b.type}" data-pull-count="1" ${canPullGacha(this.save, 1) ? '' : 'disabled'}>1連 (1枚)</button>
              <button class="btn-secondary btn-sm" data-pull-gacha="${b.type}" data-pull-count="5" ${canPullGacha(this.save, 5) ? '' : 'disabled'}>5連 (5枚)</button>
              <button class="btn-primary btn-sm" data-pull-gacha="${b.type}" data-pull-count="10" ${canPullGacha(this.save, 10) ? '' : 'disabled'}>10連 (10枚)</button>
            </div>
            ${!unlocked ? `<div class="gacha-lock-note">${running ? '集中タイマー終了後に引けます' : '作業タイマーを完了して解放しましょう'}</div>` : ''}
          </div>
        `;
      })
      .join('');

    return `
      <div class="panel-topbar">
        <span class="panel-heading">ごほうびガチャ</span>
        <span style="font-size:11px;color:var(--ink-muted)">引くほどガチャLv上昇で高レア率UP</span>
      </div>
      ${statusHtml}
      <div class="gacha-banners">${bannersHtml}</div>
    `;
  }

  private renderModals(): void {
    const root = document.getElementById('modal-root');
    if (!root) return;

    if (this.openTrophy) {
      root.innerHTML = renderTrophyModalHtml(this.openTrophy);
      return;
    }

    if (this.showNewDungeonModal) {
      const biomeOptions = BIOME_LIST.map(
        (b) => `
        <button class="biome-opt ${this.newDungeonBiome === b.id ? 'active' : ''}" data-pick-biome="${b.id}">
          <strong><span class="biome-opt-swatch" style="background:${b.skyTop}"></span>${b.name}</strong>
          <span>魔王: ${b.demonKingName}</span>
        </button>`,
      ).join('');

      root.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h2 class="modal-title">ダンジョンの名前を決めよう</h2>
            <div style="font-size:13px;color:var(--ink-muted);line-height:1.55">
              今日とりくむ仕事やタスクの名前をつけると、<br/>
              魔王撃破や探索終了時に<strong>名前・Lv・スキルツリーを刻んだトロフィー</strong>がもらえます！
            </div>
            <input
              id="input-dungeon-name"
              class="text-input"
              type="text"
              maxlength="20"
              placeholder="例：LP制作、資格勉強、確定申告"
              value="${escapeHtml(this.newDungeonName)}"
            />
            <div class="preset-chip-row">
              ${DUNGEON_PRESETS.map((p) => `<button class="chip-btn" data-dungeon-preset="${p}">${p}</button>`).join('')}
            </div>
            <div>
              <div class="label-small" style="margin-bottom:6px">ダンジョンの景色（魔王の種類も変化）</div>
              <div class="biome-picker">${biomeOptions}</div>
            </div>
            <button class="btn-primary full-w" id="btn-confirm-dungeon">冒険をはじめる</button>
          </div>
        </div>
      `;
      return;
    }

    if (this.timerCompletedModal) {
      const r = this.timerCompletedModal;
      root.innerHTML = `
        <div class="modal-backdrop" id="timer-complete-modal">
          <div class="modal-card">
            <div class="modal-header">
              <h2 class="modal-title">タイマー完了！</h2>
              <button class="icon-close-btn" id="btn-close-timer-modal">×</button>
            </div>
            <div style="font-size:14px;line-height:1.6">
              <strong>${r.minutes}分間の作業おつかれさまでした！</strong><br/>
              ごほうびにガチャが解放されました！
            </div>
            <div class="trophy-stat-grid" style="grid-template-columns:repeat(3,1fr)">
              <div class="t-stat"><span>ガチャ券</span><strong style="color:var(--emerald)">+${r.tickets}枚</strong></div>
              <div class="t-stat"><span>ボーナスG</span><strong>+${formatNum(r.gold)}</strong></div>
              <div class="t-stat"><span>スキルSP</span><strong>+${r.sp}</strong></div>
            </div>
            <div style="display:flex;gap:8px">
              <button class="btn-secondary" style="flex:1" id="btn-timer-modal-gacha">ガチャを引きに行く</button>
              <button class="btn-ghost" id="btn-timer-modal-break">5分休憩</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (this.gachaResults) {
      const cards = this.gachaResults
        .map((r, i) => {
          const rar = RARITY_COLORS[r.rarity];
          const iconUrl = getEntityIconUrl(r.spriteKey, r.color, r.accent, 3);
          return `
            <div class="gacha-res-card" style="background:${rar.bg};border-color:${rar.border};animation-delay:${i * 35}ms">
              <span class="rarity-tag" style="position:static;background:${rar.bg};border-color:${rar.border};color:${rar.text}">${r.rarity}</span>
              <img src="${iconUrl}" alt="" class="pixel-icon" />
              <div class="gacha-res-name">${escapeHtml(r.name)}</div>
              ${r.isNew ? `<span class="gacha-new-tag">NEW</span>` : `<span style="font-size:10px;color:var(--ink-muted)">重複+1</span>`}
            </div>
          `;
        })
        .join('');

      root.innerHTML = `
        <div class="modal-backdrop" id="gacha-result-modal">
          <div class="modal-card">
            <div class="modal-header">
              <h2 class="modal-title">ガチャ結果（${this.gachaResults.length}連）</h2>
              <button class="icon-close-btn" id="btn-close-gacha-modal" aria-label="閉じる">×</button>
            </div>
            <div class="gacha-results-grid">${cards}</div>
            <button class="btn-primary full-w" id="btn-ok-gacha-modal">OK</button>
          </div>
        </div>
      `;
      return;
    }

    if (this.clearModalTrophy) {
      const tr = this.clearModalTrophy;
      const iconUrl = getEntityIconUrl('trophy', '#e6b13c', '#fff4c2', 4);
      root.innerHTML = `
        <div class="modal-backdrop" id="clear-trophy-modal">
          <div class="modal-card">
            <div class="trophy-hero-row">
              <img src="${iconUrl}" alt="" class="pixel-icon trophy-icon-lg" />
              <div>
                <h2 class="modal-title">魔王撃破！クリア！</h2>
                <div style="font-size:13px;color:var(--ink-muted)">
                  トロフィー「<strong>${escapeHtml(tr.dungeonDisplayName)}</strong>」を獲得！
                </div>
              </div>
            </div>
            <div style="font-size:13px;line-height:1.6">
              到達 <strong>Lv.${tr.reachedLevel}</strong> と現在のスキルツリーが刻印されました。<br/>
              次は敵がさらに強化された <strong>${escapeHtml(getDungeonDisplayName(this.save))}</strong> が始まります！（ボーナス SP +3）
            </div>
            <div style="display:flex;gap:8px">
              <button class="btn-secondary" style="flex:1" id="btn-clear-view-trophy">トロフィーを見る</button>
              <button class="btn-primary" style="flex:1" id="btn-close-clear-modal">次の周回へ！</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (this.showEndConfirm) {
      const name = getDungeonDisplayName(this.save);
      root.innerHTML = `
        <div class="modal-backdrop" id="end-dungeon-modal">
          <div class="modal-card">
            <h2 class="modal-title">ダンジョンを終了しますか？</h2>
            <div style="font-size:13px;line-height:1.65">
              「<strong>${escapeHtml(name)}</strong>」の到達レベル（<strong>Lv.${this.save.hero.level}</strong>）とスキルツリー情報をトロフィーに刻印してコレクションに追加します。<br/><br/>
              装備・スキル・仲間・ガチャ券・トロフィーは引き継がれ、新しいダンジョンでは勇者Lvとスキルツリーをフレッシュに育成できます。
            </div>
            <div style="display:flex;gap:8px">
              <button class="btn-ghost" style="flex:1" id="btn-cancel-end-dungeon">キャンセル</button>
              <button class="btn-secondary" style="flex:1" id="btn-confirm-end-dungeon">刻印して次へ</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (this.showSaveModal) {
      const isExport = this.showSaveModal === 'export';
      root.innerHTML = `
        <div class="modal-backdrop" id="save-io-modal">
          <div class="modal-card">
            <div class="modal-header">
              <h2 class="modal-title">${isExport ? 'セーブデータ書き出し' : 'セーブデータ読み込み'}</h2>
              <button class="icon-close-btn" id="btn-close-save-modal">×</button>
            </div>
            <div style="font-size:12px;color:var(--ink-muted)">
              ${isExport ? 'このコードをコピーして別端末（スマホやPC）に貼り付けると引き継げます。' : '書き出したセーブコードを下に貼り付けて読み込んでください。'}
            </div>
            <textarea class="save-textarea" id="save-io-text" ${isExport ? 'readonly' : ''}>${isExport ? escapeHtml(exportSaveJson(this.save)) : ''}</textarea>
            <div style="display:flex;gap:8px">
              ${
                isExport
                  ? `<button class="btn-primary full-w" id="btn-copy-export">コピーする</button>`
                  : `<button class="btn-primary full-w" id="btn-do-import">読み込む</button>`
              }
            </div>
          </div>
        </div>
      `;
      return;
    }

    root.innerHTML = '';
  }
}
