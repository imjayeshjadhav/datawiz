# DataWiz — Quick Setup Guide

A short guide for a brand-new user to get DataWiz running on their machine.
For the full project story, see [README.md](./README.md).

---

## 1 · Run the Next.js app (frontend + API routes)

From inside `datawiz/client/`:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

This single command starts everything the UI needs — the React pages,
the upload route, the chatbot route, the MongoDB layer, and Groq
integration. You can demo the whole app with just this running.

---

### Start the FastAPI server

```bash
# from the repo root
cd datawiz

# create + activate a virtualenv
python -m venv .venv
.venv\Scripts\activate          # Windows
# or: source .venv/bin/activate  (macOS / Linux)

# install Python dependencies
pip install -r python/requirements.txt

# run the server (uvicorn must be launched from the datawiz/ root
# so the "python.main:app" module path resolves correctly)
uvicorn python.main:app --host 0.0.0.0 --port 8000 --reload
```

You should see:

```
INFO:     Uvicorn running on http://0.0.0.0:8000
INFO:     Application startup complete.
```

Now the Next.js side will reach it automatically for `/dashboard` and
`/chart-review` requests.


