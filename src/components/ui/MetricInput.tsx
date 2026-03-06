"use client";

import { useState, useEffect } from "react";
import type { MetricField } from "@/types";
import { ConfidenceBadge } from "./ConfidenceBadge";
import { ConflictSelector } from "./ConflictSelector";

interface Props {
  label: string;
  field: MetricField;
  fieldKey: string;
  outputId: string;
  onUpdate: (value: number | null) => void;
  onResolveConflict: (value: number | null) => void;
  isFloat?: boolean;
}

export function MetricInput({
  label,
  field,
  fieldKey,
  outputId,
  onUpdate,
  onResolveConflict,
  isFloat = false,
}: Props) {
  const [inputVal, setInputVal] = useState(
    field.value !== null ? String(field.value) : ""
  );
  const [error, setError] = useState<string | null>(null);
  const [showConflict, setShowConflict] = useState(false);

  useEffect(() => {
    setInputVal(field.value !== null ? String(field.value) : "");
  }, [field.value]);

  const hasConflict = field.conflict?.status === "pending";

  function validate(val: string): number | null | "error" {
    if (val === "" || val === null) return null;
    const num = isFloat ? parseFloat(val.replace(",", ".")) : parseInt(val, 10);
    if (isNaN(num)) return "error";
    if (num < 0) return "error";
    if (!isFloat && !Number.isInteger(num)) return "error";
    return num;
  }

  function handleBlur() {
    const result = validate(inputVal);
    if (result === "error") {
      setError(
        isFloat
          ? "Zadajte číslo >= 0"
          : "Zadajte celé číslo >= 0"
      );
      return;
    }
    setError(null);
    onUpdate(result);
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setInputVal(e.target.value);
    setError(null);
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <label className="text-sm font-medium text-gray-700 min-w-[120px]">
          {label}
        </label>
        <ConfidenceBadge confidence={field.confidence} />
        {hasConflict && (
          <button
            onClick={() => setShowConflict(true)}
            className="text-xs text-orange-600 font-medium border border-orange-300 rounded px-2 py-0.5 hover:bg-orange-50"
          >
            Conflict
          </button>
        )}
      </div>
      <input
        type="text"
        value={inputVal}
        onChange={handleChange}
        onBlur={handleBlur}
        placeholder="—"
        className={`w-full px-3 py-2 text-sm border rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition ${
          error
            ? "border-red-400 focus:ring-red-400"
            : hasConflict
            ? "border-orange-400"
            : "border-gray-300"
        }`}
      />
      {error && <p className="text-xs text-red-500">{error}</p>}
      {showConflict && field.conflict && (
        <ConflictSelector
          conflict={field.conflict}
          fieldLabel={label}
          onResolve={(val) => {
            onResolveConflict(val);
            setShowConflict(false);
          }}
          onCancel={() => setShowConflict(false)}
        />
      )}
    </div>
  );
}
