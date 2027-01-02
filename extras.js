(() => {
const A = window.APP, { store, esc, toast } = A, $ = s => document.querySelector(s), DAY = 864e5;
const call = (fn, args) => A.rpc(fn, { p_token: A.token, ...args });
const REASONS = ['قبل الأكل', 'بعد الحمّام', 'وسّخت يدي', 'أحس إنها مو نظيفة'];
const owner = () => 'x_' + A.token;
let X = (A.token && store.get(owner())) || { goal: null, notes: {}, presses: [] };
window.MYGOAL = X.goal;
const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild };
const view = () => $('#app .view, #app section');
const add = (html, where = 'beforeend') => view()?.insertAdjacentHTML(where, html);
const card = (title, body) => `<div class="card xt"><h2>${title}</h2>${body}</div>`;
const idle = async () => { while (A.busy) await new Promise(r => setTimeout(r, 150)) };

async function load() {
  if (!A.token) return;
  try {
    const x = await call('extras');
    if (x) { X = { ...x, goal: x.goal ?? X.goal, notes: { ...X.notes, ...x.notes } }; window.MYGOAL = X.goal; store.set(owner(), X); redraw() }
  } catch {} // بدون التحديث تبقى الإضافات محفوظة على الجهاز
}
function redraw() { const a = document.activeElement; if (!$('#leave') && a?.tagName !== 'INPUT') A.render() }

/* ---------- الحسابات ---------- */
const closedAsc = () => A.closed().slice().reverse();
const within = (c, i, l) => i > 0 && c.count <= A.goalOf(l[i - 1].count);
function badges() {
  const l = closedAsc(); let run = 0, best = 0;
  l.forEach((c, i) => { run = within(c, i, l) ? run + 1 : 0; best = Math.max(best, run) });
  const b = [['أول يوم كامل', l.length >= 1], ['أول تحدي', best >= 1], ['3 أيام ورا بعض', best >= 3], ['أسبوع كامل معنا', l.length >= 7], ['7 تحديات ورا بعض', best >= 7]];
  return b.map(([n, on]) => `<span class="badge ${on ? 'on' : ''}">${n}</span>`).join('');
}
function weekly() {
  const l = A.closed(), pick = (a, b) => l.filter(c => { const age = A.now() - Date.parse(c.started_at); return age >= a * DAY && age < b * DAY });
  const w = pick(0, 8), p = pick(8, 15);
  if (!w.length) return 'الملخص يطلع بعد أول يوم كامل.';
  const avg = x => x.reduce((n, c) => n + c.count, 0) / x.length;
  const best = w.reduce((a, c) => c.count < a.count ? c : a);
  const d = p.length ? Math.round((avg(w) - avg(p)) / avg(p) * 100) : null;
  return `أحسن يوم: ${A.date(best.started_at)} بعدد ${best.count}.<br>${d === null ? 'المقارنة تطلع الأسبوع الجاي.' : d === 0 ? 'معدلك نفس الأسبوع اللي قبله.' : `معدلك ${d < 0 ? 'نقص' : 'زاد'} ${Math.abs(d)}% عن الأسبوع اللي قبله.`}`;
}
function hours() {
  const h = Array(24).fill(0); X.presses.forEach(p => h[new Date(p.at).getHours()]++);
  const max = Math.max(1, ...h);
  const why = REASONS.map(r => [r, X.presses.filter(p => p.reason === r).length]).filter(r => r[1]);
  return card('متى يكثر غسلك', `<div class="hours">${h.map((n, i) => `<i title="${i}:00 = ${n}" style="height:${n / max * 100}%"></i>`).join('')}</div>
    <div class="scale"><span>0</span><span>6</span><span>12</span><span>18</span><span>23</span></div>
    ${why.map(([r, n]) => `<div class="row">${r}<b>${n}</b></div>`).join('')}`);
}
let month = 0;
function calendar() {
  const now = new Date(A.now()), first = new Date(now.getFullYear(), now.getMonth() + month, 1);
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const l = closedAsc(), map = {};
  l.forEach((c, i) => map[new Date(c.started_at).toDateString()] = { c, cls: !i || within(c, i, l) ? 'ok' : 'over' });
  let cells = ['أحد', 'اثنين', 'ثلاثا', 'ربوع', 'خميس', 'جمعة', 'سبت'].map(d => `<span>${d}</span>`).join('') + '<span></span>'.repeat(first.getDay());
  for (let d = 1; d <= days; d++) {
    const m = map[new Date(first.getFullYear(), first.getMonth(), d).toDateString()];
    cells += `<button class="${m?.cls || ''}" ${m ? `data-day="${m.c.id}"` : 'disabled'}>${d}</button>`;
  }
  return card(`تقويم ${first.getMonth() + 1}/${first.getFullYear()}`, `<div class="cal">${cells}</div>
    <div class="chips"><button data-month="-1">الشهر اللي قبله</button>${month ? '<button data-month="1">اللي بعده</button>' : ''}</div><p id="dayinfo"></p>`);
}
const goalNow = () => { const l = A.closed()[0]; return X.goal || (l ? A.goalOf(l.count) : null) };
let react = null;
function feeling() {
  if (react && Date.now() < react.until) return react;
  const n = A.current()?.count || 0, g = goalNow();
  if (g && n > g * 1.4) return { m: 'cry', say: 'يا روحي أنتي، عادي. تعالي نرتاح شوي' };
  if (g && n > g) return { m: 'sad', say: 'عدينا الحد، ما عليه يا قلبي، بكرة نعوضها' };
  return { m: 'happy', say: 'اضغطي علي يا حلوة' };
}
function cat() {
  const f = feeling();
  return `<div class="pet xt"><button type="button" class="cat" data-x="pet" data-m="${f.m}" aria-label="القطة">
  <svg viewBox="0 0 200 180" aria-hidden="true">
    <g class="ear l"><path d="M38 78 34 14 90 46Z" class="fur"/><path d="M46 62 44 29 74 47Z" class="pink"/></g>
    <g class="ear r"><path d="M162 78 166 14 110 46Z" class="fur"/><path d="M154 62 156 29 126 47Z" class="pink"/></g>
    <ellipse cx="100" cy="106" rx="76" ry="66" class="fur"/>
    <ellipse cx="54" cy="122" rx="13" ry="8" class="blush"/><ellipse cx="146" cy="122" rx="13" ry="8" class="blush"/>
    <g class="e open"><ellipse cx="70" cy="100" rx="10" ry="13"/><ellipse cx="130" cy="100" rx="10" ry="13"/><circle cx="74" cy="95" r="4" class="dot"/><circle cx="134" cy="95" r="4" class="dot"/></g>
    <g class="e shut line"><path d="M57 103q13-14 26 0M117 103q13-14 26 0"/></g>
    <g class="brow line"><path d="M54 77l30 11M146 77l-30 11"/></g>
    <g class="sadbrow line"><path d="M56 85q12-2 26-10M144 85q-12-2-26-10"/></g>
    <g class="tears"><path d="M68 116q-9 14 0 18t0-18ZM132 116q-9 14 0 18t0-18Z"/></g>
    <path d="M93 116h14l-7 8Z" class="pink"/>
    <path class="m smile line" d="M84 128q8 10 16-2q8 12 16 2"/>
    <path class="m big" d="M80 128q20 4 40 0q-4 28-20 28t-20-28Z"/>
    <path class="m frown line" d="M84 142q16-14 32 0"/>
    <path class="line" d="M16 104l34 8M14 126l36-4M184 104l-34 8M186 126l-36-4"/>
  </svg></button><p class="say" aria-live="polite">${f.say}</p></div>`;
}
function setMood(m, say, ms = 3500) {
  react = { m, say, until: Date.now() + ms };
  const c = $('.cat'); if (!c) return;
  c.dataset.m = m; c.classList.remove('jump'); void c.offsetWidth; c.classList.add('jump'); $('.say').textContent = say;
  setTimeout(() => { const f = feeling(), n = $('.cat'); if (n) { n.dataset.m = f.m; $('.say').textContent = f.say } }, ms + 100);
}
/* أصوات القطوة */
function sound(kind) {
  if (store.get('mute')) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume();
    const t0 = audio.currentTime;
    // نغمة: [وقت، تردد] مع فلتر يعطيها صوت "مياو"
    const voice = (start, dur, pitch, mouth, vol, trill) => {
      const t = t0 + start, o = audio.createOscillator(), f = audio.createBiquadFilter(), g = audio.createGain();
      o.type = 'sawtooth'; f.type = 'bandpass'; f.Q.value = 3;
      pitch.forEach(([k, v], i) => o.frequency[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](v, t + k * dur));
      mouth.forEach(([k, v], i) => f.frequency[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](v, t + k * dur));
      g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(vol, t + dur * .2); g.gain.setValueAtTime(vol, t + dur * .65); g.gain.linearRampToValueAtTime(.001, t + dur);
      if (trill) { const l = audio.createOscillator(), d = audio.createGain(); l.frequency.value = trill; d.gain.value = 45; l.connect(d).connect(o.frequency); l.start(t); l.stop(t + dur) }
      o.connect(f).connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
    };
    const lick = start => {
      const len = Math.floor(audio.sampleRate * .11), buf = audio.createBuffer(1, len, audio.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len) ** 2;
      const n = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(); n.buffer = buf; f.type = 'bandpass'; f.Q.value = 2.5; g.gain.value = .5;
      f.frequency.setValueAtTime(900, t0 + start); f.frequency.exponentialRampToValueAtTime(2600, t0 + start + .1); n.connect(f).connect(g).connect(audio.destination); n.start(t0 + start);
    };
    if (kind === 'meow') voice(0, .7, [[0, 520], [.35, 820], [1, 470]], [[0, 900], [.4, 1900], [1, 800]], .35);
    if (kind === 'chirp') voice(0, .35, [[0, 480], [1, 900]], [[0, 900], [1, 1700]], .3, 28);
    if (kind === 'mew') { voice(0, .45, [[0, 900], [1, 520]], [[0, 1800], [1, 900]], .3, 9); voice(.5, .6, [[0, 850], [1, 430]], [[0, 1700], [1, 700]], .25, 9) }
    if (kind === 'lick') [0, .22, .44, .66].forEach(lick);
    if (kind === 'purr') for (let i = 0; i < 40; i++) voice(i * .048, .044, [[0, 95], [1, 85]], [[0, 300], [1, 240]], .5);
  } catch {}
}
const PETS = [['meow', 'laugh', 'مياااو'], ['purr', 'purr', 'خرررر… خرررر'], ['lick', 'purr', 'لحسة لك يا حلوة'], ['chirp', 'laugh', 'مررر مياو']];
let taps = 0, lastTap = 0;
function pet() {
  const now = Date.now(), fast = now - lastTap < 500; lastTap = now;
  if (fast) { sound('mew'); return setMood('cry', 'آآه! شوي شوي علي، كأنك ضربتيني', 4000) }
  const [s, m, say] = PETS[taps++ % PETS.length]; sound(s); setMood(m, say, 2300);
}
const dayTimes = start => {
  const a = Date.parse(start), inDay = t => t >= a && t < a + DAY;
  return [...new Set([...X.presses.map(p => Date.parse(p.at)), ...A.queue().map(q => Date.parse(q.at)), ...store.get('times_' + A.token, [])])].filter(inDay).sort((x, y) => y - x);
};
const chips = start => dayTimes(start).map(t => `<span class="time">${A.time(t)}</span>`).join('');
const ago = () => {
  const times = [...X.presses.map(p => Date.parse(p.at)), ...A.queue().map(q => Date.parse(q.at)), store.get('last_' + A.token, 0)];
  const t = Math.max(0, ...times); if (!t) return '';
  const m = Math.max(0, Math.floor((A.now() - t) / 60000));
  return `آخر غسلة ${m < 1 ? 'قبل شوي' : m < 60 ? `قبل ${m} دقيقة` : m < 1440 ? `قبل ${Math.floor(m / 60)} ساعة و${m % 60} دقيقة` : `يوم ${A.date(t)}`}`;
};
const status = () => A.queue().length ? (navigator.onLine && A.queue().every(q => q.hold > Date.now() - 3000) ? 'جاري الحفظ…' : 'ينتظر الاتصال…') : A.LIVE ? 'محفوظ ✓' : 'محفوظ على جهازك';
const HELLO = ['توّه نوّر التطبيق', 'أحلى من يجي', 'وش ذا النور القوي', 'يا جعلني مويه', 'ارحبي يالدنيا', 'يا هلا باللي نوّرت', 'اشتقنا لك يا قمر', 'أنتي أبوي أنتي'];
const greet = () => HELLO[Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 108e5) % HELLO.length];
let draft = null;

