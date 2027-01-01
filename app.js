'use strict';
window.__ttHash0 = location.hash; window.__ttSearch0 = location.search; // 11/23: URL を整える前の # を覚えておく（#wrap など）
/* ===== TimerTrain core =====
* 設計メモ:
* - 時刻はタイムスタンプ差分で計算（バックグラウンドタブでも正確）
* - 音は WebAudio。開始ボタンのユーザー操作で AudioContext をアンロック（iOS Safari対策）
* - 実行中は Wake Lock で画面スリープを防止
* - 構成は URL (?t=color.secs.name,...&r=N|inf) と localStorage に保存
*/

/* ---------- 定数 ---------- */
const PALETTE = [
{ id: 'red', v: '#FF6B6B' },
{ id: 'orange', v: '#FF9F45' },
{ id: 'yellow', v: '#FFC94D' },
{ id: 'green', v: '#34C759' },
{ id: 'teal', v: '#32ADE6' },
{ id: 'blue', v: '#4C8DFF' },
{ id: 'purple', v: '#BF7AF0' },
{ id: 'pink', v: '#FF6BB5' },
{ id: 'gray', v: '#8E8E93' },
];
// 12/04: 期間限定ドーナツの色ID（ドーナツ版で選べる。TimerTrain ではこの色で表示）。共有URL・保存で消えないように一覧に入れる
const XCOLORS = [
{ id: 'orangegrove', v: '#7FA07A' },
{ id: 'xmas', v: '#2E7D4F' },
{ id: 'cranberry', v: '#9C4255' },
{ id: 'snow', v: '#8FA9BD' },
];
const ALLC = PALETTE.concat(XCOLORS);
const colorOf = id => (ALLC.find(c => c.id === id) || PALETTE[5]).v;
// DonutTimer の見た目（donut.js）を読み込んだページでは window.DT がある
const DT = window.DT || null;
const BRAND = DT ? DT.brand : 'TimerTrain';
const rowColor = id => DT ? DT.coat(id) : colorOf(id);
const nextColor = id => DT ? DT.next(id) : PALETTE[(PALETTE.findIndex(c => c.id === id) + 1) % PALETTE.length].id;
const MAX_SECS = 99 * 3600;
const LANG = ['en', 'es', 'ja'].includes(document.documentElement.lang) ? document.documentElement.lang : 'ja';
const STR = {
ja: {
work: '作業', brk: '休憩', defName: 'タイマー', namePh: 'タイマー名',
lastDel: '最後の1つは削除できません', copied: 'リンクをコピーしました',
copyPrompt: 'このURLをコピーしてください', done: '完了 🎉', doneTitle: '✅ 完了 — ' + (window.DT ? 'DonutTimer' : 'TimerTrain'),
reps: n => `${n}回`,
totalInf: one => `1周 ${one} × ∞`,
total: (t, one, n) => `合計 ${t}（${one} × ${n}周）`,
cycleInf: c => `${c}周目`,
cycle: (c, r) => `${c} / ${r}周`,
etaRun: t => `${t} に終了予定`, etaIdle: t => `今始めると ${t} に終了`, etaRound: t => `この周は ${t} まで`,
sound: '音', vol: '音量', snd: { chime: 'チャイム', bell: 'ベル', digital: 'デジタル', wood: '木の音', soft: 'やさしい音', none: '音なし' },
more: '詳しい設定', auto: '次のタイマーへ自動で進む', autoNote: 'オフにすると、1つ終わるごとに止まります', remind: '終わる前に知らせる', remindOff: 'しない', remindMin: n => `${n}分前`,
notify: 'ブラウザ通知', notifyNote: '別のタブやアプリを見ていても、区切りでお知らせします', notifyBlocked: 'ブラウザの設定で通知がブロックされています', pausedNext: n => `次は「${n}」。▶で開始`,
nNext: n => `次: ${n}`, nDone: 'すべて終わりました 🎉', nSoon: (n, m) => `${n} はあと${m}分です`,
askNotify: '別のタブを見ているときや最小化中も、ポップアップでお知らせしますか？', askYes: 'オンにする', askNo: '今はしない',
restored: 'タイマーを続きから再開しました', caught: n => `見ていない間に ${n} 回切り替わりました`, tapSound: '音を鳴らすには画面をタップしてください',
keep: '裏でも止まりにくくする', keepNote: 'PCのブラウザは、音を出していないタブを省エネのために止めることがあります。オンにすると、動かしている間だけ聞こえないくらい小さな音を流して止まりにくくします（タブにスピーカーのマークが出ます）',
silent: 'マナーモードでも鳴らす', silentNote: 'iPhone・iPad はマナーモード中だと音が出ません。オンにすると鳴りますが、音楽アプリの再生が止まることがあります',
askSilent: 'iPhone はマナーモード中だと音が鳴りません。マナーモードでも鳴らしますか？（音楽アプリは止まることがあります）',
},
en: {
work: 'Work', brk: 'Break', defName: 'Timer', namePh: 'Timer name',
lastDel: "You can't delete the last timer", copied: 'Link copied',
copyPrompt: 'Copy this URL', done: 'Done 🎉', doneTitle: '✅ Done — ' + (window.DT ? 'DonutTimer' : 'TimerTrain'),
reps: n => `×${n}`,
totalInf: one => `${one} per round × ∞`,
total: (t, one, n) => `Total ${t} (${one} × ${n} rounds)`,
cycleInf: c => `Round ${c}`,
cycle: (c, r) => `Round ${c} / ${r}`,
etaRun: t => `Ends at ${t}`, etaIdle: t => `Start now and finish at ${t}`, etaRound: t => `This round ends at ${t}`,
sound: 'Sound', vol: 'Volume', snd: { chime: 'Chime', bell: 'Bell', digital: 'Digital', wood: 'Wood', soft: 'Soft', none: 'Off' },
more: 'More settings', auto: 'Go to the next timer automatically', autoNote: 'When off, it stops after each timer', remind: 'Remind me before the end', remindOff: 'Off', remindMin: n => `${n} min before`,
notify: 'Browser notifications', notifyNote: 'Get notified at each switch, even in another tab or app', notifyBlocked: 'Notifications are blocked in your browser settings', pausedNext: n => `Next: ${n}. Press ▶ to start`,
nNext: n => `Next: ${n}`, nDone: 'All done 🎉', nSoon: (n, m) => `${n}: ${m} min left`,
askNotify: 'Get a pop-up notification at each switch, even in another tab or when minimized?', askYes: 'Turn on', askNo: 'Not now',
restored: 'Timer resumed where it left off', caught: n => `${n} switch${n > 1 ? 'es' : ''} happened while you were away`, tapSound: 'Tap the screen to turn the sound back on',
keep: 'Keep running in the background', keepNote: 'Computer browsers may pause silent tabs to save energy. When on, a nearly inaudible sound plays while the timer runs so it keeps going (a speaker icon appears on the tab)',
silent: 'Play sound in silent mode', silentNote: 'iPhone and iPad stay quiet when the silent switch is on. Turn this on to hear the timer anyway (music apps may pause)',
askSilent: 'Your iPhone stays quiet in silent mode. Play the timer sound even in silent mode? (Music apps may pause)',
},
es: {
work: 'Trabajo', brk: 'Descanso', defName: 'Temporizador', namePh: 'Nombre del temporizador',
lastDel: 'No puedes eliminar el último temporizador', copied: 'Enlace copiado',
copyPrompt: 'Copia esta URL', done: '¡Listo! 🎉', doneTitle: '✅ Listo — ' + (window.DT ? 'DonutTimer' : 'TimerTrain'),
reps: n => `×${n}`,
totalInf: one => `${one} por ronda × ∞`,
total: (t, one, n) => `Total ${t} (${one} × ${n} rondas)`,
cycleInf: c => `Ronda ${c}`,
cycle: (c, r) => `Ronda ${c} / ${r}`,
etaRun: t => `Termina: ${t}`, etaIdle: t => `Si empiezas ahora, termina: ${t}`, etaRound: t => `Esta ronda termina: ${t}`,
sound: 'Sonido', vol: 'Volumen', snd: { chime: 'Campanilla', bell: 'Campana', digital: 'Digital', wood: 'Madera', soft: 'Suave', none: 'Sin sonido' },
more: 'Más ajustes', auto: 'Pasar al siguiente temporizador automáticamente', autoNote: 'Si lo desactivas, se detiene al terminar cada temporizador', remind: 'Avisar antes del final', remindOff: 'No', remindMin: n => `${n} min antes`,
notify: 'Notificaciones del navegador', notifyNote: 'Te avisa en cada cambio, aunque estés en otra pestaña o app', notifyBlocked: 'Las notificaciones están bloqueadas en tu navegador', pausedNext: n => `Siguiente: ${n}. Pulsa ▶ para empezar`,
nNext: n => `Siguiente: ${n}`, nDone: '¡Todo listo! 🎉', nSoon: (n, m) => `${n}: quedan ${m} min`,
askNotify: '¿Quieres un aviso emergente en cada cambio, aunque estés en otra pestaña o la ventana esté minimizada?', askYes: 'Activar', askNo: 'Ahora no',
restored: 'El temporizador continúa donde se quedó', caught: n => `Hubo ${n} cambio${n > 1 ? 's' : ''} mientras no mirabas`, tapSound: 'Toca la pantalla para volver a activar el sonido',
keep: 'Seguir en segundo plano', keepNote: 'Los navegadores del ordenador pueden pausar las pestañas sin sonido para ahorrar energía. Al activarlo, suena un sonido casi inaudible mientras el temporizador corre para que no se detenga (aparece un altavoz en la pestaña)',
silent: 'Sonar en modo silencio', silentNote: 'El iPhone y el iPad no suenan en modo silencio. Actívalo para oír el temporizador (la música puede pausarse)',
askSilent: 'Tu iPhone no suena en modo silencio. ¿Quieres que el temporizador suene igualmente? (la música puede pausarse)',
},
}[LANG];
const STORE_KEY = 'timertrain-v1:' + location.pathname;
const BASE_TITLE = document.title;

/* ---------- 状態 ---------- */
let state = {
timers: [
{ id: uid(), name: STR.work, secs: 1500, color: (DT && DT.first) || 'red' },
{ id: uid(), name: STR.brk, secs: 300, color: (DT && DT.brk) || 'blue' },
],
repeat: 4, // Infinityで無限
};
let run = { active: false, paused: false, finished: false, idx: 0, cycle: 1, endAt: 0, remainMs: 0, lastSec: -1 };
let tickId = null;
let startVia = 'play'; // timer_start の via（play / key / quick_○○）
let lateAdvance = false; // 遅れて処理する区切り（音・通知を出さない）
let wakeLock = null;
let audioCtx = null;
let masterGain = null;
let schedOff = 0, schedNodes = [], wakeNode = null, bgSched = false; // 裏のタブ用の予約（下の「バックグラウンド」参照）

function uid() { return Math.random().toString(36).slice(2, 9); }
const RUN_KEY = 'tt-run:' + location.pathname;
function saveRun() {
// 11/24: 端末間の同期（sync.js・プレミアム）に、動き方が変わったことを知らせる（中で少し待ってから読む）
if (window.__ttOnRunSave) { try { window.__ttOnRunSave(); } catch (e) {} }
try {
if (!run.active || run.finished) { if (!window.__ttKeepRun) sessionStorage.removeItem(RUN_KEY); return; } // __ttKeepRun: ほかの端末のタイマーを引き継いで開き直す直前（11/24）
sessionStorage.setItem(RUN_KEY, JSON.stringify({ q: serialize(), paused: run.paused, idx: run.idx, cycle: run.cycle,
endAt: run.endAt, remainMs: run.remainMs, reminded: !!run.reminded, extra: run.extra || 0, at: Date.now() }));
} catch (e) {}
}

/* ---------- 時間表記 ---------- */
function fmt(secs) {
secs = Math.max(0, Math.round(secs));
const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
const p = n => String(n).padStart(2, '0');
return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}
function parseTime(str) {
str = String(str).trim().replace(/[：]/g, ':').replace(/[^\d:]/g, '');
if (!str) return null;
const parts = str.split(':').map(Number);
if (parts.some(isNaN)) return null;
let secs = 0;
if (parts.length === 1) secs = parts[0] * 60; // "25" → 25分
else if (parts.length === 2) secs = parts[0] * 60 + parts[1]; // "25:30"
else secs = parts[0] * 3600 + parts[1] * 60 + parts[2]; // "1:00:00"
return Math.min(Math.max(1, secs), MAX_SECS);
}

/* ---------- URL/保存 ---------- */
function serialize() {
const t = state.timers.map(x => `${x.color}.${x.secs}.${encodeURIComponent(x.name)}`).join(',');
const r = state.repeat === Infinity ? 'inf' : state.repeat;
return `?t=${t}&r=${r}`;
}
function persist() {
try { localStorage.setItem(STORE_KEY, JSON.stringify({ ...state, repeat: state.repeat === Infinity ? 'inf' : state.repeat })); } catch (e) {}
// GA4の拡張計測は history.replaceState を包んで page_view を送るため、
// 設定変更のたびに表示回数が水増しされる。プロトタイプのネイティブ実装を直接呼んで回避。
History.prototype.replaceState.call(history, null, '', serialize());
configChanged();
if (window.__ttOnConfig) { try { window.__ttOnConfig(); } catch (e) {} }
}
function parseConfig(qs) {
try {
// URLSearchParams は %2C を , に戻してしまい名前内カンマと区別できないため、生のまま分割する
let tRaw = null, rRaw = '1';
for (const kv of (qs.startsWith('?') ? qs.slice(1) : qs).split('&')) {
const i = kv.indexOf('=');
if (i < 0) continue;
const k = kv.slice(0, i), v = kv.slice(i + 1);
if (k === 't') tRaw = v;
if (k === 'r') rRaw = v;
}
if (!tRaw) return null;
// YouTube等のリダイレクトを通るとカンマが %2C に変わる。次の「色.秒数.」の直前にある %2C も区切りとして扱う
const COLOR_RE = ALLC.map(c => c.id).join('|');
const SPLIT_RE = new RegExp('%2C(?=(?:' + COLOR_RE + ')\\.\\d+\\.)', 'i');
const timers = tRaw.split(',').flatMap(x => x.split(SPLIT_RE)).map(item => {
const i1 = item.indexOf('.'), i2 = item.indexOf('.', i1 + 1);
if (i1 < 0 || i2 < 0) return null;
const color = item.slice(0, i1);
const secs = Math.min(Math.max(1, parseInt(item.slice(i1 + 1, i2), 10) || 60), MAX_SECS);
const name = decodeURIComponent(item.slice(i2 + 1)).slice(0, 30);
return { id: uid(), name, secs, color: ALLC.some(c => c.id === color) ? color : 'blue' };
}).filter(Boolean);
if (!timers.length) return null;
const repeat = rRaw === 'inf' ? Infinity : Math.min(Math.max(1, parseInt(rRaw, 10) || 1), 99);
return { timers, repeat };
} catch (e) { return null; }
}
function load() {
// タイトル（TimerTrain）を押して来たときは、このページの基本の編成から始める
let fresh = false;
try { fresh = sessionStorage.getItem('tt-fresh') === location.pathname; if (fresh) sessionStorage.removeItem('tt-fresh'); } catch (e) {}
// 優先順: URL > このページの保存状態 > ページプリセット > 既定値
const fromUrl = fresh ? null : parseConfig(location.search);
if (fromUrl) { state = fromUrl; return; }
try {
const raw = fresh ? null : localStorage.getItem(STORE_KEY);
if (raw) {
const s = JSON.parse(raw);
if (Array.isArray(s.timers) && s.timers.length) {
state = { timers: s.timers, repeat: s.repeat === 'inf' ? Infinity : (s.repeat || 1) };
return;
}
}
} catch (e) {}
const p = window.TT_PRESET;
if (p && Array.isArray(p.timers) && p.timers.length) {
state = {
timers: p.timers.map(t => ({
id: uid(),
name: String(t.name || STR.defName).slice(0, 30),
secs: Math.min(Math.max(1, t.secs | 0), MAX_SECS),
color: ALLC.some(c => c.id === t.color) ? t.color : 'blue',
})),
repeat: p.repeat === 'inf' ? Infinity : Math.min(Math.max(1, p.repeat | 0), 99),
};
}
}

/* ---------- iPhone/iPad のマナーモード ----------
 * iOS の WebAudio は消音スイッチに従う（ambient）。メディア再生として扱わせると鳴るが、
 * 他のアプリの音楽は止まる。そのため設定でオンにした人だけ:
 *  1) Audio Session API があれば type='playback'
 *  2) なければ無音の <audio> を流しっぱなしにしてメディア扱いにする（実行中だけ） */
