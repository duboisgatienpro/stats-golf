/* Analyse détaillée : stats croisées et coups gagnés / perdus (strokes gained) estimés.
   Aucun accès à l'écran ni au stockage : uniquement des calculs sur les parties. */
(function (root) {
  'use strict';

  var RANGES = { all: [0, 17], front: [0, 8], back: [9, 17] };
  var M_TO_YD = 1.09361, M_TO_FT = 3.28084;

  /* Nombre moyen de coups pour finir le trou, joueurs du PGA Tour, distances en yards.
     Source : M. Broadie, « Assessing Golfer Performance on the PGA TOUR » (Interfaces, 2012), table B.1.
     https://business.columbia.edu/sites/default/files-efs/pubfiles/4996/assessing_golfer_performance.full.pdf */
  var LONG = {
    tee: [[100, 2.92], [120, 2.99], [140, 2.97], [160, 2.99], [180, 3.05], [200, 3.12], [220, 3.17], [240, 3.25], [260, 3.45], [280, 3.65], [300, 3.71], [340, 3.86], [400, 3.99], [440, 4.08], [480, 4.28], [500, 4.41], [540, 4.65], [600, 4.82]],
    fw: [[10, 2.18], [20, 2.40], [30, 2.52], [40, 2.60], [60, 2.70], [80, 2.75], [100, 2.80], [120, 2.85], [140, 2.91], [160, 2.98], [180, 3.08], [200, 3.19], [220, 3.32]],
    rough: [[10, 2.34], [20, 2.59], [30, 2.70], [40, 2.78], [60, 2.91], [80, 2.96], [100, 3.02], [120, 3.08], [140, 3.15], [160, 3.23], [180, 3.31], [200, 3.42], [220, 3.53]],
    sand: [[10, 2.43], [20, 2.53], [30, 2.66], [40, 2.82], [60, 3.15], [80, 3.24], [100, 3.23], [120, 3.21], [140, 3.22], [160, 3.28], [180, 3.40], [200, 3.55], [220, 3.70]],
    trees: [[10, 3.45], [20, 3.51], [30, 3.57], [40, 3.71], [60, 3.83], [80, 3.84], [100, 3.80], [120, 3.78], [140, 3.80], [160, 3.81], [180, 3.82], [200, 3.87], [220, 3.92]]
  };
  /* Nombre moyen de putts, PGA Tour, distances en pieds (table publiée par Broadie, reprise par shottogolf/strokes-gained). */
  var PUTT = [[0, 1], [3, 1.04], [5, 1.23], [8, 1.50], [10, 1.61], [15, 1.78], [20, 1.87], [30, 1.98], [40, 2.06], [60, 2.20], [90, 2.40]];

  /* La saisie se fait par tranches : on prend une distance typique (en mètres) pour chacune. */
  var PUTT_M = { '<1': 0.6, '1-2': 1.5, '2-4': 3, '4-8': 6, '8-15': 11, '15+': 19 };
  var APP_M = { '<50': 35, '50-100': 75, '100-150': 125, '150+': 175 };
  var SHORT = { other: ['rough', 15], bunker: ['sand', 12] };

  /* Écart moyen entre un joueur du PGA Tour et un joueur scratch, par coup ou par trou.
     Total d'environ 5,4 coups par partie ; la répartition est une estimation (long jeu 3,7 sur 14 départs
     et 24 approches, petit jeu 1,05 sur 8 coups, putting 0,65 sur 18 trous). */
  var SCRATCH = { tee: 3.7 / 38, app: 3.7 / 38, short: 1.05 / 8, putt: 0.65 / 18 };

  function interp(t, x) {
    if (x <= t[0][0]) return t[0][1];
    for (var i = 1; i < t.length; i++) if (x <= t[i][0]) { var a = t[i - 1], b = t[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); }
    return t[t.length - 1][1];
  }
  function expLong(lie, m) { return interp(LONG[lie], m * M_TO_YD); }
  function expPutt(bucket) { return interp(PUTT, PUTT_M[bucket] * M_TO_FT); }
  function expShort(bunker) { var s = bunker ? SHORT.bunker : SHORT.other; return expLong(s[0], s[1]); }

  function appBucket(h) {
    if (h.par === 3 && h.len) return h.len < 50 ? '<50' : h.len < 100 ? '50-100' : h.len < 150 ? '100-150' : '150+';
    return h.appDist || null;
  }
  /* Rien à saisir pour ces deux points, ils sont déduits :
     - pénalité : au départ si le fairway est manqué, sinon à l'approche ;
     - petit jeu : green manqué = 1 coup, plus les coups en trop du score (sauf avec une pénalité,
       où le coup en trop est celui qu'on a rejoué). */
  function pens(h) {
    var tee = h.pen && h.par > 3 && h.tee && h.tee !== 'fw';
    return { tee: tee ? 1 : 0, app: h.pen && !tee ? 1 : 0 };
  }
  function shortStrokes(h) {
    if (!h.green || h.green === 'hit') return 0;
    if (h.pen || h.score == null || h.putts == null) return 1;
    return Math.max(1, h.score - h.putts - (h.par - 2));
  }

  /* Coups gagnés / perdus d'un trou, par secteur (null = données insuffisantes). */
  function sgHole(h, vsTour) {
    var out = { tee: null, app: null, short: null, putt: null };
    if (h.score == null || h.putts == null || !h.green) return out;
    var adj = vsTour ? { tee: 0, app: 0, short: 0, putt: 0 } : SCRATCH;
    if (h.putts > 0 && !h.dist) return out;
    var onGreen = h.putts > 0 ? expPutt(h.dist) : 0;
    if (h.putts > 0) out.putt = onGreen - h.putts + adj.putt;
    var p = pens(h), n = shortStrokes(h), after = onGreen;
    if (n) { after = expShort(h.bunker); out.short = after - n - onGreen + adj.short * n; }
    var before = h.score - h.putts - n - 1 - p.app;
    if (h.par === 3) {
      var m = h.len || APP_M[h.appDist];
      if (m && before >= 0) out.app = expLong('tee', m) - before - 1 - p.app - after + adj.app;
      return out;
    }
    if (!h.appDist || !h.lie || before < 1) return out;
    var start = expLong(h.lie, APP_M[h.appDist]);
    out.app = start - 1 - p.app - after + adj.app;
    if (h.len) out.tee = expLong('tee', h.len) - before - start + adj.tee;
    return out;
  }

  function holesOf(r) { var g = RANGES[r.range]; return r.holes.slice(g[0], g[1] + 1); }
  function isGir(h, adv) { return h.green === 'hit' && !(adv && h.score != null && h.putts != null && h.score - h.putts > h.par - 2); }

  var CATS = [['tee', 'Départs'], ['app', 'Approches'], ['short', 'Petit jeu'], ['putt', 'Putting']];
  /* Bilan des coups gagnés / perdus d'une ou plusieurs parties avancées, ramené à 18 trous. */
  function sg(rounds) {
    var adv = rounds.filter(function (r) { return r.mode === 'adv'; }), played = 0;
    var c = {}; CATS.forEach(function (k) { c[k[0]] = { sum: 0, n: 0 }; });
    var full = 0;
    adv.forEach(function (r) {
      holesOf(r).forEach(function (h) {
        if (h.score == null) return;
        played++;
        var s = sgHole(h);
        CATS.forEach(function (k) { if (s[k[0]] != null) { c[k[0]].sum += s[k[0]]; c[k[0]].n++; } });
        if (s.putt != null || (h.putts === 0 && s.app != null)) { if (s.app != null) full++; }
      });
    });
    if (!played) return null;
    var cats = CATS.map(function (k) { var x = c[k[0]]; return { key: k[0], label: k[1], n: x.n, value: x.n ? x.sum * (rounds.length > 1 ? 18 / played : 1) : null }; });
    var known = cats.filter(function (x) { return x.value != null; });
    var worst = known.slice().sort(function (a, b) { return a.value - b.value; })[0] || null;
    if (worst && worst.value > -0.05) worst = null;
    return { rounds: adv.length, played: played, full: full, cats: cats, worst: worst, total: known.reduce(function (a, x) { return a + x.value; }, 0) };
  }

  /* Stats croisées, sur toutes les parties (simples et avancées). */
  function detail(rounds) {
    var d = { par: { 3: [0, 0], 4: [0, 0], 5: [0, 0] }, putt: {}, girFw: [0, 0], girMiss: [0, 0], bogey: [0, 0], nine: { front: [0, 0], back: [0, 0] }, app: {}, lie: {}, short: {} };
    Object.keys(PUTT_M).forEach(function (k) { d.putt[k] = { n: 0, one: 0, three: 0 }; });
    Object.keys(APP_M).forEach(function (k) { d.app[k] = [0, 0]; });
    ['fw', 'rough', 'sand', 'trees'].forEach(function (k) { d.lie[k] = [0, 0]; });
    ['other', 'bunker'].forEach(function (k) { d.short[k] = [0, 0, 0]; });
    rounds.forEach(function (r) {
      var adv = r.mode === 'adv', off = RANGES[r.range][0], prev = null;
      holesOf(r).forEach(function (h, k) {
        if (h.score == null) { prev = null; return; }
        var diff = h.score - h.par;
        if (d.par[h.par]) { d.par[h.par][0] += h.score; d.par[h.par][1]++; }
        var nine = d.nine[off + k < 9 ? 'front' : 'back']; nine[0] += diff; nine[1]++;
        if (h.dist && h.putts > 0 && d.putt[h.dist]) { var p = d.putt[h.dist]; p.n++; if (h.putts === 1) p.one++; if (h.putts >= 3) p.three++; }
        if (h.par > 3 && h.tee && h.green) { var g = h.tee === 'fw' ? d.girFw : d.girMiss; g[1]++; if (isGir(h, adv)) g[0]++; }
        if (prev != null && prev > 0) { d.bogey[0] += diff; d.bogey[1]++; }
        prev = diff;
        if (!adv) return;
        var hit = h.green === 'hit', b = appBucket(h);
        if (h.green && b) { d.app[b][1]++; if (hit) d.app[b][0]++; }
        if (h.green && h.par > 3 && h.lie) { d.lie[h.lie][1]++; if (hit) d.lie[h.lie][0]++; }
        if (h.green && !hit && h.putts != null) {
          var s = d.short[h.bunker ? 'bunker' : 'other']; s[1]++;
          if (shortStrokes(h) === 1 && h.putts <= 1) s[0]++;
          if (h.putts === 0 || h.dist === '<1' || h.dist === '1-2') s[2]++;
        }
      });
    });
    return d;
  }

  root.SG_analyse = { sg: sg, sgHole: sgHole, detail: detail, isGir: isGir, shortStrokes: shortStrokes, expLong: expLong };
})(typeof window !== 'undefined' ? window : globalThis);
