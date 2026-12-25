/**
 * Nạp thư viện: ưu tiên bản đóng gói sẵn trong js/vendor, nếu lỗi thì dùng CDN (có kiểm tra mã băm SRI).
 */
window.QRApp = window.QRApp || {};
QRApp.libs = (function () {
  'use strict';

  var CDN = 'https://cdn.jsdelivr.net/npm/';
  var LIBS = {
    qrcode: {
      local: 'js/vendor/qrcode.js',
      cdn: CDN + 'qrcode-generator@2.0.4/dist/qrcode.js',
      sri: 'sha384-e9EFD6BGC90bkW9aDV5xbbBfzwN7G8YImHao2lfLVKV/hPB0E0go+H3I64h7oHtA',
      ready: function () { return typeof window.qrcode === 'function'; }
    },
    jsqr: {
      local: 'js/vendor/jsQR.js',
      cdn: CDN + 'jsqr@1.4.0/dist/jsQR.js',
      sri: 'sha384-b5Ya4Bq3qCyz39m2ISh+4DxjAIljdeFwK/BsXLuj9gugaNwAcj/ia15fxNZL9Nlx',
      ready: function () { return typeof window.jsQR === 'function'; }
    },
    jszip: {
      local: 'js/vendor/jszip.min.js',
      cdn: CDN + 'jszip@3.10.2/dist/jszip.min.js',
      sri: 'sha384-DdGlNq+wVXAn83gXqwyeFHB7iyXy6L0rLrNzgDmhKWPjiJLg9vj6qosYmZmkMfQ+',
      ready: function () { return typeof window.JSZip === 'function'; }
    },
    jspdf: {
      local: 'js/vendor/jspdf.umd.min.js',
      cdn: CDN + 'jspdf@4.2.1/dist/jspdf.umd.min.js',
      sri: 'sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3',
      ready: function () { return !!(window.jspdf && window.jspdf.jsPDF); }
    },
    xlsx: {
      local: 'js/vendor/xlsx.core.min.js',
      cdn: CDN + '@e965/xlsx@0.20.3/dist/xlsx.core.min.js',
      sri: 'sha384-mnBT8sXCZGqGzeFvFdidh/dFZnwVtEn9eh9KkYSQXfJtUOzVku17NZodCX362Jw+',
      ready: function () { return !!(window.XLSX && window.XLSX.read); }
    },
    fonts: {
      local: 'js/vendor/frame-fonts.js',
      ready: function () { return Array.isArray(QRApp.frameFonts); }
    }
  };
  var pending = {};

  function inject(src, sri) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      if (sri) { s.integrity = sri; s.crossOrigin = 'anonymous'; }
      s.onload = resolve;
      s.onerror = function () { s.remove(); reject(new Error('Không nạp được ' + src)); };
      document.head.appendChild(s);
    });
  }

  /** Nạp một thư viện theo tên; gọi nhiều lần vẫn chỉ nạp một lần. */
  function load(name) {
    var lib = LIBS[name];
    if (lib.ready()) return Promise.resolve();
    if (pending[name]) return pending[name];
    pending[name] = inject(lib.local)
      .then(function () { if (!lib.ready()) throw new Error('Tệp ' + lib.local + ' không hợp lệ'); })
      .catch(function (err) {
        if (!lib.cdn) throw err;
        return inject(lib.cdn, lib.sri);
      })
      .then(function () { if (!lib.ready()) throw new Error('Thư viện ' + name + ' không hoạt động'); })
      .catch(function () {
        pending[name] = null;
        throw new Error('Không nạp được thư viện "' + name + '". Hãy kiểm tra thư mục js/vendor hoặc kết nối mạng rồi tải lại trang.');
      });
    return pending[name];
  }

  return { load: load };
})();