const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const SILENT_SRC = 'data:audio/wav;base64,UklGRvQHAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YdAHAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
let silentEl = null;
function applySilentMode(playing) {
if (!IS_IOS) return;
const want = !!opts.silent;
try { if (navigator.audioSession) navigator.audioSession.type = want && playing ? 'playback' : 'auto'; } catch (e) {}
if (want && playing) {
if (!silentEl) { silentEl = new Audio(SILENT_SRC); silentEl.loop = true; silentEl.setAttribute('playsinline', ''); silentEl.volume = 0.01; }
try { const pr = silentEl.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
} else if (silentEl) { try { silentEl.pause(); } catch (e) {} }
}

/* ---------- 動作の記録（端末の中だけ。#ttdebug を付けて開くと表示） ----------
 * タイマー名などは残さない。区切りの番号・遅れ（ミリ秒）・画面の見え方・音の状態だけ。 */
var DIAG_KEY = 'tt-diag', diagBuf = null, diagT0 = Date.now(), diagC0 = 0;
function diag(ev, x) {
try {
if (!diagBuf) { try { diagBuf = JSON.parse(localStorage.getItem(DIAG_KEY) || '[]'); } catch (e) { diagBuf = []; } if (!Array.isArray(diagBuf)) diagBuf = []; }
var row = [Date.now(), String(ev).slice(0, 24)];
if (x !== undefined) row.push(typeof x === 'number' ? Math.round(x) : String(x).slice(0, 40));
// 音の時計がどれだけ止まっていたか（壁の時計との差）
if (audioCtx) { if (!diagC0) { diagC0 = audioCtx.currentTime; diagT0 = Date.now(); } row.push('ac:' + audioCtx.state + ':' + Math.round((Date.now() - diagT0) - (audioCtx.currentTime - diagC0) * 1000)); }
row.push(document.visibilityState[0] + (document.hasFocus() ? 'f' : ''));
diagBuf.push(row);
if (diagBuf.length > 400) diagBuf = diagBuf.slice(-400);
localStorage.setItem(DIAG_KEY, JSON.stringify(diagBuf));
} catch (e) {}
}
['visibilitychange', 'freeze', 'resume', 'focus', 'blur', 'pageshow', 'pagehide'].forEach(function (n) {
(n === 'focus' || n === 'blur' || n === 'pageshow' || n === 'pagehide' ? window : document).addEventListener(n, function (e) { diag(n === 'visibilitychange' ? 'vis-' + document.visibilityState : n, e && e.persisted ? 'persisted' : undefined); });
});
if (/(^|[#&?])ttdebug\b/.test(location.hash + location.search)) {
window.addEventListener('load', function () {
var raw = []; try { raw = JSON.parse(localStorage.getItem(DIAG_KEY) || '[]'); } catch (e) {}
var lines = raw.map(function (r) { var d = new Date(r[0]); return d.toLocaleString() + '.' + String(r[0] % 1000).padStart(3, '0') + '  ' + r.slice(1).join('  '); });
var box = document.createElement('div'); box.className = 'tt-diag';
var pre = document.createElement('pre'); pre.textContent = navigator.userAgent + '\n' + lines.join('\n');
var cp = document.createElement('button'); cp.type = 'button'; cp.textContent = 'Copy';
cp.addEventListener('click', function () { try { navigator.clipboard.writeText(pre.textContent); cp.textContent = 'Copied'; } catch (e) {} });
var clr = document.createElement('button'); clr.type = 'button'; clr.textContent = 'Clear';
clr.addEventListener('click', function () { try { localStorage.removeItem(DIAG_KEY); } catch (e) {} diagBuf = []; pre.textContent = ''; });
var x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.addEventListener('click', function () { box.remove(); });
box.append(x, cp, clr, pre); document.body.appendChild(box);
});
}

/* ---------- 裏でも止まりにくくする（PC） ----------
 * Chrome は「音を出さずに5分以上隠れている」タブを省エネで止めることがある（予約した音も止まる）。
 * 実行中だけ、聞こえないくらい小さく低い音（ブラウンノイズ、約 -60dBFS）を流して「音を出しているタブ」にする。
 * 完全な無音はブラウザに無音と判定されるので効かない。音量のつまみ・音なしの設定とは別（destination に直接）。 */
const KEEP_OK = !IS_IOS && !/Android/i.test(navigator.userAgent);
let keepNode = null;
function keepAlive(on) {
on = !!(on && KEEP_OK && opts.keep && audioCtx);
if (!on) { if (keepNode) { try { keepNode.stop(0); keepNode.disconnect(); } catch (e) {} keepNode = null; diag('keep-off'); } return; }
if (keepNode) return;
try {
const sr = audioCtx.sampleRate, len = sr * 4, buf = audioCtx.createBuffer(1, len, sr), d = buf.getChannelData(0);
let last = 0, sum = 0;
for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last; }
// つなぎ目で音が跳ねないよう、両端を少しずつ 0 に寄せる
const fade = Math.floor(sr * 0.05);
for (let i = 0; i < fade; i++) { const k = i / fade; d[i] *= k; d[len - 1 - i] *= k; }
for (let i = 0; i < len; i++) sum += d[i] * d[i];
const rms = Math.sqrt(sum / len) || 1, target = 0.001; // 約 -60dBFS
for (let i = 0; i < len; i++) d[i] *= target / rms;
const src = audioCtx.createBufferSource(); src.buffer = buf; src.loop = true;
const lp = audioCtx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
src.connect(lp); lp.connect(audioCtx.destination);
src.start();
keepNode = src;
diag('keep-on');
} catch (e) {}
}

/* ---------- 音（iOS Safari 対応） ---------- */
function unlockAudio() {
if (!audioCtx) {
const AC = window.AudioContext || window.webkitAudioContext;
if (!AC) return;
audioCtx = new AC();
// 他のアプリ（音楽など）に音を取られて止まった後、戻ったら予約をし直す
audioCtx.onstatechange = () => {
diag('ac-state', audioCtx.state);
if (audioCtx.state === 'running') { if (run.active && !run.paused && !run.finished) { scheduleAhead(); keepAlive(true); } }
else if (run.active && !run.paused) { bgSched = false; try { audioCtx.resume(); } catch (e) {} }
};
}
if (audioCtx.state === 'suspended') audioCtx.resume();
// 無音バッファを鳴らしてアンロック
const buf = audioCtx.createBuffer(1, 1, 22050);
const src = audioCtx.createBufferSource();
src.buffer = buf; src.connect(audioCtx.destination); src.start(0);
if (!masterGain) { masterGain = audioCtx.createGain(); masterGain.connect(audioCtx.destination); }
masterGain.gain.value = sound.v / 70;
}
function beep(freq, dur, at, vol, type) {
if (!audioCtx || !masterGain) return;
if (audioCtx.state !== 'running') { try { audioCtx.resume(); } catch (e) {} }
const t = audioCtx.currentTime + (at || 0) + schedOff;
const osc = audioCtx.createOscillator();
if (schedOff > 0) schedNodes.push({ o: osc, t, ev: audioCtx.currentTime + schedOff });
const g = audioCtx.createGain();
osc.type = type || 'sine'; osc.frequency.value = freq;
g.gain.setValueAtTime(0.0001, t);
g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.01);
g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
osc.connect(g); g.connect(masterGain);
osc.start(t); osc.stop(t + dur + 0.05);
}
/* 音の種類（すべて WebAudio で合成。音源ファイルは使わない） */
function bellTone(f, dur, at, vol) { beep(f, dur, at, vol); beep(f * 2.76, dur * 0.5, at, vol * 0.25); beep(f * 5.4, dur * 0.25, at, vol * 0.12); }
const SOUNDS = {
chime: {
seg() { beep(880, 0.15, 0, 0.35); beep(1175, 0.2, 0.18, 0.35); },
fin() { beep(880, 0.15, 0, 0.4); beep(1175, 0.15, 0.2, 0.4); beep(1568, 0.5, 0.4, 0.4); },
tick() { beep(700, 0.06, 0, 0.15); },
},
bell: {
seg() { bellTone(1046, 1.2, 0, 0.3); },
fin() { bellTone(1046, 1.3, 0, 0.3); bellTone(1318, 1.3, 0.35, 0.3); bellTone(1568, 1.8, 0.7, 0.3); },
tick() { beep(1046, 0.05, 0, 0.1); },
},
digital: {
seg() { beep(1200, 0.08, 0, 0.16, 'square'); beep(1200, 0.08, 0.15, 0.16, 'square'); },
fin() { for (let i = 0; i < 3; i++) { beep(1200, 0.08, i * 0.5, 0.16, 'square'); beep(1200, 0.08, i * 0.5 + 0.15, 0.16, 'square'); } },
tick() { beep(1200, 0.04, 0, 0.07, 'square'); },
},
wood: {
seg() { beep(520, 0.08, 0, 0.5, 'triangle'); beep(780, 0.08, 0.13, 0.5, 'triangle'); },
fin() { beep(520, 0.08, 0, 0.5, 'triangle'); beep(650, 0.08, 0.15, 0.5, 'triangle'); beep(780, 0.08, 0.3, 0.5, 'triangle'); beep(1040, 0.16, 0.5, 0.5, 'triangle'); },
tick() { beep(650, 0.04, 0, 0.25, 'triangle'); },
},
soft: {
seg() { beep(523, 0.6, 0, 0.22); beep(659, 0.8, 0.28, 0.22); },
fin() { beep(523, 0.7, 0, 0.22); beep(659, 0.7, 0.3, 0.22); beep(784, 1.4, 0.6, 0.22); },
tick() { beep(523, 0.08, 0, 0.07); },
},
none: { seg() {}, fin() {}, tick() {} },
};
const SOUND_KEY = 'tt-sound';
let sound = { s: 'chime', v: 70 };
try {
const sv = JSON.parse(localStorage.getItem(SOUND_KEY) || 'null');
if (sv && SOUNDS[sv.s]) sound.s = sv.s;
if (sv && Number.isFinite(sv.v)) sound.v = Math.min(100, Math.max(0, Math.round(sv.v)));
} catch (e) {}
function saveSound() {
try { localStorage.setItem(SOUND_KEY, JSON.stringify(sound)); } catch (e) {}
if (masterGain) masterGain.gain.value = sound.v / 70;
}
const soundSegment = () => SOUNDS[sound.s].seg();
const soundFinish = () => SOUNDS[sound.s].fin();
const soundTick = () => SOUNDS[sound.s].tick();

/* その他の設定（自動で次へ・終了前のお知らせ・ブラウザ通知。端末に保存） */
const OPT_KEY = 'tt-opts';
// 11/27: 終わる前のお知らせは初期値を1分前に（r1 がない古い保存の「しない」は、前の初期値なので1分前にする）
let opts = { auto: true, remind: 1, notify: true, silent: false, keep: true, r1: 1 };
try {
const ov = JSON.parse(localStorage.getItem(OPT_KEY) || 'null');
if (ov) {
if (typeof ov.auto === 'boolean') opts.auto = ov.auto;
if ([0, 1, 2, 5].includes(ov.remind) && (ov.r1 || ov.remind !== 0)) opts.remind = ov.remind;
if (typeof ov.notify === 'boolean') opts.notify = ov.notify;
if (typeof ov.silent === 'boolean') opts.silent = ov.silent;
if (typeof ov.keep === 'boolean') opts.keep = ov.keep;
}
} catch (e) {}
function saveOpts() { try { localStorage.setItem(OPT_KEY, JSON.stringify(opts)); } catch (e) {} }
const canNotify = () => 'Notification' in window;
function notify(body, sticky, kind) {
if (!opts.notify || !canNotify() || Notification.permission !== 'granted') return;
// 画面を見ているとき（表示中かつ操作中のウィンドウ）は音と表示だけ。裏の別ウィンドウ・最小化・別タブでは通知
if (document.visibilityState === 'visible' && document.hasFocus()) return;
const title = typeof BRAND === 'string' ? BRAND : 'TimerTrain';
const o = { body: String(body), tag: 'timertrain', renotify: true, icon: DT ? '/donut/icon-192.png' : '/icon-192.png',
requireInteraction: !!sticky, data: { url: location.pathname + location.search, kind: kind || '' } };
// 11/27: 終わる前・終わったときの通知に「+1分」「+5分」（対応しているブラウザだけ表示される）
if ((kind === 'remind' || kind === 'done') && navigator.serviceWorker && navigator.serviceWorker.controller) {
const m = typeof ADJ_L === 'object' ? ADJ_L.m : '分';
o.actions = [{ action: 'ext60', title: '+1' + m }, { action: 'ext300', title: '+5' + m }];
}
try {
if (navigator.serviceWorker && navigator.serviceWorker.controller) {
navigator.serviceWorker.ready.then(r => r.showNotification(title, o)).catch(() => {});
} else { new Notification(title, o); }
} catch (e) {}
}

/* 通知の案内: 許可をまだ聞いていない人に、初めて開始したとき1回だけ */
const ASK_KEY = 'tt-notify-ask';
async function enableNotify() {
let p = Notification.permission;
if (p === 'default') { try { p = await Notification.requestPermission(); } catch (e) { p = 'denied'; } }
const sw = document.getElementById('opt-notify');
if (p !== 'granted') { opts.notify = false; saveOpts(); if (sw) sw.checked = false; if (p === 'denied') toast(STR.notifyBlocked); return false; }
opts.notify = true; saveOpts(); if (sw) sw.checked = true;
if (window.gtag) gtag('event', 'notify_on');
return true;
}
function askSilentOnce() {
const K = 'tt-silent-ask';
try { if (!IS_IOS || opts.silent || localStorage.getItem(K)) return; } catch (e) { return; }
if (document.getElementById('tt-ask')) return;
const box = document.createElement('div'); box.id = 'tt-ask'; box.className = 'tt-ask'; box.setAttribute('role', 'status');
const tx = document.createElement('p'); tx.textContent = STR.askSilent;
const yes = document.createElement('button'); yes.type = 'button'; yes.className = 'tt-ask-yes'; yes.textContent = STR.askYes;
const no = document.createElement('button'); no.type = 'button'; no.className = 'tt-ask-no'; no.textContent = STR.askNo;
const close = v => { try { localStorage.setItem(K, v); } catch (e) {} box.remove(); };
yes.addEventListener('click', () => {
close('yes'); opts.silent = true; saveOpts();
const sw = document.getElementById('opt-silent'); if (sw) sw.checked = true;
applySilentMode(run.active && !run.paused && !run.finished); unlockAudio();
if (window.gtag) gtag('event', 'silent_on');
});
no.addEventListener('click', () => close('no'));
const btns = document.createElement('div'); btns.className = 'tt-ask-btns'; btns.append(yes, no);
box.append(tx, btns);
const ctr = document.querySelector('.run-controls');
if (ctr) ctr.insertAdjacentElement('afterend', box);
}
function askNotifyOnce() {
if (IS_IOS) { askSilentOnce(); if (document.getElementById('tt-ask')) return; }
try {
if (!canNotify() || Notification.permission !== 'default' || localStorage.getItem(ASK_KEY)) return;
} catch (e) { return; }
if (document.getElementById('tt-ask')) return;
// 通知は最初からオン: 初めて再生したとき（ボタンを押した流れのまま）、ブラウザの許可を直接たずねる
if (opts.notify) { try { localStorage.setItem(ASK_KEY, 'auto'); } catch (e) {} enableNotify(); return; }
const box = document.createElement('div'); box.id = 'tt-ask'; box.className = 'tt-ask'; box.setAttribute('role', 'status');
const tx = document.createElement('p'); tx.textContent = STR.askNotify;
const yes = document.createElement('button'); yes.type = 'button'; yes.className = 'tt-ask-yes'; yes.textContent = STR.askYes;
const no = document.createElement('button'); no.type = 'button'; no.className = 'tt-ask-no'; no.textContent = STR.askNo;
const close = v => { try { localStorage.setItem(ASK_KEY, v); } catch (e) {} box.remove(); };
yes.addEventListener('click', async () => { close('yes'); await enableNotify(); });
no.addEventListener('click', () => { close('no'); if (window.gtag) gtag('event', 'notify_ask_no'); });
const btns = document.createElement('div'); btns.className = 'tt-ask-btns'; btns.append(yes, no);
box.append(tx, btns);
const ctr = document.querySelector('.run-controls');
if (ctr) ctr.insertAdjacentElement('afterend', box);
}

/* ---------- Wake Lock ---------- */
async function acquireWakeLock() {
try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
}
function releaseWakeLock() { try { wakeLock && wakeLock.release(); } catch (e) {} wakeLock = null; }
document.addEventListener('visibilitychange', () => {
if (document.visibilityState === 'visible' && run.active && !run.paused) acquireWakeLock();
});

/* ---------- DOM ---------- */
const $ = id => document.getElementById(id);
const listEl = $('timer-list'), setupEl = $('setup'), runEl = $('run');
const runName = $('run-name'), runTime = $('run-time'), runCycle = $('run-cycle');
const stationsEl = $('stations'), pauseBtn = $('pause-btn');
const ringFg = $('ring-fg');
const ICONS = {
play: '<svg width="34" height="34" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
pause: '<svg width="34" height="34" viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
replay: '<svg width="34" height="34" viewBox="0 0 24 24"><path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/></svg>',
};
const RING_C = 2 * Math.PI * 46;
if (ringFg && !DT) ringFg.style.strokeDasharray = RING_C;
function setRing(frac, color) {
if (DT) {
const c = ALLC.find(x => x.v === color);
DT.set(frac, c ? c.id : 'blue');
DT.fit(runTime);
return;
}
// 12時から時計回りに減る（ドーナツと同じ向き）: 残りは「端 → 12時」の部分
ringFg.style.strokeDashoffset = -RING_C * (1 - Math.min(1, Math.max(0, frac)));
if (color) ringFg.style.stroke = color;
}
// 色の丸（DonutTimer ではミニドーナツ）を塗る
function paintDot(dot, id) {
if (DT) {
dot.textContent = '';
dot.appendChild(DT.mini(id));
dot.setAttribute('aria-label', DT.name(id));
} else {
dot.style.background = colorOf(id);
}
}

/* 終了予定時刻 */
const etaEl = document.createElement('p');
etaEl.id = 'run-eta'; etaEl.className = 'run-eta';
stationsEl.insertAdjacentElement('afterend', etaEl);
const LOCALE = LANG === 'ja' ? 'ja-JP' : LANG === 'es' ? 'es-ES' : ((navigator.language || '').startsWith('en') ? navigator.language : 'en-US');
function clockStr(ms) {
const d = new Date(Date.now() + ms), now = new Date();
const opt = { hour: 'numeric', minute: '2-digit' };
if (d.toDateString() !== now.toDateString()) opt.weekday = 'short';
try { return d.toLocaleString(LOCALE, opt); } catch (e) { return d.toLocaleTimeString(); }
}
function updateEta() {
if (run.finished || !state.timers.length) { etaEl.textContent = ''; return; }
const one = state.timers.reduce((a, t) => a + t.secs, 0) * 1000;
const inf = state.repeat === Infinity;
let ms;
if (!run.active) {
ms = inf ? one : one * state.repeat;
etaEl.textContent = inf ? STR.etaRound(clockStr(ms)) : STR.etaIdle(clockStr(ms));
return;
}
const cur = run.paused ? run.remainMs : Math.max(0, run.endAt - Date.now());
ms = cur;
for (let i = run.idx + 1; i < state.timers.length; i++) ms += state.timers[i].secs * 1000;
if (!inf) ms += (state.repeat - run.cycle) * one;
etaEl.textContent = inf ? STR.etaRound(clockStr(ms)) : STR.etaRun(clockStr(ms));
}
setInterval(() => { if (!run.active || run.paused) updateEta(); }, 15000);

function closeColorPop() { document.querySelectorAll('.color-pop').forEach(p => p.remove()); }
function openColorPop(li, t, dot) {
const existed = li.querySelector('.color-pop');
closeColorPop();
if (existed) return; // 同じ丸をもう一度押したら閉じるだけ
const pop = document.createElement('div');
pop.className = 'color-pop';
(DT ? DT.choices.map(id => ({ id })) : PALETTE).forEach(c => {
const b = document.createElement('button');
b.type = 'button';
paintDot(b, c.id);
if (!DT) b.setAttribute('aria-label', c.id);
if (DT ? DT.flavorOf(c.id) === DT.flavorOf(t.color) : c.id === t.color) b.classList.add('sel');
b.addEventListener('click', ev => {
ev.stopPropagation();
t.color = c.id;
paintDot(dot, c.id);
li.style.setProperty('--row-color', rowColor(c.id));
persist();
closeColorPop();
});
pop.appendChild(b);
});
// 12/04: 期間限定ドーナツ（期間中は無料、終わったらプレミアム）
if (DT && DT.limited) {
const lim = DT.limited();
if (lim.length) {
const h = document.createElement('p');
h.className = 'color-pop-h';
h.textContent = LANG === 'en' ? 'Limited edition' : LANG === 'es' ? 'Edición limitada' : '期間限定';
pop.appendChild(h);
lim.forEach(x => {
const b = document.createElement('button');
b.type = 'button';
b.className = 'color-pop-lim';
const im = document.createElement('img');
im.src = '/donut/skin-' + x.file + '-mini.webp'; im.alt = ''; im.className = 'donut-mini'; im.width = 36; im.height = 36;
b.appendChild(im);
const tx = document.createElement('span'); tx.className = 'color-pop-lim-t';
const nm = document.createElement('span'); nm.className = 'color-pop-lim-n'; nm.textContent = x.name; tx.appendChild(nm);
const nt = document.createElement('span'); nt.className = 'color-pop-lim-s';
nt.textContent = x.state === 'free' ? x.note : x.state === 'lock' ? '🔒 ' + (LANG === 'en' ? 'Premium' : LANG === 'es' ? 'Premium' : 'プレミアム') : '';
if (nt.textContent) tx.appendChild(nt);
b.appendChild(tx);
if (x.state !== 'lock' && DT.flavorOf(x.id) === DT.flavorOf(t.color)) b.classList.add('sel');
b.addEventListener('click', ev => {
ev.stopPropagation();
if (x.state === 'lock') {
if (window.gtag) gtag('event', 'limited_donut_lock', { id: x.id });
location.href = (LANG === 'en' ? '/en-pricing' : LANG === 'es' ? '/es-pricing' : '/pricing') + '#buy';
return;
}
if (window.gtag) gtag('event', 'limited_donut_pick', { id: x.id });
t.color = x.id;
paintDot(dot, x.id);
li.style.setProperty('--row-color', rowColor(x.id));
persist();
closeColorPop();
});
pop.appendChild(b);
});
}
}
li.appendChild(pop);
setTimeout(() => document.addEventListener('click', closeColorPop, { once: true }), 0);
}

function renderList() {
listEl.innerHTML = '';
state.timers.forEach((t, i) => {
const li = document.createElement('li');
li.className = 'timer-row';
li.dataset.id = t.id;
li.style.setProperty('--row-color', rowColor(t.color));

const dot = document.createElement('button');
dot.className = 'color-dot';
paintDot(dot, t.color);
if (!DT) dot.setAttribute('aria-label', '色を変更');
dot.addEventListener('click', e => { e.stopPropagation(); openColorPop(li, t, dot); });

const name = document.createElement('input');
name.className = 'name-input';
name.value = t.name;
name.placeholder = STR.namePh;
name.maxLength = 30;
name.autocomplete = 'off';
name.addEventListener('change', () => { t.name = name.value; persist(); });

// ラベルの選択肢（ログイン中。これまでのラベル＋鉛筆で名前変更・休憩・選択肢から消す）
const dd = document.createElement('button');
dd.type = 'button';
dd.className = 'lbl-dd';
dd.setAttribute('aria-label', LBL.open);
dd.setAttribute('aria-expanded', 'false');
dd.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg>';
dd.hidden = !window.__ttLabels;
dd.addEventListener('click', e => { e.stopPropagation(); openLabelPop(li, t, name, dd); });

const time = document.createElement('button');
time.className = 'time-btn';
time.textContent = fmt(t.secs);
time.setAttribute('aria-label', '時間を変更');
time.addEventListener('click', () => editTime(t, time));

const dup = document.createElement('button');
dup.className = 'dup-btn';
dup.textContent = '⧉';
dup.setAttribute('aria-label', '複製');
dup.addEventListener('click', () => {
const i = state.timers.findIndex(x => x.id === t.id);
state.timers.splice(i + 1, 0, { ...t, id: uid() });
persist(); renderList();
});

const del = document.createElement('button');
del.className = 'del-btn';
del.textContent = '✕';
del.setAttribute('aria-label', '削除');
del.addEventListener('click', () => {
if (state.timers.length <= 1) { toast(STR.lastDel); return; }
state.timers = state.timers.filter(x => x.id !== t.id);
persist(); renderList();
});

const handle = document.createElement('span');
handle.className = 'drag-handle';
handle.textContent = '≡';
enableDrag(handle, li);

li.append(dot, name, dd, time, dup, del, handle);
listEl.appendChild(li);
});
updateTotal();
updateHighlight();
}

/* ---------- ラベルの選択肢（▾）と編集（鉛筆） ---------- */
/* ---------- 11/15: ラベルの色（8色・濃いめで白い絵が読める）と、白抜きの絵（Fluent Emoji・MIT） ---------- */
// 11/17: 16色に（前の8色はそのままの番号）。11/18: 明るい8色（16〜23）を追加。明るい色の上の絵・文字は濃い色にする（.lt）
const LCOLORS = ['#2A6FC4', '#C4521C', '#12825C', '#A86F00', '#B8457A', '#6A4BC4', '#1E7A8C', '#7A5A40', '#C62828', '#5E7D14', '#2C3E8C', '#9C2D9C', '#5F6B7A', '#2E7D32', '#4E342E', '#C2405F',
  '#F19DBA', '#8ED1BC', '#F6D365', '#BCA3DE', '#8FC8F0', '#F7B57A', '#B5D88A', '#DCC0A3',
  '#C0C5FE', '#F7BD8F', '#6ECBD6', '#F5D88C', '#B3E2FF', '#EFA59A', '#A4EDD3', '#97BDF4', '#C5D38F', '#C8ACE9', '#93CB9A', '#FECADF', '#D4B67A', '#E4A5C4', '#8FDABD', '#B3E3B1',
  '#D1A1B5', '#DCC997', '#BB898F', '#D4C1EC', '#819ABF', '#A7D7C5', '#A9ADD9', '#7FA383', '#F1BCB4', '#69A4AA', '#A4D2EE', '#CFA88A', '#83BDC3', '#B39672', '#93BDA1', '#99D3D9',
  '#FD8C7E', '#08C8D8', '#FEB579', '#DF77A7', '#64E2BB', '#D6AB19', '#8E93F3', '#FFADB9', '#24ABE8', '#5AB66B', '#D7B6FF', '#C0D270', '#DE8B3F', '#F38FC3', '#CB83D1', '#A0AEFD',
  '#066D76', '#9F632B', '#55589A', '#2A856A', '#234982', '#93463E', '#237CA7', '#782D3D', '#6E7A36', '#583977', '#155927', '#A15779', '#07585E', '#7B5A02', '#723E04', '#0C7156'];
const LC_LIGHT = 16;
// 12/31: パレット4つ×16色（24〜87）。A は無料、B・C・D はプレミアム。前の24色は、もう選んでいる人のためにだけ残す（番号は変えない）
const LPAL = [
  { k: 'A', n: { ja: 'シャーベット', en: 'Sherbet', es: 'Sorbete' }, heat: '122, 131, 222' },
  { k: 'B', n: { ja: 'くすみカフェ', en: 'Dusty café', es: 'Café suave' }, heat: '158, 98, 124' },
  { k: 'C', n: { ja: 'フルーツソーダ', en: 'Fruit soda', es: 'Soda de frutas' }, heat: '243, 104, 88' },
  { k: 'D', n: { ja: 'インク', en: 'Ink', es: 'Tinta' }, heat: '20, 125, 135', dark: true }];
const LP_BASE = 24, LP_N = 16;
function lcPrem() { return window.__ttPremium === true || (window.__ttPremium === undefined && typeof goalPrem === 'function' && goalPrem()); }
// いま使うパレットの番号（お試し中 → 保存したもの → A）。プレミアムでなければ A
function palIdx() {
  const t = window.__ttPalTry; if (t >= 0 && t < LPAL.length) return t;
  const i = LPAL.findIndex(p => p.k === window.__ttLP); return i > 0 && lcPrem() ? i : 0;
}
function colorLight(i) { return i >= LC_LIGHT && i < LP_BASE + 3 * LP_N; } // 明るい色（上の文字・絵は濃い色）
function labelLight(l) { return colorLight(labelColorIdx(l)); }
function labelColorIdx(l) {
  l = String(l == null ? '' : l);
  const m = window.__ttLC || {}, sl = window.__ttLS || {}, own = Object.prototype.hasOwnProperty;
  if (own.call(m, l) && m[l] >= 0 && m[l] < LCOLORS.length) return m[l]; // 自分で選んだ色
  let n = own.call(sl, l) ? sl[l] : -1; // 自動の順番（sync.js が決めて保存。パレットを替えても順番は同じ）
  if (n < 0) { let h = 0; for (const ch of l) h = (h * 31 + ch.codePointAt(0)) >>> 0; n = h; }
  return LP_BASE + palIdx() * LP_N + n % LP_N;
}
window.__ttPal = { list: LPAL.map((p, i) => ({ k: p.k, name: p.n[LANG] || p.n.ja, heat: p.heat, dark: !!p.dark, free: i === 0, colors: () => LCOLORS.slice(LP_BASE + i * LP_N, LP_BASE + (i + 1) * LP_N) })), cur: palIdx, light: colorLight };
function labelColor(l) { return LCOLORS[labelColorIdx(l)]; }
window.__ttLabelColor = labelColor;
window.__ttLabelColorIdx = labelColorIdx;
window.__ttLabelLight = labelLight;
function emojiIcon(slug, cls) {
  const s = document.createElement('span');
  s.className = 'tt-ej' + (cls ? ' ' + cls : ''); s.setAttribute('aria-hidden', 'true');
  if (/^[a-z_]{2,40}$/.test(String(slug || ''))) s.style.setProperty('--ej', 'url(/emoji/' + slug + '.svg)');
  return s;
}
const LCOL_L = LANG === 'en' ? { t: 'Color', c: (i) => 'Color ' + (i + 1) } : LANG === 'es' ? { t: 'Color', c: (i) => 'Color ' + (i + 1) } : { t: '色', c: (i) => '色' + (i + 1) };
const LCP = LANG === 'en' ? { auto: 'Auto', now: 'Current', lock: 'The other 3 palettes are Premium.', see: 'See plans', pal: 'Palette' } : LANG === 'es' ? { auto: 'Automático', now: 'Actual', lock: 'Las otras 3 paletas son de Premium.', see: 'Ver planes', pal: 'Paleta' } : { auto: 'おまかせ', now: 'いまの色', lock: 'ほかの3つのパレットはプレミアムで選べます。', see: 'プランを見る', pal: 'パレット' };
// 色を選ぶところ: パレットごとのタブ＋16色。前の24色は、いま使っているときだけ「いまの色」として出す。autoOk のとき「おまかせ」（自動の色に戻す）も
function colorPicker(sel, onPick, autoOk) {
  const w = document.createElement('div'); w.className = 'tt-cpick'; w.setAttribute('role', 'group'); w.setAttribute('aria-label', LCOL_L.t);
  const sel0 = sel; let tab = sel >= LP_BASE ? Math.floor((sel - LP_BASE) / LP_N) : palIdx();
  function pick(i) { sel = i; onPick(i); draw(); }
  function sw(i, name) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tt-color' + (i === sel ? ' on' : ''); b.style.background = LCOLORS[i];
    b.setAttribute('aria-label', name); b.title = name; b.setAttribute('aria-pressed', i === sel ? 'true' : 'false');
    return b;
  }
  function draw(focusTab) {
    w.textContent = '';
    const tabs = document.createElement('div'); tabs.className = 'tt-cpick-t'; tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', LCP.pal);
    LPAL.forEach((p, i) => {
      const lk = i > 0 && !lcPrem(), b = document.createElement('button'); b.type = 'button'; b.className = 'tt-cpick-b' + (i === tab ? ' on' : '');
      b.setAttribute('aria-pressed', i === tab ? 'true' : 'false'); b.textContent = (lk ? '🔒 ' : '') + (p.n[LANG] || p.n.ja);
      b.addEventListener('click', e => { e.stopPropagation(); tab = i; draw(true); });
      tabs.appendChild(b); if (focusTab && i === tab) setTimeout(() => b.focus(), 0);
    });
    const g = document.createElement('div'); g.className = 'tt-colors'; const locked = tab > 0 && !lcPrem();
    if (sel0 >= 0 && sel0 < LP_BASE) { const b = sw(sel0, LCP.now); b.addEventListener('click', e => { e.stopPropagation(); pick(sel0); }); g.appendChild(b); }
    for (let n = 0; n < LP_N; n++) {
      const i = LP_BASE + tab * LP_N + n, b = sw(i, (LPAL[tab].n[LANG] || LPAL[tab].n.ja) + ' ' + (n + 1));
      if (locked && i !== sel0) { b.disabled = true; b.classList.add('lk'); } else b.addEventListener('click', e => { e.stopPropagation(); pick(i); });
      g.appendChild(b);
    }
    w.append(tabs, g);
    if (locked) {
      const p = document.createElement('p'); p.className = 'tt-cpick-l'; p.append('🔒 ' + LCP.lock + ' ');
      const a = document.createElement('a'); a.href = (LANG === 'en' ? '/en-pricing' : LANG === 'es' ? '/es-pricing' : '/pricing') + '#buy'; a.textContent = LCP.see;
      a.addEventListener('click', () => { if (window.gtag) gtag('event', 'pal_cta', { from: 'picker', pal: LPAL[tab].k }); });
      p.appendChild(a); w.appendChild(p);
    } else if (autoOk) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tt-cpick-a' + (sel < 0 ? ' on' : ''); b.setAttribute('aria-pressed', sel < 0 ? 'true' : 'false'); b.textContent = LCP.auto;
      b.addEventListener('click', e => { e.stopPropagation(); pick(-1); }); w.appendChild(b);
    }
  }
  draw();
  w.select = i => { sel = i; if (i >= LP_BASE) tab = Math.floor((i - LP_BASE) / LP_N); draw(); };
  return w;
}
const LBL = LANG === 'en' ? { open: 'Choose a label', edit: l => 'Edit ' + l, none: 'No labels yet. Labels you use with a timer or button appear here.', name: 'Name', note: 'Renaming also renames this label in your past records.', brk: 'Treat as a break (not counted in totals)', pj: 'Project', save: 'Save', cancel: 'Cancel', hide: 'Archive (records are kept, restore anytime)', hideSure: 'Tap again to archive', arc: n => 'Archived (' + n + ')', arcN: 'Hidden from lists, home buttons and goals. Your records are kept.', back: 'Restore', backL: l => 'Restore ' + l, pjm: 'Rename or archive projects', err: 'Could not save. Please try again.' }
: LANG === 'es' ? { open: 'Elegir etiqueta', edit: l => 'Editar ' + l, none: 'Aún no hay etiquetas. Aquí aparecen las que uses en temporizadores o botones.', name: 'Nombre', note: 'Al cambiar el nombre, también cambia en tus registros anteriores.', brk: 'Tratar como descanso (no suma al total)', pj: 'Proyecto', save: 'Guardar', cancel: 'Cancelar', hide: 'Archivar (los registros se conservan y puedes restaurarla)', hideSure: 'Toca otra vez para archivar', arc: n => 'Archivadas (' + n + ')', arcN: 'No salen en listas, botones ni metas. Tus registros se conservan.', back: 'Restaurar', backL: l => 'Restaurar ' + l, pjm: 'Renombrar o archivar proyectos', err: 'No se pudo guardar. Inténtalo de nuevo.' }
: { open: 'ラベルを選ぶ', edit: l => l + 'を編集', none: 'まだラベルはありません。タイマーやボタンで使った名前がここに並びます。', name: 'なまえ', note: '変えると、これまでの記録もこの名前で集計されます。', brk: '休憩として扱う（合計に入れない）', pj: 'プロジェクト', save: '保存', cancel: 'キャンセル', hide: 'アーカイブする（記録は残り、いつでも戻せます）', hideSure: 'もう一度押すとアーカイブします', arc: n => 'アーカイブ（' + n + '）', arcN: '選択肢・ホームのボタン・目標に出ません。記録はそのまま残っています。', back: '戻す', backL: l => l + 'を戻す', pjm: 'プロジェクトの名前変更・アーカイブ', err: '保存できませんでした。もう一度お試しください。' };
const PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>';
function lblEl(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function lblKey(e) { if (e.key === 'Escape') { const p = document.querySelector('.lbl-pop'); const b = p && p.__dd; closeLabelPop(); if (b) b.focus(); } }
function lblOutside(e) { const p = document.querySelector('.lbl-pop'); if (p && !p.contains(e.target) && e.target !== p.__dd && !(p.__dd && p.__dd.contains(e.target))) closeLabelPop(); }
function closeLabelPop() {
const p = document.querySelector('.lbl-pop');
if (p) { if (p.__dd) p.__dd.setAttribute('aria-expanded', 'false'); p.remove(); }
document.removeEventListener('keydown', lblKey);
document.removeEventListener('click', lblOutside);
}
function openLabelPop(li, t, name, dd) {
const was = document.querySelector('.lbl-pop');
const same = was && was.__dd === dd;
closeLabelPop();
if (same || !window.__ttLabels) return;
const pop = lblEl('li', 'lbl-pop');
pop.__dd = dd;
dd.setAttribute('aria-expanded', 'true');
renderLabelList(pop, t, name);
li.after(pop);
document.addEventListener('keydown', lblKey);
setTimeout(() => document.addEventListener('click', lblOutside), 0);
}
function renderLabelList(pop, t, name) {
const L = window.__ttLabels;
pop.textContent = '';
const labels = L.list();
if (!labels.length) { pop.appendChild(lblEl('p', 'lbl-empty', LBL.none)); archiveBox(pop, t, name); return; }
const ul = lblEl('ul', 'lbl-list');
ul.setAttribute('aria-label', LBL.open);
labels.forEach(l => {
const row = lblEl('li', 'lbl-row' + (l === name.value ? ' on' : ''));
const pick = lblEl('button', 'lbl-pick'); pick.type = 'button';
pick.appendChild(lblEl('span', 'lbl-sw' + (L.isBreak(l) ? ' b' : '')));
pick.appendChild(lblEl('span', 'lbl-name', l));
if (l === name.value) pick.setAttribute('aria-current', 'true');
pick.addEventListener('click', () => { name.value = l; t.name = l; persist(); closeLabelPop(); name.focus(); });
const ed = lblEl('button', 'lbl-edit'); ed.type = 'button';
ed.setAttribute('aria-label', LBL.edit(l));
ed.innerHTML = PENCIL;
ed.addEventListener('click', e => { e.stopPropagation(); renderLabelEdit(pop, t, name, l); });
row.append(pick, ed);
ul.appendChild(row);
});
pop.appendChild(ul);
archiveBox(pop, t, name);
}
// 2027/1/1: アーカイブしたラベル。ここから戻せる
function archiveBox(pop, t, name, open) {
const L = window.__ttLabels, hid = L.hidden ? L.hidden() : [];
if (!hid.length) return;
const d = lblEl('details', 'lbl-arc'); d.open = !!open;
d.appendChild(lblEl('summary', '', LBL.arc(hid.length)));
d.appendChild(lblEl('p', 'lbl-note', LBL.arcN));
const ul = lblEl('ul', 'lbl-list');
hid.forEach(l => {
const row = lblEl('li', 'lbl-row'), b = lblEl('button', 'lbl-btn', LBL.back); b.type = 'button'; b.setAttribute('aria-label', LBL.backL(l));
b.addEventListener('click', async e => {
e.stopPropagation(); b.disabled = true;
if (!(await L.save({ show: l }))) { b.disabled = false; if (typeof toast === 'function') toast(LBL.err); return; }
if (pop.isConnected) { renderLabelList(pop, t, name); const n = pop.querySelector('.lbl-arc'); if (n) n.open = true; }
});
row.append(lblEl('span', 'lbl-name', l), b); ul.appendChild(row);
});
d.appendChild(ul); pop.appendChild(d);
}
function renderLabelEdit(pop, t, name, l) {
const L = window.__ttLabels;
pop.textContent = '';
const f = lblEl('div', 'lbl-form');
const lab = lblEl('label', 'lbl-l', LBL.name); lab.htmlFor = 'lbl-in';
const inp = lblEl('input', 'lbl-in'); inp.type = 'text'; inp.id = 'lbl-in'; inp.maxLength = 30; inp.value = l; inp.autocomplete = 'off';
const note = lblEl('p', 'lbl-note', LBL.note);
const cbl = lblEl('label', 'lbl-chk');
const cb = lblEl('input'); cb.type = 'checkbox'; cb.checked = L.isBreak(l);
cbl.append(cb, lblEl('span', '', LBL.brk));
const picked0 = Object.prototype.hasOwnProperty.call(window.__ttLC || {}, l), col0 = picked0 ? labelColorIdx(l) : -1; let colSel = col0; // -1 = おまかせ
const colW = colorPicker(col0, i => { colSel = i; }, true);
// 11/18: プロジェクトはラベルごと
const pj0 = L.project ? L.project(l) : ''; let pjSel = pj0;
const pjW = L.picker ? L.picker(pj0, id => { pjSel = id || ''; }, 'label') : null;
const msg = lblEl('p', 'lbl-note'); msg.setAttribute('role', 'status');
const acts = lblEl('div', 'lbl-acts');
const ok = lblEl('button', 'lbl-btn pri', LBL.save); ok.type = 'button';
const cancel = lblEl('button', 'lbl-btn', LBL.cancel); cancel.type = 'button';
const hide = lblEl('button', 'lbl-hide', LBL.hide); hide.type = 'button';
cancel.addEventListener('click', e => { e.stopPropagation(); renderLabelList(pop, t, name); });
ok.addEventListener('click', async e => {
e.stopPropagation();
const v = inp.value.trim().slice(0, 30);
if (!v) { inp.focus(); return; }
const patch = { name: l };
if (v !== l) patch.rename = [l, v];
if (cb.checked !== L.isBreak(l)) patch.brk = cb.checked ? 1 : 0;
if (colSel !== col0) patch.color = colSel;
if (pjSel !== pj0) patch.project = pjSel || null;
if (!patch.rename && patch.brk === undefined && patch.color === undefined && !('project' in patch)) { renderLabelList(pop, t, name); return; }
ok.disabled = true;
const r = await L.save(patch);
if (!r) { ok.disabled = false; msg.textContent = LBL.err; return; }
if (patch.rename) {
// いまの編成の中の同じ名前も変える
state.timers.forEach(x => { if (x.name === l) x.name = v; });
persist(); closeLabelPop(); renderList();
} else renderLabelList(pop, t, name);
});
let armed = false;
hide.addEventListener('click', async e => {
e.stopPropagation();
if (!armed) { armed = true; hide.textContent = LBL.hideSure; return; }
hide.disabled = true;
const r = await L.save({ hide: l });
if (!r) { hide.disabled = false; msg.textContent = LBL.err; return; }
renderLabelList(pop, t, name);
});
inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ok.click(); } });
acts.append(ok, cancel);
f.append(lab, inp, note, lblEl('span', 'lbl-l', LCOL_L.t), colW);
if (pjW) { const pl = lblEl('label', 'lbl-pj'); pl.append(lblEl('span', 'lbl-l', LBL.pj), pjW); f.append(pl); if (L.acct) { const m = lblEl('a', 'lbl-pjm', LBL.pjm); m.href = L.acct(); f.append(m); } }
f.append(cbl, acts, hide, msg);
pop.appendChild(f);
setTimeout(() => { inp.focus(); inp.select(); }, 0);
}
window.__ttRerenderList = function () { closeLabelPop(); renderList(); };

function editTime(t, btn) {
const wrap = document.createElement('span');
wrap.className = 'time-edit';
const mk = (val, aria, len) => {
const el = document.createElement('input');
el.className = 'time-field';
el.inputMode = 'numeric';
el.value = val;
el.maxLength = len;
el.setAttribute('aria-label', aria);
el.addEventListener('focus', () => el.select());
el.addEventListener('input', () => { el.value = el.value.replace(/[^0-9]/g, ''); });
return el;
};
const total = Math.max(0, Math.round(t.secs));
const mm = mk(String(Math.floor(total / 60)), LANG === 'en' ? 'minutes' : LANG === 'es' ? 'minutos' : '分', 3);
const colon = document.createElement('span');
colon.className = 'time-colon';
colon.textContent = ':';
const ss = mk(String(total % 60).padStart(2, '0'), LANG === 'en' ? 'seconds' : LANG === 'es' ? 'segundos' : '秒', 2);
wrap.append(mm, colon, ss);
btn.replaceWith(wrap);
mm.focus(); mm.select();
let done = false;
const commit = () => {
if (done) return; done = true;
const m = parseInt(mm.value || '0', 10) || 0;
const s = parseInt(ss.value || '0', 10) || 0;
t.secs = Math.min(Math.max(1, m * 60 + s), MAX_SECS);
persist(); renderList();
};
const cancel = () => { if (done) return; done = true; renderList(); };
wrap.addEventListener('keydown', e => {
if (e.key === 'Enter') { e.preventDefault(); commit(); }
else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
});
wrap.addEventListener('focusout', () => {
setTimeout(() => { if (!done && !wrap.contains(document.activeElement)) commit(); }, 0);
});
}

/* ドラッグ並び替え（ハンドルのみ・ポインタイベント） */
function enableDrag(handle, li) {
handle.addEventListener('pointerdown', e => {
e.preventDefault();
handle.setPointerCapture(e.pointerId);
// ドラッグ中はDOMを動かさず transform だけで表現し、離した時に一度だけ確定する
closeLabelPop();
const rows = [...listEl.children];
const startIndex = rows.indexOf(li);
const stride = li.offsetHeight + 10; // 行の高さ + margin-bottom
const startY = e.clientY;
const others = rows.filter(r => r !== li);
let target = startIndex;
li.classList.add('dragging');
others.forEach(r => { r.style.transition = 'transform .16s ease'; });
const move = ev => {
const delta = ev.clientY - startY;
li.style.transform = `translateY(${delta}px) scale(1.02)`;
target = Math.min(rows.length - 1, Math.max(0, Math.round((startIndex * stride + delta) / stride)));
others.forEach((r, i) => {
const idx = i < startIndex ? i : i + 1; // r の元のインデックス
let shift = 0;
if (startIndex < target && idx > startIndex && idx <= target) shift = -stride;
else if (startIndex > target && idx >= target && idx < startIndex) shift = stride;
r.style.transform = shift ? `translateY(${shift}px)` : '';
});
};
const up = () => {
handle.removeEventListener('pointermove', move);
handle.removeEventListener('pointerup', up);
handle.removeEventListener('pointercancel', up);
li.classList.remove('dragging');
[...listEl.children].forEach(r => { r.style.transform = ''; r.style.transition = ''; });
if (target !== startIndex) {
const item = state.timers.splice(startIndex, 1)[0];
state.timers.splice(target, 0, item);
persist();
renderList();
}
};
handle.addEventListener('pointermove', move);
handle.addEventListener('pointerup', up);
handle.addEventListener('pointercancel', up);
});
}

function updateTotal() {
const one = state.timers.reduce((a, t) => a + t.secs, 0);
const label = state.repeat === Infinity
? STR.totalInf(fmt(one))
: STR.total(fmt(one * state.repeat), fmt(one), state.repeat);
$('total-label').textContent = label;
const repIn = document.getElementById('rep-input');
if (repIn) { if (document.activeElement !== repIn) repIn.value = state.repeat === Infinity ? '∞' : String(state.repeat); }
else $('rep-count').textContent = state.repeat === Infinity ? '∞' : STR.reps(state.repeat);
$('rep-inf').classList.toggle('active', state.repeat === Infinity);
}

/* ---------- 実行 ---------- */
function startRun() {
stopCountForTimer();
applySilentMode(true);
unlockAudio();
if (window.gtag) gtag('event', 'timer_start', { via: startVia });
if (DT) { try { if (sessionStorage.getItem('tt-dt-hint-go')) { sessionStorage.removeItem('tt-dt-hint-go'); if (window.gtag) gtag('event', 'dt_hint_start'); } } catch (e) {} }
startVia = 'play';
if (window.__ttOnStart) { try { window.__ttOnStart(); } catch (e) {} }
if (window.__ttRide) { try { window.__ttRide.start(); } catch (e) {} } // 12/31: みんなの地図
run = { active: true, paused: false, finished: false, idx: 0, cycle: 1,
endAt: Date.now() + state.timers[0].secs * 1000, remainMs: 0, lastSec: -1 };
snapRun();
acquireWakeLock();
pauseBtn.innerHTML = ICONS.pause;
runTime.classList.remove('finished');
renderStations();
updateHighlight();
clearInterval(tickId);
tickId = setInterval(tick, 200);
tick();
scheduleAhead();
keepAlive(true);
diag('start', state.timers.length);
saveRun();
askNotifyOnce();
}
// 停止＝最初に戻る（待機状態: 1つ目のタイマーをリングにプレビュー）
function resetToIdle() {
if (window.__ttOnStop) { try { window.__ttOnStop(); } catch (e) {} }
clearInterval(tickId); tickId = null;
cancelSched();
keepAlive(false);
diag('reset');
run = { active: false, paused: true, finished: false, idx: 0, cycle: 1, endAt: 0, remainMs: 0, lastSec: -1 };
saveRun();
applySilentMode(false);
releaseWakeLock();
document.title = BASE_TITLE;
pauseBtn.innerHTML = ICONS.play;
runTime.classList.remove('finished');
renderStations();
updateHighlight();
updateIdleView();
}
function updateIdleView() {
syncAdj();
const t = state.timers[0];
if (!t) return;
renderStations(); // 11/15: 待機中も並びを見せる（DonutTimer と同じ）
runName.textContent = t.name || STR.defName;
runTime.textContent = fmt(t.secs);
runCycle.textContent = '';
setRing(1, colorOf(t.color));
updateEta();
}
function updateHighlight() {
[...listEl.children].forEach((li, i) => {
li.classList.toggle('current', run.active && !run.finished && i === run.idx);
});
}
/* 動いている途中で編成を変えても、止めずに続ける（2026-11-05）
 * いま動いているタイマーを id で追いかける。時間を変えたら経過分はそのままで残りを合わせる。
 * いまのタイマーを消したら次のタイマーへ。くり返し回数を減らしたら今の周を最後にする */
let runSnap = null; // 前回の編成（id → 秒数、並び順）
function snapRun() { runSnap = { ids: state.timers.map(t => t.id), secs: Object.fromEntries(state.timers.map(t => [t.id, t.secs])) }; }
function reconcileRun() {
const n = state.timers.length;
if (!n) { resetToIdle(); return; }
const snap = runSnap || { ids: [], secs: {} };
const curId = snap.ids[run.idx];
const now = Date.now();
const remainOf = () => run.paused ? run.remainMs : Math.max(0, run.endAt - now);
const setRemain = ms => { if (run.paused) run.remainMs = ms; else run.endAt = now + ms; };
let ni = curId ? state.timers.findIndex(t => t.id === curId) : -1;
if (ni >= 0) {
run.idx = ni;
const oldMs = (snap.secs[curId] || state.timers[ni].secs) * 1000 + (run.extra || 0), newMs = state.timers[ni].secs * 1000;
if (oldMs !== newMs) {
run.extra = 0;
const left = newMs - (oldMs - remainOf());
if (left > 0) setRemain(left);
else setRemain(0); // もう過ぎた → 次の tick で次のタイマーへ（音あり）
run.lastSec = -1;
if (opts.remind && left > opts.remind * 60000) run.reminded = false;
}
} else {
// いまのタイマーが消えた → 同じ位置に来たタイマー（なければ次の周）を最初から
if (window.__ttOnSeg) { try { window.__ttOnSeg(); } catch (e) {} }
let i = Math.min(run.idx, n);
if (i >= n) {
if (state.repeat === Infinity || run.cycle < state.repeat) { run.cycle++; i = 0; }
else { snapRun(); finish(); return; }
}
run.idx = i; run.lastSec = -1; run.reminded = false; run.extra = 0;
setRemain(state.timers[i].secs * 1000);
}
if (state.repeat !== Infinity && run.cycle > state.repeat) run.cycle = state.repeat;
snapRun();
renderStations();
updateHighlight();
updateRunView();
updateEta();
if (!run.paused) scheduleAhead(1.5);
saveRun();
}
function configChanged() {
if (run.active && !run.finished) reconcileRun();
else if (run.active) resetToIdle();
else updateIdleView();
}
function pauseToggle() {
if (!run.active || run.finished) return;
// 一時停止・再開の直前に知らせる（利用記録が、止まっていた時間を数えないように）
if (window.__ttOnPause) { try { window.__ttOnPause(); } catch (e) {} }
if (run.paused) {
stopCountForTimer();
applySilentMode(true);
unlockAudio();
run.endAt = Date.now() + run.remainMs;
run.paused = false;
pauseBtn.innerHTML = ICONS.pause;
acquireWakeLock();
} else {
run.remainMs = Math.max(0, run.endAt - Date.now());
run.paused = true;
pauseBtn.innerHTML = ICONS.play;
releaseWakeLock();
}
updateRunView();
updateEta();
scheduleAhead();
keepAlive(!run.paused);
diag(run.paused ? 'pause' : 'resume');
saveRun();
}
function skip() {
if (!run.active || run.finished) return;
advance(false);
scheduleAhead();
saveRun();
}
function resetRun() { resetToIdle(); }
/* 細かい早送り・巻き戻し（いまの区切りの中だけ）。利用記録は実際に動いた時間で数えるので、ここでは変わらない */
function seekTo(remMs) {
if (!run.active || run.finished) return;
const full = state.timers[run.idx].secs * 1000 + (run.extra || 0);
if (remMs <= 0) { skip(); return; }
remMs = Math.min(full, remMs);
if (run.paused) run.remainMs = remMs; else run.endAt = Date.now() + remMs;
run.lastSec = -1;
if (opts.remind && remMs > opts.remind * 60000) run.reminded = false;
updateRunView();
updateEta();
if (!run.paused) scheduleAhead();
saveRun();
}
function curRemain() { return run.paused ? run.remainMs : Math.max(0, run.endAt - Date.now()); }
/* ---------- 11/15: 残り時間を ±10秒・30秒・1分（動いている間と一時停止中だけ）。足した分は今の区切りだけ長くなる ---------- */
const ADJ_L = LANG === 'en' ? { m: 'm', s: 's', more: (t) => 'Add ' + t, less: (t) => 'Take off ' + t, g: 'Adjust time left' }
  : LANG === 'es' ? { m: ' min', s: ' s', more: (t) => 'Sumar ' + t, less: (t) => 'Quitar ' + t, g: 'Ajustar el tiempo restante' }
  : { m: '分', s: '秒', more: (t) => t + '足す', less: (t) => t + '減らす', g: '残り時間を調整' };
