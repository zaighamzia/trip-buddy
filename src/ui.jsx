import { useState, useEffect, useRef, createContext, useContext, useCallback, useSyncExternalStore } from 'react';
import { putFile, openFile } from './lib/store.js';

// ---------- routing on the hash: #/trip/<id>/plan/itinerary ----------
const getHash = () => location.hash.replace(/^#\/?/, '');
export const useRoute = () => useSyncExternalStore(f => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, getHash).split('/').filter(Boolean);
export const go = path => { location.hash = '/' + path.replace(/^\//, ''); window.scrollTo({ top: 0 }); };

// ---------- icons ----------
const P = {
  home: 'M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5', plus: 'M12 5v14M5 12h14', back: 'M15 5l-7 7 7 7', x: 'M6 6l12 12M18 6 6 18',
  check: 'm5 12.5 4.5 4.5L19 7.5', chev: 'm9 5 7 7-7 7', cog: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm7.4 3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z',
  map: 'M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Zm0 0v14m6-12v14', cal: 'M4 6.5h16v13H4zM4 10.5h16M8.5 4v4M15.5 4v4',
  ticket: 'M3.5 7.5h17v3a2 2 0 0 0 0 4v3h-17v-3a2 2 0 0 0 0-4zM14 7.5v10', wallet: 'M3.5 7.5h17v11h-17zM3.5 7.5l2-3h13l2 3M16 13h2',
  bag: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2', list: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
  cart: 'M3.5 4.5h2.5l2 10h10l2-7H7M9.5 19.5h.01M17 19.5h.01', id: 'M3.5 6h17v12h-17zM7 14.5h4M14 10.5h3.5M14 13.5h3.5M8.5 9.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z',
  pin: 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z', star: 'm12 4 2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z',
  chat: 'M4 5.5h16v10H9l-4.5 4v-4H4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4',
  plane: 'M10.5 20.5 12 15l-6.5 2V15l6.5-4V5.5a1.5 1.5 0 0 1 3 0V11l6.5 4v2L15 15l1.5 5.5L13.5 19z', bed: 'M3 18.5v-11M3 14.5h18v4M21 14.5V12a2.5 2.5 0 0 0-2.5-2.5H11v5M6.5 12a1.5 1.5 0 1 0 0-.01',
  car: 'M5 16.5v2M19 16.5v2M3.5 16.5h17v-4l-2-5h-13l-2 5zM3.5 12.5h17', out: 'M14 4.5h5.5V10M19.5 4.5 11 13M18 14v5.5H4.5V6H10',
  copy: 'M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4', eye: 'M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12Zm9.5 2.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  clip: 'm15.5 7-6.8 6.8a2 2 0 0 0 2.8 2.8l7-7a4 4 0 0 0-5.7-5.6l-7 7a6 6 0 0 0 8.5 8.5L21 12.8', share: 'M12 3.5v12M7.5 8 12 3.5 16.5 8M5 12.5v7h14v-7',
  phone: 'M6.5 3.5h3l1.5 4.5-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4.5 1.5v3a2 2 0 0 1-2 2A16.5 16.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z',
  spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6', trash: 'M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  swap: 'M7 4.5 3.5 8 7 11.5M3.5 8h13M17 12.5l3.5 3.5-3.5 3.5M20.5 16h-13', globe: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5Z',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 6',
  shield: 'M12 3.5 5 6.5v5c0 4.5 3 7.7 7 9 4-1.3 7-4.5 7-9v-5z', download: 'M12 4v12M7.5 11.5 12 16l4.5-4.5M5 20h14', edit: 'M4.5 19.5h4l10-10-4-4-10 10zM13 7l4 4',
};
export const Icon = ({ n, s = 20 }) => (
  <svg className="ic" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n] || P.star} /></svg>
);

// ---------- toast ----------
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastHost({ children }) {
  const [msg, setMsg] = useState('');
  const t = useRef();
  const show = useCallback(m => { setMsg(m); clearTimeout(t.current); t.current = setTimeout(() => setMsg(''), 2800); }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className={'toast' + (msg ? ' show' : '')} role="status" aria-live="polite">{msg}</div>
    </ToastCtx.Provider>
  );
}

// ---------- building blocks ----------
export function Sheet({ title, onClose, children, footer, wide }) {
  const ref = useRef();
  useEffect(() => {
    const k = e => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    setTimeout(() => ref.current?.querySelector('input,textarea,select,button.focus-first')?.focus(), 30);
    return () => { removeEventListener('keydown', k); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={'sheet' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="sheethead"><h2>{title}</h2><button className="iconbtn" onClick={onClose} aria-label="Close"><Icon n="x" /></button></div>
        <div className="sheetbody">{children}</div>
        {footer && <div className="sheetfoot">{footer}</div>}
      </div>
    </div>
  );
}

export function Chips({ value, options, onChange, multi, small }) {
  const has = v => (multi ? (value || []).includes(v) : value === v);
  const flip = v => onChange(multi ? (has(v) ? value.filter(x => x !== v) : [...(value || []), v]) : v);
  return (
    <div className={'chips' + (small ? ' sm' : '')} role={multi ? 'group' : 'radiogroup'}>
      {options.map(([v, l]) => (
        <button type="button" key={v} className={'chip' + (has(v) ? ' on' : '')} role={multi ? 'checkbox' : 'radio'} aria-checked={has(v)} onClick={() => flip(v)}>{l}</button>
      ))}
    </div>
  );
}

export function Field({ label, hint, children, inline }) {
  return (
    <label className={'field' + (inline ? ' inline' : '')}>
      <span className="flabel">{label}</span>
      {children}
      {hint && <span className="fhint">{hint}</span>}
    </label>
  );
}

export function Files({ files = [], onChange }) {
  const toast = useToast();
  const inp = useRef();
  return (
    <div className="files">
      {files.map(f => (
        <span key={f.id} className={'filechip' + (f.missing ? ' missing' : '')}>
          <button type="button" onClick={async () => { if (f.missing || !(await openFile(f.id))) toast('That file is on another phone'); }}><Icon n="clip" s={15} />{f.name}</button>
          <button type="button" className="fx" aria-label={'Remove ' + f.name} onClick={() => onChange(files.filter(x => x.id !== f.id))}><Icon n="x" s={14} /></button>
        </span>
      ))}
      <button type="button" className="ghostbtn" onClick={() => inp.current.click()}><Icon n="clip" s={16} />Attach a file or photo</button>
      <input ref={inp} type="file" hidden multiple accept="image/*,application/pdf" onChange={async e => {
        const added = [];
        for (const f of e.target.files) added.push(await putFile(f));
        onChange([...files, ...added]);
        e.target.value = '';
      }} />
    </div>
  );
}

// Schema-driven form used for bookings, places, documents, tasks and more.
// field: {k, label, type: text|textarea|date|time|number|select|chips|multi|toggle|money|person|files|url, options, hint, half}
export function Form({ fields, value, onChange, trip }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  return (
    <div className="form">
      {fields.map(f => {
        if (f.show && !f.show(value)) return null;
        const v = value[f.k];
        let input;
        switch (f.type) {
          case 'textarea': input = <textarea rows={3} value={v || ''} onChange={e => set(f.k, e.target.value)} placeholder={f.ph || ''} />; break;
          case 'date': input = <input type="date" value={v || ''} onChange={e => set(f.k, e.target.value)} />; break;
          case 'time': input = <input type="time" value={v || ''} onChange={e => set(f.k, e.target.value)} />; break;
          case 'number': input = <input inputMode="decimal" value={v ?? ''} onChange={e => set(f.k, e.target.value)} placeholder={f.ph || '0'} />; break;
          case 'select': input = <select value={v || ''} onChange={e => set(f.k, e.target.value)}>{f.options.map(([o, l]) => <option key={o} value={o}>{l}</option>)}</select>; break;
          case 'chips': return <div key={f.k} className="field"><span className="flabel">{f.label}</span><Chips value={v} options={f.options} onChange={x => set(f.k, x)} small /></div>;
          case 'multi': return <div key={f.k} className="field"><span className="flabel">{f.label}</span><Chips multi value={v || []} options={f.options} onChange={x => set(f.k, x)} small /></div>;
          case 'toggle': return <label key={f.k} className="toggle"><input type="checkbox" checked={!!v} onChange={e => set(f.k, e.target.checked)} /><span>{f.label}</span></label>;
          case 'money': {
            const cur = value[f.cur || 'currency'] || trip.homeCurrency;
            input = (
              <span className="money-in">
                <input inputMode="decimal" value={v ?? ''} onChange={e => set(f.k, e.target.value)} placeholder="0" />
                <select value={cur} onChange={e => set(f.cur || 'currency', e.target.value)} aria-label="Currency">
                  {[trip.homeCurrency, ...(trip.currencies || [])].filter((c, i, a) => c && a.indexOf(c) === i).map(c => <option key={c}>{c}</option>)}
                </select>
              </span>
            );
            break;
          }
          case 'person': input = <select value={v || ''} onChange={e => set(f.k, e.target.value)}><option value="">{f.none || 'Everyone'}</option>{trip.travellers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>; break;
          case 'files': return <div key={f.k} className="field"><span className="flabel">{f.label}</span><Files files={v || []} onChange={x => set(f.k, x)} /></div>;
          case 'url': input = <input type="url" inputMode="url" value={v || ''} onChange={e => set(f.k, e.target.value.trim())} placeholder="https://" />; break;
          default: input = <input value={v || ''} onChange={e => set(f.k, e.target.value)} placeholder={f.ph || ''} autoComplete="off" />;
        }
        return <Field key={f.k} label={f.label} hint={f.hint}>{input}</Field>;
      })}
    </div>
  );
}

export function ItemSheet({ title, fields, initial, trip, onSave, onDelete, onClose, extra }) {
  const [v, setV] = useState(initial);
  return (
    <Sheet title={title} onClose={onClose} footer={<>
      {onDelete && <button className="btn danger" onClick={() => { onDelete(); onClose(); }}><Icon n="trash" s={18} />Delete</button>}
      <button className="btn pri grow" onClick={() => { onSave(v); onClose(); }}><Icon n="check" s={18} />Save</button>
    </>}>
      <Form fields={fields} value={v} onChange={setV} trip={trip} />
      {extra && extra(v, setV)}
    </Sheet>
  );
}

export const Bar = ({ value, max, warn }) => (
  <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={max || 1} aria-valuenow={value || 0}>
    <i style={{ width: Math.min(100, max ? (value / max) * 100 : 0) + '%' }} className={warn && value > max ? 'over' : ''} />
  </div>
);
export const Empty = ({ title, children, action }) => (
  <div className="empty"><p className="strong">{title}</p>{children && <p className="muted small">{children}</p>}{action}</div>
);
export function Copy({ text, label }) {
  const toast = useToast();
  return <button type="button" className="iconbtn sm" aria-label={'Copy ' + (label || text)} onClick={async () => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Copy is blocked here'); } }}><Icon n="copy" s={16} /></button>;
}
export const Ext = ({ href, children }) => (href && /^https:\/\//.test(href) ? <a className="lnk" href={href} target="_blank" rel="noopener noreferrer">{children}<Icon n="out" s={14} /></a> : <span>{children}</span>);
