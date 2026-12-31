'use strict';
/* TimerTrain データの窓（ヘッダーの「データ」・ホームの ⏱📅🔥 を押したときだけ読み込む）
 * - ログイン前: 見本をぼかして表示し、ログインの案内
 * - ログイン中: sync.js と同じ接続（window.__ttSb）で、本人の記録だけを読む（RLS）
 * - 無料は直近30日（11/16 から。記録はずっと保存）。12か月・全期間・CSV はプレミアム
 * - 表示はすべて textContent（記録の名前をHTMLとして扱わない）
 */
(function () {
  if (window.__ttData) return;
  var lang = document.documentElement.lang;
  if (['ja', 'en', 'es'].indexOf(lang) < 0) lang = 'ja';
  var PRODUCT = 'timertrain';
  var BILLING_ON = true; // 2026-10-30 販売開始
  var ACCT = '/account?l=' + lang + (window.DT ? '&from=donut' : '');
  function ev(name, p) { try { if (window.gtag) gtag('event', name, p || {}); } catch (e) {} }

  var T = {
    ja: {
      title: 'データ', close: '閉じる', loading: '読み込み中…', err: 'つながりませんでした。時間をおいてもう一度お試しください。',
      periods: [['7d', '7日'], ['30d', '30日'], ['12m', '12か月'], ['all', '全期間']],
      pjAll: 'すべて', pjNone: 'プロジェクトなし', pjOther: 'マイタイマー以外', filter: '表示するプロジェクト',
      lblBtn: function (n) { return n ? 'ラベル：' + n + 'つ' : 'ラベル：すべて'; }, lblFilter: '表示するラベル（複数選べます）', lblClear: 'すべて表示', pieOf: function (t) { return t + 'の割合'; },
      work: '作業の時間', workSub: '休憩を除く', days: '使った日数', runs: '回数', streak: '連続',
      daysV: function (n, of) { return of ? n + ' / ' + of + '日' : n + '日'; }, runsV: function (n) { return n + '回'; }, streakV: function (n) { return '🔥 ' + n + '日'; },
      chart: function (p) { return p === '12m' || p === 'all' ? '月ごとの作業の時間' : '日ごとの作業の時間'; },
      byPj: 'プロジェクトごと', byLabel: 'ラベル（区切りの名前）ごと', byTimer: 'マイタイマーごと', detail: 'くわしい記録',
      noSeg: '区切りの記録なし', noLabel: '名前なし', other: 'その他', brk: '休憩', brkNote: '休憩は作業の時間に入れません。',
      toBreak: '休憩にする', toWork: '作業に戻す', more: 'もっと見る', done: '完了', total: '合計',
      empty: 'この期間の記録はまだありません。ログインした状態でタイマーを15秒以上動かすと、ここに記録されます。',
      lockTitle: '始めた日からの記録をぜんぶ見返すなら、プレミアム',
      lockLead: BILLING_ON ? '無料プランは直近30日間を見られます。記録はそれより前の分もずっと残っているので、プレミアムにすると最初からさかのぼって見られます。' : '無料プランは直近30日間を見られます。それより前の記録も残っています（プレミアムは準備中です）。',
      plans: 'プランを見る', csv: 'CSVで保存', csvLock: 'CSVで保存（プレミアム）',
      by: { t: '分け方', l: 'ラベル', p: 'プロジェクト' }, byHint: 'ラベルにプロジェクトを付けると、ここに分かれて出ます（タイマー設定の名前の ▾ → 鉛筆）。',
      cmpUp: function (d) { return '前の7日より ＋' + d; }, cmpDn: function (d) { return '前の7日より −' + d; }, cmpEq: '前の7日と同じくらい',
      longT: function (d, v) { return d + 'に' + v + 'の長い記録があります'; }, longL: '止め忘れなら、時間を直すか消せます。', longGo: 'この日を見て直す', longOk: 'このままでよい',
      pg: { t: '今週のプロジェクト目標', edit: '目標を決める', chg: '目標を変える', left: function (d) { return 'あと ' + d; }, done: '🎉 達成！', of: function (a, b) { return a + ' / ' + b; }, perW: '1週間の目標（時間）', none: 'プロジェクトごとに「英語 週5時間」のような目標を決めると、今週あとどれくらいかが見えます。', noPj: '先にプロジェクトを作ると、目標を決められます。', mk: 'プロジェクトを作る', save: '保存', cancel: 'やめる', note: '週は日曜はじまり。0か空らんで目標なし。休憩は数えません。', lockT: 'プロジェクトごとの週の目標はプレミアム', exT: '見本', ex: [['📚 英語', 13200, 18000], ['💼 副業', 16200, 14400]] },
      outTitle: 'ログインすると、あなたのデータが見られます',
      outLead: '無料ログインで、記録はずっと保存。直近30日間の作業の時間・使った日数・連続日数と、プロジェクトやラベルごとのグラフが見られます。',
      outBtn: 'Googleで無料ログイン', reBtn: 'もう一度ログイン', sample: '見本',
      dayFmt: function (d) { return (d.getMonth() + 1) + '/' + d.getDate(); },
      monFmt: function (d) { return (d.getMonth() + 1) + '月'; },
      timeFmt: function (d) { return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); },
      wd: ['日', '月', '火', '水', '木', '金', '土'],
      dur: function (s) { var m = Math.round(s / 60), h = Math.floor(m / 60); return h ? h + '時間' + (m % 60 ? (m % 60) + '分' : '') : m + '分'; },
      csvHead: ['日付', '開始時刻', 'マイタイマー', 'プロジェクト', 'ラベル', '秒', '分', '休憩'], yes: 'はい', no: '',
      tapHint: '棒を押すと、その日の内訳が出ます'
    },
    en: {
      title: 'Data', close: 'Close', loading: 'Loading…', err: 'Could not connect. Please try again later.',
      periods: [['7d', '7 days'], ['30d', '30 days'], ['12m', '12 months'], ['all', 'All time']],
      pjAll: 'All', pjNone: 'No project', pjOther: 'Not a saved timer', filter: 'Project to show',
      lblBtn: function (n) { return n ? 'Labels: ' + n : 'Labels: all'; }, lblFilter: 'Labels to show (choose any)', lblClear: 'Show all', pieOf: function (t) { return t + ' — share'; },
      work: 'Work time', workSub: 'excluding breaks', days: 'Days used', runs: 'Sessions', streak: 'Streak',
      daysV: function (n, of) { return of ? n + ' / ' + of : String(n); }, runsV: function (n) { return String(n); }, streakV: function (n) { return '🔥 ' + n; },
      chart: function (p) { return p === '12m' || p === 'all' ? 'Work time per month' : 'Work time per day'; },
      byPj: 'By project', byLabel: 'By label (segment name)', byTimer: 'By saved timer', detail: 'Sessions',
      noSeg: 'No segment record', noLabel: 'No name', other: 'Other', brk: 'Breaks', brkNote: 'Breaks are not counted as work time.',
      toBreak: 'Mark as break', toWork: 'Count as work', more: 'Show more', done: 'Done', total: 'Total',
      empty: 'No records in this period yet. Run a timer for 15 seconds or more while signed in and it will show up here.',
      lockTitle: 'Look back at everything since day one with Premium',
      lockLead: BILLING_ON ? 'The free plan shows the last 30 days. Older records are kept for good, so with Premium you can look back to day one.' : 'The free plan shows the last 30 days. Older records are kept (Premium is coming soon).',
      plans: 'See plans', csv: 'Save as CSV', csvLock: 'Save as CSV (Premium)',
      by: { t: 'Group by', l: 'Label', p: 'Project' }, byHint: 'Give a label a project and it shows up here on its own (timer settings: ▾ next to the name → pencil).',
      cmpUp: function (d) { return '+' + d + ' vs. previous 7 days'; }, cmpDn: function (d) { return '−' + d + ' vs. previous 7 days'; }, cmpEq: 'About the same as the previous 7 days',
      longT: function (d, v) { return 'There is a long record of ' + v + ' on ' + d; }, longL: 'If you forgot to stop it, you can fix the time or delete it.', longGo: 'Open that day to fix it', longOk: 'It is correct',
      pg: { t: 'Project goals this week', edit: 'Set goals', chg: 'Change goals', left: function (d) { return d + ' to go'; }, done: '🎉 Goal reached!', of: function (a, b) { return a + ' / ' + b; }, perW: 'Weekly goal (hours)', none: 'Set a weekly goal for each project, like "Spanish, 5 hours a week", and see how much is left this week.', noPj: 'Create a project first, then set a goal for it.', mk: 'Create a project', save: 'Save', cancel: 'Cancel', note: 'Weeks start on Sunday. 0 or blank means no goal. Breaks are not counted.', lockT: 'Weekly goals by project are a Premium feature', exT: 'Example', ex: [['📚 Spanish', 13200, 18000], ['💼 Side project', 16200, 14400]] },
      outTitle: 'Sign in to see your data',
      outLead: 'With a free account your records are kept for good, and you can see the last 30 days: work time, days used, your streak, and charts by project and label.',
      outBtn: 'Sign in free with Google', reBtn: 'Sign in again', sample: 'Sample',
      dayFmt: function (d) { return (d.getMonth() + 1) + '/' + d.getDate(); },
      monFmt: function (d) { return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]; },
      timeFmt: function (d) { return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); },
      wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      dur: function (s) { var m = Math.round(s / 60), h = Math.floor(m / 60); return h ? h + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '') : m + 'm'; },
      csvHead: ['date', 'start', 'saved_timer', 'project', 'label', 'seconds', 'minutes', 'break'], yes: 'yes', no: '',
      tapHint: 'Tap a bar to see that day'
    },
    es: {
      title: 'Datos', close: 'Cerrar', loading: 'Cargando…', err: 'No se pudo conectar. Inténtalo más tarde.',
      periods: [['7d', '7 días'], ['30d', '30 días'], ['12m', '12 meses'], ['all', 'Todo']],
      pjAll: 'Todos', pjNone: 'Sin proyecto', pjOther: 'Sin temporizador guardado', filter: 'Proyecto',
      lblBtn: function (n) { return n ? 'Etiquetas: ' + n : 'Etiquetas: todas'; }, lblFilter: 'Etiquetas a mostrar (puedes elegir varias)', lblClear: 'Mostrar todas', pieOf: function (t) { return t + ' — proporción'; },
      work: 'Tiempo de trabajo', workSub: 'sin descansos', days: 'Días de uso', runs: 'Sesiones', streak: 'Racha',
      daysV: function (n, of) { return of ? n + ' / ' + of : String(n); }, runsV: function (n) { return String(n); }, streakV: function (n) { return '🔥 ' + n; },
      chart: function (p) { return p === '12m' || p === 'all' ? 'Tiempo de trabajo por mes' : 'Tiempo de trabajo por día'; },
      byPj: 'Por proyecto', byLabel: 'Por etiqueta (nombre del tramo)', byTimer: 'Por temporizador guardado', detail: 'Sesiones',
      noSeg: 'Sin registro de tramos', noLabel: 'Sin nombre', other: 'Otros', brk: 'Descansos', brkNote: 'Los descansos no cuentan como trabajo.',
      toBreak: 'Marcar como descanso', toWork: 'Contar como trabajo', more: 'Ver más', done: 'Completado', total: 'Total',
      empty: 'Aún no hay registros en este periodo. Usa un temporizador 15 segundos o más con la sesión iniciada y aparecerá aquí.',
      lockTitle: 'Con Premium ves todo desde el primer día',
      lockLead: BILLING_ON ? 'El plan gratis muestra los últimos 30 días. Los registros anteriores se guardan siempre, así que con Premium puedes verlos desde el primer día.' : 'El plan gratis muestra los últimos 30 días. Los registros anteriores se guardan (Premium llegará pronto).',
      plans: 'Ver planes', csv: 'Guardar como CSV', csvLock: 'Guardar como CSV (Premium)',
      by: { t: 'Agrupar por', l: 'Etiqueta', p: 'Proyecto' }, byHint: 'Asigna un proyecto a una etiqueta y aparecerá aquí por separado (ajustes: ▾ junto al nombre → lápiz).',
      cmpUp: function (d) { return '+' + d + ' que los 7 días anteriores'; }, cmpDn: function (d) { return '−' + d + ' que los 7 días anteriores'; }, cmpEq: 'Casi igual que los 7 días anteriores',
      longT: function (d, v) { return 'Hay un registro largo de ' + v + ' el ' + d; }, longL: 'Si olvidaste detenerlo, puedes corregir el tiempo o borrarlo.', longGo: 'Abrir ese día y corregir', longOk: 'Está bien así',
      pg: { t: 'Metas por proyecto esta semana', edit: 'Poner metas', chg: 'Cambiar metas', left: function (d) { return 'faltan ' + d; }, done: '🎉 ¡Meta cumplida!', of: function (a, b) { return a + ' / ' + b; }, perW: 'Meta semanal (horas)', none: 'Pon una meta semanal para cada proyecto, como «Inglés, 5 horas por semana», y mira cuánto te falta.', noPj: 'Primero crea un proyecto y luego ponle una meta.', mk: 'Crear un proyecto', save: 'Guardar', cancel: 'Cancelar', note: 'La semana empieza el lunes. 0 o vacío = sin meta. Los descansos no cuentan.', lockT: 'Las metas semanales por proyecto son de Premium', exT: 'Ejemplo', ex: [['📚 Inglés', 13200, 18000], ['💼 Proyecto propio', 16200, 14400]] },
      outTitle: 'Inicia sesión para ver tus datos',
      outLead: 'Con una cuenta gratis tus registros se guardan siempre y ves los últimos 30 días: tiempo de trabajo, días de uso, tu racha y gráficos por proyecto y etiqueta.',
      outBtn: 'Entrar gratis con Google', reBtn: 'Vuelve a iniciar sesión', sample: 'Ejemplo',
      dayFmt: function (d) { return d.getDate() + '/' + (d.getMonth() + 1); },
      monFmt: function (d) { return ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][d.getMonth()]; },
      timeFmt: function (d) { return d.getDate() + '/' + (d.getMonth() + 1) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); },
      wd: ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'],
      dur: function (s) { var m = Math.round(s / 60), h = Math.floor(m / 60); return h ? h + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min'; },
      csvHead: ['fecha', 'inicio', 'temporizador', 'proyecto', 'etiqueta', 'segundos', 'minutos', 'descanso'], yes: 'sí', no: '',
      tapHint: 'Toca una barra para ver ese día'
    }
  }[lang];
  /* 1日の流れ（ホームの「今日のログ」から開く）。無料で見られるのは今日を含めて FREE_DAYS 日 */
  var FREE_DAYS = 30; // 11/16: 7日→30日
  var TD = {
    ja: {
      views: [['day', 'ログ'], ['cal', 'カレンダー'], ['period', '集計']], today: '今日', yday: '昨日', prev: '前の日', next: '次の日',
      total: '休憩をのぞく合計', flow: '1日の流れ', now: 'いま', other: 'ほか', brk: '休憩',
      empty: 'この日の記録はありません。', emptyToday: 'まだ今日の記録はありません。ログインした状態でタイマーを15秒以上動かすと、ここに残ります。',
      lockT: 'それより前の日はプレミアム',
      lockL: function (n) { return '無料プランは直近' + n + '日間の1日の流れを見られます。記録はそれより前の分もずっと残っているので、プレミアムにすると最初からさかのぼって見られます。'; },
      note: function (n) { return '無料プランは直近' + n + '日間を見られます。'; },
      hours: ['0時', '6時', '12時', '18時', '24時'],
      lg: { later: '＋ あとから記録', more: 'もっと見る', none: '記録なし', open: function (d, v) { return d + ' ' + v + '（くわしく見る）'; }, memo: 'メモ', memoPh: '例：3章まで終わった', lockMore: 'それより前の日はプレミアムで見られます' },
      yr: { m: '月', y: '年', range: '表示する範囲', title: function (y) { return y + '年'; }, prev: '前の年', next: '次の年', lockT: '1年分のカレンダーはプレミアム', lockL: '1年の積み上げを1枚で見渡せます。日を押すとその日の記録も見られます。', mon: function (m) { return (m + 1) + '月'; } },
      fl: { lbl: 'ラベル', pj: 'プロジェクト', all: 'すべて' },
      cm: { label: 'ラベル', pie: '円', mode: '表示' }, pick: '日を押すと、その日の記録がここに出ます。', moreN: function (n) { return '＋' + n; },
      promo: {
        cal: ['前の月も、始めた日からずっと見返せる', 'プレミアムなら、カレンダーを最初の記録までさかのぼれます。'],
        log: ['30日より前のログも', '記録は無料でもずっと保存されています。プレミアムで始めた日までさかのぼれます。'],
        data: ['12か月・全期間のグラフとCSV', 'プレミアムで、積み上げた記録をまるごと見返せます。']
      },
      oldT: function (d) { return '30日より前の記録 ' + d + '日分は、消えずに保存されています'; },
      cal: { month: function (d) { return d.getFullYear() + '年' + (d.getMonth() + 1) + '月'; }, prev: '前の月', next: '次の月', wd: ['日', '月', '火', '水', '木', '金', '土'], mon: false, total: '休憩をのぞく合計', days: function (n) { return '記録した日 ' + n + '日'; }, best: function (n) { return '最長 ' + n + '日連続'; }, short: '短い', long: '長い', lockT: 'それより前の月はプレミアム', open: function (d, v) { return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + v + '（ログで見る）'; }, pp: ['（', '）', '、'], none: '記録なし', locked: 'プレミアムで見られます' },
      tinyShow: function (n) { return '1分未満の記録 ' + n + '件を表示'; }, tinyHide: '1分未満の記録をかくす',
      ed: { btn: '時間を変える', start: '始めた時刻', len: '分', sum: '合計', save: '保存', cancel: 'やめる', del: 'この記録を消す', delSure: 'もう一度押すと消えます', running: '動いている記録は、止めてから変えられます。', recent: 'ほかの画面で動いているかもしれません（1〜2分前まで記録が届いていました）。止めてから変えてください。', force: '動いていないので変える', end: '終わった時刻', errOrder: '終わりが始まりより前になっています', saved: '記録を変えました', deleted: '記録を消しました', errEnd: '終わりが今より後になっています', errLen: '長さは合わせて1分〜12時間にしてください', errSave: '保存できませんでした。時間をおいてもう一度お試しください。', errDel: '消せませんでした。時間をおいてもう一度お試しください。' },
      date: function (d) { return (d.getMonth() + 1) + '月' + d.getDate() + '日（' + '日月火水木金土'.charAt(d.getDay()) + '）'; }
    },
    en: {
      views: [['day', 'Log'], ['cal', 'Calendar'], ['period', 'Stats']], today: 'Today', yday: 'Yesterday', prev: 'Previous day', next: 'Next day',
      total: 'Total, excluding breaks', flow: 'Your day', now: 'Now', other: 'Others', brk: 'Break',
      empty: 'No records on this day.', emptyToday: 'No record yet today. Run a timer for 15 seconds or more while signed in and it shows up here.',
      lockT: 'Earlier days are Premium',
      lockL: function (n) { return 'The free plan shows your day for the last ' + n + ' days. Older records are kept for good, so with Premium you can look back to day one.'; },
      note: function (n) { return 'The free plan shows the last ' + n + ' days.'; },
      hours: ['0', '6', '12', '18', '24'],
      lg: { later: '+ Log past time', more: 'Show more', none: 'No record', open: function (d, v) { return d + ', ' + v + ' (show details)'; }, memo: 'Note', memoPh: 'e.g. finished chapter 3', lockMore: 'Earlier days are available with Premium' },
      yr: { m: 'Month', y: 'Year', range: 'Range', title: function (y) { return String(y); }, prev: 'Previous year', next: 'Next year', lockT: 'The year calendar is Premium', lockL: 'See a whole year of effort on one page. Tap a day to see its records.', mon: function (m) { return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m]; } },
      fl: { lbl: 'Labels', pj: 'Project', all: 'All' },
      cm: { label: 'Labels', pie: 'Pies', mode: 'View' }, pick: 'Tap a day to see its records here.', moreN: function (n) { return '+' + n; },
      promo: {
        cal: ['Look back at every month since day one', 'With Premium, the calendar goes all the way back to your first record.'],
        log: ['Your log from more than 30 days ago', 'Your records are kept for good, even for free. Premium lets you look back to day one.'],
        data: ['12-month and all-time charts, plus CSV', 'Premium lets you look back at everything you have built up.']
      },
      oldT: function (d) { return 'Your ' + d + (d === 1 ? ' day' : ' days') + ' of records from more than 30 days ago are kept safe'; },
      cal: { month: function (d) { return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getMonth()] + ' ' + d.getFullYear(); }, prev: 'Previous month', next: 'Next month', wd: ['S', 'M', 'T', 'W', 'T', 'F', 'S'], mon: false, total: 'Total, excluding breaks', days: function (n) { return n + ' day' + (n === 1 ? '' : 's') + ' recorded'; }, best: function (n) { return 'Longest streak ' + n + ' day' + (n === 1 ? '' : 's'); }, short: 'Short', long: 'Long', lockT: 'Earlier months are Premium', open: function (d, v) { return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getDate() + ', ' + v + ' (open in log)'; }, pp: [' (', ')', ', '], none: 'No record', locked: 'Available with Premium' },
      tinyShow: function (n) { return 'Show ' + n + ' record' + (n > 1 ? 's' : '') + ' under 1 min'; }, tinyHide: 'Hide records under 1 min',
      ed: { btn: 'Change times', start: 'Started at', len: 'min', sum: 'Total', save: 'Save', cancel: 'Cancel', del: 'Delete this record', delSure: 'Tap again to delete', running: 'Stop this record before changing it.', recent: 'This may still be running on another screen (it was saving a minute or two ago). Stop it, then change it.', force: 'It is not running — change it', end: 'Ended at', errOrder: 'The end is before the start', saved: 'Record updated', deleted: 'Record deleted', errEnd: 'The end is later than now', errLen: 'Keep the total between 1 minute and 12 hours', errSave: 'Could not save. Please try again in a moment.', errDel: 'Could not delete. Please try again in a moment.' },
      date: function (d) { return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ', ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getDate(); }
    },
    es: {
      views: [['day', 'Registro'], ['cal', 'Calendario'], ['period', 'Resumen']], today: 'Hoy', yday: 'Ayer', prev: 'Día anterior', next: 'Día siguiente',
      total: 'Total sin descansos', flow: 'Tu día', now: 'Ahora', other: 'Otros', brk: 'Descanso',
      empty: 'No hay registros este día.', emptyToday: 'Aún no hay registros hoy. Usa un temporizador 15 segundos o más con la sesión iniciada y aparecerá aquí.',
      lockT: 'Los días anteriores son Premium',
      lockL: function (n) { return 'El plan gratis muestra tu día de los últimos ' + n + ' días. Los registros anteriores se guardan siempre, así que con Premium puedes verlos desde el primer día.'; },
      note: function (n) { return 'El plan gratis muestra los últimos ' + n + ' días.'; },
      hours: ['0', '6', '12', '18', '24'],
      lg: { later: '+ Añadir tiempo pasado', more: 'Ver más', none: 'Sin registro', open: function (d, v) { return d + ', ' + v + ' (ver detalles)'; }, memo: 'Nota', memoPh: 'p. ej. terminé el capítulo 3', lockMore: 'Los días anteriores están en Premium' },
      yr: { m: 'Mes', y: 'Año', range: 'Rango', title: function (y) { return String(y); }, prev: 'Año anterior', next: 'Año siguiente', lockT: 'El calendario anual es Premium', lockL: 'Mira todo un año de esfuerzo en una página. Toca un día para ver sus registros.', mon: function (m) { return ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][m]; } },
      fl: { lbl: 'Etiquetas', pj: 'Proyecto', all: 'Todo' },
      cm: { label: 'Etiquetas', pie: 'Círculos', mode: 'Vista' }, pick: 'Toca un día para ver sus registros aquí.', moreN: function (n) { return '+' + n; },
      promo: {
        cal: ['Revisa todos los meses desde el primer día', 'Con Premium, el calendario llega hasta tu primer registro.'],
        log: ['Tu registro de hace más de 30 días', 'Tus registros se guardan siempre, también gratis. Con Premium puedes volver al primer día.'],
        data: ['Gráficos de 12 meses y de todo, y CSV', 'Con Premium puedes ver todo lo que has acumulado.']
      },
      oldT: function (d) { return 'Tus ' + d + (d === 1 ? ' día' : ' días') + ' de registros de hace más de 30 días están guardados'; },
      cal: { month: function (d) { return ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][d.getMonth()] + ' de ' + d.getFullYear(); }, prev: 'Mes anterior', next: 'Mes siguiente', wd: ['L', 'M', 'X', 'J', 'V', 'S', 'D'], mon: true, total: 'Total sin descansos', days: function (n) { return n + ' día' + (n === 1 ? '' : 's') + ' con registro'; }, best: function (n) { return 'Racha más larga: ' + n + ' día' + (n === 1 ? '' : 's'); }, short: 'Poco', long: 'Mucho', lockT: 'Los meses anteriores son Premium', open: function (d, v) { return d.getDate() + ' de ' + ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][d.getMonth()] + ', ' + v + ' (ver en el registro)'; }, pp: [' (', ')', ', '], none: 'Sin registro', locked: 'Disponible con Premium' },
      tinyShow: function (n) { return 'Mostrar ' + n + ' registro' + (n > 1 ? 's' : '') + ' de menos de 1 min'; }, tinyHide: 'Ocultar registros de menos de 1 min',
      ed: { btn: 'Cambiar tiempos', start: 'Empezó a las', len: 'min', sum: 'Total', save: 'Guardar', cancel: 'Cancelar', del: 'Borrar este registro', delSure: 'Toca otra vez para borrar', running: 'Detén este registro antes de cambiarlo.', recent: 'Puede que siga en marcha en otra pantalla (se guardaba hace uno o dos minutos). Detenlo y luego cámbialo.', force: 'No está en marcha: cambiar', end: 'Terminó a las', errOrder: 'El final es anterior al inicio', saved: 'Registro cambiado', deleted: 'Registro borrado', errEnd: 'El final es posterior a ahora', errLen: 'El total debe estar entre 1 minuto y 12 horas', errSave: 'No se pudo guardar. Inténtalo de nuevo en un momento.', errDel: 'No se pudo borrar. Inténtalo de nuevo en un momento.' },
      date: function (d) { return ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][d.getDay()] + ' ' + d.getDate() + ' ' + ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][d.getMonth()]; }
    }
  }[lang];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  // 11/15: ラベルの色（タイマー画面と同じ。11/17 から16色）。クラス lc0〜lc15
  function lcOf(l) { return l === '\u0000' ? 'g' : 'lc' + (window.__ttLabelColorIdx ? window.__ttLabelColorIdx(l) : 0); }
  function isLt(cls) { var m = /^lc(\d+)$/.exec(cls || ''); return !!m ? Number(m[1]) >= 16 && Number(m[1]) < 72 : /^s[1-8]$/.test(cls || '') && !palNow().dark; }
  // 12/31: いまのパレット（app.js の window.__ttPal）
  function palNow() { var P = window.__ttPal; return P ? P.list[P.cur()] : { colors: function () { return []; }, heat: '122, 131, 222', dark: false }; }
  // 12/31: データの画面はドーナツ版も TimerTrain と同じ見た目（ドーナツの生地は見にくいのでやめた・えりなさん）
  var DTM = false;
  var SPR = ['#A5DDEB', '#F8DE7E', '#FFFDF5', '#C6B0E8', '#F1A9BD'];
  function svgN(tag, a) { var n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (var k in a) n.setAttribute(k, a[k]); return n; }
  function dough(svg, cx, cy, r, w) { svg.appendChild(svgN('circle', { cx: cx, cy: cy, r: r, fill: 'none', 'stroke-width': w, class: 'ttd-dough' })); }
  function sprinkles(svg, cx, cy, r, band, n, len, wid) {
    return; // 11/20: スプリンクルは見にくいので出さない（えりなさん）
    var g = svgN('g', { class: 'ttd-spr', 'aria-hidden': 'true' });
    for (var i = 0; i < n; i++) {
      var a = (i * 360 / n + (i % 2 ? 360 / n * 0.45 : 0)) * Math.PI / 180, rr = r + ((i % 3) - 1) * band * 0.28;
      var x = cx + rr * Math.cos(a), y = cy + rr * Math.sin(a), rot = (i * 67) % 180;
      g.appendChild(svgN('rect', { x: (x - wid / 2).toFixed(2), y: (y - len / 2).toFixed(2), width: wid, height: len, rx: wid / 2, fill: SPR[i % SPR.length], transform: 'rotate(' + rot + ' ' + x.toFixed(2) + ' ' + y.toFixed(2) + ')' }));
    }
    svg.appendChild(g);
  }
  /* ラベルの名前変更（settings.data.labelMap）。過去の記録は新しい名前で集計する */
  var LM = {};
  function setLM(sd) {
    LM = (sd && sd.labelMap && typeof sd.labelMap === 'object' && !Array.isArray(sd.labelMap)) ? sd.labelMap : {};
    LPJ = (sd && sd.labelProject && typeof sd.labelProject === 'object' && !Array.isArray(sd.labelProject)) ? sd.labelProject : {};
  }
  // 11/18: プロジェクトはラベルごと（settings.data.labelProject）。なければ「プロジェクトなし」
  var LPJ = {};
  function pjOf(label, ok) { var id = Object.prototype.hasOwnProperty.call(LPJ, label) ? LPJ[label] : ''; return typeof id === 'string' && id && ok[id] ? id : '__none'; }
  function aliasL(l) { l = String(l == null ? '' : l); for (var i = 0; i < 5 && Object.prototype.hasOwnProperty.call(LM, l) && typeof LM[l] === 'string'; i++) l = LM[l].slice(0, 30); return l; }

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

  /* ---------- 窓 ---------- */
  var back = null, box = null, body = null, lastFocus = null;
  function build() {
    back = el('div', { cls: 'ttd-back', hidden: '' });
    box = el('div', { cls: 'ttd', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ttd-title' });
    var x = el('button', { type: 'button', cls: 'ttd-x', 'aria-label': T.close, text: '×' });
    x.addEventListener('click', close);
    palBtn = el('button', { type: 'button', cls: 'ttd-csv ttd-palb', 'aria-expanded': 'false', text: TC.btn }); palBtn.addEventListener('click', togglePal);
    palBox = el('div', { cls: 'ttd-pal', hidden: '' });
    box.appendChild(el('div', { cls: 'ttd-head' }, [el('h2', { id: 'ttd-title', text: T.title }), window.__ttPal ? palBtn : null, x]));
    box.appendChild(palBox);
    body = el('div', { cls: 'ttd-body' });
    box.appendChild(body);
    back.appendChild(box);
    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    document.addEventListener('keydown', function (e) {
      if (back.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'Tab') { // 窓の中でフォーカスを回す
        var f = box.querySelectorAll('button:not([disabled]), a[href], select, [tabindex="0"]');
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    }, true);
    document.body.appendChild(back);
  }
  var TC = { ja: { btn: '🎨 色', title: 'ラベルとグラフの色', use: '使っています', lock: 'プレミアム', keep: function (n) { return '自分で選んだ色（' + n + 'つ）は、そのまま残しています。'; }, all: '選んだ色も外して、このパレットにそろえる', sure: 'もう一度押すと、そろえます', tryT: function (n) { return '「' + n + '」をお試し中です'; }, tryL: '窓を閉じると元の色に戻ります。プレミアムならずっと使えて、色も1つずつ選べます。', back: '元の色に戻す' },
    en: { btn: '🎨 Colors', title: 'Label and chart colors', use: 'In use', lock: 'Premium', keep: function (n) { return 'Colors you picked yourself (' + n + ') are kept as they are.'; }, all: 'Clear my picks and match this palette', sure: 'Tap again to match them all', tryT: function (n) { return 'Trying \u201c' + n + '\u201d'; }, tryL: 'It goes back when you close this window. With Premium you can keep it, and pick any of its colors one by one.', back: 'Go back' },
    es: { btn: '🎨 Colores', title: 'Colores de etiquetas y gráficos', use: 'En uso', lock: 'Premium', keep: function (n) { return 'Los colores que elegiste (' + n + ') se mantienen.'; }, all: 'Quitar los que elegí e igualar a esta paleta', sure: 'Toca otra vez para igualarlos', tryT: function (n) { return 'Probando «' + n + '»'; }, tryL: 'Al cerrar esta ventana vuelve el color anterior. Con Premium puedes quedártela y elegir sus colores uno a uno.', back: 'Volver al anterior' } }[lang];
  // パレットに合わせて、プロジェクトの色（s1〜s8）と1年カレンダーの濃淡も替える
  function paintPal() {
    var p = palNow(), c = p.colors();
    for (var i = 0; i < 8; i++) if (c[i]) box.style.setProperty('--ttd-s' + (i + 1), c[i]);
    box.style.setProperty('--heat', p.heat);
  }
  function redraw() {
    paintPal(); drawPal();
    if (!signedLocal() || !S.sb) { if (body.querySelector('.ttd-sample')) renderOut(false); return; }
    keepScroll(function () { if (S.view === 'day') { if (S.ld) renderLog(); } else if (S.view === 'cal') { if (S.cd) renderCal(); } else if (S.data) render(false); });
  }
  var palBox = null, palBtn = null, palSure = false;
  function togglePal() {
    palSure = false; palBox.hidden = !palBox.hidden; palBtn.setAttribute('aria-expanded', palBox.hidden ? 'false' : 'true');
    if (!palBox.hidden) { ev('pal_open', { member: member() }); drawPal(); }
  }
  function drawPal() {
    var P = window.__ttPal; if (!P || palBox.hidden) return;
    palBox.textContent = '';
    palBox.appendChild(el('p', { cls: 'ttd-pal-h', text: TC.title }));
    var cur = P.cur(), prem = !!window.__ttPremium, row = el('div', { cls: 'ttd-pal-g', role: 'group', 'aria-label': TC.title });
    P.list.forEach(function (p, i) {
      var lk = !p.free && !prem, b = el('button', { type: 'button', cls: 'ttd-pal-c' + (i === cur ? ' on' : ''), 'aria-pressed': i === cur ? 'true' : 'false' }, [
        el('span', { cls: 'ttd-pal-n' }, [el('b', { text: p.name }), el('span', { text: i === cur && !(window.__ttPalTry >= 0) ? '✓ ' + TC.use : lk ? '🔒 ' + TC.lock : '' })]),
        el('span', { cls: 'ttd-pal-d', 'aria-hidden': 'true' }, p.colors().map(function (c) { var d = el('i'); d.style.background = c; return d; }))
      ]);
      b.addEventListener('click', async function () {
        palSure = false;
        if (lk) { window.__ttPalTry = i; ev('pal_try', { pal: p.k, member: member() }); redraw(); }
        else if (window.__ttPalTry >= 0 && !prem) { window.__ttPalTry = undefined; redraw(); }
        else if (i !== cur && window.__ttPalSave) {
          palBox.setAttribute('aria-busy', 'true');
          var ok = await window.__ttPalSave(p.k, false); palBox.removeAttribute('aria-busy');
          if (ok) { ev('pal_set', { pal: p.k }); redraw(); } else palBox.appendChild(el('p', { cls: 'ttd-msg err', role: 'alert', text: T.err }));
        }
        var f = palBox.querySelectorAll('.ttd-pal-c')[i]; if (f) f.focus({ preventScroll: true });
      });
      row.appendChild(b);
    });
    palBox.appendChild(row);
    if (window.__ttPalTry >= 0) {
      var bk = el('button', { type: 'button', cls: 'ttd-csv', text: TC.back }), a = el('a', { cls: 'ttd-btn', href: (lang === 'en' ? '/en-pricing' : lang === 'es' ? '/es-pricing' : '/pricing') + '#buy', text: T.plans });
      bk.addEventListener('click', function () { window.__ttPalTry = undefined; redraw(); });
      a.addEventListener('click', function () { ev('pal_cta', { from: 'data', pal: P.list[P.cur()].k }); ev('data_see_plans', { view: S.view, from: 'pal' }); });
      palBox.appendChild(el('div', { cls: 'ttd-pal-try', role: 'status' }, [el('p', null, [el('b', { text: '👑 ' + TC.tryT(P.list[P.cur()].name) }), el('span', { text: TC.tryL })]), el('div', { cls: 'ttd-long-b' }, [a, bk])]));
      return;
    }
    var n = Object.keys(window.__ttLC || {}).length;
    if (n && signedLocal()) {
      var al = el('button', { type: 'button', cls: 'ttd-csv', text: palSure ? TC.sure : TC.all });
      al.addEventListener('click', async function () {
        if (!palSure) { palSure = true; drawPal(); var f = palBox.querySelector('.ttd-pal-k .ttd-csv'); if (f) f.focus({ preventScroll: true }); return; }
        al.disabled = true; var ok = await window.__ttPalSave(P.list[P.cur()].k, true); palSure = false;
        if (ok) { ev('pal_all', { n: n }); redraw(); } else { al.disabled = false; palBox.appendChild(el('p', { cls: 'ttd-msg err', role: 'alert', text: T.err })); }
      });
      palBox.appendChild(el('div', { cls: 'ttd-pal-k' }, [el('span', { text: TC.keep(n) }), al]));
    }
  }
  function open(src) {
    if (!back) build();
    window.__ttPalTry = undefined; paintPal();
    lastFocus = document.activeElement;
    back.hidden = false;
    document.documentElement.classList.add('ttd-open');
    box.querySelector('.ttd-x').focus();
    S.dayEv = 0;
    S.view = src === 'today' ? 'day' : src === 'cal' ? 'cal' : 'period';
    if (src === 'today' || src === 'cal') { S.day = today0(); S.dayOpen = true; S.month = null; S.calYear = false; S.year = 0; }
    S.from = src || '';
    ev('data_open', { from: src || '', member: member() });
    start();
  }
  function member() { return signedLocal() ? (window.__ttPremium ? 'premium' : 'free') : 'guest'; }
  function today0() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function close() {
    if (!back || back.hidden) return;
    back.hidden = true; palBox.hidden = true; palBtn.setAttribute('aria-expanded', 'false');
    if (window.__ttPalTry >= 0) { window.__ttPalTry = undefined; }
    if (window.__ttOnLabelColors) { try { window.__ttOnLabelColors(); } catch (e) {} }
    document.documentElement.classList.remove('ttd-open');
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }

  /* ---------- 状態 ---------- */
  var S = { period: '7d', filter: 'all', labels: [], lblOpen: false, data: null, loadedFor: null, more: 10, sel: -1 };
  function signedLocal() { try { return !!localStorage.getItem('sb-arsfocfjfwtlykfdkiea-auth-token'); } catch (e) { return false; } }
  async function waitSb() {
    for (var i = 0; i < 60; i++) {
      if (window.__ttSb) return window.__ttSb;
      if (window.__ttSignedOut) return null;
      await new Promise(function (r) { setTimeout(r, 100); });
    }
    return window.__ttSb || null;
  }
  async function start() {
    if (!signedLocal()) { renderOut(false); return; }
    body.textContent = '';
    body.appendChild(el('p', { cls: 'ttd-msg', text: T.loading }));
    var sb = await waitSb();
    if (!sb) { renderOut(true); return; }
    S.sb = sb;
    if (!window.__ttPremium && S.period !== '7d' && S.period !== '30d') S.period = '7d';
    if (S.view === 'day') ev('day_view', { from: S.from, member: member() });
    if (S.view === 'cal') ev('cal_view', { member: member(), from: 'head' });
    await show();
  }
  /* いまの表示（1日／期間）を読み込んで描く */
  async function show() {
    try {
      if (S.view === 'day') { await loadLog(S.sb); if (S.dayOpen && S.day) await loadDay(S.sb); } else if (S.view === 'cal') { await loadCal(S.sb); if (calDayOn()) await loadDay(S.sb); } else await load(S.sb);
    } catch (e) { body.textContent = ''; body.appendChild(el('p', { cls: 'ttd-msg err', role: 'status', text: T.err })); return; }
    if (S.view === 'day') renderLog(); else if (S.view === 'cal') renderCal(); else render(false);
  }

  /* ---------- 読み込み（1000件ずつ） ---------- */
  function periodStart(p) {
    var d = new Date(); d.setHours(0, 0, 0, 0);
    if (p === '7d') { d.setDate(d.getDate() - 6); return d; }
    if (p === '30d') { d.setDate(d.getDate() - 29); return d; }
    if (p === '12m') { d.setDate(1); d.setMonth(d.getMonth() - 11); return d; }
    return null; // 全期間
  }
  async function all(make, max) {
    var out = [];
    for (var i = 0; i < max; i += 1000) {
      var r = await make(i, i + 999);
      if (r.error) throw r.error;
      var rows = r.data || [];
      out = out.concat(rows);
      if (rows.length < 1000) break;
    }
    return out;
  }
  async function load(sb) {
    var key = S.period;
    if (S.data && S.loadedFor === key && Date.now() - S.data.at < 60000) return;
    var st0 = periodStart(S.period), st = st0;
    if (S.period === '7d') { st = new Date(st0); st.setDate(st.getDate() - 7); } // 12/31: 前の7日とくらべるため、もう7日前から読む
    var logs = await all(function (a, b) {
      var q = sb.from('usage_logs').select('id,started_at,total_secs,timer_id,completed,config').eq('product', PRODUCT);
      if (st) q = q.gte('started_at', st.toISOString());
      return q.order('started_at', { ascending: true }).range(a, b);
    }, 50000);
    var segs = await all(function (a, b) {
      var q = sb.from('usage_segments').select('log_id,seq,label,secs').eq('product', PRODUCT);
      if (st) q = q.gte('started_at', new Date(st.getTime() - 86400000).toISOString());
      return q.order('started_at', { ascending: true }).range(a, b);
    }, 200000);
    var rt = await sb.from('timers').select('id,name,project_id').eq('product', PRODUCT).limit(1000);
    var rp = await sb.from('projects').select('id,name,sort,created_at').eq('product', PRODUCT).order('sort').order('created_at').limit(100);
    var rset = await sb.from('settings').select('data').eq('product', PRODUCT).maybeSingle();
    var sd = (!rset.error && rset.data && rset.data.data) || {};
    setLM(sd);
    S.sb = sb;
    S.data = prepare(logs, segs, rt.error ? [] : rt.data || [], rp.error ? [] : rp.data || [], (sd.breaks && typeof sd.breaks === 'object') ? sd.breaks : {}, st);
    S.data.prev = st0 && st < st0 ? S.data.list.filter(function (e) { return e.t < st0; }) : null;
    if (S.data.prev) S.data.list = S.data.list.filter(function (e) { return e.t >= st0; });
    S.data.start = st0;
    S.data.pjGoal = cleanPjGoal(sd.pjGoal);
    S.data.pjHide = Array.isArray(sd.pjHide) ? sd.pjHide.slice(0, 200) : []; // 2027/1/1: アーカイブしたプロジェクト
    S.loadedFor = key;
    if (S.filter !== 'all' && S.filter !== '__none' && !S.data.pjNames[S.filter]) S.filter = 'all';
  }

  /* ---------- 集計 ---------- */
  var BREAK_RE = /休憩|きゅうけい|やすみ|break|rest|descanso|pausa|recreo/i;
  function prepare(logs, segs, timers, projects, breaks, st) {
    var tmap = {}; timers.forEach(function (t) { tmap[t.id] = t; });
    var pjNames = {}; projects.forEach(function (p) { pjNames[p.id] = p.name; });
    var byLog = {}; segs.forEach(function (g) { (byLog[g.log_id] = byLog[g.log_id] || []).push(g); });
    var list = [];
    logs.forEach(function (l) {
      var t = new Date(l.started_at);
      if (isNaN(t) || (st && t < st)) return;
      var tm = l.timer_id && tmap[l.timer_id];
      var g = (byLog[l.id] || []).slice().sort(function (a, b) { return (a.seq || 0) - (b.seq || 0); });
      var parts = g.length ? g.map(function (x) { var lb = aliasL(x.label || ''); return { label: lb, secs: Math.max(0, Number(x.secs) || 0), seg: true, pj: pjOf(lb, pjNames) }; })
        : [{ label: '\u0000', secs: Math.max(0, Number(l.total_secs) || 0), seg: false, pj: '__none' }];
      var cfg = (l.config && typeof l.config === 'object') ? l.config : {};
      list.push({ id: l.id, t: t, timerId: tm ? tm.id : null, timerName: tm ? (tm.name || '') : (typeof cfg.name === 'string' ? cfg.name : ''),
        parts: parts, done: !!l.completed });
    });
    return { at: Date.now(), list: list, projects: projects, pjNames: pjNames, tmap: tmap, breaks: breaks, start: st };
  }
  function isBreak(D, label) {
    if (label === '\u0000') return false;
    if (Object.prototype.hasOwnProperty.call(D.breaks, label)) return D.breaks[label] === 1;
    return BREAK_RE.test(label);
  }
  function buckets(D) {
    var out = [], now = new Date(), d;
    if (S.period === '7d' || S.period === '30d') {
      var n = S.period === '7d' ? 7 : 30;
      d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (n - 1));
      for (var i = 0; i < n; i++) { var x = new Date(d); x.setDate(d.getDate() + i); out.push({ d: x, month: false }); }
    } else {
      var first = S.period === '12m' ? periodStart('12m') : null;
      if (!first) {
        first = new Date(now.getFullYear(), now.getMonth(), 1);
        D.list.forEach(function (e) { var m = new Date(e.t.getFullYear(), e.t.getMonth(), 1); if (m < first) first = m; });
      }
      d = new Date(first.getFullYear(), first.getMonth(), 1);
      while (d <= now && out.length < 240) { out.push({ d: new Date(d), month: true }); d.setMonth(d.getMonth() + 1); }
    }
    return out;
  }
  function idxOf(B, t) {
    if (!B.length) return -1;
    if (B[0].month) { var k = (t.getFullYear() - B[0].d.getFullYear()) * 12 + t.getMonth() - B[0].d.getMonth(); return k >= 0 && k < B.length ? k : -1; }
    var day = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    var i = Math.round((day - B[0].d) / 86400000); return i >= 0 && i < B.length ? i : -1;
  }
  function dayKey(d) { return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function compute(D) {
    var F = S.filter;
    // 11/15: ラベルでもしぼれる（複数）。選んだラベルの区切りだけを数える
    var LS = null;
    if (S.labels && S.labels.length) { LS = {}; S.labels.forEach(function (l) { LS[l] = 1; }); }
    var mode = (F === 'all' && D.projects.length && !LS && byMode() === 'pj') ? 'pj' : 'label'; // 12/31: 最初はラベルで分ける
    var rows = D.list.filter(function (e) {
      return e.parts.some(function (p) { return (F === 'all' || p.pj === F) && (!LS || LS[p.label]); });
    });
    var B = buckets(D);
    B.forEach(function (b) { b.v = {}; b.total = 0; });
    var tot = {}, labels = {}, brkL = {}, timers = {}, work = 0, brk = 0, days = {};
    rows.forEach(function (e) {
      var i = idxOf(B, e.t);
      days[dayKey(e.t)] = 1;
      e.work = 0; e.brk = 0;
      e.parts.forEach(function (p) {
        if (LS && !LS[p.label]) return;
        if (F !== 'all' && p.pj !== F) return;
        if (isBreak(D, p.label)) { e.brk += p.secs; brk += p.secs; brkL[p.label] = (brkL[p.label] || 0) + p.secs; return; }
        e.work += p.secs; work += p.secs;
        labels[p.label] = (labels[p.label] || 0) + p.secs;
        var k = mode === 'pj' ? p.pj : p.label;
        tot[k] = (tot[k] || 0) + p.secs;
        if (i >= 0) { B[i].v[k] = (B[i].v[k] || 0) + p.secs; B[i].total += p.secs; }
      });
      if (e.timerId) timers[e.timerId] = (timers[e.timerId] || 0) + e.work;
    });
    // 系列の順番と色: プロジェクトは並び順（色は名前ではなくプロジェクトに付く）、ラベルは多い順に7つ＋その他
    var series = [];
    if (mode === 'pj') {
      D.projects.forEach(function (p) { if (tot[p.id]) series.push({ k: p.id, name: p.name }); });
      if (tot.__none) series.push({ k: '__none', name: T.pjNone });
    } else {
      Object.keys(tot).sort(function (a, b) { return tot[b] - tot[a]; }).forEach(function (k) {
        series.push({ k: k, name: k === '\u0000' ? T.noSeg : (k || T.noLabel) });
      });
    }
    var shown = series.slice(0, series.length > 8 ? 7 : 8);
    var rest = series.slice(shown.length);
    if (rest.length) {
      var restKeys = {}; rest.forEach(function (s) { restKeys[s.k] = 1; });
      var o = { k: '\u0001', name: T.other, gray: true };
      tot['\u0001'] = 0; rest.forEach(function (s) { tot['\u0001'] += tot[s.k]; });
      B.forEach(function (b) { var v = 0; for (var k in b.v) if (restKeys[k]) { v += b.v[k]; delete b.v[k]; } if (v) b.v['\u0001'] = v; });
      shown.push(o);
    }
    var slot = 0;
    shown.forEach(function (s) { if (s.gray || s.k === '\u0000' || s.k === '__none') s.cls = 'g'; else s.cls = mode === 'label' ? lcOf(s.k) : 's' + (++slot); });
    return { mode: mode, rows: rows, B: B, series: shown, tot: tot, labels: labels, brkL: brkL, timers: timers, work: work, brk: brk, days: Object.keys(days).length };
  }

  // 12/31: 棒グラフの分け方（ラベル／プロジェクト）。選んだものを端末に覚える
  function byMode() { try { return localStorage.getItem('tt-data-by') === 'pj' ? 'pj' : 'label'; } catch (e) { return 'label'; } }
  function bySeg() {
    var seg = el('div', { cls: 'ttd-tabs ttd-by', role: 'group', 'aria-label': T.by.t }), cur = byMode();
    [['label', T.by.l], ['pj', T.by.p]].forEach(function (m) {
      var on = cur === m[0];
      var b = el('button', { type: 'button', cls: 'ttd-tab' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', text: m[1] });
      b.addEventListener('click', function () {
        if (on) return;
        try { localStorage.setItem('tt-data-by', m[0]); } catch (e) {}
        ev('data_by', { by: m[0] });
        keepScroll(function () { render(false); });
        var f = body.querySelector('.ttd-by .on'); if (f) f.focus({ preventScroll: true });
      });
      seg.appendChild(b);
    });
    return seg;
  }
  // 描き直してもスクロールの位置を保つ
  function keepScroll(fn) { var y = body.scrollTop; fn(); body.scrollTop = y; }
  // 前の7日の作業時間（いまのしぼり込みと同じ条件で）
  function prevWork(D) {
    var LS = null, w = 0; if (S.labels.length) { LS = {}; S.labels.forEach(function (l) { LS[l] = 1; }); }
    D.prev.forEach(function (e) { e.parts.forEach(function (p) { if ((LS && !LS[p.label]) || (S.filter !== 'all' && p.pj !== S.filter) || isBreak(D, p.label)) return; w += p.secs; }); });
    return w;
  }
  function cmpText(D, work) {
    if (!D.prev || !D.prev.length) return '';
    var d = work - prevWork(D);
    return Math.abs(d) < 300 ? T.cmpEq : d > 0 ? T.cmpUp(T.dur(d)) : T.cmpDn(T.dur(-d));
  }

  /* ---------- 長すぎる記録（止め忘れかも）のお知らせ（12/31） ---------- */
  var LONG = 6 * 3600;
  function longOk() { try { var a = JSON.parse(localStorage.getItem('tt-long-ok') || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; } }
  function longNote(D) {
    var ok = longOk(), hit = null, hv = 0, act = window.__ttActiveLogs ? window.__ttActiveLogs() : [];
    D.list.forEach(function (e) {
      if (ok.indexOf(String(e.id)) >= 0 || act.indexOf(e.id) >= 0) return;
      var v = 0; e.parts.forEach(function (p) { v += p.secs; });
      if (v >= LONG && v > hv) { hit = e; hv = v; }
    });
    if (!hit) return null;
    var go = el('button', { type: 'button', cls: 'ttd-btn', text: T.longGo }), okb = el('button', { type: 'button', cls: 'ttd-csv', text: T.longOk });
    var box = el('aside', { cls: 'ttd-long' }, [el('p', { cls: 'ttd-long-t', text: '⏰ ' + T.longT(TD.date(hit.t), T.dur(hv)) }), el('p', { cls: 'ttd-long-l', text: T.longL }), el('div', { cls: 'ttd-long-b' }, [go, okb])]);
    go.addEventListener('click', function () {
      ev('long_fix', {}); go.disabled = true;
      S.day = dayStart(hit.t); S.month = monthStart(hit.t); S.calYear = false; S.view = 'cal'; S.toDay = true; S.filter = 'all'; S.labels = [];
      show();
    });
    okb.addEventListener('click', function () {
      var a = longOk(); a.push(String(hit.id)); try { localStorage.setItem('tt-long-ok', JSON.stringify(a.slice(-100))); } catch (e) {}
      ev('long_ok', {}); keepScroll(function () { render(false); });
    });
    return box;
  }

  /* ---------- プロジェクトごとの週の目標（12/31、プレミアム） ----------
   * 保存: settings.data.pjGoal = { プロジェクトID: 1週間の分 }。休憩は数えない */
  function cleanPjGoal(g) {
    var o = {};
    if (g && typeof g === 'object' && !Array.isArray(g)) Object.keys(g).slice(0, 100).forEach(function (k) { var v = Math.round(Number(g[k])); if (/^[0-9a-zA-Z-]{1,40}$/.test(k) && v > 0 && v <= 10080) o[k] = v; });
    return o;
  }
  function weekStart() { var d = today0(), w = d.getDay(); d.setDate(d.getDate() - (TD.cal.mon ? (w + 6) % 7 : w)); return d; }
  function weekByPj(D) {
    var w0 = weekStart(), o = {};
    D.list.forEach(function (e) { if (e.t < w0) return; e.parts.forEach(function (p) { if (p.pj === '__none' || isBreak(D, p.label)) return; o[p.pj] = (o[p.pj] || 0) + p.secs; }); });
    return o;
  }
  function pjGoalRow(name, cls, v, g) {
    var pc = Math.min(100, Math.floor(v / g * 100)), G = T.pg;
    var fill = el('span', { cls: cls }); fill.style.width = pc + '%';
    return el('li', { cls: 'ttd-pg-r' + (v >= g ? ' ok' : '') }, [
      el('span', { cls: 'ttd-pg-n' }, [el('span', { cls: 'ttd-sw ' + cls, 'aria-hidden': 'true' }), el('span', { text: name })]),
      el('span', { cls: 'ttd-pg-v' }, [el('b', { text: v >= g ? G.done : G.left(T.dur(Math.max(60, g - v))) }), el('span', { text: G.of(T.dur(v), T.dur(g)) })]),
      el('span', { cls: 'ttd-pg-bar', 'aria-hidden': 'true' }, [fill])
    ]);
  }
  function pjHid(D, id) { return !!D.pjHide && D.pjHide.indexOf(id) >= 0; }
  function pjGoalSec(D, sample) {
    var G = T.pg, prem = !!window.__ttPremium || sample, sec = el('section', { cls: 'ttd-sec ttd-pg' }), goals = (!sample && window.__ttPj && window.__ttPj.goals()) || D.pjGoal || {};
    var pjsA = D.projects.filter(function (p) { return !pjHid(D, p.id); }), act = pjsA.filter(function (p) { return goals[p.id]; });
    var head = el('div', { cls: 'ttd-pg-h' }, [el('h3', { text: '🎯 ' + G.t })]);
    sec.appendChild(head);
    if (!prem) {
      sec.appendChild(el('p', { cls: 'ttd-pg-l', text: G.none }));
      sec.appendChild(el('div', { cls: 'ttd-pg-ex' }, [el('span', { cls: 'ttd-badge', text: G.exT }), el('ul', { cls: 'ttd-pg-u' }, G.ex.map(function (x, i) { return pjGoalRow(x[0], 's' + (i + 1), x[1], x[2]); }))]));
      var a = el('a', { cls: 'ttd-btn', href: ACCT + '#acct-plans', text: T.plans });
      a.addEventListener('click', function () { ev('pj_goal_cta', {}); ev('data_see_plans', { view: 'period', from: 'pj_goal' }); });
      sec.appendChild(el('p', { cls: 'ttd-pg-lock' }, [el('span', { text: '🔒 ' + G.lockT }), a]));
      return sec;
    }
    if (!pjsA.length) {
      sec.appendChild(el('p', { cls: 'ttd-pg-l', text: G.none + ' ' + G.noPj }));
      sec.appendChild(el('a', { cls: 'ttd-csv ttd-pg-mk', href: ACCT, text: G.mk }));
      return sec;
    }
    if (act.length) {
      var wk = weekByPj(D);
      sec.appendChild(el('ul', { cls: 'ttd-pg-u' }, act.map(function (p) { return pjGoalRow(p.name, 's' + (D.projects.indexOf(p) % 8 + 1), wk[p.id] || 0, goals[p.id] * 60); })));
    } else sec.appendChild(el('p', { cls: 'ttd-pg-l', text: G.none }));
    if (sample) return sec;
    var eb = el('button', { type: 'button', cls: 'ttd-csv ttd-pg-e', 'aria-expanded': 'false', text: act.length ? G.chg : G.edit });
    head.appendChild(eb);
    var form = null;
    eb.addEventListener('click', function () {
      if (form) { form.remove(); form = null; eb.setAttribute('aria-expanded', 'false'); return; }
      ev('pj_goal_open', { from: 'data' }); eb.setAttribute('aria-expanded', 'true');
      var ins = [];
      form = el('div', { cls: 'ttd-edit ttd-pg-f', role: 'group', 'aria-label': G.perW }, [el('b', { text: G.perW })]);
      pjsA.forEach(function (p) {
        var inp = el('input', { type: 'number', min: '0', max: '168', step: '0.5', inputmode: 'decimal', value: goals[p.id] ? String(Math.round(goals[p.id] / 60 * 100) / 100) : '', placeholder: '0', 'aria-label': p.name + ' ' + G.perW });
        ins.push([p.id, inp]);
        form.appendChild(el('label', { cls: 'ttd-pg-i' }, [el('span', { text: p.name }), inp]));
      });
      form.appendChild(el('p', { cls: 'ttd-hint', text: G.note }));
      var sv = el('button', { type: 'button', cls: 'ttd-edit-save', text: G.save }), cl = el('button', { type: 'button', cls: 'ttd-edit-cancel', text: G.cancel });
      form.appendChild(el('div', { cls: 'ttd-edit-btns' }, [sv, cl]));
      cl.addEventListener('click', function () { eb.click(); eb.focus(); });
      sv.addEventListener('click', async function () {
        var ng = {}; ins.forEach(function (x) { var v = Number(x[1].value); if (v > 0) ng[x[0]] = Math.min(10080, Math.round(v * 60)); });
        D.projects.forEach(function (p) { if (pjHid(D, p.id) && goals[p.id]) ng[p.id] = goals[p.id]; }); // アーカイブ中の目標は消さない
        ng = cleanPjGoal(ng); sv.disabled = true;
        var ok = await savePjGoal(ng);
        if (!ok) { sv.disabled = false; if (!form.querySelector('.err')) form.appendChild(el('p', { cls: 'ttd-msg err', role: 'alert', text: T.err })); return; }
        D.pjGoal = ng; if (window.__ttPj) window.__ttPj.set(ng); ev('pj_goal_set', { n: Object.keys(ng).length, from: 'data' });
        keepScroll(function () { render(false); }); var f = body.querySelector('.ttd-pg-e'); if (f) f.focus({ preventScroll: true });
      });
      sec.appendChild(form); if (ins[0]) ins[0][1].focus({ preventScroll: true });
    });
    return sec;
  }
  async function savePjGoal(g) {
    try {
      var r = await S.sb.from('settings').select('data').eq('product', PRODUCT).maybeSingle();
      if (r.error) return false;
      var base = (r.data && r.data.data && typeof r.data.data === 'object') ? r.data.data : {};
      var data = Object.assign({}, base, { pjGoal: g });
      if (JSON.stringify(data).length > 15000) return false;
      var w = await S.sb.from('settings').upsert({ product: PRODUCT, data: data }, { onConflict: 'user_id,product' });
      return !w.error;
    } catch (e) { return false; }
  }

  /* ---------- 表示 ---------- */
  function render(sample) {
    var D = S.data;
    body.textContent = '';
    if (!sample) { body.appendChild(viewTabs()); body.appendChild(controls(D)); }
    var C = compute(D);
    var wrap = el('div', { cls: 'ttd-main ttd-stat' });
    body.appendChild(wrap);
    var lnote = sample ? null : longNote(D); if (lnote) wrap.appendChild(lnote);
    // まとめ
    var nDays = S.period === '7d' ? 7 : S.period === '30d' ? 30 : 0;
    var streak = 0;
    try { var st = JSON.parse(sessionStorage.getItem('tt-stats3') || 'null'); if (st) streak = st.n || 0; } catch (e) {}
    if (sample) streak = 5;
    var cmp = cmpText(D, C.work);
    function tile(label, value, sub) { return el('div', { cls: 'ttd-tile' }, [el('p', { cls: 'ttd-tile-v', text: value }), el('p', { cls: 'ttd-tile-l', text: label }), sub ? el('p', { cls: 'ttd-tile-s' + (sub === cmp && cmp ? ' cmp' : ''), text: sub }) : null]); }
    wrap.appendChild(el('div', { cls: 'ttd-tiles' }, [
      tile(T.work, T.dur(C.work), cmp || T.workSub), tile(T.days, T.daysV(C.days, nDays)), tile(T.runs, T.runsV(C.rows.length)), tile(T.streak, T.streakV(streak))
    ]));
    if (!C.rows.length) { wrap.appendChild(el('p', { cls: 'ttd-msg', text: T.empty })); if (!sample) wrap.appendChild(pjGoalSec(D, false)); return; }
    // 積み上げ縦棒
    wrap.appendChild(chart(C, sample));
    wrap.appendChild(pjGoalSec(D, sample));
    // 合計の表
    if (C.mode === 'pj') wrap.appendChild(pieTable(T.byPj, C.series.map(function (s) { return { name: s.name, cls: s.cls, secs: C.tot[s.k] }; }), C.work));
    var lrows = Object.keys(C.labels).sort(function (a, b) { return C.labels[b] - C.labels[a]; });
    var lsec = pieTable(T.byLabel, lrows.map(function (l) {
      var s = C.mode === 'label' ? C.series.filter(function (x) { return x.k === l; })[0] : null;
      return { name: l === '\u0000' ? T.noSeg : (l || T.noLabel), cls: s ? s.cls : (C.mode === 'label' ? 'g' : lcOf(l)), secs: C.labels[l], label: l, brk: false };
    }), C.work, sample);
    var bl = Object.keys(C.brkL).sort(function (a, b) { return C.brkL[b] - C.brkL[a]; });
    if (bl.length) {
      lsec.appendChild(el('p', { cls: 'ttd-sub', text: T.brk + ' ' + T.dur(C.brk) + '　' + T.brkNote }));
      lsec.appendChild(tableRows(bl.map(function (l) { return { name: l || T.noLabel, secs: C.brkL[l], label: l, brk: true }; }), 0, sample));
    }
    wrap.appendChild(lsec);
    var tids = Object.keys(C.timers).filter(function (id) { return D.tmap[id] && C.timers[id] > 0; }).sort(function (a, b) { return C.timers[b] - C.timers[a]; });
    if (tids.length) wrap.appendChild(pieTable(T.byTimer, tids.map(function (id) { return { name: D.tmap[id].name || '', secs: C.timers[id] }; }), C.work));
    var prD = sample ? null : promo('data'); if (prD) wrap.appendChild(prD);
    wrap.appendChild(details(C, D));
  }

  function controls(D) {
    var bar = el('div', { cls: 'ttd-ctl' });
    var tabs = el('div', { cls: 'ttd-tabs', role: 'group', 'aria-label': T.title });
    var prem = !!window.__ttPremium;
    T.periods.forEach(function (p) {
      var locked = !prem && p[0] !== '7d' && p[0] !== '30d';
      var b = el('button', { type: 'button', cls: 'ttd-tab' + (S.period === p[0] ? ' on' : '') + (locked ? ' lock' : ''), 'aria-pressed': S.period === p[0] ? 'true' : 'false', text: (locked ? '🔒 ' : '') + p[1] });
      b.addEventListener('click', async function () {
        if (locked) { showLock(); ev('data_locked', { period: p[0] }); return; }
        if (S.period === p[0]) return;
        S.period = p[0]; S.more = 10; S.sel = -1; ev('data_period', { period: p[0] });
        body.querySelectorAll('.ttd-tab').forEach(function (x) { x.disabled = true; });
        try { await load(S.sb); } catch (e) { body.appendChild(el('p', { cls: 'ttd-msg err', role: 'status', text: T.err })); return; }
        render(false);
      });
      tabs.appendChild(b);
    });
    bar.appendChild(tabs);
    var right = el('div', { cls: 'ttd-ctl-r' });
    var keys = ['all'];
    var used = {}; D.list.forEach(function (e) { e.parts.forEach(function (p) { if (!isBreak(D, p.label)) used[p.pj] = 1; }); });
    D.projects.forEach(function (p) { if (used[p.id] || p.id === S.filter || !pjHid(D, p.id)) keys.push(p.id); }); // アーカイブは、この期間に記録があるときだけ
    if (used.__none && D.projects.length) keys.push('__none');
    if (keys.length > 1) {
      var sel = el('select', { cls: 'ttd-sel', 'aria-label': T.filter });
      keys.forEach(function (k) { var o = el('option', { value: k, text: k === 'all' ? T.pjAll : k === '__none' ? T.pjNone : D.pjNames[k] }); if (k === S.filter) o.selected = true; sel.appendChild(o); });
      sel.addEventListener('change', function () { S.filter = sel.value; S.more = 10; S.sel = -1; ev('data_filter'); render(false); var s2 = body.querySelector('.ttd-sel'); if (s2) s2.focus(); });
      right.appendChild(sel);
    }
    // 11/15: ラベルでしぼる（複数選べる）
    var lt = {}; D.list.forEach(function (e) { e.parts.forEach(function (p) { if (S.filter !== 'all' && p.pj !== S.filter) return; lt[p.label] = (lt[p.label] || 0) + p.secs; }); });
    S.labels.forEach(function (l) { if (!(l in lt)) lt[l] = 0; });
    var lopts = Object.keys(lt).sort(function (a, b) { return lt[b] - lt[a]; });
    var lpanel = null;
    if (lopts.length > 1) {
      var lb = el('button', { type: 'button', cls: 'ttd-csv ttd-lblbtn' + (S.labels.length ? ' on' : ''), 'aria-expanded': S.lblOpen ? 'true' : 'false', text: T.lblBtn(S.labels.length) + ' ▾' });
      lpanel = el('div', { cls: 'ttd-lblpanel', role: 'group', 'aria-label': T.lblFilter });
      if (!S.lblOpen) lpanel.hidden = true;
      lpanel.appendChild(el('p', { cls: 'ttd-lblpanel-t', text: T.lblFilter }));
      var chips = el('div', { cls: 'ttd-lblchips' });
      var allB = el('button', { type: 'button', cls: 'ttd-lchip' + (S.labels.length ? '' : ' on'), 'aria-pressed': S.labels.length ? 'false' : 'true', text: T.lblClear });
      allB.addEventListener('click', function () { S.labels = []; afterLbl(); });
      chips.appendChild(allB);
      lopts.forEach(function (l) {
        var on = S.labels.indexOf(l) >= 0;
        var c = el('button', { type: 'button', cls: 'ttd-lchip' + (on ? ' on' : '') + (isBreak(D, l) ? ' brk' : ''), 'aria-pressed': on ? 'true' : 'false', text: l === '\u0000' ? T.noSeg : (l || T.noLabel) });
        c.addEventListener('click', function () {
          var i = S.labels.indexOf(l);
          if (i >= 0) S.labels.splice(i, 1); else S.labels.push(l);
          afterLbl(l);
        });
        chips.appendChild(c);
      });
      lpanel.appendChild(chips);
      lb.addEventListener('click', function () { S.lblOpen = !S.lblOpen; lpanel.hidden = !S.lblOpen; lb.setAttribute('aria-expanded', S.lblOpen ? 'true' : 'false'); });
      right.appendChild(lb);
    }
    function afterLbl(focusLabel) {
      S.more = 10; S.sel = -1; ev('data_label_filter', { n: S.labels.length });
      render(false);
      var cs = body.querySelectorAll('.ttd-lchip'), idx = focusLabel === undefined ? 0 : lopts.indexOf(focusLabel) + 1;
      if (cs[idx]) cs[idx].focus();
    }
    var csv = el('button', { type: 'button', cls: 'ttd-csv' + (prem ? '' : ' lock'), text: prem ? T.csv : '🔒 ' + T.csvLock });
    csv.addEventListener('click', function () { if (!prem) { showLock(); ev('data_locked', { period: 'csv' }); return; } saveCsv(); });
    right.appendChild(csv);
    bar.appendChild(right);
    if (lpanel) bar.appendChild(lpanel);
    var lock = el('div', { cls: 'ttd-lock', hidden: '', role: 'status' });
    bar.appendChild(lock);
    return bar;
  }
  function showLock(title, lead) {
    var lock = body.querySelector('.ttd-lock');
    if (!lock) return;
    lock.textContent = '';
    var a = el('a', { cls: 'ttd-btn', href: ACCT + '#acct-plans', text: T.plans });
    a.addEventListener('click', function () { ev('data_see_plans', { view: S.view }); });
    lock.appendChild(el('p', { cls: 'ttd-lock-t', text: title || T.lockTitle }));
    lock.appendChild(el('p', { cls: 'ttd-lock-l', text: lead || T.lockLead }));
    lock.appendChild(a);
    lock.hidden = false;
  }

  async function ensureMeta(sb) {
    if (!S.meta || Date.now() - S.meta.at > 60000) {
      var rt = await sb.from('timers').select('id,name,project_id').eq('product', PRODUCT).limit(1000);
      var rp = await sb.from('projects').select('id,name,sort,created_at').eq('product', PRODUCT).order('sort').order('created_at').limit(100);
      var rset = await sb.from('settings').select('data').eq('product', PRODUCT).maybeSingle();
      var sd = (!rset.error && rset.data && rset.data.data) || {};
      setLM(sd);
      S.meta = { at: Date.now(), timers: rt.error ? [] : rt.data || [], projects: rp.error ? [] : rp.data || [], breaks: (sd.breaks && typeof sd.breaks === 'object') ? sd.breaks : {} };
    }
    if (S.data) S.meta.breaks = S.data.breaks; // データの窓で切り替えた休憩を反映
  }
  /* ---------- 1年分のカレンダー（11/17、プレミアム） ---------- */
  function rangeSeg() {
    var seg = el('div', { cls: 'ttd-tabs ttd-crange', role: 'group', 'aria-label': TD.yr.range });
    [[false, TD.yr.m], [true, (window.__ttPremium ? '' : '🔒 ') + TD.yr.y]].forEach(function (m) {
      var on = !!S.calYear === m[0];
      var b = el('button', { type: 'button', cls: 'ttd-tab' + (on ? ' on' : '') + (m[0] && !window.__ttPremium ? ' lock' : ''), 'aria-pressed': on ? 'true' : 'false', text: m[1] });
      b.addEventListener('click', function () {
        if (on) return;
        if (m[0] && !window.__ttPremium) { showLock(TD.yr.lockT, TD.yr.lockL); ev('data_locked', { period: 'year' }); return; }
        S.calYear = m[0]; S.cd = null; ev('cal_range', { year: m[0] ? 1 : 0 });
        body.querySelectorAll('.ttd-crange button').forEach(function (x) { x.disabled = true; });
        show().then(function () { var f = body.querySelector('.ttd-crange .on'); if (f) f.focus(); });
      });
      seg.appendChild(b);
    });
    return seg;
  }
  function heatLv(s) { return s < 60 ? 0 : s < 1800 ? 1 : s < 3600 ? 2 : s < 7200 ? 3 : 4; }
  function renderYear() {
    var C = TD.cal, Y = TD.yr, cd = S.cd, y = S.year, t0 = today0(), A = byDay(cd.pieces, true);
    body.textContent = '';
    body.appendChild(viewTabs());
    var nav = el('div', { cls: 'ttd-daynav' });
    var prev = el('button', { type: 'button', 'aria-label': Y.prev, text: '‹' });
    var next = el('button', { type: 'button', 'aria-label': Y.next, text: '›' });
    if (y >= new Date().getFullYear()) next.disabled = true;
    nav.appendChild(prev); nav.appendChild(el('p', { cls: 'ttd-daynav-d', 'aria-live': 'polite' }, [el('b', { text: Y.title(y) })])); nav.appendChild(next);
    function move(dir) { S.year = y + dir; ev('cal_move', { dir: dir < 0 ? 'prev' : 'next', year: 1 }); nav.querySelectorAll('button').forEach(function (x) { x.disabled = true; }); show().then(function () { var b = body.querySelectorAll('.ttd-daynav button')[dir < 0 ? 0 : 1]; if (b && !b.disabled) b.focus(); }); }
    prev.addEventListener('click', function () { move(-1); });
    next.addEventListener('click', function () { move(1); });
    body.appendChild(nav);
    body.appendChild(el('div', { cls: 'ttd-lock', hidden: '', role: 'status' }));
    var wrap = el('div', { cls: 'ttd-main' });
    body.appendChild(wrap);
    var tools = el('div', { cls: 'ttd-ctools' });
    tools.appendChild(rangeSeg());
    var fb = filterBar(cd.pieces, renderCal); if (fb) tools.appendChild(fb);
    wrap.appendChild(tools);
    var total = 0, nRec = 0, best = 0, run = 0;
    for (var d = new Date(y, 0, 1); d.getFullYear() === y && d <= t0; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      var v = A.days[dayKey(d)] || 0; total += v;
      if (v >= 60) { nRec++; run++; if (run > best) best = run; } else run = 0;
    }
    var sec = el('section', { cls: 'ttd-sec' });
    sec.appendChild(el('div', { cls: 'ttd-dsum' }, [el('h3', { text: C.total }), el('p', { cls: 'ttd-dsum-v', text: T.dur(total) })]));
    sec.appendChild(el('p', { cls: 'ttd-cal-stat' }, [el('span', { text: C.days(nRec) }), best >= 2 ? el('span', { text: C.best(best) }) : null]));
    var selY = calDayOn() ? dayKey(S.day) : '';
    var ys = el('div', { cls: 'ttd-year' });
    for (var mo = 0; mo < 12; mo++) {
      var mt = 0, nd = new Date(y, mo + 1, 0).getDate();
      var box = el('div', { cls: 'ttd-ym' });
      var g = el('div', { cls: 'ttd-ym-g', role: 'grid', 'aria-label': Y.mon(mo) });
      var first = new Date(y, mo, 1).getDay(); if (C.mon) first = (first + 6) % 7;
      for (var i = 0; i < first; i++) g.appendChild(el('span', { cls: 'ttd-yd empty', 'aria-hidden': 'true' }));
      for (var dd = 1; dd <= nd; dd++) {
        (function (date) {
          var k = dayKey(date), secs = A.days[k] || 0, lv = heatLv(secs); mt += secs;
          var cls = 'ttd-yd h' + lv + (date.getTime() === t0.getTime() ? ' today' : '') + (selY === k ? ' sel' : '');
          if (date > t0) { g.appendChild(el('span', { cls: cls + ' future', 'aria-hidden': 'true' })); return; }
          var b = el('button', { type: 'button', cls: cls, 'aria-label': C.open(date, secs >= 60 ? T.dur(secs) : C.none), title: (date.getMonth() + 1) + '/' + date.getDate() + (secs >= 60 ? ' ' + T.dur(secs) : '') });
          if (selY === k) b.setAttribute('aria-current', 'date');
          b.addEventListener('click', function () { pickDay(date, true); });
          g.appendChild(b);
        })(new Date(y, mo, dd));
      }
      box.appendChild(el('p', { cls: 'ttd-ym-h' }, [el('b', { text: Y.mon(mo) }), el('span', { text: mt >= 60 ? T.dur(mt) : '' })]));
      box.appendChild(g);
      ys.appendChild(box);
    }
    sec.appendChild(ys);
    var lg = el('div', { cls: 'ttd-ylg', 'aria-hidden': 'true' }, [el('span', { text: C.short })]);
    [1, 2, 3, 4].forEach(function (k) { lg.appendChild(el('i', { cls: 'ttd-yd h' + k })); });
    lg.appendChild(el('span', { text: C.long }));
    sec.appendChild(lg);
    wrap.appendChild(el('div', { cls: 'ttd-cal2' }, [sec, calDayPane()]));
    toDayPane();
  }

  /* ---------- 日ごとの集計（カレンダーとログで共通、11/17） ---------- */
  // q0〜q1 の記録を「日・ラベル・プロジェクト」ごとのかけらにする。メモ（config.note）も日ごとに
  async function loadRange(sb, q0, q1) {
    var logs = await all(function (a, b) {
      return sb.from('usage_logs').select('id,started_at,total_secs,timer_id,config').eq('product', PRODUCT).gte('started_at', q0.toISOString()).lt('started_at', q1.toISOString()).order('started_at', { ascending: true }).range(a, b);
    }, 20000);
    var segs = await all(function (a, b) {
      return sb.from('usage_segments').select('log_id,label,secs,started_at').eq('product', PRODUCT).gte('started_at', new Date(q0.getTime() - 86400000).toISOString()).lt('started_at', q1.toISOString()).order('started_at', { ascending: true }).range(a, b);
    }, 100000);
    await ensureMeta(sb);
    var D = { breaks: S.meta.breaks }, tmap = {}, pjOk = {}, ids = {}, byLog = {}, pieces = [], notes = {};
    S.meta.timers.forEach(function (t) { tmap[t.id] = t; });
    S.meta.projects.forEach(function (p) { pjOk[p.id] = 1; });
    logs.forEach(function (l) { ids[l.id] = 1; });
    segs.forEach(function (g) { if (ids[g.log_id]) (byLog[g.log_id] = byLog[g.log_id] || []).push(g); });
    function put(t, secs, lb) {
      var pj = pjOf(lb, pjOk);
      if (isNaN(t) || t < q0 || t >= q1 || !(secs > 0)) return;
      pieces.push({ k: dayKey(t), lb: lb, secs: secs, pj: pj, brk: isBreak(D, lb) });
    }
    logs.forEach(function (l) {
      var tm = l.timer_id && tmap[l.timer_id];
      var g = byLog[l.id];
      if (g && g.length) g.forEach(function (x) {
        var ms = Date.parse(x.started_at); if (!isFinite(ms)) ms = Date.parse(l.started_at);
        put(new Date(ms), Number(x.secs) || 0, aliasL(x.label || '').slice(0, 30));
      });
      else put(new Date(l.started_at), Number(l.total_secs) || 0, '');
      var cfg = l.config && typeof l.config === 'object' ? l.config : {};
      if (typeof cfg.note === 'string' && cfg.note.trim()) {
        var k = dayKey(new Date(l.started_at));
        (notes[k] = notes[k] || []).push(cfg.note.trim().slice(0, 200));
      }
    });
    return { pieces: pieces, notes: notes };
  }
  // かけら → 日ごとの合計とラベル別（休憩のぞく）。フィルタ（S.labels・S.filter）をかける
  function byDay(pieces, useFilter) {
    var LS = null; if (useFilter && S.labels.length) { LS = {}; S.labels.forEach(function (l) { LS[l] = 1; }); }
    var days = {}, byL = {}, labTot = {};
    pieces.forEach(function (p) {
      if (p.brk) return;
      if (useFilter && S.filter !== 'all' && p.pj !== S.filter) return;
      if (LS && !LS[p.lb]) return;
      days[p.k] = (days[p.k] || 0) + p.secs;
      byL[p.k] = byL[p.k] || {}; byL[p.k][p.lb] = (byL[p.k][p.lb] || 0) + p.secs;
      labTot[p.lb] = (labTot[p.lb] || 0) + p.secs;
    });
    return { days: days, byL: byL, labTot: labTot };
  }
  // 小さな帯（ラベルの色。長さは max に対する割合）
  function miniBar(o, secs, max, cls) {
    var bar = el('span', { cls: cls || 'ttd-cal-bar', 'aria-hidden': 'true' });
    var inner = el('span', { cls: 'ttd-cal-bar-in' });
    inner.style.width = Math.max(10, Math.round(secs / Math.max(1, max) * 100)) + '%';
    Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).forEach(function (lb) { var sg = el('i', { cls: lcOf(lb || T.noLabel) }); sg.style.flexGrow = String(o[lb]); inner.appendChild(sg); });
    bar.appendChild(inner);
    return bar;
  }
  // 小さな円グラフ（ドーナツ）。大きさは max に対する割合で少し変える
  function miniPie(o, secs, max) {
    var NS = 'http://www.w3.org/2000/svg', r = 15.9155, tot = 0;
    Object.keys(o).forEach(function (k) { tot += o[k]; });
    var sc = 0.55 + 0.45 * Math.sqrt(Math.min(1, secs / Math.max(1, max)));
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 42 42'); svg.setAttribute('class', 'ttd-cal-pie'); svg.setAttribute('aria-hidden', 'true');
    svg.style.width = svg.style.height = Math.round(sc * 100) + '%';
    if (DTM) { svg.setAttribute('class', 'ttd-cal-pie dn'); dough(svg, 21, 21, r, 15); }
    var off = 25;
    Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).forEach(function (lb) {
      var pc = o[lb] / Math.max(1, tot) * 100;
      var c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', '21'); c.setAttribute('cy', '21'); c.setAttribute('r', String(r));
      c.setAttribute('class', 'ttd-pie-s ' + lcOf(lb || T.noLabel));
      c.setAttribute('stroke-dasharray', pc.toFixed(2) + ' ' + (100 - pc).toFixed(2));
      c.setAttribute('stroke-dashoffset', String(off));
      svg.appendChild(c); off -= pc;
    });
    if (DTM && sc > 0.7) sprinkles(svg, 21, 21, r, 9, 8, 3.6, 1.3);
    return svg;
  }
  // プレミアムの案内（無料の人だけ。その場所で何が増えるかを書く）
  function promo(ctx) {
    if (!signedLocal() || window.__ttPremium) return null;
    var P = TD.promo[ctx]; if (!P) return null;
    // 11/21: 30日より前の記録が実際にあるなら、その日数を見出しに（sync.js が window.__ttOld を入れる）
    var O = window.__ttOld; if (O && O.days > 0 && ctx !== 'data') P = [TD.oldT(O.days), P[1]];
    var a = el('a', { cls: 'ttd-btn', href: ACCT + '#acct-plans', text: T.plans });
    a.addEventListener('click', function () { ev('data_see_plans', { view: ctx, from: 'banner' }); });
    return el('aside', { cls: 'ttd-promo', 'aria-label': P[0] }, [el('p', { cls: 'ttd-promo-t', text: '👑 ' + P[0] }), el('p', { cls: 'ttd-promo-l', text: P[1] }), a]);
  }
  // フィルタ（ラベルは複数、プロジェクトは1つ）。集計の窓と同じ S.labels・S.filter を使う
  function filterBar(pieces, rerender) {
    var lt = {}, used = {};
    pieces.forEach(function (p) { if (!p.brk) { lt[p.lb] = (lt[p.lb] || 0) + p.secs; used[p.pj] = 1; } });
    S.labels.forEach(function (l) { if (!(l in lt)) lt[l] = 0; });
    var lopts = Object.keys(lt).sort(function (a, b) { return lt[b] - lt[a]; });
    var wrap = el('div', { cls: 'ttd-cfilter' });
    var row = el('div', { cls: 'ttd-ctl-r' });
    var pjs = (S.meta ? S.meta.projects : []).filter(function (p) { return used[p.id]; });
    if (pjs.length) {
      var sel = el('select', { cls: 'ttd-sel', 'aria-label': TD.fl.pj });
      [['all', TD.fl.pj + '：' + TD.fl.all]].concat(pjs.map(function (p) { return [p.id, p.name]; })).forEach(function (o) { var op = el('option', { value: o[0], text: o[1] }); if (S.filter === o[0]) op.selected = true; sel.appendChild(op); });
      if (S.filter !== 'all' && !pjs.some(function (p) { return p.id === S.filter; })) S.filter = 'all';
      sel.addEventListener('change', function () { S.filter = sel.value; ev('cal_filter', { pj: S.filter === 'all' ? 0 : 1, n: S.labels.length }); rerender(); var s2 = body.querySelector('.ttd-cfilter .ttd-sel'); if (s2) s2.focus(); });
      row.appendChild(sel);
    }
    if (lopts.length > 1) {
      var lb = el('button', { type: 'button', cls: 'ttd-csv ttd-lblbtn' + (S.labels.length ? ' on' : ''), 'aria-expanded': S.lblOpen ? 'true' : 'false', text: T.lblBtn(S.labels.length) + ' ▾' });
      var panel = el('div', { cls: 'ttd-lblpanel', role: 'group', 'aria-label': T.lblFilter });
      if (!S.lblOpen) panel.hidden = true;
      var chips = el('div', { cls: 'ttd-lblchips' });
      var allB = el('button', { type: 'button', cls: 'ttd-lchip' + (S.labels.length ? '' : ' on'), 'aria-pressed': S.labels.length ? 'false' : 'true', text: T.lblClear });
      allB.addEventListener('click', function () { S.labels = []; after(); });
      chips.appendChild(allB);
      lopts.forEach(function (l) {
        var on = S.labels.indexOf(l) >= 0;
        var c = el('button', { type: 'button', cls: 'ttd-lchip' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false' }, [el('i', { cls: 'ttd-lchip-c ' + lcOf(l || T.noLabel), 'aria-hidden': 'true' }), el('span', { text: l || T.noLabel })]);
        c.addEventListener('click', function () { var i = S.labels.indexOf(l); if (i >= 0) S.labels.splice(i, 1); else S.labels.push(l); after(l); });
        chips.appendChild(c);
      });
      panel.appendChild(chips);
      lb.addEventListener('click', function () { S.lblOpen = !S.lblOpen; panel.hidden = !S.lblOpen; lb.setAttribute('aria-expanded', S.lblOpen ? 'true' : 'false'); });
      row.appendChild(lb);
      wrap.appendChild(row); wrap.appendChild(panel);
      function after(focusLabel) {
        ev('cal_filter', { pj: S.filter === 'all' ? 0 : 1, n: S.labels.length });
        rerender();
        var cs = body.querySelectorAll('.ttd-cfilter .ttd-lchip'), idx = focusLabel === undefined ? 0 : lopts.indexOf(focusLabel) + 1;
        if (cs[idx]) cs[idx].focus();
      }
    } else if (row.childNodes.length) wrap.appendChild(row);
    return wrap.childNodes.length ? wrap : null;
  }

  /* ---------- カレンダー（11/16〜、12/31 作り直し）: 日ごとにラベルか円。押すと同じ画面にその日の記録 ---------- */
  function monthStart(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  function freeLimit() { return window.__ttPremium ? null : new Date(today0().getTime() - (FREE_DAYS - 1) * 86400000); }
  async function loadCal(sb) {
    if (S.calYear && window.__ttPremium) {
      if (!S.year) S.year = new Date().getFullYear();
      var y0 = new Date(S.year, 0, 1), y1 = new Date(S.year + 1, 0, 1), yk = 'y' + S.year;
      if (y1 > new Date(today0().getTime() + 86400000)) y1 = new Date(today0().getTime() + 86400000);
      if (S.cd && S.cd.key === yk && Date.now() - S.cd.at < 30000) return;
      var RY = y0 < y1 ? await loadRange(sb, y0, y1) : { pieces: [], notes: {} };
      S.cd = { key: yk, at: Date.now(), pieces: RY.pieces, notes: RY.notes, lim: null };
      return;
    }
    S.calYear = false;
    if (!S.month) S.month = monthStart(new Date());
    var m0 = new Date(S.month), m1 = new Date(m0.getFullYear(), m0.getMonth() + 1, 1), key = m0.getTime();
    if (S.cd && S.cd.key === key && Date.now() - S.cd.at < 30000) return;
    var lim = freeLimit(), q0 = lim && lim > m0 ? lim : m0, R = { pieces: [], notes: {} };
    if (q0 < m1) R = await loadRange(sb, q0, m1);
    S.cd = { key: key, at: Date.now(), pieces: R.pieces, notes: R.notes, lim: lim };
  }
  function shortDur(s) { var m = Math.round(s / 60); if (m < 60) return m + 'm'; var h = Math.floor(m / 60), r = m % 60; return h + 'h' + (r ? (r < 10 ? '0' : '') + r : ''); }
  // 11/17: 最初は円グラフ。帯を選んだ人だけ帯
  // 12/31: 最初は「ラベル」（その日にしたことを色つきの名前で）。ドーナツ版は今までどおりドーナツ。帯はやめた
  function calMode() { var d = DTM ? 'pie' : 'label'; try { var m = localStorage.getItem('tt-cal-mode2'); return m === 'pie' || m === 'label' ? m : d; } catch (e) { return d; } }
  function dayStart(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d; }
  // 選んだ日が、いま表示している月（年）の中にあって見られる日か
  function calDayOn() {
    if (!S.day || S.day > today0()) return false;
    var lim = freeLimit(); if (lim && S.day < lim) return false;
    if (S.calYear && window.__ttPremium) return S.day.getFullYear() === S.year;
    return !!S.month && S.day.getFullYear() === S.month.getFullYear() && S.day.getMonth() === S.month.getMonth();
  }
  // 日を押した: 画面を移らず、同じ画面の下（PC は右）にその日の記録を出す
  var pickN = 0;
  async function pickDay(date, year) {
    var my = ++pickN; S.day = date; S.showTiny = false;
    var p = { back: daysBack(date) }; if (year) p.year = 1;
    ev('cal_day', p); ev('day_view', { from: 'cal', member: member() });
    var pane = body.querySelector('.ttd-calday'); if (pane) pane.setAttribute('aria-busy', 'true');
    try { await loadDay(S.sb); } catch (e) { if (my === pickN && pane) { pane.textContent = ''; pane.appendChild(el('p', { cls: 'ttd-msg err', role: 'status', text: T.err })); pane.removeAttribute('aria-busy'); } return; }
    if (my !== pickN || S.view !== 'cal') return;
    S.toDay = true; keepScroll(renderCal);
    var b = body.querySelector('.ttd-cal-c.sel, .ttd-yd.sel'); if (b) b.focus({ preventScroll: true });
  }
  function calDayPane() {
    var pane = el('section', { cls: 'ttd-calday', 'aria-live': 'polite' });
    if (S.flash) { pane.appendChild(el('p', { cls: 'ttd-msg ttd-ok', role: 'status', text: S.flash })); S.flash = null; }
    if (!calDayOn() || !S.dd || S.dd.key !== dayKey(S.day)) { pane.appendChild(el('p', { cls: 'ttd-calday-p', text: TD.pick })); return pane; }
    var back = daysBack(S.day), sub = back === 0 ? TD.today : back === 1 ? TD.yday : '';
    pane.appendChild(el('h3', { cls: 'ttd-calday-h' }, [el('span', { text: TD.date(S.day) }), sub ? el('span', { cls: 'ttd-calday-s', text: sub }) : null]));
    renderDayDetail(pane);
    return pane;
  }
  // スマホなど1列のとき、押した日の記録が見えるところまで動かす（カレンダーも少し残す）
  function toDayPane() {
    if (!S.toDay) return; S.toDay = false;
    setTimeout(toDayNow, 40); // 描き直し・スクロール位置の復元が終わってから
  }
  function toDayNow() {
    var pane = body.querySelector('.ttd-calday'); if (!pane) return;
    var b = body.getBoundingClientRect(), r = pane.getBoundingClientRect();
    if (r.top > b.bottom - 220) body.scrollTo({ top: body.scrollTop + r.top - b.top - b.height * 0.45, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    else if (r.top < b.top) body.scrollTo({ top: body.scrollTop + r.top - b.top - 12 });
  }
  // マスの中の「ラベル」。広い画面は名前＋時間を4つまで、スマホは名前だけ2つまで（出し分けは CSS）
  function calChips(o) {
    var ks = Object.keys(o).filter(function (k) { return o[k] >= 60; }).sort(function (a, b) { return o[b] - o[a]; });
    var w = el('span', { cls: 'ttd-chips' });
    ks.slice(0, 4).forEach(function (lb, i) {
      var c = lcOf(lb || T.noLabel);
      w.appendChild(el('span', { cls: 'ttd-chip ' + c + (isLt(c) ? ' dk' : '') + (i > 1 ? ' x' : '') }, [el('span', { cls: 'ttd-chip-n', text: lb || T.noLabel }), el('span', { cls: 'ttd-chip-t', text: shortDur(o[lb]) })]));
    });
    if (ks.length > 2) w.appendChild(el('span', { cls: 'ttd-chip-m nar', text: TD.moreN(ks.length - 2) }));
    if (ks.length > 4) w.appendChild(el('span', { cls: 'ttd-chip-m wid', text: TD.moreN(ks.length - 4) }));
    return w;
  }
  function renderCal() {
    if (S.calYear) { renderYear(); return; }
    var C = TD.cal, cd = S.cd, m0 = new Date(S.month), y = m0.getFullYear(), mo = m0.getMonth();
    var nDays = new Date(y, mo + 1, 0).getDate(), t0 = today0(), thisMonth = monthStart(new Date()).getTime() === m0.getTime();
    var A = byDay(cd.pieces, true), mode = calMode();
    body.textContent = '';
    body.appendChild(viewTabs());
    var nav = el('div', { cls: 'ttd-daynav' });
    var prev = el('button', { type: 'button', 'aria-label': C.prev, text: '‹' });
    var next = el('button', { type: 'button', 'aria-label': C.next, text: '›' });
    if (thisMonth) next.disabled = true;
    nav.appendChild(prev);
    nav.appendChild(el('p', { cls: 'ttd-daynav-d', 'aria-live': 'polite' }, [el('b', { text: C.month(m0) })]));
    nav.appendChild(next);
    function move(dir) {
      var nm = new Date(y, mo + dir, 1);
      if (dir > 0 && nm > monthStart(new Date())) return;
      var lim = freeLimit();
      if (dir < 0 && lim && new Date(y, mo, 1) <= lim) { showLock(C.lockT, TD.lockL(FREE_DAYS)); ev('data_locked', { period: 'cal' }); return; }
      S.month = nm; ev('cal_move', { dir: dir < 0 ? 'prev' : 'next' });
      nav.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
      show().then(function () { var b = body.querySelectorAll('.ttd-daynav button')[dir < 0 ? 0 : 1]; if (b && !b.disabled) b.focus(); });
    }
    prev.addEventListener('click', function () { move(-1); });
    next.addEventListener('click', function () { move(1); });
    body.appendChild(nav);
    body.appendChild(el('div', { cls: 'ttd-lock', hidden: '', role: 'status' }));
    var wrap = el('div', { cls: 'ttd-main' });
    body.appendChild(wrap);
    // 表示の切り替え（帯／円）とフィルタ
    var tools = el('div', { cls: 'ttd-ctools' });
    var seg = el('div', { cls: 'ttd-tabs ttd-cmode', role: 'group', 'aria-label': TD.cm.mode });
    [['label', TD.cm.label], ['pie', TD.cm.pie]].forEach(function (m) {
      var on = mode === m[0];
      var b = el('button', { type: 'button', cls: 'ttd-tab' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', text: m[1] });
      b.addEventListener('click', function () { if (on) return; try { localStorage.setItem('tt-cal-mode2', m[0]); } catch (e) {} ev('cal_mode', { mode: m[0] }); renderCal(); var f = body.querySelector('.ttd-cmode .on'); if (f) f.focus(); });
      seg.appendChild(b);
    });
    tools.appendChild(seg);
    tools.insertBefore(rangeSeg(), seg);
    var fb = filterBar(cd.pieces, renderCal);
    if (fb) tools.appendChild(fb);
    wrap.appendChild(tools);
    // 合計・記録した日・最長連続
    var total = 0, nRec = 0, best = 0, run = 0, maxDay = 0;
    for (var d = 1; d <= nDays; d++) {
      var v = A.days[dayKey(new Date(y, mo, d))] || 0; total += v; if (v > maxDay) maxDay = v;
      if (v >= 60) { nRec++; run++; if (run > best) best = run; } else run = 0;
    }
    var sec = el('section', { cls: 'ttd-sec' });
    sec.appendChild(el('div', { cls: 'ttd-dsum' }, [el('h3', { text: C.total }), el('p', { cls: 'ttd-dsum-v', text: T.dur(total) })]));
    sec.appendChild(el('p', { cls: 'ttd-cal-stat' }, [el('span', { text: C.days(nRec) }), best >= 2 ? el('span', { text: C.best(best) }) : null]));
    var grid = el('div', { cls: 'ttd-cal' + (mode === 'pie' ? ' pie' : ' lab'), role: 'grid', 'aria-label': C.month(m0) });
    var head = el('div', { cls: 'ttd-cal-row ttd-cal-wd', role: 'row' });
    C.wd.forEach(function (w) { head.appendChild(el('span', { role: 'columnheader', text: w })); });
    grid.appendChild(head);
    var first = new Date(y, mo, 1).getDay(); if (C.mon) first = (first + 6) % 7;
    var selK = calDayOn() ? dayKey(S.day) : '';
    var row = el('div', { cls: 'ttd-cal-row', role: 'row' }), col = 0;
    for (var i = 0; i < first; i++) { row.appendChild(el('span', { cls: 'ttd-cal-c empty', role: 'gridcell' })); col++; }
    for (var dd = 1; dd <= nDays; dd++) {
      (function (day) {
        var date = new Date(y, mo, day), k = dayKey(date), secs = A.days[k] || 0, has = secs >= 60, o = A.byL[k] || {};
        var future = date > t0, locked = cd.lim && date < cd.lim, notes = cd.notes[k] || [];
        var cls = 'ttd-cal-c' + (has ? ' rec' : '') + (date.getTime() === t0.getTime() ? ' today' : '') + (future ? ' future' : '') + (locked ? ' lock' : '') + (selK === k ? ' sel' : '');
        var vis = has ? (mode === 'pie' ? el('span', { cls: 'ttd-cal-piew' }, [miniPie(o, secs, maxDay)]) : calChips(o)) : null;
        // メモは広い画面だけマスに出す（CSS で切り替え）
        var memo = notes.length ? el('span', { cls: 'ttd-cal-memo', text: notes.join(' / ') }) : null;
        var kids = [el('span', { cls: 'ttd-cal-n', text: String(day) }), has ? el('span', { cls: 'ttd-cal-v', text: shortDur(secs) }) : null, memo, vis];
        var c;
        if (future || locked) c = el('span', Object.assign({ cls: cls, role: 'gridcell' }, locked ? { title: C.locked } : {}), kids);
        else {
          var det = has ? T.dur(secs) : C.none;
          if (has) det += C.pp[0] + Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).slice(0, 4).map(function (lb) { return (lb || T.noLabel) + ' ' + T.dur(o[lb]); }).join(C.pp[2]) + C.pp[1];
          if (notes.length) det += ' ' + TD.lg.memo + '：' + notes.join(' / ');
          c = el('button', { type: 'button', cls: cls, role: 'gridcell', 'aria-label': C.open(date, det) }, kids);
          if (selK === k) c.setAttribute('aria-current', 'date');
          c.addEventListener('click', function () { pickDay(date); });
        }
        row.appendChild(c);
      })(dd);
      col++;
      if (col === 7) { grid.appendChild(row); row = el('div', { cls: 'ttd-cal-row', role: 'row' }); col = 0; }
    }
    if (col) { while (col < 7) { row.appendChild(el('span', { cls: 'ttd-cal-c empty', role: 'gridcell' })); col++; } grid.appendChild(row); }
    sec.appendChild(grid);
    var labs = Object.keys(A.labTot).sort(function (a, b) { return A.labTot[b] - A.labTot[a]; });
    if (labs.length) {
      var lg = el('ul', { cls: 'ttd-cal-lg' });
      labs.slice(0, 8).forEach(function (lb) { lg.appendChild(el('li', null, [el('i', { cls: lcOf(lb || T.noLabel), 'aria-hidden': 'true' }), el('span', { text: lb || T.noLabel }), el('b', { text: T.dur(A.labTot[lb]) })])); });
      if (labs.length > 8) { var rest = 0; labs.slice(8).forEach(function (lb) { rest += A.labTot[lb]; }); lg.appendChild(el('li', { cls: 'rest' }, [el('span', { text: T.other }), el('b', { text: T.dur(rest) })])); }
      sec.appendChild(lg);
    }
    wrap.appendChild(el('div', { cls: 'ttd-cal2' }, [sec, calDayPane()]));
    toDayPane();
    var pr = promo('cal'); if (pr) wrap.appendChild(pr);
    if (cd.lim) wrap.appendChild(el('p', { cls: 'ttd-hint', text: TD.note(FREE_DAYS) }));
  }

  /* ---------- 1日の流れ ---------- */
  function viewTabs() {
    var row = el('div', { cls: 'ttd-views-row' });
    var tabs = el('div', { cls: 'ttd-tabs ttd-views', role: 'group' });
    TD.views.forEach(function (v) {
      var on = S.view === v[0];
      var b = el('button', { type: 'button', cls: 'ttd-tab ttd-view' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', text: v[1] });
      b.addEventListener('click', function () {
        if (S.view === v[0]) return;
        S.view = v[0]; S.more = 10; S.sel = -1;
        if (v[0] === 'day') { if (!S.day) { S.day = today0(); S.dayOpen = true; } ev('day_view', { from: 'tab', member: member() }); }
        if (v[0] === 'cal') { if (!S.day) S.day = today0(); ev('cal_view', { member: member(), from: 'tab' }); }
        body.querySelectorAll('.ttd-tab, .ttd-daynav button').forEach(function (x) { x.disabled = true; });
        show().then(function () { var f = body.querySelector('.ttd-view.on'); if (f) f.focus(); });
      });
      tabs.appendChild(b);
    });
    row.appendChild(tabs);
    return row;
  }
  function daysBack(d) { return Math.round((today0() - d) / 86400000); }
  async function loadDay(sb) {
    var d0 = new Date(S.day), d1 = new Date(d0); d1.setDate(d1.getDate() + 1);
    var key = dayKey(d0);
    if (S.dd && S.dd.key === key && Date.now() - S.dd.at < 30000) return;
    var r = await sb.from('usage_logs').select('id,started_at,total_secs,timer_id,completed,config,ended_at').eq('product', PRODUCT)
      .gte('started_at', d0.toISOString()).lt('started_at', d1.toISOString()).order('started_at', { ascending: true }).limit(1000);
    if (r.error) throw r.error;
    var logs = r.data || [], segs = [];
    for (var i = 0; i < logs.length; i += 100) {
      var ids = logs.slice(i, i + 100).map(function (l) { return l.id; });
      var rs = await sb.from('usage_segments').select('log_id,seq,label,secs,started_at').eq('product', PRODUCT).in('log_id', ids).limit(5000);
      if (rs.error) throw rs.error;
      segs = segs.concat(rs.data || []);
    }
    await ensureMeta(sb);
    S.dd = { key: key, at: Date.now(), D: prepareDay(logs, segs, S.meta) };
  }
  function prepareDay(logs, segs, M) {
    var tmap = {}; M.timers.forEach(function (t) { tmap[t.id] = t; });
    var pjNames = {}; M.projects.forEach(function (p) { pjNames[p.id] = p.name; });
    var byLog = {}; segs.forEach(function (g) { (byLog[g.log_id] = byLog[g.log_id] || []).push(g); });
    var list = [];
    logs.forEach(function (l) {
      var t = new Date(l.started_at); if (isNaN(t)) return;
      var tm = l.timer_id && tmap[l.timer_id];
      var cfg = (l.config && typeof l.config === 'object') ? l.config : {};
      var g = (byLog[l.id] || []).slice().sort(function (a, b) { return (a.seq || 0) - (b.seq || 0); });
      var at = t.getTime(), parts;
      if (g.length) parts = g.map(function (x) {
        var secs = Math.max(0, Number(x.secs) || 0), s = Date.parse(x.started_at);
        if (!isFinite(s)) s = at;
        at = s + secs * 1000;
        return { label: aliasL(x.label || '').slice(0, 30), secs: secs, s: s, seq: x.seq };
      });
      else parts = [{ label: '', secs: Math.max(0, Number(l.total_secs) || 0), s: at }];
      list.push({ id: l.id, endedAt: l.ended_at || null, noSegs: !g.length, t: t, timerName: tm ? (tm.name || '') : (typeof cfg.name === 'string' ? cfg.name.slice(0, 40) : ''),
        pjName: (function () { var mp = parts.filter(function (p) { return !isBreak(M, p.label); })[0] || parts[0]; var id = mp ? pjOf(mp.label, pjNames) : '__none'; return id !== '__none' ? pjNames[id] : ''; })(), parts: parts, done: !!l.completed,
        note: typeof cfg.note === 'string' ? cfg.note.slice(0, 200) : '' });
    });
    return { list: list, breaks: M.breaks };
  }
  /* ---------- ログ（11/17）: 新しい日から順に棒グラフ。押すとその日のくわしい流れが開く ---------- */
  var LOG_STEP = 14;
  async function loadLog(sb) {
    if (!S.logDays) S.logDays = LOG_STEP;
    if (!window.__ttPremium) S.logDays = Math.min(S.logDays, FREE_DAYS);
    var q1 = new Date(today0().getTime() + 86400000), q0 = new Date(today0().getTime() - (S.logDays - 1) * 86400000);
    if (S.ld && S.ld.days === S.logDays && Date.now() - S.ld.at < 30000) return;
    var R = await loadRange(sb, q0, q1);
    S.ld = { days: S.logDays, at: Date.now(), pieces: R.pieces, notes: R.notes };
  }
  // ドーナツ版のログの行: 大きさ＝その日の量のミニドーナツ
  function lrowDonut(o, secs, max) {
    var svg = miniPie(o, secs, max), sc = 0.55 + 0.45 * Math.sqrt(Math.min(1, secs / Math.max(1, max)));
    svg.style.width = svg.style.height = Math.round(38 * sc) + 'px';
    return el('span', { cls: 'ttd-lrow-bar dn', 'aria-hidden': 'true' }, [svg]);
  }
  function lrowEmpty() { // 記録のない日は、まだアイシングのない生地だけ
    var svg = svgN('svg', { viewBox: '0 0 42 42', class: 'ttd-cal-pie dn empty', 'aria-hidden': 'true' });
    dough(svg, 21, 21, 15.9155, 15); svg.style.width = svg.style.height = '20px';
    return el('span', { cls: 'ttd-lrow-bar dn', 'aria-hidden': 'true' }, [svg]);
  }
  function renderLog() {
    var prem = !!window.__ttPremium, A = byDay(S.ld.pieces, false), t0 = today0();
    body.textContent = '';
    body.appendChild(viewTabs());
    body.appendChild(el('div', { cls: 'ttd-lock', hidden: '', role: 'status' }));
    var wrap = el('div', { cls: 'ttd-main' });
    body.appendChild(wrap);
    if (S.flash) { wrap.appendChild(el('p', { cls: 'ttd-msg ttd-ok', role: 'status', text: S.flash })); S.flash = null; }
    // あとから記録（ホームと同じ入力欄）
    if (window.__ttManualForm) {
      var later = el('button', { type: 'button', cls: 'ttd-csv ttd-later', 'aria-expanded': 'false', text: TD.lg.later });
      var lbox = el('div', { cls: 'ttd-laterbox', hidden: '' });
      later.addEventListener('click', function () {
        if (!lbox.hidden) { lbox.hidden = true; lbox.textContent = ''; later.setAttribute('aria-expanded', 'false'); return; }
        lbox.hidden = false; later.setAttribute('aria-expanded', 'true'); ev('log_later_open', {});
        window.__ttManualForm(lbox, function (saved) {
          lbox.hidden = true; lbox.textContent = ''; later.setAttribute('aria-expanded', 'false');
          if (saved) { S.ld = null; S.dd = null; S.cd = null; S.day = today0(); S.dayOpen = true; show(); } else later.focus();
        });
      });
      wrap.appendChild(el('div', { cls: 'ttd-latrow' }, [later]));
      wrap.appendChild(lbox);
    }
    // 日ごとの行（記録のある日と今日）
    var keys = [], max = 0;
    for (var i = 0; i < S.logDays; i++) {
      var d = new Date(t0.getTime() - i * 86400000), k = dayKey(d), v = A.days[k] || 0;
      if (v >= 60 || i === 0 || (S.dayOpen && S.day && S.day.getTime() === d.getTime())) keys.push({ d: d, k: k, v: v });
      if (v > max) max = v;
    }
    var ul = el('ul', { cls: 'ttd-lrows' }), n = 0;
    keys.forEach(function (x) {
      var open = S.dayOpen && S.day && S.day.getTime() === x.d.getTime();
      var back = daysBack(x.d), sub = back === 0 ? TD.today : back === 1 ? TD.yday : '';
      var nt = (S.ld.notes[x.k] || []);
      var btn = el('button', { type: 'button', cls: 'ttd-lrow' + (open ? ' on' : ''), 'aria-expanded': open ? 'true' : 'false',
        'aria-label': TD.lg.open(TD.date(x.d) + (sub ? ' ' + sub : ''), x.v >= 60 ? T.dur(x.v) : TD.lg.none) }, [
        el('span', { cls: 'ttd-lrow-d' }, [el('b', { text: TD.date(x.d) }), sub ? el('span', { text: sub }) : null]),
        x.v >= 60 ? (DTM ? lrowDonut(A.byL[x.k] || {}, x.v, max) : miniBar(A.byL[x.k] || {}, x.v, max, 'ttd-lrow-bar')) : (DTM ? lrowEmpty() : el('span', { cls: 'ttd-lrow-bar empty' })),
        el('span', { cls: 'ttd-lrow-v', text: x.v >= 60 ? T.dur(x.v) : '—' }),
        el('span', { cls: 'ttd-lrow-ar', 'aria-hidden': 'true', text: open ? '▴' : '▾' })
      ]);
      var li = el('li', { cls: 'ttd-lrow-li' }, [btn]);
      if (nt.length && !open) li.appendChild(el('p', { cls: 'ttd-lrow-memo', text: (DTM ? '🍩 ' : '📝 ') + nt.join(' / ') }));
      btn.addEventListener('click', function () {
        if (open) { S.dayOpen = false; renderLog(); var b = body.querySelectorAll('.ttd-lrow')[keys.indexOf(x)]; if (b) b.focus(); return; }
        S.day = x.d; S.dayOpen = true; S.showTiny = false;
        ev('day_view', { from: 'log', member: member(), back: back });
        btn.disabled = true;
        show().then(function () { var b = body.querySelector('.ttd-lrow.on'); if (b) b.focus(); });
      });
      if (open) { var det = el('div', { cls: 'ttd-lday' }); renderDayDetail(det); li.appendChild(det); }
      ul.appendChild(li);
      n++;
      if (n === 7) { var pr = promo('log'); if (pr) ul.appendChild(el('li', { cls: 'ttd-lrow-promo' }, [pr])); }
    });
    wrap.appendChild(ul);
    // もっと見る（無料は30日まで）
    if (prem || S.logDays < FREE_DAYS) {
      var mb = el('button', { type: 'button', cls: 'ttd-more', text: TD.lg.more });
      mb.addEventListener('click', function () { S.logDays += LOG_STEP; ev('log_more', { days: S.logDays }); mb.disabled = true; show(); });
      wrap.appendChild(mb);
    } else {
      wrap.appendChild(el('p', { cls: 'ttd-hint', text: TD.lg.lockMore }));
    }
    if (n < 7) { var pr2 = promo('log'); if (pr2) wrap.appendChild(pr2); }
    if (!prem) wrap.appendChild(el('p', { cls: 'ttd-hint', text: TD.note(FREE_DAYS) }));
    if (S.scrollDay) { S.scrollDay = false; setTimeout(function () { var b = body.querySelector('.ttd-lrow.on'); if (b) { b.scrollIntoView({ block: 'start' }); b.focus({ preventScroll: true }); } }, 0); }
  }
  // 開いた日のくわしい流れ（合計・ラベル別・1日の帯・1回ずつ）
  function renderDayDetail(wrap) {
    if (!S.dd) return;
    var D = S.dd.D, isToday = daysBack(S.day) === 0;
    // ラベルごとの作業時間 → 多い順に色（ホームのカードと同じ順番）。8つ目以降は「ほか」
    var tot = {}, work = 0;
    D.list.forEach(function (e) { e.work = 0; e.brk = 0; e.parts.forEach(function (p) { if (isBreak(D, p.label)) { e.brk += p.secs; return; } e.work += p.secs; work += p.secs; tot[p.label] = (tot[p.label] || 0) + p.secs; }); });
    var keys = Object.keys(tot).sort(function (a, b) { return tot[b] - tot[a]; });
    var cls = {}; keys.forEach(function (k, i) { cls[k] = i < 7 ? lcOf(k) : 'g'; });
    function nm(l) { return l || T.noLabel; }
    function clsOf(p) { return isBreak(D, p.label) ? 'b' : cls[p.label]; }
    if (!D.list.length) {
      wrap.appendChild(el('p', { cls: 'ttd-msg', text: isToday ? TD.emptyToday : TD.empty }));
    } else {
      // 合計と内訳
      var sum = el('section', { cls: 'ttd-sec' });
      sum.appendChild(el('div', { cls: 'ttd-dsum' }, [el('h3', { text: TD.total }), el('p', { cls: 'ttd-dsum-v', text: T.dur(work) })]));
      if (work) {
        var other = 0;
        keys.forEach(function (k, i) { if (i >= 7) other += tot[k]; });
        var rows = keys.slice(0, 7).map(function (k) { return { name: nm(k), cls: cls[k], secs: tot[k] }; });
        if (other) rows.push({ name: TD.other, cls: 'g', secs: other });
        if (DTM) {
          // ドーナツ版: その日の「ドーナツ」（真ん中に合計）＋表
          sum.appendChild(el('div', { cls: 'ttd-piebox' }, [pie(rows, work, TD.total), tableRows(rows, work, true)]));
        } else {
          var sbar = el('div', { cls: 'ttd-dbar', 'aria-hidden': 'true' });
          keys.forEach(function (k, i) { if (i >= 7) return; var s = el('span', { cls: cls[k] }); s.style.flexGrow = String(tot[k]); sbar.appendChild(s); });
          if (other) { var so = el('span', { cls: 'g' }); so.style.flexGrow = String(other); sbar.appendChild(so); }
          sum.appendChild(sbar);
          sum.appendChild(tableRows(rows, work, true));
        }
      }
      wrap.appendChild(sum);
      // 11/18: その日のメモをまとめて（どのラベルのメモか、色と名前つき）
      var withNote = D.list.filter(function (e) { return e.note; });
      if (withNote.length) {
        var ms = el('section', { cls: 'ttd-sec ttd-memos' });
        ms.appendChild(el('h3', { text: TD.lg.memo + '（' + withNote.length + '）' }));
        var mul = el('ul', { cls: 'ttd-memo-l' });
        withNote.forEach(function (e) {
          var main = e.parts.filter(function (p) { return !isBreak(D, p.label); })[0] || e.parts[0] || { label: '' };
          var lb = nm(main.label);
          mul.appendChild(el('li', null, [
            el('span', { cls: 'ttd-memo-h' }, [el('i', { cls: 'ttd-memo-c ' + clsOf(main), 'aria-hidden': 'true' }), el('b', { text: lb }), el('span', { cls: 'ttd-memo-t', text: hm(e.t) })]),
            el('span', { cls: 'ttd-memo-x', text: e.note })
          ]));
        });
        ms.appendChild(mul);
        wrap.appendChild(ms);
      }
      // 帯（6時〜24時。6時より前の記録がある日は0時から）
      var d0 = S.day.getTime(), d1 = d0 + 86400000;
      var first = d1; D.list.forEach(function (e) { e.parts.forEach(function (p) { if (p.s < first) first = p.s; }); });
      var startH = first < d0 + 6 * 3600000 ? 0 : 6, a = d0 + startH * 3600000, span = d1 - a;
      var flow = el('section', { cls: 'ttd-sec' });
      flow.appendChild(el('h3', { text: TD.flow }));
      var tl = el('div', { cls: 'ttd-tl', 'aria-hidden': 'true' });
      D.list.forEach(function (e) {
        e.parts.forEach(function (p) {
          var s = Math.max(p.s, a), en = Math.min(p.s + p.secs * 1000, d1);
          if (en <= s) return;
          var seg = el('span', { cls: clsOf(p) });
          seg.style.left = ((s - a) / span * 100).toFixed(2) + '%';
          seg.style.width = Math.max(0.5, (en - s) / span * 100).toFixed(2) + '%';
          tl.appendChild(seg);
        });
      });
      var now = Date.now();
      if (isToday && now > a) { var nw = el('span', { cls: 'now' }); nw.style.left = ((now - a) / span * 100).toFixed(2) + '%'; tl.appendChild(nw); }
      flow.appendChild(tl);
      flow.appendChild(el('div', { cls: 'ttd-tl-ax', 'aria-hidden': 'true' }, (startH ? TD.hours.slice(1) : TD.hours.filter(function (x, i) { return i % 2 === 0; })).map(function (h) { return el('span', { text: h }); })));
      // 1回ずつの流れ
      var ul = el('ul', { cls: 'ttd-flow' });
      // 11/16: 1分未満の記録（すぐ止めたもの）はふだん隠し、下のボタンで出す
      function tiny(e) { return e.work + e.brk < 60; }
      var tinyN = D.list.filter(tiny).length;
      D.list.filter(function (e) { return S.showTiny || !tiny(e); }).forEach(function (e) {
        var main = e.parts.filter(function (p) { return !isBreak(D, p.label); })[0] || e.parts[0];
        // 12/31: カレンダーと同じく、したこと（ラベル）を見出しに。作業のラベルが2つ以上のときはプロジェクト・マイタイマー名
        var wl = []; e.parts.forEach(function (p) { if (!isBreak(D, p.label) && wl.indexOf(p.label) < 0) wl.push(p.label); });
        var title = wl.length === 1 && wl[0] ? wl[0] : e.pjName || e.timerName || nm(main.label);
        var subs = [e.pjName, e.timerName].filter(function (x, i, a) { return x && x !== title && a.indexOf(x) === i; });
        // 区切りが1つで名前が見出しと同じなら、内訳は出さない
        var seq = [];
        if (e.parts.length > 1 || (nm(e.parts[0].label) !== title && subs.indexOf(e.parts[0].label) < 0)) {
          seq = e.parts.slice(0, 6).map(function (p) { return (isBreak(D, p.label) ? (p.label || TD.brk) : nm(p.label)) + ' ' + T.dur(p.secs); });
          if (e.parts.length > 6) seq.push('…');
        }
        var desc = subs.concat(seq.length ? [seq.join(' → ')] : []).join('\n');
        // 11/16: 終わりの時刻も（最後の区切りの終わり）。鉛筆で時間を変える・消す
        var endMs = e.t.getTime(); e.parts.forEach(function (p) { endMs = Math.max(endMs, p.s + p.secs * 1000); });
        var endD = new Date(endMs);
        var edb = el('button', { type: 'button', cls: 'ttd-flow-e', 'aria-label': TD.ed.btn + '（' + hm(e.t) + '〜' + hm(endD) + ' ' + title + '）', title: TD.ed.btn, 'aria-expanded': 'false' });
        edb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>';
        var li = el('li', null, [
          el('span', { cls: 'ttd-flow-t' }, [el('span', { text: hm(e.t) }), el('span', { cls: 'ttd-flow-end', text: '〜' + hm(endD) })]),
          el('span', { cls: 'ttd-flow-c ' + clsOf(main), 'aria-hidden': 'true' }),
          el('span', { cls: 'ttd-flow-b' }, [el('span', { cls: 'ttd-flow-n', text: title }), el('span', { cls: 'ttd-flow-p', text: desc }), e.note ? el('span', { cls: 'ttd-flow-memo', text: '📝 ' + e.note }) : null]),
          el('span', { cls: 'ttd-flow-v' }, [el('span', { text: T.dur(e.work) + (e.done ? ' ✓' : '') }), edb])
        ]);
        edb.addEventListener('click', function () { toggleEdit(li, edb, e, D); });
        ul.appendChild(li);
      });
      if (tinyN) {
        var tb = el('button', { type: 'button', cls: 'ttd-flow-tiny', 'aria-expanded': S.showTiny ? 'true' : 'false', text: S.showTiny ? TD.tinyHide : TD.tinyShow(tinyN) });
        tb.addEventListener('click', function () { S.showTiny = !S.showTiny; ev('day_tiny', { show: S.showTiny ? 1 : 0, n: tinyN }); keepScroll(S.view === 'cal' ? renderCal : renderLog); var f = body.querySelector('.ttd-flow-tiny'); if (f) f.focus(); });
        ul.appendChild(el('li', { cls: 'tiny' }, [tb]));
      }
      if (isToday) {
        var t = new Date();
        ul.appendChild(el('li', { cls: 'now' }, [el('span', { cls: 'ttd-flow-t', text: t.getHours() + ':' + pad(t.getMinutes()) }), el('span', { cls: 'ttd-flow-dot', 'aria-hidden': 'true' }), el('span', { cls: 'ttd-flow-n', text: TD.now })]));
      }
      flow.appendChild(ul);
      wrap.appendChild(flow);
    }
  }

  /* ---------- 1日の流れ: 記録の時間を変える・消す（11/16） ---------- */
  function hm(d) { return d.getHours() + ':' + pad(d.getMinutes()); }
  function closeEdits() {
    body.querySelectorAll('.ttd-edit').forEach(function (f) { f.remove(); });
    body.querySelectorAll('.ttd-flow-e[aria-expanded="true"]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
  }
  function toggleEdit(li, btn, e, D) {
    var open = btn.getAttribute('aria-expanded') === 'true';
    closeEdits();
    if (open) { btn.focus(); return; }
    btn.setAttribute('aria-expanded', 'true');
    var E = TD.ed, box = el('div', { cls: 'ttd-edit', role: 'group', 'aria-label': E.btn });
    li.appendChild(box);
    function msg(t) { var m = box.querySelector('.ttd-edit-m'); if (!m) { m = el('p', { cls: 'ttd-edit-m', role: 'alert' }); box.appendChild(m); } m.textContent = t; }
    // 動いている記録は変えない（保存のたびに上書きされるため）
    var act = window.__ttActiveLogs ? window.__ttActiveLogs() : [];
    if (act.indexOf(e.id) >= 0) { msg(E.running); return; }
    // 11/20: 「最後に記録が届いた時刻」（終わった時刻か、始まり＋長さの遅い方）が2分半より前なら、もう動いていない。
    // 終わった時刻が入っていない記録がずっと変えられなかったのを直す。それでも迷うときは「動いていないので変える」で進める
    var endAt = e.endedAt ? Date.parse(e.endedAt) : NaN, lp = e.parts[e.parts.length - 1];
    var seen = Math.max(isFinite(endAt) ? endAt : 0, lp ? lp.s + lp.secs * 1000 : e.t.getTime());
    var mine = window.__ttEndedHere ? window.__ttEndedHere() : [];
    if (!e.done && mine.indexOf(e.id) < 0 && Date.now() - seen < 150000 && !box.__force) {
      msg(E.recent);
      var fb = el('button', { type: 'button', cls: 'ttd-edit-cancel ttd-edit-force', text: E.force });
      fb.addEventListener('click', function () { box.textContent = ''; box.__force = true; build(); });
      box.appendChild(el('div', { cls: 'ttd-edit-btns' }, [fb]));
      return;
    }
    build();
    function build() {
    // 11/17: ひとことメモ（usage_logs.config.note）
    var memoIn = el('input', { type: 'text', maxlength: '200', value: e.note || '', placeholder: TD.lg.memoPh, autocomplete: 'off', 'aria-label': TD.lg.memo });
    if (window.__ttSetNote) box.appendChild(el('label', { cls: 'ttd-edit-st ttd-edit-memo' }, [el('span', { text: TD.lg.memo }), memoIn]));
    var stIn = el('input', { type: 'time', step: '60', value: pad(e.t.getHours()) + ':' + pad(e.t.getMinutes()), 'aria-label': E.start });
    box.appendChild(el('label', { cls: 'ttd-edit-st' }, [el('span', { text: E.start }), stIn]));
    var ins = [];
    var list = el('ul', { cls: 'ttd-edit-parts' });
    e.parts.forEach(function (p, i) {
      var nm = isBreak(D, p.label) ? (p.label || TD.brk) : (p.label || T.noLabel);
      var orig = Math.round(p.secs / 60);
      var inp = el('input', { type: 'number', min: '0', max: '720', step: '1', inputmode: 'numeric', value: String(orig), 'aria-label': nm + '（' + E.len + '）' });
      inp.dataset.orig = String(orig);
      ins.push(inp);
      list.appendChild(el('li', null, [el('span', { cls: 'ttd-edit-n', text: nm }), el('span', { cls: 'ttd-edit-v' }, [inp, el('span', { text: E.len })])]));
    });
    box.appendChild(list);
    // 11/20: 終わった時刻からも直せる（変えると最後の区切りの長さが変わる）
    var endIn = el('input', { type: 'time', step: '60', 'aria-label': E.end });
    box.appendChild(el('label', { cls: 'ttd-edit-st ttd-edit-end' }, [el('span', { text: E.end }), endIn]));
    var sumEl = el('p', { cls: 'ttd-edit-sum' });
    box.appendChild(sumEl);
    function secsOf(i) {
      var inp = ins[i], v = inp.value.trim();
      if (v === inp.dataset.orig) return e.parts[i].secs; // 変えていない区切りは秒まで元のまま
      var n = Math.round(Number(v));
      return isFinite(n) && n >= 0 && n <= 720 ? n * 60 : NaN;
    }
    // 始まり（入力中の時刻）と各区切りの長さから、終わりの時刻（ms）を出す。区切りの間のすき間はそのまま
    function startMs() {
      var m = /^(\d{1,2}):(\d{2})/.exec(stIn.value || ''), st = new Date(e.t);
      if (m && (Number(m[1]) !== e.t.getHours() || Number(m[2]) !== e.t.getMinutes())) st.setHours(Number(m[1]), Number(m[2]), 0, 0);
      return st.getTime();
    }
    function endMs() {
      var cur = startMs();
      e.parts.forEach(function (p, i) {
        var prevEnd = i === 0 ? e.t.getTime() : e.parts[i - 1].s + e.parts[i - 1].secs * 1000;
        cur += Math.max(0, Math.min(p.s - prevEnd, 12 * 3600000)) + (secsOf(i) || 0) * 1000;
      });
      return cur;
    }
    function showEnd() { if (document.activeElement === endIn) return; var d = new Date(endMs()); endIn.value = pad(d.getHours()) + ':' + pad(d.getMinutes()); }
    function upd() { var t = 0; ins.forEach(function (x, i) { t += secsOf(i) || 0; }); sumEl.textContent = E.sum + ' ' + T.dur(t); }
    ins.forEach(function (x) { x.addEventListener('input', function () { upd(); showEnd(); }); });
    stIn.addEventListener('input', showEnd);
    // 11/20: 打っている途中（「3」→「30」）で書きかえると入力がこわれるので、欄を離れたとき（と保存のとき）に反映する
    var endDirty = false;
    endIn.addEventListener('input', function () { endDirty = true; });
    endIn.addEventListener('change', function () { endDirty = true; });
    endIn.addEventListener('blur', applyEnd);
    function applyEnd() {
      if (!endDirty) return; endDirty = false;
      var m = /^(\d{1,2}):(\d{2})/.exec(endIn.value || ''); if (!m) return;
      var cur = new Date(endMs()), want = new Date(cur);
      want.setHours(Number(m[1]), Number(m[2]), 0, 0);
      // 日をまたぐ記録: 今の終わりから12時間より離れていたら前後の日として扱う
      if (want - cur > 12 * 3600000) want.setDate(want.getDate() - 1); else if (cur - want > 12 * 3600000) want.setDate(want.getDate() + 1);
      var li = -1; e.parts.forEach(function (p, i) { if (!isBreak(D, p.label) && (secsOf(i) || 0) > 0) li = i; });
      if (li < 0) li = e.parts.length - 1;
      var nv = (secsOf(li) || 0) + Math.round((want - cur) / 60000) * 60;
      if (nv < 0) { msg(E.errOrder); showEnd(); return; }
      ins[li].value = String(Math.round(nv / 60));
      upd(); showEnd();
    }
    upd(); showEnd();
    var save = el('button', { type: 'button', cls: 'ttd-edit-save', text: E.save });
    var cancel = el('button', { type: 'button', cls: 'ttd-edit-cancel', text: E.cancel });
    var del = el('button', { type: 'button', cls: 'ttd-edit-del', text: E.del });
    box.appendChild(el('div', { cls: 'ttd-edit-btns' }, [save, cancel]));
    box.appendChild(del);
    cancel.addEventListener('click', function () { closeEdits(); btn.focus(); });
    save.addEventListener('click', async function () {
      applyEnd();
      var secs = e.parts.map(function (p, i) { return secsOf(i); });
      if (secs.some(function (x) { return !isFinite(x); })) { msg(E.errLen); return; }
      var total = secs.reduce(function (a, b) { return a + b; }, 0);
      if ((total < 60 || total > 12 * 3600) && secs.some(function (x, i) { return x !== e.parts[i].secs; })) { msg(E.errLen); return; }
      var m = /^(\d{1,2}):(\d{2})/.exec(stIn.value || '');
      if (!m) { msg(E.errSave); return; }
      var st = new Date(e.t);
      var moved = Number(m[1]) !== e.t.getHours() || Number(m[2]) !== e.t.getMinutes();
      if (moved) st.setHours(Number(m[1]), Number(m[2]), 0, 0);
      save.disabled = del.disabled = true;
      var timeChanged = moved || secs.some(function (x, i) { return x !== e.parts[i].secs; });
      if (timeChanged) {
        var r = await saveEdit(e, st.getTime(), secs);
        if (!r.ok) { save.disabled = del.disabled = false; msg(r.why === 'future' ? E.errEnd : E.errSave); return; }
        ev('log_edit', { parts: e.parts.length, moved: moved ? 1 : 0, back: daysBack(S.day) });
      }
      var nv = memoIn.value.trim().slice(0, 200);
      if (window.__ttSetNote && nv !== (e.note || '')) {
        var okN = await window.__ttSetNote(e.id, nv);
        if (!okN) { save.disabled = del.disabled = false; msg(E.errSave); return; }
      }
      afterEdit(E.saved);
    });
    var sure = false;
    del.addEventListener('click', async function () {
      if (!sure) { sure = true; del.textContent = E.delSure; del.classList.add('sure'); return; }
      save.disabled = del.disabled = true;
      var ok = await delRec(e);
      if (!ok) { save.disabled = del.disabled = false; msg(E.errDel); return; }
      ev('log_delete', { back: daysBack(S.day) });
      afterEdit(E.deleted);
    });
    (window.__ttSetNote ? memoIn : stIn).focus();
    }
  }
  function afterEdit(text) {
    S.dd = null; S.data = null; S.cd = null; S.ld = null; S.flash = text;
    if (window.__ttStatsRefresh) window.__ttStatsRefresh();
    if (S.view === 'cal') S.toDay = true;
    show().then(function () { var f = body.querySelector('.ttd-ok'); if (f) { f.setAttribute('tabindex', '-1'); f.focus({ preventScroll: S.view === 'cal' }); } });
  }
  // 区切りの間のすき間（一時停止）はそのまま、始まりと長さだけ変える
  async function saveEdit(e, st, secs) {
    var sb = S.sb, cur = st, rows = [];
    e.parts.forEach(function (p, i) {
      var prevEnd = i === 0 ? e.t.getTime() : e.parts[i - 1].s + e.parts[i - 1].secs * 1000;
      var gap = Math.max(0, Math.min(p.s - prevEnd, 12 * 3600000));
      var s = cur + gap;
      rows.push({ p: p, s: s, secs: secs[i] });
      cur = s + secs[i] * 1000;
    });
    if (cur > Date.now() + 60000) return { ok: false, why: 'future' };
    try {
      if (!e.noSegs) {
        for (var i = 0; i < rows.length; i++) {
          var x = rows[i];
          if (x.secs === x.p.secs && x.s === x.p.s) continue;
          var q = x.secs > 0
            ? sb.from('usage_segments').update({ secs: x.secs, started_at: new Date(x.s).toISOString() })
            : sb.from('usage_segments').delete();
          var r = await q.eq('log_id', e.id).eq('seq', x.p.seq).select('log_id');
          if (r.error || !r.data || !r.data.length) return { ok: false, why: 'db' };
        }
      }
      var w = await sb.from('usage_logs').update({ started_at: new Date(st).toISOString(), total_secs: secs.reduce(function (a, b) { return a + b; }, 0), ended_at: new Date(cur).toISOString() })
        .eq('id', e.id).select('id');
      if (w.error || !w.data || !w.data.length) return { ok: false, why: 'db' };
      return { ok: true };
    } catch (err) { return { ok: false, why: 'net' }; }
  }
  // 利用記録を先に消す（消せなければ何も変えない）。区切りが残って消せないときは区切り→記録の順
  async function delRec(e) {
    var sb = S.sb;
    try {
      var r = await sb.from('usage_logs').delete().eq('id', e.id).select('id');
      if (!r.error && r.data && r.data.length) { await sb.from('usage_segments').delete().eq('log_id', e.id); return true; }
      if (!r.error) return false; // 権限がなく消えなかった
      var g = await sb.from('usage_segments').delete().eq('log_id', e.id).select('log_id');
      if (g.error) return false;
      var r2 = await sb.from('usage_logs').delete().eq('id', e.id).select('id');
      return !r2.error && r2.data && r2.data.length > 0;
    } catch (err) { return false; }
  }

  function chart(C, sample) {
    var sec = el('section', { cls: 'ttd-sec ttd-wide' });
    var ch = el('div', { cls: 'ttd-ch' }, [el('h3', { text: T.chart(S.period) })]);
    if (!sample && S.data.projects.length && S.filter === 'all' && !S.labels.length) ch.appendChild(bySeg());
    sec.appendChild(ch);
    if (!sample && C.mode === 'pj' && C.tot.__none > C.work * 0.5) sec.appendChild(el('p', { cls: 'ttd-hint ttd-byhint', text: T.byHint }));
    // 凡例（2つ以上のとき）
    if (C.series.length > 1) sec.appendChild(el('ul', { cls: 'ttd-legend' }, C.series.map(function (s) {
      return el('li', null, [el('span', { cls: 'ttd-sw ' + s.cls, 'aria-hidden': 'true' }), s.name]);
    })));
    var max = 0; C.B.forEach(function (b) { if (b.total > max) max = b.total; });
    max = max || 1;
    var many = C.B.length > 14;
    var grid = el('div', { cls: 'ttd-chart' + (many ? ' many' : '') });
    grid.appendChild(el('span', { cls: 'ttd-max', text: T.dur(max) }));
    var info = el('p', { cls: 'ttd-info', 'aria-live': 'polite' });
    var last = -1; C.B.forEach(function (b, i) { if (b.total) last = i; });
    if (S.sel < 0 || S.sel >= C.B.length) S.sel = last >= 0 ? last : C.B.length - 1;
    var cols = [];
    function lab(b) { return b.month ? T.monFmt(b.d) + (b.d.getMonth() === 0 || C.B.length <= 12 ? '' : '') : T.dayFmt(b.d); }
    function full(b) { return b.month ? (lang === 'ja' ? b.d.getFullYear() + '年' + T.monFmt(b.d) : T.monFmt(b.d) + ' ' + b.d.getFullYear()) : T.dayFmt(b.d) + (lang === 'ja' ? '（' + T.wd[b.d.getDay()] + '）' : ' ' + T.wd[b.d.getDay()]); }
    function say(i) {
      var b = C.B[i];
      info.textContent = '';
      info.appendChild(el('b', { text: full(b) + '  ' + T.total + ' ' + T.dur(b.total) }));
      C.series.forEach(function (s) { if (b.v[s.k]) info.appendChild(el('span', { cls: 'ttd-info-i' }, [el('span', { cls: 'ttd-sw ' + s.cls, 'aria-hidden': 'true' }), s.name + ' ' + T.dur(b.v[s.k])])); });
      cols.forEach(function (c, j) { c.classList.toggle('sel', j === i); c.setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
    }
    C.B.forEach(function (b, i) {
      var desc = full(b) + ' ' + T.dur(b.total) + C.series.filter(function (s) { return b.v[s.k]; }).map(function (s) { return '、' + s.name + ' ' + T.dur(b.v[s.k]); }).join('');
      var col = el('button', { type: 'button', cls: 'ttd-col', 'aria-label': desc });
      var stack = el('span', { cls: 'ttd-stack' });
      stack.style.height = (b.total ? Math.max(2, b.total / max * 100) : 0) + '%';
      C.series.slice().reverse().forEach(function (s) {
        var v = b.v[s.k]; if (!v) return;
        var seg = el('span', { cls: 'ttd-seg ' + s.cls }); seg.style.flexGrow = String(v); stack.appendChild(seg);
      });
      var track = el('span', { cls: 'ttd-track' }, [stack]);
      col.appendChild(track);
      var show = !many || i % 5 === (C.B.length - 1) % 5 || i === C.B.length - 1;
      if (C.B[0].month && C.B.length > 12) show = b.d.getMonth() % 3 === 0 || i === C.B.length - 1;
      col.appendChild(el('span', { cls: 'ttd-x-l' + (show ? '' : ' hide'), text: lab(b) }));
      if (S.period === '7d') col.appendChild(el('span', { cls: 'ttd-x-w', text: T.wd[b.d.getDay()] }));
      col.addEventListener('click', function () { S.sel = i; say(i); if (!S.dayEv) { S.dayEv = 1; ev('data_day_click', { period: S.period }); } });
      col.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { S.sel = i; say(i); } });
      cols.push(col); grid.appendChild(col);
    });
    var scroller = el('div', { cls: 'ttd-chart-wrap' }, [grid]);
    sec.appendChild(scroller);
    sec.appendChild(info);
    sec.appendChild(el('p', { cls: 'ttd-hint', text: T.tapHint }));
    say(S.sel);
    setTimeout(function () { scroller.scrollLeft = scroller.scrollWidth; }, 0);
    return sec;
  }

  function table(title, rows, total, sample) {
    var sec = el('section', { cls: 'ttd-sec' });
    sec.appendChild(el('h3', { text: title }));
    sec.appendChild(tableRows(rows, total, sample));
    return sec;
  }
  /* 11/15: 割合は円グラフ（ドーナツ型）＋表（時間と％はそのまま） */
  function pieTable(title, rows, total, sample, pieTotal) {
    var slot = 0;
    rows.forEach(function (r) { if (!r.cls) r.cls = slot < 7 ? 's' + (++slot) : 'g'; else if (/^s\d$/.test(r.cls)) slot = Math.max(slot, Number(r.cls.slice(1))); });
    var sec = el('section', { cls: 'ttd-sec' });
    sec.appendChild(el('h3', { text: title }));
    var box = el('div', { cls: 'ttd-piebox' });
    if (rows.length > 1) box.appendChild(pie(rows, pieTotal || total, title));
    box.appendChild(tableRows(rows, total, sample));
    sec.appendChild(box);
    return sec;
  }
  function pie(rows, total, title) {
    var NS = 'http://www.w3.org/2000/svg';
    function mk(tag, a) { var n = document.createElementNS(NS, tag); for (var k in a) n.setAttribute(k, a[k]); return n; }
    var R0 = 50, W = 20, CIRC = 2 * Math.PI * R0;
    var sum = 0; rows.forEach(function (r) { sum += r.secs; });
    var base = Math.max(total || 0, sum, 1); // 表の％と同じ分母（マイタイマーごとは、マイタイマー以外の分が薄い輪のまま残る）
    var svg = mk('svg', { viewBox: '0 0 140 140', class: 'ttd-pie', role: 'img' });
    var parts = [], gray = 0;
    rows.forEach(function (r) { if (r.cls === 'g') gray += r.secs; else parts.push({ cls: r.cls, secs: r.secs, name: r.name }); });
    if (gray) parts.push({ cls: 'g', secs: gray });
    svg.setAttribute('aria-label', T.pieOf(title) + ': ' + rows.slice(0, 8).map(function (r) { return r.name + ' ' + Math.round(r.secs / base * 100) + '%'; }).join('、'));
    if (DTM) { svg.setAttribute('class', 'ttd-pie dn'); dough(svg, 70, 70, R0, W + 12); }
    else svg.appendChild(mk('circle', { cx: 70, cy: 70, r: R0, class: 'ttd-pie-track', fill: 'none', 'stroke-width': W }));
    var off = 0, labels = [];
    parts.forEach(function (p) {
      var len = p.secs / base * CIRC;
      if (len <= 0) return;
      var gap = parts.length > 1 && len > 2 ? 1.2 : 0;
      svg.appendChild(mk('circle', { cx: 70, cy: 70, r: R0, fill: 'none', 'stroke-width': W, class: 'ttd-pie-s ' + p.cls,
        'stroke-dasharray': Math.max(0, len - gap) + ' ' + (CIRC - Math.max(0, len - gap)), 'stroke-dashoffset': String(-off), transform: 'rotate(-90 70 70)' }));
      // 10％以上の切れ目には％を直接書く（時間と％は右の表にも残す）
      var pct = Math.round(p.secs / base * 100);
      if (pct >= 10) {
        var ang = (off + len / 2) / CIRC * 2 * Math.PI - Math.PI / 2;
        var tx = mk('text', { x: (70 + R0 * Math.cos(ang)).toFixed(1), y: (70 + R0 * Math.sin(ang) + 3.5).toFixed(1), 'text-anchor': 'middle', class: 'ttd-pie-pct' + (isLt(p.cls) ? ' dk' : ''), 'aria-hidden': 'true' });
        tx.textContent = pct + '%';
        labels.push(tx);
      }
      off += len;
    });
    if (DTM) sprinkles(svg, 70, 70, R0, W, 16, 7, 2.4);
    labels.forEach(function (t) { svg.appendChild(t); });
    var t1 = mk('text', { x: 70, y: 66, 'text-anchor': 'middle', class: 'ttd-pie-c1' }); t1.textContent = T.total;
    var t2 = mk('text', { x: 70, y: 84, 'text-anchor': 'middle', class: 'ttd-pie-c2' }); t2.textContent = T.dur(sum);
    // ドーナツ版: 穴に収まるように「12時間 / 35分」の2行に
    var m2 = /^(.+?(?:時間|h))\s*(\d.*)$/.exec(T.dur(sum)); // 12/31: どの版・どの言語でも2行に（輪にかからないように）
    if (m2) {
      t1.setAttribute('y', '60'); t2.textContent = ''; t2.setAttribute('y', '76');
      var a1 = mk('tspan', { x: 70 }); a1.textContent = m2[1]; var a2 = mk('tspan', { x: 70, dy: '16' }); a2.textContent = m2[2];
      t2.appendChild(a1); t2.appendChild(a2);
    }
    svg.appendChild(t1); svg.appendChild(t2);
    return svg;
  }
  function tableRows(rows, total, sample) {
    var ul = el('ul', { cls: 'ttd-rows' });
    var max = 0; rows.forEach(function (r) { if (r.secs > max) max = r.secs; });
    rows.forEach(function (r) {
      var li = el('li', { cls: 'ttd-row' + (r.brk ? ' brk' : '') });
      var name = el('span', { cls: 'ttd-row-n' }, [r.cls ? el('span', { cls: 'ttd-sw ' + r.cls, 'aria-hidden': 'true' }) : null, el('span', { cls: 'ttd-row-t', text: r.name }), r.sub ? el('span', { cls: 'ttd-row-sub', text: r.sub }) : null]);
      var val = el('span', { cls: 'ttd-row-v', text: T.dur(r.secs) + (total && !r.brk ? '  ' + Math.round(r.secs / total * 100) + '%' : '') });
      var bar = el('span', { cls: 'ttd-row-bar', 'aria-hidden': 'true' }); var fill = el('span', r.cls && !r.brk ? { cls: r.cls + ' col' } : null); fill.style.width = (max ? r.secs / max * 100 : 0) + '%'; bar.appendChild(fill);
      li.appendChild(name); li.appendChild(val); li.appendChild(bar);
      if (!sample && typeof r.label === 'string' && r.label !== '\u0000' && S.sb) {
        var t = el('button', { type: 'button', cls: 'ttd-tog', text: r.brk ? T.toWork : T.toBreak });
        t.addEventListener('click', async function () {
          t.disabled = true;
          var ok = await saveBreak(r.label, r.brk ? 0 : 1);
          if (!ok) { t.disabled = false; li.appendChild(el('p', { cls: 'ttd-msg err', role: 'status', text: T.err })); return; }
          ev('label_break_toggle');
          if (window.__ttStatsRefresh) window.__ttStatsRefresh();
          render(false);
          var f = body.querySelector('.ttd-tog'); if (f) f.focus();
        });
        li.appendChild(t);
      }
      ul.appendChild(li);
    });
    return ul;
  }
  async function saveBreak(label, v) {
    var sb = S.sb;
    var r = await sb.from('settings').select('data').eq('product', PRODUCT).maybeSingle();
    if (r.error) return false;
    var data = (r.data && r.data.data && typeof r.data.data === 'object') ? r.data.data : {};
    var b = (data.breaks && typeof data.breaks === 'object') ? data.breaks : {};
    b[label] = v;
    var keys = Object.keys(b); if (keys.length > 200) delete b[keys[0]];
    data.breaks = b;
    var w = await sb.from('settings').upsert({ product: PRODUCT, data: data }, { onConflict: 'user_id,product' });
    if (w.error) return false;
    S.data.breaks = b;
    S.dd = null;
    return true;
  }

  function details(C, D) {
    var sec = el('section', { cls: 'ttd-sec' });
    sec.appendChild(el('h3', { text: T.detail }));
    var rows = C.rows.slice().sort(function (a, b) { return b.t - a.t; });
    var ul = el('ul', { cls: 'ttd-log' });
    rows.slice(0, S.more).forEach(function (e) {
      var name = e.timerName || T.pjOther;
      var pjs = []; e.parts.forEach(function (p) { var n = p.pj !== '__none' ? D.pjNames[p.pj] : ''; if (n && pjs.indexOf(n) < 0) pjs.push(n); });
      var pj = pjs.join('・');
      ul.appendChild(el('li', null, [
        el('span', { cls: 'ttd-log-t', text: T.timeFmt(e.t) }),
        el('span', { cls: 'ttd-log-n', text: name + (pj ? '（' + pj + '）' : '') }),
        el('span', { cls: 'ttd-log-v', text: T.dur(e.work) + (e.brk ? ' + ' + T.brk + ' ' + T.dur(e.brk) : '') + (e.done ? ' ✓' : '') })
      ]));
    });
    sec.appendChild(ul);
    if (rows.length > S.more) {
      var m = el('button', { type: 'button', cls: 'ttd-more', text: T.more + '（' + (rows.length - S.more) + '）' });
      m.addEventListener('click', function () { ev('data_more'); S.more += 20; var n = details(C, D); sec.replaceWith(n); var b = n.querySelector('.ttd-log li:nth-child(' + (S.more - 19) + ')'); if (b) b.scrollIntoView({ block: 'nearest' }); });
      sec.appendChild(m);
    }
    return sec;
  }

  /* ---------- CSV（プレミアム） ---------- */
  function cell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // 表計算ソフトで式として動かないように
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function saveCsv() {
    var D = S.data, F = S.filter;
    var lines = [T.csvHead.map(cell).join(',')];
    D.list.forEach(function (e) {
      var date = e.t.getFullYear() + '-' + pad(e.t.getMonth() + 1) + '-' + pad(e.t.getDate());
      var time = pad(e.t.getHours()) + ':' + pad(e.t.getMinutes());
      e.parts.forEach(function (p) {
        if (F !== 'all' && p.pj !== F) return;
        var pj = p.pj === '__none' ? '' : D.pjNames[p.pj];
        lines.push([date, time, e.timerName || '', pj || '', p.label === '\u0000' ? '' : p.label, Math.round(p.secs), (p.secs / 60).toFixed(1), isBreak(D, p.label) ? T.yes : T.no].map(cell).join(','));
      });
    });
    var blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    var d = new Date();
    a.href = URL.createObjectURL(blob);
    a.download = (window.DT ? 'donuttimer' : 'timertrain') + '-data-' + S.period + '-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    ev('data_csv', { period: S.period, rows: lines.length - 1 });
  }

  /* ---------- ログイン前: 見本＋案内 ---------- */
  function sampleData() {
    var P = [{ id: 'p1', name: lang === 'ja' ? '📚 勉強' : lang === 'es' ? '📚 Estudio' : '📚 Study', sort: 0 }, { id: 'p2', name: lang === 'ja' ? '💪 筋トレ' : lang === 'es' ? '💪 Fuerza' : '💪 Workout', sort: 1 }];
    var L = lang === 'ja' ? ['国語', '数学', '社会', '休憩', 'スクワット'] : lang === 'es' ? ['Lengua', 'Mates', 'Historia', 'Descanso', 'Sentadillas'] : ['Reading', 'Math', 'History', 'Break', 'Squats'];
    var tm = { t1: { id: 't1', name: lang === 'ja' ? '平日' : lang === 'es' ? 'Entre semana' : 'Weekdays', project_id: 'p1' }, t2: { id: 't2', name: lang === 'ja' ? '朝トレ' : lang === 'es' ? 'Mañana' : 'Morning', project_id: 'p2' } };
    var mins = [[50, 25, 0, 10], [25, 50, 25, 10], [0, 0, 0, 0], [50, 25, 25, 15], [25, 25, 0, 10], [75, 50, 25, 20], [50, 25, 0, 10]];
    var list = [], d0 = new Date(); d0.setHours(0, 0, 0, 0); d0.setDate(d0.getDate() - 6);
    mins.forEach(function (m, i) {
      if (!m[0] && !m[1]) return;
      var t = new Date(d0); t.setDate(d0.getDate() + i); t.setHours(19, 30);
      list.push({ id: 's' + i, t: t, timerId: 't1', timerName: tm.t1.name, done: true, parts: [{ label: L[0], secs: m[0] * 60, pj: 'p1' }, { label: L[3], secs: m[3] * 60, pj: '__none' }, { label: L[1], secs: m[1] * 60, pj: 'p1' }, { label: L[2], secs: m[2] * 60, pj: 'p1' }].filter(function (p) { return p.secs; }) });
      if (i % 2 === 0) { var t2 = new Date(t); t2.setHours(7, 0); list.push({ id: 'w' + i, t: t2, timerId: 't2', timerName: tm.t2.name, done: true, parts: [{ label: L[4], secs: 900, pj: 'p2' }] }); }
    });
    var pjNames = { p1: P[0].name, p2: P[1].name };
    return { at: Date.now(), list: list, projects: P, pjNames: pjNames, tmap: tm, breaks: {}, start: d0, prev: null, pjGoal: { p1: 420, p2: 60 } };
  }
  function renderOut(again) {
    S.period = '7d'; S.filter = 'all'; S.more = 5; S.sel = -1;
    var keep = S.data, keepSb = S.sb;
    S.data = sampleData(); S.sb = null;
    render(true);
    S.data = keep; S.sb = keepSb;
    var main = body.querySelector('.ttd-main');
    if (main) { main.classList.add('ttd-sample'); main.setAttribute('aria-hidden', 'true'); main.setAttribute('inert', ''); }
    var a = el('a', { cls: 'ttd-btn', href: ACCT, text: again ? T.reBtn : T.outBtn });
    a.addEventListener('click', function () { ev('data_login_cta', { again: again ? 1 : 0 }); });
    var card = el('div', { cls: 'ttd-out' }, [
      el('span', { cls: 'ttd-badge', text: T.sample }),
      el('p', { cls: 'ttd-out-t', text: T.outTitle }), el('p', { cls: 'ttd-out-l', text: T.outLead }), a
    ]);
    body.insertBefore(card, body.firstChild);
  }

  window.__ttData = { open: open, close: close };
})();