/* ---------- الإضافة على الشاشات ---------- */
addEventListener('rendered', e => {
  document.body.classList.toggle('big', !!store.get('big'));
  const tab = e.detail;
  if (tab !== 'home') { $('#after')?.remove(); after = null } else if (after) setTimeout(() => after && $('#press')?.after(after));
  if (tab === 'home') {
    const c = A.current(), last = store.get('backup', 0);
    add(`${cat()}<h2 class="xt" style="text-align:center">${greet()} يا ${esc(A.S.name)}</h2>`, 'afterbegin');
    $('#press').insertAdjacentHTML('afterend', `<p class="status xt"><span id="ago">${ago()}</span> · <span id="sync">${status()}</span></p>
      <div class="chips xt" style="justify-content:center"><button data-x="breath">خذي نفس</button></div>`);
    if (c) add(card('أوقات غسلاتك اليوم', `<div id="times">${chips(c.started_at)}</div>`));
    if (c?.id) add(card('ملاحظة اليوم', `<form class="note" data-id="${c.id}"><input name="v" maxlength="200" placeholder="مثلًا: كان عندي طبخ" value="${esc(draft ?? X.notes[c.id] ?? '')}"><button>احفظي</button></form>`));
    if (A.closed().length && A.now() - last > 7 * DAY) add(card('نسخة احتياطية', '<p>صار لك أسبوع أو أكثر، نزّلي سجلك.</p><button data-x="backup">نزّليه الحين</button>'));
    celebrate();
  } else if (tab === 'dash') {
    add(card('ملخص الأسبوع', `<p>${weekly()}</p>`) + card('أوسمتك', badges()) + hours() + calendar()
      + card('هدفك', `<form class="goal"><input name="v" type="number" min="8" max="200" inputmode="numeric" placeholder="فاضي = تلقائي" value="${X.goal || ''}"><button>احفظي الهدف</button></form><p class="muted">أقل هدف 8، وهو لتحدي اليوم.</p>`)
      + card('بطاقة إنجاز', '<p>بدون اسمك ولا تفاصيلك.</p><button data-x="share">سوي البطاقة</button>'));
  } else if (tab === 'history') {
    for (const b of document.querySelectorAll('[data-del]')) {
      const n = X.notes[b.dataset.del];
      if (n) b.parentNode.firstElementChild.insertAdjacentHTML('beforeend', `<div class="muted">ملاحظة: ${esc(n)}</div>`);
      const c = A.closed().find(c => c.id === b.dataset.del), t = c && chips(c.started_at);
      if (t) b.parentNode.firstElementChild.insertAdjacentHTML('beforeend', `<details><summary class="muted">أوقات الغسلات</summary>${t}</details>`);
    }
  } else if (tab === 'more') {
    add(card('الراحة', `<div class="chips"><button data-x="mute">${store.get('mute') ? 'شغّلي الصوت' : 'اكتمي الصوت'}</button><button data-x="big">${store.get('big') ? 'خط عادي' : 'كبّري الخط'}</button></div>`)
      + card('استرجاع بالباركود', '<p class="muted">الباركود مثل كلمة السر، لا تصورينه لأحد.</p><button data-x="qr">ورّيني الباركود</button><div id="qrbox"></div>'));
  }
});

