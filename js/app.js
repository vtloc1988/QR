/** Điều khiển giao diện: biểu mẫu, bảng tùy chỉnh, xem trước, tải xuống, lịch sử, chuyển trang. */
(function () {
  'use strict';
  var A = window.QRApp, U = A.utils, $ = U.$, $$ = U.$$, el = U.el, icon = A.icons.svg, C = A.customizer, X = A.exporter;

  var style = loadStyle(), typeId = 'url', values = {}, current = null, autoCaption = false, nameEdited = false, pageTouched = false, token = 0;

  function loadStyle() {
    var d = C.defaults(), s = U.getPref('style', {});
    Object.keys(d).forEach(function (k) { if (typeof s[k] === typeof d[k]) d[k] = s[k]; });
    d.textTop = d.textBottom = '';
    d.logoOn = false; d.logoUrl = null;
    return d;
  }
  var persist = U.debounce(function () { U.setPref('style', Object.assign({}, style, { logoUrl: null })); }, 400);
  function type() { return A.types.get(typeId); }
  function vals() { return values[typeId] = values[typeId] || {}; }

  /* ================= Chuyển trang ================= */
  var VIEWS = ['tao-ma', 'hang-loat', 'lich-su', 'huong-dan', 'gioi-thieu'];
  function route() {
    var id = location.hash.slice(1);
    if (VIEWS.indexOf(id) < 0) { if (id && id !== 'main') return; id = id === 'main' ? currentView() : 'tao-ma'; }
    VIEWS.forEach(function (v) { $('#view-' + v).hidden = v !== id; });
    $$('.nav a').forEach(function (a) {
      if (a.getAttribute('href') === '#' + id) { a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest', inline: 'center' }); } else a.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    if (id === 'lich-su') renderHistory();
    if (id === 'hang-loat') A.batch.refresh();
    updateDock();
  }
  function currentView() { return VIEWS.filter(function (v) { return !$('#view-' + v).hidden; })[0]; }

  /* ================= Nhóm nút chọn một ================= */
  /** Nhóm radio dùng được bằng phím mũi tên. opts: [{id, name, html}] */
  function choiceGroup(box, opts, get, set, cls) {
    box.replaceChildren.apply(box, opts.map(function (o) {
      return el('button', { type: 'button', role: 'radio', class: cls, 'data-id': o.id, title: o.title || o.name, html: o.html + '<span>' + o.name + '</span>', onclick: function () { set(o.id); sync(); } });
    }));
    box.addEventListener('keydown', function (e) {
      var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], i = opts.findIndex(function (o) { return o.id === get(); });
      if (!d) return;
      e.preventDefault();
      i = (i + d + opts.length) % opts.length;
      set(opts[i].id); sync(); box.children[i].focus();
    });
    function sync() {
      $$('[role=radio]', box).forEach(function (b) {
        var on = b.getAttribute('data-id') === get();
        b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1;
      });
    }
    sync();
    return sync;
  }

  /* ================= Biểu mẫu dữ liệu ================= */
  function setType(id) {
    typeId = id;
    if (!pageTouched) $('#pdf-page').value = id === 'invite' ? 'a5' : 'a4';
    $('#frame-note').hidden = id !== 'invite';
    if (autoCaption) { style.textBottom = type().caption; $('#text-bottom').value = style.textBottom; }
    nameEdited = false;
    buildForm();
    refresh();
  }
  function buildForm() {
    var t = type(), form = $('#data-form'), v = vals();
    form.replaceChildren.apply(form, t.fields.map(function (f) { return fieldEl(f, v); }));
    $('#type-note').hidden = !t.note;
    $('#type-note').textContent = t.note || '';
    showFields();
  }
  function fieldEl(f, v) {
    var id = 'f-' + f.key, input, box;
    function on() { v[f.key] = f.type === 'checkbox' ? input.checked : input.value; showFields(); refreshSoon(); }
    if (v[f.key] === undefined && f.def !== undefined) v[f.key] = typeof f.def === 'function' ? f.def() : f.def;
    var cls = 'field' + (f.full ? ' full' : '');
    if (f.type === 'locate') {
      return el('div', { class: cls, 'data-key': f.key }, [el('button', { type: 'button', class: 'btn sm', html: icon('locate-fixed', 16) + '<span>' + f.label + '</span>', onclick: function () { locate(this, v); } })]);
    }
    if (f.type === 'cards') return cardPicker(f, v);
    if (f.type === 'checkbox') {
      input = el('input', { type: 'checkbox', id: id, onchange: on });
      input.checked = !!v[f.key];
      return el('label', { class: 'check ' + cls, 'data-key': f.key }, [input, ' ' + f.label]);
    }
    if (f.type === 'select') {
      input = el('select', { id: id, onchange: on }, f.options.map(function (o) { return el('option', { value: o[0], text: o[1] }); }));
    } else if (f.type === 'textarea') {
      input = el('textarea', { id: id, rows: f.rows, placeholder: f.placeholder, oninput: on });
    } else {
      input = el('input', {
        id: id, type: { datetime: 'datetime-local', url: 'text' }[f.type] || f.type, placeholder: f.placeholder, oninput: on,
        inputmode: f.inputmode || { url: 'url', email: 'email', tel: 'tel' }[f.type], autocomplete: f.type === 'password' ? 'new-password' : 'off',
        spellcheck: /^(url|email|tel|password)$/.test(f.type) ? 'false' : null, autocapitalize: /^(url|email|password)$/.test(f.type) ? 'none' : null
      });
    }
    input.value = v[f.key] || '';
    if (f.maxlength) input.maxLength = f.maxlength;
    input.setAttribute('aria-describedby', id + '-msg');
    if (f.required) input.setAttribute('aria-required', 'true');
    box = el('div', { class: cls, 'data-key': f.key }, [el('label', { for: id, text: f.label + (f.required ? ' *' : '') })]);
    if (f.type === 'password') {
      var eye = el('button', { type: 'button', class: 'link', text: 'Hiện', onclick: function () {
        var show = input.type === 'password';
        input.type = show ? 'text' : 'password'; eye.textContent = show ? 'Ẩn' : 'Hiện';
      } });
      box.appendChild(el('div', { class: 'with-btn' }, [input, eye]));
    } else box.appendChild(input);
    if (f.list) {
      input.setAttribute('list', id + '-list');
      box.appendChild(el('datalist', { id: id + '-list' }, f.list.map(function (o) { return el('option', { value: o }); })));
    }
    box.appendChild(el('p', { class: 'msg', id: id + '-msg', 'data-hint': f.hint || '', text: f.hint || '' }));
    return box;
  }
  /** Chọn mẫu thiệp mời bằng hình thu nhỏ. */
  var cardThumbs = {};
  function cardPicker(f, v) {
    var group = el('div', { class: 'cards', role: 'radiogroup', 'aria-label': f.label });
    var opts = A.invite.TEMPLATES.map(function (t) { return { id: t.id, name: t.name, html: '<i class="ct"></i>' }; });
    opts.push({ id: 'none', name: 'Chỉ mã QR', html: '<i class="ct">' + icon('scan-line', 34) + '</i>' });
    choiceGroup(group, opts, function () { return v[f.key]; }, function (id) { v[f.key] = id; showFields(); refresh(); }, 'card-opt');
    var chain = Promise.all([A.libs.load('qrcode'), A.libs.load('fonts')]);
    A.invite.TEMPLATES.forEach(function (t, i) {
      chain = chain.then(function () {
        if (cardThumbs[t.id]) return cardThumbs[t.id];
        var card = { tpl: t.id, heading: 'Thư mời', host: 'Trường THPT Mẫu', guest: 'Quý phụ huynh', name: 'Lễ tổng kết năm học', start: '202705300800', place: 'Hội trường A', mode: 'web' };
        return C.compose('QR', Object.assign(C.defaults(), { card: card })).then(function (r) { return cardThumbs[t.id] = C.toCanvas(r.scene, 220).toDataURL(); });
      }).then(function (url) { group.children[i].querySelector('.ct').appendChild(el('img', { src: url, alt: '', width: 78, height: 110 })); });
    });
    chain.catch(function () {});
    return el('div', { class: 'field full', 'data-key': f.key }, [el('label', { text: f.label }), group]);
  }
  function showFields() {
    var v = vals();
    type().fields.forEach(function (f) { $('#data-form [data-key="' + f.key + '"]').hidden = !!f.showIf && !f.showIf(v); });
  }
  function showErrors(errors) {
    $$('#data-form [data-key]').forEach(function (b) {
      var msg = (errors || {})[b.getAttribute('data-key')], p = $('.msg', b), i = $('input,select,textarea', b);
      b.classList.toggle('invalid', !!msg);
      if (i) i.setAttribute('aria-invalid', !!msg);
      if (p) p.textContent = msg || p.getAttribute('data-hint');
    });
  }
  function locate(btn, v) {
    if (!navigator.geolocation) return U.toast('Trình duyệt này không hỗ trợ lấy vị trí.', 'bad');
    btn.disabled = true;
    navigator.geolocation.getCurrentPosition(function (p) {
      btn.disabled = false;
      v.lat = p.coords.latitude.toFixed(6); v.lng = p.coords.longitude.toFixed(6);
      buildForm(); refresh();
    }, function (e) {
      btn.disabled = false;
      U.toast(e.code === 1 ? 'Bạn chưa cho phép trang này dùng vị trí. Hãy cấp quyền trong cài đặt trình duyệt hoặc nhập tọa độ bằng tay.' : 'Chưa lấy được vị trí. Hãy thử lại hoặc nhập tọa độ bằng tay.', 'bad');
    }, { enableHighAccuracy: true, timeout: 15000 });
  }

  /* ================= Xem trước ================= */
  var refreshSoon = U.debounce(refresh, 140);

  function refresh() {
    var my = ++token, b = type().build(vals()), t = type(), sample = !b.payload;
    persist();
    showErrors(b.errors);
    if (!nameEdited) $('#out-name').value = 'QR-Code-' + t.fileName;
    syncStyleUi();
    var full = b.card ? Object.assign({}, style, { card: b.card }) : style;
    C.compose(b.payload || 'https://qr-code-generator', full).then(function (r) {
      if (my !== token) return;
      current = sample ? null : { payload: b.payload, title: b.title, qr: r.qr, scene: r.scene, warnings: b.warnings, colors: C.checkColors(style), scanned: null, type: typeId, card: b.card || null };
      paint(r.scene, sample);
      setButtons(!sample);
      facts(r, sample);
      logoMeter(r.qr);
      if (sample) {
        setScan(b.errors ? 'bad' : 'idle', b.errors ? 'Có ô chưa đúng, hãy xem dòng chữ đỏ ở biểu mẫu.' : 'Hình minh họa. Nhập nội dung để tạo mã thật.');
        alerts([]);
        return;
      }
      setScan('wait', 'Đang quét thử…');
      alerts(notices());
      scanSoon(my);
    }).catch(function (e) {
      if (my !== token) return;
      current = null;
      setButtons(false);
      $('#preview').replaceChildren();
      $('#dock-thumb').replaceChildren();
      $('#facts').replaceChildren();
      alerts([]);
      setScan('bad', e.message);
    });
  }
  var scanSoon = U.debounce(function (my) {
    if (my !== token || !current) return;
    var cur = current;
    X.scan(cur.scene, cur.payload).then(function (ok) {
      if (my !== token) return;
      cur.scanned = ok;
      if (!ok) setScan('bad', 'Chưa tự đọc lại được mã này. Hãy dùng màu đậm hơn, kiểu điểm đơn giản hơn hoặc nội dung ngắn hơn, rồi thử bằng điện thoại.');
      else if (cur.colors.level === 'bad') setScan('warn', 'Đọc được trên màn hình, nhưng màu này dễ hỏng khi in hoặc quét bằng điện thoại.');
      else setScan('ok', 'Đã quét thử, nội dung đọc được khớp với dữ liệu bạn nhập.');
    }).catch(function (e) { if (my === token) setScan('warn', e.message); });
  }, 220);

  function paint(scene, sample) {
    var html = C.toSvg(scene, {});
    $('#preview').innerHTML = html;
    $('#preview').disabled = sample;
    $('#dock-thumb').innerHTML = html;
    $('#stage').classList.toggle('sample', sample);
    $('#stage').classList.toggle('see-through', style.transparent);
  }
  function setScan(kind, msg) {
    var s = $('#scan');
    $('#finder').className = 'finder ' + kind;
    s.className = 'scan ' + kind;
    s.innerHTML = icon({ ok: 'check', warn: 'triangle-alert', bad: 'circle-x' }[kind] || 'scan-line', 18);
    s.appendChild(el('span', { text: msg }));
    $('#dock-text').textContent = { ok: 'Đã quét thử', wait: 'Đang quét thử…', warn: 'Nên kiểm tra lại', bad: 'Cần chỉnh lại' }[kind] || 'Chưa có nội dung';
  }
  function setButtons(on) {
    $$('[data-dl], #btn-copy, #btn-save').forEach(function (b) { b.disabled = !on; });
  }
  function outSize() {
    var v = $('#out-size').value;
    if (v !== 'custom') return +v;
    return Math.max(128, Math.min(4096, Math.round(+$('#out-custom').value) || 1024));
  }
  function facts(r, sample) {
    var w = outSize(), h = Math.round(w * r.scene.h / r.scene.w), n = r.qr.size;
    var list = [['Ảnh xuất ra', w + ' × ' + h + ' px'], ['In 300 dpi', (w / 300 * 2.54).toFixed(1).replace('.', ',') + ' cm']];
    if (!sample) list.push(['Mã QR', 'Phiên bản ' + r.qr.version + ', ' + n + ' × ' + n + ' ô'], ['Sửa lỗi', r.qr.ec + ' (' + { L: 7, M: 15, Q: 25, H: 30 }[r.qr.ec] + '%)']);
    $('#facts').replaceChildren.apply($('#facts'), list.map(function (x) { return el('div', {}, [el('dt', { text: x[0] }), el('dd', { text: x[1] })]); }));
  }
  function notices() {
    var c = current, out = c.warnings.map(function (w) { return { text: w }; }), px = outSize() / c.scene.w;
    if (c.colors.message) out.push({ text: c.colors.message, fix: c.colors.fixable });
    if (c.qr.logoDropped) out.push({ text: 'Nội dung này không đủ chỗ cho logo an toàn nên logo được ẩn. Hãy rút gọn nội dung hoặc chọn mức sửa lỗi cao hơn.' });
    if (px < 3) out.push({ text: 'Ở kích thước này mỗi ô chỉ rộng ' + px.toFixed(1).replace('.', ',') + ' px, dễ bị mờ. Nên chọn kích thước lớn hơn.' });
    if (c.qr.version >= 20) out.push({ text: 'Nội dung dài nên mã rất dày (' + c.qr.bytes.toLocaleString('vi-VN') + ' byte). ' + (c.card ? 'Hãy in thiệp khổ A4 hoặc rút gọn lời nhắn.' : 'Hãy in rộng từ ' + Math.ceil(c.qr.size * 0.05) + ' cm hoặc rút gọn nội dung.') });
    return out;
  }
  function alerts(list) {
    $('#alerts').replaceChildren.apply($('#alerts'), list.map(function (a) {
      return el('li', {}, [el('span', { text: a.text }), a.fix ? el('button', { type: 'button', class: 'link', text: 'Sửa màu tự động', onclick: fixColors }) : null]);
    }));
  }
  function fixColors() { C.fixColors(style); refresh(); U.toast('Đã chỉnh màu để mã dễ quét.'); }

  /* ================= Tải xuống ================= */
  function pdfOpts() { return { page: $('#pdf-page').value, cm: Math.max(2, Math.min(100, +$('#pdf-cm').value || 8)) }; }
  function record(c) { return { kind: 'single', type: c.type, values: Object.assign({}, values[c.type]), payload: c.payload, title: c.title, style: Object.assign({}, style, c.card ? { card: c.card } : null) }; }
  function save(rec, tell) {
    return A.history.add(rec).then(function (ok) {
      if (tell) U.toast(ok ? 'Đã lưu vào lịch sử.' : 'Lịch sử đang tắt. Bật lại ở mục Lịch sử để lưu.', ok ? 'ok' : 'warn');
    }).catch(function () { if (tell) U.toast('Trình duyệt không cho lưu dữ liệu (có thể do chế độ ẩn danh).', 'bad'); });
  }
  function risky(c) {
    if (c.colors.level !== 'bad' && c.scanned !== false) return Promise.resolve(true);
    var btns = [{ label: 'Vẫn tải', value: 'go' }, { label: 'Quay lại', value: null }];
    if (c.colors.fixable) btns.unshift({ label: 'Sửa màu tự động', value: 'fix', kind: 'main' });
    return U.ask('Mã này có thể không quét được', c.colors.level === 'bad' ? c.colors.message : 'Phần mềm chưa tự đọc lại được mã. Hãy thử quét bằng điện thoại trước khi dùng.', btns)
      .then(function (v) { if (v === 'fix') fixColors(); return v === 'go'; });
  }
  function download(format) {
    var c = current;
    if (!c) return;
    risky(c).then(function (go) {
      if (!go) return;
      var name = (U.safeFileName($('#out-name').value, true) || 'QR-Code') + '.' + X.FORMATS[format].ext;
      setButtons(false);
      return X.toBlob(c.scene, format, { size: outSize(), title: c.title, pdf: pdfOpts() }).then(function (blob) {
        U.downloadBlob(blob, name);
        save(record(c));
        return X.verifyBlob(blob, format, c.scene, c.payload).then(function (ok) {
          var head = 'Đã tải ' + name + ' (' + U.formatBytes(blob.size) + ')';
          if (ok === null) U.toast(head + '.');
          else if (ok) U.toast(head + '. Đã mở lại tệp và quét được.');
          else U.toast(head + ', nhưng chưa tự quét lại được tệp ở kích thước này. Hãy thử bằng điện thoại.', 'warn');
        });
      });
    }).catch(function (e) { U.toast(e.message, 'bad'); }).then(function () { setButtons(!!current); });
  }
  function copyImage() {
    if (!current) return;
    if (!navigator.clipboard || !window.ClipboardItem) return U.toast('Trình duyệt này không hỗ trợ sao chép ảnh. Hãy dùng nút Tải PNG.', 'warn');
    var c = current;
    navigator.clipboard.write([new window.ClipboardItem({ 'image/png': X.toBlob(c.scene, 'png', { size: outSize() }) })]).then(function () {
      U.toast('Đã sao chép ảnh, có thể dán vào Word, Zalo hoặc PowerPoint.');
      save(record(c));
    }).catch(function () { U.toast('Trình duyệt chưa cho phép sao chép ảnh. Hãy dùng nút Tải PNG.', 'warn'); });
  }

  /* ================= Phóng to thành phẩm ================= */
  var zoomCanvas;
  function openZoom(r, payload, title) {
    var w = outSize();
    zoomCanvas = C.toCanvas(r.scene, w);
    $('#zoom-title').textContent = title;
    $('#zoom-box').replaceChildren(zoomCanvas);
    $('#zoom-data').textContent = payload;
    $('#zoom-info').textContent = zoomCanvas.width + ' × ' + zoomCanvas.height + ' px';
    $('#zoom').showModal();
    zoomFit();
  }
  function setZoom(p) {
    p = Math.max(10, Math.min(400, Math.round(p)));
    $('#zoom-range').value = p;
    $('#zoom-out').textContent = p + '%';
    zoomCanvas.style.width = zoomCanvas.width * p / 100 / (window.devicePixelRatio || 1) + 'px';
  }
  function zoomFit() {
    var b = $('#zoom-box'), d = window.devicePixelRatio || 1;
    setZoom(Math.floor(Math.min((b.clientWidth - 32) / zoomCanvas.width, (b.clientHeight - 32) / zoomCanvas.height) * 100 * d));
  }

  /* ================= Bảng tùy chỉnh ================= */
  var syncers = [];
  function syncStyleUi() { syncers.forEach(function (f) { f(); }); }

  function colorField(box) {
    var key = box.getAttribute('data-color'), label = box.getAttribute('data-label'), id = 'c-' + key;
    var pick = el('input', { type: 'color', 'aria-label': label + ', bảng màu', oninput: function () { set(pick.value); } });
    var hex = el('input', { type: 'text', id: id, maxlength: 7, spellcheck: 'false', class: 'hex', oninput: function () {
      var v = U.parseHex(hex.value);
      box.classList.toggle('invalid', !v);
      if (v) set(v, true);
    }, onblur: function () { box.classList.remove('invalid'); hex.value = style[key]; } });
    function set(v) {
      style[key] = v;
      if (key === 'textColor') { style.textAuto = false; }
      refreshSoon();
    }
    box.classList.add('field');
    box.appendChild(el('label', { for: id, text: label }));
    box.appendChild(el('div', { class: 'color' }, [pick, hex]));
    syncers.push(function () { pick.value = style[key]; if (document.activeElement !== hex) hex.value = style[key]; });
  }
  function rangeField(id, key, fmt, parse) {
    var r = $(id), out = $(id + '-out');
    r.addEventListener('input', function () { style[key] = +r.value; out.textContent = fmt(+r.value); refreshSoon(); });
    syncers.push(function () { r.value = style[key]; out.textContent = fmt(style[key]); });
  }
  function pct(v) { return Math.round(v * 100) + '%'; }

  function buildDesign() {
    // Màu sắc
    $('#presets').replaceChildren.apply($('#presets'), C.PRESETS.map(function (p) {
      var b = el('button', { type: 'button', class: 'swatch', title: p.name, 'aria-label': 'Mẫu màu ' + p.name, onclick: function () {
        style.fg = p.fg; style.bg = p.bg;
        style.eyeColors = !!p.eyeFrame;
        style.eyeFrameColor = p.eyeFrame || p.fg; style.eyeBallColor = p.eyeBall || p.fg;
        refresh();
      } }, [el('i'), el('span', { text: p.name })]);
      b.firstChild.style.cssText = 'background:' + p.bg + ';color:' + (p.eyeFrame || p.fg) + ';--in:' + (p.eyeBall || p.fg);
      syncers.push(function () { b.setAttribute('aria-pressed', p.fg === style.fg && p.bg === style.bg && !!p.eyeFrame === style.eyeColors && (!p.eyeFrame || p.eyeFrame === style.eyeFrameColor)); });
      return b;
    }));
    $$('[data-color]').forEach(colorField);
    $$('[data-bool]').forEach(function (i) {
      var k = i.getAttribute('data-bool');
      i.addEventListener('change', function () { style[k] = i.checked; refresh(); });
      syncers.push(function () { i.checked = style[k]; });
    });
    syncers.push(function () {
      $('#eye-colors').hidden = !style.eyeColors;
      $('#text-color').classList.toggle('dim', style.textAuto);
      var c = C.checkColors(style), box = $('#contrast');
      box.className = 'contrast ' + c.level;
      box.innerHTML = icon(c.level === 'ok' ? 'check' : 'triangle-alert', 18);
      box.appendChild(el('span', { text: c.message || 'Độ tương phản ' + c.ratio.toFixed(1).replace('.', ',') + ':1, dễ quét.' }));
      if (c.fixable) box.appendChild(el('button', { type: 'button', class: 'link', text: 'Sửa tự động', onclick: fixColors }));
    });

    // Kiểu dáng
    [['dot', C.DOTS, C.dotIcon], ['eyeFrame', C.EYE_FRAMES, C.eyeIcon.bind(null, 'frame')], ['eyeBall', C.EYE_BALLS, C.eyeIcon.bind(null, 'ball')]].forEach(function (g) {
      syncers.push(choiceGroup($('[data-choice=' + g[0] + ']'), g[1].map(function (o) { return { id: o.id, name: o.name, html: g[2](o.id) }; }),
        function () { return style[g[0]]; }, function (v) { style[g[0]] = v; refresh(); }, 'shape'));
    });
    rangeField('#dot-scale', 'dotScale', pct);
    syncers.push(function () { $('#dot-scale').disabled = style.dot === 'fluid'; $('#dot-scale-wrap').classList.toggle('dim', style.dot === 'fluid'); });

    // Logo
    rangeField('#logo-size', 'logoSize', pct);
    $('#logo-shape').addEventListener('change', function () { style.logoShape = this.value; refresh(); });
    $('#logo-file').addEventListener('change', function () { readLogo(this.files[0]); this.value = ''; });
    $('#logo-remove').addEventListener('click', function () { style.logoUrl = null; style.logoOn = false; refresh(); });
    var drop = $('#logo-drop');
    ['dragenter', 'dragover'].forEach(function (n) { drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (n) { drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { readLogo(e.dataTransfer.files[0]); });
    syncers.push(function () {
      var img = $('#logo-img');
      $('#logo-shape').value = style.logoShape;
      $('#logo-opts').disabled = !style.logoUrl;
      img.hidden = $('#logo-remove').hidden = !style.logoUrl;
      if (style.logoUrl) { if (img.src !== style.logoUrl) img.src = style.logoUrl; } else img.removeAttribute('src');
    });

    // Khung và chữ
    syncers.push(choiceGroup($('#frames'), C.FRAMES.map(function (f) { return { id: f.id, name: f.name, html: '<i class="fr"></i>' }; }),
      function () { return style.frame; }, function (v) {
        style.frame = v;
        if (v !== 'none' && !style.textTop.trim() && !style.textBottom.trim()) { style.textBottom = type().caption; autoCaption = true; }
        else if (v === 'none' && autoCaption) { style.textBottom = ''; autoCaption = false; }
        $('#text-bottom').value = style.textBottom;
        refresh();
      }, 'frame-opt'));
    [['#text-top', 'textTop'], ['#text-bottom', 'textBottom']].forEach(function (x) {
      $(x[0]).addEventListener('input', function () { style[x[1]] = this.value; autoCaption = false; refreshSoon(); });
      syncers.push(function () { if (document.activeElement !== $(x[0])) $(x[0]).value = style[x[1]]; });
    });
    var caps = {};
    ['Quét mã tại đây', 'Quét để xem thêm'].concat(A.types.list.map(function (t) { return t.caption; })).forEach(function (c) { caps[c] = 1; });
    $('#captions').replaceChildren.apply($('#captions'), Object.keys(caps).map(function (c) { return el('option', { value: c }); }));
    $('#frame-font').addEventListener('change', function () { style.font = this.value; refresh(); });
    syncers.push(function () { $('#frame-font').value = style.font; });
    rangeField('#text-size', 'textSize', pct);

    // Độ bền
    syncers.push(choiceGroup($('#levels'), [
      ['auto', 'Tự động', 'Phần mềm chọn mức phù hợp, tăng lên khi có logo'], ['L', 'L, 7%', 'Mã thoáng nhất'], ['M', 'M, 15%', 'Dùng thông thường'], ['Q', 'Q, 25%', 'In ấn, dán ngoài trời'], ['H', 'H, 30%', 'Có logo hoặc dễ bẩn']
    ].map(function (l) { return { id: l[0], name: l[2], title: l[2], html: '<b>' + l[1] + '</b>' }; }), function () { return style.ec; }, function (v) { style.ec = v; refresh(); }, 'level'));
    rangeField('#quiet', 'quiet', function (v) { return v + ' ô'; });
  }

  /** Ảnh nhỏ cho từng mẫu khung, vẽ bằng chính bộ dựng hình của phần mềm. */
  function drawFrameThumbs() {
    var chain = Promise.resolve();
    $$('#frames .fr').forEach(function (i, k) {
      chain = chain.then(function () {
        var st = Object.assign(C.defaults(), { frame: C.FRAMES[k].id, dot: 'square', eyeFrame: 'square', eyeBall: 'square', ec: 'L', textBottom: k ? 'Quét mã' : '', textSize: 1.4 });
        return C.compose('QR', st).then(function (r) { i.innerHTML = C.toSvg(r.scene, {}); });
      });
    });
    return chain;
  }

  function logoMeter(qr) {
    var m = $('#logo-meter');
    m.hidden = !qr.logo;
    if (!qr.logo) return;
    var used = Math.round(qr.logo.damage * 100);
    m.replaceChildren(
      el('span', { text: 'Logo dùng ' + used + '% khả năng sửa lỗi của mã (giới hạn an toàn 60%).' }),
      el('progress', { max: 60, value: used }),
      qr.logo.reduced ? el('span', { text: 'Logo đã được tự động thu nhỏ còn ' + Math.round(qr.logo.box.side / qr.size * 100) + '% để mã vẫn quét được.' }) : ''
    );
  }
  function readLogo(file) {
    if (!file) return;
    if (!/^image\/(png|jpeg|svg\+xml|webp|gif|bmp|avif)$/.test(file.type)) return U.toast('Hãy chọn tệp ảnh PNG, JPG, SVG hoặc WebP.', 'bad');
    if (file.size > 10 * 1048576) return U.toast('Ảnh lớn hơn 10 MB. Hãy chọn ảnh nhỏ hơn.', 'bad');
    var fr = new FileReader();
    fr.onload = function () {
      C.loadImage(fr.result).then(function (img) {
        // Thu về tối đa 512 px và chuyển thành PNG: nhẹ, an toàn và giống nhau ở mọi định dạng.
        var w = img.naturalWidth || 512, h = img.naturalHeight || 512, k = file.type === 'image/svg+xml' ? 512 / Math.max(w, h) : Math.min(1, 512 / Math.max(w, h));
        var cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
        var ctx = cv.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        style.logoUrl = cv.toDataURL('image/png');
        style.logoOn = true;
        refresh();
      }).catch(function () { U.toast('Không đọc được ảnh này. Tệp có thể bị hỏng.', 'bad'); });
    };
    fr.readAsDataURL(file);
  }

  function initTabs() {
    var tabs = $$('.tabs [role=tab]');
    function pick(t) {
      tabs.forEach(function (x) {
        var on = x === t;
        x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1;
        $('#' + x.getAttribute('aria-controls')).hidden = !on;
      });
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { pick(t); });
      t.addEventListener('keydown', function (e) {
        var d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (d) { var n = tabs[(i + d + tabs.length) % tabs.length]; pick(n); n.focus(); }
      });
    });
  }

  /* ================= Lịch sử ================= */
  function renderHistory() {
    var ul = $('#hist-list'), empty = $('#hist-empty'), find = U.stripAccents($('#hist-find').value).toLowerCase();
    $('#hist-on').checked = A.history.enabled();
    A.history.all().then(function (list) {
      $('#hist-clear').disabled = !list.length;
      var show = list.filter(function (x) { return !find || U.stripAccents(x.title + ' ' + (x.payload || x.text) + ' ' + A.types.get(x.type).name).toLowerCase().indexOf(find) >= 0; });
      empty.hidden = !!show.length;
      empty.replaceChildren(el('p', { text: list.length ? 'Không có mã nào khớp với từ khóa.' : 'Chưa có mã nào được lưu.' }), list.length ? '' : el('a', { class: 'btn main', href: '#tao-ma', text: 'Tạo mã đầu tiên' }));
      ul.replaceChildren.apply(ul, show.map(historyItem));
      var chain = Promise.resolve();
      $$('.hthumb', ul).forEach(function (b, i) {
        var rec = show[i];
        if (rec.kind === 'batch') { b.innerHTML = icon('layers', 30); return; }
        chain = chain.then(function () { return C.compose(rec.payload, rec.style); }).then(function (r) { b.replaceChildren(C.toCanvas(r.scene, 160)); return U.nextFrame(); }).catch(function () {});
      });
    }).catch(function () {
      ul.replaceChildren(); empty.hidden = false;
      empty.replaceChildren(el('p', { text: 'Trình duyệt không cho lưu dữ liệu, có thể do đang ở chế độ ẩn danh.' }));
    });
  }
  function historyItem(rec) {
    var batch = rec.kind === 'batch';
    function act(ic, label, fn, cls) { return el('button', { type: 'button', class: 'btn sm ' + (cls || ''), html: icon(ic, 16) + '<span>' + label + '</span>', onclick: fn }); }
    return el('li', {}, [
      el('button', { type: 'button', class: 'hthumb', 'aria-label': (batch ? 'Mở lại ' : 'Xem ') + rec.title, onclick: function () { if (batch) reopen(rec); else view(rec); } }),
      el('div', { class: 'hinfo' }, [
        el('strong', { text: rec.title || rec.payload }),
        el('span', { text: (batch ? 'Hàng loạt, ' : '') + A.types.get(rec.type).name + ', ' + U.formatDate(rec.time) })
      ]),
      el('div', { class: 'hact' }, [
        batch ? null : act('eye', 'Xem', function () { view(rec); }),
        act('pencil', 'Mở lại', function () { reopen(rec); }),
        batch ? null : act('download', 'Tải lại', function () { again(rec); }),
        act('trash-2', 'Xóa', function () { A.history.remove(rec.id).then(renderHistory); }, 'ghost danger')
      ])
    ]);
  }
  function view(rec) { C.compose(rec.payload, rec.style).then(function (r) { openZoom(r, rec.payload, rec.title); }); }
  function again(rec) {
    var f = $('#hist-format').value, name = 'QR-Code-' + A.types.get(rec.type).fileName + '.' + X.FORMATS[f].ext;
    C.compose(rec.payload, rec.style).then(function (r) { return X.toBlob(r.scene, f, { size: outSize(), title: rec.title, pdf: pdfOpts() }); })
      .then(function (b) { U.downloadBlob(b, name); U.toast('Đã tải ' + name + ' (' + U.formatBytes(b.size) + ').'); }).catch(function (e) { U.toast(e.message, 'bad'); });
  }
  function reopen(rec) {
    style = Object.assign(C.defaults(), rec.style);
    delete style.card;
    autoCaption = false;
    if (rec.kind === 'batch') { if (rec.values) values[rec.type] = Object.assign({}, rec.values); if (rec.type === typeId) buildForm(); A.batch.restore(rec); refresh(); location.hash = 'hang-loat'; return; }
    values[rec.type] = Object.assign({}, rec.values);
    typeId = rec.type;
    syncType();
    setType(rec.type);
    location.hash = 'tao-ma';
  }

  /* ================= Thanh nhanh trên điện thoại ================= */
  var stageVisible = true;
  function updateDock() { $('#dock').hidden = stageVisible || currentView() !== 'tao-ma'; }

  /* ================= Khởi động ================= */
  var syncType;
  function init() {
    A.icons.mount();
    syncType = choiceGroup($('#types'), A.types.list.map(function (t) { return { id: t.id, name: t.name, html: icon(t.icon, 22) }; }), function () { return typeId; }, setType, 'type');
    buildDesign();
    initTabs();
    buildForm();

    $$('[data-dl]').forEach(function (b) { b.addEventListener('click', function () { download(b.getAttribute('data-dl')); }); });
    $('#out-size').addEventListener('change', function () { $('#out-custom-wrap').hidden = this.value !== 'custom'; refresh(); });
    $('#pdf-page').addEventListener('change', function () { pageTouched = true; });
    $('#out-custom').addEventListener('input', refreshSoon);
    $('#out-custom').addEventListener('change', function () { this.value = outSize(); });
    $('#out-name').addEventListener('input', function () { nameEdited = !!this.value.trim(); });
    $('#btn-copy').addEventListener('click', copyImage);
    $('#btn-save').addEventListener('click', function () { if (current) save(record(current), true); });
    $('#btn-clear').addEventListener('click', function () { values[typeId] = {}; nameEdited = false; buildForm(); refresh(); var f = $('#data-form input, #data-form textarea'); if (f) f.focus(); });
    $('#btn-reset').addEventListener('click', function () { style = C.defaults(); autoCaption = false; refresh(); U.toast('Đã đặt lại kiểu dáng mặc định.'); });
    $('#preview').addEventListener('click', function () { if (current) openZoom(current, current.payload, current.title); });
    $('#data-form').addEventListener('submit', function (e) { e.preventDefault(); });

    $('#zoom-close').addEventListener('click', function () { $('#zoom').close(); });
    $('#zoom').addEventListener('click', function (e) { if (e.target === this) this.close(); });
    $('#zoom-range').addEventListener('input', function () { setZoom(+this.value); });
    $('#zoom-fit').addEventListener('click', zoomFit);
    $('#zoom-100').addEventListener('click', function () { setZoom(100); });

    $('#hist-on').addEventListener('change', function () { A.history.setEnabled(this.checked); U.toast(this.checked ? 'Đã bật lưu lịch sử.' : 'Đã tắt. Mã tạo từ bây giờ không được lưu, các mã cũ vẫn còn.'); });
    $('#hist-find').addEventListener('input', U.debounce(renderHistory, 200));
    $('#hist-clear').addEventListener('click', function () {
      U.ask('Xóa toàn bộ lịch sử?', 'Tất cả mã đã lưu trên trình duyệt này sẽ bị xóa và không khôi phục được.', [{ label: 'Xóa toàn bộ', value: true, kind: 'danger' }, { label: 'Giữ lại', value: null }])
        .then(function (ok) { if (ok) A.history.clear().then(function () { renderHistory(); U.toast('Đã xóa toàn bộ lịch sử.'); }); });
    });

    A.batch.init({ getStyle: function () { return style; }, getValues: function (id) { return values[id] || {}; }, openType: function (id) { typeId = id; syncType(); setType(id); }, preview: openZoom, save: function (rec) { save(rec); } });

    $('#dock-thumb').addEventListener('click', function () { $('#stage').scrollIntoView({ block: 'start', behavior: 'smooth' }); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { stageVisible = e[0].isIntersecting; updateDock(); }, { threshold: 0 }).observe($('#finder'));

    window.addEventListener('hashchange', route);
    route();
    A.libs.load('qrcode').then(function () { refresh(); return drawFrameThumbs(); }).catch(function (e) { setScan('bad', e.message); setButtons(false); });
  }
  init();
})();
