// Thin client-side wrapper around the Groq-powered /api/chat route.
// All intent detection, response wording and action selection happens on
// the server via the LLM — there is no static logic here.

export async function think({ message, history, ctx }) {
  const { dataset, analysis, pathname, recentCharts } = ctx;
  const r = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      message,
      history: history || [],
      dataset,
      analysis,
      currentPage: pathname,
      recentCharts: recentCharts || [],
    }),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.error || `chat ${r.status}`);
  }
  return r.json();
}
