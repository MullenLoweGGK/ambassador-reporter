import type { Confidence } from "@/types";

interface Props {
  confidence: Confidence;
}

const styles: Record<Confidence, string> = {
  high: "bg-emerald-100 text-emerald-700 border border-emerald-200",
  medium: "bg-amber-100 text-amber-700 border border-amber-200",
  low: "bg-red-100 text-red-700 border border-red-200",
};

const labels: Record<Confidence, string> = {
  high: "High",
  medium: "Med",
  low: "Low",
};

export function ConfidenceBadge({ confidence }: Props) {
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${styles[confidence]}`}
    >
      {labels[confidence]}
    </span>
  );
}