/* ---------- بعد الضغطة: صوت وتراجع وسبب ---------- */
let audio;
function bubble() {
  if (store.get('mute')) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(900, t + .12);
    g.gain.setValueAtTime(.15, t); g.gain.exponentialRampToValueAtTime(.001, t + .16);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .17);
  } catch {}
}
let hide, hideUndo, lastId, after;
document.addEventListener('click', e => {
  if (!e.target.closest('#press')) return;
  const q = A.queue(), p = q[q.length - 1]; if (!p) return;
  const prev = store.get('last_' + A.token, 0), at = Date.parse(p.at);
  lastId = p.id; store.set('last_' + A.token, at); bubble();
  store.set('times_' + A.token, [...store.get('times_' + A.token, []), at].slice(-2000));
  const n = A.current()?.count || 0, g = goalNow(), pick = l => l[n % l.length];
  if (prev && at - prev < 120000) { setMood('cry', 'بسم الله عليك يا قلبي، توّك غاسلة', 5000); sound('mew') }
  else if (g && n > g) setMood(n > g * 1.4 ? 'cry' : 'sad', 'ما عليه يا قلبي، أنا معك. خذي نفس', 5000);
  else setMood('laugh', pick(['مين حبيبتي اللي غسلت يدها؟', 'كفو عليك حبيبتي', 'أنتي ابوووي أنتي', 'يا كل الدنيا أنتي']), 5000);
  $('#after')?.remove(); clearTimeout(hide); clearTimeout(hideUndo);
  after = (el(`<div id="after" class="card"><button data-x="undo">تراجع</button> <span>ليش غسلتي؟ (اختياري)</span><div class="chips">${REASONS.map(r => `<button data-reason="${r}">${r}</button>`).join('')}</div></div>`)); $('#press').after(after);
  hideUndo = setTimeout(() => after?.querySelector('[data-x=undo]')?.remove(), 5000);
  hide = setTimeout(() => { after?.remove(); after = null }, 9000);
});
async function sendReasons() {
  if (!A.token) return;
  const unsent = new Set(A.queue().map(q => q.id));
  for (const r of store.get('reasons', [])) {
    if (r.token !== A.token || unsent.has(r.id)) continue;
    try { await call('set_reason', { p_press: r.id, p_reason: r.reason }); store.set('reasons', store.get('reasons', []).filter(x => x.id !== r.id)) } catch { return }
  }
}
async function undo(id) {
  await idle();
  const gone = A.queue().find(q => q.id === id);
  if (gone) store.set('times_' + A.token, store.get('times_' + A.token, []).filter(t => t !== Date.parse(gone.at)));
  store.set('reasons', store.get('reasons', []).filter(x => x.id !== id));
  if (A.queue().some(q => q.id === id)) store.set('queue', A.queue().filter(q => q.id !== id));
  else { try { const s = await call('undo_press', { p_id: id }); if (s) A.save(s) } catch { return toast('ما قدرت أتراجع، تأكدي من النت') } }
  store.set('last_' + A.token, 0); await load(); react = null; A.render(); setMood('laugh', 'رجعناها، ولا يهمك');
}
let loading;
addEventListener('synced', () => {
  const s = $('#sync'); if (s) s.textContent = status();
  clearTimeout(loading); loading = setTimeout(() => sendReasons().then(load), 600);
});
let seen = '';
addEventListener('synced', () => { seen = A.token });
setInterval(() => {
  const a = $('#ago'); if (a) a.textContent = ago();
  const s = $('#sync'); if (s) s.textContent = status();
  if (A.token && A.token !== seen) { seen = A.token; X = store.get(owner()) || { goal: null, notes: {}, presses: [] }; window.MYGOAL = X.goal; draft = null; load() }
}, 1000);