// 11/27: 終わったあと・終わる前のお知らせからの延長
const EXT_L = LANG === 'en' ? { g: 'Extend', lead: 'Need more time?', more: (m) => 'Extend by ' + m + ' min', done: (m) => 'Extended by ' + m + ' min' }
  : LANG === 'es' ? { g: 'Ampliar', lead: '¿Necesitas más tiempo?', more: (m) => 'Ampliar ' + m + ' min', done: (m) => 'Ampliado ' + m + ' min' }
  : { g: '延長', lead: 'もう少し続ける？', more: (m) => m + '分延長', done: (m) => m + '分延長しました' };
let adjRow = null, extRow = null;
function buildAdj() {
  const rc = document.querySelector('.run-controls');
  if (!rc || adjRow) return;
  adjRow = document.createElement('div'); adjRow.className = 'tt-adj'; adjRow.hidden = true;
  adjRow.setAttribute('role', 'group'); adjRow.setAttribute('aria-label', ADJ_L.g);
  [-60, -30, -10, 10, 30, 60].forEach((v, i) => {
    if (i === 3) { const sp = document.createElement('span'); sp.className = 'tt-adj-sep'; sp.setAttribute('aria-hidden', 'true'); adjRow.appendChild(sp); }
    const a = Math.abs(v), t = a >= 60 ? (a / 60) + ADJ_L.m : a + ADJ_L.s;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tt-adj-b' + (v > 0 ? ' plus' : '');
    b.textContent = (v > 0 ? '+' : '−') + t;
    b.setAttribute('aria-label', v > 0 ? ADJ_L.more(t) : ADJ_L.less(t));
    b.addEventListener('click', () => addTime(v));
    adjRow.appendChild(b);
  });
  rc.parentNode.insertBefore(adjRow, rc);
  extRow = document.createElement('div'); extRow.className = 'tt-adj tt-ext'; extRow.hidden = true;
  extRow.setAttribute('role', 'group'); extRow.setAttribute('aria-label', EXT_L.g);
  const lead = document.createElement('span'); lead.className = 'tt-ext-l'; lead.textContent = EXT_L.lead; lead.style.cssText = 'font-size:12.5px;font-weight:700;color:var(--text2);margin-right:2px'; extRow.appendChild(lead);
  [1, 5, 10].forEach(m => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tt-adj-b plus';
    b.textContent = '+' + m + ADJ_L.m; b.setAttribute('aria-label', EXT_L.more(m));
    b.addEventListener('click', () => extendFinished(m * 60, 'finish'));
    extRow.appendChild(b);
  });
  rc.parentNode.insertBefore(extRow, rc);
}
function syncAdj() {
  if (!adjRow) buildAdj();
  if (adjRow) adjRow.hidden = !(run.active && !run.finished);
  if (extRow) extRow.hidden = !(run.active && run.finished);
}
// 終わったあとに延長: 最後のタイマーをもう少し続ける（記録は新しい1回として残す）
function extendFinished(sec, from) {
  if (!run.active || !run.finished || !state.timers[run.idx]) return;
  stopCountForTimer();
  applySilentMode(true);
  unlockAudio();
  if (window.__ttOnStart) { try { window.__ttOnStart(); } catch (e) {} }
  run.finished = false; run.paused = false;
  run.extra = sec * 1000 - state.timers[run.idx].secs * 1000;
  run.endAt = Date.now() + sec * 1000; run.remainMs = 0; run.lastSec = -1;
  run.reminded = !(opts.remind && sec > opts.remind * 60 + 5);
  acquireWakeLock();
  pauseBtn.innerHTML = ICONS.pause;
  runTime.classList.remove('finished');
  hideUndo();
  updateHighlight();
  updateRunView();
  updateEta();
  syncAdj();
  clearInterval(tickId); tickId = setInterval(tick, 200);
  scheduleAhead();
  keepAlive(true);
  saveRun();
  toast(EXT_L.done(sec / 60));
  if (window.gtag) gtag('event', 'time_extend', { sec: sec, from: from });
}
// 動いている途中の延長（終わる前のお知らせ・通知から）
function extendRunning(sec, from) {
  if (!run.active) return;
  if (run.finished) { extendFinished(sec, from); return; }
  addTime(sec);
  toast(EXT_L.done(sec / 60));
  if (window.gtag) gtag('event', 'time_extend', { sec: sec, from: from });
}
// 通知のボタン（+1分・+5分）から: Service Worker 経由で知らせが来る
if (navigator.serviceWorker) {
  navigator.serviceWorker.addEventListener('message', e => {
    const d = e.data;
    if (!d || d.tt !== 'extend' || ![60, 300].includes(d.sec)) return;
    extendRunning(d.sec, d.kind === 'done' ? 'notify_done' : 'notify_remind');
  });
}
function addTime(sec) {
  if (!run.active || run.finished) return;
  const full = state.timers[run.idx].secs * 1000 + (run.extra || 0);
  const rem = curRemain() + sec * 1000;
  if (rem < 1000) { skip(); return; }
  if (rem > full) run.extra = (run.extra || 0) + (rem - full);
  if (run.paused) run.remainMs = rem; else run.endAt = Date.now() + rem;
  run.lastSec = -1;
  if (opts.remind && rem > opts.remind * 60000) run.reminded = false;
  updateRunView();
  updateEta();
  if (!run.paused) scheduleAhead();
  saveRun();
  if (window.gtag) gtag('event', 'time_adjust', { sec: sec });
}
/* ---------- 11/15: いまやっていることは1つ（連続タイマーとカウントのボタンは同時に動かさない） ---------- */
const ONE_L = LANG === 'en' ? { both: 'The timer was also running. ', short: (l) => 'Stopped "' + l + '" (under 15 s, not saved).', stopped: (l, m) => 'Stopped "' + l + '" and saved it (' + m + ' min).', paused: (l) => 'Paused the timer and started "' + l + '".', undo: 'Undo' }
  : LANG === 'es' ? { both: 'El temporizador también estaba en marcha. ', short: (l) => 'Se detuvo «' + l + '» (menos de 15 s, no se guardó).', stopped: (l, m) => 'Se detuvo «' + l + '» y se guardó (' + m + ' min).', paused: (l) => 'Se pausó el temporizador y empezó «' + l + '».', undo: 'Deshacer' }
  : { both: 'タイマーと同時に動いていたので、', short: (l) => '「' + l + '」を止めました（15秒未満なので記録なし）', stopped: (l, m) => '「' + l + '」を止めて記録しました（' + m + '分）', paused: (l) => 'タイマーを一時停止して「' + l + '」を計り始めました', undo: '元に戻す' };
let undoEl = null, undoTimer = 0;
function undoToast(msg, onUndo, acts) {
  if (!undoEl) {
    undoEl = document.createElement('div'); undoEl.className = 'tt-undo'; undoEl.setAttribute('role', 'status'); undoEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(undoEl);
  }
  undoEl.textContent = '';
  const tx = document.createElement('span'); tx.className = 'tt-undo-t'; tx.textContent = msg; undoEl.appendChild(tx);
  if (onUndo) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tt-undo-b'; b.textContent = ONE_L.undo;
    b.addEventListener('click', () => { hideUndo(); try { onUndo(); } catch (e) {} if (window.gtag) gtag('event', 'one_undo', {}); });
    undoEl.appendChild(b);
  }
  (acts || []).forEach(a => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tt-undo-b'; b.textContent = a.t;
    if (a.label) b.setAttribute('aria-label', a.label);
    b.addEventListener('click', () => { hideUndo(); try { a.fn(); } catch (e) {} });
    undoEl.appendChild(b);
  });
  undoEl.classList.add('show');
  clearTimeout(undoTimer); undoTimer = setTimeout(hideUndo, acts && acts.length ? 15000 : onUndo ? 6000 : 3500);
}
function hideUndo() { clearTimeout(undoTimer); if (undoEl) undoEl.classList.remove('show'); }
window.__ttTimerRunning = function () { return !!(run.active && !run.paused && !run.finished); };
/* 11/24: 端末間の同期。ほかの端末に引き継いだとき、記録を確定させずにこの画面のタイマーだけ止める（記録は引き継いだ端末が続ける） */
window.__ttRelease = function () {
if (!run.active) return;
const onStop = window.__ttOnStop, onSave = window.__ttOnRunSave;
window.__ttOnStop = null; window.__ttOnRunSave = null;
try { resetToIdle(); } finally { window.__ttOnStop = onStop; window.__ttOnRunSave = onSave; }
};
// ほかの端末のタイマーをこの端末で続ける前に、こちらで動いているタイマーをふつうに止める（記録は確定）
window.__ttStopRun = function () { if (run.active) resetToIdle(); };
window.__ttRunActive = function () { return !!(run.active && !run.finished); };
window.__ttRunPlaying = function () { return !!(run.active && !run.paused && !run.finished); }; // 11/25: BGM（theme.js）が見る
function stopCountForTimer(why) {
  let r = null;
  try { r = window.__ttCount && window.__ttCount.state().run; } catch (e) {}
  if (!r) return;
  const secs = (Date.now() - r.start) / 1000;
  window.__ttCount.stop();
  undoToast((why === 'both' ? ONE_L.both : '') + (secs < 15 ? ONE_L.short(r.label) : ONE_L.stopped(r.label, Math.max(1, Math.round(secs / 60)))), null);
  if (window.gtag) gtag('event', why === 'both' ? 'one_conflict' : 'one_switch', { to: 'timer' });
}
window.__ttOneStopCount = function (why) { stopCountForTimer(why); };
window.__ttOneBeforeCount = function (label) {
  if (!(run.active && !run.paused && !run.finished)) return null;
  pauseToggle();
  if (window.gtag) gtag('event', 'one_switch', { to: 'count' });
  return function () { if (run.active && run.paused && !run.finished) pauseToggle(); };
};
window.__ttOneUndo = undoToast;
function seek(ms) {
if (!run.active || run.finished) return;
seekTo(curRemain() - ms);
diag('seek', ms);
}
function advance(withSound) {
// 区切りが変わる直前に知らせる（利用記録で区切りごとの時間を数えるため）
if (window.__ttOnSeg) { try { window.__ttOnSeg(); } catch (e) {} }
const now = Date.now();
// 時間切れで進むときは本来の区切り時刻から数える（裏のタブで処理が遅れても後ろにずれない）
const base = withSound && !run.paused && run.endAt > 0 ? Math.min(run.endAt, now) : now;
if (run.idx + 1 < state.timers.length) {
run.idx++;
} else if (state.repeat === Infinity || run.cycle < state.repeat) {
run.cycle++; run.idx = 0;
} else {
finish(); return;
}
if (withSound) {
const nx = state.timers[run.idx];
if (!lateAdvance) {
if (!bgSched) soundSegment();
notify(STR.nNext(nx.name || STR.defName));
}
if (!opts.auto && !run.paused) {
run.paused = true;
pauseBtn.innerHTML = ICONS.play;
releaseWakeLock();
toast(STR.pausedNext(nx.name || STR.defName));
}
}
run.lastSec = -1;
run.reminded = false;
run.extra = 0;
if (run.paused) run.remainMs = state.timers[run.idx].secs * 1000;
else run.endAt = base + state.timers[run.idx].secs * 1000;
renderStations();
updateHighlight();
updateRunView();
// 音の予約を今の時刻に合わせ直す（鳴り始めた音は残す）
if (withSound && !run.paused) scheduleAhead(1.5);
saveRun();
}
function finish() {
diag('finish', Date.now() - run.endAt);
keepAlive(false);
if (!bgSched && !lateAdvance) soundFinish();
run.finished = true;
run.paused = true;
releaseWakeLock();
runTime.classList.add('finished');
runTime.textContent = STR.done;
runName.textContent = '';
runCycle.textContent = '';
pauseBtn.innerHTML = ICONS.replay;
syncAdj();
if (DT) { DT.done(); DT.fit(runTime); } else setRing(1, '#34C759');
document.title = STR.doneTitle;
updateEta();
saveRun();
if (!lateAdvance) notify(STR.nDone, true, 'done');
setTimeout(() => { if (run.finished) applySilentMode(false); }, 4000);
if (window.__ttOnFinish) { try { window.__ttOnFinish(); } catch (e) {} }
if (window.__ttPromoFinish) setTimeout(function () { if (run.finished) { try { window.__ttPromoFinish(); } catch (e) {} } }, 800);
if (window.__ttDtHint) setTimeout(function () { if (run.finished) { try { window.__ttDtHint(); } catch (e) {} } }, 1500);
}
function tick() {
if (!run.active || run.paused || run.finished) return;
const remain = run.endAt - Date.now();
if (remain <= 0) {
let guard = 0, late = 0;
do {
// 区切りの時刻から2秒以上たってから気づいた（スマホで別のアプリを見ていて止められていた等）なら、音と通知は出さない
lateAdvance = Date.now() - run.endAt > 2000;
diag('seg', (run.idx + 1) + '/' + (Date.now() - run.endAt) + (bgSched ? ' sched' : ''));
if (lateAdvance) late++;
advance(true);
} while (run.active && !run.paused && !run.finished && run.endAt - Date.now() <= 0 && ++guard < 500);
lateAdvance = false;
if (late) { diag('caught', late); toast(STR.caught(late)); if (run.active && !run.paused && !run.finished) scheduleAhead(); }
return;
}
const sec = Math.ceil(remain / 1000);
if (sec !== run.lastSec) {
run.lastSec = sec;
if (sec <= 3 && !bgSched) soundTick();
const t = state.timers[run.idx];
if (opts.remind && !run.reminded && t.secs > opts.remind * 60 + 5 && sec <= opts.remind * 60 && sec > 3) {
run.reminded = true;
if (!bgSched) { soundTick(); setTimeout(soundTick, 250); }
notify(STR.nSoon(t.name || STR.defName, opts.remind), false, 'remind');
undoToast(STR.nSoon(t.name || STR.defName, opts.remind), null, [1, 5].map(m => ({ t: '+' + m + ADJ_L.m, label: EXT_L.more(m), fn: () => extendRunning(m * 60, 'remind') })));
}
}
updateRunView();
}
/* ---------- バックグラウンド（別のタブ・アプリを見ている間）----------
 * ブラウザは裏のタブの setInterval を間引く（5分以上で1分に1回程度まで）。
 * WebAudio の時計は間引かれないので、裏に回ったら
 *  1) 先の区切り・終了・カウントダウン・終了前のお知らせの音を、その時刻に鳴るよう予約しておく
 *  2) 次の区切りの時刻に終わる無音の音を鳴らし、その終了の合図で切り替えと通知を行う
 * 画面に戻ったら予約を取り消し、通常の動きに戻す。 */
function atAudio(secFromNow, fn) {
if (secFromNow < 0.05 || secFromNow <= schedKeep) return;
schedOff = secFromNow;
try { fn(); } finally { schedOff = 0; }
}
function cancelSched(keep) {
const now = audioCtx ? audioCtx.currentTime : 0;
const lim = now + (keep || 0.02);
// keep 秒以内に鳴り始める音（鳴っている途中の音を含む）は残す
const left = [];
schedNodes.forEach(n => {
if (n.ev > lim) { try { n.o.stop(0); n.o.disconnect(); } catch (e) {} }
else if (n.t > now - 2) left.push(n);
});
schedNodes = left;
if (wakeNode) { try { wakeNode.onended = null; wakeNode.stop(0); wakeNode.disconnect(); } catch (e) {} wakeNode = null; }
bgSched = false;
}
function remindAt(t, startMs, endMs, reminded) {
if (!opts.remind || reminded || t.secs <= opts.remind * 60 + 5) return null;
const at = endMs - opts.remind * 60000;
return at > startMs && at > 3000 ? at : null;
}
let schedKeep = 0;
function scheduleAhead(keep) {
keep = keep || 0;
cancelSched(keep);
if (!audioCtx || !masterGain || !run.active || run.paused || run.finished) return;
// 音が止まっている（ブラウザの制限・他のアプリに取られた）間は予約できないので、画面側で鳴らす
if (audioCtx.state !== 'running') { try { audioCtx.resume(); } catch (e) {} return; }
bgSched = true;
schedKeep = keep;
const S = SOUNDS[sound.s];
const extras = (t, startMs, endMs, reminded) => {
[3, 2, 1].forEach(k => { const at = endMs - k * 1000; if (at > startMs) atAudio(at / 1000, () => S.tick()); });
const r = remindAt(t, startMs, endMs, reminded);
if (r !== null) { atAudio(r / 1000, () => S.tick()); atAudio(r / 1000 + 0.25, () => S.tick()); }
};
let endMs = Math.max(0, run.endAt - Date.now());
let idx = run.idx, cycle = run.cycle;
extras(state.timers[idx], 0, endMs, run.reminded);
for (let n = 0; n < 60 && endMs < 6 * 3600e3; n++) {
let ni = idx + 1, nc = cycle;
if (ni >= state.timers.length) {
if (state.repeat === Infinity || cycle < state.repeat) { ni = 0; nc = cycle + 1; }
else { atAudio(endMs / 1000, () => S.fin()); break; }
}
atAudio(endMs / 1000, () => S.seg());
if (!opts.auto) break; // 1つごとに止まる設定なら、次の区切りまで
idx = ni; cycle = nc;
const t = state.timers[idx], start = endMs;
endMs += t.secs * 1000;
extras(t, start, endMs, false);
}
schedKeep = 0;
scheduleWake();
}
// 次に処理が必要な時刻（区切り、または終了前のお知らせ）に終わる無音の音で、処理を起こす
function scheduleWake() {
if (wakeNode) { try { wakeNode.onended = null; wakeNode.stop(0); wakeNode.disconnect(); } catch (e) {} wakeNode = null; }
if (!bgSched || !run.active || run.paused || run.finished) return;
const remain = Math.max(0, run.endAt - Date.now());
let next = remain;
const r = remindAt(state.timers[run.idx], 0, remain, run.reminded);
if (r !== null && r < next) next = r;
try {
const o = audioCtx.createOscillator(), g = audioCtx.createGain();
g.gain.value = 0;
o.connect(g); g.connect(audioCtx.destination);
o.onended = () => { if (wakeNode !== o) return; wakeNode = null; diag('wake', Date.now() - run.endAt); tick(); scheduleWake(); };
o.start();
o.stop(audioCtx.currentTime + next / 1000 + 0.03);
wakeNode = o;
} catch (e) {}
}
document.addEventListener('visibilitychange', () => {
if (document.visibilityState === 'visible') {
tick(); // 遅れていた切り替えを追いつかせる（音は予約済みなので重ねない）
if (run.active && !run.finished) { updateRunView(); updateEta(); }
if (run.active && !run.paused && !run.finished && !bgSched) scheduleAhead();
} else {
if (run.active && !run.paused && !run.finished && !bgSched) scheduleAhead();
saveRun();
}
});
// ブラウザがタブを一時停止（freeze）→再開したとき、bfcache から戻ったとき
document.addEventListener('freeze', saveRun);
document.addEventListener('resume', () => { tick(); if (run.active && !run.paused && !run.finished) scheduleAhead(1.5); });
window.addEventListener('pageshow', e => { if (e.persisted) { tick(); if (run.active && !run.paused && !run.finished) scheduleAhead(1.5); } });
window.addEventListener('pagehide', saveRun);
/* なめらかな表示: 画面を見ている間は毎フレーム、リング／ドーナツを残り時間どおりに描く（短いタイマーでもカクカクしない） */
let rafId = 0;
function frame() {
rafId = 0;
if (!run.active || run.paused || run.finished || document.visibilityState !== 'visible') { if (ringFg) ringFg.style.transition = ''; return; }
// 毎フレーム描くので、リングの遅れ（CSS の transition）はなくす
if (ringFg && !DT) ringFg.style.transition = 'stroke .3s ease';
const remain = run.endAt - Date.now();
if (remain <= 0) tick(); // 区切りはすぐに切り替える（200ms 待たない）
if (run.active && !run.paused && !run.finished) {
const t = state.timers[run.idx];
setRing(Math.max(0, run.endAt - Date.now()) / (t.secs * 1000 + (run.extra || 0)), colorOf(t.color));
}
rafId = requestAnimationFrame(frame);
}
function startFrames() { if (!rafId && typeof requestAnimationFrame === 'function') rafId = requestAnimationFrame(frame); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') startFrames(); });
function updateRunView() {
if (run.finished) return;
if (!run.paused) startFrames();
const t = state.timers[run.idx];
const remainMs = run.paused ? run.remainMs : Math.max(0, run.endAt - Date.now());
const sec = Math.ceil(remainMs / 1000);
const disp = fmt(sec);
runTime.textContent = disp;
runName.textContent = t.name || STR.defName;
runCycle.textContent = state.repeat === Infinity
? STR.cycleInf(run.cycle)
: STR.cycle(run.cycle, state.repeat);
setRing(remainMs / (t.secs * 1000 + (run.extra || 0)), colorOf(t.color));
syncAdj();
document.title = `${disp} ${t.name} — ${BRAND}`;
if (sec !== run.etaSec) { run.etaSec = sec; updateEta(); }
}
function renderStations() {
stationsEl.innerHTML = '';
// タイマー数が多いときは省略表示
if (state.timers.length > 12) return;
state.timers.forEach((t, i) => {
if (i > 0) {
const rail = document.createElement('span');
rail.className = 'rail';
stationsEl.appendChild(rail);
}
const s = document.createElement('span');
s.className = 'station lab' + (run.active ? (i < run.idx ? ' done' : i === run.idx ? ' now' : '') : '');
if (DT) s.appendChild(DT.mini(t.color)); else s.style.background = colorOf(t.color);
// 11/15: 丸に長さ（25m・1h30m・40s）。数字は大きめ、h/m/s は小さめ
const lab = document.createElement('span'); lab.className = 'st-lab';
const parts = stationDur(t.secs); if (parts.length > 1) s.classList.add('long');
parts.forEach(([n, u]) => {
const a = document.createElement('span'); a.className = 'st-n'; a.textContent = n;
const b = document.createElement('span'); b.className = 'st-u'; b.textContent = u;
lab.append(a, b);
});
s.appendChild(lab);
stationsEl.appendChild(s);
});
// 11/18: くり返し回数（×2・×∞）を丸の右に
if (state.timers.length && state.repeat !== 1) {
const rp = document.createElement('span'); rp.className = 'st-rep';
rp.textContent = '×' + (state.repeat === Infinity ? '∞' : state.repeat);
if (state.repeat !== Infinity) rp.setAttribute('aria-label', STR.reps(state.repeat));
const pad = rp.cloneNode(true); pad.classList.add('pad'); pad.removeAttribute('aria-label');
stationsEl.insertBefore(pad, stationsEl.firstChild);
stationsEl.appendChild(rp);
}
}
function stationDur(secs) {
secs = Math.max(0, Math.round(secs || 0));
const h = Math.floor(secs / 3600), m = Math.floor(secs % 3600 / 60), s = secs % 60, p = [];
if (h) p.push([h, 'h']);
if (m) p.push([m, 'm']);
if (s && !h) p.push([s, 's']);
if (!p.length) p.push([0, 's']);
return p;
}

/* ---------- その他UI ---------- */
let toastId = null;
function toast(msg) {
const el = $('toast');
el.textContent = msg;
el.classList.add('show');
clearTimeout(toastId);
toastId = setTimeout(() => el.classList.remove('show'), 1800);
}
window.__ttToast = toast;

// 11/27: ことばでタイマーを作る（words.js）から編成を入れ替える。戻すための前の編成を返す。動いている間は入れ替えない
window.__ttApplyConfig = function (cfg) {
if (run.active && !run.finished) return 'running';
if (!cfg || !Array.isArray(cfg.timers) || !cfg.timers.length) return null;
const prev = { timers: state.timers.map(x => ({ name: x.name, secs: x.secs, color: x.color })), repeat: state.repeat };
const timers = cfg.timers.slice(0, 40).map(x => ({ id: uid(), name: String(x.name || STR.defName).slice(0, 30), secs: Math.min(Math.max(1, Math.round(+x.secs) || 60), MAX_SECS), color: ALLC.some(c => c.id === x.color) ? x.color : 'blue' }));
const rep = cfg.repeat === Infinity ? Infinity : Math.min(Math.max(1, parseInt(cfg.repeat, 10) || 1), 99);
if (run.active) resetToIdle();
state = { timers, repeat: rep };
persist(); renderList();
return prev;
};
window.__ttUndoToast = function (msg, fn) { undoToast(msg, fn); };
$('add-btn').addEventListener('click', () => {
const last = state.timers[state.timers.length - 1];
state.timers.push({ id: uid(), name: STR.defName, secs: 300, color: nextColor(last ? last.color : 'gray') });
persist(); renderList();
});
/* くり返し回数の直接入力（1〜99。全角数字も可。空・範囲外は元に戻す） */
(function () {
const box = $('rep-count');
if (!box) return;
const inp = document.createElement('input');
inp.id = 'rep-input'; inp.type = 'text'; inp.inputMode = 'numeric'; inp.autocomplete = 'off';
inp.maxLength = 2; inp.className = 'rep-input';
inp.setAttribute('aria-label', LANG === 'en' ? 'Repeat count' : LANG === 'es' ? 'Número de repeticiones' : 'くり返し回数');
const unit = document.createElement('span'); unit.className = 'rep-unit';
box.textContent = '';
if (LANG === 'ja') { unit.textContent = '回'; box.appendChild(inp); box.appendChild(unit); }
else { unit.textContent = '×'; box.appendChild(unit); box.appendChild(inp); }
function commit() {
const v = inp.value.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).trim();
const n = parseInt(v, 10);
if (/^\d{1,2}$/.test(v) && n >= 1 && n <= 99 && n !== state.repeat) { state.repeat = n; persist(); }
inp.value = state.repeat === Infinity ? '∞' : String(state.repeat);
updateTotal();
}
inp.addEventListener('focus', () => { setTimeout(() => inp.select(), 0); });
inp.addEventListener('change', commit);
inp.addEventListener('blur', commit);
inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); inp.blur(); } e.stopPropagation(); });
updateTotal();
})();
/* 音の設定（種類・音量。端末に保存） */
(function () {
const rr = document.querySelector('.repeat-row');
if (!rr) return;
const row = document.createElement('div'); row.className = 'sound-row';
const lab = document.createElement('label'); lab.className = 'repeat-label'; lab.htmlFor = 'snd-type'; lab.textContent = STR.sound;
const ctrl = document.createElement('div'); ctrl.className = 'sound-ctrl';
const sel = document.createElement('select'); sel.id = 'snd-type';
Object.keys(SOUNDS).forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = STR.snd[k]; sel.appendChild(o); });
sel.value = sound.s;
const vol = document.createElement('input'); vol.type = 'range'; vol.id = 'snd-vol'; vol.min = '0'; vol.max = '100'; vol.step = '5';
vol.value = String(sound.v); vol.setAttribute('aria-label', STR.vol);
const paint = () => { vol.disabled = sound.s === 'none'; vol.style.setProperty('--p', sound.v + '%'); };
const preview = () => { unlockAudio(); soundSegment(); };
sel.addEventListener('change', () => { sound.s = SOUNDS[sel.value] ? sel.value : 'chime'; saveSound(); paint(); preview(); if (run.active) scheduleAhead(); if (window.gtag) gtag('event', 'sound_change', { sound: sound.s }); });
vol.addEventListener('input', () => { sound.v = Math.min(100, Math.max(0, parseInt(vol.value, 10) || 0)); saveSound(); paint(); });
vol.addEventListener('change', preview);
ctrl.append(sel, vol); row.append(lab, ctrl);
rr.insertAdjacentElement('afterend', row);
paint();

const det = document.createElement('details'); det.className = 'more-set';
const sum = document.createElement('summary'); sum.textContent = STR.more; det.appendChild(sum);
const mkRow = (labelText, note, control, id) => {
const r = document.createElement('div'); r.className = 'opt-row';
const tx = document.createElement('div'); tx.className = 'opt-text';
const l = document.createElement('label'); l.htmlFor = id; l.textContent = labelText; tx.appendChild(l);
if (note) { const n = document.createElement('p'); n.className = 'opt-note'; n.textContent = note; tx.appendChild(n); }
r.append(tx, control); det.appendChild(r); return r;
};
const sw = (id, on) => { const c = document.createElement('input'); c.type = 'checkbox'; c.id = id; c.className = 'tt-switch'; c.checked = on; c.setAttribute('role', 'switch'); return c; };
const autoSw = sw('opt-auto', opts.auto);
autoSw.addEventListener('change', () => { opts.auto = autoSw.checked; saveOpts(); if (run.active) scheduleAhead(); });
mkRow(STR.auto, STR.autoNote, autoSw, 'opt-auto');
const rem = document.createElement('select'); rem.id = 'opt-remind'; rem.className = 'tt-select';
[0, 1, 2, 5].forEach(n => { const o = document.createElement('option'); o.value = String(n); o.textContent = n ? STR.remindMin(n) : STR.remindOff; rem.appendChild(o); });
rem.value = String(opts.remind);
rem.addEventListener('change', () => { opts.remind = parseInt(rem.value, 10) || 0; saveOpts(); if (run.active) scheduleAhead(); });
mkRow(STR.remind, '', rem, 'opt-remind');
if (KEEP_OK) {
const kSw = sw('opt-keep', opts.keep);
kSw.addEventListener('change', () => { opts.keep = kSw.checked; saveOpts(); keepAlive(run.active && !run.paused && !run.finished); if (window.gtag) gtag('event', kSw.checked ? 'keep_on' : 'keep_off'); });
mkRow(STR.keep, STR.keepNote, kSw, 'opt-keep');
}
if (IS_IOS) {
const sSw = sw('opt-silent', opts.silent);
sSw.addEventListener('change', () => {
opts.silent = sSw.checked; saveOpts();
try { localStorage.setItem('tt-silent-ask', 'set'); } catch (e) {}
applySilentMode(run.active && !run.paused && !run.finished); unlockAudio();
if (sSw.checked) { soundSegment(); if (window.gtag) gtag('event', 'silent_on'); }
});
mkRow(STR.silent, STR.silentNote, sSw, 'opt-silent');
}
if (canNotify()) {
const nSw = sw('opt-notify', opts.notify && Notification.permission === 'granted');
nSw.addEventListener('change', async () => {
if (!nSw.checked) { opts.notify = false; saveOpts(); return; }
try { localStorage.setItem(ASK_KEY, 'set'); } catch (e) {}
const a = document.getElementById('tt-ask'); if (a) a.remove();
await enableNotify();
});
mkRow(STR.notify, STR.notifyNote, nSw, 'opt-notify');
}
row.insertAdjacentElement('afterend', det);
})();
$('rep-minus').addEventListener('click', () => {
state.repeat = state.repeat === Infinity ? 99 : Math.max(1, state.repeat - 1);
persist(); updateTotal();
});
$('rep-plus').addEventListener('click', () => {
state.repeat = state.repeat === Infinity ? 1 : Math.min(99, state.repeat + 1);
persist(); updateTotal();
});
$('rep-inf').addEventListener('click', () => {
state.repeat = state.repeat === Infinity ? 1 : Infinity;
persist(); updateTotal();
});
$('share-btn').addEventListener('click', async () => {
if (window.gtag) gtag('event', 'share_click');
const url = location.origin + location.pathname + serialize();
try {
await navigator.clipboard.writeText(url);
toast(STR.copied);
} catch (e) {
prompt(STR.copyPrompt, url);
}
});
$('pause-btn').addEventListener('click', () => { if (run.finished) resetAndGo(); else if (run.active) pauseToggle(); else startRun(); });
/* すぐ始める（ページに #tt-quick があるときだけ）: 押すとその編成に切り替えて、そのまま開始 */
(function () {
const box = document.getElementById('tt-quick');
if (!box) return;
// 12/31: 動いている間は、まちがえて押して切り替わらないように薄くして押せなくする（場所は動かさない）
if (box.classList.contains('tt-q6')) {
const lock = () => { const on = !!(run.active && !run.finished); if (box.classList.contains('busy') !== on) { box.classList.toggle('busy', on); box.inert = on; } };
setInterval(lock, 400);
}
box.addEventListener('click', e => {
// ＋自分で作る: 設定（タイマーの並び）を開いて、そこまで動かす
if (e.target.closest && e.target.closest('[data-make]')) {
const st = document.getElementById('setup'), tg = document.getElementById('setup-toggle');
if (tg && tg.getAttribute('aria-expanded') !== 'true') tg.click();
if (st && window.matchMedia('(max-width: 899px)').matches) st.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
if (window.gtag) gtag('event', 'quick_make', {});
return;
}
const a = e.target.closest && e.target.closest('a[data-q]');
if (!a) return;
const href = a.getAttribute('href') || '';
const i = href.indexOf('?');
const c = i < 0 ? null : parseConfig(href.slice(i));
if (!c) return; // 読めないときは普通のリンクとして開く
e.preventDefault();
if (run.active) resetToIdle();
state = c;
persist(); renderList();
startVia = 'quick_' + String(a.dataset.q || '').replace(/[^a-z0-9_]/gi, '').slice(0, 20);
startRun();
});
})();
$('skip-btn').addEventListener('click', skip);
$('reset-btn').addEventListener('click', resetRun);
function resetAndGo() { resetToIdle(); startRun(); }

let seekKeyed = false;
document.addEventListener('keydown', e => {
if (e.target.tagName === 'INPUT') return;
if (e.code === 'Space') {
e.preventDefault();
if (!run.active) { startVia = 'key'; startRun(); }
else if (run.finished) resetAndGo();
else pauseToggle();
}
if (!run.active) return;
if (e.key === 's' || e.key === 'S') skip();
if (e.key === 'r' || e.key === 'R') resetRun();
if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.metaKey && !e.ctrlKey && !e.altKey
&& !/^(SELECT|TEXTAREA)$/.test(e.target.tagName) && !e.target.isContentEditable && !document.documentElement.classList.contains('ttd-open')) {
e.preventDefault();
const step = (e.shiftKey ? 60000 : 10000) * (e.key === 'ArrowRight' ? 1 : -1);
seek(step);
if (window.gtag && !seekKeyed) { seekKeyed = true; gtag('event', 'seek_key'); }
}
if (e.key === 'Escape') resetToIdle();
});

/* ---------- リング／ドーナツの縁をドラッグして残り時間を合わせる ----------
 * リング・ドーナツとも、12時から時計回りに減っていく端 → 残り = 1 − 角度の割合
 * スマホは画面のスクロールと区別するため、縁を約0.35秒押してから動かす */
