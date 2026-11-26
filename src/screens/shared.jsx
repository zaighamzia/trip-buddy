// Pieces used by both the planner and the buddy: field lists, the expense sheet and small helpers.
import { useState } from 'react';
import { Icon, Sheet, Chips, Field, Files, Form, useToast } from '../ui.jsx';
import { updateTrip } from '../lib/store.js';
import { uid, iso, toHome, money, payers, tripCurrencies, fmtDay, legOn, dateRange, tripDates, addDays, diffDays } from '../lib/model.js';
import { BOOKING_TYPES, BOOKING_STATUS, ITEM_KINDS, DOC_TYPES, PACK_CATS, BUDGET_CATS } from '../lib/templates.js';

export const up = (trip, fn) => updateTrip(trip.id, fn);
export const putIn = (trip, key, item) => up(trip, d => {
  d[key] = d[key] || [];
  const i = d[key].findIndex(x => x.id === item.id);
  if (i >= 0) d[key][i] = item; else d[key].push(item);
});
export const dropFrom = (trip, key, id) => up(trip, d => { d[key] = (d[key] || []).filter(x => x.id !== id); });

export const person = (trip, id) => trip.travellers.find(p => p.id === id);
export const nameOf = (trip, id) => (id === 'shared' || !id ? 'Shared' : person(trip, id)?.name || '—');
export function meId(trip, st) {
  const me = (st?.settings?.me || '').trim().toLowerCase();
  return (me && trip.travellers.find(p => p.name.trim().toLowerCase() === me)?.id) || payers(trip)[0]?.id || trip.travellers[0]?.id || '';
}
export const dayOptions = trip => trip.days.map((d, i) => [d.date, 'Day ' + (i + 1) + ' · ' + fmtDay(d.date) + (legOn(trip, d.date) ? ' · ' + legOn(trip, d.date).place : '')]);

export const TYPE_ICON = { flight: 'plane', stay: 'bed', transport: 'car', car: 'car', activity: 'ticket', insurance: 'shield', visa: 'id', other: 'star' };
export const KIND_ICON = { activity: 'star', meal: 'cart', transport: 'car', rest: 'sun', flight: 'plane', stay: 'bed', note: 'list' };
export const BOOKING_CAT = { flight: 'Flights', stay: 'Stays', transport: 'Transport', car: 'Transport', activity: 'Activities & tickets', insurance: 'Insurance & visas', visa: 'Insurance & visas', other: 'Other' };
export const label = (list, v) => (list.find(x => x[0] === v) || [v, v])[1];

// ---------- field lists for the generic item sheet ----------
const hasRoute = v => ['flight', 'transport', 'car'].includes(v.type);
const hasEnd = v => ['stay', 'car', 'insurance', 'activity', 'visa'].includes(v.type);
export const bookingFields = trip => [
  { k: 'type', label: 'Type', type: 'chips', options: BOOKING_TYPES },
  { k: 'title', label: 'What', ph: 'Hotel in the old town' },
  { k: 'status', label: 'Status', type: 'chips', options: BOOKING_STATUS },
  { k: 'start', label: v => (v.type === 'stay' ? 'Check in' : 'Date'), type: 'date' },
  { k: 'time', label: 'Time', type: 'time', show: v => v.type !== 'stay' && v.type !== 'insurance' },
  { k: 'end', label: v => (v.type === 'stay' ? 'Check out' : 'Until'), type: 'date', show: hasEnd },
  { k: 'endTime', label: 'Arrives', type: 'time', show: v => v.type === 'flight' || v.type === 'transport' },
  { k: 'from', label: 'From', show: hasRoute },
  { k: 'to', label: 'To', show: hasRoute },
  { k: 'address', label: 'Address', show: v => v.type === 'stay' || v.type === 'activity' || v.type === 'car', type: 'textarea' },
  { k: 'provider', label: v => (v.type === 'flight' ? 'Airline and flight number' : 'Booked with'), ph: '' },
  { k: 'ref', label: 'Booking reference' },
  { k: 'cost', label: 'Cost', type: 'money' },
  { k: 'paidBy', label: 'Paid by', type: 'select', options: [['', 'Not paid yet'], ...trip.travellers.map(p => [p.id, p.name])], show: v => v.status === 'paid' },
  { k: 'cancelBy', label: 'Free cancellation until', type: 'date', show: v => v.status !== 'idea' },
  { k: 'phone', label: 'Phone', show: v => v.type === 'stay' || v.type === 'car' },
  { k: 'link', label: 'Link', type: 'url' },
  { k: 'note', label: 'Notes', type: 'textarea', ph: 'Baggage, seats, cot requested…' },
  { k: 'files', label: 'Tickets and confirmations', type: 'files' },
];

