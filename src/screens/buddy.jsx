// The travel buddy: what you use on the trip. Works offline except for the chat and live weather.
import { useState, useEffect, useRef } from 'react';
import { Icon, go, Chips, Field, Sheet, Bar, Empty, Copy, Ext, useToast } from '../ui.jsx';
import { openFile } from '../lib/store.js';
import {
  uid, iso, addDays, diffDays, fmtDay, fmtShort, fmtLong, tripDates, phase, legOn, budgetSummary, money, toHome, payers,
  balances, settleUp, upcoming, currentItem, stayFor, nextTravel, mapUrl, tripCurrencies, rateOf, nowHM, timeOf,
} from '../lib/model.js';
import { emergencyFor, BOOKING_TYPES, ITEM_KINDS, PACK_CATS } from '../lib/templates.js';
import { todayWeather, weatherWord } from '../lib/online.js';
import { chat } from '../lib/ai.js';
import {
  up, putIn, nameOf, label, TYPE_ICON, EditSheet, ExpenseSheet, saveBooking, bookingFields, docFields, contactFields, itemFields,
  weatherText, docWarning, meId, dropFrom,
} from './shared.jsx';
import { Amt, ItemRow, BookingCard, DocCard, ContactRow, Emergency, TaskRow, Packing, Checklist, Shopping, sortItems, saveItem, deleteItem, newItem, dueText, RatesCard } from './plan.jsx';

export const TABS = [
  { key: 'today', title: 'Today', icon: 'sun' },
  { key: 'day', title: 'Days', icon: 'cal' },
  { key: 'money', title: 'Money', icon: 'wallet' },
  { key: 'wallet', title: 'Wallet', icon: 'id' },
  { key: 'ask', title: 'Ask', icon: 'chat' },
];

function useNow() {
  const [n, setN] = useState(() => new Date());
  useEffect(() => { const i = setInterval(() => setN(new Date()), 30000); return () => clearInterval(i); }, []);
  return n;
}

export function Buddy({ st, trip, tab }) {
  const [expense, setExpense] = useState(null);
  const C = { today: Today, day: Days, money: Money, wallet: Wallet, ask: Ask, lists: Lists }[tab] || Today;
  const base = 'trip/' + trip.id + '/buddy/';
  return (
    <>
      <main className={'wrap stack buddy t-' + tab}><C st={st} trip={trip} onExpense={setExpense} /></main>
      {tab !== 'ask' && <button className="fab" onClick={() => setExpense({})} aria-label="Add an expense"><Icon n="plus" s={22} /><span>Expense</span></button>}
      <nav className="tabbar" aria-label="Buddy">
        {TABS.map(t => (
          <button key={t.key} className={tab === t.key ? 'on' : ''} aria-current={tab === t.key ? 'page' : undefined} onClick={() => go(base + t.key)}>
            <Icon n={t.icon} s={22} /><span>{t.title}</span>
          </button>
        ))}
      </nav>
      {expense && <ExpenseSheet trip={trip} st={st} initial={expense.id ? expense : null} onClose={() => setExpense(null)} />}
    </>
  );
}

// ---------- live weather, cached so it still shows offline ----------
function useLiveWeather(leg) {
  const k = leg?.lat ? 'wx:' + leg.lat.toFixed(2) + ',' + leg.lon.toFixed(2) : '';
  const read = () => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v && v.today?.date >= iso() ? v : null; } catch { return null; } };
  const [w, setW] = useState(() => (k ? read() : null));
  useEffect(() => {
    if (!k) return;
    const cached = read();
    setW(cached);
    if (cached && Date.now() - cached.at < 3 * 3600e3) return;
    if (navigator.onLine === false) return;
    todayWeather(leg.lat, leg.lon).then(v => { setW(v); try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }).catch(() => {});
  }, [k]);
  return w && w.today?.date === iso() ? w.today : w?.tomorrow?.date === iso() ? w.tomorrow : null;
}