(function () {
const wrap = document.querySelector('.ring-wrap');
if (!wrap) return;
const SEEK_T = LANG === 'en' ? 'Drag the edge to adjust the time · ← → 10 s (Shift: 1 min)'
: LANG === 'es' ? 'Arrastra el borde para ajustar el tiempo · ← → 10 s (Mayús: 1 min)'
: '縁をドラッグで時間を調整 · ← → で10秒（Shift で1分）';
function live() { return run.active && !run.finished; }
function sync() { wrap.classList.toggle('seekable', live()); if (live()) wrap.title = SEEK_T; else wrap.removeAttribute('title'); }
setInterval(sync, 500);
function geo(x, y) {
const r = wrap.getBoundingClientRect();
const cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
let a = Math.atan2(dx, -dy) / (2 * Math.PI); if (a < 0) a += 1; // 12時=0、時計回り
return { a: a, band: d > R * 0.66 && d < R * 1.12 };
}
let drag = null;
function begin(x, y) {
const g = geo(x, y);
if (!live() || !g.band) return false;
const t = state.timers[run.idx];
// いまの端の位置から始める（つかんだ場所に飛ばない）
const frac = curRemain() / (t.secs * 1000);
drag = { last: 1 - frac, moved: false };
wrap.classList.add('seeking');
return true;
}
function move(x, y) {
if (!drag || !live()) return;
let a = geo(x, y).a;
// 12時をまたいだら端で止める（一周回って反対側に飛ばない）
if (a - drag.last > 0.5) a = 0; else if (drag.last - a > 0.5) a = 1;
if (Math.abs(a - drag.last) < 0.0005) return;
drag.last = a; drag.moved = true;
const full = state.timers[run.idx].secs * 1000;
const frac = 1 - a;
// 1秒単位に丸める（最後は少しでも残す。0 にすると次へ進む）
let rem = Math.round(frac * full / 1000) * 1000;
if (frac >= 0.999) rem = full;
seekTo(Math.max(1000, rem));
}
function end() {
if (!drag) return;
if (drag.moved && window.gtag) gtag('event', 'seek_drag');
drag = null; wrap.classList.remove('seeking');
}
// マウス・ペン
wrap.addEventListener('pointerdown', e => {
if (e.pointerType === 'touch' || e.button !== 0) return;
if (!begin(e.clientX, e.clientY)) return;
e.preventDefault();
try { wrap.setPointerCapture(e.pointerId); } catch (err) {}
});
wrap.addEventListener('pointermove', e => { if (e.pointerType !== 'touch' && drag) move(e.clientX, e.clientY); });
wrap.addEventListener('pointerup', e => { if (e.pointerType !== 'touch') end(); });
wrap.addEventListener('pointercancel', e => { if (e.pointerType !== 'touch') end(); });
// タッチ: 長押しで開始し、そのあとはスクロールを止める
let hold = null, sx = 0, sy = 0;
wrap.addEventListener('touchstart', e => {
if (e.touches.length !== 1 || !live()) return;
const t0 = e.touches[0]; sx = t0.clientX; sy = t0.clientY;
if (!geo(sx, sy).band) return;
clearTimeout(hold);
hold = setTimeout(() => { hold = null; if (begin(sx, sy)) { try { navigator.vibrate && navigator.vibrate(10); } catch (err) {} } }, 350);
}, { passive: true });
wrap.addEventListener('touchmove', e => {
const t0 = e.touches[0];
if (drag) { e.preventDefault(); move(t0.clientX, t0.clientY); return; }
if (hold && Math.hypot(t0.clientX - sx, t0.clientY - sy) > 10) { clearTimeout(hold); hold = null; }
}, { passive: false });
wrap.addEventListener('touchend', () => { clearTimeout(hold); hold = null; end(); });
wrap.addEventListener('touchcancel', () => { clearTimeout(hold); hold = null; end(); });
wrap.addEventListener('contextmenu', e => { if (drag || hold) e.preventDefault(); });
})();

/* ---------- 起動 ---------- */
load();
renderList();
pauseBtn.innerHTML = ICONS.play;
persist(); // configChanged() 経由で待機ビュー（リングプレビュー）も描画される
restoreRun();
function restoreRun() {
let s = null;
try { s = JSON.parse(sessionStorage.getItem(RUN_KEY) || 'null'); } catch (e) {}
if (!s || s.q !== serialize()) return;
const n = state.timers.length;
if (!(s.idx >= 0 && s.idx < n) || !(s.cycle >= 1) || Date.now() - s.at > 12 * 3600e3) { try { sessionStorage.removeItem(RUN_KEY); } catch (e) {} return; }
run = { active: true, paused: !!s.paused, finished: false, idx: s.idx, cycle: s.cycle,
endAt: s.paused ? 0 : s.endAt, remainMs: s.paused ? Math.max(0, s.remainMs) : 0, lastSec: -1, reminded: !!s.reminded,
extra: (typeof s.extra === 'number' && s.extra > 0 && s.extra < 864e5) ? s.extra : 0 };
snapRun();
pauseBtn.innerHTML = run.paused ? ICONS.play : ICONS.pause;
renderStations(); updateHighlight();
// 閉じていた間に過ぎた区切りは音を鳴らさずに進める
let guard = 0;
lateAdvance = true;
while (!run.paused && !run.finished && run.endAt - Date.now() <= 0 && ++guard < 2000) advance(true);
lateAdvance = false;
if (run.finished) return;
updateRunView(); updateEta();
clearInterval(tickId); tickId = setInterval(tick, 200);
if (!run.paused) acquireWakeLock();
window.__ttRestored = true; // 利用記録（sync.js）が読み込まれたら記録を始め直す
toast(STR.restored);
// 音はブラウザの決まりで、画面を一度さわるまで鳴らせないことがある
unlockAudio();
const wake = () => { if (run.active && !run.paused && !run.finished) applySilentMode(true); unlockAudio(); if (run.active && !run.paused && !run.finished) scheduleAhead(); };
document.addEventListener('pointerdown', wake, { once: true });
document.addEventListener('keydown', wake, { once: true });
if (audioCtx && audioCtx.state !== 'running') setTimeout(() => { if (audioCtx && audioCtx.state !== 'running') toast(STR.tapSound); }, 2000);
else scheduleAhead();
}

/* ---------- 集中モード（PCのみ表示。リングと時間だけの全画面） ---------- */
(function () {
var runSec = document.getElementById('run');
if (!runSec) return;
var lang = document.documentElement.lang;
var L = lang === 'en' ? { on: 'Focus mode', off: 'Exit' }
: lang === 'es' ? { on: 'Modo concentración', off: 'Salir' }
: { on: '集中モード', off: '解除' };
var IC_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>';
var IC_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/></svg>';

var btn = document.createElement('button');
btn.id = 'focus-btn';
btn.type = 'button';
var ctrls = runSec.querySelector('.run-controls');
(ctrls || runSec).appendChild(btn);

var hint = document.createElement('p');
hint.className = 'kbd-hint';
hint.innerHTML = lang === 'en'
? '<kbd>Space</kbd> start / pause · <kbd>S</kbd> skip · <kbd>←</kbd><kbd>→</kbd> 10 s (Shift: 1 min) · <kbd>R</kbd> reset · <kbd>F</kbd> focus mode'
: lang === 'es'
? '<kbd>Espacio</kbd> iniciar / pausar · <kbd>S</kbd> saltar · <kbd>←</kbd><kbd>→</kbd> 10 s (Mayús: 1 min) · <kbd>R</kbd> reiniciar · <kbd>F</kbd> concentración'
: '<kbd>Space</kbd> 開始・一時停止 · <kbd>S</kbd> スキップ · <kbd>←</kbd><kbd>→</kbd> 10秒（Shiftで1分） · <kbd>R</kbd> リセット · <kbd>F</kbd> 集中モード';
runSec.appendChild(hint);

function isOn() { return document.body.classList.contains('focus-mode'); }
function paint() {
var on = isOn();
btn.innerHTML = (on ? IC_OFF : IC_ON) + '<span>' + (on ? L.off : L.on) + '</span>';
btn.setAttribute('aria-pressed', on ? 'true' : 'false');
btn.setAttribute('aria-label', on ? L.off : L.on);
btn.title = on ? L.off : L.on;
}
function setFocus(on) {
document.body.classList.toggle('focus-mode', on);
paint();
try {
if (on) {
if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
} else if (document.fullscreenElement && document.exitFullscreen) {
document.exitFullscreen().catch(function () {});
}
} catch (e) {}
}
paint();
btn.addEventListener('click', function () { setFocus(!isOn()); });
document.addEventListener('fullscreenchange', function () {
if (!document.fullscreenElement && isOn()) setFocus(false);
});
/* Esc は既存のリセット動作より先に受け取り、集中モード中は解除だけ行う */
document.addEventListener('keydown', function (e) {
if (e.key === 'Escape' && isOn()) {
e.stopImmediatePropagation();
e.preventDefault();
setFocus(false);
return;
}
if ((e.key === 'f' || e.key === 'F') && e.target.tagName !== 'INPUT'
&& !e.metaKey && !e.ctrlKey && !e.altKey) {
e.preventDefault();
setFocus(!isOn());
}
}, true);
})();

/* ---------- テーマ切替（ライト/ダーク手動トグル。未設定時はOS準拠） ---------- */
(function () {
var KEY = 'tt-theme';
var root = document.documentElement;
var saved = null;
try { saved = localStorage.getItem(KEY); } catch (e) {}
if (saved === 'dark' || saved === 'light') root.setAttribute('data-theme', saved);

function osDark() { return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); }
function effective() {
var dt = root.getAttribute('data-theme');
return dt ? dt : (osDark() ? 'dark' : 'light');
}

var lang = root.lang;
var L = lang === 'en' ? { dark: 'Dark', light: 'Light' }
: lang === 'es' ? { dark: 'Oscuro', light: 'Claro' }
: { dark: 'ダーク', light: 'ライト' };
var SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7a5 5 0 100 10 5 5 0 000-10zm0-6a1 1 0 011 1v1a1 1 0 11-2 0V2a1 1 0 011-1zm0 18a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM3.5 4.9a1 1 0 011.4 0l.7.7A1 1 0 114.2 7l-.7-.7a1 1 0 010-1.4zm14.2 14.2a1 1 0 011.4 0l.7.7a1 1 0 11-1.4 1.4l-.7-.7a1 1 0 010-1.4zM1 12a1 1 0 011-1h1a1 1 0 110 2H2a1 1 0 01-1-1zm19 0a1 1 0 011-1h1a1 1 0 110 2h-1a1 1 0 01-1-1zM4.9 20.5a1 1 0 010-1.4l.7-.7A1 1 0 117 19.8l-.7.7a1 1 0 01-1.4 0zM18.3 6.4a1 1 0 010-1.4l.7-.7a1 1 0 111.4 1.4l-.7.7a1 1 0 01-1.4 0z"/></svg>';
var MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/></svg>';

var btn = document.createElement('button');
btn.id = 'theme-btn';
btn.type = 'button';
(document.querySelector('.header') || document.body).appendChild(btn);

function paint() {
var eff = effective();
btn.innerHTML = (eff === 'dark' ? MOON : SUN) + '<span>' + (eff === 'dark' ? L.dark : L.light) + '</span>';
btn.setAttribute('aria-label', eff === 'dark' ? L.dark : L.light);
btn.setAttribute('aria-pressed', eff === 'dark' ? 'true' : 'false');
}
paint();
btn.addEventListener('click', function () {
var next = effective() === 'dark' ? 'light' : 'dark';
root.setAttribute('data-theme', next);
try { localStorage.setItem(KEY, next); localStorage.setItem('tt-theme-at', String(Date.now())); } catch (e) {}
paint();
if (window.__ttOnTheme) { try { window.__ttOnTheme(next); } catch (e) {} }
});
// 同期（ログイン中のみ sync.js が使う）: 他の端末で選んだテーマを反映
window.__ttApplyTheme = function (t, at) {
if (t !== 'dark' && t !== 'light') return;
root.setAttribute('data-theme', t);
try { localStorage.setItem(KEY, t); localStorage.setItem('tt-theme-at', String(at || Date.now())); } catch (e) {}
paint();
};
})();

