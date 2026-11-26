// The planner: a board of sections that together build the trip the buddy uses.
import { useState } from 'react';
import { Icon, go, Chips, Field, Sheet, Bar, Empty, Copy, Ext, useToast } from '../ui.jsx';
import {
  uid, iso, addDays, diffDays, fmtDay, fmtShort, fmtRange, timeOf, tripDates, legOn, progress, budgetSummary, money,
  genDays, genPacking, genTasks, genBudget, mapUrl, mask, tripCurrencies, phase,
} from '../lib/model.js';
import { ACTIVITIES, PACES, FOOD, TRANSPORT, CURRENCIES, PACK_CATS, BOOKING_STATUS, BOOKING_TYPES, ITEM_KINDS, DOC_TYPES, emergencyFor } from '../lib/templates.js';
import { geocode, weatherFor, fetchRates } from '../lib/online.js';
import { askJSON } from '../lib/ai.js';
import {
  up, putIn, dropFrom, nameOf, person, label, TYPE_ICON, KIND_ICON, EditSheet, ExpenseSheet, saveBooking, weatherText, docWarning,
  bookingFields, itemFields, placeFields, docFields, contactFields, taskFields, packFields, shopFields, PLACE_KINDS, daysTo,
} from './shared.jsx';

export const SECTIONS = [
  { key: 'basics', title: 'Trip details', icon: 'edit' },
  { key: 'itinerary', title: 'Day by day', icon: 'cal' },
  { key: 'places', title: 'Places to go', icon: 'pin' },
  { key: 'bookings', title: 'Bookings', icon: 'ticket' },
  { key: 'budget', title: 'Budget', icon: 'wallet' },
  { key: 'packing', title: 'Packing', icon: 'bag' },
  { key: 'checklist', title: 'Checklist', icon: 'check' },
  { key: 'shopping', title: 'Shopping', icon: 'cart' },
  { key: 'documents', title: 'Documents', icon: 'id' },
];

export const Amt = ({ v, c, warn }) => { const m = money(v, c, { round: true }); const i = m.lastIndexOf(' '); return <b className={warn ? 'warnt' : ''}>{m.slice(0, i)}<small> {m.slice(i + 1)}</small></b>; };
const plural = (k, one, many) => k + ' ' + (k === 1 ? one : many || one + 's');
export const dueText = d => {
  if (!d) return '';
  const k = daysTo(d);
  if (k === 0) return 'Today';
  if (k === 1) return 'Tomorrow';
  if (k < 0) return plural(-k, 'day') + ' late';
  if (k < 14) return 'In ' + k + ' days';
  return fmtShort(d);
};
const byDue = (a, b) => ((a.due || '9') < (b.due || '9') ? -1 : 1);
export const sortItems = items => [...items].sort((a, b) => ((a.time || '99:99') < (b.time || '99:99') ? -1 : (a.time || '99:99') > (b.time || '99:99') ? 1 : 0));

// ---------- the board ----------
export function PlanBoard({ st, trip }) {
  const pr = progress(trip);
  const bs = budgetSummary(trip);
  const today = iso();
  const open = trip.tasks.filter(t => !t.done && t.phase === 'before').sort(byDue);
  const overdue = open.filter(t => t.due && t.due < today).length;
  const nextBook = trip.bookings.find(b => b.status === 'to-book');
  const warnDocs = trip.docs.filter(d => docWarning(trip, d)).length;
  const toBuy = trip.packing.filter(x => x.toBuy).length + trip.shopping.filter(x => !x.bought).length;
  const info = {
    basics: [plural(trip.legs.length, 'stop') + ' · ' + plural(trip.travellers.length, 'traveller'), null],
    itinerary: [pr.days[0] + ' of ' + plural(pr.days[1], 'day') + ' planned', pr.days],
    places: [trip.places.length ? plural(trip.places.length, 'place') + ' saved' : 'Save ideas, then add them to days', null],
    bookings: [pr.bookings[0] + ' of ' + pr.bookings[1] + ' booked', pr.bookings, nextBook ? 'Next: ' + nextBook.title : ''],
    budget: [bs.total ? money(bs.spent + bs.committed, trip.homeCurrency, { round: true }) + ' of ' + money(bs.total, trip.homeCurrency, { round: true }) : 'Set a budget', bs.total ? [bs.spent + bs.committed, bs.total] : null],
    packing: [pr.packing[0] + ' of ' + pr.packing[1] + ' packed', pr.packing],
    checklist: [pr.tasks[0] + ' of ' + pr.tasks[1] + ' done', pr.tasks, overdue ? plural(overdue, 'task') + ' overdue' : ''],
    shopping: [toBuy ? plural(toBuy, 'thing') + ' to buy' : 'Nothing to buy yet', null],
    documents: [trip.docs.length ? plural(trip.docs.length, 'document') : 'Passports, visas, insurance', null, warnDocs ? plural(warnDocs, 'document') + ' need attention' : ''],
  };
  const base = 'trip/' + trip.id;
  return (
    <main className="wrap stack">
      <section className="card stops">
        {trip.legs.map(l => (
          <div key={l.id} className="stop">
            <Icon n="pin" s={18} />
            <div className="grow">
              <p className="strong">{l.place}{l.country && l.country !== l.place ? ', ' + l.country : ''}</p>
              <p className="muted small">{fmtRange(l.start, l.end)}{l.weather ? ' · ' + weatherText(l.weather) : ''}</p>
            </div>
          </div>
        ))}
      </section>

      {open.length > 0 && phase(trip) !== 'after' && (
        <section className="card">
          <div className="row between"><h2>Next to do</h2><button className="lnkbtn" onClick={() => go(base + '/plan/checklist')}>All tasks</button></div>
          <ul className="checks">{open.slice(0, 4).map(t => <TaskRow key={t.id} trip={trip} t={t} />)}</ul>
        </section>
      )}

      <div className="board">
        {SECTIONS.map(s => {
          const [stat, ratio, note] = info[s.key];
          return (
            <button key={s.key} className="tile" onClick={() => go(base + '/plan/' + s.key)}>
              <span className="tileicon"><Icon n={s.icon} s={20} /></span>
              <b>{s.title}</b>
              <span className="muted small">{stat}</span>
              {ratio && <Bar value={ratio[0]} max={ratio[1]} warn={s.key === 'budget'} />}
              {note && <span className={'small ' + (/overdue|attention/.test(note) ? 'warnt' : 'muted')}>{note}</span>}
            </button>
          );
        })}
      </div>
      <button className="btn pri wide" onClick={() => go(base + '/buddy')}><Icon n="sun" s={18} />Open the travel buddy</button>
      <p className="muted small center">The buddy is what you use on the trip: today's plan, tonight's stay, tickets, money and a chat, even offline.</p>
    </main>
  );
}

