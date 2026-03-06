# Ambassador Reporter

A web application for calculating **Earned Media Value (EMV)** from Instagram Insights screenshots of ambassador outputs. Metrics are automatically extracted from images using OCR or OpenAI Vision, and EMV is calculated based on configurable CPI and CPV values.

---

## Table of Contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Running the App](#running-the-app)
- [Connecting OpenAI Vision](#connecting-openai-vision)
- [How to Use](#how-to-use)
- [Build & Deployment](#build--deployment)
- [Tech Stack](#tech-stack)

---

## Requirements

- **Node.js** version 18.17 or higher ([download](https://nodejs.org))
- **npm** version 9 or higher (included with Node.js)
- Optional: **OpenAI API key** for significantly more accurate metric extraction

Verify your Node.js version:

```bash
node -v
```

---

## Installation

```bash
# 1. Navigate to the project folder
cd ambassador-reporter

# 2. Install dependencies (also sets up local Tesseract OCR assets automatically)
npm install
```

---

## Running the App

### Development mode (recommended)

```bash
npm run dev
```

The app will be available at **[http://localhost:3000](http://localhost:3000)**.

The dev server hot-reloads on file changes without a restart.

### Production build

```bash
npm run build
npm run start
```

---

## Connecting OpenAI Vision

The app supports two OCR providers and switches automatically based on the presence of an API key:

| Provider | Accuracy | Setup |
|---|---|---|
| **Tesseract** (default) | Good for clean screenshots | None — works out of the box |
| **OpenAI GPT-4o Vision** | Significantly higher, recommended | Requires API key |

### How to set up OpenAI Vision

**1. Create a `.env.local` file** in the project root:

```bash
cp .env.local.example .env.local
```

**2. Open `.env.local`** and paste your OpenAI API key:

```env
OPENAI_API_KEY=sk-proj-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

**3. Get an API key** (if you don't have one yet):
- Sign in at [platform.openai.com](https://platform.openai.com)
- Go to **API keys** → **Create new secret key**
- Copy the key (shown only once)
- Make sure your account has credits — each image consumes a few cents via GPT-4o Vision

**4. Restart the dev server** — the app will automatically detect the key and switch to OpenAI Vision:

```bash
# Stop the server (Ctrl+C) and start again
npm run dev
```

> **Note:** The `.env.local` file is gitignored and never committed. Never share your API key.

### Verifying the active provider

The active OCR provider badge is displayed directly in the app's loading overlay when processing screenshots.

---

## How to Use

### Step 1 — Upload screenshots

- Drag and drop screenshots into the upload zone or click to select files
- Supported formats: PNG, JPG, WEBP
- Multiple screenshots can be uploaded at once

### Step 2 — Create an output

- In the screenshot grid, select the screenshots belonging to one Instagram output (e.g. one reel documented with 2–3 screenshots)
- Click **Vytvoriť output**
- Enter the **ambassador name** (required)
- Choose the content type: **Reel / Story / Static Post / Video Post**
- Optionally name the output (e.g. "Lenka Reel 1")
- Toggle between **merged** (single output) or **individual** (one output per screenshot) mode
- The app will run OCR/Vision extraction and automatically fill in the metrics

> If the same field appears on multiple screenshots with different values, a **Conflict** is shown — select the correct value.

### Step 3 — Review and edit metrics

For each output you can manually adjust:
- **Impressions**
- **Accounts Reached**
- **Interactions Total**
- For reels/posts: individual components — Likes, Comments, Saves, Reposts, Shares

Each field displays a **confidence badge** (High / Med / Low). Fields with warnings (e.g. accounts_reached > impressions) are marked as **Needs Review**.

For story outputs, if Reach is not extracted, it is automatically estimated using the formula `Reach = Impressions × 0.82`.

### Step 4 — Set CPI and CPV

Use sliders or text inputs to configure:
- **CPI** (Cost per Interaction) — default: `1.06 €`, range: 0–10 €
- **CPV** (Cost per View/Impression) — default: `0.02 €`, range: 0–1 €

Sliders and text inputs are two-way synchronized.

### Step 5 — Calculate EMV

Click **Vypočítať EMV pre všetky výstupy**.

A dashboard appears with:
- **Total EMV** = EMVIM + EMVIN
- **EMVIM** = Impressions × CPV
- **EMVIN** = Interactions × CPI
- Breakdown per individual output

### Step 6 — Summary table

Click **Tabuľka** in the header to generate a pivot table grouped by ambassador and content type. Individual columns and the full table can be copied to clipboard for pasting into spreadsheets.

### Step 7 — Export

In the app header, click:
- **XLSX** — primary export (recommended, opens in Excel)
- **CSV** — secondary export

Each row = 1 output. Columns include all metrics, CPI, CPV, EMV values, confidence scores, sanity flags, and conflict info.

### Undo

The **Undo** button in the header restores the last deleted output along with its screenshots.

---

## Build & Deployment

### Vercel (recommended)

1. Push the project to GitHub
2. Connect the repository at [vercel.com](https://vercel.com)
3. In the Vercel project settings, add the environment variable:
   ```
   OPENAI_API_KEY = sk-proj-...
   ```
4. Vercel will automatically deploy the app

### Other Node.js server

```bash
npm run build
npm run start
# Server runs at http://localhost:3000
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| Styles | Tailwind CSS v4 |
| State management | Zustand + localStorage |
| OCR Provider A | Tesseract.js (local, EN + SK) |
| OCR Provider B | OpenAI GPT-4o Vision |
| Export | SheetJS (XLSX + CSV) |
| Deployment | Vercel |
