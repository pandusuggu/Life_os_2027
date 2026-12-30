# LifeOS 2027

A full-stack personal productivity and discipline management application built for **2027** (Timezone: `Asia/Kolkata`).

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router, Recharts, Lucide React
- **Backend:** Python, FastAPI, Pydantic v2, JWT Authentication (`python-jose`), `bcrypt`
- **Database:** MongoDB Atlas via Motor (async PyMongo)
- **Deployment:** Vercel (Frontend), Render (Backend), MongoDB Atlas (Database)

## Features Implemented

1. **Dashboard:** Current date/day, XP & level, today's earned XP (max 170), completion %, completed/pending tasks, study sessions/duration, current & longest streak, weekly/monthly productivity scores, next movie night, gaming time remaining, donghua restriction countdown, and interactive daily checklist.
2. **Daily Routine:** Morning routine (Wake up 5:30 AM, Meditation, Pushups, Plank), 4 mandatory + 1 optional study sessions (DSA, 2× GenAI Testing, GATE, Revision/Extra), flashcards, handwritten sticky notes, career maintenance, entertainment restrictions, plus custom task CRUD.
3. **Study Tracker:** Live Start/Pause/Resume/Stop study timer with manual session logging, **DSA Tracker**, **GenAI Testing Tracker** (all 12 categories), and secondary-priority **GATE 2027 Tracker**.
4. **XP & Gamification Engine:** Idempotent XP awarding (unique index prevents duplicates), max 170 daily XP, progressive levels (500 XP per level), 9 automatic achievements, and 9 independent streaks with configurable rest days.
5. **Productivity Heatmap:** GitHub-style full-year 2027 weekly-column heatmap driven strictly by real MongoDB records, hover tooltips, 8 category filters, monthly comparison chart, and click-to-inspect day details.
6. **Analytics:** Recharts dashboard for Productivity, Learning, Habit Consistency, and Entertainment analytics with week/month/year/custom date filters.
7. **Flashcards:** Daily flashcard batch logging, revision status cycling, weekly stats, and pending revision reminders.
8. **Daily Journal & Handwritten Notes:** Daily structured journal with calendar browser and the mandatory checkbox `"Updated my physical notebook with today's handwritten sticky notes."` synced to the daily routine.
9. **Entertainment Control:** 3-month restriction countdown for all 14 ongoing donghua shows (editable end date + daily check-in) and **Solo Leveling Arise** daily gaming timer (Mon–Fri max 45 min, Sat–Sun max 90 min, live over-limit warning, historical analytics).
10. **Random Weekend Movie Picker & Personal Collection:** Personal movie CRUD, search/filter, CSV import/export, genuine random selection exclusively from unwatched movies in your collection, weekend locking, skip confirmation with history, and empty collection handling.
11. **Career Development:** LinkedIn & Naukri periodic maintenance tracker with due reminders.
12. **Settings & Exports:** Customize wake-up target, gaming limits, donghua restriction dates, movie night day, light/dark theme, timezone, and export CSVs for daily summaries, study sessions, XP ledger, gaming history, and movies.

## MongoDB Collections (15)

`users`, `daily_tasks`, `study_sessions`, `habits`, `xp_transactions`, `achievements`, `daily_summaries`, `flashcards`, `journal_entries`, `gaming_sessions`, `entertainment_restrictions`, `movie_collection`, `movie_selections`, `career_activities`, `streak_records`.

## Local Setup

### 1. Backend (FastAPI)

```bash
cd backend
cp .env.example .env
# Edit .env with your MONGO_URI and a strong JWT_SECRET

python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Run automated backend tests:
```bash
cd backend
pytest -v
```

### 2. Frontend (React + Vite)

```bash
cd frontend
cp .env.example .env
# Set VITE_API_URL=http://localhost:8000

npm install
npm run dev
```

Open `http://localhost:5173`.

## Deployment

### MongoDB Atlas
1. Create a free M0 cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and whitelist `0.0.0.0/0` (or Render outbound IPs) under Network Access.
3. Copy your `mongodb+srv://...` connection string.

### Render (Backend)
1. Push the repository to GitHub.
2. On Render, create a new **Web Service** pointing to `backend/` (or use `backend/render.yaml`).
3. Set environment variables:
   - `MONGO_URI`
   - `DB_NAME=lifeos_2027`
   - `JWT_SECRET`
   - `TIMEZONE=Asia/Kolkata`
   - `CORS_ORIGINS=https://<your-app>.vercel.app`
4. Deploy and copy your Render service URL.

### Vercel (Frontend)
1. Import the repository on Vercel with root directory `frontend/`.
2. Set environment variable:
   - `VITE_API_URL=https://<your-render-service>.onrender.com`
3. Deploy (SPA routing is pre-configured in `frontend/vercel.json`).
