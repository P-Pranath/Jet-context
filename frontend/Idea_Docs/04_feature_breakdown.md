# File: 04_feature_breakdown.md

# Feature Breakdown
## JetContext

---

## 1. Core Engine ("The Accelerator")
| Feature | Priority | Description |
|:--- |:--- |:--- |
| **High-Performance Parser** | P0 | Rust-based CSV parser capable of 500MB/s throughput. Should handle malformed rows gracefully. |
| **Schema Detector** | P0 | Auto-detects types (Int, Float, String, Date, Boolean, Categorical). |
| **Statistical Profiler** | P0 | Generates min, max, mean, median, unique count, null count for every column on ingest. |
| **Token Compressor** | P0 | intelligently selects "representative" rows for the LLM context windown (e.g., top 5, bottom 5, random 5). |
| **Sandboxed Code Runner** | P1 | Secure Python execution environment (Pyodide or Firecracker MicroVMs) to run transformations. |
| **Vector Indexing (Columnar)**  | P2 | Embed column descriptions to allow "semantic search" over columns ("Which column has revenue?"). |

## 2. User Interface ("The Cockpit")
| Feature | Priority | Description |
|:--- |:--- |:--- |
| **Drag-and-Drop Global Zone** | P0 | Entire screen is a drop target. "Glass" overlay effect on drag. |
| **Virtual Scroll Grid** | P0 | Render 1M+ rows without DOM lag. Support column pinning, sorting. |
| **Chat Interface** | P0 | Streaming markdown support. Code block syntax highlighting. Chart rendering. |
| **Optimistic Updates** | P1 | "Thinking..." states that show *what* the AI is doing (e.g. "Scanning column A..."). |
| **Data Visualization Library** | P1 | Auto-plotting (Line, Bar, Scatter, Pie). Interactive tooltips. |
| **Dark Mode Logic** | P2 | Theming engine. Default is "Cyberpunk Dark". |

## 3. Collaboration & Workspace
| Feature | Priority | Description |
|:--- |:--- |:--- |
| **Project History** | P1 | Left sidebar showing past uploads. "Recent Files". |
| **Shareable Links** | P1 | Generate unique URL for read-only access to an analysis. |
| **Team Folders** | P2 | Shared workspace for Org members. |
| **Comments / Annotations** | P3 | Allow users to annotate specific cells or charts. |

## 4. API & Integration
| Feature | Priority | Description |
|:--- |:--- |:--- |
| **Rest API Ingest** | P2 | `POST /upload` endpoint for programmatic uploads. |
| **Export to Google Sheets** | P2 | OAuth integration to push cleaned data back to GSheets. |
| **Slack Bot** | P3 | `@JetContext analyze [file]` integration. |

## 5. Security & Admin
| Feature | Priority | Description |
|:--- |:--- |:--- |
| **Data Retention Policy** | P0 | Auto-delete files after 24h (for anonymous users). |
| **PII Detection** | P1 | Auto-flag columns that look like Emails/SSNs/Credit Cards. |
| **Role Based Access Control** | P2 | Admin vs Viewer roles. |
