import { SKILL_TREE_NODES } from '../game/data.ts';
import { canUnlockTreeNode } from '../game/engine.ts';
import type { BranchId, GameSave, TrophySkillNodeSnapshot } from '../game/types.ts';

const BRANCH_COLORS: Record<BranchId, { fill: string; stroke: string; line: string; label: string }> = {
  core: { fill: '#f2c14e', stroke: '#7a5411', line: '#c89b3c', label: '覚醒' },
  blade: { fill: '#c94a38', stroke: '#6b1d12', line: '#d46a59', label: '剛剣の道' },
  guard: { fill: '#358c59', stroke: '#17472a', line: '#58a878', label: '守護の道' },
  focus: { fill: '#d99826', stroke: '#6e4909', line: '#e3b24f', label: '財宝・集中' },
};

export function renderSkillTreeHtml(save: GameSave, selectedNodeId: string): string {
  const nodes = SKILL_TREE_NODES;
  const selected = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];
  const currentLv = save.hero.skillTree[selected.id] ?? 0;
  const canUp = canUnlockTreeNode(save, selected.id);
  const parentsMet =
    selected.parentIds.length === 0 ||
    selected.parentIds.every((pid) => (save.hero.skillTree[pid] ?? 0) >= 1);
  const totalInvested = nodes.reduce(
    (sum, n) => sum + (n.id === 'root' ? 0 : (save.hero.skillTree[n.id] ?? 0) * n.costPerLevel),
    0,
  );

  // Build SVG connecting lines
  const lines: string[] = [];
  for (const node of nodes) {
    const lv = save.hero.skillTree[node.id] ?? 0;
    for (const pid of node.parentIds) {
      const parent = nodes.find((p) => p.id === pid);
      if (!parent) continue;
      const pLv = save.hero.skillTree[pid] ?? 0;
      const active = pLv >= 1 && lv >= 1;
      const unlockedPath = pLv >= 1;
      const stroke = active
        ? BRANCH_COLORS[node.branch].line
        : unlockedPath
          ? '#a69276'
          : '#d6cbb8';
      lines.push(
        `<line x1="${parent.x}" y1="${parent.y}" x2="${node.x}" y2="${node.y}" stroke="${stroke}" stroke-width="${active ? 5 : 3}" stroke-linecap="round" ${unlockedPath ? '' : 'stroke-dasharray="5 5"'} />`,
      );
    }
  }

  // Build SVG interactive nodes
  const circles = nodes
    .map((node) => {
      const lv = save.hero.skillTree[node.id] ?? 0;
      const up = canUnlockTreeNode(save, node.id);
      const col = BRANCH_COLORS[node.branch];
      const isSelected = node.id === selected.id;
      const fill = lv >= 1 ? col.fill : up ? '#fff8e8' : '#e8dfd1';
      const stroke = isSelected ? '#241b17' : lv >= 1 ? col.stroke : up ? col.stroke : '#b5a690';
      const textColor = lv >= 1 ? '#fffdf8' : up ? '#3b2e26' : '#857766';
      const isMax = lv >= node.maxLevel;

      return `
        <g class="tree-node-group ${isSelected ? 'is-selected' : ''} ${up ? 'can-up' : ''}" data-tree-node="${node.id}" role="button" tabindex="0" aria-label="${node.name}">
          ${isSelected ? `<rect x="${node.x - 24}" y="${node.y - 24}" width="48" height="48" rx="10" fill="none" stroke="#2c221e" stroke-width="2.5" stroke-dasharray="4 3" />` : ''}
          ${up && !isMax ? `<circle cx="${node.x}" cy="${node.y}" r="22" fill="none" stroke="${col.fill}" stroke-width="2" opacity="0.55" />` : ''}
          <rect x="${node.x - 19}" y="${node.y - 19}" width="38" height="38" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="${isSelected ? 3 : 2}" />
          <text x="${node.x}" y="${node.y - 1}" text-anchor="middle" dominant-baseline="middle" font-size="14" font-family="'DotGothic16', monospace" fill="${textColor}">${node.icon}</text>
          <rect x="${node.x - 16}" y="${node.y + 9}" width="32" height="12" rx="3" fill="${isMax ? '#2c221e' : '#3d3028'}" />
          <text x="${node.x}" y="${node.y + 15.5}" text-anchor="middle" dominant-baseline="middle" font-size="8.5" font-family="'DotGothic16', monospace" fill="${isMax ? '#ffd966' : '#fff8ec'}">${lv}/${node.maxLevel}</text>
        </g>
      `;
    })
    .join('');

  return `
    <div class="tree-wrap">
      <div class="panel-topbar">
        <div class="sp-pill">
          <span class="sp-label">所持SP</span>
          <strong class="pixel-num">${save.hero.sp}</strong>
        </div>
        <div class="tree-meta">振分済: <strong>${totalInvested}</strong> pt</div>
        <button class="btn-ghost btn-sm" id="btn-reset-tree" ${totalInvested === 0 ? 'disabled' : ''}>振り直し</button>
      </div>

      <div class="tree-canvas-box">
        <div class="tree-branch-labels">
          <span class="branch-tag blade">剛剣</span>
          <span class="branch-tag guard">守護</span>
          <span class="branch-tag focus">財宝・集中</span>
        </div>
        <svg viewBox="0 0 420 352" class="skill-tree-svg" aria-label="スキルツリー">
          ${lines.join('')}
          ${circles}
        </svg>
      </div>

      <div class="tree-detail-card">
        <div class="tree-detail-head">
          <span class="tree-detail-badge" style="background:${BRANCH_COLORS[selected.branch].fill}">${selected.icon}</span>
          <div>
            <div class="tree-detail-title">${selected.name} <span class="tree-detail-lv">Lv.${currentLv} / ${selected.maxLevel}</span></div>
            <div class="tree-detail-desc">${selected.desc}</div>
          </div>
        </div>
        <div class="tree-detail-actions">
          ${
            currentLv >= selected.maxLevel
              ? `<span class="badge-max">MAX</span>`
              : !parentsMet
                ? `<span class="badge-lock">前のスキルをLv.1にすると解放</span>`
                : `<button class="btn-primary" id="btn-upgrade-tree-node" data-node-id="${selected.id}" ${canUp ? '' : 'disabled'}>
                    強化する (SP ${selected.costPerLevel})
                  </button>`
          }
        </div>
      </div>
    </div>
  `;
}