export function PlanSection({ st, trip, section }) {
  const C = { basics: Basics, itinerary: Itinerary, places: Places, bookings: Bookings, budget: Budget, packing: Packing, checklist: Checklist, shopping: Shopping, documents: Documents }[section];
  return <main className="wrap stack">{C ? <C st={st} trip={trip} /> : null}</main>;
}

// ---------- trip details ----------
function Basics({ st, trip }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const u = fn => up(trip, fn);
  const setLeg = (id, p) => u(d => { Object.assign(d.legs.find(l => l.id === id), p); });
  const setPerson = (id, p) => u(d => { Object.assign(d.travellers.find(x => x.id === id), p); });
  const setProfile = p => u(d => { d.profile = { ...d.profile, ...p }; });
  const { start, end } = tripDates(trip);
  const dropped = trip.days.filter(d => (d.date < start || d.date > end) && d.items.some(i => i.kind !== 'rest' && !/^Travel/.test(i.title)));
  const bad = trip.legs.some(l => !l.place || !l.start || !l.end || l.end < l.start);

  async function refresh() {
    setBusy('Updating…');
    const online = navigator.onLine !== false;
    const t = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
    const geo = {};
    if (online) await Promise.all(trip.legs.map(async l => {
      try {
        const g = l.geoFor === l.place && l.lat ? { lat: l.lat, lon: l.lon, cc: l.cc, country: l.country } : await t(geocode(l.place), 6000);
        if (!g) return;
        const w = await t(weatherFor(g.lat, g.lon, l.start, l.end), 7000).catch(() => null);
        geo[l.id] = { lat: g.lat, lon: g.lon, cc: g.cc, country: g.country, geoFor: l.place, ...(w ? { weather: w } : {}) };
      } catch {}
    }));
    let rates = null;
    if (online && trip.currencies.length) rates = await t(fetchRates(trip.homeCurrency, trip.currencies), 6000).catch(() => null);
    u(d => {
      d.legs.forEach(l => Object.assign(l, geo[l.id] || {}));
      d.days = genDays(d, d.days);
      const have = new Set(d.packing.map(x => x.name + '|' + x.who));
      for (const x of genPacking(d)) if (!have.has(x.name + '|' + x.who)) d.packing.push(x);
      const tasks = Object.fromEntries(d.tasks.map(x => [x.title, x]));
      for (const x of genTasks(d)) { const old = tasks[x.title]; if (!old) d.tasks.push(x); else if (!old.done) old.due = x.due; }
      for (const l of d.legs) if (!d.bookings.some(b => b.type === 'stay' && (b.legId === l.id || b.to === l.place))) d.bookings.push({ id: uid('b'), type: 'stay', title: 'Stay in ' + l.place, status: 'to-book', start: l.start, end: l.end, to: l.place, legId: l.id });
      if (rates) { d.rates = { ...d.rates, ...rates.rates }; d.ratesAt = rates.at; }
    });
    setBusy('');
    toast(online ? 'Plan updated' : 'Plan updated. Weather and rates need internet.');
  }

  return (
    <>
      <section className="card">
        <h2>Name</h2>
        <Field label="Trip name"><input value={trip.name} onChange={e => u(d => { d.name = e.target.value; })} /></Field>
        <Field label="Travelling from"><input value={trip.home} onChange={e => u(d => { d.home = e.target.value; })} /></Field>
      </section>

      <section className="card">
        <h2>Where and when</h2>
        {trip.legs.map((l, i) => (
          <div key={l.id} className="subcard">
            <div className="row between"><span className="strong">Stop {i + 1}</span>
              {trip.legs.length > 1 && <button className="iconbtn sm" aria-label={'Remove ' + l.place} onClick={() => u(d => { d.legs = d.legs.filter(x => x.id !== l.id); })}><Icon n="trash" s={16} /></button>}
            </div>
            <Field label="Place"><input value={l.place} onChange={e => setLeg(l.id, { place: e.target.value })} /></Field>
            <div className="grid2">
              <Field label="From"><input type="date" value={l.start} onChange={e => setLeg(l.id, { start: e.target.value })} /></Field>
              <Field label="To"><input type="date" value={l.end} min={l.start} onChange={e => setLeg(l.id, { end: e.target.value })} /></Field>
            </div>
          </div>
        ))}
        <button className="ghostbtn" onClick={() => u(d => { const last = d.legs[d.legs.length - 1]; d.legs.push({ id: uid('l'), place: '', start: last?.end || '', end: last?.end || '' }); })}><Icon n="plus" s={16} />Add a stop</button>
      </section>

      <section className="card">
        <h2>Who is going</h2>
        {trip.travellers.map(p => (
          <div key={p.id} className="subcard">
            <div className="row gap">
              <input className="grow" value={p.name} onChange={e => setPerson(p.id, { name: e.target.value })} aria-label="Name" />
              {trip.travellers.length > 1 && <button className="iconbtn sm" aria-label={'Remove ' + p.name} onClick={() => {
                if (trip.expenses.some(e => e.paidBy === p.id)) return toast(p.name + ' paid for something. Change those expenses first.');
                u(d => { d.travellers = d.travellers.filter(x => x.id !== p.id); d.packing = d.packing.filter(x => x.who !== p.id); });
              }}><Icon n="trash" s={16} /></button>}
            </div>
            <Chips small value={p.kind} options={[['adult', 'Adult'], ['child', 'Child 2–12'], ['infant', 'Baby under 2']]} onChange={k => setPerson(p.id, { kind: k, pays: k === 'adult' ? p.pays : false })} />
            {p.kind === 'adult' && <label className="toggle"><input type="checkbox" checked={!!p.pays} onChange={e => setPerson(p.id, { pays: e.target.checked })} /><span>Shares the costs</span></label>}
          </div>
        ))}
        <button className="ghostbtn" onClick={() => u(d => { d.travellers.push({ id: uid('u'), name: 'Traveller ' + (d.travellers.length + 1), kind: 'adult', pays: true }); })}><Icon n="plus" s={16} />Add a traveller</button>
      </section>

      <section className="card">
        <h2>Style</h2>
        <div className="field"><span className="flabel">What you'll do</span><Chips multi small value={trip.profile.activities || []} options={ACTIVITIES} onChange={v => setProfile({ activities: v })} /></div>
        <div className="field"><span className="flabel">Pace</span><Chips small value={trip.profile.pace} options={PACES} onChange={v => setProfile({ pace: v })} /></div>
        <div className="field"><span className="flabel">Getting around</span><Chips multi small value={trip.profile.transport || []} options={TRANSPORT} onChange={v => setProfile({ transport: v })} /></div>
        <div className="field"><span className="flabel">Food</span><Chips small value={trip.profile.food} options={FOOD} onChange={v => setProfile({ food: v })} /></div>
        <label className="toggle"><input type="checkbox" checked={trip.profile.international !== false} onChange={e => setProfile({ international: e.target.checked })} /><span>Going abroad</span></label>
        <label className="toggle"><input type="checkbox" checked={!!trip.profile.longFlight} onChange={e => setProfile({ longFlight: e.target.checked })} /><span>A flight over 5 hours</span></label>
        {trip.travellers.some(p => p.kind !== 'adult') && <label className="toggle"><input type="checkbox" checked={!!trip.profile.naps} onChange={e => setProfile({ naps: e.target.checked })} /><span>Keep an afternoon nap every day</span></label>}
      </section>

      <section className="card">
        <h2>Money</h2>
        <Field label="Home currency"><select value={trip.homeCurrency} onChange={e => u(d => { d.homeCurrency = e.target.value; d.currencies = d.currencies.filter(c => c !== e.target.value); d.rates = {}; })}>{CURRENCIES.map(c => <option key={c}>{c}</option>)}</select></Field>
        <div className="field"><span className="flabel">Currencies you'll spend</span><Chips multi small value={trip.currencies} options={CURRENCIES.filter(c => c !== trip.homeCurrency).map(c => [c, c])} onChange={v => u(d => { d.currencies = v; })} /></div>
        <p className="muted small">Exchange rates and the budget are in <button className="lnkbtn" onClick={() => go('trip/' + trip.id + '/plan/budget')}>Budget</button>.</p>
      </section>

      <section className="card accent">
        <h2>Update the plan</h2>
        <p className="muted small">Changed the places, dates, people or style? This adds the days, packing items, tasks and bookings that are now missing, and checks the weather again. Nothing you added yourself is removed.</p>
        {dropped.length > 0 && <p className="warn">{plural(dropped.length, 'day')} with plans ({dropped.map(d => fmtShort(d.date)).join(', ')}) fall outside the new dates and will be removed.</p>}
        {bad && <p className="warn">Every stop needs a place and dates, ending on or after it starts.</p>}
        <button className="btn pri" disabled={!!busy || bad} onClick={refresh}><Icon n="spark" s={18} />{busy || 'Update the plan'}</button>
      </section>
    </>
  );
}

