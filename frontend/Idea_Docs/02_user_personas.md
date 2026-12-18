# File: 02_user_personas.md

# User Personas
## JetContext

Understanding our users is critical to designing a responsive experience. We are optimizing for professionals who value speed and accuracy.

---

## 1. The "Data-Savvy" Founder (Primary)
**Name:** Alex
**Role:** CEO / Founder of a Series A SaaS
**Tech Proficiency:** High (knows SQL exists, but hates writing it)
**The Pain:**
*   Has a 50MB CSV export of "User Activity Logs" from Mixpanel.
*   Needs to know "What is the churn rate for users who signed up in May?"
*   Asking the data team takes 3 days.
*   Trying to load it in Excel crashes his MacBook Air.
**The "Aha!" Moment:**
*   Drags the 50MB file into our app.
*   It loads instantly (no spinner).
*   He types: "Graph the churn rate for May cohort."
*   He gets a graph in 3 seconds.
**Key Driver:** Speed to Insight.

## 2. The "Overburdened" Marketing Analyst (Secondary)
**Name:** Sarah
**Role:** Senior Marketing Manager
**Tech Proficiency:** Medium (Excel Wizard, afraid of Python)
**The Pain:**
*   Downloads massive CSVs from Facebook Ads Manager and Google Ads.
*   Needs to merge them and find cross-channel attribution trends.
*   ChatGPT Code Interpreter times out or forgets the column names halfway through.
*   She spends 4 hours a week just cleaning column headers.
**The "Aha!" Moment:**
*   Our system auto-detects column intent (e.g., realizes "Cmp_ID" means "Campaign ID").
*   She asks: "Compare CPC vs Conversion Rate across both files."
*   The system performs the join and gives the answer.
**Key Driver:** Automation of grunt work.

## 3. The "Product" Engineer (Tertiary)
**Name:** David
**Role:** Senior Backend Engineer
**Tech Proficiency:** Expert
**The Pain:**
*   Can write the SQL/Python, but it's a context switch.
*   Just wants to sanity check a database dump before running a migration.
*   "I could write a script for this, but it will take me 15 minutes. I want it in 15 seconds."
**The "Aha!" Moment:**
*   Appreciates the "Data Passport" transparency (sees exactly what schema was detected).
*   Uses the API feature to pipe a log file directly into the analyzer.
**Key Driver:** Efficiency / Developer Experience.

---

## Anti-Persona (Who we are NOT building for)
**The "Enterprise Compliance" Officer at a Bank**
*   **Why:** They require on-premise installation, 100-page security questionnaires, and manual audits.
*   **Strategy:** We ignore this segment for MVP. We embrace the "Move Fast" startup/SMB market first.

---

## User Psychology & Design Implications
*   **Alex (Founder)** wants to feel **POWERFUL**. The UI should make him feel like he's piloting a spaceship. Dark mode, stark contrasts.
*   **Sarah (Analyst)** wants to feel **SAFE**. The UI should confirm understandings ("I see this is a Date column, correct?").
*   **David (Dev)** wants **CONTROL**. The UI should allow him to edit the generated SQL/Python code if needed.