/* ---------- アカウント入口（ログイン/マイページ）。ここでは認証ライブラリを読み込まない ---------- */
(function () {
var lang = document.documentElement.lang;
var signed = false;
try { signed = !!localStorage.getItem('sb-arsfocfjfwtlykfdkiea-auth-token'); } catch (e) {}
var L = lang === 'en' ? { in: 'Sign in', me: 'Account' }
: lang === 'es' ? { in: 'Iniciar sesión', me: 'Cuenta' }
: { in: 'ログイン', me: 'マイページ' };
var a = document.createElement('a');
a.id = 'acct-link';
a.href = '/account?l=' + (['en', 'es'].indexOf(lang) >= 0 ? lang : 'ja') + (window.DT ? '&from=donut' : '');
var ic = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
ic.setAttribute('viewBox', '0 0 24 24'); ic.setAttribute('aria-hidden', 'true');
var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
path.setAttribute('d', 'M12 12a5 5 0 100-10 5 5 0 000 10zm0 2c-4.4 0-8 2.2-8 5v1a2 2 0 002 2h12a2 2 0 002-2v-1c0-2.8-3.6-5-8-5z');
ic.appendChild(path);
var sp = document.createElement('span'); sp.textContent = signed ? L.me : L.in;
a.appendChild(ic); a.appendChild(sp);
a.setAttribute('aria-label', signed ? L.me : L.in);
// 左上: マイページ（ログイン）＋データ
var tl = document.createElement('div'); tl.id = 'tt-topleft';
(document.querySelector('.header') || document.body).appendChild(tl);
tl.appendChild(a);
if (document.getElementById('setup')) {
var LD = lang === 'en' ? 'Data' : lang === 'es' ? 'Datos' : 'データ';
var db = document.createElement('button'); db.type = 'button'; db.id = 'data-btn'; db.setAttribute('aria-label', LD);
var ic2 = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
ic2.setAttribute('viewBox', '0 0 24 24'); ic2.setAttribute('aria-hidden', 'true');
[[4, 13, 4, 7], [10, 8, 4, 12], [16, 4, 4, 16]].forEach(function (r) {
var b = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
b.setAttribute('x', r[0]); b.setAttribute('y', r[1]); b.setAttribute('width', r[2]); b.setAttribute('height', r[3]); b.setAttribute('rx', '1.5'); ic2.appendChild(b);
});
var sp2 = document.createElement('span'); sp2.textContent = LD;
db.appendChild(ic2); db.appendChild(sp2);
db.addEventListener('click', function () { openData('button'); });
tl.appendChild(db);
// 11/17: カレンダーへすぐ行くボタン（データの横）
var LC = lang === 'en' ? 'Calendar' : lang === 'es' ? 'Calendario' : 'カレンダー';
var cb = document.createElement('button'); cb.type = 'button'; cb.id = 'cal-btn'; cb.setAttribute('aria-label', LC); cb.title = LC;
cb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2v2H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7zm-2 7h14v10H5V9zm2 2v2h2v-2H7zm4 0v2h2v-2h-2zm4 0v2h2v-2h-2zm-8 4v2h2v-2H7zm4 0v2h2v-2h-2z"/></svg>';
cb.addEventListener('click', function () { openData('cal'); });
tl.appendChild(cb);
}
/* データの窓は押したときだけ読み込む（data.js） */
var dataLoading = null;
function openData(src) {
if (window.__ttData) { window.__ttData.open(src); return; }
if (dataLoading) return;
dataLoading = document.createElement('script'); dataLoading.src = '/data.js?v=25';
dataLoading.onload = function () { if (window.__ttData) window.__ttData.open(src); };
dataLoading.onerror = function () { dataLoading = null; };
document.body.appendChild(dataLoading);
}
window.__ttOpenData = openData;
/* 11/23: 1年のふりかえりカード（wrap.js は押したときだけ読み込む）
 * 入口は共有リンクの下。12/1〜1/31 に出す（#wrap で来たときはいつでも開いて、このブラウザでは出し続ける） */
var wrapLoading = null;
function openWrap(from) {
if (window.__ttWrap) { window.__ttWrap.open(from); return; }
if (wrapLoading) return;
wrapLoading = document.createElement('script'); wrapLoading.src = '/wrap.js?v=1';
wrapLoading.onload = function () { if (window.__ttWrap) window.__ttWrap.open(from); };
wrapLoading.onerror = function () { wrapLoading = null; };
document.body.appendChild(wrapLoading);
}
window.__ttOpenWrap = openWrap;
(function () {
var d = new Date(), viaHash = (window.__ttHash0 || location.hash) === '#wrap', keep = false;
try { if (viaHash) localStorage.setItem('tt-wrap', '1'); keep = localStorage.getItem('tt-wrap') === '1'; } catch (e) {}
var season = d.getMonth() === 11 || d.getMonth() === 0;
var sb = document.getElementById('share-btn');
if ((season || keep) && sb && !document.getElementById('tt-wrap-btn')) {
if (!document.getElementById('ttw-css')) { var lk = document.createElement('link'); lk.id = 'ttw-css'; lk.rel = 'stylesheet'; lk.href = '/wrap.css?v=1'; document.head.appendChild(lk); }
var y = d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear();
var wb = document.createElement('button'); wb.type = 'button'; wb.id = 'tt-wrap-btn'; wb.className = 'tt-wrap-btn' + (window.DT ? ' dt' : '');
wb.textContent = lang === 'en' ? '🎁 Make your ' + y + ' year card' : lang === 'es' ? '🎁 Crea tu tarjeta del año ' + y : '🎁 ' + y + '年のふりかえりカードを作る';
wb.addEventListener('click', function () { openWrap('home'); });
sb.insertAdjacentElement('afterend', wb); if (sb.parentNode) sb.parentNode.style.flexWrap = 'wrap';
}
if (viaHash) setTimeout(function () { openWrap('hash'); }, 300);
})();
/* 11/27: ことばでタイマーを作る（words.js）。入口は「＋ タイマーを追加」の下 */
if (document.getElementById('add-btn') && !document.getElementById('tt-words-js')) {
var wdc = document.createElement('link'); wdc.rel = 'stylesheet'; wdc.href = '/words.css?v=2'; document.head.appendChild(wdc);
var wds = document.createElement('script'); wds.id = 'tt-words-js'; wds.src = '/words.js?v=2'; document.body.appendChild(wds);
}
/* 11/25: 背景とBGM（theme.js）。タイマーのページだけ。入口は共有リンクの下 */
if (document.getElementById('share-btn') && !document.getElementById('tt-look-js')) {
var lkc = document.createElement('link'); lkc.rel = 'stylesheet'; lkc.href = '/theme.css?v=3'; document.head.appendChild(lkc);
var lks = document.createElement('script'); lks.id = 'tt-look-js'; lks.src = '/theme.js?v=3'; document.body.appendChild(lks);
}
/* 12/31: みんなの地図（ride.js）。ページの表示が終わってから読み込む。子どものページでは読み込まない */
if (document.getElementById('run') && !/^\/donut\/kids(\.html)?\/?$/.test(location.pathname)) {
var rideGo = function () { setTimeout(function () { if (document.getElementById('tt-ride-js')) return; var rj = document.createElement('script'); rj.id = 'tt-ride-js'; rj.src = '/ride.js?v=2'; document.body.appendChild(rj); }, 1500); };
if (document.readyState === 'complete') rideGo(); else window.addEventListener('load', rideGo);
}
// マイページの「データを見る」から来たとき
try { if (sessionStorage.getItem('tt-open-data') && document.getElementById('setup')) { sessionStorage.removeItem('tt-open-data'); setTimeout(function () { openData('account'); }, 200); } } catch (e) {}
// ログイン中は、説明文の「無料ログインでできること」を出さない
if (signed) { var perks = document.getElementById('tt-perks'); if (perks) perks.hidden = true; }
// ログイン中だけ、同期用のライブラリとマイタイマーを読み込む（未ログインの人には何も増えない）
if (signed && document.getElementById('setup')) {
var s1 = document.createElement('script'); s1.src = '/vendor/supabase-2.116.0.js';
s1.onload = function () { var s2 = document.createElement('script'); s2.src = '/sync.js?v=35'; s2.onload = function () { var s3 = document.createElement('script'); s3.src = '/mailask.js?v=1'; document.body.appendChild(s3); }; document.body.appendChild(s2); }; // mailask.js: お知らせメールの確認（11/25）
document.body.appendChild(s1);
}
/* ログイン中のホーム（11/13 v2）: 説明文と用途別リンクの代わりに「マイタイマー＋すぐ始める」を1行で。
 * マイタイマーのチップは sync.js が .mr-my に入れる。鉛筆でマイタイマーの編集欄を開く。 */
var hdr = document.querySelector('.header');
if (signed && hdr && document.getElementById('setup')) {
document.documentElement.classList.add('tt-in');
var LR = lang === 'en' ? { edit: 'Edit my timers', grp: 'My timers and quick start' }
: lang === 'es' ? { edit: 'Editar mis temporizadores', grp: 'Mis temporizadores e inicio rápido' }
: { edit: 'マイタイマーを編集', grp: 'マイタイマーとすぐ始める' };
var row = document.createElement('div'); row.id = 'tt-myrow'; row.className = 'tt-myrow';
row.setAttribute('role', 'group'); row.setAttribute('aria-label', LR.grp);
var sc = document.createElement('div'); sc.className = 'mr-scroll';
['mr-my', 'mr-rec', 'mr-quick'].forEach(function (c) { var d = document.createElement('div'); d.className = c; sc.appendChild(d); });
var ed = document.createElement('button'); ed.type = 'button'; ed.className = 'mr-edit';
ed.setAttribute('aria-label', LR.edit); ed.title = LR.edit;
ed.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>';
ed.addEventListener('click', function () { if (window.__ttMyEdit) window.__ttMyEdit(); });
// 11/15: 鉛筆はマイタイマーのすぐ右。行は横にスライド（PC は ‹ › とホイール・ドラッグでも）
sc.insertBefore(ed, sc.querySelector('.mr-rec'));
var LA = lang === 'en' ? ['Scroll left', 'Scroll right'] : lang === 'es' ? ['Desplazar a la izquierda', 'Desplazar a la derecha'] : ['左へ', '右へ'];
function arrow(dir) {
var b = document.createElement('button'); b.type = 'button'; b.className = 'mr-arrow ' + (dir < 0 ? 'l' : 'r'); b.hidden = true;
b.setAttribute('aria-label', LA[dir < 0 ? 0 : 1]); b.textContent = dir < 0 ? '‹' : '›';
b.addEventListener('click', function () { sc.scrollBy({ left: dir * Math.max(120, sc.clientWidth * 0.7), behavior: 'smooth' }); });
return b;
}
var al = arrow(-1), ar = arrow(1);
row.appendChild(al); row.appendChild(sc); row.appendChild(ar);
function syncArrows() {
var over = sc.scrollWidth > sc.clientWidth + 2;
al.hidden = !over || sc.scrollLeft <= 2;
ar.hidden = !over || sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 2;
row.classList.toggle('mr-over', over);
row.classList.toggle('mr-atend', over && ar.hidden);
}
sc.addEventListener('scroll', syncArrows, { passive: true });
window.addEventListener('resize', syncArrows);
try { new MutationObserver(function () { setTimeout(syncArrows, 0); }).observe(sc, { childList: true, subtree: true }); } catch (e) {}
setTimeout(syncArrows, 0);
// マウスのホイール（縦）で横に動かす
sc.addEventListener('wheel', function (e) {
if (sc.scrollWidth <= sc.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
var before = sc.scrollLeft; sc.scrollLeft += e.deltaY;
if (sc.scrollLeft !== before) e.preventDefault();
}, { passive: false });
// マウスでつかんで横に動かす（少し動かしたらリンクを押したことにしない）
var drag = null;
sc.addEventListener('pointerdown', function (e) {
if (e.pointerType !== 'mouse' || e.button !== 0) return;
drag = { x: e.clientX, left: sc.scrollLeft, moved: false };
});
window.addEventListener('pointermove', function (e) {
if (!drag) return;
var dx = e.clientX - drag.x;
if (Math.abs(dx) > 5) drag.moved = true;
if (drag.moved) { sc.scrollLeft = drag.left - dx; sc.classList.add('dragging'); }
});
window.addEventListener('pointerup', function () {
if (!drag) return;
var moved = drag.moved; drag = null; sc.classList.remove('dragging');
if (moved) { var stop = function (ev) { ev.preventDefault(); ev.stopPropagation(); }; sc.addEventListener('click', stop, { capture: true, once: true }); setTimeout(function () { sc.removeEventListener('click', stop, true); }, 50); }
});
hdr.insertAdjacentElement('afterend', row);
// すぐ始める: ログイン前のボタン（#tt-quick）を、この行に「名前＋時間」で出す。押したら元のチップと同じ動き（その場で開始）
var qd = sc.querySelector('.mr-quick');
Array.prototype.forEach.call(document.querySelectorAll('#tt-quick a.tt-quick-chip'), function (a0) {
var nb = a0.querySelector('b'), ds = nb && nb.nextElementSibling; // 新しい形: <b>名前</b><span>25分 / 5分 ×4</span>
var full = nb ? nb.textContent + (ds ? ' ' + ds.textContent : '') : (a0.textContent || '').replace(/^\s*▶\s*/, '').trim();
var a = document.createElement('a'); a.className = 'tt-chip mr-chip mr-q'; a.href = a0.getAttribute('href'); a.title = full;
var ic = document.createElement('span'); ic.className = 'mr-play'; ic.setAttribute('aria-hidden', 'true'); ic.textContent = '▶';
a.appendChild(ic);
if (nb) { var n1 = document.createElement('b'); n1.textContent = nb.textContent; a.appendChild(n1); if (ds && a0.dataset.q !== 'five') { var n2 = document.createElement('span'); n2.className = 'mr-d'; n2.textContent = ds.textContent.replace(/ \/ /g, '/'); a.appendChild(n2); } }
else a.appendChild(document.createTextNode(full));
a.setAttribute('aria-label', full);
a.addEventListener('click', function (e) { e.preventDefault(); a0.click(); });
qd.appendChild(a);
});
}
})();

/* ---------- 兄弟サイトへのリンク（右上）／連続日数🔥（左上のマイページ） ---------- */
(function () {
var lang = document.documentElement.lang;
var header = document.querySelector('.header');
if (!header) return;
var isDT = !!window.DT;
// ドーナツ版は同じサイトの /donut/ に置く
var DONUT_PREFIX = '/donut';
// TimerTrain の各ページにもドーナツ版への切り替えを出す
var SHOW_DONUT_ON_TT = true;
// DonutTimer にあるページ（TimerTrain からはこのページだけ同じ用途のページへ飛ぶ。無ければその言語のトップへ）
var DT_PAGES = ['/', '/pomodoro', '/interval-timer', '/tabata', '/hiit', '/study', '/kitchen', '/multi-timer', '/repeat-timer', '/pomodoro-50-10',
'/en', '/en-pomodoro', '/en-interval-timer', '/en-tabata', '/en-hiit', '/en-kitchen', '/en-study', '/en-1-minute-timer', '/en-2-minute-timer', '/en-3-minute-timer', '/en-4-minute-timer', '/en-5-minute-timer', '/en-10-minute-timer', '/en-15-minute-timer', '/en-20-minute-timer', '/en-25-minute-timer', '/en-30-minute-timer',
'/es', '/es-pomodoro', '/es-intervalos', '/es-tabata'];
var DT_HOME = { ja: '/', en: '/en', es: '/es' };
var NS = 'http://www.w3.org/2000/svg';
function svg(view, parts) {
var e = document.createElementNS(NS, 'svg'); e.setAttribute('viewBox', view); e.setAttribute('aria-hidden', 'true'); e.setAttribute('class', 'sib-mark');
parts.forEach(function (p) { var n = document.createElementNS(NS, p[0]); for (var k in p[1]) n.setAttribute(k, p[1][k]); e.appendChild(n); });
return e;
}
// TimerTrain のアイコン（リング）と、DonutTimer のドーナツ
function ttMark() { return svg('0 0 24 24', [
['circle', { cx: 12, cy: 12, r: 8, fill: 'none', stroke: '#E8E1D8', 'stroke-width': 3.2 }],
['path', { d: 'M12 4a8 8 0 1 1-7.6 5.5', fill: 'none', stroke: '#FF6B6B', 'stroke-width': 3.2, 'stroke-linecap': 'round' }],
['circle', { cx: 12, cy: 4, r: 1.9, fill: '#FF6B6B' }], ['circle', { cx: 4.4, cy: 9.5, r: 1.9, fill: '#FF6B6B' }]]); }
function dtMark() { return svg('0 0 24 24', [
['circle', { cx: 12, cy: 12, r: 10, fill: '#DCA04E' }],
['path', { d: 'M12 3.2c1.6 0 2.4 1 3.7 1.4 1.4.4 2.9.3 3.6 1.6.8 1.3.1 2.6.4 4 .3 1.3 1.4 2.4.9 3.8-.5 1.3-2 1.6-2.8 2.7-.9 1.1-1.1 2.6-2.5 3.1-1.3.4-2.4-.6-3.3-.6s-2 1-3.3.6c-1.4-.5-1.6-2-2.5-3.1-.8-1.1-2.3-1.4-2.8-2.7-.5-1.4.6-2.5.9-3.8.3-1.4-.4-2.7.4-4 .7-1.3 2.2-1.2 3.6-1.6C9.6 4.2 10.4 3.2 12 3.2z', fill: '#F19DBA' }],
['circle', { cx: 12, cy: 12, r: 3.6, fill: 'var(--bg, #FFF9EF)' }],
['rect', { x: 7, y: 6.5, width: 3.2, height: 1.3, rx: .65, fill: '#F8DE7E', transform: 'rotate(-35 8.6 7.2)' }],
['rect', { x: 14.5, y: 7.4, width: 3.2, height: 1.3, rx: .65, fill: '#A5DDEB', transform: 'rotate(30 16.1 8)' }],
['rect', { x: 13.4, y: 16.2, width: 3.2, height: 1.3, rx: .65, fill: '#FFFDF5', transform: 'rotate(-20 15 16.8)' }],
['rect', { x: 6.2, y: 14.6, width: 3.2, height: 1.3, rx: .65, fill: '#C6B0E8', transform: 'rotate(50 7.8 15.2)' }]]); }

// 右上: 兄弟サイト ＋ テーマ切替をまとめる
var theme = document.getElementById('theme-btn');
var showSib = isDT || SHOW_DONUT_ON_TT;
if (theme && showSib) {
var box = document.createElement('div'); box.id = 'tt-topright';
header.appendChild(box);
var a = document.createElement('a'); a.id = 'sib-link';
var name = isDT ? 'TimerTrain' : 'DonutTimer';
var L = lang === 'en' ? 'Open this timer in ' : lang === 'es' ? 'Abrir este temporizador en ' : '';
a.setAttribute('aria-label', lang === 'ja' ? (isDT ? 'TimerTrainの見た目で同じタイマーを開く' : 'ドーナツの見た目で同じタイマーを開く') : L + name);
a.title = a.getAttribute('aria-label');
a.appendChild(isDT ? ttMark() : dtMark());
var sp = document.createElement('span'); sp.textContent = name; a.appendChild(sp);
function target() {
var path = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/';
if (isDT) {
path = header.dataset.siblingPath || path.replace(/^\/donut(?=\/|$)/, '') || '/';
} else {
if (DT_PAGES.indexOf(path) < 0) path = DT_HOME[lang] || '/';
path = DONUT_PREFIX + (path === '/' ? '/' : path);
}
var q = ''; try { q = typeof serialize === 'function' ? serialize() : location.search; } catch (e) {}
return path + q;
}
a.href = target();
// 押した時点の編成を持っていく
a.addEventListener('pointerdown', function () { a.href = target(); });
// 11/20: 着せ替え。動いているタイマーは行き先のページでもそのまま続く（同じタブの sessionStorage に引き継ぐ）
a.addEventListener('click', function () {
a.href = target();
try { saveRun(); var v = sessionStorage.getItem(RUN_KEY); if (v) sessionStorage.setItem('tt-run:' + new URL(a.href, location.href).pathname, v); } catch (e) {}
});
a.addEventListener('focus', function () { a.href = target(); });
box.appendChild(a);
box.appendChild(theme);
}
// 12/04: 初めての人（ログインなし・2回目の訪問まで）に1回だけ、最初のタイマーが終わったら右上のボタンからドーナツ版を案内する
// 運動のページ（タバタ・HIIT・インターバル）では出さない。ドーナツ版に行ったことがある人にも出さない
if (isDT) { try { localStorage.setItem('tt-dt-visited', '1'); } catch (e) {} }
if (!isDT && a) (function () {
var KEY = 'tt-dt-hint';
var p0 = location.pathname.replace(/\.html$/, '');
if (/^\/(en-|es-)?(tabata|hiit|interval-timer|intervalos)$/.test(p0)) return;
var H = {
ja: { t: 'かわいいドーナツタイマーもあります', p: '今のタイマーのまま、見た目だけドーナツに変えられます。時間がたつと、ドーナツがかじられて減っていきます。', go: 'このタイマーで試す', x: '閉じる' },
en: { t: 'There\'s also a cute DonutTimer', p: 'Keep this timer and just switch the look. The donut gets eaten as time passes.', go: 'Try this timer as a donut', x: 'Close' },
es: { t: 'También hay un DonutTimer muy lindo', p: 'Conserva este temporizador y cambia solo el aspecto. La dona se va comiendo con el tiempo.', go: 'Probar este temporizador', x: 'Cerrar' }
}[['en', 'es'].indexOf(lang) >= 0 ? lang : 'ja'];
function gaEv(n) { try { if (window.gtag) gtag('event', n); } catch (e) {} }
// 完了時の「ブックマーク」案内（#tt-comeback）が出ている間は、閉じられるまで最大20秒待ってから出す（2つ同時に出さない）
window.__ttDtHint = function () {
var waited = 0;
(function wait() {
if (!run.finished) return;
if (document.getElementById('tt-comeback') && waited < 20) { waited++; setTimeout(wait, 1000); return; }
showHint();
})();
};
function showHint() {
var visits = 0, signed = false;
try {
if (localStorage.getItem(KEY) || localStorage.getItem('tt-dt-visited')) return;
visits = Number(localStorage.getItem('tt-visits')) || 0;
signed = !!localStorage.getItem('sb-arsfocfjfwtlykfdkiea-auth-token');
} catch (e) { return; }
if (signed || visits > 2) return;
if (document.body.classList.contains('focus-mode') || document.getElementById('tt-promo-card') || document.getElementById('tt-dt-hint') ||
document.querySelector('.tt-news, .tt-mailask, .tt-look-back, [aria-modal="true"]:not([hidden])')) return;
if (!a.offsetParent) return;
try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {}
if (!document.getElementById('tt-dt-hint-css')) { var lk = document.createElement('link'); lk.id = 'tt-dt-hint-css'; lk.rel = 'stylesheet'; lk.href = '/dt-hint.css?v=1'; document.head.appendChild(lk); }
var b = document.createElement('div'); b.id = 'tt-dt-hint'; b.className = 'tt-dt-hint'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-labelledby', 'tt-dt-hint-t');
var x = document.createElement('button'); x.type = 'button'; x.className = 'tt-dt-hint-x'; x.textContent = '×'; x.setAttribute('aria-label', H.x);
var im = document.createElement('img'); im.className = 'tt-dt-hint-img'; im.src = '/donut/skin-orange-mini.webp'; im.width = 56; im.height = 56; im.alt = '';
var tx = document.createElement('div'); tx.className = 'tt-dt-hint-tx';
var h = document.createElement('p'); h.id = 'tt-dt-hint-t'; h.className = 'tt-dt-hint-h'; h.textContent = H.t;
var pp = document.createElement('p'); pp.className = 'tt-dt-hint-p'; pp.textContent = H.p;
var sm = document.createElement('p'); sm.className = 'tt-dt-hint-sum';
try { sm.textContent = state.timers.slice(0, 3).map(function (t) { return (t.name || STR.defName) + ' ' + fmt(t.secs); }).join(' → ') + (state.timers.length > 3 ? ' …' : '') + (state.repeat === Infinity ? ' ×∞' : state.repeat > 1 ? ' ×' + state.repeat : ''); } catch (e) {}
var go = document.createElement('button'); go.type = 'button'; go.className = 'tt-dt-hint-go'; go.textContent = H.go;
tx.appendChild(h); tx.appendChild(pp); if (sm.textContent) tx.appendChild(sm); tx.appendChild(go);
b.appendChild(x); b.appendChild(im); b.appendChild(tx);
document.body.appendChild(b);
function place() {
var r = a.getBoundingClientRect();
b.style.top = Math.round(r.bottom + window.scrollY + 12) + 'px';
var right = Math.max(8, Math.round(document.documentElement.clientWidth - r.right));
b.style.right = right + 'px';
b.style.setProperty('--arrow', Math.max(16, Math.round(r.width / 2 - 8)) + 'px');
}
place();
function close(how) { if (!b.parentNode) return; b.remove(); window.removeEventListener('resize', place); document.removeEventListener('keydown', onKey); if (how) gaEv('dt_hint_' + how); }
function onKey(e) { if (e.key === 'Escape') close('close'); }
window.addEventListener('resize', place);
document.addEventListener('keydown', onKey);
x.addEventListener('click', function () { close('close'); });
go.addEventListener('click', function () { try { sessionStorage.setItem('tt-dt-hint-go', '1'); } catch (e) {} gaEv('dt_hint_click'); close(''); a.click(); });
a.addEventListener('click', function () { close(''); }, { once: true });
gaEv('dt_hint_show');
}
})();

// ホーム: ⏱ 今日 · 📅 7日中n日 · 🔥 n日連続（sync.js がログイン中に呼ぶ。押すとデータの窓）
window.__ttSetStats = function (st) {
// 11/13 v2: 帯（⏱今日・📅7日中・🔥連続）はやめて、左上のマイページのボタンに「🔥n」だけ。くわしくはマイページとデータの窓で
var acct = document.getElementById('acct-link');
var row = acct && acct.querySelector('.tt-streak');
if (!st) { if (row) row.remove(); renderToday(null); return; }
if (!acct) { renderToday(st); return; }
if (!row) {
row = document.createElement('span'); row.className = 'tt-streak'; row.setAttribute('aria-hidden', 'true');
acct.appendChild(row);
if (!acct.dataset.base) acct.dataset.base = acct.getAttribute('aria-label') || '';
}
var m = Math.floor((st.today || 0) / 60), h = Math.floor(m / 60), mm = m % 60;
var dur = lang === 'ja' ? (h ? h + '時間' + mm + '分' : m + '分') : lang === 'es' ? (h ? h + ' h ' + mm + ' min' : m + ' min') : (h ? h + 'h ' + mm + 'm' : m + 'm');
var n = st.streak || 0, d7 = st.days7 || 0;
var parts = lang === 'en' ? ['⏱ Today ' + dur, '📅 ' + d7 + ' of 7 days', '🔥 ' + n + '-day streak']
: lang === 'es' ? ['⏱ Hoy ' + dur, '📅 ' + d7 + ' de 7 días', '🔥 Racha de ' + n + (n === 1 ? ' día' : ' días')]
: ['⏱ 今日 ' + dur, '📅 7日中 ' + d7 + '日', '🔥 ' + n + '日連続'];
row.textContent = '🔥' + n + ' 📅' + d7 + '/7';
row.classList.toggle('keep', n > 0 && !st.streakToday);
var hint =lang === 'en' ? (st.streakToday || !n ? '' : ' Use it today to make it ' + (n + 1) + '.') : lang === 'es' ? (st.streakToday || !n ? '' : ' Úsalo hoy para llegar a ' + (n + 1) + '.') : (st.streakToday || !n ? '' : '今日も使うと' + (n + 1) + '日になります。');
var base = acct.dataset.base;
acct.title = base + ' · ' + parts.join(' · ') + (hint ? ' — ' + hint : '');
acct.setAttribute('aria-label', lang === 'ja' ? base + '（' + parts.join('、') + '）' + hint : base + ' (' + parts.join(', ') + ')' + hint);
renderToday(st);
};

/* ホーム: 今日のログ（再生ボタンの下のカード。ログイン中だけ。押すとデータの窓）
 * blocks: sync.js が渡す区切りごとの { s: 開始ms, secs, label, brk }。名前は textContent でだけ表示する */
var TL = lang === 'en' ? { title: "Today's log", total: function (d) { return d; }, empty: 'No record yet today. Run a timer for 15 seconds or more and it shows up here.', more: 'See details', noName: 'No name', others: 'Others', hours: ['0', '6', '12', '18', '24'], aria: "Today's log. Open data",
cStop: 'Stop', cStartOf: function (l) { return 'Start timing ' + l; }, cStopOf: function (l) { return 'Stop timing ' + l; }, cEditOf: function (l) { return 'Edit ' + l; },
cFromLabels: 'From your labels', mLater: 'Log past time', mTitle: 'Log past time', mWhat: 'What', mWhen: 'Start', mLen: 'Length', mToday: 'Today', mYest: 'Yesterday', mMin: 'min', mH: 'h', mSaved: function (l, a, b) { return 'Logged "' + l + '" ' + a + '–' + b + '.'; }, mErr: { bad: 'Enter a name and a start time.', len: 'Choose between 1 minute and 12 hours.', old: 'You can log today and yesterday only.', future: 'That would end in the future.', year: 'You can log up to one year back.', net: 'Could not save. Please try again.' }, mNote: 'Today and yesterday only.', mPick: 'Pick a date', mPrem: 'Logging 3+ days back is a Premium feature.', mPremNote: 'Up to one year back.', mPlans: 'See plans', cLeft: function (l) { return 'Move ' + l + ' left'; }, cRight: function (l) { return 'Move ' + l + ' right'; }, cAdd: 'Add a button', cAddShort: 'Add', cEdit: 'Edit', cDone: 'Done', cName: 'Name', cPh: 'e.g. Walk', cIcon: 'Icon', cSave: 'Save', cCancel: 'Cancel', cDel: 'Delete', cDelSure: 'Tap again to delete', cClose: 'Close',
cEmpty: 'Turn things you do often into buttons and time them with one tap (walk, chores, reading…).', cErr: 'Could not save. Please try again.',
cLimit: function (n) { return 'The free plan has up to ' + n + ' buttons. Premium allows up to 30.'; }, cPlans: 'See plans',
cIcons: { walk: 'Walk', book: 'Book', home: 'Home', child: 'Kids', cup: 'Cup', moon: 'Sleep', pc: 'Computer', gym: 'Workout', music: 'Music', pen: 'Writing', food: 'Meal', heart: 'Heart' } }
: lang === 'es' ? { title: 'Registro de hoy', total: function (d) { return d; }, empty: 'Aún no hay registros hoy. Usa un temporizador 15 segundos o más y aparecerá aquí.', more: 'Ver detalles', noName: 'Sin nombre', others: 'Otros', hours: ['0', '6', '12', '18', '24'], aria: 'Registro de hoy. Ver datos',
cStop: 'Parar', cStartOf: function (l) { return 'Empezar a contar ' + l; }, cStopOf: function (l) { return 'Parar ' + l; }, cEditOf: function (l) { return 'Editar ' + l; },
cFromLabels: 'De tus etiquetas', mLater: 'Añadir tiempo pasado', mTitle: 'Añadir tiempo pasado', mWhat: 'Qué', mWhen: 'Inicio', mLen: 'Duración', mToday: 'Hoy', mYest: 'Ayer', mMin: 'min', mH: 'h', mSaved: function (l, a, b) { return 'Se registró «' + l + '» ' + a + '–' + b + '.'; }, mErr: { bad: 'Escribe un nombre y la hora de inicio.', len: 'Elige entre 1 minuto y 12 horas.', old: 'Solo puedes registrar hoy y ayer.', future: 'Terminaría en el futuro.', year: 'Puedes registrar hasta un año atrás.', net: 'No se pudo guardar. Inténtalo de nuevo.' }, mNote: 'Solo hoy y ayer.', mPick: 'Elegir fecha', mPrem: 'Registrar 3 o más días atrás es de Premium.', mPremNote: 'Hasta un año atrás.', mPlans: 'Ver planes', cLeft: function (l) { return 'Mover ' + l + ' a la izquierda'; }, cRight: function (l) { return 'Mover ' + l + ' a la derecha'; }, cAdd: 'Añadir un botón', cAddShort: 'Añadir', cEdit: 'Editar', cDone: 'Listo', cName: 'Nombre', cPh: 'p. ej. Paseo', cIcon: 'Icono', cSave: 'Guardar', cCancel: 'Cancelar', cDel: 'Eliminar', cDelSure: 'Toca otra vez para eliminar', cClose: 'Cerrar',
cEmpty: 'Convierte lo que haces a menudo en botones y mide el tiempo con un toque (paseo, tareas, lectura…).', cErr: 'No se pudo guardar. Inténtalo de nuevo.',
cLimit: function (n) { return 'El plan gratis permite hasta ' + n + ' botones. Premium, hasta 30.'; }, cPlans: 'Ver planes',
cIcons: { walk: 'Paseo', book: 'Libro', home: 'Casa', child: 'Niños', cup: 'Taza', moon: 'Dormir', pc: 'Ordenador', gym: 'Ejercicio', music: 'Música', pen: 'Escribir', food: 'Comida', heart: 'Corazón' } }
: { title: '今日のログ', total: function (d) { return '合計 ' + d; }, empty: 'まだ今日の記録はありません。タイマーを15秒以上動かすと、ここに残ります。', more: 'くわしく見る', noName: '名前なし', others: 'ほか', hours: ['0時', '6時', '12時', '18時', '24時'], aria: '今日のログ。データを見る',
cStop: '止める', cStartOf: function (l) { return l + 'を計りはじめる'; }, cStopOf: function (l) { return l + 'を止める'; }, cEditOf: function (l) { return l + 'を編集'; },
cFromLabels: 'これまでのラベルから', mLater: 'あとから記録', mTitle: 'あとから記録', mWhat: 'なにをした？', mWhen: '始めた時刻', mLen: '長さ', mToday: '今日', mYest: '昨日', mMin: '分', mH: '時間', mSaved: function (l, a, b) { return '「' + l + '」' + a + '〜' + b + ' を記録しました'; }, mErr: { bad: 'なまえと始めた時刻を入れてください', len: '1分〜12時間で選んでください', old: '記録できるのは今日と昨日の分です', future: '終わりが今より後になっています', year: '1年前まで記録できます', net: '保存できませんでした。もう一度お試しください' }, mNote: '今日と昨日の分を記録できます', mPick: '日付を選ぶ', mPrem: '3日以上前の記録はプレミアムで追加できます', mPremNote: '1年前まで記録できます', mPlans: 'プランを見る', cLeft: function (l) { return l + 'を左へ'; }, cRight: function (l) { return l + 'を右へ'; }, cAdd: 'ボタンを追加', cAddShort: '追加', cEdit: '編集', cDone: '完了', cName: 'なまえ', cPh: '例：散歩', cIcon: 'アイコン', cSave: '保存', cCancel: 'キャンセル', cDel: '削除', cDelSure: 'もう一度押すと削除', cClose: '閉じる',
cEmpty: 'よくやることをボタンにすると、1タップで時間を計れます（散歩・家事・読書など）。', cErr: '保存できませんでした。もう一度お試しください。',
cLimit: function (n) { return 'ボタンは無料プランで' + n + 'つまでです。プレミアムなら30個まで作れます。'; }, cPlans: 'プランを見る',
cIcons: { walk: '散歩', book: '本', home: '家', child: '子ども', cup: 'カップ', moon: '睡眠', pc: 'パソコン', gym: '運動', music: '音楽', pen: '書く', food: 'ごはん', heart: 'ハート' } };
var PRICING_URL = lang === 'en' ? '/en-pricing' : lang === 'es' ? '/es-pricing' : '/pricing';
function fmtDur(sec) {
var m = Math.round(sec / 60), h = Math.floor(m / 60), mm = m % 60;
if (lang === 'ja') return h ? h + '時間' + (mm ? mm + '分' : '') : m + '分';
if (lang === 'es') return h ? h + ' h' + (mm ? ' ' + mm + ' min' : '') : m + ' min';
return h ? h + 'h' + (mm ? ' ' + mm + 'm' : '') : m + 'm';
}
function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function renderToday(st) {
var card = document.getElementById('tt-today');
var ctr = document.querySelector('#run .run-controls');
if (!st || !ctr) { if (card) card.remove(); document.documentElement.classList.remove('tt-has-log'); stopTicker(); return; }
if (!card) {
card = mk('div', 'tt-today'); card.id = 'tt-today';
var open = mk('button', 'tt-today-open'); open.type = 'button';
open.addEventListener('click', openData);
var cnt = mk('div', 'tt-count');
var more = mk('button', 'tt-today-more'); more.type = 'button';
more.appendChild(mk('span', '', TL.more));
more.appendChild(svgIcon('M9 6l6 6-6 6'));
more.addEventListener('click', openData);
card.appendChild(open); card.appendChild(cnt); card.appendChild(more);
// 11/13 v2: タイマーの外の列に置く（スマホは今までどおり再生ボタンの下、PC の広い画面は左の列）
var col = document.getElementById('tt-logcol'), runSec = document.getElementById('run');
if (!col && runSec) {
// 12/04: ログの列は設定のあとに置く（1列の画面で、設定を今日のログより上に）
col = document.createElement('section'); col.id = 'tt-logcol'; col.className = 'tt-logcol';
col.setAttribute('aria-label', TL.title || 'Today');
(document.getElementById('setup') || runSec).insertAdjacentElement('afterend', col);
}
if (col) { (function (r) { if (r && r.parentNode === col) col.insertBefore(card, r); else col.appendChild(card); })(document.getElementById('tt-stk')); document.documentElement.classList.add('tt-has-log'); }
else ctr.insertAdjacentElement('afterend', card);
}
renderTodayOpen(card.querySelector('.tt-today-open'), st);
renderGoal(card, st);
renderCount(card.querySelector('.tt-count'), st.count);
}
/* ---------- 11/27: 1日の目標（全体の目標は無料ログイン、ラベルごとの目標はプレミアム）----------
 * 保存: 端末 localStorage 'tt-goal' ＋ ログイン中は settings.data.goal（sync.js の __ttSaveGoal）。{ all: 分, labels: { ラベル: 分 } }
 * 休憩は数えない。達成したらその場で1回だけお知らせ（ページを開いた時点ですでに達成していたら出さない） */
var GOAL_KEY = 'tt-goal';
var GL = lang === 'en' ? { row: '🎯 Goals', chg: 'Edit', wk: 'Projects this week', pjT: 'Goals by project (per week)', hr: 'h / week', labs: 'Labels: ', noLab: 'No labels yet (choose a project from a label’s ✎)', pjNote: 'Time from each project’s labels is added up. Weeks start on Sunday.', noPj: 'Create a project first, then set a weekly goal, e.g. Spanish, 5 hours.', mk: 'Create a project', err: 'Couldn’t save. Please try again.', set: '🎯 Set a goal', goal: function (d) { return 'Goal ' + d; }, left: function (d) { return d + ' to go'; }, done: '🎉 Goal reached!', edit: 'Change goal', title: 'Goals', allL: 'Total for the day (breaks not counted)', none: 'None', min: 'min', custom: 'Other (min)', labT: 'Goals by label (per day)', labNote: 'e.g. Study 1 h, Exercise 30 min', exPj: 'Spanish 5 h a week.', add: 'Add', labPh: 'Label', save: 'Save', close: 'Close', lock: '🔒 Goals by label and by project are Premium features.', see: 'See Premium', hit: function (l) { return '🎉 You reached your goal' + (l ? ' for ' + l : ' for today') + '!'; }, rm: function (l) { return 'Remove ' + l; }, ring: function (p) { return p + '% of today\'s goal'; }, sample: 'Goal 4h · 40m to go' }
: lang === 'es' ? { row: '🎯 Metas', chg: 'Editar', wk: 'Proyectos esta semana', pjT: 'Metas por proyecto (por semana)', hr: 'h / semana', labs: 'Etiquetas: ', noLab: 'Sin etiquetas (elige el proyecto en el ✎ de una etiqueta)', pjNote: 'Se suma el tiempo de las etiquetas de cada proyecto. La semana empieza el lunes.', noPj: 'Primero crea un proyecto y luego pon una meta semanal, p. ej. Inglés, 5 horas.', mk: 'Crear un proyecto', err: 'No se pudo guardar. Inténtalo de nuevo.', set: '🎯 Poner una meta', goal: function (d) { return 'Meta ' + d; }, left: function (d) { return 'faltan ' + d; }, done: '🎉 ¡Meta cumplida!', edit: 'Cambiar meta', title: 'Metas', allL: 'Total del día (sin descansos)', none: 'Ninguna', min: 'min', custom: 'Otra (min)', labT: 'Metas por etiqueta (por día)', labNote: 'p. ej. Estudio 1 h, Ejercicio 30 min', exPj: 'Inglés 5 h por semana.', add: 'Añadir', labPh: 'Etiqueta', save: 'Guardar', close: 'Cerrar', lock: '🔒 Las metas por etiqueta y por proyecto son de Premium.', see: 'Ver Premium', hit: function (l) { return '🎉 ¡Cumpliste tu meta' + (l ? ' de ' + l : ' de hoy') + '!'; }, rm: function (l) { return 'Quitar ' + l; }, ring: function (p) { return p + '% de la meta de hoy'; }, sample: 'Meta 4 h · faltan 40 min' }
: { row: '🎯 目標', chg: '変える', wk: '今週のプロジェクト', pjT: 'プロジェクトごとの目標（1週間）', hr: '時間 / 週', labs: 'ラベル: ', noLab: 'まだラベルがありません（ラベルの✎でプロジェクトを選べます）', pjNote: 'プロジェクトに入れたラベルの時間を合計します。週は日曜はじまり。', noPj: '先にプロジェクトを作ると、「英語 週5時間」のような目標を決められます。', mk: 'プロジェクトを作る', err: '保存できませんでした。もう一度お試しください。', set: '🎯 目標を決める', goal: function (d) { return '目標 ' + d; }, left: function (d) { return 'あと' + d; }, done: '🎉 目標達成！', edit: '目標を変える', title: '目標', allL: '1日の合計（休憩はのぞく）', none: 'なし', min: '分', custom: 'そのほか（分）', labT: 'ラベルごとの目標（1日）', labNote: '例: 勉強 1時間、運動 30分', exPj: '英語 週5時間。', add: '追加', labPh: 'ラベル', save: '保存', close: '閉じる', lock: '🔒 ラベルごと・プロジェクトごとの目標はプレミアムの機能です。', see: '有料プランを見る', hit: function (l) { return '🎉 ' + (l ? l + 'の' : '今日の') + '目標を達成しました！'; }, rm: function (l) { return l + 'を外す'; }, ring: function (p) { return '今日の目標の' + p + '%'; }, sample: '目標 4時間 · あと40分' };
function cleanGoal(g) {
var o = { all: 0, labels: {} };
if (g && typeof g === 'object') {
var a = parseInt(g.all, 10); if (a >= 0 && a <= 1440) o.all = a;
if (g.labels && typeof g.labels === 'object') Object.keys(g.labels).slice(0, 20).forEach(function (k) { var v = parseInt(g.labels[k], 10), kk = String(k).trim().slice(0, 30); if (kk && v > 0 && v <= 1440) o.labels[kk] = v; });
}
return o;
}
function readGoal() { try { return cleanGoal(JSON.parse(localStorage.getItem(GOAL_KEY) || 'null')); } catch (e) { return cleanGoal(null); } }
function lblHid(l) { return !!(window.__ttLabels && window.__ttLabels.isHidden && window.__ttLabels.isHidden(l)); }
function goalPrem() { try { return !!localStorage.getItem('sb-arsfocfjfwtlykfdkiea-auth-token') && localStorage.getItem('tt-plan') === 'premium'; } catch (e) { return false; } }
function rerenderGoal() { var c = document.getElementById('tt-today'); if (c && lastTodaySt && !c.classList.contains('sample')) renderGoal(c, lastTodaySt); }
// ほかの端末で変えた目標（sync.js が設定を読んだとき）
window.__ttGoalRemote = function (g) { var c = cleanGoal(g), cur = readGoal(); if (JSON.stringify(c) === JSON.stringify(cur)) return; try { localStorage.setItem(GOAL_KEY, JSON.stringify(c)); } catch (e) {} rerenderGoal(); };
window.__ttGoalRefresh = rerenderGoal;
var goalPrev = null, goalPrevL = {}, goalDay = '', goalEdOpen = false;
function goalEv(n, p) { if (window.gtag) gtag('event', n, p || {}); }
function ringEl(p) { var r = mk('span', 'tt-goal-ring'); r.style.setProperty('--p', Math.min(100, p)); if (DT) r.style.setProperty('--gc', '#C03868'); r.setAttribute('aria-hidden', 'true'); if (p >= 100) r.classList.add('ok'); return r; }
function renderGoal(card, st) {
if (!card || card.classList.contains('sample')) return;
var g = readGoal(), prem = goalPrem();
var day0 = new Date(); day0.setHours(0, 0, 0, 0); var dk = day0.toDateString();
if (dk !== goalDay) { goalDay = dk; goalPrev = null; goalPrevL = {}; }
var t0 = day0.getTime(), t1 = t0 + 86400000, per = {};
(st.blocks || []).forEach(function (b) { if (b && !b.brk && b.s >= t0 && b.s < t1 && b.secs >= 1) per[b.label] = (per[b.label] || 0) + b.secs; });
var todaySec = st.today || 0;
// 達成のお知らせ（このページを開いている間に越えたときだけ）
if (g.all > 0) {
var gs = g.all * 60;
if (goalPrev !== null && goalPrev < gs && todaySec >= gs) { if (typeof toast === 'function') toast(GL.hit('')); goalEv('goal_hit', { min: g.all, kind: 'all' }); }
goalPrev = todaySec;
}
if (prem) Object.keys(g.labels).forEach(function (l) {
if (lblHid(l)) return;
var ls = g.labels[l] * 60, v = per[l] || 0;
if (goalPrevL[l] != null && goalPrevL[l] < ls && v >= ls) { if (typeof toast === 'function') toast(GL.hit(l)); goalEv('goal_hit', { min: g.labels[l], kind: 'label' }); }
goalPrevL[l] = v;
});
var box = card.querySelector('.tt-goal');
if (!box) { box = mk('div', 'tt-goal'); var cnt = card.querySelector('.tt-count'); if (cnt) card.insertBefore(box, cnt); else card.appendChild(box); }
if (goalEdOpen && box.querySelector('.tt-goal-ed')) { paintGoalRow(box, g, prem, todaySec, per); return; }
box.textContent = '';
box.appendChild(mk('div', 'tt-goal-row'));
paintGoalRow(box, g, prem, todaySec, per);
}
function paintGoalRow(box, g, prem, todaySec, per) {
var row = box.querySelector('.tt-goal-row'); row.textContent = '';
var PJ = prem && window.__ttPj, pg = (PJ && PJ.goals()) || {}, pjs = PJ ? PJ.list().filter(function (p) { return pg[p.id]; }) : [];
if (!(g.all > 0) && !(prem && Object.keys(g.labels).some(function (l) { return !lblHid(l); })) && !pjs.length) {
var sb = mk('button', 'tt-goal-set', GL.set); sb.type = 'button'; sb.addEventListener('click', function () { openGoalEd(box); }); row.appendChild(sb);
} else {
if (g.all > 0) {
var p = Math.floor(todaySec / (g.all * 60) * 100);
var r = ringEl(p); row.appendChild(r);
var tx = mk('span', 'tt-goal-t');
tx.appendChild(mk('strong', null, p >= 100 ? GL.done : GL.goal(fmtDur(g.all * 60))));
if (p < 100) tx.appendChild(mk('span', 'tt-goal-left', ' · ' + GL.left(fmtDur(Math.max(60, g.all * 60 - todaySec)))));
else tx.appendChild(mk('span', 'tt-goal-left', ' · ' + fmtDur(todaySec) + ' / ' + fmtDur(g.all * 60)));
tx.setAttribute('aria-label', GL.ring(Math.min(999, p)));
row.appendChild(tx);
} else row.appendChild(mk('strong', 'tt-goal-t', GL.row));
var eb = mk('button', 'tt-goal-edit tt-goal-chg', '✎ ' + GL.chg); eb.type = 'button'; eb.setAttribute('aria-label', GL.edit); eb.title = GL.edit; eb.addEventListener('click', function () { openGoalEd(box); }); row.appendChild(eb);
}
[].forEach.call(box.querySelectorAll('.tt-goal-labs'), function (o) { o.remove(); });
var ls = prem ? Object.keys(g.labels).filter(function (l) { return !lblHid(l); }) : [];
if (ls.length) {
var ul = mk('div', 'tt-goal-labs');
ls.forEach(function (l) {
var v = per[l] || 0, gs = g.labels[l] * 60, pp = Math.min(100, Math.floor(v / gs * 100));
var it = mk('div', 'tt-goal-l' + (pp >= 100 ? ' ok' : ''));
var dot = mk('span', 'tt-goal-dot'); dot.style.background = labelColor(l); it.appendChild(dot);
it.appendChild(mk('span', 'tt-goal-ln', l));
var bar = mk('span', 'tt-goal-bar'); var fill = mk('span'); fill.style.width = pp + '%'; fill.style.background = labelColor(l); bar.appendChild(fill); it.appendChild(bar);
it.appendChild(mk('span', 'tt-goal-lv', (pp >= 100 ? '✓ ' : '') + fmtDur(v) + ' / ' + fmtDur(gs)));
ul.appendChild(it);
});
var ed = box.querySelector('.tt-goal-ed'); if (ed) box.insertBefore(ul, ed); else box.appendChild(ul);
}
// 12/31: 今週のプロジェクトの目標
if (pjs.length) {
var wk = PJ.week(per), all = PJ.list(), pc = (window.__ttPal ? window.__ttPal.list[window.__ttPal.cur()].colors() : []);
var pu = mk('div', 'tt-goal-labs tt-goal-pjs'); pu.appendChild(mk('div', 'tt-goal-wk', GL.wk));
pjs.forEach(function (p) {
var v = wk ? wk[p.id] || 0 : 0, gs = pg[p.id] * 60, pp = Math.min(100, Math.floor(v / gs * 100)), ci = 0; all.forEach(function (q, i) { if (q.id === p.id) ci = i % 8; });
var c = pc[ci] || 'var(--text2)', it = mk('div', 'tt-goal-l' + (wk && pp >= 100 ? ' ok' : ''));
var dot = mk('span', 'tt-goal-dot'); dot.style.background = c; it.appendChild(dot);
it.appendChild(mk('span', 'tt-goal-ln', p.name));
var bar = mk('span', 'tt-goal-bar'); var fill = mk('span'); fill.style.width = pp + '%'; fill.style.background = c; bar.appendChild(fill); it.appendChild(bar);
it.appendChild(mk('span', 'tt-goal-lv', (wk && pp >= 100 ? '✓ ' : '') + (wk ? fmtDur(v) : '…') + ' / ' + fmtDur(gs)));
pu.appendChild(it);
});
var ed2 = box.querySelector('.tt-goal-ed'); if (ed2) box.insertBefore(pu, ed2); else box.appendChild(pu);
}
}
function openGoalEd(box) {
if (box.querySelector('.tt-goal-ed')) return;
goalEdOpen = true;
var g = readGoal(), prem = goalPrem(), draft = { all: g.all, labels: Object.assign({}, g.labels) }, pjIn = [];
goalEv('goal_open', { member: prem ? 'premium' : 'free' });
var ed = mk('div', 'tt-goal-ed'); ed.setAttribute('role', 'group'); ed.setAttribute('aria-label', GL.title);
ed.appendChild(mk('strong', 'tt-goal-h', GL.title));
ed.appendChild(mk('span', 'tt-goal-sub', GL.allL));
var chips = mk('div', 'tt-goal-chips');
var cust = document.createElement('input'); cust.type = 'number'; cust.min = '1'; cust.max = '1440'; cust.step = '5'; cust.inputMode = 'numeric'; cust.className = 'tt-goal-num'; cust.placeholder = GL.custom; cust.setAttribute('aria-label', GL.custom);
function paintChips() { [].forEach.call(chips.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-m') === draft.all)); }); }
[0, 30, 60, 120, 180, 240, 360].forEach(function (m) {
var b = mk('button', 'tt-goal-chip', m ? fmtDur(m * 60) : GL.none); b.type = 'button'; b.setAttribute('data-m', m);
b.addEventListener('click', function () { draft.all = m; cust.value = ''; paintChips(); });
chips.appendChild(b);
});
if (draft.all && [0, 30, 60, 120, 180, 240, 360].indexOf(draft.all) < 0) cust.value = draft.all;
cust.addEventListener('input', function () { var v = parseInt(cust.value, 10); if (v > 0 && v <= 1440) { draft.all = v; paintChips(); } });
chips.appendChild(cust);
ed.appendChild(chips); paintChips();
// ラベルごと
ed.appendChild(mk('strong', 'tt-goal-h2', GL.labT));
if (prem) {
var list = mk('div', 'tt-goal-llist');
function paintL() {
list.textContent = '';
Object.keys(draft.labels).forEach(function (l) {
if (lblHid(l)) return; // アーカイブ中（目標は消さない）
var it = mk('div', 'tt-goal-li');
var dot = mk('span', 'tt-goal-dot'); dot.style.background = labelColor(l); it.appendChild(dot);
it.appendChild(mk('span', 'tt-goal-ln', l));
var n = document.createElement('input'); n.type = 'number'; n.min = '1'; n.max = '1440'; n.step = '5'; n.inputMode = 'numeric'; n.className = 'tt-goal-num'; n.value = draft.labels[l]; n.setAttribute('aria-label', l + ' (' + GL.min + ')');
n.addEventListener('input', function () { var v = parseInt(n.value, 10); if (v > 0 && v <= 1440) draft.labels[l] = v; });
it.appendChild(n); it.appendChild(mk('span', 'tt-goal-u', GL.min));
var x = mk('button', 'tt-goal-x', '×'); x.type = 'button'; x.setAttribute('aria-label', GL.rm(l)); x.addEventListener('click', function () { delete draft.labels[l]; paintL(); });
it.appendChild(x);
list.appendChild(it);
});
}
paintL(); ed.appendChild(list);
var addRow = mk('div', 'tt-goal-add');
var li = document.createElement('input'); li.type = 'text'; li.maxLength = 30; li.className = 'tt-goal-lab'; li.placeholder = GL.labPh; li.setAttribute('aria-label', GL.labPh); li.setAttribute('list', 'tt-labels');
var ln = document.createElement('input'); ln.type = 'number'; ln.min = '1'; ln.max = '1440'; ln.step = '5'; ln.value = '60'; ln.inputMode = 'numeric'; ln.className = 'tt-goal-num'; ln.setAttribute('aria-label', GL.min);
var ab = mk('button', 'tt-goal-chip', GL.add); ab.type = 'button';
ab.addEventListener('click', function () { var l = li.value.trim().slice(0, 30), v = parseInt(ln.value, 10); if (!l || !(v > 0 && v <= 1440) || Object.keys(draft.labels).length >= 20) return; draft.labels[l] = v; li.value = ''; paintL(); });
addRow.appendChild(li); addRow.appendChild(ln); addRow.appendChild(mk('span', 'tt-goal-u', GL.min)); addRow.appendChild(ab);
ed.appendChild(addRow);
ed.appendChild(mk('span', 'tt-goal-sub', GL.labNote));
// 12/31: プロジェクトごと（1週間）
ed.appendChild(mk('strong', 'tt-goal-h2', GL.pjT));
var PJ = window.__ttPj, plist = PJ ? PJ.list() : [];
if (PJ && PJ.goals() && plist.length) {
var pg = PJ.goals(), pl = mk('div', 'tt-goal-llist');
plist.forEach(function (p) {
var it = mk('div', 'tt-goal-li tt-goal-pji'), nm = mk('span', 'tt-goal-ln', p.name), lbs = PJ.labels(p.id);
nm.appendChild(mk('small', 'tt-goal-pl', lbs.length ? GL.labs + lbs.slice(0, 4).join(lang === 'ja' ? '・' : ', ') + (lbs.length > 4 ? ' +' + (lbs.length - 4) : '') : GL.noLab));
it.appendChild(nm);
var n = document.createElement('input'); n.type = 'number'; n.min = '0'; n.max = '168'; n.step = '0.5'; n.inputMode = 'decimal'; n.className = 'tt-goal-num'; n.placeholder = '0'; n.value = pg[p.id] ? String(Math.round(pg[p.id] / 60 * 100) / 100) : ''; n.setAttribute('aria-label', p.name + ' (' + GL.hr + ')');
it.appendChild(n); it.appendChild(mk('span', 'tt-goal-u', GL.hr));
pjIn.push([p.id, n]); pl.appendChild(it);
});
ed.appendChild(pl); ed.appendChild(mk('span', 'tt-goal-sub', GL.pjNote));
} else if (PJ && PJ.goals()) {
var np = mk('p', 'tt-goal-lock'); np.appendChild(mk('span', null, GL.noPj + ' '));
var na = document.createElement('a'); na.href = (document.getElementById('acct-link') || {}).href || '/account'; na.textContent = GL.mk; np.appendChild(na); ed.appendChild(np);
}
} else {
var lk = mk('p', 'tt-goal-lock'); lk.appendChild(mk('span', null, GL.lock + ' ' + GL.labNote + (lang === 'ja' ? '、' : ', ') + GL.exPj + ' '));
var a = document.createElement('a'); a.href = PRICING_URL + '#buy'; a.textContent = GL.see; a.addEventListener('click', function () { goalEv('goal_cta', {}); });
lk.appendChild(a); ed.appendChild(lk);
}
var bt = mk('div', 'tt-goal-btns');
var sv = mk('button', 'tt-goal-save', GL.save); sv.type = 'button';
var cl = mk('button', 'tt-goal-cancel', GL.close); cl.type = 'button';
sv.addEventListener('click', function () {
var ng = cleanGoal(prem ? draft : { all: draft.all, labels: g.labels });
try { localStorage.setItem(GOAL_KEY, JSON.stringify(ng)); } catch (e) {}
var np2 = null;
if (pjIn.length) { np2 = {}; pjIn.forEach(function (x) { var v = Number(String(x[1].value).replace(',', '.')); if (v > 0) np2[x[0]] = Math.min(10080, Math.max(1, Math.round(v * 60))); }); window.__ttPj.keep(np2); }
var pjWas = np2 ? JSON.stringify(window.__ttPj.goals()) : '';
if (window.__ttSaveGoal) { try { window.__ttSaveGoal(ng, np2).then(function (ok) { if (ok === false && typeof toast === 'function') toast(GL.err); else if (np2 && JSON.stringify(window.__ttPj.goals()) !== pjWas) goalEv('pj_goal_set', { n: Object.keys(np2).length, from: 'home' }); }, function () {}); } catch (e) {} }
goalEv('goal_set', { min: ng.all, labels: Object.keys(ng.labels).length });
goalPrev = null; goalPrevL = {};
closeEd();
});
cl.addEventListener('click', closeEd);
function closeEd() { goalEdOpen = false; ed.remove(); rerenderGoal(); }
bt.appendChild(sv); bt.appendChild(cl); ed.appendChild(bt);
box.appendChild(ed);
var first = chips.querySelector('[aria-pressed="true"]') || chips.querySelector('button'); if (first) first.focus();
}
function openData() { if (window.__ttOpenData) window.__ttOpenData('today'); }
// 11/18: ログイン前は、ログのカードの「見本」を出す（押すとログインへ）。名前・時刻は固定の例で、記録は何も読まない
var SAMPLE_L = lang === 'en' ? { tag: 'Example', cta: 'Sign in free and your own log appears here', aria: "Example of today's log. Sign in free", labs: ['Chores', 'Study', 'Break', 'Walk', 'Reading'] }
: lang === 'es' ? { tag: 'Ejemplo', cta: 'Inicia sesión gratis y tu registro aparecerá aquí', aria: 'Ejemplo del registro de hoy. Iniciar sesión gratis', labs: ['Tareas', 'Estudio', 'Descanso', 'Paseo', 'Lectura'] }
: { tag: '見本', cta: '無料ログインで、あなたのログがここに残ります', aria: '今日のログの見本。無料ログインへ', labs: ['家事', '勉強', '休憩', '散歩', '読書'] };
function renderSample() {
var runSec = document.getElementById('run');
if (!runSec || document.getElementById('tt-today')) return;
var d0 = new Date(); d0.setHours(0, 0, 0, 0); var t0 = d0.getTime(), H = 3600000, M = 60000, Lb = SAMPLE_L.labs;
var blocks = [
{ s: t0 + 7 * H, secs: 1800, label: Lb[0] }, { s: t0 + 9 * H, secs: 3000, label: Lb[1] }, { s: t0 + 9 * H + 50 * M, secs: 600, label: Lb[2], brk: true },
{ s: t0 + 10 * H, secs: 3000, label: Lb[1] }, { s: t0 + 13 * H, secs: 1500, label: Lb[3] }, { s: t0 + 15 * H, secs: 2700, label: Lb[4] }
];
var tot = 0; blocks.forEach(function (b) { if (!b.brk) tot += b.secs; });
var card = mk('div', 'tt-today sample'); card.id = 'tt-today';
var open = mk('a', 'tt-today-open'); open.href = (document.getElementById('acct-link') || {}).href || '/account';
card.appendChild(open);
var keep = lastTodaySt; renderTodayOpen(open, { today: tot, blocks: blocks }); lastTodaySt = keep;
open.setAttribute('aria-label', SAMPLE_L.aria);
var hd = open.querySelector('.tt-today-head'); if (hd) hd.insertBefore(mk('span', 'tt-today-tag', SAMPLE_L.tag), hd.querySelector('.tt-today-sum'));
var nw = open.querySelector('.tt-today-now, .tt-today-ring .nw'); if (nw) nw.remove();
var cta = mk('span', 'tt-today-cta', SAMPLE_L.cta + ' →'); open.appendChild(cta);
// 11/27: 見本にも目標のリング（ログインすると自分の目標を決められる）
var sg = mk('span', 'tt-goal-row tt-goal-sample'); sg.setAttribute('aria-hidden', 'true'); sg.appendChild(ringEl(83)); sg.appendChild(mk('span', 'tt-goal-t', GL.sample));
open.insertBefore(sg, cta);
var col = document.getElementById('tt-logcol');
if (!col) { col = document.createElement('section'); col.id = 'tt-logcol'; col.className = 'tt-logcol'; col.setAttribute('aria-label', TL.title); (document.getElementById('setup') || runSec).insertAdjacentElement('afterend', col); }
(function (r) { if (r && r.parentNode === col) col.insertBefore(card, r); else col.appendChild(card); })(document.getElementById('tt-stk')); document.documentElement.classList.add('tt-has-log');
open.addEventListener('click', function () { if (window.gtag) gtag('event', 'sample_log_click', {}); });
}
(function () {
var sg = false; try { sg = !!localStorage.getItem('sb-arsfocfjfwtlykfdkiea-auth-token'); } catch (e) {}
if (!sg && document.getElementById('setup')) renderSample();
})();
function svgIcon(d, cls) {
var NS = 'http://www.w3.org/2000/svg';
var s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls);
var p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.appendChild(p);
return s;
}
var lastTodaySt = null;
window.__ttOnLabelColors = function () {
if (lastTodaySt) { var o = document.querySelector('#tt-today .tt-today-open'); if (o) renderTodayOpen(o, lastTodaySt); }
var bx = document.querySelector('#tt-today .tt-count'); if (bx && window.__ttCount) { CU.key = ''; CU.force = true; renderCount(bx, window.__ttCount.state()); }
};
function renderTodayOpen(open, st) {
lastTodaySt = st;
var day0 = new Date(); day0.setHours(0, 0, 0, 0);
var t0 = day0.getTime(), t1 = t0 + 86400000, now = Date.now();
var bl = (st.blocks || []).filter(function (b) { return b && b.s + b.secs * 1000 > t0 && b.s < t1 && b.secs >= 1; })
.sort(function (a, b) { return a.s - b.s; });
// ラベルごとの作業の秒数 → 多い順に色（上位4つ）。休憩は斜線、5つ目以降は「ほか」
var tot = {};
bl.forEach(function (b) { if (!b.brk) tot[b.label] = (tot[b.label] || 0) + b.secs; });
var keys = Object.keys(tot).sort(function (a, b) { return tot[b] - tot[a]; });
// 11/15: 色はラベルの色（ボタン・1日の流れ・データと同じ）。5つ目以降は「ほか」の灰色
var cls = {}; keys.forEach(function (k, i) { cls[k] = i < 4 ? 'lc' : 'o'; });
open.textContent = '';
open.setAttribute('aria-label', TL.aria + ': ' + fmtDur(st.today || 0));
var head = mk('span', 'tt-today-head');
// 12/06: ドーナツ版の内訳ドーナツは、見出しではなく下のリングの場所に大きく出す
head.appendChild(mk('span', 'tt-today-t', TL.title));
head.appendChild(mk('span', 'tt-today-sum', TL.total(fmtDur(st.today || 0))));
open.appendChild(head);
if (!bl.length) { open.appendChild(mk('span', 'tt-today-empty', TL.empty)); return; }
// 12/06: 帯 → 24時間の時計型リング（0時が上・右回り）。右に凡例
open.classList.add('tt-ring');
var row = mk('span', 'tt-today-ringrow');
var wsum = 0; keys.forEach(function (k) { wsum += tot[k]; });
// 12/07: ドーナツ版もふつう版と同じ24時間リング（えりなさん）
{
var NS = 'http://www.w3.org/2000/svg', C = 70, R = 48;
var sv = function (n, at) { var e = document.createElementNS(NS, n); for (var k in at) e.setAttribute(k, at[k]); return e; };
var pt = function (deg, r) { var t = deg * Math.PI / 180; return (C + r * Math.sin(t)).toFixed(2) + ' ' + (C - r * Math.cos(t)).toFixed(2); };
var arc = function (d0, d1) { if (d1 - d0 >= 359.9) d1 = d0 + 359.9; return 'M' + pt(d0, R) + 'A' + R + ' ' + R + ' 0 ' + (d1 - d0 > 180 ? 1 : 0) + ' 1 ' + pt(d1, R); };
var svg = sv('svg', { viewBox: '0 0 140 140', 'class': 'tt-today-ring', 'aria-hidden': 'true' });
svg.appendChild(sv('circle', { cx: C, cy: C, r: R, 'class': 'trk' }));
bl.forEach(function (b) {
var s = Math.max(b.s, t0), e = Math.min(b.s + b.secs * 1000, t1);
if (e <= s) return;
var d0 = (s - t0) / 86400000 * 360, d1 = Math.max(d0 + 1.2, (e - t0) / 86400000 * 360);
var seg = sv('path', { d: arc(d0, d1), 'class': 'tt-today-seg ' + (b.brk ? 'b' : cls[b.label]) });
seg.__b = b;
if (!b.brk && cls[b.label] === 'lc') seg.style.stroke = labelColor(b.label);
svg.appendChild(seg);
});
[0, 6, 12, 18].forEach(function (h, i) { var q = pt(h * 15, 63).split(' '); var tx = sv('text', { x: q[0], y: q[1], 'class': 'hr' }); tx.textContent = TL.hours[i].replace(/時$/, ''); svg.appendChild(tx); });
if (now > t0 && now < t1) { var dg = (now - t0) / 86400000 * 360, p1 = pt(dg, 37).split(' '), p2 = pt(dg, 58).split(' '); svg.appendChild(sv('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], 'class': 'nw' })); }
var ct = sv('text', { x: C, y: C, 'class': 'sum' }); ct.textContent = fmtDur(st.today || 0); svg.appendChild(ct);
row.appendChild(svg);
// カーソルを合わせると「プロジェクト・ラベル・時間・メモ」（マウスのときだけ。タップはこれまでどおりデータを開く）
var tip = mk('span', 'tt-today-tip'); tip.hidden = true; tip.setAttribute('aria-hidden', 'true');
open.appendChild(tip);
svg.addEventListener('pointermove', function (ev) {
if (ev.pointerType !== 'mouse') return;
var sg = ev.target.closest && ev.target.closest('.tt-today-seg');
if (!sg || !sg.__b) { tip.hidden = true; return; }
var b = sg.__b, L = window.__ttLabels, nm = b.label || TL.noName;
var pj = (!b.brk && L && L.projectName) ? L.projectName(b.label) : '';
var note = st.notes && b.lid ? st.notes[b.lid] : '';
var ds = new Date(b.s), de = new Date(b.s + b.secs * 1000);
var hm2 = function (d) { return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
tip.textContent = '';
if (pj) tip.appendChild(mk('span', 'tt-tip-pj', pj));
var l1 = mk('span', 'tt-tip-l'); var dot = mk('i', 'tt-tip-c'); dot.style.background = b.brk ? '#bbb' : labelColor(b.label); l1.append(dot, mk('b', null, nm)); tip.appendChild(l1);
tip.appendChild(mk('span', 'tt-tip-t', hm2(ds) + '–' + hm2(de) + '（' + fmtDur(b.secs) + '）'));
if (note) tip.appendChild(mk('span', 'tt-tip-n', '📝 ' + note));
tip.hidden = false;
var r = open.getBoundingClientRect(), ow = open.clientWidth, tw = tip.offsetWidth;
tip.style.left = Math.max(4, Math.min(ow - tw - 4, ev.clientX - r.left + 12)) + 'px';
tip.style.top = (ev.clientY - r.top + 14) + 'px';
});
svg.addEventListener('pointerleave', function () { tip.hidden = true; });
}
open.appendChild(row);
var lg = mk('span', 'tt-today-legend');
var other = 0;
keys.forEach(function (k, i) {
if (i >= 4) { other += tot[k]; return; }
var it = mk('span', 'tt-today-item');
var dt = mk('span', 'tt-today-dot lc'); dt.style.background = labelColor(k); it.appendChild(dt);
it.appendChild(mk('span', 'tt-today-name', k || TL.noName));
it.appendChild(mk('span', 'tt-today-v', fmtDur(tot[k])));
lg.appendChild(it);
});
if (other) { var it2 = mk('span', 'tt-today-item'); it2.appendChild(mk('span', 'tt-today-dot o')); it2.appendChild(mk('span', 'tt-today-name', TL.others)); it2.appendChild(mk('span', 'tt-today-v', fmtDur(other))); lg.appendChild(it2); }
if (lg.childNodes.length) row.appendChild(lg);
}

/* ---- 1タップのカウントアップ（ログイン中。中身は sync.js の window.__ttCount） ---- */
// 11/15: アイコンは Microsoft Fluent Emoji（MIT）の単色版。ボタンの上ではラベルの色の丸に白抜きで出す（/emoji/*.svg）
var ICAT = [
['life', ['house', 'broom', 'basket', 'bathtub', 'sponge', 'bed', 'sleeping_face', 'crescent_moon', 'shopping_cart', 'automobile', 'train', 'bicycle', 'dog_face', 'potted_plant', 'pill', 'mobile_phone', 'television', 'red_heart']],
['study', ['open_book', 'books', 'pencil', 'memo', 'graduation_cap', 'light_bulb', 'globe_with_meridians', 'microscope', 'abacus', 'speaking_head']],
['move', ['person_walking', 'person_running', 'person_in_lotus_position', 'flexed_biceps', 'person_biking', 'person_swimming', 'soccer_ball', 'person_cartwheeling']],
['work', ['laptop', 'briefcase', 'spiral_calendar', 'envelope', 'telephone_receiver', 'bar_chart', 'artist_palette', 'musical_note', 'video_game', 'camera']],
['kids', ['baby', 'baby_bottle', 'child', 'teddy_bear', 'backpack', 'balloon', 'kite', 'crayon']],
['food', ['cooking', 'rice_ball', 'fork_and_knife_with_plate', 'bento_box', 'steaming_bowl', 'green_salad', 'hot_beverage', 'shortcake']]
];
var ICAT_L = LANG === 'en' ? { life: 'Home & life', study: 'Study', move: 'Exercise', work: 'Work & hobbies', kids: 'Kids', food: 'Food' }
: LANG === 'es' ? { life: 'Casa y vida', study: 'Estudio', move: 'Ejercicio', work: 'Trabajo y ocio', kids: 'Niños', food: 'Comida' }
: { life: 'くらし', study: 'まなび', move: 'うんどう', work: 'しごと・しゅみ', kids: 'こども', food: 'たべもの' };
var IC_JA = { house: '家', broom: 'そうじ', basket: '洗濯', bathtub: 'お風呂', sponge: '洗い物', bed: 'ベッド', sleeping_face: '睡眠', crescent_moon: '夜', shopping_cart: '買い物', automobile: '車', train: '電車', bicycle: '自転車', dog_face: 'ペット', potted_plant: '植物', pill: '薬', mobile_phone: 'スマホ', television: 'テレビ', red_heart: 'ハート',
open_book: '本', books: '勉強', pencil: '書く', memo: 'メモ', graduation_cap: '学校', light_bulb: 'アイデア', globe_with_meridians: '語学', microscope: '研究', abacus: '計算', speaking_head: '話す',
person_walking: '散歩', person_running: 'ランニング', person_in_lotus_position: 'ヨガ', flexed_biceps: '筋トレ', person_biking: 'サイクリング', person_swimming: '水泳', soccer_ball: 'スポーツ', person_cartwheeling: 'ストレッチ',
laptop: 'パソコン', briefcase: '仕事', spiral_calendar: '予定', envelope: 'メール', telephone_receiver: '電話', bar_chart: '分析', artist_palette: '絵', musical_note: '音楽', video_game: 'ゲーム', camera: '写真',
baby: '赤ちゃん', baby_bottle: 'ミルク', child: '子ども', teddy_bear: '遊び', backpack: '登園・通学', balloon: 'おでかけ', kite: '外遊び', crayon: 'おえかき',
cooking: '料理', rice_ball: 'ごはん', fork_and_knife_with_plate: '食事', bento_box: 'お弁当', steaming_bowl: '麺', green_salad: 'サラダ', hot_beverage: 'お茶', shortcake: 'おやつ' };
function icName(k) { return LANG === 'ja' ? (IC_JA[k] || k) : k.replace(/_/g, ' '); }
var CU = { editing: false, form: null, icon: 'person_walking', color: null, key: '' };
var tick = null;
function stopTicker() { clearInterval(tick); tick = null; }
function clock(sec) { sec = Math.floor(sec); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s; }
function countRun(cs) {
if (!cs.run) return null;
var run = mk('div', 'tt-crun'); run.setAttribute('role', 'status');
var ic = mk('span', 'tt-crun-ic'); ic.appendChild(emojiIcon(cs.run.icon));
run.style.background = labelColor(cs.run.label); if (labelLight(cs.run.label)) run.classList.add('lt');
run.appendChild(ic);
run.appendChild(mk('span', 'tt-crun-n', cs.run.label));
var tt = mk('span', 'tt-crun-t', clock((Date.now() - cs.run.start) / 1000));
run.appendChild(tt);
var stop = mk('button', 'tt-crun-stop', TL.cStop); stop.type = 'button';
stop.addEventListener('click', function () { window.__ttCount.stop(); });
run.appendChild(stop);
var start = cs.run.start;
function each() {
var sec = Math.min(43200, (Date.now() - start) / 1000);
tt.textContent = clock(sec);
runBar(cs.run, sec);
if (sec >= LONG_SEC && !run.querySelector('.tt-crun-ask') && !longOk(start)) run.appendChild(longAsk(start));
}
each();
tick = setInterval(function () { if (!document.body.contains(tt)) { stopTicker(); return; } each(); }, 1000);
return run;
}
// 11/20: 3時間をこえたら「まだ続けていますか？」。続ける／終わった時刻で止める／いま止める
var LONG_SEC = 3 * 3600;
var LONG_L = lang === 'en' ? { q: function (d) { return 'Still going? It has been running for ' + d + '.'; }, keep: 'Keep going', end: 'Ended at', stopAt: 'Stop at this time', bar: 'Recording' }
: lang === 'es' ? { q: function (d) { return '¿Sigues? Lleva ' + d + ' en marcha.'; }, keep: 'Seguir', end: 'Terminó a las', stopAt: 'Detener a esta hora', bar: 'Registrando' }
: { q: function (d) { return d + ' 計っています。まだ続けていますか？'; }, keep: '続ける', end: '終わった時刻', stopAt: 'この時刻で止める', bar: '記録中' };
function longOk(start) { try { return sessionStorage.getItem('tt-long-ok') === String(start); } catch (e) { return false; } }
function hmDur(sec) { var m = Math.floor(sec / 60), h = Math.floor(m / 60); return lang === 'ja' ? (h ? h + '時間' : '') + (m % 60) + '分' : (h ? h + 'h ' : '') + (m % 60) + 'm'; }
function longAsk(start) {
var box = mk('div', 'tt-crun-ask');
box.appendChild(mk('p', 'tt-crun-q', LONG_L.q(hmDur((Date.now() - start) / 1000))));
var row = mk('div', 'tt-crun-ar');
var keep = mk('button', 'tt-crun-b', LONG_L.keep); keep.type = 'button';
keep.addEventListener('click', function () { try { sessionStorage.setItem('tt-long-ok', String(start)); } catch (e) {} box.remove(); });
var lab = mk('label', 'tt-crun-el'); lab.appendChild(mk('span', null, LONG_L.end));
var inp = document.createElement('input'); inp.type = 'time'; inp.step = '60';
var d0 = new Date(Math.min(Date.now(), start + 3600e3)); inp.value = String(d0.getHours()).padStart(2, '0') + ':' + String(d0.getMinutes()).padStart(2, '0');
lab.appendChild(inp);
var at = mk('button', 'tt-crun-b pri', LONG_L.stopAt); at.type = 'button';
at.addEventListener('click', function () {
var m = /^(\d{1,2}):(\d{2})/.exec(inp.value || ''); if (!m) return;
var d = new Date(); d.setHours(Number(m[1]), Number(m[2]), 0, 0);
while (d.getTime() > Date.now() + 60000) d.setDate(d.getDate() - 1); // 今より後なら前の日
if (d.getTime() < start) d = new Date(start + 60000);
if (window.__ttCount.stopAt) window.__ttCount.stopAt(d.getTime()); else window.__ttCount.stop();
});
row.appendChild(keep); row.appendChild(lab); row.appendChild(at);
box.appendChild(row);
return box;
}
// 11/20: 計っている間は、カードが見えないとき画面の下に細い帯（押すとカードへ、■で止める）
var RB = null;
function runBar(r, sec) {
if (RB) RB.__on = !!r;
if (!r) { if (RB) RB.hidden = true; return; }
if (!RB) {
RB = mk('div', 'tt-runbar'); RB.hidden = true; RB.__on = true;
var go = mk('button', 'tt-runbar-go'); go.type = 'button';
go.addEventListener('click', function () { var c = document.querySelector('.tt-crun'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
var st = mk('button', 'tt-runbar-stop', '■'); st.type = 'button'; st.setAttribute('aria-label', TL.cStop);
st.addEventListener('click', function () { window.__ttCount.stop(); });
RB.appendChild(go); RB.appendChild(st);
document.body.appendChild(RB);
}
var go2 = RB.firstChild;
go2.textContent = ''; go2.appendChild(mk('span', 'tt-runbar-dot')); go2.appendChild(mk('span', 'tt-runbar-n', r.label)); go2.appendChild(mk('span', 'tt-runbar-t', clock(sec)));
go2.setAttribute('aria-label', LONG_L.bar + ' ' + r.label + ' ' + clock(sec));
RB.style.setProperty('--lc', labelColor(r.label));
rbPlace();
}
// カードが画面より上に流れていったときだけ出す（下にあってまだ見えていないときは出さない＝再生ボタンにかぶらない）
function rbPlace() {
if (!RB) return;
var card = document.querySelector('.tt-crun');
var above = !!card && card.getBoundingClientRect().bottom < 0;
RB.hidden = !RB.__on || !above || document.body.classList.contains('focus-mode');
}
window.addEventListener('scroll', rbPlace, { passive: true });
function renderCount(box, cs) {
if (!cs || !cs.run) runBar(null);
if (!cs || !window.__ttCount) { box.hidden = true; stopTicker(); return; }
box.hidden = false;
var key = JSON.stringify([cs.btns, cs.run && cs.run.id, cs.run && cs.run.start, cs.max, CU.editing, CU.form, window.__ttLC || null, window.__ttLS || null, palIdx()]);
// 入力中は作り直さない（11/18: ただし「いま計っているもの」だけは差し替える＝編集中でも止められる）
if (CU.form && box.querySelector('.tt-cform') && !CU.force) {
var rk0 = JSON.stringify([cs.run && cs.run.id, cs.run && cs.run.start]);
if (rk0 !== CU.rk) {
CU.rk = rk0; stopTicker();
var old = box.querySelector('.tt-crun'), nr = countRun(cs);
if (old) { if (nr) old.replaceWith(nr); else old.remove(); } else if (nr) box.insertBefore(nr, box.firstChild);
}
return;
}
CU.force = false;
if (key === CU.key && box.childNodes.length) return;
CU.key = key;
CU.rk = JSON.stringify([cs.run && cs.run.id, cs.run && cs.run.start]);
box.textContent = '';
// いま計っているもの
stopTicker();
var runEl = countRun(cs); if (runEl) box.appendChild(runEl);
var row = mk('div', 'tt-crow');
cs.btns.forEach(function (b) {
var on = cs.run && cs.run.id === b.id;
var btn = mk('button', 'tt-cbtn' + (on ? ' on' : '') + (CU.editing ? ' edit' : '')); btn.type = 'button'; btn.__id = b.id;
btn.setAttribute('aria-pressed', on ? 'true' : 'false');
btn.setAttribute('aria-label', CU.editing ? TL.cEditOf(b.label) : (on ? TL.cStopOf(b.label) : TL.cStartOf(b.label)));
var c = mk('span', 'tt-cbtn-c'); c.appendChild(emojiIcon(b.icon));
c.style.background = labelColor(b.label); if (labelLight(b.label)) c.classList.add('lt');
btn.appendChild(c);
btn.appendChild(mk('span', 'tt-cbtn-l', b.label));
btn.addEventListener('click', function () {
if (CU.editing) { CU.form = b.id; CU.icon = b.icon; CU.color = null; CU.key = ''; CU.force = true; renderCount(box, window.__ttCount.state()); return; }
var nowRun = window.__ttCount.state().run;
var resumeT = (!(nowRun && nowRun.id === b.id) && window.__ttOneBeforeCount) ? window.__ttOneBeforeCount(b.label) : null;
window.__ttCount.start(b.id);
if (resumeT && window.__ttOneUndo) window.__ttOneUndo(ONE_L.paused(b.label), function () { if (window.__ttCount.cancel) window.__ttCount.cancel(); else window.__ttCount.stop(); resumeT(); });
});
if (CU.editing) {
// 11/15: 並び替え（‹ ›）。押すとすぐ保存
var cell = mk('div', 'tt-ccell'); cell.appendChild(btn);
var mv = mk('div', 'tt-cmove');
[-1, 1].forEach(function (d) {
var mb = mk('button', 'tt-cmove-b', d < 0 ? '‹' : '›'); mb.type = 'button';
mb.setAttribute('aria-label', d < 0 ? TL.cLeft(b.label) : TL.cRight(b.label));
var idx = cs.btns.indexOf(b), to = idx + d;
if (to < 0 || to >= cs.btns.length) mb.disabled = true;
mb.addEventListener('click', function () {
var list = window.__ttCount.state().btns.slice(), k = list.findIndex(function (x) { return x.id === b.id; }), t2 = k + d;
if (k < 0 || t2 < 0 || t2 >= list.length) return;
var tmp = list[k]; list[k] = list[t2]; list[t2] = tmp;
window.__ttCount.save(list).then(function () {
CU.key = ''; CU.force = true; renderCount(box, window.__ttCount.state());
var f = box.querySelectorAll('.tt-cmove-b')[t2 * 2 + (d < 0 ? 0 : 1)]; if (f && !f.disabled) f.focus();
});
if (window.gtag) gtag('event', 'count_reorder', {});
});
mv.appendChild(mb);
});
cell.appendChild(mv);
row.appendChild(cell);
} else row.appendChild(btn);
});
var full = cs.btns.length >= cs.max;
var add = mk('button', 'tt-cbtn add'); add.type = 'button'; add.setAttribute('aria-label', TL.cAdd);
var ac = mk('span', 'tt-cbtn-c'); ac.appendChild(svgIcon('M12 5v14M5 12h14')); add.appendChild(ac);
add.appendChild(mk('span', 'tt-cbtn-l', TL.cAddShort));
add.addEventListener('click', function () {
if (full) { CU.form = 'limit'; window.__ttCount.limitHit(); }
else { CU.form = 'new'; CU.icon = 'person_walking'; CU.color = null; }
CU.key = ''; CU.force = true; renderCount(box, window.__ttCount.state());
});
if (!CU.editing) row.appendChild(add);
box.appendChild(row);
if (!cs.btns.length && !CU.form) box.appendChild(mk('p', 'tt-cnote', TL.cEmpty));
if (!CU.form && !CU.editing && window.__ttCount.manual) {
// 11/16: ホームから「あとから記録」
var ml = mk('button', 'tt-clater', '＋ ' + TL.mLater); ml.type = 'button';
ml.addEventListener('click', function () { CU.form = 'manual'; CU.key = ''; CU.force = true; renderCount(box, window.__ttCount.state()); });
box.appendChild(ml);
}
if (cs.btns.length && !CU.form) {
var ed = mk('button', 'tt-cedit', CU.editing ? TL.cDone : TL.cEdit); ed.type = 'button';
ed.addEventListener('click', function () { CU.editing = !CU.editing; CU.key = ''; CU.force = true; renderCount(box, window.__ttCount.state()); });
box.appendChild(ed);
}
if (CU.form === 'limit') {
var lim = mk('div', 'tt-cform');
lim.appendChild(mk('p', 'tt-cnote', TL.cLimit(cs.max)));
var la = mk('a', 'tt-cplans', TL.cPlans); la.href = PRICING_URL; lim.appendChild(la);
var lc = mk('button', 'tt-cbtn2', TL.cClose); lc.type = 'button';
lc.addEventListener('click', function () { CU.form = null; CU.key = ''; CU.force = true; renderCount(box, window.__ttCount.state()); });
lim.appendChild(lc);
box.appendChild(lim);
} else if (CU.form === 'manual') {
box.appendChild(manualForm(box, cs));
} else if (CU.form) {
box.appendChild(countForm(box, cs));
}
}
function manualForm(box, cs, opt) {
var f = mk('div', 'tt-cform tt-mform'); f.setAttribute('role', 'group'); f.setAttribute('aria-label', TL.mTitle);
f.appendChild(mk('p', 'tt-mform-t', TL.mTitle));
var idn = 'tt-mname-' + Date.now();
var lab = mk('label', 'tt-cform-l', TL.mWhat); lab.htmlFor = idn; f.appendChild(lab);
var inp = mk('input', 'tt-cform-in'); inp.id = idn; inp.type = 'text'; inp.maxLength = 20; inp.autocomplete = 'off'; inp.placeholder = TL.cPh;
f.appendChild(inp);
var seen = {}, opts = [];
cs.btns.forEach(function (b) { if (!seen[b.label]) { seen[b.label] = 1; opts.push(b.label); } });
(window.__ttCount.labels ? window.__ttCount.labels() : []).forEach(function (l) { l = String(l).slice(0, 20); if (l && !seen[l]) { seen[l] = 1; opts.push(l); } });
if (opts.length) {
var lw = mk('div', 'tt-clabs');
opts.slice(0, 12).forEach(function (l) {
var c = mk('button', 'tt-clab', l); c.type = 'button';
c.addEventListener('click', function () { inp.value = l; lw.querySelectorAll('.tt-clab').forEach(function (x) { x.classList.toggle('on', x === c); }); });
lw.appendChild(c);
});
f.appendChild(lw);
}
// いつ
var now = new Date(), dayOff = 0, lenMin = 30;
var st0 = new Date(now.getTime() - lenMin * 60000); st0.setMinutes(Math.floor(st0.getMinutes() / 5) * 5, 0, 0);
if (st0.getDate() !== now.getDate()) { st0 = new Date(now); st0.setHours(0, 0, 0, 0); }
f.appendChild(mk('span', 'tt-cform-l', TL.mWhen));
var whenRow = mk('div', 'tt-mform-when');
var seg = mk('div', 'tt-mseg'); seg.setAttribute('role', 'group');
// 11/17: 「日付を選ぶ」で3日以上前（プレミアムだけ、1年前まで）
var dIn = mk('input', 'tt-cform-in tt-mdate'); dIn.type = 'date'; dIn.hidden = true; dIn.setAttribute('aria-label', TL.mPick);
(function () { var t = new Date(), mx = new Date(t), mn = new Date(t); mx.setDate(t.getDate() - 2); mn.setDate(t.getDate() - 365);
function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
dIn.max = ymd(mx); dIn.min = ymd(mn); dIn.value = ymd(mx); })();
var premMsg = mk('p', 'tt-cnote tt-mprem'); premMsg.hidden = true;
[[0, TL.mToday], [1, TL.mYest], ['pick', (window.__ttPremium ? '' : '🔒 ') + TL.mPick]].forEach(function (d) {
var b = mk('button', 'tt-mseg-b' + (d[0] === 0 ? ' on' : ''), d[1]); b.type = 'button'; b.setAttribute('aria-pressed', d[0] === 0 ? 'true' : 'false');
b.addEventListener('click', function () {
if (d[0] === 'pick' && !window.__ttPremium) {
premMsg.textContent = ''; premMsg.append(TL.mPrem + ' ');
var a = mk('a', '', TL.mPlans); a.href = '/account?l=' + LANG + '#acct-plans'; a.addEventListener('click', function () { try { gtag('event', 'data_see_plans', { view: 'manual', from: 'pick' }); } catch (e) {} });
premMsg.appendChild(a); premMsg.hidden = false;
try { gtag('event', 'data_locked', { period: 'manual' }); } catch (e) {}
return;
}
dayOff = d[0]; premMsg.hidden = true; dIn.hidden = d[0] !== 'pick';
seg.querySelectorAll('.tt-mseg-b').forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); }); upd(); });
seg.appendChild(b);
});
dIn.addEventListener('input', function () { upd(); });
var tm = mk('input', 'tt-cform-in tt-mtime'); tm.type = 'time'; tm.step = 60;
tm.value = String(st0.getHours()).padStart(2, '0') + ':' + String(st0.getMinutes()).padStart(2, '0');
tm.setAttribute('aria-label', TL.mWhen);
whenRow.append(seg, dIn, tm); f.appendChild(whenRow); f.appendChild(premMsg);
// 長さ
f.appendChild(mk('span', 'tt-cform-l', TL.mLen));
var lens = mk('div', 'tt-clabs');
function lenTxt(m) { return m >= 60 ? (Math.floor(m / 60) + TL.mH + (m % 60 ? (m % 60) + TL.mMin : '')) : m + TL.mMin; }
var mins = mk('input', 'tt-cform-in tt-mmin'); mins.type = 'number'; mins.min = '1'; mins.max = '720'; mins.step = '1'; mins.value = String(lenMin); mins.inputMode = 'numeric';
[15, 30, 45, 60, 90, 120].forEach(function (m) {
var c = mk('button', 'tt-clab' + (m === lenMin ? ' on' : ''), lenTxt(m)); c.type = 'button';
c.addEventListener('click', function () { mins.value = String(m); lens.querySelectorAll('.tt-clab').forEach(function (x) { x.classList.toggle('on', x === c); }); upd(); });
lens.appendChild(c);
});
f.appendChild(lens);
var minRow = mk('div', 'tt-mform-min'); minRow.append(mins, mk('span', '', TL.mMin));
var prev = mk('span', 'tt-mprev'); prev.setAttribute('aria-live', 'polite');
minRow.appendChild(prev);
f.appendChild(minRow);
f.appendChild(mk('p', 'tt-cnote', window.__ttPremium ? TL.mPremNote : TL.mNote));
function startMs() {
var mm = /^(\d{1,2}):(\d{2})$/.exec(tm.value || ''); if (!mm) return NaN;
var d = new Date();
if (dayOff === 'pick') { var dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dIn.value || ''); if (!dm) return NaN; d = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3])); }
else d.setDate(d.getDate() - dayOff);
d.setHours(Number(mm[1]), Number(mm[2]), 0, 0);
return d.getTime();
}
function hm(t) { var d = new Date(t); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
function upd() {
var s0 = startMs(), m = Math.round(Number(mins.value));
prev.textContent = isFinite(s0) && m > 0 ? hm(s0) + '〜' + hm(s0 + m * 60000) : '';
lens.querySelectorAll('.tt-clab').forEach(function (x, i) { x.classList.toggle('on', [15, 30, 45, 60, 90, 120][i] === m); });
}
tm.addEventListener('input', upd); mins.addEventListener('input', upd); upd();
var msg = mk('p', 'tt-cnote tt-merr'); msg.setAttribute('role', 'status');
var acts = mk('div', 'tt-cform-a');
var ok = mk('button', 'tt-cbtn2 pri', TL.cSave); ok.type = 'button';
var cancel = mk('button', 'tt-cbtn2', TL.cCancel); cancel.type = 'button';
function close(saved) { if (opt && opt.onClose) { opt.onClose(!!saved); return; } CU.form = null; CU.key = ''; CU.force = true; renderCount(box, window.__ttCount.state()); }
cancel.addEventListener('click', function () { close(false); });
ok.addEventListener('click', function () {
var v = inp.value.trim(), s0 = startMs(), m = Math.round(Number(mins.value));
if (!v || !isFinite(s0)) { msg.textContent = TL.mErr.bad; return; }
ok.disabled = true; msg.textContent = '';
window.__ttCount.manual({ label: v, start: s0, secs: m * 60 }).then(function (r) {
if (!r || !r.ok) { msg.textContent = TL.mErr[(r && r.why) || 'net'] || TL.mErr.net; ok.disabled = false; return; }
close(true);
if (window.__ttOneUndo) window.__ttOneUndo(TL.mSaved(v, hm(s0), hm(s0 + m * 60000)), null);
});
});
acts.append(ok, cancel);
f.append(msg, acts);
setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (e) {} }, 0);
return f;
}
// 11/17: データの窓（ログ）からも「あとから記録」
window.__ttManualForm = function (container, onClose) {
if (!window.__ttCount) return null;
var f = manualForm(container, window.__ttCount.state(), { onClose: onClose });
container.appendChild(f); return f;
};
// 11/17: 終わった記録に「ひとことメモ」（今日のログの上に小さく出す。閉じれば消える）
// 12/11: タイマーの記録（最後まで終わった・途中で止めた）は、タイマーのすぐ下に出す（ログの列は画面の外のことが多いため）
var NOTE_L = LANG === 'en' ? { q: 'Add a note to the record you just finished?', qDone: 'Nice work! Add a note?', qStop: 'Add a note to what you did so far?', ph: 'e.g. finished chapter 3', save: 'Save', no: 'Close', ok: 'Note saved', err: 'Could not save the note.', min: function (m) { return m + ' min'; } }
: LANG === 'es' ? { q: '¿Añadir una nota a este registro?', qDone: '¡Buen trabajo! ¿Añadir una nota?', qStop: '¿Añadir una nota a lo que hiciste?', ph: 'p. ej. terminé el capítulo 3', save: 'Guardar', no: 'Cerrar', ok: 'Nota guardada', err: 'No se pudo guardar la nota.', min: function (m) { return m + ' min'; } }
: { q: '先ほどの記録にひとことメモ', qDone: 'おつかれさま！ひとことメモを残す', qStop: '途中までの記録にひとことメモ', ph: '例：3章まで終わった', save: '保存', no: '閉じる', ok: 'メモを保存しました', err: 'メモを保存できませんでした', min: function (m) { return m + '分'; } };
window.addEventListener('tt-log-ended', function (e) {
var d = e.detail || {}; if (!d.id || !window.__ttSetNote) return;
var isTimer = d.kind === 'timer';
var runCtl = isTimer ? document.querySelector('#run .run-controls') : null;
var col = document.getElementById('tt-logcol');
if (!runCtl && !col) return;
var old = document.getElementById('tt-note'); if (old) old.remove();
var q = isTimer ? (d.done ? NOTE_L.qDone : NOTE_L.qStop) : NOTE_L.q;
var f = mk('form', 'tt-note' + (runCtl ? ' tt-note-run' : '')); f.id = 'tt-note'; f.setAttribute('aria-label', q);
var sub = [];
if (d.label) sub.push(String(d.label).slice(0, 20));
if (isTimer && d.secs) sub.push(NOTE_L.min(Math.max(1, Math.round(d.secs / 60))));
var head = mk('p', 'tt-note-t', q + (sub.length ? (LANG === 'ja' ? '（' + sub.join('・') + '）' : ' (' + sub.join(' · ') + ')') : ''));
var inp = mk('input', 'tt-cform-in'); inp.type = 'text'; inp.maxLength = 200; inp.placeholder = NOTE_L.ph; inp.autocomplete = 'off'; inp.setAttribute('aria-label', NOTE_L.q);
var ok = mk('button', 'tt-cbtn2 pri', NOTE_L.save); ok.type = 'submit';
var no = mk('button', 'tt-cbtn2', NOTE_L.no); no.type = 'button';
var msg = mk('p', 'tt-cnote'); msg.setAttribute('role', 'status');
var row = mk('div', 'tt-note-r'); row.append(inp, ok, no);
f.append(head, row, msg);
no.addEventListener('click', function () { f.remove(); });
f.addEventListener('keydown', function (ev2) { if (ev2.key === 'Escape') f.remove(); });
f.addEventListener('submit', function (ev2) {
ev2.preventDefault(); var v = inp.value.trim(); if (!v) { f.remove(); return; }
ok.disabled = true;
window.__ttSetNote(d.id, v).then(function (good) {
if (!good) { ok.disabled = false; msg.textContent = NOTE_L.err; return; }
f.remove(); if (window.__ttOneUndo) window.__ttOneUndo(NOTE_L.ok, null);
});
});
if (runCtl) runCtl.insertAdjacentElement('afterend', f); else col.insertBefore(f, col.firstChild);
});
function countForm(box, cs) {
var editing = CU.form !== 'new';
var cur = editing ? cs.btns.filter(function (b) { return b.id === CU.form; })[0] : null;
if (editing && !cur) { CU.form = null; return mk('span'); }
var f = mk('div', 'tt-cform');
var lab = mk('label', 'tt-cform-l', TL.cName);
var inp = mk('input', 'tt-cform-in'); inp.type = 'text'; inp.maxLength = 20; inp.id = 'tt-cform-in'; inp.placeholder = TL.cPh; inp.autocomplete = 'off';
if (cur) inp.value = cur.label;
if (document.getElementById('tt-labels')) inp.setAttribute('list', 'tt-labels');
lab.htmlFor = 'tt-cform-in';
f.appendChild(lab); f.appendChild(inp);
// これまでのラベル（タイマーの区切り名・カウントアップ）から選べる。すでにボタンにあるものは出さない
var have = {}; cs.btns.forEach(function (b) { have[b.label] = 1; });
var labs = (window.__ttCount.labels ? window.__ttCount.labels() : []).map(function (l) { return l.slice(0, 20); })
.filter(function (l, i, a) { return l && !have[l] && a.indexOf(l) === i; }).slice(0, 8);
if (labs.length) {
var lw = mk('div', 'tt-clabs'); lw.setAttribute('role', 'group'); lw.setAttribute('aria-label', TL.cFromLabels);
lw.appendChild(mk('span', 'tt-clabs-t', TL.cFromLabels));
labs.forEach(function (l) {
var c = mk('button', 'tt-clab', l); c.type = 'button';
c.addEventListener('click', function () { inp.value = l; lw.querySelectorAll('.tt-clab').forEach(function (x) { x.classList.toggle('on', x === c); }); inp.dispatchEvent(new Event('input')); });
lw.appendChild(c);
});
f.appendChild(lw);
}
// 11/15: 色（ラベルに付く。同じラベルのタイマーの記録・1日の流れも同じ色になる）
f.appendChild(mk('span', 'tt-cform-l', LCOL_L.t));
var colW = colorPicker(CU.color != null ? CU.color : labelColorIdx(inp.value || (cur ? cur.label : '')), function (i) { CU.color = i; paintIcons(); });
f.appendChild(colW);
// 11/18: プロジェクト（ラベルに付く）
var LB = window.__ttLabels, pj0 = (LB && LB.project && cur) ? LB.project(cur.label) : '', pjSel = pj0;
if (LB && LB.picker) {
var pjl = mk('label', 'tt-cform-pj'); pjl.appendChild(mk('span', 'tt-cform-l', LBL.pj));
pjl.appendChild(LB.picker(pj0, function (id) { pjSel = id || ''; }, 'count'));
f.appendChild(pjl);
}
function curColor() { return LCOLORS[CU.color != null ? CU.color : labelColorIdx(inp.value.trim())]; }
inp.addEventListener('input', function () { if (CU.color == null) { colW.select(labelColorIdx(inp.value.trim())); paintIcons(); } });
f.appendChild(mk('span', 'tt-cform-l', TL.cIcon));
var ics = mk('div', 'tt-cform-icw');
var allIb = [];
function paintIcons() {
var c = curColor(), li = colorLight(CU.color != null ? CU.color : labelColorIdx(inp.value.trim()));
allIb.forEach(function (x) { x.style.setProperty('--lc', c); x.classList.toggle('lt', li); });
// 11/18: 上に並ぶボタンの丸も、選んだ色ですぐ見せる（保存前のプレビュー）
if (cur) box.querySelectorAll('.tt-cbtn').forEach(function (x) { if (x.__id !== cur.id) return; var cc = x.querySelector('.tt-cbtn-c'); if (cc) { cc.style.background = c; cc.classList.toggle('lt', li); } x.classList.add('sel'); });
}
ICAT.forEach(function (cat) {
ics.appendChild(mk('span', 'tt-cform-cat', ICAT_L[cat[0]]));
var g = mk('div', 'tt-cform-ic'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', ICAT_L[cat[0]]);
cat[1].forEach(function (k) {
var ib = mk('button', 'tt-cform-ib' + (CU.icon === k ? ' on' : '')); ib.type = 'button';
ib.setAttribute('aria-pressed', CU.icon === k ? 'true' : 'false'); ib.setAttribute('aria-label', icName(k)); ib.title = icName(k);
ib.appendChild(emojiIcon(k));
ib.addEventListener('click', function () {
CU.icon = k;
allIb.forEach(function (x) { var y = x === ib; x.classList.toggle('on', y); x.setAttribute('aria-pressed', y ? 'true' : 'false'); });
});
allIb.push(ib); g.appendChild(ib);
});
ics.appendChild(g);
});
paintIcons();
f.appendChild(ics);
var msg = mk('p', 'tt-cnote'); msg.setAttribute('role', 'status');
var acts = mk('div', 'tt-cform-a');
var ok = mk('button', 'tt-cbtn2 pri', TL.cSave); ok.type = 'button';
var cancel = mk('button', 'tt-cbtn2', TL.cCancel); cancel.type = 'button';
function close() { CU.form = null; CU.color = null; CU.key = ''; CU.force = true; renderCount(box, window.__ttCount.state()); }
cancel.addEventListener('click', close);
ok.addEventListener('click', function () {
var v = inp.value.trim();
if (!v) { inp.focus(); return; }
var list = window.__ttCount.state().btns;
if (cur) list = list.map(function (b) { return b.id === cur.id ? { id: b.id, label: v, icon: CU.icon } : b; });
else list.push({ id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), label: v, icon: CU.icon });
ok.disabled = true;
var colPick = CU.color;
window.__ttCount.save(list).then(function (r) {
if (r === false) { msg.textContent = TL.cErr; ok.disabled = false; return; }
// 色を選んでいたら、ラベルの色として保存（同じラベルの記録も同じ色に）
var lp = { name: v };
if (colPick != null && colPick !== labelColorIdx(v)) lp.color = colPick;
if (LB && LB.project && pjSel !== LB.project(v)) lp.project = pjSel || null;
if ((lp.color != null || 'project' in lp) && LB && LB.save) LB.save(lp);
CU.editing = false; CU.color = null; close();
});
});
inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ok.click(); } });
acts.appendChild(ok); acts.appendChild(cancel);
if (cur) {
var del = mk('button', 'tt-cbtn2 del', TL.cDel); del.type = 'button';
var armed = false;
del.addEventListener('click', function () {
if (!armed) { armed = true; del.textContent = TL.cDelSure; return; } // 2回押しで削除（確認ダイアログは使わない）
if (window.__ttCount.state().run && window.__ttCount.state().run.id === cur.id) window.__ttCount.stop();
window.__ttCount.save(window.__ttCount.state().btns.filter(function (b) { return b.id !== cur.id; })).then(function () { CU.editing = false; close(); });
});
acts.appendChild(del);
}
f.appendChild(acts); f.appendChild(msg);
setTimeout(function () { try { inp.focus({ preventScroll: false }); } catch (e) {} }, 0);
return f;
}
})();

