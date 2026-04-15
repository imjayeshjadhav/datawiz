# DataWiz — AI-Powered Automated Data Visualization Platform

> Upload any spreadsheet. Ask for a chart in plain English. Get it instantly.
> No chart types to memorize, no dashboards to build, no SQL to write.

DataWiz is a third-year major project (MIT Academy of Engineering, Pune —
Department of Computer Engineering, 2025–26). It turns raw CSV / Excel /
JSON files into clean, visual insights through a single chatbox.

**Team**
- Jayesh Jadhav — 202301040019
- Darshan Patil  — 202301040255
- Laksh Sonwane — 202301040005
- Pranav Walunj — 202301040002

**Guide:** Mrs. Pranali Lokhande

---

## 1 · Why we built this

Tools like Tableau and Power BI are powerful but slow to learn. You need
to understand data types, drag the right columns, pick the right chart,
clean your data, and tweak the layout. A student, a small business
owner, or a non-technical analyst just wants an answer — not a
three-hour tutorial.

DataWiz cuts that whole path down to **two steps**:

1. Drop your file.
2. Type what you want to see.

The platform does everything else: profiles the columns, cleans the
data, picks the right chart, and explains the result.

---

## 2 · What makes it different

We built DataWiz around three hard rules:

1. **The chatbot is the only way to ask for a chart.** No drag-and-drop
   builder, no filter panels, no chart wizards. One input box.