// ---------- day by day ----------
export function saveItem(trip, fromDate, v) {
  const { date, isNew, ...item } = v;
  item.cost = item.cost === '' ? '' : item.cost;
  up(trip, d => {
    const from = d.days.find(x => x.date === fromDate);
    if (from) from.items = from.items.filter(x => x.id !== item.id);
    const to = d.days.find(x => x.date === (date || fromDate)) || from;
    if (to) to.items.push(item);
  });
}
export const deleteItem = (trip, date, id) => up(trip, d => { const day = d.days.find(x => x.date === date); if (day) day.items = day.items.filter(x => x.id !== id); });
export const newItem = (trip, date) => ({ id: uid('i'), date, title: '', kind: 'activity', time: '', end: '', place: '', note: '', currency: trip.currencies?.[0] || trip.homeCurrency, isNew: true });

export function ItemRow({ trip, it, onClick, now }) {
  return (
    <li className={'item k-' + (it.kind || 'activity') + (now ? ' now' : '')}>
      <button className="itembtn" onClick={onClick}>
        <span className="itime">{it.time || '—'}{it.end ? <small>{it.end}</small> : null}</span>
        <span className="iicon"><Icon n={KIND_ICON[it.kind] || 'star'} s={16} /></span>
        <span className="ibody">
          <span className="ititle">{it.title || 'Untitled'}</span>
          {(it.place || it.note) && <span className="muted small">{[it.place, it.note].filter(Boolean).join(' · ')}</span>}
        </span>
        {Number(it.cost) > 0 && <span className="small muted nowrap">{money(it.cost, it.currency || trip.homeCurrency, { round: true })}</span>}
      </button>
      {it.place && <a className="iconbtn sm" href={mapUrl(it.place)} target="_blank" rel="noopener noreferrer" aria-label={'Map for ' + it.title}><Icon n="map" s={16} /></a>}
    </li>
  );
}