/* ---------- リテンション: 最近の編成 / ホーム画面追加 / 再訪ヒント ---------- */
(function () {
var lang = document.documentElement.lang;
var L = (lang === 'en') ? {
recent: 'Recent', install: 'Add to home screen',
comeback: 'Add ' + (window.DT ? 'DonutTimer' : 'TimerTrain') + ' to your home screen to reopen it in one tap.',
bookmark: 'Bookmark this page (Ctrl/Cmd+D) so you can come back tomorrow.', dismiss: 'Close'
} : (lang === 'es') ? {
recent: 'Recientes', install: 'Añadir a la pantalla de inicio',
comeback: 'Añade ' + (window.DT ? 'DonutTimer' : 'TimerTrain') + ' a tu pantalla de inicio para volver con un toque.',
bookmark: 'Guarda esta página (Ctrl/Cmd+D) para volver mañana.', dismiss: 'Cerrar'
} : {
recent: '最近の編成', install: 'ホーム画面に追加',
comeback: 'ホーム画面に追加すると、次回ワンタップで開けます。',
bookmark: 'このページをブックマーク（Ctrl/Cmd+D）すると、また明日使えます。', dismiss: '閉じる'
};
var RECENTS_KEY = 'tt-recents';
var app = document.querySelector('.app');
var header = document.querySelector('.header');

function readRecents() { try { return JSON.parse(localStorage.getItem(RECENTS_KEY) || '[]'); } catch (e) { return []; } }
function writeRecents(a) { try { localStorage.setItem(RECENTS_KEY, JSON.stringify(a.slice(0, 6))); } catch (e) {} }
function curQuery() { try { return serialize(); } catch (e) { return ''; } }
function labelFor() {
try {
var names = state.timers.map(function (t) { return t.name || ''; }).filter(Boolean);
var lbl = names.slice(0, 3).join(' · ');
if (names.length > 3) lbl += '…';
var r = (state.repeat === Infinity) ? '∞' : ('×' + state.repeat);
return (lbl || 'Timer') + ' ' + r;
} catch (e) { return 'Timer'; }
}

// 開始時に「最近の編成」として記録
window.__ttOnStart = function () {
try {
var entry = { p: location.pathname, q: curQuery(), l: labelFor(), t: Date.now() };
if (!entry.q) return;
var list = readRecents().filter(function (e) { return !(e.p === entry.p && e.q === entry.q); });
list.unshift(entry);
writeRecents(list);
} catch (e) {}
};

// 「最近の編成」チップを表示（今と同一構成は除外）
function renderRecents() {
if (!app || !header) return;
var old = document.getElementById('tt-recents'); if (old) old.remove();
var cq = curQuery();
var list = readRecents().filter(function (e) { return !(e.p === location.pathname && e.q === cq); });
// ログイン中は「マイタイマー＋すぐ始める」の行の中に（11/13 v2）
var mr = document.querySelector('#tt-myrow .mr-rec');
if (mr) {
mr.textContent = '';
list.slice(0, 2).forEach(function (e) {
var a = document.createElement('a'); a.className = 'tt-chip mr-chip mr-r'; a.href = e.p + e.q;
a.textContent = e.l; a.title = L.recent + ': ' + e.l; a.setAttribute('aria-label', L.recent + ': ' + e.l);
mr.appendChild(a);
});
return;
}
if (!list.length) return;
var wrap = document.createElement('div'); wrap.id = 'tt-recents'; wrap.className = 'tt-recents';
var lab = document.createElement('span'); lab.className = 'tt-recents-label'; lab.textContent = L.recent; wrap.appendChild(lab);
list.slice(0, 2).forEach(function (e) {
var a = document.createElement('a'); a.className = 'tt-chip'; a.href = e.p + e.q; a.textContent = e.l; wrap.appendChild(a);
});
header.insertAdjacentElement('afterend', wrap);
}

// PWA: ホーム画面に追加
var deferred = null;
function isStandalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; }
function showInstallBtn() {
if (document.getElementById('tt-install') || isStandalone()) return;
try { if (localStorage.getItem('tt-install-dismissed') === '1') return; } catch (e) {}
var b = document.createElement('button'); b.id = 'tt-install'; b.type = 'button';
b.innerHTML = '<span class="ic" aria-hidden="true">➕</span><span class="tt-install-t">' + L.install + '</span><span class="x" aria-hidden="true">✕</span>';
document.body.appendChild(b);
b.addEventListener('click', function (ev) {
if (ev.target && ev.target.classList.contains('x')) { b.remove(); try { localStorage.setItem('tt-install-dismissed', '1'); } catch (e) {} return; }
if (deferred) { deferred.prompt(); if (deferred.userChoice) deferred.userChoice.finally(function () { deferred = null; b.remove(); }); }
});
}
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; showInstallBtn(); });
window.addEventListener('appinstalled', function () { var b = document.getElementById('tt-install'); if (b) b.remove(); });

