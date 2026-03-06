import * as XLSX from "xlsx";
import type { Output, AppSettings } from "@/types";

interface ExportRow {
  output_id: string;
  output_name: string;
  output_type: string;
  impressions: number | string;
  accounts_reached: number | string;
  likes: number | string;
  comments: number | string;
  saves: number | string;
  reposts: number | string;
  shares: number | string;
  interactions_total: number | string;
  CPI: number;
  CPV: number;
  EMVIN: number | string;
  EMVIM: number | string;
  EMV: number | string;
  confidence_impressions: string;
  confidence_accounts_reached: string;
  confidence_interactions: string;
  conflicts_present: boolean;
  sanity_flags: string;
  needs_review: boolean;
  screenshot_filenames: string;
}

function buildRows(outputs: Output[], settings: AppSettings): ExportRow[] {
  return outputs.map((o) => ({
    output_id: o.id,
    output_name: o.name,
    output_type: o.type,
    impressions: o.impressions.value ?? "",
    accounts_reached: o.accountsReached.value ?? "",
    likes: o.components.likes.value ?? "",
    comments: o.components.comments.value ?? "",
    saves: o.components.saves.value ?? "",
    reposts: o.components.reposts.value ?? "",
    shares: o.components.shares.value ?? "",
    interactions_total: o.interactionsTotal.value ?? "",
    CPI: settings.cpi,
    CPV: settings.cpv,
    EMVIN: o.emvIn ?? "",
    EMVIM: o.emvIm ?? "",
    EMV: o.emv ?? "",
    confidence_impressions: o.impressions.confidence,
    confidence_accounts_reached: o.accountsReached.confidence,
    confidence_interactions: o.interactionsTotal.confidence,
    conflicts_present:
      !!(
        o.impressions.conflict?.status === "pending" ||
        o.accountsReached.conflict?.status === "pending" ||
        o.interactionsTotal.conflict?.status === "pending" ||
        Object.values(o.components).some((f) => f.conflict?.status === "pending")
      ),
    sanity_flags: o.sanityFlags.join("; "),
    needs_review: o.needsReview,
    screenshot_filenames: "",
  }));
}

export function exportToXLSX(outputs: Output[], settings: AppSettings): void {
  const rows = buildRows(outputs, settings);
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "EMV Report");

  const colWidths = Object.keys(rows[0] || {}).map((key) => ({
    wch: Math.max(key.length, 15),
  }));
  ws["!cols"] = colWidths;

  XLSX.writeFile(wb, "emv-report.xlsx");
}

export function exportToCSV(outputs: Output[], settings: AppSettings): void {
  const rows = buildRows(outputs, settings);
  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(ws);

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "emv-report.csv";
  a.click();
  URL.revokeObjectURL(url);
}
