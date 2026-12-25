/** Lịch sử tạo mã, lưu bằng IndexedDB ngay trên máy người dùng. */
window.QRApp = window.QRApp || {};
QRApp.history = (function () {
  'use strict';
  var U = QRApp.utils, DB = 'qr-code-generator', STORE = 'items', LIMIT = 300, dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (ok, fail) {
      var rq;
      try { rq = indexedDB.open(DB, 1); } catch (e) { return fail(e); }
      rq.onupgradeneeded = function () { rq.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true }); };
      rq.onsuccess = function () { ok(rq.result); };
      rq.onerror = function () { fail(rq.error); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  function run(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (ok, fail) {
        var tx = db.transaction(STORE, mode), rq = fn(tx.objectStore(STORE));
        tx.oncomplete = function () { ok(rq && rq.result); };
        tx.onerror = tx.onabort = function () { fail(tx.error); };
      });
    });
  }

  function enabled() { return U.getPref('history', true); }
  function setEnabled(v) { U.setPref('history', !!v); }
  function all() {
    return run('readonly', function (s) { return s.getAll(); }).then(function (l) {
      return l.sort(function (a, b) { return b.time - a.time; });
    });
  }
  function remove(id) { return run('readwrite', function (s) { return s.delete(id); }); }
  function clear() { return run('readwrite', function (s) { return s.clear(); }); }

  /**
   * Thêm một mục: { kind:'single', type, values, payload, title, style } hoặc { kind:'batch', ... }.
   * Trùng nội dung và kiểu dáng thì chỉ cập nhật thời gian. Trả về false nếu đang tắt lịch sử.
   */
  function add(item) {
    if (!enabled()) return Promise.resolve(false);
    var sig = JSON.stringify([item.kind, item.type, item.payload || item.text, item.style, item.batch]);
    return all().then(function (list) {
      var same = list.filter(function (x) { return x.sig === sig; })[0];
      var rec = Object.assign({}, item, { sig: sig, time: Date.now() });
      if (same) rec.id = same.id;
      return run('readwrite', function (s) {
        if (!same) list.slice(LIMIT - 1).forEach(function (x) { s.delete(x.id); });
        return s.put(rec);
      });
    }).then(function () { return true; });
  }

  return { enabled: enabled, setEnabled: setEnabled, all: all, add: add, remove: remove, clear: clear };
})();