// 完了時の「また来てね」ヒント（1セッション1回・ダイアログは軽く）
var shownComeback = false;
window.__ttOnFinish = function () {
if (shownComeback || isStandalone()) return;
try { if (localStorage.getItem('tt-comeback-dismissed') === '1') return; } catch (e) {}
shownComeback = true;
var d = document.createElement('div'); d.id = 'tt-comeback'; d.className = 'tt-comeback';
var msg = document.createElement('span'); msg.textContent = '★ ' + (deferred ? L.comeback : L.bookmark); d.appendChild(msg);
var actions = document.createElement('div'); actions.className = 'tt-cb-actions';
if (deferred) {
var ib = document.createElement('button'); ib.type = 'button'; ib.className = 'tt-cb-install'; ib.textContent = L.install;
ib.addEventListener('click', function () { deferred.prompt(); if (deferred.userChoice) deferred.userChoice.finally(function () { deferred = null; d.remove(); }); });
actions.appendChild(ib);
}
var xb = document.createElement('button'); xb.type = 'button'; xb.className = 'tt-cb-x'; xb.textContent = L.dismiss;
xb.addEventListener('click', function () { d.remove(); try { localStorage.setItem('tt-comeback-dismissed', '1'); } catch (e) {} });
actions.appendChild(xb);
d.appendChild(actions);
document.body.appendChild(d);
};

renderRecents();
window.__ttRenderRecents = renderRecents;
})();

/* ---------- 未ログインの人向け: 保存・同期の入口（ログイン中は sync.js が消す） ---------- */
(function () {
var row = document.querySelector('.action-row');
if (!row) return;
try { if (localStorage.getItem('sb-arsfocfjfwtlykfdkiea-auth-token')) return; } catch (e) {}
var lang = document.documentElement.lang;
var l = ['en', 'es'].indexOf(lang) >= 0 ? lang : 'ja';
var txt = l === 'en' ? 'Save timers & sync across devices (free sign-in)'
: l === 'es' ? 'Guarda y sincroniza entre dispositivos (inicio de sesión gratis)'
: '保存して別の端末でも使う（無料ログイン）';
var wrap = document.createElement('div'); wrap.id = 'tt-sync'; wrap.className = 'tt-sync';
var a = document.createElement('a'); a.href = '/account?l=' + l; a.textContent = txt; a.className = 'tt-sync-link';
a.addEventListener('click', function () { try { if (window.gtag) gtag('event', 'login_cta_click', { page: location.pathname }); } catch (e) {} });
wrap.appendChild(a);
row.insertAdjacentElement('afterend', wrap);
})();

/* ---------- 設定のたたみ（PC: 右に収納 / スマホ: 上下に開閉）。初期は閉じる。開閉は端末ごとに記憶 ---------- */
(function () {
var setup = document.getElementById('setup');
if (!setup) return;
var KEY = 'tt-setup-open';
var L = LANG === 'en' ? { title: 'Timer settings', short: 'Settings', open: 'Open timer settings', close: 'Close timer settings', n: function (n, one) { return n + ' timers · ' + one + ' per round'; } }
: LANG === 'es' ? { title: 'Ajustes del temporizador', short: 'Ajustes', open: 'Abrir ajustes', close: 'Cerrar ajustes', n: function (n, one) { return n + ' temporizadores · ' + one + ' por ronda'; } }
: { title: 'タイマー設定', short: '設定', open: 'タイマー設定を開く', close: 'タイマー設定を閉じる', n: function (n, one) { return 'タイマー' + n + 'つ・1周 ' + one; } };
var GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z"/></svg>';
var CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z"/></svg>';

var btn = document.createElement('button');
btn.type = 'button'; btn.className = 'setup-toggle'; btn.id = 'setup-toggle';
btn.setAttribute('aria-controls', 'setup');
btn.innerHTML = '<span class="st-ic">' + GEAR + '</span><span class="st-txt"><span class="st-title"></span><span class="st-sum"></span><span class="st-short"></span></span><span class="st-chev">' + CHEV + '</span>';
btn.querySelector('.st-title').textContent = L.title;
btn.querySelector('.st-short').textContent = L.short;
setup.insertBefore(btn, setup.firstChild);
var sum = btn.querySelector('.st-sum');

function summary() {
var ts = state.timers, one = ts.reduce(function (a, t) { return a + t.secs; }, 0);
var main = ts.length <= 3 ? ts.map(function (t) { return (t.name || STR.defName) + ' ' + fmt(t.secs); }).join(' → ') : L.n(ts.length, fmt(one));
var rep = state.repeat === Infinity ? ' × ∞' : state.repeat > 1 ? ' × ' + state.repeat : '';
sum.textContent = main + rep;
btn.title = main + rep;
}
var open = false;
try { open = localStorage.getItem(KEY) === '1'; } catch (e) {}
function paint() {
setup.classList.toggle('collapsed', !open);
document.body.classList.toggle('setup-closed', !open);
btn.setAttribute('aria-expanded', open ? 'true' : 'false');
btn.setAttribute('aria-label', (open ? L.close : L.open) + '（' + sum.textContent + '）');
}
btn.addEventListener('click', function () {
open = !open;
try { localStorage.setItem(KEY, open ? '1' : '0'); } catch (e) {}
paint();
try { if (window.gtag) gtag('event', 'setup_toggle', { open: open ? 1 : 0 }); } catch (e) {}
if (open) { var first = document.querySelector('#timer-list .name-input, #timer-list button'); if (first && window.matchMedia('(min-width: 900px)').matches) first.focus({ preventScroll: true }); }
});
summary(); paint();
/* 編集・並べ替え・くり返し変更のたびに要約を更新（どれも persist / updateTotal を通る） */
var _ut = updateTotal, _ps = persist;
updateTotal = function () { _ut(); summary(); paint(); };
persist = function () { _ps(); summary(); paint(); };
})();

/* 運営者のブラウザ（?tt_internal=1 で設定、?tt_internal=0 で解除）: GA4 では traffic_type=internal として除外。目印を小さく表示 */
(function () {
try { if (localStorage.getItem('tt-internal') !== '1') return; } catch (e) { return; }
var b = document.createElement('div');
b.className = 'tt-internal-badge';
b.textContent = 'GA除外中';
b.title = '?tt_internal=0 で解除';
document.body.appendChild(b);
})();

/* ---------- 自社の案内（プレミアム）：常設バナー・終了時の案内・ヘッダーのボタン（2026-11-05）
 * 外部の広告は読み込まない。中身はすべてこのファイルの文言（textContent のみ）。
 * プレミアムの人には出さない（tt-plan は sync.js / account.js が確認して保存する）。
 * ドーナツ版にも出す（11/21〜。色は donut.css でドーナツ風に） */
