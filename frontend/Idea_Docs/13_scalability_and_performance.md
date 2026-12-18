# File: 13_scalability_and_performance.md

# Scalability & Performance
## JetContext

"Rocket Fast" isn't a slogan; it's an engineering constraint.

---

## 1. The 500MB Benchmark
We optimize for the 95th percentile user (500MB CSV).
*   **Goal:** Ingest & Profile in < 15 seconds.
*   **Bottleneck:** CPU (Parsing CSV text).
*   **Solution:** Parallel Chunking.
    *   Split 500MB file into 10 x 50MB chunks.
    *   10 Parsers run in parallel.
    *   Merge results (MapReduce style) for the final stats.

## 2. Load Balancing Strategy
*   **Layer 7 LB (Cloudflare):** Terminates SSL, caches static assets, handles DDoS.
*   **Application LB (AWS ALB):** Routes API traffic to K8s nodes.
*   **Websocket Sticky Sessions:** Required. Since we stream state, the client must stay connected to the specific pod handling their conversation?
    *   *Correction:* No. We use Redis Pub/Sub. The Client connects to *any* Websocket pod. The Backend Worker publishes to Redis. The Websocket Pod subscribes and pushes to Client. **This allows limitless horizontal scaling of Websocket servers.**

## 3. Database Scaling
*   **Read Replicas:** The "Dashboard View" hits Read Replicas.
*   **Write Master:** Only "Uploads" and "New Messages" hit Master.
*   **Sharding (Future):** Shard by `project_id` if we exceed 10TB data.

## 4. Caching Layers
1.  **Browser:** HTTP 304 Not Modified for static assets.
2.  **CDN (Cloudflare):** Aggressive caching of JS/CSS.
3.  **App Memory (L1):** LRU Cache for auth tokens.
4.  **Redis (L2):** The "Hot Data" (Schema, recent conversation history).
5.  **Postgres (L3):** Persistent storage.

## 5. Cost Optimization
*   **Spot Instances:** Use AWS Spot Instances for the "Worker" pools (Processing CSVs). If they die, the queue just retries. Saves 70% compure cost.
*   **LLM Caching:** If User asks "Show revenue" twice, we cache the LLM response. We hash the (Query + Schema_Version) as the key.
