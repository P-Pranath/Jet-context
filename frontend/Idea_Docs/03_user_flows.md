# File: 03_user_flows.md

# User Flows
## JetContext

---

## 1. The Core "Speed" Flow (Primary)
**Actor:** Founder / Analyst
**Goal:** Get a quick answer from a massive file.

1.  **Landing Page / Dashboard:**
    *   User drags a 200MB file onto the "Drop Zone".
    *   **Micro-interaction:** The drop zone glows neon blue, pulsing with "upload energy".
    *   **Immediate Feedback:** Progress bar fills linearly (no stalling).
2.  **The "Profiling" Phase (2-5s):**
    *   **Visual:** A "HUD" (Heads Up Display) overlay appears.
        *   "Parsing 1,402,998 rows..."
        *   "Detecting schema..."
        *   "Identifying date columns..."
        *   "Calculating statistical spread..."
    *   **Optimization:** While this happens, the backend is establishing a WebSocket connection.
3.  **The "Active" Dashboard:**
    *   The file opens.
    *   **Top Bar:** "Sales_Data_Q3.csv | 1.4M Rows | 15 Columns"
    *   **Main View:** A high-performance virtualization grid (React-Data-Grid or similar) allowing instant scrolling.
    *   **Sidebar:** AI Chat initialized with the "Data Passport" context.
4.  **The Query:**
    *   User types: "Show me the top 5 performing regions by revenue."
    *   **Optimistic UI:** The chat bubble appears instantly. "Analyzing revenue column..."
5.  **The Acceleration:**
    *   System *does not* send 1.4M rows to LLM.
    *   System queries the pre-computed stats / samples.
    *   LLM receives: `Schema, Top 100 Rows, Column Stats`.
6.  **The Result:**
    *   LLM responds with a Vega-Lite JSON spec.
    *   Frontend renders an interactive Bar Chart.
    *   User clicks "Add to Dashboard".

## 2. The "Deep Dive" Flow (Secondary)
**Actor:** Data Analyst
**Goal:** Clean and Export.

1.  **Upload:** Same as Core Flow.
2.  **Inspection:**
    *   User sees a column "Date_Created" is detecting as String.
    *   User clicks header -> "Force Date Type".
    *   **System Action:** Re-profiles column in background worker.
3.  **Refinement:**
    *   User asks: "Create a new column 'Days_Since_Purchase'".
    *   JetContext proposes a SQL expression.
    *   **Safety Check:** User reviews the proposed query.
    *   User clicks "Run".
4.  **Export:**
    *   User clicks "Export CSV".
    *   System streams the modified dataset back to the user.

## 3. The "Team Share" Flow
1.  **Analysis Complete:** User has a dashboard with 3 charts and 2 insights.
2.  **Action:** Clicks "Share Project".
3.  **Permissions:** Selects "Public Read-Only Link".
4.  **Result:** URL acts like a "Loom" video but for data.
    *   Recipient opens link.
    *   See the *state* of the analysis.
    *   Can manipulate the charts but cannot edit the base data.
