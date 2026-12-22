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
│   │   ├── openai_service.py           # Per-request model discovery and chat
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
- Personal model provider key for chat only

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
| `SUPABASE_URL` | Project origin for signing keys and account deletion |
| `SUPABASE_JWT_SECRET` | Legacy HS256 projects only |
| `SUPABASE_SERVICE_ROLE_KEY` | Account deletion, server only |

### Optional

| Variable | Default | Description |
|----------|---------|-------------|
| `CORS_ORIGINS` | JetContext production and local Vite | Allowed browser origins |
| `DATABASE_CA_FILE` | System trust store | Additional database CA path |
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

## 5. User-provided AI credentials

Each signed-in user opens **AI settings**, chooses OpenAI, Groq, Gemini or DeepSeek, enters a personal API key, loads models and selects a text chat model. The key needs permission to list models and run chat completions. Listed models may include models that cannot process chat requests.

The browser sends the key to FastAPI over HTTPS in the `X-AI-Key` header only for model discovery and chat. The API uses fixed provider endpoints and sends the key to that provider. SQL generation and streaming use the same request credentials. Questions, answers and dataset metadata are saved as usual. Provider keys are excluded from the database, Redis, prompts and application logs. Provider charges vary. Token cost estimates use the configured rates, not the provider's invoice.

### Upgrading an existing deployment

1. Remove `OPENAI_API_KEY`, `OPENAI_BASE_URL` and `MODEL_NAME` from the deployment. Revoke the old shared API key if no other application needs it. Check the provider usage history.
2. Deploy FastAPI before the frontend. Keep `VITE_API_URL` on the trusted HTTPS backend. Redact `Authorization`, `apikey` and `X-AI-Key` in proxy logs and monitoring tools. Avoid logging request bodies.
3. Set `CORS_ORIGINS` to the exact frontend origins, separated by commas. For production use `https://jetcontext.vercel.app`. Only add preview domains you control.
4. Remote database TLS is verified. If the database uses a private CA, mount its CA certificate and set `DATABASE_CA_FILE` to the file path. Verify database connectivity via `/health` before rollout.
5. Verify account access with a limited provider key. Disconnect it and confirm that CSV profiles remain available but chat asks for a key.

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

### Test query streaming

From **AI settings**, load models and choose a chat model. Then open a dataset and ask a question. Both `POST /api/ai/models` and the query endpoint require the user's Supabase bearer token, `X-AI-Provider` and `X-AI-Key` headers. The query endpoint also requires `X-AI-Model` and a JSON body containing `question`. Never include keys in URLs or shell history.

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
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_JWT_SECRET` for legacy HS256 projects only
   - `UPLOAD_DIR` pointing to persistent storage so uploaded CSVs survive restarts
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
| `POST` | `/api/ai/models` | Yes | List models for a personal provider key |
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
