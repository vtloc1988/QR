/** Hàm tiện ích dùng chung. */
window.QRApp = window.QRApp || {};
QRApp.utils = (function () {
  'use strict';

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /** Tạo phần tử DOM: el('button', {class:'btn', onclick: fn}, ['chữ', node]) */
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v; // chỉ dùng với chuỗi do phần mềm tự tạo
      else if (k === 'value') n.value = v;
      else n.setAttribute(k, v === true ? '' : v);
    });
    [].concat(children || []).forEach(function (c) {
      if (c === null || c === undefined) return;
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return n;
  }

  function escapeXml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function debounce(fn, ms) {
    var t;
    return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); };
  }

  /** Nhường luồng chính cho trình duyệt vẽ giao diện. */
  function nextFrame() {
    return new Promise(function (r) { setTimeout(r, 0); });
  }

  function stripAccents(s) {
    return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  }

  /** Tên tệp an toàn trên Windows, macOS, Android và iOS. */
  function safeFileName(s, keepAccents) {
    s = keepAccents ? String(s).normalize('NFC') : stripAccents(s);
    s = s.replace(/^https?:\/\/(www\.)?/i, '')
      .replace(/[\u0000-\u001f\u007f<>:"/\\|?*#%&{}$!'`@+=,;~^()[\]]+/g, ' ')
      .trim().replace(/\s+/g, '-').replace(/-{2,}/g, '-').replace(/^[-.]+|[-.]+$/g, '');
    s = Array.from(s).slice(0, 60).join('').replace(/[-.]+$/, '');
    if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)) s = 'QR-' + s;
    return s;
  }

  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = el('a', { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  function formatBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0).replace('.', ',') + ' KB';
    return (n / 1048576).toFixed(1).replace('.', ',') + ' MB';
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function formatDate(ts) {
    var d = new Date(ts);
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ', ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  /* ---------- Màu sắc ---------- */
  function parseHex(v) {
    v = String(v).trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(v)) v = v.replace(/./g, '$&$&');
    return /^[0-9a-f]{6}$/i.test(v) ? '#' + v.toLowerCase() : null;
  }
  function rgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }
  function toHex(c) {
    return '#' + c.map(function (x) { return ('0' + Math.max(0, Math.min(255, Math.round(x))).toString(16)).slice(-2); }).join('');
  }
  function mix(a, b, t) {
    var x = rgb(a), y = rgb(b);
    return toHex(x.map(function (v, i) { return v + (y[i] - v) * t; }));
  }
  function luminance(hex) {
    var c = rgb(hex).map(function (v) {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) {
    var x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  /* ---------- Thông báo & hộp thoại ---------- */
  function toast(msg, kind) {
    var box = $('#toasts');
    var t = el('div', { class: 'toast ' + (kind || 'ok'), role: kind === 'bad' ? 'alert' : 'status' }, [
      el('span', { html: QRApp.icons.svg(kind === 'bad' ? 'circle-x' : kind === 'warn' ? 'triangle-alert' : 'check', 18) }),
      el('span', { text: msg })
    ]);
    box.appendChild(t);
    while (box.children.length > 2) box.firstChild.remove();
    setTimeout(function () { t.remove(); }, kind === 'bad' ? 8000 : 4500);
  }

  /** Hộp thoại xác nhận. buttons: [{label, value, kind}] → Promise(value | null). */
  function ask(title, body, buttons) {
    return new Promise(function (resolve) {
      var dlg = el('dialog', { class: 'dlg dlg-ask', 'aria-label': title });
      var row = el('div', { class: 'dlg-actions' }, buttons.map(function (b) {
        return el('button', { type: 'button', class: 'btn ' + (b.kind || ''), text: b.label, onclick: function () { done(b.value); } });
      }));
      function done(v) { dlg.close(); dlg.remove(); resolve(v); }
      dlg.appendChild(el('h2', { text: title }));
      dlg.appendChild(el('p', { text: body }));
      dlg.appendChild(row);
      dlg.addEventListener('cancel', function (e) { e.preventDefault(); done(null); });
      document.body.appendChild(dlg);
      dlg.showModal();
    });
  }

  /* ---------- Bộ nhớ nhỏ (localStorage có thể bị chặn) ---------- */
  function getPref(k, def) {
    try { var v = localStorage.getItem('qrapp.' + k); return v === null ? def : JSON.parse(v); } catch (e) { return def; }
  }
  function setPref(k, v) {
    try { localStorage.setItem('qrapp.' + k, JSON.stringify(v)); } catch (e) { /* bỏ qua */ }
  }

  return {
    $: $, $$: $$, el: el, escapeXml: escapeXml, debounce: debounce, nextFrame: nextFrame,
    stripAccents: stripAccents, safeFileName: safeFileName, downloadBlob: downloadBlob,
    formatBytes: formatBytes, formatDate: formatDate, pad: pad,
    parseHex: parseHex, mix: mix, luminance: luminance, contrast: contrast,
    toast: toast, ask: ask, getPref: getPref, setPref: setPref
  };
})();
