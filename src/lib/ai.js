// Claude, called straight from this device with the user's own API key.
// The key is stored only on this device (Settings) and sent only to api.anthropic.com.

const URL_ = 'https://api.anthropic.com/v1/messages';

export class AiError extends Error {
  constructor(kind, msg) { super(msg); this.kind = kind; }
}

async function post(apiKey, body, signal) {
  let r;
  try {
    r = await fetch(URL_, {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify(body),
    });
  } catch (e) {
    if (e?.name === 'AbortError') throw new AiError('cancelled', 'Stopped');
    throw new AiError('offline', 'Claude could not be reached. Check your internet.');
  }
  if (!r.ok) {
    let msg = '';
    try { msg = (await r.json())?.error?.message || ''; } catch {}
    if (r.status === 401) throw new AiError('key', 'Your API key was not accepted. Check it in Settings.');
    if (r.status === 429) throw new AiError('busy', 'Too many requests or your credit has run out. Try again later.');
    if (r.status === 400 && /credit/i.test(msg)) throw new AiError('credit', 'Your Anthropic account is out of credit.');
    throw new AiError('api', 'Claude returned an error: ' + (msg || r.status));
  }
  return r.json();
}

// Chat with tools. tools: [{name, description, input_schema, run(input)}]
export async function chat({ apiKey, model, system, messages, tools = [], signal, maxTurns = 6 }) {
  const convo = [...messages];
  const spec = tools.map(({ name, description, input_schema }) => ({ name, description, input_schema }));
  let text = '';
  for (let turn = 0; turn < maxTurns; turn++) {
    const res = await post(apiKey, { model, max_tokens: 1500, system, messages: convo, ...(spec.length ? { tools: spec } : {}) }, signal);
    const parts = res.content || [];
    text += parts.filter(p => p.type === 'text').map(p => p.text).join('');
    if (res.stop_reason !== 'tool_use') return text.trim();
    convo.push({ role: 'assistant', content: parts });
    const results = [];
    for (const p of parts.filter(x => x.type === 'tool_use')) {
      const tool = tools.find(x => x.name === p.name);
      let content, is_error = false;
      try { content = JSON.stringify(tool ? await tool.run(p.input || {}) : { error: 'unknown tool' }); }
      catch (e) { content = String(e.message || e); is_error = true; }
      results.push({ type: 'tool_result', tool_use_id: p.id, content, is_error });
    }
    convo.push({ role: 'user', content: results });
    text += text ? '\n' : '';
  }
  return text.trim();
}

// Ask for JSON only and parse it.
export async function askJSON({ apiKey, model, prompt, signal }) {
  const res = await post(apiKey, { model, max_tokens: 3000, messages: [{ role: 'user', content: prompt + '\n\nReply with only the JSON, no other text.' }] }, signal);
  const raw = (res.content || []).filter(p => p.type === 'text').map(p => p.text).join('');
  const m = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = m ? m[1] : raw.slice(Math.min(...['[', '{'].map(c => (raw.indexOf(c) < 0 ? Infinity : raw.indexOf(c)))));
  try { return JSON.parse(body); } catch { throw new AiError('format', 'Claude replied in an unexpected format. Try again.'); }
}

export const MODELS = [
  ['claude-sonnet-5-5', 'Claude Sonnet (balanced)'],
  ['claude-haiku-5-5', 'Claude Haiku (fastest, cheapest)'],
  ['claude-opus-5-5', 'Claude Opus (most capable)'],
];