/* ---------- احتفال ---------- */
function celebrate() {
  const l = closedAsc(), i = l.length - 1, c = l[i];
  if (!c || !within(c, i, l) || store.get('party') === c.id || A.now() - Date.parse(c.started_at) > 2 * DAY) return;
  store.set('party', c.id);
  overlay(`<h1>كفو والله!</h1><p>شطوووره! خلصتي يومك وأنتي داخل التحدي (${c.count}).</p><button class="main" data-x="close">يسلمو</button>`);
  for (let k = 0; k < 24; k++) {
    const p = el('<i class="spark" style="position:fixed;z-index:30;background:#D9DEE7"></i>');
    p.style.setProperty('--x', Math.cos(k / 24 * 6.28) * 180 + 'px'); p.style.setProperty('--y', Math.sin(k / 24 * 6.28) * 260 + 'px');
    document.body.append(p); setTimeout(() => p.remove(), 900);
  }
}
let timer;
const close = () => { clearTimeout(timer); $('.over-screen')?.remove() };
const overlay = html => { close(); document.body.append(el(`<div class="over-screen"><div class="card">${html}</div></div>`)) };

function share() {
  const l = closedAsc(), wins = l.filter(within).length, c = document.createElement('canvas'); c.width = c.height = 1080;
  const g = c.getContext('2d'); g.direction = 'rtl'; g.textAlign = 'center';
  g.fillStyle = '#D6E2CF'; g.fillRect(0, 0, 1080, 1080); g.fillStyle = '#5C1423'; g.fillRect(90, 90, 900, 900);
  const text = (t, y, size, color) => { g.fillStyle = color; g.font = `${size}px NUM, TH, sans-serif`; g.fillText(t, 540, y) };
  text('توّي غسلت', 240, 70, '#FAEBAE'); text(String(wins), 620, 320, '#FAEBAE'); text('تحديات جبتها', 760, 70, '#FAEBAE'); text('قد التحدي؟', 900, 56, '#FAEBAE');
  c.toBlob(async b => {
    const f = new File([b], 'ghaseel.png', { type: 'image/png' });
    overlay(`<img alt="بطاقة إنجاز" style="width:100%;border-radius:12px" src="${c.toDataURL()}"><div class="chips" style="justify-content:center"><button data-x="send">شاركيها</button><button data-x="close">سكّري</button></div>`);
    $('[data-x=send]').onclick = () => {
      if (navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f] }).catch(() => {});
      const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
    };
  });
}
function backup() {
  const q = v => `"${String(v ?? '').replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`;
  const rows = A.cycles().map(c => [c.started_at, c.count, X.notes[c.id]].map(q).join(','));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeffالتاريخ,العدد,الملاحظة\n' + rows.join('\n')], { type: 'text/csv' })); a.download = 'ghaseel.csv'; a.click();
  store.set('backup', A.now());
}

