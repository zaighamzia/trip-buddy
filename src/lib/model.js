// The trip data model and everything that derives from it.
import { PACKING, TASKS, BUDGET_CATS } from './templates.js';

export const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- dates (plain yyyy-mm-dd strings, local to wherever you are) ----------
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = x => String(x).padStart(2, '0');
export const iso = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const utc = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
export const addDays = (s, k) => { const d = utc(s); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
export const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const fmtDay = s => (s ? (d => DOW[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()])(utc(s)) : '');
export const fmtShort = s => (s ? (d => d.getUTCDate() + ' ' + MON[d.getUTCMonth()])(utc(s)) : '');
export const fmtLong = s => (s ? (d => d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear())(utc(s)) : '');
export const fmtRange = (a, b) => (a && b ? (a.slice(0, 7) === b.slice(0, 7) ? utc(a).getUTCDate() + '–' + fmtShort(b) : fmtShort(a) + ' – ' + fmtShort(b)) + ' ' + b.slice(0, 4) : '');
export const dateRange = (a, b) => { const out = []; if (!a || !b || b < a) return out; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; };
export const timeOf = s => (String(s || '').match(/\d{1,2}:\d{2}/) || [''])[0];
export const nowHM = (d = new Date()) => pad(d.getHours()) + ':' + pad(d.getMinutes());

// ---------- trip shape ----------
export function tripDates(t) {
  const starts = t.legs.map(l => l.start).filter(Boolean).sort();
  const ends = t.legs.map(l => l.end).filter(Boolean).sort();
  return { start: starts[0] || '', end: ends[ends.length - 1] || '' };
}
export function phase(t, today = iso()) {
  const { start, end } = tripDates(t);
  if (!start) return 'draft';
  if (today < start) return 'before';
  if (today > end) return 'after';
  return 'during';
}
export const legOn = (t, d) => t.legs.find(l => l.start <= d && d <= l.end) || null;
export const payers = t => t.travellers.filter(p => p.pays);

export function context(t) {
  const { start, end } = tripDates(t);
  const nights = Math.max(1, diffDays(start || iso(), end || start || iso()));
  const w = t.legs.map(l => l.weather).filter(Boolean);
  const tmax = w.length ? Math.max(...w.map(x => x.tmax)) : null;
  const tmin = w.length ? Math.min(...w.map(x => x.tmin)) : null;
  const clim = new Set(t.profile.climate || []);
  const acts = new Set(t.profile.activities || []);
  const trans = new Set(t.profile.transport || []);
  return {
    nights,
    adults: t.travellers.filter(p => p.kind === 'adult').length || 1,
    kids: t.travellers.some(p => p.kind === 'child'),
    infants: t.travellers.some(p => p.kind === 'infant'),
    payers: payers(t).length,
    hot: clim.has('hot') || (tmax != null && tmax >= 27),
    cool: clim.has('cool') || (tmin != null && tmin < 15 && tmin >= 5),
    cold: clim.has('cold') || (tmin != null && tmin < 5),
    rainy: clim.has('rainy') || w.some(x => x.rainy),
    international: t.profile.international !== false,
    flying: trans.has('flight'),
    longFlight: !!t.profile.longFlight,
    food: t.profile.food,
    has: k => acts.has(k) || trans.has(k),
  };
}

// ---------- generators: the planner builds the buddy from these ----------
export function genDays(t, keep = []) {
  const { start, end } = tripDates(t);
  const old = Object.fromEntries(keep.map(d => [d.date, d]));
  const c = context(t);
  return dateRange(start, end).map((date, i, all) => {
    if (old[date]) return old[date];
    const leg = legOn(t, date);
    const items = [];
    const prev = i > 0 ? legOn(t, all[i - 1]) : null;
    if (i === 0) items.push({ id: uid('i'), time: '', title: 'Travel to ' + (leg?.place || 'destination'), kind: c.flying ? 'flight' : 'transport' });
    else if (leg && prev && prev.id !== leg.id) items.push({ id: uid('i'), time: '', title: 'Travel from ' + prev.place + ' to ' + leg.place, kind: 'transport' });
    if (i === all.length - 1 && all.length > 1) items.push({ id: uid('i'), time: '', title: 'Travel home', kind: c.flying ? 'flight' : 'transport' });
    if (t.profile.naps && i > 0 && i < all.length - 1) items.push({ id: uid('i'), time: '14:00', end: '16:00', title: 'Nap and rest', kind: 'rest' });
    return { date, title: '', note: '', items };
  });
}

export function genPacking(t) {
  const c = context(t);
  const people = t.travellers;
  const out = [];
  for (const r of PACKING) {
    if (r.when && !r.when(c)) continue;
    const q = r.qty ? r.qty(c) : 1;
    if (!q) continue;
    const owners = r.who === 'shared' ? [null] : people.filter(p => r.who === 'each' || p.kind === r.who);
    for (const p of owners) out.push({ id: uid('p'), name: r.name, cat: r.cat, qty: q, who: p ? p.id : 'shared', packed: false, toBuy: false });
  }
  return out;
}

export function genTasks(t) {
  const c = context(t);
  const { start, end } = tripDates(t);
  if (!start) return [];
  return TASKS.filter(x => !x.when || x.when(c)).map(x => {
    let due;
    if (typeof x.due === 'number') due = addDays(start, x.due);
    else if (x.due === 'end') due = end;
    else due = addDays(end, +x.due.split('+')[1]);
    return { id: uid('t'), title: x.title, due, done: false, note: '', phase: x.phase || 'before' };
  });
}

export function genBudget(total) {
  return BUDGET_CATS.map(([name, share]) => ({ name, planned: total ? Math.round(total * share) : 0 }));
}

export function genBookings(t) {
  const c = context(t);
  const out = [];
  const legs = [...t.legs].sort((a, b) => (a.start < b.start ? -1 : 1));
  if (!legs.length) return out;
  if (c.flying) out.push({ id: uid('b'), type: 'flight', title: 'Flight to ' + legs[0].place, status: 'to-book', start: legs[0].start, from: t.home || '', to: legs[0].place });
  legs.forEach((l, i) => {
    if (i > 0) out.push({ id: uid('b'), type: 'transport', title: legs[i - 1].place + ' to ' + l.place, status: 'to-book', start: l.start, from: legs[i - 1].place, to: l.place });
    out.push({ id: uid('b'), type: 'stay', title: 'Stay in ' + l.place, status: 'to-book', start: l.start, end: l.end, to: l.place });
  });
  const last = legs[legs.length - 1];
  if (c.flying) out.push({ id: uid('b'), type: 'flight', title: 'Flight home from ' + last.place, status: 'to-book', start: last.end, from: last.place, to: t.home || '' });
  if (c.international) out.push({ id: uid('b'), type: 'insurance', title: 'Travel insurance', status: 'to-book', start: legs[0].start, end: last.end });
  return out;
}

export function newTrip(input) {
  const t = {
    id: uid('trip-'), v: 1, createdAt: Date.now(), updatedAt: Date.now(),
    name: input.name || input.legs.map(l => l.place).filter(Boolean).join(' & ') || 'New trip',
    home: input.home || '', homeCurrency: input.homeCurrency || 'USD',
    currencies: input.currencies || [], rates: input.rates || {}, ratesAt: input.ratesAt || null,
    travellers: input.travellers, legs: input.legs, profile: input.profile,
    days: [], places: [], bookings: [], expenses: [], packing: [], tasks: [], shopping: [], docs: [], contacts: [], notes: '',
    budget: { total: input.budget || 0, categories: genBudget(input.budget || 0) },
  };
  t.days = genDays(t);
  t.packing = genPacking(t);
  t.tasks = genTasks(t);
  t.bookings = genBookings(t);
  return t;
}

// ---------- money ----------
// rates[c] = units of currency c per 1 unit of the home currency.
export const rateOf = (t, c) => (!c || c === t.homeCurrency ? 1 : Number(t.rates?.[c]) || 0);
export const toHome = (t, amount, c) => { const r = rateOf(t, c); return r ? (Number(amount) || 0) / r : 0; };
export function money(amount, cur, opts = {}) {
  const v = Number(amount) || 0;
  const zero = ['JPY', 'KRW', 'IDR', 'PKR', 'LKR', 'INR', 'VND'].includes(cur);
  const three = ['OMR', 'BHD', 'KWD', 'JOD'].includes(cur);
  const dec = opts.round ? 0 : zero ? 0 : three ? (Math.abs(v) < 1000 ? 2 : 0) : Math.abs(v) >= 1000 || v % 1 === 0 ? 0 : 2;
  return (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('en-GB', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + ' ' + (cur || '');
}
export const tripCurrencies = t => [t.homeCurrency, ...(t.currencies || []).filter(c => c && c !== t.homeCurrency)];

export function budgetSummary(t, today = iso()) {
  const cats = t.budget.categories.map(c => ({ ...c, spent: 0 }));
  const other = () => cats.find(c => c.name === 'Other') || cats[cats.length - 1];
  let spent = 0, todaySpent = 0, before = 0;
  const { start, end } = tripDates(t);
  for (const e of t.expenses) {
    if (e.settle) continue; // paying a friend back is not spending
    const h = toHome(t, e.amount, e.currency);
    spent += h;
    if (start && e.date < start) before += h;
    if (e.date === today) todaySpent += h;
    (cats.find(c => c.name === e.category) || other()).spent += h;
  }
  // booked costs that have no expense yet count as committed
  const committed = t.bookings.filter(b => (b.status === 'booked') && Number(b.cost) && !b.expenseId).reduce((a, b) => a + toHome(t, b.cost, b.currency), 0);
  const planned = cats.reduce((a, c) => a + (Number(c.planned) || 0), 0);
  const total = Number(t.budget.total) || planned;
  const days = start && end ? diffDays(start, end) + 1 : 1;
  const dayCats = ['Food & drinks', 'Transport', 'Shopping', 'Other', 'Activities & tickets'];
  const daily = cats.filter(c => dayCats.includes(c.name)).reduce((a, c) => a + Math.max(0, (Number(c.planned) || 0)), 0) / days;
  return { cats, spent, before, todaySpent, committed, planned, total, left: total - spent - committed, daily, days };
}

// Who owes whom, in the home currency. Splits default to everyone who pays.
export function balances(t) {
  const bal = Object.fromEntries(t.travellers.map(p => [p.id, 0]));
  for (const e of t.expenses) {
    if (!e.paidBy || e.split?.mode === 'none') continue;
    const amt = toHome(t, e.amount, e.currency);
    const among = (e.split?.among?.length ? e.split.among : payers(t).map(p => p.id)).filter(id => id in bal);
    if (!among.length) continue;
    bal[e.paidBy] = (bal[e.paidBy] || 0) + amt;
    if (e.split?.mode === 'shares') {
      const tot = among.reduce((a, id) => a + (Number(e.split.shares?.[id]) || 0), 0) || 1;
      for (const id of among) bal[id] -= amt * (Number(e.split.shares?.[id]) || 0) / tot;
    } else for (const id of among) bal[id] -= amt / among.length;
  }
  return bal;
}
export function settleUp(bal) {
  const debt = Object.entries(bal).map(([id, v]) => ({ id, v: Math.round(v * 100) / 100 })).filter(x => Math.abs(x.v) >= 0.01);
  const cred = debt.filter(x => x.v > 0).sort((a, b) => b.v - a.v);
  const debs = debt.filter(x => x.v < 0).sort((a, b) => a.v - b.v);
  const out = [];
  let i = 0, j = 0;
  while (i < debs.length && j < cred.length) {
    const pay = Math.min(-debs[i].v, cred[j].v);
    out.push({ from: debs[i].id, to: cred[j].id, amount: pay });
    debs[i].v += pay; cred[j].v -= pay;
    if (Math.abs(debs[i].v) < 0.01) i++;
    if (Math.abs(cred[j].v) < 0.01) j++;
  }
  return out;
}

// ---------- the buddy's view of "now" ----------
export function upcoming(t, now = new Date(), n = 3) {
  const today = iso(now), hm = nowHM(now);
  const out = [];
  for (const d of t.days) {
    if (d.date < today) continue;
    const items = [...d.items].sort((a, b) => ((a.time || '99') < (b.time || '99') ? -1 : 1));
    for (const it of items) {
      if (d.date === today && it.time && (it.end || it.time) < hm) continue;
      out.push({ ...it, date: d.date });
      if (out.length >= n) return out;
    }
  }
  return out;
}
export function currentItem(t, now = new Date()) {
  const today = iso(now), hm = nowHM(now);
  const d = t.days.find(x => x.date === today);
  return d?.items.find(it => it.time && it.end && it.time <= hm && hm < it.end) || null;
}
export function stayFor(t, d) {
  const stays = t.bookings.filter(b => b.type === 'stay' && b.start && b.end && b.status !== 'idea');
  const tonight = stays.find(b => b.start <= d && d < b.end);
  if (tonight) return { b: tonight, tonight: true };
  const next = stays.filter(b => b.start > d).sort((a, b) => (a.start < b.start ? -1 : 1))[0];
  return next ? { b: next, tonight: false } : null;
}
export function nextTravel(t, now = new Date()) {
  const today = iso(now), hm = nowHM(now);
  return t.bookings
    .filter(b => ['flight', 'transport', 'car'].includes(b.type) && b.start && b.status !== 'idea')
    .filter(b => b.start > today || (b.start === today && (!b.time || b.time >= hm)))
    .sort((a, b) => ((a.start + (a.time || '')) < (b.start + (b.time || '')) ? -1 : 1))[0] || null;
}
export const mapUrl = q => (q ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) : '');
export const mask = s => (s && s.length > 5 ? s.slice(0, 2) + '•••••' + s.slice(-3) : s || '');
export const isUrl = u => typeof u === 'string' && /^https:\/\//.test(u);

// Planning progress for the plan board.
export function progress(t) {
  const b = t.bookings.filter(x => x.status !== 'idea');
  const done = b.filter(x => x.status === 'booked' || x.status === 'paid').length;
  const tasks = t.tasks.filter(x => x.phase === 'before');
  return {
    bookings: [done, b.length],
    packing: [t.packing.filter(x => x.packed).length, t.packing.length],
    tasks: [tasks.filter(x => x.done).length, tasks.length],
    days: [t.days.filter(d => d.items.some(i => i.kind !== 'rest' && !/^Travel/.test(i.title))).length, t.days.length],
    shopping: [t.shopping.filter(x => x.bought).length, t.shopping.length],
    docs: [t.docs.length, t.travellers.length],
    places: [t.places.length, t.places.length],
  };
}
