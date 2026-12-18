# File: 01_product_requirements_document.md

# Product Requirements Document (PRD)
## JetContext

| Document ID | PRD-001 |
|:--- |:--- |
| **Project Name** | JetContext |
| **Version** | 1.0 |
| **Status** | Approved for Development |
| **Owner** | Product Architecture Team |

---

## 1. Problem Definition
The current workflow for analyzing large structured datasets (CSV/Excel) with LLMs is broken:
1.  **Context Window Limits:** Users cannot upload 500MB CSV files directly to ChatGPT or Claude due to token limits.
2.  **Latency:** Uploading and parsing large files is slow and often times out.
3.  **Accuracy Loss:** LLMs hallucinate when forced to read raw CSV data without schema understanding.
4.  **Cost:** Sending raw, unoptimized rows consumes massive amounts of tokens, driving up API costs.
5.  **User Friction:** Users are forced to manually obtain snippets, write SQL, or use Python just to get data ready for AI analysis.

## 2. Solution: The "Acceleration Layer"
We are building a **high-performance middleware layer** between raw data and Large Language Models.
Instead of sending the *file* to the LLM, we send a *representation* of the file.

**Core Mechanism:**
1.  User drags & drops a massive CSV (up to 1GB).
2.  **Instant Ingestion:** We parse the file using high-performance streams (Rust/Go based parsers).
3.  **Semantic Profiling:** We generate a "Data Passport" — a compact statistical summary and schema definition.
4.  **Query Handling:** When a user asks a question, we identify *exactly* which rows/columns are relevant.
5.  **Optimized Injection:** We send only the relevant slice + the Data Passport to the LLM.
6.  **Streaming Response:** The answer creates a feeling of instant acceleration.

## 3. Brand & Experience Goals
*   **Speed:** The interface must feel faster than thought. Zero loading spinners; only progress bars that accelerate.
*   **Precision:** The aesthetic is "SpaceX Control Center" — dark mode, monospace fonts, neon accents, high data density.
*   **Momentum:** Animations should always move forward (left to right, bottom to up).

## 4. Target Audience
*   **Data Analysts:** Who want to skip the Python/Pandas boilerplate.
*   **Product Managers:** Who need quick insights from user export logs.
*   **Founders/Execs:** Who have a CSV and just want to ask "What is our retention rate?"
*   **Marketing Ops:** Analyzing campaign performance data exports.

## 5. Success Metrics (KPIs)

### System Performance
*   **Time-to-First-Insight:** < 5 seconds for files under 100MB.
*   **Ingestion Speed:** 50MB/s processing throughput.
*   **Token Reduction Efficiency:** Avg. 90% reduction in tokens sent vs. raw file upload.

### User Engagement
*   **Query-per-File Rate:** Avg. > 5 queries per uploaded file.
*   **Session Retention:** > 40% of users return within 7 days.
*   **Viral Coefficient:** Users sharing "Analysis Links" (public read-only dashboards).

## 6. Competitive Landscape & Moat

| Competitor | Their Weakness | Our Edge |
|:--- |:--- |:--- |
| **ChatGPT Plus (Code Interpreter)** | Slow upload; times out on large files; opaque logic; generic UI. | Purpose-built for speed; handles 10x larger files; transparent "Data Passport" logic. |
| **Claude.ai** | Large context window but expensive; no persistence; basic UI. | Smart summarization saves 90% cost; "Project" based persistence. |
| **Julius.ai** | Good, but feels like a generic chat tool. | **Brand & UX.** We position as a "Pro Tool" / "Engine", not a chatbot. Faster processing pipeline. |
| **Pandas AI / LangChain** | Requires coding knowledge setup. | Zero-setup SaaS. Drag, drop, fly. |

### The Moat
1.  **Proprietary Summarization Algos:** Our "Data Passport" generation is better than generic chunking.
2.  **Interface responsiveness:** The feeling of using the tool is addictive.
3.  **Integrations:** Direct connectors to Google Sheets, Airtable, Snowflake (Post-MVP).

## 7. Platform Risks
*   **LLM Commoditization:** LLMs might get infinite context windows.
    *   *Mitigation:* We focus on **Pre-computation** and **Structured Insight**. Even with infinite context, reading 1GB of text is slow. We are the "Speed Index" for the LLM.
*   **Data Privacy:** Users fearing uploading sensitive data.
    *   *Mitigation:* Local-first option (WASM processing) or strict SOC2 compliance + "Data deletion after session" toggles.

## 8. Requirements Summary
*   **Must Have (MVP):**
    *   Auth (Google/GitHub).
    *   Drag & Drop CSV Upload (up to 200MB).
    *   Streaming Parse & Profile.
    *   Chat Interface with LLM Selection (GPT-4o, Claude 3.5 Sonnet).
    *   Data Table Explorer (Virtual Scroll).
    *   Export Charts/Answers.
*   **Should Have:**
    *   Team Workspaces.
    *   Saved Analysis History.
    *   "Share Analysis" Link.
*   **Nice to Have:**
    *   Voice Query.
    *   API Access.
    *   Slack Bot Integration.
