"use client";

import { useState, useEffect } from "react";
import type { Output, OutputType } from "@/types";
import { MetricInput } from "./ui/MetricInput";
import { SANITY_FLAG_LABELS } from "@/lib/sanityChecks";
import { useAppStore } from "@/store/useAppStore";

const OUTPUT_TYPE_LABELS: Record<OutputType, string> = {
  reel: "Reel",
  story: "Story",
  static_post: "Static Post",
  video_post: "Video Post",
};

const TYPE_COLORS: Record<OutputType, string> = {
  reel: "bg-purple-100 text-purple-700",
  story: "bg-pink-100 text-pink-700",
  static_post: "bg-blue-100 text-blue-700",
  video_post: "bg-orange-100 text-orange-700",
};

interface Props {
  output: Output;
  onDelete: () => void;
}

export function OutputCard({ output, onDelete }: Props) {
  const [expanded, setExpanded] = useState(true);
  const [ambassadorDraft, setAmbassadorDraft] = useState(output.ambassador);
  const [nameDraft, setNameDraft] = useState(output.name);
  const updateMetricField = useAppStore((s) => s.updateMetricField);
  const resolveConflict = useAppStore((s) => s.resolveConflict);
  const setOutputAmbassador = useAppStore((s) => s.setOutputAmbassador);
  const setOutputName = useAppStore((s) => s.setOutputName);

  useEffect(() => { setAmbassadorDraft(output.ambassador); }, [output.ambassador]);
  useEffect(() => { setNameDraft(output.name); }, [output.name]);

  const showComponents =
    output.type === "reel" ||
    output.type === "static_post" ||
    output.type === "video_post";

  // Auto-compute Interactions Total from components whenever components change.
  // Only applies to post types that expose the component icon row.
  const { likes, comments, saves, reposts, shares } = output.components;
  useEffect(() => {
    if (!showComponents) return;
    const vals = [likes.value, comments.value, saves.value, reposts.value, shares.value];
    if (!vals.some((v) => v !== null)) return;
    const sum = vals.reduce((acc: number, v) => acc + (v ?? 0), 0);
    if (sum !== output.interactionsTotal.value) {
      updateMetricField(output.id, "interactionsTotal", sum);
    }
  }, [
    likes.value, comments.value, saves.value, reposts.value, shares.value,
    showComponents, output.id, output.interactionsTotal.value, updateMetricField,
  ]);

  const hasUnresolvedConflicts = [
    output.impressions,
    output.accountsReached,
    output.interactionsTotal,
    ...Object.values(output.components),
  ].some((f) => f.conflict?.status === "pending");

  return (
    <div
      className={`rounded-2xl border shadow-sm bg-white transition ${
        output.needsReview
          ? "border-orange-300"
          : hasUnresolvedConflicts
          ? "border-orange-300"
          : "border-gray-200"
      }`}
    >
      {/* Header */}
      <div
        className="flex items-center gap-3 px-5 py-4 cursor-pointer select-none"
        onClick={() => setExpanded((v) => !v)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Inline-editable name */}
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => setOutputName(output.id, nameDraft)}
              onClick={(e) => e.stopPropagation()}
              className="font-bold text-gray-800 bg-transparent border-b border-transparent hover:border-gray-300 focus:border-blue-400 focus:outline-none min-w-[80px] max-w-[220px] truncate"
            />
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded-full ${TYPE_COLORS[output.type]}`}
            >
              {OUTPUT_TYPE_LABELS[output.type]}
            </span>
            {output.needsReview && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 border border-orange-200">
                Needs Review
              </span>
            )}
            {hasUnresolvedConflicts && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-700 border border-yellow-200">
                Konflikt
              </span>
            )}
          </div>
          {output.emv !== null && (
            <div className="mt-1 flex items-center gap-3 text-sm">
              <span className="font-bold text-emerald-600">
                EMV {output.emv?.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
              </span>
              <span className="text-gray-400 text-xs">
                IM {output.emvIm?.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                {" · "}
                IN {output.emvIn?.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
              </span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition"
            title="Zmazať output"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
          <svg
            className={`w-5 h-5 text-gray-400 transition-transform ${expanded ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>

      {/* Sanity flags */}
      {expanded && output.needsReview && output.sanityFlags.length > 0 && (
        <div className="mx-5 mb-4 p-3 bg-orange-50 border border-orange-200 rounded-xl">
          <p className="text-xs font-semibold text-orange-700 mb-1">Upozornenia:</p>
          <ul className="space-y-1">
            {output.sanityFlags.map((flag) => (
              <li key={flag} className="text-xs text-orange-600 flex items-start gap-1.5">
                <span className="mt-0.5 shrink-0">⚠</span>
                <span>{SANITY_FLAG_LABELS[flag]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Body */}
      {expanded && (
        <div className="px-5 pb-5 space-y-4">
          {/* Ambassador field */}
          <div className="flex items-center gap-3 py-2 border-b border-gray-100">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider w-24 shrink-0">
              Ambasádor
            </label>
            <input
              value={ambassadorDraft}
              onChange={(e) => setAmbassadorDraft(e.target.value)}
              onBlur={() => setOutputAmbassador(output.id, ambassadorDraft)}
              placeholder="napr. Lenka Králová"
              className="flex-1 text-sm text-gray-700 bg-transparent border-b border-transparent hover:border-gray-300 focus:border-blue-400 focus:outline-none placeholder:text-gray-300"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricInput
              label="Impressions"
              field={output.impressions}
              fieldKey="impressions"
              outputId={output.id}
              onUpdate={(v) => updateMetricField(output.id, "impressions", v)}
              onResolveConflict={(v) => resolveConflict(output.id, "impressions", v)}
            />
            <MetricInput
              label="Accounts Reached"
              field={output.accountsReached}
              fieldKey="accountsReached"
              outputId={output.id}
              onUpdate={(v) => updateMetricField(output.id, "accountsReached", v)}
              onResolveConflict={(v) => resolveConflict(output.id, "accountsReached", v)}
            />
            <MetricInput
              label="Interactions Total"
              field={output.interactionsTotal}
              fieldKey="interactionsTotal"
              outputId={output.id}
              onUpdate={(v) => updateMetricField(output.id, "interactionsTotal", v)}
              onResolveConflict={(v) => resolveConflict(output.id, "interactionsTotal", v)}
            />
          </div>

          {showComponents && (
            <>
              <div className="border-t pt-4">
                <p className="text-xs font-semibold text-gray-500 mb-3 uppercase tracking-wider">
                  Komponenty interakcií
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {(["likes", "comments", "saves", "reposts", "shares"] as const).map(
                    (comp) => (
                      <MetricInput
                        key={comp}
                        label={
                          comp === "likes"
                            ? "Likes"
                            : comp === "comments"
                            ? "Comments"
                            : comp === "saves"
                            ? "Saves"
                            : comp === "reposts"
                            ? "Reposts"
                            : "Shares"
                        }
                        field={output.components[comp]}
                        fieldKey={comp}
                        outputId={output.id}
                        onUpdate={(v) => updateMetricField(output.id, comp, v)}
                        onResolveConflict={(v) =>
                          resolveConflict(output.id, comp, v)
                        }
                      />
                    )
                  )}
                </div>
              </div>
            </>
          )}

          {output.emv !== null && (
            <div className="border-t pt-4">
              <EMVBreakdown output={output} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function EMVBreakdown({ output }: { output: Output }) {
  return (
    <div className="grid grid-cols-3 gap-3">
      <div className="bg-emerald-50 rounded-xl p-3 text-center border border-emerald-100">
        <p className="text-xs text-emerald-600 font-medium mb-1">EMV</p>
        <p className="text-lg font-bold text-emerald-700">
          {output.emv?.toLocaleString("sk-SK", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}{" "}
          €
        </p>
      </div>
      <div className="bg-blue-50 rounded-xl p-3 text-center border border-blue-100">
        <p className="text-xs text-blue-600 font-medium mb-1">EMV Impressions</p>
        <p className="text-base font-bold text-blue-700">
          {output.emvIm?.toLocaleString("sk-SK", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}{" "}
          €
        </p>
      </div>
      <div className="bg-violet-50 rounded-xl p-3 text-center border border-violet-100">
        <p className="text-xs text-violet-600 font-medium mb-1">EMV Interactions</p>
        <p className="text-base font-bold text-violet-700">
          {output.emvIn?.toLocaleString("sk-SK", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}{" "}
          €
        </p>
      </div>
    </div>
  );
}
