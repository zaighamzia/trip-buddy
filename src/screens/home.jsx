import { useState, useEffect, useRef } from 'react';
import { Icon, go, Chips, Field, useToast, Sheet } from '../ui.jsx';
import { saveTrip, saveSettings, importTrip, exportTrip, shareOrDownload } from '../lib/store.js';
import { newTrip, uid, tripDates, phase, diffDays, iso, fmtRange, progress, addDays } from '../lib/model.js';
import { ACTIVITIES, PACES, FOOD, TRANSPORT, CURRENCIES } from '../lib/templates.js';
import { geocode, weatherFor, fetchRates } from '../lib/online.js';
import { chat, MODELS } from '../lib/ai.js';

// Remember the browser's install offer so the Home screen can show an Install button.
let installEvt = null;
const installSubs = new Set();
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; installSubs.forEach(f => f()); });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

function InstallCard() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force(x => x + 1); installSubs.add(f); return () => installSubs.delete(f); }, []);
  if (standalone()) return null;
  if (installEvt) return (
    <div className="card install">
      <p className="strong">Put Trip Buddy on your home screen</p>
      <p className="muted small">It then opens like an app and works with no internet.</p>
      <button className="btn pri" onClick={async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; force(x => x + 1); }}><Icon n="download" s={18} />Install</button>
    </div>
  );
  if (isIOS()) return (
    <div className="card install">
      <p className="strong">Put Trip Buddy on your home screen</p>
      <p className="muted small">In Safari, tap Share, then Add to Home Screen. It then works with no internet.</p>
    </div>
  );
  return null;
}

export function tripBadge(t, today = iso()) {
  const { start, end } = tripDates(t);
  const p = phase(t, today);
  if (p === 'draft') return 'No dates yet';
  if (p === 'before') { const k = diffDays(today, start); return k === 1 ? 'Tomorrow' : 'In ' + k + ' days'; }
  if (p === 'during') return 'Day ' + (diffDays(start, today) + 1) + ' of ' + (diffDays(start, end) + 1);
  return 'Finished';
}

export function Home({ st }) {
  const toast = useToast();
  const fileRef = useRef();
  const trips = Object.values(st.trips).sort((a, b) => {
    const pa = phase(a), pb = phase(b), rank = { during: 0, before: 1, draft: 2, after: 3 };
    return rank[pa] - rank[pb] || ((tripDates(a).start || '9') < (tripDates(b).start || '9') ? -1 : 1);
  });
  return (
    <div className="page">
      <header className="hero">
        <div className="wrap herorow">
          <div>
            <p className="brand">Trip Buddy</p>
            <h1>Plan it. Then travel with it.</h1>
          </div>
          <button className="iconbtn light" onClick={() => go('settings')} aria-label="Settings"><Icon n="cog" /></button>
        </div>
        <HeroArt />
      </header>
      <main className="wrap stack">
        <div className="row gap">
          <button className="btn pri grow" onClick={() => go('new')}><Icon n="plus" s={18} />Plan a new trip</button>
          <button className="btn" onClick={() => fileRef.current.click()}><Icon n="download" s={18} />Import</button>
          <input ref={fileRef} type="file" hidden accept=".json,application/json" onChange={async e => {
            const f = e.target.files[0]; e.target.value = '';
            if (!f) return;
            try { const t = await importTrip(f); toast('Imported ' + t.name); go('trip/' + t.id); } catch (err) { toast(err.message || 'Could not read that file'); }
          }} />
        </div>
        {trips.length === 0 && (
          <div className="card welcome">
            <p className="strong">Your trips will live here</p>
            <p className="muted">Answer a few questions and Trip Buddy builds the whole trip for you: a day-by-day plan, bookings to make, a budget, a packing list for everyone, and a checklist with dates. When you leave, it turns into your travel buddy for the trip, even with no signal.</p>
          </div>
        )}
        {trips.map(t => {
          const pr = progress(t);
          const { start, end } = tripDates(t);
          const p = phase(t);
          return (
            <button key={t.id} className={'tripcard ph-' + p} onClick={() => go('trip/' + t.id)}>
              <span className="tc-top"><span className="pill">{tripBadge(t)}</span><span className="muted small">{fmtRange(start, end)}</span></span>
              <span className="tc-name">{t.name}</span>
              <span className="muted small">{t.legs.map(l => l.place).join(' → ')} · {t.travellers.length} {t.travellers.length === 1 ? 'traveller' : 'travellers'}</span>
              {p !== 'after' && (
                <span className="tc-prog">
                  <span>Booked {pr.bookings[0]}/{pr.bookings[1]}</span>
                  <span>Packed {pr.packing[0]}/{pr.packing[1]}</span>
                  <span>Tasks {pr.tasks[0]}/{pr.tasks[1]}</span>
                </span>
              )}
            </button>
          );
        })}
        <InstallCard />
      </main>
    </div>
  );
}

