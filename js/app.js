/* Serial Vapist: count every puff, check on your lungs, cut down at your own pace.
   Plain JavaScript, no packages. Everything is saved in this browser (localStorage),
   nothing is sent anywhere. */
(() => {
'use strict';

const KEY = 'serialvapist.v1';
const MIN = 60e3, HOUR = 36e5, DAY = 864e5;

/* ---------- fixed content ---------- */
const HOW_LONG = [
  { id: '<6m',   label: 'Under 6 months', w: 0.1 },
  { id: '6-12m', label: '6 to 12 months', w: 0.25 },
  { id: '1-2y',  label: '1 to 2 years',   w: 0.45 },
  { id: '2-5y',  label: '2 to 5 years',   w: 0.7 },
  { id: '5y+',   label: '5+ years',       w: 0.9 },
];
const SMOKING = [
  { id: 'never', label: 'Never smoked',    w: 0 },
  { id: 'ex',    label: 'Used to smoke',   w: 0.5 },
  { id: 'both',  label: 'Still smoke too', w: 1 },
];
const FIRST_PUFF = [
  { id: '<5',    label: 'Within 5 min' },
  { id: '5-30',  label: '5 to 30 min' },
  { id: '30-60', label: '30 to 60 min' },
  { id: '60+',   label: 'After an hour' },
];
// how much aerosol a puff makes, compared to a normal disposable
const AEROSOL = { slim: 1, bigpuff: 1, pod: 1, pen: 1.3, mod: 2 };

const PACES = [
  { id: 'gentle', name: 'Gentle',      emoji: '🐢', weeks: 10, blurb: 'About 10% fewer puffs each week. Puff-free in 10 weeks.' },
  { id: 'steady', name: 'Steady',      emoji: '🚶', weeks: 6,  blurb: 'About 15% fewer each week. Puff-free in 6 weeks.' },
  { id: 'fast',   name: 'Fast',        emoji: '🏃', weeks: 3,  blurb: 'A big cut every week. Puff-free in 3 weeks.' },
  { id: 'cold',   name: 'Cold turkey', emoji: '🧊', weeks: 0,  blurb: 'Stop from today. Hardest, but fastest.' },
];
const paceOf = id => PACES.find(p => p.id === id) || PACES[1];

const STEPS = [
  { id: 'baseline', t: 'Count every puff for 3 days', d: "Don't change anything yet. Just get honest numbers.", auto: () => completedDays(3).length >= 3 },
  { id: 'triggers', t: 'Spot your danger hours', d: () => peakText() },
  { id: 'delay',    t: 'Push back your first puff', d: 'Wait 15 minutes longer after waking each week. Morning puffs are the ones your brain wants most.' },
  { id: 'zones',    t: 'Make no-vape zones', d: 'Bed, car, and your desk or study table. No exceptions.' },
  { id: 'reach',    t: 'Keep it out of reach', d: 'Bag, drawer, another room. Not your pocket. Reaching for it should take effort.' },
  { id: 'wait',     t: 'Wait out cravings for 10 minutes', d: 'A craving peaks and fades in a few minutes. Hit Craving SOS and breathe through it.' },
  { id: 'nic',      t: 'Step down your nicotine', d: 'Make each new device or pod a bit weaker. The Nicotine step-down card on this page shows when.' },
  { id: 'swap',     t: 'Swap the hand-to-mouth habit', d: 'Water bottle, sugar-free gum, a toothpick, a fidget toy.' },
  { id: 'buy',      t: 'Stop stockpiling', d: "Don't buy the next one in advance. If you must, buy a smaller one." },
  { id: 'tell',     t: 'Tell one friend your quit date', d: 'Saying it out loud makes it real, and gives you backup on bad days.' },
  { id: 'nrt',      t: 'Ask about patches or gum', d: 'Nicotine patches, gum or lozenges make quitting much more likely to work. A pharmacist or doctor can help pick a dose.' },
  { id: 'quitday',  t: 'Quit day: toss everything', d: 'Devices, pods, chargers, the spare in the drawer. All of it.' },
];

const SYMPTOMS = [
  { id: 'cough', label: 'Morning cough' }, { id: 'throat', label: 'Dry or sore throat' },
  { id: 'stairs', label: 'Out of breath on stairs' }, { id: 'wheeze', label: 'Wheezing' },
  { id: 'tight', label: 'Tight chest' }, { id: 'heart', label: 'Racing heart' },
  { id: 'sleep', label: 'Bad sleep' }, { id: 'headache', label: 'Headaches' },
];
const RED_FLAGS = [
  { id: 'chestpain', label: 'Chest pain' }, { id: 'blood', label: 'Coughing up blood' },
  { id: 'rest', label: 'Struggling to breathe at rest' }, { id: 'fever', label: 'Fever with breathlessness' },
];

const LUNG_LEVELS = [
  { max: 19,  label: 'Clear skies',  emoji: '☀️' },
  { max: 39,  label: 'Light haze',   emoji: '🌤️' },
  { max: 59,  label: 'Foggy',        emoji: '🌫️' },
  { max: 79,  label: 'Smog alert',   emoji: '😶‍🌫️' },
  { max: 101, label: 'Pea-soup fog', emoji: '🌁' },
];
const LUNG_FACTS = [
  'Your exposure looks low. Your airways get irritated in short bursts and mostly recover in between.',
  'Light but daily. Some people notice a dry throat or a tickly cough at this level. It usually clears quickly once you cut down.',
  'At this level a morning cough, a scratchy throat and getting out of breath on the stairs sooner are common. That is your airways being irritated most days.',
  'Heavy daily use keeps your airways inflamed for much of the day. The tiny hairs that sweep your lungs clean (cilia) slow down, so mucus builds up and coughs hang around.',
  'Your lungs are getting very little time off. Long, heavy use like this is linked to an ongoing cough, wheeze and lower stamina. Cutting down makes a real difference, and fast.',
];
const ALWAYS_FACTS = [
  'Vape aerosol is not just water vapour. It carries nicotine, flavouring chemicals and ultra-fine particles deep into your lungs.',
  'Nicotine raises your heart rate and blood pressure within minutes of a puff, and it is what keeps you reaching for it.',
  'The long-term effects of vaping are still being studied, but lungs start healing quickly once you stop.',
];
const MILESTONES = [
  { ms: 20 * MIN,   t: '20 minutes', d: 'Heart rate and blood pressure start to settle.' },
  { ms: 12 * HOUR,  t: '12 hours',   d: 'Most of the nicotine in your blood is gone.' },
  { ms: 3 * DAY,    t: '3 days',     d: 'Cravings and grumpiness usually peak here. It gets easier after this.' },
  { ms: 14 * DAY,   t: '2 weeks',    d: 'Breathing starts to feel easier and your circulation improves.' },
  { ms: 30 * DAY,   t: '1 month',    d: 'Throat irritation and coughing ease as your airways calm down.' },
  { ms: 90 * DAY,   t: '3 months',   d: 'Lung function and stamina are noticeably better. Stairs get easier.' },
  { ms: 270 * DAY,  t: '9 months',   d: 'The cilia that clean your lungs have largely regrown. Fewer coughs and chest infections.' },
  { ms: 365 * DAY,  t: '1 year',     d: 'A full year nicotine-free. Your risk of heart disease keeps falling.' },
];
const SOS_TIPS = [
  'A craving peaks in about 3 minutes, then fades. You only have to outlast it.',
  'Drink a full glass of cold water, slowly.',
  'Stand up and walk somewhere for 2 minutes.',
  'Text someone. Anyone. About anything.',
  'Chew gum, or go brush your teeth.',
  'Notice the urge like a wave. Don\'t fight it, just watch it pass.',
];
const QUITLINES = [
  { where: 'India', what: 'National Tobacco Quit Line (free)', num: '1800-11-2356', tel: '1800112356' },
  { where: 'USA', what: 'Text DITCHVAPE to 88709 (free, made for vapers)', num: '88709', tel: 'sms:88709' },
  { where: 'USA', what: '1-800-QUIT-NOW', num: '1-800-784-8669', tel: '18007848669' },
  { where: 'UK', what: 'NHS Smokefree helpline', num: '0300 123 1044', tel: '03001231044' },
  { where: 'Canada', what: 'Quitline', num: '1-866-366-3667', tel: '18663663667' },
];

/* ---------- small helpers ---------- */
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const keyToTs = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const startOfDay = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (ts, n) => { const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); };
const daysBetween = (a, b) => Math.round((keyToTs(b) - keyToTs(a)) / DAY);
const todayKey = () => dayKey(Date.now());
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const fmtK = n => n >= 1000 ? (n / 1000) + 'k' : String(n);
const fmtDate = ts => new Date(ts).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const fmtHour = h => h === 0 ? '12 am' : h < 12 ? `${h} am` : h === 12 ? '12 pm' : `${h - 12} pm`;
function fmtSince(ms) {
  if (ms < MIN) return `${Math.floor(ms / 1000)}s`;
  if (ms < HOUR) return `${Math.floor(ms / MIN)}m ${pad(Math.floor(ms % MIN / 1000))}s`;
  if (ms < DAY) return `${Math.floor(ms / HOUR)}h ${pad(Math.floor(ms % HOUR / MIN))}m`;
  return `${Math.floor(ms / DAY)}d ${Math.floor(ms % DAY / HOUR)}h`;
}

/* ---------- saved state ---------- */
const blank = () => ({
  setupDone: false,
  createdAt: Date.now(),
  trackFrom: todayKey(),        // first full day of counting
  vape: { type: 'slim', color: 'grape', flavor: 'fruit', brand: '', strength: 20, strengthGuessed: false, salt: true, capacity: 800, podMl: 2, price: '', currency: '₹', photo: '', usePhoto: false },
  habit: { guess: 100, howLong: '1-2y', smoking: 'never', firstPuff: '5-30' },
  puffs: [],                    // a timestamp for every puff, oldest first
  cravings: [],                 // timestamps of cravings beaten with SOS
  deviceStart: Date.now(),
  devices: 0,
  liquidAdj: null,              // { at, pct }: what the device's own screen showed, to count down from
  plan: null,                   // { pace, start: 'YYYY-MM-DD', baseline, source: 'guess'|'real' }
  steps: {},
  symptoms: { ids: [], at: 0 },
  breath: [],                   // [{ t, s }]
  theme: 'dark',
});

let state = load();
function load() {
  const b = blank();
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && typeof s === 'object' && Array.isArray(s.puffs)) {
      return { ...b, ...s, vape: { ...b.vape, ...s.vape }, habit: { ...b.habit, ...s.habit }, symptoms: { ...b.symptoms, ...s.symptoms } };
    }
  } catch (e) { /* fall through to a fresh start */ }
  return b;
}
let countsCache = null;
function save() {
  countsCache = null;
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { toast("Couldn't save. Your browser storage may be full."); }
}

