# JetContext — Backend

A production-grade, high-performance backend for analyzing large CSV datasets via LLMs.

**Stack:** Python 3.11 · FastAPI · Polars · DuckDB · SQLAlchemy (async) · PostgreSQL (Supabase) · Redis (Upstash) · OpenAI · SSE Streaming

---

## 📁 Project Structure

```
backend/
├── app/
│   ├── main.py                         # FastAPI app entry point
│   ├── core/
│   │   ├── config.py                   # Pydantic settings (incl. DuckDB/Polars config)
│   │   ├── database.py                 # Async SQLAlchemy engine
│   │   └── security.py                 # Supabase JWT verification
│   ├── models/
│   │   └── models.py                   # SQLAlchemy ORM models
│   ├── schemas/
│   │   └── schemas.py                  # Pydantic request/response models
│   ├── services/
│   │   ├── csv_service.py              # Polars lazy CSV scanning + DuckDB connectors
│   │   ├── profiling_service.py        # Single-pass Polars + DuckDB profiling engine
│   │   ├── ai_optimization_service.py  # DuckDB aggregation, filtering, prompt builder
│   │   ├── compute_service.py          # LLM → DuckDB SQL code-gen + safe execution
│   │   ├── search_service.py           # Redis inverted index (Polars-based)
│   │   ├── openai_service.py           # OpenAI streaming with retry
│   │   ├── cache_service.py            # Redis caching layer
│   │   └── cost_service.py             # Token cost tracking
│   ├── api/
│   │   ├── health.py                   # GET /health
│   │   ├── upload.py                   # POST /api/upload
│   │   └── query.py                    # POST /api/dataset/{id}/query
│   └── utils/
│       ├── token_estimator.py          # tiktoken-based estimation
│       └── hashing.py                  # Cache key generation
├── migration.sql                       # Database schema SQL
├── requirements.txt
├── .env.example
├── Procfile                            # Render deployment
├── runtime.txt
└── README.md
```

---

## ⚡ Data Engine: Polars + DuckDB

This backend uses **Polars** and **DuckDB** instead of Pandas/NumPy for dramatically better performance on low-tier infrastructure:

| Feature | Old (Pandas) | New (Polars + DuckDB) |
|---------|-------------|----------------------|
| CSV Loading | `pd.read_csv()` loads full file | `pl.scan_csv()` lazy — zero memory until needed |
| Profiling | Manual chunk-based streaming | Single-pass Polars expressions |
| Aggregation | `df.groupby().agg()` in Python | DuckDB SQL (native C++ execution) |
| Filtering | Python boolean masks | DuckDB SQL views (push-down predicates) |
| Code-Gen | LLM generates Pandas `eval()` | LLM generates DuckDB SQL (safer sandbox) |
| Memory | ~2-4x dataset size | ~0.5-1x dataset size |
| Threads | Single-threaded GIL-bound | Multi-threaded (Polars + DuckDB) |

### Key Design Decisions
- **Polars LazyFrames** defer computation until `.collect()` — only materializes what's needed
- **DuckDB** runs SQL queries on CSV files directly or on registered Arrow tables
- **No full DataFrame in memory** for profiling — Polars streaming engine handles it
- Memory stays under **512MB** even for large datasets (critical for Render free tier)

---

## 🚀 1. Local Setup

### Prerequisites
- Python 3.11+
- PostgreSQL (local or Supabase)
- Redis (local or Upstash)
- OpenAI API key (or compatible: Groq, Gemini, Ollama)

### Steps

```bash
# Navigate to backend
cd backend

# Create virtual environment
python -m venv venv

# Activate (Windows)
venv\Scripts\activate

# Activate (macOS/Linux)
source venv/bin/activate

# Install dependencies
pip install --upgrade pip setuptools wheel
pip install -r requirements.txt

# Configure environment
copy .env.example .env
# Edit .env with your real values (see sections below)

# Run the server
uvicorn app.main:app --reload --port 8000
```

Server will be available at: `http://localhost:8000`
Swagger docs at: `http://localhost:8000/docs`

---

## 🔧 2. Environment Variables

### Required

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | Supabase PostgreSQL connection string (Transaction pooler, port 6543) |
| `REDIS_URL` | Upstash Redis URL (starts with `rediss://`) |
| `OPENAI_API_KEY` | OpenAI or compatible API key |
| `SUPABASE_URL` | Project origin for signing keys and account deletion |
| `SUPABASE_JWT_SECRET` | Legacy HS256 projects only |
| `SUPABASE_SERVICE_ROLE_KEY` | Account deletion, server only |