export const itemFields = trip => [
  { k: 'title', label: 'What', ph: 'Aquarium, lunch, nap…' },
  { k: 'kind', label: 'Kind', type: 'chips', options: ITEM_KINDS },
  { k: 'date', label: 'Day', type: 'select', options: dayOptions(trip) },
  { k: 'time', label: 'From', type: 'time' },
  { k: 'end', label: 'Until', type: 'time' },
  { k: 'place', label: 'Where', ph: 'Name or address, for the map' },
  { k: 'cost', label: 'Expected cost', type: 'money' },
  { k: 'note', label: 'Notes', type: 'textarea' },
];

export const PLACE_KINDS = [['see', 'See'], ['eat', 'Eat'], ['kids', 'For kids'], ['shop', 'Shop'], ['pray', 'Pray'], ['other', 'Other']];
export const placeFields = trip => [
  { k: 'name', label: 'Place', ph: 'Name of the place' },
  { k: 'kind', label: 'Kind', type: 'chips', options: PLACE_KINDS },
  { k: 'leg', label: 'Stop', type: 'select', options: trip.legs.map(l => [l.id, l.place]) },
  { k: 'area', label: 'Area or address' },
  { k: 'must', label: 'Must do', type: 'toggle' },
  { k: 'link', label: 'Link', type: 'url' },
  { k: 'note', label: 'Notes', type: 'textarea', ph: 'Opening hours, price, tips…' },
];

export const docFields = trip => [
  { k: 'type', label: 'Document', type: 'chips', options: DOC_TYPES },
  { k: 'who', label: 'Whose', type: 'select', options: [['', 'Shared'], ...trip.travellers.map(p => [p.id, p.name])] },
  { k: 'title', label: 'Name (optional)', ph: 'Malaysia eVisa' },
  { k: 'number', label: 'Number' },
  { k: 'country', label: 'Issued by' },
  { k: 'expires', label: 'Expires', type: 'date' },
  { k: 'note', label: 'Notes', type: 'textarea' },
  { k: 'files', label: 'Scans and photos', type: 'files' },
  { k: 'link', label: 'Link to a copy online (optional)', type: 'url', hint: 'For example a Google Drive file. Needs internet to open.' },
];

export const contactFields = () => [
  { k: 'name', label: 'Name' },
  { k: 'role', label: 'Who they are', ph: 'Hotel, driver, embassy, insurance…' },
  { k: 'phone', label: 'Phone' },
  { k: 'email', label: 'Email' },
  { k: 'note', label: 'Notes', type: 'textarea' },
];

export const taskFields = () => [
  { k: 'title', label: 'Task' },
  { k: 'due', label: 'Due', type: 'date' },
  { k: 'phase', label: 'When', type: 'chips', options: [['before', 'Before'], ['during', 'During'], ['after', 'After']] },
  { k: 'note', label: 'Notes', type: 'textarea' },
];

export const packFields = trip => [
  { k: 'name', label: 'Item' },
  { k: 'cat', label: 'Category', type: 'select', options: PACK_CATS.map(c => [c, c]) },
  { k: 'who', label: 'For', type: 'select', options: [['shared', 'Shared'], ...trip.travellers.map(p => [p.id, p.name])] },
  { k: 'qty', label: 'How many', type: 'number', ph: '1' },
  { k: 'toBuy', label: 'Need to buy this', type: 'toggle' },
];

