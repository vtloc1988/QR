/** Tạo mã QR hàng loạt: đọc dữ liệu dán / Excel / CSV, kiểm tra từng dòng, xuất ZIP hoặc PDF. */
window.QRApp = window.QRApp || {};
QRApp.batch = (function () {
  'use strict';
  var U = QRApp.utils, $ = U.$, el = U.el, icon = QRApp.icons.svg, C = QRApp.customizer;
  var MAX_ROWS = 1000;

  var S = { rows: [], map: {}, header: false, workbook: null, results: [], errors: [], run: 0, busy: false, style: null };
  var hooks = {};

  /* ---------- Đọc bảng ---------- */
  /** Đọc văn bản phân tách; ô có dấu ngoặc kép chỉ được hiểu là "ô trích dẫn" khi đóng ngoặc đúng chỗ. */
  function parseTable(text, sep) {
    var rows = [], row = [], i = 0, n;
    text = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    n = text.length;
    while (i <= n) {
      var cell, end;
      if (text[i] === '"') {
        var j = i + 1, buf = '';
        for (;;) {
          var q = text.indexOf('"', j);
          if (q < 0) { buf = null; break; }
          buf += text.slice(j, q);
          if (text[q + 1] === '"') { buf += '"'; j = q + 2; continue; }
          j = q + 1; break;
        }
        if (buf !== null && (j >= n || text[j] === '\n' || (sep && text[j] === sep))) { cell = buf; end = j; }
      }
      if (cell === undefined) {
        end = i;
        while (end < n && text[end] !== '\n' && text[end] !== sep) end++;
        cell = text.slice(i, end);
      }
      row.push(cell.trim());
      cell = undefined;
      if (end >= n || text[end] === '\n') { rows.push(row); row = []; }
      if (end >= n) break;
      i = end + 1;
    }
    while (rows.length && rows[rows.length - 1].every(function (c) { return !c; })) rows.pop();
    return rows;
  }
  function toTsv(rows) {
    return rows.map(function (r) {
      return r.map(function (c) {
        c = String(c === undefined || c === null ? '' : c);
        return /[\t\n"]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
      }).join('\t');
    }).join('\n');
  }
  function toCsv(rows) {
    return '\ufeff' + rows.map(function (r) {
      return r.map(function (c) { c = String(c); return /[",;\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',');
    }).join('\r\n');
  }
  function sniff(text) {
    var line = text.replace(/"[^"]*"/g, '').split(/\r?\n/).filter(function (l) { return l.trim(); }).slice(0, 10), best = ',', top = 0;
    ['\t', ';', ','].forEach(function (s) {
      var counts = line.map(function (l) { return l.split(s).length - 1; });
      var score = Math.min.apply(null, counts) * 100 + counts.reduce(function (a, b) { return a + b; }, 0);
      if (score > top) { top = score; best = s; }
    });
    return top ? best : null;
  }
  function decodeText(buf) {
    var b = new Uint8Array(buf);
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
    if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1258').decode(buf).normalize('NFC'); }
  }

  /** Trang tính → bảng chữ; giữ số 0 đầu, ngày giờ và cả liên kết ẩn sau chữ hiển thị. */
  function sheetRows(ws) {
    var X = window.XLSX;
    if (!ws || !ws['!ref']) return [];
    var rg = X.utils.decode_range(ws['!ref']), rows = [], links = {}, r, c;
    rg.e.r = Math.min(rg.e.r, rg.s.r + 20000); rg.e.c = Math.min(rg.e.c, rg.s.c + 60);
    for (r = rg.s.r; r <= rg.e.r; r++) {
      var row = [];
      for (c = rg.s.c; c <= rg.e.c; c++) {
        var x = ws[X.utils.encode_cell({ r: r, c: c })], v = '';
        if (x) {
          if (x.t === 'd' || (x.t === 'n' && x.z && X.SSF.is_date(x.z))) {
            var p = x.t === 'd' ? null : X.SSF.parse_date_code(x.v), d = x.v;
            v = p ? p.y + '-' + U.pad(p.m) + '-' + U.pad(p.d) + (p.H || p.M || x.v % 1 ? ' ' + U.pad(p.H) + ':' + U.pad(p.M) : '')
              : d.getFullYear() + '-' + U.pad(d.getMonth() + 1) + '-' + U.pad(d.getDate()) + ' ' + U.pad(d.getHours()) + ':' + U.pad(d.getMinutes());
          } else if (x.t === 'n') v = !x.z || x.z === 'General' ? String(x.v) : (x.w || String(x.v));
          else if (x.t === 'b') v = x.v ? 'Có' : 'Không';
          else if (x.t !== 'e' && x.v !== undefined) v = String(x.v);
          var target = x.l && x.l.Target;
          if (target && /^https?:/i.test(target) && v.trim() !== target && !/^(https?:\/\/|www\.)/i.test(v.trim())) (links[c] = links[c] || {})[r] = target;
        }
        row.push(v.trim());
      }
      rows.push(row);
    }
    // Liên kết ẩn sau chữ hiển thị: nếu cột vốn chứa đường dẫn thì thay ngay tại ô, nếu không thì thêm một cột địa chỉ thật.
    Object.keys(links).forEach(function (col) {
      var k = col - rg.s.c, isLinkCol = rows.some(function (row) { return /^(https?:\/\/|www\.)/i.test(row[k]); });
      rows.forEach(function (row, i) {
        var hit = links[col][i + rg.s.r];
        if (isLinkCol) { if (hit) row[k] = hit; } else row.push(hit || (i === 0 && row[k] ? 'Liên kết' : ''));
      });
    });
    while (rows.length && rows[rows.length - 1].every(function (c) { return !c; })) rows.pop();
    return rows;
  }

  function readFile(file) {
    if (!file) return;
    var ext = (file.name.match(/\.([^.]+)$/) || [])[1], csv = /^(csv|tsv|txt)$/i.test(ext);
    if (!csv && !/^(xlsx|xlsm|xls)$/i.test(ext)) return U.toast('Chỉ nhận tệp .xlsx, .xls, .csv hoặc .txt.', 'bad');
    if (file.size > 20 * 1048576) return U.toast('Tệp lớn hơn 20 MB. Hãy tách nhỏ danh sách.', 'bad');
    file.arrayBuffer().then(function (buf) {
      S.workbook = null;
      $('#batch-sheet-row').hidden = true;
      if (csv) {
        var text = decodeText(buf);
        return parseTable(text, /txt/i.test(ext) ? (text.indexOf('\t') >= 0 ? '\t' : null) : sniff(text));
      }
      // Tệp .xlsx thật luôn bắt đầu bằng chữ ký ZIP (PK) hoặc OLE (tệp có mật khẩu).
      var sig = new Uint8Array(buf.slice(0, 4)).join();
      if (!/^xls$/i.test(ext) && sig !== '80,75,3,4' && sig !== '208,207,17,224') throw new Error('Tệp hỏng');
      return QRApp.libs.load('xlsx').then(function () {
        var wb = window.XLSX.read(buf, { type: 'array', cellNF: true, cellText: true });
        S.workbook = wb;
        var sel = $('#batch-sheet');
        sel.replaceChildren.apply(sel, wb.SheetNames.map(function (n) { return el('option', { value: n, text: n }); }));
        $('#batch-sheet-row').hidden = wb.SheetNames.length < 2;
        var first = wb.SheetNames.filter(function (n) { return sheetRows(wb.Sheets[n]).length; })[0];
        if (!first) return [];
        sel.value = first;
        return sheetRows(wb.Sheets[first]);
      });
    }).then(function (rows) {
      if (!rows.length) return U.toast('Tệp "' + file.name + '" không có dữ liệu.', 'warn');
      setText(toTsv(rows));
      U.toast('Đã đọc ' + rows.length + ' dòng từ "' + file.name + '".');
    }).catch(function (e) {
      U.toast(/thư viện/.test(e.message) ? e.message : 'Không đọc được tệp "' + file.name + '". Tệp có thể bị hỏng hoặc đặt mật khẩu.', 'bad');
    });
  }

  /** Loại dùng chung nội dung (thiệp mời): lấy phần chung từ biểu mẫu ở mục Tạo mã QR, danh sách chỉ chứa phần riêng. */
  function build(t, v) { return t.build(t.batchShared ? Object.assign({}, hooks.getValues(t.id), v) : v); }

  /* ---------- Ghép cột ---------- */
  function type() { return QRApp.types.get($('#batch-type').value); }
  function batchFields(t) { return t.fields.filter(function (f) { return !f.noBatch; }); }
  function norm(s) { return U.stripAccents(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  var NAME_ALIASES = ['ten', 'nhan', 'ten tep', 'ten file', 'ten bai', 'ten tai lieu', 'ghi chu', 'tieu de', 'label', 'name', 'bai'];

  function matchHeader(row, t) {
    var fields = batchFields(t), map = {}, used = {}, cells = row.map(norm);
    function pass(list, test) {
      list.forEach(function (f) {
        if (map[f.key] !== undefined) return;
        var i = cells.findIndex(function (c, k) { return c && !used[k] && f.names.some(function (a) { return test(c, a); }); });
        if (i >= 0) { map[f.key] = i; used[i] = 1; }
      });
    }
    var list = fields.map(function (f) { return { key: f.key, names: (f.aliases || []).map(norm).concat(norm(f.label)) }; });
    pass(list, function (c, a) { return c === a; });
    if (t.id !== 'text') pass(list, function (c, a) { return a.length > 3 && c.indexOf(a) >= 0 && c.length < 40; });
    var nm = [{ key: '_name', names: NAME_ALIASES }];
    pass(nm, function (c, a) { return c === a; });
    pass(nm, function (c, a) { return a.length > 2 && c.indexOf(a) === 0 && c.length < 40; });
    return map;
  }
  function guess(rows, t) {
    var fields = batchFields(t), cols = Math.max.apply(null, rows.map(function (r) { return r.length; }).concat(1));
    var first = rows[0] || [], hm = matchHeader(first, t), main = fields.filter(function (f) { return f.required; })[0] || fields[0];
    // Dòng tiêu đề: có tên cột quen thuộc và bản thân dòng đó không phải dữ liệu hợp lệ.
    var looksData = t.isLink || t.id === 'phone' || t.id === 'email' ? first.some(function (c) { var o = {}; o[main.key] = c; var b = build(t, o); return b.payload && /[.\d]/.test(c); }) : false;
    var hits = Object.keys(hm).filter(function (k) { return k !== '_name'; }).length;
    var header = rows.length > 1 && !looksData && hits >= Math.min(2, fields.length);
    if (!header && rows.length > 1 && !looksData && t.isLink && first.some(Boolean)) {
      header = !first.some(function (c) { return !QRApp.types.checkUrl(c).error && c; });
    }
    var map = header ? hm : {}, body = header ? rows.slice(1) : rows;
    function score(col) {
      return body.slice(0, 50).filter(function (r) { var o = {}; o[main.key] = r[col]; var b = r[col] ? build(t, o) : {}; return b.payload; }).length;
    }
    if (map[main.key] === undefined || (t.isLink && !score(map[main.key]))) {
      if (fields.length === 1) {
        // Một trường: chọn cột có nhiều ô hợp lệ nhất; cột còn lại làm tên.
        var best = 0, top = -1;
        for (var c = 0; c < cols; c++) { var s = score(c); if (s > top) { top = s; best = c; } }
        if (t.id === 'text' && !header) best = 0;
        map[main.key] = best;
        if (map._name === best) delete map._name;
      } else if (!header) fields.forEach(function (f, i) { if (i < cols) map[f.key] = i; });
    }
    if (map._name === undefined) {
      if (fields.length === 1) {
        for (var k = 0; k < cols; k++) if (k !== map[main.key] && body.some(function (r) { return r[k] && !/^\d{1,4}$/.test(r[k]); })) { map._name = k; break; }
      } else if (!header && cols > fields.length) map._name = fields.length;
    }
    // Danh sách khách: tệp đặt theo tên khách, trừ khi có hẳn cột nhãn hoặc tên tệp.
    if (t.batchShared && map._name !== undefined && !(header && /nhan|tep|file/.test(norm(first[map._name] || '')))) delete map._name;
    return { header: header, map: map };
  }

  function colLetter(i) { return i < 26 ? String.fromCharCode(65 + i) : 'A' + String.fromCharCode(39 + i); }
  function renderMapping() {
    var box = $('#batch-map'), t = type(), rows = S.rows, cols = Math.max.apply(null, rows.map(function (r) { return r.length; }).concat(0));
    box.replaceChildren();
    $('#batch-map-wrap').hidden = !rows.length;
    if (!rows.length) return;
    $('#batch-header').checked = S.header;
    batchFields(t).map(function (f) { return { key: f.key, label: f.label + (f.required ? ' *' : '') }; })
      .concat([{ key: '_name', label: 'Tên / nhãn của mã' }]).forEach(function (f) {
        var sel = el('select', { id: 'map-' + f.key, onchange: function () { if (sel.value === '') delete S.map[f.key]; else S.map[f.key] = +sel.value; summary(); } });
        sel.appendChild(el('option', { value: '', text: '(không dùng)' }));
        for (var i = 0; i < cols; i++) {
          var smp = (rows[0][i] || (rows[1] || [])[i] || '').slice(0, 28);
          sel.appendChild(el('option', { value: i, text: 'Cột ' + colLetter(i) + (smp ? ': ' + smp : '') }));
        }
        sel.value = S.map[f.key] === undefined ? '' : S.map[f.key];
        box.appendChild(el('div', { class: 'field' }, [el('label', { for: 'map-' + f.key, text: f.label }), sel]));
      });
    summary();
  }

  /** Kiểm tra từng dòng → { ok: [{line, values, payload, name}], errors: [{line, reason, raw}] } */
  function evaluate() {
    var t = type(), ok = [], errors = [], seen = {}, fields = batchFields(t);
    S.rows.forEach(function (r, i) {
      if (S.header && i === 0) return;
      if (r.every(function (c) { return !c; })) return;
      var line = i + 1, v = {}, name = S.map._name === undefined ? '' : (r[S.map._name] || ''), raw = r.filter(Boolean).join(' | ');
      fields.forEach(function (f) { v[f.key] = S.map[f.key] === undefined ? '' : (r[S.map[f.key]] || ''); });
      if (t.batchShared && !v[fields[0].key]) return errors.push({ line: line, reason: 'Thiếu tên khách mời.', raw: raw });
      var b = build(t, v);
      if (b.empty) return errors.push({ line: line, reason: 'Thiếu dữ liệu ở cột "' + (fields.filter(function (f) { return f.required; })[0] || fields[0]).label + '".', raw: raw });
      if (b.errors) return errors.push({ line: line, reason: Object.keys(b.errors).map(function (k) { return b.errors[k]; }).join(' '), raw: raw });
      if (ok.length >= MAX_ROWS) return errors.push({ line: line, reason: 'Vượt quá ' + MAX_ROWS + ' mã mỗi lần tạo. Hãy tách danh sách.', raw: raw });
      var warn = b.warnings.slice();
      if (t.batchShared) name = name || v[fields[0].key];
      if (seen[b.payload] && !b.card) warn.push('Trùng nội dung với dòng ' + seen[b.payload] + '.'); else seen[b.payload] = line;
      ok.push({ line: line, values: v, payload: b.payload, title: b.title, name: name, warnings: warn, card: b.card || null });
    });
    return { ok: ok, errors: errors };
  }
  function shared() {
    var t = type(), box = $('#batch-shared'), v = t.batchShared ? hooks.getValues(t.id) : null, ready = v && build(t, { guest: 'Khách' }).payload;
    box.hidden = !v;
    if (!v) return;
    box.className = 'notice ' + (ready ? 'info' : 'warn');
    box.replaceChildren(ready ? 'Mỗi dòng là một khách mời. Nội dung chung lấy từ thiệp “' + (v.name || 'chưa đặt tên') + '” ở mục ' : 'Danh sách chỉ cần tên khách. Trước hết, hãy điền tên sự kiện, thời gian và chọn mẫu thiệp ở mục ',
      el('a', { href: '#tao-ma', text: 'Tạo mã QR, Thiệp mời', onclick: function () { hooks.openType(t.id); } }), '.');
  }
  function summary() {
    shared();
    var s = $('#batch-summary'), btn = $('#batch-run');
    if (!S.rows.length) { s.textContent = ''; btn.disabled = true; btn.lastChild.textContent = 'Tạo mã QR'; return; }
    var e = evaluate();
    btn.disabled = !e.ok.length || S.busy;
    btn.lastChild.textContent = e.ok.length ? 'Tạo ' + e.ok.length + ' mã QR' : 'Tạo mã QR';
    s.replaceChildren(el('strong', { text: e.ok.length + ' dòng hợp lệ' }), e.errors.length ? el('span', { class: 'txt-bad', text: ', ' + e.errors.length + ' dòng lỗi (xem bên dưới)' }) : '');
    renderErrors(e.errors);
    var short = e.ok.filter(function (x) { return x.warnings.some(function (w) { return /mất số 0/.test(w); }); }).length;
    $('#batch-zero').hidden = !short;
    $('#batch-zero-text').textContent = short + ' số điện thoại có thể đã bị Excel làm mất số 0 ở đầu.';
  }
  function addZeros() {
    var col = S.map.phone;
    S.rows.forEach(function (r, i) {
      if (i === 0 && S.header) return;
      var c = String(r[col] || '').replace(/[\s.\-]/g, '');
      if (/^[35789]\d{8}$/.test(c)) r[col] = '0' + c;
    });
    $('#batch-text').value = toTsv(S.rows);
    summary();
  }
  function renderErrors(list) {
    S.errors = list;
    var box = $('#batch-errors');
    box.hidden = !list.length;
    if (!list.length) return;
    $('#batch-errors-title').textContent = list.length + ' dòng chưa tạo được mã';
    var ul = $('#batch-errors-list');
    ul.replaceChildren.apply(ul, list.slice(0, 100).map(function (e) {
      return el('li', {}, [
        el('button', { type: 'button', class: 'link', text: 'Dòng ' + e.line, title: 'Chọn dòng này trong ô dữ liệu', onclick: function () { selectLine(e.line); } }),
        el('span', { text: e.reason }), e.raw ? el('code', { text: e.raw.slice(0, 90) }) : null
      ]);
    }));
    if (list.length > 100) ul.appendChild(el('li', { text: '… và ' + (list.length - 100) + ' dòng khác.' }));
  }
  function selectLine(line) {
    var ta = $('#batch-text'), before = toTsv(S.rows.slice(0, line - 1)), start = line > 1 ? before.length + 1 : 0, txt = toTsv([S.rows[line - 1]]);
    // Chỉ chuẩn hóa ô nhập khi vị trí chưa khớp.
    if (ta.value.substr(start, txt.length) !== txt) ta.value = toTsv(S.rows);
    ta.focus();
    ta.setSelectionRange(start, start + txt.length);
    ta.scrollTop = Math.max(0, (line - 3) * 22);
  }

  function setText(txt) { $('#batch-text').value = txt; onText(); }
  function onText() {
    var txt = $('#batch-text').value;
    S.rows = txt.trim() ? parseTable(txt, txt.indexOf('\t') >= 0 ? '\t' : null) : [];
    var g = S.rows.length ? guess(S.rows, type()) : { header: false, map: {} };
    S.header = g.header; S.map = g.map;
    renderMapping();
    if (!S.rows.length) { renderErrors([]); $('#batch-zero').hidden = true; summary(); }
  }

  /* ---------- Tạo mã ---------- */
  function styleFor(item) {
    var st = Object.assign({}, S.style);
    if (item.card) st.card = item.card;
    if ($('#batch-caption').checked) st.textBottom = item.name || item.title;
    return st;
  }
  function composeItem(item) { return C.compose(item.payload, item.style); }

  function fileNames(items) {
    var mode = $('#batch-naming').value, used = {}, width = Math.max(2, String(items.length).length);
    items.forEach(function (it, i) {
      var no = String(i + 1).padStart(width, '0'), base = U.safeFileName(it.name || it.title);
      var n = mode === 'number' ? 'QR-' + no : mode === 'data' ? U.safeFileName(it.title) : mode === 'both' ? no + '-' + base : base;
      n = n || 'QR-' + no;
      var k = n.toLowerCase();
      if (used[k]) { do { used[k]++; } while (used[k + '-' + used[k]]); n += '-' + used[k]; used[n.toLowerCase()] = 1; } else used[k] = 1;
      it.file = n;
    });
  }

  function progress(text, done, total) {
    var p = $('#batch-progress');
    p.hidden = text === null;
    if (text === null) return;
    $('#batch-progress-text').textContent = text + ' ' + done + '/' + total;
    $('#batch-progress progress').max = total;
    $('#batch-progress progress').value = done;
  }
  function busy(v) {
    S.busy = v;
    U.$$('#batch-out button, #batch-out select').forEach(function (b) { b.disabled = v; });
    $('#batch-run').disabled = v || !S.rows.length;
  }

  function generate() {
    var e = evaluate();
    if (!e.ok.length) return Promise.resolve();
    var token = ++S.run, grid = $('#batch-grid'), items = e.ok, bad = e.errors.slice(), done = [], unread = 0;
    S.style = JSON.parse(JSON.stringify(hooks.getStyle()));
    S.results = [];
    grid.replaceChildren();
    $('#batch-result').hidden = false;
    busy(true);
    var chain = Promise.resolve();
    items.forEach(function (it, i) {
      chain = chain.then(function () {
        if (token !== S.run) return;
        it.style = styleFor(it);
        return composeItem(it).then(function (r) {
          return QRApp.exporter.scan(r.scene, it.payload).then(function (ok) {
            it.scanned = ok; if (!ok) unread++;
            it.info = r.qr;
            it.thumb = C.toCanvas(r.scene, 220);
            done.push(it);
          });
        }).catch(function (err) { bad.push({ line: it.line, reason: err.message, raw: it.payload.slice(0, 90) }); })
          .then(function () { progress('Đang tạo và quét thử', i + 1, items.length); return U.nextFrame(); });
      });
    });
    return chain.then(function () {
      if (token !== S.run) return;
      progress(null); busy(false);
      S.results = done;
      renderResults();
      renderErrors(bad.sort(function (a, b) { return a.line - b.line; }));
      U.toast('Đã tạo ' + done.length + ' mã QR' + (unread ? ', ' + unread + ' mã nên kiểm tra lại bằng điện thoại' : ', tất cả đều quét thử được') + '.', unread ? 'warn' : 'ok');
      $('#batch-result').scrollIntoView({ block: 'start', behavior: 'smooth' });
      if (done.length && done[0].card) $('#batch-cols').value = '2'; // thiệp cần đủ lớn để mã dễ quét
      if (done.length) hooks.save({
        kind: 'batch', type: type().id, text: $('#batch-text').value, title: done.length + ' mã ' + type().name, style: S.style, values: type().batchShared ? Object.assign({}, hooks.getValues(type().id)) : null,
        batch: { map: S.map, header: S.header, caption: $('#batch-caption').checked, naming: $('#batch-naming').value }, count: done.length
      });
    });
  }

  function renderResults() {
    var grid = $('#batch-grid');
    fileNames(S.results);
    $('#batch-count').textContent = S.results.length + ' mã QR';
    $('#batch-result').hidden = !S.results.length;
    grid.replaceChildren.apply(grid, S.results.map(function (it) {
      var card = el('li', { class: 'bcard' }, [
        el('button', { type: 'button', class: 'bthumb', title: 'Xem trước', 'aria-label': 'Xem trước ' + (it.name || it.title), onclick: function () { preview(it); } }, [it.thumb]),
        el('div', { class: 'bname', text: it.name || it.title, title: it.payload }),
        el('div', { class: 'bfile', text: it.file }),
        it.scanned ? null : el('div', { class: 'bwarn', text: 'Chưa tự quét được, hãy thử bằng điện thoại.' }),
        it.warnings.length ? el('div', { class: 'bwarn', text: it.warnings.join(' ') }) : null,
        el('div', { class: 'bact' }, [
          el('button', { type: 'button', class: 'btn sm', html: icon('download', 16) + '<span>Tải</span>', 'aria-label': 'Tải ' + it.file, onclick: function () { downloadOne(it); } }),
          el('button', { type: 'button', class: 'btn sm ghost', html: icon('trash-2', 16), title: 'Bỏ mã này', 'aria-label': 'Bỏ ' + it.file, onclick: function () { S.results.splice(S.results.indexOf(it), 1); renderResults(); } })
        ])
      ]);
      return card;
    }));
  }
  function preview(it) {
    composeItem(it).then(function (r) { hooks.preview(r, it.payload, it.name || it.title); });
  }
  function outOpts(it) {
    return { size: +$('#batch-size').value, title: it.name || it.title, pdf: { page: it.card ? 'a5' : 'fit', cm: 8 } };
  }
  function downloadOne(it) {
    var f = $('#batch-format').value;
    composeItem(it).then(function (r) { return QRApp.exporter.toBlob(r.scene, f, outOpts(it)); }).then(function (b) {
      U.downloadBlob(b, it.file + '.' + QRApp.exporter.FORMATS[f].ext);
    }).catch(function (e) { U.toast(e.message, 'bad'); });
  }

  function downloadZip() {
    var f = $('#batch-format').value, ext = QRApp.exporter.FORMATS[f].ext, items = S.results.slice();
    busy(true);
    return QRApp.libs.load('jszip').then(function () {
      var zip = new window.JSZip(), chain = Promise.resolve(), list = [['STT', 'Tên tệp', 'Tên / nhãn', 'Nội dung mã QR']];
      items.forEach(function (it, i) {
        chain = chain.then(function () {
          return composeItem(it).then(function (r) { return QRApp.exporter.toBlob(r.scene, f, outOpts(it)); }).then(function (b) {
            return b.arrayBuffer();
          }).then(function (buf) {
            zip.file(it.file + '.' + ext, buf, { compression: f === 'svg' ? 'DEFLATE' : 'STORE' });
            list.push([i + 1, it.file + '.' + ext, it.name, it.payload]);
            progress('Đang đóng gói', i + 1, items.length);
            return U.nextFrame();
          });
        });
      });
      return chain.then(function () {
        zip.file('_danh-sach.csv', toCsv(list));
        return zip.generateAsync({ type: 'blob' });
      });
    }).then(function (b) {
      U.downloadBlob(b, 'QR-Code-' + type().fileName + '-' + items.length + '-ma.zip');
      U.toast('Đã tải tệp ZIP gồm ' + items.length + ' mã QR (' + U.formatBytes(b.size) + ').');
    }).catch(function (e) { U.toast(e.message, 'bad'); }).then(function () { progress(null); busy(false); });
  }
  function downloadSheet() {
    var items = S.results.slice(), cols = +$('#batch-cols').value;
    busy(true);
    return QRApp.exporter.toSheet(items.length, function (i) { return composeItem(items[i]).then(function (r) { return r.scene; }); }, cols, function (n) {
      progress('Đang dàn trang', n, items.length);
    }).then(function (b) {
      U.downloadBlob(b, 'QR-Code-' + type().fileName + '-in-A4.pdf');
      U.toast('Đã tải PDF khổ A4 gồm ' + items.length + ' mã, có đường cắt.');
    }).catch(function (e) { U.toast(e.message, 'bad'); }).then(function () { progress(null); busy(false); });
  }

  /* ---------- Tệp mẫu ---------- */
  var SAMPLES = {
    url: [['https://vi.wikipedia.org/wiki/Mã_QR', 'Bài 1 - Mã QR'], ['https://www.openstreetmap.org', 'Bài 2 - Bản đồ'], ['https://phet.colorado.edu/vi/', 'Bài 3 - Mô phỏng']],
    document: [['https://drive.google.com/file/d/ma-tai-lieu-1/view', 'Đề cương ôn tập chương 1'], ['https://drive.google.com/file/d/ma-tai-lieu-2/view', 'Phiếu bài tập số 2']],
    text: [['Câu 1: Thủ đô của Việt Nam là thành phố nào?', 'Câu 1'], ['Câu 2: 15 × 4 bằng bao nhiêu?', 'Câu 2']],
    wifi: [['Lop-10A1', 'WPA', 'matkhau123', 'Không', 'Lớp 10A1'], ['Thu-Vien', 'Không mật khẩu', '', 'Không', 'Thư viện']],
    email: [['toan@truong.edu.vn', 'Nộp bài Toán', 'Em gửi thầy/cô bài tập.', 'Tổ Toán'], ['van@truong.edu.vn', 'Nộp bài Văn', '', 'Tổ Văn']],
    phone: [['0912345678', 'Văn phòng'], ['02838123456', 'Phòng đào tạo']],
    sms: [['0912345678', 'Em xin phép nghỉ học hôm nay.', 'Xin nghỉ học']],
    vcard: [['Nguyễn Văn An', '0912345678', 'an@truong.edu.vn', 'Trường THPT Mẫu', 'Giáo viên Toán', '1 Đường Mẫu, TP. Hồ Chí Minh', 'https://truong.edu.vn', 'Thầy An']],
    location: [['21.0285', '105.8542', '', '', 'Hồ Gươm'], ['', '', 'Dinh Độc Lập, TP. Hồ Chí Minh', '', 'Dinh Độc Lập']],
    invite: [['Cô Nguyễn Thị Lan', 'Cô Lan'], ['Thầy Trần Văn Hùng', 'Thầy Hùng'], ['Phụ huynh em Lê Minh Anh', 'PH Minh Anh']],
    event: [['Họp phụ huynh', 'Hội trường A', '10/01/2027 08:00', '10/01/2027 10:00', '', 'Mang theo sổ liên lạc', 'Họp phụ huynh']],
    zalo: [['https://zalo.me/0912345678', 'Cô Hoa']], facebook: [['https://www.facebook.com/facebook', 'Trang mẫu']], youtube: [['https://www.youtube.com/@YouTube', 'Kênh mẫu']]
  };
  function sampleRows() {
    var t = type();
    return [batchFields(t).map(function (f) { return f.label; }).concat('Tên / nhãn')].concat(SAMPLES[t.id]);
  }
  function downloadTemplate() {
    QRApp.libs.load('xlsx').then(function () {
      var X = window.XLSX, ws = X.utils.aoa_to_sheet(sampleRows()), rows = sampleRows();
      ws['!cols'] = rows[0].map(function (_, i) { return { wch: Math.min(48, Math.max.apply(null, rows.map(function (r) { return String(r[i] || '').length; })) + 4) }; });
      var wb = X.utils.book_new();
      X.utils.book_append_sheet(wb, ws, 'Danh sach');
      var buf = X.write(wb, { type: 'array', bookType: 'xlsx' });
      U.downloadBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'Mau-QR-hang-loat-' + type().fileName + '.xlsx');
    }).catch(function (e) { U.toast(e.message, 'bad'); });
  }

  /** Mở lại một loạt đã lưu trong lịch sử. */
  function restore(rec) {
    $('#batch-type').value = rec.type;
    $('#batch-caption').checked = rec.batch.caption;
    $('#batch-naming').value = rec.batch.naming;
    setText(rec.text);
    S.map = rec.batch.map; S.header = rec.batch.header;
    renderMapping();
  }

  /** h: { getValues(typeId), openType(typeId), getStyle, preview(result, payload, title), save(record) } */
  function init(h) {
    hooks = h;
    var sel = $('#batch-type');
    QRApp.types.list.forEach(function (t) { sel.appendChild(el('option', { value: t.id, text: t.name })); });
    sel.addEventListener('change', onText);
    $('#batch-text').addEventListener('input', U.debounce(onText, 200));
    $('#batch-header').addEventListener('change', function () { S.header = this.checked; summary(); });
    $('#batch-sheet').addEventListener('change', function () { setText(toTsv(sheetRows(S.workbook.Sheets[this.value]))); });
    $('#batch-file').addEventListener('change', function () { readFile(this.files[0]); this.value = ''; });
    $('#batch-sample').addEventListener('click', function () { setText(toTsv(sampleRows())); });
    $('#batch-template').addEventListener('click', downloadTemplate);
    $('#batch-clear').addEventListener('click', function () { S.workbook = null; $('#batch-sheet-row').hidden = true; setText(''); $('#batch-text').focus(); });
    $('#batch-zero button').addEventListener('click', addZeros);
    $('#batch-run').addEventListener('click', generate);
    $('#batch-stop').addEventListener('click', function () { S.run++; progress(null); busy(false); $('#batch-result').hidden = true; summary(); });
    $('#batch-zip').addEventListener('click', downloadZip);
    $('#batch-pdf').addEventListener('click', downloadSheet);
    $('#batch-naming').addEventListener('change', function () { if (S.results.length) renderResults(); });
    var drop = $('#batch-drop');
    ['dragenter', 'dragover'].forEach(function (n) { drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (n) { drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { if (e.dataTransfer.files.length) readFile(e.dataTransfer.files[0]); });
    summary();
  }

  return { init: init, restore: restore, refresh: function () { if (S.rows.length && type().batchShared) onText(); else summary(); }, _test: { parseTable: parseTable, guess: guess, toTsv: toTsv } };
})();
