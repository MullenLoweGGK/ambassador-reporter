"use client";

import { useState, useCallback } from "react";
import type { Output, AppSettings } from "@/types";

interface Props {
  outputs: Output[];
  settings: AppSettings;
}

type ContentGroup = "post" | "story" | "reel";

function contentGroup(type: Output["type"]): ContentGroup {
  if (type === "story") return "story";
  if (type === "reel") return "reel";
  return "post";
}

// Display: null → "0" (not "—")
function fmt(n: number | null): string {
  if (n === null || n === undefined) return "0";
  return n.toLocaleString("sk-SK");
}

function fmtEur(n: number | null): string {
  if (n === null || n === undefined) return "0,00 €";
  return (
    n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €"
  );
}

// Plain value for clipboard (no locale separators, decimal point for EMV)
function rawNum(n: number | null): string {
  if (n === null || n === undefined) return "0";
  return String(n);
}

function rawEur(n: number | null): string {
  if (n === null || n === undefined) return "0";
  return n.toFixed(2);
}

interface AmbassadorStats {
  posts: { count: number; interactions: number | null; impressions: number | null };
  stories: { count: number; interactions: number | null; impressions: number | null };
  reels: { count: number; interactions: number | null; impressions: number | null };
  reachTotal: number | null;
  earnedMedia: number | null;
}

function buildStats(outputs: Output[]): AmbassadorStats {
  const empty = () => ({
    count: 0,
    interactions: null as number | null,
    impressions: null as number | null,
  });
  const stats: AmbassadorStats = {
    posts: empty(),
    stories: empty(),
    reels: empty(),
    reachTotal: null,
    earnedMedia: null,
  };

  for (const o of outputs) {
    const g = contentGroup(o.type);
    const bucket =
      g === "post" ? stats.posts : g === "story" ? stats.stories : stats.reels;

    bucket.count += 1;
    if (o.interactionsTotal.value !== null)
      bucket.interactions = (bucket.interactions ?? 0) + o.interactionsTotal.value;
    if (o.impressions.value !== null)
      bucket.impressions = (bucket.impressions ?? 0) + o.impressions.value;
    if (o.accountsReached.value !== null)
      stats.reachTotal = (stats.reachTotal ?? 0) + o.accountsReached.value;
    if (o.emv !== null)
      stats.earnedMedia = (stats.earnedMedia ?? 0) + o.emv;
  }

  return stats;
}

interface RowDef {
  label: string;
  isHeader?: boolean;
  display: (s: AmbassadorStats) => string;
  raw: (s: AmbassadorStats) => string;
}

const ROWS: RowDef[] = [
  {
    label: "Počet publikovaných postov",
    display: (s) => fmt(s.posts.count || null),
    raw: (s) => rawNum(s.posts.count || null),
  },
  {
    label: "Počet interakcií postov",
    display: (s) => fmt(s.posts.interactions),
    raw: (s) => rawNum(s.posts.interactions),
  },
  {
    label: "Počet videní postov",
    display: (s) => fmt(s.posts.impressions),
    raw: (s) => rawNum(s.posts.impressions),
  },
  {
    label: "Počet publikovaných stories",
    display: (s) => fmt(s.stories.count || null),
    raw: (s) => rawNum(s.stories.count || null),
  },
  {
    label: "Počet interakcií stories",
    display: (s) => fmt(s.stories.interactions),
    raw: (s) => rawNum(s.stories.interactions),
  },
  {
    label: "Počet videní stories",
    display: (s) => fmt(s.stories.impressions),
    raw: (s) => rawNum(s.stories.impressions),
  },
  {
    label: "Počet publikovaných reels",
    display: (s) => fmt(s.reels.count || null),
    raw: (s) => rawNum(s.reels.count || null),
  },
  {
    label: "Počet videní reels",
    display: (s) => fmt(s.reels.impressions),
    raw: (s) => rawNum(s.reels.impressions),
  },
  {
    label: "Počet interakcií reels",
    display: (s) => fmt(s.reels.interactions),
    raw: (s) => rawNum(s.reels.interactions),
  },
  {
    label: "Reach spolu",
    display: (s) => fmt(s.reachTotal),
    raw: (s) => rawNum(s.reachTotal),
  },
  {
    label: "Earned media",
    isHeader: true,
    display: (s) => fmtEur(s.earnedMedia),
    raw: (s) => rawEur(s.earnedMedia),
  },
];

// ── Copy helpers ──────────────────────────────────────────────────────────────

function columnText(stats: AmbassadorStats): string {
  return ROWS.map((r) => r.raw(stats)).join("\n");
}

function fullTableText(
  perAmbassador: { name: string; stats: AmbassadorStats }[],
  totalStats: AmbassadorStats
): string {
  const header =
    ["Metrika", ...perAmbassador.map((a) => a.name), "Celkom"].join("\t");
  const rows = ROWS.map((r) => {
    const cells = [
      r.label,
      ...perAmbassador.map((a) => r.raw(a.stats)),
      r.raw(totalStats),
    ];
    return cells.join("\t");
  });
  return [header, ...rows].join("\n");
}

// ── CopyButton ────────────────────────────────────────────────────────────────

