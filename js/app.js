(function () {
  'use strict';

  /* ---------- 開場動畫：CSS 負責淡入淡出，這裡負責從 DOM 移除 ---------- */
  (function () {
    var splash = document.getElementById('splash');
    if (!splash) return;
    function remove() { if (splash.parentNode) splash.parentNode.removeChild(splash); }
    splash.addEventListener('animationend', function (e) { if (e.target === splash) remove(); });
    splash.addEventListener('click', remove);
    setTimeout(remove, 1800);
  })();

  var QUESTS = window.VIKING_QUESTS;
  var I18N = window.I18N;
  var LANGS = window.I18N_LANGS;
  var NODES = [[50, 245], [140, 225], [230, 245], [320, 225], [410, 245],
               [410, 80], [320, 60], [230, 80], [140, 60], [50, 80]];
  var ICONS = {
    spins: 'spins', coins: 'coins', petxp: 'petxp', setBlast: 'bolt', coinCraze: 'bolt',
    magicalChest: 'chest', smallSeasonal: 'chest', bigSeasonal: 'chest', seasonalChest: 'chest',
    diamondSeasonal: 'chest', regularChest: 'chest', blueChest: 'chest', jokerChest: 'chest',
    joker: 'card', goldCard: 'card', diamondCard: 'card', goldenHammers: 'hammer', pinata: 'star',
    tokens: 'token', tokenBox: 'chest', gems: 'gem', redHammers: 'hammer'
  };

  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 無痕模式等情況 */ } }
  };

  var shownQuest = null;  // 上次畫過關卡地圖的維京；換維京時重播進場動畫
  var state = { lang: pickLang(), quest: QUESTS[0].id, tier: null, bar: 1 };

  // 各站共用 coin999_lang（中文存 zh-Hant、葡文存 pt），這裡轉成本站的語言代碼；不支援就回傳 null
  function matchLang(code) {
    var c = String(code || '');
    if (/^zh/i.test(c)) return 'zh-TW';
    if (/^pt/i.test(c)) return 'pt';
    return LANGS.some(function (l) { return l[0] === c; }) ? c : null;
  }
  function urlLang() {
    var m = /[?&]lang=([^&]*)/.exec(location.search);
    return m ? matchLang(m[1]) : null;
  }

  function pickLang() {
    // 舊 key 只讀不寫，讓舊訪客保留原本的選擇
    var saved = urlLang() || matchLang(store.get('coin999_lang')) || matchLang(store.get('cslviking:lang'));
    if (saved) return saved;
    var nav = (navigator.languages || [navigator.language || 'en']);
    for (var i = 0; i < nav.length; i++) {
      var l = nav[i].toLowerCase();
      if (l.indexOf('zh') === 0) return 'zh-TW';
      var base = l.split('-')[0];
      if (I18N[base]) return base;
    }
    return 'zh-TW';
  }

  function t(key, vars) {
    var s = (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key;
    if (vars) s = s.replace(/\{(\w+)\}/g, function (_, k) { return vars[k] != null ? vars[k] : ''; });
    return s;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function icon(name) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + name + '"/></svg>'; }
  function $(id) { return document.getElementById(id); }

  function quest() { return QUESTS.filter(function (q) { return q.id === state.quest; })[0] || QUESTS[0]; }
  function tier() {
    var q = quest();
    return q.tiers.filter(function (x) { return x.id === state.tier; })[0] ||
      q.tiers.filter(function (x) { return x.default; })[0] ||
      q.tiers.filter(function (x) { return x.popular; })[0] || q.tiers[q.tiers.length - 1];
  }

  /* ---------- 數字 ---------- */
  function parseAmount(s) {
    var m = /^([\d.]+)\s*([KMBT]?)$/i.exec(s);
    if (!m) return 0;
    return parseFloat(m[1]) * ({ '': 1, K: 1e3, M: 1e6, B: 1e9, T: 1e12 })[m[2].toUpperCase()];
  }
  function fmtAmount(n) {
    if (n >= 1e12) return (Math.round(n / 1e10) / 100) + 'T';
    if (n >= 1e9) return Math.round(n / 1e9) + 'B';
    return String(n);
  }

  /* ---------- 文字 ---------- */
  function itemText(it) {
    var s = t('i_' + it.t, { v: it.v });
    if (it.p) s += ' ' + it.p;
    if (it.m) s += ' ' + t('minutes', { m: it.m });
    if (it.about) {
      var cjk = /^(zh|ja)/.test(state.lang);
      s += (cjk ? '（' : ' (') + t('aboutSpins', { v: it.about }) + (cjk ? '）' : ')');
    }
    return s;
  }
  // 目標句子，金額用 <strong> 突顯
  function goalHTML(b) {
    return esc(t(b.wheel ? 'goalWheel' : 'goalCoins', { v: '{v}' })).replace('{v}', '<strong>' + esc(b.goal) + '</strong>');
  }

  // 加注條件每一檔都相同，整組只寫一次
  function raiseHTML() { return '<p class="raise">' + esc(t('raiseNote')) + '</p>'; }

  function ruleHTML(r, noRaise) {
    if (r.kind === 'max') return '<p class="rule-line">' + esc(t(r.auto ? 'maxAuto' : 'maxBet')) + '</p>';
    if (r.kind === 'auto') {
      return '<p class="rule-line">' + esc(r.bet && r.bet > 1 ? t('autoBetN', { b: t('bet' + r.bet) }) : t('autoLowest')) + '</p>';
    }
    if (r.kind === 'range') {
      return '<p class="rule-line">' + esc(t('rangeBets', { a: t('bet' + r.from), b: t('bet' + r.to) })) + '</p>';
    }
    if (r.kind === 'free') return '<p class="rule-line">' + esc(t('freeSwitch')) + '</p>';
    if (r.kind === 'ladder') {
      var h = '<ol class="ladder' + (r.steps.length > 3 ? ' ladder-long' : '') + '">';
      r.steps.forEach(function (s, i) {
        var last = i === r.steps.length - 1;  // 最後一檔一律轉到出獎勵轉盤為止
        h += '<li class="rung' + (last ? ' rung-open' : '') + '">';
        h += '<span class="rung-bet"><span class="pips" aria-hidden="true">' +
          new Array(s[0] + 1).join('<i></i>') + '</span>' + esc(t('bet' + s[0])) + '</span>' +
          '<span class="rung-spins">' + esc(last ? t('untilBonus') : t('spinsN', { n: s[1] })) + '</span></li>';
      });
      return h + '</ol>' + (noRaise ? '' : raiseHTML());
    }
    if (r.kind === 'choice') {
      // 加注說明移到兩欄下方，整張卡只寫一次
      var shared = r.options.some(function (o) { return o.rule.kind === 'ladder'; });
      var c = '<div class="choices">';
      r.options.forEach(function (o) {
        c += '<div class="choice"><h4>' + esc(t(o.when)) + '</h4>' + ruleHTML(o.rule, shared) + '</div>';
      });
      return c + '</div>' + (shared ? raiseHTML() : '');
    }
    return '';
  }

  /* ---------- 渲染 ---------- */
  function renderStatic() {
    document.documentElement.lang = state.lang;
    document.title = t('siteTitle');
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    $('quest-tabs').setAttribute('aria-label', t('quests'));
    $('mk-close').setAttribute('aria-label', t('close'));
    $('year').textContent = new Date().getFullYear();
  }

  function renderLangSelect() {
    var sel = $('lang-select');
    sel.innerHTML = LANGS.map(function (l) {
      return '<option value="' + l[0] + '" lang="' + l[0] + '">' + l[1] + '</option>';
    }).join('');
    sel.value = state.lang;
    renderLangNow();
  }
  function renderLangNow() {
    var now = LANGS.filter(function (l) { return l[0] === state.lang; })[0];
    $('lang-full').textContent = now[1];
    $('lang-short').textContent = now[2];
  }

  function renderQuestTabs() {
    var h = QUESTS.map(function (q) {
      var on = q.id === state.quest;
      return '<button type="button" class="quest-tab" data-quest="' + q.id + '" aria-pressed="' + on + '" title="' +
        esc(q.name[state.lang] || q.title) + '">' + esc((q.short || q.name)[state.lang] || q.title) + '</button>';
    }).join('');
    $('quest-tabs').innerHTML = h;
  }

  function renderHero() {
    var q = quest();
    var light = { enchanted: '#C9BAEE', event: '#E6C478', tribal: '#B4D293' };
    document.body.setAttribute('data-theme', q.theme || 'default');
    document.body.classList.toggle('tone-light', !!light[q.theme]);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', light[q.theme] || '#17112B');
    $('quest-title').textContent = q.title;

    var cur = tier();
    $('tier-list').innerHTML = q.tiers.map(function (x) {
      var on = x.id === cur.id;
      return '<label class="tier tier-k-' + x.label + (on ? ' is-on' : '') + '">' +
        '<input type="radio" name="tier" value="' + x.id + '"' + (on ? ' checked' : '') + '>' +
        (x.popular ? '<span class="tier-pop">' + esc(t('mostPopular')) + '</span>' : '') +
        '<span class="tier-prize">' + icon('spins') + x.prize + '</span>' +
        (x.label ? '<span class="tier-name">' + esc(t(x.label)) + '</span>' : '') +
        (x.cards ? '<span class="tier-cards" title="' + esc(t('goldenCards', { n: x.cards })) + '">' + icon('card') +
          '<span class="tier-cards-full">' + esc(t('goldenCards', { n: x.cards })) + '</span>' +
          '<span class="tier-cards-n" aria-hidden="true">×' + x.cards + '</span></span>' : '') +
        '</label>';
    }).join('');
  }

  function renderPath() {
    var q = quest(), cur = tier();
    var wrap = $('path');
    var intro = shownQuest !== q.id;
    shownQuest = q.id;
    wrap.querySelectorAll('.node').forEach(function (n) { n.remove(); });
    if (intro) replayTrail(wrap);
    NODES.forEach(function (p, i) {
      var n = i + 1;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'node' + (n === state.bar ? ' is-on' : '') +
        (cur.bars && cur.bars[i].wheel ? ' is-wheel' : '') + (intro ? '' : ' no-anim');
      b.style.left = (p[0] / 500 * 100) + '%';
      b.style.top = (p[1] / 310 * 100) + '%';
      b.style.setProperty('--potion', q.colors[i]);
      b.style.setProperty('--i', i);
      b.dataset.bar = n;
      b.setAttribute('aria-label', t('bar', { n: n }));
      if (n === state.bar) b.setAttribute('aria-current', 'step');
      b.innerHTML = '<svg class="flask" aria-hidden="true"><use href="#' + (q.node || 'bottle') + '"/></svg>' +
        '<span class="node-num" aria-hidden="true">' + n + '</span>';
      wrap.appendChild(b);
    });
  }

  function renderDetail() {
    var q = quest(), cur = tier(), n = state.bar;
    var color = q.colors[n - 1];
    var zone = $('detail');
    var rule = q.sequence.bars[n];
    var bar = cur.bars && cur.bars[n - 1];

    var h = '<article class="page" style="--potion:' + color + '">' +
      '<header class="page-head">' +
      pgButton(-1, n === 1) +
      '<div class="page-title"><div class="numeral" aria-hidden="true"><span>' + n + '</span></div>' +
      '<h2>' + esc(t('bar', { n: n })) + '</h2></div>' +
      pgButton(1, n === 10);
    if (bar && bar.goal) {
      h += '<p class="goal">' + icon(bar.wheel ? 'wheel' : 'coins') +
        '<span><span class="sr-only">' + esc(t('goal')) + ': </span>' + goalHTML(bar) + '</span></p>';
    }
    h += '</header><div class="page-body">' +
      '<section class="col-strategy"><h3 class="sr-only">' + esc(t('strategy')) + '</h3>' + ruleHTML(rule) + '</section>' +
      '<section class="col-rewards"><h3 class="sr-only">' + esc(n === 10 ? t('grandPrize') : t('rewards')) + '</h3>';
    if (bar) {
      h += '<ul class="loot">' + bar.rewards.map(function (it) {
        return '<li>' + icon(ICONS[it.t] || 'star') + '<span>' + esc(itemText(it)) + '</span></li>';
      }).join('') + '</ul>';
    } else {
      h += '<p class="empty">' + esc(t('noData')) + '</p>';
    }
    zone.innerHTML = h + '</section></div></article>';
  }
  // 上一關／下一關：放在關卡標題兩側，切換時按鈕位置不變（手機只顯示箭頭）
  function pgButton(step, off) {
    var label = '<span>' + esc(t(step < 0 ? 'prev' : 'next')) + '</span>';
    return '<button type="button" class="pg pg-' + (step < 0 ? 'prev' : 'next') + '" data-step="' + step + '"' + (off ? ' disabled' : '') + '>' +
      (step < 0 ? icon('left') + label : label + icon('right')) + '</button>';
  }

  function renderTable() {
    var q = quest(), cur = tier();
    var wrap = $('table-wrap');
    if (!cur.bars) {
      wrap.innerHTML = '<p class="empty empty-dark">' + esc(t('noData')) + '</p>';
      $('total').textContent = '';
      return;
    }
    var sum = 0, allGoals = true;
    var rows = cur.bars.map(function (b, i) {
      if (b.goal) sum += parseAmount(b.goal); else allGoals = false;
      var n = i + 1;
      return '<tr class="' + (n === state.bar ? 'is-on' : '') + '" style="--potion:' + q.colors[i] + '">' +
        '<th scope="row"><button type="button" class="row-btn" data-bar="' + n + '"><i class="dot"></i>' + esc(t('bar', { n: n })) + '</button></th>' +
        '<td class="td-goal">' + (b.goal ? '<strong>' + esc(b.goal) + '</strong>' : '<span class="no-goal">' + esc(t('noGoal')) + '</span>') +
        (b.wheel ? '<span class="wheel-tag">' + icon('wheel') + '<span>' + esc(t('wheelTag')) + '</span></span>' : '') + '</td>' +
        '<td class="td-loot">' + b.rewards.map(function (it) { return '<span>' + esc(itemText(it)) + '</span>'; }).join(' ') + '</td></tr>';
    }).join('');
    wrap.innerHTML = '<table><thead><tr><th scope="col">' + esc(t('colBar')) + '</th><th scope="col">' + esc(t('colGoal')) +
      '</th><th scope="col">' + esc(t('colRewards')) + '</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      // 手機的目標欄只放轉盤圖示，圖例寫在表格底部
      (cur.bars.some(function (b) { return b.wheel; }) ? '<p class="wheel-key" aria-hidden="true">' + icon('wheel') + esc(t('wheelTag')) + '</p>' : '');
    $('total').innerHTML = allGoals ? esc(t('total')) + ' <strong>' + fmtAmount(sum) + '</strong>' : '';
  }

  // 重新觸發路徑描線動畫（切換維京時）
  function replayTrail(wrap) {
    wrap.querySelectorAll('.path-line path').forEach(function (el) {
      el.style.animation = 'none';
      void el.getBoundingClientRect();
      el.style.animation = '';
    });
  }

  function render() {
    renderStatic();
    renderLangNow();
    renderQuestTabs();
    renderHero();
    renderPath();
    renderDetail();
    renderTable();
  }

  /* ---------- 網址 #quest/tier/bar ---------- */
  function readHash() {
    var p = location.hash.replace(/^#/, '').split('/');
    var alias = { viking: 'event' };  // 舊連結 #viking 仍可用
    if (alias[p[0]]) p[0] = alias[p[0]];
    if (p[0] && QUESTS.some(function (q) { return q.id === p[0]; })) state.quest = p[0];
    if (p[1]) state.tier = p[1];
    var n = parseInt(p[2], 10);
    if (n >= 1 && n <= 10) state.bar = n;
    state.tier = tier().id;
  }
  function writeHash() {
    history.replaceState(null, '', '#' + state.quest + '/' + state.tier + '/' + state.bar);
  }

  // 手動選過語言後拿掉 ?lang=，重新整理才不會被蓋回去
  function dropUrlLang() {
    var q = location.search.replace(/^\?/, '').split('&').filter(function (p) { return p && !/^lang=/.test(p); }).join('&');
    history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
  }

  // scroll：不填 = 不捲動；'nearest' = 只捲到看得見整張卡；'start' = 捲到卡片頂端
  function goBar(n, scroll) {
    state.bar = Math.max(1, Math.min(10, n));
    writeHash();
    renderPath();
    renderDetail();
    renderTable();
    var page = $('detail').querySelector('.page');
    if (page && !reduceMotion()) { page.classList.add('flip'); }
    if (scroll) {
      if (scroll === 'start') $('detail').focus({ preventScroll: true });
      $('detail').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: scroll });
    }
  }
  function isWide() { return window.matchMedia('(min-width: 960px)').matches; }  // 與 style.css 的桌機斷點一致
  function reduceMotion() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }

  /* ---------- 事件 ---------- */
  document.addEventListener('click', function (e) {
    var node = e.target.closest('.node');
    if (node) {
      goBar(+node.dataset.bar, isWide() ? '' : 'nearest');  // 桌機不捲動，地圖留在原位
      document.querySelector('.node.is-on').focus({ preventScroll: true });
      return;
    }
    var row = e.target.closest('#table-wrap tbody tr');  // 整列都能點
    if (row) { goBar(+row.querySelector('.row-btn').dataset.bar, 'start'); return; }
    var pg = e.target.closest('.pg');
    if (pg) {
      var step = pg.dataset.step;
      goBar(state.bar + (+step));
      // 卡片重畫後把焦點還給同一顆按鈕（到底了就給另一顆）
      var again = document.querySelector('.pg[data-step="' + step + '"]:not(:disabled)') || document.querySelector('.pg:not(:disabled)');
      if (again) again.focus({ preventScroll: true });
      return;
    }
    var qt = e.target.closest('.quest-tab');
    if (qt) { state.quest = qt.dataset.quest; state.tier = null; state.tier = tier().id; state.bar = 1; writeHash(); render(); }
  });

  document.addEventListener('change', function (e) {
    if (e.target.id === 'lang-select') {
      state.lang = e.target.value;
      store.set('coin999_lang', state.lang === 'zh-TW' ? 'zh-Hant' : state.lang);
      dropUrlLang();
      render();
    } else if (e.target.name === 'tier') {
      state.tier = e.target.value;
      writeHash();
      render();
      var el = document.querySelector('input[name="tier"][value="' + state.tier + '"]');
      if (el) el.focus();
    }
  });

  window.addEventListener('hashchange', function () { readHash(); render(); });

  // 按上一頁回來時（bfcache），套用在其他站選的語言
  window.addEventListener('pageshow', function (e) {
    var lang = e.persisted && matchLang(store.get('coin999_lang'));
    if (!lang || lang === state.lang) return;
    state.lang = lang;
    $('lang-select').value = lang;
    render();
  });

  /* ---------- 大佬群 logo 視窗 ---------- */
  var TEAMS = [
    { src: 'team-cm.webp', alt: 'CM大佬群' },
    { src: 'team-sof.webp', alt: 'SOF大佬群' },
    { src: 'team-gangster.webp', alt: 'Gangster大佬群' },
    { src: 'team-cmb.webp', alt: 'CM.B大佬群' }
  ];
  var mk = $('mk');

  // i = -1 顯示 logo，0～3 顯示對應隊伍截圖
  function showTeam(i) {
    var img = $('mkImg');
    var team = TEAMS[i];
    img.src = team ? team.src : 'mark.webp';
    img.alt = team ? team.alt : '大佬群';
    mk.classList.toggle('is-team', !!team);
    mk.querySelectorAll('[role="tab"]').forEach(function (b) {
      b.setAttribute('aria-selected', +b.dataset.team === i ? 'true' : 'false');
    });
  }
  function openTeams() { if (!mk.open) mk.showModal(); }

  $('team-open').addEventListener('click', openTeams);
  $('seal').addEventListener('click', openTeams);
  $('mk-close').addEventListener('click', function () { mk.close(); });
  mk.addEventListener('click', function (e) {
    if (e.target === mk) { mk.close(); return; }  // 點背景關閉
    var b = e.target.closest('[data-team]');
    if (b) showTeam(+b.dataset.team);
  });
  mk.addEventListener('close', function () { showTeam(-1); });
  window.addEventListener('load', function () {
    TEAMS.forEach(function (tm) { new Image().src = tm.src; });
  });

  $('overview').open = isWide();  // 手機預設收合總表

  readHash();
  renderLangSelect();
  render();
  writeHash();
  document.body.classList.add('ready');
})();
