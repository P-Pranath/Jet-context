# File: 09_api_design.md

# API Design
## JetContext

REST for CRUD. WebSockets for Streaming.

---

## 1. REST Endpoints

### Auth
*   `POST /auth/login` -> JWT
*   `POST /auth/register`

### Projects & Files
*   `GET /projects`
*   `POST /projects`
*   `GET /projects/{id}/files`
*   `POST /files/upload_url` -> Returns S3 Presigned URL (Client uploads directly to S3).
*   `POST /files/{id}/process` -> Trigger processing after S3 upload completes.

### Analysis
*   `GET /files/{id}/passport` -> Returns Schema & Stats.
*   `GET /files/{id}/sample` -> Returns top 50 rows (paginated).

---

## 2. WebSocket Events (The "Real-Time" Core)
**Endpoint:** `ws://api.jetcontext.example/v1/stream?token={jwt}`

### Client -> Server Messages
```json
// Query
{
  "type": "QUERY_SUBMIT",
  "payload": {
    "file_id": "uuid",
    "conversation_id": "uuid",
    "text": "Show me the distribution of age."
  }
}
```

```json
// Stop Generation
{
  "type": "QUERY_ABORT",
  "payload": { "message_id": "uuid" }
}
```

### Server -> Client Messages

```json
// 1. Acknowledge & Thinking
{
  "type": "THOUGHT_STREAM",
  "payload": {
    "step": "analyzing_schema",
    "confidence": 0.95
  }
}
```

```json
// 2. Token Stream (The text appearing)
{
  "type": "TOKEN_STREAM",
  "payload": {
    "chunk": "Based on the ",
    "message_id": "uuid"
  }
}
```

```json
// 3. Artifact (e.g., A Chart)
{
  "type": "ARTIFACT_GENERATED",
  "payload": {
    "type": "vega-lite",
    "spec": { ... },
    "description": "Histogram of Age"
  }
}
```

## 3. Error Handling
*   **400 Bad Request:** Malformed JSON.
*   **402 Payment Required:** Free tier limit reached.
*   **422 Unprocessable Entity:** CSV parsing failed (too many errors).
*   **500 Internal Server Error:** LLM API failure (with fallback strategies).