function Itinerary({ st, trip }) {
  const toast = useToast();
  const [edit, setEdit] = useState(null);
  const [dayEdit, setDayEdit] = useState(null);
  const [drafting, setDrafting] = useState('');
  const key = st.settings.apiKey;
  const today = iso();
  if (!trip.days.length) return <Empty title="No days yet">Add dates in Trip details, then tap Update the plan.</Empty>;

  async function draft(day) {
    setDrafting(day.date);
    try {
      const leg = legOn(trip, day.date);
      const ideas = trip.places.filter(p => p.leg === leg?.id && !p.date).map(p => p.name + (p.must ? ' (must do)' : ''));
      const who = trip.travellers.map(p => p.kind).join(', ');
      const prompt = `You are planning one day of a trip. Suggest a realistic plan for ${fmtDay(day.date)} in ${leg?.place || 'the destination'}${leg?.country ? ', ' + leg.country : ''}.
Travellers: ${who}. Pace: ${trip.profile.pace}. Interests: ${(trip.profile.activities || []).join(', ')}. Food: ${trip.profile.food}. Getting around: ${(trip.profile.transport || []).join(', ')}.
${trip.profile.naps ? 'Keep 14:00 to 16:00 free for a nap.' : ''} ${leg?.weather ? 'Typical weather: ' + weatherText(leg.weather) + '.' : ''}
Already planned that day (keep these and plan around them): ${JSON.stringify(day.items.map(i => ({ time: i.time, end: i.end, title: i.title })))}.
Saved ideas for this stop you may use: ${JSON.stringify(ideas)}.
Return a JSON array of 2 to ${trip.profile.pace === 'packed' ? 6 : trip.profile.pace === 'relaxed' ? 3 : 4} NEW items, each {"time":"HH:MM","end":"HH:MM","title":"short title","kind":"activity|meal|transport|rest","place":"place name and area, good for a map search","note":"one short practical tip"}. Use real, well-known places. Keep travel between them short.`;
      const items = await askJSON({ apiKey: key, model: st.settings.model, prompt });
      if (!Array.isArray(items)) throw new Error('Claude replied in an unexpected format. Try again.');
      const kinds = ITEM_KINDS.map(k => k[0]);
      up(trip, d => {
        const dd = d.days.find(x => x.date === day.date);
        for (const it of items.slice(0, 8)) dd.items.push({ id: uid('i'), time: timeOf(it.time), end: timeOf(it.end), title: String(it.title || '').slice(0, 120), kind: kinds.includes(it.kind) ? it.kind : 'activity', place: String(it.place || '').slice(0, 160), note: String(it.note || '').slice(0, 300) });
      });
      toast('Added ' + Math.min(items.length, 8) + ' ideas. Change anything you like.');
    } catch (e) { toast(e.message); } finally { setDrafting(''); }
  }

  return (
    <>
      {!key && <p className="muted small">Tip: add your Claude key in Settings and each day gets a Draft with Claude button.</p>}
      {trip.days.map((d, i) => {
        const leg = legOn(trip, d.date);
        return (
          <section key={d.date} className={'card day' + (d.date === today ? ' today' : '')}>
            <div className="dayhead">
              <div><span className="eyebrow">Day {i + 1}{leg ? ' · ' + leg.place : ''}{d.date === today ? ' · Today' : ''}</span><h2>{fmtDay(d.date)}{d.title ? ' · ' + d.title : ''}</h2></div>
              <button className="iconbtn sm" onClick={() => setDayEdit(d)} aria-label={'Edit title and notes for ' + fmtDay(d.date)}><Icon n="edit" s={16} /></button>
            </div>
            {d.note && <p className="muted small prewrap">{d.note}</p>}
            {d.items.length > 0 && <ul className="items">{sortItems(d.items).map(it => <ItemRow key={it.id} trip={trip} it={it} onClick={() => setEdit({ ...it, date: d.date })} />)}</ul>}
            <div className="row gap wrapr">
              <button className="ghostbtn" onClick={() => setEdit(newItem(trip, d.date))}><Icon n="plus" s={16} />Add</button>
              {key && <button className="ghostbtn" disabled={!!drafting} onClick={() => draft(d)}><Icon n="spark" s={16} />{drafting === d.date ? 'Drafting…' : 'Draft with Claude'}</button>}
            </div>
          </section>
        );
      })}
      {edit && <EditSheet title={edit.isNew ? 'Add to ' + fmtDay(edit.date) : 'Edit plan'} fields={itemFields(trip)} initial={edit} trip={trip}
        onSave={v => saveItem(trip, edit.date, v)} onDelete={edit.isNew ? null : () => deleteItem(trip, edit.date, edit.id)} onClose={() => setEdit(null)} />}
      {dayEdit && <EditSheet title={fmtDay(dayEdit.date)} fields={[{ k: 'title', label: 'Title', ph: 'Beach day, Old town…' }, { k: 'note', label: 'Notes', type: 'textarea' }]} initial={dayEdit} trip={trip}
        onSave={v => up(trip, d => { const x = d.days.find(y => y.date === v.date); x.title = v.title; x.note = v.note; })} onClose={() => setDayEdit(null)} />}
    </>
  );
}

// ---------- places ----------
function Places({ st, trip }) {
  const toast = useToast();
  const [edit, setEdit] = useState(null);
  const [toDay, setToDay] = useState(null);
  const [busy, setBusy] = useState('');
  const key = st.settings.apiKey;
  const legs = trip.legs.length ? trip.legs : [{ id: '', place: 'Anywhere' }];

  async function suggest(leg) {
    setBusy(leg.id);
    try {
      const who = trip.travellers.map(p => p.kind).join(', ');
      const have = trip.places.filter(p => p.leg === leg.id).map(p => p.name);
      const prompt = `Suggest 8 places to visit in ${leg.place}${leg.country ? ', ' + leg.country : ''} between ${leg.start} and ${leg.end}.
Travellers: ${who}. Interests: ${(trip.profile.activities || []).join(', ')}. Pace: ${trip.profile.pace}. Food: ${trip.profile.food}. ${leg.weather ? 'Weather: ' + weatherText(leg.weather) + '.' : ''}
Mix sights, food and (if there are children) things for kids. Skip these, already saved: ${JSON.stringify(have)}.
Return a JSON array of {"name":"","kind":"see|eat|kids|shop|pray|other","area":"neighbourhood or address","note":"why it fits and one practical tip, max 25 words"}.`;
      const list = await askJSON({ apiKey: key, model: st.settings.model, prompt });
      if (!Array.isArray(list)) throw new Error('Claude replied in an unexpected format. Try again.');
      const kinds = PLACE_KINDS.map(k => k[0]);
      up(trip, d => { for (const p of list.slice(0, 10)) d.places.push({ id: uid('pl'), name: String(p.name || '').slice(0, 100), kind: kinds.includes(p.kind) ? p.kind : 'see', area: String(p.area || '').slice(0, 140), note: String(p.note || '').slice(0, 300), leg: leg.id, by: 'claude' }); });
      toast('Added ' + Math.min(list.length, 10) + ' suggestions');
    } catch (e) { toast(e.message); } finally { setBusy(''); }
  }

  return (
    <>
      <p className="muted small">Save places you might go, then add them to a day when you decide.</p>
      {legs.map(leg => {
        const list = trip.places.filter(p => (p.leg || '') === leg.id || (!leg.id && !trip.legs.some(l => l.id === p.leg)));
        return (
          <section key={leg.id || 'any'} className="card">
            <div className="row between"><h2>{leg.place}</h2>
              <button className="ghostbtn" onClick={() => setEdit({ id: uid('pl'), name: '', kind: 'see', leg: leg.id, isNew: true })}><Icon n="plus" s={16} />Add</button>
            </div>
            {list.length === 0 && <p className="muted small">Nothing saved yet.</p>}
            <ul className="plist">
              {list.map(p => (
                <li key={p.id} className="pcard">
                  <button className="pmain" onClick={() => setEdit(p)}>
                    <span className="strong">{p.must && <Icon n="star" s={15} />} {p.name}</span>
                    <span className="small muted">{label(PLACE_KINDS, p.kind)}{p.area ? ' · ' + p.area : ''}</span>
                    {p.note && <span className="small">{p.note}</span>}
                  </button>
                  <div className="row gap">
                    <a className="iconbtn sm" href={mapUrl(p.name + ' ' + (p.area || leg.place))} target="_blank" rel="noopener noreferrer" aria-label={'Map for ' + p.name}><Icon n="map" s={16} /></a>
                    {p.date ? <span className="pill sm">{fmtShort(p.date)}</span> : <button className="ghostbtn sm" onClick={() => setToDay(p)}><Icon n="cal" s={15} />Add to a day</button>}
                  </div>
                </li>
              ))}
            </ul>
            {key && leg.id && <button className="ghostbtn" disabled={!!busy} onClick={() => suggest(leg)}><Icon n="spark" s={16} />{busy === leg.id ? 'Thinking…' : 'Suggest places with Claude'}</button>}
          </section>
        );
      })}
      {edit && <EditSheet title={edit.isNew ? 'Save a place' : 'Edit place'} fields={placeFields(trip)} initial={edit} trip={trip}
        onSave={({ isNew, ...v }) => putIn(trip, 'places', v)} onDelete={edit.isNew ? null : () => dropFrom(trip, 'places', edit.id)} onClose={() => setEdit(null)} />}
      {toDay && <ToDaySheet trip={trip} place={toDay} onClose={() => setToDay(null)} />}
    </>
  );
}

