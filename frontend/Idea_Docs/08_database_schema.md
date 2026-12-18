# File: 08_database_schema.md

# Database Schema
## JetContext

We use **PostgreSQL** as the primary source of truth.
We use **Redis** for ephemeral state (jobs, cache).

---

## 1. Entity Relationship Diagram (ERD) Text Representation

```mermaid
erDiagram
    USERS ||--o{ PROJECTS : owns
    PROJECTS ||--o{ FILES : contains
    FILES ||--o{ CONVERSATIONS : has
    CONVERSATIONS ||--o{ MESSAGES : contains
    FILES ||--|| DATA_PASSPORTS : has_one

    USERS {
        uuid id PK
        string email
        string password_hash
        jsonb preferences
        timestamp created_at
    }

    PROJECTS {
        uuid id PK
        uuid user_id FK
        string name
        string description
        timestamp updated_at
    }

    FILES {
        uuid id PK
        uuid project_id FK
        string s3_key
        string filename
        int size_bytes
        int row_count
        string status "PENDING, PROCESSED, ERROR"
        timestamp uploaded_at
    }

    DATA_PASSPORTS {
        uuid id PK
        uuid file_id FK
        jsonb columns_metadata "Array of {name, type, stats}"
        jsonb sample_rows "First 5 rows"
        string summary_text
    }

    CONVERSATIONS {
        uuid id PK
        uuid file_id FK
        string title
        timestamp created_at
    }

    MESSAGES {
        uuid id PK
        uuid conversation_id FK
        string role "user, assistant, system"
        text content
        jsonb metadata "Charts, SQL, Reasoning"
        timestamp created_at
    }
```

## 2. Table Details (Key Fields)

### `data_passports`
This is the most critical table. It stores the "Brain" of the file.
*   `columns_metadata` (JSONB):
    ```json
    [
      {
        "name": "revenue",
        "type": "float",
        "min": 0.0,
        "max": 15000.50,
        "null_count": 0,
        "description": "Auto-detected as monthly revenue"
      },
      ...
    ]
    ```
*   **Why JSONB?** Flexibility. We might add more statistical fields (standard deviation, variance) later without running migrations.

### `messages`
*   `content`: The markdown text.
*   `metadata`: Stores the structured artifacts.
    ```json
    {
      "related_chart_id": "chart_123",
      "tokens_used": 150,
      "latency_ms": 450
    }
    ```

## 3. Indexing Strategy
*   `idx_files_project_user`: Composite index to quickly list all files for a user's dashboard.
*   `idx_messages_conversation_created`: Rapid retrieval of chat history.

## 4. Redis Keys
*   `job:upload:{file_id}` -> Status (0-100%)
*   `cache:passport:{file_id}` -> Copy of the Data Passport (TTL 1hr)
*   `session:{user_id}` -> WebSocket connection state.
