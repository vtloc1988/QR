/** Xuất tệp PNG / JPEG / SVG / PDF và quét thử lại kết quả. */
window.QRApp = window.QRApp || {};
QRApp.exporter = (function () {
  'use strict';
  var C = QRApp.customizer;
  var FORMATS = {
    png: { ext: 'png', label: 'PNG' }, jpeg: { ext: 'jpg', label: 'JPEG' },
    svg: { ext: 'svg', label: 'SVG' }, pdf: { ext: 'pdf', label: 'PDF' }
  };
  var PAGES = { a4: [210, 297], a5: [148, 210], letter: [215.9, 279.4] };

  function canvasBlob(cv, type, q) {
    return new Promise(function (ok, fail) {
      cv.toBlob(function (b) { if (b) ok(b); else fail(new Error('Trình duyệt không tạo được ảnh ở kích thước này. Hãy chọn kích thước nhỏ hơn.')); }, type, q);
    });
  }

  /** Vẽ bản vẽ dưới dạng vector vào trang PDF tại (x, y), rộng w mm. */
  function drawPdf(doc, scene, x, y, w) {
    var k = w / scene.w;
    function X(v) { return x + v * k; }
    function Y(v) { return y + v * k; }
    scene.items.forEach(function (it) {
      if (it.t === 'path') {
        if (!it.cmds.length) return;
        doc.setFillColor(it.fill);
        it.cmds.forEach(function (c) {
          if (c[0] === 'M') doc.moveTo(X(c[1]), Y(c[2]));
          else if (c[0] === 'L') doc.lineTo(X(c[1]), Y(c[2]));
          else if (c[0] === 'C') doc.curveTo(X(c[1]), Y(c[2]), X(c[3]), Y(c[4]), X(c[5]), Y(c[6]));
          else doc.close();
        });
        doc.fillEvenOdd();
      } else if (it.t === 'image') {
        doc.addImage(it.url, 'PNG', X(it.x), Y(it.y), it.w * k, it.h * k, undefined, 'FAST');
      }
    });
    // Chữ có dấu: vẽ thành lớp ảnh trong suốt 600 dpi để đúng phông trên mọi máy in.
    var texts = scene.items.filter(function (it) { return it.t === 'text'; });
    texts.forEach(function (it) {
      var top = it.y - it.size * 1.25, h = it.size * 1.8, tw = C.textWidth(it.text, it.font) * it.size + it.size * 0.6, left = it.x - tw / 2;
      var px = Math.max(2, Math.min(3000, Math.round(tw * k / 25.4 * (scene.card ? 450 : 600))));
      var cv = C.toCanvas({ w: tw, h: h, items: [Object.assign({}, it, { x: it.x - left, y: it.y - top })] }, px);
      doc.addImage(cv.toDataURL('image/png'), 'PNG', X(left), Y(top), tw * k, h * k, undefined, 'FAST');
    });
  }

  function newPdf(format) {
    return QRApp.libs.load('jspdf').then(function () {
      return new window.jspdf.jsPDF({ unit: 'mm', format: format, orientation: format[0] > format[1] ? 'l' : 'p', compress: true });
    });
  }

  /**
   * Tạo tệp. opts: { size: px, title, pdf: { page: 'a4'|'a5'|'letter'|'fit', cm: 8 } }
   */
  function toBlob(scene, format, opts) {
    var size = opts.size;
    if (format === 'svg') {
      return Promise.resolve(new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + C.toSvg(scene, { width: size, embedFonts: true, title: opts.title })], { type: 'image/svg+xml' }));
    }
    if (format === 'pdf') {
      var o = opts.pdf || {}, w = (o.cm || 8) * 10, h = w * scene.h / scene.w, page = PAGES[o.page];
      if (page) {
        if (scene.card) w = o.page === 'letter' ? 180 : page[0]; // thiệp A4, A5 phủ kín trang
        h = w * scene.h / scene.w;
        var pad = scene.card && o.page !== 'letter' ? 0 : 20, fit = Math.min(1, (page[0] - pad) / w, (page[1] - pad) / h);
        w *= fit; h *= fit;
      } else page = [w, h];
      return newPdf(page).then(function (doc) {
        doc.setProperties({ title: opts.title || 'QR Code', creator: 'QR Code Generator' });
        drawPdf(doc, scene, (page[0] - w) / 2, (page[1] - h) / 2, w);
        return doc.output('blob');
      });
    }
    var jpeg = format === 'jpeg';
    try {
      return canvasBlob(C.toCanvas(scene, size, jpeg ? '#ffffff' : null), jpeg ? 'image/jpeg' : 'image/png', 0.95);
    } catch (e) { return Promise.reject(e); }
  }

  /** Nhiều mã trên một trang A4, có đường cắt. scenes: mảng bản vẽ hoặc hàm(i) → Promise(bản vẽ). */
  function toSheet(count, getScene, cols, onProgress) {
    var W = 210, H = 297, M = 10, cw = (W - 2 * M) / cols;
    return newPdf([W, H]).then(function (doc) {
      var rows = 0, chain = Promise.resolve();
      function one(i) {
        return getScene(i).then(function (scene) {
          if (!rows) rows = Math.max(1, Math.floor((H - 2 * M) / Math.min(cw * 1.3, cw * Math.max(1, scene.h / scene.w) + 0.01)));
          var ch = (H - 2 * M) / rows, slot = i % (cols * rows);
          if (i && slot === 0) doc.addPage([W, H], 'p');
          if (slot === 0) {
            doc.setDrawColor(190); doc.setLineWidth(0.15); doc.setLineDashPattern([1.5, 1.5], 0);
            for (var a = 0; a <= cols; a++) doc.line(M + a * cw, M, M + a * cw, H - M);
            for (var b = 0; b <= rows; b++) doc.line(M, M + b * ch, W - M, M + b * ch);
          }
          var gap = 3, w = Math.min(cw - gap * 2, (ch - gap * 2) * scene.w / scene.h), h = w * scene.h / scene.w;
          drawPdf(doc, scene, M + (slot % cols) * cw + (cw - w) / 2, M + Math.floor(slot / cols) * ch + (ch - h) / 2, w);
          if (onProgress) onProgress(i + 1);
          return QRApp.utils.nextFrame();
        });
      }
      for (var i = 0; i < count; i++) (function (i) { chain = chain.then(function () { return one(i); }); })(i);
      return chain.then(function () { return doc.output('blob'); });
    });
  }

  /* ---------- Quét thử ---------- */
  function decodeCanvas(cv, payload) {
    var d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
    var r = window.jsQR(d.data, d.width, d.height, { inversionAttempts: 'dontInvert' });
    if (!r) return false;
    if (r.data === payload) return true;
    try { return new TextDecoder().decode(new Uint8Array(r.binaryData)) === payload; } catch (e) { return false; }
  }
  function nativeDecode(cv, payload) {
    if (!('BarcodeDetector' in window)) return Promise.resolve(false);
    try {
      return new window.BarcodeDetector({ formats: ['qr_code'] }).detect(cv).then(function (l) {
        return l.some(function (x) { return x.rawValue === payload; });
      }).catch(function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }
  /** Vẽ mã ở vài kích thước rồi đọc lại bằng bộ giải mã độc lập. → Promise(bool) */
  function scan(scene, payload) {
    return QRApp.libs.load('jsqr').then(function () {
      var widths = [5, 4, 8, 3, 2.5, 5.7, 3.6, 9.3, 2].map(function (k) { return Math.min(2400, Math.round(scene.w * k)); }), last;
      for (var i = 0; i < widths.length; i++) {
        last = C.toCanvas(scene, widths[i], '#ffffff');
        if (decodeCanvas(last, payload)) return true;
      }
      return nativeDecode(last, payload);
    });
  }
  /** Mở lại chính tệp ảnh vừa xuất và quét. PDF trả về null (trình duyệt không đọc lại được). */
  function verifyBlob(blob, format, scene, payload) {
    if (format === 'pdf') return Promise.resolve(null);
    var url = URL.createObjectURL(blob);
    return Promise.all([QRApp.libs.load('jsqr'), C.loadImage(url)]).then(function (r) {
      var im = r[1], native = im.naturalWidth || 1024, target = Math.round(scene.w * 8);
      function draw(w) {
        var cv = document.createElement('canvas');
        cv.width = w; cv.height = Math.round(w * scene.h / scene.w);
        var ctx = cv.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(im, 0, 0, cv.width, cv.height);
        return cv;
      }
      var sizes = [Math.min(native, target)].concat([5, 4, 3, 2.5, 5.7, 3.6, 9.3, 2].map(function (k) { return Math.min(2400, Math.round(scene.w * k)); })), last;
      for (var i = 0; i < sizes.length; i++) {
        last = draw(sizes[i]);
        if (decodeCanvas(last, payload)) return true;
      }
      return nativeDecode(last, payload);
    }).catch(function () { return false; }).then(function (ok) { URL.revokeObjectURL(url); return ok; });
  }

  return { FORMATS: FORMATS, toBlob: toBlob, toSheet: toSheet, scan: scan, verifyBlob: verifyBlob };
})();
