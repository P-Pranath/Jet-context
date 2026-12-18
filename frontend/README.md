# JetContext — Frontend

The modern, React-based frontend for JetContext.

## 🚀 How to Run Locally

### 1. Prerequisites
- Node.js (v18+)
- Backend running on `http://localhost:8000` (see the [backend guide](../backend/README.md))
- Supabase Project (URL + Anon Key)

### 2. Setup Environment Variables
Duplicate `.env.example` to `.env` and fill in your Supabase details:

```bash
cd frontend
cp .env.example .env
```
Edit `.env`:
```ini
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-long-anon-key
VITE_API_URL=http://localhost:8000
```
> **IMPORTANT:** If you don't set these, the app will show a **blank white screen**.

### 3. Install & Run
```bash
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## ☁️ How to Host for Free

### Option 1: Vercel (Recommended)
1. Push your code to GitHub.
2. Go to [Vercel](https://vercel.com) -> New Project.
3. Import your repository.
4. Set **Root Directory** to `frontend`.
5. Add Environment Variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL`).
   * Note: For `VITE_API_URL`, use your deployed backend URL (e.g., on Render).
6. Deploy!

### Option 2: Render (Static Site)
1. Go to [Render](https://render.com) -> New -> Static Site.
2. Connect GitHub repo.
3. **Build Command:** `npm install && npm run build`
4. **Publish Directory:** `dist`
5. Add Environment Variables under "Environment".
6. Deploy!

### Note on Proxy
In local development, Vite proxies `/api` to `localhost:8000`.
In production, you must set `VITE_API_URL` to your real backend URL (e.g., `https://my-backend.onrender.com`).
