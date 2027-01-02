(() => {
const $ = s => document.querySelector(s), app = $('#app'), DAY = 864e5;
const store = {
  get(k, d = null) { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { toast('ما قدرت أحفظ على الجهاز') } }
};
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const LIVE = !!(CONFIG.url && CONFIG.key);

/* ---------- الاتصال ---------- */
async function rpc(fn, args, keepalive) {
  if (!LIVE) return demo(fn, args);
  const r = await fetch(`${CONFIG.url}/rest/v1/rpc/${fn}`, { method: 'POST', keepalive,
    headers: { apikey: CONFIG.key, Authorization: `Bearer ${CONFIG.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const t = await r.text(), j = t ? JSON.parse(t) : null;
  if (!r.ok) throw Object.assign(new Error(j?.message || 'خطأ'), { server: r.status < 500 });
  return j;
}
/* وضع تجريبي بدون خادم */
function demo(fn, a) {
  const d = store.get('demo', { users: {} }), u = d.users[a.p_token], now = Date.now();
  const out = x => ({ name: x.name, created_at: x.created_at, now: new Date().toISOString(), seconds: x.seconds, messages: x.messages,
    cycles: x.cycles.map(c => ({ id: c.id, started_at: c.started_at, count: c.presses.length })).sort((p, q) => q.started_at.localeCompare(p.started_at)) });
  let res = null;
  if (fn === 'register') { const t = uuid(); d.users[t] = { name: a.p_name, created_at: new Date().toISOString(), seconds: 0, messages: [], cycles: [] }; res = { token: t }; }
  else if (fn.startsWith('admin')) throw new Error('لوحة الأدمن تشتغل بعد ربط قاعدة البيانات');
  else if (!u) throw Object.assign(new Error('bad_token'), { server: true });
  else if (fn === 'press') {
    const t = Date.parse(a.p_at);
    if (!u.cycles.some(c => c.presses.includes(a.p_id))) {
      let c = u.cycles.find(c => t >= Date.parse(c.started_at) && t < Date.parse(c.started_at) + DAY);
      if (!c) u.cycles.push(c = { id: uuid(), started_at: a.p_at, presses: [] });
      c.presses.push(a.p_id);
    }
    res = out(u);
  }
  else if (fn === 'state') res = out(u);
  else if (fn === 'ping') { const last = store.get('lastPing', now); u.seconds += Math.min(35, (now - last) / 1000); store.set('lastPing', now); }
  else if (fn === 'delete_cycle') { u.cycles = u.cycles.filter(c => c.id !== a.p_cycle); res = out(u); }
  else if (fn === 'delete_me') delete d.users[a.p_token];
  store.set('demo', d); return res;
}

let token = store.get('token'), S = store.get('state'), tab = 'home', visit = uuid(), skew = 0;
const log = type => token && rpc('log_event', { p_token: token, p_type: type }).catch(() => {});
const ping = end => token && rpc('ping', { p_token: token, p_visit: visit, p_end: !!end }, end).catch(() => {});
const save = s => { S = s; skew = Date.parse(s.now) - Date.now(); store.set('state', s) };
const now = () => Date.now() + skew;

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 3500) }

/* ---------- الحسابات ---------- */
const queue = () => store.get('queue', []);
function cycles() { // سجل الخادم + الضغطات التي لم تُرسل بعد
  const list = (S?.cycles || []).map(c => ({ ...c }));
  for (const q of queue()) {
    const t = Date.parse(q.at);
    let c = list.find(c => t >= Date.parse(c.started_at) && t < Date.parse(c.started_at) + DAY);
    if (!c) list.unshift(c = { started_at: q.at, count: 0 });
    c.count++;
  }
  return list;
}
const current = () => cycles().find(c => now() < Date.parse(c.started_at) + DAY);
const closed = () => cycles().filter(c => now() >= Date.parse(c.started_at) + DAY);
const between = (a, b) => cycles().filter(c => { const age = now() - Date.parse(c.started_at); return age >= a * DAY && age < b * DAY }).reduce((n, c) => n + c.count, 0);
const date = t => new Date(t).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' });
const time = t => new Date(t).toLocaleTimeString('ar-SA-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
const dur = s => `${Math.floor(s / 3600)}س ${Math.floor(s % 3600 / 60)}د`;
const FLOOR = 8; // لا نتحدى أحدًا أن ينزل عن هذا الحد
const goalOf = prev => Math.max(FLOOR, Math.round(prev * .75));
const dare = '<span class="dare">قد التحدي؟</span>';
function challenge() {
  const [last, before] = closed(), n = current()?.count || 0;
  const head = `<h2>تحدي اليوم ${dare}</h2>`;
  const reward = '<p>المكافأة: <b>تعالي انستا</b></p>';
  if (!last) return head + '<p>أول يوم خذي راحتك، وبكرة يجيك التحدي.</p>' + reward;
  const goal = window.MYGOAL || goalOf(last.count), left = goal - n;
  const won = before && last.count <= goalOf(before.count);
  return head + `<p>خليها ${goal} غسلة أو أقل (آخر يوم كان ${last.count})</p>
    <div class="bar"><i style="width:${Math.min(100, n / goal * 100)}%"></i></div>
    <p class="left">${left > 0 ? `باقي لك ${left} على حد التحدي` : left === 0 ? 'وصلت الحد، شدي حيلك' : 'عديت الحد، عادي، بكرة نعوضها'}</p>${reward}
    ${won ? '<p class="left">كفو عليك! جبتي تحدي آخر يوم: تعالي انستا</p>' : ''}`;
}
function table() {
  const l = closed();
  if (!l.length) return '<div class="card">الجدول يطلع لك بعد أول يوم كامل.</div>';
  let wins = 0, tries = 0;
  const rows = l.slice(0, 14).map((c, i) => {
    const p = l[i + 1];
    const d = p ? Math.round((c.count - p.count) / p.count * 100) : null;
    const goal = p ? goalOf(p.count) : null;
    if (p) { tries++; if (c.count <= goal) wins++ }
    return `<tr><td>${new Date(c.started_at).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'numeric' })}</td><td class="k">${c.count}</td>
      <td>${d === null ? '—' : d === 0 ? 'نفسه' : `${d > 0 ? 'زاد' : 'نقص'} ${Math.abs(d)}%`}</td><td>${goal ?? '—'}</td><td>${goal === null ? '—' : c.count <= goal ? 'كفو' : 'المرة الجاية'}</td></tr>`;
  }).join('');
  return `<div class="card tbl"><h2>جدول أيامك ${dare}</h2><table><tr><th>اليوم</th><th>الغسلات</th><th>التغيّر</th><th>التحدي</th><th>النتيجة</th></tr>${rows}</table>
    ${tries ? `<p class="left">نسبة فوزك بالتحديات ${Math.round(wins / tries * 100)}%</p>` : ''}</div>`;
}
const big = n => `<span class="num" id="num"><span class="side" aria-hidden="true">${n}</span><span class="face">${n}</span></span>`;
function setNum(n, animate) {
  const el = $('#num'); if (!el) return;
  el.querySelectorAll('span').forEach(x => x.textContent = n);
  if (!animate) return;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  for (let i = 0; i < 14; i++) {
    const p = document.createElement('i'), a = i / 14 * Math.PI * 2;
    p.className = 'spark'; p.style.setProperty('--x', Math.cos(a) * 140 + 'px'); p.style.setProperty('--y', Math.sin(a) * 120 + 'px');
    el.parentNode.append(p); setTimeout(() => p.remove(), 850);
  }
}

/* ---------- الشاشات ---------- */
const views = {
  home() {
    const c = current(), n = c?.count || 0;
    return `<div class="stage">${big(n)}<div class="floor"></div>
      <p class="muted">${c ? `يبدأ عدّ جديد ${date(Date.parse(c.started_at) + DAY)} الساعة ${time(Date.parse(c.started_at) + DAY)}` : 'العدّ يبدأ من أول ضغطة ولمدة 24 ساعة'}</p></div>
      <button class="main" id="press">توّي غسلت يدي</button>
      <div class="card" style="margin-top:22px">${challenge()}
      <p class="muted">الغسل بعد الحمّام وقبل الأكل وعند اتساخ اليدين ضروري، لا تتركينه عشان التحدي.</p></div>`;
  },
  history() {
    const l = closed();
    return `<h1>السجل</h1><div class="card">${l.length ? l.map(c => `<div class="row"><div>${date(c.started_at)}<div class="muted">من ${time(c.started_at)}</div></div><b>${c.count}</b>
      <button data-del="${c.id}" aria-label="حذف">حذف</button></div>`).join('') : '<p>ما فيه شي للحين. أول يوم يطلع هنا بعد 24 ساعة من أول ضغطة.</p>'}</div>`;
  },
  dash() {
    const week = between(0, 7), prev = between(7, 14), l = closed().slice(0, 7);
    const diff = prev ? Math.round((week - prev) / prev * 100) : null;
    const avg = l.length ? Math.round(l.reduce((a, c) => a + c.count, 0) / l.length) : null;
    const max = Math.max(1, ...l.map(c => c.count));
    const box = (v, t) => `<div class="card"><b>${v}</b><span class="muted">${t}</span></div>`;
    return `<h1>إحصائياتك</h1><div class="grid">
      ${box(week, 'آخر 7 أيام')}${box(diff === null ? '—' : `${Math.abs(diff)}%`, diff === null ? 'المقارنة بعد أسبوع' : diff > 0 ? 'زيادة عن الأسبوع الماضي' : diff < 0 ? 'نقص عن الأسبوع الماضي' : 'مثل الأسبوع الماضي')}
      ${box(avg ?? '—', 'توقّع اليوم القادم')}${box(Math.floor((now() - Date.parse(S.created_at)) / DAY) + 1, 'أيامك معنا')}
      ${box(dur(S.seconds), 'وقتك في الموقع')}${box(cycles().reduce((a, c) => a + c.count, 0), 'مجموع الغسلات')}</div>
      <p class="muted" style="margin:14px 0">بديتي معنا يوم ${date(S.created_at)}</p>${table()}
      ${l.length ? `<div class="card"><h2>آخر الأيام</h2><div class="bars">${l.slice().reverse().map(c => `<div>${c.count}<i style="height:${c.count / max * 90}px"></i>${new Date(c.started_at).getDate()}</div>`).join('')}</div></div>` : ''}`;
  },
  more() {
    return `<h1>المزيد</h1>
      <div class="card"><h2>رمز الاسترجاع</h2><p class="muted">احفظيه. تحتاجينه لو غيّرتي جوالك أو أضفتي الموقع للشاشة الرئيسية.</p><input readonly value="${esc(token)}" dir="ltr"><button id="copy">انسخي الرمز</button></div>
      <div class="card"><h2>نسخة احتياطية</h2><button id="export">نزّلي سجلي</button></div>
      <div class="card"><h2>الحساب</h2><button id="logout">تسجيل خروج</button> <button id="wipe">حذف كل بياناتي</button></div>
      <div class="card"><button id="admin">دخول الأدمن</button></div>`;
  }
};
function render(anim) {
  $('#nav').hidden = !token;
  if (!token) return login();
  if (!S) { app.innerHTML = '<p>لحظة بس…</p>'; return }
  app.innerHTML = `<section class="${anim ? 'view' : ''}">${views[tab]()}</section>`;
  dispatchEvent(new CustomEvent('rendered', { detail: tab }));
  document.querySelectorAll('#nav button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
}
function login() {
  app.innerHTML = `<section class="view card"><h1>يا هلا والله</h1><form id="reg"><input id="name" placeholder="ارحبي يالدنيا" aria-label="اسمك" maxlength="40" required autocomplete="given-name"><button class="main">يلا نبدأ</button></form>
    <p class="muted" style="margin:14px 0">${LIVE ? 'للعلم: صاحب الموقع يقدر يشوف اسمك وعدد غسلاتك ووقت دخولك وتفاعلاتك.' : 'وضع تجريبي: البيانات محفوظة على هذا الجهاز فقط.'}</p>
    <form id="back"><input id="code" placeholder="عندك رمز استرجاع؟" aria-label="رمز الاسترجاع" dir="auto" required><button>رجّعي حسابي</button></form>
    <p style="margin-top:14px"><button id="admin">دخول الأدمن</button></p></section>`;
}

/* ---------- المزامنة ---------- */
let busy = false;
async function sync() {
  if (!token || busy) return; busy = true;
  try {
    let q;
    while ((q = queue()).length && !(q[0].hold > Date.now())) { save(await rpc('press', { p_token: token, p_id: q[0].id, p_at: q[0].at })); store.set('queue', queue().slice(1)) }
    save(await rpc('state', { p_token: token }));
    for (const m of S.messages || []) { alert('رسالة لك: ' + m.body); await rpc('read_message', { p_token: token, p_msg: m.id }).catch(() => {}) }
    S.messages = [];
  } catch (e) { if (e.message === 'bad_token') signOut() }
  finally { busy = false; dispatchEvent(new Event('synced')) }
}
const refresh = () => sync().then(() => { if ($('#leave')) return; const a = document.activeElement; if (!a || a.tagName !== 'INPUT') render() });
async function enter(t) {
  const s = await rpc('state', { p_token: t });
  token = t; visit = uuid(); store.set('token', t); store.set('queue', []); save(s); tab = 'home'; render(); ping(); log('open'); refresh();
}
function signOut() { token = S = null; ['token', 'state', 'queue'].forEach(k => { try { localStorage.removeItem(k) } catch {} }); render() }

/* ---------- الأدمن ---------- */
let pass = '';
async function admin() {
  pass = pass || prompt('كلمة سر الأدمن') || ''; if (!pass) return;
  let list;
  try { list = await rpc('admin_overview', { p_pass: pass }) } catch (e) { pass = ''; return toast(e.message === 'bad_admin' ? 'كلمة السر غلط، جرّب مرة ثانية' : e.message) }
  $('#nav').hidden = true;
  const msgs = ['كفوو، حي عينك! قلّلت غسل يدينك', 'اشتقت لك، طمّني عليك', 'لك مكافأة على التزامك'];
  app.innerHTML = `<section class="view"><h1>الزوّار (${list.length})</h1><button id="leave">رجوع</button><br><br>${list.map(u => `<details class="card"><summary><b>${esc(u.name)}</b> — ${dur(u.seconds)}</summary>
    <p class="muted">أول دخول: ${date(u.created_at)} ${time(u.created_at)}</p>
    <h2>الغسلات</h2>${u.cycles.map(c => `<div class="row">${date(c.started_at)}<b>${c.count}</b></div>`).join('') || 'لا يوجد'}
    <h2>آخر الزيارات</h2>${u.visits.map(v => `<div class="row muted">دخول ${date(v.login_at)} ${time(v.login_at)}<br>${v.logout_at ? 'خروج' : 'آخر ظهور'} ${time(v.logout_at || v.last_seen)}</div>`).join('')}
    <h2>آخر التفاعلات</h2>${u.events.map(e => `<div class="muted">${esc(e.type)} · ${date(e.at)} ${time(e.at)}</div>`).join('')}
    <form class="send" data-id="${u.id}"><input list="presets" placeholder="رسالتك" aria-label="رسالتك" required maxlength="300"><button>أرسل</button></form></details>`).join('')}
    <datalist id="presets">${msgs.map(m => `<option value="${m}">`).join('')}</datalist></section>`;
}

/* ---------- الأحداث ---------- */
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  try {
    if (f.id === 'reg') { const n = $('#name').value.trim(); if (n) await enter((await rpc('register', { p_name: n })).token) }
    else if (f.id === 'back') await enter($('#code').value.trim());
    else if (f.classList.contains('send')) { await rpc('admin_send', { p_pass: pass, p_user: f.dataset.id, p_body: f.querySelector('input').value }); f.reset(); toast('انرسلت') }
  } catch (err) { toast(err.message === 'bad_token' ? 'الرمز غير صحيح' : 'ما تم، تأكدي من الاتصال') }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'theme') return theme(b);
  if (b.dataset.tab) { tab = b.dataset.tab; render(true); log('tab_' + tab); scrollTo(0, 0) }
  else if (b.id === 'press') {
    store.set('queue', [...queue(), { id: uuid(), at: new Date(now()).toISOString(), hold: Date.now() + 5200 }]);
    render(); setNum(current()?.count || 0, true); setTimeout(sync, 5400); navigator.vibrate?.(30);
    sync().then(() => setNum(current()?.count || 0));
  }
  else if (b.dataset.del && confirm('متأكدة تبين تحذفين هاليوم؟ ما يرجع')) { try { save(await rpc('delete_cycle', { p_token: token, p_cycle: b.dataset.del })); render() } catch { toast('يحتاج اتصال') } }
  else if (b.id === 'copy') navigator.clipboard?.writeText(token).then(() => toast('نسخنا الرمز'));
  else if (b.id === 'export') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeffالتاريخ,العدد\n' + cycles().map(c => `${c.started_at},${c.count}`).join('\n')], { type: 'text/csv' })); a.download = 'ghaseel.csv'; a.click() }
  else if (b.id === 'logout') { if (queue().length) return toast('فيه ضغطات ما انرسلت، اتصلي بالنت أول'); if (confirm('تأكدي إنك حافظة رمز الاسترجاع. تطلعين؟')) { log('logout'); ping(true); signOut() } }
  else if (b.id === 'wipe' && confirm('حذف نهائي لا رجعة فيه. متأكدة؟')) { try { await rpc('delete_me', { p_token: token }); signOut() } catch { toast('يحتاج اتصال') } }
  else if (b.id === 'admin') (window.APP.admin || admin)();
  else if (b.id === 'leave') { pass = ''; tab = 'home'; render() }
});

/* ---------- الوضع الليلي: دائرة تنتشر من الزر ---------- */
function apply(t) { document.documentElement.dataset.theme = t; $('meta[name=theme-color]').content = t === 'dark' ? '#1B251F' : '#D6E2CF' }
function theme(b) {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  store.set('theme', t); log('theme_' + t);
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion:reduce)').matches) return apply(t);
  const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  document.startViewTransition(() => apply(t)).ready.then(() => document.documentElement.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(150vmax at ${x}px ${y}px)`] },
    { duration: 650, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' }));
}
apply(store.get('theme') || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'));

document.addEventListener('visibilitychange', () => { if (document.hidden) { store.set('queue', queue().map(q => ({ ...q, hold: 0 }))); sync(); ping(true) } else { visit = uuid(); store.set('lastPing', Date.now()); ping(); refresh() } });
addEventListener('online', refresh);
setInterval(() => { if (!document.hidden && token) { ping(); if (tab === 'home' && !$('.send') && !$('#leave')) refresh() } }, 30000);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
window.APP = { rpc, store, toast, esc, render, cycles, current, closed, date, time, sync, enter, save, queue, setNum, goalOf, uuid, LIVE,
  get token() { return token }, get S() { return S }, get busy() { return busy }, now };
store.set('lastPing', Date.now()); render(); if (token) { ping(); log('open'); refresh() }
})();
