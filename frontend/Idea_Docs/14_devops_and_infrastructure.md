# File: 14_devops_and_infrastructure.md

# DevOps & Infrastructure
## JetContext

Automated. Immutable. Resilient.

---

## 1. Infrastructure as Code (IaC)
We use **Terraform** to define the entire stack.
*   `modules/vpc`: Network isolation.
*   `modules/eks`: K8s cluster.
*   `modules/rds`: Postgres database.
*   `modules/elasticache`: Redis.

## 2. The Deployment Pipeline (GitHub Actions)
1.  **Pull Request:**
    *   Lint (Ruff/Clippy).
    *   Unit Test (Pytest/Cargo test).
    *   Scanning (Trivy for container vulnerabilities).
2.  **Merge to Main:**
    *   Build Docker Images -> ECR.
    *   Deploy to Staging (Auto).
    *   Run E2E Tests (Playwright) against Staging.
3.  **Release Tag:**
    *   Deploy to Production (Manual Approval).
    *   Blue/Green Deployment (Zero downtime).

## 3. Observability Stack
*   **Metrics:** Prometheus + Grafana.
    *   Key Metrics: `csv_parse_latency_p99`, `llm_token_usage`, `active_websockets`.
*   **Logs:** Loki or Datadog. structured JSON logs.
*   **Tracing:** OpenTelemetry. Trace a request from `Click` -> `API` -> `Worker` -> `LLM` -> `DB`.

## 4. Disaster Recovery
*   **RPO (Recovery Point Objective):** 5 minutes (Postgres WAL logs to S3).
*   **RTO (Recovery Time Objective):** 1 hour (Terraform Apply in new region).
*   **Note:** We prioritize metadata recovery. Raw CSVs are less critical (users can re-upload), but we try to save them.

## 5. Container Strategy
*   **Base Image:** Distroless (Google) for minimal attack surface.
*   **Multi-Stage Build:** Compile Rust executable in Stage 1, copy binary to Stage 2.
