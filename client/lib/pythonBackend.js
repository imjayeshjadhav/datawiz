// Tiny helper for the Next.js API routes to talk to the Python FastAPI
// backend. Keeps the base URL + fetch boilerplate in one place.

export const PYTHON_BASE =
  process.env.PYTHON_BACKEND_URL || 'http://localhost:8000';

export class PythonBackendError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function pyPost(path, body, { timeoutMs = 60_000 } = {}) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const r = await fetch(`${PYTHON_BASE}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body || {}),
      signal: controller.signal,
    });
    const text = await r.text();
    let data;
    try { data = text ? JSON.parse(text) : {}; } catch { data = { error: text }; }
    if (!r.ok) throw new PythonBackendError(r.status, data?.detail || data?.error || `python ${r.status}`);
    return data;
  } finally {
    clearTimeout(t);
  }
}
