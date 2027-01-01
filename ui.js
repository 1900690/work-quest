// ============================================================
// ui.js - UIレンダリング・イベントバインディング・スキルツリーSVG・トロフィー詳細
// ============================================================
(() => {
  const D = window.GameData;
  const S = window.Sprites;
  const FX = window.SoundFX;
  const G = window.Game;

  let activeTab = 'status';
  let skillSubTab = 'active'; // 'active' | 'tree'
  let selectedTreeNode = 't_root';
  let selectedPresetMin = 25;
  let dungeonModalMode = 'init'; // 'init' | 'switch'
  let holdTimer = null;
  let holdInterval = null;
  let dirtyTab = true;

  const $ = (id) => document.getElementById(id);

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg, kind = '') {
    const wrap = $('toastWrap');
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function setStaticIcons() {
    $('brandIcon').src = S.getDataURL('hero_1', 3);
    $('iconGold').src = S.getDataURL('coin', 3);
    $('iconKey').src = S.getDataURL('key', 3);
    $('iconSp').src = S.iconURL('spark', 3);
    $('iconLv').src = S.iconURL('star', 3);
    $('iconTimer').src = S.iconURL('clock', 3);
    $('tabIcStatus').src = S.iconURL('sword', 2);
    $('tabIcSkill').src = S.iconURL('spark', 2);
    $('tabIcEquip').src = S.getDataURL('ar_iron', 2);
    $('tabIcComp').src = S.getDataURL('cp_slime', 2);
    $('tabIcGacha').src = S.getDataURL('chest_closed', 2);
    $('tabIcTrophy').src = S.getDataURL('trophy_gold', 2);
  }

  // ===== タイマープリセット描画 =====
  function renderTimerPresets() {
    const row = $('presetRow');
    row.innerHTML = '';
    D.TIMER_PRESETS.forEach(p => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn' + (selectedPresetMin === p.minutes ? ' selected' : '');
      btn.innerHTML = `<span>${p.label}</span><small>${p.tag}</small>`;
      btn.addEventListener('click', () => {
        FX.click();
        selectedPresetMin = p.minutes;
        $('customMinInput').value = p.minutes;
        renderTimerPresets();
        updateRewardPreview();
      });
      row.appendChild(btn);
    });
    updateRewardPreview();
  }

  function updateRewardPreview() {
    const min = Math.max(1, Math.min(240, Number($('customMinInput').value) || 25));
    const rw = D.getKeysForMinutes(min);
    $('rewardPreview').textContent = `完了で 召喚キー +${rw.keys} / SP +${rw.sp}`;
  }

  // ===== 常時HUD更新 =====
  function updateHUD() {
    const st = G.getState();
    const bt = G.getBattle();
    const stats = G.calculateStats();
    const biome = G.getCurrentBiome();

    const baseName = st.dungeon.baseName || '未設定';
    $('hudDungeonName').textContent = baseName;
    if (st.dungeon.clearCount > 0) {
      $('hudClearTag').style.display = 'inline-block';
      $('hudClearTag').textContent = `クリア ${st.dungeon.clearCount}`;
    } else {
      $('hudClearTag').style.display = 'none';
    }
    $('hudBiome').textContent = biome.name;

    const wb = $('hudWaveBadge');
    if (st.dungeon.farmingPrev) {
      wb.className = 'wave-badge farming';
      wb.textContent = `周回 W${st.dungeon.wave}`;
    } else if (st.dungeon.wave >= 10) {
      wb.className = 'wave-badge boss';
      wb.textContent = '魔王戦 W10/10';
    } else {
      wb.className = 'wave-badge';
      wb.textContent = `W${st.dungeon.wave}/10 (${st.dungeon.killsInWave}/3)`;
    }

    // ボスHPバー
    if (bt.isBossWave && bt.currentBoss && bt.currentBoss.hp > 0) {
      $('bossHud').style.display = 'block';
      $('bossName').textContent = bt.currentBoss.name;
      $('bossTime').textContent = `残り ${Math.max(0, bt.bossTimer).toFixed(1)}s`;
      $('bossHpFill').style.width = `${Math.max(0, (bt.currentBoss.hp / bt.currentBoss.maxHp) * 100)}%`;
    } else {
      $('bossHud').style.display = 'none';
    }

    // 敗北周回リトライ帯
    if (st.dungeon.farmingPrev) {
      $('retryStrip').style.display = 'flex';
      const fw = st.dungeon.failedWave || st.dungeon.wave + 1;
      $('retryText').textContent = `W${st.dungeon.wave}を自動周回中（敗北した一つ前の敵）`;
      $('btnRetryBoss').textContent = fw >= 10 ? '魔王へ再挑戦' : `W${fw}へ再挑戦`;
    } else {
      $('retryStrip').style.display = 'none';
    }

    // リソース
    $('hudGold').textContent = D.formatNum(st.gold);
    $('hudKeys').textContent = st.gachaKeys;
    $('hudSp').textContent = st.sp;
    $('hudLv').textContent = st.heroLv;
    const req = G.getExpRequired(st.heroLv);
    $('hudExpFill').style.width = `${Math.min(100, (st.heroExp / req) * 100)}%`;
    $('hudPower').textContent = D.formatNum(stats.power);

    // スキルスロットHUD
    const sWrap = $('skillHudSlots');
    if (sWrap.children.length !== 4) {
      sWrap.innerHTML = '';
      for (let i = 0; i < 4; i++) {
        const div = document.createElement('div');
        div.className = 'skill-slot';
        div.innerHTML = '<img class="px" alt=""><div class="skill-cd-overlay"></div><div class="skill-cd-num"></div>';
        sWrap.appendChild(div);
      }
    }
    for (let i = 0; i < 4; i++) {
      const box = sWrap.children[i];
      const id = st.equippedSkills[i];
      const img = box.querySelector('img');
      const ov = box.querySelector('.skill-cd-overlay');
      const num = box.querySelector('.skill-cd-num');
      if (!id) {
        img.style.visibility = 'hidden';
        ov.style.height = '0%';
        num.textContent = '';
      } else {
        const sk = D.SKILLS.find(x => x.id === id);
        img.style.visibility = 'visible';
        if (img.dataset.sk !== sk.sprite) {
          img.src = S.getDataURL(sk.sprite, 2);
          img.dataset.sk = sk.sprite;
        }
        const cd = bt.skillCds[i] || 0;
        const maxCd = Math.max(0.1, sk.cd * stats.cdMult);
        if (cd > 0.1) {
          ov.style.height = `${Math.min(100, (cd / maxCd) * 100)}%`;
          num.textContent = Math.ceil(cd);
        } else {
          ov.style.height = '0%';
          num.textContent = '';
        }
      }
    }

    // タブドット表示（SP余り／ガチャロック状態）
    $('dotSkill').style.display = st.sp > 0 ? 'block' : 'none';
    const gDot = $('dotGacha');
    if (G.canPullGacha()) {
      gDot.className = 'tab-dot';
      gDot.style.display = 'block';
    } else {
      gDot.className = 'tab-dot lock';
      gDot.style.display = 'block';
    }

    // タイマーカード
    const card = $('timerCard');
    $('timerStreak').textContent = `今日 ${Math.round(st.stats.todayMinutes)}分 / 累計 ${st.stats.completedSessions}回`;
    if (st.timer.running) {
      card.classList.add('running');
      $('timerIdleBox').style.display = 'none';
      $('timerRunningBox').style.display = 'flex';
      const rem = G.getTimerRemainingSec();
      $('timerClock').textContent = fmtTime(rem);
      const pct = Math.min(100, ((st.timer.durationSec - rem) / Math.max(1, st.timer.durationSec)) * 100);
      $('timerProgress').style.width = `${pct}%`;
      const tree = G.getTreeTotals();
      const gPct = 50 + tree.focusGoldPct;
      $('timerBuffNote').textContent = `集中バフ発動中：GOLD+${gPct}%・EXP+50% ／ 終了後にガチャ開放！`;
    } else {
      card.classList.remove('running');
      $('timerIdleBox').style.display = 'block';
      $('timerRunningBox').style.display = 'none';
    }

    // ボタンラベル更新
    document.body.classList.toggle('calm-mode', !!st.settings.calmMode);
    $('btnCalm').classList.toggle('active', !!st.settings.calmMode);
    $('btnSound').textContent = st.settings.sound ? 'SE: ON' : 'SE: OFF';
  }

  // ===== タブ描画ルーター =====
  function renderTab() {
    dirtyTab = false;
    const body = $('tabBody');
    if (activeTab === 'status') renderStatusTab(body);
    else if (activeTab === 'skill') renderSkillTab(body);
    else if (activeTab === 'equip') renderEquipTab(body);
    else if (activeTab === 'comp') renderCompTab(body);
    else if (activeTab === 'gacha') renderGachaTab(body);
    else if (activeTab === 'trophy') renderTrophyTab(body);
  }

  // 1. 強化（ステータス）タブ
  function renderStatusTab(body) {
    const st = G.getState();
    const stats = G.calculateStats();
    const mult = st.settings.buyMult;

    const valMap = {
      atk: D.formatNum(stats.atk),
      hp: D.formatNum(stats.maxHp),
      regen: D.formatNum(stats.regen) + '/秒',
      aspd: stats.aspd.toFixed(2) + '/秒',
      crit: stats.crit.toFixed(1) + '%',
      critDmg: Math.round(stats.critDmg) + '%',
      dbl: stats.dbl.toFixed(1) + '%',
      tpl: stats.tpl.toFixed(1) + '%'
    };

    const html = `
      <div class="section-bar">
        <div class="section-title">勇者ステータス強化</div>
        <div class="btn-group">
          ${[1, 10, 'MAX'].map(m => `
            <button type="button" class="btn btn-xs ${mult === m ? 'btn-gold' : 'btn-dark'}" data-buymult="${m}">
              ${m === 'MAX' ? 'MAX' : '×' + m}
            </button>
          `).join('')}
        </div>
      </div>
      <div class="summary-strip">
        <span>所持効果合計:</span>
        <span>ATK <b>+${Math.round(stats.ownAtkPct)}%</b></span>
        <span>HP <b>+${Math.round(stats.ownHpPct)}%</b></span>
        <span>GOLD <b>+${Math.round(stats.ownGoldPct)}%</b></span>
      </div>
      <div class="status-list">
        ${D.STATUS_UPGRADES.map(u => {
          const lv = st.statusLv[u.id] || 1;
          const isMax = lv >= u.maxLv;
          let cost = 0;
          let qty = 0;
          if (!isMax) {
            if (mult === 'MAX') {
              const info = G.getMaxStatusAffordable(u.id);
              cost = info.bought > 0 ? info.total : G.getStatusCost(u.id, lv);
              qty = info.bought;
            } else {
              const limit = Math.min(mult, u.maxLv - lv);
              for (let i = 0; i < limit; i++) cost += G.getStatusCost(u.id, lv + i);
              qty = limit;
            }
          }
          const canBuy = !isMax && st.gold >= cost && (mult !== 'MAX' || qty > 0);
          return `
            <div class="status-row">
              <div class="status-left">
                <img class="px" src="${S.iconURL(u.icon, 3)}" alt="">
                <div>
                  <div class="status-name">${u.name} <span class="status-lv">Lv.${lv}</span></div>
                  <div class="status-desc">現在: ${valMap[u.id]} / ${u.desc}</div>
                </div>
              </div>
              <button type="button" class="btn btn-sm ${canBuy ? 'btn-gold' : 'btn-dark'} status-buy"
                data-stat="${u.id}" ${isMax ? 'disabled' : (canBuy ? '' : 'disabled')}>
                ${isMax ? 'MAX' : `${D.formatNum(cost)}G ${mult === 'MAX' && qty > 1 ? `(+${qty})` : ''}`}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
    body.innerHTML = html;

    body.querySelectorAll('[data-buymult]').forEach(btn => {
      btn.addEventListener('click', () => {
        FX.click();
        st.settings.buyMult = btn.dataset.buymult === 'MAX' ? 'MAX' : Number(btn.dataset.buymult);
        G.save();
        renderStatusTab(body);
      });
    });

    const stopHold = () => {
      clearTimeout(holdTimer);
      clearInterval(holdInterval);
      holdTimer = null;
      holdInterval = null;
    };

    body.querySelectorAll('[data-stat]').forEach(btn => {
      const id = btn.dataset.stat;
      const buy = () => {
        const bought = G.buyStatus(id, st.settings.buyMult);
        if (bought > 0) {
          updateHUD();
          renderStatusTab(body);
          // 再描画後、まだ同じボタンが買えなければ自動停止
          const nextCost = G.getStatusCost(id, G.getState().statusLv[id] || 1);
          if (G.getState().gold < nextCost) stopHold();
        } else {
          stopHold();
        }
      };
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        FX.unlock();
        stopHold();
        buy();
        holdTimer = setTimeout(() => {
          holdInterval = setInterval(buy, 130);
        }, 420);
      });
    });
    if (!window._workHeroHoldBound) {
      window._workHeroHoldBound = true;
      ['pointerup', 'pointercancel', 'blur'].forEach(ev => {
        window.addEventListener(ev, () => {
          clearTimeout(holdTimer);
          clearInterval(holdInterval);
          holdTimer = null;
          holdInterval = null;
        });
      });
    }
  }

  // 2. スキルタブ（アクティブスキル ＋ スキルツリー）
  function renderSkillTab(body) {
    const st = G.getState();
    const header = `
      <div class="subtab-row">
        <button type="button" class="subtab-btn ${skillSubTab === 'active' ? 'active' : ''}" data-sub="active">アクティブスキル</button>
        <button type="button" class="subtab-btn ${skillSubTab === 'tree' ? 'active' : ''}" data-sub="tree">
          スキルツリー ${st.sp > 0 ? `(SP:${st.sp})` : ''}
        </button>
      </div>
    `;

    if (skillSubTab === 'tree') {
      body.innerHTML = header + renderSkillTreePanel();
      bindSkillSubTabs(body);
      bindSkillTreeEvents(body);
      return;
    }

    const slotsHtml = st.equippedSkills.map((id, i) => {
      if (!id) {
        return `<div class="eq-slot-box"><span class="sl-lbl">枠${i + 1}</span><span class="sl-name" style="color:var(--muted);">空き</span></div>`;
      }
      const sk = D.SKILLS.find(x => x.id === id);
      const r = D.RARITY_MAP[sk.rarity];
      return `
        <div class="eq-slot-box" style="border-color:${r.border};">
          <img class="px" src="${S.getDataURL(sk.sprite, 3)}" alt="">
          <span class="sl-name">${sk.name}</span>
          <span class="sl-lbl">Lv.${st.ownedSkills[id].lv}</span>
        </div>`;
    }).join('');

    const cardsHtml = D.SKILLS.map(sk => {
      const ow = st.ownedSkills[sk.id];
      const r = D.RARITY_MAP[sk.rarity];
      const isEq = st.equippedSkills.includes(sk.id);
      const need = ow ? G.getItemMergeNeed(ow.lv) : 0;
      const gCost = ow ? G.getItemGoldEnhanceCost(sk.rarity, ow.lv) : 0;
      const ownText = sk.ownAtkPct ? `ATK+${sk.ownAtkPct}%` : sk.ownHpPct ? `HP+${sk.ownHpPct}%` : `GOLD+${sk.ownGoldPct}%`;
      return `
        <div class="item-card ${isEq ? 'equipped' : ''} ${ow ? '' : 'locked'}" style="border-color:${ow ? r.border : 'var(--border)'};">
          ${isEq ? '<span class="item-eq-tag">装備中</span>' : ''}
          <div class="item-top">
            <img class="px" src="${S.getDataURL(sk.sprite, 3)}" alt="">
            <div class="item-info">
              <span class="item-rarity" style="background:${r.bg};color:${r.color};border:1px solid ${r.border};">${r.name}</span>
              <div class="item-name">${sk.name}</div>
              <div class="item-sub">${ow ? `Lv.${ow.lv} / CT ${sk.cd}s` : '未所持'}</div>
            </div>
          </div>
          <div class="item-sub">${sk.desc}</div>
          <div class="item-sub" style="color:var(--sky);">所持: ${ownText}</div>
          ${ow ? `
            <div class="dup-bar" title="合成進捗 ${ow.copies}/${need}"><div class="dup-fill" style="width:${Math.min(100, (ow.copies / need) * 100)}%;"></div></div>
            <div class="item-sub" style="text-align:right;">欠片 ${ow.copies}/${need}</div>
            <div class="item-actions">
              <button type="button" class="btn btn-xs ${isEq ? 'btn-dark' : 'btn-emerald'}" data-eq-skill="${sk.id}">${isEq ? '外す' : '装備'}</button>
              <button type="button" class="btn btn-xs ${st.gold >= gCost ? 'btn-gold' : 'btn-dark'}" data-up-skill="${sk.id}" ${st.gold >= gCost ? '' : 'disabled'}>${D.formatNum(gCost)}G</button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    body.innerHTML = header + `
      <div class="section-bar">
        <div class="section-title">自動発動スキル（最大4）</div>
        <div class="btn-group">
          <button type="button" class="btn btn-xs btn-sky" id="btnBestSkill">おすすめ編成</button>
          <button type="button" class="btn btn-xs btn-gold" id="btnMergeSkill">一括合成</button>
        </div>
      </div>
      <div class="slot-preview">${slotsHtml}</div>
      <div class="item-grid">${cardsHtml}</div>
    `;
    bindSkillSubTabs(body);

    $('btnBestSkill').addEventListener('click', () => { G.equipBestSkills(); renderSkillTab(body); });
    $('btnMergeSkill').addEventListener('click', () => {
      const n = G.mergeAll('skill');
      showToast(n > 0 ? `スキルを ${n}回 合成強化しました！` : '合成できる重複スキルがありません', n > 0 ? 'ok' : '');
      renderSkillTab(body);
    });
    body.querySelectorAll('[data-eq-skill]').forEach(b => b.addEventListener('click', () => {
      G.toggleEquipSkill(b.dataset.eqSkill);
      renderSkillTab(body);
    }));
    body.querySelectorAll('[data-up-skill]').forEach(b => b.addEventListener('click', () => {
      if (G.enhanceItemGold('skill', b.dataset.upSkill)) renderSkillTab(body);
    }));
  }

  function bindSkillSubTabs(body) {
    body.querySelectorAll('[data-sub]').forEach(btn => {
      btn.addEventListener('click', () => {
        FX.click();
        skillSubTab = btn.dataset.sub;
        renderSkillTab(body);
      });
    });
  }

  // 共通：スキルツリーSVG生成（スキルタブ＆トロフィー詳細で再利用！）
  function buildSkillTreeSVG(treeData, selectedId = null, interactive = false) {
    const colW = 76;
    const rowH = 66;
    const padX = 44;
    const padY = 38;
    const W = padX * 2 + colW * 4;
    const H = padY * 2 + rowH * 4;

    const pos = (n) => ({ cx: padX + n.x * colW, cy: padY + n.y * rowH });
    const branchColor = { core: '#f0b429', atk: '#e05353', gold: '#f0b429', def: '#4db8e8' };

    let lines = '';
    for (const node of D.SKILL_TREE) {
      const p2 = pos(node);
      for (const rid of node.req) {
        const reqNode = D.SKILL_TREE.find(x => x.id === rid);
        if (!reqNode) continue;
        const p1 = pos(reqNode);
        const active = (treeData[rid] || 0) >= 1;
        lines += `<line x1="${p1.cx}" y1="${p1.cy}" x2="${p2.cx}" y2="${p2.cy}"
          stroke="${active ? branchColor[node.branch] : '#3a4252'}" stroke-width="${active ? 3.5 : 2}" stroke-opacity="${active ? 0.9 : 0.65}" />`;
      }
    }

    let nodes = '';
    for (const node of D.SKILL_TREE) {
      const { cx, cy } = pos(node);
      const lv = treeData[node.id] || 0;
      const reqMet = node.req.length === 0 || node.req.every(rid => (treeData[rid] || 0) >= 1);
      const isMax = lv >= node.maxLv;
      const isSel = selectedId === node.id;
      const bc = branchColor[node.branch];
      const fill = lv > 0 ? (isMax ? '#362d14' : '#212b38') : (reqMet ? '#1d222c' : '#15181f');
      const stroke = isSel ? '#ffffff' : (lv > 0 ? bc : (reqMet && interactive ? '#6b7a94' : '#323a48'));

      nodes += `
        <g class="${interactive ? 'tree-node' : ''}" data-node="${node.id}">
          <rect x="${cx - 22}" y="${cy - 20}" width="44" height="40" rx="6"
            fill="${fill}" stroke="${stroke}" stroke-width="${isSel ? 3 : 2}" />
          <image href="${S.iconURL(node.icon, 2)}" x="${cx - 11}" y="${cy - 15}" width="22" height="22" style="image-rendering:pixelated;" opacity="${lv > 0 || (reqMet && interactive) ? 1 : 0.35}" />
          <text x="${cx}" y="${cy + 15}" text-anchor="middle" font-family="DotGothic16, monospace" font-size="9"
            fill="${lv > 0 ? (isMax ? '#ffd15c' : '#eef1f5') : '#7b8699'}">${lv}/${node.maxLv}</text>
        </g>
      `;
    }

    return `<svg viewBox="0 0 ${W} ${H}" class="tree-svg">${lines}${nodes}</svg>`;
  }

  function renderSkillTreePanel() {
    const st = G.getState();
    const sel = D.SKILL_TREE.find(n => n.id === selectedTreeNode) || D.SKILL_TREE[0];
    const lv = st.skillTree[sel.id] || 0;
    const chk = G.canLearnTreeNode(sel.id);
    const total = G.getTreeTotals();
    let btnLabel = `習得 / 強化 (SP ${sel.cost})`;
    if (chk.reason === 'max') btnLabel = 'MAX到達';
    else if (chk.reason === 'locked') btnLabel = '前提ノード未解放';
    else if (chk.reason === 'sp') btnLabel = `SP不足 (必要${sel.cost})`;

    return `
      <div class="summary-strip">
        <span>残りSP: <b style="color:var(--sky);">${st.sp}</b></span>
        <span>使用済SP: <b>${total.spSpent}</b></span>
        <span>赤:火力 / 金:金策＆集中 / 青:防御・仲間・スキル</span>
      </div>
      <div class="tree-panel">
        <div class="tree-svg-wrap">${buildSkillTreeSVG(st.skillTree, selectedTreeNode, true)}</div>
      </div>
      <div class="tree-detail">
        <div class="tree-detail-info">
          <h4>${sel.name} <span style="color:var(--text);">Lv.${lv}/${sel.maxLv}</span></h4>
          <p>${sel.desc}</p>
        </div>
        <button id="btnLearnNode" type="button" class="btn btn-sm ${chk.ok ? 'btn-sky' : 'btn-dark'}" ${chk.ok ? '' : 'disabled'}>${btnLabel}</button>
      </div>
    `;
  }

  function bindSkillTreeEvents(body) {
    body.querySelectorAll('[data-node]').forEach(el => {
      el.addEventListener('click', () => {
        FX.click();
        selectedTreeNode = el.dataset.node;
        renderSkillTab(body);
      });
    });
    const learnBtn = $('btnLearnNode');
    if (learnBtn) {
      learnBtn.addEventListener('click', () => {
        if (G.learnTreeNode(selectedTreeNode)) {
          showToast('スキルツリーを強化しました！', 'ok');
          renderSkillTab(body);
          updateHUD();
        }
      });
    }
  }

  // 3. 装備タブ
  function renderEquipTab(body) {
    const st = G.getState();
    const stats = G.calculateStats();
    const slotDefs = [
      { key: 'weapon', label: '武器' },
      { key: 'armor', label: '防具' },
      { key: 'acc', label: '装飾' }
    ];
    const slotsHtml = slotDefs.map(s => {
      const id = st.equippedEquip[s.key];
      const eq = id ? D.EQUIPMENTS.find(x => x.id === id) : null;
      if (!eq) return `<div class="eq-slot-box"><span class="sl-lbl">${s.label}</span><span class="sl-name" style="color:var(--muted);">未装備</span></div>`;
      const r = D.RARITY_MAP[eq.rarity];
      return `
        <div class="eq-slot-box" style="border-color:${r.border};">
          <img class="px" src="${S.getDataURL(eq.sprite, 3)}" alt="">
          <span class="sl-name">${eq.name}</span>
          <span class="sl-lbl">${s.label} Lv.${st.ownedEquip[id].lv}</span>
        </div>`;
    }).join('');

    const cardsHtml = D.EQUIPMENTS.map(eq => {
      const ow = st.ownedEquip[eq.id];
      const r = D.RARITY_MAP[eq.rarity];
      const isEq = st.equippedEquip[eq.slot] === eq.id;
      const mult = ow ? 1 + (ow.lv - 1) * 0.28 : 1;
      const need = ow ? G.getItemMergeNeed(ow.lv) : 0;
      const gCost = ow ? G.getItemGoldEnhanceCost(eq.rarity, ow.lv) : 0;
      const statLine = [
        eq.atk ? `ATK+${D.formatNum(Math.round(eq.atk * mult))}` : '',
        eq.hp ? `HP+${D.formatNum(Math.round(eq.hp * mult))}` : ''
      ].filter(Boolean).join(' ');
      const ownLine = eq.ownAtkPct ? `ATK+${eq.ownAtkPct}%` : eq.ownHpPct ? `HP+${eq.ownHpPct}%` : `GOLD+${eq.ownGoldPct}%`;
      return `
        <div class="item-card ${isEq ? 'equipped' : ''} ${ow ? '' : 'locked'}" style="border-color:${ow ? r.border : 'var(--border)'};">
          ${isEq ? '<span class="item-eq-tag">装備中</span>' : ''}
          <div class="item-top">
            <img class="px" src="${S.getDataURL(eq.sprite, 3)}" alt="">
            <div class="item-info">
              <span class="item-rarity" style="background:${r.bg};color:${r.color};border:1px solid ${r.border};">${r.name}</span>
              <div class="item-name">${eq.name}</div>
              <div class="item-sub">${ow ? `Lv.${ow.lv}` : '未所持'}</div>
            </div>
          </div>
          <div class="item-sub">${statLine}</div>
          <div class="item-sub" style="color:var(--gold);">所持: ${ownLine}</div>
          ${ow ? `
            <div class="dup-bar"><div class="dup-fill" style="width:${Math.min(100, (ow.copies / need) * 100)}%;"></div></div>
            <div class="item-sub" style="text-align:right;">欠片 ${ow.copies}/${need}</div>
            <div class="item-actions">
              <button type="button" class="btn btn-xs ${isEq ? 'btn-dark' : 'btn-emerald'}" data-eq-item="${eq.id}" ${isEq ? 'disabled' : ''}>${isEq ? '装備中' : '装備'}</button>
              <button type="button" class="btn btn-xs ${st.gold >= gCost ? 'btn-gold' : 'btn-dark'}" data-up-item="${eq.id}" ${st.gold >= gCost ? '' : 'disabled'}>${D.formatNum(gCost)}G</button>
            </div>
          ` : ''}
        </div>`;
    }).join('');

    body.innerHTML = `
      <div class="section-bar">
        <div class="section-title">装備強化・所持効果</div>
        <div class="btn-group">
          <button type="button" class="btn btn-xs btn-sky" id="btnBestEquip">おすすめ装備</button>
          <button type="button" class="btn btn-xs btn-gold" id="btnMergeEquip">一括合成</button>
        </div>
      </div>
      <div class="slot-preview three">${slotsHtml}</div>
      <div class="summary-strip">
        <span>所持するだけで永続強化！ ATK <b>+${Math.round(stats.ownAtkPct)}%</b> / HP <b>+${Math.round(stats.ownHpPct)}%</b> / GOLD <b>+${Math.round(stats.ownGoldPct)}%</b></span>
      </div>
      <div class="item-grid">${cardsHtml}</div>
    `;

    $('btnBestEquip').addEventListener('click', () => { G.equipBestEquip(); renderEquipTab(body); });
    $('btnMergeEquip').addEventListener('click', () => {
      const n = G.mergeAll('equip');
      showToast(n > 0 ? `装備を ${n}回 合成強化しました！` : '合成できる重複装備がありません', n > 0 ? 'ok' : '');
      renderEquipTab(body);
    });
    body.querySelectorAll('[data-eq-item]').forEach(b => b.addEventListener('click', () => {
      G.toggleEquipItem(b.dataset.eqItem);
      renderEquipTab(body);
    }));
    body.querySelectorAll('[data-up-item]').forEach(b => b.addEventListener('click', () => {
      if (G.enhanceItemGold('equip', b.dataset.upItem)) renderEquipTab(body);
    }));
  }

  // 4. 仲間タブ
  function renderCompTab(body) {
    const st = G.getState();
    const slotsHtml = st.equippedComp.map((id, i) => {
      if (!id) return `<div class="eq-slot-box"><span class="sl-lbl">枠${i + 1}</span><span class="sl-name" style="color:var(--muted);">空き</span></div>`;
      const cp = D.COMPANIONS.find(x => x.id === id);
      const r = D.RARITY_MAP[cp.rarity];
      return `
        <div class="eq-slot-box" style="border-color:${r.border};">
          <img class="px" src="${S.getDataURL(cp.sprite, 3)}" alt="">
          <span class="sl-name">${cp.name}</span>
          <span class="sl-lbl">Lv.${st.ownedComp[id].lv}</span>
        </div>`;
    }).join('');

    const cardsHtml = D.COMPANIONS.map(cp => {
      const ow = st.ownedComp[cp.id];
      const r = D.RARITY_MAP[cp.rarity];
      const isEq = st.equippedComp.includes(cp.id);
      const need = ow ? G.getItemMergeNeed(ow.lv) : 0;
      const gCost = ow ? G.getItemGoldEnhanceCost(cp.rarity, ow.lv) : 0;
      const atkPct = Math.round(cp.atkRatio * 100 * (ow ? 1 + (ow.lv - 1) * 0.22 : 1));
      return `
        <div class="item-card ${isEq ? 'equipped' : ''} ${ow ? '' : 'locked'}" style="border-color:${ow ? r.border : 'var(--border)'};">
          ${isEq ? '<span class="item-eq-tag">同行中</span>' : ''}
          <div class="item-top">
            <img class="px" src="${S.getDataURL(cp.sprite, 3)}" alt="">
            <div class="item-info">
              <span class="item-rarity" style="background:${r.bg};color:${r.color};border:1px solid ${r.border};">${r.name}</span>
              <div class="item-name">${cp.name}</div>
              <div class="item-sub">${cp.role} ${ow ? `Lv.${ow.lv}` : '未所持'}</div>
            </div>
          </div>
          <div class="item-sub">威力:${atkPct}% / ${cp.buff}</div>
          <div class="item-sub" style="color:var(--gold);">所持: ATK+${cp.ownAtkPct}%</div>
          ${ow ? `
            <div class="dup-bar"><div class="dup-fill" style="width:${Math.min(100, (ow.copies / need) * 100)}%;"></div></div>
            <div class="item-sub" style="text-align:right;">欠片 ${ow.copies}/${need}</div>
            <div class="item-actions">
              <button type="button" class="btn btn-xs ${isEq ? 'btn-dark' : 'btn-emerald'}" data-eq-comp="${cp.id}">${isEq ? '外す' : '編成'}</button>
              <button type="button" class="btn btn-xs ${st.gold >= gCost ? 'btn-gold' : 'btn-dark'}" data-up-comp="${cp.id}" ${st.gold >= gCost ? '' : 'disabled'}>${D.formatNum(gCost)}G</button>
            </div>
          ` : ''}
        </div>`;
    }).join('');

    body.innerHTML = `
      <div class="section-bar">
        <div class="section-title">仲間パーティ・強化（最大4体）</div>
        <div class="btn-group">
          <button type="button" class="btn btn-xs btn-sky" id="btnBestComp">おすすめ編成</button>
          <button type="button" class="btn btn-xs btn-gold" id="btnMergeComp">一括合成</button>
        </div>
      </div>
      <div class="slot-preview">${slotsHtml}</div>
      <div class="item-grid">${cardsHtml}</div>
    `;

    $('btnBestComp').addEventListener('click', () => { G.equipBestComp(); renderCompTab(body); });
    $('btnMergeComp').addEventListener('click', () => {
      const n = G.mergeAll('comp');
      showToast(n > 0 ? `仲間を ${n}回 合成強化しました！` : '合成できる重複仲間がいません', n > 0 ? 'ok' : '');
      renderCompTab(body);
    });
    body.querySelectorAll('[data-eq-comp]').forEach(b => b.addEventListener('click', () => {
      G.toggleEquipComp(b.dataset.eqComp);
      renderCompTab(body);
    }));
    body.querySelectorAll('[data-up-comp]').forEach(b => b.addEventListener('click', () => {
      if (G.enhanceItemGold('comp', b.dataset.upComp)) renderCompTab(body);
    }));
  }

  // 5. ガチャタブ（タイマー終了後のみ開放！）
  function renderGachaTab(body) {
    const st = G.getState();
    const canPull = G.canPullGacha();
    const reason = G.getGachaLockReason();

    let bannerHtml = '';
    if (reason === 'timer_running') {
      bannerHtml = `
        <div class="gacha-lock-banner">
          <div>
            <h3>🔒 集中タイマー稼働中（ロック中）</h3>
            <p>仕事に集中しよう！タイマー終了後にすべてのガチャが開放されます（残り ${fmtTime(G.getTimerRemainingSec())}）</p>
          </div>
        </div>
      `;
    } else if (reason === 'no_keys') {
      bannerHtml = `
        <div class="gacha-lock-banner">
          <div>
            <h3>🔒 召喚キーが必要です（タイマー終了限定）</h3>
            <p>スキル・装備・仲間のガチャは、集中タイマー終了後に獲得できる「召喚キー」でのみ引けます。</p>
          </div>
          <button type="button" class="btn btn-emerald btn-sm" id="btnQuickFocus">タイマーを開始</button>
        </div>
      `;
    } else {
      bannerHtml = `
        <div class="gacha-lock-banner open">
          <div>
            <h3>🔓 ガチャ開放中！</h3>
            <p>お疲れさまでした！所持している召喚キー <b>${st.gachaKeys}本</b> で好きなガチャを引けます。</p>
          </div>
        </div>
      `;
    }

    const banners = [
      { key: 'skill', title: 'スキルガチャ', icon: 'sk_thunder', desc: '強力な自動発動スキルを獲得（ガチャLvでUR出現！）' },
      { key: 'equip', title: '装備ガチャ',   icon: 'wp_flame',   desc: '武器・防具・装飾を獲得（所持するだけで永続強化）' },
      { key: 'comp',  title: '仲間ガチャ',   icon: 'cp_dragon',  desc: '横スクロール画面で一緒に戦う仲間を獲得！' }
    ];

    const listHtml = banners.map(b => {
      const gObj = st.gacha[b.key];
      const req = D.getGachaExpRequired(gObj.lv);
      const rates = D.getGachaRates(gObj.lv);
      const ratesHtml = rates.map(rt => {
        const r = D.RARITY_MAP[rt.id];
        return `<span class="rate-pill" style="color:${r.color};">${rt.id} ${rt.pct.toFixed(1)}%</span>`;
      }).join('');
      const can1 = canPull && st.gachaKeys >= 1;
      const can10 = canPull && st.gachaKeys >= 10;
      return `
        <div class="gacha-card">
          <div class="gacha-head">
            <div class="gacha-title-wrap">
              <img class="px" src="${S.getDataURL(b.icon, 3)}" alt="">
              <div>
                <div class="gacha-title">${b.title}</div>
                <div class="item-sub">${b.desc}</div>
              </div>
            </div>
            <div style="text-align:right;min-width:96px;">
              <div class="gacha-lv">ガチャ Lv.${gObj.lv}</div>
              <div class="bar-track" style="height:6px;margin-top:2px;">
                <div class="bar-fill gacha" style="width:${gObj.lv >= 20 ? 100 : Math.min(100, (gObj.exp / req) * 100)}%;"></div>
              </div>
              <div class="item-sub">${gObj.lv >= 20 ? 'MAX' : `${gObj.exp}/${req}`}</div>
            </div>
          </div>
          <div class="gacha-rates">${ratesHtml}</div>
          <div class="gacha-btns">
            <button type="button" class="btn btn-sm ${can1 ? 'btn-emerald' : 'btn-dark'}" data-pull="${b.key}" data-cnt="1" ${can1 ? '' : 'disabled'}>
              ${can1 ? '1回引く（キー1）' : '🔒 ロック中'}
            </button>
            <button type="button" class="btn btn-sm ${can10 ? 'btn-gold' : 'btn-dark'}" data-pull="${b.key}" data-cnt="10" ${can10 ? '' : 'disabled'}>
              ${can10 ? '10連（キー10）' : (canPull ? 'キー10本必要' : '🔒 ロック中')}
            </button>
          </div>
        </div>
      `;
    }).join('');

    body.innerHTML = bannerHtml + `<div class="gacha-grid">${listHtml}</div>`;

    const qf = $('btnQuickFocus');
    if (qf) qf.addEventListener('click', () => {
      $('timerCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
      $('btnTimerStart').focus();
    });

    body.querySelectorAll('[data-pull]').forEach(btn => {
      btn.addEventListener('click', () => {
        const res = G.pullGacha(btn.dataset.pull, Number(btn.dataset.cnt));
        if (!res.ok) {
          showToast('集中タイマー終了後にのみ引けます！', 'err');
          return;
        }
        openGachaModal(res);
        renderGachaTab(body);
        updateHUD();
      });
    });
  }

  function openGachaModal(res) {
    const titleMap = { skill: 'スキルガチャ結果', equip: '装備ガチャ結果', comp: '仲間ガチャ結果' };
    $('gachaModalTitle').textContent = titleMap[res.category] || 'ガチャ結果';
    $('gachaChestImg').src = S.getDataURL('chest_open', 4);
    $('gachaModalSub').textContent = res.leveledUp
      ? `🎉 ガチャLvが Lv.${res.newLv} に上がりました！高レア率UP！`
      : `${res.results.length}個 獲得しました`;
    $('gachaResults').innerHTML = res.results.map(x => {
      const r = D.RARITY_MAP[x.item.rarity];
      return `
        <div class="gacha-res-item" style="border-color:${r.border};background:${r.bg};">
          ${x.isNew ? '<span class="new-badge">NEW</span>' : ''}
          <img class="px" src="${S.getDataURL(x.item.sprite, 3)}" alt="">
          <span class="item-rarity" style="color:${r.color};">${r.name}</span>
          <div class="item-name" style="width:100%;font-size:10px;">${x.item.name}</div>
        </div>
      `;
    }).join('');
    $('gachaModal').classList.remove('hidden');
  }

  // 6. トロフィー＆ダンジョンタブ
  function renderTrophyTab(body) {
    const st = G.getState();
    const boss = G.getCurrentDemonLord();
    const disp = G.getDungeonDisplayName(st.dungeon.baseName, st.dungeon.clearCount);

    const trophiesHtml = st.trophies.length === 0
      ? '<div class="empty-state">まだトロフィーがありません。<br>Wave 10の魔王を討伐するか、ダンジョンを終了すると名前とスキルツリー入りのトロフィーが保存されます！</div>'
      : `<div class="trophy-grid">${st.trophies.map(t => {
          const icon = t.type === 'clear'
            ? (t.clearCount >= 3 ? 'trophy_crown' : 'trophy_gold')
            : (t.waveReached >= 6 ? 'trophy_silver' : 'trophy_bronze');
          const dateStr = new Date(t.createdAt).toLocaleDateString('ja-JP');
          return `
            <div class="trophy-card ${t.type === 'clear' ? 'clear' : ''}" data-trophy="${t.id}">
              <img class="px" src="${S.getDataURL(icon, 3)}" alt="">
              <div class="trophy-name">${escapeHtml(t.displayName)}</div>
              <div class="trophy-meta">到達 Lv.${t.reachedLevel} ／ SP:${t.spSpent}</div>
              <div class="trophy-meta">${t.type === 'clear' ? '魔王討伐' : `到達W${t.waveReached}`} ・ ${dateStr}</div>
            </div>
          `;
        }).join('')}</div>`;

    body.innerHTML = `
      <div class="section-bar">
        <div class="section-title">現在のダンジョン</div>
        <button type="button" class="btn btn-xs btn-sky" id="btnSwitchDungeon">終了して新ダンジョンへ</button>
      </div>
      <div class="dungeon-card">
        <div class="dungeon-card-left">
          <img class="px" src="${S.getDataURL(boss.sprite, 2)}" alt="">
          <div>
            <h3>${escapeHtml(disp)}</h3>
            <p>魔王: ${escapeHtml(boss.fullName)}（クリア数: ${st.dungeon.clearCount}）</p>
            <p>このダンジョンでの集中時間: ${Math.round(st.dungeon.focusMinutes)}分 ／ 進行: W${st.dungeon.wave}/10</p>
          </div>
        </div>
      </div>
      <div class="section-bar">
        <div class="section-title">トロフィーコレクション（${st.trophies.length}）</div>
      </div>
      ${trophiesHtml}
    `;

    $('btnSwitchDungeon').addEventListener('click', () => {
      openDungeonModal('switch');
    });

    body.querySelectorAll('[data-trophy]').forEach(card => {
      card.addEventListener('click', () => {
        FX.click();
        const tr = st.trophies.find(x => x.id === card.dataset.trophy);
        if (tr) openTrophyModal(tr);
      });
    });
  }

  function openTrophyModal(tr) {
    const icon = tr.type === 'clear'
      ? (tr.clearCount >= 3 ? 'trophy_crown' : 'trophy_gold')
      : (tr.waveReached >= 6 ? 'trophy_silver' : 'trophy_bronze');
    const learnedNodes = D.SKILL_TREE.filter(n => (tr.skillTree?.[n.id] || 0) > 0);
    const skillRows = learnedNodes.length === 0
      ? '<div style="font-size:11px;color:var(--muted);">この時点ではスキルツリー未習得</div>'
      : `<div class="trophy-skill-list">${learnedNodes.map(n => `
          <div class="trophy-skill-row">
            <span>${n.name}</span>
            <span style="color:var(--gold);font-family:var(--font-px);">Lv.${tr.skillTree[n.id]}/${n.maxLv}</span>
          </div>`).join('')}</div>`;

    $('trophyModalTitle').textContent = tr.displayName;
    $('trophyModalBody').innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;background:var(--bg);padding:10px;border-radius:6px;border:1px solid var(--border);margin-bottom:10px;">
        <img class="px" src="${S.getDataURL(icon, 4)}" style="width:48px;height:48px;" alt="">
        <div>
          <div style="font-family:var(--font-px);font-size:14px;color:var(--gold);">到達 勇者 Lv.${tr.reachedLevel}</div>
          <div style="font-size:11px;color:var(--muted);">
            種別: ${tr.type === 'clear' ? `魔王討伐クリア (#${tr.clearCount})` : `ダンジョン終了 (到達W${tr.waveReached})`}
          </div>
          <div style="font-size:11px;color:var(--muted);">相手魔王: ${escapeHtml(tr.demonLordName)}</div>
          <div style="font-size:11px;color:var(--muted);">集中時間: ${tr.focusMinutes}分 ／ 記録日: ${new Date(tr.createdAt).toLocaleString('ja-JP')}</div>
        </div>
      </div>
      <div style="font-family:var(--font-px);font-size:13px;color:var(--sky);margin-bottom:6px;">刻まれたスキルツリー記録（消費SP: ${tr.spSpent}）</div>
      <div class="tree-panel" style="margin-bottom:8px;">
        ${buildSkillTreeSVG(tr.skillTree || {}, null, false)}
      </div>
      ${skillRows}
    `;
    $('trophyModal').classList.remove('hidden');
  }

  // ===== ダンジョン名モーダル =====
  function openDungeonModal(mode) {
    dungeonModalMode = mode;
    const isInit = mode === 'init';
    $('dungeonModalTitle').textContent = isInit ? '入るダンジョンの名前を決めよう' : 'ダンジョンを終了して新しく始める';
    $('dungeonModalDesc').textContent = isInit
      ? '今日の仕事や目標をダンジョン名にすると、魔王討伐時にその名前・到達Lv・スキルツリーを刻んだトロフィーがもらえます！'
      : '現在のダンジョンを終了して到達Lvとスキルツリー入りのトロフィーを記録し、新しいダンジョンへ出発します。';
    $('btnDungeonCancel').style.display = isInit ? 'none' : 'inline-flex';
    $('btnDungeonSubmit').textContent = isInit ? '冒険をはじめる' : 'トロフィー記録して出発';
    $('dungeonNameInput').value = isInit ? '' : '';
    const chips = $('dungeonSuggestions');
    chips.innerHTML = '';
    D.DUNGEON_SUGGESTIONS.forEach(s => {
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'chip';
      c.textContent = s;
      c.addEventListener('click', () => {
        $('dungeonNameInput').value = s;
        $('dungeonNameInput').focus();
      });
      chips.appendChild(c);
    });
    $('dungeonModal').classList.remove('hidden');
    setTimeout(() => $('dungeonNameInput').focus(), 80);
  }

  // ===== 設定モーダル =====
  function syncSettingsUI() {
    const st = G.getState();
    $('setSoundBtn').textContent = st.settings.sound ? 'ON' : 'OFF';
    $('setSoundBtn').className = 'btn btn-sm ' + (st.settings.sound ? 'btn-emerald' : 'btn-dark');
    $('setVolume').value = st.settings.volume;
    const np = ('Notification' in window) ? Notification.permission : 'denied';
    $('setNotifBtn').textContent = (st.settings.notifications && np === 'granted') ? 'ON' : (np === 'denied' ? 'ブラウザ許可不可' : '有効化');
    $('setNotifBtn').className = 'btn btn-sm ' + (st.settings.notifications && np === 'granted' ? 'btn-emerald' : 'btn-dark');
    $('setAutoRetryBtn').textContent = st.settings.autoRetryBoss ? 'ON' : 'OFF';
    $('setAutoRetryBtn').className = 'btn btn-sm ' + (st.settings.autoRetryBoss ? 'btn-emerald' : 'btn-dark');
  }

  // ===== 初期化 =====
  function boot() {
    setStaticIcons();
    renderTimerPresets();
    G.attachCanvas($('battleCanvas'));

    window.addEventListener('resize', () => G.resizeCanvas());

    const offline = G.init({
      onEvent(ev, payload) {
        if (ev === 'tick') {
          updateHUD();
          if (activeTab === 'gacha' && G.getState().timer.running) {
            renderGachaTab($('tabBody'));
          }
          return;
        }
        if (ev === 'clear' && payload) {
          showToast(`魔王討伐！トロフィー「${payload.displayName}」を獲得！`, 'ok');
        }
        if (ev === 'timerComplete' && payload) {
          showToast(`集中完了！召喚キー +${payload.keys} / SP +${payload.sp} ガチャ開放！`, 'ok');
          if (activeTab !== 'gacha') {
            activeTab = 'gacha';
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === 'gacha'));
          }
        }
        if (ev === 'defeat' && payload) {
          showToast(`敗北… W${payload.prevWave}を倒し続けて強化しよう！`, 'err');
        }
        if (ev === 'dungeon' && payload) {
          showToast(`トロフィー「${payload.displayName}」をコレクションに保存！`, 'ok');
        }
        updateHUD();
        dirtyTab = true;
        if (['status', 'inventory', 'tree', 'gacha', 'clear', 'dungeon', 'timer', 'timerComplete', 'full', 'levelup'].includes(ev)) {
          renderTab();
        }
      }
    });

    // 初回ユーザーはダンジョン名モーダルを開く
    if (!G.getState().initialized) {
      openDungeonModal('init');
    } else if (offline) {
      showToast(`放置報酬：+${D.formatNum(offline.goldEarn)}G / EXP+${D.formatNum(offline.expEarn)}`, 'ok');
    }

    // タブ切替
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        FX.unlock();
        FX.click();
        activeTab = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderTab();
      });
    });

    // ヘッダー操作
    $('btnCalm').addEventListener('click', () => {
      const st = G.getState();
      st.settings.calmMode = !st.settings.calmMode;
      G.save();
      updateHUD();
      showToast(st.settings.calmMode ? '集中省電力モード ON' : '集中省電力モード OFF');
    });
    $('btnSound').addEventListener('click', () => {
      const st = G.getState();
      st.settings.sound = !st.settings.sound;
      FX.setEnabled(st.settings.sound);
      FX.unlock();
      if (st.settings.sound) FX.click();
      G.save();
      updateHUD();
    });
    $('btnSettings').addEventListener('click', () => {
      FX.click();
      syncSettingsUI();
      $('settingsModal').classList.remove('hidden');
    });
    $('btnSettingsClose').addEventListener('click', () => $('settingsModal').classList.add('hidden'));

    // 再挑戦ボタン
    $('btnRetryBoss').addEventListener('click', () => {
      FX.unlock();
      G.retryFailedWave();
      updateHUD();
    });

    // タイマー操作
    $('customMinInput').addEventListener('input', () => {
      const v = Math.max(1, Math.min(240, Number($('customMinInput').value) || 25));
      selectedPresetMin = v;
      renderTimerPresets();
    });
    $('btnTimerStart').addEventListener('click', () => {
      FX.unlock();
      const v = Math.max(1, Math.min(240, Number($('customMinInput').value) || selectedPresetMin));
      G.startTimer(v);
      showToast(`${v}分の集中タイマー開始！完了後にガチャが開放されます`, 'ok');
      updateHUD();
      if (activeTab === 'gacha') renderGachaTab($('tabBody'));
    });
    $('btnTimerCancel').addEventListener('click', () => {
      if (confirm('集中タイマーを中断しますか？（中断すると召喚キーは付与されません）')) {
        G.cancelTimer();
        showToast('タイマーを中断しました');
        updateHUD();
        if (activeTab === 'gacha') renderGachaTab($('tabBody'));
      }
    });

    // ダンジョン名モーダル
    $('btnDungeonSubmit').addEventListener('click', () => {
      FX.unlock();
      const val = $('dungeonNameInput').value.trim();
      if (!val) {
        showToast('ダンジョン名を入力してください', 'err');
        return;
      }
      G.startNewDungeon(val, dungeonModalMode === 'switch');
      $('dungeonModal').classList.add('hidden');
      updateHUD();
      renderTab();
    });
    $('dungeonNameInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('btnDungeonSubmit').click();
    });
    $('btnDungeonCancel').addEventListener('click', () => $('dungeonModal').classList.add('hidden'));

    // ガチャ結果・トロフィー詳細モーダル
    $('btnGachaClose').addEventListener('click', () => $('gachaModal').classList.add('hidden'));
    $('btnGachaOk').addEventListener('click', () => $('gachaModal').classList.add('hidden'));
    $('btnTrophyClose').addEventListener('click', () => $('trophyModal').classList.add('hidden'));

    // 設定モーダル内コントロール
    $('setSoundBtn').addEventListener('click', () => {
      const st = G.getState();
      st.settings.sound = !st.settings.sound;
      FX.setEnabled(st.settings.sound);
      G.save();
      syncSettingsUI();
      updateHUD();
    });
    $('setVolume').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      G.getState().settings.volume = v;
      FX.setVolume(v);
      G.save();
    });
    $('setNotifBtn').addEventListener('click', async () => {
      if (!('Notification' in window)) {
        showToast('このブラウザは通知に未対応です', 'err');
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        G.getState().settings.notifications = true;
        showToast('タイマー完了通知を有効にしました', 'ok');
      } else {
        G.getState().settings.notifications = false;
        showToast('通知が許可されませんでした', 'err');
      }
      G.save();
      syncSettingsUI();
    });
    $('setAutoRetryBtn').addEventListener('click', () => {
      const st = G.getState();
      st.settings.autoRetryBoss = !st.settings.autoRetryBoss;
      G.save();
      syncSettingsUI();
    });
    $('btnExportSave').addEventListener('click', () => {
      $('saveJsonBox').value = G.exportSaveJSON();
      showToast('現在のセーブJSONを書き出しました', 'ok');
    });
    $('btnCopySave').addEventListener('click', async () => {
      const txt = $('saveJsonBox').value || G.exportSaveJSON();
      $('saveJsonBox').value = txt;
      try {
        await navigator.clipboard.writeText(txt);
        showToast('クリップボードにコピーしました', 'ok');
      } catch (_) {
        $('saveJsonBox').select();
        showToast('テキストを選択しました。手動でコピーしてください');
      }
    });
    $('btnImportSave').addEventListener('click', () => {
      const txt = $('saveJsonBox').value.trim();
      if (!txt) return showToast('セーブJSONを貼り付けてください', 'err');
      if (G.importSaveJSON(txt)) {
        showToast('セーブデータを復元しました！', 'ok');
        $('settingsModal').classList.add('hidden');
        updateHUD();
        renderTab();
      } else {
        showToast('セーブデータの形式が正しくありません', 'err');
      }
    });
    $('btnResetSave').addEventListener('click', () => {
      if (confirm('すべてのセーブデータとトロフィーを初期化します。よろしいですか？')) {
        G.resetSave();
        $('settingsModal').classList.add('hidden');
        openDungeonModal('init');
        updateHUD();
        renderTab();
      }
    });

    // 初回描画
    updateHUD();
    renderTab();
    if (dirtyTab) renderTab();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
