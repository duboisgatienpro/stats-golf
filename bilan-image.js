/* Dessine le bilan d'une partie en image PNG (1080 × 1350, format portrait WhatsApp). */
(function () {
  'use strict';
  var C = { vert: '#0D6B2F', marine: '#214177', jaune: '#F3DD00', orange: '#C25E00', fond: '#F2F7FB', texte: '#17241C', label: '#3D4A63', bord: '#DCE3DE', gris: '#9AA3B5' };
  var RANGES = { all: [0, 17, '18 trous'], front: [0, 8, '9 aller'], back: [9, 17, '9 retour'] };
  var SANS = '-apple-system, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif';

  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function card(ctx, x, y, w, h) { ctx.fillStyle = '#FFFFFF'; rr(ctx, x, y, w, h, 28); ctx.fill(); ctx.strokeStyle = C.bord; ctx.lineWidth = 2; ctx.stroke(); }
  function txt(ctx, s, x, y, size, weight, color, align) { ctx.font = (weight || 400) + ' ' + size + 'px ' + SANS; ctx.fillStyle = color || C.texte; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(s, x, y); }
  function fit(ctx, s, max, size, weight) { ctx.font = weight + ' ' + size + 'px ' + SANS; while (ctx.measureText(s).width > max && s.length > 4) s = s.slice(0, -2) + '…'; return s; }
  function fmt(d) { return d === 0 ? 'E' : (d > 0 ? '+' + d : '−' + (-d)); }
  function pct(a, b) { return b ? Math.round(100 * a / b) + ' %' : '–'; }
  function loadImg(src) { return new Promise(function (res) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { res(null); }; i.src = src; }); }

  window.SG_bilanImage = function (r, s, sg) {
    return loadImg('logo-brigode.jpg').then(function (logo) {
      var W = 1080, H = sg ? 1560 : 1350, M = 48;
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var ctx = cv.getContext('2d');
      ctx.fillStyle = C.fond; ctx.fillRect(0, 0, W, H);

      // En-tête vert Brigode
      ctx.fillStyle = C.vert; ctx.fillRect(0, 0, W, 250); ctx.fillStyle = C.jaune; ctx.fillRect(0, 250, W, 12);
      var tx = M;
      if (logo) { var lh = 190, lw = lh * logo.width / logo.height; ctx.drawImage(logo, M, 30, lw, lh); tx = M + lw + 36; }
      txt(ctx, 'GOLF DE BRIGODE · BILAN DE PARTIE', tx, 82, 30, 600, '#D9EBDD');
      txt(ctx, fit(ctx, r.player, W - tx - M, 64, 800), tx, 156, 64, 800, '#FFFFFF');
      var rg = RANGES[r.range];
      var meta = r.courseName + ' · ' + r.tee + (s.label === RANGES.all[2] ? '' : ' · ' + s.label);
      txt(ctx, fit(ctx, meta, W - tx - M, 32, 500), tx, 202, 32, 500, '#FFFFFF');
      txt(ctx, (r.kind === 'comp' ? 'Compétition' : 'Amicale') + ' · ' + new Date(r.date).toLocaleDateString('fr-FR'), tx, 236, 26, 500, '#D9EBDD');

      // Score
      var y = 300;
      txt(ctx, 'SCORE', M, y + 30, 26, 700, C.label);
      txt(ctx, String(s.total), M, y + 140, 120, 800, C.marine);
      ctx.font = '800 120px ' + SANS; var sw = ctx.measureText(String(s.total)).width;
      txt(ctx, fmt(s.diff), M + sw + 24, y + 140, 64, 800, s.diff > 0 ? C.orange : C.marine);
      txt(ctx, s.played + (s.played > 1 ? ' trous joués' : ' trou joué') + ' · par ' + s.par, W - M, y + 30, 26, 500, C.label, 'right');

      // Tuiles
      y = 470;
      var tiles = [['Fairways', s.fw + '/' + s.fwN, pct(s.fw, s.fwN)], ['GIR', s.gir + '/' + s.played, pct(s.gir, s.played)], ['Putts', String(s.putts), '3 putts : ' + s.three], ['Scrambling', s.scr + '/' + s.scrN, pct(s.scr, s.scrN)], ['Sand save', s.sand + '/' + s.sandN, pct(s.sand, s.sandN)]];
      var gap = 16, tw = (W - 2 * M - 4 * gap) / 5;
      tiles.forEach(function (t, k) {
        var x = M + k * (tw + gap); card(ctx, x, y, tw, 150);
        txt(ctx, t[0], x + 18, y + 40, 24, 600, C.label);
        txt(ctx, t[1], x + 18, y + 96, 46, 800, C.marine);
        txt(ctx, t[2], x + 18, y + 132, 22, 500, C.label);
      });

      // Score trou par trou
      y = 644; var ch = 232; card(ctx, M, y, W - 2 * M, ch);
      txt(ctx, 'Score trou par trou', M + 28, y + 50, 32, 700, C.marine);
      ctx.fillStyle = C.marine; ctx.fillRect(W - M - 470, y + 30, 22, 22); txt(ctx, 'Sous le par', W - M - 438, y + 50, 24, 500, C.label);
      ctx.fillStyle = C.orange; ctx.fillRect(W - M - 280, y + 30, 22, 22); txt(ctx, 'Au-dessus du par', W - M - 248, y + 50, 24, 500, C.label);
      var n = s.holes.length, bx = M + 28, bw = W - 2 * M - 56, step = bw / n, mid = y + 138, unit = 20;
      ctx.fillStyle = C.gris; ctx.fillRect(bx, mid - 2, bw, 4);
      s.holes.forEach(function (h, k) {
        var x = bx + k * step + step * 0.15, w = step * 0.7;
        if (h.score != null) {
          var d = h.score - h.par, hh = Math.min(3, Math.abs(d)) * unit;
          if (d > 0) { ctx.fillStyle = C.orange; rr(ctx, x, mid - 2 - hh, w, hh, 6); ctx.fill(); }
          if (d < 0) { ctx.fillStyle = C.marine; rr(ctx, x, mid + 2, w, hh, 6); ctx.fill(); }
        }
        txt(ctx, String(rg[0] + k + 1), x + w / 2, y + ch - 18, 22, 500, C.label, 'center');
      });

      // Approches + départs
      y = 898; var hw = (W - 2 * M - 24) / 2, bh = 284;
      card(ctx, M, y, hw, bh); txt(ctx, 'Approches', M + 28, y + 50, 32, 700, C.marine);
      var cx = M + hw / 2 + 20, cy = y + 162;
      ctx.fillStyle = C.vert; ctx.beginPath(); ctx.arc(cx, cy, 46, 0, Math.PI * 2); ctx.fill();
      txt(ctx, String(s.gir), cx, cy + 6, 42, 800, '#FFFFFF', 'center'); txt(ctx, 'green', cx, cy + 32, 20, 500, '#FFFFFF', 'center');
      var lab = function (v, l, x, yy) { txt(ctx, String(v), x, yy, 36, 800, C.texte, 'center'); txt(ctx, l, x, yy + 26, 21, 500, C.label, 'center'); };
      lab(s.gLong, 'long', cx, cy - 84); lab(s.gShort, 'court', cx, cy + 86); lab(s.gL, 'gauche', cx - 150, cy + 4); lab(s.gR, 'droite', cx + 150, cy + 4);

      var x2 = M + hw + 24; card(ctx, x2, y, hw, bh); txt(ctx, 'Départs', x2 + 28, y + 50, 32, 700, C.marine);
      var vals = [[s.fwL, 'gauche', C.orange], [s.fw, 'fairway', C.vert], [s.fwR, 'droite', C.orange]], mx = Math.max(1, s.fwL, s.fw, s.fwR), cw = (hw - 56) / 3;
      vals.forEach(function (v, k) {
        var xx = x2 + 28 + k * cw, h = v[0] ? Math.max(16, 140 * v[0] / mx) : 4, base = y + bh - 50;
        ctx.fillStyle = v[2]; if (v[0]) { rr(ctx, xx + cw * 0.2, base - h, cw * 0.6, h, 8); ctx.fill(); } else ctx.fillRect(xx + cw * 0.2, base - h, cw * 0.6, h);
        txt(ctx, String(v[0]), xx + cw / 2, base - h - 12, 30, 800, C.texte, 'center');
        txt(ctx, v[1], xx + cw / 2, base + 32, 22, 500, C.label, 'center');
      });

      // Répartition
      y = 1200; card(ctx, M, y, W - 2 * M, 100);
      var rep = [['Birdie', s.under, C.marine], ['Par', s.pars, '#6B7A99'], ['Bogey', s.bog, '#E08A2E'], ['Double+', s.dbl, C.orange]];
      var rw = (W - 2 * M - 56) / 4;
      rep.forEach(function (q, k) {
        var xx = M + 28 + k * rw;
        ctx.fillStyle = q[2]; rr(ctx, xx, y + 30, 16, 40, 4); ctx.fill();
        txt(ctx, String(q[1]), xx + 30, y + 62, 40, 800, C.texte);
        ctx.font = '800 40px ' + SANS; var ww = ctx.measureText(String(q[1])).width;
        txt(ctx, q[0], xx + 30 + ww + 10, y + 60, 24, 600, C.label);
      });

      // Coups gagnés / perdus (partie avancée)
      if (sg) {
        y = 1324; card(ctx, M, y, W - 2 * M, 188);
        txt(ctx, 'Coups gagnés / perdus', M + 28, y + 48, 32, 700, C.marine);
        txt(ctx, 'estimation, par rapport à un joueur scratch', W - M - 28, y + 48, 22, 500, C.label, 'right');
        sg.cats.forEach(function (c, k) {
          var xx = M + 28 + k * rw, worst = sg.worst && sg.worst.key === c.key, v = c.value == null ? null : Math.round(c.value * 10) / 10;
          txt(ctx, v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ','), xx, y + 112, 48, 800, v < 0 ? C.orange : C.marine);
          txt(ctx, c.label + (worst ? ' · priorité' : ''), xx, y + 152, 23, worst ? 800 : 600, worst ? C.orange : C.label);
        });
      }

      return new Promise(function (res, rej) { cv.toBlob(function (b) { b ? res(b) : rej(new Error('toBlob')); }, 'image/png'); });
    });
  };
})();
