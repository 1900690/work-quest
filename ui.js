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
  let backupDismissed = false;
  let pipWindow = null;
  const BASE_TITLE = 'ワーク勇者クエスト - 仕事が捗るドット絵放置RPG';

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
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function updateDocumentTitle(st) {
    if (!st.timer.running) {
      document.title = BASE_TITLE;
      return;
    }
    const rem = fmtTime(G.getTimerRemainingSec());
    const prefix = st.timer.paused ? '⏸ ' : (st.timer.mode === 'break' ? '☕ ' : '');
    document.title = `${prefix}${rem} | ワーク勇者クエスト`;
  }

  function updatePipWindow(st) {
    if (!pipWindow || pipWindow.closed) {
      pipWindow = null;
      return;
    }
    const doc = pipWindow.document;
    const tEl = doc.getElementById('pipTime');
    const mEl = doc.getElementById('pipMode');
    const nEl = doc.getElementById('pipTask');
    const fEl = doc.getElementById('pipFill');
    const pBtn = doc.getElementById('pipPause');
    if (!tEl) return;
    const isBreak = st.timer.mode === 'break';
    const running = st.timer.running;
    const rem = running ? G.getTimerRemainingSec() : (Number($('customMinInput').value) || 25) * 60;
    const pct = running ? Math.min(100, ((st.timer.durationSec - rem) / Math.max(1, st.timer.durationSec)) * 100) : 0;
    tEl.textContent = fmtTime(rem);
    mEl.textContent = !running ? '待機中' : (st.timer.paused ? '一時停止中' : (isBreak ? '☕ 休憩中' : '集中中'));
    nEl.textContent = st.dungeon.baseName || 'ワーク勇者クエスト';
    fEl.style.width = `${pct}%`;
    fEl.style.background = isBreak ? '#4db8e8' : '#38b87c';
    pBtn.textContent = !running ? '集中開始' : (st.timer.paused ? '再開' : '一時停止');
  }

  function renderSubtasks() {
    const st = G.getState();
    const list = $('subtaskList');
    const countEl = $('subtaskCount');
    if (!list || !countEl) return;
    const tasks = Array.isArray(st.dungeon.subtasks) ? st.dungeon.subtasks : [];
    const doneCount = tasks.filter(t => t.done).length;
    countEl.textContent = `${doneCount} / ${tasks.length}`;
    if (tasks.length === 0) {
      list.innerHTML = '<div class="subtask-empty">作業を3〜5個に分けて追加すると、完了ごとにボーナスが入ります</div>';
      return;
    }
    list.innerHTML = tasks.map(t => `
      <div class="subtask-item ${t.done ? 'done' : ''}">
        <label class="subtask-label">
          <input type="checkbox" data-subtask-toggle="${escapeHtml(t.id)}" ${t.done ? 'checked' : ''}>
          <span>${escapeHtml(t.text)}</span>
        </label>
        ${t.rewarded ? '<span class="subtask-bonus">報酬済</span>' : ''}
        <button type="button" class="subtask-del" data-subtask-del="${escapeHtml(t.id)}" aria-label="削除">×</button>
      </div>
    `).join('');

    list.querySelectorAll('[data-subtask-toggle]').forEach(cb => {
      cb.addEventListener('change', () => {
        FX.unlock();
        const rw = G.toggleSubtask(cb.dataset.subtaskToggle);
        if (rw) {
          showToast(`サブタスク完了！ +${D.formatNum(rw.gold)}G / EXP+${D.formatNum(rw.exp)}`, 'ok');
        }
        renderSubtasks();
        updateHUD();
      });
    });
    list.querySelectorAll('[data-subtask-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        G.deleteSubtask(btn.dataset.subtaskDel);
        renderSubtasks();
      });
    });
  }

  function showCompleteBanner(kind, payload = {}) {
    const banner = $('completeBanner');
    const textEl = $('completeBannerText');
    const actionsEl = $('completeBannerActions');
    if (!banner || !textEl || !actionsEl) return;

    banner.classList.remove('hidden', 'break-done');
    actionsEl.innerHTML = '';

    if (kind === 'break') {
      banner.classList.add('break-done');
      textEl.textContent = '☕ 休憩終了！リフレッシュできたら次の集中を始めましょう。';
      const btnStart = document.createElement('button');
      btnStart.type = 'button';
      btnStart.className = 'btn btn-emerald btn-xs';
      btnStart.textContent = '次の集中スタート';
      btnStart.addEventListener('click', () => {
        FX.unlock();
        const v = Math.max(1, Math.min(240, Number($('customMinInput').value) || selectedPresetMin));
        G.startTimer(v);
        banner.classList.add('hidden');
        updateHUD();
        renderTab();
      });
      actionsEl.appendChild(btnStart);
      return;
    }

    const extra = payload.autoBreakStarted ? '（自動で5分休憩を開始しました）' : '';
    textEl.textContent = `🎉 集中完了！召喚キー +${payload.keys || 0} / SP +${payload.sp || 0} ${extra}`;

    const btnGacha = document.createElement('button');
    btnGacha.type = 'button';
    btnGacha.className = 'btn btn-gold btn-xs';
    btnGacha.textContent = 'ガチャを引く';
    btnGacha.addEventListener('click', () => {
      switchTab('gacha');
      banner.classList.add('hidden');
    });
    actionsEl.appendChild(btnGacha);

    if (!payload.autoBreakStarted) {
      [5, 15].forEach(min => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-sky btn-xs';
        b.textContent = `☕ ${min}分休憩`;
        b.addEventListener('click', () => {
          FX.unlock();
          G.startBreakTimer(min);
          banner.classList.add('hidden');
          showToast(`${min}分の休憩タイマーを開始しました`, 'ok');
          updateHUD();
        });
        actionsEl.appendChild(b);
      });
    }
  }

  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabName));
    renderTab();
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
    const ver = G.getVersion ? G.getVersion() : 'v1.3';
    if ($('appVersionBadge')) $('appVersionBadge').textContent = ver;
    if ($('startVersionBadge')) $('startVersionBadge').textContent = ver;
    if ($('settingsVersionInfo')) $('settingsVersionInfo').textContent = `バージョン: ${ver}`;
    $('brandIcon').src = S.getDataURL('hero_1', 3);
    $('startHeroImg').src = S.getDataURL('hero_1', 4);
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
      const remain = Math.max(1, 4 - (st.dungeon.killsInWave || 0));
      $('retryText').textContent = st.settings.autoRetryBoss
        ? `W${st.dungeon.wave}を自動周回中（あと${remain}体で自動再挑戦）`
        : `W${st.dungeon.wave}を自動周回中（敗北した一つ前の敵）`;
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

    // 戦闘停止オーバーレイ（集中タイマー稼働中のみ戦闘進行）
    const pOv = $('battlePausedOverlay');
    const pTx = $('battlePausedText');
    if (st.initialized && !G.isFocusActive()) {
      pOv.style.display = 'flex';
      if (st.timer.running && st.timer.paused) {
        pTx.textContent = '⏸ 一時停止中（再開すると戦闘が進みます）';
      } else if (st.timer.running && st.timer.mode === 'break') {
        pTx.textContent = '☕ 休憩中（ガチャや編成を整えよう）';
      } else {
        pTx.textContent = '集中タイマーを開始すると戦闘が進みます';
      }
    } else {
      pOv.style.display = 'none';
    }

    // 集中ミニマル表示用の作業名
    const calmLabel = $('calmTaskLabel');
    if (calmLabel) calmLabel.textContent = st.dungeon.baseName || '作業未設定';

    // デイリー目標・ストリーク・休息シールド
    const goal = Math.max(5, Number(st.settings.dailyGoalMinutes) || 60);
    const tMin = Math.round(Number(st.stats.todayMinutes) || 0);
    if ($('dailyGoalText')) {
      $('dailyGoalText').textContent = tMin >= goal
        ? `今日の目標 ${tMin} / ${goal}分 達成！`
        : `今日の目標 ${tMin} / ${goal}分`;
    }
    if ($('dailyGoalFill')) {
      $('dailyGoalFill').style.width = `${Math.min(100, (tMin / goal) * 100)}%`;
    }
    if ($('streakBadge')) {
      $('streakBadge').textContent = `🔥 ${st.stats.streak?.count || 0}日連続`;
    }
    if ($('btnUseShield')) {
      const used = Boolean(st.stats.streak?.shieldUsed);
      $('btnUseShield').textContent = used ? '🛡 シールド使用済' : '🛡 シールド残1';
      $('btnUseShield').disabled = !G.canUseShield();
    }
    const memoEl = $('nextMemoInput');
    if (memoEl && document.activeElement !== memoEl) {
      memoEl.value = st.stats.nextMemo || '';
    }

    // タイマーカード
    const card = $('timerCard');
    const isBreak = st.timer.mode === 'break';
    $('timerTitleText').textContent = st.timer.running && isBreak ? '☕ 休憩タイマー' : '仕事集中タイマー';
    $('timerStreak').textContent = `今日 ${Math.round(st.stats.todayMinutes)}分 / 累計 ${st.stats.completedSessions}回`;
    if (st.timer.running) {
      card.classList.add('running');
      card.classList.toggle('break-mode', isBreak);
      card.classList.toggle('paused', Boolean(st.timer.paused));
      $('timerIdleBox').style.display = 'none';
      $('timerRunningBox').style.display = 'flex';
      const rem = G.getTimerRemainingSec();
      $('timerClock').textContent = fmtTime(rem);
      const pct = Math.min(100, ((st.timer.durationSec - rem) / Math.max(1, st.timer.durationSec)) * 100);
      const prog = $('timerProgress');
      prog.style.width = `${pct}%`;
      prog.className = 'bar-fill ' + (isBreak ? 'break-bar' : 'timer');
      $('btnTimerPause').textContent = st.timer.paused ? '再開' : '一時停止';
      if (st.timer.paused) {
        $('timerBuffNote').textContent = '一時停止中：戦闘とカウントダウンを止めています。';
      } else if (isBreak) {
        $('timerBuffNote').textContent = '休憩中：ガチャや編成チェックができます。終了後に次の集中をお知らせします。';
      } else {
        const tree = G.getTreeTotals();
        const gPct = 50 + tree.focusGoldPct;
        const autoParts = [];
        if (st.settings.autoUpgradeStatus) autoParts.push('強化');
        if (st.settings.autoUpgradeSkill) autoParts.push('スキル');
        if (st.settings.autoUpgradeTree) autoParts.push('ツリー');
        const autoTxt = autoParts.length > 0 ? `自動強化: ${autoParts.join('・')}` : '自動強化: OFF';
        $('timerBuffNote').textContent = `集中中：戦闘進行・GOLD+${gPct}%・EXP+50%・${autoTxt}`;
      }
    } else {
      card.classList.remove('running', 'break-mode', 'paused');
      $('timerIdleBox').style.display = 'block';
      $('timerRunningBox').style.display = 'none';
    }

    // バックアップリマインド
    const br = $('backupReminder');
    if (br) {
      if (st.initialized && !backupDismissed && G.shouldRemindBackup()) {
        br.classList.remove('hidden');
        $('backupReminderText').textContent = `未保存の集中が ${st.stats.sessionsSinceExport}回 / ${Math.round(st.stats.minutesSinceExport)}分 たまっています。JSON保存をおすすめします。`;
      } else {
        br.classList.add('hidden');
      }
    }

    // ボタンラベル更新 & タブタイトル & PiP同期
    document.body.classList.toggle('calm-mode', !!st.settings.calmMode);
    $('btnCalm').classList.toggle('active', !!st.settings.calmMode);
    $('btnCalm').textContent = st.settings.calmMode ? '通常表示' : '集中表示';
    $('btnSound').textContent = st.settings.sound ? 'SE: ON' : 'SE: OFF';
    updateDocumentTitle(st);
    updatePipWindow(st);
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
    const autoNoteHtml = `
      <div class="auto-toggle-strip">
        <span>集中中の自動強化:</span>
        <button type="button" class="btn btn-xs ${st.settings.autoUpgradeStatus ? 'btn-emerald' : 'btn-dark'}" id="btnQuickAutoStatus">
          ステータス ${st.settings.autoUpgradeStatus ? 'ON' : 'OFF'}
        </button>
      </div>
    `;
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

    const html = `${autoNoteHtml}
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

    const qas = $('btnQuickAutoStatus');
    if (qas) qas.addEventListener('click', () => {
      st.settings.autoUpgradeStatus = !st.settings.autoUpgradeStatus;
      FX.click();
      G.save();
      renderStatusTab(body);
    });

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
      <div class="auto-toggle-strip">
        <span>集中中のSP自動消費:</span>
        <button type="button" class="btn btn-xs ${st.settings.autoUpgradeSkill ? 'btn-emerald' : 'btn-dark'}" id="btnQuickAutoSkill">
          スキル ${st.settings.autoUpgradeSkill ? 'ON' : 'OFF'}
        </button>
        <button type="button" class="btn btn-xs ${st.settings.autoUpgradeTree ? 'btn-emerald' : 'btn-dark'}" id="btnQuickAutoTree">
          ツリー ${st.settings.autoUpgradeTree ? 'ON' : 'OFF'}
        </button>
      </div>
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
      const spCost = ow ? G.getSkillSpEnhanceCost(sk.rarity, ow.lv) : 0;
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
            <div class="item-actions">
              <button type="button" class="btn btn-xs ${isEq ? 'btn-dark' : 'btn-emerald'}" data-eq-skill="${sk.id}">${isEq ? '外す' : '装備'}</button>
              <button type="button" class="btn btn-xs ${st.sp >= spCost ? 'btn-sky' : 'btn-dark'}" data-up-skill="${sk.id}" ${st.sp >= spCost ? '' : 'disabled'}>SP ${spCost}</button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    body.innerHTML = header + `
      <div class="section-bar">
        <div class="section-title">自動発動スキル（最大4 / 強化はSPのみ）</div>
        <div class="btn-group">
          <button type="button" class="btn btn-xs btn-sky" id="btnBestSkill">おすすめ編成</button>
        </div>
      </div>
      <div class="summary-strip">
        <span>残りSP: <b style="color:var(--sky);">${st.sp}</b></span>
        <span>スキルPは集中タイマー完了報酬のみ獲得</span>
      </div>
      <div class="slot-preview">${slotsHtml}</div>
      <div class="item-grid">${cardsHtml}</div>
    `;
    bindSkillSubTabs(body);

    $('btnBestSkill').addEventListener('click', () => { G.equipBestSkills(); renderSkillTab(body); });
    body.querySelectorAll('[data-eq-skill]').forEach(b => b.addEventListener('click', () => {
      G.toggleEquipSkill(b.dataset.eqSkill);
      renderSkillTab(body);
    }));
    body.querySelectorAll('[data-up-skill]').forEach(b => b.addEventListener('click', () => {
      if (G.enhanceSkillWithSp(b.dataset.upSkill)) renderSkillTab(body);
    }));
  }

  function bindSkillSubTabs(body) {
    const qsk = $('btnQuickAutoSkill');
    if (qsk) qsk.addEventListener('click', () => {
      const st = G.getState();
      st.settings.autoUpgradeSkill = !st.settings.autoUpgradeSkill;
      FX.click();
      G.save();
      renderSkillTab(body);
    });
    const qtr = $('btnQuickAutoTree');
    if (qtr) qtr.addEventListener('click', () => {
      const st = G.getState();
      st.settings.autoUpgradeTree = !st.settings.autoUpgradeTree;
      FX.click();
      G.save();
      renderSkillTab(body);
    });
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
          <div class="item-name" style="width:100%;font-size:10px;">${escapeHtml(x.item.name)}</div>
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
      ? '<div class="empty-state">まだトロフィーがありません。<br>Wave 10の魔王を討伐するか、ダンジョンを終了すると名前とスキルツリー入りのトロフィーが保存されます（1ダンジョンにつき1個・クリアを重ねると更新）。</div>'
      : `<div class="trophy-grid">${st.trophies.map(t => {
          const icon = t.type === 'clear'
            ? (t.clearCount >= 3 ? 'trophy_crown' : 'trophy_gold')
            : (t.waveReached >= 6 ? 'trophy_silver' : 'trophy_bronze');
          const dateStr = new Date(t.updatedAt || t.createdAt).toLocaleDateString('ja-JP');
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
        <div class="btn-group">
          <button type="button" class="btn btn-xs btn-emerald" id="btnSaveTemplate">テンプレ保存</button>
          <button type="button" class="btn btn-xs btn-sky" id="btnSwitchDungeon">終了して新ダンジョンへ</button>
        </div>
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
      ${Array.isArray(st.templates) && st.templates.length > 0 ? `
        <div class="tpl-list-row">
          ${st.templates.map(t => `
            <span class="tpl-chip-wrap">
              <button type="button" class="tpl-chip-btn" data-apply-tpl="${escapeHtml(t.id)}">${escapeHtml(t.name)} (${(t.subtasks || []).length})</button>
              <button type="button" class="tpl-chip-del" data-del-tpl="${escapeHtml(t.id)}" aria-label="削除">×</button>
            </span>
          `).join('')}
        </div>
      ` : ''}
      <div class="section-bar">
        <div class="section-title">集中ログ（直近7日間）</div>
        <div class="btn-group">
          <span style="font-size:11px;color:var(--muted);">累計 ${Math.round(st.stats.totalFocusMinutes)}分</span>
          <button type="button" class="btn btn-xs btn-emerald" id="btnTrophyShare">戦果共有</button>
          <button type="button" class="btn btn-xs btn-gold" id="btnTrophyCsv">CSV出力</button>
        </div>
      </div>
      ${(() => {
        const days = G.getRecentDailyLogs(7);
        const maxM = Math.max(25, ...days.map(d => d.minutes));
        const bars = days.map(d => {
          const h = Math.round((d.minutes / maxM) * 100);
          return `
            <div class="log-bar-col" title="${escapeHtml(d.date)}: ${d.minutes}分">
              <div class="log-bar-val">${d.minutes > 0 ? d.minutes : ''}</div>
              <div class="log-bar-track"><div class="log-bar-fill" style="height:${h}%;"></div></div>
              <div class="log-bar-lbl">${escapeHtml(d.label)}</div>
            </div>`;
        }).join('');
        const workEntries = Object.entries(st.stats.workLogs || {}).sort((a, b) => b[1] - a[1]).slice(0, 6);
        const workHtml = workEntries.length === 0
          ? '<div class="item-sub">集中完了すると作業名ごとの累計時間が記録されます。</div>'
          : `<div class="work-log-list">${workEntries.map(([name, min]) => `
              <div class="work-log-row">
                <span>${escapeHtml(name)}</span>
                <b>${Math.round(min)}分</b>
              </div>`).join('')}</div>`;
        return `<div class="log-card"><div class="log-chart">${bars}</div>${workHtml}</div>`;
      })()}
      <div class="section-bar" style="margin-top:10px;">
        <div class="section-title">時間帯ヒートマップ（0〜23時）</div>
      </div>
      ${(() => {
        const hl = st.stats.hourlyLogs || {};
        const maxH = Math.max(15, ...Array.from({ length: 24 }, (_, h) => Number(hl[String(h)]) || 0));
        const cells = Array.from({ length: 24 }, (_, h) => {
          const val = Math.round(Number(hl[String(h)]) || 0);
          let lv = '';
          if (val > 0) {
            const r = val / maxH;
            lv = r >= 0.75 ? 'lv4' : r >= 0.45 ? 'lv3' : r >= 0.2 ? 'lv2' : 'lv1';
          }
          return `<div class="hm-cell ${lv}" title="${h}時台: ${val}分">${h}時</div>`;
        }).join('');
        return `<div class="heatmap-grid">${cells}</div>`;
      })()}
      <div class="section-bar" style="margin-top:10px;">
        <div class="section-title">実績バッジ（${Object.keys(st.stats.unlockedBadges || {}).length}/${G.ACHIEVEMENTS.length}）</div>
      </div>
      <div class="badge-grid">
        ${G.ACHIEVEMENTS.map(a => {
          const unlocked = Boolean(st.stats.unlockedBadges?.[a.id]);
          return `
            <div class="badge-card ${unlocked ? 'unlocked' : ''}">
              <div class="badge-head">${escapeHtml(a.icon)} ${escapeHtml(a.name)}</div>
              <div class="badge-desc">${escapeHtml(a.desc)}</div>
            </div>`;
        }).join('')}
      </div>
      <div class="section-bar" style="margin-top:10px;">
        <div class="section-title">トロフィーコレクション（${st.trophies.length}）</div>
      </div>
      ${trophiesHtml}
    `;

    $('btnSwitchDungeon').addEventListener('click', () => {
      openDungeonModal('switch');
    });
    const saveTplBtn = $('btnSaveTemplate');
    if (saveTplBtn) {
      saveTplBtn.addEventListener('click', () => {
        const t = G.saveCurrentAsTemplate();
        if (t) {
          FX.click();
          showToast(`「${t.name}」を定型テンプレートに保存しました`, 'ok');
          renderTrophyTab(body);
        }
      });
    }
    const shareBtn = $('btnTrophyShare');
    if (shareBtn) {
      shareBtn.addEventListener('click', () => {
        FX.unlock();
        FX.click();
        openShareModal();
      });
    }
    const csvBtn = $('btnTrophyCsv');
    if (csvBtn) {
      csvBtn.addEventListener('click', () => {
        downloadCsvFile();
      });
    }
    body.querySelectorAll('[data-apply-tpl]').forEach(btn => {
      btn.addEventListener('click', () => {
        FX.unlock();
        const res = G.applyTemplate(btn.dataset.applyTpl, true);
        if (res) {
          showToast(`テンプレート「${res.tpl.name}」を呼び出しました`, 'ok');
          renderSubtasks();
          updateHUD();
          renderTrophyTab(body);
        }
      });
    });
    body.querySelectorAll('[data-del-tpl]').forEach(btn => {
      btn.addEventListener('click', () => {
        G.deleteTemplate(btn.dataset.delTpl);
        renderTrophyTab(body);
      });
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
    const dateLine = tr.updatedAt && tr.updatedAt !== tr.createdAt
      ? `記録日: ${new Date(tr.createdAt).toLocaleString('ja-JP')} ／ 更新: ${new Date(tr.updatedAt).toLocaleString('ja-JP')}`
      : `記録日: ${new Date(tr.createdAt).toLocaleString('ja-JP')}`;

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
          <div style="font-size:11px;color:var(--muted);">集中時間: ${tr.focusMinutes}分 ／ ${dateLine}</div>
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

  // ===== 初回スタート画面（ダンジョン名入力前） =====
  function openStartModal() {
    $('dungeonModal').classList.add('hidden');
    $('settingsModal').classList.add('hidden');
    $('startModal').classList.remove('hidden');
  }

  function closeStartModal() {
    $('startModal').classList.add('hidden');
  }

  // ===== ダンジョン名モーダル =====
  function openDungeonModal(mode) {
    dungeonModalMode = mode;
    const isInit = mode === 'init';
    $('startModal').classList.add('hidden');
    $('dungeonModalTitle').textContent = isInit ? '入るダンジョンの名前を決めよう' : 'ダンジョンを終了して新しく始める';
    $('dungeonModalDesc').textContent = isInit
      ? '今日の仕事や目標をダンジョン名にすると、1ダンジョンにつき1個のトロフィーに名前・到達Lv・スキルツリーが刻まれます！'
      : '現在のダンジョンのトロフィー（1ダンジョン1個）を最新記録で更新して保存し、新しいダンジョンへ出発します。';
    $('btnDungeonCancel').style.display = 'inline-flex';
    $('btnDungeonCancel').textContent = isInit ? '戻る' : 'キャンセル';
    $('btnDungeonSubmit').textContent = isInit ? '冒険をはじめる' : 'トロフィー記録して出発';
    $('dungeonNameInput').value = '';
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
    const tplWrap = $('dungeonTemplatesWrap');
    const tplList = $('dungeonTemplatesList');
    const tpls = Array.isArray(G.getState().templates) ? G.getState().templates : [];
    if (tplWrap && tplList) {
      if (tpls.length > 0) {
        tplWrap.style.display = 'flex';
        tplList.innerHTML = '';
        tpls.forEach(t => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'chip';
          b.textContent = `${t.name} (${(t.subtasks || []).length})`;
          b.addEventListener('click', () => {
            FX.unlock();
            const res = G.applyTemplate(t.id, mode === 'switch');
            if (res) {
              $('dungeonModal').classList.add('hidden');
              showToast(`テンプレート「${res.tpl.name}」で開始しました`, 'ok');
              renderSubtasks();
              updateHUD();
              renderTab();
            }
          });
          tplList.appendChild(b);
        });
      } else {
        tplWrap.style.display = 'none';
      }
    }
    $('dungeonModal').classList.remove('hidden');
    setTimeout(() => $('dungeonNameInput').focus(), 80);
  }

  // ===== インタラクティブ・チュートリアル（各ボタン＆全タブ解説） =====
  const TUTORIAL_STEPS = [
    {
      title: 'ようこそ！ワーク勇者クエストへ',
      icon: 'hero_1',
      iconKind: 'sprite',
      target: null,
      tags: ['作業支援', '放置RPG', '全23ステップ'],
      body: `
        <p>このゲームは<strong>仕事や勉強などの作業を支援する放置RPG</strong>です。</p>
        <ul>
          <li>作業中に勇者と仲間が<strong>自動で戦ってゴールドやEXPを収集</strong>します。</li>
          <li><strong>集中タイマー</strong>を完了するとガチャ用の召喚キーとSPが手に入ります。</li>
          <li>ここからは<strong>画面の各ボタン・タイマー・全6タブ</strong>の使い方を順番に説明します！</li>
        </ul>
      `
    },
    {
      title: 'バトル画面とダンジョン情報',
      icon: 'wp_iron',
      iconKind: 'sprite',
      target: '.battle-card',
      subFocus: '.dungeon-bar',
      tags: ['ダンジョン名', 'W1〜W10', '自動周回＆再挑戦'],
      body: `
        <ul>
          <li>左上に<strong>ダンジョン名（作業名）</strong>・クリア回数・背景エリア・現在のWaveを表示します。</li>
          <li><strong>W1〜W9</strong>は通常敵（3体で次へ）、<strong>W10</strong>は制限時間30秒の<strong>魔王戦</strong>です。</li>
          <li>魔王を倒すとクリア数が加算され、敵が強化された状態で周回が続きます。</li>
        </ul>
        <div class="tut-note">
          敗北・時間切れでも最初には戻らず、<strong>1つ前のWaveを自動周回</strong>します。<strong>自動再挑戦はデフォルトでON</strong>（設定で切替可）で、画面下の<strong>「再挑戦する」</strong>ボタンから手動でも再戦できます。
        </div>
      `
    },
    {
      title: 'リソースバーの見かた',
      icon: 'coin',
      iconKind: 'sprite',
      target: '.resource-bar',
      tags: ['ゴールド', '召喚キー', 'スキルP', '勇者Lv'],
      body: `
        <ul>
          <li><strong>ゴールド</strong>：敵を倒すと貯まり、ステータスや装備・仲間の強化に使います。</li>
          <li><strong>召喚キー</strong>：<strong>集中タイマー完了時のみ</strong>獲得。ガチャを引くのに使います。</li>
          <li><strong>スキルP (SP)</strong>：<strong>集中タイマー完了時のみ</strong>獲得。スキルの強化やツリー解放に使います。</li>
          <li><strong>勇者Lv</strong>：EXPゲージが満タンでレベルUPし、HPが全回復します。</li>
        </ul>
      `
    },
    {
      title: '自動スキル枠と総合戦闘力',
      icon: 'sk_slash',
      iconKind: 'sprite',
      target: '.skill-hud',
      tags: ['自動発動', '最大4枠', 'CT表示'],
      body: `
        <ul>
          <li>左の<strong>4つのマス</strong>は、装備しているアクティブスキルの状況です。</li>
          <li>戦闘中は<strong>自動で発動</strong>し、クールタイム（残り秒数）が数字で表示されます。</li>
          <li>右端の<strong>総合戦闘力</strong>は、勇者の強さの目安スコアです。強化の成果がひと目でわかります。</li>
        </ul>
      `
    },
    {
      title: 'ヘッダーの各ボタン',
      icon: 'clock',
      iconKind: 'icon',
      target: '.top-actions',
      tags: ['集中表示', 'SE切替', '遊び方', '設定'],
      body: `
        <ul>
          <li><strong>集中表示</strong>：背景や揺れを抑える省電力モード。作業中に動きを抑えたいときにおすすめです。</li>
          <li><strong>SE: ON / OFF</strong>：8-bit効果音のオン／オフを切り替えます。</li>
          <li><strong>遊び方</strong>：いつでもこのチュートリアルを最初から見返せます。</li>
          <li><strong>設定</strong>：音量・完了通知・自動再挑戦・<strong>セーブJSONファイルの保存／読み込み／初期化</strong>ができます。</li>
        </ul>
      `
    },
    {
      title: '仕事集中タイマー（ゲームの要！）',
      icon: 'clock',
      iconKind: 'icon',
      target: '#timerCard',
      subFocus: '#btnTimerStart',
      tags: ['1〜60分', '集中バフ', '自動強化', 'キー＆SP獲得'],
      body: `
        <ul>
          <li><strong>1分〜60分</strong>のボタン、または数値入力で作業時間を決めて<strong>「集中スタート」</strong>を押します。</li>
          <li>稼働中は<strong>GOLD+50%・EXP+50%</strong>の集中バフと、強化・スキルの<strong>自動強化</strong>が働きます！</li>
          <li>タイマーを最後まで完了すると、<strong>召喚キーとSP</strong>がもらえてガチャが開放されます。</li>
        </ul>
        <div class="tut-note">
          ※途中で<strong>「中断」</strong>すると召喚キーは付与されません。タブ切替やスリープ後も残り時間は正確に計測されます。
        </div>
      `
    },
    {
      title: '「強化」タブ（ステータス育成）',
      icon: 'sword',
      iconKind: 'icon',
      target: '.menu-card',
      tab: 'status',
      subFocus: '.tab-btn[data-tab="status"]',
      tags: ['×1 / ×10 / MAX', '長押し対応', '所持効果'],
      body: `
        <ul>
          <li>ゴールドで攻撃力・最大HP・回復・攻撃速度・クリティカル・連撃の<strong>8項目</strong>を強化できます。</li>
          <li>右上の<strong>「×1 / ×10 / MAX」</strong>ボタンでまとめ買い回数を切り替え可能です。</li>
          <li>各金額ボタンは<strong>長押しで連続強化</strong>もできます。</li>
          <li>上の「所持効果合計」は、装備・スキル・仲間を持っているだけで永続加算されるボーナスです。</li>
        </ul>
      `
    },
    {
      title: '「スキル」タブ① アクティブスキル',
      icon: 'spark',
      iconKind: 'icon',
      target: '.menu-card',
      tab: 'skill',
      subtab: 'active',
      subFocus: '.tab-btn[data-tab="skill"]',
      tags: ['おすすめ編成', '装備 / 外す', 'SP強化'],
      body: `
        <ul>
          <li>最大4枠にセットして自動発動するスキルを管理します。</li>
          <li><strong>「おすすめ編成」</strong>ボタンで強い順に一括セット、各カードの<strong>「装備／外す」</strong>で個別に入れ替えできます。</li>
          <li>強化はゴールドではなく<strong>「SP」ボタン</strong>で行います（SPが余るとタブに緑の点が付きます）。</li>
        </ul>
        <div class="tut-note">
          上部のサブタブで<strong>「アクティブスキル」</strong>と<strong>「スキルツリー」</strong>を切り替えます。
        </div>
      `
    },
    {
      title: '「スキル」タブ② スキルツリー',
      icon: 'star',
      iconKind: 'icon',
      target: '.menu-card',
      tab: 'skill',
      subtab: 'tree',
      subFocus: '.subtab-btn[data-sub="tree"]',
      tags: ['隣接解放', '赤/金/青の3枝', '習得 / 強化'],
      body: `
        <ul>
          <li><strong>SP</strong>を消費して、中央の「勇者の覚悟」から隣接するマスを解放していきます。</li>
          <li><strong>赤＝火力</strong>、<strong>金＝金策・集中バフ</strong>、<strong>青＝防御・仲間・スキル</strong>の3ルートです。</li>
          <li>マスをクリックして下部に表示された<strong>「習得 / 強化」</strong>ボタンでレベルを上げます。</li>
        </ul>
      `
    },
    {
      title: '「装備」タブ',
      icon: 'ar_iron',
      iconKind: 'sprite',
      target: '.menu-card',
      tab: 'equip',
      subFocus: '.tab-btn[data-tab="equip"]',
      tags: ['おすすめ装備', '一括合成', 'ゴールド強化'],
      body: `
        <ul>
          <li><strong>武器・防具・装飾</strong>の3枠を管理します。装備した武器はバトル中の見た目や飛ぶ剣も変化します！</li>
          <li><strong>「おすすめ装備」</strong>で自動最適装備、<strong>「一括合成」</strong>でガチャで被った欠片をまとめてLvUP。</li>
          <li>各カードの<strong>金額ボタン</strong>でゴールド強化も可能。所持するだけで永続ボーナスが付きます。</li>
        </ul>
      `
    },
    {
      title: '「仲間」タブ',
      icon: 'cp_slime',
      iconKind: 'sprite',
      target: '.menu-card',
      tab: 'comp',
      subFocus: '.tab-btn[data-tab="comp"]',
      tags: ['最大4体同行', 'おすすめ編成', '一括合成'],
      body: `
        <ul>
          <li>最大4体まで編成すると、バトル画面で勇者と一緒に走って攻撃してくれます。</li>
          <li><strong>「おすすめ編成」</strong>・<strong>「一括合成」</strong>・<strong>「編成／外す」</strong>・ゴールド強化に対応。</li>
          <li>仲間も<strong>持っているだけでATKアップなどの所持効果</strong>が永続発動します。</li>
        </ul>
      `
    },
    {
      title: '「ガチャ」タブ',
      icon: 'chest_closed',
      iconKind: 'sprite',
      target: '.menu-card',
      tab: 'gacha',
      subFocus: '.tab-btn[data-tab="gacha"]',
      tags: ['タイマー完了限定', '1回 / 10連', 'ガチャLv'],
      body: `
        <ul>
          <li><strong>スキル・装備・仲間</strong>の3種類のガチャを引けます。</li>
          <li>タイマー稼働中や召喚キー0本のときはロックされます（タブに赤い点が表示されます）。</li>
          <li>完了後に<strong>召喚キー</strong>で<strong>「1回引く」「10連」</strong>が開放！引くほど<strong>ガチャLv</strong>が上がりSSR・UR率が上昇します。</li>
        </ul>
      `
    },
    {
      title: '「トロフィー」タブ',
      icon: 'trophy_gold',
      iconKind: 'sprite',
      target: '.menu-card',
      tab: 'trophy',
      subFocus: '.tab-btn[data-tab="trophy"]',
      tags: ['1ダンジョン1個', '終了して新ダンジョンへ', 'スキルツリー記録'],
      body: `
        <ul>
          <li>現在のダンジョン名・相手の魔王・クリア数・集中時間・進行Waveを確認できます。</li>
          <li>トロフィーは<strong>1ダンジョンにつき1個</strong>保存され、クリアや終了のたびに最新記録で更新されます。</li>
          <li><strong>「終了して新ダンジョンへ」</strong>を押すと今の記録を更新して新しい作業名のダンジョンへ出発できます。</li>
          <li>下のトロフィーカードをクリックすると、<strong>到達Lvと当時のスキルツリー図</strong>をいつでも見返せます。</li>
        </ul>
      `
    },
    {
      title: 'サブタスク（ToDo）とボーナス',
      icon: 'star',
      iconKind: 'icon',
      target: '#subtaskCard',
      tags: ['チェックリスト', '完了ボーナス', '最大10個'],
      body: `
        <ul>
          <li>ダンジョンに紐づく小さなチェックリストです。下の入力欄から<strong>最大10個</strong>まで追加できます。</li>
          <li>作業が進んでチェックを入れると、<strong>初回完了時にゴールド＆EXPボーナス</strong>が入り、バトル画面で演出が発生します。</li>
          <li>不要になったタスクは右端の<strong>「×」</strong>ボタンで削除できます。</li>
        </ul>
      `
    },
    {
      title: '① 連続日数・デイリー目標・休息シールド',
      icon: 'spark',
      iconKind: 'icon',
      target: '#timerCard',
      subFocus: '.daily-goal-bar',
      tags: ['ストリーク', '目標分数', '週1回保護'],
      body: `
        <ul>
          <li><strong>今日の目標</strong>（初期値60分）に向かって、その日の集中分数がバーで進みます。</li>
          <li>目標を毎日達成すると<strong>「🔥 ○日連続」</strong>の記録が伸びます（目標分数は<strong>「設定」</strong>で変更可能）。</li>
          <li>1日空いてしまった場合も、週に1回使える<strong>「🛡 休息シールド」</strong>で連続記録を保護できます。</li>
        </ul>
      `
    },
    {
      title: '② 作業ログの CSV 出力と「次のメモ」',
      icon: 'coin',
      iconKind: 'sprite',
      target: '#timerCard',
      subFocus: '#nextMemoBox',
      tags: ['日報・週報用', 'CSV出力', '1行メモ'],
      body: `
        <ul>
          <li>タイマーカード下の<strong>「次のメモ」</strong>に、休憩明けや翌日にやることを1行メモしておけます（自動保存）。</li>
          <li>集中履歴は<strong>「トロフィー」タブの「CSV出力」</strong>または<strong>「設定」→「ログCSV出力」</strong>からダウンロードできます。</li>
          <li>出力されるCSVには<strong>日付・時刻・ダンジョン名・種別・集中分数・完了タスク数・メモ</strong>が含まれます。</li>
        </ul>
      `
    },
    {
      title: '③ 定型業務のテンプレート（プリセット）',
      icon: 'ar_iron',
      iconKind: 'sprite',
      target: '.menu-card',
      tab: 'trophy',
      subFocus: '.tab-btn[data-tab="trophy"]',
      tags: ['1クリック呼び出し', 'ダンジョン名＋ToDo', '最大20件'],
      body: `
        <ul>
          <li>「朝メール処理」「週次資料作成」など何度も行う作業は、<strong>「テンプレ保存」</strong>ボタンで登録できます。</li>
          <li>現在の<strong>ダンジョン名とサブタスク一式</strong>がまとめて保存されます。</li>
          <li>保存したテンプレートは<strong>「トロフィー」タブ</strong>や<strong>ダンジョン切り替えモーダル</strong>から1クリックで呼び出せます。</li>
        </ul>
      `
    },
    {
      title: '④ 集中用環境音ミキサー（設定）',
      icon: 'clock',
      iconKind: 'icon',
      target: '.top-actions',
      tags: ['外部音源不要', '4チャンネル', '稼働中のみ再生'],
      body: `
        <ul>
          <li>ヘッダーの<strong>「設定」</strong>内に、Web Audio API で合成する<strong>集中用環境音ミキサー</strong>があります。</li>
          <li><strong>ホワイトノイズ / 雨音 / 焚き火 / 控えめなチップチューンBGM</strong>の音量を個別に調整できます。</li>
          <li>環境音は<strong>集中タイマーが稼働している間だけ自動再生</strong>され、一時停止・休憩・終了時は自動で止まります。</li>
        </ul>
      `
    },
    {
      title: '⑤ PWA化（アプリとして常駐起動）',
      icon: 'hero_1',
      iconKind: 'sprite',
      target: null,
      tags: ['独立ウィンドウ', 'オフライン対応', '1タップ起動'],
      body: `
        <ul>
          <li>このアプリは<strong>PWA（Progressive Web App）</strong>に対応しています。</li>
          <li><strong>PC（Chrome / Edge）</strong>：アドレスバー右端の「インストール」アイコンから、独立ウィンドウのアプリとしてタスクバーに常駐できます。</li>
          <li><strong>スマホ</strong>：ブラウザの共有／メニューから<strong>「ホーム画面に追加」</strong>を選ぶと1タップで起動できます。</li>
        </ul>
        <div class="tut-note">
          一度読み込むとオフラインでも起動でき、セーブデータやタイマーもそのまま利用できます。
        </div>
      `
    },
    {
      title: '⑥ 実績バッジと時間帯ヒートマップ',
      icon: 'trophy_gold',
      iconKind: 'sprite',
      target: '.menu-card',
      tab: 'trophy',
      subFocus: '.tab-btn[data-tab="trophy"]',
      tags: ['8種のバッジ', '0〜23時分析', '働き方の見える化'],
      body: `
        <ul>
          <li>「トロフィー」タブでは、ダンジョンごとのトロフィーに加えて<strong>働き方に連動した実績バッジ（8種）</strong>を確認できます。</li>
          <li>「朝9時前に集中」「ノー中断で5回連続完了」「1日120分達成」など、短い作業でも達成感が得られます。</li>
          <li><strong>時間帯ヒートマップ（0〜23時）</strong>で何時台に一番集中できているかが一目でわかり、難しい作業を置く時間帯の目安になります。</li>
        </ul>
      `
    },
    {
      title: 'キーボードショートカット（PC向け）',
      icon: 'boot',
      iconKind: 'icon',
      target: null,
      tags: ['Space', '1〜6キー', '素早い操作'],
      body: `
        <p>PC作業中は、キーボードだけで素早く操作できます。</p>
        <ul>
          <li><strong>Space</strong>：集中タイマーの<strong>開始／一時停止／再開</strong></li>
          <li><strong>1〜6キー</strong>：右カラムのタブを切替<br>（1:強化 / 2:スキル / 3:装備 / 4:仲間 / 5:ガチャ / 6:トロフィー）</li>
          <li><strong>← / → / Enter / Esc</strong>：このチュートリアルの移動・終了</li>
        </ul>
        <div class="tut-note">
          ※入力欄にフォーカスしているときや、モーダル・チュートリアル表示中はゲーム操作のショートカットは無効になります。
        </div>
      `
    },
    {
      title: '戦果カード画像（PNG）とSNS共有',
      icon: 'trophy_crown',
      iconKind: 'sprite',
      target: '.top-actions',
      tags: ['PNG自動生成', 'プライバシー保護', 'X/Discord/Slack'],
      body: `
        <ul>
          <li>ヘッダーやトロフィータブの<strong>「共有」</strong>ボタンから、<strong>勇者・仲間・魔王・今日の集中時間・クリア数</strong>を1枚にまとめたドット絵PNGカードを生成できます。</li>
          <li><strong>「ダンジョン名を隠す」</strong>をONにすると、業務案件名が<strong>『???の迷宮』</strong>に伏せられ、社外やSNSでも安心して投稿できます。</li>
          <li><strong>「SNSで共有（Web Share API）」</strong>・<strong>「PNG画像を保存」</strong>・<strong>「テキストをコピー」</strong>に対応しています。</li>
        </ul>
      `
    },
    {
      title: '準備完了！おすすめの進め方',
      icon: 'trophy_crown',
      iconKind: 'sprite',
      target: null,
      tags: ['いつでも再確認OK'],
      body: `
        <p>基本サイクルはこの4ステップだけです！</p>
        <div class="tut-flow">
          <div class="tut-flow-item"><b>① 作業名を決める</b>ダンジョン名に今回の作業や目標を入力して出発。</div>
          <div class="tut-flow-item"><b>② 集中タイマー開始</b>作業中は放置で自動戦闘＆自動強化が進行。</div>
          <div class="tut-flow-item"><b>③ ガチャ＆強化</b>終了後にもらった召喚キーとSPでパワーアップ！</div>
          <div class="tut-flow-item"><b>④ 魔王を討伐</b>クリアで名前＆スキルツリー入りのトロフィー獲得！</div>
        </div>
        <div class="tut-note">
          この説明はヘッダーの<strong>「遊び方」</strong>ボタンからいつでも見返せます。
        </div>
      `
    }
  ];

  let tutActive = false;
  let tutIndex = 0;
  let tutOrigin = 'header'; // 'start' | 'header'
  let tutPrevTab = 'status';
  let tutPrevSkillSubTab = 'active';
  let tutCurrentSubFocus = null;

  function clearTutSubFocus() {
    if (tutCurrentSubFocus) {
      tutCurrentSubFocus.classList.remove('tut-sub-focus');
      tutCurrentSubFocus = null;
    }
    document.querySelectorAll('.tut-sub-focus').forEach(el => el.classList.remove('tut-sub-focus'));
  }

  function startTutorial(origin = 'header') {
    tutPrevTab = activeTab;
    tutPrevSkillSubTab = skillSubTab;
    tutOrigin = origin;
    tutIndex = 0;
    tutActive = true;
    $('startModal').classList.add('hidden');
    $('settingsModal').classList.add('hidden');
    $('dungeonModal').classList.add('hidden');
    $('tutorialOverlay').classList.remove('hidden');
    renderTutorialStep(true);
  }

  function closeTutorial(proceedToDungeon = false) {
    if (!tutActive) return;
    tutActive = false;
    clearTutSubFocus();
    $('tutorialOverlay').classList.add('hidden');
    $('tutHighlight').classList.add('hidden');
    // 元のタブ・サブタブを復元
    activeTab = tutPrevTab;
    skillSubTab = tutPrevSkillSubTab;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === activeTab));
    renderTab();

    if (!G.getState().initialized) {
      if (proceedToDungeon) {
        openDungeonModal('init');
      } else {
        openStartModal();
      }
    }
  }

  function renderTutorialStep(shouldScroll = true) {
    const step = TUTORIAL_STEPS[tutIndex];
    if (!step) return;
    clearTutSubFocus();

    if (step.tab) {
      activeTab = step.tab;
      if (step.subtab) skillSubTab = step.subtab;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === activeTab));
      renderTab();
    }

    const total = TUTORIAL_STEPS.length;
    $('tutStepBadge').textContent = `STEP ${tutIndex + 1} / ${total}`;
    $('tutProgressFill').style.width = `${((tutIndex + 1) / total) * 100}%`;
    $('tutIcon').src = step.iconKind === 'icon' ? S.iconURL(step.icon, 3) : S.getDataURL(step.icon, 3);
    $('tutTitle').textContent = step.title;
    $('tutTags').innerHTML = (step.tags || []).map(t => `<span class="tut-tag">${escapeHtml(t)}</span>`).join('');
    $('tutBody').innerHTML = step.body;

    $('btnTutPrev').disabled = tutIndex === 0;
    const isLast = tutIndex === total - 1;
    const uninit = !G.getState().initialized;
    $('btnTutNext').textContent = isLast ? (uninit ? 'ダンジョン名入力へ' : '完了') : '次へ';
    $('btnTutSkip').textContent = uninit ? 'スキップして開始' : '終了';

    if (step.target && shouldScroll) {
      const targetEl = document.querySelector(step.target);
      if (targetEl) {
        const rect = targetEl.getBoundingClientRect();
        const vh = window.innerHeight || document.documentElement.clientHeight;
        if (rect.top < 10 || rect.bottom > vh - 10) {
          targetEl.scrollIntoView({ behavior: 'auto', block: rect.height > vh * 0.7 ? 'start' : 'center' });
        }
      }
    }

    requestAnimationFrame(() => positionTutorial());
  }

  function positionTutorial() {
    if (!tutActive) return;
    const step = TUTORIAL_STEPS[tutIndex];
    const dim = $('tutDim');
    const hl = $('tutHighlight');
    const pop = $('tutPopover');

    clearTutSubFocus();

    if (!step || !step.target) {
      hl.classList.add('hidden');
      dim.style.display = 'block';
      pop.classList.add('centered');
      pop.style.top = '';
      pop.style.left = '';
      return;
    }

    const targetEl = document.querySelector(step.target);
    if (!targetEl) {
      hl.classList.add('hidden');
      dim.style.display = 'block';
      pop.classList.add('centered');
      pop.style.top = '';
      pop.style.left = '';
      return;
    }

    if (step.subFocus) {
      const sf = document.querySelector(step.subFocus);
      if (sf) {
        sf.classList.add('tut-sub-focus');
        tutCurrentSubFocus = sf;
      }
    }

    const rect = targetEl.getBoundingClientRect();
    const pad = 4;
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;

    const hlTop = Math.max(2, rect.top - pad);
    const hlLeft = Math.max(2, rect.left - pad);
    const hlRight = Math.min(vw - 2, rect.right + pad);
    const hlBottom = Math.min(vh - 2, rect.bottom + pad);
    dim.style.display = 'none';
    hl.classList.remove('hidden');
    hl.style.top = `${hlTop}px`;
    hl.style.left = `${hlLeft}px`;
    hl.style.width = `${Math.max(24, hlRight - hlLeft)}px`;
    hl.style.height = `${Math.max(24, hlBottom - hlTop)}px`;

    pop.classList.remove('centered');
    const popRect = pop.getBoundingClientRect();
    const popW = popRect.width || Math.min(410, vw - 24);
    const popH = popRect.height || 240;
    const gap = 14;
    const margin = 12;

    const spaceAbove = rect.top - margin;
    const spaceBelow = vh - rect.bottom - margin;
    const spaceRight = vw - rect.right - margin;
    const spaceLeft = rect.left - margin;

    let top = margin;
    let left = margin;

    // PC幅で右カラムのタブパネルなど背の高い要素は、横（左または右）に配置して全体を見やすくする
    if (vw >= 820 && rect.height > vh * 0.45 && spaceLeft >= popW + gap) {
      left = rect.left - popW - gap;
      top = Math.max(margin, Math.min(vh - popH - margin, rect.top + 16));
    } else if (vw >= 820 && rect.height > vh * 0.45 && spaceRight >= popW + gap) {
      left = rect.right + gap;
      top = Math.max(margin, Math.min(vh - popH - margin, rect.top + 16));
    } else if (spaceBelow >= popH + gap) {
      top = rect.bottom + gap;
      left = rect.left + (rect.width - popW) / 2;
    } else if (spaceAbove >= popH + gap) {
      top = rect.top - popH - gap;
      left = rect.left + (rect.width - popW) / 2;
    } else if (spaceLeft >= popW + gap) {
      left = rect.left - popW - gap;
      top = Math.max(margin, Math.min(vh - popH - margin, rect.top));
    } else if (spaceRight >= popW + gap) {
      left = rect.right + gap;
      top = Math.max(margin, Math.min(vh - popH - margin, rect.top));
    } else {
      top = vh - popH - margin;
      left = (vw - popW) / 2;
    }

    left = Math.max(margin, Math.min(vw - popW - margin, left));
    top = Math.max(margin, Math.min(vh - popH - margin, top));

    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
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
    $('setAutoBreakBtn').textContent = st.settings.autoBreak ? 'ON' : 'OFF';
    $('setAutoBreakBtn').className = 'btn btn-sm ' + (st.settings.autoBreak ? 'btn-emerald' : 'btn-dark');
    $('setAutoRetryBtn').textContent = st.settings.autoRetryBoss ? 'ON' : 'OFF';
    $('setAutoRetryBtn').className = 'btn btn-sm ' + (st.settings.autoRetryBoss ? 'btn-emerald' : 'btn-dark');
    $('setAutoStatusBtn').textContent = st.settings.autoUpgradeStatus ? 'ON' : 'OFF';
    $('setAutoStatusBtn').className = 'btn btn-sm ' + (st.settings.autoUpgradeStatus ? 'btn-emerald' : 'btn-dark');
    $('setAutoSkillBtn').textContent = st.settings.autoUpgradeSkill ? 'ON' : 'OFF';
    $('setAutoSkillBtn').className = 'btn btn-sm ' + (st.settings.autoUpgradeSkill ? 'btn-emerald' : 'btn-dark');
    $('setAutoTreeBtn').textContent = st.settings.autoUpgradeTree ? 'ON' : 'OFF';
    $('setAutoTreeBtn').className = 'btn btn-sm ' + (st.settings.autoUpgradeTree ? 'btn-emerald' : 'btn-dark');
    if ($('setDailyGoal')) $('setDailyGoal').value = st.settings.dailyGoalMinutes || 60;
    const amb = st.settings.ambient || { enabled: true, noise: 0, rain: 0, fire: 0, bgm: 0 };
    if ($('setAmbEnabledBtn')) {
      $('setAmbEnabledBtn').textContent = amb.enabled ? 'ON' : 'OFF';
      $('setAmbEnabledBtn').className = 'btn btn-xs ' + (amb.enabled ? 'btn-emerald' : 'btn-dark');
    }
    if ($('ambNoise')) $('ambNoise').value = amb.noise || 0;
    if ($('ambRain')) $('ambRain').value = amb.rain || 0;
    if ($('ambFire')) $('ambFire').value = amb.fire || 0;
    if ($('ambBgm')) $('ambBgm').value = amb.bgm || 0;
    const expEl = $('lastExportInfo');
    if (expEl) {
      expEl.textContent = st.stats.lastExportAt
        ? `最終JSONエクスポート：${new Date(st.stats.lastExportAt).toLocaleString('ja-JP')}`
        : '最終JSONエクスポート：未保存';
    }
  }

  // ===== 戦果カード画像（PNG）自動生成 & SNS共有 =====
  function buildShareText(hideDungeon) {
    const st = G.getState();
    const stats = G.calculateStats();
    const dgName = hideDungeon ? '???の迷宮' : (st.dungeon.baseName || 'はじまりのダンジョン');
    const todayM = Math.round(Number(st.stats.todayMinutes) || 0);
    const streak = st.stats.streak?.count || 0;
    const clearN = st.dungeon.clearCount || 0;
    return [
      `【ワーク勇者クエスト ${G.getVersion ? G.getVersion() : 'v1.4.3'}】今日の戦果`,
      `ダンジョン：${dgName}${clearN > 0 ? `（クリア${clearN}）` : ''}`,
      `集中：${todayM}分 ／ 連続：${streak}日 ／ 勇者Lv.${st.heroLv} ／ 戦闘力：${D.formatNum(stats.power)}`,
      `#ワーク勇者クエスト`
    ].join('\n');
  }

  function renderShareCardCanvas(hideDungeon) {
    const canvas = $('shareCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = 640;
    const H = 360;
    const st = G.getState();
    const stats = G.calculateStats();
    const biome = G.getCurrentBiome();
    const boss = G.getCurrentDemonLord();
    const dgName = hideDungeon ? '???の迷宮' : (st.dungeon.baseName || 'はじまりのダンジョン');
    const todayM = Math.round(Number(st.stats.todayMinutes) || 0);
    const streak = st.stats.streak?.count || 0;
    const clearN = st.dungeon.clearCount || 0;
    const doneTasks = Array.isArray(st.dungeon.subtasks) ? st.dungeon.subtasks.filter(t => t.done).length : 0;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 背景グラデーション＆ドット帯
    const sky = ctx.createLinearGradient(0, 0, 0, 230);
    sky.addColorStop(0, biome.skyTop || '#1b2840');
    sky.addColorStop(1, biome.skyBot || '#2f4868');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, 230);

    // 地面
    ctx.fillStyle = biome.ground || '#3b6e4c';
    ctx.fillRect(0, 224, W, 14);
    ctx.fillStyle = biome.dirt || '#272f3d';
    ctx.fillRect(0, 238, W, H - 238);

    // 星＆月
    ctx.fillStyle = 'rgba(255, 240, 175, 0.85)';
    ctx.fillRect(520, 48, 30, 30);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    for (let i = 0; i < 16; i++) {
      ctx.fillRect((i * 47 + 20) % W, 18 + (i * 29) % 120, i % 3 === 0 ? 3 : 2, i % 3 === 0 ? 3 : 2);
    }

    // 外枠フレーム（レトロRPG風）
    ctx.strokeStyle = '#f0b429';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.strokeStyle = '#384152';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, W - 28, H - 28);

    // 上部タイトル帯
    ctx.fillStyle = 'rgba(18, 22, 30, 0.84)';
    ctx.fillRect(18, 18, W - 36, 52);
    ctx.font = 'bold 20px "DotGothic16", "Noto Sans JP", monospace';
    ctx.fillStyle = '#f0b429';
    ctx.textAlign = 'left';
    ctx.fillText(`ワーク勇者クエスト ${G.getVersion ? G.getVersion() : 'v1.4.3'}`, 30, 44);
    ctx.font = '13px "DotGothic16", "Noto Sans JP", monospace';
    ctx.fillStyle = '#eef1f5';
    ctx.fillText(`${dgName}${clearN > 0 ? `  ★クリア${clearN}` : ''}`, 30, 63);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#98a2b3';
    ctx.fillText(new Date().toLocaleDateString('ja-JP'), W - 30, 44);

    // 仲間パーティ描画
    for (let i = 0; i < 4; i++) {
      const cpId = st.equippedComp[i];
      if (!cpId) continue;
      const cpDef = D.COMPANIONS.find(c => c.id === cpId);
      if (!cpDef) continue;
      const px = 44 + (i % 2) * 44;
      const py = 172 - Math.floor(i / 2) * 44;
      S.draw(ctx, cpDef.sprite, px, py, 2.5);
    }

    // 勇者＆装備武器描画
    S.draw(ctx, 'hero_1', 152, 160, 4);
    const wp = D.EQUIPMENTS.find(e => e.id === st.equippedEquip.weapon);
    if (wp) S.draw(ctx, wp.sprite, 200, 174, 2.6);

    // VS 表示
    ctx.font = 'bold 22px "DotGothic16", monospace';
    ctx.fillStyle = '#ffd15c';
    ctx.textAlign = 'center';
    ctx.fillText('VS', 320, 188);

    // 魔王描画
    S.draw(ctx, boss.sprite, 430, 118, 5.2, true);
    ctx.font = '12px "DotGothic16", "Noto Sans JP", monospace';
    ctx.fillStyle = '#ff9c94';
    ctx.fillText(boss.fullName, 482, 238);

    // 下部ステータスカード帯
    ctx.fillStyle = 'rgba(18, 22, 30, 0.92)';
    ctx.fillRect(18, 248, W - 36, 94);
    ctx.strokeStyle = '#384152';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 248, W - 36, 94);

    const cells = [
      { label: '今日の集中', value: `${todayM} 分`, color: '#52e09c' },
      { label: '連続達成', value: `${streak} 日`, color: '#f0b429' },
      { label: '勇者レベル', value: `Lv.${st.heroLv}`, color: '#4db8e8' },
      { label: '総合戦闘力', value: D.formatNum(stats.power), color: '#f5c747' },
      { label: '魔王討伐', value: `${st.stats.totalBossKills || 0} 回`, color: '#ff8575' },
      { label: '完了タスク', value: `${doneTasks} 個`, color: '#8bf5c2' }
    ];
    const cw = (W - 60) / 3;
    cells.forEach((cell, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const cx = 30 + col * cw;
      const cy = 272 + row * 42;
      ctx.textAlign = 'left';
      ctx.font = '11px "Noto Sans JP", sans-serif';
      ctx.fillStyle = '#98a2b3';
      ctx.fillText(cell.label, cx, cy);
      ctx.font = 'bold 18px "DotGothic16", monospace';
      ctx.fillStyle = cell.color;
      ctx.fillText(cell.value, cx, cy + 20);
    });

    ctx.textAlign = 'right';
    ctx.font = '10px "Noto Sans JP", sans-serif';
    ctx.fillStyle = '#6f7c91';
    ctx.fillText('#ワーク勇者クエスト', W - 28, 336);
    ctx.restore();
  }

  function updateShareModalPreview() {
    const hide = Boolean($('shareHideDungeon') && $('shareHideDungeon').checked);
    renderShareCardCanvas(hide);
    if ($('shareTextArea')) $('shareTextArea').value = buildShareText(hide);
  }

  function openShareModal() {
    $('shareModal').classList.remove('hidden');
    updateShareModalPreview();
  }

  // ===== 初期化 =====
  function boot() {
    setStaticIcons();
    renderTimerPresets();
    G.attachCanvas($('battleCanvas'));

    window.addEventListener('resize', () => {
      G.resizeCanvas();
      if (tutActive) positionTutorial();
    });
    window.addEventListener('scroll', () => {
      if (tutActive) positionTutorial();
    }, { passive: true });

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
          const isUpdate = payload.updatedAt && payload.createdAt && payload.updatedAt !== payload.createdAt;
          showToast(`魔王討伐！トロフィー「${payload.displayName}」を${isUpdate ? '更新' : '獲得'}！`, 'ok');
        }
        if (ev === 'timerComplete' && payload) {
          showToast(`集中完了！召喚キー +${payload.keys} / SP +${payload.sp} ガチャ開放！`, 'ok');
          showCompleteBanner('focus', payload);
        }
        if (ev === 'breakComplete') {
          showToast('休憩終了！次の集中を始めましょう', 'ok');
          showCompleteBanner('break');
        }
        if (ev === 'openGachaTab') {
          switchTab('gacha');
          return;
        }
        if (ev === 'focusPrompt') {
          $('timerCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        if (ev === 'badgeUnlocked' && payload) {
          showToast(`実績解除：${payload.icon} ${payload.name}`, 'ok');
        }
        if (ev === 'subtask' || ev === 'dungeon' || ev === 'full') {
          renderSubtasks();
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

    // 初回ユーザーはスタート画面（チュートリアル開始＆セーブデータ入力）を開く
    if (!G.getState().initialized) {
      openStartModal();
    } else if (offline) {
      showToast(`放置報酬：+${D.formatNum(offline.goldEarn)}G / EXP+${D.formatNum(offline.expEarn)}`, 'ok');
    }

    // JSONセーブファイル入出力ヘルパー
    function makeSaveFileName() {
      const d = new Date();
      const p = (n) => String(n).padStart(2, '0');
      return `work-hero-save-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.json`;
    }

    function downloadSaveFile() {
      const jsonStr = G.exportSaveJSON();
      const filename = makeSaveFileName();
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return filename;
    }

    function handleSaveFileUpload(file, { confirmOverwrite = false, statusEl = null, onSuccess = null } = {}) {
      if (!file) return;
      if (confirmOverwrite && G.getState().initialized) {
        if (!confirm(`「${file.name}」を読み込んで現在のセーブデータを上書きしますか？`)) {
          return;
        }
      }
      const reader = new FileReader();
      reader.onload = () => {
        const txt = String(reader.result || '').trim();
        if (!txt || !G.importSaveJSON(txt)) {
          if (statusEl) statusEl.textContent = `読み込み失敗: ${file.name}`;
          showToast('セーブデータの形式が正しくありません（JSONファイルを確認してください）', 'err');
          return;
        }
        if (statusEl) statusEl.textContent = `読み込み済: ${file.name}`;
        syncSettingsUI();
        updateHUD();
        renderTab();
        if (onSuccess) onSuccess(file);
      };
      reader.onerror = () => {
        if (statusEl) statusEl.textContent = `読み込み失敗: ${file.name}`;
        showToast('ファイルの読み込みに失敗しました', 'err');
      };
      reader.readAsText(file, 'utf-8');
    }

    function downloadCsvFile() {
      const csv = G.exportLogsCSV();
      const d = new Date();
      const p = (n) => String(n).padStart(2, '0');
      const filename = `work-hero-logs-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.csv`;
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`作業ログ「${filename}」を出力しました`, 'ok');
    }

    // PWA Service Worker 登録（https / localhost 環境のみ）
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    // 休息シールド & ひとことメモ
    $('btnUseShield').addEventListener('click', () => {
      FX.unlock();
      if (G.useRestShield()) {
        showToast('🛡 休息シールドを使用しました！連続記録を保護しました', 'ok');
        updateHUD();
      }
    });
    $('nextMemoInput').addEventListener('change', (e) => {
      G.setNextMemo(e.target.value);
      showToast('メモを保存しました');
    });

    // デイリー目標 & 環境音ミキサー & CSV出力
    $('setDailyGoal').addEventListener('change', (e) => {
      const v = Math.max(5, Math.min(480, Math.round(Number(e.target.value) || 60)));
      G.getState().settings.dailyGoalMinutes = v;
      e.target.value = v;
      G.save();
      updateHUD();
    });
    $('setAmbEnabledBtn').addEventListener('click', () => {
      FX.unlock();
      const st = G.getState();
      if (!st.settings.ambient) st.settings.ambient = { enabled: true, noise: 0, rain: 0, fire: 0, bgm: 0 };
      st.settings.ambient.enabled = !st.settings.ambient.enabled;
      if (FX.setAmbientConfig) FX.setAmbientConfig(st.settings.ambient);
      G.save();
      syncSettingsUI();
    });
    [
      ['ambNoise', 'noise'],
      ['ambRain', 'rain'],
      ['ambFire', 'fire'],
      ['ambBgm', 'bgm']
    ].forEach(([elId, key]) => {
      $(elId).addEventListener('input', (e) => {
        FX.unlock();
        const st = G.getState();
        if (!st.settings.ambient) st.settings.ambient = { enabled: true, noise: 0, rain: 0, fire: 0, bgm: 0 };
        st.settings.ambient[key] = Number(e.target.value);
        if (FX.setAmbientConfig) FX.setAmbientConfig(st.settings.ambient);
        G.save();
      });
    });
    $('btnExportCsv').addEventListener('click', () => {
      FX.unlock();
      FX.click();
      downloadCsvFile();
    });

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

    // 完了バナー・バックアップリマインド
    $('btnCloseCompleteBanner').addEventListener('click', () => $('completeBanner').classList.add('hidden'));
    $('btnQuickExport').addEventListener('click', () => {
      FX.unlock();
      FX.click();
      try {
        const filename = downloadSaveFile();
        backupDismissed = false;
        showToast(`セーブファイル「${filename}」を出力しました`, 'ok');
        updateHUD();
        syncSettingsUI();
      } catch (_) {
        showToast('セーブファイルの出力に失敗しました', 'err');
      }
    });
    $('btnDismissBackup').addEventListener('click', () => {
      backupDismissed = true;
      updateHUD();
    });

    // Document Picture-in-Picture 小窓タイマー
    $('btnPip').addEventListener('click', async () => {
      FX.unlock();
      FX.click();
      if (pipWindow && !pipWindow.closed) {
        pipWindow.close();
        pipWindow = null;
        return;
      }
      if (!('documentPictureInPicture' in window)) {
        showToast('このブラウザは最前面小窓（Document PiP）に未対応です', 'err');
        return;
      }
      try {
        pipWindow = await window.documentPictureInPicture.requestWindow({ width: 260, height: 145 });
        const d = pipWindow.document;
        d.body.style.cssText = 'margin:0;padding:12px;background:#14181f;color:#eef1f5;font-family:sans-serif;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;';
        d.body.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#98a2b3;">
            <span id="pipMode">集中中</span>
            <span id="pipTask" style="max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">---</span>
          </div>
          <div id="pipTime" style="font-size:32px;font-weight:700;color:#8cf5c3;text-align:center;font-variant-numeric:tabular-nums;">25:00</div>
          <div style="width:100%;height:6px;background:#252b38;border-radius:3px;overflow:hidden;">
            <div id="pipFill" style="height:100%;width:0%;background:#38b87c;"></div>
          </div>
          <button id="pipPause" type="button" style="border:none;border-radius:4px;padding:6px;background:#f0b429;color:#1c1404;font-weight:700;cursor:pointer;">一時停止</button>
        `;
        d.getElementById('pipPause').addEventListener('click', () => {
          const st = G.getState();
          if (st.timer.running) G.togglePauseTimer();
          else {
            const v = Math.max(1, Math.min(240, Number($('customMinInput').value) || selectedPresetMin));
            G.startTimer(v);
          }
          updateHUD();
        });
        pipWindow.addEventListener('pagehide', () => { pipWindow = null; });
        updatePipWindow(G.getState());
      } catch (_) {
        showToast('小窓を開けませんでした', 'err');
      }
    });

    // 戦果カード画像（PNG）＆SNS共有
    $('btnShare').addEventListener('click', () => {
      FX.unlock();
      FX.click();
      openShareModal();
    });
    $('btnShareClose').addEventListener('click', () => $('shareModal').classList.add('hidden'));
    $('shareHideDungeon').addEventListener('change', () => updateShareModalPreview());
    $('btnShareCopy').addEventListener('click', async () => {
      const txt = $('shareTextArea').value;
      try {
        await navigator.clipboard.writeText(txt);
        showToast('共有テキストをコピーしました！', 'ok');
      } catch (_) {
        $('shareTextArea').select();
        document.execCommand('copy');
        showToast('共有テキストをコピーしました！', 'ok');
      }
    });
    $('btnShareDownload').addEventListener('click', () => {
      const canvas = $('shareCanvas');
      const d = new Date();
      const p = (n) => String(n).padStart(2, '0');
      const name = `work-hero-result-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.png`;
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast(`戦果カード「${name}」を保存しました！`, 'ok');
    });
    $('btnShareNative').addEventListener('click', async () => {
      const canvas = $('shareCanvas');
      const txt = $('shareTextArea').value;
      if (!navigator.share) {
        showToast('このブラウザは直接共有に未対応です。「PNG画像を保存」＆「テキストをコピー」をご利用ください', 'err');
        return;
      }
      try {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        const file = blob ? new File([blob], 'work-hero-result.png', { type: 'image/png' }) : null;
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title: 'ワーク勇者クエスト', text: txt, files: [file] });
        } else {
          await navigator.share({ title: 'ワーク勇者クエスト', text: txt });
        }
      } catch (_) {}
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
    $('btnTutorial').addEventListener('click', () => {
      FX.unlock();
      FX.click();
      startTutorial('header');
    });
    $('btnSettings').addEventListener('click', () => {
      FX.click();
      syncSettingsUI();
      $('settingsModal').classList.remove('hidden');
    });
    $('btnSettingsClose').addEventListener('click', () => $('settingsModal').classList.add('hidden'));

    // 初回スタート画面（チュートリアル開始＆セーブJSONファイルアップロード）
    $('btnStartTutorial').addEventListener('click', () => {
      FX.unlock();
      FX.click();
      startTutorial('start');
    });
    $('btnStartNew').addEventListener('click', () => {
      FX.unlock();
      FX.click();
      closeStartModal();
      openDungeonModal('init');
    });
    $('btnStartUploadSave').addEventListener('click', () => {
      FX.unlock();
      FX.click();
      $('startSaveFile').click();
    });
    $('startSaveFile').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      handleSaveFileUpload(file, {
        confirmOverwrite: false,
        statusEl: $('startSaveFileStatus'),
        onSuccess: () => {
          closeStartModal();
          if (!G.getState().initialized) {
            openDungeonModal('init');
            showToast('セーブファイルを読み込みました。ダンジョン名を入力してください', 'ok');
          } else {
            showToast('セーブファイルを読み込みました！続きから再開します', 'ok');
          }
        }
      });
    });

    // チュートリアル操作
    $('btnTutClose').addEventListener('click', () => {
      FX.click();
      closeTutorial(false);
    });
    $('btnTutSkip').addEventListener('click', () => {
      FX.click();
      closeTutorial(!G.getState().initialized);
    });
    $('btnTutPrev').addEventListener('click', () => {
      if (tutIndex > 0) {
        FX.click();
        tutIndex--;
        renderTutorialStep(true);
      }
    });
    $('btnTutNext').addEventListener('click', () => {
      FX.unlock();
      FX.click();
      if (tutIndex < TUTORIAL_STEPS.length - 1) {
        tutIndex++;
        renderTutorialStep(true);
      } else {
        closeTutorial(!G.getState().initialized);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (!tutActive) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeTutorial(false);
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        $('btnTutNext').click();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (tutIndex > 0) $('btnTutPrev').click();
      }
    });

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
    $('btnTimerPause').addEventListener('click', () => {
      FX.unlock();
      if (G.togglePauseTimer()) {
        showToast(G.getState().timer.paused ? 'タイマーを一時停止しました' : 'タイマーを再開しました');
        updateHUD();
      }
    });
    $('btnBreak5').addEventListener('click', () => {
      FX.unlock();
      G.startBreakTimer(5);
      showToast('5分の休憩タイマーを開始しました', 'ok');
      updateHUD();
      if (activeTab === 'gacha') renderGachaTab($('tabBody'));
    });
    $('btnBreak15').addEventListener('click', () => {
      FX.unlock();
      G.startBreakTimer(15);
      showToast('15分の休憩タイマーを開始しました', 'ok');
      updateHUD();
      if (activeTab === 'gacha') renderGachaTab($('tabBody'));
    });
    $('btnTimerCancel').addEventListener('click', () => {
      const st = G.getState();
      if (st.timer.mode === 'break') {
        if (confirm('休憩タイマーを終了しますか？')) {
          G.cancelTimer(false);
          updateHUD();
        }
        return;
      }
      const partial = G.getCancelPartialReward();
      if (partial.minutes >= 1) {
        if (confirm(`集中タイマーを中断しますか？\n経過 ${partial.minutes}分 の端数報酬（召喚キー +${partial.keys} / SP +${partial.sp}）を受け取って終了します。`)) {
          G.cancelTimer(true);
          showToast(`中断しました（端数報酬：キー +${partial.keys} / SP +${partial.sp}）`, 'ok');
          updateHUD();
          if (activeTab === 'gacha') renderGachaTab($('tabBody'));
        }
      } else {
        if (confirm('集中タイマーを中断しますか？（1分未満のため報酬はありません）')) {
          G.cancelTimer(false);
          showToast('タイマーを中断しました');
          updateHUD();
          if (activeTab === 'gacha') renderGachaTab($('tabBody'));
        }
      }
    });

    // サブタスク追加
    $('subtaskForm').addEventListener('submit', (e) => {
      e.preventDefault();
      FX.unlock();
      const input = $('subtaskInput');
      const task = G.addSubtask(input.value);
      if (task) {
        input.value = '';
        FX.click();
        renderSubtasks();
      } else if ((G.getState().dungeon.subtasks || []).length >= 10) {
        showToast('サブタスクは最大10個までです', 'err');
      }
    });

    // キーボードショートカット（Space: 開始/一時停止, 1〜6: タブ切替）
    document.addEventListener('keydown', (e) => {
      if (tutActive) return;
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) return;
      const anyModalOpen = ['startModal', 'dungeonModal', 'gachaModal', 'trophyModal', 'settingsModal']
        .some(id => !$(id).classList.contains('hidden'));
      if (anyModalOpen) return;

      if (e.code === 'Space') {
        e.preventDefault();
        FX.unlock();
        if (G.getState().timer.running) {
          G.togglePauseTimer();
          showToast(G.getState().timer.paused ? 'タイマーを一時停止しました' : 'タイマーを再開しました');
        } else {
          const v = Math.max(1, Math.min(240, Number($('customMinInput').value) || selectedPresetMin));
          G.startTimer(v);
          showToast(`${v}分の集中タイマー開始！`, 'ok');
        }
        updateHUD();
        if (activeTab === 'gacha') renderGachaTab($('tabBody'));
      } else if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        const tabs = ['status', 'skill', 'equip', 'comp', 'gacha', 'trophy'];
        FX.unlock();
        FX.click();
        switchTab(tabs[Number(e.key) - 1]);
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
    $('btnDungeonCancel').addEventListener('click', () => {
      $('dungeonModal').classList.add('hidden');
      if (dungeonModalMode === 'init' && !G.getState().initialized) {
        openStartModal();
      }
    });

    // ガチャ結果・トロフィー詳細モーダル
    $('btnGachaClose').addEventListener('click', () => $('gachaModal').classList.add('hidden'));
    $('btnGachaOk').addEventListener('click', () => $('gachaModal').classList.add('hidden'));
    $('btnGachaMergeEquip').addEventListener('click', () => {
      FX.unlock();
      const res = G.mergeAndEquipAll();
      $('gachaModal').classList.add('hidden');
      showToast(res.totalMerges > 0
        ? `一括合成 ${res.totalMerges}回＆最強編成に更新しました！`
        : '最強編成に更新しました！', 'ok');
      updateHUD();
      renderTab();
    });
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
    $('setAutoBreakBtn').addEventListener('click', () => {
      const st = G.getState();
      st.settings.autoBreak = !st.settings.autoBreak;
      G.save();
      syncSettingsUI();
    });
    $('setAutoRetryBtn').addEventListener('click', () => {
      const st = G.getState();
      st.settings.autoRetryBoss = !st.settings.autoRetryBoss;
      G.save();
      syncSettingsUI();
    });
    $('setAutoStatusBtn').addEventListener('click', () => {
      const st = G.getState();
      st.settings.autoUpgradeStatus = !st.settings.autoUpgradeStatus;
      G.save();
      syncSettingsUI();
      if (activeTab === 'status') renderTab();
    });
    $('setAutoSkillBtn').addEventListener('click', () => {
      const st = G.getState();
      st.settings.autoUpgradeSkill = !st.settings.autoUpgradeSkill;
      G.save();
      syncSettingsUI();
      if (activeTab === 'skill') renderTab();
    });
    $('setAutoTreeBtn').addEventListener('click', () => {
      const st = G.getState();
      st.settings.autoUpgradeTree = !st.settings.autoUpgradeTree;
      G.save();
      syncSettingsUI();
      if (activeTab === 'skill') renderTab();
    });
    $('btnExportSave').addEventListener('click', () => {
      FX.unlock();
      FX.click();
      try {
        const filename = downloadSaveFile();
        backupDismissed = false;
        $('settingsSaveStatus').textContent = `保存済: ${filename}`;
        syncSettingsUI();
        updateHUD();
        showToast(`セーブファイル「${filename}」を出力しました`, 'ok');
      } catch (_) {
        showToast('セーブファイルの出力に失敗しました', 'err');
      }
    });
    $('btnImportSave').addEventListener('click', () => {
      FX.unlock();
      FX.click();
      $('settingsSaveFile').click();
    });
    $('settingsSaveFile').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      handleSaveFileUpload(file, {
        confirmOverwrite: true,
        statusEl: $('settingsSaveStatus'),
        onSuccess: () => {
          $('settingsModal').classList.add('hidden');
          if (!G.getState().initialized) {
            openStartModal();
            showToast('セーブファイルを読み込みました', 'ok');
          } else {
            showToast(`セーブファイル「${file.name}」から復元しました！`, 'ok');
          }
        }
      });
    });
    $('btnResetSave').addEventListener('click', () => {
      if (confirm('すべてのセーブデータとトロフィーを初期化します。よろしいですか？')) {
        G.resetSave();
        $('settingsSaveStatus').textContent = '';
        $('startSaveFileStatus').textContent = '未選択';
        $('settingsModal').classList.add('hidden');
        openStartModal();
        updateHUD();
        renderTab();
      }
    });

    // 初回描画
    renderSubtasks();
    updateHUD();
    renderTab();
    if (dirtyTab) renderTab();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
