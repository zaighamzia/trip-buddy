// Everything is saved on this device in IndexedDB, so the app works with no internet.
import { createStore, get, set, del, entries } from 'idb-keyval';
import { useSyncExternalStore } from 'react';

const db = createStore('trip-buddy', 'kv');
let state = { ready: false, trips: {}, settings: { apiKey: '', model: 'claude-sonnet-5-5', me: '' } };
const subs = new Set();
const emit = () => { state = { ...state }; subs.forEach(f => f()); };

export async function init() {
  try {
    const all = await entries(db);
    for (const [k, v] of all) {
      if (typeof k !== 'string') continue;
      if (k.startsWith('trip:')) state.trips[v.id] = v;
      if (k === 'settings') state.settings = { ...state.settings, ...v };
    }
  } catch (e) { console.warn('storage unavailable', e); }
  state.ready = true;
  emit();
  try { await navigator.storage?.persist?.(); } catch {}
}

export const useStore = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => state);

export function saveTrip(t) {
  const trip = { ...t, updatedAt: Date.now() };
  state.trips = { ...state.trips, [trip.id]: trip };
  emit();
  set('trip:' + trip.id, trip, db).catch(e => console.warn('save failed', e));
  return trip;
}
// update(id, draft => { ...mutate... })
export function updateTrip(id, fn) {
  const cur = state.trips[id];
  if (!cur) return;
  const draft = structuredClone(cur);
  const res = fn(draft);
  return saveTrip(res || draft);
}
export async function deleteTrip(id) {
  const t = state.trips[id];
  const { [id]: _, ...rest } = state.trips;
  state.trips = rest;
  emit();
  await del('trip:' + id, db);
  for (const f of collectFiles(t)) await del('file:' + f, db).catch(() => {});
}
export function saveSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  emit();
  set('settings', state.settings, db).catch(() => {});
}

// ---------- attachments (tickets, scans, receipts) ----------
export async function putFile(file) {
  const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await set('file:' + id, { name: file.name, type: file.type, size: file.size, blob: file }, db);
  return { id, name: file.name, type: file.type, size: file.size };
}
export const getFile = id => get('file:' + id, db);
export const delFile = id => del('file:' + id, db);
export async function openFile(id) {
  const f = await getFile(id);
  if (!f) return false;
  const url = URL.createObjectURL(f.blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
function collectFiles(t) {
  if (!t) return [];
  const ids = [];
  for (const k of ['bookings', 'docs', 'expenses']) for (const x of t[k] || []) for (const a of x.files || []) ids.push(a.id);
  return ids;
}

// ---------- sharing ----------
export function exportTrip(t) {
  const data = JSON.stringify({ app: 'trip-buddy', v: 1, exportedAt: new Date().toISOString(), trip: t }, null, 1);
  return new File([data], (t.name || 'trip').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.trip.json', { type: 'application/json' });
}
export async function importTrip(file, { asCopy = true } = {}) {
  const text = await file.text();
  const data = JSON.parse(text);
  const t = data.trip || data;
  if (!t || !Array.isArray(t.legs) || !Array.isArray(t.travellers)) throw new Error('This file is not a Trip Buddy trip.');
  const trip = structuredClone(t);
  // attachments live on the device that made them
  for (const k of ['bookings', 'docs', 'expenses']) for (const x of trip[k] || []) if (x.files?.length) x.files = x.files.map(f => ({ ...f, missing: true }));
  if (asCopy && state.trips[trip.id]) trip.id = trip.id + '-' + Math.random().toString(36).slice(2, 6);
  for (const k of ['days', 'places', 'bookings', 'expenses', 'packing', 'tasks', 'shopping', 'docs', 'contacts']) trip[k] = trip[k] || [];
  trip.profile = trip.profile || {};
  trip.budget = trip.budget || { total: 0, categories: [] };
  return saveTrip(trip);
}
export async function shareOrDownload(file) {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: file.name }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'downloaded';
}
