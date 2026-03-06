"use client";

/**
 * Client-side Tesseract OCR — runs entirely in the browser via WASM.
 * Language models are downloaded once and cached by the browser.
 * This avoids server-side download hangs and is the intended use case
 * for tesseract.js.
 */

import { createWorker } from "tesseract.js";
import { extractMetrics } from "@/lib/ocr";
import type { OutputType } from "@/types"; // kept for API compat, not used in extraction
import type { ExtractionResult } from "@/lib/ocr";

export interface OcrProgress {
  /** 0–100 */
  pct: number;
  status: string;
}

export interface ClientOcrResult {
  screenshotId: string;
  filename: string;
  extraction: ExtractionResult;
}

/**
 * Run OCR on a list of screenshots entirely in the browser.
 *
 * Progress is split into two phases:
 *   0–20 %  →  Tesseract initialization (WASM + language model download)
 *  20–100 %  →  Per-image OCR recognition
 *
 * The worker is created ONCE and reused for all images, so the
 * initialization cost is paid only once per call.
 *
 * @param screenshots  Array of { id, filename, dataUrl } objects
 * @param outputType   Kept for API compatibility (extraction is now universal)
 * @param onProgress   Called with progress updates (0–100)
 * @param signal       AbortSignal — resolve with partial results if aborted
 */
export async function extractClientSide(
  screenshots: Array<{ id: string; filename: string; dataUrl: string }>,
  outputType: OutputType,
  onProgress?: (p: OcrProgress) => void,
  signal?: AbortSignal
): Promise<ClientOcrResult[]> {
  const results: ClientOcrResult[] = [];
  const n = screenshots.length;

  // Percentage of the bar reserved for worker init (WASM + lang model download).
  // OCR recognition gets the remaining (100 - INIT_SHARE) %.
  const INIT_SHARE = 20;
  const OCR_SHARE = 100 - INIT_SHARE;

  // Mutable reference updated before each worker.recognize() call so the
  // shared logger closure knows which image is currently being processed.
  let currentImg = { filename: "", base: 0, range: 0 };

  onProgress?.({ pct: 0, status: "Inicializujem Tesseract OCR…" });

  // Create worker once — Tesseract fires logger events during init:
  //   "loading tesseract core"     → WASM binary download / compile
  //   "loading language traineddata" → language model download (~10 MB, slow on first run)
  //   "initializing api"           → finalising setup
  //   "recognizing text"           → actual per-image OCR (progress 0→1)
  const worker = await createWorker("eng", 1, {
    // Serve all Tesseract assets from /public instead of jsDelivr CDN.
    // This eliminates CDN-related hangs on first load.
    workerPath: "/tesseract/worker.min.js",
    corePath: "/tesseract",
    langPath: "/tessdata",
    logger: (m: { status: string; progress: number }) => {
      switch (m.status) {
        case "loading tesseract core":
          onProgress?.({
            pct: Math.round(m.progress * 8),
            status: "Načítavam OCR engine (WASM)…",
          });
          break;
        case "loading language traineddata":
          onProgress?.({
            pct: 8 + Math.round(m.progress * 10),
            status: `Sťahujem jazykový model… (${Math.round(m.progress * 100)} %)`,
          });
          break;
        case "initializing api":
          onProgress?.({ pct: INIT_SHARE - 1, status: "Spúšťam Tesseract API…" });
          break;
        case "recognizing text": {
          const pct = INIT_SHARE + Math.round(currentImg.base + m.progress * currentImg.range);
          onProgress?.({
            pct: Math.min(pct, 99),
            status: `Rozpoznávam text v ${currentImg.filename}…`,
          });
          break;
        }
      }
    },
  });

  try {
    for (let i = 0; i < n; i++) {
      if (signal?.aborted) break;

      const sc = screenshots[i];
      // Where this image's recognition progress starts and how wide its slice is
      const base = (i / n) * OCR_SHARE;
      const range = (1 / n) * OCR_SHARE;

      currentImg = { filename: sc.filename, base, range };
      onProgress?.({
        pct: INIT_SHARE + Math.round(base),
        status: `Analyzujem ${sc.filename} (${i + 1} / ${n})…`,
      });

      const { data } = await worker.recognize(sc.dataUrl);
      const extraction = extractMetrics(data.text);
      results.push({ screenshotId: sc.id, filename: sc.filename, extraction });
    }
  } finally {
    await worker.terminate();
  }

  onProgress?.({ pct: 100, status: "Hotovo" });
  return results;
}