function CopyButton({
  getText,
  title,
  small,
}: {
  getText: () => string;
  title: string;
  small?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(getText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // fallback for older browsers
      const ta = document.createElement("textarea");
      ta.value = getText();
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }, [getText]);

  return (
    <button
      onClick={handleCopy}
      title={title}
      className={`inline-flex items-center gap-1 rounded-lg transition font-medium ${
        copied
          ? "text-emerald-600 bg-emerald-50 border border-emerald-200"
          : "text-gray-400 hover:text-gray-700 hover:bg-gray-100 border border-transparent"
      } ${small ? "px-1.5 py-1 text-xs" : "px-2.5 py-1.5 text-xs"}`}
    >
      {copied ? (
        <>
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
          </svg>
          {!small && "Skopírované"}
        </>
      ) : (
        <>
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
          {!small && "Kopírovať tabuľku"}
        </>
      )}
    </button>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function SummaryTable({ outputs, settings }: Props) {
  const ambassadors = [
    ...new Set(outputs.map((o) => o.ambassador.trim()).filter(Boolean)),
  ].sort();

  const noAmbassador = outputs.filter((o) => !o.ambassador.trim());

  const perAmbassador = ambassadors.map((amb) => ({
    name: amb,
    stats: buildStats(outputs.filter((o) => o.ambassador.trim() === amb)),
  }));

  if (noAmbassador.length > 0) {
    perAmbassador.push({
      name: "— bez ambasádora —",
      stats: buildStats(noAmbassador),
    });
  }

  const totalStats = buildStats(outputs);
  const emvComputed = outputs.some((o) => o.emv !== null);

  return (
    <div className="w-full overflow-x-auto rounded-2xl border border-gray-200 shadow-sm">
      {!emvComputed && (
        <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-700">
          EMV hodnoty nie sú vypočítané — najprv kliknite „Vypočítať EMV" v kroku 3.
        </div>
      )}

      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="bg-gray-800 text-white">
            <th className="text-left px-4 py-3 font-semibold w-56 border-r border-gray-700">
              Metrika
            </th>
            {perAmbassador.map((a) => (
              <th
                key={a.name}
                className="px-3 py-3 font-semibold text-center min-w-[150px] border-r border-gray-700 last:border-r-0"
              >
                <div className="flex flex-col items-center gap-1.5">
                  <span>{a.name}</span>
                  <CopyButton
                    getText={() => columnText(a.stats)}
                    title={`Kopírovať stĺpec: ${a.name}`}
                    small
                  />
                </div>
              </th>
            ))}
            <th className="px-3 py-3 font-semibold text-center min-w-[120px] bg-gray-700">
              <div className="flex flex-col items-center gap-1.5">
                <span>Celkom</span>
                <CopyButton
                  getText={() => columnText(totalStats)}
                  title="Kopírovať stĺpec: Celkom"
                  small
                />
              </div>
            </th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row, i) => {
            const isEarnedMedia = row.label === "Earned media";
            const isSectionStart =
              row.label.startsWith("Počet publikovaných stories") ||
              row.label.startsWith("Počet publikovaných reels") ||
              row.label === "Reach spolu";

            return (
              <tr
                key={i}
                className={[
                  isEarnedMedia
                    ? "bg-gray-800 text-white font-bold"
                    : i % 2 === 0
                    ? "bg-white"
                    : "bg-gray-50",
                  isSectionStart && !isEarnedMedia ? "border-t-2 border-gray-200" : "",
                ].join(" ")}
              >
                <td
                  className={`px-4 py-2.5 border-r ${
                    isEarnedMedia ? "border-gray-700 font-bold" : "border-gray-100 text-gray-700"
                  } ${row.isHeader ? "font-semibold" : ""}`}
                >
                  {row.label}
                </td>
                {perAmbassador.map((a) => (
                  <td
                    key={a.name}
                    className={`px-4 py-2.5 text-center tabular-nums border-r ${
                      isEarnedMedia
                        ? "border-gray-700 text-emerald-300"
                        : "border-gray-100 text-gray-800"
                    } last:border-r-0`}
                  >
                    {row.display(a.stats)}
                  </td>
                ))}
                <td
                  className={`px-4 py-2.5 text-center tabular-nums font-semibold ${
                    isEarnedMedia ? "bg-gray-700 text-emerald-300" : "bg-gray-50 text-gray-800"
                  }`}
                >
                  {row.display(totalStats)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {ambassadors.length === 0 && (
        <div className="px-5 py-4 text-center text-sm text-gray-400 border-t border-gray-100">
          Vyplňte pole „Ambasádor" v jednotlivých outputoch pre zobrazenie stĺpcov per ambasádor.
        </div>
      )}

      <div className="px-4 py-2.5 border-t border-gray-100 flex items-center justify-between">
        <div className="flex items-center gap-3 text-xs text-gray-400">
          <span>CPI {settings.cpi.toFixed(2)} €</span>
          <span>·</span>
          <span>CPV {settings.cpv.toFixed(3)} €</span>
          <span>·</span>
          <span>{outputs.length} výstupov</span>
        </div>
        <CopyButton
          getText={() => fullTableText(perAmbassador, totalStats)}
          title="Kopírovať celú tabuľku (tab-separated, vhodné pre Excel)"
        />
      </div>
    </div>
  );
}
