/** Trang thiệp online: đọc nội dung nằm sau dấu # của đường dẫn rồi hiển thị. Không gửi gì lên máy chủ. */
(function () {
  'use strict';
  var A = window.QRApp, I = A.invite, C = A.customizer, U = A.utils, $ = U.$, card;

  function put(id, text) { var n = $('#' + id); n.textContent = text || ''; n.hidden = !text; }

  function drawArt() {
    if (!card) return;
    var box = $('#card'), H = Math.max(120, 100 * box.offsetHeight / box.offsetWidth), body = '';
    I.art(card, 100, H).forEach(function (it) { body += '<path fill="' + it.fill + '" fill-rule="evenodd" d="' + C.pathData(it.cmds) + '"/>'; });
    $('#art').innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 ' + H.toFixed(2) + '" preserveAspectRatio="none">' + body + '</svg>';
  }

  function show() {
    card = I.decode(location.hash.slice(1));
    $('#card').hidden = $('#acts').hidden = !card;
    $('#none').hidden = !!card;
    if (!card) { document.title = 'Không mở được thiệp'; return; }
    var t = I.tpl(card.tpl), c = I.colors(card), w = I.when(card), root = document.documentElement;
    root.className = 't-' + t.id;
    ['host', 'head', 'text', 'title', 'muted', 'line'].forEach(function (k) { root.style.setProperty('--' + k, c[k]); });
    root.style.setProperty('--accent', I.tone(card).accent);
    root.style.setProperty('--soft', I.tone(card).soft);
    document.title = (card.heading || 'Thiệp mời') + ': ' + card.name;
    put('host', card.host);
    put('heading', t.upper ? (card.heading || 'Thư mời').toLocaleUpperCase('vi') : card.heading || 'Thư mời');
    put('guest', card.guest || 'Quý vị');
    put('name', card.name); put('time', w.time); put('date', w.date); put('place', card.place); put('note', card.note);

    $('#map').hidden = !card.place;
    $('#map').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(card.place);
    $('#cal').hidden = $('#gcal').hidden = !I.toDate(card.start);
    if (card.start) {
      var s = I.toDate(card.start), e = I.toDate(card.end) || new Date(s.getTime() + 7200000);
      function f(d) { return I.stamp(d).replace(/^(\d{8})(\d{4})$/, '$1T$200'); }
      $('#gcal').href = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(card.name) + '&dates=' + f(s) + '/' + f(e) +
        '&location=' + encodeURIComponent(card.place) + '&details=' + encodeURIComponent([card.host, card.note].filter(Boolean).join('\n'));
    }
    var tel = card.phone.replace(/[^\d+]/g, '');
    $('#call').hidden = !tel;
    $('#call').textContent = 'Gọi ' + card.phone;
    $('#call').href = 'tel:' + tel;

    A.libs.load('fonts').then(function () { return Promise.all(I.fontsOf(card).map(C.ensureFont)); }).then(function (f) {
      root.style.setProperty('--f-head', '"' + f[0].family + '"'); root.style.setProperty('--w-head', f[0].weight);
      root.style.setProperty('--f-title', '"' + f[3].family + '"'); root.style.setProperty('--w-title', f[3].weight);
      drawArt();
    }).catch(function () {});
    drawArt();
  }

  $('#cal').addEventListener('click', function () {
    U.downloadBlob(new Blob([I.ics(card, false)], { type: 'text/calendar;charset=utf-8' }), (U.safeFileName(card.name) || 'thiep-moi') + '.ics');
  });
  window.addEventListener('hashchange', show);
  if ('ResizeObserver' in window) new ResizeObserver(drawArt).observe($('#card'));
  show();
})();