2. **Machine learning does the thinking, the LLM only speaks.** Our
   trained models handle column profiling, intent classification, and
   chart recommendation. The LLM (Groq's Llama 3.3 70B) is used **only**
   to write the short reply the user reads — never to pick charts or
   analyze data.
3. **Every uploaded dataset is automatically cleaned and saved.** The
   moment you upload a file, DataWiz profiles the columns, fixes missing
   values, caps outliers, standardizes casing, removes duplicates, and
   stores the cleaned version in MongoDB. You never have to run a
   cleaning step manually.

No PDF ingestion, no document parsing — DataWiz is strictly about
**tabular data** (CSV, TSV, XLSX, XLS, JSON).

---

## 3 · How it works (in one picture)

```
    ┌──────────────┐      ┌─────────────────┐      ┌──────────────┐
    │   User drops │────▶ │  Upload route   │────▶ │  Column      │
    │   a CSV/XLSX │      │  (Next.js API)  │      │  profiler    │
    └──────────────┘      └─────────────────┘      └──────┬───────┘
                                                          ▼
                          ┌──────────────────┐     ┌──────────────┐
                          │  MongoDB Atlas   │◀────│  Auto-cleaner│
                          │  (JSON document) │     │  (dedup,     │
                          └──────────┬───────┘     │   outliers,  │
                                     │             │   nulls)     │
                                     ▼             └──────────────┘
                          ┌──────────────────┐
                          │  Chatbot input   │   "show me sales by region"
                          └──────────┬───────┘
                                     ▼
           ┌─────────────────────────────────────────────┐
           │  Intent router  →  NLPEngine  →  ChartRec   │   (ML + rules)
           └────────────────────┬────────────────────────┘
                                ▼
                          ┌──────────────┐
                          │  Chart spec  │
                          │  + data      │
                          └──────┬───────┘
                                 ▼
                          ┌──────────────┐         ┌──────────┐
                          │  Groq LLM    │──narr──▶│  User    │
                          │  (narrative) │         │  sees    │
                          └──────────────┘         │  chart + │
                                                   │  answer  │
                                                   └──────────┘
```

---

## 4 · Tech stack (plain English)

| Layer | What we use | Why |
|-------|-------------|-----|
| Frontend | **Next.js 14 (App Router) + React + Tailwind** | Fast routing, built-in API routes, dark-mode styling |
| Charts | **Recharts** | 15+ chart types, themeable, renders in React |
| Motion | **Framer Motion** | Smooth page transitions and interactions |
| State | **React Context** | Dataset + chat state shared across pages |
| Upload parsing | **csv-parse, xlsx** | Handles CSV, TSV, XLSX, XLS, JSON |
| Database | **MongoDB Atlas** | Stores each dataset as a single JSON document |
| ML pipeline | **Custom JS (column profiler, intent router, chart recommender)** | Rule-based + learned features — we train these ourselves |
| LLM narration | **Groq — Llama 3.3 70B** | Only used to write the one-sentence reply a user reads |
| Chatbot prompt | **Plain text file** in `datawiz/prompts/narrative_system_prompt.txt` | Versioned with the repo; LLM only does what this file allows |

---

## 5 · Folder guide

```
datawiz/
├── client/                 # The Next.js web app (frontend + API routes)
│   ├── app/
│   │   ├── page.jsx            # Landing + upload dropzone
│   │   ├── datasets/           # Saved datasets library
│   │   ├── analysis/           # Column profiles + correlations + preview
│   │   ├── dashboard/          # Auto-generated charts
│   │   ├── cleaning/           # Quality meter + one-click auto-clean
│   │   └── api/                # Server-side routes (upload, chat, datasets…)
│   ├── components/
│   │   ├── Header.jsx              # Top nav with disabled-state tabs
│   │   ├── WizChat.jsx             # The chatbot side panel
│   │   ├── ChartCard.jsx           # Reusable chart wrapper with AI Review
│   │   ├── ChartRenderer.jsx       # 15+ chart types (Recharts)
│   │   └── EmptyDatasetState.jsx   # Shared empty-state component
│   └── lib/
│       ├── mongo.js                # MongoDB connection helper
│       ├── datasets.js             # Unified dataset store (Mongo + fallback)
│       ├── dataProcessor.js        # Column profiling + auto-clean
│       ├── nlpEngine.js            # Rule-based intent + chart parser
│       ├── chartRecommender.js     # "Tableau-style" chart suggestions
│       └── tokens.js               # Design tokens (colors, palettes)
├── prompts/
│   └── narrative_system_prompt.txt # The LLM system prompt (narration only)
└── python/                  # Training code for our ML models (future)
    └── training/
        └── train_column_profiler.py
```

---

## 6 · Running it locally

```bash
cd datawiz/client
npm install
```

Create `datawiz/client/.env.local`:

```
GROQ_API_KEY=your_groq_key_here
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true
MONGODB_DB=datawiz
```

> **Atlas setup:** add `0.0.0.0/0` to Network Access for dev.

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## 7 · Presentation script (read-aloud walkthrough)

> Use this as a literal script when demoing. Each **say** line is what
> you say to the audience, each **do** line is what you click on screen.

### Slide 1 — Introduction (30 seconds)

**say:** "Good morning. We are presenting DataWiz, an AI-powered
automated data visualization platform. In simple words, you upload a
file, you type what you want to see, and the system draws the chart
for you. No technical knowledge is needed."

### Slide 2 — The problem (45 seconds)

**say:** "Today, anyone who wants to understand their data uses tools
like Excel, Tableau, or Power BI. These tools are powerful, but they
expect the user to already know things — which columns to pick, which
chart type is best, how to clean the data, how to build a dashboard.
For a non-technical person, this is a wall. Students, small business
owners, and first-time analysts give up before they get an answer."

**say:** "We asked a simple question — what if you could just
**describe** what you want, and the computer did the rest?"

### Slide 3 — Our answer (30 seconds)

**say:** "DataWiz has just two steps. Step one: drop your file. Step
two: type a question in plain English to the chatbot. That's it. The
system handles cleaning, profiling, chart selection, and explanation."

### Slide 4 — Live demo — uploading (1 minute)

**do:** Open `http://localhost:3000`.

**say:** "This is the landing page. You can see two entry points — a
big upload area on the left, and a 'Saved datasets' card on the right
for returning users. Let me upload a new file."

**do:** Drag and drop a CSV file (for example, `matches.csv` — an IPL
cricket dataset with 1,095 rows and 20 columns).

**say:** "As soon as I drop the file, a few things happen in the
background. First, the file is parsed into rows. Second, every column
is profiled — the system detects whether each column is numeric,
categorical, a date, or plain text. Third, the data is automatically
cleaned. And fourth, it is saved as a JSON document in MongoDB Atlas
so we can come back to it later."

**do:** Wait for redirect to `/analysis`.

### Slide 5 — Live demo — analysis page (1 minute)

**say:** "This is the analysis page. We show how many rows, how many
columns, how many of each type, and a quality score. Below that,
every column has its own profile card. Let me click one."

**do:** Click on a numeric column (e.g. `result_margin`).

**say:** "For numeric columns we show mean, median, standard
deviation, minimum, maximum, quartiles, and outlier count. For
categorical columns we show the top values and their percentages.
For date columns we show the earliest, latest, and span. All of
this is computed automatically at upload time by our column
profiler."

**do:** Scroll to the Correlations table.

**say:** "If you have multiple numeric columns, we automatically
compute correlations between them and rank the strongest ones here."

### Slide 6 — Live demo — the chatbot (2 minutes)

**do:** Click the chat toggle on the right edge.

**say:** "This is WizChat — our chatbot. It is the **only** way to
ask for a chart in DataWiz. We removed every drag-and-drop menu on
purpose. One input box, that's it."

**do:** Show the starter prompts.

**say:** "The chatbot suggests starter prompts that are built from
**your** actual column names. So for the cricket dataset it
suggests things like 'show result_margin by venue' or 'trend of
target_runs over season'."

**do:** Type: *show me result margin by venue*

**say:** "Watch what happens. The chatbot interprets my question,
finds the right columns, picks a bar chart, aggregates the data,
draws it, and writes a one-sentence summary."

**do:** Wait for chart to render inline in the chat.

**say:** "Here is the important part for anyone from a computer
science background. The chatbot is **not** using the large language
model to decide which chart to draw. The chart selection is done by
our own trained rules and algorithms. The language model is only
used to write the one-sentence reply that you see above the chart.
This gives us three benefits — the charts are predictable, they
cost nothing to generate, and we can train the models ourselves."

**do:** Type a vague prompt like *create a new graph for me*.

**say:** "Even when the user says something vague, the system still
returns a useful chart because our chart recommender picks the best
fit based on the column types."

### Slide 7 — Live demo — cleaning (1 minute)

**do:** Click the **Cleaning** tab.

**say:** "This is the cleaning page. You can see a quality score,
and any issues we detected — missing values, duplicates, outliers,
inconsistent casing, and so on."

**do:** Click **Auto-Clean**.

**say:** "One click fixes everything. Behind the scenes, our cleaning
pipeline removes duplicate rows, trims whitespace, fills missing
numeric values with the median, fills missing categorical values
with the most common one, standardizes text casing, and caps
outliers at the IQR fences. After cleaning, the updated dataset is
saved back to MongoDB so the next page load reads the clean version."

**do:** Show the quality score going to 100%.

### Slide 8 — Live demo — saved datasets (45 seconds)

**do:** Click the **Datasets** link in the header.

**say:** "Every dataset you upload is saved. The next time you
visit, you don't need to re-upload — just click the card. The
analyses, cleaning reports, and charts all come back instantly
because they are stored in MongoDB alongside the raw data."

**do:** Click on a saved card. Wait for redirect to analysis.

### Slide 9 — Architecture (1 minute)

**say:** "Let me quickly explain how the pieces fit together."

**say:** "The frontend is Next.js. When you upload a file, a server-
side route in Next.js parses it, runs our JavaScript cleaning
pipeline, and writes it to MongoDB. When you type a question in
the chatbot, the message goes to a chat API route. That route
classifies the intent — is this a chart request, a metadata
question, or a cleaning command? If it is a chart request, it
calls our NLP engine. If the NLP engine is not confident, it falls
back to our chart recommender which always produces a sensible
default. Then the chart spec is sent to Groq, along with a
**system prompt** that strictly limits what the language model can
say. Groq writes one sentence, we add it to the chart, and we
return both to the user."

### Slide 10 — What we learned (30 seconds)

**say:** "Three lessons we took away from this project."

**say:** "One — the language model should only be used where
language matters. Every other decision should be made by code you
control. This keeps the system fast, cheap, and trustworthy."

**say:** "Two — data persistence is not optional. The moment we
added MongoDB, the whole experience became usable. Without it, you
lose your work every time the server restarts."

**say:** "Three — a good chatbot is only as good as its fallbacks.
Our chart recommender rescues every vague or unclear question the
user types. The chatbot always gives a useful answer, never a
'sorry, I didn't understand.'"

### Slide 11 — What's next (30 seconds)

**say:** "For the next phase we plan to:"

- Train our column profiler and intent classifier on a labelled dataset
  (the code for this already lives in `python/training/`).
- Add voice input so users can speak to the chatbot instead of typing.
- Let users pin generated charts to a personal dashboard.
- Add real-time data streams so DataWiz can watch a live feed.

### Slide 12 — Thank you (10 seconds)

**say:** "Thank you for watching. Any questions?"

---

## 8 · What's done (progress checklist)

- [x] File upload — CSV, TSV, XLSX, XLS, JSON (up to 50 MB)
- [x] Column profiling — numeric / categorical / temporal / text detection
- [x] Automatic cleaning at upload time (duplicates, nulls, outliers, casing)
- [x] MongoDB Atlas persistence with in-memory fallback for dev
- [x] Saved datasets library with load / delete
- [x] Analysis page — stats, column profiles, correlations, preview
- [x] Auto-generated dashboard with 15+ chart types
- [x] Cleaning page with one-click auto-clean and per-issue fixes
- [x] Chatbot side panel (WizChat) with typewriter replies
- [x] Intent router — chart / metadata / cleaning / out-of-scope
- [x] NLP engine + chart recommender (rule-based ML, no LLM)
- [x] LLM narration layer (Groq Llama 3.3 70B)
- [x] Design system — typography scale, card / button primitives, token palette
- [x] Empty states, error toasts, disabled navigation guards
- [x] Accessibility — aria labels, keyboard Escape to close chat

### What's next

- [ ] Train the column profiler on a labelled dataset
- [ ] Train the intent classifier
- [ ] Voice input for the chatbot
- [ ] User-pinned dashboard
- [ ] Real-time streaming data support

---

## 9 · Credits

Built by Jayesh Jadhav, Darshan Patil, Laksh Sonwane, and Pranav Walunj
for the Third Year B.Tech (Computer Engineering) Major Project at
MIT Academy of Engineering, Pune, under the supervision of
Mrs. Pranali Lokhande.