export const shopFields = trip => [
  { k: 'name', label: 'Item' },
  { k: 'list', label: 'List', type: 'chips', options: [['before', 'Before the trip'], ['souvenir', 'Souvenirs and gifts']] },
  { k: 'forWho', label: 'For', ph: 'Mum, office, me…', show: v => v.list === 'souvenir' },
  { k: 'qty', label: 'How many', type: 'number', ph: '1' },
  { k: 'est', label: 'Rough price', type: 'money' },
  { k: 'where', label: 'Where to buy' },
  { k: 'note', label: 'Notes', type: 'textarea' },
];

// Form labels can be functions of the value. Wrap the generic Form to resolve them.
export function resolve(fields, v) { return fields.map(f => (typeof f.label === 'function' ? { ...f, label: f.label(v) } : f)); }

// ---------- saving a booking (keeps a linked expense in step) ----------
export function saveBooking(trip, b, st) {
  up(trip, d => {
    const i = d.bookings.findIndex(x => x.id === b.id);
    const nb = { ...b };
    const cost = Number(nb.cost) || 0;
    if (nb.status === 'paid' && cost) {
      const ex = nb.expenseId && d.expenses.find(e => e.id === nb.expenseId);
      const fields = { title: nb.title, amount: cost, currency: nb.currency || d.homeCurrency, category: BOOKING_CAT[nb.type] || 'Other', paidBy: nb.paidBy || meId(d, st) };
      if (ex) Object.assign(ex, fields);
      else { const id = uid('e'); d.expenses.push({ id, date: iso(), note: 'From bookings', split: { mode: 'equal', among: [] }, files: [], ...fields }); nb.expenseId = id; }
    }
    if (i >= 0) d.bookings[i] = nb; else d.bookings.push(nb);
  });
}

