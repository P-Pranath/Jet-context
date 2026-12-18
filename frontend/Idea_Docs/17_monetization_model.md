# File: 17_monetization_model.md

# Monetization Model
## JetContext

Freemium PLG (Product-Led Growth) model with high conversion-to-paid cliffs.

---

## 1. Tiers

### **Free Tier ("Seed")**
*   **Price:** $0 / month
*   **Limits:**
    *   3 Files / Day.
    *   Max File Size: 50MB.
    *   Data Retention: 24 Hours (No persistence).
    *   Model: GPT-3.5 Turbo (Faster, cheaper).
*   **Goal:** Virality & Acquisition.

### **Pro Tier ("Orbit")**
*   **Price:** $20 / month (or $200 / year)
*   **Limits:**
    *   Unlimited Files.
    *   Max File Size: 1GB.
    *   Data Retention: Persistent Projects.
    *   Model: GPT-4o, Claude 3.5 Sonnet (Smarter).
    *   Feature: Export clean CSVs.
*   **Goal:** Revenue from Power Users / Analysts.

### **Team Tier ("Galaxy")**
*   **Price:** $50 / user / month
*   **Features:**
    *   Shared Workspaces.
    *   Shared "Data Dictionaries" (Define metric definitions once).
    *   SSO Enforcement.
    *   Centralized Billing.
*   **Goal:** B2B Expansion.

### **API Tier ("Engine")**
*   **Price:** Usage Based (Stripe Metered Billing).
*   **Rate:** $0.05 per MB processed + Token passthrough + 20% margin.

## 2. Unit Economics
*   **Cost per 500MB File:**
    *   S3 Storage (1h): ~$0.0001
    *   Ingress/Egress: ~$0.04
    *   Compute (Rust Parser): ~$0.002
    *   LLM Tokens (Input): Optimizing to send only 5k tokens ($0.03).
    *   LLM Tokens (Output): 1k tokens ($0.03).
    *   **Total Cost:** ~$0.10 per heavy query.
*   **Margin:** If a Pro user does 50 queries/month -> Cost $5.00. Revenue $20.00. **75% Gross Margin.**

## 3. Conversion Triggers
*   **The "File Size limit":** User drags 51MB file -> "Upgrade to Pro to process files > 50MB".
*   **The "Model Quality":** "Answer generated with GPT-3.5. Upgrade to use GPT-4o for deeper insight."
*   **The "Export":** "Preview only. Upgrade to download the cleaned dataset."
