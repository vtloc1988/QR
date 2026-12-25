/**
 * Tạo ma trận QR theo chuẩn ISO/IEC 18004 (qua thư viện qrcode-generator)
 * và tính phần dữ liệu bị logo che để mã luôn còn đủ khả năng sửa lỗi.
 */
window.QRApp = window.QRApp || {};
QRApp.generator = (function () {
  'use strict';

  var LEVELS = ['L', 'M', 'Q', 'H'];
  /** Số từ mã sửa lỗi trong mỗi khối, theo phiên bản 1–40. */
  var ECC_PER_BLOCK = {
    L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    Q: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    H: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
  };
  /** Số khối sửa lỗi, theo phiên bản 1–40. */
  var BLOCKS = {
    L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    Q: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    H: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
  };
  /** Logo chỉ được dùng tối đa tỉ lệ này của khả năng sửa lỗi; phần còn lại dành cho bẩn, mờ, nhăn. */
  var MAX_DAMAGE = 0.6;

  /** Số ô dành cho dữ liệu (đã trừ các vùng chức năng). */
  function rawModules(v) {
    var r = (16 * v + 128) * v + 64;
    if (v >= 2) {
      var a = Math.floor(v / 7) + 2;
      r -= (25 * a - 10) * a - 55;
      if (v >= 7) r -= 36;
    }
    return r;
  }
  function dataCodewords(v, ec) {
    return Math.floor(rawModules(v) / 8) - ECC_PER_BLOCK[ec][v - 1] * BLOCKS[ec][v - 1];
  }

  function utf8(s) { return new TextEncoder().encode(s); }
  function modeOf(s) {
    if (/^\d+$/.test(s)) return 'Numeric';
    if (/^[0-9A-Z $%*+\-./:]+$/.test(s)) return 'Alphanumeric';
    return 'Byte';
  }
  function bitsNeeded(s, mode, v) {
    var g = v < 10 ? 0 : v < 27 ? 1 : 2;
    if (mode === 'Numeric') return 4 + [10, 12, 14][g] + Math.floor(s.length / 3) * 10 + [0, 4, 7][s.length % 3];
    if (mode === 'Alphanumeric') return 4 + [9, 11, 13][g] + Math.floor(s.length / 2) * 11 + (s.length % 2) * 6;
    return 4 + [8, 16, 16][g] + utf8(s).length * 8;
  }
  /** Phiên bản nhỏ nhất chứa đủ dữ liệu, hoặc 0 nếu quá dài. */
  function minVersion(s, ec) {
    var mode = modeOf(s);
    for (var v = 1; v <= 40; v++) if (bitsNeeded(s, mode, v) <= dataCodewords(v, ec) * 8) return v;
    return 0;
  }

  /* ---------- Bản đồ ô → khối sửa lỗi ---------- */
  function alignmentPositions(v) {
    if (v === 1) return [];
    var n = Math.floor(v / 7) + 2, size = v * 4 + 17;
    var step = v === 32 ? 26 : Math.ceil((size - 13) / (n * 2 - 2)) * 2;
    var out = [6];
    for (var p = size - 7; out.length < n; p -= step) out.splice(1, 0, p);
    return out;
  }
  function functionMask(v) {
    var n = v * 4 + 17, m = new Uint8Array(n * n);
    function box(r, c, h, w) {
      for (var i = r; i < r + h; i++) for (var j = c; j < c + w; j++) if (i >= 0 && j >= 0 && i < n && j < n) m[i * n + j] = 1;
    }
    box(0, 0, 9, 9); box(0, n - 8, 9, 8); box(n - 8, 0, 8, 9);
    box(6, 0, 1, n); box(0, 6, n, 1);
    var a = alignmentPositions(v);
    a.forEach(function (r, i) {
      a.forEach(function (c, j) {
        if ((i === 0 && j === 0) || (i === 0 && j === a.length - 1) || (i === a.length - 1 && j === 0)) return;
        box(r - 2, c - 2, 5, 5);
      });
    });
    if (v >= 7) { box(0, n - 11, 6, 3); box(n - 11, 0, 3, 6); }
    return m;
  }
  var cwCache = {};
  /** Với mỗi ô: chỉ số từ mã (codeword) nó thuộc về, hoặc -1. */
  function codewordMap(v) {
    if (cwCache[v]) return cwCache[v];
    var n = v * 4 + 17, fn = functionMask(v), map = new Int16Array(n * n).fill(-1), i = 0, total = Math.floor(rawModules(v) / 8) * 8;
    for (var right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var k = 0; k < n; k++) {
        for (var j = 0; j < 2; j++) {
          var c = right - j, up = ((right + 1) & 2) === 0, r = up ? n - 1 - k : k;
          if (!fn[r * n + c]) { if (i < total) map[r * n + c] = i >> 3; i++; }
        }
      }
    }
    cwCache[v] = map;
    return map;
  }
  /** Từ mã thứ i thuộc khối nào (dữ liệu được xếp xen kẽ giữa các khối). */
  function blockIndex(v, ec) {
    var nb = BLOCKS[ec][v - 1], ecc = ECC_PER_BLOCK[ec][v - 1], raw = Math.floor(rawModules(v) / 8);
    var shortBlocks = nb - raw % nb, shortData = Math.floor(raw / nb) - ecc, out = [], i, b;
    for (i = 0; i <= shortData; i++) for (b = 0; b < nb; b++) if (i < shortData || b >= shortBlocks) out.push(b);
    for (i = 0; i < ecc; i++) for (b = 0; b < nb; b++) out.push(b);
    return out;
  }

  /** Vùng ô bị xóa để đặt logo; cạnh luôn là số lẻ để logo nằm chính giữa. */
  function logoBox(n, frac, shape) {
    var side = Math.max(3, Math.round((frac * n - 1) / 2) * 2 + 1), from = (n - side) / 2;
    return {
      from: from, side: side, shape: shape,
      covers: function (r, c) {
        if (r < from || c < from || r >= from + side || c >= from + side) return false;
        if (shape !== 'circle') return true;
        var y = r + 0.5 - n / 2, x = c + 0.5 - n / 2;
        return Math.sqrt(x * x + y * y) <= side / 2 + 0.2;
      }
    };
  }
  /** Tỉ lệ khả năng sửa lỗi bị logo dùng mất, tính ở khối bị ảnh hưởng nặng nhất (0–1+). */
  function logoDamage(v, ec, box) {
    var n = v * 4 + 17, map = codewordMap(v), blocks = blockIndex(v, ec), seen = {}, hits = {}, worst = 0;
    for (var r = box.from; r < box.from + box.side; r++) {
      for (var c = box.from; c < box.from + box.side; c++) {
        var w = map[r * n + c];
        if (w < 0 || seen[w] || !box.covers(r, c)) continue;
        seen[w] = 1;
        var b = blocks[w];
        hits[b] = (hits[b] || 0) + 1;
        worst = Math.max(worst, hits[b]);
      }
    }
    return worst / Math.floor(ECC_PER_BLOCK[ec][v - 1] / 2);
  }

  function tooLong(text, ec) {
    var bytes = utf8(text).length, cap = dataCodewords(40, ec) - 3;
    var err = new Error('Nội dung quá dài: ' + bytes.toLocaleString('vi-VN') + ' byte, mức sửa lỗi ' + ec + ' chứa tối đa khoảng ' + cap.toLocaleString('vi-VN') +
      ' byte. Hãy rút gọn nội dung' + (ec === 'L' ? '' : ', chọn mức sửa lỗi thấp hơn') + ' hoặc đưa nội dung lên mạng rồi tạo mã từ đường dẫn.');
    err.code = 'TOO_LONG';
    return err;
  }

  function pickLevel(text, wanted, hasLogo) {
    if (LEVELS.indexOf(wanted) >= 0) return wanted;
    if (!hasLogo) return minVersion(text, 'M') ? 'M' : 'L';
    var h = minVersion(text, 'H'), q = minVersion(text, 'Q');
    if (h && h <= 25) return 'H';
    if (q && q <= 30) return 'Q';
    return h ? 'H' : q ? 'Q' : minVersion(text, 'M') ? 'M' : 'L';
  }

  /**
   * Tạo mã QR.
   * opts.ec: 'auto' | 'L' | 'M' | 'Q' | 'H';  opts.logo: { size: 0.1–0.3, shape: 'square' | 'circle' } hoặc null
   */
  function create(text, opts) {
    opts = opts || {};
    var ec = pickLevel(text, opts.ec, !!opts.logo), v = minVersion(text, ec), logo = null;
    if (!v) throw tooLong(text, ec);

    if (opts.logo) {
      // Tăng phiên bản trước, sau đó mới thu nhỏ logo, cho tới khi phần bị che nằm trong ngưỡng an toàn.
      search:
      for (var frac = opts.logo.size; frac >= 0.08; frac -= 0.02) {
        for (var tryV = v; tryV <= Math.min(40, v + 5); tryV++) {
          var box = logoBox(tryV * 4 + 17, frac, opts.logo.shape), d = logoDamage(tryV, ec, box);
          if (d <= MAX_DAMAGE) {
            logo = { box: box, damage: d, reduced: frac < opts.logo.size - 0.001 };
            v = tryV;
            break search;
          }
        }
      }
    }

    window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];
    var q = window.qrcode(v, ec);
    q.addData(text, modeOf(text));
    q.make();
    var n = q.getModuleCount(), dark = new Uint8Array(n * n);
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) dark[r * n + c] = q.isDark(r, c) ? 1 : 0;
    return { text: text, size: n, version: v, ec: ec, dark: dark, logo: logo, logoDropped: !!opts.logo && !logo, bytes: utf8(text).length };
  }

  return {
    create: create,
    _test: { rawModules: rawModules, dataCodewords: dataCodewords, minVersion: minVersion, codewordMap: codewordMap, blockIndex: blockIndex, functionMask: functionMask }
  };
})();
