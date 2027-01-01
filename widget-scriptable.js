// ويدجت الآيفون عبر تطبيق Scriptable المجاني
const URL_ = "https://YOUR-PROJECT.supabase.co";
const KEY = "YOUR-ANON-KEY";
const TOKEN = "رمز-الاسترجاع-حقك";

const w = new ListWidget();
w.backgroundColor = Color.dynamic(new Color("#D6E2CF"), new Color("#1B251F"));
const ink = Color.dynamic(new Color("#233027"), new Color("#EEF3E8"));
let n = "—";
try {
  const r = new Request(URL_ + "/rest/v1/rpc/state");
  r.method = "POST";
  r.headers = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" };
  r.body = JSON.stringify({ p_token: TOKEN });
  const s = await r.loadJSON();
  const c = s.cycles.find(c => Date.now() < Date.parse(c.started_at) + 864e5);
  n = String(c ? c.count : 0);
} catch (e) {}
const num = w.addText(n);
num.font = Font.heavyRoundedSystemFont(44);
num.textColor = Color.dynamic(new Color("#5C1423"), new Color("#F8E08C"));
num.centerAlignText();
const t = w.addText("غسلات اليوم");
t.font = Font.mediumRoundedSystemFont(11);
t.textColor = ink;
t.centerAlignText();
w.refreshAfterDate = new Date(Date.now() + 15 * 60000);
Script.setWidget(w);
Script.complete();