### Optional

| Variable | Default | Description |
|----------|---------|-------------|
| `OPENAI_BASE_URL` | *(none)* | Override for Groq/Gemini/Ollama |
| `MODEL_NAME` | `gpt-4o-mini` | LLM model identifier |
| `MAX_UPLOAD_MB` | `500` | Maximum CSV upload size in MB |
| `CACHE_TTL_SECONDS` | `3600` | Redis cache TTL |
| `PORT` | `8000` | Server port |
| `DATA_ENGINE` | `duckdb` | Data engine identifier |
| `DUCKDB_MEMORY_LIMIT` | `1GB` | DuckDB memory limit (set to `256MB` for Render free) |
| `POLARS_MAX_THREADS` | `4` | Polars thread pool size |

---

## 🗄️ 3. Supabase Setup

### Create Project
1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Choose a region close to you and set a strong database password.

### Get DATABASE_URL
1. Go to **Project Settings** → **Database** → **Connection string** → **URI**.
2. Select the **Transaction** pooler mode (port `6543`).
3. Copy the URI and replace `[YOUR-PASSWORD]` with your DB password.
4. Change `postgresql://` to `postgresql+asyncpg://` for async driver.
5. Set in `.env`:
   ```
   DATABASE_URL=postgresql+asyncpg://postgres.xxxx:PASSWORD@aws-0-us-east-1.pooler.supabase.com:6543/postgres
   ```

### Configure Supabase Auth

Use the same project as the frontend. Set `SUPABASE_URL` to its HTTPS origin for ES256 or RS256 verification. For legacy HS256 projects also set `SUPABASE_JWT_SECRET`. Set `SUPABASE_SERVICE_ROLE_KEY` on the API for account deletion. When configured, the API also verifies new profile IDs with the same Supabase project before creating local rows. This prevents a deleted user's old session from recreating the profile. Leave the variable unset if unavailable. Do not use a placeholder key. Keep both secrets out of the frontend.

### Existing Supabase deployments

Check that the five tables in the final **JetContext API-only access** section of [migration.sql](./migration.sql) belong exclusively to this app. Verify that FastAPI connects as the table owner or a role with appropriate access under row-level security. The browser only uses Supabase Auth. All table access goes through FastAPI.

Apply that final section in a staging database before production. It enables row-level security and removes direct table access for the Supabase browser roles. If other clients use these tables or the API uses a restricted database role, review their policies first. Deploying frontend or backend code does not apply SQL.

### Run Migration
1. Go to **SQL Editor** in Supabase Dashboard.
2. Paste the contents of `migration.sql`.
3. Click **Run**.

---

## 🔴 4. Redis Setup (Upstash Free Tier)

