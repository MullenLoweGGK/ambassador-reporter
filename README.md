# Ambassador EMV Calculator

Web aplikácia na výpočet **Earned Media Value (EMV)** z Instagram Insights screenshotov ambasádorských výstupov. Metriky sú automaticky vyčítané z obrázkov pomocou OCR alebo OpenAI Vision a EMV sa vypočíta na základe nastaviteľných hodnôt CPI a CPV.

---

## Obsah

- [Požiadavky](#požiadavky)
- [Inštalácia](#inštalácia)
- [Spustenie aplikácie](#spustenie-aplikácie)
- [Pripojenie LLM (OpenAI Vision)](#pripojenie-llm-openai-vision)
- [Ako používať aplikáciu](#ako-používať-aplikáciu)
- [Build a nasadenie](#build-a-nasadenie)
- [Tech stack](#tech-stack)

---

## Požiadavky

- **Node.js** verzia 18.17 alebo novšia ([stiahnutie](https://nodejs.org))
- **npm** verzia 9 alebo novšia (súčasť Node.js inštalácie)
- Voliteľné: **OpenAI API kľúč** pre výrazne presnejšiu extrakciu metrík

Verziu Node.js overíte príkazom:

```bash
node -v
```

---

## Inštalácia

```bash
# 1. Prejdite do priečinka projektu
cd "ambassador-EMV calculator"

# 2. Nainštalujte závislosti
npm install
```

---

## Spustenie aplikácie

### Vývojový režim (odporúčané pre používanie)

```bash
npm run dev
```

Aplikácia bude dostupná na **[http://localhost:3000](http://localhost:3000)**.

Vývojový server automaticky načíta zmeny bez reštartu.

### Produkčný build

```bash
npm run build
npm run start
```

---

## Pripojenie LLM (OpenAI Vision)

Aplikácia podporuje dva OCR providery. Automaticky prepína na základe prítomnosti API kľúča:

| Provider | Presnosť | Nastavenie |
|---|---|---|
| **Tesseract** (default) | Dobrá pre čisté screenshoty | Žiadne — funguje ihneď |
| **OpenAI GPT-4o Vision** | Výrazne vyššia, odporúčané | Vyžaduje API kľúč |

### Ako nastaviť OpenAI Vision

**1. Vytvorte súbor `.env.local`** v koreňovom priečinku projektu:

```bash
cp .env.local.example .env.local
```

**2. Otvorte `.env.local`** a vložte váš OpenAI API kľúč:

```env
OPENAI_API_KEY=sk-proj-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

**3. Získajte API kľúč** (ak ho ešte nemáte):
- Prihláste sa na [platform.openai.com](https://platform.openai.com)
- Prejdite na **API keys** → **Create new secret key**
- Skopírujte kľúč (zobrazí sa len raz)
- Uistite sa, že váš účet má kredit — každý obrázok spotrebuje niekoľko centov z GPT-4o Vision

**4. Reštartujte dev server** — aplikácia automaticky detekuje kľúč a prepne na OpenAI Vision:

```bash
# Zastavte server (Ctrl+C) a spustite znova
npm run dev
```

> **Poznámka:** Súbor `.env.local` je gitignorovaný a nikdy sa necommituje. Nikdy nezdieľajte váš API kľúč.

### Overenie aktívneho providera

Po nahraní a spracovaní screenshotov konzola servera zobrazí:

```
# S OpenAI kľúčom:
provider: "openai"

# Bez kľúča (Tesseract):
provider: "tesseract"
```

---

## Ako používať aplikáciu

### Krok 1 — Nahratie screenshotov

- Pretiahnite screenshoty do upload zóny alebo kliknite pre výber súborov
- Podporované formáty: PNG, JPG, WEBP
- Môžete nahrať viacero screenshotov naraz

### Krok 2 — Vytvorenie výstupu

- V mriežke screenshotov kliknite na tie, ktoré patria k jednému Instagram výstupu (napr. jeden reel dokumentovaný 2–3 screenshotmi)
- Kliknite **Vytvoriť output**
- Vyberte typ obsahu: **Reel / Story / Static Post / Video Post**
- Voliteľne pomenujte výstup (napr. „Lenka Reel 1")
- Aplikácia spustí OCR/Vision extrakciu a automaticky vyplní metriky

> Ak sú rovnaké polia na viacerých screenshotoch s rôznymi hodnotami, zobrazí sa **Conflict** — vyberte správnu hodnotu.

### Krok 3 — Kontrola a úprava metrík

Pre každý výstup môžete ručne upraviť:
- **Impressions** (zobrazenia)
- **Accounts Reached** (oslovené účty)
- **Interactions Total** (celkové interakcie)
- Pre reel/post aj jednotlivé komponenty: Likes, Comments, Saves, Reposts, Shares

Každé pole zobrazuje **confidence badge** (High / Med / Low). Polia s upozorneniami (napr. accounts_reached > impressions) sú označené ako **Needs Review**.

### Krok 4 — Nastavenie CPI a CPV

Pomocou sliderov alebo textboxov nastavte:
- **CPI** (Cost per Interaction) — predvolená hodnota: `1,06 €`, rozsah: 0–10 €
- **CPV** (Cost per View/Impression) — predvolená hodnota: `0,02 €`, rozsah: 0–1 €

Slider a textbox sú synchronizované obojsmerne.

### Krok 5 — Výpočet EMV

Kliknite **Vypočítať EMV pre všetky výstupy**.

Zobrazí sa dashboard s:
- **Celkové EMV** = EMVIM + EMVIN
- **EMVIM** = Impressions × CPV
- **EMVIN** = Interactions × CPI
- Rozpad po jednotlivých výstupoch

### Krok 6 — Export

V hlavičke aplikácie kliknite:
- **XLSX** — primárny export (odporúčaný, otvárateľný v Exceli)
- **CSV** — sekundárny export

Každý riadok = 1 výstup. Stĺpce zahŕňajú všetky metriky, CPI, CPV, EMV hodnoty, confidence skóre, sanity flags a informáciu o konfliktoch.

### Undo

Tlačidlo **Undo** v hlavičke vráti posledne vymazaný výstup aj s jeho screenshotmi späť medzi nepriradené.

---

## Build a nasadenie

### Vercel (odporúčané)

1. Pushujte projekt na GitHub
2. Prepojte repozitár s [vercel.com](https://vercel.com)
3. V nastaveniach projektu na Vercel pridajte environment variable:
   ```
   OPENAI_API_KEY = sk-proj-...
   ```
4. Vercel automaticky nasadí aplikáciu

### Iný Node.js server

```bash
npm run build
npm run start
# Server beží na http://localhost:3000
```

---

## Tech stack

| Vrstva | Technológia |
|---|---|
| Framework | Next.js 16 (App Router) |
| Jazyk | TypeScript |
| Štýly | Tailwind CSS v4 |
| State management | Zustand + localStorage |
| OCR Provider A | Tesseract.js (lokálny, EN + SK) |
| OCR Provider B | OpenAI GPT-4o Vision |
| Export | SheetJS (XLSX + CSV) |
| Deployment | Vercel |