/* ---------- الأحداث ---------- */
document.addEventListener('input', e => { if (e.target.closest('form.note')) draft = e.target.value; if (e.target.id === 'search') document.querySelectorAll('.person').forEach(p => p.hidden = !p.dataset.name.includes(e.target.value.trim())) });
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (b.id === 'export') store.set('backup', A.now());
  if (b.id === 'leave') pass = '';
  if (d.reason) { store.set('reasons', [...store.get('reasons', []), { token: A.token, id: lastId, reason: d.reason }]); $('#after')?.remove(); after = null; toast('سجلنا السبب'); sendReasons().then(load) }
  if (d.msg) b.closest('details').querySelector('input').value = d.msg;
  if (d.x === 'reload') admin();
  if (d.month) { month += +d.month; A.render() }
  if (d.day) { const c = A.closed().find(c => c.id === d.day); $('#dayinfo').textContent = `${A.date(c.started_at)}: ${c.count} غسلة${X.notes[c.id] ? ' · ' + X.notes[c.id] : ''}` }
  switch (d.x) {
    case 'pet': pet(); break;
    case 'undo': $('#after')?.remove(); after = null; undo(lastId); break;
    case 'breath': overlay('<h1>تعالي انستا بسرعه!</h1><div class="breath"></div><p>وقبلها خذي نفس معي: شهيق وهي تكبر، وزفير وهي تصغر.</p><button data-x="close">جاية</button>'); timer = setTimeout(() => overlay('<h2>شطوووره!</h2><p>كفو عليك، أعطيتي نفسك دقيقة كاملة.</p><button data-x="close">رجوع</button>'), 60000); break;
    case 'close': close(); break;
    case 'backup': backup(); A.render(); break;
    case 'mute': store.set('mute', !store.get('mute')); A.render(); break;
    case 'big': store.set('big', !store.get('big')); A.render(); break;
    case 'share': share(); break;
    case 'qr': { const q = qrcode(0, 'M'); q.addData(location.origin + location.pathname + '#r=' + A.token); q.make(); $('#qrbox').innerHTML = `<div class="qr">${q.createSvgTag({ scalable: true })}</div><p class="muted">صوريه بكاميرا الجوال الثاني.</p>`; break }
  }
});
document.addEventListener('submit', async e => {
  const f = e.target;
  try {
    if (f.classList.contains('note')) { await call('set_note', { p_cycle: f.dataset.id, p_note: f.v.value.trim() }).catch(() => {}); X.notes[f.dataset.id] = f.v.value.trim(); draft = null; store.set(owner(), X); toast('انحفظت يا شطورة'); setMood('laugh', 'شطوووره!') }
    else if (f.classList.contains('goal')) { const g = f.v.value ? Math.max(8, Math.min(200, Math.round(+f.v.value))) : null; await call('set_goal', { p_goal: g }).catch(() => {}); X.goal = window.MYGOAL = g; store.set(owner(), X); f.v.value = g || ''; toast('انحفظ الهدف') }
    else if (f.id === 'alogin') { pass = f.v.value; close(); await admin() }
    else if (f.classList.contains('send2')) { const m = { p_pass: pass, p_user: f.dataset.id, p_body: f.v.value }; const r = await A.rpc('admin_call', m).catch(async () => { await A.rpc('admin_send', m); return {} }); if (r?.error) throw 0; f.reset(); toast('انرسلت') }
  } catch { toast('ما انحفظ، تأكدي من النت') }
});

