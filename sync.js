'use strict';
/* TimerTrain マイタイマー（ログイン中だけ読み込まれる）
 * - 今の編成（URLの ?t=...&r=... と同じ形）に名前を付けて Supabase に保存し、どの端末・どのページからでも呼び出す
 * - データは RLS で本人の行だけ。表示は textContent のみ
 * - app.js のグローバル（state, serialize）を読むだけで、タイマー本体には手を入れない
 */
(function () {
  var SB_URL = 'https://arsfocfjfwtlykfdkiea.supabase.co';
  var SB_KEY = 'sb_publishable_zw039kyiXe27oY4ITTcNnA_-B_FsG5H';
  var PRODUCT = 'timertrain';
  var PJ_FREE = 1; // 無料プランのプロジェクト数
  var FREE_MAX = 2; // 無料プランで保存できるマイタイマーの数（サーバー側でも timers_plan_limit トリガーで制限）
  var PREMIUM = false; // entitlements が有料なら init で true（上限を外す）
  var Q_RE = /^\?t=[A-Za-z0-9.,%_\-~!*'()]{1,7000}&r=(?:inf|\d{1,2})$/;

  if (!window.supabase || typeof serialize !== 'function') return;
  var setup = document.getElementById('setup');
  if (!setup) return;

  var lang = document.documentElement.lang;
  var T = lang === 'en' ? {
    title: 'My timers', save: 'Save current setup', namePh: 'Name', ok: 'Save', cancel: 'Cancel',
    empty: 'No saved timers yet. Save the current setup to use it on any device.',
    del: 'Delete', delQ: 'Delete?', saved: 'Saved', err: 'Could not connect. Please try again later.',
    limit: 'You have reached the limit of saved timers.', signin: 'Sign in again',
    cur: 'In use', changed: 'edited', over: 'Save changes', asNew: 'Save as new', rename: 'Rename', renameQ: 'New name',
    overDone: 'Changes saved', renamed: 'Renamed', badge: 'My timer', changedFrom: function (n) { return 'Changed from \u201c' + n + '\u201d'; }, saveMy: 'Save as My timer', done: 'Done',
    proj: 'Project', projNone: 'No project', projNew: '+ New project…', projNamePh: 'Project name',
    full: 'The free plan saves up to 2 timers. Save changes over one you have, or delete one first. Unlimited with Premium.', plans: 'See plans'
  } : lang === 'es' ? {
    title: 'Mis temporizadores', save: 'Guardar configuración actual', namePh: 'Nombre', ok: 'Guardar', cancel: 'Cancelar',
    empty: 'Aún no hay temporizadores guardados. Guarda la configuración actual para usarla en cualquier dispositivo.',
    del: 'Eliminar', delQ: '¿Eliminar?', saved: 'Guardado', err: 'No se pudo conectar. Inténtalo más tarde.',
    limit: 'Has alcanzado el límite de temporizadores guardados.', signin: 'Vuelve a iniciar sesión',
    cur: 'En uso', changed: 'con cambios', over: 'Guardar cambios', asNew: 'Guardar como nuevo', rename: 'Renombrar', renameQ: 'Nuevo nombre',
    overDone: 'Cambios guardados', renamed: 'Nombre cambiado', badge: 'Mi temporizador', changedFrom: function (n) { return 'Cambios en \u00ab' + n + '\u00bb'; }, saveMy: 'Guardar en Mis temporizadores', done: 'Listo',
    proj: 'Proyecto', projNone: 'Sin proyecto', projNew: '+ Nuevo proyecto…', projNamePh: 'Nombre del proyecto',
    full: 'El plan gratis guarda hasta 2 temporizadores. Guarda los cambios sobre uno que ya tengas o elimina uno primero. Ilimitados con Premium.', plans: 'Ver planes'
  } : {
    title: 'マイタイマー', save: '今の編成を保存', namePh: '名前', ok: '保存', cancel: 'やめる',
    empty: 'まだ保存したタイマーはありません。今の編成を保存すると、どの端末からでも呼び出せます。',
    del: '削除', delQ: '削除する？', saved: '保存しました', err: 'つながりませんでした。時間をおいてもう一度お試しください。',
    limit: '保存できる数の上限に達しました。', signin: 'もう一度ログイン',
    cur: '使用中', changed: '変更あり', over: '上書き保存', asNew: '別に保存', rename: '名前を変更', renameQ: '新しい名前',
    overDone: '上書き保存しました', renamed: '名前を変更しました', badge: 'マイタイマー', changedFrom: function (n) { return '「' + n + '」から変更あり'; }, saveMy: 'マイタイマーに保存', done: '完了',
    proj: 'プロジェクト', projNone: 'プロジェクトなし', projNew: '＋ 新しいプロジェクト…', projNamePh: 'プロジェクト名',
    full: '無料プランで保存できるマイタイマーは2つまでです。今あるものに上書き保存するか、1つ削除してから保存してください。プレミアムでは無制限になります。', plans: 'プランを見る'
  };
  var acctHref = '/account?l=' + (['en', 'es'].indexOf(lang) >= 0 ? lang : 'ja');
  function ev(name, p) { try { if (window.gtag) gtag('event', name, p || {}); } catch (e) {} }

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'cls') n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }

  var sb = window.supabase.createClient(SB_URL, SB_KEY, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });

  var box = el('section', { id: 'tt-my', cls: 'tt-my', 'aria-label': T.title });
  var head = el('div', { cls: 'tt-my-head' });
  var title = el('h2', { cls: 'tt-my-title', text: T.title });
  var saveBtn = el('button', { type: 'button', cls: 'tt-my-save', text: '＋ ' + T.save });
  head.appendChild(title); head.appendChild(saveBtn);
  var form = el('div', { cls: 'tt-my-form', hidden: '' });
  var list = el('div', { cls: 'tt-my-list' });
  var note = el('p', { cls: 'tt-my-note', role: 'status' });
  var curRow = el('div', { cls: 'tt-my-cur', hidden: '' });
  box.appendChild(head); box.appendChild(curRow); box.appendChild(form); box.appendChild(list); box.appendChild(note);
  setup.appendChild(box);
  /* 11/13 v2: マイタイマーの欄はふだん隠す。上の行の鉛筆（編集）・保存の入力・エラーのときだけ出す */
  var myRow = document.querySelector('#tt-myrow .mr-my');
  var editing = false;
  var doneBtn = el('button', { type: 'button', cls: 'tt-my-done', text: T.done });
  doneBtn.addEventListener('click', function () { setEditing(false); });
  var doneWrap = el('div', { cls: 'tt-my-donerow' }, [doneBtn]);
  if (myRow) { box.appendChild(doneWrap); box.hidden = true; }
  function syncBox() {
    if (!myRow) return;
    box.hidden = !(editing || !form.hidden || note.classList.contains('err'));
    doneWrap.hidden = !editing;
  }
  function setEditing(on) {
    editing = !!on; syncBox();
    var eb = document.querySelector('#tt-myrow .mr-edit'); if (eb) eb.setAttribute('aria-expanded', editing ? 'true' : 'false');
    // 編集中は上の行のすぐ下に出す。終わったらタイマー設定の中へ戻す
    var rowEl = document.getElementById('tt-myrow');
    if (editing && rowEl) { rowEl.appendChild(box); box.classList.add('in-row'); }
    else if (box.classList.contains('in-row')) { box.classList.remove('in-row'); setup.appendChild(box); }
    syncBox();
  }
  window.__ttMyEdit = function () { setEditing(!editing); };
  try { new MutationObserver(syncBox).observe(form, { attributes: true, attributeFilter: ['hidden'] }); } catch (e) {}
  // タイマー設定の白枠の中（見出しのすぐ下）に「上書き保存」「別に保存」（11/13）
  var bar = el('div', { cls: 'tt-savebar', hidden: '' });
  var stg = document.getElementById('setup-toggle');
  if (stg && stg.parentNode === setup) stg.insertAdjacentElement('afterend', bar); else setup.insertBefore(bar, setup.firstChild);
  function openSaveForm() {
    if (setup.classList.contains('collapsed') && stg) stg.click();
    saveBtn.click();
    setTimeout(function () { try { (form.hidden ? box : form).scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} }, 50);
  }
  // タイマーの上に「マイタイマー：名前」
  var badge = el('p', { cls: 'tt-my-badge', hidden: '' });
  var runSec = document.getElementById('run');
  if (runSec) runSec.insertBefore(badge, runSec.firstChild);

  var items = [];
  var projects = [], PJHIDE = {}; // PJHIDE: アーカイブしたプロジェクト（settings.data.pjHide [ID]。2027/1/1）
  function cleanPjHide(a) { var o = {}; if (Array.isArray(a)) a.slice(0, 200).forEach(function (x) { if (typeof x === 'string' && PJ_ID_RE.test(x)) o[x] = 1; }); return o; }
  function projName(id) { for (var i = 0; i < projects.length; i++) if (projects[i].id === id) return projects[i].name; return ''; }
  // プロジェクトの選択（なし／既存／＋新しく作る）。選んだら onPick(id or null)
  function projPicker(cur, onPick, from) {
    var s = el('select', { cls: 'tt-my-proj', 'aria-label': T.proj });
    s.appendChild(el('option', { value: '', text: T.projNone }));
    projects.forEach(function (p) { if (PJHIDE[p.id] && p.id !== cur) return; var o = el('option', { value: p.id, text: p.name }); if (p.id === cur) o.selected = true; s.appendChild(o); });
    if (projects.length < PJ_FREE) s.appendChild(el('option', { value: '__new', text: T.projNew }));
    s.addEventListener('change', async function () {
      if (s.value !== '__new') { onPick(s.value || null); return; }
      var name = '';
      var box = el('span', { cls: 'tt-my-projnew' });
      var inp = el('input', { type: 'text', cls: 'tt-my-input', maxlength: '40', placeholder: T.projNamePh, 'aria-label': T.projNamePh });
      var ok = el('button', { type: 'button', cls: 'tt-my-ok', text: T.ok });
      box.appendChild(inp); box.appendChild(ok);
      s.hidden = true; s.parentNode.insertBefore(box, s.nextSibling); inp.focus();
      async function go() {
        name = inp.value.trim().slice(0, 40);
        if (!name) { box.remove(); s.hidden = false; s.value = cur || ''; return; }
        ok.disabled = true;
        var r = await sb.from('projects').insert({ product: PRODUCT, name: name, sort: projects.length }).select('id,name').single();
        if (r.error || !r.data) { ok.disabled = false; setNote(T.err, true); return; }
        projects.push(r.data); ev('project_create', { count: projects.length, from: from || 'label' });
        var o = el('option', { value: r.data.id, text: r.data.name }); s.insertBefore(o, s.lastChild); s.value = r.data.id;
        if (projects.length >= PJ_FREE && s.lastChild.value === '__new') s.removeChild(s.lastChild);
        box.remove(); s.hidden = false; onPick(r.data.id);
      }
      ok.addEventListener('click', go);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } if (e.key === 'Escape') { box.remove(); s.hidden = false; s.value = cur || ''; } });
    });
    return s;
  }
  /* ---------- 使用中のマイタイマー ----------
   * 呼び出したマイタイマーを、このタブで覚えておく（sessionStorage）。
   * 編成を変えたら「変更あり」→ 上書き保存できる。別の編成に切り替えたら使用中ではなくなる。 */
  var CUR_KEY = 'tt-my-cur';
  var curId = null;
  function curQ() { try { return serialize(); } catch (e) { return ''; } }
  function readCur() { try { return JSON.parse(sessionStorage.getItem(CUR_KEY) || 'null'); } catch (e) { return null; } }
  function writeCur() {
    try {
      if (curId) sessionStorage.setItem(CUR_KEY, JSON.stringify({ id: curId, path: location.pathname, q: curQ() }));
      else sessionStorage.removeItem(CUR_KEY);
    } catch (e) {}
  }
  function findItem(id) { for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i]; return null; }
  function itemQ(it) { return it && it.config && typeof it.config.q === 'string' ? it.config.q : ''; }
  function pickCur() {
    var q = curQ(), c = readCur();
    if (c && c.path === location.pathname && c.q === q && findItem(c.id)) { curId = c.id; return; }
    // 保存したものとまったく同じ編成なら、それを使用中とみなす
    curId = null;
    for (var i = 0; i < items.length; i++) if (itemQ(items[i]) === q) { curId = items[i].id; break; }
    writeCur();
  }
  function isDirty() { var it = findItem(curId); return !!it && itemQ(it) !== curQ(); }
  function renderBar(it, dirty) {
    bar.textContent = ''; bar.classList.toggle('dirty', !!(it && dirty)); bar.classList.toggle('new', !it);
    if (it && !dirty) { bar.hidden = true; return; }
    bar.hidden = false;
    if (it) {
      bar.appendChild(el('span', { cls: 'tt-sb-t', text: T.changedFrom(it.name) }));
      var ov = el('button', { type: 'button', cls: 'tt-sb-btn pri', text: T.over });
      ov.addEventListener('click', function () { overwrite(it, ov); });
      var an = el('button', { type: 'button', cls: 'tt-sb-btn', text: T.asNew });
      an.addEventListener('click', openSaveForm);
      bar.appendChild(el('span', { cls: 'tt-sb-acts' }, [ov, an]));
    } else {
      var sv = el('button', { type: 'button', cls: 'tt-sb-btn', text: '＋ ' + T.saveMy });
      sv.addEventListener('click', openSaveForm);
      bar.appendChild(sv);
    }
  }
  function renderCur() {
    var it = findItem(curId);
    renderBar(it, isDirty());
    curRow.textContent = '';
    saveBtn.textContent = '＋ ' + T.save;
    if (!it) { curRow.hidden = true; badge.hidden = true; return; }
    var dirty = isDirty();
    curRow.hidden = false;
    curRow.appendChild(el('span', { cls: 'tt-my-cur-label', text: T.cur }));
    curRow.appendChild(el('strong', { cls: 'tt-my-cur-name', text: it.name }));
    if (dirty) curRow.appendChild(el('span', { cls: 'tt-my-dirty', text: T.changed }));
    var acts = el('span', { cls: 'tt-my-cur-acts' });
    if (dirty) {
      var ov = el('button', { type: 'button', cls: 'tt-my-ok', text: T.over });
      ov.addEventListener('click', function () { overwrite(it, ov); });
      acts.appendChild(ov);
    }
    var rn = el('button', { type: 'button', cls: 'tt-my-save', text: T.rename });
    rn.addEventListener('click', function () { openRename(it); });
    acts.appendChild(rn);
    curRow.appendChild(acts);
    // 11/18: プロジェクトはラベルごと（ラベルの編集・ボタンの編集で決める）。マイタイマーでは選ばない
    badge.hidden = false;
    badge.textContent = T.badge + '：' + it.name + (dirty ? '（' + T.changed + '）' : '');
    badge.classList.toggle('dirty', dirty);
    saveBtn.textContent = '＋ ' + (dirty ? T.asNew : T.save);
  }
  async function overwrite(it, btn) {
    var q = curQ();
    if (!Q_RE.test(q)) return;
    if (btn) btn.disabled = true;
    var r = await sb.from('timers').update({ config: { q: q, page: location.pathname } }).eq('id', it.id)
      .select('id,name,config,updated_at,project_id').single();
    if (btn) btn.disabled = false;
    if (r.error || !r.data) { setNote(T.err, true); return; }
    ev('timer_overwrite');
    items = [r.data].concat(items.filter(function (z) { return z.id !== it.id; }));
    writeCur(); render(); flash(T.overDone);
  }
  function openRename(it) {
    if (!form.hidden) return;
    form.textContent = '';
    var input = el('input', { type: 'text', cls: 'tt-my-input', maxlength: '60', placeholder: T.renameQ, 'aria-label': T.renameQ });
    input.value = it.name;
    var ok = el('button', { type: 'button', cls: 'tt-my-ok', text: T.ok });
    var cancel = el('button', { type: 'button', cls: 'tt-my-cancel', text: T.cancel });
    function close() { form.hidden = true; form.textContent = ''; saveBtn.disabled = false; }
    cancel.addEventListener('click', close);
    async function doRename() {
      var name = input.value.trim().slice(0, 60);
      if (!name) { input.focus(); return; }
      if (name === it.name) { close(); return; }
      ok.disabled = true;
      var r = await sb.from('timers').update({ name: name }).eq('id', it.id).select('id,name,config,updated_at,project_id').single();
      if (r.error || !r.data) { ok.disabled = false; setNote(T.err, true); return; }
      ev('timer_rename');
      items = items.map(function (z) { return z.id === it.id ? r.data : z; });
      close(); render(); flash(T.renamed);
    }
    ok.addEventListener('click', doRename);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); doRename(); } });
    form.appendChild(input); form.appendChild(ok); form.appendChild(cancel);
    form.hidden = false; saveBtn.disabled = true;
    input.focus(); input.select();
  }
  function flash(t) { setNote(t); if (box.hidden && window.__ttToast) window.__ttToast(t); setTimeout(function () { if (note.textContent === t) setNote(''); }, 2500); }
  // 編成を変えたとき（app.js の persist から）
  var prevCfg = window.__ttOnConfig;
  window.__ttOnConfig = function () {
    if (prevCfg) { try { prevCfg(); } catch (e) {} }
    if (curId) writeCur();
    renderCur();
  };
  function setNote(t, isErr) { note.textContent = t || ''; note.classList.toggle('err', !!isErr); syncBox(); }

  function defaultName() {
    try {
      var names = state.timers.map(function (t) { return t.name || ''; }).filter(Boolean);
      var n = names.slice(0, 3).join(' · ');
      return (n || T.title).slice(0, 60);
    } catch (e) { return T.title; }
  }

  function loadHandler(it, q) {
    return function () {
      ev('timer_load');
      try { sessionStorage.setItem(CUR_KEY, JSON.stringify({ id: it.id, path: location.pathname, q: q })); } catch (e) {}
    };
  }
  function renderRow() {
    if (!myRow) return;
    myRow.textContent = '';
    items.forEach(function (it) {
      var q = it.config && it.config.q;
      if (typeof q !== 'string' || !Q_RE.test(q)) return;
      var a = el('a', { cls: 'tt-chip mr-chip mr-m' + (it.id === curId ? ' current' : ''), href: location.pathname + q, text: it.name, title: it.name });
      if (it.id === curId) a.setAttribute('aria-current', 'true');
      a.addEventListener('click', loadHandler(it, q));
      myRow.appendChild(a);
    });
  }
  function render() {
    renderRow();
    list.textContent = '';
    title.textContent = T.title + ' ' + items.length + (PREMIUM ? '' : '/' + FREE_MAX);
    renderCur();
    if (!items.length) { list.appendChild(el('p', { cls: 'tt-my-empty', text: T.empty })); return; }
    items.forEach(function (it) {
      var q = it.config && it.config.q;
      if (typeof q !== 'string' || !Q_RE.test(q)) return;
      var row = el('div', { cls: 'tt-my-item' + (it.id === curId ? ' current' : '') });
      var a = el('a', { cls: 'tt-chip tt-my-chip', href: location.pathname + q, text: it.name });
      if (it.id === curId) a.setAttribute('aria-current', 'true');
      a.addEventListener('click', loadHandler(it, q));
      var x = el('button', { type: 'button', cls: 'tt-my-x', 'aria-label': T.del + ': ' + it.name, text: '×' });
      x.addEventListener('click', function () {
        if (row.classList.contains('confirm')) return;
        row.classList.add('confirm');
        var yes = el('button', { type: 'button', cls: 'tt-my-yes', text: T.delQ });
        var no = el('button', { type: 'button', cls: 'tt-my-no', text: T.cancel });
        no.addEventListener('click', function () { yes.remove(); no.remove(); row.classList.remove('confirm'); });
        yes.addEventListener('click', async function () {
          yes.disabled = true;
          var r = await sb.from('timers').delete().eq('id', it.id);
          if (r.error) { setNote(T.err, true); yes.disabled = false; return; }
          ev('timer_delete');
          items = items.filter(function (z) { return z.id !== it.id; });
          if (curId === it.id) { curId = null; writeCur(); }
          render();
        });
        row.appendChild(yes); row.appendChild(no);
      });
      row.appendChild(a); row.appendChild(x);
      list.appendChild(row);
    });
  }

  async function load() {
    var r = await sb.from('timers').select('id,name,config,updated_at,project_id')
      .eq('product', PRODUCT).order('updated_at', { ascending: false }).limit(100);
    if (r.error) { setNote(T.err, true); return; }
    items = r.data || [];
    var rp = await sb.from('projects').select('id,name').eq('product', PRODUCT).order('sort').order('created_at').limit(100);
    projects = rp.error ? [] : (rp.data || []);
    pickCur();
    render();
    migratePj();
  }
  // 11/18: 一度だけ。これまで「マイタイマーのプロジェクト」で分けていた人は、そのマイタイマーの区切りの名前（ラベル）に
  // 同じプロジェクトを引き継ぐ（新しく更新したマイタイマーが優先・休憩は除く）。labelProject があれば何もしない
  async function migratePj() {
    try {
      if (!items.some(function (it) { return it.project_id; })) return;
      var cur = await sb.from('settings').select('data').eq('product', PRODUCT).maybeSingle();
      if (cur.error) return;
      var base = (cur.data && cur.data.data && typeof cur.data.data === 'object') ? cur.data.data : {};
      if (Object.prototype.hasOwnProperty.call(base, 'labelProject')) return;
      var ok = {}; projects.forEach(function (p) { ok[p.id] = 1; });
      var lpj = {};
      items.forEach(function (it) {
        if (!it.project_id || !ok[it.project_id] || !it.config || typeof it.config.q !== 'string') return;
        var m = /^\?t=([^&]*)&/.exec(it.config.q); if (!m) return;
        m[1].split(',').forEach(function (part) {
          var i1 = part.indexOf('.'), i2 = part.indexOf('.', i1 + 1); if (i1 < 0 || i2 < 0) return;
          var nm = ''; try { nm = alias(decodeURIComponent(part.slice(i2 + 1)).trim()).slice(0, 30); } catch (e) { return; }
          if (nm && !isBreak(nm) && !Object.prototype.hasOwnProperty.call(lpj, nm) && Object.keys(lpj).length < 300) lpj[nm] = it.project_id;
        });
      });
      var data = Object.assign({}, base, { labelProject: lpj });
      if (JSON.stringify(data).length > 15000) return;
      var r = await sb.from('settings').upsert({ product: PRODUCT, data: data }, { onConflict: 'user_id,product' });
      if (!r.error) { LPJ = lpj; ev('project_migrate', { n: Object.keys(lpj).length }); }
    } catch (e) {}
  }

  saveBtn.addEventListener('click', function () {
    if (!form.hidden) return;
    if (items.length >= FREE_MAX) {
      ev('timer_limit', { count: items.length });
      setNote(T.full, true);
      note.appendChild(document.createTextNode(' '));
      note.appendChild(el('a', { href: acctHref, text: T.plans }));
      return;
    }
    form.textContent = '';
    var input = el('input', { type: 'text', cls: 'tt-my-input', maxlength: '60', placeholder: T.namePh, 'aria-label': T.namePh });
    input.value = defaultName();
    var ok = el('button', { type: 'button', cls: 'tt-my-ok', text: T.ok });
    var cancel = el('button', { type: 'button', cls: 'tt-my-cancel', text: T.cancel });
    function close() { form.hidden = true; form.textContent = ''; saveBtn.disabled = false; }
    cancel.addEventListener('click', close);
    async function doSave() {
      var name = input.value.trim().slice(0, 60);
      var q = serialize();
      if (!name || !Q_RE.test(q)) { input.focus(); return; }
      ok.disabled = true;
      var row = { product: PRODUCT, name: name, config: { q: q, page: location.pathname } };
      var r = await sb.from('timers').insert(row)
        .select('id,name,config,updated_at,project_id').single();
      if (r.error) {
        ok.disabled = false;
        setNote(/limit/.test(r.error.message || '') ? T.limit : T.err, true);
        return;
      }
      ev('timer_save', { count: items.length + 1 });
      items.unshift(r.data);
      curId = r.data.id; writeCur();
      render(); close(); setNote(T.saved);
      setTimeout(function () { if (note.textContent === T.saved) setNote(''); }, 2500);
    }
    ok.addEventListener('click', doSave);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); doSave(); } });
    form.appendChild(input); form.appendChild(ok); form.appendChild(cancel);
    form.hidden = false; saveBtn.disabled = true;
    input.focus(); input.select();
  });

  /* ---------- 利用記録 ----------
   * 開始で記録を用意し、実際に動いた秒数（一時停止中は数えない）を数える。
   * 15秒未満でやめたものは保存しない。保存は「15秒たったら作成 → 1分ごとに更新 → 完了/リセット/ページを閉じる時に確定」。
   */
  var log = null, logTick = null, last = 0;
  var endedHere = []; // この画面で止めた記録（すぐ時間を変えてよい）
  function isRunning() { try { return run.active && !run.paused && !run.finished; } catch (e) { return false; } }
  /* 区切りごとの記録: 今動いている区切り（タイマー名＝ラベル）に、動いた秒数を足していく */
  function curSeg(L) {
    var s = L.segs[L.segs.length - 1];
    if (s && !s.closed) return s;
    var t = null; try { t = state.timers[run.idx]; } catch (e) {}
    s = { seq: L.segs.length, label: String((t && t.name) || '').slice(0, 30), secs: 0, startedAt: new Date(last || Date.now()).toISOString(), sent: -1, closed: false };
    if (L.segs.length < 2000) L.segs.push(s);
    return s;
  }
  function step() {
    if (!log) return;
    var now = Date.now();
    if (isRunning()) { var d = (now - last) / 1000; log.secs += d; curSeg(log).secs += d; }
    last = now;
    saveTLog();
    showStats();
    if (!log.id && !log.busy && log.secs >= 15) persistLog(log, false);
    else if (log.id && now - log.saved > 60000) persistLog(log, false);
  }
  /* ---------- ホームの ⏱ 今日 · 📅 7日中n日 · 🔥 n日連続 ----------
   * 連続日数: タイマーを15秒以上動かした日が続いた数（今日まだなら昨日まで）
   * 今日の時間: 休憩（名前で判定。マイページ／データで切り替えた設定 settings.data.breaks を優先）を除いた秒数。
   *   記録済みの分（ログごと）＋いま動いている分（このページの log）を足して表示する */
  var STATS_KEY = 'tt-stats3';
  var streakToday = false;
  var ST = null; // { n, streakToday, days7, day, at, todayLogs: {logId: 作業秒} }
  var BREAKS = {};
  var BREAK_RE = /休憩|きゅうけい|やすみ|break|rest|descanso|pausa|recreo/i;
  /* ラベルの名前変更（settings.data.labelMap {古い名前: 新しい名前}）と、選択肢から消したもの（labelHide）。
   * 過去の記録は書きかえず、表示と集計のときに新しい名前に読み替える（古い記録の更新が DB の制限にかからないように） */
  var LM_KEY = 'tt-labelmeta';
  function cleanMap(m) {
    var o = {};
    if (m && typeof m === 'object' && !Array.isArray(m)) Object.keys(m).slice(0, 300).forEach(function (k) {
      var v = m[k];
      if (typeof v !== 'string') return;
      k = String(k).slice(0, 30); v = v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 30);
      if (k && v && k !== v) o[k] = v;
    });
    return o;
  }
  function cleanHide(h) { var o = {}; if (Array.isArray(h)) h.slice(0, 300).forEach(function (x) { if (typeof x === 'string' && x) o[x.slice(0, 30)] = 1; }); return o; }
  // 11/15: ラベルの色（11/17 から16色の番号 0〜15）。settings.data.labelColor {ラベル: 番号}
  function cleanCol(c) {
    var o = {};
    if (c && typeof c === 'object' && !Array.isArray(c)) Object.keys(c).slice(0, 300).forEach(function (k) {
      var v = c[k]; if (typeof v === 'number' && v >= 0 && v <= 87 && Math.floor(v) === v && k) o[String(k).slice(0, 30)] = v;
    });
    return o;
  }
  // 12/31: 自動の色は「順番」で持つ（settings.data.labelSlot {ラベル: 0〜}）。色＝いまのパレット（settings.data.labelPal 'A'〜'D'）のその順番の色。
  // labelColor に残るのは、本人が選んだ色だけ
  function cleanSlot(c) {
    var o = {};
    if (c && typeof c === 'object' && !Array.isArray(c)) Object.keys(c).slice(0, 300).forEach(function (k) { var v = c[k]; if (typeof v === 'number' && v >= 0 && v < 1000 && Math.floor(v) === v && k) o[String(k).slice(0, 30)] = v; });
    return o;
  }
  function cleanPal(p) { return ['A', 'B', 'C', 'D'].indexOf(p) >= 0 ? p : 'A'; }
  // 前のしくみで自動でついた色か（名前から決まる色か、重なりを避けて後ろへずらした色）。本人が選んだ印は残っていないので、この決まりに合うものだけを自動とみなす
  function wasAuto(k, col, map) {
    var v = col[k]; if (!(v >= 0 && v < 16)) return false;
    return [k].concat(Object.keys(map).filter(function (o) { return map[o] === k; })).some(function (nm) {
      var h = 0; for (var ch of nm) h = (h * 31 + ch.codePointAt(0)) >>> 0;
      for (var i = h % 16, n = 0; n < 16; i = (i + 1) % 16, n++) {
        if (i === v) return true;
        if (!Object.keys(col).some(function (x) { return x !== k && col[x] === i; })) return false;
      }
      return false;
    });
  }
  var LMAP = {}, LHIDE = {}, LCOL = {}, LPJ = {}, LSLOT = {}, LPAL = 'A';
  // 11/18: ラベル → プロジェクト（settings.data.labelProject {ラベル: プロジェクトのID}）
  var PJ_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  function cleanPj(c) {
    var o = {};
    if (c && typeof c === 'object' && !Array.isArray(c)) Object.keys(c).slice(0, 300).forEach(function (k) { var v = c[k]; if (k && typeof v === 'string' && PJ_ID_RE.test(v)) o[String(k).slice(0, 30)] = v; });
    return o;
  }
  try { var lmc = JSON.parse(localStorage.getItem(LM_KEY) || 'null'); if (lmc) { LMAP = cleanMap(lmc.map); LHIDE = cleanHide(lmc.hide); LCOL = cleanCol(lmc.col); LSLOT = cleanSlot(lmc.slot); LPAL = cleanPal(lmc.pal); } } catch (e) {}
  window.__ttLC = LCOL; window.__ttLS = LSLOT; window.__ttLP = LPAL;
  function alias(l) {
    l = String(l == null ? '' : l);
    for (var i = 0; i < 5 && Object.prototype.hasOwnProperty.call(LMAP, l); i++) l = LMAP[l];
    return l;
  }
  function setLabelMeta(map, hide, col, slot, pal) {
    LMAP = map; LHIDE = hide; if (col) LCOL = col; if (slot) LSLOT = slot; if (pal) LPAL = pal;
    window.__ttLC = LCOL; window.__ttLS = LSLOT; window.__ttLP = LPAL;
    try { localStorage.setItem(LM_KEY, JSON.stringify({ map: map, hide: Object.keys(hide), col: LCOL, slot: LSLOT, pal: LPAL })); } catch (e) {}
    if (window.__ttOnLabelColors) { try { window.__ttOnLabelColors(); } catch (e) {} }
  }
  function isBreak(label) {
    label = alias(label);
    if (Object.prototype.hasOwnProperty.call(BREAKS, label)) return BREAKS[label] === 1;
    return BREAK_RE.test(label);
  }
  function dayKey(d) { return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function workOf(L) {
    if (!L) return 0;
    var w = 0; L.segs.forEach(function (g) { if (!isBreak(g.label)) w += g.secs; });
    return w;
  }
  /* 今日のログ（ホームのカード）用: 区切りごとの { lid, s: 開始ms, secs, label, brk } */
  function blocksOf(L, lid) {
    var out = [];
    (L.segs || []).forEach(function (g) {
      var secs = Math.max(0, Math.round(g.secs));
      if (secs < 1) return;
      var s = Date.parse(g.startedAt); if (!isFinite(s)) return;
      out.push({ lid: lid, s: s, secs: secs, label: alias(g.label || '').slice(0, 30), brk: isBreak(g.label || '') });
    });
    return out;
  }
  function putBlocks(lid, list) {
    if (!ST) return;
    ST.blocks = (ST.blocks || []).filter(function (b) { return b.lid !== lid; }).concat(list).slice(-400);
  }
  var lastShown = '';
  function showStats() {
    if (!ST || !window.__ttSetStats) return;
    var t = 0, cur = log && log.id, ccur = cRun && cRun.L.id;
    for (var k in ST.todayLogs) if (k !== cur && k !== ccur) t += ST.todayLogs[k];
    var blocks = (ST.blocks || []).filter(function (b) { return (!cur || b.lid !== cur) && (!ccur || b.lid !== ccur); });
    if (log && ST.day === dayKey(new Date(log.startedAt))) { t += workOf(log); blocks = blocks.concat(blocksOf(log, cur || 'live')); }
    if (cRun && ST.day === dayKey(new Date(cRun.start))) { var CL = cLog(); t += workOf(CL); blocks = blocks.concat(blocksOf(CL, ccur || 'count')); }
    var key = Math.floor(t / 60) + '/' + ST.days7 + '/' + ST.n + '/' + ST.streakToday + '/' + blocks.length + '/' + Math.floor(Date.now() / 300000) + '/' + JSON.stringify(ST.notes || {}).length;
    if (key === lastShown) return;
    lastShown = key;
    try { window.__ttSetStats({ today: t, days7: ST.days7, streak: ST.n, streakToday: ST.streakToday, blocks: blocks, count: cState(), notes: ST.notes || {} }); } catch (e) {}
  }
  async function loadStreak(force) {
    try {
      var c = JSON.parse(sessionStorage.getItem(STATS_KEY) || 'null');
      if (!force && c && c.day === dayKey(new Date()) && Date.now() - c.at < 600000) { ST = c; streakToday = c.streakToday; BREAKS = c.breaks || {}; lastShown = ''; showStats(); return; }
    } catch (e) {}
    try {
      var since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - 120);
      var today0 = new Date(); today0.setHours(0, 0, 0, 0);
      var r = await sb.from('usage_logs').select('id,started_at,total_secs')
        .eq('product', PRODUCT).gte('started_at', since.toISOString())
        .order('started_at', { ascending: false }).limit(1000);
      if (r.error || !r.data) return;
      var rs = await sb.from('usage_segments').select('log_id,seq,label,secs,started_at').eq('product', PRODUCT)
        .gte('started_at', new Date(today0.getTime() - 86400000).toISOString()).limit(1000);
      var r3 = await sb.from('settings').select('data').eq('product', PRODUCT).maybeSingle();
      // 11/20: 今日の記録のメモ（ホームのログにカーソルを合わせたときに出す）
      var notes = {};
      var rn = await sb.from('usage_logs').select('id,config').eq('product', PRODUCT).gte('started_at', new Date(today0.getTime() - 86400000).toISOString()).limit(300);
      (rn.error ? [] : rn.data || []).forEach(function (x) { var c = x.config; if (c && typeof c.note === 'string' && c.note) notes[x.id] = c.note.slice(0, 200); });
      var sd = (!r3.error && r3.data && r3.data.data) || {};
      BREAKS = (sd.breaks && typeof sd.breaks === 'object') ? sd.breaks : {};
      var set = {}, todayLogs = {}, segs = {};
      (rs.error ? [] : rs.data || []).forEach(function (g) { (segs[g.log_id] = segs[g.log_id] || []).push(g); });
      var week0 = new Date(today0); week0.setDate(week0.getDate() - 6);
      var days7 = {}, blocks = [];
      r.data.forEach(function (x) {
        var t = new Date(x.started_at);
        set[dayKey(t)] = 1;
        if (t >= week0) days7[dayKey(t)] = 1;
        if (t >= today0) {
          var g = segs[x.id];
          var w = 0;
          if (g && g.length) {
            g.slice().sort(function (a, b) { return (a.seq || 0) - (b.seq || 0); }).forEach(function (z) {
              var secs = Math.max(0, Number(z.secs) || 0);
              if (!isBreak(z.label || '')) w += secs;
              var s = Date.parse(z.started_at);
              if (secs >= 1 && isFinite(s)) blocks.push({ lid: x.id, s: s, secs: Math.round(secs), label: alias(z.label || '').slice(0, 30), brk: isBreak(z.label || '') });
            });
          } else {
            w = Math.max(0, Number(x.total_secs) || 0);
            if (w >= 1) blocks.push({ lid: x.id, s: t.getTime(), secs: Math.round(w), label: '', brk: false });
          }
          todayLogs[x.id] = w;
        }
      });
      var d = new Date(); d.setHours(0, 0, 0, 0);
      var today = !!set[dayKey(d)];
      if (!today) d.setDate(d.getDate() - 1);
      var n = 0;
      while (set[dayKey(d)] && n < 121) { n++; d.setDate(d.getDate() - 1); }
      // いま動いている記録が保存直後なら、今日に入れる
      if (log && log.id) { today = true; }
      streakToday = today;
      ST = { n: n + (log && log.id && !set[dayKey(new Date())] ? 1 : 0), streakToday: today, days7: Object.keys(days7).length, day: dayKey(new Date()), at: Date.now(), todayLogs: todayLogs, notes: notes, breaks: BREAKS, blocks: blocks.slice(-400) };
      try { sessionStorage.setItem(STATS_KEY, JSON.stringify(ST)); } catch (e) {}
      lastShown = ''; showStats();
    } catch (e) {}
  }
  /* ---------- 12/31: プロジェクトの週の目標をホームの「目標」にも出す（プレミアム） ----------
   * 目標: settings.data.pjGoal {プロジェクトのID: 1週間の分}。今週の分は、きのうまでをここで足して、今日の分はホームの記録（動いている分も）から足す */
  var PJG = null, PJW = null, pjwBusy = false;
  function cleanPjg(g) {
    var o = {};
    if (g && typeof g === 'object' && !Array.isArray(g)) Object.keys(g).slice(0, 100).forEach(function (k) { var v = Math.round(Number(g[k])); if (PJ_ID_RE.test(k) && v > 0 && v <= 10080) o[k] = v; });
    return o;
  }
  function pjWeek0() { var d = new Date(); d.setHours(0, 0, 0, 0); var w = d.getDay(); d.setDate(d.getDate() - (lang === 'es' ? (w + 6) % 7 : w)); return d; }
  function pjRepaint() { if (window.__ttGoalRefresh) { try { window.__ttGoalRefresh(); } catch (e) {} } }
  async function loadPjWeek(force) {
    if (!PREMIUM || !PJG || !Object.keys(PJG).length || pjwBusy) return;
    var key = dayKey(new Date());
    if (!force && PJW && PJW.key === key && Date.now() - PJW.at < 600000) return;
    pjwBusy = true;
    try {
      var t0 = new Date(); t0.setHours(0, 0, 0, 0); var w0 = pjWeek0(), by = {};
      for (var from = 0; w0 < t0 && from < 5000; from += 1000) {
        var r = await sb.from('usage_segments').select('label,secs').eq('product', PRODUCT).gte('started_at', w0.toISOString()).lt('started_at', t0.toISOString()).order('started_at').range(from, from + 999);
        if (r.error) return;
        (r.data || []).forEach(function (g) { var l = String(g.label || ''); if (!isBreak(l)) { l = alias(l); by[l] = (by[l] || 0) + Math.max(0, Number(g.secs) || 0); } });
        if ((r.data || []).length < 1000) break;
      }
      PJW = { key: key, at: Date.now(), by: by };
      pjRepaint();
    } catch (e) {} finally { pjwBusy = false; }
  }
  function setPjg(g) { var n = cleanPjg(g), was = JSON.stringify(PJG); PJG = n; if (JSON.stringify(n) !== was) pjRepaint(); loadPjWeek(false); }
  window.__ttPj = {
    list: function () { return projects.filter(function (p) { return !PJHIDE[p.id]; }).map(function (p) { return { id: p.id, name: String(p.name || '') }; }); },
    goals: function () { return PJG; },
    // アーカイブ中のプロジェクトの目標（画面には出さないが、保存で消さないために足す）
    keep: function (g) { Object.keys(PJG || {}).forEach(function (id) { if (PJHIDE[id] && !g[id]) g[id] = PJG[id]; }); return g; },
    set: setPjg,
    labels: function (id) { return Object.keys(LPJ).filter(function (l) { return LPJ[l] === id && !LHIDE[l]; }); },
    // 今日の分（ラベルごとの秒）を渡すと、今週のプロジェクトごとの秒を返す。まだ読めていないときは null
    week: function (today) {
      if (!PJW || PJW.key !== dayKey(new Date())) { loadPjWeek(false); return null; }
      var o = {};
      [PJW.by, today || {}].forEach(function (m) { Object.keys(m).forEach(function (l) { var id = LPJ[l]; if (id) o[id] = (o[id] || 0) + m[l]; }); });
      return o;
    }
  };
  /* ---------- ラベルの候補（一度使った区切りの名前。タイマー名の入力欄に出す） ---------- */
  var recentLabels = []; // 最近使ったラベル（新しい順。カウントアップのボタン作成でも候補に出す）
  // 11/17: ボタンで作っただけでまだ使っていないラベルも、タイマーの選択肢に出す
  function labelList() {
    var out = recentLabels.filter(function (l) { return !LHIDE[l]; }), seen = {};
    out.forEach(function (l) { seen[l] = 1; });
    (typeof cBtns !== 'undefined' ? cBtns : []).forEach(function (b) { var l = String(b.label || '').slice(0, 30); if (l && !seen[l] && !LHIDE[l]) { seen[l] = 1; out.push(l); } });
    return out;
  }
  /* ラベルの編集（選択肢の鉛筆から）。patch: { rename: [古い, 新しい], brk: 0/1, hide: 名前（アーカイブ）, show: 名前（戻す） }
   * アーカイブすると、選択肢とホームのボタン（countBtns の off: 1）と目標に出なくなる。記録はそのまま */
  async function saveLabelMeta(patch) {
    try {
      var cur = await sb.from('settings').select('data').eq('product', PRODUCT).maybeSingle();
      if (cur.error) return false;
      var base = (cur.data && cur.data.data && typeof cur.data.data === 'object') ? cur.data.data : {};
      var map = cleanMap(base.labelMap), hide = cleanHide(base.labelHide), col = cleanCol(base.labelColor), slot = cleanSlot(base.labelSlot), lpj = cleanPj(base.labelProject);
      var brk = (base.breaks && typeof base.breaks === 'object' && !Array.isArray(base.breaks)) ? Object.assign({}, base.breaks) : {};
      var name = patch.name;
      if (patch.rename) {
        var o = String(patch.rename[0]).slice(0, 30), n = String(patch.rename[1]).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 30);
        if (!o || !n) return false;
        if (o !== n) {
          Object.keys(map).forEach(function (k) { if (map[k] === o) map[k] = n; });
          map[o] = n; delete map[n];
          if (Object.prototype.hasOwnProperty.call(brk, o) && !Object.prototype.hasOwnProperty.call(brk, n)) brk[n] = brk[o];
          if (Object.prototype.hasOwnProperty.call(col, o) && !Object.prototype.hasOwnProperty.call(col, n)) col[n] = col[o];
          if (Object.prototype.hasOwnProperty.call(slot, o) && !Object.prototype.hasOwnProperty.call(slot, n)) slot[n] = slot[o];
          if (Object.prototype.hasOwnProperty.call(lpj, o) && !Object.prototype.hasOwnProperty.call(lpj, n)) lpj[n] = lpj[o];
          delete hide[n];
        }
        name = n;
      }
      if (name && (patch.brk === 0 || patch.brk === 1)) brk[name] = patch.brk;
      var arc = patch.hide || patch.show, rawBtns = Array.isArray(base.countBtns) ? base.countBtns : null, nb = null;
      if (arc) {
        arc = String(arc).slice(0, 30);
        if (patch.hide) hide[arc] = 1; else delete hide[arc];
        if (rawBtns) nb = cleanBtns(rawBtns).map(function (b) { if (b.label === arc) { if (patch.hide) b.off = 1; else delete b.off; } return b; });
      }
      if (name && typeof patch.color === 'number' && patch.color >= 0 && patch.color <= 87) col[String(name).slice(0, 30)] = Math.floor(patch.color);
      if (name && patch.color === -1) delete col[String(name).slice(0, 30)]; // おまかせに戻す
      if (name && Object.prototype.hasOwnProperty.call(patch, 'project')) {
        var pk = String(name).slice(0, 30);
        if (patch.project && PJ_ID_RE.test(patch.project) && projects.some(function (p) { return p.id === patch.project; })) lpj[pk] = patch.project; else delete lpj[pk];
      }
      var data = Object.assign({}, base, { labelMap: map, labelHide: Object.keys(hide), breaks: brk, labelColor: col, labelSlot: slot, labelProject: lpj });
      if (nb) data.countBtns = nb;
      if (JSON.stringify(data).length > 15000) return false;
      var r = await sb.from('settings').upsert({ product: PRODUCT, data: data }, { onConflict: 'user_id,product' });
      if (r.error) return false;
      setLabelMeta(map, hide, col, slot); BREAKS = brk; LPJ = lpj;
      if (nb) { cBtns = nb; try { localStorage.setItem(CB_KEY, JSON.stringify(nb)); } catch (e) {} }
      if (arc) { ev('label_archive', { on: patch.hide ? 1 : 0 }); showStatsNow(); pjRepaint(); }
      ev('label_edit', { rename: patch.rename ? 1 : 0, hide: patch.hide ? 1 : 0, color: typeof patch.color === 'number' ? 1 : 0, project: Object.prototype.hasOwnProperty.call(patch, 'project') ? 1 : 0 });
      try { sessionStorage.removeItem(STATS_KEY); } catch (e) {}
      await loadLabels(); loadStreak(true);
      return true;
    } catch (e) { return false; }
  }
  async function loadLabels() {
    await loadLabels0();
    autoColors();
  }
  async function loadLabels0() {
    try {
      var r = await sb.from('usage_segments').select('label').eq('product', PRODUCT).order('started_at', { ascending: false }).limit(500);
      if (r.error || !r.data) return;
      var seen = {}, out = [];
      r.data.forEach(function (x) { var l = alias(String(x.label || '').trim()).slice(0, 30); if (l && !seen[l] && !LHIDE[l] && out.length < 40) { seen[l] = 1; out.push(l); } });
      recentLabels = out;
      var dl = document.getElementById('tt-labels');
      if (!dl) { dl = document.createElement('datalist'); dl.id = 'tt-labels'; document.body.appendChild(dl); }
      dl.textContent = '';
      labelList().forEach(function (l) { var o = document.createElement('option'); o.value = l; dl.appendChild(o); });
    } catch (e) {}
  }
  // 12/31: 色を選んでいないラベルに、自動の順番（となり同士が見分けやすい色の並び）をつけて保存する。
  // 前のしくみの自動の色（labelColor に入っていたもの）は、ここで順番に置きかえる。本人が選んだ色は残す
  var autoColBusy = false;
  async function autoColors() {
    if (autoColBusy || !sb) return;
    var own = Object.prototype.hasOwnProperty;
    var need = labelList().some(function (l) { return !own.call(LCOL, l) && !own.call(LSLOT, l) && !isBreak(l); }) || Object.keys(LCOL).some(function (k) { return wasAuto(k, LCOL, LMAP); });
    // 12/31: ホームのボタンどうしで自動の色が重なっていたら、後ろのほうを空いている色へ
    function clash(col, slot) {
      var t = {}, out = [];
      (typeof cBtns !== 'undefined' ? cBtns : []).filter(function (b) { return !b.off; }).slice(0, 16).forEach(function (b) { var l = String(b.label || '').slice(0, 30); if (!l || own.call(col, l) || !own.call(slot, l) || out.indexOf(l) >= 0 || t['=' + l]) return; var s = slot[l] % 16; if (t[s]) out.push(l); else { t[s] = 1; t['=' + l] = 1; } });
      return { dup: out, taken: t };
    }
    if (!need && !clash(LCOL, LSLOT).dup.length) return;
    autoColBusy = true;
    try {
      var cur = await sb.from('settings').select('data').eq('product', PRODUCT).maybeSingle();
      if (cur.error) return;
      var base = (cur.data && cur.data.data && typeof cur.data.data === 'object') ? cur.data.data : {};
      var map = cleanMap(base.labelMap), col0 = cleanCol(base.labelColor), slot = cleanSlot(base.labelSlot), col = {}, moved = [];
      Object.keys(col0).forEach(function (k) { if (wasAuto(k, col0, map)) moved.push(k); else col[k] = col0[k]; });
      var used = {}, cl = clash(col, slot); cl.dup.forEach(function (l) { delete slot[l]; });
      var hid = cleanHide(base.labelHide);
      Object.keys(slot).forEach(function (k) { if (!own.call(col, k) && !hid[k]) used[slot[k] % 16] = (used[slot[k] % 16] || 0) + 1; });
      var n = moved.length + cl.dup.length;
      cl.dup.forEach(function (l) { var best = -1, bc = 1e9; for (var i = 0; i < 16; i++) { if (cl.taken[i]) continue; var u = used[i] || 0; if (u < bc) { bc = u; best = i; } } if (best < 0) best = 0; slot[l] = best; cl.taken[best] = 1; used[best] = (used[best] || 0) + 1; });
      labelList().concat(moved).forEach(function (l) {
        if (own.call(col, l) || own.call(slot, l) || isBreak(l) || Object.keys(slot).length >= 300) return;
        var best = 0, bc = 1e9; for (var i = 0; i < 16; i++) { var u = used[i] || 0; if (u < bc) { bc = u; best = i; } }
        slot[l] = best; used[best] = (used[best] || 0) + 1; n++;
      });
      if (!n) return;
      var data = Object.assign({}, base, { labelColor: col, labelSlot: slot });
      if (JSON.stringify(data).length > 15000) return;
      var r = await sb.from('settings').upsert({ product: PRODUCT, data: data }, { onConflict: 'user_id,product' });
      if (r.error) return;
      setLabelMeta(map, cleanHide(base.labelHide), col, slot, cleanPal(base.labelPal));
    } catch (e) {} finally { autoColBusy = false; }
  }
  // パレットを替える（データの窓の「🎨 色」）。clear のときは、自分で選んだ色も外してそろえる
  window.__ttPalSave = async function (k, clear) {
    if (!sb || (k !== 'A' && !PREMIUM)) return false;
    try {
      var cur = await sb.from('settings').select('data').eq('product', PRODUCT).maybeSingle();
      if (cur.error) return false;
      var base = (cur.data && cur.data.data && typeof cur.data.data === 'object') ? cur.data.data : {};
      var col = clear ? {} : cleanCol(base.labelColor), data = Object.assign({}, base, { labelPal: cleanPal(k), labelColor: col });
      if (JSON.stringify(data).length > 15000) return false;
      var r = await sb.from('settings').upsert({ product: PRODUCT, data: data }, { onConflict: 'user_id,product' });
      if (r.error) return false;
      setLabelMeta(LMAP, LHIDE, col, null, cleanPal(k));
      if (clear) await autoColors();
      return true;
    } catch (e) { return false; }
  };
  function persistLog(L, done) {
    L.chain = (L.chain || Promise.resolve()).then(async function () {
      var secs = Math.min(356400, Math.round(L.secs));
      if (!L.id) {
        if (secs < 15) return;
        L.busy = true;
        var r = await sb.from('usage_logs').insert({
          product: PRODUCT, started_at: L.startedAt, total_secs: secs, completed: !!done,
          ended_at: done ? (L.endedAt || new Date().toISOString()) : null, config: Object.assign(L.timerName ? { q: L.q, name: L.timerName } : { q: L.q }, L.extra || {}), page: L.page,
          timer_id: L.timerId
        }).select('id').single();
        L.busy = false;
        if (!r.error && r.data) { L.id = r.data.id; if (L === log) saveTLog(); if (!streakToday) loadStreak(true); } // 今日の1回目で🔥を更新
      } else {
        await sb.from('usage_logs').update({ total_secs: secs, completed: !!done, ended_at: L.endedAt || new Date().toISOString() }).eq('id', L.id);
      }
      L.saved = Date.now();
      if (L.id && !L.noSegs) {
        var rows = [];
        L.segs.forEach(function (g) {
          var v = Math.min(86400, Math.round(g.secs));
          if (v >= 1 && v !== g.sent) rows.push({ g: g, row: { log_id: L.id, product: PRODUCT, seq: g.seq, label: g.label, secs: v, started_at: g.startedAt } });
        });
        if (rows.length) {
          var r2 = await sb.from('usage_segments').upsert(rows.map(function (x) { return x.row; }), { onConflict: 'log_id,seq' });
          if (!r2.error) rows.forEach(function (x) { x.g.sent = x.row.secs; });
          else if (/usage_segments|does not exist|schema cache/.test(r2.error.message || '')) L.noSegs = true; // 表がまだ無いときは送らない
        }
      }
    }).catch(function () {});
    return L.chain;
  }
  // 11/17: 終わった記録に「ひとことメモ」を付けられるよう、画面に知らせる（1分以上のときだけ）
  // 12/11: kind（timer＝タイマー / count＝カウントアップ）と done（最後まで終わった / 途中で止めた）も渡す
  function logEnded(L, kind, done) {
    if (!L.id || L.secs < 60) return;
    try { window.dispatchEvent(new CustomEvent('tt-log-ended', { detail: { id: L.id, secs: Math.round(L.secs), label: (L.segs && L.segs[0] && L.segs[0].label) || L.timerName || '', kind: kind || 'count', done: !!done } })); } catch (e) {}
  }
  // メモは usage_logs.config.note に入れる（列を足さない。本人の記録だけ書ける）
  async function setNote(id, note) {
    note = String(note == null ? '' : note).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, 200);
    if (!sb || !id) return false;
    try {
      var r = await sb.from('usage_logs').select('config').eq('id', id).maybeSingle();
      if (r.error || !r.data) return false;
      var cfg = (r.data.config && typeof r.data.config === 'object' && !Array.isArray(r.data.config)) ? Object.assign({}, r.data.config) : {};
      if (note) cfg.note = note; else delete cfg.note;
      var w = await sb.from('usage_logs').update({ config: cfg }).eq('id', id).select('id');
      if (w.error || !w.data || !w.data.length) return false;
      ev(note ? 'note_save' : 'note_clear', { len: note.length });
      if (ST) { ST.notes = ST.notes || {}; if (note) ST.notes[id] = note; else delete ST.notes[id]; try { sessionStorage.setItem(STATS_KEY, JSON.stringify(ST)); } catch (e) {} lastShown = ''; showStats(); }
      return true;
    } catch (e) { return false; }
  }
  window.__ttSetNote = setNote;
  function endLog(done) {
    if (!log) return;
    step();
    clearInterval(logTick); logTick = null;
    var L = log; log = null; saveTLog();
    var tmpId = L.id || ('local' + Date.now());
    if (ST && ST.day === dayKey(new Date(L.startedAt)) && L.secs >= 15) { ST.todayLogs[tmpId] = workOf(L); putBlocks(tmpId, blocksOf(L, tmpId)); try { sessionStorage.setItem(STATS_KEY, JSON.stringify(ST)); } catch (e) {} }
    showStats();
    persistLog(L, done).then(function () {
      if (L.id) { endedHere.push(L.id); if (endedHere.length > 50) endedHere.shift(); logEnded(L, 'timer', done); }
      if (L.id && ST) {
        var k; for (k in ST.todayLogs) if (/^local/.test(k)) delete ST.todayLogs[k];
        ST.blocks = (ST.blocks || []).filter(function (b) { return !/^local/.test(String(b.lid)); });
        if (ST.day === dayKey(new Date(L.startedAt))) { ST.todayLogs[L.id] = workOf(L); putBlocks(L.id, blocksOf(L, L.id)); }
        try { sessionStorage.setItem(STATS_KEY, JSON.stringify(ST)); } catch (e) {}
        showStats();
      }
    });
  }
  // 11/20: 動いているタイマーの記録をタブの中で覚えておく（再読み込み・TimerTrain⇔ドーナツの切り替えで同じ記録を続ける）
  var TLOG_KEY = 'tt-tlog';
  function saveTLog() {
    try {
      if (!log || !log.id) { if (!log) sessionStorage.removeItem(TLOG_KEY); return; }
      sessionStorage.setItem(TLOG_KEY, JSON.stringify({ at: Date.now(), L: { id: log.id, startedAt: log.startedAt, secs: log.secs, q: log.q, timerId: log.timerId, timerName: log.timerName,
        segs: log.segs.map(function (g) { return { seq: g.seq, label: g.label, secs: g.secs, startedAt: g.startedAt, sent: g.sent, closed: !!g.closed }; }) } }));
    } catch (e) {}
  }
  function resumeLog() {
    var sv = null; try { sv = JSON.parse(sessionStorage.getItem(TLOG_KEY) || 'null'); } catch (e) {}
    var q = ''; try { q = serialize(); } catch (e) {}
    var L = sv && sv.L;
    if (!L || typeof L.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(L.id) || L.q !== (Q_RE.test(q) ? q : null) || !Array.isArray(L.segs) || !(Date.now() - sv.at < 12 * 3600e3)) { startLog(); return; }
    log = { startedAt: String(L.startedAt), secs: Number(L.secs) || 0, q: L.q, page: location.pathname.slice(0, 100), id: L.id, saved: Date.now(),
      timerId: L.timerId || null, timerName: L.timerName ? String(L.timerName).slice(0, 60) : null,
      segs: L.segs.slice(0, 500).map(function (g) { return { seq: Number(g.seq) || 0, label: String(g.label || '').slice(0, 30), secs: Number(g.secs) || 0, startedAt: String(g.startedAt), sent: Number(g.sent), closed: !!g.closed }; }) };
    // 閉じていた間（10分まで）は、いまの区切りに足す。それより長いときは数えない（どの区切りだったか分からないため）
    last = Date.now() - sv.at < 600000 ? sv.at : Date.now();
    logTick = setInterval(step, 5000);
    step();
  }
  function startLog() {
    endLog(false);
    var q = ''; try { q = serialize(); } catch (e) {}
    var hit = findItem(curId);
    if (!hit) for (var i = 0; i < items.length; i++) { if (items[i].config && items[i].config.q === q) { hit = items[i]; break; } }
    log = { startedAt: new Date().toISOString(), secs: 0, q: Q_RE.test(q) ? q : null, page: location.pathname.slice(0, 100), id: null, saved: 0,
      timerId: hit ? hit.id : null, timerName: hit ? String(hit.name).slice(0, 60) : null, segs: [] };
    last = Date.now();
    logTick = setInterval(step, 5000);
  }
  function hookLogs() {
    var prevStart = window.__ttOnStart, prevFinish = window.__ttOnFinish, prevStop = window.__ttOnStop;
    window.__ttOnStart = function () { if (prevStart) { try { prevStart(); } catch (e) {} } startLog(); };
    window.__ttOnFinish = function () { if (prevFinish) { try { prevFinish(); } catch (e) {} } endLog(true); };
    window.__ttOnStop = function () { if (prevStop) { try { prevStop(); } catch (e) {} } endLog(false); };
    var prevPause = window.__ttOnPause;
    window.__ttOnPause = function () { if (prevPause) { try { prevPause(); } catch (e) {} } step(); };
    var prevSeg = window.__ttOnSeg;
    window.__ttOnSeg = function () {
      if (prevSeg) { try { prevSeg(); } catch (e) {} }
      if (!log) return;
      step();
      var s = log.segs[log.segs.length - 1];
      if (s && !s.closed) s.closed = true;
    };
    window.addEventListener('pagehide', function () { if (log) { step(); persistLog(log, false); } });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && log) { step(); persistLog(log, false); } });
  }

  /* ---------- 設定の同期（最近の編成・テーマ） ----------
   * 最近の編成: 端末とアカウントの両方を合わせて新しい順に6件
   * テーマ: 最後に切り替えた方（時刻で比較）を採用
   */
  var RECENTS_KEY = 'tt-recents';
  var P_RE = /^\/[a-z0-9\-]{0,40}$/;
  function cleanRecents(a) {
    if (!Array.isArray(a)) return [];
    return a.filter(function (e) {
      return e && typeof e.p === 'string' && P_RE.test(e.p) && typeof e.q === 'string' && e.q.length <= 1500 && Q_RE.test(e.q)
        && typeof e.l === 'string' && typeof e.t === 'number' && isFinite(e.t);
    }).map(function (e) { return { p: e.p, q: e.q, l: e.l.slice(0, 80), t: e.t }; });
  }
  function mergeRecents(a, b) {
    var map = {};
    cleanRecents(a).concat(cleanRecents(b)).forEach(function (e) {
      var k = e.p + e.q; if (!map[k] || map[k].t < e.t) map[k] = e;
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (x, y) { return y.t - x.t; }).slice(0, 6);
  }
  function readLocal() {
    var r = [], th = null, at = 0;
    try { r = JSON.parse(localStorage.getItem(RECENTS_KEY) || '[]'); } catch (e) {}
    try { th = localStorage.getItem('tt-theme'); at = Number(localStorage.getItem('tt-theme-at')) || 0; } catch (e) {}
    return { recents: cleanRecents(r), theme: (th === 'dark' || th === 'light') ? th : null, themeAt: at };
  }
  var remoteData = null, pushTimer = null;
  function pushSoon() { clearTimeout(pushTimer); pushTimer = setTimeout(pushSettings, 3000); }
  async function pushSettings() {
    var L = readLocal();
    var data = { recents: mergeRecents(L.recents, remoteData && remoteData.recents), theme: L.theme, themeAt: L.themeAt };
    if (remoteData && JSON.stringify(remoteData) === JSON.stringify(data)) return;
    // ほかの画面（マイページ）が保存した項目（休憩の切り替えなど）は残す
    var cur = await sb.from('settings').select('data').eq('product', PRODUCT).maybeSingle();
    if (cur.error) return;
    var base = (cur.data && cur.data.data && typeof cur.data.data === 'object') ? cur.data.data : {};
    var full = Object.assign({}, base, data);
    var r = await sb.from('settings').upsert({ product: PRODUCT, data: full }, { onConflict: 'user_id,product' });
    if (!r.error) remoteData = data;
  }
  // 11/27: 1日の目標を保存（ほかの項目は残して goal だけ入れ替える）。12/31: プロジェクトの週の目標も一緒に（pj があるときだけ）
  window.__ttSaveGoal = async function (g, pj) {
    if (!sb) return false;
    try {
      var cur = await sb.from('settings').select('data').eq('product', PRODUCT).maybeSingle();
      if (cur.error) return false;
      var base = (cur.data && cur.data.data && typeof cur.data.data === 'object') ? cur.data.data : {};
      var data = Object.assign({}, base, { goal: g });
      if (pj && PREMIUM) data.pjGoal = cleanPjg(pj);
      if (JSON.stringify(data).length > 15000) return false;
      var w = await sb.from('settings').upsert({ product: PRODUCT, data: data }, { onConflict: 'user_id,product' });
      if (w.error) return false;
      if (data.pjGoal) setPjg(data.pjGoal);
      return true;
    } catch (e) { return false; }
  };
  async function syncSettings() {
    var r = await sb.from('settings').select('data').eq('product', PRODUCT).maybeSingle();
    if (r.error) return;
    var remote = (r.data && r.data.data) || {};
    var rmap = cleanMap(remote.labelMap), rhide = cleanHide(remote.labelHide), rcol = cleanCol(remote.labelColor), rslot = cleanSlot(remote.labelSlot), rpal = cleanPal(remote.labelPal);
    // 11/27: 1日の目標（ほかの端末で変えたものを反映）
    if (remote.goal && typeof remote.goal === 'object' && window.__ttGoalRemote) { try { window.__ttGoalRemote(remote.goal); } catch (e) {} }
    LPJ = cleanPj(remote.labelProject); PJHIDE = cleanPjHide(remote.pjHide); setPjg(remote.pjGoal); pjRepaint();
    if (JSON.stringify(rmap) !== JSON.stringify(LMAP) || JSON.stringify(Object.keys(rhide)) !== JSON.stringify(Object.keys(LHIDE))) {
      setLabelMeta(rmap, rhide, rcol, rslot, rpal); loadLabels(); loadStreak(true);
    } else if (JSON.stringify([rcol, rslot, rpal]) !== JSON.stringify([LCOL, LSLOT, LPAL])) setLabelMeta(rmap, rhide, rcol, rslot, rpal);
    if (Array.isArray(remote.countBtns)) {
      var rb = cleanBtns(remote.countBtns);
      if (JSON.stringify(rb) !== JSON.stringify(cBtns)) { cBtns = rb; try { localStorage.setItem(CB_KEY, JSON.stringify(rb)); } catch (e) {} showStatsNow(); }
      await autoColors(); // 12/31: ボタンどうしの色の重なりを直す
    }
    remoteData = { recents: cleanRecents(remote.recents), theme: (remote.theme === 'dark' || remote.theme === 'light') ? remote.theme : null, themeAt: Number(remote.themeAt) || 0 };
    var L = readLocal();
    if (remoteData.theme && remoteData.themeAt > L.themeAt && remoteData.theme !== L.theme && window.__ttApplyTheme) {
      window.__ttApplyTheme(remoteData.theme, remoteData.themeAt);
    }
    var merged = mergeRecents(L.recents, remoteData.recents);
    if (JSON.stringify(merged) !== JSON.stringify(L.recents)) {
      try { localStorage.setItem(RECENTS_KEY, JSON.stringify(merged)); } catch (e) {}
      if (window.__ttRenderRecents) { try { window.__ttRenderRecents(); } catch (e) {} }
    }
    pushSettings();
  }
  function hookSettings() {
    var prevTheme = window.__ttOnTheme;
    window.__ttOnTheme = function (t) { if (prevTheme) { try { prevTheme(t); } catch (e) {} } pushSoon(); };
    var prevStart2 = window.__ttOnStart;
    window.__ttOnStart = function () { if (prevStart2) { try { prevStart2(); } catch (e) {} } pushSoon(); };
  }

  /* ---------- 1タップのカウントアップ ----------
   * ボタン（名前＋アイコン）は settings.data.countBtns（端末にも控え）。押した時刻を保存して「いま − 押した時刻」で数えるので、
   * 画面を閉じてもスマホが裏に回ってもずれない。再読み込みしても続きから。カウントアップ同士は1つずつ（別のを押すと前のは止まる）。
   * 記録は普通の利用記録と同じ表に、区切り1つ・config.count=1 で入れる（15秒未満は残さない）。12時間で自動で止める。
   */
  var CB_KEY = 'tt-count-btns', CR_KEY = 'tt-count-run', C_MAX = 12 * 3600, CB_FREE = 3, CB_MAX = 30;
  // 11/15: アイコンは Microsoft Fluent Emoji（MIT）の単色版を白抜きで。前の線のアイコンの名前は近い絵に置きかえる
  var ICONS = ['house', 'broom', 'basket', 'bathtub', 'sponge', 'bed', 'sleeping_face', 'shopping_cart', 'automobile', 'train', 'bicycle', 'dog_face', 'potted_plant', 'pill', 'mobile_phone', 'television',
    'open_book', 'books', 'pencil', 'memo', 'graduation_cap', 'light_bulb', 'globe_with_meridians', 'microscope', 'abacus', 'speaking_head',
    'person_running', 'person_walking', 'person_in_lotus_position', 'flexed_biceps', 'person_biking', 'person_swimming', 'soccer_ball', 'person_cartwheeling',
    'laptop', 'briefcase', 'spiral_calendar', 'envelope', 'telephone_receiver', 'bar_chart', 'artist_palette', 'musical_note', 'video_game', 'camera',
    'baby', 'baby_bottle', 'child', 'teddy_bear', 'backpack', 'balloon', 'kite', 'crayon',
    'cooking', 'rice_ball', 'fork_and_knife_with_plate', 'hot_beverage', 'shortcake', 'bento_box', 'green_salad', 'steaming_bowl', 'red_heart', 'crescent_moon'];
  var ICON_OLD = { walk: 'person_walking', book: 'open_book', home: 'house', cup: 'hot_beverage', moon: 'crescent_moon', pc: 'laptop', gym: 'flexed_biceps', music: 'musical_note', pen: 'pencil', food: 'fork_and_knife_with_plate', heart: 'red_heart' };
  function cleanBtns(a) {
    if (!Array.isArray(a)) return [];
    var out = [], seen = {};
    a.forEach(function (b) {
      if (!b || typeof b !== 'object' || out.length >= CB_MAX) return;
      var id = String(b.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 16);
      var label = String(b.label || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20);
      if (!id || !label || seen[id]) return;
      seen[id] = 1;
      var ic = ICON_OLD[b.icon] || b.icon;
      var nb = { id: id, label: label, icon: ICONS.indexOf(ic) >= 0 ? ic : 'person_walking' };
      if (b.off === 1) nb.off = 1; // アーカイブしたラベルのボタン（ホームに出さない）
      out.push(nb);
    });
    return out;
  }
  var cBtns = []; try { cBtns = cleanBtns(JSON.parse(localStorage.getItem(CB_KEY) || '[]')); } catch (e) {}
  var cRun = null, cTick = null; // cRun: { id, label, icon, start, L }
  function cMake(b, start, lid) {
    var iso = new Date(start).toISOString();
    return { id: b.id, label: b.label, icon: b.icon, start: start,
      L: { startedAt: iso, secs: 0, q: null, page: 'count', id: lid || null, saved: lid ? Date.now() : 0, timerId: null, timerName: b.label,
        extra: { count: 1, icon: b.icon }, segs: [{ seq: 0, label: b.label, secs: 0, startedAt: iso, sent: -1, closed: false }] } };
  }
  function cLog() {
    var L = cRun.L;
    L.secs = Math.max(0, Math.min(C_MAX, (Date.now() - cRun.start) / 1000));
    L.segs[0].secs = L.secs;
    return L;
  }
  function cState() {
    return { btns: cBtns.filter(function (b) { return !b.off; }), run: cRun ? { id: cRun.id, label: cRun.label, icon: cRun.icon, start: cRun.start } : null,
      max: PREMIUM ? CB_MAX : CB_FREE, premium: PREMIUM };
  }
  function cSaveRun() {
    try {
      if (cRun) localStorage.setItem(CR_KEY, JSON.stringify({ id: cRun.id, label: cRun.label, icon: cRun.icon, start: cRun.start, lid: cRun.L.id || null }));
      else localStorage.removeItem(CR_KEY);
    } catch (e) {}
  }
  function showStatsNow() { lastShown = ''; showStats(); }
  function cStep() {
    if (!cRun) return;
    var L = cLog();
    if (L.secs >= C_MAX) { cStop(true); return; }
    if (!L.busy && (L.id ? Date.now() - L.saved > 60000 : L.secs >= 15)) persistLog(L, false).then(function () {
      cSaveRun();
      // 11/24: 記録の id ができたら、ほかの端末が同じ記録を続けられるように知らせる
      if (LV.on && LV.rid.count && cRun && cRun.L === L && L.id && LV.lid !== L.id) { LV.lid = L.id; lvWrite('count', lvCountState(), false); }
    });
    showStatsNow();
  }
  function cBegin(R) {
    cRun = R; cSaveRun();
    clearInterval(cTick); cTick = setInterval(function () { if (!cConflict()) cStep(); }, 15000);
    if (LV.on && !LV.noClaim && !LV.resuming) lvCountSave(true); // 11/24: 端末間の同期
  }
  // 11/16: タイマーとカウントが同時に動いていたら（再読み込み・別のタブなど）カウントを止めて記録する
  function cConflict() {
    if (!cRun || !window.__ttTimerRunning || !window.__ttOneStopCount) return false;
    var on = false; try { on = window.__ttTimerRunning(); } catch (e) {}
    if (!on) return false;
    window.__ttOneStopCount('both');
    return true;
  }
  function cStart(id) {
    var b = cBtns.filter(function (x) { return x.id === id; })[0];
    if (!b) return;
    if (cRun && cRun.id === id) { cStop(false); return; }
    if (cRun) cStop(false);
    cBegin(cMake(b, Date.now(), null));
    ev('count_start', { n: cBtns.length, member: PREMIUM ? 'premium' : 'free' });
    showStatsNow();
  }
  function cStop(auto, endMs) {
    if (!cRun) return;
    clearInterval(cTick); cTick = null;
    var R = cRun, L = cLog(); cRun = null; cSaveRun();
    lvCountSave(); // 11/24: ほかの端末に「止めた」と知らせる
    // 11/20: 「終わった時刻で止める」。始まり〜今の間だけ受け付ける
    if (typeof endMs === 'number' && isFinite(endMs)) {
      var e2 = Math.max(R.start, Math.min(Date.now(), endMs));
      L.secs = Math.min(C_MAX, (e2 - R.start) / 1000); L.segs[0].secs = L.secs; L.endedAt = new Date(e2).toISOString();
    }
    ev('count_stop', { min: Math.round(L.secs / 60), auto: auto ? 1 : 0, at: L.endedAt ? 1 : 0 });
    if (!L.id && L.secs < 15) { showStatsNow(); return; }
    var tmp = L.id || ('local' + Date.now());
    if (ST && ST.day === dayKey(new Date(R.start))) { ST.todayLogs[tmp] = workOf(L); putBlocks(tmp, blocksOf(L, tmp)); }
    showStatsNow();
    persistLog(L, true).then(function () {
      if (L.id) { endedHere.push(L.id); if (endedHere.length > 50) endedHere.shift(); logEnded(L, 'count', true); }
      if (!L.id || !ST) return;
      if (tmp !== L.id) { delete ST.todayLogs[tmp]; ST.blocks = (ST.blocks || []).filter(function (b) { return b.lid !== tmp; }); }
      if (ST.day === dayKey(new Date(R.start))) { ST.todayLogs[L.id] = workOf(L); putBlocks(L.id, blocksOf(L, L.id)); }
      try { sessionStorage.setItem(STATS_KEY, JSON.stringify(ST)); } catch (e) {}
      showStatsNow();
      loadLabels();
    });
  }
  // 11/16: あとから記録。サーバーは「始まりが直近2日」の区切りしか受け付けないので、今日と昨日（48時間−5分）まで
  function cManual(o) {
    var now = Date.now();
    var label = String((o && o.label) || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 20);
    var start = Math.floor(Number(o && o.start)), secs = Math.round(Number(o && o.secs));
    if (!label || !isFinite(start) || !isFinite(secs)) return Promise.resolve({ ok: false, why: 'bad' });
    if (secs < 60 || secs > C_MAX) return Promise.resolve({ ok: false, why: 'len' });
    // 11/17: 3日以上前（1年前まで）はプレミアムだけ。サーバー側も同じ決まり
    if (start < now - (PREMIUM ? 365 * 86400 : 48 * 3600 - 300) * 1000) return Promise.resolve({ ok: false, why: PREMIUM ? 'year' : 'old' });
    if (start + secs * 1000 > now + 60000) return Promise.resolve({ ok: false, why: 'future' });
    var hit = cBtns.filter(function (b) { return b.label === label; })[0];
    var icon = hit ? hit.icon : 'pencil';
    var L = cMake({ id: 'manual', label: label, icon: icon }, start).L;
    L.secs = secs; L.segs[0].secs = secs; L.extra = { count: 1, icon: icon, manual: 1 };
    L.endedAt = new Date(start + secs * 1000).toISOString();
    return persistLog(L, true).then(function () {
      if (!L.id) return { ok: false, why: 'net' };
      ev('log_manual', { min: Math.round(secs / 60) });
      loadStreak(true);
      return { ok: true };
    });
  }
  // 11/15: 「元に戻す」用。まだ記録していなければ記録せずに止める
  function cCancel() {
    if (!cRun) return;
    if (cRun.L.id || cRun.L.busy) { cStop(false); return; }
    clearInterval(cTick); cTick = null; cRun = null; cSaveRun();
    lvCountSave();
    ev('count_undo', {});
    showStatsNow();
  }
  function cResume() {
    var saved = null; try { saved = JSON.parse(localStorage.getItem(CR_KEY) || 'null'); } catch (e) {}
    if (!saved || typeof saved.start !== 'number' || !isFinite(saved.start) || saved.start > Date.now() + 60000) { cSaveRun(); return; }
    var b = cleanBtns([{ id: saved.id, label: saved.label, icon: saved.icon }])[0];
    if (!b) { try { localStorage.removeItem(CR_KEY); } catch (e) {} return; }
    var lid = (typeof saved.lid === 'string' && /^[0-9a-f-]{36}$/i.test(saved.lid)) ? saved.lid : null;
    LV.resuming = true; cBegin(cMake(b, saved.start, lid)); LV.resuming = false;
    cStep();
    setTimeout(cConflict, 0);
  }
  async function cSaveBtns(list) {
    list = cleanBtns(list);
    if (!PREMIUM && list.length > Math.max(CB_FREE, cBtns.filter(function (b) { return !b.off; }).length)) return false;
    // アーカイブ中のボタンは消さずに後ろへ。同じ名前のボタンを新しく作ったら、アーカイブから戻す
    var nm = {}, back = false; list.forEach(function (b) { nm[b.label] = 1; });
    list = cleanBtns(list.concat(cBtns.filter(function (b) { return b.off && !nm[b.label]; })));
    var isNew = {}; list.forEach(function (b) { if (!b.off && LHIDE[b.label] && !cBtns.some(function (x) { return !x.off && x.label === b.label; })) { isNew[b.label] = 1; back = true; } });
    var before = cBtns;
    cBtns = list; try { localStorage.setItem(CB_KEY, JSON.stringify(list)); } catch (e) {}
    if (list.length > before.length) ev('count_button_create', { n: list.length });
    showStatsNow();
    try {
      var cur = await sb.from('settings').select('data').eq('product', PRODUCT).maybeSingle();
      if (cur.error) return false;
      var base = (cur.data && cur.data.data && typeof cur.data.data === 'object') ? cur.data.data : {};
      var r = await sb.from('settings').upsert({ product: PRODUCT, data: Object.assign({}, base, { countBtns: list }, back ? { labelHide: Object.keys(cleanHide(base.labelHide)).filter(function (l) { return !isNew[l]; }) } : {}) }, { onConflict: 'user_id,product' });
      if (!r.error && back) { var h2 = {}; Object.keys(LHIDE).forEach(function (l) { if (!isNew[l]) h2[l] = 1; }); setLabelMeta(LMAP, h2, LCOL); loadLabels(); pjRepaint(); }
      return !r.error;
    } catch (e) { return false; }
  }
  window.addEventListener('pagehide', function () { if (cRun) { var L = cLog(); if (L.id || L.secs >= 15) persistLog(L, false); } });

  async function checkOld(uid) {
    var KEY = 'tt-old', t0 = new Date(); t0.setHours(0, 0, 0, 0);
    var day = dayKey(t0), o = null;
    try { var c = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (c && c.uid === uid && c.day === day) o = c; } catch (e) {}
    if (!o) {
      var lim = new Date(t0.getTime() - 29 * 86400000); // 無料で見られるのは今日を含めて30日
      var r = await sb.from('usage_logs').select('started_at,total_secs').eq('product', PRODUCT)
        .lt('started_at', lim.toISOString()).order('started_at', { ascending: true }).limit(2000);
      if (r.error || !r.data) return;
      var days = {}, secs = 0;
      r.data.forEach(function (x) { days[dayKey(new Date(x.started_at))] = 1; secs += Math.min(Math.max(0, Number(x.total_secs) || 0), 12 * 3600); });
      o = { uid: uid, day: day, days: Object.keys(days).length, secs: Math.round(secs), first: r.data.length ? r.data[0].started_at : null };
      try { sessionStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
    }
    if (!o.days) return;
    window.__ttOld = { days: o.days, secs: o.secs, first: o.first };
    if (window.__ttOldRecords) { try { window.__ttOldRecords(window.__ttOld); } catch (e) {} }
  }
  // 11/24: 1人目（11/23 に月250円で申込み → 創設メンバー第1期の月200円へ切り替え）へ一度だけお知らせ。
  // 第1期の月額で、無料期間が 12/1 より前に終わる人 = その1人だけ。アカウントページで見た・閉じたら出さない
  function priceDropNote(e) {
    if (!e || e.price_lookup_key !== 'premium_monthly_t1' || !e.trial_end || !(new Date(e.trial_end).getTime() < Date.UTC(2026, 11, 1))) return;
    try { if (localStorage.getItem('tt-drop-t1')) return; } catch (x) { return; }
    var M = lang === 'en' ? {
      h: 'Good news: your price went down', p: 'You now have the stage 1 founding member price. Your monthly price went down 20%, from ¥250 to ¥200 (charged in your currency), starting with your first payment on November 30. It stays this way for as long as you stay subscribed. Thank you for being our first member!', ok: 'OK', more: 'See my account'
    } : lang === 'es' ? {
      h: 'Buenas noticias: tu precio bajó', p: 'Ahora tienes el precio fundador de la etapa 1. Tu plan mensual bajó un 20 %, de ¥250 a ¥200 (se cobra en tu moneda), desde tu primer cobro del 30 de noviembre. Se mantiene así mientras sigas con la suscripción. ¡Gracias por ser la primera persona en suscribirse!', ok: 'Entendido', more: 'Ver mi cuenta'
    } : {
      h: 'お知らせ：月額が200円になりました', p: '創設メンバー第1期の価格になり、月額が250円から200円に下がりました。11月30日の初回のお支払いから月200円です。契約が続くかぎり、この料金のままです。最初のメンバーになってくださり、ありがとうございます。', ok: 'OK', more: 'アカウントを見る'
    };
    var back = el('div', { cls: 'tt-drop' }); back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true'); back.setAttribute('aria-labelledby', 'tt-drop-h');
    back.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.45)';
    var card = el('div'); card.style.cssText = 'max-width:420px;width:100%;background:var(--card,#fff);color:var(--text,#222);border-radius:16px;padding:22px 20px 18px;box-shadow:0 10px 40px rgba(0,0,0,.25);line-height:1.6';
    var h = el('h2', { text: M.h }); h.id = 'tt-drop-h'; h.style.cssText = 'margin:0 0 10px;font-size:1.15rem';
    var p = el('p', { text: M.p }); p.style.cssText = 'margin:0 0 16px;font-size:.95rem';
    var ok = el('button', { type: 'button', text: M.ok }); ok.style.cssText = 'background:#D04A0A;color:#fff;border:0;border-radius:999px;padding:10px 22px;font-weight:700;font-size:1rem;cursor:pointer';
    var more = el('a', { href: acctHref, text: M.more }); more.style.cssText = 'margin-left:14px;color:inherit;font-size:.9rem';
    var row = el('div', {}, [ok, more]); row.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:6px';
    card.appendChild(h); card.appendChild(p); card.appendChild(row); back.appendChild(card);
    function close() { try { localStorage.setItem('tt-drop-t1', '1'); } catch (x) {} back.remove(); document.removeEventListener('keydown', onKey); }
    function onKey(ev) { if (ev.key === 'Escape') close(); }
    ok.addEventListener('click', close); more.addEventListener('click', function () { try { localStorage.setItem('tt-drop-t1', '1'); } catch (x) {} });
    back.addEventListener('click', function (ev) { if (ev.target === back) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(back); try { ok.focus(); } catch (x) {}
  }
  /* ---------- 端末間の同期（プレミアム・11/24） ----------
   * いま動いているタイマー／1タップ計測を live_runs（1人につき kind ごとに1行）に書き、ほかの端末に見せて、引き継げるようにする。
   * - 書く: この端末で始めた・一時停止・区切り・編成の変更・止めたとき（app.js の saveRun から）と、動いている間 30秒ごと。
   *   始めたときは行を自分のものにする（upsert）。それ以外は「行がまだ自分のもの」のときだけ更新する（dev が同じ行だけ）。
   * - 引き継ぐ: ほかの端末が行を自分のものにして took＝こちらの rid を書く → こちらは記録を確定させずに手放す
   *   （続きは引き継いだ端末が同じ記録 id で数える）。ほかの端末が自分で新しく始めただけのときは、こちらは止めない。
   * - 読む: 開いたとき・前に出たとき・見えている間 15秒ごと。
   * - 読み書きはサーバー側（RLS）で本人だけ（11/25 から無料ログインも。続けるのはプレミアムだけ）。表示する名前は textContent だけ。
   */
  var LT = lang === 'en' ? {
    on: function (d) { return 'Running on ' + d; }, counting: function (d) { return 'Tracking on ' + d; }, paused: 'Paused',
    take: 'Continue here', stop: 'Stop', taken: function (d) { return 'Moved to ' + d + '. It continues there.'; },
    took: 'Continuing here', fail: 'Could not connect. Please try again.', other: 'another device', rest: 'left', done: 'Finished',
    lock: 'With Premium, it continues here with the same time left and the same record.', see: 'See Premium'
  } : lang === 'es' ? {
    on: function (d) { return 'En marcha en ' + d; }, counting: function (d) { return 'Midiendo en ' + d; }, paused: 'En pausa',
    take: 'Seguir aquí', stop: 'Detener', taken: function (d) { return 'Pasó a ' + d + '. Sigue allí.'; },
    took: 'Sigue en este dispositivo', fail: 'No se pudo conectar. Inténtalo de nuevo.', other: 'otro dispositivo', rest: 'restante', done: 'Terminado',
    lock: 'Con Premium, continúa aquí con el mismo tiempo restante y el mismo registro.', see: 'Ver Premium'
  } : {
    on: function (d) { return d + ' で動いています'; }, counting: function (d) { return d + ' で計測中'; }, paused: '一時停止中',
    take: 'この端末で続ける', stop: '止める', taken: function (d) { return d + ' に引き継ぎました。続きはそちらで動きます'; },
    took: 'この端末で続けています', fail: 'つながりませんでした。もう一度お試しください', other: 'ほかの端末', rest: '残り', done: '終わりました',
    lock: 'プレミアムなら、残り時間も記録もそのまま、この端末で続けられます。', see: '有料プランを見る'
  };
  var LV = { on: false, dev: '', name: '', rid: { timer: null, count: null }, took: { timer: null, count: null }, claim: false,
    rows: {}, seen: {}, beatT: null, saveT: null, pollT: null, uiT: null, band: null, busy: false, bad: 0 };
  var LV_RID_T = 'tt-lv-rid', LV_RID_C = 'tt-lv-rid-c', LV_TAKE = 'tt-lv-take';
  function lvRand() {
    try { var a = new Uint8Array(10); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
    catch (e) { return (Date.now().toString(36) + Math.random().toString(36).slice(2) + '00000000').replace(/[^a-z0-9]/g, '').slice(0, 20); }
  }
  function lvDev() {
    var d = ''; try { d = localStorage.getItem('tt-dev') || ''; } catch (e) {}
    if (!/^[a-z0-9]{8,40}$/.test(d)) { d = lvRand(); try { localStorage.setItem('tt-dev', d); } catch (e) {} }
    return d;
  }
  function lvName() {
    var u = navigator.userAgent || '';
    if (/iPhone/.test(u)) return 'iPhone';
    if (/iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return 'iPad';
    if (/Android/.test(u)) return /Mobile/.test(u) ? 'Android' : 'Android tablet';
    if (/CrOS/.test(u)) return 'Chromebook';
    if (/Mac/.test(u)) return 'Mac';
    if (/Windows/.test(u)) return 'Windows';
    if (/Linux/.test(u)) return 'Linux';
    return 'PC';
  }
  function lvIcon(n) { return /iPhone|Android$/.test(n) ? '📱' : /iPad|tablet/.test(n) ? '📱' : '💻'; }
  function lvSafeName(n) { n = String(n || '').replace(/[^A-Za-z0-9 ]/g, '').slice(0, 20); return n || LT.other; }
  // 共有URLの形（?t=色.秒.名前,…&r=回数）から区切りの一覧を作る
  function lvParse(q) {
    if (typeof q !== 'string' || !Q_RE.test(q)) return null;
    var m = q.match(/^\?t=(.*)&r=(inf|\d{1,2})$/); if (!m) return null;
    var out = [];
    m[1].split(',').forEach(function (x) {
      var p = x.match(/^([a-z]+)\.(\d{1,6})\.(.*)$/); if (!p) return;
      var n = ''; try { n = decodeURIComponent(p[3]); } catch (e) { n = p[3]; }
      var s = Number(p[2]); if (s > 0) out.push({ c: p[1], s: s, n: n.slice(0, 40) });
    });
    return out.length ? { list: out, rep: m[2] === 'inf' ? 0 : Number(m[2]) } : null;
  }
  // スナップショットから「いまどの区切りで、あと何ミリ秒か」
  function lvNow(st) {
    var P = lvParse(st.q); if (!P) return null;
    var list = P.list, idx = Math.min(Math.max(0, st.idx | 0), list.length - 1), cyc = Math.max(1, st.cycle | 0), rep = P.rep;
    if (st.paused) return { n: list[idx].n, c: list[idx].c, ms: Math.max(0, Number(st.remainMs) || 0), paused: true };
    var now = Date.now(), end = Number(st.endAt) || now, g = 0;
    while (end <= now && g++ < 5000) {
      idx++;
      if (idx >= list.length) { idx = 0; cyc++; if (rep && cyc > rep) return { done: true }; }
      end += list[idx].s * 1000;
    }
    return { n: list[idx].n, c: list[idx].c, ms: end - now };
  }
  function lvTimerState() {
    var on = false; try { on = run.active && !run.finished; } catch (e) {}
    if (!on) return null;
    var q = ''; try { q = serialize(); } catch (e) {}
    if (!Q_RE.test(q)) return null;
    var L = null;
    if (log && log.id && log.segs.length <= 400) {
      step();
      L = { id: log.id, startedAt: log.startedAt, secs: Math.round(log.secs * 10) / 10, q: log.q, timerId: log.timerId, timerName: log.timerName,
        segs: log.segs.map(function (g) { return { seq: g.seq, label: g.label, secs: Math.round(g.secs * 10) / 10, startedAt: g.startedAt, sent: g.sent, closed: !!g.closed }; }) };
    }
    return { rid: LV.rid.timer, took: LV.took.timer || undefined, name: LV.name, page: location.pathname.slice(0, 100), q: q,
      paused: !!run.paused, idx: run.idx, cycle: run.cycle, endAt: run.endAt, remainMs: run.paused ? run.remainMs : Math.max(0, run.endAt - Date.now()),
      extra: run.extra || 0, reminded: !!run.reminded, at: Date.now(), L: L };
  }
  function lvCountState() {
    if (!cRun) return null;
    return { rid: LV.rid.count, took: LV.took.count || undefined, name: LV.name, id: cRun.id, label: cRun.label, icon: cRun.icon, start: cRun.start,
      lid: cRun.L.id || null, at: Date.now() };
  }
  function lvSaveRid() {
    try {
      if (LV.rid.timer) sessionStorage.setItem(LV_RID_T, JSON.stringify({ rid: LV.rid.timer, took: LV.took.timer || null })); else sessionStorage.removeItem(LV_RID_T);
      if (LV.rid.count) localStorage.setItem(LV_RID_C, JSON.stringify({ rid: LV.rid.count, took: LV.took.count || null })); else localStorage.removeItem(LV_RID_C);
    } catch (e) {}
  }
  function lvOff(e) { if (e && /live_runs|does not exist|schema cache|permission|row-level/i.test(e.message || '')) { if (++LV.bad >= 3) LV.on = false; } }
  // claim: 行を自分のものにする（始めた・引き継いだとき）。それ以外は自分の行のときだけ更新
  async function lvWrite(kind, st, claim) {
    if (!LV.on) return false;
    try {
      var r;
      if (claim) r = await sb.from('live_runs').upsert({ product: PRODUCT, kind: kind, dev: LV.dev, state: st }, { onConflict: 'user_id,product,kind' }).select('kind');
      else r = await sb.from('live_runs').update({ state: st }).eq('product', PRODUCT).eq('kind', kind).eq('dev', LV.dev).select('kind');
      if (r.error) { lvOff(r.error); return false; }
      LV.bad = 0;
      if (!claim && (!r.data || !r.data.length)) { // ほかの端末の行になっていた → こちらは書くのをやめる（引き継ぎかどうかは読むときに判断）
        if (st && !st.off) setTimeout(lvPoll, 0);
        return false;
      }
      return true;
    } catch (e) { return false; }
  }
  function lvTimerSave() {
    if (!LV.on || LV.taking) return;
    var st = lvTimerState();
    if (!st) {
      if (LV.rid.timer) { var off = { rid: LV.rid.timer, took: LV.took.timer || undefined, off: 1, at: Date.now() }; LV.rid.timer = null; LV.took.timer = null; lvSaveRid(); lvWrite('timer', off, false); }
      return;
    }
    if (LV.claim || !LV.rid.timer) { // 新しく始めた
      LV.claim = false; LV.rid.timer = lvRand(); LV.took.timer = null; lvSaveRid();
      st.rid = LV.rid.timer; delete st.took;
      lvWrite('timer', st, true);
      return;
    }
    lvWrite('timer', st, false);
  }
  function lvCountSave(fresh) {
    if (!LV.on || LV.quiet) return;
    var st = lvCountState();
    if (!st) {
      if (LV.rid.count) { var off = { rid: LV.rid.count, took: LV.took.count || undefined, off: 1, at: Date.now() }; LV.rid.count = null; LV.took.count = null; lvSaveRid(); lvWrite('count', off, false); }
      return;
    }
    if (fresh || !LV.rid.count) {
      LV.rid.count = lvRand(); LV.took.count = null; lvSaveRid();
      st.rid = LV.rid.count; delete st.took;
      lvWrite('count', st, true);
      return;
    }
    lvWrite('count', st, false);
  }
  // ほかの端末に引き継がれた → この端末は記録を確定させずに手放す
  function lvRelease(kind, row) {
    var who = lvSafeName(row.state && row.state.name);
    if (kind === 'timer') {
      clearInterval(logTick); logTick = null; log = null; saveTLog();
      LV.rid.timer = null; LV.took.timer = null; lvSaveRid();
      if (window.__ttRelease) { try { window.__ttRelease(); } catch (e) {} }
    } else {
      clearInterval(cTick); cTick = null; cRun = null; cSaveRun();
      LV.rid.count = null; LV.took.count = null; lvSaveRid();
      showStatsNow();
    }
    ev('live_released', { kind: kind });
    if (window.__ttToast) window.__ttToast(LT.taken(who));
  }
  async function lvPoll() {
    if (!LV.on || LV.busy) return;
    LV.busy = true;
    try {
      var r = await sb.from('live_runs').select('kind,dev,state,updated_at').eq('product', PRODUCT);
      if (r.error) { lvOff(r.error); return; }
      LV.bad = 0;
      var rows = {};
      (r.data || []).forEach(function (x) { if (x && (x.kind === 'timer' || x.kind === 'count')) rows[x.kind] = x; });
      ['timer', 'count'].forEach(function (k) {
        var x = rows[k], st = x && x.state && typeof x.state === 'object' ? x.state : null;
        if (x && x.dev !== LV.dev && st && st.took && LV.rid[k] && st.took === LV.rid[k]) lvRelease(k, x);
      });
      LV.rows = rows;
      lvRender();
    } catch (e) {} finally { LV.busy = false; }
  }
  // 見せる行: ほかの端末のもので、止まっていない・古すぎない・タイマーなら終わっていない
  function lvShown(k) {
    var x = LV.rows[k]; if (!x || x.dev === LV.dev) return null;
    var st = x.state; if (!st || typeof st !== 'object' || st.off) return null;
    if (k === 'timer') {
      if (!(Date.now() - Number(st.at) < 12 * 3600e3)) return null;
      if (LV.rid.timer && st.took === LV.rid.timer) return null;
      var nw = lvNow(st); if (!nw || nw.done) return null;
      return { x: x, st: st, nw: nw };
    }
    var start = Number(st.start);
    if (!isFinite(start) || Date.now() - start > C_MAX * 1000 || start > Date.now() + 60000) return null;
    if (cRun && cRun.start === start) return null; // 同じ計測をもうこの端末でも続けている
    return { x: x, st: st };
  }
  function lvClock(ms) { var s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (ss < 10 ? '0' : '') + ss; }
  function lvRender() {
    var items = [lvShown('timer'), lvShown('count')];
    var any = items[0] || items[1];
    if (!any) { if (LV.band) { LV.band.remove(); LV.band = null; } clearInterval(LV.uiT); LV.uiT = null; return; }
    if (!document.getElementById('tt-live-css')) { var lk = document.createElement('link'); lk.id = 'tt-live-css'; lk.rel = 'stylesheet'; lk.href = '/live.css?v=2'; document.head.appendChild(lk); }
    var key = items.map(function (it, i) { return it ? (i + ':' + it.x.dev + ':' + it.st.rid + ':' + (it.st.paused ? 1 : 0) + ':' + it.st.at) : '-'; }).join('|');
    if (!LV.band) {
      LV.band = el('div', { cls: 'tt-live' + (window.DT ? ' dt' : ''), role: 'region', 'aria-label': LT.take });
      var hd = document.querySelector('main .header');
      if (hd) hd.appendChild(LV.band); else document.body.insertBefore(LV.band, document.body.firstChild); // ヘッダーの中（PCの並びでも全幅の行に入る）
    }
    if (LV.band.dataset.k !== key) {
      LV.band.dataset.k = key; LV.band.textContent = '';
      items.forEach(function (it, i) {
        if (!it) return;
        var k = i ? 'count' : 'timer', st = it.st, who = lvSafeName(st.name);
        if (!LV.seen[st.rid]) { LV.seen[st.rid] = 1; ev('live_seen', { kind: k }); }
        var row = el('div', { cls: 'tt-live-row' });
        var info = el('div', { cls: 'tt-live-info' });
        info.appendChild(el('span', { cls: 'tt-live-who', text: lvIcon(who) + ' ' + (k === 'timer' ? LT.on(who) : LT.counting(who)) }));
        var what = el('span', { cls: 'tt-live-what' });
        var dot = el('span', { cls: 'tt-live-dot' });
        try { if (k === 'timer' && it.nw && it.nw.c && typeof rowColor === 'function') dot.style.background = rowColor(String(it.nw.c).replace(/[^a-z]/g, '')); } catch (e) {}
        what.appendChild(dot);
        what.appendChild(el('span', { cls: 'tt-live-name', text: String(k === 'timer' ? it.nw.n : st.label || '').slice(0, 30) }));
        what.appendChild(el('span', { cls: 'tt-live-time', 'data-k': k, text: '' }));
        info.appendChild(what);
        row.appendChild(info);
        var acts = el('div', { cls: 'tt-live-acts' });
        // 11/25: 見る・止めるは無料、この端末で続けるはプレミアム（無料の人には🔒と料金ページへの案内）
        var tb = el('button', { type: 'button', cls: 'tt-live-take' + (PREMIUM ? '' : ' lock'), text: (PREMIUM ? '' : '🔒 ') + LT.take });
        tb.addEventListener('click', function () {
          if (!PREMIUM) { lvLockNote(row, k); return; }
          k === 'timer' ? lvTakeTimer(tb) : lvTakeCount(false, tb);
        });
        acts.appendChild(tb);
        if (k === 'count') {
          var sb2 = el('button', { type: 'button', cls: 'tt-live-stop', text: LT.stop });
          sb2.addEventListener('click', function () { lvTakeCount(true, sb2); });
          acts.appendChild(sb2);
        }
        row.appendChild(acts);
        LV.band.appendChild(row);
      });
    }
    lvTickUI();
    if (!LV.uiT) LV.uiT = setInterval(lvTickUI, 1000);
  }
  function lvLockNote(row, k) {
    ev('live_lock', { kind: k });
    if (row.querySelector('.tt-live-note')) return;
    var p = el('p', { cls: 'tt-live-note', role: 'status' }, [LT.lock + ' ']);
    var a = el('a', { href: (lang === 'en' ? '/en-pricing' : lang === 'es' ? '/es-pricing' : '/pricing') + '#buy', text: LT.see });
    a.addEventListener('click', function () { ev('live_lock_click', { kind: k }); });
    p.appendChild(a); row.appendChild(p);
  }
  function lvTickUI() {
    if (!LV.band) return;
    var t = lvShown('timer'), c = lvShown('count');
    if ((!t && LV.band.querySelector('[data-k="timer"]')) || (!c && LV.band.querySelector('[data-k="count"]'))) { LV.band.dataset.k = ''; lvRender(); return; }
    var te = LV.band.querySelector('[data-k="timer"]');
    if (te && t) {
      te.textContent = t.nw.paused ? LT.paused + ' · ' + lvClock(t.nw.ms) : LT.rest + ' ' + lvClock(t.nw.ms);
      var nm = te.parentNode.querySelector('.tt-live-name'); if (nm && nm.textContent !== String(t.nw.n || '').slice(0, 30)) nm.textContent = String(t.nw.n || '').slice(0, 30);
    }
    var ce = LV.band.querySelector('[data-k="count"]');
    if (ce && c) ce.textContent = lvClock(Date.now() - Number(c.st.start));
  }
  // タイマーを引き継ぐ: 行を自分のものにして took を書き、この端末でタイマーと記録の続きを用意してから、そのページを開き直す
  async function lvTakeTimer(btn) {
    var it = lvShown('timer'); if (!it || !PREMIUM) return;
    var st = it.st;
    var P = lvParse(st.q), page = String(st.page || '/');
    if (!P || !/^\/[A-Za-z0-9\-\/._]{0,99}$/.test(page) || /\.\.|\/\//.test(page)) return;
    btn.disabled = true;
    // こちらでタイマーが動いていれば、先にふつうに止めて記録を確定する（こちらの行への「止めた」は書かない。すぐ上書きするため）
    var mine = false; try { mine = window.__ttRunActive && window.__ttRunActive(); } catch (e) {}
    LV.taking = true; clearTimeout(LV.saveT);
    if (mine && window.__ttStopRun) { try { window.__ttStopRun(); } catch (e) {} }
    var rid = lvRand(), now = Date.now();
    var mineSt = Object.assign({}, st, { rid: rid, took: st.rid, name: LV.name, at: now });
    var ok = await lvWrite('timer', mineSt, true);
    if (!ok) { LV.taking = false; btn.disabled = false; if (window.__ttToast) window.__ttToast(LT.fail); return; }
    ev('live_take', { kind: 'timer' });
    try {
      sessionStorage.setItem('tt-run:' + page, JSON.stringify({ q: st.q, paused: !!st.paused, idx: st.idx | 0, cycle: Math.max(1, st.cycle | 0),
        endAt: Number(st.endAt) || 0, remainMs: Number(st.remainMs) || 0, reminded: !!st.reminded, extra: Number(st.extra) || 0, at: now }));
      var L = lvCatchUp(st, P);
      if (L) sessionStorage.setItem(TLOG_KEY, JSON.stringify({ at: now, L: L })); else sessionStorage.removeItem(TLOG_KEY);
      sessionStorage.setItem(LV_RID_T, JSON.stringify({ rid: rid, took: st.rid }));
      sessionStorage.setItem(LV_TAKE, '1');
      window.__ttKeepRun = true; // 閉じるときの saveRun で消さない
    } catch (e) {}
    if (mine) await new Promise(function (r) { setTimeout(r, 1200); }); // 止めた記録の保存を待つ
    location.href = page + st.q;
  }
  // 引き継ぐまでに過ぎた時間を、区切りごとに記録へ足す（ほかの端末が裏に回って書けなかった間も数える）
  function lvCatchUp(st, P) {
    var L0 = st.L;
    if (!L0 || typeof L0.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(L0.id) || !Array.isArray(L0.segs) || L0.segs.length > 400) return null;
    var L = { id: L0.id, startedAt: String(L0.startedAt), secs: Number(L0.secs) || 0, q: L0.q === st.q ? st.q : null, timerId: L0.timerId || null,
      timerName: L0.timerName ? String(L0.timerName).slice(0, 60) : null,
      segs: L0.segs.map(function (g) { return { seq: Number(g.seq) || 0, label: String(g.label || '').slice(0, 30), secs: Number(g.secs) || 0, startedAt: String(g.startedAt), sent: Number(g.sent), closed: !!g.closed }; }) };
    if (!L.q) return null; // 編成が変わっていたら、続きは新しい記録で
    if (st.paused) return L;
    var list = P.list, idx = Math.min(Math.max(0, st.idx | 0), list.length - 1), cyc = Math.max(1, st.cycle | 0);
    var t = Number(st.at), end = Number(st.endAt), now = Date.now(), g = 0;
    if (!(t > 0 && end > 0) || now - t > 12 * 3600e3) return L;
    var cur = L.segs[L.segs.length - 1]; if (cur && cur.closed) cur = null;
    while (t < now && g++ < 3000) {
      var upto = Math.min(end, now), d = Math.max(0, (upto - t) / 1000);
      if (!cur) { if (L.segs.length >= 2000) break; cur = { seq: L.segs.length, label: String(list[idx].n || '').slice(0, 30), secs: 0, startedAt: new Date(t).toISOString(), sent: -1, closed: false }; L.segs.push(cur); }
      cur.secs += d; L.secs += d; t = upto;
      if (end <= now) {
        cur.closed = true; cur = null; idx++;
        if (idx >= list.length) { idx = 0; cyc++; if (P.rep && cyc > P.rep) break; }
        end += list[idx].s * 1000;
      }
    }
    L.secs = Math.min(L.secs, 356400);
    return L;
  }
  // 1タップの計測を引き継ぐ（stopNow なら、引き継いですぐ止めて記録を確定する）
  async function lvTakeCount(stopNow, btn) {
    var it = lvShown('count'); if (!it) return;
    if (!stopNow && !PREMIUM) return; // 続けるのはプレミアムだけ
    var st = it.st;
    var b = cleanBtns([{ id: st.id, label: st.label, icon: st.icon }])[0];
    var start = Number(st.start);
    if (!b || !isFinite(start)) return;
    if (btn) btn.disabled = true;
    if (cRun) { LV.quiet = true; try { cStop(false); } finally { LV.quiet = false; } } // こちらの計測は先にふつうに止める（行はすぐ上書きする）
    var rid = lvRand();
    var mineSt = { rid: rid, took: st.rid, name: LV.name, id: b.id, label: b.label, icon: b.icon, start: start,
      lid: (typeof st.lid === 'string' && /^[0-9a-f-]{36}$/i.test(st.lid)) ? st.lid : null, at: Date.now() };
    var ok = await lvWrite('count', mineSt, true);
    if (!ok) { if (btn) btn.disabled = false; if (window.__ttToast) window.__ttToast(LT.fail); return; }
    ev('live_take', { kind: 'count', stop: stopNow ? 1 : 0 });
    LV.rid.count = rid; LV.took.count = st.rid; lvSaveRid();
    LV.noClaim = true;
    cBegin(cMake(b, start, mineSt.lid));
    LV.noClaim = false;
    if (stopNow) cStop(false); else { cStep(); if (window.__ttToast) window.__ttToast(LT.took); }
    LV.rows.count = null; lvRender(); showStatsNow();
  }
  function lvInit() {
    if (LV.on) return; // 11/25: 無料ログインの人も（見る・止めるは無料）
    LV.on = true; LV.dev = lvDev(); LV.name = lvName();
    try {
      var t = JSON.parse(sessionStorage.getItem(LV_RID_T) || 'null');
      if (t && /^[0-9a-f]{20}$/.test(t.rid || '')) { LV.rid.timer = t.rid; LV.took.timer = /^[0-9a-f]{20}$/.test(t.took || '') ? t.took : null; }
      var c = JSON.parse(localStorage.getItem(LV_RID_C) || 'null');
      if (c && /^[0-9a-f]{20}$/.test(c.rid || '') && cRun) { LV.rid.count = c.rid; LV.took.count = /^[0-9a-f]{20}$/.test(c.took || '') ? c.took : null; }
    } catch (e) {}
    var took = false; try { took = sessionStorage.getItem(LV_TAKE) === '1'; sessionStorage.removeItem(LV_TAKE); } catch (e) {}
    var prevSave = window.__ttOnRunSave;
    window.__ttOnRunSave = function () {
      if (prevSave) { try { prevSave(); } catch (e) {} }
      clearTimeout(LV.saveT); LV.saveT = setTimeout(lvTimerSave, 400);
    };
    var prevStart = window.__ttOnStart;
    window.__ttOnStart = function () { if (prevStart) { try { prevStart(); } catch (e) {} } LV.claim = true; };
    // 引き継いで開き直したとき: 行はもう自分のもの（took 付き）。続けて書く
    var runOn = false; try { runOn = run.active && !run.finished; } catch (e) {}
    if (runOn && LV.rid.timer) { if (took && window.__ttToast) setTimeout(function () { window.__ttToast(LT.took); }, 600); lvTimerSave(); }
    else if (!runOn && LV.rid.timer) lvTimerSave(); // 開き直したら止まっていた → 止めたと書く
    if (cRun && !LV.rid.count) lvCountSave(true);
    LV.beatT = setInterval(function () {
      if (document.visibilityState === 'hidden') { var on2 = false; try { on2 = run.active && !run.finished && !run.paused; } catch (e) {} if (!on2 && !cRun) return; }
      if (LV.rid.timer) lvTimerSave();
      if (LV.rid.count && cRun) lvWrite('count', lvCountState(), false);
    }, 30000);
    // 見えている間 15秒ごとに読むのはプレミアムだけ（無料は開いた・前に出したときだけ）
    LV.pollT = setInterval(function () { if (PREMIUM && document.visibilityState === 'visible') lvPoll(); }, 15000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') lvPoll(); });
    window.addEventListener('focus', function () { lvPoll(); });
    lvPoll();
  }
  (async function init() {
    var s = await sb.auth.getSession();
    if (!s.data || !s.data.session) {
      // セッション切れ: 入口の表示を「ログイン」に戻し、欄はログインの案内だけにする
      var link = document.querySelector('#acct-link span'); if (link) link.textContent = T.signin;
      try { sessionStorage.removeItem('tt-stats3'); localStorage.removeItem('tt-plan'); } catch (e) {}
      window.__ttSb = null; window.__ttSignedOut = true;
      head.removeChild(saveBtn);
      list.appendChild(el('a', { cls: 'tt-chip', href: acctHref, text: T.signin }));
      // ログイン中の見た目（説明文を隠す・上の行）を元に戻す
      document.documentElement.classList.remove('tt-in');
      var mr = document.getElementById('tt-myrow'); if (mr) mr.remove();
      myRow = null; doneWrap.remove(); box.hidden = false; bar.hidden = true;
      if (window.__ttRenderRecents) { try { window.__ttRenderRecents(); } catch (e) {} }
      return;
    }
    var test = document.getElementById('tt-sync'); if (test) test.remove(); // ログイン中は「準備中」の需要テストを出さない
    try {
      var en = await sb.from('entitlements').select('plan,status,current_period_end,trial_end,price_lookup_key').maybeSingle();
      var e = en.data;
      if (e && e.plan === 'premium' && ['active', 'trialing', 'past_due'].indexOf(e.status) >= 0 &&
          (!e.current_period_end || new Date(e.current_period_end).getTime() > Date.now() - 3 * 864e5)) { FREE_MAX = 100; PJ_FREE = 50; PREMIUM = true; }
      if (PREMIUM) priceDropNote(e);
    } catch (e) {}
    window.__ttSb = sb; window.__ttPremium = PREMIUM;
    if (window.__ttSetPlan) { try { window.__ttSetPlan(PREMIUM ? 'premium' : 'free'); } catch (e) {} }
    // 11/21: 無料の人で、見られる30日より前の記録があるか（あれば「保存されています・プレミアムで見られる」と出す）
    if (!PREMIUM) checkOld(s.data.session.user && s.data.session.user.id).catch(function () {});
    window.__ttBreaks = function () { return BREAKS; };
    window.__ttStatsRefresh = function () { loadStreak(true); };
    // 11/16: データの窓で時間を変えるとき、動いている記録は変えない
    window.__ttActiveLogs = function () { return [log && log.id, cRun && cRun.L && cRun.L.id].filter(Boolean); };
    window.__ttEndedHere = function () { return endedHere.slice(); };
    window.__ttLabels = { list: labelList, hidden: function () { return Object.keys(LHIDE); }, isHidden: function (l) { return !!LHIDE[alias(String(l || ''))]; }, acct: function () { return acctHref + '#acct-projects'; }, isBreak: isBreak, save: saveLabelMeta, project: function (l) { return LPJ[alias(String(l || ''))] || ''; }, projectName: function (l) { var id = LPJ[alias(String(l || ''))]; var p = id && projects.filter(function (x) { return x.id === id; })[0]; return p ? String(p.name || '') : ''; }, picker: projPicker };
    window.__ttCount = { start: cStart, stop: function () { cStop(false); }, stopAt: function (ms) { cStop(false, Number(ms)); }, cancel: cCancel, manual: cManual, save: cSaveBtns, icons: ICONS.slice(), state: cState, limitHit: function () { ev('count_limit', {}); },
      labels: function () { return recentLabels.filter(function (l) { return !isBreak(l) && !LHIDE[l]; }); } };
    cResume();
    if (window.__ttRerenderList) { try { window.__ttRerenderList(); } catch (e) {} }
    hookLogs();
    hookSettings();
    loadStreak(false);
    loadLabels();
    await load();
    if (window.__ttRestored && isRunning() && !log) resumeLog();
    lvInit(); // 11/24: 端末間の同期（プレミアムだけ）
    syncSettings().catch(function () {});
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { load(); loadStreak(false); syncSettings().catch(function () {}); } });
  })().catch(function () { setNote(T.err, true); });
})();
