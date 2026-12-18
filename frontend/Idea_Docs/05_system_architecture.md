# File: 05_system_architecture.md

# System Architecture
## JetContext

This document outlines the high-level architecture designed for **speed, scalability, and security.**

---

## High-Level Architecture Diagram

```mermaid
graph TD
    User[User / Client Browser] -->|Drag & Drop File| CDNU[Upload Edge (CDN)]
    User -->|WebSocket / Chat| WSS[WebSocket Server]
    
    CDNU -->|Store Raw File| S3[Object Storage (MinIO/S3)]
    
    subgraph "The Acceleration Layer (Backend)"
        S3 -->|Trigger Event| MQ[Message Queue (Redis/RabbitMQ)]
        MQ -->|Job: Parse| W_Parse[Rust Parser Worker]
        MQ -->|Job: Profile| W_Profile[Polars Worker]
        W_Parse -->|Store Metadata| DB[Postgres (Metadata)]
        W_Profile -->|Store Stats| Redis[Redis (Hot Cache)]
        
        WSS -->|Query Intent| API[API Gateway]
        API -->|Route Request| LLM_Orch[LLM Orchestrator]
        
        LLM_Orch -->|Get Schema/Stats| Redis
        LLM_Orch -->|Construct Prompt| LLM_Orch
        LLM_Orch -->|Call LLM| Ext_LLM[OpenAI / Claude]
        
        Ext_LLM -->|Stream Response| WSS
    end
    
    subgraph "Sandboxed Execution"
        LLM_Orch -->|Gen Code (Transforms)| Py_Exec[Secure Python Sandbox]
        Py_Exec -->|Return Result| WSS
    end
```

## Component Breakdown

### 1. The "Ingestion Edge"
*   **Purpose:** Handle massive file uploads without blocking the main application.
*   **Tech:** Pre-signed S3 URLs. Uploads go directly from Browser -> Object Storage. The backend never sees the file *during* upload, only the "File Uploaded" event.

### 2. The "Acceleration Engine" (Workers)
*   **Parser Worker (Rust):**
    *   Reads the stream from S3.
    *   Extracts sample rows (First 5, Last 5, Random 5).
    *   Determines column types (Schema Inference).
*   **Profiler Worker (Python/Polars):**
    *   Calculates histograms, distributions, null counts.
    *   This is the "expensive" compute step, handled async.

### 3. The "Hot Cache" (Redis)
*   The LLM needs context *instantly*. We cannot re-read S3 files for every chat message.
*   **Strategy:** We store the "Data Passport" (Schema + Stats + Samples) in Redis.
*   **TTL:** Cache expires after 1 hour of inactivity to save RAM.

### 4. The "Orchestrator"
*   Receives user query.
*   Fetches "Data Passport" from Redis.
*   Decides:
    *   **Simple Q:** "What are the columns?" -> Returns from Redis directly (Zero LLM cost).
    *   **Complex Q:** "Analyze trend" -> Constructs prompt with Schema + Stats -> Sends to LLM.
    *   **Transform Q:** "Add column X" -> Asks LLM for Code -> Executes in Sandbox.

### 5. The "Sandbox"
*   **Critical Security Component.**
*   If the LLM generates Python code to transform data, it MUST run in isolation.
*   **Tech:** WebAssembly (Pyodide) running in a separate worker process, or Firecracker MicroVMs if heavy compute is needed.
*   **Constraint:** No network access. Only input/output handling.

## Data Flow: "The Lifecycle of a Query"

1.  **User:** "Show me sales by region."
2.  **API:** Receives text. Routing logic detects "Visualization Request".
3.  **Orchestrator:**
    *   Pulls `metadata` for the active file.
    *   Prompt Construction: `You are a Data Analyst. Here is the schema: {json_schema}. User wants: 'sales by region'. Generate a Vega-Lite spec.`
4.  **LLM:** Returns JSON spec.
5.  **Frontend:** Renders chart immediately.
6.  NOTE: The LLM didn't "read" the whole file. It "read" the schema and inferred the visualization based on having column names `Region` and `Sales`. **This is the acceleration.**
