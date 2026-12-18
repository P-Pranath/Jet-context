# File: 19_mvp_roadmap_90_days.md

# MVP Roadmap (90 Days)
## JetContext

Focus: Speed to Launch. Cut everything else.

---

## Phase 1: The Core Engine (Weeks 1-4)
**Goal:** Ingest a file and profile it. No UI.
*   **Week 1:** Setup Repository, Turborepo, Rust Parser + S3 Stream.
*   **Week 2:** Python Profiler Worker + Polars Integration.
*   **Week 3:** Redis Event Bus + Postgres Schema.
*   **Week 4:** Basic API (`/upload`, `/status`, `/schema`).

## Phase 2: The Interface (Weeks 5-8)
**Goal:** Connect the Brain to the User.
*   **Week 5:** Next.js Boilerplate + Shadcn/UI + Auth (Clerk/NextAuth).
*   **Week 6:** The "Data Grid" (Virtual Scroll Implementation).
*   **Week 7:** The Chat Interface (Websockets + Vercel AI SDK).
*   **Week 8:** LLM Integration (OpenAI API + Prompt Engineering).

## Phase 3: The Polish & Launch (Weeks 9-12)
**Goal:** Make it feel premium.
*   **Week 9:** Visualization Engine (Text-to-VegaLite).
*   **Week 10:** Performance Tuning (Load testing with 1GB files).
*   **Week 11:** Landing Page, Demo Video, Analytics Setup (Posthog).
*   **Week 12:** **LAUNCH DAY.** Product Hunt, HN, Twitter.

---

## Critical Hiring Plan (Contractors/Co-founders)
1.  **Rust/Systems Engineer:** For the ingestion pipeline.
2.  **Frontend/Creative Developer:** Someone who knows Framer Motion and Three.js.
3.  **Growth Marketer:** To seed the launch.