function ToDaySheet({ trip, place, onClose }) {
  const toast = useToast();
  const leg = trip.legs.find(l => l.id === place.leg);
  const days = trip.days.filter(d => !leg || (d.date >= leg.start && d.date <= leg.end));
  const [date, setDate] = useState(days[0]?.date || trip.days[0]?.date || '');
  const [time, setTime] = useState('');
  return (
    <Sheet title={'Add ' + place.name + ' to a day'} onClose={onClose} footer={<button className="btn pri grow" disabled={!date} onClick={() => {
      const item = { id: uid('i'), time, title: place.name, kind: place.kind === 'eat' ? 'meal' : 'activity', place: place.name + ', ' + (place.area || leg?.place || ''), note: place.note || '' };
      up(trip, d => { d.days.find(x => x.date === date)?.items.push(item); const p = d.places.find(x => x.id === place.id); p.date = date; p.itemId = item.id; });
      toast('Added to ' + fmtDay(date)); onClose();
    }}><Icon n="check" s={18} />Add</button>}>
      <div className="field"><span className="flabel">Day</span><Chips small value={date} options={days.map(d => [d.date, fmtDay(d.date)])} onChange={setDate} /></div>
      <Field label="Time (optional)"><input type="time" value={time} onChange={e => setTime(e.target.value)} /></Field>
    </Sheet>
  );
}

// ---------- bookings ----------
export function BookingCard({ trip, b, onClick, compact }) {
  const when = b.type === 'stay' ? fmtShort(b.start) + (b.end ? ' – ' + fmtShort(b.end) : '') : [fmtDay(b.start), b.time].filter(Boolean).join(' · ');
  const cancel = b.cancelBy && b.status !== 'idea' ? daysTo(b.cancelBy) : null;
  return (
    <button className={'bcard st-' + b.status} onClick={onClick}>
      <span className="bicon"><Icon n={TYPE_ICON[b.type] || 'star'} s={18} /></span>
      <span className="bbody">
        <span className="ititle">{b.title || label(BOOKING_TYPES, b.type)}</span>
        <span className="small muted">{[when, b.from && b.to ? b.from + ' → ' + b.to : '', b.provider].filter(Boolean).join(' · ')}</span>
        {b.ref && !compact && <span className="small">Ref <b className="mono">{b.ref}</b></span>}
        {cancel != null && cancel >= 0 && cancel <= 14 && <span className="small warnt">Free cancellation ends {cancel === 0 ? 'today' : 'in ' + plural(cancel, 'day')}</span>}
      </span>
      <span className="bside">
        <span className={'pill sm s-' + b.status}>{label(BOOKING_STATUS, b.status)}</span>
        {Number(b.cost) > 0 && <span className="small muted nowrap">{money(b.cost, b.currency || trip.homeCurrency, { round: true })}</span>}
      </span>
    </button>
  );
}

function Bookings({ st, trip }) {
  const [edit, setEdit] = useState(null);
  const groups = [['to-book', 'To book'], ['booked', 'Booked, not paid'], ['paid', 'Booked and paid'], ['idea', 'Ideas']];
  const sorted = [...trip.bookings].sort((a, b) => ((a.start || '9') + (a.time || '') < (b.start || '9') + (b.time || '') ? -1 : 1));
  return (
    <>
      <button className="btn pri" onClick={() => setEdit({ id: uid('b'), type: 'activity', title: '', status: 'to-book', currency: trip.currencies?.[0] || trip.homeCurrency, files: [], isNew: true })}><Icon n="plus" s={18} />Add a booking</button>
      {groups.map(([s, title]) => {
        const list = sorted.filter(b => b.status === s);
        if (!list.length) return null;
        return (
          <section key={s} className="stack sm">
            <h2 className="sechead">{title} <span className="muted">{list.length}</span></h2>
            {list.map(b => <BookingCard key={b.id} trip={trip} b={b} onClick={() => setEdit(b)} />)}
          </section>
        );
      })}
      {!trip.bookings.length && <Empty title="No bookings yet">Flights, stays, transfers, tickets and insurance go here, with references and files you can open offline.</Empty>}
      <p className="muted small">When a booking is marked Paid with a cost, it's added to your expenses automatically.</p>
      {edit && <EditSheet title={edit.isNew ? 'Add a booking' : 'Edit booking'} fields={bookingFields(trip)} initial={edit} trip={trip}
        onSave={({ isNew, ...v }) => saveBooking(trip, v, st)} onDelete={edit.isNew ? null : () => dropFrom(trip, 'bookings', edit.id)} onClose={() => setEdit(null)} />}
    </>
  );
}

