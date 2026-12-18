# File: 21_future_expansion_strategy.md

# Future Expansion Strategy
## JetContext

Where do we go after the CSV?

---

## Horizon 1: Data Sources (Months 6-12)
*   **Google Sheets Connection:** Live sync. "Chat with your GSheet."
*   **Postgres Read-Only:** Connect directly to a DB Replica. "Chat with your Production DB."
*   **Stripe/Salesforce API:** One-click import of revenue data.

## Horizon 2: The "Flow" Engine (Year 1-2)
*   **Recurring Reports:** "Run this analysis every Monday at 9AM and email me the PDF."
*   **Agentic Workflows:** "If Churn > 5%, draft an email to the Customer Success team."
*   **Multi-File Joins:** "Upload Sales.csv and Users.csv. Join on `email` and analyze." (This is hard, but valuable).

## Horizon 3: The Enterprise "On-Prem" (Year 2+)
*   **Self-Hosted Edition:** Docker container that runs entirely inside a Bank's VPC.
*   **Local LLM Support:** Run `Llama-3-70b` on their own GPUs, so data never leaves their network.
*   **Goal:** The $100k/year contracts.

---

## The Ultimate Vision
We want to be the **Universal Interface for Structured Data.**
Not just a file analyzer, but the default way humans interrogate numbers.
We replace the "SQL Dashboard" with the "Conversation".
