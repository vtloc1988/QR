/**
 * Thiệp mời: mẫu trang trí, dàn chữ và mã QR trên thiệp, dữ liệu rút gọn cho trang thiệp online.
 * Dùng chung cho index.html (tạo thiệp) và thiep.html (khách xem thiệp).
 *
 * card: { tpl, tone, heading, name, host, guest, start, end, place, note, phone, mode }
 * start / end có dạng YYYYMMDDHHmm, là giờ địa phương nơi tổ chức.
 */
window.QRApp = window.QRApp || {};
QRApp.invite = (function () {
  'use strict';
  var U = QRApp.utils, K = 0.5523;

  var TEMPLATES = [
    { id: 'formal', name: 'Trang trọng', tone: 'blue', head: 'lora', text: 'beviet-reg', bold: 'beviet', title: 'lora', upper: true },
    { id: 'modern', name: 'Hiện đại', tone: 'blue', head: 'montserrat', text: 'beviet-reg', bold: 'beviet', title: 'montserrat', upper: true },
    { id: 'floral', name: 'Hoa lá', tone: 'green', head: 'pacifico', text: 'beviet-reg', bold: 'beviet', title: 'lora' },
    { id: 'party', name: 'Vui tươi', tone: 'purple', head: 'baloo', text: 'beviet-reg', bold: 'beviet', title: 'baloo' },
    { id: 'spring', name: 'Ngày xuân', tone: 'red', head: 'pacifico', text: 'beviet-reg', bold: 'beviet', title: 'lora' }
  ];
  var TONES = {
    blue: { name: 'Xanh dương', deep: '#12336b', accent: '#0b4fc4', soft: '#dbe7fb' },
    red: { name: 'Đỏ', deep: '#8f1019', accent: '#c0222c', soft: '#fbe0e0' },
    green: { name: 'Xanh lá', deep: '#1d4a35', accent: '#2f7a55', soft: '#dcefe4' },
    purple: { name: 'Tím', deep: '#4a2170', accent: '#7a3bb0', soft: '#ece0f7' },
    pink: { name: 'Hồng', deep: '#7d1f4b', accent: '#c2417c', soft: '#fbe1ec' },
    brown: { name: 'Nâu vàng', deep: '#553411', accent: '#93621d', soft: '#f4e7d0' }
  };
  var GOLD = '#b98a2f', PALE_GOLD = '#f6d47a';
  var MODES = {
    web: 'Quét mã để xem thiệp và chỉ đường', calendar: 'Quét mã để lưu vào lịch',
    text: 'Quét mã để đọc thư mời', link: 'Quét mã để xem chi tiết'
  };

  function tpl(id) { return TEMPLATES.filter(function (t) { return t.id === id; })[0] || TEMPLATES[0]; }
  function tone(card) { return TONES[card.tone] || TONES[tpl(card.tpl).tone]; }

  /* ---------- Nội dung chữ ---------- */
  var DAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
  function toDate(s) {
    var m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)$/.exec(s || '');
    return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : null;
  }
  function stamp(d) { return '' + d.getFullYear() + U.pad(d.getMonth() + 1) + U.pad(d.getDate()) + U.pad(d.getHours()) + U.pad(d.getMinutes()); }
  function hm(d) { return U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()); }
  function dayText(d) { return DAYS[d.getDay()] + ', ngày ' + d.getDate() + ' tháng ' + (d.getMonth() + 1) + ' năm ' + d.getFullYear(); }
  /** { time, date } để hiển thị. */
  function when(card) {
    var a = toDate(card.start), b = toDate(card.end);
    if (!a) return { time: '', date: '' };
    if (b && card.start.slice(0, 8) !== card.end.slice(0, 8)) {
      return { time: hm(a) + ', ' + dayText(a), date: 'đến ' + hm(b) + ', ' + dayText(b) };
    }
    return { time: hm(a) + (b ? ' – ' + hm(b) : ''), date: dayText(a) };
  }
  function plainText(card) {
    var w = when(card), L = [(card.heading || 'Thư mời').toLocaleUpperCase('vi')];
    if (card.host) L.push(card.host);
    L.push('Trân trọng kính mời ' + (card.guest || 'quý vị') + ' đến dự: ' + card.name);
    if (w.time) L.push('Thời gian: ' + w.time + (/^đến/.test(w.date) ? ' ' : ', ') + w.date);
    if (card.place) L.push('Địa điểm: ' + card.place);
    if (card.note) L.push(card.note);
    if (card.phone) L.push('Liên hệ: ' + card.phone);
    return L.join('\n');
  }
  /** Sự kiện lịch. utc = true: ghi theo giờ quốc tế (mã QR); false: giờ tại nơi tổ chức (tệp .ics). */
  function ics(card, utc) {
    function esc(s) { return String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1'); }
    function at(d) { return utc ? d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '') : stamp(d).replace(/^(\d{8})(\d{4})$/, '$1T$200'); }
    var a = toDate(card.start), b = toDate(card.end) || new Date(a.getTime() + 2 * 3600000), d = [];
    if (card.host) d.push(card.host + ' trân trọng kính mời ' + (card.guest || 'quý vị') + '.');
    if (card.note) d.push(card.note);
    if (card.phone) d.push('Liên hệ: ' + card.phone);
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0'];
    if (!utc) L.push('PRODID:-//QR Code Generator//VI');
    L.push('BEGIN:VEVENT');
    if (!utc) L.push('UID:' + card.start + '-' + U.safeFileName(card.name) + '@qr-code-generator', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''));
    L.push('SUMMARY:' + esc(card.name), 'DTSTART:' + at(a), 'DTEND:' + at(b));
    if (card.place) L.push('LOCATION:' + esc(card.place));
    if (d.length) L.push('DESCRIPTION:' + esc(d.join('\n')));
    L.push('END:VEVENT', 'END:VCALENDAR');
    return L.join('\r\n');
  }

  /* ---------- Rút gọn dữ liệu cho đường dẫn ---------- */
  // Mỗi chữ cái tiếng Việt chỉ chiếm 1 byte (UTF-8 cần 2–3 byte) để mã QR thoáng và dễ quét hơn.
  var LETTERS = 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ';
  LETTERS += LETTERS.toUpperCase();
  var CODE = {}, CHAR = {};
  LETTERS.split('').forEach(function (c, i) { var k = i < 128 ? 128 + i : i - 127; CODE[c] = k; CHAR[k] = c; });
  '–“”’…'.split('').forEach(function (c, i) { CODE[c] = 11 + i; CHAR[11 + i] = c; });
  var SEP = 30, ESC = 31, KEYS = ['heading', 'name', 'host', 'guest', 'start', 'end', 'place', 'note', 'phone'];

  function encode(card) {
    var out = [];
    out.push(TEMPLATES.indexOf(tpl(card.tpl)) + 65, Object.keys(TONES).indexOf(card.tone) + 66);
    KEYS.forEach(function (k) {
      out.push(SEP);
      Array.from(String(card[k] || '').normalize('NFC').replace(/\r\n?/g, '\n')).forEach(function (c) {
        var p = c.codePointAt(0);
        if (CODE[c]) out.push(CODE[c]);
        else if ((p >= 32 && p < 127) || p === 10) out.push(p);
        else if (p > 127) out.push(ESC, p >> 16, (p >> 8) & 255, p & 255);
      });
    });
    while (out[out.length - 1] === SEP) out.pop();
    return btoa(String.fromCharCode.apply(null, out)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  /** Trả về card, hoặc null nếu đường dẫn hỏng. */
  function decode(s) {
    var b;
    try { b = atob(String(s).replace(/-/g, '+').replace(/_/g, '/')); } catch (e) { return null; }
    if (b.length < 4 || b.charCodeAt(2) !== SEP || !TEMPLATES[b.charCodeAt(0) - 65]) return null;
    var card = { tpl: TEMPLATES[b.charCodeAt(0) - 65].id, tone: Object.keys(TONES)[b.charCodeAt(1) - 66] || '', mode: 'web' }, field = -1, buf = '';
    for (var i = 2; i <= b.length; i++) {
      var k = i < b.length ? b.charCodeAt(i) : SEP;
      if (k === SEP) { if (field >= 0 && KEYS[field]) card[KEYS[field]] = buf; field++; buf = ''; }
      else if (k === ESC) {
        var p = (b.charCodeAt(i + 1) << 16) | (b.charCodeAt(i + 2) << 8) | b.charCodeAt(i + 3);
        if (!(p <= 0x10ffff)) return null;
        buf += String.fromCodePoint(p); i += 3;
      } else buf += CHAR[k] || String.fromCharCode(k);
    }
    KEYS.forEach(function (x) { card[x] = card[x] || ''; });
    return card.name ? card : null;
  }

  /* ---------- Trang trí ---------- */
  function rect(x, y, w, h) { return [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']]; }
  function ellipse(x, y, a, b) {
    var i = a * K, j = b * K;
    return [['M', x - a, y], ['C', x - a, y - j, x - i, y - b, x, y - b], ['C', x + i, y - b, x + a, y - j, x + a, y], ['C', x + a, y + j, x + i, y + b, x, y + b], ['C', x - i, y + b, x - a, y + j, x - a, y], ['Z']];
  }
  function poly(p) { return p.map(function (a, i) { return [i ? 'L' : 'M', a[0], a[1]]; }).concat([['Z']]); }
  function outlineRect(x, y, w, h, t) { return rect(x, y, w, h).concat(rect(x + t, y + t, w - 2 * t, h - 2 * t)); }
  function leaf(x, y, ang, len, wid) {
    var c = Math.cos(ang), s = Math.sin(ang);
    function P(a, b) { return [x + a * c - b * s, y + a * s + b * c]; }
    var t = P(len, 0);
    return [['M', x, y], ['C'].concat(P(len * 0.25, wid), P(len * 0.7, wid * 0.85), t), ['C'].concat(P(len * 0.7, -wid * 0.85), P(len * 0.25, -wid), [x, y]), ['Z']];
  }

  /**
   * Hình trang trí cho thiệp khổ W × H (đơn vị: W = 100). Trả về mảng { cmds, fill }.
   * Mọi hình đều nằm gọn trong khổ thiệp.
   */
  function art(card, W, H) {
    var t = tpl(card.tpl), c = tone(card), out = [];
    function add(cmds, fill) { out.push({ t: 'path', cmds: cmds, fill: fill }); }

    /** Cành cong ôm một góc thiệp. flip: [đảo ngang, đảo dọc]. */
    function branch(flip, size, stem, leaves, petal, core) {
      function X(x) { return flip[0] ? W - x : x; }
      function Y(y) { return flip[1] ? H - y : y; }
      function pt(k) { var a = 1 - k, e = 4.5; return [a * a * e + 2 * a * k * e + k * k * size, a * a * size + 2 * a * k * e + k * k * e]; }
      var a = [], b = [], i, k;
      for (i = 0; i <= 24; i++) {
        k = i / 24;
        var p = pt(k), q = pt(Math.min(1, k + 0.01)), r = pt(Math.max(0, k - 0.01)), dx = q[0] - r[0], dy = q[1] - r[1], l = Math.sqrt(dx * dx + dy * dy), th = 0.16 + 0.3 * Math.sin(Math.PI * k);
        a.push([X(p[0] - dy / l * th), Y(p[1] + dx / l * th)]); b.unshift([X(p[0] + dy / l * th), Y(p[1] - dx / l * th)]);
      }
      add(poly(a.concat(b)), stem);
      if (leaves) for (i = 0; i < 17; i++) {
        k = 0.02 + i / 16 * 0.96;
        var o = pt(k), dir = (k < 0.5 ? -Math.PI / 2 : 0) + (k < 0.5 ? k : k - 1) * 0.9, side = i % 2 ? 1 : -1, back = k < 0.5 ? Math.PI : 0;
        var ang = (k < 0.5 ? dir + back : dir) + side * 0.75, len = 5 + 4.2 * Math.sin(Math.PI * k);
        // Lá phía mép thiệp ngắn hơn để không tràn ra ngoài.
        var ex = o[0] + Math.cos(ang) * len, ey = o[1] + Math.sin(ang) * len;
        while (len > 2 && (ex < 0.8 || ey < 0.8)) { len *= 0.85; ex = o[0] + Math.cos(ang) * len; ey = o[1] + Math.sin(ang) * len; }
        add(leaf(o[0], o[1], ang, len, len * 0.24).map(function (m) { return m.map(function (v, n) { return n ? (n % 2 ? X(v) : Y(v)) : v; }); }), leaves[i % leaves.length]);
      }
      [[0.5, 3.6], [0.36, 2.6], [0.65, 2.8], [0.2, 1.7], [0.83, 1.8]].concat(leaves ? [] : [[0.07, 1.5], [0.95, 1.4]]).forEach(function (f, n) {
        var o = pt(f[0]), r = f[1], x = X(Math.max(o[0] + (n % 2 ? 1 : 0.4), r * 1.5)), y = Y(Math.max(o[1] + (n % 2 ? 0.4 : 1), r * 1.5));
        for (var j = 0; j < 5; j++) { var g = j * Math.PI * 0.4 + n; add(ellipse(x + Math.cos(g) * r * 0.62, y + Math.sin(g) * r * 0.62, r * 0.56, r * 0.56), petal); }
        add(ellipse(x, y, r * 0.34, r * 0.34), core);
      });
    }

    if (t.id === 'spring') {
      add(rect(0, 0, W, H), c.deep);
      add(outlineRect(4, 4, W - 8, H - 8, 0.45), PALE_GOLD);
      add(outlineRect(5.6, 5.6, W - 11.2, H - 11.2, 0.2), PALE_GOLD);
      // Che viền ở hai góc rồi vẽ cành hoa để hoa nổi lên trên.
      add(rect(2, 2, 30, 30), c.deep); add(rect(W - 32, H - 32, 30, 30), c.deep);
      branch([0, 0], 36, '#d9a441', null, PALE_GOLD, '#c25a12');
      branch([1, 1], 36, '#d9a441', null, PALE_GOLD, '#c25a12');
      return out;
    }
    add(rect(0, 0, W, H), '#ffffff');
    if (t.id === 'formal') {
      add(outlineRect(4.5, 4.5, W - 9, H - 9, 0.7), c.deep);
      add(outlineRect(6.6, 6.6, W - 13.2, H - 13.2, 0.25), GOLD);
      [[6.7, 6.7], [W - 6.7, 6.7], [6.7, H - 6.7], [W - 6.7, H - 6.7]].forEach(function (p) {
        add(rect(p[0] - 3.4, p[1] - 3.4, 6.8, 6.8), '#ffffff');
        add(outlineRect(p[0] - 2.6, p[1] - 2.6, 5.2, 5.2, 0.45), c.deep);
        add(poly([[p[0], p[1] - 1.5], [p[0] + 1.5, p[1]], [p[0], p[1] + 1.5], [p[0] - 1.5, p[1]]]), GOLD);
      });
    } else if (t.id === 'modern') {
      add(poly([[0, 0], [W, 0], [W, 36], [0, 44]]), c.accent);
      [[26, 20], [14, 8]].forEach(function (r) {
        var a = r[0], b = r[1];
        add([['M', W - a, 0], ['C', W - a, a * K, W - a * K, a, W, a], ['L', W, b], ['C', W - b * K, b, W - b, b * K, W - b, 0], ['Z']], c.deep);
      });
      for (var i = 0; i < 5; i++) for (var j = 0; j < 4; j++) add(ellipse(6 + i * 3.2, 6 + j * 3.2, 0.55, 0.55), c.soft);
      add(rect(0, H - 3, W, 3), c.accent);
    } else if (t.id === 'floral') {
      var g = [c.accent, U.mix(c.accent, '#ffffff', 0.35), c.deep];
      branch([0, 0], 44, c.deep, g, '#e58aa2', '#f4c95d');
      branch([1, 1], 27, c.deep, g, '#e58aa2', '#f4c95d');
    } else {
      var P = [c.accent, '#f2a516', '#e2506a', '#1f9d8b', '#3b82e0'];
      var line = [], back = [];
      for (var s = 0; s <= 20; s++) { var x = W * s / 20, y = 3 + 6.5 * Math.sin(Math.PI * s / 20); line.push([x, y]); back.unshift([x, y + 0.5]); }
      add(poly(line.concat(back)), c.deep);
      for (var f = 0; f < 10; f++) {
        var x0 = f * 10 + 1, x1 = x0 + 8, y0 = 3.3 + 6.5 * Math.sin(Math.PI * x0 / 100), y1 = 3.3 + 6.5 * Math.sin(Math.PI * x1 / 100);
        add(poly([[x0, y0], [x1, y1], [(x0 + x1) / 2, Math.max(y0, y1) + 8]]), P[f % 5]);
      }
      var seed = 7;
      function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
      for (var n = 0; n < 46; n++) {
        var cx = n % 2 ? 2.5 + rnd() * 7 : W - 2.5 - rnd() * 7, cy = 24 + rnd() * (H - 62), r = 0.6 + rnd() * 0.6, q = rnd() * 3;
        if (n % 3) add(poly([0, 1, 2, 3].map(function (m) { var a = q + m * Math.PI / 2 + (m % 2 ? 0.5 : 0); return [cx + Math.cos(a) * r * 1.2, cy + Math.sin(a) * r * 1.2]; })), P[n % 5]);
        else add(ellipse(cx, cy, r * 0.8, r * 0.8), P[n % 5]);
      }
      [[10, H - 27, 0], [20, H - 20, 1], [W - 10, H - 28, 2], [W - 20, H - 20, 3]].forEach(function (b) {
        add(poly([[b[0] - 0.12, b[1] + 7], [b[0] + 0.12, b[1] + 7], [b[0] + 0.12, H - 2], [b[0] - 0.12, H - 2]]), '#8a94a6');
        add(poly([[b[0], b[1] + 6.4], [b[0] + 1.2, b[1] + 8.2], [b[0] - 1.2, b[1] + 8.2]]), P[b[2]]);
        add(ellipse(b[0], b[1], 5.6, 7), P[b[2]]);
        add(ellipse(b[0] - 2, b[1] - 2.6, 0.9, 1.7), U.mix(P[b[2]], '#ffffff', 0.55));
      });
    }
    return out;
  }
  /** Màu chữ theo mẫu, dùng cho cả thiệp in và thiệp online. */
  function colors(card) {
    var c = tone(card), id = tpl(card.tpl).id;
    if (id === 'spring') return { host: '#fff3d6', head: PALE_GOLD, text: '#fff3d6', title: PALE_GOLD, muted: '#f3dcc0', line: PALE_GOLD };
    if (id === 'modern') return { host: '#ffffff', head: '#ffffff', text: '#22304a', title: c.accent, muted: '#56637a', line: c.accent };
    return { host: c.deep, head: id === 'formal' ? c.deep : c.accent, text: '#22304a', title: c.deep, muted: '#56637a', line: id === 'formal' ? GOLD : c.accent };
  }

  /* ---------- Dàn thiệp in ---------- */
  function fontsOf(card) { var t = tpl(card.tpl); return [t.head, t.text, t.bold, t.title]; }

  /** Dựng bản vẽ thiệp có mã QR. tools do qr-customizer cung cấp: { fonts, measure, qrItems, rrect }. */
  function scene(card, qr, st, tools) {
    var t = tpl(card.tpl), c = colors(card), Q = qr.size + Math.max(4, st.quiet) * 2, S = 34, u = Q / S, W = 100, H = 141.42, items = [], w = when(card);
    var F = tools.fonts;
    items = art(card, W, H).map(function (it) { return { t: 'path', fill: it.fill, cmds: up(it.cmds) }; });
    function up(cmds) { return cmds.map(function (m) { return m.map(function (v, i) { return i ? v * u : v; }); }); }

    /** Ngắt dòng theo bề ngang, thu nhỏ chữ nếu vượt số dòng cho phép. */
    function block(text, font, size, maxW, maxLines, fill, gap) {
      var f = F[font], lines;
      function wrap(limit) {
        lines = [];
        String(text).split('\n').forEach(function (para) {
          var cur = '';
          para.trim().split(/\s+/).forEach(function (word) {
            var next = cur ? cur + ' ' + word : word;
            if (cur && tools.measure(next, f) * size > limit) { lines.push(cur); cur = word; } else cur = next;
          });
          if (cur) lines.push(cur);
        });
        return lines;
      }
      for (;; size *= 0.94) {
        wrap(maxW);
        var wide = Math.max.apply(null, lines.map(function (l) { return tools.measure(l, f) * size; }).concat(0));
        if ((lines.length <= maxLines && wide <= maxW) || size < 1.2) break;
      }
      // Chia các dòng cho cân, tránh dòng cuối chỉ còn một chữ.
      var count = lines.length;
      if (count > 1) {
        for (var limit = maxW; limit > maxW * 0.4 && wrap(limit).length <= count; limit -= maxW * 0.02);
        wrap(limit + maxW * 0.02);
      }
      return { lines: lines, font: f, size: size, fill: fill, gap: gap || 0, lh: size * f.lineHeight };
    }
    function height(list, k) { return list.reduce(function (a, b) { return a + (b.gap + (b.h || b.lines.length * b.lh)) * k; }, 0); }
    function draw(list, top, room) {
      var k = Math.min(1, room / height(list, 1)), y = top + Math.max(0, (room - height(list, k)) / 2);
      list.forEach(function (b) {
        y += b.gap * k;
        if (b.draw) { b.draw(y, k); y += b.h * k; return; }
        b.lines.forEach(function (line) {
          items.push({ t: 'text', text: line, x: W / 2 * u, y: (y + b.lh * k / 2 + b.size * k * 0.35) * u, size: b.size * k * u, font: b.font, fill: b.fill });
          y += b.lh * k;
        });
      });
    }
    function divider(width) {
      return { h: 2.4, gap: 1.6, draw: function (y, k) {
        var m = y + 1.2 * k;
        items.push({ t: 'path', fill: c.line, cmds: up(rect(W / 2 - width, m - 0.12, width - 2.6, 0.24).concat(rect(W / 2 + 2.6, m - 0.12, width - 2.6, 0.24), poly([[W / 2, m - 1.1], [W / 2 + 1.1, m], [W / 2, m + 1.1], [W / 2 - 1.1, m]]))) });
      } };
    }

    // Phần đầu: đơn vị mời và tiêu đề
    var heading = card.heading || 'Thư mời';
    if (t.upper) heading = heading.toLocaleUpperCase('vi');
    var top = { formal: 12, modern: 5, floral: 14, party: 18, spring: 14 }[t.id], headH = { formal: 25, modern: 31, floral: 25, party: 22, spring: 24 }[t.id];
    var headW = { formal: 76, modern: 60, floral: 62, party: 76, spring: 60 }[t.id], head = [];
    if (card.host) head.push(block(card.host, t.bold, 3.5, headW, 2, c.host));
    head.push(block(heading, t.head, { formal: 9.4, modern: 9.6, floral: 10.6, party: 10.4, spring: 11 }[t.id], headW, 1, c.head, card.host ? 1.2 : 0));
    if (t.id === 'formal') head.push(divider(17));
    draw(head, top, headH);

    // Phần cuối: mã QR, lời nhắc quét, liên hệ
    var foot = [block(MODES[card.mode] || MODES.link, t.text, 3, 62, 1, c.muted, 1.4)];
    if (card.phone) foot.push(block('Liên hệ: ' + card.phone, t.bold, 3.1, 62, 1, c.text, 0.4));
    var bottom = { formal: 9.5, modern: 7, floral: 7, party: 5, spring: 9 }[t.id], footH = height(foot, 1), qy = H - bottom - footH - S, qx = (W - S) / 2;
    items.push({ t: 'path', fill: c.line, cmds: tools.rrect([], (qx - 0.5) * u, (qy - 0.5) * u, (S + 1) * u, (S + 1) * u, 2.3 * u) });
    items.push({ t: 'path', fill: st.bg, cmds: tools.rrect([], qx * u, qy * u, S * u, S * u, 1.8 * u) });
    tools.qrItems(items, qx * u + Math.max(4, st.quiet), qy * u + Math.max(4, st.quiet));
    draw(foot, qy + S, footH + 0.01);

    // Phần giữa: lời mời
    var body = [block('Trân trọng kính mời', t.text, 3.7, 78, 1, c.text)];
    if (card.guest) body.push(block(card.guest, t.bold, 5.4, 78, 2, c.text, 0.6));
    else body.push({ h: 5.4, gap: 1.4, draw: function (y, k) { // dòng chấm để viết tay tên khách
      var dots = [];
      for (var x = 24; x <= 76; x += 1.3) dots = dots.concat(ellipse(x, y + 4.4 * k, 0.17, 0.17));
      items.push({ t: 'path', fill: c.muted, cmds: up(dots) });
    } });
    body.push(block('đến dự', t.text, 3.7, 78, 1, c.text, 0.6));
    body.push(block(card.name, t.title, 6.8, 80, 3, c.title, 0.8));
    if (w.time) body.push(block(w.time, t.bold, w.time.length > 16 ? 3.7 : 4.8, 78, 1, c.text, 2), block(w.date, t.text, 3.7, 78, 1, c.text));
    if (card.place) body.push(block(card.place, t.bold, 3.7, 76, 2, c.text, 0.8));
    if (card.note) body.push(block(card.note, t.text, 3.1, 78, 4, c.muted, 1.4));
    var from = { formal: 38, modern: 45, floral: 40, party: 41, spring: 39 }[t.id];
    draw(body, from, qy - 2.5 - from);
    return { w: W * u, h: H * u, card: true, items: items };
  }

  return {
    TEMPLATES: TEMPLATES, TONES: TONES, tpl: tpl, tone: tone, colors: colors, art: art, when: when, toDate: toDate, stamp: stamp,
    plainText: plainText, ics: ics, encode: encode, decode: decode, fontsOf: fontsOf, scene: scene
  };
})();