// ---------- budget ----------
export function RatesCard({ trip }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!trip.currencies.length) return null;
  return (
    <section className="card">
      <div className="row between"><h2>Exchange rates</h2>
        <button className="ghostbtn sm" disabled={busy} onClick={async () => {
          setBusy(true);
          try { const r = await fetchRates(trip.homeCurrency, trip.currencies); up(trip, d => { d.rates = { ...d.rates, ...r.rates }; d.ratesAt = r.at; }); toast('Rates updated'); }
          catch { toast('Could not get rates. Check your internet or type them in.'); } finally { setBusy(false); }
        }}><Icon n="swap" s={15} />{busy ? 'Getting…' : 'Get today’s rates'}</button>
      </div>
      {trip.currencies.map(c => (
        <label key={c} className="raterow"><span>1 {trip.homeCurrency} =</span>
          <input inputMode="decimal" value={trip.rates?.[c] ?? ''} placeholder="?" onChange={e => up(trip, d => { d.rates = { ...d.rates, [c]: e.target.value }; })} aria-label={c + ' per ' + trip.homeCurrency} />
          <span>{c}</span>
        </label>
      ))}
      <p className="muted small">{trip.ratesAt ? 'Updated ' + new Date(trip.ratesAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + '. ' : ''}Used to convert spending into {trip.homeCurrency}.</p>
    </section>
  );
}

function Budget({ st, trip }) {
  const [adding, setAdding] = useState('');
  const bs = budgetSummary(trip);
  const H = trip.homeCurrency;
  const u = fn => up(trip, fn);
  return (
    <>
      <section className="card">
        <Field label={'Total budget (' + H + ')'}><input inputMode="decimal" value={trip.budget.total || ''} placeholder="0" onChange={e => u(d => { d.budget.total = e.target.value; })} /></Field>
        <div className="kpis">
          <div><span className="muted small">Spent</span><Amt v={bs.spent} c={H} /></div>
          <div><span className="muted small">Booked, unpaid</span><Amt v={bs.committed} c={H} /></div>
          <div><span className="muted small">Left</span><Amt v={bs.left} c={H} warn={bs.left < 0} /></div>
        </div>
        <Bar value={bs.spent + bs.committed} max={bs.total} warn />
        {Number(trip.budget.total) > 0 && Math.abs(bs.planned - bs.total) > 1 && (
          <p className="small muted">The categories add up to {money(bs.planned, H, { round: true })}. <button className="lnkbtn" onClick={() => u(d => { d.budget.categories = genBudget(Number(d.budget.total)).map(c => ({ ...c, name: c.name })).concat(d.budget.categories.filter(c => !genBudget(0).some(g => g.name === c.name)).map(c => ({ ...c, planned: 0 }))); })}>Split the total across them again</button></p>
        )}
      </section>
      <section className="card">
        <h2>By category</h2>
        {bs.cats.map(c => (
          <div key={c.name} className="catrow">
            <div className="row between"><span className="strong">{c.name}</span>
              <span className="small muted">{money(c.spent, H, { round: true })} of
                <input className="mini" inputMode="decimal" value={trip.budget.categories.find(x => x.name === c.name)?.planned ?? ''} onChange={e => u(d => { d.budget.categories.find(x => x.name === c.name).planned = e.target.value; })} aria-label={'Planned for ' + c.name} /></span>
            </div>
            <Bar value={c.spent} max={Number(c.planned) || 0} warn />
          </div>
        ))}
        <div className="row gap">
          <input className="grow" value={adding} onChange={e => setAdding(e.target.value)} placeholder="New category" aria-label="New category name" />
          <button className="btn" disabled={!adding.trim() || trip.budget.categories.some(c => c.name === adding.trim())} onClick={() => { u(d => { d.budget.categories.push({ name: adding.trim(), planned: 0 }); }); setAdding(''); }}>Add</button>
        </div>
      </section>
      <RatesCard trip={trip} />
    </>
  );
}