(function () {
var lang = document.documentElement.lang;
var l = ['en', 'es'].indexOf(lang) >= 0 ? lang : 'ja';
var PRICING = { ja: '/pricing', en: '/en-pricing', es: '/es-pricing' }[l];
var ACCT = '/account?l=' + l;
function isSigned() { try { return !!localStorage.getItem('sb-arsfocfjfwtlykfdkiea-auth-token'); } catch (e) { return false; } }
function cachedPlan() { try { return localStorage.getItem('tt-plan'); } catch (e) { return null; } }
var plan = isSigned() ? cachedPlan() : null;
function isPremium() { return isSigned() && plan === 'premium'; }
function ev(name, p) { try { if (window.gtag) gtag('event', name, p || {}); } catch (e) {} }
// 訪問回数（このブラウザで何回目のセッションか）
var visits = 0;
try {
visits = Number(localStorage.getItem('tt-visits')) || 0;
if (!sessionStorage.getItem('tt-visit')) { visits++; localStorage.setItem('tt-visits', String(visits)); sessionStorage.setItem('tt-visit', '1'); }
} catch (e) {}

if (visits >= 2) (function () {
var header = document.querySelector('.app .header');
if (!header) return;
var today = new Date(); /* この端末の時刻で判定（各地の年越しに合わせる） */
var month = today.getMonth();
var january = month === 0 && today.getDate() <= 3;
if (month !== 11 && !january) return;
var year = today.getFullYear() + (january ? 0 : 1);
var key = 'tt-new-year-notice-seen';
var phase = year + (january ? '-celebration' : '-countdown');
try { if (localStorage.getItem(key) === phase) return; } catch (e) { return; }

var labels = {
ja: { notice: '季節のお知らせ', countdown: '年越しカウントダウンを見る', celebration: '年越しアニメを見る', close: '年越しのお知らせを閉じる' },
en: { notice: 'Seasonal update', countdown: 'See the New Year countdown', celebration: 'Watch the New Year animation', close: 'Dismiss the New Year update' },
es: { notice: 'Aviso de temporada', countdown: 'Ver la cuenta regresiva de Año Nuevo', celebration: 'Ver la animación de Año Nuevo', close: 'Cerrar el aviso de Año Nuevo' }
}[l];
var css = document.createElement('link');
css.rel = 'stylesheet'; css.href = '/new-year-notice.css?v=1'; document.head.appendChild(css);
var notice = document.createElement('aside');
notice.className = 'tt-new-year-notice'; notice.setAttribute('aria-label', labels.notice);
var link = document.createElement('a');
var nyPath = { ja: '/new-year-countdown', en: '/en-new-year-countdown', es: '/es-new-year-countdown' }[l];
link.href = january ? nyPath + '?celebrate=' + year : nyPath;
link.hreflang = l; link.textContent = (january ? labels.celebration : labels.countdown) + ' →';
var close = document.createElement('button');
close.type = 'button'; close.textContent = '×'; close.setAttribute('aria-label', labels.close);
function mark() { try { localStorage.setItem(key, phase); } catch (e) {} }
var nyPhase = january ? 'celebration' : 'countdown';
function nyTrack(name) { try { if (window.gtag) gtag('event', name, { phase: nyPhase, year: year, lang: l }); } catch (e) {} }
link.addEventListener('click', function () { mark(); nyTrack('ny_notice_click'); });
close.addEventListener('click', function () { mark(); nyTrack('ny_notice_close'); notice.remove(); });
notice.appendChild(link); notice.appendChild(close);
header.insertAdjacentElement('afterend', notice);
nyTrack('ny_notice_view');
})();

var T = {
ja: {
label: 'プレミアムのご案内', cta: '7日間無料で試す', k1: ['第1期 先着', '10', '名'], k2: '創設メンバー価格', pre: 'ずっと', price: ['月', '200', '円'], brand: 'TimerTrain プレミアム', go: ['', '7日間無料', 'で試す'], fmCard: ['今なら、ずっとこの価格。', '第1期（先着10名）は、契約が続くかぎり月200円（年1,500円）のまま。11人目からは10人ごとに上がります。最初の7日間は無料です。', '7日間無料で試す'], close: '閉じる',
items: [['広告なし'], ['スマホ⇄PCで', '続きから'], ['全期間の', '記録グラフ'], ['マイタイマー・', 'マイプロジェクト\u200b無制限'], ['背景・BGMが', '使い放題'], ['記録を', 'CSVで保存']],
head: '広告なし・先着10名はずっと月200円', headShort: 'ずっと月200円', headAria: 'プレミアム：広告なし。第1期の先着10名は、ずっと月200円', crown: 'プレミアム',
guest: [
['このタイマー、保存しておきませんか？', '無料ログインで、次からワンタップで呼び出せます。', '無料でログインして保存'],
['スマホでもPCでも、同じタイマーを。', '無料ログインで、作ったタイマーと記録が端末をまたいで同期されます。', '無料でログイン'],
['今日の集中、記録に残しませんか？', '無料ログインで記録はずっと保存。直近30日の時間と連続日数が見られます。', '無料で記録をはじめる']],
free: [
['続けてきた時間を、ぜんぶ見返そう。', 'プレミアムなら全期間の記録と月・年のグラフ。初めての方は最初の7日間無料です。', '7日間無料で試す'],
['お気に入りのタイマーを、好きなだけ。', 'プレミアムならマイタイマーもマイプロジェクトも上限なし。勉強・仕事・運動を分けて集計できます。', '7日間無料で試す'],
['画面を、もっとすっきり。', 'プレミアムは広告なし。タイマーと記録だけに集中できます。初めての方は最初の7日間無料です。', '7日間無料で試す']]
},
en: {
label: 'About Premium', cta: 'Try 7 days free', k1: ['First ', '10', ''], k2: 'Founding member price', pre: 'For good:', price: ['US$', '1.49', '/mo'], brand: 'TimerTrain Premium', go: ['Try', '7 days free', ''], fmCard: ['Lock in today’s price.', 'The first 10 subscribers keep US$1.49/month (US$11.99/year) for as long as they stay subscribed. After that, the price rises every 10 members. The first 7 days are free.', 'Try 7 days free'], close: 'Close',
items: [['No ads'], ['Continue on', 'any device'], ['Full history', '& charts'], ['Unlimited timers', '& projects'], ['All backgrounds', '& music'], ['Export', 'to CSV']],
head: 'No ads · first 10 keep US$1.49/mo', headShort: 'US$1.49/mo for good', headAria: 'Premium: no ads. The first 10 subscribers keep US$1.49/month for good', crown: 'Premium',
guest: [
['Save this timer?', 'Sign in free and bring it back with one tap next time.', 'Sign in free to save'],
['Same timers on phone and computer.', 'Sign in free to sync your timers and history across devices.', 'Sign in free'],
['Keep a record of today’s focus?', 'Sign in free: your records are kept for good, and you can see the last 30 days and your streak.', 'Start tracking free']],
free: [
['Look back on all the time you’ve put in.', 'Premium keeps your full history with monthly and yearly charts. 7 days free for new subscribers.', 'Try 7 days free'],
['Save as many timers as you like.', 'Premium removes the limits on timers and projects, so you can track study, work and workouts separately.', 'Try 7 days free'],
['A cleaner screen.', 'Premium has no ads — just your timer and your records. 7 days free for new subscribers.', 'Try 7 days free']]
},
es: {
label: 'Sobre Premium', cta: 'Prueba 7 días gratis', k1: ['Primeros ', '10', ''], k2: 'Precio fundador', pre: 'Siempre:', price: ['MXN ', '22', '/mes'], brand: 'TimerTrain Premium', go: ['Prueba', '7 días gratis', ''], fmCard: ['Asegura el precio de hoy.', 'Las primeras 10 personas mantienen MXN 22 al mes (MXN 179 al año) mientras sigan con la suscripción. Después, el precio sube cada 10 personas. Los primeros 7 días son gratis.', 'Prueba 7 días gratis'], close: 'Cerrar',
items: [['Sin anuncios'], ['Continúa en', 'otro dispositivo'], ['Historial', 'y gráficos'], ['Temporizadores y', 'proyectos ilimitados'], ['Todos los fondos', 'y música'], ['Exportar', 'a CSV']],
head: 'Sin anuncios · primeros 10: MXN 22/mes', headShort: 'MXN 22/mes siempre', headAria: 'Premium: sin anuncios. Las primeras 10 personas mantienen MXN 22 al mes para siempre', crown: 'Premium',
guest: [
['¿Guardar este temporizador?', 'Inicia sesión gratis y recupéralo con un toque la próxima vez.', 'Iniciar sesión y guardar'],
['Los mismos temporizadores en el móvil y el ordenador.', 'Inicia sesión gratis para sincronizar tus temporizadores y tu historial.', 'Iniciar sesión gratis'],
['¿Guardar un registro de tu concentración de hoy?', 'Inicia sesión gratis: tus registros se guardan siempre y ves los últimos 30 días y tu racha.', 'Empezar a registrar gratis']],
free: [
['Revisa todo el tiempo que has dedicado.', 'Premium guarda todo tu historial con gráficos mensuales y anuales. 7 días gratis si eres nuevo.', 'Prueba 7 días gratis'],
['Guarda todos los temporizadores que quieras.', 'Premium quita los límites de temporizadores y proyectos para que registres estudio, trabajo y ejercicio por separado.', 'Prueba 7 días gratis'],
['Una pantalla más limpia.', 'Premium no tiene anuncios: solo tu temporizador y tus registros. 7 días gratis si eres nuevo.', 'Prueba 7 días gratis']]
}
}[l];

/* 創設メンバー価格の今の期（11/24）。価格は tiers.js、今の期は billing 関数が申込み数から決める */
function tierText(v) {
if (!v) return;
var up = v.upto, s = v.s;
if (l === 'en') {
T.k1 = up ? ['First ', String(up), ''] : ['Stage ', String(s), ''];
T.price = [v.mPre, v.mNum, v.mSuf];
T.head = up ? 'No ads · first ' + up + ' keep ' + v.m + '/mo' : 'No ads · ' + v.m + '/mo for good';
T.headShort = v.m + '/mo for good';
T.headAria = up ? 'Premium: no ads. The first ' + up + ' subscribers keep ' + v.m + '/month for good' : 'Premium: no ads. Subscribe now and keep ' + v.m + '/month for good';
T.fmCard[1] = (up ? 'The first ' + up + ' subscribers keep ' : 'Subscribe now and keep ') + v.m + '/month (' + v.y + '/year) for as long as they stay subscribed.' + (up ? ' After that, the price rises a little every 10 members.' : '') + ' The first 7 days are free.';
} else if (l === 'es') {
T.k1 = up ? ['Primeros ', String(up), ''] : ['Etapa ', String(s), ''];
T.price = [v.mPre, v.mNum, v.mSuf];
T.head = up ? 'Sin anuncios · primeros ' + up + ': ' + v.m + '/mes' : 'Sin anuncios · ' + v.m + '/mes siempre';
T.headShort = v.m + '/mes siempre';
T.headAria = up ? 'Premium: sin anuncios. Las primeras ' + up + ' personas mantienen ' + v.m + ' al mes para siempre' : 'Premium: sin anuncios. Si te suscribes ahora, mantienes ' + v.m + ' al mes para siempre';
T.fmCard[1] = (up ? 'Las primeras ' + up + ' personas mantienen ' : 'Si te suscribes ahora, mantienes ') + v.m + ' al mes (' + v.y + ' al año) mientras sigan con la suscripción.' + (up ? ' Después, el precio sube un poco cada 10 personas.' : '') + ' Los primeros 7 días son gratis.';
} else {
T.k1 = up ? ['第' + s + '期 先着', String(up), '名'] : ['第', String(s), '期'];
T.price = ['月', v.mNum, '円'];
T.head = up ? '広告なし・先着' + up + '名はずっと月' + v.m : '広告なし・今ならずっと月' + v.m;
T.headShort = 'ずっと月' + v.m;
T.headAria = up ? 'プレミアム：広告なし。第' + s + '期の先着' + up + '名は、ずっと月' + v.m : 'プレミアム：広告なし。今お申込みなら、ずっと月' + v.m;
T.fmCard[1] = (up ? '第' + s + '期（先着' + up + '名）は、' : '今お申込みの方は、') + '契約が続くかぎり月' + v.m + '（年' + v.y + '）のまま。' + (up ? '以降は10人ごとに少しずつ上がります。' : '') + '最初の7日間は無料です。';
}
}
function tierRepaint() {
var b = document.getElementById('tt-promo'); if (b) { b.remove(); addBanner(); }
if (document.getElementById('tt-prem-link')) paintHeader();
}
(function () {
function go() { window.TT_TIERS.ready(function (s) { var before = T.head; tierText(window.TT_TIERS.view(s, l)); if (T.head !== before) tierRepaint(); }); }
if (window.TT_TIERS) { tierText(window.TT_TIERS.view(window.TT_TIERS.now(), l)); go(); return; }
var sc = document.createElement('script'); sc.src = '/tiers.js?v=1'; sc.async = true;
sc.onload = function () { if (window.TT_TIERS) { if (typeof addBanner === 'function') go(); } };
document.head.appendChild(sc);
})();

var NS = 'http://www.w3.org/2000/svg';
function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function svg(d, opt) {
var s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
if (opt && opt.cls) s.setAttribute('class', opt.cls);
d.forEach(function (x) {
var p = document.createElementNS(NS, x[0]);
Object.keys(x[1]).forEach(function (k) { p.setAttribute(k, x[1][k]); });
s.appendChild(p);
});
return s;
}
var CROWN = [['path', { d: 'M3 8l4.5 4 4.5-7 4.5 7L21 8l-2 11H5z' }]];
var ICONS = [
{ c: '#7C5CD6', d: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M5.6 5.6l12.8 12.8' }]] },
{ c: '#D9780F', d: [['path', { d: 'M11.5 14.5H4.3a1.8 1.8 0 0 1-1.8-1.8V5.8A1.8 1.8 0 0 1 4.3 4h10.9A1.8 1.8 0 0 1 17 5.8v.7M6.5 18.5h5' }], ['rect', { x: 15, y: 10, width: 6.5, height: 10.5, rx: 1.6 }]] },
{ c: '#4A8FE7', d: [['path', { d: 'M5 20V11M12 20V5M19 20v-6' }]] },
{ c: '#FF6B6B', d: [['path', { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }]] },
{ c: '#D6529A', d: [['path', { d: 'M9 18V6l10-2v12' }], ['circle', { cx: 6.5, cy: 18, r: 2.5 }], ['circle', { cx: 16.5, cy: 16, r: 2.5 }]] },
{ c: '#2BA89A', d: [['path', { d: 'M12 4v11M7 10l5 5 5-5M5 20h14' }]] }
];

/* 1) 常設バナー（タイマー設定の下〜説明文の上。1ページに1つ） */
function addBanner() {
if (isPremium() || document.getElementById('tt-promo')) return;
var about = document.querySelector('.about');
if (!about || !document.getElementById('setup')) return;
var box = el('aside', 'tt-promo'); box.id = 'tt-promo'; box.setAttribute('aria-label', T.label);
var a = el('a', 'tt-promo-in'); a.href = PRICING;
var head = el('span', 'tt-promo-head');
var who = el('span', 'tt-promo-who'); var k1 = el('span', 'tt-promo-k1'); k1.appendChild(document.createTextNode(T.k1[0])); k1.appendChild(el('span', 'tt-promo-k1n', T.k1[1])); if (T.k1[2]) k1.appendChild(document.createTextNode(T.k1[2])); who.appendChild(el('span', 'tt-promo-k2', T.k2)); who.appendChild(k1);
var pr = el('span', 'tt-promo-price'); pr.appendChild(el('span', 'tt-promo-pre', T.pre));
pr.appendChild(el('span', 'tt-promo-u', T.price[0])); pr.appendChild(el('span', 'tt-promo-num', T.price[1])); pr.appendChild(el('span', 'tt-promo-u', T.price[2]));
head.appendChild(who); head.appendChild(pr);
var band = el('span', 'tt-promo-band');
var list = el('span', 'tt-promo-list');
T.items.forEach(function (lines, i) {
var it = el('span', 'tt-promo-item');
var ic = svg(ICONS[i].d, { cls: 'tt-promo-ic' }); ic.style.stroke = ICONS[i].c; it.appendChild(ic);
var tx = el('span', 'tt-promo-tx');
lines.forEach(function (ln) { tx.appendChild(el('span', 'tt-promo-ln', ln)); });
it.appendChild(tx); list.appendChild(it);
});
var cta = el('span', 'tt-promo-cta'); cta.appendChild(el('span', 'tt-promo-brand', T.brand));
var go = el('span', 'tt-promo-go');
if (T.go[0]) go.appendChild(el('span', 'tt-promo-sm', T.go[0]));
go.appendChild(el('span', 'tt-promo-big', T.go[1]));
if (T.go[2]) go.appendChild(el('span', 'tt-promo-sm', T.go[2]));
cta.appendChild(go);
band.appendChild(list); band.appendChild(cta);
a.appendChild(head); a.appendChild(band);
a.addEventListener('click', function () { ev('promo_click', { slot: 'banner', signed: isSigned() ? 1 : 0 }); });
box.appendChild(a);
about.parentNode.insertBefore(box, about);
}

/* 2) ヘッダー：無料ログインの人に「プレミアム（広告なし）」→ 料金ページ。プレミアムの人は王冠だけ */
function paintHeader() {
var tl = document.getElementById('tt-topleft');
var acct = document.getElementById('acct-link');
var old = document.getElementById('tt-prem-link'); if (old) old.remove();
var oldC = document.getElementById('tt-crown'); if (oldC) oldC.remove();
if (!tl || !acct || !isSigned()) return;
if (isPremium()) {
var c = svg(CROWN, { cls: 'tt-crown' }); c.id = 'tt-crown';
acct.insertBefore(c, acct.firstChild);
acct.setAttribute('aria-label', acct.getAttribute('aria-label') + ' · ' + T.crown);
return;
}
var b = el('a', 'tt-prem-link'); b.id = 'tt-prem-link'; b.href = PRICING; b.setAttribute('aria-label', T.headAria);
b.appendChild(svg(CROWN, { cls: 'tt-crown' }));
b.appendChild(el('span', 'tt-pl-full', T.head));
b.appendChild(el('span', 'tt-pl-short', T.headShort));
b.addEventListener('click', function () { ev('promo_click', { slot: 'header' }); });
tl.appendChild(b);
}

/* 3) 終了時の案内（未ログイン・無料の人。パターンはランダム。×で3日間出さない。1セッション1回） */
var HIDE_MS = 3 * 864e5;
function pick(n, key) {
var last = -1; try { last = Number(localStorage.getItem(key)); } catch (e) {}
var i = Math.floor(Math.random() * n);
if (n > 1 && i === last) i = (i + 1 + Math.floor(Math.random() * (n - 1))) % n;
try { localStorage.setItem(key, String(i)); } catch (e) {}
return i;
}
function closeCard() { var c = document.getElementById('tt-promo-card'); if (c) c.remove(); }
window.__ttPromoFinish = function () {
if (isPremium() || document.getElementById('tt-comeback') || document.getElementById('tt-promo-card')) return;
var signed = isSigned();
if (!signed && visits < 2) return; // はじめての人には出さない
try {
if (sessionStorage.getItem('tt-promo-shown')) return;
var x = Number(localStorage.getItem('tt-promo-x')) || 0;
if (x && Date.now() - x < HIDE_MS) return;
} catch (e) {}
// 最後の1つは創設メンバー価格（2026-11-07 追加。G4 / F4、リンク先は料金ページ）
var set = (signed ? T.free : T.guest).concat([T.fmCard]);
var FM = set.length - 1;
var i = pick(set.length, signed ? 'tt-promo-lastf' : 'tt-promo-lastg');
var v = (signed ? 'F' : 'G') + (i + 1);
var c = el('div', 'tt-promo-card'); c.id = 'tt-promo-card'; c.setAttribute('role', 'status');
var xb = el('button', 'tt-pc-x', '×'); xb.type = 'button'; xb.setAttribute('aria-label', T.close);
xb.addEventListener('click', function () { closeCard(); try { localStorage.setItem('tt-promo-x', String(Date.now())); } catch (e) {} ev('promo_close', { slot: 'finish', variant: v }); });
c.appendChild(xb);
if (v === 'F1') {
var bars = el('span', 'tt-pc-bars'); bars.setAttribute('aria-hidden', 'true');
[100, 60, 80, 45, 70, 55, 90].forEach(function (h, k) { var s = el('span', k < 3 ? 'old' : (k === 6 ? 'now' : '')); s.style.height = h + '%'; bars.appendChild(s); });
c.appendChild(bars);
}
if (i === FM) {
var fm = el('span', 'tt-pc-fm');
var fw = el('span', 'tt-pc-fm-who'); fw.appendChild(el('span', 'tt-pc-fm-k2', T.k2));
var fk = el('span', 'tt-pc-fm-k1'); fk.appendChild(document.createTextNode(T.k1[0])); fk.appendChild(el('span', 'tt-pc-fm-n1', T.k1[1])); if (T.k1[2]) fk.appendChild(document.createTextNode(T.k1[2])); fw.appendChild(fk);
var fp = el('span', 'tt-pc-fm-price'); fp.appendChild(el('span', 'tt-pc-fm-u', T.pre + ' ' + T.price[0])); fp.appendChild(el('span', 'tt-pc-fm-n', T.price[1])); fp.appendChild(el('span', 'tt-pc-fm-u', T.price[2]));
fm.appendChild(fw); fm.appendChild(fp); c.appendChild(fm);
// 白い部分は特典4つ（アイコン＋短い説明を2×2。スマホのバナーと同じ）
var fl = el('span', 'tt-pc-list');
T.items.slice(0, 4).forEach(function (lines, k) { // 12/31: バナーは6つ、こちらは画面をふさがないよう先頭の4つ
var it = el('span', 'tt-pc-item');
var ic = svg(ICONS[k].d, { cls: 'tt-promo-ic' }); ic.style.stroke = ICONS[k].c; it.appendChild(ic);
var tx = el('span', 'tt-promo-tx'); lines.forEach(function (ln) { tx.appendChild(el('span', 'tt-promo-ln', ln)); });
it.appendChild(tx); fl.appendChild(it);
});
c.appendChild(fl);
} else {
c.appendChild(el('p', 'tt-pc-t', set[i][0]));
c.appendChild(el('p', 'tt-pc-b', set[i][1]));
}
var go = el('a', i === FM ? 'tt-pc-go tt-pc-go-fm' : 'tt-pc-go', set[i][2]); go.href = (signed || i === FM) ? PRICING : ACCT;
go.addEventListener('click', function () { ev('promo_click', { slot: 'finish', variant: v }); });
c.appendChild(go);
document.body.appendChild(c);
try { sessionStorage.setItem('tt-promo-shown', '1'); } catch (e) {}
ev('promo_view', { slot: 'finish', variant: v });
};
// もう一度スタートしたら案内は閉じる
var pb = document.getElementById('pause-btn');
if (pb) pb.addEventListener('click', function () { setTimeout(function () { if (!document.querySelector('.run-time.finished')) closeCard(); }, 0); });

/* 4) 30日より前の記録がある無料の人に（11/21）。sync.js が見つけたら呼ぶ。消えていないこと＋プレミアムで見られることを伝える */
var OLD = {
ja: { t: function (d) { return '30日より前の記録が ' + d + '日分 あります'; }, b: function (h, f) { return '合計' + h + (f ? '（' + f + 'から）' : '') + '。記録は消えずに保存されています。プレミアムなら、始めた日から全部見返せます。初めての方は7日間無料です。'; }, go: 'プレミアムで全部見る', h: function (m) { return m >= 60 ? Math.floor(m / 60) + '時間' + (m % 60 ? m % 60 + '分' : '') : m + '分'; }, loc: 'ja-JP' },
en: { t: function (d) { return d + (d === 1 ? ' day' : ' days') + ' of records from more than 30 days ago'; }, b: function (h, f) { return h + ' in total' + (f ? ' (since ' + f + ')' : '') + '. They are kept safe. Premium lets you look back at everything since day one — 7 days free for new subscribers.'; }, go: 'See it all with Premium', h: function (m) { return m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '') : m + ' min'; }, loc: 'en-US' },
es: { t: function (d) { return 'Tienes ' + d + (d === 1 ? ' día' : ' días') + ' de registros de hace más de 30 días'; }, b: function (h, f) { return h + ' en total' + (f ? ' (desde el ' + f + ')' : '') + '. Están guardados. Con Premium puedes verlo todo desde el primer día; 7 días gratis si eres nuevo.'; }, go: 'Verlo todo con Premium', h: function (m) { return m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '') : m + ' min'; }, loc: 'es-MX' }
}[l];
function addOld(o) {
var ex = document.getElementById('tt-oldrec'); if (ex) ex.remove();
if (isPremium() || !o || !(o.days > 0)) return;
var anchor = document.getElementById('tt-promo'); // バナーの枠の中（一番上）に入れる（PC のグリッドで重ならないように）
if (!anchor) return;
var f = ''; try { if (o.first) f = new Date(o.first).toLocaleDateString(OLD.loc, { year: 'numeric', month: 'long', day: 'numeric' }); } catch (e) {}
var box = el('aside', 'tt-oldrec'); box.id = 'tt-oldrec';
var ic = svg([['rect', { x: 4, y: 3, width: 16, height: 18, rx: 2 }], ['path', { d: 'M8 8h8M8 12h8M8 16h5' }]], { cls: 'tt-oldrec-ic' });
var tx = el('div', 'tt-oldrec-tx');
tx.appendChild(el('p', 'tt-oldrec-t', OLD.t(o.days)));
tx.appendChild(el('p', 'tt-oldrec-b', OLD.b(OLD.h(Math.max(1, Math.round((Number(o.secs) || 0) / 60))), f)));
var a = el('a', 'tt-oldrec-go', OLD.go); a.href = PRICING + '#buy';
a.addEventListener('click', function () { ev('promo_click', { slot: 'old', days: o.days }); });
tx.appendChild(a);
box.appendChild(ic); box.appendChild(tx);
anchor.insertBefore(box, anchor.firstChild);
ev('promo_view', { slot: 'old', days: o.days });
}
window.__ttOldRecords = addOld;

/* 5) 作者のもの（LINEスタンプ・おさえる家計簿・Akogare）を1つだけ（11/23、12/22 に3つに）。日本語・スマホ・プレミアム以外。今日のログの下（なければタイマーの下）
 * どれが出るかはページを開くたびにランダム（同じものは続けて出さない）。GA の slot は sticker / kakeibo / akogare。
 * 子どものページ（/donut/kids）には出さない
 * A/B: 端末ごとにランダムで A=1回目から / B=3回目から。組は GA のユーザー プロパティ stk_ab とイベントの ab に入れる
 * ×で14日出さない。フォーカス画面・タイマー動作中は隠す。画像は自前（/sticker-line.png をCSSで切り抜き）、外部スクリプトなし */
var STK_URL = 'https://line.me/S/sticker/37536745/?lang=ja&utm_source=timertrain&utm_medium=house&utm_campaign=sticker';
var STK_HIDE = 14 * 864e5;
/* iPhone は App Store、Android は Google Play、そのほかは Web。*/
function houseUrl(id) {
var ua = navigator.userAgent || '', ios = /iPhone|iPod|iPad/.test(ua), and = /Android/.test(ua);
if (id === 'kakeibo') return ios ? 'https://apps.apple.com/jp/app/id6830928309'
: and ? 'https://play.google.com/store/apps/details?id=app.osaeru.kakeibo&referrer=utm_source%3Dtimertrain%26utm_medium%3Dhouse%26utm_campaign%3Dkakeibo'
: 'https://osaeru.app/?utm_source=timertrain&utm_medium=house&utm_campaign=kakeibo';
if (id === 'akogare') return ios ? 'https://apps.apple.com/jp/app/id6847885337'
: and ? 'https://play.google.com/store/apps/details?id=app.millimagine.akogare&referrer=utm_source%3Dtimertrain%26utm_medium%3Dhouse%26utm_campaign%3Dakogare'
: 'https://wannado-4g4.pages.dev/?utm_source=timertrain&utm_medium=house&utm_campaign=akogare';
return STK_URL;
}
var HOUSE = {
sticker: { aria: '作者のLINEスタンプ', tag: 'PR ・ 作者のLINEスタンプ', t: 'ゆるいまる君がひたすら断るスタンプ', go: function () { return 'LINEストアで見る ›'; }, art: function () {
var faces = el('span', 'tt-stk-faces'); faces.setAttribute('role', 'img');
faces.setAttribute('aria-label', 'スタンプの例：今日はやめとく。／ムリ。／行けたら行く。／おかまいなく。／気分じゃないかも。');
for (var fi = 1; fi <= 5; fi++) { var fs = el('span', 'tt-stk-f'); fs.appendChild(el('i', 'f' + fi)); faces.appendChild(fs); }
return faces;
} },
kakeibo: { aria: '作者の家計簿アプリ', tag: 'PR ・ 作者の家計簿アプリ', t: '何に、あといくら使える？がすぐわかる', go: goLabel, art: function () {
var k = el('span', 'tt-hs-kk'); k.setAttribute('role', 'img'); k.setAttribute('aria-label', 'おさえる家計簿の画面の例：今月あと使えるお金 29,640円');
k.appendChild(el('i', 'tt-hs-poco'));
var b = el('span', 'tt-hs-kb');
b.appendChild(el('span', 'tt-hs-kn', 'おさえる家計簿'));
b.appendChild(el('span', 'tt-hs-kl', '今月あと使えるお金（例）'));
b.appendChild(el('span', 'tt-hs-kv', '¥29,640'));
b.appendChild(el('span', 'tt-hs-bar'));
k.appendChild(b); return k;
} },
akogare: { aria: '作者のやりたいことリストアプリ', tag: 'PR ・ 作者のやりたいことリストアプリ', t: 'Akogare 写真で叶えるやりたいことリスト', go: goLabel, art: function () {
var p = el('span', 'tt-hs-ak');
['オーロラを見る', '京都の朝を歩く', '雲海を見に行く'].forEach(function (w, i) { p.appendChild(el('span', 'tt-hs-ap a' + (i + 1), w)); });
return p;
} }
};
function goLabel(url) { return (url.indexOf('apps.apple.com') > 0 ? 'App Storeで見る' : url.indexOf('play.google.com') > 0 ? 'Google Playで見る' : 'アプリを見る') + ' ›'; }
function pickHouse() {
var last = null; try { last = localStorage.getItem('tt-house-last'); } catch (e) {}
var ids = ['sticker', 'kakeibo', 'akogare'].filter(function (x) { return x !== last; }); // 初めての人は3つとも同じ確率
var id = ids[Math.floor(Math.random() * ids.length)];
try { localStorage.setItem('tt-house-last', id); } catch (e) {}
return id;
}
function stkGroup() {
var g = null;
try { g = localStorage.getItem('tt-stk-ab'); } catch (e) {}
if (g !== 'A' && g !== 'B') {
g = Math.random() < 0.5 ? 'A' : 'B';
try { localStorage.setItem('tt-stk-ab', g); } catch (e) {}
ev('stk_ab_assign', { ab: g });
}
try { if (window.gtag) gtag('set', 'user_properties', { stk_ab: g }); } catch (e) {}
return g;
}
function stkRunning() { var b = document.getElementById('pause-btn'); return !!(b && b.innerHTML.indexOf('M6 5h4v14H6z') >= 0); }
function stkSync() { var s = document.getElementById('tt-stk'); if (s) s.hidden = stkRunning(); }
function removeSticker() { var s = document.getElementById('tt-stk'); if (s) s.remove(); }
function addSticker() {
if (l !== 'ja' || isPremium() || document.getElementById('tt-stk') || document.getElementById('tt-appq')) return;
if (/^\/donut\/kids(\.html)?\/?$/.test(location.pathname)) return; // 子どものページには広告を出さない（12/22 えりなさん決定）
var run = document.getElementById('run');
if (!run || !window.matchMedia || !matchMedia('(max-width: 640px)').matches) return;
var g = stkGroup();
if (visits < (g === 'A' ? 1 : 3)) return;
try { var x = Number(localStorage.getItem('tt-stk-x')) || 0; if (x && Date.now() - x < STK_HIDE) return; } catch (e) {}
if (!document.getElementById('tt-stk-css')) { var lk = document.createElement('link'); lk.id = 'tt-stk-css'; lk.rel = 'stylesheet'; lk.href = '/sticker.css?v=3'; document.head.appendChild(lk); }
var id = pickHouse(), H = HOUSE[id], url = houseUrl(id);
var box = el('aside', 'tt-stk tt-hs-' + id); box.id = 'tt-stk'; box.setAttribute('aria-label', H.aria);
var a = el('a', 'tt-stk-in'); a.href = url; a.target = '_blank'; a.rel = 'sponsored noopener';
a.appendChild(el('span', 'tt-stk-tag', H.tag));
a.appendChild(el('span', 'tt-stk-t', H.t));
a.appendChild(H.art());
a.appendChild(el('span', 'tt-stk-go', H.go(url)));
a.addEventListener('click', function () { ev('promo_click', { slot: id, ab: g, visit: Math.min(visits, 9), signed: isSigned() ? 1 : 0 }); });
var xb = el('button', 'tt-stk-x', '×'); xb.type = 'button'; xb.setAttribute('aria-label', T.close);
xb.addEventListener('click', function () { removeSticker(); try { localStorage.setItem('tt-stk-x', String(Date.now())); } catch (e) {} ev('promo_close', { slot: id, ab: g }); });
box.appendChild(a); box.appendChild(xb);
var col = document.getElementById('tt-logcol');
if (col) col.appendChild(box); else run.insertAdjacentElement('afterend', box);
var pb = document.getElementById('pause-btn');
if (pb && window.MutationObserver) new MutationObserver(stkSync).observe(pb, { childList: true });
stkSync();
var sk = 'tt-stk-seen' + (id === 'sticker' ? '' : '-' + id); // 表示の計測は、1回の訪問で1種類につき1回
var seen = false; try { seen = !!sessionStorage.getItem(sk); } catch (e) {}
if (!seen) { try { sessionStorage.setItem(sk, '1'); } catch (e) {} ev('promo_view', { slot: id, ab: g, visit: Math.min(visits, 9), signed: isSigned() ? 1 : 0 }); }
}

/* 6) アプリ版がほしいかのアンケート（12/29）。日本語・iPhone だけ。一度でもタイマーを使った人に、作者の案内の代わりに出す（プレミアムの人にも）
 * 2回押すだけ（ほしい → 買い切り1,000円なら？）。答えるか×で、その端末にはもう出さない。1/31 で自動で終わる
 * 送るのは選んだ答えだけ。名前やメールは聞かない。子どものページには出さない
 * 見た目の確認: どの端末でも ?tt_appq=1 で出る（このときは GA に送らない・答えても覚えない） */
var ASK_KEY = 'tt-appq', ASK_END = new Date(2027, 1, 1).getTime();
var askTest = /[?&]tt_appq=1(&|$)/.test(window.__ttSearch0 || location.search);
function askEv(name, p) { if (!askTest) ev(name, p); }
function askOk() {
if (l !== 'ja' || /^\/donut\/kids(\.html)?\/?$/.test(location.pathname)) return false;
if (askTest) return true;
if (!/iPhone|iPod/.test(navigator.userAgent || '') || Date.now() >= ASK_END) return false;
try { return !localStorage.getItem(ASK_KEY) && JSON.parse(localStorage.getItem('tt-recents') || '[]').length > 0; } catch (e) { return false; }
}
function askDone() { if (!askTest) { try { localStorage.setItem(ASK_KEY, '1'); } catch (e) {} } }
var askWait = 0;
function askSync() {
var s = document.getElementById('tt-appq');
if (s) { s.hidden = stkRunning(); return; }
clearTimeout(askWait); askWait = setTimeout(addAsk, 600); // 開始の瞬間はボタンが一度▶に戻るので、少し待ってから止まっているかを見る
}
var askGone = false;
function addAsk() {
var run = document.getElementById('run');
if (askGone || !run || document.getElementById('tt-ask') || /* マナーモードの質問が出ている間は重ねない */ document.getElementById('tt-appq') || stkRunning() || !askOk()) return;
removeSticker();
if (!document.getElementById('tt-stk-css')) { var lk = document.createElement('link'); lk.id = 'tt-stk-css'; lk.rel = 'stylesheet'; lk.href = '/sticker.css?v=3'; document.head.appendChild(lk); }
var box = el('aside', 'tt-stk tt-appq'); box.id = 'tt-appq'; box.setAttribute('aria-label', 'アプリ版についてのアンケート');
var live = el('div', 'tt-appq-in'); live.setAttribute('aria-live', 'polite');
function show(tag, title, note, btns) {
live.textContent = '';
if (tag) live.appendChild(el('span', 'tt-stk-tag', tag));
live.appendChild(el('p', 'tt-appq-t', title));
if (note) live.appendChild(el('p', 'tt-appq-n', note));
if (!btns) return;
var row = el('div', 'tt-appq-row');
btns.forEach(function (b) { var x = el('button', 'tt-appq-b', b[0]); x.type = 'button'; x.addEventListener('click', b[1]); row.appendChild(x); });
live.appendChild(row);
}
function thanks() { askGone = true; show('', 'ありがとうございます。参考にします。', ''); }
show('アンケート ・ 2回タップで終わり', '画面を閉じても鳴る、iPhoneアプリ版がほしいですか？', 'ほかのアプリを使っている間も鳴って、次のタイマーの名前を声で読み上げる案です。作るかどうかは、まだ決めていません。', [
['ほしい', function () {
askDone(); askEv('app_ask_want', { answer: 'yes' });
show('あと1つ', '買い切り1,000円なら、どうしますか？', '連続タイマーは無料、画面を閉じても読み上げる機能などが有料、という案です。', [
['買って使いたい', function () { askEv('app_ask_pay', { answer: 'buy' }); thanks(); }],
['無料の分だけ使う', function () { askEv('app_ask_pay', { answer: 'free' }); thanks(); }]]);
}],
['今のままでいい', function () { askDone(); askEv('app_ask_want', { answer: 'no' }); thanks(); }]]);
var xb = el('button', 'tt-stk-x', '×'); xb.type = 'button'; xb.setAttribute('aria-label', T.close);
xb.addEventListener('click', function () { askGone = true; askDone(); box.remove(); askEv('app_ask_close'); });
box.appendChild(live); box.appendChild(xb);
var col = document.getElementById('tt-logcol');
if (col) col.appendChild(box); else run.insertAdjacentElement('afterend', box);
var seen = false; try { seen = !!sessionStorage.getItem('tt-appq-seen'); sessionStorage.setItem('tt-appq-seen', '1'); } catch (e) {}
if (!seen) askEv('app_ask_view', { visit: Math.min(visits, 9) });
}
if (l === 'ja') { var askPb = document.getElementById('pause-btn'); if (askPb && window.MutationObserver) new MutationObserver(askSync).observe(askPb, { childList: true }); }

/* sync.js / account.js がプランを確認したら呼ぶ */
window.__ttSetPlan = function (p) {
try { if (p) localStorage.setItem('tt-plan', p); else localStorage.removeItem('tt-plan'); } catch (e) {}
plan = p;
if (p === 'premium' || p === 'free') setTimeout(function () { showNews(p); }, 2500);
if (window.__ttLook) { try { window.__ttLook.plan(p); } catch (e) {} }
if (window.__ttGoalRefresh) { try { window.__ttGoalRefresh(); } catch (e) {} }
if (isPremium()) { var b = document.getElementById('tt-promo'); if (b) b.remove(); var ob = document.getElementById('tt-oldrec'); if (ob) ob.remove(); closeCard(); removeSticker(); }
else { addBanner(); addSticker(); }
paintHeader();
};

addBanner();
addAsk();
addSticker();
paintHeader();
if (window.__ttOld) addOld(window.__ttOld);
})();
/* ---------- 11/24: 新しい有料機能のお知らせ（ログイン中の人に、機能ごとに1回だけ） ----------
 * 有料機能を足したら /news.json の items の先頭に1つ足す（料金ページ・比較表の行も一緒に）。
 * 無料の人には「有料プランを見る」、プレミアムの人には使い方のひとことを出す。1回の表示で1つだけ。
 * タイマーが動いている間・ほかのお知らせが出ている間は出さない（次に開いたときに出る）。文言は textContent だけ */
var NEWS_KEY = 'tt-news-seen';
// 文言は /news.json（版の番号なしで毎回確認する。お知らせを足すときに app.js の版を上げなくてよい）
function cleanNews(j) {
var out = [];
(j && Array.isArray(j.items) ? j.items : []).slice(0, 20).forEach(function (n) {
if (!n || typeof n.id !== 'string' || !/^[a-z0-9_-]{1,40}$/.test(n.id)) return;
var o = { id: n.id };
['ja', 'en', 'es'].forEach(function (l) {
var m = n[l]; if (!m || typeof m.h !== 'string' || typeof m.p !== 'string') return;
o[l] = { h: m.h.slice(0, 120), p: m.p.slice(0, 600), prem: typeof m.prem === 'string' ? m.prem.slice(0, 300) : '' };
});
if (o.ja || o.en || o.es) out.push(o);
});
return out;
}
function showNews(p) {
fetch('/news.json', { cache: 'no-cache', credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { showNews2(p, cleanNews(j)); }).catch(function () {});
}
function showNews2(p, NEWS) {
var seen = {}; try { seen = JSON.parse(localStorage.getItem(NEWS_KEY) || '{}') || {}; } catch (e) {}
var it = NEWS.filter(function (n) { return !seen[n.id]; })[0];
if (!it) return;
var busy = false; try { busy = window.__ttRunActive && window.__ttRunActive(); } catch (e) {}
if (busy || document.querySelector('.tt-drop, .tt-news, .tt-mailask, .ttw-back:not([hidden]), [aria-modal="true"]:not([hidden])') || document.body.classList.contains('focus-mode')) return;
var M = it[LANG] || it.ja || it.en, prem = p === 'premium';
var A = LANG === 'en' ? { ok: 'OK', see: 'See Premium', close: 'Close', badge: 'New' } : LANG === 'es' ? { ok: 'Entendido', see: 'Ver Premium', close: 'Cerrar', badge: 'Nuevo' } : { ok: 'OK', see: '有料プランを見る', close: '閉じる', badge: 'NEW' };
var pricing = (LANG === 'en' ? '/en-pricing' : LANG === 'es' ? '/es-pricing' : '/pricing') + '#buy';
function mark() { seen[it.id] = 1; try { localStorage.setItem(NEWS_KEY, JSON.stringify(seen)); } catch (e) {} }
var acc = window.DT ? '#C03868' : '#D04A0A';
var back = document.createElement('div'); back.className = 'tt-news'; back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true'); back.setAttribute('aria-labelledby', 'tt-news-h');
back.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.45)';
var card = document.createElement('div'); card.style.cssText = 'max-width:420px;width:100%;background:var(--card,#fff);color:var(--text,#222);border-radius:18px;padding:22px 20px 18px;box-shadow:0 10px 40px rgba(0,0,0,.25);line-height:1.65';
var bd = document.createElement('span'); bd.textContent = A.badge; bd.style.cssText = 'display:inline-block;background:' + acc + ';color:#fff;font-weight:800;font-size:.75rem;letter-spacing:.04em;border-radius:999px;padding:2px 10px;margin-bottom:8px';
var h = document.createElement('h2'); h.id = 'tt-news-h'; h.textContent = M.h; h.style.cssText = 'margin:0 0 8px;font-size:1.15rem';
var tx = document.createElement('p'); tx.textContent = M.p; tx.style.cssText = 'margin:0 0 10px;font-size:.95rem';
card.appendChild(bd); card.appendChild(h); card.appendChild(tx);
if (prem && M.prem) { var t2 = document.createElement('p'); t2.textContent = M.prem; t2.style.cssText = 'margin:0 0 14px;font-size:.9rem;opacity:.8'; card.appendChild(t2); }
var row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-top:6px';
var btnCss = 'border-radius:999px;padding:10px 20px;font-weight:800;font-size:1rem;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;min-height:44px;font-family:inherit';
var first;
if (prem) {
var ok = document.createElement('button'); ok.type = 'button'; ok.textContent = A.ok; ok.style.cssText = btnCss + ';background:' + acc + ';color:#fff;border:0';
ok.addEventListener('click', close); row.appendChild(ok); first = ok;
} else {
var go = document.createElement('a'); go.href = pricing; go.textContent = A.see; go.style.cssText = btnCss + ';background:' + acc + ';color:#fff;border:0';
go.addEventListener('click', function () { mark(); if (window.gtag) gtag('event', 'news_click', { id: it.id, to: 'pricing' }); });
var cl = document.createElement('button'); cl.type = 'button'; cl.textContent = A.close; cl.style.cssText = btnCss + ';background:transparent;color:inherit;border:1.5px solid rgba(127,127,127,.5)';
cl.addEventListener('click', close); row.appendChild(go); row.appendChild(cl); first = go;
}
card.appendChild(row); back.appendChild(card);
function close() { mark(); back.remove(); document.removeEventListener('keydown', onKey); }
function onKey(e) { if (e.key === 'Escape') close(); }
back.addEventListener('click', function (e) { if (e.target === back) close(); });
document.addEventListener('keydown', onKey);
document.body.appendChild(back);
mark(); // 表示したら「見た」にする（閉じずに離れても、もう出さない）
if (window.gtag) gtag('event', 'news_view', { id: it.id, plan: p });
try { first.focus(); } catch (e) {}
}

/* ---------- タイトル（TimerTrain）を押すと、そのページの基本の編成へ（11/13） ---------- */
(function () {
document.querySelectorAll('.logo').forEach(function (el) {
var home;
if (el.tagName === 'A') {
try { var u = new URL(el.getAttribute('href') || '/', location.href); if (u.origin !== location.origin) return; home = u.pathname; } catch (e) { return; }
} else {
home = location.pathname;
var a = document.createElement('a');
a.href = home; a.className = 'logo-link'; a.textContent = el.textContent;
el.textContent = ''; el.appendChild(a);
el = a;
}
el.addEventListener('click', function () {
try { sessionStorage.setItem('tt-fresh', home); } catch (e) {}
try { if (window.gtag) gtag('event', 'logo_home', { same: home === location.pathname ? 1 : 0 }); } catch (e) {}
});
});
})();

/* ---------- 12/07: 記録ページのタブ（ログ／タイマー）。<main data-logtabs> のページだけ・1列の画面（900px未満）だけ ----------
 * ログ: 再生と設定を隠して、今日のログ（リング）を一番上に。タイマー: いままでどおりの画面
 * 最初のタブ: #log / #timer → 前回のタブ（localStorage tt-ltab）→ ログイン済みならログ、初めてならタイマー
 * タイマーが動いている間は、ログのタブでも上に小さいタイマーのカードを出す（12/07）
 * ロゴ（/ へ）は変えない。切り替えると URL の # が変わるので、ブックマーク・ホーム画面追加でそのタブから開ける */
(function () {
var main = document.querySelector('main.app[data-logtabs]');
var hdr = main && main.querySelector('.header');
if (!hdr || !document.getElementById('run')) return;
var en = document.documentElement.lang === 'en';
var L = en ? { log: 'Log', timer: 'Timer', aria: 'View', wait: 'Loading your log…' } : { log: 'ログ', timer: 'タイマー', aria: '表示の切り替え', wait: '今日のログを読み込んでいます…' };
var KEY = 'tt-ltab';
var bar = document.createElement('div'); bar.className = 'tt-ltabs'; bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', L.aria);
var btns = {};
['log', 'timer'].forEach(function (k) {
var b = document.createElement('button'); b.type = 'button'; b.className = 'tt-ltab'; b.setAttribute('role', 'tab'); b.textContent = L[k];
b.addEventListener('click', function () { set(k, 'click'); });
btns[k] = b; bar.appendChild(b);
});
var wait = document.createElement('p'); wait.className = 'tt-ltab-wait'; wait.textContent = L.wait;
hdr.insertAdjacentElement('afterend', bar); bar.insertAdjacentElement('afterend', wait);
function set(k, from) {
var de = document.documentElement;
de.classList.toggle('tt-mode-log', k === 'log');
for (var x in btns) { btns[x].setAttribute('aria-selected', x === k ? 'true' : 'false'); btns[x].tabIndex = x === k ? 0 : -1; }
if (from !== 'init') {
try { localStorage.setItem(KEY, k); } catch (e) {}
try { History.prototype.replaceState.call(history, history.state, '', location.pathname + location.search + '#' + k); } catch (e) {} // GA の page_view を増やさないようにネイティブで
window.scrollTo(0, 0);
}
if (window.gtag) gtag('event', 'log_tab', { tab: k, from: from });
}
bar.addEventListener('keydown', function (e) {
if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
var k = document.documentElement.classList.contains('tt-mode-log') ? 'timer' : 'log';
set(k, 'click'); btns[k].focus(); e.preventDefault();
});
var h0 = window.__ttHash0 || location.hash; // 読み込み時に URL が整えられて # が消えるので、最初の # を使う
var first = h0 === '#log' ? 'log' : h0 === '#timer' ? 'timer' : '';
if (!first) { try { first = localStorage.getItem(KEY) || ''; } catch (e) {} }
if (first !== 'log' && first !== 'timer') {
var sg = false; try { sg = !!localStorage.getItem('sb-arsfocfjfwtlykfdkiea-auth-token'); } catch (e) {}
first = sg ? 'log' : 'timer';
}
set(first, 'init');
// 動いている間は html に tt-run-on（スマホのログのタブで、上に小さいタイマーを出す）
setInterval(function () { document.documentElement.classList.toggle('tt-run-on', !!(run && run.active && !run.finished)); }, 500);
window.addEventListener('hashchange', function () { if (location.hash === '#log' || location.hash === '#timer') set(location.hash.slice(1), 'hash'); });
})();