1. Go to [upstash.com](https://upstash.com) and create a free Redis database.
2. Select a region matching your Supabase region.
3. In the database details, copy the **Redis URL** (starts with `rediss://`).
4. Set in `.env`:
   ```
   REDIS_URL=rediss://default:PASSWORD@ENDPOINT.upstash.io:6379
   ```

---

## 🤖 5. LLM Setup (OpenAI, Gemini, Groq, Ollama)

This backend supports any OpenAI-compatible API. You can switch providers just by changing `.env` variables.

### Option A: OpenAI (Standard)
```env
OPENAI_API_KEY=sk-proj-xxxxxxxxxxxx
# Leave OPENAI_BASE_URL commented out
MODEL_NAME=gpt-4o-mini
```

### Option B: Groq (Free & Fast)
1. Get a free API Key from [console.groq.com](https://console.groq.com).
2. Set in `.env`:
   ```env
   OPENAI_API_KEY=gsk_your_groq_key_here
   OPENAI_BASE_URL=https://api.groq.com/openai/v1
   MODEL_NAME=llama3-70b-8192
   ```

### Option C: Gemini (Free Tier)
1. Get a free API Key from [aistudio.google.com](https://aistudio.google.com).
2. Set in `.env`:
   ```env
   OPENAI_API_KEY=your_gemini_key_here
   OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
   MODEL_NAME=gemini-1.5-flash
   ```

### Option D: Local LLM (Ollama)
1. Install [Ollama](https://ollama.com) and run `ollama run llama3`.
2. Set in `.env`:
   ```env
   OPENAI_API_KEY=ollama
   OPENAI_BASE_URL=http://localhost:11434/v1
   MODEL_NAME=llama3
   ```

---

## 🧪 6. Testing

### Test Health Endpoint
```bash
curl http://localhost:8000/health
```

Expected:
```json
{"status":"ok","version":"1.0.0","database":"connected","redis":"connected"}
```

### Test Upload (requires a valid Supabase JWT)
```bash
curl -X POST http://localhost:8000/api/upload \
  -H "Authorization: Bearer YOUR_SUPABASE_JWT" \
  -F "file=@sample_data.csv"
```

### Test Query Streaming (SSE)
```bash
curl -N -X POST http://localhost:8000/api/dataset/DATASET_UUID/query \
  -H "Authorization: Bearer YOUR_SUPABASE_JWT" \
  -H "Content-Type: application/json" \
  -d '{"question": "What are the top 5 values in the revenue column?"}'
```

You will see Server-Sent Events streaming back:
```
event: thinking
data: {"step": "analyzing", "relevant_columns": ["revenue", "region"], "estimated_tokens": 1200}

event: token
data: {"content": "Based on the data"}

event: token
data: {"content": ", the top 5 revenue values are..."}

event: done
data: {"prompt_tokens": 1200, "completion_tokens": 150, "total_tokens": 1350, "source": "live"}
```

---

## 🌐 7. Deploy to Render (Free Tier)

### Steps
1. Push the repository with both `backend/` and `frontend/` at the root.
2. Go to [render.com](https://render.com) → **New** → **Web Service**.
3. Connect your GitHub repo.
4. Configure:
   - **Root Directory:** `backend`
   - **Runtime:** Python 3.11 (set via `runtime.txt`)
   - **Build Command:** `pip install --upgrade pip setuptools wheel && pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Instance Type:** Free
5. Add **Environment Variables** in "Environment" tab:
   - `DATABASE_URL`
   - `REDIS_URL`
   - `OPENAI_API_KEY`
   - `OPENAI_BASE_URL` (Optional, if using Groq/Gemini)
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_JWT_SECRET` for legacy HS256 projects only
   - `UPLOAD_DIR` pointing to persistent storage so uploaded CSVs survive restarts
   - `MODEL_NAME` (e.g., `gpt-4o-mini`, `llama3-70b-8192`)
   - `MAX_UPLOAD_MB` = `500`
   - `CACHE_TTL_SECONDS` = `3600`
   - `DUCKDB_MEMORY_LIMIT` = `256MB`
   - `POLARS_MAX_THREADS` = `2`
6. Click **Deploy**.

### Notes for Render Free Tier
- Set `DUCKDB_MEMORY_LIMIT=256MB` and `POLARS_MAX_THREADS=2` to stay within 512MB RAM
- Polars and DuckDB have prebuilt wheels — no C build tools required
- Cold starts may take 30-60 seconds (free tier spins down after inactivity)

### Verify
```bash
curl https://your-service.onrender.com/health
```

---

## 🚀 8. Alternative Free Hosting

| Platform | Pros | Link |
|----------|------|------|
| **Railway** | Better CPU burst for DuckDB queries, 500MB RAM | [railway.app](https://railway.app) |
| **Fly.io** | Better perf, 256MB free VMs, global edge | [fly.io](https://fly.io) |
| **Koyeb** | Free tier with good network, GitHub deploy | [koyeb.com](https://www.koyeb.com) |
| **Deta Space** | Free serverless, good for lightweight APIs | [deta.space](https://deta.space) |

> **Recommendation:** Railway handles CPU-bound workloads (DuckDB aggregations) better than Render free tier. If queries are timing out on Render, try Railway.

---

## 📊 API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/health` | No | Health check |
| `POST` | `/api/upload` | Yes | Upload & profile CSV |
| `GET` | `/api/datasets` | Yes | List user datasets |
| `GET` | `/api/datasets/{id}/profile` | Yes | Get dataset profile |
| `DELETE` | `/api/datasets/{id}` | Yes | Delete dataset |
| `POST` | `/api/dataset/{id}/query` | Yes | Query dataset (SSE stream) |
| `GET` | `/api/dataset/{id}/queries` | Yes | Query history |
| `GET` | `/api/usage` | Yes | User usage summary |

---

## 🔒 Security Features
- Supabase JWT verification on all authenticated routes
- CSV injection prevention (header + cell sanitization)
- DuckDB SQL sandboxing (only SELECT queries allowed)
- File extension validation
- File size enforcement
- Prompt injection detection
- Per-IP rate limiting
- Input validation via Pydantic v2
