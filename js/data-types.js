/**
 * Định nghĩa 13 loại dữ liệu: biểu mẫu, kiểm tra hợp lệ và cách mã hóa thành nội dung QR.
 *
 * Mỗi loại có build(values) trả về:
 *   { empty: true }                                   – chưa nhập gì
 *   { errors: { tênTrường: 'lý do' } }                – dữ liệu sai
 *   { payload: '...', title: '...', warnings: [...] } – dùng được
 */
window.QRApp = window.QRApp || {};
QRApp.types = (function () {
  'use strict';
  var U = QRApp.utils;

  /* ---------- Hàm kiểm tra dùng chung ---------- */
  function t(v) { return String(v === undefined || v === null ? '' : v).trim(); }

  function checkUrl(raw) {
    var s = t(raw), u;
    if (!s) return { empty: true };
    if (/\s/.test(s)) return { error: 'Đường dẫn không được chứa khoảng trắng.' };
    if (/^(javascript|data|vbscript|file|blob):/i.test(s)) return { error: 'Chỉ nhận đường dẫn bắt đầu bằng http:// hoặc https://.' };
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
    if (!/^https?:\/\//i.test(s)) return { error: 'Chỉ nhận đường dẫn bắt đầu bằng http:// hoặc https://.' };
    try { u = new URL(s); } catch (e) { return { error: 'Đường dẫn không hợp lệ. Ví dụ đúng: https://example.com/bai-1' }; }
    if (!/^([^.]+\.)+[^.\d][^.]+$|^\d{1,3}(\.\d{1,3}){3}$/.test(u.hostname.replace(/\.$/, ''))) {
      return { error: 'Tên miền chưa đúng, ví dụ đúng: example.com' };
    }
    // Chữ có dấu trong đường dẫn được mã hóa để mọi ứng dụng quét đều mở đúng.
    return { url: /[^\x20-\x7e]/.test(s) ? u.href : s, host: u.hostname.toLowerCase().replace(/^www\./, '') };
  }

  function checkPhone(raw) {
    var s = t(raw);
    if (!s) return { empty: true };
    s = s.replace(/[\s.\-()\u00a0]/g, '');
    if (!/^\+?\d{3,15}$/.test(s)) return { error: 'Số điện thoại chỉ gồm 3–15 chữ số, có thể bắt đầu bằng dấu +.' };
    return { phone: s, warning: /^[35789]\d{8}$/.test(s) ? 'Số có 9 chữ số, có thể bị mất số 0 ở đầu.' : null };
  }

  function checkEmail(raw) {
    var s = t(raw);
    if (!s) return { empty: true };
    if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]{2,}$/.test(s)) return { error: 'Địa chỉ email chưa đúng, ví dụ đúng: ten@truong.edu.vn' };
    return { email: s };
  }

  function onHost(host, list) {
    return list.some(function (d) { return host === d || host.slice(-d.length - 1) === '.' + d; });
  }

  /** Nhận 25/12/2026 08:30, 2026-12-25 08:30, 2026-12-25T08:30 hoặc chỉ có ngày. */
  function parseDateTime(raw) {
    var s = t(raw), m, y, mo, d, rest;
    if (!s) return null;
    if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(.*)$/))) { y = +m[1]; mo = +m[2]; d = +m[3]; rest = m[4]; }
    else if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(.*)$/))) { d = +m[1]; mo = +m[2]; y = +m[3]; rest = m[4]; }
    else return undefined;
    var h = 0, mi = 0, hasTime = false;
    rest = rest.replace(/^[T,\s]+/, '').trim();
    if (rest) {
      m = rest.match(/^(\d{1,2})\s*[:hg]\s*(\d{1,2})?(?::\d{1,2})?$/i);
      if (!m) return undefined;
      h = +m[1]; mi = +(m[2] || 0); hasTime = true;
    }
    var dt = new Date(y, mo - 1, d, h, mi);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d || h > 23 || mi > 59) return undefined;
    return { date: dt, hasTime: hasTime };
  }

  function truthy(v) { return v === true || /^(1|x|co|true|yes|an)$/i.test(U.stripAccents(t(v))); }

  function utcStamp(d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''); }
  function dayStamp(d) { return '' + d.getFullYear() + U.pad(d.getMonth() + 1) + U.pad(d.getDate()); }
  /** Ký tự đặc biệt của vCard / iCalendar. */
  function escText(s) { return t(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1'); }
  /** Ký tự đặc biệt của chuỗi WIFI:. */
  function escWifi(s) { return s.replace(/([\\;,":])/g, '\\$1'); }

  /** Địa chỉ trang thiệp online khi phần mềm đang chạy trên mạng; chuỗi rỗng nếu mở từ máy tính. */
  function hostedPage() {
    var l = window.location;
    if (!/^https?:$/.test(l.protocol) || /^(localhost|127\.|0\.|10\.|192\.168\.|\[)/.test(l.hostname)) return '';
    return l.origin + l.pathname.replace(/[^/]*$/, '') + 'thiep.html';
  }

  /** Loại chỉ gồm một đường dẫn; opt.hosts dùng để nhắc khi dán nhầm trang khác. */
  function linkType(opt) {
    return {
      id: opt.id, name: opt.name, icon: opt.icon, fileName: opt.fileName, caption: opt.caption, isLink: true,
      note: opt.note,
      fields: [{ key: 'url', label: opt.label, type: 'url', placeholder: opt.placeholder, required: true, full: true, hint: opt.hint, aliases: ['link', 'url', 'duong dan', 'lien ket', 'dia chi', 'website', 'trang'].concat(opt.aliases || []) }],
      build: function (v) {
        var raw = t(v.url), warnings = [];
        if (!raw) return { empty: true };
        if (opt.expand) raw = opt.expand(raw);
        var r = checkUrl(raw);
        if (r.error) return { errors: { url: r.error } };
        if (opt.hosts && !onHost(r.host, opt.hosts)) warnings.push('Đường dẫn này không thuộc ' + opt.hosts[0] + '. Hãy kiểm tra lại nếu bạn dán nhầm.');
        return { payload: r.url, title: r.url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''), warnings: warnings };
      }
    };
  }

  var LIST = [
    linkType({
      id: 'url', name: 'Website', icon: 'globe', fileName: 'Website', caption: 'Quét để truy cập',
      label: 'Địa chỉ website', placeholder: 'https://example.com', hint: 'Nếu thiếu https://, phần mềm sẽ tự thêm.'
    }),
    {
      id: 'text', name: 'Văn bản', icon: 'type', fileName: 'Van-Ban', caption: 'Quét để đọc nội dung',
      fields: [{ key: 'text', label: 'Nội dung văn bản', type: 'textarea', rows: 5, required: true, full: true, placeholder: 'Nhập hoặc dán nội dung bất kỳ', counter: true, aliases: ['noi dung', 'van ban', 'text', 'du lieu', 'cau hoi'] }],
      build: function (v) {
        var s = String(v.text || '').replace(/\r\n?/g, '\n');
        if (!s.trim()) return { empty: true };
        return { payload: s, title: s.trim().split('\n')[0].slice(0, 80), warnings: [] };
      }
    },
    {
      id: 'wifi', name: 'Wi-Fi', icon: 'wifi', fileName: 'WiFi', caption: 'Quét để kết nối Wi-Fi',
      note: 'Mật khẩu nằm ngay trong mã QR: ai quét được mã đều biết mật khẩu.',
      fields: [
        { key: 'ssid', label: 'Tên mạng (SSID)', type: 'text', required: true, placeholder: 'Đúng cả chữ hoa, chữ thường', aliases: ['ten mang', 'ssid', 'wifi', 'wi-fi', 'mang'] },
        { key: 'security', label: 'Kiểu bảo mật', type: 'select', def: 'WPA', options: [['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP (thiết bị cũ)'], ['nopass', 'Không mật khẩu']], aliases: ['bao mat', 'kieu bao mat', 'security'] },
        { key: 'password', label: 'Mật khẩu', type: 'password', placeholder: 'Ít nhất 8 ký tự với WPA', showIf: function (v) { return v.security !== 'nopass'; }, aliases: ['mat khau', 'password', 'pass'] },
        { key: 'hidden', label: 'Mạng ẩn (không phát tên)', type: 'checkbox', aliases: ['mang an', 'hidden', 'an'] }
      ],
      build: function (v) {
        var ssid = String(v.ssid || ''), pw = String(v.password || ''), sec = U.stripAccents(t(v.security)).toUpperCase(), e = {};
        if (!ssid.trim() && !pw) return { empty: true };
        sec = !sec ? (pw ? 'WPA' : 'nopass') : /WEP/.test(sec) ? 'WEP' : /NOPASS|KHONG|NONE|OPEN|MO/.test(sec) ? 'nopass' : 'WPA';
        if (!ssid.trim()) e.ssid = 'Hãy nhập tên mạng Wi-Fi.';
        if (sec !== 'nopass' && !pw) e.password = 'Hãy nhập mật khẩu, hoặc chọn "Không mật khẩu".';
        else if (sec === 'WPA' && pw.length < 8) e.password = 'Mật khẩu WPA có ít nhất 8 ký tự.';
        if (Object.keys(e).length) return { errors: e };
        return {
          payload: 'WIFI:T:' + sec + ';S:' + escWifi(ssid) + ';' + (sec === 'nopass' ? '' : 'P:' + escWifi(pw) + ';') + (truthy(v.hidden) ? 'H:true;' : '') + ';',
          title: ssid, warnings: []
        };
      }
    },
    {
      id: 'email', name: 'Email', icon: 'mail', fileName: 'Email', caption: 'Quét để gửi email',
      fields: [
        { key: 'to', label: 'Địa chỉ email nhận', type: 'email', required: true, full: true, placeholder: 'ten@truong.edu.vn', aliases: ['email', 'mail', 'dia chi email', 'e-mail'] },
        { key: 'subject', label: 'Tiêu đề', type: 'text', full: true, placeholder: 'Nộp bài tập tuần 5', aliases: ['tieu de', 'chu de', 'subject'] },
        { key: 'body', label: 'Nội dung thư', type: 'textarea', rows: 4, full: true, placeholder: 'Nội dung soạn sẵn (không bắt buộc)', aliases: ['noi dung', 'noi dung thu', 'body'] }
      ],
      build: function (v) {
        if (!t(v.to) && !t(v.subject) && !t(v.body)) return { empty: true };
        var r = checkEmail(v.to), q = [];
        if (r.empty) return { errors: { to: 'Hãy nhập địa chỉ email nhận.' } };
        if (r.error) return { errors: { to: r.error } };
        if (t(v.subject)) q.push('subject=' + encodeURIComponent(t(v.subject)));
        if (t(v.body)) q.push('body=' + encodeURIComponent(t(v.body).replace(/\r?\n/g, '\r\n')));
        return { payload: 'mailto:' + r.email + (q.length ? '?' + q.join('&') : ''), title: r.email, warnings: [] };
      }
    },
    {
      id: 'phone', name: 'Điện thoại', icon: 'phone', fileName: 'Dien-Thoai', caption: 'Quét để gọi',
      fields: [{ key: 'phone', label: 'Số điện thoại', type: 'tel', required: true, full: true, placeholder: '0912 345 678 hoặc +84 912 345 678', aliases: ['so dien thoai', 'dien thoai', 'sdt', 'phone', 'tel', 'mobile', 'di dong'] }],
      build: function (v) {
        var r = checkPhone(v.phone);
        if (r.empty) return { empty: true };
        if (r.error) return { errors: { phone: r.error } };
        return { payload: 'tel:' + r.phone, title: r.phone, warnings: r.warning ? [r.warning] : [] };
      }
    },
    {
      id: 'sms', name: 'Tin nhắn SMS', icon: 'message-square-text', fileName: 'SMS', caption: 'Quét để nhắn tin',
      fields: [
        { key: 'phone', label: 'Số điện thoại nhận', type: 'tel', required: true, full: true, placeholder: '0912 345 678', aliases: ['so dien thoai', 'dien thoai', 'sdt', 'phone', 'so nhan'] },
        { key: 'message', label: 'Nội dung tin nhắn', type: 'textarea', rows: 3, full: true, placeholder: 'Nội dung soạn sẵn', aliases: ['noi dung', 'tin nhan', 'message', 'noi dung tin nhan'] }
      ],
      build: function (v) {
        if (!t(v.phone) && !t(v.message)) return { empty: true };
        var r = checkPhone(v.phone);
        if (r.empty) return { errors: { phone: 'Hãy nhập số điện thoại nhận tin.' } };
        if (r.error) return { errors: { phone: r.error } };
        return { payload: 'SMSTO:' + r.phone + ':' + t(v.message), title: r.phone, warnings: r.warning ? [r.warning] : [] };
      }
    },
    {
      id: 'vcard', name: 'Danh thiếp', icon: 'contact', fileName: 'Danh-Thiep', caption: 'Quét để lưu danh bạ',
      fields: [
        { key: 'name', label: 'Họ và tên', type: 'text', required: true, full: true, placeholder: 'Nguyễn Văn An', aliases: ['ho va ten', 'ho ten', 'ten', 'name', 'fullname'] },
        { key: 'phone', label: 'Số điện thoại', type: 'tel', placeholder: '0912 345 678', aliases: ['so dien thoai', 'dien thoai', 'sdt', 'phone'] },
        { key: 'email', label: 'Email', type: 'email', placeholder: 'an@truong.edu.vn', aliases: ['email', 'mail'] },
        { key: 'org', label: 'Đơn vị công tác', type: 'text', placeholder: 'Trường THPT…', aliases: ['don vi', 'don vi cong tac', 'co quan', 'cong ty', 'truong', 'org'] },
        { key: 'job', label: 'Chức vụ', type: 'text', placeholder: 'Giáo viên', aliases: ['chuc vu', 'chuc danh', 'title', 'job'] },
        { key: 'address', label: 'Địa chỉ', type: 'text', full: true, placeholder: 'Số nhà, đường, phường/xã, tỉnh/thành', aliases: ['dia chi', 'address'] },
        { key: 'website', label: 'Website', type: 'url', full: true, placeholder: 'https://truong.edu.vn', aliases: ['website', 'web', 'trang web', 'url'] }
      ],
      build: function (v) {
        var keys = ['name', 'phone', 'email', 'org', 'job', 'address', 'website'], e = {}, w = [];
        if (!keys.some(function (k) { return t(v[k]); })) return { empty: true };
        var p = checkPhone(v.phone), m = checkEmail(v.email), u = checkUrl(v.website);
        if (!t(v.name)) e.name = 'Hãy nhập họ và tên.';
        if (p.error) e.phone = p.error;
        if (m.error) e.email = m.error;
        if (u.error) e.website = u.error;
        if (Object.keys(e).length) return { errors: e };
        if (p.warning) w.push(p.warning);
        // Giữ nguyên thứ tự họ tên tiếng Việt: đặt cả tên vào phần "tên gọi".
        var L = ['BEGIN:VCARD', 'VERSION:3.0', 'N:;' + escText(v.name) + ';;;', 'FN:' + escText(v.name)];
        if (t(v.org)) L.push('ORG:' + escText(v.org));
        if (t(v.job)) L.push('TITLE:' + escText(v.job));
        if (p.phone) L.push('TEL;TYPE=CELL:' + p.phone);
        if (m.email) L.push('EMAIL:' + m.email);
        if (t(v.address)) L.push('ADR;TYPE=WORK:;;' + escText(v.address) + ';;;;');
        if (u.url) L.push('URL:' + u.url);
        L.push('END:VCARD');
        return { payload: L.join('\r\n'), title: t(v.name), warnings: w };
      }
    },
    {
      id: 'location', name: 'Địa điểm', icon: 'map-pin', fileName: 'Dia-Diem', caption: 'Quét để xem đường đi',
      fields: [
        { key: 'mode', label: 'Cách nhập', type: 'select', def: 'coords', full: true, options: [['coords', 'Tọa độ'], ['address', 'Tên hoặc địa chỉ'], ['link', 'Đường dẫn bản đồ (Google Maps…)']], noBatch: true },
        { key: 'lat', label: 'Vĩ độ', type: 'text', inputmode: 'decimal', placeholder: '10.7769', showIf: function (v) { return !v.mode || v.mode === 'coords'; }, hint: 'Có thể dán cả cặp "10.7769, 106.7009" vào đây.', aliases: ['vi do', 'lat', 'latitude', 'toa do'] },
        { key: 'lng', label: 'Kinh độ', type: 'text', inputmode: 'decimal', placeholder: '106.7009', showIf: function (v) { return !v.mode || v.mode === 'coords'; }, aliases: ['kinh do', 'lng', 'long', 'longitude'] },
        { key: 'locate', label: 'Lấy vị trí hiện tại', type: 'locate', showIf: function (v) { return !v.mode || v.mode === 'coords'; }, noBatch: true },
        { key: 'address', label: 'Tên địa điểm hoặc địa chỉ', type: 'text', full: true, placeholder: 'Dinh Độc Lập, TP. Hồ Chí Minh', showIf: function (v) { return v.mode === 'address'; }, aliases: ['dia chi', 'dia diem', 'ten dia diem', 'address'] },
        { key: 'link', label: 'Đường dẫn bản đồ', type: 'url', full: true, placeholder: 'https://maps.app.goo.gl/…', showIf: function (v) { return v.mode === 'link'; }, aliases: ['link', 'duong dan', 'ban do', 'google maps'] },
        { key: 'app', label: 'Mở bằng', type: 'select', def: 'gmaps', full: true, options: [['gmaps', 'Google Maps (mọi điện thoại)'], ['geo', 'Ứng dụng bản đồ mặc định (geo:)']], showIf: function (v) { return !v.mode || v.mode === 'coords'; }, noBatch: true }
      ],
      build: function (v) {
        var mode = v.mode, G = 'https://www.google.com/maps/search/?api=1&query=';
        if (!mode) mode = t(v.lat) || t(v.lng) ? 'coords' : t(v.link) ? 'link' : 'address'; // dùng khi tạo hàng loạt
        if (mode === 'link') {
          var r = checkUrl(v.link);
          if (r.empty) return { empty: true };
          if (r.error) return { errors: { link: r.error } };
          return { payload: r.url, title: r.url.replace(/^https?:\/\//, ''), warnings: [] };
        }
        if (mode === 'address') {
          if (!t(v.address)) return { empty: true };
          return { payload: G + encodeURIComponent(t(v.address)), title: t(v.address), warnings: [] };
        }
        var a = t(v.lat), b = t(v.lng), e = {};
        if (!a && !b) return { empty: true };
        var pair = !b && a.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
        if (pair) { a = pair[1]; b = pair[2]; }
        a = a.replace(',', '.'); b = b.replace(',', '.');
        var num = /^-?\d+(\.\d+)?$/;
        if (!num.test(a) || Math.abs(+a) > 90) e.lat = 'Vĩ độ là số từ -90 đến 90.';
        if (!num.test(b) || Math.abs(+b) > 180) e.lng = 'Kinh độ là số từ -180 đến 180.';
        if (Object.keys(e).length) return { errors: e };
        return { payload: (v.app === 'geo' ? 'geo:' + a + ',' + b : G + encodeURIComponent(a + ',' + b)), title: a + ', ' + b, warnings: [] };
      }
    },
    {
      id: 'event', name: 'Sự kiện', icon: 'calendar-days', fileName: 'Su-Kien', caption: 'Quét để thêm vào lịch',
      fields: [
        { key: 'name', label: 'Tên sự kiện', type: 'text', required: true, full: true, placeholder: 'Họp phụ huynh học kỳ I', aliases: ['ten su kien', 'su kien', 'event', 'ten'] },
        { key: 'place', label: 'Địa điểm', type: 'text', full: true, placeholder: 'Phòng hội đồng', aliases: ['dia diem', 'noi to chuc', 'location'] },
        { key: 'start', label: 'Bắt đầu', type: 'datetime', required: true, aliases: ['bat dau', 'thoi gian bat dau', 'start', 'tu'] },
        { key: 'end', label: 'Kết thúc', type: 'datetime', aliases: ['ket thuc', 'thoi gian ket thuc', 'end', 'den'] },
        { key: 'allday', label: 'Cả ngày', type: 'checkbox', aliases: ['ca ngay', 'all day'] },
        { key: 'desc', label: 'Ghi chú', type: 'textarea', rows: 2, full: true, placeholder: 'Không bắt buộc', aliases: ['ghi chu', 'mo ta', 'noi dung', 'note'] }
      ],
      build: function (v) {
        if (!t(v.name) && !t(v.start) && !t(v.end) && !t(v.place)) return { empty: true };
        var s = parseDateTime(v.start), n = parseDateTime(v.end), e = {}, bad = 'Thời gian chưa đúng, ví dụ đúng: 25/12/2026 08:30';
        if (!t(v.name)) e.name = 'Hãy nhập tên sự kiện.';
        if (s === null) e.start = 'Hãy nhập thời gian bắt đầu.';
        else if (s === undefined) e.start = bad;
        if (n === undefined) e.end = bad;
        if (Object.keys(e).length) return { errors: e };
        var all = truthy(v.allday) || !s.hasTime, from = s.date, to = n && n.date;
        if (to && (all ? dayStamp(to) < dayStamp(from) : to <= from)) return { errors: { end: 'Thời gian kết thúc phải sau thời gian bắt đầu.' } };
        var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'SUMMARY:' + escText(v.name)];
        if (all) {
          var last = new Date((to || from).getTime());
          last.setDate(last.getDate() + 1); // DTEND của sự kiện cả ngày là ngày kế tiếp
          L.push('DTSTART;VALUE=DATE:' + dayStamp(from), 'DTEND;VALUE=DATE:' + dayStamp(last));
        } else {
          L.push('DTSTART:' + utcStamp(from), 'DTEND:' + utcStamp(to || new Date(from.getTime() + 3600000)));
        }
        if (t(v.place)) L.push('LOCATION:' + escText(v.place));
        if (t(v.desc)) L.push('DESCRIPTION:' + escText(v.desc));
        L.push('END:VEVENT', 'END:VCALENDAR');
        return { payload: L.join('\r\n'), title: t(v.name), warnings: !all && !n ? ['Chưa có giờ kết thúc nên sự kiện được đặt dài 1 giờ.'] : [] };
      }
    },
    {
      id: 'invite', name: 'Thiệp mời', icon: 'mail-open', fileName: 'Thiep-Moi', caption: 'Quét để xem thiệp mời', batchShared: true,
      fields: [
        { key: 'tpl', label: 'Mẫu thiệp', type: 'cards', def: 'formal', full: true, noBatch: true },
        { key: 'heading', label: 'Tiêu đề thiệp', type: 'text', def: 'Thư mời', maxlength: 40, list: ['Thư mời', 'Thiệp mời', 'Giấy mời', 'Thiệp cưới', 'Mừng sinh nhật', 'Mời họp lớp', 'Mời tất niên', 'Mừng khai trương'], noBatch: true },
        { key: 'tone', label: 'Tông màu', type: 'select', def: '', options: [['', 'Theo mẫu']].concat(Object.keys(QRApp.invite.TONES).map(function (k) { return [k, QRApp.invite.TONES[k].name]; })), showIf: function (v) { return v.tpl !== 'none'; }, noBatch: true },
        { key: 'name', label: 'Tên sự kiện', type: 'text', required: true, full: true, maxlength: 120, placeholder: 'Lễ tri ân và trưởng thành khối 12', noBatch: true },
        { key: 'host', label: 'Đơn vị hoặc người mời', type: 'text', full: true, maxlength: 100, placeholder: 'Trường THPT… / Gia đình ông bà…', noBatch: true },
        { key: 'guest', label: 'Tên khách mời', type: 'text', full: true, maxlength: 80, placeholder: 'Cô Nguyễn Thị Lan', hint: 'Để trống thì thiệp có dòng chấm để viết tay. Có nhiều khách, hãy dùng mục Tạo hàng loạt.', required: false, aliases: ['khach moi', 'ten khach', 'ten khach moi', 'kinh moi', 'nguoi nhan', 'khach', 'ho ten', 'ho va ten', 'ten'] },
        { key: 'start', label: 'Bắt đầu', type: 'datetime', required: true, noBatch: true },
        { key: 'end', label: 'Kết thúc', type: 'datetime', noBatch: true },
        { key: 'place', label: 'Địa điểm', type: 'text', full: true, maxlength: 140, placeholder: 'Hội trường A, số 1 đường…', noBatch: true },
        { key: 'note', label: 'Lời nhắn', type: 'textarea', rows: 2, full: true, maxlength: 160, placeholder: 'Sự hiện diện của quý vị là niềm vinh hạnh của chúng tôi.', noBatch: true },
        { key: 'phone', label: 'Số điện thoại liên hệ', type: 'tel', placeholder: 'Không bắt buộc', noBatch: true },
        { key: 'mode', label: 'Khi quét mã, khách nhận được', type: 'select', def: function () { return hostedPage() ? 'web' : 'calendar'; }, options: [['web', 'Trang thiệp online, có nút chỉ đường'], ['calendar', 'Lịch hẹn lưu vào điện thoại'], ['text', 'Nội dung thư mời dạng chữ'], ['link', 'Đường dẫn của tôi (Google Forms, Canva…)']], noBatch: true },
        { key: 'base', label: 'Địa chỉ phần mềm trên GitHub Pages', type: 'url', full: true, placeholder: 'https://ten-tai-khoan.github.io/qr-code-generator/', hint: 'Bạn đang mở phần mềm từ máy tính. Thiệp online cần địa chỉ đã đưa lên mạng để điện thoại của khách mở được.', showIf: function (v) { return v.mode === 'web' && !hostedPage(); }, noBatch: true },
        { key: 'link', label: 'Đường dẫn', type: 'url', full: true, placeholder: 'https://forms.gle/…', showIf: function (v) { return v.mode === 'link'; }, noBatch: true }
      ],
      build: function (v) {
        var I = QRApp.invite, e = {}, w = [], mode = v.mode || (hostedPage() ? 'web' : 'calendar'), solo = v.tpl === 'none', u = null, base = '';
        if (!['name', 'host', 'guest', 'start', 'end', 'place', 'note', 'phone', 'link'].some(function (k) { return t(v[k]); })) return { empty: true };
        var s = parseDateTime(v.start), n = parseDateTime(v.end), p = checkPhone(v.phone), bad = 'Thời gian chưa đúng, ví dụ đúng: 25/12/2026 08:30';
        if (mode === 'link') {
          u = checkUrl(v.link);
          if (u.empty) e.link = 'Hãy nhập đường dẫn khách sẽ mở khi quét.'; else if (u.error) e.link = u.error;
        }
        if (!(solo && mode === 'link')) {
          if (!t(v.name)) e.name = 'Hãy nhập tên sự kiện.';
          if (s === null) e.start = 'Hãy nhập thời gian bắt đầu.'; else if (s === undefined) e.start = bad;
        }
        if (n === undefined) e.end = bad;
        else if (s && n && n.date <= s.date) e.end = 'Thời gian kết thúc phải sau thời gian bắt đầu.';
        if (p.error) e.phone = p.error;
        if (mode === 'web') {
          base = hostedPage();
          if (!base) {
            var b = checkUrl(v.base);
            if (b.empty) e.base = 'Hãy nhập địa chỉ phần mềm trên mạng, hoặc chọn cách nhận khác ở trên.'; else if (b.error) e.base = b.error;
            else base = b.url.replace(/[?#].*$/, '').replace(/[^/]*\.html?$/i, '').replace(/\/?$/, '/') + 'thiep.html';
          }
        }
        if (Object.keys(e).length) return { errors: e };
        if (p.warning) w.push(p.warning);
        var card = {
          tpl: solo ? 'formal' : v.tpl || 'formal', tone: v.tone || '', heading: t(v.heading) || 'Thư mời', name: t(v.name), host: t(v.host), guest: t(v.guest),
          start: s ? I.stamp(s.date) : '', end: n ? I.stamp(n.date) : '', place: t(v.place), note: t(v.note), phone: t(v.phone), mode: mode
        };
        if (mode === 'calendar' && !n) w.push('Chưa có giờ kết thúc nên lịch hẹn được đặt dài 2 giờ.');
        var payload = mode === 'web' ? base + '#' + I.encode(card) : mode === 'calendar' ? I.ics(card, true) : mode === 'text' ? I.plainText(card) : u.url;
        return { payload: payload, title: card.name || u.url.replace(/^https?:\/\/(www\.)?/i, ''), warnings: w, card: solo ? null : card };
      }
    },
    linkType({
      id: 'document', name: 'Tài liệu', icon: 'file-text', fileName: 'Tai-Lieu', caption: 'Quét để xem tài liệu',
      label: 'Đường dẫn chia sẻ tài liệu', placeholder: 'https://drive.google.com/file/d/…', aliases: ['tai lieu', 'drive', 'bai giang', 'bai tap'],
      note: 'Trước khi in mã, hãy đặt quyền chia sẻ là "Bất kỳ ai có đường liên kết" để người quét mở được.'
    }),
    linkType({
      id: 'zalo', name: 'Zalo', icon: 'message-circle', fileName: 'Zalo', caption: 'Kết bạn Zalo', hosts: ['zalo.me'],
      label: 'Đường dẫn Zalo hoặc số điện thoại', placeholder: 'https://zalo.me/0912345678', aliases: ['zalo'],
      hint: 'Nhập số điện thoại, phần mềm sẽ tự tạo đường dẫn zalo.me.',
      expand: function (s) { var d = s.replace(/[\s.\-()]/g, ''); return /^\+?\d{9,15}$/.test(d) ? 'https://zalo.me/' + d.replace(/^\+/, '') : s; }
    }),
    linkType({
      id: 'facebook', name: 'Facebook', icon: 'thumbs-up', fileName: 'Facebook', caption: 'Theo dõi trên Facebook', hosts: ['facebook.com', 'fb.com', 'fb.me', 'fb.watch', 'm.me'],
      label: 'Đường dẫn trang cá nhân hoặc Fanpage', placeholder: 'https://www.facebook.com/tentrang', aliases: ['facebook', 'fanpage', 'fb'],
      expand: function (s) { return /^@?[a-z0-9]+$/i.test(s) ? 'https://www.facebook.com/' + s.replace(/^@/, '') : s; }
    }),
    linkType({
      id: 'youtube', name: 'YouTube', icon: 'square-play', fileName: 'YouTube', caption: 'Xem trên YouTube', hosts: ['youtube.com', 'youtu.be'],
      label: 'Đường dẫn video hoặc kênh', placeholder: 'https://www.youtube.com/watch?v=…', aliases: ['youtube', 'video', 'kenh'],
      expand: function (s) { return /^@[\w.\-]+$/.test(s) ? 'https://www.youtube.com/' + s : s; }
    })
  ];

  var byId = {};
  LIST.forEach(function (x) { byId[x.id] = x; });
  return { list: LIST, get: function (id) { return byId[id]; }, checkUrl: checkUrl, parseDateTime: parseDateTime };
})();
