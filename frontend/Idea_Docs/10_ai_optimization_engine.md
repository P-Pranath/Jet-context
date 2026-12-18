# File: 10_ai_optimization_engine.md

# AI Optimization Engine
## JetContext

This is the "Secret Sauce". How do we make large files fit into small windows and feel fast?

---

## 1. The "Data Passport" Strategy
We **never** dump the raw CSV into the LLM context. It's wasteful and confusing for the model.
Instead, we generate a high-fidelity **Metadata Representation**.

### Components of the Passport:
1.  **Column Intent Fingerprint:**
    *   Name: `created_at` -> Intent: `Timestamp` -> Role: `Time Series Axis`
    *   Name: `user_id` -> Intent: `Identifier` -> Role: `Join Key`
    *   Name: `amount` -> Intent: `Currency` -> Role: `Metric`
2.  **Statistical Summary:**
    *   Numeric: `Min`, `Max`, `Mean`, `Median`, `StdDev`, `Quartiles`.
    *   Categorical: `Top 5 unique values` (e.g., "US", "UK", "CA"...).
    *   Temporal: `Date Range`, `Granularity` (Daily/Monthly).
3.  **Syntactic Sugar:**
    *   We inject "Hints": "Values in 'Status' column are: ['Active', 'Churned']."

## 2. Dynamic Context Window Fitting
**Algorithm:**
1.  **Calculate Budget:** User sends query (e.g., 50 tokens). Max Context is 128k. Safety buffer 2k.
2.  **Select Artifacts:**
    *   *Always:* Schema Definitions (Low cost).
    *   *If Query mentions 'Revenue':* Include full stats for Revenue column.
    *   *If Query implies 'Example':* Extract 5 random rows relative to the query filter.
3.  **Pruning:**
    *   If the table has 50 columns, but the user asks about "Sales in 2023", we **HIDE** the other 48 columns from the LLM to reduce noise. This significantly improves accuracy.

## 3. Prompt Engineering Architecture
We use a **Chain-of-Thought (CoT)** system prompt.

**System Prompt Template (Simplified):**
```text
You are JetContext, a high-performance data analyst. 
You are NOT to calculate values yourself. You are to write CODE or SPECS to calculate them.

CONTEXT:
Table: {table_name}
Schema: {data_passport_json}

USER REQUEST:
{user_query}

INSTRUCTIONS:
1. Identify the relevant columns.
2. If visualization is needed, generate a Vega-Lite JSON.
3. If calculation is needed, write a DuckDB SELECT query.
4. Keep response brief and professional.
```

## 4. Sampling Logic (The "hologram" of the data)
When the user asks "What does the data look like?", we don't show the head(5) of the file.
We show **Stratified Sampling**.
*   If we detect a "Category" column (e.g., Country), we grab 1 row from each top category (US, UK, DE, FR, JP).
*   This gives the LLM a much better "mental model" of the global dataset structure than just the first 5 rows.