/* ---------- الأدمن ---------- */
let pass = '';
async function admin() {
  if (!pass) return overlay('<h2>دخول الأدمن</h2><form id="alogin"><input name="v" type="password" placeholder="كلمة السر" aria-label="كلمة السر" required autocomplete="current-password"><button>دخول</button></form><button data-x="close">إلغاء</button>');
  let r;
  try { r = await A.rpc('admin_call', { p_pass: pass }) }
  catch { try { r = { users: await A.rpc('admin_overview', { p_pass: pass }) } } catch (e) { pass = ''; return toast(e.message === 'bad_admin' ? 'كلمة السر غلط' : 'ما قدرت أدخل، تأكد من النت') } }
  if (r.error) { pass = ''; return toast(r.error === 'locked' ? 'محاولات كثيرة، جرّب بعد ربع ساعة' : 'كلمة السر غلط') }
  const msgs = ['كفوو، حي عينك! قلّلتي غسل يدينك', 'اشتقت لك، طمنيني عليك', 'لك مكافأة على التزامك'];
  const when = t => `${A.date(t)}، ${A.time(t)}`;
  const names = { register: 'سجّلت لأول مرة', press: 'غسلة', undo: 'تراجعت', open: 'فتحت التطبيق', logout: 'سجّلت خروج', tab_home: 'العدّاد', tab_history: 'السجل', tab_dash: 'الإحصائيات', tab_more: 'المزيد', theme_dark: 'الوضع الليلي', theme_light: 'الوضع النهاري' };
  const info = u => {
    const c = u.cycles.find(c => A.now() < Date.parse(c.started_at) + DAY);
    let skip = 0, last = null;
    for (const v of u.events) { if (v.type === 'undo') skip++; else if (v.type === 'press') { if (skip) skip--; else { last = v.at; break } } }
    const sum = (a, b) => u.cycles.filter(c => { const g = A.now() - Date.parse(c.started_at); return g >= a * DAY && g < b * DAY }).reduce((n, c) => n + c.count, 0), p = sum(7, 14);
    const seen = u.visits[0] ? Date.parse(u.visits[0].logout_at || u.visits[0].last_seen) : 0;
    return { today: c?.count || 0, last, seen, diff: p ? Math.round((sum(0, 7) - p) / p * 100) : null };
  };
  const list = r.users.map(u => ({ ...u, ...info(u) })).sort((a, b) => b.seen - a.seen);
  const box = (v, t) => `<div class="card"><b>${v}</b><span class="muted">${t}</span></div>`;
  $('#nav').hidden = true; $('#after')?.remove();
  $('#app').innerHTML = `<section class="view"><button id="leave">رجوع</button> <button data-x="reload">تحديث</button>
    <h1>لوحة المتابعة</h1>
    <div class="grid">${box(list.length, 'المسجلات')}${box(list.filter(u => A.now() - u.seen < DAY).length, 'دخلوا خلال 24 ساعة')}${box(list.reduce((n, u) => n + u.today, 0), 'غسلات اليوم')}${box(list.filter(u => u.diff < 0).length, 'قلّلوا هالأسبوع')}</div>
    <input id="search" placeholder="ابحث بالاسم" aria-label="ابحث بالاسم">
    ${list.map(u => `<div class="card person" data-name="${esc(u.name)}">
      <div class="row"><div><h2>${esc(u.name)}</h2><div class="muted">${u.seen ? 'آخر ظهور ' + when(u.seen) : 'ما دخلت للحين'}</div></div><b>${u.today}</b></div>
      <div class="muted">آخر غسلة: ${u.last ? when(u.last) : '—'}<br>الأسبوع: ${u.diff === null ? 'ما فيه مقارنة للحين' : u.diff === 0 ? 'نفس اللي قبله' : `${u.diff < 0 ? 'نقص' : 'زاد'} ${Math.abs(u.diff)}%`} · وقتها بالتطبيق ${Math.floor(u.seconds / 60)} دقيقة · من ${A.date(u.created_at)}</div>
      <details><summary>الأيام</summary>${u.cycles.map(c => `<div class="row">${A.date(c.started_at)}<b>${c.count}</b></div>`).join('') || 'ما فيه'}</details>
      <details><summary>الزيارات</summary>${u.visits.map(v => `<div class="row muted"><span>${when(v.login_at)}<br>${v.logout_at ? 'طلعت' : 'آخر ظهور'} ${A.time(v.logout_at || v.last_seen)}</span><span>${Math.round((Date.parse(v.last_seen) - Date.parse(v.login_at)) / 60000)} د</span></div>`).join('')}</details>
      <details><summary>آخر الحركات</summary>${u.events.map(v => `<div class="muted">${esc(names[v.type] || v.type)} · ${when(v.at)}</div>`).join('')}</details>
      <details><summary>أرسل رسالة</summary><div class="chips">${msgs.map(m => `<button type="button" data-msg="${m}">${m}</button>`).join('')}</div>
        <form class="send2" data-id="${u.id}"><input name="v" placeholder="رسالتك" aria-label="رسالتك" required maxlength="300"><button>أرسل</button></form></details>
    </div>`).join('') || '<p>ما فيه أحد للحين.</p>'}</section>`;
}
A.admin = admin;

/* ---------- استرجاع من الباركود ---------- */
const code = location.hash.match(/^#r=([0-9a-f]{16})$/)?.[1];
if (code) {
  history.replaceState(null, '', location.pathname);
  if (code !== A.token) {
    if (A.queue().length) toast('فيه ضغطات ما انرسلت، اتصل بالنت وصوّري الباركود مرة ثانية');
    else if (confirm('تدخلين بالحساب اللي في الباركود؟')) A.enter(code).catch(() => toast('الرمز غير صحيح'));
  }
}
if (A.token) { seen = A.token; A.render(); load() }
})();
