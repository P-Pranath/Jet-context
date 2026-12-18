# File: 06_backend_architecture.md

# Backend Architecture
## JetContext

---

## 1. Technology Choices & Justification

### Core Language: Hybrid Python + Rust
*   **Orchestration Layer (Python / FastAPI):**
    *   **Why:** Best ecosystem for LLM libraries (LangChain, OpenAI SDK), Data Science (Pandas, Polars), and Rapid prototyping.
    *   **Role:** API Gateway, Auth, LLM Logic, Prompt Construction.
*   **Performance Layer (Rust / Axum):**
    *   **Why:** "Rocket Fast" requirement. Parsing 500MB CSVs in Python is too slow (GIL issues). Rust offers zero-cost abstractions and memory safety.
    *   **Role:** Streaming CSV Uploads, Initial Byte-Level Parsing, Schema Inference.

### Messaging & Queues: Redis Streams
*   **Why:** Low latency, simple adoption, persistent enough for our use case.
*   **Role:** Handling "File Uploaded" events, "Analysis Requested" events.

### Storage: MinIO (S3 Compatible)
*   **Why:** Object storage is mandatory for large files. MinIO allows local dev parity with AWS S3.
*   **Role:** Storing the raw CSV files.

---

## 2. Service Micro-Architecture

### A. The "Ingestor" Service (Rust)
*   **Endpoint:** `POST /upload/stream`
*   **Logic:**
    1.  Receives multipart stream.
    2.  Streams bytes directly to S3 (never holds full file in RAM).
    3.  **Optimization:** Spawns a "Tee" stream to calculate basic stats (Line Count, Size) on the fly.
    4.  Publishes `FILE_uploaded` event to Redis.

### B. The "Profiler" Worker (Python)
*   **Trigger:** `FILE_uploaded` event.
*   **Logic:**
    1.  Downloads first 10MB of file (Byte-Range Request).
    2.  Uses `Polars` (lazy execution) to scan schema.
    3.  Generates `ColumnProfile` (Type, Min, Max, Nulls).
    4.  Saves `DataPassport` to Postgres & Redis.

### C. The "Orchestrator" API (FastAPI)
*   **Role:** The Brain.
*   **Logic:**
    1.  Manages Websocket connections with Client.
    2.  Receives Query ("Plot revenue").
    3.  Retrieves `DataPassport` from Redis.
    4.  Constructs Prompt.
    5.  Streams LLM response back to Websocket.

---

## 3. Async Processing Model
We use an **Event-Driven Architecture** to ensure the UI never freezes.

1.  **Frontend** sends file -> **Ingestor** accepts stream.
2.  **Ingestor** acks immediately with `file_id`.
3.  **Frontend** subscribes to `ws://api/events/{file_id}`.
4.  **Profiler** finishes -> Publishes `PROFILING_COMPLETE`.
5.  **Frontend** receives event -> Shows Dashboard.

## 4. Scaling Strategy
*   **Stateless Services:** All services (Ingestor, API, Profiler) are containerized (Docker).
*   **Horizontal Scaling:** K8s (or Railway/Render) auto-scaling based on CPU/RAM.
*   **Worker Queues:** If Profiler backlog grows > 10 items, spawn more Profiler pods.

## 5. File Size Limits
*   **Hard Limit:** 1GB (Software restricted).
*   **Soft Limit:** 100MB (Instant processing). >100MB shows "Deep Processing" progress bar.