/* ---------- numbers worked out from the puffs ---------- */
function counts() {
  if (!countsCache) {
    countsCache = {};
    for (const t of state.puffs) { const k = dayKey(t); countsCache[k] = (countsCache[k] || 0) + 1; }
  }
  return countsCache;
}
const countOn = k => counts()[k] || 0;
const lastPuff = () => state.puffs.length ? state.puffs[state.puffs.length - 1] : null;

// full days counted so far (newest first), at most n of them, never today
function completedDays(n) {
  const out = [], today0 = startOfDay(Date.now());
  for (let i = 1; i <= n; i++) {
    const k = dayKey(addDays(today0, -i));
    if (k < state.trackFrom) break;
    out.push(k);
  }
  return out;
}
function realAvg(n = 7) {
  const ds = completedDays(n);
  return ds.length ? ds.reduce((s, k) => s + countOn(k), 0) / ds.length : null;
}
const perDayPace = () => realAvg(7) ?? state.habit.guess;

function capacityPuffs(v = state.vape) {
  const t = typeOf(v.type);
  if (t.kind === 'disposable') return +v.capacity || t.defaultCap;
  return Math.max(1, Math.round((+v.podMl || t.defaultMl) / t.mlPerPuff));
}
const nicPerPuff = (v = state.vape) => (+v.strength || 0) * typeOf(v.type).mlPerPuff;
const pricePerPuff = (v = state.vape) => { const p = parseFloat(v.price); return p > 0 ? p / capacityPuffs(v) : 0; };
function money(n) {
  const c = state.vape.currency;
  if (n >= 100) return c + Math.round(n).toLocaleString();
  return c + (n < 10 ? n.toFixed(2) : n.toFixed(0));
}
const puffsSince = ts => { let n = 0; for (let i = state.puffs.length - 1; i >= 0 && state.puffs[i] >= ts; i--) n++; return n; };
// how much liquid is left in the current device or pod, as a % (estimated from puffs,
// or counted down from the % the device's own screen showed)
function liquidLeft() {
  const cap = capacityPuffs();
  const adj = state.liquidAdj && state.liquidAdj.at >= state.deviceStart ? state.liquidAdj : null;
  const since = puffsSince(adj ? adj.at : state.deviceStart);
  const pct = Math.max(0, Math.min(100, (adj ? adj.pct : 100) - since / cap * 100));
  return { pct, cap, left: Math.round(pct / 100 * cap), adj };
}
const pctText = p => p > 0 && p < 1 ? '<1' : String(Math.round(p));
let liquidEdit = false;

/* ---------- the cut-down plan ---------- */
const planWeekOf = k => Math.max(0, Math.floor(daysBetween(state.plan.start, k) / 7));
function weekTarget(n) {
  const W = paceOf(state.plan.pace).weeks, b = state.plan.baseline;
  if (n >= W) return 0;
  return Math.max(1, Math.round(b * (W - n) / (W + 1)));
}
const targetOn = k => (state.plan && k >= state.plan.start) ? weekTarget(planWeekOf(k)) : null;
const todayLimit = () => targetOn(todayKey());
const quitDayTs = () => addDays(keyToTs(state.plan.start), paceOf(state.plan.pace).weeks * 7);
function planBaseline() {
  const a = realAvg(7);
  if (a != null && completedDays(7).length >= 2) return { baseline: Math.max(1, Math.round(a)), source: 'real' };
  return { baseline: state.habit.guess, source: 'guess' };
}
function nicLadder() {
  const cur = +state.vape.strength, W = paceOf(state.plan.pace).weeks;
  const lower = STRENGTHS.filter(s => s > 0 && s < cur).reverse();
  const k = Math.min(lower.length, W - 1);
  const out = [];
  for (let i = 0; i < k; i++) {
    out.push({ week: Math.round((i + 1) * W / (k + 1)) + 1, mg: lower[Math.round((i + 1) * lower.length / k) - 1] });
  }
  return out;
}
function peakText() {
  const since = Date.now() - 7 * DAY, byHour = new Array(24).fill(0);
  let total = 0;
  for (let i = state.puffs.length - 1; i >= 0 && state.puffs[i] >= since; i--) { byHour[new Date(state.puffs[i]).getHours()]++; total++; }
  if (total < 20) return 'Log a few days of puffs and your busiest hours will show up here.';
  let best = 0, bestH = 0;
  for (let h = 0; h < 24; h++) { const s = byHour[h] + byHour[(h + 1) % 24]; if (s > best) { best = s; bestH = h; } }
  return `You puff most between ${fmtHour(bestH)} and ${fmtHour((bestH + 2) % 24)}. Plan something else for that slot: a walk, a snack, a call.`;
}

/* ---------- lungs ---------- */
function lungReport() {
  const v = state.vape, h = state.habit;
  const perDay = perDayPace();
  const intensity = clamp(perDay * (AEROSOL[v.type] || 1) / 350, 0, 1);
  const duration = (HOW_LONG.find(x => x.id === h.howLong) || HOW_LONG[2]).w;
  const smoking = (SMOKING.find(x => x.id === h.smoking) || SMOKING[0]).w;
  const last = lastPuff();
  const off = last ? Date.now() - last : 0;
  const acute = 1 - 0.7 * clamp(off / (72 * HOUR), 0, 1);
  const longTerm = 1 - 0.6 * clamp(off / (270 * DAY), 0, 1);
  const parts = [
    { label: 'Daily puffs', val: 50 * intensity * acute, max: 50 },
    { label: 'Time vaping', val: 30 * duration * longTerm, max: 30 },
    { label: 'Smoking history', val: 20 * smoking * longTerm, max: 20 },
  ];
  const score = clamp(Math.round(parts.reduce((s, p) => s + p.val, 0)), 0, 100);
  const li = LUNG_LEVELS.findIndex(l => score <= l.max);
  // trend: the last 3 full days vs the days before them
  const ds = completedDays(14), avgOf = list => list.reduce((s, k) => s + countOn(k), 0) / list.length;
  let trend = 'count a few more days to see your trend';
  if (ds.length >= 5) {
    const recent = avgOf(ds.slice(0, 3)), before = avgOf(ds.slice(3));
    const ch = (recent - before) / Math.max(1, before);
    trend = ch < -0.08 ? `puffs down ${Math.round(-ch * 100)}% lately, keep going` : ch > 0.08 ? `puffs up ${Math.round(ch * 100)}% lately` : 'puffs holding steady';
  }
  return { score, level: li, ...LUNG_LEVELS[li], parts, off, trend };
}

function lungsSVG(r) {
  const t = r.score / 100;
  const base = mixHex('#FF8FA3', '#857B76', t);
  const light = mixHex(base, '#ffffff', 0.35), dark = mixHex(base, '#000000', 0.28);
  const L = 'M104 72 C 82 58, 48 70, 36 108 C 24 148, 24 188, 42 203 C 58 214, 86 207, 100 197 C 108 191, 110 178, 110 162 L 110 94 C 110 82, 108 74, 104 72 Z';
  const BR = 'M96 100 Q 82 116 70 146 M84 118 Q 66 122 54 136 M76 134 Q 82 158 76 184 M70 146 Q 58 166 52 186 M88 110 Q 72 96 60 92';
  let seed = 11, dots = '';
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const n = Math.round(8 + t * 55);
  for (let i = 0; i < n; i++) {
    dots += `<circle cx="${(28 + rnd() * 184).toFixed(1)}" cy="${(70 + rnd() * 142).toFixed(1)}" r="${(1.4 + rnd() * 4.2).toFixed(1)}" style="animation-delay:-${(rnd() * 7).toFixed(2)}s"/>`;
  }
  const mirror = 'transform="translate(240 0) scale(-1 1)"';
  return `<svg class="lungs-svg" viewBox="0 0 240 220" role="img" aria-label="Drawing of your lungs, ${esc(r.label)}">
    <defs>
      <radialGradient id="lungFill" cx=".42" cy=".38" r=".85"><stop offset="0" stop-color="${light}"/><stop offset=".6" stop-color="${base}"/><stop offset="1" stop-color="${dark}"/></radialGradient>
      <filter id="smoke" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter>
      <clipPath id="lungClip"><path d="${L}"/><path d="${L}" ${mirror}/></clipPath>
    </defs>
    <g class="breathe">
      <rect x="112" y="2" width="16" height="70" rx="8" fill="${light}"/>
      <g stroke="${dark}" stroke-width="1.5" opacity=".35">${[12, 22, 32, 42, 52, 62].map(y => `<line x1="114" x2="126" y1="${y}" y2="${y}"/>`).join('')}</g>
      <path d="M120 66 L120 80 M120 80 Q 106 84 96 100 M120 80 Q 134 84 144 100" stroke="${light}" stroke-width="9" fill="none" stroke-linecap="round"/>
      <path d="${L}" fill="url(#lungFill)"/>
      <path d="${L}" fill="url(#lungFill)" ${mirror}/>
      <g stroke="${dark}" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".5"><path d="${BR}"/><path d="${BR}" ${mirror}/></g>
      <g clip-path="url(#lungClip)"><g class="haze" fill="#4a423d" filter="url(#smoke)" opacity="${(0.1 + t * 0.65).toFixed(2)}">${dots}</g></g>
    </g>
  </svg>`;
}

