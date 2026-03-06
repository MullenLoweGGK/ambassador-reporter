"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useAppStore } from "@/store/useAppStore";
import { UploadZone } from "@/components/UploadZone";
import { ScreenshotGrid } from "@/components/ScreenshotGrid";
import { OutputCard } from "@/components/OutputCard";
import { EMVDashboard } from "@/components/EMVDashboard";
import { SliderWithInput } from "@/components/ui/SliderWithInput";
import { SummaryTable } from "@/components/SummaryTable";
import { exportToXLSX, exportToCSV } from "@/lib/export";
import type { ScreenshotFile, OutputType } from "@/types";
import { mergeExtractions } from "@/lib/ocr";
import type { OcrProgress } from "@/lib/clientOcr";
import type { BatchItem } from "@/components/ScreenshotGrid";

type Provider = "openai" | "tesseract" | null;

export default function HomePage() {
  const {
    screenshots,
    outputs,
    settings,
    lastDeletedOutput,
    addScreenshots,
    removeScreenshot,
    createOutput,
    deleteOutput,
    undoLastGrouping,
    setSettings,
    computeEmv,
  } = useAppStore();

  const [extracting, setExtracting] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<OcrProgress>({ pct: 0, status: "" });
  const [extractError, setExtractError] = useState<string | null>(null);
  const [provider, setProvider] = useState<Provider>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Detect active provider once on mount
  useEffect(() => {
    fetch("/api/provider")
      .then((r) => r.json())
      .then((d) => setProvider(d.provider))
      .catch(() => setProvider("tesseract"));
  }, []);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleCreateOutput = useCallback(
    async (screenshotIds: string[], type: OutputType, name: string, ambassador: string) => {
      setExtracting(true);
      setExtractError(null);
      setOcrProgress({ pct: 0, status: "Pripravujem…" });

      const abort = new AbortController();
      abortRef.current = abort;

      try {
        const selectedScreenshots = screenshots.filter((s) =>
          screenshotIds.includes(s.id)
        );
        const withData = selectedScreenshots.filter((s) => !!s.dataUrl);

        let results: Parameters<typeof mergeExtractions>[0];

        if (provider === "openai") {
          // ── Server-side OpenAI Vision ──────────────────────────
          setOcrProgress({ pct: 10, status: "Posielam obrázky na OpenAI Vision…" });

          const formData = new FormData();
          formData.append("outputType", type);
          for (const sc of withData) {
            const res = await fetch(sc.dataUrl!);
            const blob = await res.blob();
            formData.append("images", new File([blob], sc.filename, { type: blob.type }));
            formData.append(`id_${sc.filename}`, sc.id);
          }

          const response = await fetch("/api/extract", {
            method: "POST",
            body: formData,
            signal: abort.signal,
          });

          if (!response.ok) throw new Error(`OpenAI API error: ${response.statusText}`);
          const data = await response.json();
          setOcrProgress({ pct: 90, status: "Spracovávam výsledky…" });
          results = data.results;
        } else {
          // ── Client-side Tesseract (browser WASM) ───────────────
          const { extractClientSide } = await import("@/lib/clientOcr");
          results = await extractClientSide(
            withData.map((s) => ({
              id: s.id,
              filename: s.filename,
              dataUrl: s.dataUrl!,
            })),
            type,
            (p) => setOcrProgress(p),
            abort.signal
          );
        }

        if (abort.signal.aborted) {
          createOutput(screenshotIds, type, name, ambassador, {});
          return;
        }

        const merged = mergeExtractions(
          results.map((r) => ({
            extraction: r.extraction,
            screenshotId: r.screenshotId,
            filename: r.filename,
          }))
        );

        // Story reach fallback: if Reach is missing but Impressions is known,
        // estimate Reach = Impressions × 0.82 (typical story unique-viewer ratio).
        let accountsReached = merged.accountsReached;
        if (
          type === "story" &&
          accountsReached.value === null &&
          merged.impressions.value !== null
        ) {
          accountsReached = {
            value: Math.round(merged.impressions.value * 0.82),
            confidence: "low",
            conflict: null,
          };
        }

        createOutput(screenshotIds, type, name, ambassador, {
          impressions: merged.impressions,
          accountsReached,
          interactionsTotal: merged.interactionsTotal,
          components: merged.components,
        });
      } catch (err) {
        if ((err as Error).name === "AbortError") {
          createOutput(screenshotIds, type, name, ambassador, {});
          return;
        }
        console.error("Extraction failed:", err);
        setExtractError("Extrakcia zlyhala. Výstup bol vytvorený, hodnoty zadajte manuálne.");
        createOutput(screenshotIds, type, name, ambassador, {});
      } finally {
        setExtracting(false);
        abortRef.current = null;
      }
    },
    [screenshots, createOutput, provider]
  );

  // Process multiple single-screenshot outputs sequentially
  const handleCreateBatch = useCallback(
    async (items: BatchItem[]) => {
      for (const item of items) {
        await handleCreateOutput(item.screenshotIds, item.type, item.name, item.ambassador);
      }
    },
    [handleCreateOutput]
  );

  const hasOutputs = outputs.length > 0;
  const hasComputedEmv = outputs.some((o) => o.emv !== null);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-40 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1F1F1F] overflow-hidden shadow-sm shrink-0">
              <img
                src="/logo.png"
                alt="Logo"
                className="w-full h-full object-contain mix-blend-screen"
              />
            </div>
            <div>
              <h1 className="text-lg font-bold text-gray-800 leading-none">
                Ambassador Reporter
              </h1>
              <div className="flex items-center gap-2 mt-0.5">
                <p className="text-xs text-gray-500">by MullenLowe GGK</p>
                {provider && (
                  <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                    provider === "openai"
                      ? "bg-violet-100 text-violet-700"
                      : "bg-gray-100 text-gray-500"
                  }`}>
                    {provider === "openai" ? "GPT-4o Vision" : "Tesseract OCR"}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {lastDeletedOutput && (
              <button
                onClick={undoLastGrouping}
                className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-300 rounded-xl text-gray-600 hover:bg-gray-50 transition"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                </svg>
                Undo
              </button>
            )}
            {hasOutputs && (
              <button
                onClick={() => setShowSummary((v) => !v)}
                className={`flex items-center gap-1.5 px-3 py-2 text-sm rounded-xl transition font-medium ${
                  showSummary
                    ? "bg-slate-800 text-white"
                    : "border border-gray-300 text-gray-600 hover:bg-gray-50"
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 6h18M3 14h18M3 18h18" />
                </svg>
                Tabuľka
              </button>
            )}
            {hasOutputs && (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => exportToXLSX(outputs, settings)}
                  className="flex items-center gap-1.5 px-3 py-2 text-sm bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition font-medium shadow-sm"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  XLSX
                </button>
                <button
                  onClick={() => exportToCSV(outputs, settings)}
                  className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-300 text-gray-600 rounded-xl hover:bg-gray-50 transition"
                >
                  CSV
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Loading overlay with progress bar + cancel */}
        {extracting && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-8 shadow-2xl flex flex-col items-center gap-5 w-full max-w-sm">
              <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin shrink-0" />
              <div className="w-full text-center">
                <p className="text-gray-800 font-semibold mb-1">
                  {provider === "openai" ? "GPT-4o Vision" : "Tesseract OCR"}
                </p>
                <p className="text-sm text-gray-500 min-h-[20px]">{ocrProgress.status}</p>
              </div>
              {/* Progress bar */}
              <div className="w-full">
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all duration-300"
                    style={{ width: `${ocrProgress.pct}%` }}
                  />
                </div>
                <p className="text-right text-xs text-gray-400 mt-1">{ocrProgress.pct}%</p>
              </div>
              {provider === "tesseract" && ocrProgress.pct < 10 && (
                <p className="text-xs text-gray-400 text-center">
                  Pri prvom spustení sa sťahuje OCR engine (~10 MB). Ďalšie spustenia budú rýchlejšie.
                </p>
              )}
              <button
                onClick={handleCancel}
                className="text-sm text-gray-400 hover:text-red-500 transition"
              >
                Zrušiť a vytvoriť output bez extrakcie
              </button>
            </div>
          </div>
        )}

        {/* Error banner */}
        {extractError && (
          <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between">
            <p className="text-sm text-red-700">{extractError}</p>
            <button
              onClick={() => setExtractError(null)}
              className="text-red-400 hover:text-red-600 ml-3 shrink-0"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}

        {/* Step 1: Upload */}
        <Section step={1} title="Nahrať screenshoty">
          <UploadZone
            onAdd={(files: ScreenshotFile[]) => addScreenshots(files)}
          />
          {screenshots.length > 0 && (
            <div className="mt-4">
              <ScreenshotGrid
                screenshots={screenshots}
                onRemove={removeScreenshot}
                onCreateOutput={handleCreateOutput}
                onCreateBatch={handleCreateBatch}
              />
            </div>
          )}
        </Section>

        {/* Steps 2–3: Outputs */}
        {hasOutputs && (
          <Section
            step={2}
            title="Výstupy a metriky"
            subtitle={`${outputs.length} výstup${outputs.length > 1 ? "y" : ""}`}
          >
            <div className="space-y-4">
              {outputs.map((output) => (
                <OutputCard
                  key={output.id}
                  output={output}
                  onDelete={() => deleteOutput(output.id)}
                />
              ))}
            </div>
          </Section>
        )}

        {/* Step 3: CPI/CPV + Compute */}
        {hasOutputs && (
          <Section step={3} title="Nastavenie CPI/CPV a výpočet">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-5">
                <SliderWithInput
                  label="CPI – Cost per Interaction"
                  value={settings.cpi}
                  min={0}
                  max={10}
                  step={0.01}
                  onChange={(v) => setSettings({ cpi: v })}
                  suffix="€"
                />
                <SliderWithInput
                  label="CPV – Cost per View"
                  value={settings.cpv}
                  min={0}
                  max={1}
                  step={0.001}
                  onChange={(v) => setSettings({ cpv: v })}
                  suffix="€"
                />
                <button
                  onClick={computeEmv}
                  className="w-full py-3 bg-gradient-to-r from-blue-600 to-violet-600 text-white font-bold rounded-xl hover:from-blue-700 hover:to-violet-700 transition shadow-sm text-sm"
                >
                  Vypočítať EMV pre všetky výstupy
                </button>
              </div>

              {hasComputedEmv && (
                <EMVDashboard outputs={outputs} settings={settings} />
              )}
            </div>
          </Section>
        )}

        {/* Step 4: Summary Table */}
        {hasOutputs && showSummary && (
          <Section step={4} title="Sumárna tabuľka kampane">
            <SummaryTable outputs={outputs} settings={settings} />
          </Section>
        )}

        {/* Empty state */}
        {!hasOutputs && screenshots.length === 0 && (
          <div className="text-center py-20 text-gray-400">
            <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-gray-100 flex items-center justify-center">
              <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <p className="font-medium text-gray-500">Nahrajte screenshoty Instagram Insights</p>
            <p className="text-sm mt-1">Metriky budú automaticky extrahované pomocou OCR</p>
          </div>
        )}
      </main>
    </div>
  );
}

function Section({
  step,
  title,
  subtitle,
  children,
}: {
  step: number;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <div className="w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0" style={{ backgroundColor: "#1F1F1F" }}>
          {step}
        </div>
        <div>
          <h2 className="text-base font-bold text-gray-800">{title}</h2>
          {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}
