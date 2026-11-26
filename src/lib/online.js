// The few things that use the internet. Each one is optional: the app works without them.

// Weather: Open-Meteo (free, no key). Uses the forecast when the dates are close,
// otherwise last year's weather on the same dates as a guide.
export async function geocode(name) {
  const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + encodeURIComponent(name));
  if (!r.ok) throw new Error('geocode ' + r.status);
  const j = await r.json();
  const g = j.results?.[0];
  return g ? { lat: g.latitude, lon: g.longitude, country: g.country, cc: g.country_code, label: [g.name, g.admin1, g.country].filter(Boolean).join(', ') } : null;
}

export async function weatherFor(lat, lon, start, end) {
  const today = new Date().toISOString().slice(0, 10);
  const in16 = new Date(Date.now() + 15 * 864e5).toISOString().slice(0, 10);
  const daily = 'temperature_2m_max,temperature_2m_min,precipitation_sum';
  let url, basis;
  if (start >= today && end <= in16) {
    url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=${daily}&timezone=auto&start_date=${start}&end_date=${end}`;
    basis = 'forecast';
  } else {
    const back = d => (Number(d.slice(0, 4)) - 1) + d.slice(4).replace('-02-29', '-02-28');
    let s = start, e = end;
    while (e >= today) { s = back(s); e = back(e); }
    url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&daily=${daily}&timezone=auto&start_date=${s}&end_date=${e}`;
    basis = 'last year';
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error('weather ' + r.status);
  const d = (await r.json()).daily;
  if (!d?.temperature_2m_max?.length) return null;
  const avg = a => a.filter(x => x != null).reduce((p, x) => p + x, 0) / Math.max(1, a.filter(x => x != null).length);
  const rainDays = d.precipitation_sum.filter(x => x >= 1).length;
  return { tmax: Math.round(avg(d.temperature_2m_max)), tmin: Math.round(avg(d.temperature_2m_min)), rainDays, days: d.time.length, rainy: rainDays / d.time.length >= 0.3, basis };
}

// Exchange rates: open.er-api.com (free, no key). Returns units of each currency per 1 home unit.
export async function fetchRates(home, wanted) {
  const r = await fetch('https://open.er-api.com/v6/latest/' + encodeURIComponent(home));
  if (!r.ok) throw new Error('rates ' + r.status);
  const j = await r.json();
  if (j.result !== 'success') throw new Error('rates unavailable');
  const out = {};
  for (const c of wanted) if (j.rates[c]) out[c] = +j.rates[c].toPrecision(6);
  return { rates: out, at: Date.now() };
}

// Today's forecast for where you are, for the buddy's Today screen.
export async function todayWeather(lat, lon) {
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=2`);
  if (!r.ok) throw new Error('weather ' + r.status);
  const d = (await r.json()).daily;
  const day = i => ({ date: d.time[i], tmax: Math.round(d.temperature_2m_max[i]), tmin: Math.round(d.temperature_2m_min[i]), rain: d.precipitation_probability_max?.[i] ?? null, code: d.weather_code?.[i] ?? null });
  return { today: day(0), tomorrow: day(1), at: Date.now() };
}
export function weatherWord(code) {
  if (code == null) return '';
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Cloudy';
  if (code <= 48) return 'Fog';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Showers';
  if (code <= 86) return 'Snow showers';
  return 'Thunderstorms';
}
