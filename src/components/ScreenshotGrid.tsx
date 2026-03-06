"use client";

import { useState } from "react";
import type { ScreenshotFile, OutputType } from "@/types";
import { useAppStore } from "@/store/useAppStore";

export interface BatchItem {
  screenshotIds: string[];
  type: OutputType;
  name: string;
  ambassador: string;
}

interface Props {
  screenshots: ScreenshotFile[];
  onRemove: (id: string) => void;
  onCreateOutput: (screenshotIds: string[], type: OutputType, name: string, ambassador: string) => void;
  onCreateBatch: (items: BatchItem[]) => void;
}

const OUTPUT_TYPE_LABELS: Record<OutputType, string> = {
  reel: "Reel",
  story: "Story",
  static_post: "Static Post",
  video_post: "Video Post",
};

export function ScreenshotGrid({ screenshots, onRemove, onCreateOutput, onCreateBatch }: Props) {
  const lastAmbassador = useAppStore((s) => s.lastAmbassador);
  const setLastAmbassador = useAppStore((s) => s.setLastAmbassador);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [outputType, setOutputType] = useState<OutputType>("reel");
  const [outputName, setOutputName] = useState("");
  const [ambassador, setAmbassador] = useState("");
  const [ambassadorError, setAmbassadorError] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);

  const unassigned = screenshots.filter((s) => !s.assignedToOutputId);
  const assigned = screenshots.filter((s) => s.assignedToOutputId);

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function closeModal() {
    setShowGroupModal(false);
    setBatchMode(false);
    setOutputName("");
    setAmbassador("");
    setAmbassadorError(false);
    setOutputType("reel");
  }

  function handleConfirm() {
    if (selected.size === 0) return;

    const trimmed = ambassador.trim();
    if (!trimmed) {
      setAmbassadorError(true);
      return;
    }

    // Persist so next modal opens pre-filled
    setLastAmbassador(trimmed);

    if (batchMode) {
      const items: BatchItem[] = Array.from(selected).map((id) => {
        const sc = screenshots.find((s) => s.id === id);
        const name = sc ? sc.filename.replace(/\.[^/.]+$/, "") : id;
        return { screenshotIds: [id], type: outputType, name, ambassador: trimmed };
      });
      onCreateBatch(items);
    } else {
      onCreateOutput(Array.from(selected), outputType, outputName.trim(), trimmed);
    }

    setSelected(new Set());
    closeModal();
  }

  const previewScreenshot = previewId ? screenshots.find((s) => s.id === previewId) : null;

  if (screenshots.length === 0) return null;

  return (
    <div className="space-y-6">
      {unassigned.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-gray-700">
              Nepriradené screenshoty ({unassigned.length})
            </h3>
            {selected.size > 0 && (
              <button
                onClick={() => { setAmbassador(lastAmbassador); setShowGroupModal(true); }}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-700 transition shadow-sm"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Vytvoriť output ({selected.size})
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {unassigned.map((s) => (
              <ScreenshotCard
                key={s.id}
                screenshot={s}
                isSelected={selected.has(s.id)}
                onToggle={toggleSelect}
                onRemove={onRemove}
                onPreview={setPreviewId}
              />
            ))}
          </div>
          {selected.size > 0 && (
            <p className="mt-2 text-xs text-blue-600">
              {selected.size} screenshot{selected.size > 1 ? "y" : ""} vybrané — kliknite „Vytvoriť output"
            </p>
          )}
        </div>
      )}

      {assigned.length > 0 && (
        <div>
          <h3 className="font-semibold text-gray-500 mb-3 text-sm">
            Priradené screenshoty ({assigned.length})
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
            {assigned.map((s) => (
              <ScreenshotCard
                key={s.id}
                screenshot={s}
                isSelected={false}
                onToggle={() => {}}
                onRemove={onRemove}
                onPreview={setPreviewId}
                dimmed
              />
            ))}
          </div>
        </div>
      )}

      {/* Create output modal */}
      {showGroupModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md">
            <h2 className="text-lg font-bold text-gray-800 mb-4">Vytvoriť output</h2>

            <div className="space-y-4">
              {/* Ambassador — required */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Ambasádor <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={ambassador}
                  onChange={(e) => {
                    setAmbassador(e.target.value);
                    if (e.target.value.trim()) setAmbassadorError(false);
                  }}
                  placeholder="napr. Lenka Novák"
                  autoFocus
                  className={`w-full px-3 py-2 text-sm border rounded-xl focus:outline-none focus:ring-2 transition ${
                    ambassadorError
                      ? "border-red-400 focus:ring-red-400 bg-red-50"
                      : "border-gray-300 focus:ring-blue-500"
                  }`}
                />
                {ambassadorError && (
                  <p className="mt-1 text-xs text-red-500">
                    Meno ambasádora je povinné.
                  </p>
                )}
              </div>

              {/* Mode toggle */}
              <div className="flex rounded-xl overflow-hidden border border-gray-200">
                <button
                  onClick={() => setBatchMode(false)}
                  className={`flex-1 py-2.5 text-sm font-medium transition ${
                    !batchMode
                      ? "bg-blue-600 text-white"
                      : "bg-white text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  Jeden spoločný output
                </button>
                <button
                  onClick={() => setBatchMode(true)}
                  className={`flex-1 py-2.5 text-sm font-medium transition ${
                    batchMode
                      ? "bg-blue-600 text-white"
                      : "bg-white text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  Každý zvlášť ({selected.size})
                </button>
              </div>

              {batchMode ? (
                <div className="bg-blue-50 rounded-xl p-3 border border-blue-100">
                  <p className="text-xs text-blue-700 font-medium mb-1">
                    Vytvorí {selected.size} samostatných outputov
                  </p>
                  <p className="text-xs text-blue-600">
                    Každý screenshot dostane vlastný riadok. Názov = meno súboru (bez prípony).
                  </p>
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Názov (voliteľné)
                  </label>
                  <input
                    type="text"
                    value={outputName}
                    onChange={(e) => setOutputName(e.target.value)}
                    placeholder="napr. Lenka Reel 1"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              {/* Output type */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Typ obsahu {batchMode && <span className="text-gray-400">(pre všetky)</span>}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["reel", "story", "static_post", "video_post"] as OutputType[]).map((t) => (
                    <button
                      key={t}
                      onClick={() => setOutputType(t)}
                      className={`px-3 py-2 rounded-xl text-sm font-medium border transition ${
                        outputType === t
                          ? "border-blue-500 bg-blue-50 text-blue-700"
                          : "border-gray-200 text-gray-600 hover:border-gray-300"
                      }`}
                    >
                      {OUTPUT_TYPE_LABELS[t]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Selected list */}
              <div className="bg-gray-50 rounded-xl p-3">
                <p className="text-xs text-gray-500 mb-2">Vybrané ({selected.size}):</p>
                <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                  {Array.from(selected).map((id) => {
                    const s = screenshots.find((sc) => sc.id === id);
                    return s ? (
                      <span
                        key={id}
                        className="text-xs bg-white border rounded-lg px-2 py-1 text-gray-600 truncate max-w-[160px]"
                      >
                        {s.filename}
                      </span>
                    ) : null;
                  })}
                </div>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={closeModal}
                className="flex-1 px-4 py-2.5 text-sm border border-gray-300 rounded-xl text-gray-600 hover:bg-gray-50 transition"
              >
                Zrušiť
              </button>
              <button
                onClick={handleConfirm}
                className="flex-1 px-4 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition shadow-sm"
              >
                {batchMode
                  ? `Vytvoriť ${selected.size} outputov`
                  : "Vytvoriť a extrahovať"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview modal */}
      {previewScreenshot && (
        <div
          className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4"
          onClick={() => setPreviewId(null)}
        >
          <div className="relative max-w-2xl max-h-[90vh]">
            <img
              src={previewScreenshot.dataUrl}
              alt={previewScreenshot.filename}
              className="max-w-full max-h-[85vh] rounded-xl shadow-2xl object-contain"
            />
            <p className="text-white text-center mt-2 text-sm opacity-80">
              {previewScreenshot.filename}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

interface CardProps {
  screenshot: ScreenshotFile;
  isSelected: boolean;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  onPreview: (id: string) => void;
  dimmed?: boolean;
}

function ScreenshotCard({ screenshot, isSelected, onToggle, onRemove, onPreview, dimmed }: CardProps) {
  return (
    <div
      className={`relative group rounded-xl overflow-hidden border-2 transition cursor-pointer ${
        isSelected
          ? "border-blue-500 shadow-md shadow-blue-200"
          : dimmed
          ? "border-gray-200 opacity-50"
          : "border-gray-200 hover:border-gray-300"
      }`}
      onClick={() => onToggle(screenshot.id)}
    >
      <div className="aspect-[9/16] bg-gray-100 flex items-center justify-center">
        {screenshot.dataUrl ? (
          <img src={screenshot.dataUrl} alt={screenshot.filename} className="w-full h-full object-cover" />
        ) : (
          <div className="flex flex-col items-center gap-1 p-2 text-center">
            <svg className="w-8 h-8 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span className="text-[10px] text-gray-400 leading-tight">{screenshot.filename}</span>
          </div>
        )}
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition" />
      <div className="absolute bottom-0 left-0 right-0 p-2 opacity-0 group-hover:opacity-100 transition">
        <p className="text-white text-xs truncate font-medium">{screenshot.filename}</p>
      </div>
      {isSelected && (
        <div className="absolute top-2 right-2 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center shadow">
          <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
          </svg>
        </div>
      )}
      <button
        onClick={(e) => { e.stopPropagation(); if (screenshot.dataUrl) onPreview(screenshot.id); }}
        className={`absolute top-2 left-2 w-7 h-7 bg-black/50 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition hover:bg-black/70 ${!screenshot.dataUrl ? "cursor-not-allowed" : ""}`}
        title={screenshot.dataUrl ? "Zobraziť" : "Obrázok nie je dostupný po obnovení stránky"}
      >
        <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
        </svg>
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); onRemove(screenshot.id); }}
        className="absolute bottom-2 right-2 w-7 h-7 bg-red-500 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition hover:bg-red-600"
        title="Odstrániť"
      >
        <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}
