# Epique Study Studio — Official Product & Technical Documentation

**Developed by Epique Technologies**
- **Organization Email:** `epiquetechnologies@gmail.com`
- **Senior Developer:** Leon — WhatsApp `+263 78 061 9021` (`https://wa.me/263780619021`)
- **Typography Standard:** Lora Serif Editorial Documentation (PDF & Reading Mode)

---

## 1. Executive Overview & Philosophy

**Epique Study Studio** is an interactive AI learning workspace combining conversational tutoring, a live vector SVG whiteboard, programmatic interactive study widgets, offline ZIMSEC/Cambridge/IB lessons, and spaced-repetition analytics inside a distraction-free monochrome editorial layout.

Users start learning immediately without entering third-party AI API keys. Server routes orchestrate credential rotation, spike failover, safety moderation, and rate-limit protection transparently behind the scenes.

---

## 2. Core Features Architecture

### 2.1 Zero-Key Multi-Provider AI Engine & Spike Protection
- **Model Pool & Rotation:** Primary and fallback API keys route requests across Gemini 3.5 Flash, 3.5 Flash-Lite, 3.6 Flash, 4 Hydrogen, and 3.1 Flash-Lite with adaptive per-model cooldown tracking on HTTP 503 / rate spikes.
- **Backup Inference Providers:** Automatic fallback to Groq (`llama-3.3-70b-versatile`) and OpenRouter if Gemini capacity experiences regional saturation, plus an instant offline ZIMSEC/IGCSE syllabus rescue synthesizer.
- **Explanation Style Slider (0%–100%):** Adjusts tone seamlessly between plain Everyday Friendly explanations and Formal Examination rigor.
- **Reliability Presets:** Switch between **Adaptive**, **Stable**, and **Fast** strategies inside Settings.

### 2.2 Layered SVG Interactive Whiteboard & Selection Q&A
- **Four-Layer Vector Blueprint (800×520):**
  1. Structural scaffolding (axes, ticks, gridlines, anatomical silhouettes).
  2. Primary parametric curves (`9–13` point polyline paths) & smooth organic cubic-Bézier SVG shapes.
  3. Directional arrows, angle arcs, centerlines, and region markers.
  4. Non-overlapping callout labels positioned outside geometry envelopes.
- **Smart Trigger Discipline:** Whiteboard drawings trigger selectively when visual geometry or causal pathways genuinely add clarity (~75% threshold).
- **Direct Region Selection Q&A:** Box-select any region on the whiteboard to open a contextual input bar asking targeted questions about that specific diagram element.
- **Handwriting & Vision Snapshot:** Pen/highlighter, eraser, laser pointer, grid overlay, replay, PNG snapshot capture for AI visual inspection, and full PDF inclusion.

### 2.3 Programmable Dynamic UI Modules & Code Lab
- **Standard Interactive Widgets:** Multiple-choice checks, dropdown fill-in-the-blank, sequence ordering, exam structured mark schemes, and custom summary study cards.
- **Programmable `dynamic_ui` Widgets:** The AI tutor constructs live interactive sliders, numeric steppers, toggles, choices, safe math expression outputs (`safeExpr.ts`), and conditional state-callback buttons that route live widget state directly back to the AI when clicked.
- **Syntax-Highlighted Code Runner:** Supports code syntax highlighting, line copy, and sandboxed JavaScript execution inside the chat workspace.

### 2.4 LaTeX Math, Text Highlighting & Undo
- Clean KaTeX typesetting with spacing normalization and parenthesis protection so bracketed intervals, matrices, and variables render accurately.
- Four-color highlighter bar (`amber`, `cobalt`, `emerald`, `ink`) on text selection with instant toast **Undo** and IndexedDB + Firestore persistence.

### 2.5 Minimalist Monochrome Profile & Retention Analytics
- **Zero Artificial Mastery Denominator:** Removed arbitrary percentage mastery counters; focuses strictly on verifiable **Total XP**, **Study Streak**, and **Study Time**.
- **Black & White Smooth Trajectory Chart:** Uses smooth cubic-Bézier spline curvature with zero cluttered point dots and strictly black & white styling (including the streak indicator and 7-day cadence strip).
- **Ebbinghaus Retention Forecast:** Calculates time-since-review memory retention per course without artificial grade caps.
- **Geometric Tabular Digits (`font-digits`):** Outfit tabular numerals give crisp legibility across KPI tiles and rank tables.

### 2.6 Beta Access System & Smart Rate Limits
- **50 Single-Use License Codes (`EPQ-XXXX-XXXX`):** Verified on first-time launch via cryptographic SHA-256 hash comparison; once redeemed, a code cannot be reused.
- **5-Minute Guest Preview:** Redeeming a code unlocks 5 full minutes as a Guest Scholar; once elapsed, Google Sign-In is enforced to sync cloud courses and protect free-tier quotas.
- **Smart Sliding-Window Quotas:** Protects backend reliability with guest (`5/min · 12/day`) and signed-in scholar (`12/min · 120/day`) pacing limits.

---

## 3. Android APK Packaging Guide

Epique Study Studio includes complete PWA Service Worker offline caching (`vite-plugin-pwa`), `/capacitor.config.ts` (`com.epiquetechnologies.epiquestudystudio`), and `/public/.well-known/assetlinks.json`.

To generate a signed Android `.apk` on any workstation with **Node 18+**, **JDK 17+**, and **Android SDK / Build-Tools** installed:

### Option A — Trusted Web Activity (TWA via Bubblewrap)
```bash
npm install -g @bubblewrap/cli
npx @bubblewrap/cli init --manifest https://<your-deployed-domain>/manifest.webmanifest
npx @bubblewrap/cli build
```

### Option B — Capacitor Native Android Project
```bash
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android   # Build -> Build Bundle(s) / APK(s) -> Build APK(s)
```