// ---------- the expense sheet (with splitting) ----------
export function ExpenseSheet({ trip, st, initial, onClose }) {
  const toast = useToast();
  const isNew = !initial?.id;
  const [v, setV] = useState(() => ({
    id: uid('e'), date: iso(), title: '', amount: '', currency: trip.currencies?.[0] || trip.homeCurrency,
    category: 'Food & drinks', paidBy: meId(trip, st), split: { mode: 'equal', among: [] }, note: '', files: [],
    ...(initial || {}),
  }));
  const set = p => setV(x => ({ ...x, ...p }));
  const pay = payers(trip);
  const among = v.split?.among?.length ? v.split.among : pay.map(p => p.id);
  const home = toHome(trip, v.amount, v.currency);
  const missingRate = v.currency !== trip.homeCurrency && !Number(trip.rates?.[v.currency]);
  const save = () => {
    const amount = Number(String(v.amount).replace(/,/g, ''));
    if (!amount) return toast('Add an amount');
    putIn(trip, 'expenses', { ...v, amount, title: v.title.trim() || label(BUDGET_CATS.map(([n]) => [n, n]), v.category) });
    toast(isNew ? 'Expense added' : 'Saved');
    onClose();
  };
  return (
    <Sheet title={isNew ? 'Add an expense' : 'Edit expense'} onClose={onClose} footer={<>
      {!isNew && <button className="btn danger" onClick={() => { dropFrom(trip, 'expenses', v.id); onClose(); }}><Icon n="trash" s={18} />Delete</button>}
      <button className="btn pri grow" onClick={save}><Icon n="check" s={18} />Save</button>
    </>}>
      <div className="form">
        <Field label="Amount">
          <span className="money-in big">
            <input inputMode="decimal" value={v.amount} onChange={e => set({ amount: e.target.value })} placeholder="0" aria-label="Amount" />
            <select value={v.currency} onChange={e => set({ currency: e.target.value })} aria-label="Currency">{tripCurrencies(trip).map(c => <option key={c}>{c}</option>)}</select>
          </span>
          {v.currency !== trip.homeCurrency && Number(v.amount) > 0 && (missingRate
            ? <span className="fhint warnt">No exchange rate for {v.currency} yet. Add one in Budget.</span>
            : <span className="fhint">About {money(home, trip.homeCurrency)}</span>)}
        </Field>
        <Field label="What for"><input value={v.title} onChange={e => set({ title: e.target.value })} placeholder="Lunch, taxi, tickets…" /></Field>
        <div className="field"><span className="flabel">Category</span>
          <Chips small value={v.category} options={trip.budget.categories.map(c => [c.name, c.name])} onChange={c => set({ category: c })} />
        </div>
        <div className="grid2">
          <Field label="Date"><input type="date" value={v.date} onChange={e => set({ date: e.target.value })} /></Field>
          <Field label="Paid by"><select value={v.paidBy} onChange={e => set({ paidBy: e.target.value })}>{trip.travellers.filter(p => p.kind === 'adult').map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        </div>
        {pay.length > 1 && (
          <div className="field"><span className="flabel">Split</span>
            <Chips small value={v.split.mode} options={[['equal', 'Equally'], ['shares', 'By shares'], ['none', 'Not shared']]} onChange={m => set({ split: { ...v.split, mode: m } })} />
            {v.split.mode === 'equal' && <Chips small multi value={among} options={pay.map(p => [p.id, p.name])} onChange={a => set({ split: { ...v.split, among: a } })} />}
            {v.split.mode === 'shares' && (
              <div className="shares">{pay.map(p => (
                <label key={p.id} className="share"><span>{p.name}</span>
                  <input inputMode="decimal" value={v.split.shares?.[p.id] ?? ''} placeholder="0" onChange={e => set({ split: { ...v.split, among: pay.map(x => x.id), shares: { ...(v.split.shares || {}), [p.id]: e.target.value } } })} aria-label={'Share for ' + p.name} />
                </label>))}
                <span className="fhint">For example 2 and 1 means the first person pays two thirds.</span>
              </div>
            )}
            {v.split.mode === 'none' && <span className="fhint">Only the person who paid. Not counted in who owes whom.</span>}
          </div>
        )}
        <Field label="Notes"><textarea rows={2} value={v.note} onChange={e => set({ note: e.target.value })} /></Field>
        <div className="field"><span className="flabel">Receipt</span><Files files={v.files} onChange={f => set({ files: f })} /></div>
      </div>
    </Sheet>
  );
}

// A sheet driven by a field list, used for everything except expenses.
export function EditSheet({ title, fields, initial, trip, onSave, onDelete, onClose, children }) {
  const [v, setV] = useState(initial);
  return (
    <Sheet title={title} onClose={onClose} footer={<>
      {onDelete && <button className="btn danger" onClick={() => { onDelete(v); onClose(); }}><Icon n="trash" s={18} />Delete</button>}
      <button className="btn pri grow" onClick={() => { onSave(v); onClose(); }}><Icon n="check" s={18} />Save</button>
    </>}>
      <Form fields={resolve(fields, v)} value={v} onChange={setV} trip={trip} />
      {children && children(v, setV)}
    </Sheet>
  );
}

// Weather line for a stop.
export function weatherText(w) {
  if (!w) return '';
  return w.tmax + '° / ' + w.tmin + '°' + (w.rainDays ? ' · rain on ' + w.rainDays + ' of ' + w.days + ' days' : ' · mostly dry') + (w.basis === 'last year' ? ' (last year)' : '');
}

// Document warnings: passports need 6 months after you're home, visas must cover the trip.
export function docWarning(trip, doc) {
  if (!doc.expires) return '';
  const { end } = tripDates(trip);
  const today = iso();
  if (doc.expires < today) return 'Expired';
  if (!end) return '';
  if (doc.type === 'passport' && doc.expires < addDays(end, 182)) return 'Expires less than 6 months after you return';
  if (['visa', 'residence', 'insurance', 'id', 'license'].includes(doc.type) && doc.expires < end) return 'Expires before the trip ends';
  return '';
}

export const daysTo = d => diffDays(iso(), d);
export const allDates = trip => { const { start, end } = tripDates(trip); return dateRange(start, end); };