function HeroArt() {
  return (
    <svg className="heroart" viewBox="0 0 400 120" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <circle cx="320" cy="44" r="22" className="sunc" />
      <path d="M0 120V92c40-10 80-14 120-6s80 20 130 12 90-30 150-20v42z" className="hill2" />
      <path d="M0 120v-14c60-12 120-10 190 0s140 8 210-6v20z" className="hill1" />
      <path d="M232 40c20-6 44-2 60 8" className="route" />
      <path d="m286 42 10 6-11 3" className="route" />
    </svg>
  );
}

// ---------- New trip wizard ----------
const blankLeg = (start = '') => ({ id: uid('l'), place: '', start, end: '' });
const STEPS = ['Where and when', 'Who is going', 'Your style', 'Money'];

export function NewTrip({ st }) {
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState('');
  const [f, setF] = useState({
    name: '', home: '', legs: [blankLeg()],
    travellers: [{ id: uid('u'), name: st.settings.me || 'Me', kind: 'adult', age: '', pays: true }],
    profile: { activities: ['city'], pace: 'balanced', food: 'any', transport: ['flight', 'ride'], naps: false, international: true, longFlight: false, climate: [] },
    homeCurrency: st.settings.homeCurrency || 'USD', currencies: [], budget: '',
  });
  const set = p => setF(x => ({ ...x, ...p }));
  const setProfile = p => setF(x => ({ ...x, profile: { ...x.profile, ...p } }));
  const setLeg = (id, p) => set({ legs: f.legs.map(l => (l.id === id ? { ...l, ...p } : l)) });
  const setPerson = (id, p) => set({ travellers: f.travellers.map(x => (x.id === id ? { ...x, ...p } : x)) });
  const hasKids = f.travellers.some(p => p.kind !== 'adult');

  const problem = () => {
    if (step === 0) {
      if (f.legs.some(l => !l.place.trim())) return 'Give every stop a place name.';
      if (f.legs.some(l => !l.start || !l.end)) return 'Add the dates for every stop.';
      if (f.legs.some(l => l.end < l.start)) return 'A stop ends before it starts.';
    }
    if (step === 1 && f.travellers.some(p => !p.name.trim())) return 'Give every traveller a name.';
    return '';
  };

  async function create() {
    setBusy('Checking the weather and exchange rates…');
    const timeout = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
    const online = navigator.onLine !== false;
    const legs = await Promise.all(f.legs.map(async l => {
      const leg = { ...l, place: l.place.trim() };
      if (!online) return leg;
      try {
        const g = await timeout(geocode(leg.place), 6000);
        if (!g) return leg;
        Object.assign(leg, { cc: g.cc, country: g.country, lat: g.lat, lon: g.lon });
        leg.weather = await timeout(weatherFor(g.lat, g.lon, leg.start, leg.end), 7000).catch(() => null);
      } catch {}
      return leg;
    }));
    let rates = {}, ratesAt = null;
    if (online && f.currencies.length) {
      try { const r = await timeout(fetchRates(f.homeCurrency, f.currencies), 6000); rates = r.rates; ratesAt = r.at; } catch {}
    }
    const t = newTrip({ ...f, legs, rates, ratesAt, budget: Number(f.budget) || 0 });
    saveTrip(t);
    saveSettings({ homeCurrency: f.homeCurrency, me: st.settings.me || f.travellers[0]?.name });
    toast('Your trip is ready');
    go('trip/' + t.id + '/plan');
  }

  const last = f.legs[f.legs.length - 1];
  return (
    <div className="page">
      <header className="bar-top">
        <div className="wrap row between">
          <button className="iconbtn" onClick={() => (step ? setStep(step - 1) : go(''))} aria-label="Back"><Icon n="back" /></button>
          <span className="strong">New trip</span>
          <span className="muted small">{step + 1} of {STEPS.length}</span>
        </div>
        <div className="steps wrap">{STEPS.map((s, i) => <span key={s} className={i <= step ? 'on' : ''} />)}</div>
      </header>
      <main className="wrap stack narrow">
        <h1 className="title">{STEPS[step]}</h1>

        {step === 0 && (
          <>
            {f.legs.map((l, i) => (
              <div key={l.id} className="card legcard">
                <div className="row between"><span className="strong">Stop {i + 1}</span>
                  {f.legs.length > 1 && <button className="iconbtn sm" onClick={() => set({ legs: f.legs.filter(x => x.id !== l.id) })} aria-label={'Remove stop ' + (i + 1)}><Icon n="trash" s={16} /></button>}
                </div>
                <Field label="City or place"><input value={l.place} onChange={e => setLeg(l.id, { place: e.target.value })} placeholder={i === 0 ? 'Langkawi' : 'Penang'} autoComplete="off" /></Field>
                <div className="grid2">
                  <Field label="From"><input type="date" value={l.start} onChange={e => setLeg(l.id, { start: e.target.value, end: l.end && l.end < e.target.value ? e.target.value : l.end })} /></Field>
                  <Field label="To"><input type="date" value={l.end} min={l.start} onChange={e => setLeg(l.id, { end: e.target.value })} /></Field>
                </div>
              </div>
            ))}
            <button className="ghostbtn" onClick={() => set({ legs: [...f.legs, blankLeg(last.end || '')] })}><Icon n="plus" s={16} />Add another stop</button>
            <Field label="Travelling from" hint="Your home city, for flights and the trip home."><input value={f.home} onChange={e => set({ home: e.target.value })} placeholder="Muscat" /></Field>
            <Field label="Trip name (optional)"><input value={f.name} onChange={e => set({ name: e.target.value })} placeholder={f.legs.map(l => l.place).filter(Boolean).join(' & ') || 'Summer in Georgia'} /></Field>
          </>
        )}

        {step === 1 && (
          <>
            {f.travellers.map((p, i) => (
              <div key={p.id} className="card legcard">
                <div className="row between"><span className="strong">{i === 0 ? 'You' : 'Traveller ' + (i + 1)}</span>
                  {i > 0 && <button className="iconbtn sm" onClick={() => set({ travellers: f.travellers.filter(x => x.id !== p.id) })} aria-label={'Remove ' + p.name}><Icon n="trash" s={16} /></button>}
                </div>
                <Field label="Name"><input value={p.name} onChange={e => setPerson(p.id, { name: e.target.value })} /></Field>
                <Chips small value={p.kind} options={[['adult', 'Adult'], ['child', 'Child 2–12'], ['infant', 'Baby under 2']]} onChange={k => setPerson(p.id, { kind: k, pays: k === 'adult' })} />
                {p.kind === 'adult' && <label className="toggle"><input type="checkbox" checked={p.pays} onChange={e => setPerson(p.id, { pays: e.target.checked })} /><span>Shares the costs</span></label>}
              </div>
            ))}
            <button className="ghostbtn" onClick={() => set({ travellers: [...f.travellers, { id: uid('u'), name: '', kind: 'adult', age: '', pays: true }] })}><Icon n="plus" s={16} />Add a traveller</button>
            <p className="muted small">People who share the costs are used for splitting expenses. A family paying from one pocket can leave only one person sharing.</p>
          </>
        )}

        {step === 2 && (
          <>
            <div className="field"><span className="flabel">What will you do?</span><Chips multi value={f.profile.activities} options={ACTIVITIES} onChange={v => setProfile({ activities: v })} /></div>
            <div className="field"><span className="flabel">Pace</span><Chips value={f.profile.pace} options={PACES} onChange={v => setProfile({ pace: v })} /></div>
            <div className="field"><span className="flabel">Getting around</span><Chips multi value={f.profile.transport} options={TRANSPORT} onChange={v => setProfile({ transport: v })} /></div>
            <div className="field"><span className="flabel">Food</span><Chips value={f.profile.food} options={FOOD} onChange={v => setProfile({ food: v })} /></div>
            <div className="field"><span className="flabel">Weather (leave empty and I'll look it up)</span><Chips multi value={f.profile.climate} options={[['hot', 'Hot'], ['cool', 'Cool'], ['cold', 'Cold'], ['rainy', 'Rainy']]} onChange={v => setProfile({ climate: v })} /></div>
            <label className="toggle"><input type="checkbox" checked={f.profile.international} onChange={e => setProfile({ international: e.target.checked })} /><span>Going abroad</span></label>
            <label className="toggle"><input type="checkbox" checked={f.profile.longFlight} onChange={e => setProfile({ longFlight: e.target.checked })} /><span>A flight over 5 hours</span></label>
            {hasKids && <label className="toggle"><input type="checkbox" checked={f.profile.naps} onChange={e => setProfile({ naps: e.target.checked })} /><span>Keep an afternoon nap and rest every day</span></label>}
          </>
        )}

        {step === 3 && (
          <>
            <Field label="Your home currency"><select value={f.homeCurrency} onChange={e => set({ homeCurrency: e.target.value, currencies: f.currencies.filter(c => c !== e.target.value) })}>{CURRENCIES.map(c => <option key={c}>{c}</option>)}</select></Field>
            <div className="field"><span className="flabel">Currencies you'll spend</span>
              <Chips multi small value={f.currencies} options={CURRENCIES.filter(c => c !== f.homeCurrency).map(c => [c, c])} onChange={v => set({ currencies: v })} />
            </div>
            <Field label={'Total budget in ' + f.homeCurrency + ' (optional)'} hint="I'll split it into categories you can change later."><input inputMode="decimal" value={f.budget} onChange={e => set({ budget: e.target.value })} placeholder="2500" /></Field>
          </>
        )}

        {problem() && <p className="warn">{problem()}</p>}
        <div className="row gap">
          {step < STEPS.length - 1
            ? <button className="btn pri grow" disabled={!!problem()} onClick={() => setStep(step + 1)}>Next<Icon n="chev" s={18} /></button>
            : <button className="btn pri grow" disabled={!!busy} onClick={create}><Icon n="spark" s={18} />{busy ? busy : 'Build my trip'}</button>}
        </div>
      </main>
    </div>
  );
}

// ---------- Settings ----------
export function Settings({ st }) {
  const toast = useToast();
  const s = st.settings;
  const [key, setKey] = useState(s.apiKey || '');
  const [show, setShow] = useState(false);
  const [testing, setTesting] = useState(false);
  const [est, setEst] = useState(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { navigator.storage?.estimate?.().then(setEst).catch(() => {}); }, []);
  return (
    <div className="page">
      <header className="bar-top"><div className="wrap row between">
        <button className="iconbtn" onClick={() => go('')} aria-label="Back"><Icon n="back" /></button>
        <span className="strong">Settings</span><span style={{ width: 44 }} />
      </div></header>
      <main className="wrap stack narrow">
        <section className="card">
          <h2>You</h2>
          <Field label="Your name"><input value={s.me || ''} onChange={e => saveSettings({ me: e.target.value })} /></Field>
        </section>
        <section className="card">
          <h2>Claude (optional)</h2>
          <p className="muted small">Add your own Anthropic API key to chat with Claude about your trip and let it draft days and suggest places. It's paid per use on your Anthropic account (usually a few cents a chat). The key stays on this phone and is sent only to Anthropic. Everything else in the app works without it.</p>
          <Field label="API key" hint="Create one at console.anthropic.com → API keys.">
            <span className="money-in"><input type={show ? 'text' : 'password'} value={key} onChange={e => setKey(e.target.value.trim())} placeholder="sk-ant-…" autoComplete="off" />
              <button type="button" className="iconbtn" onClick={() => setShow(!show)} aria-label={show ? 'Hide key' : 'Show key'}><Icon n="eye" s={18} /></button></span>
          </Field>
          <Field label="Model"><select value={s.model} onChange={e => saveSettings({ model: e.target.value })}>{MODELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <div className="row gap">
            <button className="btn pri" onClick={() => { saveSettings({ apiKey: key }); toast(key ? 'Key saved' : 'Key removed'); }}>Save key</button>
            <button className="btn" disabled={!key || testing} onClick={async () => {
              setTesting(true);
              try { const t = await chat({ apiKey: key, model: s.model, messages: [{ role: 'user', content: 'Reply with just: Ready for the trip.' }] }); toast(t || 'Connected'); saveSettings({ apiKey: key }); }
              catch (e) { toast(e.message); } finally { setTesting(false); }
            }}>{testing ? 'Testing…' : 'Test'}</button>
          </div>
        </section>
        <section className="card">
          <h2>Your data</h2>
          <p className="muted small">Trips, documents and receipts are saved only on this device{est ? ' (' + Math.round((est.usage || 0) / 1048576) + ' MB used)' : ''}. Back them up now and then, or share a trip file with your group.</p>
          <div className="row gap wrapr">
            <button className="btn" onClick={async () => { for (const t of Object.values(st.trips)) await shareOrDownload(exportTrip(t)); }} disabled={!Object.keys(st.trips).length}><Icon n="share" s={18} />Back up all trips</button>
            <button className="btn danger" onClick={() => setConfirm(true)}><Icon n="trash" s={18} />Delete everything</button>
          </div>
        </section>
        <p className="muted small center">Trip Buddy works offline once opened. Weather uses Open-Meteo and exchange rates use open.er-api.com when you're online.</p>
      </main>
      {confirm && <Sheet title="Delete everything?" onClose={() => setConfirm(false)} footer={<>
        <button className="btn grow" onClick={() => setConfirm(false)}>Keep my data</button>
        <button className="btn danger grow" onClick={async () => { indexedDB.deleteDatabase('trip-buddy'); location.hash = ''; location.reload(); }}>Delete</button>
      </>}><p>This removes every trip, document and receipt from this device. It can't be undone.</p></Sheet>}
    </div>
  );
}
