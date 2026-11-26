// End-to-end check of the built app: wizard, plan, buddy, money splits, chat, sharing, offline, layout.
// Run: npm run build && npm test   (needs Playwright installed locally or globally)
import { createRequire } from 'module';
import { spawn, execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(path.join(execSync('npm root -g').toString().trim(), 'playwright')); }
const { chromium } = pw;

const PORT = 4178;
const APP = `http://localhost:${PORT}/trip-buddy/`;
const SHOTS = process.env.SHOTS || '';
const pad = n => String(n).padStart(2, '0');
const isoOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const day = k => { const d = new Date(); d.setDate(d.getDate() + k); return isoOf(d); };

let failures = 0;
const ok = (cond, msg) => { if (cond) console.log('  ✓ ' + msg); else { failures++; console.log('  ✗ ' + msg); } };

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe', detached: true });
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('preview did not start')), 20000);
  server.stdout.on('data', d => { if (String(d).includes(String(PORT))) { clearTimeout(t); res(); } });
});

const browser = await chromium.launch();
const errors = [];
async function mocks(ctx) {
  await ctx.route(/geocoding-api\.open-meteo\.com/, r => r.fulfill({ json: { results: [{ name: 'Langkawi', latitude: 6.35, longitude: 99.8, country: 'Malaysia', country_code: 'MY', admin1: 'Kedah' }] } }));
  await ctx.route(/(archive-)?api\.open-meteo\.com\/v1\/(forecast|archive)/, r => {
    const u = new URL(r.request().url());
    if (u.searchParams.get('forecast_days')) return r.fulfill({ json: { daily: { time: [day(0), day(1)], temperature_2m_max: [31, 30], temperature_2m_min: [24, 24], precipitation_probability_max: [60, 40], weather_code: [80, 2] } } });
    const s = u.searchParams.get('start_date'), e = u.searchParams.get('end_date');
    const time = []; for (let d = new Date(s); isoOf(d) <= e; d.setDate(d.getDate() + 1)) time.push(isoOf(d));
    return r.fulfill({ json: { daily: { time, temperature_2m_max: time.map(() => 31), temperature_2m_min: time.map(() => 24), precipitation_sum: time.map((_, i) => (i % 2 ? 5 : 0)) } } });
  });
  await ctx.route(/open\.er-api\.com/, r => r.fulfill({ json: { result: 'success', rates: { OMR: 1, MYR: 11.6, USD: 2.6 } } }));
  let turn = 0;
  await ctx.route(/api\.anthropic\.com/, async r => {
    const body = JSON.parse(r.request().postData() || '{}');
    const last = body.messages[body.messages.length - 1];
    if (Array.isArray(last.content) && last.content[0]?.type === 'tool_result') return r.fulfill({ json: { content: [{ type: 'text', text: 'Logged **45 MYR** for lunch.' }], stop_reason: 'end_turn' } });
    if (!body.tools) return r.fulfill({ json: { content: [{ type: 'text', text: 'Ready for the trip.' }], stop_reason: 'end_turn' } });
    turn++;
    return r.fulfill({ json: { content: [{ type: 'text', text: '' }, { type: 'tool_use', id: 'tu' + turn, name: 'add_expense', input: { title: 'Lunch', amount: 45, currency: 'MYR', category: 'Food & drinks' } }], stop_reason: 'tool_use' } });
  });
}
async function noOverflow(page, label) {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(o <= 0, label + ': no sideways scrolling' + (o > 0 ? ' (' + o + 'px)' : ''));
}
const shot = async (page, name, full = true) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: full }); } };

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, serviceWorkers: 'allow' });
  await mocks(ctx);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });

  console.log('Home and wizard');
  await page.goto(APP);
  await page.getByText('Plan a new trip').waitFor();
  await noOverflow(page, 'Home');
  await shot(page, '01-home');
  await page.getByText('Plan a new trip').click();
  const inputs = page.locator('main input');
  await inputs.nth(0).fill('Langkawi');
  await page.locator('main input[type=date]').nth(0).fill(day(-2));
  await page.locator('main input[type=date]').nth(1).fill(day(2));
  await page.getByText('Add another stop').click();
  await page.locator('.legcard').nth(1).locator('input').first().fill('Kuala Lumpur');
  await page.locator('.legcard').nth(1).locator('input[type=date]').nth(1).fill(day(6));
  await page.getByPlaceholder('Muscat').fill('Muscat');
  await shot(page, '02-wizard-where');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.locator('.legcard input').first().fill('Syed');
  await page.getByText('Add a traveller').click();
  await page.locator('.legcard').nth(1).locator('input').first().fill('Kainat');
  await page.getByText('Add a traveller').click();
  await page.locator('.legcard').nth(2).locator('input').first().fill('Haala');
  await page.locator('.legcard').nth(2).getByText('Child 2–12').click();
  await page.getByText('Add a traveller').click();
  await page.locator('.legcard').nth(3).locator('input').first().fill('Mirha');
  await page.locator('.legcard').nth(3).getByText('Baby under 2').click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('checkbox', { name: 'Beach and pool' }).click();
  await page.getByRole('radio', { name: 'Relaxed' }).click();
  await page.getByRole('radio', { name: 'Halal' }).click();
  await page.getByText('Keep an afternoon nap').click();
  await shot(page, '03-wizard-style');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.locator('select').selectOption('OMR');
  await page.getByRole('checkbox', { name: 'MYR' }).click();
  await page.getByPlaceholder('2500').fill('1500');
  await page.getByRole('button', { name: 'Build my trip' }).click();
  await page.locator('.board').waitFor({ timeout: 20000 });
  ok(true, 'Trip built and plan board shown');
  await noOverflow(page, 'Plan board');
  await shot(page, '04-plan-board');
  const boardText = await page.locator('main').innerText();
  ok(/Langkawi, Malaysia/.test(boardText) && /31° \/ 24°/.test(boardText), 'Weather looked up for the stops');
  ok(/of 9 days planned/.test(boardText), 'Nine days generated');

  const tripId = await page.evaluate(() => location.hash.split('/')[2]);
  const data = () => page.evaluate(async id => {
    const req = indexedDB.open('trip-buddy');
    const db = await new Promise(r => { req.onsuccess = () => r(req.result); });
    return new Promise(r => { const g = db.transaction('kv').objectStore('kv').get('trip:' + id); g.onsuccess = () => r(g.result); });
  }, tripId);
  await page.waitForTimeout(300);
  let t = await data();
  ok(t.packing.some(x => /Nappies/.test(x.name)) && t.packing.some(x => /Swimwear/.test(x.name)) && t.packing.some(x => /prayer mat/.test(x.name)), 'Packing list fits a family beach trip with a baby, halal food');
  ok(t.tasks.some(x => /cot/.test(x.title)) && t.tasks.some(x => /visa/i.test(x.title)), 'Checklist has family and visa tasks');
  ok(t.bookings.filter(b => b.type === 'flight').length === 2 && t.bookings.filter(b => b.type === 'stay').length === 2, 'Bookings to make: two flights and two stays');
  ok(Number(t.rates.MYR) === 11.6, 'Exchange rate fetched');
  ok(t.days.slice(1, -1).every(d => d.items.some(i => i.kind === 'rest')), 'Nap kept on every middle day');

  console.log('Plan sections');
  for (const s of ['basics', 'itinerary', 'places', 'bookings', 'budget', 'packing', 'checklist', 'shopping', 'documents']) {
    await page.goto(APP + '#/trip/' + tripId + '/plan/' + s);
    await page.locator('main').waitFor();
    await page.waitForTimeout(150);
    await noOverflow(page, 'Plan ' + s);
    await shot(page, '05-plan-' + s);
  }

  // add an item to a day
  await page.goto(APP + '#/trip/' + tripId + '/plan/itinerary');
  await page.locator('.day').nth(2).getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByPlaceholder('Aquarium, lunch, nap…').fill('Underwater World');
  await page.getByPlaceholder('Name or address, for the map').fill('Underwater World Langkawi');
  await page.getByRole('button', { name: 'Save' }).click();
  ok(await page.locator('.day').nth(2).getByText('Underwater World').first().isVisible(), 'Added a plan to day 3');

  // book the first stay, paid with a cost: becomes an expense
  await page.goto(APP + '#/trip/' + tripId + '/plan/bookings');
  await page.getByText('Stay in Langkawi').click();
  await page.locator('.sheet').getByRole('radio', { name: 'Paid' }).click();
  await page.locator('.sheet .money-in input').fill('290');
  await page.locator('.sheet .money-in select').selectOption('OMR');
  await page.locator('.sheet textarea').first().fill('Pantai Cenang, Langkawi');
  await page.getByLabel('Booking reference').fill('HTL-55821').catch(async () => { await page.locator('.sheet .field', { hasText: 'Booking reference' }).locator('input').fill('HTL-55821'); });
  await shot(page, '06-booking-sheet', false);
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForTimeout(200);
  t = await data();
  const stay = t.bookings.find(b => b.title === 'Stay in Langkawi');
  ok(stay.status === 'paid' && stay.expenseId && t.expenses.some(e => e.id === stay.expenseId && e.amount === 290 && e.category === 'Stays'), 'Paid booking added to expenses');

  // a document with an expiry problem
  await page.goto(APP + '#/trip/' + tripId + '/plan/documents');
  await page.getByRole('button', { name: 'Add a document' }).click();
  await page.locator('.sheet .field', { hasText: 'Number' }).locator('input').fill('AB1234567');
  await page.locator('.sheet input[type=date]').fill(day(60));
  await page.getByRole('button', { name: 'Save' }).click();
  ok(await page.getByText('Expires less than 6 months after you return').isVisible(), 'Passport expiry warning');
  ok(await page.getByText('AB•••••567').isVisible(), 'Document number hidden by default');

  console.log('Buddy');
  await page.goto(APP + '#/trip/' + tripId + '/buddy');
  await page.locator('.tabbar').waitFor();
  await page.waitForTimeout(400);
  const today = await page.locator('main').innerText();
  ok(/Day 3 of 9/i.test(today), 'Today knows it is day 3');
  ok(/Underwater World/.test(today), 'Today shows what is next');
  ok(/Tonight/i.test(today) && /HTL-55821/.test(today), "Tonight's stay with its reference");
  ok(/Today 31° \/ 24°/.test(today), 'Live weather for today');
  ok(/Emergency in Langkawi: 999/.test(today), 'Emergency number for Malaysia');
  await noOverflow(page, 'Buddy today');
  await shot(page, '07-buddy-today');

  // expenses with a split
  await page.locator('.fab').click();
  await page.getByLabel('Amount').fill('120');
  await page.getByPlaceholder('Lunch, taxi, tickets…').fill('Dinner');
  await page.locator('.sheet select').nth(1).selectOption({ label: 'Kainat' });
  await page.waitForTimeout(400);
  await shot(page, '08-expense-sheet', false);
  await page.getByRole('button', { name: 'Save' }).click();
  await page.goto(APP + '#/trip/' + tripId + '/buddy/money');
  await page.waitForTimeout(200);
  const moneyText = await page.locator('main').innerText();
  // Syed paid 290 OMR (stay), Kainat paid 120 MYR = 10.345 OMR. Net: Kainat owes (290 - 10.345) / 2 = 139.83
  ok(/Kainat pays Syed 139\.83 OMR/.test(moneyText), 'Settle-up worked out across currencies');
  await page.getByLabel('Amount to convert').fill('100');
  ok(/8\.62 OMR/.test(await page.locator('.conv').innerText()), 'Converter: 100 MYR is 8.62 OMR');
  await noOverflow(page, 'Buddy money');
  await shot(page, '09-buddy-money');
  await page.getByRole('button', { name: 'Mark paid' }).click();
  ok(/All square/.test(await page.locator('main').innerText()), 'Marking the settle-up as paid squares the balances');

  for (const tab of ['day', 'wallet', 'lists/packing', 'lists/checklist', 'lists/shopping']) {
    await page.goto(APP + '#/trip/' + tripId + '/buddy/' + tab);
    await page.waitForTimeout(200);
    await noOverflow(page, 'Buddy ' + tab);
    await shot(page, '10-buddy-' + tab.replace('/', '-'));
  }
  // pack something from the buddy
  await page.goto(APP + '#/trip/' + tripId + '/buddy/lists/packing');
  await page.locator('.check .tick').first().click();
  await page.waitForTimeout(150);
  t = await data();
  ok(t.packing.filter(x => x.packed).length === 1, 'Ticking a packing item saves it');

  console.log('Chat with Claude (mocked)');
  await page.goto(APP + '#/settings');
  await page.getByPlaceholder('sk-ant-…').fill('sk-ant-test');
  await page.getByRole('button', { name: 'Save key' }).click();
  await page.getByRole('button', { name: 'Test' }).click();
  await page.getByText('Ready for the trip.').waitFor();
  ok(true, 'Key test reached Claude');
  await page.goto(APP + '#/trip/' + tripId + '/buddy/ask');
  await page.getByLabel('Message').fill('log 45 ringgit lunch');
  await page.getByLabel('Send').click();
  await page.getByText('Logged 45 MYR for lunch.').waitFor();
  t = await data();
  ok(t.expenses.some(e => e.title === 'Lunch' && e.amount === 45 && e.currency === 'MYR'), 'Claude added the expense with a tool');
  ok(await page.getByText('Expense: Lunch, 45 MYR').isVisible(), 'Chat shows what changed');
  await noOverflow(page, 'Buddy ask');
  await shot(page, '11-buddy-ask');

  console.log('Sharing');
  await page.goto(APP + '#/trip/' + tripId + '/plan');
  await page.getByLabel('Trip menu').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByText('Share with your group').click()]);
  const file = path.join(fs.mkdtempSync('/tmp/tb-'), dl.suggestedFilename());
  await dl.saveAs(file);
  const shared = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok(shared.app === 'trip-buddy' && shared.trip.expenses.length >= 3, 'Trip file has the whole trip');
  await page.goto(APP);
  await page.locator('input[type=file]').setInputFiles(file);
  await page.locator('.tophead').waitFor();
  await page.goto(APP);
  ok(await page.locator('.tripcard').count() === 2, 'Imported copy appears next to the original');

  console.log('Offline');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForTimeout(500);
  await ctx.setOffline(true);
  await page.reload();
  await page.locator('.tripcard').first().waitFor({ timeout: 8000 });
  ok(true, 'Opens with no internet');
  await page.goto(APP + '#/trip/' + tripId + '/buddy');
  await page.locator('.tabbar').waitFor();
  ok(/Day 3 of 9/i.test(await page.locator('main').innerText()), 'Buddy works offline');
  await ctx.setOffline(false);

  console.log('Other widths');
  for (const [w, h] of [[360, 740], [1280, 860]]) {
    const c2 = await browser.newContext({ viewport: { width: w, height: h } });
    await mocks(c2);
    const p2 = await c2.newPage();
    p2.on('pageerror', e => errors.push(e.message));
    await p2.goto(APP);
    await p2.locator('input[type=file]').setInputFiles(file);
    await p2.locator('.tophead').waitFor();
    const id2 = await p2.evaluate(() => location.hash.split('/')[2]);
    for (const r of ['plan', 'plan/itinerary', 'plan/bookings', 'plan/budget', 'buddy', 'buddy/money', 'buddy/wallet', 'buddy/day']) {
      await p2.goto(APP + '#/trip/' + id2 + '/' + r);
      await p2.waitForTimeout(150);
      await noOverflow(p2, w + 'px ' + r);
    }
    await shot(p2, '12-w' + w + '-buddy');
    await c2.close();
  }

  ok(errors.length === 0, 'No script errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
} catch (e) {
  failures++;
  console.log('  ✗ ' + e.message.split('\n')[0]);
} finally {
  await browser.close();
  try { process.kill(-server.pid); } catch { server.kill(); }
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