// ---------- today ----------
function Today({ st, trip, onExpense }) {
  const now = useNow();
  const today = iso(now);
  const p = phase(trip, today);
  const { start, end } = tripDates(trip);
  const base = 'trip/' + trip.id + '/buddy/';
  const leg = p === 'during' ? legOn(trip, today) : p === 'before' ? trip.legs[0] : trip.legs[trip.legs.length - 1];
  const live = useLiveWeather(p === 'during' ? leg : null);
  const bs = budgetSummary(trip, today);
  const H = trip.homeCurrency;
  const dueTasks = trip.tasks.filter(t => !t.done && t.due && t.due <= (p === 'before' ? addDays(today, 7) : today) && (p === 'before' || t.phase !== 'before')).sort((a, b) => (a.due < b.due ? -1 : 1));
  const quick = (
    <div className="quick">
      <button onClick={() => go(base + 'lists/packing')}><Icon n="bag" /><span>Packing</span></button>
      <button onClick={() => go(base + 'lists/checklist')}><Icon n="check" /><span>Checklist</span></button>
      <button onClick={() => go(base + 'lists/shopping')}><Icon n="cart" /><span>Shopping</span></button>
      <button onClick={() => go(base + 'money')}><Icon n="swap" /><span>Convert</span></button>
    </div>
  );

  if (p === 'draft') return <Empty title="Add dates first" action={<button className="btn pri" onClick={() => go('trip/' + trip.id + '/plan/basics')}>Trip details</button>}>The buddy follows your dates.</Empty>;

  if (p === 'before') {
    const k = diffDays(today, start);
    const travel = nextTravel(trip, now);
    const packed = trip.packing.filter(x => x.packed).length;
    return (
      <>
        <section className="card hello">
          <span className="eyebrow">{fmtDay(today)}</span>
          <h2 className="big">{k === 1 ? 'Tomorrow!' : k + ' days to go'}</h2>
          <p className="muted">{trip.legs.map(l => l.place).join(' → ')}{leg?.weather ? ' · ' + weatherText(leg.weather) : ''}</p>
        </section>
        {quick}
        {travel && <TravelCard trip={trip} b={travel} />}
        {dueTasks.length > 0 && (
          <section className="card"><h2>To do this week</h2><ul className="checks">{dueTasks.slice(0, 6).map(t => <TaskRow key={t.id} trip={trip} t={t} onEdit={() => go(base + 'lists/checklist')} />)}</ul></section>
        )}
        <section className="card">
          <div className="row between"><h2>Packing</h2><button className="lnkbtn" onClick={() => go(base + 'lists/packing')}>Open</button></div>
          <Bar value={packed} max={trip.packing.length} /><p className="small muted">{packed} of {trip.packing.length} packed</p>
        </section>
      </>
    );
  }

  if (p === 'after') {
    const bal = balances(trip);
    const settle = payers(trip).length > 1 ? settleUp(bal) : [];
    const top = [...bs.cats].sort((a, b) => b.spent - a.spent).filter(c => c.spent > 0).slice(0, 4);
    return (
      <>
        <section className="card hello">
          <span className="eyebrow">Trip finished</span>
          <h2 className="big">Welcome home</h2>
          <p className="muted">{trip.name} · {bs.days} days · {money(bs.spent, H, { round: true })} spent</p>
        </section>
        {top.length > 0 && <section className="card"><h2>Where the money went</h2>{top.map(c => <div key={c.name} className="catrow"><div className="row between"><span>{c.name}</span><b>{money(c.spent, H, { round: true })}</b></div><Bar value={c.spent} max={bs.spent} /></div>)}</section>}
        {settle.length > 0 && <section className="card"><div className="row between"><h2>Settle up</h2><button className="lnkbtn" onClick={() => go(base + 'money')}>Money</button></div>{settle.map((s, i) => <p key={i}><b>{nameOf(trip, s.from)}</b> pays <b>{nameOf(trip, s.to)}</b> {money(s.amount, H)}</p>)}</section>}
        {dueTasks.length > 0 && <section className="card"><h2>Still to do</h2><ul className="checks">{dueTasks.map(t => <TaskRow key={t.id} trip={trip} t={t} />)}</ul></section>}
      </>
    );
  }

  // during the trip
  const dayNo = diffDays(start, today) + 1;
  const dayObj = trip.days.find(d => d.date === today);
  const cur = currentItem(trip, now);
  const next = upcoming(trip, now, 4).filter(x => x.id !== cur?.id).slice(0, 3);
  const stay = stayFor(trip, today);
  const travel = nextTravel(trip, now);
  const sos = emergencyFor(leg?.cc);
  return (
    <>
      <section className="card hello">
        <span className="eyebrow">Day {dayNo} of {diffDays(start, end) + 1}{leg ? ' · ' + leg.place : ''}</span>
        <h2 className="big">{fmtDay(today)}{dayObj?.title ? ' · ' + dayObj.title : ''}</h2>
        <p className="muted">{live ? 'Today ' + live.tmax + '° / ' + live.tmin + '° · ' + weatherWord(live.code) + (live.rain != null ? ' · ' + live.rain + '% chance of rain' : '') : leg?.weather ? 'Usually ' + weatherText(leg.weather) : ''}</p>
      </section>

      <section className="card">
        <div className="row between"><h2>{cur ? 'Now' : 'Up next'}</h2><button className="lnkbtn" onClick={() => go(base + 'day')}>Whole day</button></div>
        <ul className="items">
          {cur && <ItemRow trip={trip} it={cur} now onClick={() => go(base + 'day')} />}
          {next.map(it => <ItemRow key={it.id + it.date} trip={trip} it={{ ...it, note: it.date !== today ? fmtDay(it.date) + (it.note ? ' · ' + it.note : '') : it.note }} onClick={() => go(base + 'day')} />)}
        </ul>
        {!cur && !next.length && <p className="muted small">Nothing else planned. Enjoy the free time.</p>}
      </section>

      {quick}

      {stay && <StayCard trip={trip} stay={stay} />}
      {travel && <TravelCard trip={trip} b={travel} />}

      <section className="card" onClick={() => go(base + 'money')}>
        <div className="row between"><h2>Money</h2><button className="lnkbtn">Details</button></div>
        <div className="kpis">
          <div><span className="muted small">Today</span><Amt v={bs.todaySpent} c={H} /></div>
          {bs.daily > 0 && <div><span className="muted small">Daily plan</span><Amt v={bs.daily} c={H} /></div>}
          {bs.total > 0 && <div><span className="muted small">Left</span><Amt v={bs.left} c={H} warn={bs.left < 0} /></div>}
        </div>
      </section>

      {dueTasks.length > 0 && <section className="card"><h2>Don't forget</h2><ul className="checks">{dueTasks.slice(0, 5).map(t => <TaskRow key={t.id} trip={trip} t={t} onEdit={() => go(base + 'lists/checklist')} />)}</ul></section>}
      {sos && <a className="sosbar" href={'tel:' + sos.match(/\d+/)[0]}><Icon n="phone" s={18} />Emergency in {leg.place}: {sos}</a>}
    </>
  );
}

function StayCard({ trip, stay }) {
  const b = stay.b;
  const toast = useToast();
  return (
    <section className="card">
      <span className="eyebrow">{stay.tonight ? 'Tonight' : 'Next stay · ' + fmtDay(b.start)}</span>
      <h2>{b.title}</h2>
      <p className="small muted">{b.address || b.to || ''}</p>
      <p className="small">{stay.tonight ? 'Check out ' + fmtDay(b.end) : 'Check in ' + fmtDay(b.start)}{b.ref ? ' · Ref ' : ''}{b.ref && <b className="mono">{b.ref}</b>}</p>
      <div className="row gap wrapr">
        <a className="btn sm" href={mapUrl(b.address || b.title)} target="_blank" rel="noopener noreferrer"><Icon n="map" s={16} />Directions</a>
        {b.phone && <a className="btn sm" href={'tel:' + b.phone.replace(/[^\d+]/g, '')}><Icon n="phone" s={16} />Call</a>}
        {b.address && <button className="btn sm" onClick={async () => { try { await navigator.clipboard.writeText(b.address); toast('Address copied for the driver'); } catch { toast('Copy is blocked here'); } }}><Icon n="copy" s={16} />Copy address</button>}
        {(b.files || []).map(f => <button key={f.id} className="btn sm" onClick={async () => { if (f.missing || !(await openFile(f.id))) toast('That file is on another phone'); }}><Icon n="clip" s={16} />{f.name.slice(0, 18)}</button>)}
        {b.link && <a className="btn sm" href={b.link} target="_blank" rel="noopener noreferrer"><Icon n="out" s={16} />Confirmation</a>}
      </div>
      {b.note && <p className="small muted prewrap">{b.note}</p>}
    </section>
  );
}

function TravelCard({ trip, b }) {
  const toast = useToast();
  return (
    <section className="card">
      <span className="eyebrow">Next {label(BOOKING_TYPES, b.type).toLowerCase()} · {fmtDay(b.start)}{b.time ? ' · ' + b.time : ''}</span>
      <h2>{b.from && b.to ? b.from + ' → ' + b.to : b.title}</h2>
      <p className="small muted">{[b.provider, b.endTime ? 'arrives ' + b.endTime : ''].filter(Boolean).join(' · ')}</p>
      {b.ref && <p className="row gap"><span className="small">Ref <b className="mono">{b.ref}</b></span><Copy text={b.ref} label="reference" /></p>}
      {b.note && <p className="small prewrap">{b.note}</p>}
      <div className="row gap wrapr">
        {(b.files || []).map(f => <button key={f.id} className="btn sm" onClick={async () => { if (f.missing || !(await openFile(f.id))) toast('That file is on another phone'); }}><Icon n="clip" s={16} />{f.name.slice(0, 18)}</button>)}
        {b.link && <Ext href={b.link}>Open booking</Ext>}
      </div>
    </section>
  );
}

// ---------- days ----------
function Days({ st, trip }) {
  const today = iso();
  const dates = trip.days.map(d => d.date);
  const [sel, setSel] = useState(dates.includes(today) ? today : dates[0]);
  const [edit, setEdit] = useState(null);
  const strip = useRef();
  useEffect(() => { strip.current?.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [sel]);
  const day = trip.days.find(d => d.date === sel);
  if (!day) return <Empty title="No days yet">Add dates in the plan.</Empty>;
  const leg = legOn(trip, sel);
  const stay = stayFor(trip, sel);
  const hm = nowHM();
  const travel = trip.bookings.filter(b => ['flight', 'transport', 'car', 'activity'].includes(b.type) && b.start === sel && b.status !== 'idea');
  return (
    <>
      <div className="strip" ref={strip} role="tablist" aria-label="Days">
        {trip.days.map((d, i) => (
          <button key={d.date} role="tab" aria-selected={d.date === sel} className={(d.date === sel ? 'on' : '') + (d.date === today ? ' today' : '')} onClick={() => setSel(d.date)}>
            <small>Day {i + 1}</small><b>{fmtShort(d.date)}</b>
          </button>
        ))}
      </div>
      <section className="card">
        <span className="eyebrow">{leg?.place}</span>
        <h2>{fmtDay(sel)}{day.title ? ' · ' + day.title : ''}</h2>
        {day.note && <p className="small muted prewrap">{day.note}</p>}
        <ul className="items">
          {sortItems(day.items).map(it => <ItemRow key={it.id} trip={trip} it={it} now={sel === today && it.time && it.end && it.time <= hm && hm < it.end} onClick={() => setEdit({ ...it, date: sel })} />)}
        </ul>
        {!day.items.length && <p className="muted small">Nothing planned. A free day.</p>}
        <button className="ghostbtn" onClick={() => setEdit(newItem(trip, sel))}><Icon n="plus" s={16} />Add to this day</button>
      </section>
      {travel.map(b => <BookingCard key={b.id} trip={trip} b={b} onClick={() => go('trip/' + trip.id + '/buddy/wallet')} />)}
      {stay && <StayCard trip={trip} stay={stay} />}
      {edit && <EditSheet title={edit.isNew ? 'Add to ' + fmtDay(edit.date) : 'Edit plan'} fields={itemFields(trip)} initial={edit} trip={trip}
        onSave={v => saveItem(trip, edit.date, v)} onDelete={edit.isNew ? null : () => deleteItem(trip, edit.date, edit.id)} onClose={() => setEdit(null)} />}
    </>
  );
}

// ---------- money ----------
function Converter({ trip }) {
  const curs = tripCurrencies(trip);
  const [amt, setAmt] = useState('');
  const [cur, setCur] = useState(trip.currencies?.[0] || trip.homeCurrency);
  if (curs.length < 2) return null;
  const home = toHome(trip, amt, cur);
  return (
    <section className="card">
      <h2>Convert</h2>
      <span className="money-in big">
        <input inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} placeholder="0" aria-label="Amount to convert" />
        <select value={cur} onChange={e => setCur(e.target.value)} aria-label="From currency">{curs.map(c => <option key={c}>{c}</option>)}</select>
      </span>
      <div className="conv">
        {curs.filter(c => c !== cur).map(c => {
          const r = rateOf(trip, c);
          return <p key={c}><b>{r && rateOf(trip, cur) ? money(home * r, c) : '—'}</b>{!r && <span className="small warnt"> no rate</span>}</p>;
        })}
      </div>
    </section>
  );
}

function csvOf(trip) {
  const H = trip.homeCurrency;
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = [['Date', 'What', 'Category', 'Amount', 'Currency', 'In ' + H, 'Paid by', 'Split', 'Note']];
  for (const e of [...trip.expenses].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    rows.push([e.date, e.title, e.settle ? 'Settle up' : e.category, e.amount, e.currency, toHome(trip, e.amount, e.currency).toFixed(3), nameOf(trip, e.paidBy), e.split?.mode === 'none' ? 'Not shared' : (e.split?.among?.length ? e.split.among.map(id => nameOf(trip, id)).join(' + ') : 'Everyone'), e.note]);
  }
  return new File(['﻿' + rows.map(r => r.map(q).join(',')).join('\n')], (trip.name || 'trip').replace(/\W+/g, '-').toLowerCase() + '-expenses.csv', { type: 'text/csv' });
}

function Money({ st, trip, onExpense }) {
  const toast = useToast();
  const H = trip.homeCurrency;
  const bs = budgetSummary(trip);
  const pay = payers(trip);
  const bal = balances(trip);
  const settle = pay.length > 1 ? settleUp(bal) : [];
  const [showBudget, setShowBudget] = useState(false);
  const byDate = {};
  for (const e of [...trip.expenses].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))) (byDate[e.date] = byDate[e.date] || []).push(e);
  return (
    <>
      <section className="card">
        <div className="kpis">
          <div><span className="muted small">Spent</span><Amt v={bs.spent} c={H} /></div>
          <div><span className="muted small">Today</span><Amt v={bs.todaySpent} c={H} /></div>
          {bs.total > 0 && <div><span className="muted small">Left</span><Amt v={bs.left} c={H} warn={bs.left < 0} /></div>}
        </div>
        {bs.total > 0 && <Bar value={bs.spent + bs.committed} max={bs.total} warn />}
        <button className="lnkbtn" onClick={() => setShowBudget(!showBudget)}>{showBudget ? 'Hide' : 'Show'} spending by category</button>
        {showBudget && bs.cats.filter(c => c.spent > 0 || Number(c.planned) > 0).map(c => (
          <div key={c.name} className="catrow"><div className="row between"><span className="small">{c.name}</span><span className="small muted">{money(c.spent, H, { round: true })}{Number(c.planned) ? ' of ' + money(c.planned, H, { round: true }) : ''}</span></div><Bar value={c.spent} max={Number(c.planned) || c.spent} warn /></div>
        ))}
      </section>

      {pay.length > 1 && (
        <section className="card">
          <h2>Who owes whom</h2>
          <div className="bals">{pay.map(p => <div key={p.id} className="bal"><span>{p.name}</span><b className={bal[p.id] < -0.005 ? 'warnt' : bal[p.id] > 0.005 ? 'okt' : ''}>{bal[p.id] > 0.005 ? 'gets ' : bal[p.id] < -0.005 ? 'owes ' : ''}{money(Math.abs(bal[p.id] || 0), H)}</b></div>)}</div>
          {settle.length ? settle.map((s, i) => (
            <div key={i} className="settle">
              <span><b>{nameOf(trip, s.from)}</b> pays <b>{nameOf(trip, s.to)}</b> {money(s.amount, H)}</span>
              <button className="ghostbtn sm" onClick={() => { putIn(trip, 'expenses', { id: uid('e'), date: iso(), title: nameOf(trip, s.from) + ' paid back ' + nameOf(trip, s.to), amount: Math.round(s.amount * 1000) / 1000, currency: H, category: 'Other', paidBy: s.from, split: { mode: 'equal', among: [s.to] }, settle: true, note: '', files: [] }); toast('Recorded'); }}>Mark paid</button>
            </div>
          )) : <p className="muted small">All square.</p>}
        </section>
      )}

      <Converter trip={trip} />

      <section className="stack sm">
        <div className="row between"><h2 className="sechead">Expenses</h2>
          {trip.expenses.length > 0 && <button className="lnkbtn" onClick={() => { const f = csvOf(trip); const url = URL.createObjectURL(f); const a = Object.assign(document.createElement('a'), { href: url, download: f.name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); }}>Download as spreadsheet</button>}
        </div>
        {!trip.expenses.length && <Empty title="No expenses yet">Tap Expense to log what you spend. It's split between the group automatically.</Empty>}
        {Object.entries(byDate).map(([d, list]) => (
          <div key={d} className="card exday">
            <div className="row between"><span className="eyebrow">{fmtDay(d)}</span><span className="small muted">{money(list.filter(e => !e.settle).reduce((a, e) => a + toHome(trip, e.amount, e.currency), 0), H, { round: true })}</span></div>
            {list.map(e => (
              <button key={e.id} className="exrow" onClick={() => onExpense(e)}>
                <span className="grow"><span className="ititle">{e.title}</span><span className="small muted">{e.settle ? 'Settle up' : e.category}{pay.length > 1 || e.paidBy ? ' · ' + nameOf(trip, e.paidBy) : ''}{e.split?.mode === 'none' ? ' · not shared' : ''}{e.files?.length ? ' · receipt' : ''}</span></span>
                <span className="eamt"><b>{money(e.amount, e.currency)}</b>{e.currency !== H && <small className="muted">{money(toHome(trip, e.amount, e.currency), H)}</small>}</span>
              </button>
            ))}
          </div>
        ))}
      </section>
      <RatesCard trip={trip} />
    </>
  );
}

// ---------- wallet ----------
function Wallet({ st, trip }) {
  const [edit, setEdit] = useState(null);
  const [doc, setDoc] = useState(null);
  const [contact, setContact] = useState(null);
  const bookings = trip.bookings.filter(b => b.status === 'booked' || b.status === 'paid').sort((a, b) => ((a.start || '9') + (a.time || '') < (b.start || '9') + (b.time || '') ? -1 : 1));
  const today = iso();
  const upcomingB = bookings.filter(b => (b.end || b.start || '9') >= today);
  const past = bookings.filter(b => (b.end || b.start || '9') < today);
  return (
    <>
      <section className="stack sm">
        <h2 className="sechead">Bookings</h2>
        {upcomingB.map(b => <BookingCard key={b.id} trip={trip} b={b} onClick={() => setEdit(b)} />)}
        {!bookings.length && <p className="muted small">Bookings marked booked or paid appear here with their references.</p>}
        {past.length > 0 && <details><summary className="small muted">Past bookings ({past.length})</summary><div className="stack sm">{past.map(b => <BookingCard key={b.id} trip={trip} b={b} onClick={() => setEdit(b)} />)}</div></details>}
      </section>
      <section className="stack sm">
        <div className="row between"><h2 className="sechead">Documents</h2><button className="ghostbtn sm" onClick={() => setDoc({ id: uid('d'), type: 'passport', who: trip.travellers[0]?.id || '', files: [], isNew: true })}><Icon n="plus" s={15} />Add</button></div>
        {trip.docs.map(d => <DocCard key={d.id} trip={trip} doc={d} onClick={() => setDoc(d)} />)}
        {!trip.docs.length && <p className="muted small">Passports, visas and insurance, with scans you can open offline.</p>}
      </section>
      <section className="card">
        <div className="row between"><h2>Contacts</h2><button className="ghostbtn sm" onClick={() => setContact({ id: uid('c'), name: '', isNew: true })}><Icon n="plus" s={15} />Add</button></div>
        <ul className="clist">{trip.contacts.map(c => <ContactRow key={c.id} c={c} onEdit={() => setContact(c)} />)}</ul>
        {!trip.contacts.length && <p className="muted small">Hotel, driver, insurer's emergency line.</p>}
      </section>
      <Emergency trip={trip} />
      {edit && <EditSheet title="Booking" fields={bookingFields(trip)} initial={edit} trip={trip} onSave={v => saveBooking(trip, v, st)} onDelete={() => dropFrom(trip, 'bookings', edit.id)} onClose={() => setEdit(null)} />}
      {doc && <EditSheet title={doc.isNew ? 'Add a document' : 'Document'} fields={docFields(trip)} initial={doc} trip={trip} onSave={({ isNew, ...v }) => putIn(trip, 'docs', v)} onDelete={doc.isNew ? null : () => dropFrom(trip, 'docs', doc.id)} onClose={() => setDoc(null)} />}
      {contact && <EditSheet title={contact.isNew ? 'Add a contact' : 'Contact'} fields={contactFields()} initial={contact} trip={trip} onSave={({ isNew, ...v }) => putIn(trip, 'contacts', v)} onDelete={contact.isNew ? null : () => dropFrom(trip, 'contacts', contact.id)} onClose={() => setContact(null)} />}
    </>
  );
}

// ---------- lists ----------
function Lists({ trip }) {
  const r = location.hash.split('/');
  const which = ['packing', 'checklist', 'shopping'].includes(r[5]) ? r[5] : 'packing';
  const base = 'trip/' + trip.id + '/buddy/lists/';
  return (
    <>
      <Chips value={which} options={[['packing', 'Packing'], ['checklist', 'Checklist'], ['shopping', 'Shopping']]} onChange={v => go(base + v)} />
      {which === 'packing' && <Packing trip={trip} />}
      {which === 'checklist' && <Checklist trip={trip} />}
      {which === 'shopping' && <Shopping trip={trip} />}
    </>
  );
}

// ---------- ask Claude ----------
function compactTrip(trip, today) {
  const bs = budgetSummary(trip, today);
  return {
    name: trip.name, home: trip.home, homeCurrency: trip.homeCurrency, currencies: trip.currencies, rates: trip.rates,
    stops: trip.legs.map(l => ({ id: l.id, place: l.place, country: l.country, from: l.start, to: l.end, weather: l.weather ? weatherText(l.weather) : undefined })),
    travellers: trip.travellers.map(p => ({ name: p.name, kind: p.kind, sharesCosts: !!p.pays })),
    style: trip.profile,
    days: trip.days.map(d => ({ date: d.date, title: d.title || undefined, note: d.note || undefined, items: sortItems(d.items).map(i => [i.time, i.end, i.title, i.place].filter(Boolean).join(' | ')) })),
    bookings: trip.bookings.map(b => ({ type: b.type, title: b.title, status: b.status, date: b.start, time: b.time, until: b.end, from: b.from, to: b.to, provider: b.provider, address: b.address, phone: b.phone, note: b.note, cost: b.cost ? b.cost + ' ' + (b.currency || '') : undefined, freeCancellationUntil: b.cancelBy })),
    places: trip.places.map(p => ({ name: p.name, kind: p.kind, area: p.area, scheduled: p.date, note: p.note })),
    budget: { total: bs.total, spent: Math.round(bs.spent), left: Math.round(bs.left), todaySpent: Math.round(bs.todaySpent), byCategory: bs.cats.map(c => ({ name: c.name, planned: Number(c.planned) || 0, spent: Math.round(c.spent) })) },
    recentExpenses: [...trip.expenses].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 40).map(e => [e.date, e.title, e.amount + ' ' + e.currency, e.category, nameOf(trip, e.paidBy)].join(' | ')),
    openTasks: trip.tasks.filter(t => !t.done).map(t => t.title + (t.due ? ' (due ' + t.due + ')' : '')),
    packingLeft: trip.packing.filter(x => !x.packed).length + ' of ' + trip.packing.length,
    contacts: trip.contacts.map(c => [c.name, c.role, c.phone].filter(Boolean).join(' | ')),
    emergencyNumbers: trip.legs.map(l => [l.place, emergencyFor(l.cc)]).filter(x => x[1]),
  };
}

function aiTools(trip, st, log) {
  const findPerson = n => { const s = String(n || '').trim().toLowerCase(); return trip.travellers.find(p => p.name.toLowerCase() === s)?.id || trip.travellers.find(p => s && p.name.toLowerCase().startsWith(s))?.id || meId(trip, st); };
  const cats = trip.budget.categories.map(c => c.name);
  const curs = tripCurrencies(trip);
  return [
    {
      name: 'add_expense', description: 'Log money spent on the trip.',
      input_schema: { type: 'object', properties: { title: { type: 'string' }, amount: { type: 'number' }, currency: { type: 'string', enum: curs }, category: { type: 'string', enum: cats }, date: { type: 'string', description: 'YYYY-MM-DD, default today' }, paid_by: { type: 'string', description: 'Traveller name; default the user' }, shared: { type: 'boolean', description: 'Split with the group (default true)' } }, required: ['title', 'amount', 'currency'] },
      run: i => {
        const e = { id: uid('e'), date: /^\d{4}-\d\d-\d\d$/.test(i.date || '') ? i.date : iso(), title: String(i.title).slice(0, 100), amount: Number(i.amount) || 0, currency: curs.includes(i.currency) ? i.currency : trip.homeCurrency, category: cats.includes(i.category) ? i.category : 'Other', paidBy: findPerson(i.paid_by), split: { mode: i.shared === false ? 'none' : 'equal', among: [] }, note: 'Added by Claude', files: [] };
        if (!e.amount) throw new Error('amount missing');
        putIn(trip, 'expenses', e); log.push('Expense: ' + e.title + ', ' + money(e.amount, e.currency));
        return { ok: true };
      },
    },
    {
      name: 'add_itinerary_item', description: 'Add something to a day of the plan.',
      input_schema: { type: 'object', properties: { date: { type: 'string', description: 'YYYY-MM-DD within the trip' }, time: { type: 'string', description: 'HH:MM' }, end: { type: 'string', description: 'HH:MM' }, title: { type: 'string' }, kind: { type: 'string', enum: ITEM_KINDS.map(k => k[0]) }, place: { type: 'string', description: 'Name and area for a map search' }, note: { type: 'string' } }, required: ['date', 'title'] },
      run: i => {
        if (!trip.days.some(d => d.date === i.date)) throw new Error('date is not a day of this trip');
        const item = { id: uid('i'), time: timeOf(i.time), end: timeOf(i.end), title: String(i.title).slice(0, 120), kind: ITEM_KINDS.some(k => k[0] === i.kind) ? i.kind : 'activity', place: String(i.place || '').slice(0, 160), note: String(i.note || '').slice(0, 300) };
        up(trip, d => { d.days.find(x => x.date === i.date).items.push(item); }); log.push('Plan: ' + item.title + ', ' + fmtDay(i.date) + (item.time ? ' ' + item.time : ''));
        return { ok: true };
      },
    },
    {
      name: 'add_task', description: 'Add a to-do to the checklist.',
      input_schema: { type: 'object', properties: { title: { type: 'string' }, due: { type: 'string', description: 'YYYY-MM-DD' }, when: { type: 'string', enum: ['before', 'during', 'after'] } }, required: ['title'] },
      run: i => { const t = { id: uid('t'), title: String(i.title).slice(0, 140), due: /^\d{4}-\d\d-\d\d$/.test(i.due || '') ? i.due : '', phase: ['before', 'during', 'after'].includes(i.when) ? i.when : phase(trip) === 'during' ? 'during' : 'before', done: false, note: '' }; putIn(trip, 'tasks', t); log.push('Task: ' + t.title); return { ok: true }; },
    },
    {
      name: 'add_packing_item', description: 'Add an item to the packing list.',
      input_schema: { type: 'object', properties: { name: { type: 'string' }, category: { type: 'string', enum: PACK_CATS }, qty: { type: 'number' }, for: { type: 'string', description: 'Traveller name, or shared' }, to_buy: { type: 'boolean' } }, required: ['name'] },
      run: i => { const who = !i.for || /shared/i.test(i.for) ? 'shared' : findPerson(i.for); const x = { id: uid('p'), name: String(i.name).slice(0, 100), cat: PACK_CATS.includes(i.category) ? i.category : 'Travel comfort', qty: Number(i.qty) || 1, who, packed: false, toBuy: !!i.to_buy }; putIn(trip, 'packing', x); log.push('Packing: ' + x.name); return { ok: true }; },
    },
    {
      name: 'add_shopping_item', description: 'Add to the shopping list: things to buy before the trip, or souvenirs and gifts.',
      input_schema: { type: 'object', properties: { name: { type: 'string' }, list: { type: 'string', enum: ['before', 'souvenir'] }, for: { type: 'string' } }, required: ['name', 'list'] },
      run: i => { const x = { id: uid('s'), name: String(i.name).slice(0, 100), list: i.list === 'souvenir' ? 'souvenir' : 'before', forWho: String(i.for || ''), qty: 1, bought: false }; putIn(trip, 'shopping', x); log.push('Shopping: ' + x.name); return { ok: true }; },
    },
    {
      name: 'save_place', description: 'Save a place idea for a stop of the trip.',
      input_schema: { type: 'object', properties: { name: { type: 'string' }, kind: { type: 'string', enum: ['see', 'eat', 'kids', 'shop', 'pray', 'other'] }, stop_id: { type: 'string', enum: trip.legs.map(l => l.id) }, area: { type: 'string' }, note: { type: 'string' } }, required: ['name'] },
      run: i => { const x = { id: uid('pl'), name: String(i.name).slice(0, 100), kind: i.kind || 'see', leg: trip.legs.some(l => l.id === i.stop_id) ? i.stop_id : trip.legs[0]?.id, area: String(i.area || ''), note: String(i.note || '').slice(0, 300), by: 'claude' }; putIn(trip, 'places', x); log.push('Place: ' + x.name); return { ok: true }; },
    },
  ];
}

const tidy = s => String(s || '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, '').replace(/^\s*[-*]\s+/gm, '• ');

function Ask({ st, trip }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const ctrl = useRef(null);
  const end = useRef();
  const msgs = trip.chat || [];
  const key = st.settings.apiKey;
  const p = phase(trip);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.length, busy]);

  if (!key) return (
    <section className="card">
      <h2>Chat with Claude about this trip</h2>
      <p className="muted">Ask what to do this afternoon, where to find halal food near your hotel, what to do if it rains, or say "log 45 ringgit lunch" and it adds the expense for you.</p>
      <p className="muted small">This needs your own Anthropic API key, added once in Settings. Everything else in Trip Buddy works without it.</p>
      <button className="btn pri" onClick={() => go('settings')}><Icon n="cog" s={18} />Open Settings</button>
    </section>
  );

  const ideas = p === 'during'
    ? ['What’s the plan for today?', 'It’s raining. Indoor ideas nearby?', 'Log 30 ' + (trip.currencies[0] || trip.homeCurrency) + ' for lunch', 'How much have we spent so far?']
    : p === 'before'
      ? ['What have I not booked yet?', 'What am I forgetting?', 'Suggest a rainy-day plan', 'Tips for the flight with kids']
      : ['Summarise our spending', 'Who owes whom?', 'What should we do differently next time?'];

  async function send(q) {
    q = q.trim();
    if (!q || busy) return;
    if (navigator.onLine === false) return toast('The chat needs internet. Everything else works offline.');
    setText('');
    const userMsg = { id: uid('m'), role: 'user', text: q, at: Date.now() };
    up(trip, d => { d.chat = [...(d.chat || []), userMsg].slice(-80); });
    setBusy(true);
    const history = [];
    for (const m of [...msgs, userMsg].filter(m => !m.error).slice(-16)) {
      const last = history[history.length - 1];
      if (last && last.role === m.role) last.content += '\n\n' + m.text; else history.push({ role: m.role, content: m.text });
    }
    while (history.length && history[0].role !== 'user') history.shift();
    const now = new Date();
    const system = `You are Trip Buddy, a calm, practical travel companion inside a trip app. Today is ${fmtDay(iso(now))} ${iso(now).slice(0, 4)}, local time ${nowHM(now)}. The user is ${st.settings.me || 'one of the travellers'}.
Be brief: the user is often on a phone, on the move, maybe with weak signal. Use short sentences and at most 5 bullet points. No markdown headers or tables.
When the user asks to log, add or save something, call the right tool, then confirm in one line. When suggesting places, prefer real, well-known ones and say roughly how far they are if you know. If something depends on current opening hours or prices, say so.
The trip, as JSON:
${JSON.stringify(compactTrip(trip, iso(now)))}`;
    const log = [];
    ctrl.current = new AbortController();
    try {
      const reply = await chat({ apiKey: key, model: st.settings.model, system, messages: history, tools: aiTools(trip, st, log), signal: ctrl.current.signal });
      up(trip, d => { d.chat = [...(d.chat || []), { id: uid('m'), role: 'assistant', text: reply || (log.length ? 'Done.' : '…'), changes: log, at: Date.now() }]; });
    } catch (e) {
      if (e.kind !== 'cancelled') up(trip, d => { d.chat = [...(d.chat || []), { id: uid('m'), role: 'assistant', text: e.message, error: true, at: Date.now() }]; });
    } finally { setBusy(false); ctrl.current = null; }
  }

  return (
    <div className="chat">
      {msgs.length === 0 && <p className="muted small center">Claude knows this trip: the plan, bookings, money and lists. It can add expenses, plans, tasks and packing items for you.</p>}
      <div className="msgs" aria-live="polite">
        {msgs.map(m => (
          <div key={m.id} className={'msg ' + m.role + (m.error ? ' err' : '')}>
            <div className="bubble">{tidy(m.text)}</div>
            {m.changes?.length > 0 && <div className="changes">{m.changes.map((c, i) => <span key={i}><Icon n="check" s={14} />{c}</span>)}</div>}
          </div>
        ))}
        {busy && <div className="msg assistant"><div className="bubble typing"><i /><i /><i /></div></div>}
        <div ref={end} />
      </div>
      {!busy && <div className="ideas">{ideas.map(q => <button key={q} className="chip" onClick={() => send(q)}>{q}</button>)}</div>}
      <form className="composer" onSubmit={e => { e.preventDefault(); send(text); }}>
        <textarea rows={1} value={text} onChange={e => setText(e.target.value)} placeholder="Ask about your trip…" aria-label="Message"
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); send(text); } }} />
        {busy
          ? <button type="button" className="iconbtn pri" onClick={() => ctrl.current?.abort()} aria-label="Stop"><Icon n="x" /></button>
          : <button type="submit" className="iconbtn pri" disabled={!text.trim()} aria-label="Send"><Icon n="chev" /></button>}
      </form>
      {msgs.length > 0 && !busy && <button className="lnkbtn center" onClick={() => up(trip, d => { d.chat = []; })}>Clear the chat</button>}
    </div>
  );
}
