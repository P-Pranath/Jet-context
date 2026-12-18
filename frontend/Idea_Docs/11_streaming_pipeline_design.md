# File: 11_streaming_pipeline_design.md

# Streaming Pipeline Design
## JetContext

We do not wait. We stream.

---

## 1. The "Zero-Copy" Ingest Principle
Standard web apps:
`Browser -> Server RAM (wait for entire file) -> S3`
**JetContext Way:**
`Browser -> S3 (Presigned URL)`

### The Pipeline Steps:
1.  **Request Upload:**
    *   Client `POST /upload/signed-url { filename, size }`
    *   Server checks quota -> Returns S3 URL.
2.  **Direct Upload:**
    *   Client `PUT {s3_url} file_blob` -> Show Progress Bar.
3.  **The "Tee" Tap (Rust Ingestor):**
    *   This is the innovation. Instead of waiting for S3 upload to finish, we trigger a Lambda / Rust Worker on `s3:ObjectCreated` (or stream through a proxy if even faster response is needed).
    *   Worker opens `ReadStream` on the S3 object immediately.
    *   Worker pipes first 1MB to `SchemaDetector`.
    *   Worker pipes full stream to `StatsCalculator`.

## 2. Real-Time Response Streaming
When the LLM is "thinking," users leave. To fix this, we stream the *structure* first.

### The "Skeleton First" Protocol
1.  **User asks:** "Show revenue by month."
2.  **LLM (Chain of Thought):**
    *   "I need the date column." -> **Client UI:** Highlights 'Date' column in table.
    *   "I need the revenue column." -> **Client UI:** Highlights 'Revenue'.
    *   "Aggregating..." -> **Client UI:** Shows aggregate animation.
3.  **LLM generates JSON (gradually):**
    *   System validates JSON structure on every chunk.
    *   Once valid (even partial), Client renders chart container.

## 3. Back-Pressure Handling
*   **Problem:** If 1000 users upload 1GB files at once, the worker pool could explode.
*   **Solution:** Token Bucket Rate Limiting per user.
    *   Each user has "Compute Credits".
    *   Parsing a 1GB file costs 50 credits.
    *   If credits < 0, queue priority drops to "Low".

## 4. Why this matters?
*   **Perceived Performance > Actual Performance.**
*   Showing "Processing Row 50,000..." is better than a spinning wheel for 5 seconds.
*   The pipeline emits events every 100ms for UI updates.
