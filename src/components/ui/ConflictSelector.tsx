"use client";

import { useState } from "react";
import type { ConflictField } from "@/types";
import { ConfidenceBadge } from "./ConfidenceBadge";

interface Props {
  conflict: ConflictField;
  fieldLabel: string;
  onResolve: (value: number | null) => void;
  onCancel: () => void;
}

export function ConflictSelector({ conflict, fieldLabel, onResolve, onCancel }: Props) {
  const [manualVal, setManualVal] = useState("");
  const [useManual, setUseManual] = useState(false);

  return (
    <div className="mt-2 p-4 bg-orange-50 border border-orange-200 rounded-xl shadow-sm">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-orange-600 font-semibold text-sm">
          Konflikt hodnôt – {fieldLabel}
        </span>
      </div>
      <p className="text-xs text-gray-600 mb-3">
        Rôzne screenshoty obsahujú rôzne hodnoty. Vyberte správnu alebo zadajte vlastnú.
      </p>
      <div className="flex flex-col gap-2 mb-3">
        {conflict.candidates.map((c, i) => (
          <button
            key={i}
            onClick={() => {
              setUseManual(false);
              onResolve(c.value);
            }}
            className="flex items-center gap-3 px-3 py-2 bg-white border border-gray-200 rounded-lg hover:border-blue-400 hover:bg-blue-50 text-sm text-left transition"
          >
            <span className="font-mono font-bold text-gray-800 min-w-[60px]">
              {c.value?.toLocaleString("sk-SK") ?? "—"}
            </span>
            <span className="text-gray-500 flex-1 truncate">{c.filename}</span>
            <ConfidenceBadge confidence={c.confidence} />
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 mb-2">
        <input
          type="checkbox"
          id="manual-override"
          checked={useManual}
          onChange={(e) => setUseManual(e.target.checked)}
          className="rounded"
        />
        <label htmlFor="manual-override" className="text-xs text-gray-600">
          Zadať vlastnú hodnotu
        </label>
      </div>
      {useManual && (
        <div className="flex gap-2">
          <input
            type="text"
            value={manualVal}
            onChange={(e) => setManualVal(e.target.value)}
            placeholder="Zadajte hodnotu"
            className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={() => {
              const val = parseInt(manualVal, 10);
              if (!isNaN(val) && val >= 0) {
                onResolve(val);
              }
            }}
            className="px-3 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700"
          >
            Potvrdiť
          </button>
        </div>
      )}
      <button
        onClick={onCancel}
        className="mt-2 text-xs text-gray-500 hover:text-gray-700"
      >
        Zrušiť
      </button>
    </div>
  );
}
