/* Stats Golf – Brigode : app web mobile hors ligne (données sur le téléphone) */
(function () {
  'use strict';

  var TEE_COLORS = [['Noir', '#1A1A1A'], ['Blanc', '#FFFFFF'], ['Jaune', '#F3DD00'], ['Bleu', '#2F6FB0'], ['Rouge', '#D62E2E'], ['Gris', '#A3A3A3'], ['Violet', '#7B4BA6'], ['Orange', '#F28C28']];
  var RANGES = { all: ['18 trous', 0, 17], front: ['9 aller', 0, 8], back: ['9 retour', 9, 17] };
  var CLUBS = [['D', 'Driver'], ['B', 'Bois'], ['H', 'Hybride'], ['F', 'Fer']];
  var NAMES = { '-3': 'Albatros', '-2': 'Eagle', '-1': 'Birdie', '0': 'Par', '1': 'Bogey', '2': 'Double', '3': 'Triple' };
  var KEY = 'statsgolf.v1';
  var AN = window.SG_analyse;

  /* ---------- stockage ---------- */
  function load() {
    try { var d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 1) return d; } catch (e) {}
    return { v: 1, player: '', players: [], rounds: [], current: null, customCourses: [], names: {}, lastSetup: null };
  }
  var db = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('Mémoire du téléphone pleine : exporte une sauvegarde.'); } }
  if (navigator.storage && navigator.storage.persist) { try { navigator.storage.persist(); } catch (e) {} }

  function courses() {
    var base = (window.COURSES || []).map(function (c) { return Object.assign({}, c, { label: db.names[c.id] || c.label }); });
    return base.concat(db.customCourses.map(function (c) { return Object.assign({}, c, { label: db.names[c.id] || c.label }); }));
  }
  function courseById(id) { return courses().filter(function (c) { return c.id === id; })[0]; }

  /* ---------- état écran ---------- */
  var ui = {
    screen: db.player ? 'home' : 'welcome',
    tab: 'new',
    setup: Object.assign({ course: 'brigode', range: 'all', tee: 'Jaune', kind: 'comp', mode: 'simple', newName: '' }, db.lastSetup || {}),
    viewId: null,
    histPlayer: null,
    yearSel: null
  };

  /* ---------- outils ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(d) { return d === 0 ? 'E' : (d > 0 ? '+' + d : String(d)); }
  function pct(a, b) { return b ? Math.round(100 * a / b) + ' %' : '–'; }
  function dateFr(iso) { return new Date(iso).toLocaleDateString('fr-FR'); }
  function blank(pars) { return pars.map(function (p) { return { par: p, club: p > 3 ? 'D' : null, tee: null, green: null, putts: null, dist: null, score: null, bunker: false, pen: false }; }); }
  function suggest(h, adv) {
    if (h.putts == null || h.green == null) return null;
    if (adv) return h.par - 2 + (h.green === 'hit' ? 0 : 1) + h.putts + (h.pen ? 1 : 0);
    return h.green === 'hit' ? h.par - 2 + h.putts : h.par - 1 + h.putts;
  }
  /* Position proposée avant l'approche, d'après le départ (par 4 seulement). */
  function suggestLie(h) { return h.par === 4 && h.tee ? (h.tee === 'fw' ? 'fw' : 'rough') : null; }
  function teeDot(name) { return (TEE_COLORS.filter(function (t) { return t[0] === name; })[0] || ['', '#FFFFFF'])[1]; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  var toastTimer;
  function toast(msg) {
    var t = document.querySelector('.toast'); if (t) t.remove();
    t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.remove(); }, 3200);
  }
  function chip(label, on, act, arg, cls, style) { return '<button type="button" class="chip ' + (cls || '') + (on === true ? ' on' : on === 'sug' ? ' sug' : '') + '"' + (style ? ' style="' + style + '"' : '') + ' aria-pressed="' + (on === true) + '" data-act="' + act + '" data-arg="' + esc(arg) + '">' + label + '</button>'; }

  function nTrous(n) { return n + (n > 1 ? ' trous' : ' trou'); }

  /* ---------- statistiques d'une partie ---------- */
  function stats(r) {
    var rg = RANGES[r.range];
    var size = rg[2] - rg[1] + 1, last = size;
    while (last && r.holes[rg[1] + last - 1].score == null) last--;
    var holes = r.holes.slice(rg[1], rg[1] + last); /* sans les trous non joués d'une partie arrêtée */
    var played = holes.filter(function (x) { return x.score != null; });
    var fwHoles = played.filter(function (x) { return x.par > 3 && x.tee; });
    var cnt = function (arr, k, v) { return arr.filter(function (x) { return x[k] === v; }).length; };
    var adv = r.mode === 'adv';
    var missed = played.filter(function (x) { return x.green && !AN.isGir(x, adv); });
    var sand = played.filter(function (x) { return x.bunker; });
    var s = {
      holes: holes, played: played.length,
      label: played.length === size ? rg[0] : nTrous(played.length),
      total: played.reduce(function (a, x) { return a + x.score; }, 0),
      par: played.reduce(function (a, x) { return a + x.par; }, 0),
      fw: cnt(fwHoles, 'tee', 'fw'), fwN: fwHoles.length, fwL: cnt(fwHoles, 'tee', 'l'), fwR: cnt(fwHoles, 'tee', 'r'),
      gir: played.filter(function (x) { return AN.isGir(x, adv); }).length, girN: played.filter(function (x) { return x.green; }).length,
      gShort: cnt(missed, 'green', 'short'), gLong: cnt(missed, 'green', 'long'), gL: cnt(missed, 'green', 'l'), gR: cnt(missed, 'green', 'r'),
      putts: played.reduce(function (a, x) { return a + (x.putts || 0); }, 0),
      puttsN: played.filter(function (x) { return x.putts != null; }).length,
      one: played.filter(function (x) { return x.putts === 1; }).length,
      three: played.filter(function (x) { return x.putts >= 3; }).length,
      scr: missed.filter(function (x) { return x.score <= x.par; }).length, scrN: missed.length,
      sand: sand.filter(function (x) { return x.score <= x.par; }).length, sandN: sand.length,
      pen: played.filter(function (x) { return x.pen; }).length,
      under: played.filter(function (x) { return x.score < x.par; }).length,
      pars: played.filter(function (x) { return x.score === x.par; }).length,
      bog: played.filter(function (x) { return x.score === x.par + 1; }).length,
      dbl: played.filter(function (x) { return x.score >= x.par + 2; }).length
    };
    s.diff = s.total - s.par;
    s.clubSplit = CLUBS.map(function (c) {
      var hs = fwHoles.filter(function (x) { return x.club === c[0]; });
      if (!hs.length) return null;
      return c[1] + ' ' + hs.filter(function (x) { return x.tee === 'fw'; }).length + '/' + hs.length;
    }).filter(Boolean).join(' · ') || '–';
    return s;
  }
  window.SG_stats = stats;

  /* ---------- rendu ---------- */
  var app = document.getElementById('app');
  function render() {
    var f = { welcome: vWelcome, home: vHome, hole: vHole, summary: vSummary }[ui.screen] || vHome;
    app.innerHTML = f();
    window.scrollTo(0, 0);
  }

  function header(title, sur) {
    return '<header class="entete"><img src="logo-brigode.jpg" alt="Golf de Brigode"><div style="flex:1;min-width:0"><div class="sur">' + esc(sur || 'GOLF DE BRIGODE · STATS') + '</div><h1>' + esc(title) + '</h1></div>' +
      (db.player ? '<button type="button" class="badge" data-act="tab" data-arg="settings">' + esc(db.player) + '</button>' : '') + '</header>';
  }

  function vWelcome() {
    return header('Bienvenue') +
      '<div class="col"><label class="lbl" for="pname">Ton prénom</label><input id="pname" type="text" autocomplete="given-name" placeholder="Ex. Gatien" maxlength="30"></div>' +
      '<p class="note">Il apparaît sur tes bilans envoyés au coach. Tes parties restent sur ce téléphone : pas de compte, pas de mot de passe.</p>' +
      '<button type="button" class="btn" data-act="welcome">C\'est parti</button>';
  }

  function vHome() {
    var title = ui.tab === 'new' ? 'Nouvelle partie' : ui.tab === 'hist' ? 'Mes parties' : 'Réglages';
    var tabs = '<nav class="onglets">' + [['new', 'Jouer'], ['hist', 'Historique'], ['settings', 'Réglages']].map(function (t) {
      return '<button type="button" class="' + (ui.tab === t[0] ? 'on' : '') + '" data-act="tab" data-arg="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</nav>';
    var body = ui.tab === 'new' ? vSetup() : ui.tab === 'hist' ? vHistory() : vSettings();
    return header(title) + tabs + body;
  }

  function vSetup() {
    var s = ui.setup, list = courses();
    var isNew = s.course === 'new';
    var c = isNew ? null : (courseById(s.course) || list[0]);
    if (!isNew && c.id !== s.course) s.course = c.id;
    var rg = RANGES[s.range];
    var teeList = c && c.tees ? TEE_COLORS.filter(function (t) { return c.tees[t[0]]; }) : TEE_COLORS.slice(1, 5);
    if (!teeList.some(function (t) { return t[0] === s.tee; })) s.tee = teeList.some(function (t) { return t[0] === 'Jaune'; }) ? 'Jaune' : teeList[0][0];
    var out = '';
    if (db.current) {
      var cr = db.current;
      out += '<div class="reprise"><div><b>Partie en cours</b><br>' + esc(cr.courseName) + ' · trou ' + (cr.i + 1) + '</div><button type="button" class="pill on" data-act="resume">Reprendre</button></div>';
    }
    out += '<div class="col"><label class="lbl" for="course">Parcours</label><select id="course" data-change="course">' +
      list.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === s.course ? ' selected' : '') + '>' + esc(x.label) + '</option>'; }).join('') +
      '<option value="new"' + (isNew ? ' selected' : '') + '>+ Nouveau parcours</option></select></div>';
    out += '<div class="col"><label class="lbl" for="cname">Nom du parcours <span style="text-transform:none;letter-spacing:0;font-weight:500">(modifiable)</span></label>' +
      '<input id="cname" type="text" data-change="cname" value="' + esc(isNew ? s.newName : c.label) + '" placeholder="' + (isNew ? 'Golf de …' : '') + '"></div>';
    out += '<div class="col"><div class="lbl">Trous</div><div class="grid g3">' + Object.keys(RANGES).map(function (k) { return chip(RANGES[k][0], s.range === k, 'range', k); }).join('') + '</div></div>';
    out += '<div class="col"><div class="lbl">Boules de départ</div><div class="grid gauto' + (teeList.length > 5 ? ' many' : '') + '">' + teeList.map(function (t) {
      var len = c && c.tees && c.tees[t[0]] ? c.tees[t[0]].slice(rg[1], rg[2] + 1).reduce(function (a, b) { return a + b; }, 0) + ' m' : '';
      return '<button type="button" class="chip tee' + (s.tee === t[0] ? ' on' : '') + '" aria-pressed="' + (s.tee === t[0]) + '" data-act="tee" data-arg="' + t[0] + '"><b><i class="dot" style="background:' + t[1] + '"></i>' + t[0] + '</b>' + (len ? '<span class="m">' + len + '</span>' : '') + '</button>';
    }).join('') + '</div></div>';
    out += '<div class="col"><div class="lbl">Type de partie</div><div class="grid g2">' + chip('Compétition', s.kind === 'comp', 'kind', 'comp') + chip('Amicale', s.kind === 'friendly', 'kind', 'friendly') + '</div></div>';
    out += '<div class="col"><div class="lbl">Formule de saisie</div><div class="grid g2">' + [['simple', 'Partie simple', 'La saisie express'], ['adv', 'Partie stats avancées', '1 ou 2 touches de plus par trou']].map(function (o) {
      return '<button type="button" class="chip tee' + (s.mode === o[0] ? ' on' : '') + '" aria-pressed="' + (s.mode === o[0]) + '" data-act="mode" data-arg="' + o[0] + '"><b>' + o[1] + '</b><span class="m">' + o[2] + '</span></button>';
    }).join('') + '</div></div>';
    out += '<button type="button" class="btn" data-act="begin">Commencer la partie</button>';
    if (isNew) out += '<p class="note">Le par de chaque trou se règle pendant la partie ; il est mémorisé pour la prochaine fois.</p>';
    return out;
  }

  function vHole() {
    var r = db.current, i = r.i, h = r.holes[i], rg = RANGES[r.range];
    var c = courseById(r.courseId);
    var learning = !!r.learning;
    var dist = c && c.tees && c.tees[r.tee] ? c.tees[r.tee][i] : null;
    var st = stats(r);
    var adv = r.mode === 'adv';
    var sug = suggest(h, adv);
    var info = dist ? 'Départ ' + r.tee.toLowerCase() + ' · hcp ' + c.hcp[i] : esc(r.courseName);
    var out = '<div class="row"><button type="button" class="retour" data-act="prev" aria-label="Trou précédent"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#17241C" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<div style="flex:1;min-width:0"><div class="row" style="gap:6px"><div class="trou">Trou ' + (i + 1) + '</div>' + (dist ? '<div class="dist"><i class="dot" style="width:11px;height:11px;background:' + teeDot(r.tee) + '"></i>' + dist + ' m</div>' : '') + '</div>' +
      '<div class="info">' + info + ' · score ' + (st.played ? fmt(st.diff) : '–') + '</div></div>' +
      '<div class="col" style="align-items:flex-end;gap:2px"><div class="lbl s" style="font-size:10px">Par</div>' +
      (learning ? '<div class="row" style="gap:4px">' + [3, 4, 5].map(function (p) { return '<button type="button" class="chip' + (h.par === p ? ' on' : '') + '" style="width:34px;height:36px;border-radius:9px" data-act="par" data-arg="' + p + '">' + p + '</button>'; }).join('') + '</div>'
        : '<div class="par">' + h.par + '</div>') + '</div></div>';
    if (adv) return out + holeAdv(h, sug) + holeNav(r);
    if (h.par > 3) {
      out += '<div class="col" style="gap:5px"><div class="row" style="gap:6px"><div class="lbl s" style="width:50px;flex:none">Départ</div><div class="grid g4" style="flex:1;gap:4px">' +
        CLUBS.map(function (o) { return chip(o[1], h.club === o[0], 'set', 'club:' + o[0], 'sm'); }).join('') + '</div></div>' +
        '<div class="grid g3">' + [['l', 'Gauche'], ['fw', 'Fairway'], ['r', 'Droite']].map(function (o) { return chip(o[1], h.tee === o[0], 'set', 'tee:' + o[0]); }).join('') + '</div></div>';
    }
    out += '<div class="col" style="gap:5px"><div class="lbl s">Green en régulation</div><div class="grid g5" style="gap:5px">' +
      [['hit', 'Touché'], ['short', 'Court'], ['long', 'Long'], ['l', 'Gauche'], ['r', 'Droite']].map(function (o) { return chip(o[1], h.green === o[0], 'set', 'green:' + o[0], '', 'font-size:14px'); }).join('') + '</div></div>';
    out += '<div class="col" style="gap:5px"><div class="lbl s">Putts</div><div class="grid g5" style="gap:5px">' +
      [[0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, '4+']].map(function (o) { return chip(o[1], h.putts === o[0], 'set', 'putts:' + o[0], 'big'); }).join('') + '</div></div>';
    if (h.putts == null || h.putts > 0) {
      out += '<div class="col" style="gap:5px"><div class="lbl s">Distance du 1er putt</div><div class="grid g6">' +
        [['<1', '<1 m'], ['1-2', '1–2'], ['2-4', '2–4'], ['4-8', '4–8'], ['8-15', '8–15'], ['15+', '15+']].map(function (o) { return chip(o[1], h.dist === o[0], 'set', 'dist:' + o[0], '', 'font-size:13px'); }).join('') + '</div></div>';
    }
    out += '<div class="col" style="gap:5px"><div class="row" style="justify-content:space-between"><div class="lbl s">Score</div><div class="row" style="gap:5px">' +
      [['bunker', 'Bunker green'], ['pen', 'Pénalité']].map(function (o) { return '<button type="button" class="pill' + (h[o[0]] ? ' on' : '') + '" aria-pressed="' + !!h[o[0]] + '" data-act="flag" data-arg="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="grid g6">' + [-2, -1, 0, 1, 2, 3].map(function (d) {
        var v = h.par + d, on = h.score === v ? true : (h.score == null && sug === v ? 'sug' : false);
        return '<button type="button" class="chip score' + (on === true ? ' on' : on === 'sug' ? ' sug' : '') + '" aria-pressed="' + (on === true) + '" data-act="score" data-arg="' + v + '"><b>' + v + '</b><span>' + NAMES[String(d)] + '</span></button>';
      }).join('') + '</div>' +
      '<div class="row" style="justify-content:center;gap:16px"><button type="button" class="lien" style="height:28px;font-size:13px" data-act="score" data-arg="' + (h.par + 4) + '">' + (h.score > h.par + 3 ? '<b>' + h.score + '</b> · ' : '') + 'Plus (' + (h.par + 4) + '+)</button></div></div>';
    return out + holeNav(r);
  }

  /* Bas de l'écran de saisie : arrêt possible à tout moment, mis en avant après 9 trous sur 18. */
  function holeNav(r) {
    var rg = RANGES[r.range], n = scored(r).length;
    var next = '<button type="button" class="btn" data-act="next">' + (r.i === rg[2] ? 'Terminer la partie' : 'Trou suivant') + '</button>';
    if (!n || r.i === rg[2]) return next;
    var full = n === rg[2] - rg[1] + 1;
    return '<div class="row suite' + (n === 9 && !full ? ' mi' : '') + '"><button type="button" class="btn sec" data-act="stop">' + (full ? 'Terminer' : 'Arrêter') + '<span>' + (full ? '' : 'après ') + nTrous(n) + '</span></button>' + next + '</div>';
  }

  /* Saisie avancée : une ligne par information, tout tient sur un écran d'iPhone. */
  function holeAdv(h, sug) {
    var line = function (label, cols, chips, off) { return '<div class="la' + (off ? ' off' : '') + '"><div class="lbl s">' + label + '</div><div class="grid" style="grid-template-columns:' + cols + '">' + chips + '</div></div>'; };
    var rep = function (n) { return 'repeat(' + n + ',minmax(0,1fr))'; };
    var opts = function (key, list, sugg) { return list.map(function (o) { return chip(o[1], h[key] === o[0] ? true : (h[key] == null && sugg === o[0] ? 'sug' : false), 'set', key + ':' + o[0]); }).join(''); };
    var out = '';
    if (h.par > 3) {
      out += '<div class="bloc">' + line('Club', rep(4), opts('club', CLUBS)) +
        line('Départ', rep(3), opts('tee', [['l', 'Gauche'], ['fw', 'Fairway'], ['r', 'Droite']])) + '</div>';
    }
    out += '<div class="bloc">';
    if (h.par > 3 || !h.len) out += line('Approche', rep(4), opts('appDist', [['<50', '<50 m'], ['50-100', '50–100'], ['100-150', '100–150'], ['150+', '150+']]));
    if (h.par > 3) out += line('Depuis', rep(4), opts('lie', [['fw', 'Fairway'], ['rough', 'Rough'], ['sand', 'Bunker'], ['trees', 'Arbres']], suggestLie(h)));
    out += line('Green', rep(5), opts('green', [['hit', 'Touché'], ['short', 'Court'], ['long', 'Long'], ['l', 'Gauche'], ['r', 'Droite']])) + '</div>';
    out += '<div class="bloc">' + line('Putts', rep(5), opts('putts', [[0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, '4+']])) +
      line('1er putt', rep(6), opts('dist', [['<1', '<1 m'], ['1-2', '1–2'], ['2-4', '2–4'], ['4-8', '4–8'], ['8-15', '8–15'], ['15+', '15+']]), h.putts === 0) + '</div>';
    out += '<div class="bloc">' + line('Si besoin', rep(2), [['bunker', 'Bunker green'], ['pen', 'Pénalité']].map(function (o) { return chip(o[1], !!h[o[0]], 'flag', o[0]); }).join('')) +
      line('Score', rep(6), [-2, -1, 0, 1, 2, 3].map(function (d) {
        var v = h.par + d, on = h.score === v || (d === 3 && h.score > v) ? true : (h.score == null && (sug === v || (d === 3 && sug > v)) ? 'sug' : false);
        var shown = d === 3 ? Math.max(v, h.score == null ? (sug || 0) : h.score) : v;
        return '<button type="button" class="chip score' + (on === true ? ' on' : on === 'sug' ? ' sug' : '') + '" aria-pressed="' + (on === true) + '" data-act="' + (d === 3 ? 'score-plus' : 'score') + '" data-arg="' + v + '"><b>' + shown + '</b><span>' + (d === 3 ? 'ou plus' : NAMES[String(d)]) + '</span></button>';
      }).join('')) + '</div>';
    return out;
  }

  /* ---------- analyse détaillée ---------- */
  function f1(x) { return (Math.round(x * 10) / 10).toLocaleString('fr-FR', { minimumFractionDigits: 1 }); }
  function sgn(x) { var v = Math.round(x * 10) / 10; return (v > 0 ? '+' : v < 0 ? '−' : '') + f1(Math.abs(v)); }
  function frac(a) { return a[1] ? a[0] + '/' + a[1] + ' · ' + pct(a[0], a[1]) : '–'; }
  var ADVICE = { tee: 'les départs', app: 'les approches', short: 'le petit jeu', putt: 'le putting' };

  function sgCard(rounds) {
    var g = AN.sg(rounds); if (!g) return '';
    var many = rounds.length > 1, max = Math.max(1, Math.max.apply(null, g.cats.map(function (c) { return Math.abs(c.value || 0); })));
    return '<div class="carte"><div class="row" style="justify-content:space-between"><h3>Coups gagnés / perdus</h3><span class="est">estimation</span></div>' +
      (g.worst ? '<div class="prio"><b>Priorité : ' + ADVICE[g.worst.key] + '</b><span>' + sgn(g.worst.value) + ' coup' + (g.worst.value <= -2 ? 's' : '') + (many ? ' par 18 trous' : ' sur cette partie') + '</span></div>' : '') +
      g.cats.map(function (c) {
        var w = c.value == null ? 0 : Math.round(50 * Math.abs(c.value) / max);
        return '<div class="sg"><span class="n">' + c.label + '</span><div class="piste"><i style="' + (c.value < 0 ? 'right:50%;background:var(--orange-fonce)' : 'left:50%;background:var(--marine)') + ';width:' + w + '%"></i></div><span class="v">' + (c.value == null ? '–' : sgn(c.value)) + '</span></div>';
      }).join('') +
      '<p class="note" style="margin:0">Par rapport à un joueur scratch (index 0)' + (many ? ', moyenne de ' + g.rounds + ' partie' + (g.rounds > 1 ? 's' : '') + ' avancée' + (g.rounds > 1 ? 's' : '') : '') + '. Trous assez renseignés : ' + g.full + '/' + g.played + '.</p></div>';
  }

  function detailCards(rounds) {
    var d = AN.detail(rounds), adv = rounds.some(function (r) { return r.mode === 'adv'; }), many = rounds.length > 1, out = '';
    var table = function (title, heads, rows) {
      return '<div class="carte"><h3>' + title + '</h3><div class="det" style="grid-template-columns:1fr repeat(' + (heads.length - 1) + ',auto)">' + heads.map(function (h, i) { return '<span class="h' + (i ? '' : ' g') + '">' + h + '</span>'; }).join('') +
        rows.map(function (r) { return r.map(function (c, i) { return '<span class="' + (i ? 'v' : '') + '">' + c + '</span>'; }).join(''); }).join('') + '</div></div>';
    };
    if (adv) {
      var A = [['<50', 'Moins de 50 m'], ['50-100', '50–100 m'], ['100-150', '100–150 m'], ['150+', '150 m et plus']].filter(function (k) { return d.app[k[0]][1]; });
      var L = [['fw', 'Fairway'], ['rough', 'Rough'], ['sand', 'Bunker'], ['trees', 'Arbres']].filter(function (k) { return d.lie[k[0]][1]; });
      if (A.length) out += table('Greens touchés à l\'approche', ['Distance', 'Touchés'], A.map(function (k) { return [k[1], frac(d.app[k[0]])]; }).concat(L.map(function (k) { return ['Depuis : ' + k[1].toLowerCase(), frac(d.lie[k[0]])]; })));
      var S = [['other', 'Chips et pitchs'], ['bunker', 'Bunker']].filter(function (k) { return d.short[k[0]][1]; });
      if (S.length) out += table('Petit jeu', ['Coup', 'À moins de 2 m', 'Up &amp; down'], S.map(function (k) { var s = d.short[k[0]]; return [k[1], s[2] + '/' + s[1], s[0] + '/' + s[1]]; }));
    }
    var P = [['<1', 'Moins de 1 m'], ['1-2', '1–2 m'], ['2-4', '2–4 m'], ['4-8', '4–8 m'], ['8-15', '8–15 m'], ['15+', '15 m et plus']].filter(function (k) { return d.putt[k[0]].n; });
    if (P.length) out += table('Putting selon le 1er putt', ['Distance', 'Rentrés', '3 putts'], P.map(function (k) { var p = d.putt[k[0]]; return [k[1], frac([p.one, p.n]), String(p.three)]; }));
    var rows = [3, 4, 5].filter(function (p) { return d.par[p][1]; }).map(function (p) { return ['Score moyen sur les par ' + p, (d.par[p][0] / d.par[p][1]).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })]; });
    if (d.girFw[1]) rows.push(['Greens en régulation depuis le fairway', frac(d.girFw)]);
    if (d.girMiss[1]) rows.push(['Greens après un départ manqué', frac(d.girMiss)]);
    if (d.nine.front[1] && d.nine.back[1]) rows.push(['Aller / retour (écart au par sur 9 trous)', sgn(9 * d.nine.front[0] / d.nine.front[1]) + ' / ' + sgn(9 * d.nine.back[0] / d.nine.back[1])]);
    if (d.bogey[1]) rows.push(['Trou suivant un bogey ou pire', sgn(d.bogey[0] / d.bogey[1]) + ' en moyenne']);
    if (rows.length) out += table(many ? 'Scores' : 'Scores de la partie', ['', ''], rows);
    return out;
  }

  function detailBlock(rounds) {
    return '<button type="button" class="btn sec" aria-expanded="' + !!ui.showDetail + '" data-act="toggle-detail">' + (ui.showDetail ? 'Masquer l\'analyse détaillée' : 'Voir l\'analyse détaillée') + '</button>' +
      (ui.showDetail ? detailCards(rounds) : '');
  }

  function bilanHtml(r, fromHistory) {
    var s = stats(r), rg = RANGES[r.range];
    var meta = esc(r.courseName) + ' · ' + esc(r.tee) + (s.label === RANGES.all[0] ? '' : ' · ' + s.label) + ' · ' + (r.kind === 'comp' ? 'Compétition' : 'Amicale');
    var out = '<div class="col" style="gap:0"><div class="row" style="justify-content:space-between"><div style="font-size:13px;font-weight:600;color:var(--label)">' + meta + '</div>' +
      '<div style="font-size:12px;font-weight:600;color:var(--label);background:#fff;border:1px solid var(--carte);border-radius:999px;padding:4px 10px;white-space:nowrap">' + esc(r.player) + '</div></div>' +
      '<div class="row" style="justify-content:space-between;align-items:baseline"><div class="total">' + s.total + ' (' + fmt(s.diff) + ')</div><div style="font-size:12px;color:var(--label)">' + dateFr(r.date) + '</div></div></div>';
    var tiles = [['Fairways', s.fw + '/' + s.fwN, pct(s.fw, s.fwN)], ['GIR', s.gir + '/' + s.played, pct(s.gir, s.played)], ['Putts', s.putts, '3 putts : ' + s.three], ['Scrambling', s.scr + '/' + s.scrN, pct(s.scr, s.scrN)], ['Sand save', s.sand + '/' + s.sandN, pct(s.sand, s.sandN)]];
    out += '<div class="grid g5" style="gap:5px">' + tiles.map(function (t) { return '<div class="tuile"><div class="t">' + t[0] + '</div><div class="v">' + t[1] + '</div><div class="s">' + t[2] + '</div></div>'; }).join('') + '</div>';
    out += sgCard([r]);
    out += '<div class="carte"><h3>Score trou par trou</h3><div class="legende"><span><i style="background:var(--marine)"></i>Sous le par</span><span><i style="background:var(--orange-fonce)"></i>Au-dessus du par</span></div>' +
      '<div class="barres" role="img" aria-label="Score par trou : ' + s.under + ' sous le par, ' + s.pars + ' pars, ' + (s.bog + s.dbl) + ' au-dessus" style="grid-template-columns:repeat(' + s.holes.length + ',minmax(0,1fr))">' +
      s.holes.map(function (x, k) {
        var d = x.score == null ? 0 : x.score - x.par;
        return '<div class="h" title="Trou ' + (rg[1] + k + 1) + ' (par ' + x.par + ') : ' + (x.score == null ? 'non joué' : x.score) + '"><div class="up"><div style="height:' + (d > 0 ? Math.min(24, d * 8) : 0) + 'px"></div></div><div class="axe"></div><div class="dn"><div style="height:' + (d < 0 ? Math.min(24, -d * 8) : 0) + 'px"></div></div><div class="n">' + (rg[1] + k + 1) + '</div></div>';
      }).join('') + '</div></div>';
    var tmax = Math.max(1, s.fwL, s.fw, s.fwR);
    out += '<div class="grid g2" style="gap:10px"><div class="carte" style="padding:9px 10px;gap:4px"><h3>Approches</h3><div class="cible">' +
      '<div></div><div><strong>' + s.gLong + '</strong><br>long</div><div></div>' +
      '<div style="align-self:center"><strong>' + s.gL + '</strong><br>gauche</div><div class="g"><strong>' + s.gir + '</strong><span style="font-size:9px">green</span></div><div style="align-self:center"><strong>' + s.gR + '</strong><br>droite</div>' +
      '<div></div><div><strong>' + s.gShort + '</strong><br>court</div><div></div></div></div>' +
      '<div class="carte" style="padding:9px 10px;gap:4px"><h3>Départs</h3><div class="grid g3" style="gap:4px;align-items:end;height:62px">' +
      [[s.fwL, 'var(--orange-fonce)'], [s.fw, 'var(--vert)'], [s.fwR, 'var(--orange-fonce)']].map(function (b) {
        return '<div style="display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:3px;height:100%"><div style="font-size:13px;font-weight:700">' + b[0] + '</div><div style="width:70%;height:' + Math.max(3, Math.round(40 * b[0] / tmax)) + 'px;background:' + b[1] + ';border-radius:4px 4px 0 0"></div></div>';
      }).join('') + '</div><div class="grid g3" style="gap:4px;text-align:center;font-size:10px;color:var(--label);margin-top:-4px"><span>gauche</span><span>fairway</span><span>droite</span></div></div></div>';
    var maxD = Math.max(1, s.under, s.pars, s.bog, s.dbl);
    out += '<div class="carte" style="gap:5px"><h3>Répartition des scores</h3>' +
      [['Birdie', s.under, '#214177'], ['Par', s.pars, '#6B7A99'], ['Bogey', s.bog, '#E08A2E'], ['Double+', s.dbl, '#C25E00']].map(function (x) {
        return '<div class="rep"><span style="color:var(--label);font-weight:600">' + x[0] + '</span><div class="fond"><div style="width:' + Math.round(100 * x[1] / maxD) + '%;background:' + x[2] + '"></div></div><span style="font-weight:700;text-align:right">' + x[1] + '</span></div>';
      }).join('') + '<div style="font-size:12px;color:var(--label);margin-top:2px"><b>Club au départ :</b> ' + s.clubSplit + (s.pen ? ' · <b>Pénalités :</b> ' + s.pen : '') + '</div></div>';
    out += detailBlock([r]);
    out += '<button type="button" class="partage" data-act="share">Envoyer l\'image du bilan au coach<span>WhatsApp · Mail · SMS…</span></button>';
    out += fromHistory
      ? '<div class="row" style="justify-content:space-between"><button type="button" class="lien" data-act="back-hist">← Historique</button><button type="button" class="lien rouge" data-act="del-round">Supprimer</button></div>'
      : '<div class="row" style="justify-content:space-between"><button type="button" class="lien" data-act="edit-last">' + (r.stop ? 'Reprendre ou corriger' : 'Corriger un trou') + '</button><button type="button" class="lien" data-act="home">Terminé</button></div>';
    return out;
  }

  function vSummary() {
    var r = ui.viewId ? db.rounds.filter(function (x) { return x.id === ui.viewId; })[0] : null;
    if (!r) { ui.screen = 'home'; return vHome(); }
    return bilanHtml(r, ui.fromHistory);
  }

  function aggregate(rounds) {
    var a = { n: rounds.length, diff: 0, fw: 0, fwN: 0, gir: 0, played: 0, putts: 0, puttsN: 0, scr: 0, scrN: 0, sand: 0, sandN: 0, three: 0, best: null };
    rounds.forEach(function (r) {
      var s = stats(r); if (!s.played) return;
      a.diff += s.diff; a.fw += s.fw; a.fwN += s.fwN; a.gir += s.gir; a.played += s.played;
      a.putts += s.putts; a.puttsN += s.puttsN; a.scr += s.scr; a.scrN += s.scrN; a.sand += s.sand; a.sandN += s.sandN; a.three += s.three;
      if (s.played >= 18 && (a.best == null || s.total < a.best.total)) a.best = { total: s.total, diff: s.diff };
    });
    return a;
  }
  function aggRows(a) {
    return [
      ['Parties', String(a.n)],
      ['Score moyen (sur 18 trous)', a.played ? (a.diff >= 0 ? '+' : '') + f1(a.diff / a.played * 18) : '–'],
      ['Fairways', pct(a.fw, a.fwN)],
      ['Greens en régulation', pct(a.gir, a.played)],
      ['Putts par 18 trous', a.puttsN ? f1(a.putts / a.puttsN * 18) : '–'],
      ['3 putts par 18 trous', a.played ? f1(a.three / a.played * 18) : '–'],
      ['Scrambling', pct(a.scr, a.scrN)],
      ['Sand save', pct(a.sand, a.sandN)]
    ];
  }

  function vHistory() {
    var players = Array.from(new Set(db.rounds.map(function (r) { return r.player; })));
    var who = ui.histPlayer && players.indexOf(ui.histPlayer) >= 0 ? ui.histPlayer : (players.indexOf(db.player) >= 0 ? db.player : players[0]);
    var mine = db.rounds.filter(function (r) { return r.player === who; }).sort(function (a, b) { return b.date < a.date ? -1 : 1; });
    if (!mine.length) return '<div class="vide">Aucune partie enregistrée pour l\'instant.<br>Elles apparaîtront ici à la fin de chaque partie.</div>';
    var out = '';
    if (players.length > 1) out += '<div class="row" style="flex-wrap:wrap;gap:6px">' + players.map(function (p) { return '<button type="button" class="pill' + (p === who ? ' on' : '') + '" data-act="hist-player" data-arg="' + esc(p) + '">' + esc(p) + '</button>'; }).join('') + '</div>';
    var years = Array.from(new Set(mine.map(function (r) { return new Date(r.date).getFullYear(); })));
    var year = ui.yearSel && years.indexOf(ui.yearSel) >= 0 ? ui.yearSel : years[0];
    var kinds = Array.from(new Set(mine.map(function (r) { return r.kind; }))), kind = kinds.length > 1 ? ui.kindSel : null;
    var pool = kind ? mine.filter(function (r) { return r.kind === kind; }) : mine;
    var ofYear = pool.filter(function (r) { return new Date(r.date).getFullYear() === year; });
    var ay = aggRows(aggregate(ofYear)), aa = aggRows(aggregate(pool));
    if (kinds.length > 1) out += '<div class="grid g3">' + [['', 'Toutes'], ['comp', 'Compétition'], ['friendly', 'Amicale']].map(function (k) { return chip(k[1], (kind || '') === k[0], 'hist-kind', k[0], 'sm'); }).join('') + '</div>';
    out += '<div class="carte"><div class="row" style="justify-content:space-between"><h3>Moyennes</h3>' +
      (years.length > 1 ? '<select data-change="year" style="width:auto;height:32px;font-size:14px;padding:0 30px 0 10px">' + years.map(function (y) { return '<option' + (y === year ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select>' : '') +
      '</div><div class="moy"><span></span><span class="h">' + year + '</span><span class="h">Toutes</span>' +
      ay.map(function (row, k) { return '<span>' + row[0] + '</span><span class="v">' + row[1] + '</span><span class="v">' + aa[k][1] + '</span>'; }).join('') + '</div></div>';
    out += sgCard(pool);
    out += detailBlock(pool);
    out += '<div class="col" style="gap:8px">' + pool.map(function (r) {
      var s = stats(r);
      return '<button type="button" class="partie" data-act="open-round" data-arg="' + r.id + '"><div style="flex:1;min-width:0"><div class="nm">' + esc(r.courseName) + '</div><div class="dt">' + dateFr(r.date) + ' · ' + (r.kind === 'comp' ? 'Compétition' : 'Amicale') + ' · ' + s.label + (r.mode === 'adv' ? ' · Avancée' : '') + '</div></div><div class="sc">' + s.total + ' <span style="font-size:13px">(' + fmt(s.diff) + ')</span></div></button>';
    }).join('') + '</div>';
    out += '<button type="button" class="btn sec" data-act="export-xlsx">Exporter mes stats vers Excel</button>';
    return out;
  }

  function vSettings() {
    return '<div class="col"><label class="lbl" for="pname">Joueur</label><input id="pname" type="text" value="' + esc(db.player) + '" data-change="player" maxlength="30"></div>' +
      '<p class="note">Si plusieurs membres utilisent ce téléphone, change le prénom avant la partie : chaque historique reste séparé.</p>' +
      '<div class="carte"><h3>Excel</h3><p class="note" style="margin:0">Un fichier avec deux feuilles : une ligne par partie, et le détail de chaque trou.</p><button type="button" class="btn sec" data-act="export-xlsx">Exporter toutes les parties (.xlsx)</button></div>' +
      '<div class="carte"><h3>Sauvegarde</h3><p class="note" style="margin:0">Tes parties sont uniquement sur ce téléphone. Garde une sauvegarde (par mail ou dans Fichiers) pour changer de téléphone.</p>' +
      '<button type="button" class="btn sec" data-act="backup">Exporter une sauvegarde</button><button type="button" class="btn sec" data-act="restore">Importer une sauvegarde</button><input id="restore-file" type="file" accept=".json,application/json" hidden></div>' +
      '<p class="note">' + db.rounds.length + ' partie(s) enregistrée(s) · ' + courses().length + ' parcours</p>';
  }

  /* ---------- actions ---------- */
  function setHole(patch) { var r = db.current; r.holes[r.i] = Object.assign({}, r.holes[r.i], patch); save(); render(); }

  var actions = {
    welcome: function () {
      var v = (document.getElementById('pname').value || '').trim();
      if (!v) { toast('Indique ton prénom'); return; }
      db.player = v; save(); ui.screen = 'home'; render();
    },
    tab: function (a) { ui.screen = 'home'; ui.tab = a; render(); },
    home: function () { ui.screen = 'home'; ui.tab = 'new'; ui.viewId = null; render(); },
    range: function (a) { ui.setup.range = a; render(); },
    tee: function (a) { ui.setup.tee = a; render(); },
    mode: function (a) { ui.setup.mode = a; render(); },
    kind: function (a) { ui.setup.kind = a; render(); },
    resume: function () { ui.screen = 'hole'; render(); },
    begin: function () {
      var s = ui.setup, c, name = s.newName.trim();
      if (s.course === 'new' && !name) { toast('Donne un nom au parcours'); document.getElementById('cname').focus(); return; }
      if (db.current) {
        var n = scored(db.current).length;
        if (n) {
          if (!confirm('Une partie est en cours (' + nTrous(n) + '). L\'enregistrer dans l\'historique et commencer la nouvelle ?')) return;
          if (!closeRound()) return;
        } else if (!confirm('Une partie est en cours, sans score enregistré. La remplacer par la nouvelle ?')) return;
      }
      if (s.course === 'new') {
        c = { id: 'perso-' + uid(), label: name, pars: Array(18).fill(4), hcp: null, tees: null, locked: false };
        db.customCourses.push(c); s.course = c.id; s.newName = '';
      } else c = courseById(s.course);
      var locked = c.locked !== false;
      db.current = { id: uid(), date: new Date().toISOString(), player: db.player, courseId: c.id, courseName: c.label, tee: s.tee, range: s.range, kind: s.kind, mode: s.mode, holes: blank(c.pars), i: RANGES[s.range][1] };
      if (s.mode === 'adv' && c.tees && c.tees[s.tee]) db.current.holes.forEach(function (h, k) { h.len = c.tees[s.tee][k]; });
      if (!locked) db.current.learning = true;
      db.lastSetup = { course: c.id, range: s.range, tee: s.tee, kind: s.kind, mode: s.mode };
      save(); ui.screen = 'hole'; render();
    },
    set: function (a) {
      var k = a.split(':')[0], v = a.slice(k.length + 1);
      if (k === 'putts') v = Number(v);
      var p = {}; p[k] = db.current.holes[db.current.i][k] === v ? null : v;
      if (k === 'putts' && v === 0) p.dist = null;
      setHole(p);
    },
    par: function (a) { var p = Number(a), h = db.current.holes[db.current.i]; setHole({ par: p, score: null, club: p > 3 ? (h.club || 'D') : null, tee: p > 3 ? h.tee : null, lie: p > 3 ? h.lie : null }); },
    flag: function (a) { var p = {}; p[a] = !db.current.holes[db.current.i][a]; setHole(p); },
    'score-plus': function (a) {
      var h = db.current.holes[db.current.i], sg = suggest(h, true) || 0;
      setHole({ score: h.score != null && h.score >= Number(a) ? h.score + 1 : Math.max(Number(a), sg) });
    },
    score: function (a) { setHole({ score: Number(a) }); },
    prev: function () {
      var r = db.current;
      if (r.i === RANGES[r.range][1]) { ui.screen = 'home'; ui.tab = 'new'; render(); return; }
      r.i--; save(); render();
    },
    next: function () {
      var r = db.current, h = r.holes[r.i];
      if (h.score == null) {
        var sg = suggest(h, r.mode === 'adv');
        if (sg == null) { toast('Indique le score (ou green + putts)'); return; }
        h.score = sg;
      }
      if (r.mode === 'adv' && h.lie == null && suggestLie(h)) h.lie = suggestLie(h);
      if (r.i < RANGES[r.range][2]) { r.i++; save(); render(); return; }
      finish();
    },
    stop: function () {
      var r = db.current, rg = RANGES[r.range], n = scored(r).length, h = r.holes[r.i];
      if (n < rg[2] - rg[1] + 1) {
        var started = h.score == null && suggest(h, r.mode === 'adv') == null && (h.tee || h.green || h.putts != null || h.dist || h.appDist || h.lie || h.bunker || h.pen);
        if (!confirm('Arrêter la partie après ' + nTrous(n) + ' ? Tes stats sont enregistrées.' + (started ? ' Le trou ' + (r.i + 1) + ', incomplet, ne comptera pas.' : ''))) return;
      }
      finish();
    },
    'edit-last': function () {
      var r = db.rounds.filter(function (x) { return x.id === ui.viewId; })[0]; if (!r) return;
      db.rounds = db.rounds.filter(function (x) { return x !== r; });
      r.i = RANGES[r.range][1];
      if (r.stop) { r.range = r.stop.range; r.i = r.stop.i; delete r.stop; }
      var c = courseById(r.courseId); if (c && c.locked === false) r.learning = true;
      db.current = r; save(); ui.screen = 'hole'; render();
    },
    share: function () { shareImage(); },
    'open-round': function (a) { ui.viewId = a; ui.fromHistory = true; ui.screen = 'summary'; render(); },
    'back-hist': function () { ui.screen = 'home'; ui.tab = 'hist'; render(); },
    'del-round': function () {
      if (!confirm('Supprimer définitivement cette partie ?')) return;
      db.rounds = db.rounds.filter(function (x) { return x.id !== ui.viewId; }); save(); actions['back-hist']();
    },
    'hist-player': function (a) { ui.histPlayer = a; render(); },
    'hist-kind': function (a) { ui.kindSel = a || null; render(); },
    'toggle-detail': function () { var y = window.scrollY; ui.showDetail = !ui.showDetail; render(); window.scrollTo(0, y); },
    'export-xlsx': function () { exportXlsx(); },
    backup: function () { backup(); },
    restore: function () { var f = document.getElementById('restore-file'); f.onchange = function () { restore(f.files[0]); }; f.click(); }
  };

  /* Numéros (à partir de 0) des trous qui ont un score, y compris celui proposé sur le trou affiché. */
  function scored(r) {
    var rg = RANGES[r.range], out = [];
    for (var k = rg[1]; k <= rg[2]; k++) if (r.holes[k].score != null || (k === r.i && suggest(r.holes[k], r.mode === 'adv') != null)) out.push(k);
    return out;
  }

  /* Range la partie en cours dans l'historique, complète ou non. Une partie de 18 arrêtée après
     le 9 devient une partie « 9 aller » ; r.stop garde de quoi la reprendre. */
  function closeRound() {
    var r = db.current, rg = RANGES[r.range], list = scored(r), n = list.length;
    for (var k = 0; k < n; k++) if (list[k] !== rg[1] + k) {
      r.i = rg[1] + k; save(); ui.screen = 'hole'; render(); toast('Il manque le score du trou ' + (r.i + 1)); return null;
    }
    var h = r.holes[r.i];
    if (h.score == null) h.score = suggest(h, r.mode === 'adv');
    if (h.score != null && r.mode === 'adv' && h.lie == null && suggestLie(h)) h.lie = suggestLie(h);
    if (n < rg[2] - rg[1] + 1) {
      r.stop = { range: r.range, i: r.i };
      if (r.range === 'all' && n === 9) r.range = 'front';
    }
    if (r.learning) {
      /* Le par n'est figé que lorsque les 18 trous ont été joués au moins une fois. */
      db.customCourses = db.customCourses.map(function (x) {
        if (x.id !== r.courseId) return x;
        var seen = r.holes.map(function (o, j) { return o.score != null || !!(x.seen && x.seen[j]); });
        return Object.assign({}, x, { pars: r.holes.map(function (o) { return o.par; }), seen: seen, locked: seen.every(Boolean) });
      });
    }
    delete r.i; delete r.learning;
    db.rounds.push(r); db.current = null; save();
    return r;
  }

  function finish() {
    var r = closeRound(); if (!r) return;
    ui.viewId = r.id; ui.fromHistory = false; ui.screen = 'summary'; render();
  }

  var changes = {
    course: function (v) { ui.setup.course = v; render(); },
    cname: function (v) {
      var s = ui.setup;
      if (s.course === 'new') { s.newName = v; return; }
      var orig = (window.COURSES || []).concat(db.customCourses).filter(function (c) { return c.id === s.course; })[0];
      if (!v.trim() || (orig && v.trim() === orig.label)) delete db.names[s.course]; else db.names[s.course] = v.trim();
      save(); render();
    },
    player: function (v) { v = v.trim(); if (!v) { render(); return; } db.player = v; save(); render(); },
    year: function (v) { ui.yearSel = Number(v); render(); }
  };

  app.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var f = actions[b.getAttribute('data-act')]; if (f) f(b.getAttribute('data-arg'));
  });
  app.addEventListener('change', function (e) {
    var k = e.target.getAttribute('data-change'); if (k && changes[k]) changes[k](e.target.value);
  });
  app.addEventListener('input', function (e) { if (e.target.getAttribute('data-change') === 'cname' && ui.setup.course === 'new') ui.setup.newName = e.target.value; });

  /* ---------- partage de l'image ---------- */
  function currentViewed() { return db.rounds.filter(function (x) { return x.id === ui.viewId; })[0]; }
  function shareImage() {
    var r = currentViewed(); if (!r) return;
    toast('Préparation de l\'image…');
    window.SG_bilanImage(r, stats(r), AN.sg([r])).then(function (blob) {
      var name = 'bilan-golf-' + r.date.slice(0, 10) + '.png';
      var file = new File([blob], name, { type: 'image/png' });
      var s = stats(r);
      var text = 'Bilan golf de ' + r.player + ' – ' + r.courseName + ' – ' + dateFr(r.date) + ' : ' + s.total + ' (' + fmt(s.diff) + ')';
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], title: 'Bilan golf', text: text }).catch(function (err) { if (err && err.name !== 'AbortError') downloadBlob(blob, name); });
      }
      downloadBlob(blob, name);
      toast('Image enregistrée : envoie-la au coach depuis tes photos ou fichiers.');
    }).catch(function () { toast('Impossible de créer l\'image sur ce téléphone.'); });
  }
  function downloadBlob(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  function shareOrDownload(blob, name, type) {
    var file = new File([blob], name, { type: type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name }).catch(function (err) { if (err && err.name !== 'AbortError') downloadBlob(blob, name); });
    } else downloadBlob(blob, name);
  }

  /* ---------- export Excel ---------- */
  var GREEN = { hit: 'Touché', short: 'Court', long: 'Long', l: 'Gauche', r: 'Droite' };
  var TEE = { fw: 'Fairway', l: 'Gauche', r: 'Droite' };
  var CLUBN = { D: 'Driver', B: 'Bois', H: 'Hybride', F: 'Fer' };
  function exportXlsx() {
    var rounds = db.rounds.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    if (!rounds.length) { toast('Aucune partie à exporter'); return; }
    var p1 = [['Date', 'Joueur', 'Parcours', 'Type', 'Départs', 'Trous', 'Score', 'Par', 'Écart au par', 'Fairways', 'Fairways joués', 'Fairways %', 'Ratés gauche', 'Ratés droite', 'GIR', 'GIR %', 'Putts', '1 putt', '3 putts', 'Scrambling', 'Scrambling occasions', 'Sand save', 'Sand save occasions', 'Pénalités', 'Birdies ou mieux', 'Pars', 'Bogeys', 'Doubles ou pire', 'Formule', 'Coups gagnés départs (est.)', 'Coups gagnés approches (est.)', 'Coups gagnés petit jeu (est.)', 'Coups gagnés putting (est.)']];
    var p2 = [['Date', 'Joueur', 'Parcours', 'Trou', 'Par', 'Score', 'Écart', 'Club départ', 'Départ', 'Green', 'Putts', 'Distance 1er putt', 'Bunker green', 'Pénalité', 'Longueur (m)', 'Distance approche', 'Position avant approche', 'Coups petit jeu (déduits)']];
    var LIE = { fw: 'Fairway', rough: 'Rough', sand: 'Bunker', trees: 'Arbres' };
    rounds.forEach(function (r) {
      var s = stats(r), d = new Date(r.date);
      p1.push([d, r.player, r.courseName, r.kind === 'comp' ? 'Compétition' : 'Amicale', r.tee, s.label, s.total, s.par, s.diff, s.fw, s.fwN, s.fwN ? s.fw / s.fwN : '', s.fwL, s.fwR, s.gir, s.played ? s.gir / s.played : '', s.putts, s.one, s.three, s.scr, s.scrN, s.sand, s.sandN, s.pen, s.under, s.pars, s.bog, s.dbl, r.mode === 'adv' ? 'Avancée' : 'Simple'].concat(r.mode === 'adv' ? AN.sg([r]).cats.map(function (c) { return c.value == null ? '' : Math.round(c.value * 100) / 100; }) : []));
      var rg = RANGES[r.range];
      r.holes.forEach(function (h, k) {
        if (k < rg[1] || k > rg[2] || h.score == null) return;
        p2.push([d, r.player, r.courseName, k + 1, h.par, h.score, h.score - h.par, h.par > 3 ? (CLUBN[h.club] || '') : '', h.par > 3 ? (TEE[h.tee] || '') : '', GREEN[h.green] || '', h.putts == null ? '' : h.putts, h.dist ? h.dist + ' m' : '', h.bunker ? 'Oui' : '', h.pen ? 'Oui' : ''].concat(r.mode === 'adv' ? [h.len || '', h.appDist ? h.appDist + ' m' : '', LIE[h.lie] || '', AN.shortStrokes(h) || ''] : []));
      });
    });
    var blob = window.SG_xlsx([{ name: 'Parties', rows: p1, pctCols: [11, 15] }, { name: 'Trous', rows: p2 }]);
    shareOrDownload(blob, 'stats-golf-' + new Date().toISOString().slice(0, 10) + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }

  /* ---------- sauvegarde ---------- */
  function backup() {
    var blob = new Blob([JSON.stringify(db)], { type: 'application/json' });
    shareOrDownload(blob, 'sauvegarde-stats-golf-' + new Date().toISOString().slice(0, 10) + '.json', 'application/json');
  }
  function restore(file) {
    if (!file) return;
    file.text().then(function (txt) {
      var d = JSON.parse(txt);
      if (!d || d.v !== 1 || !Array.isArray(d.rounds)) throw new Error('format');
      var ids = new Set(db.rounds.map(function (r) { return r.id; }));
      var added = d.rounds.filter(function (r) { return !ids.has(r.id); });
      db.rounds = db.rounds.concat(added);
      var cids = new Set(db.customCourses.map(function (c) { return c.id; }));
      db.customCourses = db.customCourses.concat((d.customCourses || []).filter(function (c) { return !cids.has(c.id); }));
      db.names = Object.assign({}, d.names || {}, db.names);
      if (!db.player) db.player = d.player;
      save(); render(); toast(added.length + ' partie(s) importée(s)');
    }).catch(function () { toast('Ce fichier n\'est pas une sauvegarde Stats Golf'); });
  }

  /* ---------- démarrage ---------- */
  render();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
  window.SG_debug = { db: function () { return db; }, ui: ui, actions: actions, changes: changes, render: render };
})();
