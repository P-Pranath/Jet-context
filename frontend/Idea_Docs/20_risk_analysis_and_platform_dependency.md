# File: 20_risk_analysis_and_platform_dependency.md

# Risk Analysis
## JetContext

We are building on shifting sands. Here is how we stay standing.

---

## 1. Platform Dependency Risk (High)
*   **Risk:** OpenAI releases "ChatGPT Pro Ultra" with 1GB file upload support tomorrow.
*   **Impact:** Our core value prop evaporates.
*   **Mitigation:**
    *   **Vendor Agnosticism:** We support Anthropic, Gemini, Mistral. If OpenAI kills us, we switch to Claude's huge context window.
    *   **The "UX Moat":** ChatGPT is a Chatbot. We are an *Analysis Dashboard*. Even if they can read the file, their UI for *exploring* the data (filtering, sorting grid) is weak. We double down on sticky UI features.

## 2. Cost Scalability Risk (Medium)
*   **Risk:** Users upload "Malicious CSVs" (e.g., Zip bombs or extremely wide files) that burn our compute.
*   **Mitigation:**
    *   Strict timeouts on Rust parsers (10s).
    *   Max column limit (1000 columns).
    *   Hard credit limits on Free users.

## 3. Data Privacy & Liability (High)
*   **Risk:** User uploads "Patient Health Records" and we leak it to OpenAI.
*   **Mitigation:**
    *   Terms of Service: "Do not upload HIPAA data."
    *   **PII Scrubber:** Automated logic to hash/mask email-like strings BEFORE sending to LLM.
    *   **Zero-Retention Architecture:** We don't want to hold the data. We want to process it and delete it.

## 4. Feature Replication (Medium)
*   **Risk:** Microsoft Excel adds "Copilot Python" natively.
*   **Impact:** We lose the "Office User".
*   **Mitigation:** We focus on the "Modern Web User" (Startup, Tech, Mac users) who hates opening Excel. We compete on *speed* and *design*, which Microsoft historically struggles with.