/* ---------- UI shell ---------- */
const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
const tipEl = document.getElementById('tip');
let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3200);
}
function applyTheme() {
  const dark = state.theme !== 'light';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#0E1014' : '#F3F5F8';
}
const route = () => (location.hash.replace(/^#\/?/, '') || '').split('/')[0];

let lastRenderedDay = todayKey();
function render() {
  stopBreath();
  hideTip();
  const r = route();
  if (!state.setupDone && r !== 'setup') { location.replace('#/setup'); return; }
  if (state.setupDone && !['counter', 'lungs', 'plan', 'me', 'setup'].includes(r)) { location.replace('#/counter'); return; }
  document.body.classList.toggle('in-setup', r === 'setup');
  document.querySelectorAll('.tabbar a').forEach(a => a.classList.toggle('active', a.dataset.tab === r));
  ({ counter: viewCounter, lungs: viewLungs, plan: viewPlan, me: viewMe, setup: viewSetup })[r]();
  updatePill();
  tick();
  lastRenderedDay = todayKey();
}
function updatePill() {
  const pill = document.getElementById('todayPill');
  if (!state.setupDone) { pill.hidden = true; return; }
  const n = countOn(todayKey()), lim = todayLimit();
  pill.hidden = false;
  pill.textContent = lim != null ? `${n} / ${lim} today` : `${n} today`;
  pill.className = 'today-pill ' + statusOf(n, lim).cls;
}

/* ---------- setup wizard ---------- */
let wiz = null;
function startWizard(edit) {
  wiz = {
    edit,
    steps: edit ? ['type', 'color', 'details', 'habit'] : ['welcome', 'type', 'color', 'details', 'habit', 'pace', 'done'],
    i: 0,
    vape: { ...state.vape },
    habit: { ...state.habit },
    pace: state.plan ? state.plan.pace : 'steady',
  };
}
const chip = (act, val, on, html) => `<button type="button" class="chip" data-act="${act}" data-val="${esc(val)}" aria-pressed="${on}">${html}</button>`;
const SAFE_PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const vapeArt = (v, level) => (v.usePhoto && SAFE_PHOTO.test(v.photo || ''))
  ? `<img class="vape-svg vape-photo" src="${v.photo}" alt="Your vape">`
  : vapeSVG(v.type, colorOf(v.color).hex, flavorOf(v.flavor).liquid, level);
// "Not sure" nicotine: the usual strength for that kind of vape (UK and EU cap it at 20 mg)
function guessStrength(v) {
  const capped = v.currency === '£' || v.currency === '€';
  if (typeOf(v.type).kind === 'disposable') return capped ? 20 : 50;
  if (v.type === 'pod') return capped ? 20 : 35;
  return v.type === 'pen' ? 12 : 3;
}
const guessSalt = v => typeOf(v.type).kind === 'disposable' || v.type === 'pod';
function applyGuess(v) { if (v.strengthGuessed) { v.strength = guessStrength(v); v.salt = guessSalt(v); } }
function setType(v, id) {
  const t = typeOf(id);
  if (v.type !== id) { if (t.kind === 'disposable') v.capacity = t.defaultCap; else v.podMl = t.defaultMl; }
  v.type = id;
  applyGuess(v);
}
const strengthText = v => `${v.strength} mg ${v.salt ? 'nic salt' : 'freebase'}${v.strengthGuessed ? ' (our guess)' : ''}`;

function viewSetup() {
  if (!wiz) startWizard(state.setupDone);
  const step = wiz.steps[wiz.i];
  const v = wiz.vape, h = wiz.habit;
  const t = typeOf(v.type), disp = t.kind === 'disposable';
  let body = '';
  if (step === 'welcome') {
    body = `<div class="welcome">
      <div class="welcome-art">${vapeSVG('bigpuff', '#8E6CFF', '#FF5C8A')}<span class="welcome-cloud"></span></div>
      <p class="kicker">Serial Vapist</p>
      <h1 class="wiz-h big">Every puff<br>is evidence.</h1>
      <p class="wiz-p">Most people think they take 10 puffs a day. Then they count. Let's open your case file: your vape, your habit, and a plan to cut down at your own pace.</p>
      <p class="fine">Everything stays on this phone. No account, no sign-up.</p>
    </div>`;
  } else if (step === 'type') {
    body = `<h1 class="wiz-h">Pick your weapon</h1><p class="wiz-p">Which kind of vape do you use most?</p>
      ${scanCard()}
      <h3 class="field-h">Or pick it yourself</h3>
      <div class="type-grid">${VAPE_TYPES.map(x => `<button type="button" class="type-card" data-act="pick-type" data-val="${x.id}" aria-pressed="${v.type === x.id}">
        <span class="type-art">${vapeSVG(x.id, colorOf(v.color).hex, flavorOf(v.flavor).liquid)}</span>
        <span class="type-name">${x.name}</span><span class="type-sub">${x.sub}</span></button>`).join('')}</div>`;
  } else if (step === 'color') {
    body = `<h1 class="wiz-h">Make it yours</h1><p class="wiz-p">Pick its colour and the flavour you vape most.</p>
      <div class="preview-art">${vapeArt(v)}</div>
      ${SAFE_PHOTO.test(v.photo || '') ? `<div class="center"><div class="seg" role="group" aria-label="Picture to show">
        <button type="button" data-act="pick-usephoto" data-val="0" aria-pressed="${!v.usePhoto}">Drawing</button>
        <button type="button" data-act="pick-usephoto" data-val="1" aria-pressed="${!!v.usePhoto}">My photo</button></div></div>` : ''}
      <h3 class="field-h">Colour</h3>
      <div class="swatches">${VAPE_COLORS.map(c => `<button type="button" class="swatch" style="--sw:${c.hex}" data-act="pick-color" data-val="${c.id}" aria-pressed="${v.color === c.id}" aria-label="${c.name}" title="${c.name}"></button>`).join('')}</div>
      <h3 class="field-h">Flavour</h3>
      <div class="chips">${FLAVORS.map(f => chip('pick-flavor', f.id, v.flavor === f.id, `<span aria-hidden="true">${f.emoji}</span> ${f.name}`)).join('')}</div>`;
  } else if (step === 'details') {
    body = `<h1 class="wiz-h">The details</h1><p class="wiz-p">This works out your nicotine and what it costs you. Rough is fine.</p>
      <label class="field"><span class="field-h">Brand (optional)</span>
        <input type="text" data-field="vape.brand" list="brandList" value="${esc(v.brand)}" placeholder="Type or pick one" maxlength="40" autocomplete="off">
        <datalist id="brandList">${BRANDS.map(b => `<option value="${esc(b)}">`).join('')}</datalist></label>
      <h3 class="field-h">Nicotine strength</h3>
      <div class="chips">${STRENGTHS.map(s => chip('pick-strength', s, !v.strengthGuessed && +v.strength === s, `${s} mg${s ? ` <small>${s / 10}%</small>` : ''}`)).join('')}
        ${chip('strength-unsure', '', !!v.strengthGuessed, 'Not sure 🤷')}</div>
      ${v.strengthGuessed
        ? `<div class="alert guess">We'll go with <b>${v.strength} mg (${v.strength / 10}%) ${v.salt ? 'nic salt' : 'freebase'}</b>, the usual strength for a ${esc(t.name.toLowerCase())}. You can change it any time, or scan a photo of the box.</div>`
        : `<div class="seg" role="group" aria-label="Nicotine type">
        <button type="button" data-act="pick-salt" data-val="1" aria-pressed="${!!v.salt}">Nic salt</button>
        <button type="button" data-act="pick-salt" data-val="0" aria-pressed="${!v.salt}">Freebase</button>
      </div>
      <p class="hint">It's printed on the box or the device, usually as a % or mg.</p>`}
      ${disp ? (() => {
        const custom = wiz.capCustom || !PUFF_SIZES.includes(+v.capacity);
        return `<h3 class="field-h">Puffs per device (on the box)</h3>
          <div class="chips">${PUFF_SIZES.map(p => chip('pick-cap', p, !custom && +v.capacity === p, fmtK(p))).join('')}${chip('cap-custom', '', custom, 'Custom')}</div>
          ${custom ? `<label class="field custom-field"><span class="field-h">How many puffs does yours say?</span>
            <input type="number" inputmode="numeric" min="50" max="200000" step="1" id="capInput" data-field="vape.capacity" value="${PUFF_SIZES.includes(+v.capacity) ? '' : esc(v.capacity)}" placeholder="e.g. 40000"></label>` : ''}`;
      })() : (() => {
        const custom = wiz.podCustom || !POD_SIZES.includes(+v.podMl);
        return `<h3 class="field-h">Pod or tank size</h3>
          <div class="chips">${POD_SIZES.map(ml => chip('pick-podml', ml, !custom && +v.podMl === ml, `${ml} ml`)).join('')}${chip('pod-custom', '', custom, 'Custom')}</div>
          ${custom ? `<label class="field custom-field"><span class="field-h">Pod or tank size in ml</span>
            <input type="number" inputmode="decimal" min="0.3" max="30" step="0.1" id="podInput" data-field="vape.podMl" value="${POD_SIZES.includes(+v.podMl) ? '' : esc(v.podMl)}" placeholder="e.g. 2.5"></label>` : ''}
          <p class="hint" id="podHint">That's roughly ${capacityPuffs(v).toLocaleString()} puffs per fill.</p>`;
      })()}
      <label class="field"><span class="field-h">Price of one ${disp ? 'device' : 'pod or refill'}</span>
        <span class="price-row">
          <select data-field="vape.currency" aria-label="Currency">${CURRENCIES.map(c => `<option ${c === v.currency ? 'selected' : ''}>${c}</option>`).join('')}</select>
          <input type="number" inputmode="decimal" min="0" step="any" data-field="vape.price" value="${esc(v.price)}" placeholder="0">
        </span></label>`;
  } else if (step === 'habit') {
    body = `<h1 class="wiz-h">Now, the habit</h1>
      <div class="guess-box">
        <span class="field-h">How many puffs do you think you take a day?</span>
        <div class="guess-num"><output id="guessOut">${h.guess}</output><span>puffs a day</span></div>
        <input type="range" min="5" max="500" step="5" value="${h.guess}" data-field="habit.guess" aria-label="Your guess of puffs per day">
        <p class="hint">Be honest. We'll check. 👀</p>
      </div>
      <h3 class="field-h">How long have you been vaping?</h3>
      <div class="chips">${HOW_LONG.map(x => chip('pick-howlong', x.id, h.howLong === x.id, x.label)).join('')}</div>
      <h3 class="field-h">Do you smoke cigarettes?</h3>
      <div class="chips">${SMOKING.map(x => chip('pick-smoking', x.id, h.smoking === x.id, x.label)).join('')}</div>
      <h3 class="field-h">How soon after waking do you vape?</h3>
      <div class="chips">${FIRST_PUFF.map(x => chip('pick-firstpuff', x.id, h.firstPuff === x.id, x.label)).join('')}</div>`;
  } else if (step === 'pace') {
    body = `<h1 class="wiz-h">How fast do you want to cut down?</h1>
      <p class="wiz-p">We'll start from your guess of ${h.guess} a day, then fix it once you've counted for real. You can change this any time.</p>
      <div class="pace-list">${paceCards(wiz.pace, 'pick-pace')}
        <button type="button" class="pace-card" data-act="pick-pace" data-val="none" aria-pressed="${wiz.pace === 'none'}"><span class="pace-emoji" aria-hidden="true">🔍</span><span><b>Just count for now</b><small>Track a few days first, pick a plan later.</small></span></button>
      </div>`;
  } else if (step === 'done') {
    body = `<div class="case-file">
      <div class="stamp">Case open</div>
      <div class="case-art">${vapeArt(v)}</div>
      <dl class="case-dl">
        <dt>Suspect</dt><dd>You</dd>
        <dt>Weapon</dt><dd>${esc(colorOf(v.color).name)} ${esc(t.name.toLowerCase())}${v.brand ? ` (${esc(v.brand)})` : ''}</dd>
        <dt>Payload</dt><dd>${strengthText(v)}, ${esc(flavorOf(v.flavor).name.toLowerCase())}</dd>
        <dt>Size</dt><dd>${disp ? `${capacityPuffs(v).toLocaleString()} puffs` : `${v.podMl} ml pod`}</dd>
        <dt>Claimed habit</dt><dd>${h.guess} puffs a day</dd>
        <dt>Plan</dt><dd>${wiz.pace === 'none' ? 'Count first' : `${paceOf(wiz.pace).emoji} ${paceOf(wiz.pace).name}`}</dd>
      </dl>
      <p class="wiz-p">From now on, tap your vape on the Counter screen every time you take a puff.</p>
    </div>`;
  }
  const last = wiz.i === wiz.steps.length - 1;
  const next = step === 'welcome' ? 'Open my case file' : last ? (wiz.edit ? 'Save changes' : 'Start counting') : 'Next';
  app.innerHTML = `<div class="wiz wiz-${step}">
    ${step === 'welcome' ? '' : `<div class="wiz-top">
      ${wiz.i > 0 ? '<button type="button" class="icon-btn" data-act="wiz-back" aria-label="Back">←</button>' : '<span class="icon-btn-space"></span>'}
      <div class="dots" aria-label="Step ${wiz.i + 1} of ${wiz.steps.length}">${wiz.steps.map((s, i) => `<i class="${i <= wiz.i ? 'on' : ''}"></i>`).join('')}</div>
      ${wiz.edit ? '<button type="button" class="icon-btn" data-act="wiz-cancel" aria-label="Cancel">✕</button>' : '<span class="icon-btn-space"></span>'}
    </div>`}
    <div class="wiz-body">${body}</div>
    <div class="wiz-foot"><button type="button" class="btn primary block" data-act="wiz-next">${next}</button></div>
  </div>`;
}
function paceCards(selected, act) {
  return PACES.map(p => `<button type="button" class="pace-card" data-act="${act}" data-val="${p.id}" aria-pressed="${selected === p.id}">
    <span class="pace-emoji" aria-hidden="true">${p.emoji}</span><span><b>${p.name}</b><small>${p.blurb}</small></span></button>`).join('');
}
function finishSetup() {
  const first = !state.setupDone;
  state.vape = wiz.vape;
  state.habit = wiz.habit;
  if (first) {
    const now = Date.now();
    state.setupDone = true;
    state.createdAt = now;
    state.deviceStart = now;
    // a day that's already half gone doesn't count as a full day of counting
    state.trackFrom = new Date(now).getHours() < 10 ? todayKey() : dayKey(addDays(startOfDay(now), 1));
    if (wiz.pace !== 'none') state.plan = { pace: wiz.pace, start: todayKey(), baseline: state.habit.guess, source: 'guess' };
  } else if (state.plan && state.plan.source === 'guess') {
    state.plan.baseline = state.habit.guess;
  }
  save();
  wiz = null;
  location.hash = first ? '#/counter' : '#/me';
  toast(first ? 'Case file opened. Start tapping. 🕵️' : 'Case file updated.');
}

/* ---------- photo scan ---------- */
const SCAN_LABELS = { type: 'Type', brand: 'Brand', color: 'Colour', flavor: 'Flavour', strength: 'Nicotine', capacity: 'Puffs', podMl: 'Pod size' };
function scanCard() {
  const sc = wiz.scan, smart = !!VapeScan.getKey();
  const input = '<input type="file" id="scanFile" accept="image/*" hidden>';
  if (!sc) {
    return `<button type="button" class="scan-btn" data-act="scan-photo">
      <span class="scan-icon" aria-hidden="true">📷</span>
      <span><b>Scan a photo of your vape</b><small>${smart ? 'Gemini looks at it and fills in the details. Free.' : 'We read the text on the vape or box and fill in what we can. Free.'}</small></span>
    </button>${input}`;
  }
  if (sc.status === 'working') {
    return `<div class="scan-box"><div class="scan-head">${sc.thumb ? `<img class="scan-thumb" src="${sc.thumb}" alt="">` : '<span class="scan-icon">📷</span>'}
      <div class="scan-grow"><b id="scanMsg">${esc(sc.msg)}</b><div class="progress"><span id="scanBar" style="width:${Math.round(sc.progress * 100)}%"></span></div></div></div></div>${input}`;
  }
  if (sc.status === 'error') {
    return `<div class="scan-box"><p class="scan-error">${esc(sc.msg)}</p>
      <div class="row-btns"><button type="button" class="btn primary small" data-act="scan-photo">Try another photo</button>
      <button type="button" class="btn ghost small" data-act="scan-clear">Pick it myself</button></div></div>${input}`;
  }
  const f = sc.found;
  const show = {
    type: f.type && typeOf(f.type).name,
    brand: f.brand && esc(f.brand),
    color: f.color && `${colorOf(f.color).name}${f.colorGuessed ? ' (guess)' : ''}`,
    flavor: f.flavor && `${flavorOf(f.flavor).emoji} ${f.flavorName ? esc(f.flavorName) : flavorOf(f.flavor).name}`,
    strength: f.strength != null && `${f.strength} mg${f.strengthGuessed ? ' (guess)' : ''}`,
    capacity: f.capacity && `${f.capacity.toLocaleString()} puffs`,
    podMl: f.podMl && `${f.podMl} ml`,
  };
  if (show.capacity) delete show.podMl;
  if (!show.capacity && !show.podMl) show.capacity = null;
  return `<div class="scan-box">
    <div class="scan-head"><img class="scan-thumb" src="${sc.thumb}" alt="Your photo">
      <div class="scan-grow"><b>${sc.method === 'gemini' ? 'Gemini found this' : "Here's what we found"}</b><small>${esc(sc.summary)}</small></div></div>
    ${sc.note ? `<p class="scan-error small">${esc(sc.note)}</p>` : ''}
    <dl class="scan-dl">${Object.entries(show).map(([k, val]) => `<dt>${SCAN_LABELS[k]}</dt><dd class="${val ? '' : 'missing'}">${val || "not found, you'll pick it"}</dd>`).join('')}</dl>
    ${show.strength ? '' : '<p class="hint">No nicotine found, so we\'ll guess the usual strength for this kind of vape.</p>'}
    <div class="row-btns"><button type="button" class="btn primary small" data-act="scan-use">Use these details</button>
    <button type="button" class="btn ghost small" data-act="scan-photo">Try another photo</button></div>
  </div>${input}`;
}
async function runScan(file) {
  if (!wiz) return;
  const job = wiz;
  const preview = URL.createObjectURL(file); // shown while the scan runs
  job.scan = { status: 'working', msg: 'Opening your photo…', progress: 0.02, thumb: preview };
  render();
  const progress = (msg, p) => {
    if (msg) job.scan.msg = msg;
    if (p != null) job.scan.progress = p;
    const m = document.getElementById('scanMsg'), bar = document.getElementById('scanBar');
    if (m && msg) m.textContent = msg;
    if (bar && p != null) bar.style.width = Math.round(p * 100) + '%';
  };
  try {
    const res = await VapeScan.scanPhoto(file, progress);
    job.scan = { status: 'done', ...res };
  } catch (err) {
    job.scan = { status: 'error', msg: err.message || 'The scan failed. Try another photo.' };
  }
  setTimeout(() => URL.revokeObjectURL(preview), 1000);
  if (wiz === job && route() === 'setup') render();
}
function useScan() {
  const sc = wiz.scan, f = sc.found, v = wiz.vape;
  if (f.type) setType(v, f.type);
  if (f.color) v.color = f.color;
  if (f.flavor) v.flavor = f.flavor;
  if (f.brand) v.brand = f.brand;
  if (f.capacity && typeOf(v.type).kind === 'disposable') { v.capacity = f.capacity; wiz.capCustom = !PUFF_SIZES.includes(f.capacity); }
  if (f.podMl && typeOf(v.type).kind === 'refill') { v.podMl = f.podMl; wiz.podCustom = !POD_SIZES.includes(f.podMl); }
  if (f.strength != null) { v.strength = f.strength; v.strengthGuessed = !!f.strengthGuessed; if (f.salt != null) v.salt = f.salt; }
  else { v.strengthGuessed = true; applyGuess(v); }
  v.photo = sc.thumb;
  wiz.scan = null;
  wiz.i = Math.max(0, wiz.steps.indexOf('color'));
  render(); scrollTo(0, 0);
  toast('Details filled in. Check each step as you go.');
}

/* ---------- Gemini key for smart scans (free) ---------- */
function keyCard() {
  const has = !!VapeScan.getKey();
  return `<section class="card"><h2>Smart photo scans <small class="muted-text">free, optional</small></h2>
    ${has ? `<p>✓ Your Gemini key is saved on this phone. Photo scans use Google Gemini.</p>
      <p class="fine">Free scans have a daily limit. When you hit it, the app uses the basic text reader until the limit resets.</p>
      <button type="button" class="btn ghost small danger-text" data-act="key-remove">Remove key</button>`
    : `<p class="muted-text">The basic scan only reads printed text. Add a free Google Gemini key and scans recognise your exact vape, including its usual nicotine strength. No card needed, just a Google account.</p>
      <label class="field"><span class="field-h">Gemini API key</span>
        <input type="password" id="keyInput" placeholder="Paste your key here" autocomplete="off" spellcheck="false"></label>
      <div class="row-btns"><button type="button" class="btn primary small" data-act="key-save">Check and save</button></div>
      <p class="fine">Make one at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>. Free scans have a daily limit, and on the free tier Google may use your photos to improve its products. The key stays on this phone only and is never put in backups.</p>`}
  </section>`;
}
async function saveKey(btn) {
  const input = document.getElementById('keyInput');
  const key = (input.value || '').trim();
  if (/^sk-ant-/.test(key)) return toast("That's a Claude key. This needs a Google Gemini key.");
  if (key.length < 20 || /\s/.test(key)) return toast("That doesn't look like a whole key. Copy it again from AI Studio.");
  btn.disabled = true; btn.textContent = 'Checking…';
  try {
    await VapeScan.checkKey(key);
    VapeScan.setKey(key);
    toast('Key works and is saved. Photo scans now use Gemini. ✨');
    render();
  } catch (err) {
    btn.disabled = false; btn.textContent = 'Check and save';
    toast(err.message);
  }
}

/* ---------- counter screen ---------- */
function statusOf(n, lim) {
  if (lim == null) return { cls: '', text: 'No limit set yet. <a href="#/plan">Pick a plan</a> to get a daily limit.' };
  if (lim === 0) return n === 0
    ? { cls: 'good', text: '✓ Puff-free so far today. Keep going.' }
    : { cls: 'bad', text: `▲ Goal today is zero. ${plural(n, 'puff')} so far. Reset and go again.` };
  if (n > lim) return { cls: 'bad', text: `▲ ${n - lim} over today's limit` };
  if (n === lim) return { cls: 'warn', text: '● Limit reached for today' };
  if (n >= lim * 0.8) return { cls: 'warn', text: `● Only ${lim - n} left. Slow down.` };
  return { cls: 'good', text: `✓ ${lim - n} puffs left in today's limit` };
}
function ringSVG(n, lim, cls) {
  const r = 52, c = 2 * Math.PI * r;
  const pct = lim == null ? 0 : lim === 0 ? (n ? 1 : 0) : clamp(n / lim, 0, 1);
  return `<svg class="ring ${cls}" viewBox="0 0 128 128" aria-hidden="true">
    <circle cx="64" cy="64" r="${r}" class="ring-track"/>
    <circle cx="64" cy="64" r="${r}" class="ring-bar" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - pct)).toFixed(1)}" transform="rotate(-90 64 64)"/>
  </svg>`;
}
function counterTop() {
  const n = countOn(todayKey()), lim = todayLimit(), st = statusOf(n, lim);
  return `<section class="count-hero">
    <div class="ring-wrap">${ringSVG(n, lim, st.cls)}
      <div class="ring-center"><span class="big-num">${n}</span>
      <span class="ring-sub">${lim == null ? 'puffs today' : lim === 0 ? 'puffs today, goal 0' : `of ${lim} today`}</span></div>
    </div>
    <p class="status-line ${st.cls}">${st.text}</p>
  </section>`;
}
function realityCard() {
  const g = state.habit.guess, avg = realAvg(7), days = completedDays(7).length, n = countOn(todayKey());
  let real = null, label = 'Reality', unit = 'a day';
  if (avg != null) { real = Math.round(avg); unit = days === 1 ? 'yesterday' : `a day, ${days}-day average`; }
  else if (n > g) { real = n; unit = 'already today'; }
  if (real == null) {
    return `<section class="card reality"><div class="reality-row">
      <div><span class="r-label">You guessed</span><span class="r-num">${g}</span><span class="r-unit">a day</span></div>
      <span class="r-vs">vs</span>
      <div><span class="r-label">Reality</span><span class="r-num muted">?</span><span class="r-unit">count one full day to find out</span></div>
    </div></section>`;
  }
  const ratio = real / Math.max(1, g);
  const verdict = ratio >= 1.5 ? `${ratio.toFixed(1)}× what you thought 🫠` : ratio > 1.05 ? 'More than you thought.' : ratio < 0.95 ? 'Less than you thought. Nice. 👏' : 'Spot on. Honest suspect.';
  return `<section class="card reality ${ratio > 1.05 ? 'caught' : ''}"><div class="reality-row">
      <div><span class="r-label">You guessed</span><span class="r-num">${g}</span><span class="r-unit">a day</span></div>
      <span class="r-vs">vs</span>
      <div><span class="r-label">${label}</span><span class="r-num">${real}</span><span class="r-unit">${unit}</span></div>
    </div><p class="r-verdict">${verdict}</p></section>`;
}
function counterRest() {
  const t = todayKey(), n = countOn(t), v = state.vape;
  const nic = n * nicPerPuff(), cigs = nic / 2;
  const ppp = pricePerPuff();
  const week = puffsSince(addDays(startOfDay(Date.now()), -6));
  const last = lastPuff();
  const L = liquidLeft(), cap = L.cap, left = L.left;
  const pace = perDayPace();
  const daysLeft = pace > 0 ? left / pace : null;
  const disp = typeOf(v.type).kind === 'disposable';
  const today0 = startOfDay(Date.now());
  const beaten = state.cravings.filter(x => x >= today0).length;

  // hour-by-hour chart for today
  const byHour = new Array(24).fill(0);
  for (let i = state.puffs.length - 1; i >= 0 && state.puffs[i] >= today0; i--) byHour[new Date(state.puffs[i]).getHours()]++;
  const hourCols = byHour.map((c, h) => ({ v: c, label: h % 6 === 0 ? fmtHour(h).replace(' ', '') : '', name: fmtHour(h), tip: `${fmtHour(h)}: ${plural(c, 'puff')}` }));
  // last 7 days
  const dayCols = [];
  for (let i = 6; i >= 0; i--) {
    const ts = addDays(today0, -i), k = dayKey(ts), c = countOn(k), tg = targetOn(k);
    const name = i === 0 ? 'Today' : new Date(ts).toLocaleDateString(undefined, { weekday: 'short' });
    dayCols.push({ v: c, over: tg != null && c > tg, label: name, name: fmtDate(ts),
      tip: k < dayKey(state.createdAt) ? `${fmtDate(ts)}: not counting yet` : `${fmtDate(ts)}: ${plural(c, 'puff')}${tg != null ? `, limit ${tg}` : ''}` });
  }

  return `${realityCard()}
  <section class="stat-grid">
    <div class="stat"><span class="stat-label">Since last puff</span><span class="stat-val" data-since="${last || ''}">${last ? '' : 'No puffs yet'}</span></div>
    <div class="stat"><span class="stat-label">Nicotine today</span><span class="stat-val">${nic < 10 ? nic.toFixed(1) : Math.round(nic)} mg</span><span class="stat-note">≈ ${cigs < 10 ? cigs.toFixed(1) : Math.round(cigs)} cigarettes' worth</span></div>
    <div class="stat"><span class="stat-label">Spent this week</span>${ppp
      ? `<span class="stat-val">${money(week * ppp)}</span><span class="stat-note">≈ ${money(pace * 365 * ppp)} a year at this pace</span>`
      : `<span class="stat-val small"><a href="#/me">Add a price</a></span><span class="stat-note">to see what it costs</span>`}</div>
    <div class="stat"><span class="stat-label">Cravings beaten today</span><span class="stat-val">${beaten}</span><span class="stat-note">${state.cravings.length} all time</span></div>
  </section>
  <section class="card device-card">
    <div class="device-head"><span class="device-mini">${vapeArt(v, L.pct / 100)}</span>
      <div><h2>${disp ? 'This device' : 'This pod or tank'}</h2>
      <p class="liquid-big"><b>${pctText(L.pct)}%</b> liquid left</p>
      <p class="muted-text">${L.adj ? `Counting down from the ${L.adj.pct}% your device showed` : 'Estimated from your puffs'}. ${left > 0
        ? `About ${left.toLocaleString()} of ${cap.toLocaleString()} puffs left${daysLeft != null ? `, ${daysLeft < 1 ? 'less than a day' : plural(Math.round(daysLeft), 'day')} at your pace` : ''}.`
        : 'Probably empty by now.'}</p></div></div>
    <div class="tank" role="img" aria-label="About ${pctText(L.pct)}% liquid left"><span style="width:${L.pct.toFixed(1)}%;background:${flavorOf(v.flavor).liquid}"></span></div>
    ${L.pct > 0 && L.pct <= 15 ? `<p class="hint">Almost empty. If you're cutting down, this is a good moment to switch to a lower strength, or not replace it at all.</p>` : ''}
    ${liquidEdit ? `<div class="liquid-form">
      <label class="field"><span class="field-h">${disp ? 'What % does your device show right now?' : 'About how full is it right now, in %?'}</span>
        <input type="number" inputmode="numeric" min="0" max="100" step="1" id="liquidInput" placeholder="e.g. 60"></label>
      <div class="row-btns"><button type="button" class="btn primary small" data-act="liquid-save">Save</button>
        <button type="button" class="btn ghost small" data-act="liquid-cancel">Cancel</button></div>
      <p class="fine">From now on, the app counts down from that number every time you tap.</p></div>` : ''}
    <div class="row-btns">
      ${liquidEdit ? '' : `<button type="button" class="btn ghost small" data-act="liquid-edit">${disp ? 'My device shows a %' : 'Set how full it is'}</button>`}
      <button type="button" class="btn ghost small" data-act="newdevice">${disp ? 'Started a new device' : 'Refilled or new pod'}</button>
    </div>
  </section>
  <section class="card"><h2>Today, hour by hour</h2>${barChart(hourCols, { aria: 'Puffs per hour today', limit: null })}</section>
  <section class="card"><h2>Last 7 days</h2>${barChart(dayCols, { aria: 'Puffs per day, last 7 days', limit: todayLimit() })}</section>
  <p class="fine center">Nicotine and cigarette numbers are rough estimates from your vape's strength and type.</p>`;
}
function viewCounter() {
  const v = state.vape;
  app.innerHTML = `<div id="cTop">${counterTop()}</div>
  <section class="tap-zone">
    <button type="button" class="vape-btn" data-act="puff" aria-label="Log a puff">
      <span class="vape-glow" aria-hidden="true"></span>${vapeArt(v, liquidLeft().pct / 100)}<span class="clouds" aria-hidden="true"></span>
    </button>
    <p class="tap-hint">Tap your vape every time you take a puff</p>
    <div class="row-btns">
      <button type="button" class="btn ghost small" data-act="undo" id="undoBtn" ${state.puffs.length ? '' : 'disabled'}>↩ Undo last</button>
      <button type="button" class="btn sos small" data-act="sos">🆘 Craving SOS</button>
    </div>
  </section>
  <div id="cRest">${counterRest()}</div>`;
}
function refreshCounter() {
  const top = document.getElementById('cTop'), rest = document.getElementById('cRest');
  if (!top) return render();
  top.innerHTML = counterTop();
  rest.innerHTML = counterRest();
  const art = document.querySelector('.vape-btn .vape-svg'); // keep the big vape's screen or tank level in step
  if (art && art.tagName.toLowerCase() === 'svg') art.outerHTML = vapeArt(state.vape, liquidLeft().pct / 100);
  document.getElementById('undoBtn').disabled = !state.puffs.length;
  updatePill();
  tick();
}
function puffAnimation() {
  const box = document.querySelector('.clouds');
  if (!box || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 4; i++) {
    const c = document.createElement('i');
    c.className = 'cloud';
    c.style.setProperty('--dx', `${Math.round(Math.random() * 70 - 35)}px`);
    c.style.setProperty('--s', (1.6 + Math.random() * 1.4).toFixed(2));
    c.style.animationDelay = `${i * 70}ms`;
    c.addEventListener('animationend', () => c.remove());
    box.appendChild(c);
  }
  const plus = document.createElement('b');
  plus.className = 'plus-one';
  plus.textContent = '+1';
  plus.addEventListener('animationend', () => plus.remove());
  box.appendChild(plus);
}
function logPuff() {
  state.puffs.push(Date.now());
  save();
  if (navigator.vibrate) navigator.vibrate(12);
  const n = countOn(todayKey()), lim = todayLimit();
  if (lim != null && lim > 0 && n === lim) toast("That's today's limit. Try Craving SOS before the next one.");
  else if (lim === 0 && n === 1) toast('Slip logged. One puff is not a relapse. Back to zero.');
  else if (n % 50 === 0) toast(`${n} puffs today. The evidence is piling up. 🗂️`);
}

/* ---------- a small bar chart (HTML, no library) ---------- */
function barChart(cols, { aria, limit }) {
  const max = Math.max(1, limit || 0, ...cols.map(c => c.v));
  const total = cols.reduce((s, c) => s + c.v, 0);
  return `<div class="chart" role="img" aria-label="${esc(aria)}">
    <div class="chart-plot">
      ${limit ? `<div class="limit-line" style="bottom:${(limit / max * 100).toFixed(1)}%"></div>` : ''}
      ${cols.map(c => `<div class="col" tabindex="0" data-tip="${esc(c.tip)}"><div class="bar${c.over ? ' over' : ''}" style="height:${c.v ? Math.max(3, c.v / max * 100).toFixed(1) : 0}%"></div></div>`).join('')}
    </div>
    <div class="chart-x" aria-hidden="true">${cols.map(c => `<span>${esc(c.label || '')}</span>`).join('')}</div>
    ${total ? '' : '<p class="chart-empty">Nothing logged yet</p>'}
    ${limit ? `<p class="chart-key"><i class="key-dash"></i>Today's limit: ${limit} a day${cols.some(c => c.over) ? ' <span class="key-over">! = over the limit that day</span>' : ''}</p>` : ''}
  </div>
  <details class="table-view"><summary>Show as table</summary><table><tbody>${cols.map(c => `<tr><td>${esc(c.name)}</td><td>${c.v}${c.over ? ' (over limit)' : ''}</td></tr>`).join('')}</tbody></table></details>`;
}

/* ---------- lungs screen ---------- */
function viewLungs() {
  const r = lungReport();
  const last = lastPuff();
  const off = last ? Date.now() - last : 0;
  const next = MILESTONES.find(m => m.ms > off);
  const sym = state.symptoms.ids || [];
  const reds = RED_FLAGS.filter(x => sym.includes(x.id));
  const normal = SYMPTOMS.filter(x => sym.includes(x.id));
  const best = state.breath.reduce((m, b) => Math.max(m, b.s), 0);
  const lastB = state.breath[state.breath.length - 1];
  const recentB = state.breath.slice(-8);
  const bMax = Math.max(1, ...recentB.map(b => b.s));

  app.innerHTML = `
  <section class="lung-hero">
    <div class="lungs-wrap">${lungsSVG(r)}</div>
    <div class="lung-weather"><span class="lw-emoji" aria-hidden="true">${r.emoji}</span>
      <div><p class="lw-kicker">Lung weather</p><h1 class="lw-title">${r.label}</h1><p class="lw-sub">Lung load ${r.score} out of 100, ${esc(r.trend)}</p></div></div>
    <div class="meter" role="img" aria-label="Lung load ${r.score} out of 100"><span class="meter-mark" style="left:${r.score}%"></span></div>
    <div class="meter-scale" aria-hidden="true"><span>Clear</span><span>Foggy</span><span>Pea soup</span></div>
  </section>

  <section class="card">
    <h2>What's adding to it</h2>
    ${r.parts.map(p => `<div class="factor"><span>${p.label}</span><span class="factor-bar"><i style="width:${(p.val / p.max * 100).toFixed(0)}%"></i></span><b>${Math.round(p.val)}<small>/${p.max}</small></b></div>`).join('')}
    <p class="fine">Puffs are the part you can change fastest. This drops within days of cutting down.</p>
  </section>

  <section class="card">
    <h2>What's going on in there</h2>
    <ul class="facts"><li class="lead">${LUNG_FACTS[r.level]}</li>${ALWAYS_FACTS.map(f => `<li>${f}</li>`).join('')}</ul>
  </section>

  <section class="card">
    <h2>Recovery clock</h2>
    <p class="recovery-now">${last ? `Puff-free for <b data-since="${last}"></b>` : 'Log puffs on the Counter and your recovery clock starts from your last one.'}</p>
    ${last && next ? `<p class="muted-text">Next up in ${fmtSince(next.ms - off)}: ${next.d}</p>` : ''}
    <ol class="milestones">${MILESTONES.map(m => `<li class="${last && off >= m.ms ? 'reached' : ''}"><span class="ms-dot" aria-hidden="true">${last && off >= m.ms ? '✓' : ''}</span><div><b>${m.t}</b><span>${m.d}</span></div></li>`).join('')}</ol>
    <p class="fine">These timelines come from research on people who quit cigarettes. Vaping recovery is less studied, but your body heals along a similar path.</p>
  </section>

  <section class="card">
    <h2>How are you feeling?</h2>
    <p class="muted-text">Tap anything you've noticed lately.</p>
    <div class="chips">${SYMPTOMS.map(s => chip('symptom', s.id, sym.includes(s.id), s.label)).join('')}</div>
    <h3 class="field-h">Serious signs</h3>
    <div class="chips">${RED_FLAGS.map(s => chip('symptom', s.id, sym.includes(s.id), s.label)).join('')}</div>
    ${reds.length ? `<div class="alert bad"><b>Please see a doctor today.</b> ${(s => s[0].toUpperCase() + s.slice(1))(reds.map(x => x.label.toLowerCase()).join(', '))} needs a proper check. If it's severe or getting worse, call your local emergency number.</div>`
      : normal.length >= 3 ? `<div class="alert warn"><b>Your lungs are telling you something.</b> ${normal.length} symptoms is a lot. Cutting down usually eases these within weeks. If they don't, get checked by a doctor.</div>`
      : normal.length ? '<div class="alert">These usually ease within a few weeks of cutting down. Keep an eye on them here.</div>' : ''}
  </section>

  <section class="card">
    <h2>Breath-hold check</h2>
    <p class="muted-text">Sit down, take a normal breath in, then hold. Tap Stop when you need to breathe. Stop if you feel dizzy.</p>
    <div class="breath-test">
      <button type="button" class="breath-btn" data-act="breath" id="breathBtn">Start</button>
      <div><span class="breath-time" id="breathTime">${lastB ? lastB.s.toFixed(1) : '0.0'}s</span>
      <span class="muted-text">${best ? `Best ${best.toFixed(1)}s, ${state.breath.length} ${state.breath.length === 1 ? 'try' : 'tries'}` : 'No tries yet'}</span></div>
    </div>
    ${recentB.length > 1 ? `<div class="mini-bars" role="img" aria-label="Your last ${recentB.length} breath holds">${recentB.map(b => `<span data-tip="${esc(fmtDate(b.t))}: ${b.s.toFixed(1)}s" tabindex="0"><i style="height:${(b.s / bMax * 100).toFixed(0)}%"></i></span>`).join('')}</div>` : ''}
    <p class="fine">Try it once a week. As you cut down, most people find they can hold a little longer. It's a fun trend to watch, not a medical test.</p>
  </section>
  <p class="fine center">Serial Vapist is a self-awareness tool, not medical advice. Lung load is a rough score from your habits, not a scan.</p>`;
}

let breathT0 = null, breathTimer = null;
function stopBreath() { clearInterval(breathTimer); breathTimer = null; breathT0 = null; }

/* ---------- plan screen ---------- */
let planPicker = false;
function viewPlan() {
  const ppp = pricePerPuff();
  if (!state.plan || planPicker) {
    const b = planBaseline();
    app.innerHTML = `<section class="page-head"><h1>Your cut-down plan</h1>
      <p class="muted-text">Pick a pace. We'll start from ${b.source === 'real' ? `your real average of <b>${b.baseline}</b> puffs a day` : `your guess of <b>${b.baseline}</b> puffs a day (we'll update it once you've counted a few days)`} and lower your daily limit every week.</p></section>
      <div class="pace-list">${paceCards(state.plan ? state.plan.pace : '', 'start-plan')}</div>
      ${planPicker ? '<button type="button" class="btn ghost block" data-act="cancel-change">Keep my current plan</button>' : ''}
      ${stepsCard()}`;
    return;
  }
  const p = paceOf(state.plan.pace), W = p.weeks, base = state.plan.baseline;
  const t = todayKey(), wk = planWeekOf(t), lim = todayLimit();
  const quit = quitDayTs();
  const totalDays = Math.max(1, W * 7), gone = daysBetween(state.plan.start, t);
  const realA = realAvg(7), daysCounted = completedDays(7).length;
  const showRecalc = state.plan.source === 'guess' && realA != null && daysCounted >= 2 && Math.abs(realA - base) / base > 0.15;

  let saved = 0;
  for (let d = 0; d < gone; d++) {
    const k = dayKey(addDays(keyToTs(state.plan.start), d));
    if (k >= state.trackFrom) saved += Math.max(0, base - countOn(k));
  }
  const weeks = [];
  for (let n = 0; n <= W; n++) {
    const s = addDays(keyToTs(state.plan.start), n * 7);
    let sum = 0, days = 0;
    for (let d = 0; d < 7; d++) {
      const k = dayKey(addDays(s, d));
      if (k >= t || k < state.trackFrom) continue; // full days only
      sum += countOn(k); days++;
    }
    const target = weekTarget(n), avg = days ? sum / days : null;
    const status = n === wk ? 'now' : n > wk ? 'later' : avg == null ? 'later' : avg <= target ? 'met' : 'missed';
    weeks.push({ n, s, target, avg, status, last: n === W });
  }
  const ladder = nicLadder();

  app.innerHTML = `<section class="card plan-hero">
    <p class="kicker">${p.emoji} ${p.name} plan${W ? `, week ${Math.min(wk + 1, W + 1)}` : ''}</p>
    <div class="plan-limit"><span class="big-num">${lim}</span><span>${lim === 0 ? 'puffs today. Puff-free!' : 'puff limit today'}</span></div>
    ${W ? `<div class="progress" role="img" aria-label="${Math.round(clamp(gone / totalDays, 0, 1) * 100)}% of the way to quit day"><span style="width:${(clamp(gone / totalDays, 0, 1) * 100).toFixed(1)}%"></span></div>
      <p class="muted-text">${gone >= totalDays ? `Quit day was ${fmtDate(quit)}. Every day is a puff-free goal now.` : `Puff-free from <b>${fmtDate(quit)}</b>, ${plural(daysBetween(t, dayKey(quit)), 'day')} to go.`}</p>`
      : '<p class="muted-text">Every day from now is a puff-free goal. The first 3 days are the hardest.</p>'}
    <p class="muted-text">Started from ${base} puffs a day (${state.plan.source === 'real' ? 'your real average' : 'your guess'}).</p>
  </section>
  ${showRecalc ? `<section class="alert warn"><b>Busted.</b> You guessed ${base} a day, but your real average is ${Math.round(realA)}. Update the plan to start from the real number?
    <button type="button" class="btn primary small" data-act="recalc-plan">Use ${Math.round(realA)} a day</button></section>` : ''}
  <section class="stat-grid">
    <div class="stat"><span class="stat-label">Puffs not taken</span><span class="stat-val">${saved.toLocaleString()}</span><span class="stat-note">vs ${base} a day before the plan</span></div>
    <div class="stat"><span class="stat-label">Money kept</span><span class="stat-val">${ppp ? money(saved * ppp) : '–'}</span><span class="stat-note">${ppp ? 'and counting' : '<a href="#/me">add a price</a> to see this'}</span></div>
  </section>
  <section class="card"><h2>Week by week</h2>
    <ol class="weeks">${weeks.map(w => `<li class="${w.status}">
      <span class="wk-name">${w.last ? '🏁 Quit day' : `Week ${w.n + 1}`}<small>${fmtDate(w.s)}</small></span>
      <span class="wk-target">${w.target === 0 ? '0 puffs' : `${w.target} a day`}</span>
      <span class="wk-status">${w.status === 'now' ? `Now${w.avg != null ? `, avg ${Math.round(w.avg)}` : ''}` : w.status === 'met' ? `✓ avg ${Math.round(w.avg)}` : w.status === 'missed' ? `▲ avg ${Math.round(w.avg)}` : ''}</span>
    </li>`).join('')}</ol>
  </section>
  <section class="card"><h2>Nicotine step-down</h2>
    ${+state.vape.strength === 0 ? "<p>You're already on 0 mg nicotine. Now it's only the habit you're beating, which is the easier half.</p>"
      : W === 0 ? '<p>Going cold turkey from ' + state.vape.strength + ' mg is tough. Nicotine patches, gum or lozenges take the edge off withdrawal. Ask a pharmacist.</p>'
      : ladder.length ? `<p class="muted-text">Lower nicotine means weaker cravings. When your next device or pod is due, pick the strength shown for that week.</p>
        <ol class="ladder"><li><b>Now</b><span>${state.vape.strength} mg</span></li>${ladder.map(l => `<li class="${wk + 1 >= l.week ? 'done' : ''}"><b>Week ${l.week}</b><span>${l.mg} mg</span></li>`).join('')}<li><b>Quit day</b><span>0 mg</span></li></ol>`
      : `<p>You're on ${state.vape.strength} mg, already the lowest step. Keep cutting puffs.</p>`}
  </section>
  ${stepsCard()}
  <div class="row-btns center">
    <button type="button" class="btn ghost small" data-act="change-plan">Change pace</button>
    <button type="button" class="btn ghost small danger-text" data-act="stop-plan">Stop plan</button>
  </div>`;
}
function stepsCard() {
  const done = STEPS.filter(s => (s.auto && s.auto()) || state.steps[s.id]).length;
  return `<section class="card"><h2>Steps to cut down <small class="muted-text">${done} of ${STEPS.length} done</small></h2>
    <ul class="steps">${STEPS.map(s => {
      const on = !!((s.auto && s.auto()) || state.steps[s.id]);
      return `<li><button type="button" class="step ${on ? 'on' : ''}" data-act="toggle-step" data-val="${s.id}" aria-pressed="${on}" ${s.auto ? 'disabled' : ''}>
        <span class="step-check" aria-hidden="true">${on ? '✓' : ''}</span>
        <span><b>${s.t}</b><small>${typeof s.d === 'function' ? s.d() : s.d}${s.auto ? ' (ticks itself)' : ''}</small></span></button></li>`;
    }).join('')}</ul></section>`;
}

/* ---------- case file (settings) ---------- */
function viewMe() {
  const v = state.vape, h = state.habit, t = typeOf(v.type), disp = t.kind === 'disposable';
  const ppp = pricePerPuff();
  const daysTracked = Math.max(0, daysBetween(state.trackFrom, todayKey()) + 1);
  const row = (k, val) => `<div class="kv"><span>${k}</span><b>${val}</b></div>`;
  app.innerHTML = `<section class="page-head"><h1>Case file</h1><p class="muted-text">Everything we know about your habit. Stored only on this phone.</p></section>
  <section class="card vape-file">
    <div class="vape-file-art">${vapeArt(v)}</div>
    <div class="vape-file-info">
      ${row('Weapon', esc(t.name))}
      ${row('Brand', esc(v.brand) || '–')}
      ${row('Colour', esc(colorOf(v.color).name))}
      ${row('Flavour', `${flavorOf(v.flavor).emoji} ${esc(flavorOf(v.flavor).name)}`)}
      ${row('Nicotine', strengthText(v))}
      ${row(disp ? 'Puffs per device' : 'Pod size', disp ? capacityPuffs(v).toLocaleString() : `${v.podMl} ml (~${capacityPuffs(v)} puffs)`)}
      ${row('Price', parseFloat(v.price) > 0 ? `${esc(v.currency)}${esc(v.price)}` : '–')}
    </div>
    <button type="button" class="btn primary block" data-act="edit-vape">Edit vape and habit</button>
  </section>
  <section class="card"><h2>The record</h2>
    ${row('Puffs logged', state.puffs.length.toLocaleString())}
    ${row('Days counted', daysTracked)}
    ${row('Your first guess', `${h.guess} a day`)}
    ${row('Real average (7 days)', realAvg(7) != null ? `${Math.round(realAvg(7))} a day` : 'need one full day')}
    ${row('Cravings beaten', state.cravings.length)}
    ${row('Spent while counting', ppp ? money(state.puffs.length * ppp) : '–')}
    ${row('Devices or pods finished', state.devices)}
  </section>
  ${keyCard()}
  <section class="card"><h2>Appearance</h2>
    <div class="seg" role="group" aria-label="Theme">
      <button type="button" data-act="theme" data-val="dark" aria-pressed="${state.theme !== 'light'}">🌙 Dark</button>
      <button type="button" data-act="theme" data-val="light" aria-pressed="${state.theme === 'light'}">☀️ Light</button>
    </div>
  </section>
  <section class="card"><h2>Your data</h2>
    <p class="muted-text">Moving to a new phone? Save a backup file here, then restore it there.</p>
    <div class="row-btns">
      <button type="button" class="btn ghost small" data-act="backup">Save backup</button>
      <button type="button" class="btn ghost small" data-act="restore">Restore backup</button>
      <button type="button" class="btn ghost small danger-text" data-act="erase">Erase everything</button>
    </div>
    <input type="file" id="restoreFile" accept="application/json,.json" hidden>
  </section>
  <section class="card"><h2>Free help to quit</h2>
    <ul class="quitlines">${QUITLINES.map(q => `<li><span class="ql-where">${q.where}</span><span>${esc(q.what)}</span><a href="${q.tel.startsWith('sms:') ? q.tel : 'tel:' + q.tel}">${q.num}</a></li>`).join('')}</ul>
    <p class="fine">A doctor or pharmacist can also help with nicotine patches, gum or prescription options.</p>
  </section>
  <p class="fine center">Serial Vapist v1. A self-awareness tool, not medical advice.</p>`;
}

/* ---------- craving SOS ---------- */
let sos = null;
function openSOS() {
  closeSOS();
  const el = document.createElement('div');
  el.className = 'sos-overlay';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'Craving SOS');
  el.innerHTML = `<div class="sos-inner">
    <button type="button" class="icon-btn sos-close" data-act="sos-close" aria-label="Close">✕</button>
    <p class="kicker">Craving SOS</p>
    <h2>Ride the wave</h2>
    <p class="muted-text">Breathe with the circle. The craving will peak and pass.</p>
    <div class="breath-circle"><span class="bc-ring" id="bcRing"></span><span class="bc-text" id="bcText">Breathe in</span></div>
    <div class="sos-timer" id="sosTimer">2:00</div>
    <p class="sos-tip" id="sosTip">${SOS_TIPS[0]}</p>
    <div class="sos-actions">
      <button type="button" class="btn primary" data-act="sos-win">I beat it 💪</button>
      <button type="button" class="btn ghost" data-act="sos-lose">I gave in</button>
    </div></div>`;
  document.body.appendChild(el);
  const phases = [['Breathe in', 4, 1], ['Hold', 4, 1], ['Breathe out', 6, 0.55]];
  let pi = -1, left = 120, tipI = 0;
  const ring = el.querySelector('#bcRing'), txt = el.querySelector('#bcText');
  const nextPhase = () => {
    pi = (pi + 1) % phases.length;
    const [label, secs, scale] = phases[pi];
    txt.textContent = label;
    ring.style.transitionDuration = secs + 's';
    ring.style.transform = `scale(${scale})`;
    sos.phaseT = setTimeout(nextPhase, secs * 1000);
  };
  sos = { el };
  requestAnimationFrame(() => requestAnimationFrame(nextPhase));
  sos.clock = setInterval(() => {
    left = Math.max(0, left - 1);
    el.querySelector('#sosTimer').textContent = left ? `${Math.floor(left / 60)}:${pad(left % 60)}` : 'Made it.';
    if (left % 12 === 0 && left) el.querySelector('#sosTip').textContent = SOS_TIPS[++tipI % SOS_TIPS.length];
    if (!left) { clearInterval(sos.clock); el.querySelector('#sosTip').textContent = 'Two minutes. The worst of that craving is behind you.'; }
  }, 1000);
  el.querySelector('[data-act="sos-win"]').focus();
}
function closeSOS() {
  if (!sos) return;
  clearInterval(sos.clock); clearTimeout(sos.phaseT);
  sos.el.remove();
  sos = null;
}

/* ---------- tooltips for charts ---------- */
function showTip(el) {
  tipEl.textContent = el.dataset.tip;
  tipEl.hidden = false;
  const anchor = el.querySelector('.bar, i') || el;
  const r = anchor.getBoundingClientRect(), box = el.getBoundingClientRect();
  const top = (r.height ? r.top : box.bottom) - tipEl.offsetHeight - 8;
  const x = clamp(box.left + box.width / 2 - tipEl.offsetWidth / 2, 8, innerWidth - tipEl.offsetWidth - 8);
  tipEl.style.left = x + 'px';
  tipEl.style.top = Math.max(8, top) + 'px';
}
function hideTip() { tipEl.hidden = true; }
document.addEventListener('pointerover', e => { const el = e.target.closest('[data-tip]'); if (el) showTip(el); });
document.addEventListener('pointerout', e => { if (e.target.closest('[data-tip]')) hideTip(); });
document.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el) showTip(el); else hideTip(); });
addEventListener('scroll', hideTip, { passive: true });

/* ---------- actions ---------- */
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-act]');
  if (!btn || btn.disabled) return;
  const act = btn.dataset.act, val = btn.dataset.val;
  const W = wiz;
  switch (act) {
    // wizard
    case 'pick-type': setType(W.vape, val); W.capCustom = W.podCustom = false; return render();
    case 'strength-unsure': W.vape.strengthGuessed = true; applyGuess(W.vape); return render();
    case 'cap-custom': W.capCustom = true; render(); return document.getElementById('capInput')?.focus();
    case 'pod-custom': W.podCustom = true; render(); return document.getElementById('podInput')?.focus();
    case 'pick-usephoto': W.vape.usePhoto = val === '1'; return render();
    case 'scan-photo': return document.getElementById('scanFile').click();
    case 'scan-clear': W.scan = null; return render();
    case 'scan-use': return useScan();
    case 'pick-color': W.vape.color = val; return render();
    case 'pick-flavor': W.vape.flavor = val; return render();
    case 'pick-strength': W.vape.strength = +val; W.vape.strengthGuessed = false; return render();
    case 'pick-salt': W.vape.salt = val === '1'; return render();
    case 'pick-cap': W.vape.capacity = +val; W.capCustom = false; return render();
    case 'pick-podml': W.vape.podMl = +val; W.podCustom = false; return render();
    case 'pick-howlong': W.habit.howLong = val; return render();
    case 'pick-smoking': W.habit.smoking = val; return render();
    case 'pick-firstpuff': W.habit.firstPuff = val; return render();
    case 'pick-pace': W.pace = val; return render();
    case 'wiz-back': W.i = Math.max(0, W.i - 1); render(); return scrollTo(0, 0);
    case 'wiz-next':
      if (W.i === W.steps.length - 1) return finishSetup();
      W.i++; render(); return scrollTo(0, 0);
    case 'wiz-cancel': wiz = null; location.hash = '#/me'; return;
    case 'edit-vape': startWizard(true); location.hash = '#/setup'; return;

    // counter
    case 'puff': logPuff(); puffAnimation(); btn.classList.remove('bump'); void btn.offsetWidth; btn.classList.add('bump'); return refreshCounter();
    case 'undo': {
      if (!state.puffs.length) return;
      state.puffs.pop(); save(); toast('Last puff removed.'); return refreshCounter();
    }
    case 'newdevice':
      if (!confirm('Start counting a fresh device or pod from now?')) return;
      state.deviceStart = Date.now(); state.devices++; state.liquidAdj = null; liquidEdit = false;
      save(); toast('Fresh one started.'); return refreshCounter();
    case 'liquid-edit': liquidEdit = true; refreshCounter(); return document.getElementById('liquidInput')?.focus();
    case 'liquid-cancel': liquidEdit = false; return refreshCounter();
    case 'liquid-save': {
      const n = parseFloat(document.getElementById('liquidInput').value);
      if (!(n >= 0 && n <= 100)) return toast('Type a number from 0 to 100.');
      state.liquidAdj = { at: Date.now(), pct: Math.round(n) }; liquidEdit = false; save();
      toast(`Got it. Counting down from ${Math.round(n)}%.`); return refreshCounter();
    }
    case 'sos': return openSOS();
    case 'sos-close': return closeSOS();
    case 'sos-win':
      state.cravings.push(Date.now()); save(); closeSOS();
      toast("Craving beaten. That's one less puff on your record. 💪");
      return route() === 'counter' ? refreshCounter() : render();
    case 'sos-lose':
      closeSOS(); logPuff();
      toast('Logged. No guilt. The next craving is yours to win.');
      return route() === 'counter' ? refreshCounter() : render();

    // lungs
    case 'symptom': {
      const ids = new Set(state.symptoms.ids || []);
      ids.has(val) ? ids.delete(val) : ids.add(val);
      state.symptoms = { ids: [...ids], at: Date.now() }; save(); return render();
    }
    case 'breath': {
      const timeEl = document.getElementById('breathTime');
      if (!breathT0) {
        breathT0 = performance.now();
        btn.textContent = 'Stop'; btn.classList.add('running');
        breathTimer = setInterval(() => { timeEl.textContent = ((performance.now() - breathT0) / 1000).toFixed(1) + 's'; }, 100);
      } else {
        const secs = Math.round((performance.now() - breathT0) / 100) / 10;
        stopBreath();
        if (secs >= 2) {
          const best = state.breath.reduce((m, b) => Math.max(m, b.s), 0);
          state.breath.push({ t: Date.now(), s: secs }); save();
          toast(best && secs > best ? `New best: ${secs.toFixed(1)}s! 🫁` : `${secs.toFixed(1)}s logged.`);
        }
        render();
      }
      return;
    }

    // plan
    case 'start-plan':
      state.plan = { pace: val, start: todayKey(), ...planBaseline() };
      planPicker = false; save(); render(); scrollTo(0, 0);
      return toast(`${paceOf(val).name} plan started. Today's limit: ${todayLimit()}.`);
    case 'recalc-plan':
      state.plan.baseline = Math.max(1, Math.round(realAvg(7))); state.plan.source = 'real'; save(); render();
      return toast(`Plan now starts from your real ${state.plan.baseline} a day.`);
    case 'change-plan': planPicker = true; render(); return scrollTo(0, 0);
    case 'cancel-change': planPicker = false; return render();
    case 'stop-plan':
      if (!confirm('Stop your plan? Your puff history stays.')) return;
      state.plan = null; save(); return render();
    case 'toggle-step':
      if (state.steps[val]) delete state.steps[val]; else state.steps[val] = Date.now();
      save(); return render();

    // case file
    case 'theme': state.theme = val; save(); applyTheme(); return render();
    case 'key-save': return saveKey(btn);
    case 'key-remove':
      if (!confirm('Remove your Gemini key from this phone? Photo scans will use the basic text reader.')) return;
      VapeScan.removeKey(); toast('Gemini key removed.'); return render();
    case 'backup': {
      const blob = new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `serial-vapist-backup-${todayKey()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return toast('Backup saved to your downloads.');
    }
    case 'restore': return document.getElementById('restoreFile').click();
    case 'erase':
      if (!confirm('Erase your whole case file? Every puff, your plan, settings and saved Gemini key. This cannot be undone.')) return;
      localStorage.removeItem(KEY); VapeScan.removeKey(); state = blank(); countsCache = null; wiz = null; planPicker = false;
      applyTheme(); location.hash = '#/setup'; return render();
  }
});

document.addEventListener('input', e => {
  const f = e.target.closest('[data-field]');
  if (!f || !wiz) return;
  const [obj, key] = f.dataset.field.split('.');
  if (key === 'capacity' || key === 'podMl') {
    const n = parseFloat(f.value);
    const ok = key === 'capacity' ? n >= 50 && n <= 200000 : n >= 0.3 && n <= 30;
    if (!ok) return;
    wiz.vape[key] = key === 'capacity' ? Math.round(n) : Math.round(n * 10) / 10;
    const hint = document.getElementById('podHint');
    if (hint) hint.textContent = `That's roughly ${capacityPuffs(wiz.vape).toLocaleString()} puffs per fill.`;
    return;
  }
  wiz[obj][key] = f.type === 'range' ? +f.value : f.value;
  if (key === 'guess') document.getElementById('guessOut').textContent = f.value;
  if (key === 'currency' && wiz.vape.strengthGuessed) { applyGuess(wiz.vape); render(); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'scanFile' && e.target.files[0]) { runScan(e.target.files[0]); e.target.value = ''; return; }
  if (e.target.id !== 'restoreFile' || !e.target.files[0]) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const s = JSON.parse(reader.result);
      if (!s || !Array.isArray(s.puffs) || !s.vape) throw new Error('not a backup');
      if (!confirm(`Restore this backup with ${s.puffs.length.toLocaleString()} puffs? It replaces what's on this phone.`)) return;
      localStorage.setItem(KEY, JSON.stringify(s));
      state = load(); countsCache = null; applyTheme(); render();
      toast('Backup restored.');
    } catch (err) { toast("That file isn't a Serial Vapist backup."); }
  };
  reader.readAsText(e.target.files[0]);
  e.target.value = '';
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sos) closeSOS(); });

/* ---------- live clock ---------- */
function tick() {
  const now = Date.now();
  document.querySelectorAll('[data-since]').forEach(el => {
    const ts = +el.dataset.since;
    if (ts) el.textContent = fmtSince(now - ts);
  });
}
setInterval(() => {
  // a new day started while the app was open: redraw everything
  if (todayKey() !== lastRenderedDay && !breathT0 && route() !== 'setup') render();
  else tick();
}, 1000);

window.addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
applyTheme();
render();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
})();