// ---------- packing ----------
export function Packing({ trip }) {
  const toast = useToast();
  const [by, setBy] = useState('cat');
  const [show, setShow] = useState('all');
  const [edit, setEdit] = useState(null);
  const items = trip.packing.filter(x => (show === 'all' ? true : show === 'left' ? !x.packed : x.toBuy));
  const done = trip.packing.filter(x => x.packed).length;
  const groups = by === 'cat'
    ? [...PACK_CATS, ...new Set(trip.packing.map(x => x.cat).filter(c => !PACK_CATS.includes(c)))].map(c => [c, items.filter(x => x.cat === c)])
    : [...trip.travellers.map(p => [p.name, items.filter(x => x.who === p.id)]), ['Shared', items.filter(x => x.who === 'shared' || !person(trip, x.who))]];
  const flip = id => up(trip, d => { const x = d.packing.find(y => y.id === id); x.packed = !x.packed; });
  return (
    <>
      <section className="card">
        <div className="row between"><span className="strong">{done} of {trip.packing.length} packed</span>
          <button className="ghostbtn sm" onClick={() => setEdit({ id: uid('p'), name: '', cat: PACK_CATS[1], who: 'shared', qty: 1, packed: false, toBuy: false, isNew: true })}><Icon n="plus" s={15} />Add</button>
        </div>
        <Bar value={done} max={trip.packing.length} />
        <div className="row gap wrapr">
          <Chips small value={by} options={[['cat', 'By category'], ['who', 'By person']]} onChange={setBy} />
          <Chips small value={show} options={[['all', 'All'], ['left', 'Not packed'], ['buy', 'To buy']]} onChange={setShow} />
        </div>
      </section>
      {groups.filter(([, l]) => l.length).map(([g, list]) => (
        <section key={g} className="card">
          <h2 className="sechead">{g} <span className="muted">{list.filter(x => x.packed).length}/{list.length}</span></h2>
          <ul className="checks">
            {list.map(x => (
              <li key={x.id} className={'check' + (x.packed ? ' done' : '')}>
                <button className="tick" aria-pressed={x.packed} aria-label={(x.packed ? 'Unpack ' : 'Pack ') + x.name} onClick={() => flip(x.id)}><Icon n="check" s={16} /></button>
                <button className="ctext" onClick={() => setEdit(x)}>
                  <span>{x.name}{Number(x.qty) > 1 ? ' ×' + x.qty : ''}</span>
                  <small>{by === 'cat' ? nameOf(trip, x.who) : x.cat}{x.toBuy ? ' · to buy' : ''}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!items.length && <Empty title={show === 'buy' ? 'Nothing to buy' : 'All packed'}>{show === 'buy' ? 'Mark an item as Need to buy and it appears here and in Shopping.' : ''}</Empty>}
      {done > 0 && <button className="ghostbtn" onClick={() => { up(trip, d => { d.packing.forEach(x => { x.packed = false; }); }); toast('All unticked, ready to pack for home'); }}><Icon n="swap" s={16} />Untick everything to pack for home</button>}
      {edit && <EditSheet title={edit.isNew ? 'Add to packing' : 'Edit item'} fields={packFields(trip)} initial={edit} trip={trip}
        onSave={({ isNew, ...v }) => putIn(trip, 'packing', { ...v, qty: Number(v.qty) || 1 })} onDelete={edit.isNew ? null : () => dropFrom(trip, 'packing', edit.id)} onClose={() => setEdit(null)} />}
    </>
  );
}

// ---------- checklist ----------
export function TaskRow({ trip, t, onEdit }) {
  const past = t.due && t.due < iso();
  const late = !t.done && past && t.phase !== 'during';
  const when = t.phase === 'during' && past ? '' : dueText(t.due);
  return (
    <li className={'check' + (t.done ? ' done' : '')}>
      <button className="tick" aria-pressed={!!t.done} aria-label={(t.done ? 'Undo ' : 'Done: ') + t.title} onClick={() => up(trip, d => { const x = d.tasks.find(y => y.id === t.id); x.done = !x.done; })}><Icon n="check" s={16} /></button>
      <button className="ctext" onClick={onEdit || (() => go('trip/' + trip.id + '/plan/checklist'))}>
        <span>{t.title}</span>
        {(when || t.note) && <small className="clamp">{when && <span className={late ? 'warnt' : ''}>{when}</span>}{when && t.note ? ' · ' : ''}{t.note}</small>}
      </button>
    </li>
  );
}

export function Checklist({ trip }) {
  const [edit, setEdit] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const today = iso(), week = addDays(today, 7);
  const open = trip.tasks.filter(t => !t.done).sort(byDue);
  const groups = [
    ['Overdue', open.filter(t => t.due && t.due < today && t.phase !== 'during')],
    ['Next 7 days', open.filter(t => t.phase === 'before' && (!t.due || (t.due >= today && t.due <= week)))],
    ['Later', open.filter(t => t.phase === 'before' && t.due > week)],
    ['During the trip', open.filter(t => t.phase === 'during')],
    ['After the trip', open.filter(t => t.phase === 'after' && !(t.due && t.due < today))],
  ];
  const done = trip.tasks.filter(t => t.done);
  return (
    <>
      <button className="btn pri" onClick={() => setEdit({ id: uid('t'), title: '', due: '', phase: 'before', done: false, note: '', isNew: true })}><Icon n="plus" s={18} />Add a task</button>
      {groups.filter(([, l]) => l.length).map(([g, list]) => (
        <section key={g} className="card">
          <h2 className={'sechead' + (g === 'Overdue' ? ' warnt' : '')}>{g} <span className="muted">{list.length}</span></h2>
          <ul className="checks">{list.map(t => <TaskRow key={t.id} trip={trip} t={t} onEdit={() => setEdit(t)} />)}</ul>
        </section>
      ))}
      {!open.length && <Empty title="Everything is done">Nice. Add anything else you think of.</Empty>}
      {done.length > 0 && (
        <section className="card">
          <button className="lnkbtn" onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide' : 'Show'} {plural(done.length, 'finished task')}</button>
          {showDone && <ul className="checks">{done.map(t => <TaskRow key={t.id} trip={trip} t={t} onEdit={() => setEdit(t)} />)}</ul>}
        </section>
      )}
      {edit && <EditSheet title={edit.isNew ? 'Add a task' : 'Edit task'} fields={taskFields()} initial={edit} trip={trip}
        onSave={({ isNew, ...v }) => putIn(trip, 'tasks', v)} onDelete={edit.isNew ? null : () => dropFrom(trip, 'tasks', edit.id)} onClose={() => setEdit(null)} />}
    </>
  );
}

// ---------- shopping ----------
export function Shopping({ trip }) {
  const toast = useToast();
  const [list, setList] = useState('before');
  const [edit, setEdit] = useState(null);
  const items = trip.shopping.filter(x => (x.list || 'before') === list);
  const fromPacking = list === 'before' ? trip.packing.filter(x => x.toBuy) : [];
  const est = items.filter(x => !x.bought).reduce((a, x) => a + (Number(x.est) || 0) / (x.currency && x.currency !== trip.homeCurrency ? Number(trip.rates?.[x.currency]) || Infinity : 1), 0);
  return (
    <>
      <Chips value={list} options={[['before', 'Before the trip'], ['souvenir', 'Souvenirs and gifts']]} onChange={setList} />
      <section className="card">
        <div className="row between"><span className="strong">{items.filter(x => !x.bought).length + fromPacking.length} to buy</span>
          <button className="ghostbtn sm" onClick={() => setEdit({ id: uid('s'), name: '', list, qty: 1, bought: false, currency: list === 'souvenir' ? trip.currencies?.[0] || trip.homeCurrency : trip.homeCurrency, isNew: true })}><Icon n="plus" s={15} />Add</button>
        </div>
        {est > 0 && <p className="small muted">About {money(est, trip.homeCurrency, { round: true })} still to spend</p>}
        <ul className="checks">
          {fromPacking.map(x => (
            <li key={x.id} className="check">
              <button className="tick" aria-label={'Bought ' + x.name} onClick={() => { up(trip, d => { d.packing.find(y => y.id === x.id).toBuy = false; }); toast(x.name + ' is back on the packing list'); }}><Icon n="check" s={16} /></button>
              <span className="ctext"><span>{x.name}{Number(x.qty) > 1 ? ' ×' + x.qty : ''}</span><small>From packing · {nameOf(trip, x.who)}</small></span>
            </li>
          ))}
          {items.map(x => (
            <li key={x.id} className={'check' + (x.bought ? ' done' : '')}>
              <button className="tick" aria-pressed={!!x.bought} aria-label={(x.bought ? 'Not bought: ' : 'Bought: ') + x.name} onClick={() => up(trip, d => { const y = d.shopping.find(z => z.id === x.id); y.bought = !y.bought; })}><Icon n="check" s={16} /></button>
              <button className="ctext" onClick={() => setEdit(x)}>
                <span>{x.name}{Number(x.qty) > 1 ? ' ×' + x.qty : ''}</span>
                <small>{[x.forWho && 'For ' + x.forWho, x.where, Number(x.est) ? money(x.est, x.currency || trip.homeCurrency, { round: true }) : ''].filter(Boolean).join(' · ')}</small>
              </button>
            </li>
          ))}
        </ul>
        {!items.length && !fromPacking.length && <p className="muted small">{list === 'before' ? 'Things to buy before you go: adaptors, sunscreen, a new suitcase…' : 'Gifts to bring back, and for whom, so nobody is forgotten.'}</p>}
      </section>
      {edit && <EditSheet title={edit.isNew ? 'Add to shopping' : 'Edit item'} fields={shopFields(trip)} initial={edit} trip={trip}
        onSave={({ isNew, ...v }) => putIn(trip, 'shopping', v)} onDelete={edit.isNew ? null : () => dropFrom(trip, 'shopping', edit.id)} onClose={() => setEdit(null)} />}
    </>
  );
}

// ---------- documents and contacts ----------
export function DocCard({ trip, doc, onClick }) {
  const [shown, setShown] = useState(false);
  const warn = docWarning(trip, doc);
  return (
    <div className={'doc' + (warn ? ' warnb' : '')}>
      <button className="dmain" onClick={onClick}>
        <span className="strong">{doc.title || label(DOC_TYPES, doc.type)}</span>
        <span className="small muted">{[nameOf(trip, doc.who || 'shared'), doc.country, doc.expires ? 'Expires ' + fmtShort(doc.expires) + ' ' + doc.expires.slice(0, 4) : ''].filter(Boolean).join(' · ')}{doc.files?.length ? ' · ' + plural(doc.files.length, 'file') : ''}</span>
        {warn && <span className="small warnt">{warn}</span>}
        {doc.note && <span className="small muted prewrap">{doc.note}</span>}
      </button>
      {doc.link && <Ext href={doc.link}>Open the online copy</Ext>}
      {doc.number && (
        <div className="dnum">
          <span className="mono">{shown ? doc.number : mask(doc.number)}</span>
          <button className="iconbtn sm" onClick={() => setShown(!shown)} aria-label={shown ? 'Hide number' : 'Show number'}><Icon n="eye" s={16} /></button>
          <Copy text={doc.number} label="number" />
        </div>
      )}
    </div>
  );
}

export function Emergency({ trip }) {
  const rows = trip.legs.map(l => [l.place, emergencyFor(l.cc)]).filter(([, n]) => n);
  if (!rows.length) return null;
  return (
    <section className="card sos">
      <h2><Icon n="phone" s={18} />Emergency numbers</h2>
      {rows.map(([p, n]) => <p key={p}><span className="strong">{p}</span> · {n}</p>)}
      <p className="muted small">Check on arrival. Your insurer's emergency line is in Contacts if you add it.</p>
    </section>
  );
}

function Documents({ trip }) {
  const [edit, setEdit] = useState(null);
  const [contact, setContact] = useState(null);
  const owners = [...trip.travellers.map(p => [p.id, p.name]), ['', 'Shared']];
  const missing = trip.profile.international !== false ? trip.travellers.filter(p => !trip.docs.some(d => d.who === p.id && d.type === 'passport')) : [];
  return (
    <>
      <p className="muted small">Saved only on this phone and shown hidden until you tap the eye. Add scans so you have them offline.</p>
      <button className="btn pri" onClick={() => setEdit({ id: uid('d'), type: 'passport', who: trip.travellers[0]?.id || '', files: [], isNew: true })}><Icon n="plus" s={18} />Add a document</button>
      {missing.length > 0 && <p className="small muted">No passport saved yet for {missing.map(p => p.name).join(', ')}.</p>}
      {owners.map(([id, name]) => {
        const list = trip.docs.filter(d => (d.who || '') === id);
        if (!list.length) return null;
        return <section key={id || 'shared'} className="stack sm"><h2 className="sechead">{name}</h2>{list.map(d => <DocCard key={d.id} trip={trip} doc={d} onClick={() => setEdit(d)} />)}</section>;
      })}
      <section className="card">
        <div className="row between"><h2>Contacts</h2><button className="ghostbtn sm" onClick={() => setContact({ id: uid('c'), name: '', isNew: true })}><Icon n="plus" s={15} />Add</button></div>
        {trip.contacts.length === 0 && <p className="muted small">Hotels, drivers, your insurer's emergency line, the embassy.</p>}
        <ul className="clist">{trip.contacts.map(c => <ContactRow key={c.id} c={c} onEdit={() => setContact(c)} />)}</ul>
      </section>
      <Emergency trip={trip} />
      {edit && <EditSheet title={edit.isNew ? 'Add a document' : 'Edit document'} fields={docFields(trip)} initial={edit} trip={trip}
        onSave={({ isNew, ...v }) => putIn(trip, 'docs', v)} onDelete={edit.isNew ? null : () => dropFrom(trip, 'docs', edit.id)} onClose={() => setEdit(null)} />}
      {contact && <EditSheet title={contact.isNew ? 'Add a contact' : 'Edit contact'} fields={contactFields()} initial={contact} trip={trip}
        onSave={({ isNew, ...v }) => putIn(trip, 'contacts', v)} onDelete={contact.isNew ? null : () => dropFrom(trip, 'contacts', contact.id)} onClose={() => setContact(null)} />}
    </>
  );
}

export function ContactRow({ c, onEdit }) {
  const tel = (c.phone || '').replace(/[^\d+]/g, '');
  return (
    <li className="crow">
      <button className="ctext" onClick={onEdit}><span className="strong">{c.name || 'Contact'}</span><small>{[c.role, c.phone, c.email].filter(Boolean).join(' · ')}</small></button>
      {tel && <a className="iconbtn sm" href={'tel:' + tel} aria-label={'Call ' + c.name}><Icon n="phone" s={16} /></a>}
    </li>
  );
}
