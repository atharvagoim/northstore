import { fail } from '../http.js';

export const supportEnabled = () => Boolean(process.env.GROQ_API_KEY);

export async function askGroq(messages) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
      messages, temperature: 0.2, max_completion_tokens: 1000, reasoning_effort: 'low', include_reasoning: false,
    }),
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);
  if (res?.status === 429) fail(503, 'Support chat is busy. Please try again in a minute.');
  const data = res?.ok ? await res.json().catch(() => null) : null;
  const reply = data?.choices?.[0]?.message?.content?.trim();
  if (!reply) {
    console.error('Groq request failed', res?.status ?? 'no response', res && !res.ok ? (await res.text().catch(() => '')).slice(0, 300) : '');
    fail(502, 'Support chat is unavailable right now. Please try again later.');
  }
  return reply;
}
