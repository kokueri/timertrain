/* TimerTrain みんなの地図（2026-12-31）
 * 「この24時間に、何人・いくつの国と地域でタイマーが動いたか」を小さい地図で見せる。
 * - 送るもの: 「始めた」という合図と、この端末で24時間のうち1回目かどうか。国はサーバー側で通信から推定する（ここでは送らない）
 * - 送らないもの: 名前・ラベル・タイマーの中身・アカウント・端末の番号
 * - 受け取るもの: 人数と国コードだけ。5人未満のときは人数も国も返ってこない → 何も出さない
 * - 子どものページ（/donut/kids）では、送らない・出さない。Global Privacy Control がオンの人は送らない
 * - timertrain.com 以外（プレビュー）と ?tt_ride=1 では、見本の数字だけで動く（どこにも送らない）
 * 地図の形と国の位置: Natural Earth（パブリックドメイン）から作成。文字は textContent だけで入れる */
(function () {
  'use strict';
  if (window.__ttRide) return;
  if (/^\/donut\/kids(\.html)?\/?$/.test(location.pathname) || !document.getElementById('run')) return;

  var API = 'https://arsfocfjfwtlykfdkiea.supabase.co/rest/v1/rpc/';
  var KEY = 'sb_publishable_zw039kyiXe27oY4ITTcNnA_-B_FsG5H'; // 公開してよいキー（sync.js と同じ）
  var DEMO = location.hostname !== 'timertrain.com' || /[?&]tt_ride=1(&|$)/.test(window.__ttSearch0 || location.search);
  var STORE = 'tt-ride', DAY = 864e5, GAP = 10 * 60e3, WAIT = 15e3, EVERY = 60e3;
  var MIN = 5; // これより少ない日は出さない（サーバー側でも同じ）
  var LAND = '0000c09e7fffe00000000030000000,0001c04003ffc000001003fc000000,08007c5f81ff80004011ffffffe008,3fffc4e9e1fc0003fd7fbffffffffc,7ffffff9c1e0700f73fffffffffffa,7fffffc120e0003cffffffffffffe0,1c3fff81d000001effffffffff1200,1007fff1f0000114fffffffffc0600,0003fffbfc0003bfffffffffff0400,0003ffffc400007fffffffffff8000,0001ffffe00000fffbfffffffe0000,0001ffffc00000ebc33ffffffd8000,0001ffff80000385fb9ffffff10000,0000ffff00000304bf9fffff330000,0000fffe000001f017ffffff1e0000,00003ffc000003fd8fffffff880000,00003f84000007ffffbfffff800000,00001f0400000ffff78fffff800000,0000070400001ffffbf0fffe000000,0000073100001ffffbf078f4000000,000001e000001ffffde070f0000000,0000003800001fffff802078400000,00000008c0000ffffec02018c00000,00000005f8000fffff801000600000,00000001fe00023fff8000a1000000,00000003ff00000fff000063000000,00000003ff00000ffe000027c80000,00000003fff0000ffc000010478000,00000003fff80007fc00000c01c000,00000001fff80007fc000000002000,00000001fff00007fc0000000c8000,00000000fff00007fc8000003c8000,000000007fe00007f98000007f8000,000000007fe00007f1800001ffe000,000000007f800003f1000001fff000,000000007f000003f0000001fff000,000000007f000001e0000001fff000,000000007e0000010000000181e000,00000000fc0000000000000001e000,00000000f000000000000000000010,00000000e000000000000000004000,00000000c000000000000000000080,00000001c000000000000000000000,00000000c800000000000000000000,000000006000000000000000000000';
  var PTS = 'AD2,43;AE54,24;AF66,34;AG-62,17;AI-63,18;AL20,41;AM45,40;AO18,-12;AR-65,-35;AS-171,-14;AT14,48;AU134,-26;AW-70,13;AX20,60;AZ48,40;BA18,44;BB-60,13;BD90,24;BE5,51;BF-2,12;BG25,43;BH51,26;BI30,-3;BJ2,10;BL-63,18;BM-65,32;BN115,4;BO-65,-17;BQ-68,12;BR-53,-11;BS-78,25;BT90,27;BW24,-22;BY28,54;BZ-89,17;CA-99,59;CC97,-12;CD24,-3;CF20,7;CG15,-1;CH8,47;CI-6,8;CK-160,-21;CL-71,-34;CM13,6;CN103,37;CO-73,4;CR-84,10;CU-79,22;CV-24,15;CW-69,12;CX106,-10;CY33,35;CZ15,50;DE10,51;DJ43,12;DK9,56;DM-61,15;DO-71,19;DZ3,28;EC-78,-1;EE26,59;EG30,26;EH-12,24;ER39,15;ES-4,40;ET40,9;FI26,64;FJ178,-18;FK-59,-52;FM158,7;FO-7,62;FR2,47;GA12,-1;GB-2,54;GD-62,12;GE44,42;GF-53,4;GG-3,49;GH-1,8;GI-5,36;GL-42,73;GM-15,13;GN-11,10;GP-61,16;GQ10,2;GR23,39;GS-37,-54;GT-90,16;GU145,13;GW-15,12;GY-59,5;HK114,22;HM74,-53;HN-87,15;HR16,45;HT-73,19;HU19,47;ID114,0;IE-8,53;IL35,31;IM-5,54;IN80,23;IO72,-7;IQ44,33;IR54,33;IS-19,65;IT12,43;JE-2,49;JM-77,18;JO37,31;JP138,37;KE38,1;KG75,41;KH105,13;KI-157,2;KM43,-12;KN-63,17;KP127,40;KR128,36;KW48,29;KY-81,19;KZ67,48;LA104,18;LB36,34;LC-61,14;LI10,47;LK81,8;LR-9,6;LS28,-30;LT24,55;LU6,50;LV25,57;LY18,27;MA-9,30;MC7,44;MD28,47;ME19,43;MF-63,18;MG47,-19;MH171,7;MK22,42;ML-4,17;MM96,21;MN103,47;MO114,22;MP146,15;MQ-61,15;MR-10,20;MS-62,17;MT14,36;MU58,-20;MV74,4;MW34,-13;MX-102,24;MY115,4;MZ36,-17;NA17,-22;NC165,-21;NE9,17;NF168,-29;NG8,10;NI-85,13;NL6,52;NO12,64;NP84,28;NR167,-1;NU-170,-19;NZ171,-44;OM56,21;PA-80,9;PE-74,-9;PF-149,-18;PG144,-7;PH121,16;PK69,30;PL19,52;PM-56,47;PN-128,-24;PR-66,18;PS35,32;PT-8,40;PW135,8;PY-58,-23;QA51,25;RE56,-21;RO25,46;RS21,44;RU96,66;RW30,-2;SA45,24;SB160,-10;SC55,-5;SD30,16;SE16,62;SG104,1;SH-6,-16;SI15,46;SJ16,78;SK19,49;SL-12,9;SM12,44;SN-14,14;SO46,5;SR-56,4;SS30,7;ST7,0;SV-89,14;SX-63,18;SY38,35;SZ31,-27;TC-72,22;TD19,15;TF69,-49;TG1,9;TH101,15;TJ71,39;TK-172,-9;TL126,-9;TM59,39;TN10,34;TO-175,-21;TR35,39;TT-61,10;TV179,-8;TW121,24;TZ35,-6;UA31,49;UG32,1;US-99,40;UY-56,-33;UZ63,42;VA12,42;VC-61,13;VE-66,7;VG-65,18;VI-65,18;VN106,17;VU167,-15;WF-178,-14;WS-172,-14;YE48,16;YT45,-13;ZA25,-29;ZM28,-13;ZW30,-19';

  var lang = (document.documentElement.lang || 'ja').slice(0, 2);
  if (lang !== 'en' && lang !== 'es') lang = 'ja';
  var T = {
    ja: {
      top: 'この24時間に', big: function (n, c) { return n + '人・' + c + (c < 10 ? 'つ' : '') + 'の国と地域'; },
      sep: '・', tip: '点か国名を押すと、その場所のいまがわかります。影の所は、いま夜です。',
      now: ['夜', '朝', '昼', '夕方'], say: function (p, t, on) { return p + 'は、いま' + t + '。' + (on ? 'この1時間' : 'この24時間') + 'に、だれかがタイマーを始めました。'; },
      cta: '▶ を押すと、あなたの国も光ります', soon: 'まもなく、あなたの国が光ります', still: 'あなたの明かりも、この中にあります',
      me: function (p) { return p + 'に、あなたの明かりがつきました'; }, me0: 'あなたも、地図に加わりました', list: '国と地域',
      map: '世界地図。24時間以内にタイマーが動いた国と地域：', demo: '見本の数字'
    },
    en: {
      top: 'In the last 24 hours', big: function (n, c) { return n + ' people, ' + c + (c === 1 ? ' country or region' : ' countries & regions'); },
      sep: ', ', tip: 'Tap a dot or a name to see what it’s like there now. Shaded areas are in the night.',
      now: ['night', 'morning', 'daytime', 'evening'], say: function (p, t, on) { return p + ': it’s ' + t + ' there now. Someone started a timer in the last ' + (on ? 'hour.' : '24 hours.'); },
      cta: 'Press ▶ to light up your country too', soon: 'Your light is about to turn on', still: 'Your light is one of these',
      me: function (p) { return 'Your light is on in ' + p; }, me0: 'You’re on the map too', list: 'Countries and regions',
      map: 'World map. Countries and regions with a timer running in the last 24 hours: ', demo: 'Sample numbers'
    },
    es: {
      top: 'En las últimas 24 horas', big: function (n, c) { return n + ' personas, ' + c + (c === 1 ? ' país o región' : ' países y regiones'); },
      sep: ', ', tip: 'Toca un punto o un nombre para ver cómo es allí ahora. En las zonas con sombra es de noche.',
      now: ['de noche', 'de mañana', 'de día', 'de tarde'], say: function (p, t, on) { return p + ': allí ahora es ' + t + '. Alguien inició un temporizador en ' + (on ? 'la última hora.' : 'las últimas 24 horas.'); },
      cta: 'Pulsa ▶ y enciende también tu país', soon: 'Tu luz está a punto de encenderse', still: 'Tu luz es una de estas',
      me: function (p) { return 'Tu luz se encendió en ' + p; }, me0: 'Tú también estás en el mapa', list: 'Países y regiones',
      map: 'Mapa del mundo. Países y regiones con un temporizador en marcha en las últimas 24 horas: ', demo: 'Números de ejemplo'
    }
  }[lang];

  var pts = Object.create(null); // 用意した国コードだけが入る
  PTS.split(';').forEach(function (s) { var a = s.slice(2).split(','); pts[s.slice(0, 2)] = [Number(a[0]), Number(a[1])]; });
  var names = null;
  try { names = new Intl.DisplayNames([lang], { type: 'region', style: 'short' }); } catch (e) {}
  function place(c) { if (lang === 'ja' && (c === 'US' || c === 'GB')) return c === 'US' ? 'アメリカ' : 'イギリス'; try { return (names && names.of(c)) || c; } catch (e) { return c; } }

  /* 返ってきた中身を確かめる（知らない国コード・数字でないものは捨てる） */
  function clean(d) {
    function codes(a) { return (Array.isArray(a) ? a : []).filter(function (c, i, all) { return typeof c === 'string' && pts[c] && all.indexOf(c) === i; }); }
    var n = d && Number(d.n);
    if (!(n >= MIN) || n > 1e7) return null;
    var c = codes(d.c), h = codes(d.h).filter(function (x) { return c.indexOf(x) >= 0; });
    return c.length ? { n: Math.floor(n), c: c, h: h } : null;
  }

  var demo = { n: 34, c: ['JP', 'US', 'ES', 'IN', 'GB', 'MX', 'BR', 'KR'], h: ['ES', 'IN'] };
  function call(name, body) {
    return fetch(API + name, {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {})
    }).then(function (r) { if (!r.ok) throw new Error('ride ' + r.status); return r.json(); });
  }

  var NS = 'http://www.w3.org/2000/svg', box = null, ui = null, mine = null, seen = false;
  function svgEl(t, at) { var e = document.createElementNS(NS, t); for (var k in at) e.setAttribute(k, at[k]); return e; }
  function mk(t, c, s) { var e = document.createElement(t); if (c) e.className = c; if (s) e.textContent = s; return e; }
  function xy(c) { var p = pts[c], lon = p[0] < -168 ? p[0] + 360 : p[0]; return [lon + 170, 78.5 - p[1]]; }
  /* 太陽の高さ（度）。時計だけで計算する。昼と夜の見せ方に使う（おおよそ） */
  function sun(lon, lat, t) {
    var d = new Date(t), R = Math.PI / 180, h = d.getUTCHours() + d.getUTCMinutes() / 60;
    var day = (t - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY + 1;
    var dec = -23.44 * R * Math.cos(2 * Math.PI / 365 * (day + 10)), ha = (h - 12) * 15 * R + lon * R;
    return Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(ha)) / R;
  }
  function when(c) { // 0 夜 / 1 朝 / 2 昼 / 3 夕方
    var p = pts[c], t = Date.now(), d = new Date(t);
    if (sun(p[0], p[1], t) < -4) return 0;
    var h = (d.getUTCHours() + d.getUTCMinutes() / 60 + p[0] / 15 + 24) % 24;
    return h < 10 ? 1 : h < 15.5 ? 2 : 3;
  }
  function paintLand() {
    var t = Date.now(), out = ['', ''];
    LAND.split(',').forEach(function (row, j) {
      for (var q = 0; q < row.length; q++) {
        var v = parseInt(row[q], 16);
        for (var m = 0; m < 4; m++) if (v & (8 >> m)) {
          var x = (q * 4 + m) * 3 + 1.5, y = j * 3 + 1.5;
          out[sun(x - 170, 78.5 - y, t) > 0 ? 0 : 1] += 'M' + x + ' ' + y + 'h0';
        }
      }
    });
    ui.day.setAttribute('d', out[0]); ui.night.setAttribute('d', out[1]);
  }

  function build() {
    var col = document.getElementById('tt-logcol');
    if (!col) return false;
    if (!document.getElementById('tt-ride-css')) {
      var lk = document.createElement('link'); lk.id = 'tt-ride-css'; lk.rel = 'stylesheet'; lk.href = '/ride.css?v=1'; document.head.appendChild(lk);
    }
    box = mk('section', 'tt-ride'); box.id = 'tt-ride'; box.setAttribute('aria-label', T.top);
    var head = mk('div', 'tt-ride-head');
    head.appendChild(mk('p', 'tt-ride-top', T.top));
    if (DEMO) head.appendChild(mk('p', 'tt-ride-demo', T.demo));
    var big = mk('p', 'tt-ride-big');
    var map = svgEl('svg', { viewBox: '0 3 360 128', role: 'img', 'class': 'tt-ride-map' });
    var day = svgEl('path', { 'class': 'tr-land tr-day' }), night = svgEl('path', { 'class': 'tr-land tr-night' });
    map.appendChild(day); map.appendChild(night);
    var dots = svgEl('g', {}); map.appendChild(dots);
    var info = mk('p', 'tt-ride-info'); info.setAttribute('aria-live', 'polite');
    var list = mk('div', 'tt-ride-list'); list.setAttribute('role', 'group'); list.setAttribute('aria-label', T.list);
    var foot = mk('p', 'tt-ride-foot');
    // 地図のどこを押しても、いちばん近い国を選ぶ（指で押しやすいように）。キーボードでは下の国名のボタンで選べる
    map.addEventListener('click', function (e) {
      var r = map.getBoundingClientRect(), k = 360 / r.width, x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k + 3, best = null, bd = 30 * k;
      if (data) data.c.forEach(function (c) { var p = xy(c), d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = c; } });
      choose(best, 'map');
    });
    box.appendChild(head); box.appendChild(big); box.appendChild(map); box.appendChild(info); box.appendChild(list); box.appendChild(foot);
    // 今日のログのすぐ下。作者の案内（tt-stk）やアンケート（tt-appq）より上
    var ref = document.getElementById('tt-stk') || document.getElementById('tt-appq');
    if (ref && ref.parentNode === col) col.insertBefore(box, ref); else col.appendChild(box);
    ui = { big: big, map: map, dots: dots, foot: foot, day: day, night: night, info: info, list: list, key: '' };
    return true;
  }

  var data = null, pick = null, tapped = false;
  function choose(c, via) {
    pick = c && c !== pick ? c : null;
    draw(data);
    if (pick && via === 'map') {
      var b = ui.list.querySelector('[data-c="' + pick + '"]');
      if (b) ui.list.scrollLeft = b.offsetLeft - ui.list.offsetLeft - (ui.list.clientWidth - b.offsetWidth) / 2;
    }
    if (pick && !tapped) { tapped = true; if (window.gtag && !DEMO) gtag('event', 'ride_tap', { via: via }); }
  }
  function chips(d) {
    var on = function (c) { return d.h.indexOf(c) >= 0; };
    var order = d.h.concat(d.c.filter(function (c) { return !on(c); }));
    var key = order.map(function (c) { return c + (on(c) ? 1 : 0); }).join();
    if (key !== ui.key) { // 変わったときだけ作り直す（押している途中で消えないように）
      ui.key = key; ui.list.textContent = '';
      order.forEach(function (c) {
        var b = mk('button', 'tt-ride-chip'); b.type = 'button'; b.dataset.c = c;
        var i = mk('i', on(c) ? 'on' : ''); i.setAttribute('aria-hidden', 'true');
        b.appendChild(i); b.appendChild(mk('span', '', place(c)));
        b.addEventListener('click', function () { choose(c, 'name'); });
        ui.list.appendChild(b);
      });
    }
    Array.prototype.forEach.call(ui.list.children, function (b) { b.setAttribute('aria-pressed', b.dataset.c === pick ? 'true' : 'false'); });
  }
  function put(e, s) { if (e.textContent !== s) e.textContent = s; }
  function foot() {
    if (!ui) return;
    var m = memo(), now = Date.now(), s = '';
    if (mine !== null) s = mine ? T.me(place(mine)) : T.me0;
    else if (navigator.globalPrivacyControl || !m) s = ''; // 数えない人には、つくと言わない
    else if (m.at && now >= m.at && now - m.at < 60 * 60e3) s = T.still;
    else s = pending ? T.soon : T.cta;
    put(ui.foot, s); ui.foot.className = 'tt-ride-foot' + (mine !== null ? ' tt-ride-me' : ''); ui.foot.hidden = !s;
  }

  function draw(d) {
    data = d;
    if (!d) { if (box) box.hidden = true; return; }
    if (!box && !build()) return;
    box.hidden = false;
    ui.big.textContent = T.big(d.n, d.c.length);
    ui.map.setAttribute('aria-label', T.map + d.c.map(place).join(T.sep));
    if (pick && d.c.indexOf(pick) < 0) pick = null;
    paintLand(); chips(d);
    ui.dots.textContent = '';
    d.c.filter(function (c) { return d.h.indexOf(c) < 0; }).concat(d.h).forEach(function (c) {
      var p = xy(c), on = d.h.indexOf(c) >= 0;
      if (on) ui.dots.appendChild(svgEl('circle', { cx: p[0], cy: p[1], r: 5, 'class': 'tr-glow' + (c === mine ? ' tr-me' : '') }));
      ui.dots.appendChild(svgEl('circle', { cx: p[0], cy: p[1], r: on ? 4.6 : 3.6, 'class': on ? 'tr-on' : 'tr-past' }));
    });
    if (pick) { var pp = xy(pick); ui.dots.appendChild(svgEl('circle', { cx: pp[0], cy: pp[1], r: 9, 'class': 'tr-pick' })); }
    put(ui.info, pick ? T.say(place(pick), T.now[when(pick)], d.h.indexOf(pick) >= 0) : T.tip);
    foot();
    if (!seen) { seen = true; if (window.gtag && !DEMO) gtag('event', 'ride_view'); }
  }

  var last = 0, busy = false;
  function load() {
    if (busy) return; busy = true; last = Date.now();
    (DEMO ? Promise.resolve(demo) : call('ride_map')).then(function (d) { draw(clean(d)); }).catch(function () {}).then(function () { busy = false; });
  }
  /* 見えている間だけ、1分ごとに読み直す */
  function onScreen() {
    if (!box || box.hidden) return false;
    var r = box.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight;
  }
  setInterval(function () { if (!document.hidden && onScreen() && Date.now() - last >= EVERY - 1000) load(); }, EVERY);

  function memo() { try { var o = JSON.parse(localStorage.getItem(STORE) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return null; } }
  function running() { try { return typeof run !== 'undefined' && !!run && run.active && !run.paused && !run.finished; } catch (e) { return false; } }
  var wait = 0, pending = false;
  function start() {
    clearTimeout(wait);
    if (navigator.globalPrivacyControl) return;
    pending = true; foot();
    wait = setTimeout(function () { // 押しまちがいを数えないように、15秒動いてから
      pending = false; foot();
      if (!running()) return;
      var m = memo(), now = Date.now();
      if (!m || (m.at && now >= m.at && now - m.at < GAP)) return;
      var fresh = !(m.day && now >= m.day && now - m.day < DAY);
      (DEMO ? new Promise(function (ok) { demo = { n: demo.n + (fresh ? 1 : 0), c: demo.c, h: ['JP'].concat(demo.h.filter(function (c) { return c !== 'JP'; })) }; ok('JP'); })
        : call('ride_start', { p_new: fresh })).then(function (c) {
        if (c === false) return; // サーバーの回数制限
        try { localStorage.setItem(STORE, JSON.stringify({ at: now, day: fresh ? now : m.day })); } catch (e) {}
        mine = typeof c === 'string' && pts[c] ? c : '';
        if (window.gtag && !DEMO) gtag('event', 'ride_light');
        load();
      }).catch(function () {});
    }, WAIT);
  }
  window.__ttRide = { start: start };
  if (running()) start();

  /* 今日のログの欄ができるのを待ってから出す（なければ何も出さない） */
  var tries = 0;
  (function ready() {
    if (document.getElementById('tt-logcol')) { load(); return; }
    if (++tries < 20) setTimeout(ready, 500);
  })();
})();