export function renderMiniSkillTreeSvg(
  snapshot: TrophySkillNodeSnapshot[],
  width = 160,
  height = 132,
): string {
  const byId = new Map(snapshot.map((n) => [n.id, n]));
  const lines: string[] = [];

  for (const def of SKILL_TREE_NODES) {
    const cur = byId.get(def.id);
    const curLv = cur?.level ?? 0;
    for (const pid of def.parentIds) {
      const parentDef = SKILL_TREE_NODES.find((p) => p.id === pid);
      const pNode = byId.get(pid);
      if (!parentDef) continue;
      const pLv = pNode?.level ?? 0;
      const active = curLv >= 1 && pLv >= 1;
      lines.push(
        `<line x1="${parentDef.x}" y1="${parentDef.y}" x2="${def.x}" y2="${def.y}" stroke="${active ? BRANCH_COLORS[def.branch].line : '#d8cdbc'}" stroke-width="${active ? 7 : 4}" stroke-linecap="round" />`,
      );
    }
  }

  const dots = SKILL_TREE_NODES.map((def) => {
    const lv = byId.get(def.id)?.level ?? 0;
    const col = BRANCH_COLORS[def.branch];
    const r = def.id === 'root' ? 14 : lv >= def.maxLevel ? 14 : lv >= 1 ? 12 : 8;
    const fill = lv >= 1 ? col.fill : '#e6ddd0';
    const stroke = lv >= 1 ? col.stroke : '#b5a690';
    return `<circle cx="${def.x}" cy="${def.y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${lv >= 1 ? 4 : 2.5}" />`;
  }).join('');

  return `<svg viewBox="30 16 360 326" width="${width}" height="${height}" class="mini-tree-svg">${lines.join('')}${dots}</svg>`;
}
