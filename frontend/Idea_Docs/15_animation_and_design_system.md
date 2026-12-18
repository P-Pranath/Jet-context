# File: 15_animation_and_design_system.md

# Animation & Design System
## JetContext

**Theme:** "The Engine Room of the Future." 
Think: SpaceX UI, Sci-Fi HUDs, F1 Telemetry.

---

## 1. Core Principles
1.  **Motion:** Animations are quick (200ms-300ms). No slow fades. Snappy translations.
2.  **Precision:** 1px borders. Monospace numbers. Tabular alignment.
3.  **Depth:** Use layering (Z-index), varying usage of blur, and subtle shadows to imply a 3D glass stack.

## 2. Color Palette
*   **Backgrounds:**
    *   `Void Black`: `#050505` (Main BG)
    *   `Panel Grey`: `#0F0F0F` (Cards)
*   **Accents (The "Energy" Colors):**
    *   `Ignition Blue`: `#00F0FF` (Primary Action, Loading)
    *   `Data Purple`: `#BD00FF` (AI Thinking)
    *   `Success Green`: `#00FF94` (Valid state)
    *   `Alert Orange`: `#FF4D00` (Warnings)
*   **Typography:**
    *   Headings: `Inter` (Tight tracking, -0.02em)
    *   Data/Code: `JetBrains Mono` or `Fira Code`

## 3. Motion Guidelines (Framer Motion)
### The "Card Entry"
```javascript
<motion.div
  initial={{ opacity: 0, y: 10, scale: 0.98 }}
  animate={{ opacity: 1, y: 0, scale: 1 }}
  transition={{ duration: 0.3, ease: "circOut" }}
/>
```

### The "Progress Bar" (Propulsion)
*   Don't use a solid bar. Use a **striped texture** that animates left-to-right to imply movement *even when the bar handles is stalled*.
*   Glow effect on the leading edge.

### The "Micro-Interactions"
*   **Button Click:** Scale down to 0.96.
*   **Toggle Switch:** Snappy spring physics.
*   **Data Upload:** When file drops, ripple effect outwards from cursor.

## 4. UI Library Choice: Shadcn/ui (Modified)
We take the accessible primitives (Radix) from Shadcn but strip the default "Startupy" styling for our custom "Sci-Fi" styling.
*   **Borders:** 1px solid `rgba(255,255,255,0.1)`.
*   **Glass:** `backdrop-filter: blur(8px)`.

## 5. Visual Metaphors
*   **Rocket/Engine:** When processing, show a turbine spinning or thrusters firing (subtle SVG animation).
*   **Constellations:** Data points connected by lines (nodes) as a background texture.
