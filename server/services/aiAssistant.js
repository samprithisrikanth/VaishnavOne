const MAX_OUTPUT_TOKENS = 220;
const MAX_INPUT_CHARS = 1200;

async function callOpenRouter(messages, jsonMode = false, maxOutputTokens = MAX_OUTPUT_TOKENS) {
  if (!process.env.OPENROUTER_API_KEY) throw new Error('OpenRouter key not configured');
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': process.env.APP_URL || 'http://localhost:5173', 'X-Title': 'VaishnavOne' },
    body: JSON.stringify({ model: process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini', messages, max_tokens: maxOutputTokens, temperature: 0.15, ...(jsonMode ? { response_format: { type: 'json_object' } } : {}) }),
    signal: AbortSignal.timeout(18000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `OpenRouter error ${response.status}`);
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error('OpenRouter returned an empty response');
  return { content: String(content).trim(), provider: 'openrouter' };
}

async function callGrok(messages, jsonMode = false, maxOutputTokens = MAX_OUTPUT_TOKENS) {
  if (!process.env.XAI_API_KEY) throw new Error('Grok fallback key not configured');
  const response = await fetch('https://api.x.ai/v1/responses', {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.XAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: process.env.XAI_MODEL || 'grok-4.1-fast', input: messages.map(m => ({ role: m.role, content: m.content })), max_output_tokens: maxOutputTokens, store: false }),
    signal: AbortSignal.timeout(18000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `Grok error ${response.status}`);
  const content = data.output_text || (data.output || []).flatMap(x => x.content || []).filter(x => x.type === 'output_text').map(x => x.text).join('\n');
  if (!content) throw new Error('Grok returned an empty response');
  return { content: String(content).trim(), provider: 'grok' };
}

export async function generateAI({ system, prompt, json = false, maxChars = 3000, maxOutputTokens = MAX_OUTPUT_TOKENS }) {
  const messages = [
    { role: 'system', content: String(system).slice(0, 1800) },
    { role: 'user', content: String(prompt).slice(0, maxChars) },
  ];
  try { return await callOpenRouter(messages, json, maxOutputTokens); }
  catch (primary) {
    console.warn('[AI] OpenRouter failed; using Grok fallback:', primary.message);
    try { return await callGrok(messages, json, maxOutputTokens); }
    catch (fallback) {
      console.error('[AI] Providers unavailable:', fallback.message);
      throw Object.assign(new Error('AI service is temporarily unavailable. Check the OpenRouter and Grok API configuration.'), { status: 503 });
    }
  }
}

export async function generateImageAI({ mimeType, imageBase64, pdfBase64, filename, prompt }) {
  if (!process.env.OPENROUTER_API_KEY) throw Object.assign(new Error('AI question recognition is not configured.'), { status: 503 });
  const filePart = pdfBase64
    ? { type: 'file', file: { filename: String(filename || 'question-paper.pdf').slice(0, 120), file_data: `data:application/pdf;base64,${pdfBase64}` } }
    : { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } };
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': process.env.APP_URL || 'http://localhost:5173', 'X-Title': 'VaishnavOne' },
    body: JSON.stringify({
      model: process.env.OPENROUTER_VISION_MODEL || process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
      messages: [{ role: 'user', content: [{ type: 'text', text: String(prompt).slice(0, 1800) }, filePart] }],
      max_tokens: 3000,
      temperature: 0.1,
      response_format: { type: 'json_object' },
    }),
    signal: AbortSignal.timeout(45000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data?.error?.message || `AI question recognition failed (${response.status}).`), { status: 502 });
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw Object.assign(new Error('AI did not return question text.'), { status: 502 });
  return { content: String(content).trim(), provider: 'openrouter' };
}

export async function answerAppHelp({ role, moduleName, message, history, context = '' }) {
  const safeMessage = String(message || '').trim().slice(0, MAX_INPUT_CHARS);
  if (!safeMessage) throw Object.assign(new Error('Please enter a question.'), { status: 400 });
  const allowed = new Set(['dashboard','complaints','latecomers','classrooms','hall-booking','gate-pass','events','analytics','administration','ai-assistant']);
  const safeModule = allowed.has(moduleName) ? moduleName : 'dashboard';
  const historyText = Array.isArray(history) ? history.slice(-4).map(x => `${x?.role === 'assistant' ? 'Assistant' : 'User'}: ${String(x?.content || '').slice(0, 250)}`).join('\n') : '';
  const result = await generateAI({
    system: `You are VaishnavOne's concise campus-app helper. Role=${String(role || 'user').slice(0,30)}; module=${safeModule}. Answer only using app workflow knowledge and supplied live-data context. Never claim to change records, approve requests or perform actions. Respect the user's role; do not expose other people's private data. Keep answers under 100 words. If data is absent, say you cannot find it.`,
    prompt: `LIVE DATA CONTEXT (server-filtered): ${String(context).slice(0, 1800)}\nRECENT CHAT:\n${historyText}\nQUESTION: ${safeMessage}`,
  });
  return { answer: result.content, provider: result.provider };
}
