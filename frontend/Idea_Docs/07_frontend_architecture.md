# File: 07_frontend_architecture.md

# Frontend Architecture
## JetContext

To achieve the "Sci-Fi Dashboard" feel, we must prioritize render performance and motion physics.

---

## 1. Tech Stack

### Core Framework: Next.js 14+ (App Router)
*   **Why:** Server Actions for mutation, RSC for initial data loads, strong TypeScript support.
*   **Mode:** Hybrid. Marketing pages are SSG. App dashboard is heavily Client-Side (CSR) for interactivity.

### State Management: Zustand + TanStack Query
*   **Zustand:** For ephemeral UI state (e.g., "Is Sidebar Open", "Current Selected Column").
*   **TanStack Query:** For server state (e.g., "List of Projects", "Analysis Results").
*   **Why:** Redux is too boilerplate-heavy. Context API causes too many re-renders for a high-performance dashboard.

### Real-time: Socket.io Client (or specialized WebSocket hook)
*   **Why:** We need bi-directional streaming for the Chat and Progress bars.

### Styling: Tailwind CSS + Framer Motion
*   **Tailwind:** Utility-first for rapid construction.
*   **Framer Motion:** The *only* choice for complex layout animations (shared layout ID) to get that "App-like" feel.

---

## 2. Component Architecture

### The "Glassmorphism" Layout
*   **Global Layout:**
    *   **Background:** Deep Mesh Gradient (animated via WebGL or CSS Keyframes).
    *   **Containers:** `backdrop-filter: blur(12px)`, `bg-black/40`, `border-white/10`.
    *   **Rationale:** Creates depth. The data sits "on top" of the void.

### The "Data Grid" (The Crown Jewel)
*   **Library:** `@tanstack/react-table` + `react-virtual`
*   **Reason:** Standard HTML `<table>` dies after 500 rows. We need to render 100k+ rows.
*   **Features:**
    *   **Sticky Headers:** Crucial for context.
    *   **Cell Renderers:** Custom formatters for currency, dates, percentages.
    *   **Sparklines:** Mini-charts inside the table cells (e.g., trend lines).

### The "Chat Interface"
*   **Streaming Markdown:** Custom `react-markdown` renderer.
*   **Optimistic UI:** When user hits enter, message appears *instantly* with a "sending" state.
*   **Thinking Indicator:** Not a spinner. A terminal-like log:
    ```
    > Parsing Query...
    > Selecting Columns [A, C, F]...
    > Generating Chart...
    ```

## 3. Performance Optimization
1.  **Code Splitting:** Dynamic import for heavy chart libraries (Vega-Lite, Plotly).
2.  **Memoization:** Aggressive use of `useMemo` for table data sorting/filtering.
3.  **Web Workers:** Offload CSV parsing (if client-side preview is needed) to a background thread to keep the main thread (animations) buttery smooth.

## 4. Motion Strategy ("Momentum")
*   **Entrance:** Elements don't just "appear". They slide in with `stiffness: 100, damping: 20`.
*   **Hover:** Buttons scale up `1.05` and glow.
*   **Loading:** Linear progress bars that *ease out* at the end. Make it feel faster than it is.
