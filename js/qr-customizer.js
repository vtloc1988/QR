/**
 * Dựng hình mã QR: kiểu điểm, góc định vị, logo, khung và chữ.
 *
 * Kết quả là một "bản vẽ" (scene) gồm các hình cơ bản, dùng chung cho mọi định dạng:
 *   { w, h, plain, items: [ {t:'path', cmds, fill} | {t:'image', img, url, x, y, w, h} | {t:'text', ...} ] }
 * Đơn vị đo là "ô QR". cmds: ['M',x,y] ['L',x,y] ['C',x1,y1,x2,y2,x,y] ['Z']. Mọi hình tô theo quy tắc even-odd.
 */
window.QRApp = window.QRApp || {};
QRApp.customizer = (function () {
  'use strict';
  var U = QRApp.utils, K = 0.5523;

  var DOTS = [
    { id: 'square', name: 'Vuông' }, { id: 'rounded', name: 'Bo góc' }, { id: 'fluid', name: 'Liền mạch' }, { id: 'dot', name: 'Tròn' },
    { id: 'leaf', name: 'Chiếc lá' }, { id: 'diamond', name: 'Kim cương' }, { id: 'vertical', name: 'Vạch dọc' }, { id: 'horizontal', name: 'Vạch ngang' }
  ];
  var EYE_FRAMES = [
    { id: 'square', name: 'Vuông' }, { id: 'rounded', name: 'Bo nhẹ' }, { id: 'extra', name: 'Bo tròn' },
    { id: 'circle', name: 'Tròn' }, { id: 'leaf', name: 'Chiếc lá' }, { id: 'cut', name: 'Vát góc' }
  ];
  var EYE_BALLS = [
    { id: 'square', name: 'Vuông' }, { id: 'rounded', name: 'Bo góc' }, { id: 'circle', name: 'Tròn' },
    { id: 'leaf', name: 'Chiếc lá' }, { id: 'cut', name: 'Vát góc' }
  ];
  var FRAMES = [
    { id: 'none', name: 'Không khung' }, { id: 'line', name: 'Viền mảnh' }, { id: 'panel', name: 'Nền màu', solid: true }, { id: 'bubble', name: 'Bong bóng', solid: true },
    { id: 'corners', name: 'Góc ngắm' }, { id: 'ticket', name: 'Vé', solid: true }, { id: 'ribbon', name: 'Ruy băng', solid: true }, { id: 'badge', name: 'Thẻ đeo', solid: true }
  ];
  var PRESETS = [
    { name: 'Đen cổ điển', fg: '#000000', bg: '#ffffff' },
    { name: 'Xanh dương', fg: '#0b4fc4', bg: '#ffffff' },
    { name: 'Xanh đêm', fg: '#0b2545', bg: '#e8f1fc', eyeFrame: '#0b4fc4', eyeBall: '#0b2545' },
    { name: 'Xanh lá', fg: '#0f5c3a', bg: '#ffffff', eyeFrame: '#13804f', eyeBall: '#0f5c3a' },
    { name: 'Ngọc lam', fg: '#0a5563', bg: '#e9f7f8' },
    { name: 'Đỏ đô', fg: '#8c1c2b', bg: '#ffffff' },
    { name: 'Tím mận', fg: '#55257a', bg: '#f7f1fb', eyeFrame: '#7a2fa8', eyeBall: '#55257a' },
    { name: 'Nâu gỗ', fg: '#5a3310', bg: '#fdf6ec' },
    { name: 'Hồng đậm', fg: '#9b1658', bg: '#fff3f8' },
    { name: 'Xanh – đỏ', fg: '#12336b', bg: '#ffffff', eyeFrame: '#c0222c', eyeBall: '#12336b' }
  ];

  function defaults() {
    return {
      fg: '#0b2545', bg: '#ffffff', transparent: false, eyeColors: false, eyeFrameColor: '#0b4fc4', eyeBallColor: '#0b2545',
      dot: 'rounded', dotScale: 1, eyeFrame: 'rounded', eyeBall: 'rounded', quiet: 4, ec: 'auto',
      logoOn: false, logoUrl: null, logoSize: 0.22, logoShape: 'square',
      frame: 'none', frameColor: '#0b4fc4', textAuto: true, textColor: '#ffffff', textTop: '', textBottom: '', font: 'beviet', textSize: 1, upper: false
    };
  }

  /* ---------- Hình cơ bản ---------- */
  function rrect(p, x, y, w, h, r, ccw) {
    var a = typeof r === 'number' ? [r, r, r, r] : r, tl = a[0], tr = a[1], br = a[2], bl = a[3], X = x + w, Y = y + h, q = 1 - K;
    p.push(['M', x + tl, y], ['L', X - tr, y]);
    if (tr) p.push(['C', X - tr * q, y, X, y + tr * q, X, y + tr]);
    p.push(['L', X, Y - br]);
    if (br) p.push(['C', X, Y - br * q, X - br * q, Y, X - br, Y]);
    p.push(['L', x + bl, Y]);
    if (bl) p.push(['C', x + bl * q, Y, x, Y - bl * q, x, Y - bl]);
    p.push(['L', x, y + tl]);
    if (tl) p.push(['C', x, y + tl * q, x + tl * q, y, x + tl, y]);
    p.push(['Z']);
    return p;
  }
  function poly(p, pts) {
    pts.forEach(function (a, i) { p.push([i ? 'L' : 'M', a[0], a[1]]); });
    p.push(['Z']);
    return p;
  }
  function cutRect(p, x, y, w, h, c) {
    return poly(p, [[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]]);
  }

  /**
   * Dò đường viền các cụm ô đen rồi bo góc. Các ô liền nhau trở thành một hình duy nhất
   * nên không có khe hở nhỏ khi in hoặc phóng to.
   */
  function outline(p, n, isDark, convexR, concaveR, ox, oy) {
    var W = n + 1, next = {};
    function add(x1, y1, x2, y2) { var k = y1 * W + x1; (next[k] = next[k] || []).push([x2 - x1, y2 - y1]); }
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (!isDark(r, c)) continue;
        if (!isDark(r - 1, c)) add(c, r, c + 1, r);
        if (!isDark(r, c + 1)) add(c + 1, r, c + 1, r + 1);
        if (!isDark(r + 1, c)) add(c + 1, r + 1, c, r + 1);
        if (!isDark(r, c - 1)) add(c, r + 1, c, r);
      }
    }
    Object.keys(next).forEach(function (key) {
      while (next[key].length) {
        var x = key % W, y = Math.floor(key / W), dir = next[key].pop(), sx = x, sy = y, first = dir, corners = [];
        for (;;) {
          x += dir[0]; y += dir[1];
          var nd;
          if (x === sx && y === sy && !(next[y * W + x] || []).some(function (d) { return d[0] === -dir[1] && d[1] === dir[0]; })) nd = first;
          else {
            var list = next[y * W + x], i = 0;
            // Chỗ hai ô chạm chéo nhau: luôn rẽ phải để tách thành hai cụm riêng.
            if (list.length > 1) i = list.findIndex(function (d) { return d[0] === -dir[1] && d[1] === dir[0]; });
            nd = list.splice(i, 1)[0];
          }
          if (nd[0] !== dir[0] || nd[1] !== dir[1]) corners.push({ x: x, y: y, a: dir, b: nd, convex: dir[0] * nd[1] - dir[1] * nd[0] > 0 });
          if (nd === first && x === sx && y === sy) break;
          dir = nd;
        }
        corners.forEach(function (k, i) {
          var rad = k.convex ? convexR : concaveR, px = k.x + ox, py = k.y + oy, op = i ? 'L' : 'M';
          p.push([op, px - k.a[0] * rad, py - k.a[1] * rad]);
          if (rad) {
            var q = rad * (1 - K);
            p.push(['C', px - k.a[0] * q, py - k.a[1] * q, px + k.b[0] * q, py + k.b[1] * q, px + k.b[0] * rad, py + k.b[1] * rad]);
          }
        });
        p.push(['Z']);
      }
    });
    return p;
  }

  /** Vẽ phần thân mã (không gồm 3 góc định vị). */
  function drawDots(p, n, isDark, st, ox, oy) {
    var s = st.dotScale, g = (1 - s) / 2, r, c;
    if (st.dot === 'fluid') return outline(p, n, isDark, 0.5, 0.3, ox, oy);
    if (s > 0.995 && st.dot === 'square') return outline(p, n, isDark, 0, 0, ox, oy);
    if (s > 0.995 && st.dot === 'rounded') return outline(p, n, isDark, 0.32, 0.12, ox, oy);
    if (st.dot === 'vertical' || st.dot === 'horizontal') {
      var vert = st.dot === 'vertical', th = 0.86 * s;
      for (var i = 0; i < n; i++) {
        for (var j = 0, start = -1; j <= n; j++) {
          var on = j < n && (vert ? isDark(j, i) : isDark(i, j));
          if (on && start < 0) start = j;
          if (!on && start >= 0) {
            var len = j - start - (1 - th), a = start + (1 - th) / 2, b = i + (1 - th) / 2;
            if (vert) rrect(p, ox + b, oy + a, th, len, th / 2); else rrect(p, ox + a, oy + b, len, th, th / 2);
            start = -1;
          }
        }
      }
      return p;
    }
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) {
        if (!isDark(r, c)) continue;
        var x = ox + c + g, y = oy + r + g;
        if (st.dot === 'dot') rrect(p, x, y, s, s, s / 2);
        else if (st.dot === 'diamond') poly(p, [[x + s / 2, y - 0.08 * s], [x + s * 1.08, y + s / 2], [x + s / 2, y + s * 1.08], [x - 0.08 * s, y + s / 2]]);
        else if (st.dot === 'leaf') rrect(p, x, y, s, s, [s / 2, 0, s / 2, 0]);
        else rrect(p, x, y, s, s, st.dot === 'rounded' ? s * 0.3 : 0);
      }
    }
    return p;
  }

  /** corner: 0 trên-trái, 1 trên-phải, 2 dưới-trái. */
  function leafRadii(corner, r) {
    // Góc nhọn hướng vào tâm mã.
    return corner === 0 ? [r, r, 0, r] : corner === 1 ? [r, r, r, 0] : [r, 0, r, r];
  }
  function drawEyeFrame(p, style, x, y, corner) {
    if (style === 'cut') { cutRect(p, x, y, 7, 7, 1.9); return cutRect(p, x + 1, y + 1, 5, 5, 1.3); }
    if (style === 'leaf') { rrect(p, x, y, 7, 7, leafRadii(corner, 2.6)); return rrect(p, x + 1, y + 1, 5, 5, leafRadii(corner, 1.7)); }
    var r = { square: [0, 0], rounded: [0.7, 0.3], extra: [2.3, 1.45], circle: [3.5, 2.5] }[style] || [0, 0];
    rrect(p, x, y, 7, 7, r[0]);
    return rrect(p, x + 1, y + 1, 5, 5, r[1]);
  }
  function drawEyeBall(p, style, x, y, corner) {
    if (style === 'cut') return cutRect(p, x, y, 3, 3, 0.8);
    if (style === 'leaf') return rrect(p, x, y, 3, 3, leafRadii(corner, 1.2));
    return rrect(p, x, y, 3, 3, { square: 0, rounded: 0.8, circle: 1.5 }[style] || 0);
  }

  /* ---------- Phông chữ của khung ---------- */
  var fontReady = {};
  function fontInfo(id) {
    var list = QRApp.frameFonts || [];
    return list.filter(function (f) { return f.id === id; })[0] || list[0];
  }
  function ensureFont(id) {
    return QRApp.libs.load('fonts').then(function () {
      var f = fontInfo(id);
      if (!fontReady[f.id]) {
        var faces = [
          new FontFace(f.family, 'url(data:font/woff2;base64,' + f.latin + ')', { weight: String(f.weight), unicodeRange: LATIN }),
          new FontFace(f.family, 'url(data:font/woff2;base64,' + f.vietnamese + ')', { weight: String(f.weight), unicodeRange: VIET })
        ];
        fontReady[f.id] = Promise.all(faces.map(function (x) { document.fonts.add(x); return x.load(); }));
      }
      return fontReady[f.id].then(function () { return f; });
    });
  }
  var VIET = 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB';
  var LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
  function cssFont(f, size) { return f.weight + ' ' + size + 'px "' + f.family + '", "Be Vietnam Pro", Arial, sans-serif'; }

  var measureCtx;
  /** Bề ngang của chữ khi cỡ chữ bằng 1. */
  function textWidth(text, f) {
    measureCtx = measureCtx || document.createElement('canvas').getContext('2d');
    measureCtx.font = cssFont(f, 100);
    return measureCtx.measureText(text).width / 100;
  }
  /** Ngắt tối đa 2 dòng rồi thu nhỏ chữ cho vừa bề ngang. */
  function fitText(text, f, maxW, size) {
    function w(s) { return textWidth(s, f) * size; }
    var lines = [text];
    if (w(text) > maxW && /\s/.test(text)) {
      var words = text.split(/\s+/), best = Infinity;
      for (var i = 1; i < words.length; i++) {
        var a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), m = Math.max(w(a), w(b));
        if (m < best) { best = m; lines = [a, b]; }
      }
      if (w(text) * 0.8 <= maxW) lines = [text]; // chỉ hơi dài: thu nhỏ đẹp hơn ngắt dòng
    }
    var widest = Math.max.apply(null, lines.map(w));
    if (widest > maxW) { size *= maxW / widest; }
    return { lines: lines, size: size, lh: size * f.lineHeight, h: lines.length * size * f.lineHeight, w: Math.min(widest, maxW), font: f };
  }
  function putText(items, tx, cx, top, fill) {
    tx.lines.forEach(function (line, i) {
      items.push({ t: 'text', text: line, x: cx, y: top + tx.lh * i + tx.lh / 2 + tx.size * 0.35, size: tx.size, font: tx.font, fill: fill });
    });
  }

  /* ---------- Logo ---------- */
  var logoCache = {};
  /** Cắt logo theo hình đã chọn thành ảnh vuông 512 px, dùng chung cho mọi định dạng. */
  function bakeLogo(url, shape) {
    var key = shape + url;
    if (logoCache[key]) return logoCache[key];
    var keys = Object.keys(logoCache);
    if (keys.length > 12) delete logoCache[keys[0]];
    logoCache[key] = loadImage(url).then(function (img) {
      var S = 512, cv = document.createElement('canvas'), ctx = cv.getContext('2d'), iw = img.naturalWidth, ih = img.naturalHeight, k;
      cv.width = cv.height = S;
      ctx.imageSmoothingQuality = 'high';
      if (shape === 'circle') {
        ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2, 0, 7); ctx.clip();
        k = Math.max(S / iw, S / ih);
      } else k = Math.min(S / iw, S / ih);
      ctx.drawImage(img, (S - iw * k) / 2, (S - ih * k) / 2, iw * k, ih * k);
      var out = cv.toDataURL('image/png');
      return loadImage(out).then(function (im) { return { url: out, img: im }; });
    });
    logoCache[key].catch(function () { delete logoCache[key]; });
    return logoCache[key];
  }
  function loadImage(url) {
    return new Promise(function (ok, fail) {
      var im = new Image();
      im.onload = function () { ok(im); };
      im.onerror = function () { fail(new Error('Không đọc được ảnh.')); };
      im.src = url;
    });
  }

  /* ---------- Dựng bản vẽ ---------- */
  /** Trả về Promise({ qr, scene, colors }) */
  function compose(payload, st) {
    var hasLogo = !!(st.logoOn && st.logoUrl), qr;
    try {
      qr = QRApp.generator.create(payload, { ec: st.ec, logo: hasLogo ? { size: st.logoSize, shape: st.logoShape } : null });
    } catch (e) { return Promise.reject(e); }
    var top = st.textTop.trim(), bottom = st.textBottom.trim();
    if (st.upper) { top = top.toLocaleUpperCase('vi'); bottom = bottom.toLocaleUpperCase('vi'); }
    // st.card: dựng cả tấm thiệp mời quanh mã QR (thay cho khung).
    if (st.card) {
      return Promise.all([qr.logo ? bakeLogo(st.logoUrl, st.logoShape) : null].concat(QRApp.invite.fontsOf(st.card).map(ensureFont))).then(function (res) {
        var fonts = {};
        res.slice(1).forEach(function (f) { fonts[f.id] = f; });
        return { qr: qr, scene: QRApp.invite.scene(st.card, qr, st, {
          fonts: fonts, rrect: rrect, measure: textWidth,
          qrItems: function (items, x, y) { qrItems(items, qr, st, res[0], x, y); }
        }) };
      });
    }
    return Promise.all([
      qr.logo ? bakeLogo(st.logoUrl, st.logoShape) : null,
      top || bottom ? ensureFont(st.font) : null
    ]).then(function (res) {
      return { qr: qr, scene: buildScene(qr, st, res[0], res[1], top, bottom) };
    });
  }

  function qrItems(items, qr, st, logo, x, y) {
    var n = qr.size, d = qr.dark, box = qr.logo && qr.logo.box, body = [], frames = [], balls = [];
    function inEye(r, c) { return (r < 7 && (c < 7 || c >= n - 7)) || (r >= n - 7 && c < 7); }
    function isDark(r, c) {
      return r >= 0 && c >= 0 && r < n && c < n && !!d[r * n + c] && !inEye(r, c) && !(box && box.covers(r, c));
    }
    drawDots(body, n, isDark, st, x, y);
    [[0, 0], [n - 7, 0], [0, n - 7]].forEach(function (e, i) {
      drawEyeFrame(frames, st.eyeFrame, x + e[0], y + e[1], i);
      drawEyeBall(balls, st.eyeBall, x + e[0] + 2, y + e[1] + 2, i);
    });
    items.push({ t: 'path', cmds: body, fill: st.fg });
    items.push({ t: 'path', cmds: frames, fill: st.eyeColors ? st.eyeFrameColor : st.fg });
    items.push({ t: 'path', cmds: balls, fill: st.eyeColors ? st.eyeBallColor : st.fg });
    if (box && logo) {
      var pad = 0.45, s = box.side - pad * 2;
      items.push({ t: 'image', url: logo.url, img: logo.img, x: x + box.from + pad, y: y + box.from + pad, w: s, h: s });
    }
  }

  function buildScene(qr, st, logo, font, top, bottom) {
    var items = [], quiet = Math.max(4, st.quiet), Q = qr.size + quiet * 2, u = Q / 100;
    var frame = FRAMES.filter(function (f) { return f.id === st.frame; })[0] || FRAMES[0];
    var ink = st.frameColor, bg = st.bg, clear = st.transparent && !frame.solid;
    function path(cmds, fill) { items.push({ t: 'path', cmds: cmds, fill: fill }); }
    function text(s, maxW) { return s ? fitText(s, font, maxW, 9 * u * st.textSize) : null; }
    var onColor = !st.textAuto ? st.textColor : U.contrast('#ffffff', ink) >= 3 ? '#ffffff' : '#0b1f3a';
    var onBg = !st.textAuto ? st.textColor : U.contrast(ink, bg) >= 3 ? ink : U.contrast(st.fg, bg) >= 3 ? st.fg : '#000000';
    var T, B, W, H, y, m, o;

    if (frame.id === 'none') {
      if (!top && !bottom) {
        if (!clear) path(rrect([], 0, 0, Q, Q, 0), bg);
        qrItems(items, qr, st, logo, quiet, quiet);
        return { w: Q, h: Q, plain: true, bg: clear ? null : bg, items: items };
      }
      T = text(top, 92 * u); B = text(bottom, 92 * u);
      var tH = T ? T.h + 3 * u : 0, bH = B ? B.h + 4 * u : 0;
      W = Q; H = Q + tH + bH;
      if (!clear) path(rrect([], 0, 0, W, H, 0), bg);
      if (T) putText(items, T, W / 2, 3 * u, onBg);
      qrItems(items, qr, st, logo, quiet, tH + quiet);
      if (B) putText(items, B, W / 2, tH + Q, onBg);
      return { w: W, h: H, items: items };
    }

    if (frame.id === 'line') {
      m = 1.6 * u; o = m + 2 * u;
      T = text(top, 88 * u); B = text(bottom, 88 * u);
      var t1 = T ? T.h + 2 * u : 0, b1 = B ? B.h + 3 * u : 0;
      W = Q + o * 2; H = Q + o * 2 + t1 + b1;
      if (!clear) path(rrect([], 0, 0, W, H, 7 * u), bg);
      path(rrect(rrect([], 0, 0, W, H, 7 * u), m, m, W - 2 * m, H - 2 * m, 5.4 * u), ink);
      if (T) putText(items, T, W / 2, o + 1.5 * u, onBg);
      qrItems(items, qr, st, logo, o + quiet, o + t1 + quiet);
      if (B) putText(items, B, W / 2, o + t1 + Q - 0.5 * u, onBg);
      return { w: W, h: H, items: items };
    }

    if (frame.id === 'corners') {
      m = 2.4 * u; o = m + 2 * u;
      T = text(top, 92 * u); B = text(bottom, 92 * u);
      var t2 = T ? T.h + 4 * u : 0, b2 = B ? B.h + 4 * u : 0, S = Q + o * 2, L = 20 * u, R = 6 * u, ri = R - m;
      W = S; H = S + t2 + b2;
      if (!clear) path(rrect([], 0, 0, W, H, 0), bg);
      [[0, 0, 1, 1], [S, 0, -1, 1], [0, S, 1, -1], [S, S, -1, -1]].forEach(function (k) {
        function P(a, b) { return [k[0] + k[2] * a, t2 + k[1] + k[3] * b]; }
        function C(p1, p2, p3) { return ['C'].concat(p1, p2, p3); }
        var c = [], q = 1 - K;
        c.push(['M'].concat(P(L, 0)), ['L'].concat(P(R, 0)), C(P(R * q, 0), P(0, R * q), P(0, R)), ['L'].concat(P(0, L)), ['L'].concat(P(m, L)), ['L'].concat(P(m, R)),
          C(P(m, m + ri * q), P(m + ri * q, m), P(R, m)), ['L'].concat(P(L, m)), ['Z']);
        path(c, ink);
      });
      if (T) putText(items, T, W / 2, 1 * u, onBg);
      qrItems(items, qr, st, logo, o + quiet, t2 + o + quiet);
      if (B) putText(items, B, W / 2, t2 + S + 2 * u, onBg);
      return { w: W, h: H, items: items };
    }

    if (frame.id === 'bubble') {
      m = 2 * u; T = text(top, 84 * u); B = text(bottom, 84 * u);
      var gap = 6 * u, tb = T ? T.h + 5 * u : 0, bb = B ? B.h + 5 * u : 0, box = Q + m * 2, y0 = T ? tb + gap : 0;
      W = box; H = y0 + box + (B ? gap + bb : 0);
      path(rrect([], 0, y0, box, box, 7 * u), ink);
      path(rrect([], m, y0 + m, Q, Q, 5.2 * u), bg);
      qrItems(items, qr, st, logo, m + quiet, y0 + m + quiet);
      if (T) {
        path(rrect([], 0, 0, W, tb, 6 * u), ink);
        path(poly([], [[W / 2 - 5 * u, tb - 0.2 * u], [W / 2 + 5 * u, tb - 0.2 * u], [W / 2, tb + gap * 0.8]]), ink);
        putText(items, T, W / 2, 2.5 * u, onColor);
      }
      if (B) {
        y = y0 + box + gap;
        path(rrect([], 0, y, W, bb, 6 * u), ink);
        path(poly([], [[W / 2 - 5 * u, y + 0.2 * u], [W / 2, y - gap * 0.8], [W / 2 + 5 * u, y + 0.2 * u]]), ink);
        putText(items, B, W / 2, y + 2.5 * u, onColor);
      }
      return { w: W, h: H, items: items };
    }

    if (frame.id === 'ribbon') {
      m = 1.6 * u; T = text(top, 88 * u); B = text(bottom, 78 * u);
      var side = 7 * u, t3 = T ? T.h + 2 * u : 0, body = Q + m * 2, bandH = (B ? B.h : 0) + 4.5 * u, fold = 4 * u, x0 = side;
      if (!B) { bandH = 0; fold = 0; side = 0; x0 = 0; }
      W = body + side * 2; H = body + t3 + (B ? bandH + fold - 2 * u : 0);
      path(rrect([], x0, 0, body, body + t3 + (B ? bandH * 0.6 : 0), B ? [5 * u, 5 * u, 0, 0] : 5 * u), ink);
      path(rrect([], x0 + m, m, Q, Q + t3, 3.6 * u), bg);
      if (T) putText(items, T, W / 2, m + 2.5 * u, onBg);
      qrItems(items, qr, st, logo, x0 + m + quiet, m + t3 + quiet);
      if (B) {
        y = m + t3 + Q;
        var dk = U.mix(ink, '#000000', 0.35), e = 2 * u;
        // Hai đuôi ruy băng, nếp gấp rồi đến dải chính.
        path(poly([], [[0, y + fold], [x0 + e * 3, y + fold], [x0 + e * 3, y + fold + bandH], [0, y + fold + bandH], [e * 1.6, y + fold + bandH / 2]]), U.mix(ink, '#000000', 0.14));
        path(poly([], [[W, y + fold], [W - x0 - e * 3, y + fold], [W - x0 - e * 3, y + fold + bandH], [W, y + fold + bandH], [W - e * 1.6, y + fold + bandH / 2]]), U.mix(ink, '#000000', 0.14));
        path(poly([], [[x0 - e, y + bandH], [x0 + e * 3, y + bandH], [x0 + e * 3, y + bandH + fold]]), dk);
        path(poly([], [[W - x0 + e, y + bandH], [W - x0 - e * 3, y + bandH], [W - x0 - e * 3, y + bandH + fold]]), dk);
        path(rrect([], x0 - e, y, body + e * 2, bandH, 0), ink);
        putText(items, B, W / 2, y + 2.25 * u, onColor);
        H = y + fold + bandH;
      }
      return { w: W, h: H, items: items };
    }

    // panel, ticket, badge: nền màu bao quanh ô QR
    m = 5 * u;
    T = text(top, 90 * u); B = text(bottom, 90 * u);
    var badge = frame.id === 'badge', ticket = frame.id === 'ticket';
    var head = badge ? 11 * u : m, tH2 = T ? T.h + 3 * u : 0, bH2 = B ? B.h + 5 * u : m;
    if (ticket && B) bH2 = B.h + 11 * u;
    W = Q + m * 2; H = head + tH2 + Q + bH2;
    var shell = rrect([], 0, 0, W, H, 7 * u);
    if (badge) rrect(shell, W / 2 - 11 * u, 4 * u, 22 * u, 4 * u, 2 * u); // lỗ xỏ dây
    y = head + tH2;
    if (ticket && B) {
      var ny = y + Q + 4.5 * u, nr = 3.6 * u;
      // Khoét hai bên mép vé bằng nửa hình tròn.
      shell = [];
      var k7 = 7 * u, qq = 1 - K;
      shell.push(['M', k7, 0], ['L', W - k7, 0], ['C', W - k7 * qq, 0, W, k7 * qq, W, k7], ['L', W, ny - nr],
        ['C', W - nr * K, ny - nr, W - nr, ny - nr * K, W - nr, ny], ['C', W - nr, ny + nr * K, W - nr * K, ny + nr, W, ny + nr],
        ['L', W, H - k7], ['C', W, H - k7 * qq, W - k7 * qq, H, W - k7, H], ['L', k7, H], ['C', k7 * qq, H, 0, H - k7 * qq, 0, H - k7], ['L', 0, ny + nr],
        ['C', nr * K, ny + nr, nr, ny + nr * K, nr, ny], ['C', nr, ny - nr * K, nr * K, ny - nr, 0, ny - nr], ['L', 0, k7], ['C', 0, k7 * qq, k7 * qq, 0, k7, 0], ['Z']);
    }
    path(shell, ink);
    if (ticket && B) {
      var dash = [], dx = 6.5 * u, dw = 3 * u, cnt = Math.floor((W - 2 * dx + 2 * u) / (dw + 2 * u)), start = (W - (cnt * (dw + 2 * u) - 2 * u)) / 2;
      for (var i = 0; i < cnt; i++) rrect(dash, start + i * (dw + 2 * u), ny - 0.4 * u, dw, 0.8 * u, 0.4 * u);
      path(dash, U.mix(onColor, ink, 0.25));
    }
    if (T) putText(items, T, W / 2, head - 0.5 * u, onColor);
    path(rrect([], m, y, Q, Q, 3.5 * u), bg);
    qrItems(items, qr, st, logo, m + quiet, y + quiet);
    if (B) putText(items, B, W / 2, y + Q + (ticket ? 8.5 * u : 2.2 * u), onColor);
    return { w: W, h: H, items: items };
  }

  /* ---------- Vẽ ra SVG ---------- */
  function f3(x) { return String(Math.round(x * 1000) / 1000); }
  function pathData(cmds) {
    return cmds.map(function (c) { return c[0] + c.slice(1).map(f3).join(' '); }).join('');
  }
  /** opts: { width: px, embedFonts: bool, title } */
  function toSvg(scene, opts) {
    opts = opts || {};
    var body = '', fonts = {}, hpx = opts.width ? Math.round(opts.width * scene.h / scene.w) : null;
    scene.items.forEach(function (it) {
      if (it.t === 'path') {
        if (it.cmds.length) body += '<path fill="' + it.fill + '" fill-rule="evenodd" d="' + pathData(it.cmds) + '"/>';
      } else if (it.t === 'image') {
        body += '<image x="' + f3(it.x) + '" y="' + f3(it.y) + '" width="' + f3(it.w) + '" height="' + f3(it.h) + '" href="' + it.url + '" xlink:href="' + it.url + '"/>';
      } else {
        fonts[it.font.id] = it.font;
        body += '<text x="' + f3(it.x) + '" y="' + f3(it.y) + '" font-size="' + f3(it.size) + '" font-weight="' + it.font.weight + '" font-family="\'' + it.font.family + '\', \'Be Vietnam Pro\', Arial, sans-serif" text-anchor="middle" fill="' + it.fill + '">' + U.escapeXml(it.text) + '</text>';
      }
    });
    var css = '';
    if (opts.embedFonts) {
      Object.keys(fonts).forEach(function (id) {
        var f = fonts[id];
        [[f.latin, LATIN], [f.vietnamese, VIET]].forEach(function (x) {
          css += "@font-face{font-family:'" + f.family + "';font-weight:" + f.weight + ';src:url(data:font/woff2;base64,' + x[0] + ") format('woff2');unicode-range:" + x[1] + '}';
        });
      });
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ' + f3(scene.w) + ' ' + f3(scene.h) + '"' +
      (hpx ? ' width="' + opts.width + '" height="' + hpx + '"' : '') + '>' +
      (opts.title ? '<title>' + U.escapeXml(opts.title) + '</title>' : '') + (css ? '<style>' + css + '</style>' : '') + body + '</svg>';
  }

  /* ---------- Vẽ ra canvas ---------- */
  /** matte: màu lót dưới cùng (dùng cho JPEG và khi quét thử). */
  function toCanvas(scene, width, matte) {
    var cv = document.createElement('canvas'), ctx, k = width / scene.w, off = 0;
    cv.width = width;
    cv.height = Math.round(width * scene.h / scene.w);
    ctx = cv.getContext('2d');
    if (matte) { ctx.fillStyle = matte; ctx.fillRect(0, 0, cv.width, cv.height); }
    if (scene.plain && Math.floor(k) >= 1 && Math.floor(k) / k > 0.8) {
      // Mã không khung: căn mỗi ô vào số pixel nguyên để cạnh thật nét; phần dư cộng vào vùng trống.
      k = Math.floor(k);
      off = Math.floor((width - k * scene.w) / 2);
      if (scene.bg) { ctx.fillStyle = scene.bg; ctx.fillRect(0, 0, cv.width, cv.height); }
    }
    ctx.setTransform(k, 0, 0, k, off, off);
    ctx.imageSmoothingQuality = 'high';
    scene.items.forEach(function (it) {
      if (it.t === 'path') {
        ctx.fillStyle = it.fill;
        ctx.fill(new Path2D(pathData(it.cmds)), 'evenodd');
      } else if (it.t === 'image') {
        ctx.drawImage(it.img, it.x, it.y, it.w, it.h);
      } else {
        // Vẽ chữ ở cỡ pixel thật để nét trên mọi trình duyệt.
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, off, off);
        ctx.font = cssFont(it.font, it.size * k);
        ctx.textAlign = 'center';
        ctx.fillStyle = it.fill;
        ctx.fillText(it.text, it.x * k, it.y * k);
        ctx.restore();
      }
    });
    return cv;
  }

  /* ---------- Độ tương phản ---------- */
  /** level: ok | warn | bad */
  function checkColors(st) {
    var bg = st.bg, list = [['Màu điểm', st.fg]], level = 'ok', msg = '';
    if (st.eyeColors) list.push(['Màu viền góc', st.eyeFrameColor], ['Màu tâm góc', st.eyeBallColor]);
    list.forEach(function (c) {
      var r = U.contrast(c[1], bg), lv = 'ok', s = '';
      if (U.luminance(c[1]) >= U.luminance(bg)) { lv = 'bad'; s = c[0] + ' đang sáng hơn nền; nhiều ứng dụng không đọc được mã đảo màu.'; }
      else if (r < 3) { lv = 'bad'; s = c[0] + ' quá gần màu nền (tương phản ' + r.toFixed(1).replace('.', ',') + ':1), mã sẽ khó quét.'; }
      else if (r < 4.5) { lv = 'warn'; s = c[0] + ' hơi nhạt so với nền (tương phản ' + r.toFixed(1).replace('.', ',') + ':1), nên chọn đậm hơn.'; }
      if (lv === 'bad' && level !== 'bad' || lv === 'warn' && level === 'ok') { level = lv; msg = s; }
    });
    if (level === 'ok' && st.transparent && st.frame === 'none') { level = 'warn'; msg = 'Nền trong suốt: hãy đặt mã trên nền sáng, trơn để quét được.'; }
    return { level: level, message: msg, ratio: U.contrast(st.fg, bg), fixable: level !== 'ok' && !/trong suốt/.test(msg) };
  }
  /** Giữ tông màu, chỉ làm đậm điểm và làm sáng nền tới khi đủ tương phản. */
  function fixColors(st) {
    if (U.luminance(st.fg) > U.luminance(st.bg)) { var x = st.fg; st.fg = st.bg; st.bg = x; }
    while (U.luminance(st.bg) < 0.55) st.bg = U.mix(st.bg, '#ffffff', 0.15);
    ['fg', 'eyeFrameColor', 'eyeBallColor'].forEach(function (k) {
      for (var i = 0; i < 40 && (U.contrast(st[k], st.bg) < 5 || U.luminance(st[k]) > U.luminance(st.bg)); i++) st[k] = U.mix(st[k], '#000000', 0.12);
    });
  }

  /* ---------- Hình minh họa cho các nút chọn kiểu ---------- */
  var SAMPLE = ['1101', '0111', '1010', '1011'];
  function dotIcon(id) {
    var p = [], st = { dot: id, dotScale: 1 };
    drawDots(p, 4, function (r, c) { return !!SAMPLE[r] && SAMPLE[r][c] === '1'; }, st, 0, 0);
    return '<svg viewBox="-0.2 -0.2 4.4 4.4" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="' + pathData(p) + '"/></svg>';
  }
  function eyeIcon(kind, id) {
    var p = [];
    if (kind === 'frame') drawEyeFrame(p, id, 0, 0, 0); else drawEyeBall(p, id, 2, 2, 0);
    return '<svg viewBox="' + (kind === 'frame' ? '-0.4 -0.4 7.8 7.8' : '1.2 1.2 4.6 4.6') + '" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="' + pathData(p) + '"/></svg>';
  }

  return {
    DOTS: DOTS, EYE_FRAMES: EYE_FRAMES, EYE_BALLS: EYE_BALLS, FRAMES: FRAMES, PRESETS: PRESETS,
    defaults: defaults, compose: compose, ensureFont: ensureFont, loadImage: loadImage,
    textWidth: textWidth, pathData: pathData, toSvg: toSvg, toCanvas: toCanvas, checkColors: checkColors, fixColors: fixColors, dotIcon: dotIcon, eyeIcon: eyeIcon
  };
})();
