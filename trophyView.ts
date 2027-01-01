import { BIOMES, getStepLabel } from '../game/data.ts';
import { getDungeonDisplayName } from '../game/engine.ts';
import { getEntityIconUrl } from '../game/sprites.ts';
import type { GameSave, TrophyRecord } from '../game/types.ts';
import { renderMiniSkillTreeSvg } from './skillTreeView.ts';

const TIER_META: Record<
  TrophyRecord['tier'],
  { label: string; color: string; accent: string; badgeBg: string }
> = {
  bronze: { label: '銅トロフィー', color: '#c48352', accent: '#f5d6be', badgeBg: '#f0e0d3' },
  silver: { label: '銀トロフィー', color: '#9eb2c4', accent: '#eef5fa', badgeBg: '#e4ecf2' },
  gold: { label: '金トロフィー', color: '#e6b13c', accent: '#fff4c2', badgeBg: '#fbf0cf' },
  crown: { label: '王冠トロフィー', color: '#f59e0b', accent: '#fffbeb', badgeBg: '#fef3c7' },
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}

export function renderTrophyTabHtml(save: GameSave): string {
  const currentName = getDungeonDisplayName(save);
  const biome = BIOMES[save.dungeon.biome];
  const bonusAtk = save.trophies.length * 4;
  const bonusGold = save.trophies.length * 5;

  const cards = save.trophies
    .slice()
    .reverse()
    .map((tr) => {
      const meta = TIER_META[tr.tier];
      const iconUrl = getEntityIconUrl('trophy', meta.color, meta.accent, 3);
      const unlockedCount = tr.skillTreeNodes.filter((n) => n.id !== 'root' && n.level > 0).length;
      return `
        <button class="trophy-card tier-${tr.tier}" data-open-trophy="${tr.id}">
          <div class="trophy-card-top">
            <img src="${iconUrl}" alt="${meta.label}" class="pixel-icon trophy-icon" />
            <div class="trophy-card-info">
              <div class="trophy-card-tier" style="background:${meta.badgeBg}">${meta.label} · ${tr.reason === 'clear' ? '魔王討伐' : '探索完了'}</div>
              <div class="trophy-card-name">${escapeHtml(tr.dungeonDisplayName)}</div>
              <div class="trophy-card-stats">Lv.${tr.reachedLevel} · スキル${unlockedCount}種 (${tr.skillPointsSpent}pt) · 集中${tr.totalFocusMinutes}分</div>
            </div>
          </div>
          <div class="trophy-mini-tree">
            ${renderMiniSkillTreeSvg(tr.skillTreeNodes, 82, 68)}
          </div>
        </button>
      `;
    })
    .join('');

  return `
    <div class="trophy-wrap">
      <div class="current-dungeon-card">
        <div>
          <div class="label-small">現在のダンジョン (${biome.name})</div>
          <div class="dungeon-title-big">${escapeHtml(currentName)}</div>
          <div class="dungeon-sub">
            魔王撃破: <strong>${save.dungeon.clearCount}</strong>回 · 勇者Lv.<strong>${save.hero.level}</strong> · 集中: <strong>${save.timer.dungeonWorkMinutes}</strong>分
          </div>
        </div>
        <button class="btn-secondary btn-sm" id="btn-end-dungeon">
          終了してトロフィー刻印
        </button>
      </div>

      <div class="trophy-bonus-bar">
        <span>コレクション: <strong>${save.trophies.length}</strong>個</span>
        <span>永久効果: <strong>ATK +${bonusAtk}% / G +${bonusGold}%</strong></span>
      </div>

      ${
        save.trophies.length === 0
          ? `<div class="empty-state">
              まだトロフィーがありません。<br/>
              魔王を倒すか、ダンジョンを終了すると<br/>
              <strong>名前・到達Lv・スキルツリー情報</strong>を刻印したトロフィーがもらえます。
            </div>`
          : `<div class="trophy-list">${cards}</div>`
      }

      <div class="save-tools-card">
        <div class="label-small">セーブデータ管理（PC・スマホ引き継ぎ）</div>
        <div class="save-tools-row">
          <button class="btn-ghost btn-sm" id="btn-export-save">データ書き出し</button>
          <button class="btn-ghost btn-sm" id="btn-import-save">データ読み込み</button>
        </div>
      </div>
    </div>
  `;
}

export function renderTrophyModalHtml(trophy: TrophyRecord): string {
  const meta = TIER_META[trophy.tier];
  const iconUrl = getEntityIconUrl('trophy', meta.color, meta.accent, 4);
  const biome = BIOMES[trophy.biome];
  const activeNodes = trophy.skillTreeNodes.filter((n) => n.id !== 'root' && n.level > 0);

  return `
    <div class="modal-backdrop" id="trophy-detail-modal">
      <div class="modal-card trophy-modal-card">
        <div class="modal-header">
          <span class="trophy-tier-pill" style="background:${meta.badgeBg}; border-color:${meta.color}">${meta.label}</span>
          <button class="icon-close-btn" id="btn-close-trophy-modal" aria-label="閉じる">×</button>
        </div>

        <div class="trophy-hero-row">
          <img src="${iconUrl}" alt="${meta.label}" class="pixel-icon trophy-icon-lg" />
          <div>
            <h2 class="trophy-modal-title">${escapeHtml(trophy.dungeonDisplayName)}</h2>
            <div class="trophy-modal-sub">${biome.name} / ${trophy.reason === 'clear' ? '魔王討伐クリア' : 'ダンジョン終了記録'}</div>
            <div class="trophy-modal-date">${formatDate(trophy.acquiredAt)}</div>
          </div>
        </div>

        <div class="trophy-stat-grid">
          <div class="t-stat"><span>到達レベル</span><strong>Lv.${trophy.reachedLevel}</strong></div>
          <div class="t-stat"><span>クリア回数</span><strong>${trophy.clearCount}回</strong></div>
          <div class="t-stat"><span>到達ステージ</span><strong>${getStepLabel(trophy.reachedStep)}</strong></div>
          <div class="t-stat"><span>集中時間</span><strong>${trophy.totalFocusMinutes}分</strong></div>
        </div>

        <div class="trophy-tree-section">
          <div class="trophy-section-title">刻印されたスキルツリー（消費 ${trophy.skillPointsSpent} SP）</div>
          <div class="trophy-tree-box">
            ${renderMiniSkillTreeSvg(trophy.skillTreeNodes, 220, 180)}
          </div>
          ${
            activeNodes.length === 0
              ? `<div class="trophy-no-skills">覚醒のみ（追加スキル未取得）</div>`
              : `<div class="trophy-skill-chips">
                  ${activeNodes
                    .map(
                      (n) =>
                        `<span class="skill-chip branch-${n.branch}">${escapeHtml(n.name)} Lv.${n.level}/${n.maxLevel}</span>`,
                    )
                    .join('')}
                </div>`
          }
        </div>

        <button class="btn-primary full-w" id="btn-close-trophy-modal-footer">閉じる</button>
      </div>
    </div>
  `;
}

export function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
