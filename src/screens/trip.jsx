import { useState } from 'react';
import { Icon, go, Sheet, useToast } from '../ui.jsx';
import { deleteTrip, exportTrip, shareOrDownload, saveTrip } from '../lib/store.js';
import { phase, tripDates, fmtRange, uid } from '../lib/model.js';
import { tripBadge } from './home.jsx';
import { PlanBoard, PlanSection, SECTIONS } from './plan.jsx';
import { Buddy, TABS } from './buddy.jsx';

export function Trip({ st, trip, mode, section }) {
  const toast = useToast();
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const p = phase(trip);
  const m = mode === 'plan' || mode === 'buddy' ? mode : p === 'during' ? 'buddy' : 'plan';
  const base = 'trip/' + trip.id;
  const sec = m === 'plan' ? SECTIONS.find(s => s.key === section) : null;
  const { start, end } = tripDates(trip);

  return (
    <div className={'page mode-' + m}>
      <header className="tophead">
        <div className="wrap row between">
          <button className="iconbtn light" onClick={() => go(sec ? base + '/plan' : '')} aria-label={sec ? 'Back to plan' : 'All trips'}><Icon n="back" /></button>
          <div className="seg" role="tablist" aria-label="Mode">
            <button role="tab" aria-selected={m === 'plan'} className={m === 'plan' ? 'on' : ''} onClick={() => go(base + '/plan')}><Icon n="list" s={16} />Plan</button>
            <button role="tab" aria-selected={m === 'buddy'} className={m === 'buddy' ? 'on' : ''} onClick={() => go(base + '/buddy')}><Icon n="sun" s={16} />Buddy</button>
          </div>
          <button className="iconbtn light" onClick={() => setMenu(true)} aria-label="Trip menu"><Icon n="cog" /></button>
        </div>
        {!sec && (
          <div className="wrap tripid">
            <h1>{trip.name}</h1>
            <p>{fmtRange(start, end) || 'No dates yet'} · {tripBadge(trip)}</p>
          </div>
        )}
        {sec && <div className="wrap tripid small"><h1><Icon n={sec.icon} s={22} />{sec.title}</h1></div>}
      </header>

      {m === 'plan' ? (sec ? <PlanSection st={st} trip={trip} section={sec.key} /> : <PlanBoard st={st} trip={trip} />)
        : <Buddy st={st} trip={trip} tab={TABS.some(t => t.key === section) || section === 'lists' ? section : 'today'} sub={null} />}

      {menu && (
        <Sheet title={trip.name} onClose={() => setMenu(false)}>
          <div className="menu">
            <button onClick={async () => { setMenu(false); const r = await shareOrDownload(exportTrip(trip)); if (r !== 'cancelled') toast(r === 'shared' ? 'Shared' : 'Trip file saved'); }}>
              <Icon n="share" /><span><b>Share with your group</b><small>Sends a trip file. Friends open Trip Buddy and tap Import. Photos and scans stay on this phone.</small></span>
            </button>
            <button onClick={() => { setMenu(false); go(base + '/plan/basics'); }}><Icon n="edit" /><span><b>Edit trip details</b><small>Places, dates, people, style and money</small></span></button>
            <button onClick={() => {
              const copy = structuredClone(trip);
              copy.id = uid('trip-'); copy.name = 'Copy of ' + trip.name; copy.expenses = []; copy.createdAt = Date.now();
              copy.packing.forEach(x => { x.packed = false; }); copy.tasks.forEach(x => { x.done = false; }); copy.shopping.forEach(x => { x.bought = false; });
              copy.chat = [];
              saveTrip(copy); setMenu(false); toast('Copied. Change the dates in Edit trip details.'); go('trip/' + copy.id + '/plan/basics');
            }}><Icon n="copy" /><span><b>Use as a template</b><small>Copies the plan, lists and bookings without expenses, for a similar trip</small></span></button>
            <button className="dangerrow" onClick={() => { setMenu(false); setConfirm(true); }}><Icon n="trash" /><span><b>Delete this trip</b><small>Removes it from this phone</small></span></button>
          </div>
        </Sheet>
      )}
      {confirm && (
        <Sheet title="Delete this trip?" onClose={() => setConfirm(false)} footer={<>
          <button className="btn grow" onClick={() => setConfirm(false)}>Keep it</button>
          <button className="btn danger grow" onClick={async () => { await deleteTrip(trip.id); go(''); toast('Trip deleted'); }}>Delete</button>
        </>}>
          <p>{trip.name} and its documents and receipts will be removed from this phone. Share it first if you want a copy.</p>
        </Sheet>
      )}
    </div>
  );
}
