"use client";

import type { Output, AppSettings } from "@/types";

interface Props {
  outputs: Output[];
  settings: AppSettings;
}

export function EMVDashboard({ outputs, settings }: Props) {
  const computed = outputs.filter((o) => o.emv !== null);
  if (computed.length === 0) return null;

  const totalEMV = computed.reduce((acc, o) => acc + (o.emv ?? 0), 0);
  const totalEMVIm = computed.reduce((acc, o) => acc + (o.emvIm ?? 0), 0);
  const totalEMVIn = computed.reduce((acc, o) => acc + (o.emvIn ?? 0), 0);
  const totalImpressions = computed.reduce(
    (acc, o) => acc + (o.impressions.value ?? 0),
    0
  );
  const totalInteractions = computed.reduce(
    (acc, o) => acc + (o.interactionsTotal.value ?? 0),
    0
  );

  return (
    <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-3xl p-6 shadow-xl text-white">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-bold text-white/90">EMV Súhrn</h2>
          <p className="text-sm text-white/50 mt-0.5">{computed.length} výstup{computed.length > 1 ? "y" : ""}</p>
        </div>
        <div className="flex items-center gap-3 text-sm text-white/60">
          <div className="flex flex-col items-end">
            <span>CPI</span>
            <span className="font-mono font-bold text-white/80">
              {settings.cpi.toFixed(2)} €
            </span>
          </div>
          <div className="w-px h-8 bg-white/20" />
          <div className="flex flex-col items-end">
            <span>CPV</span>
            <span className="font-mono font-bold text-white/80">
              {settings.cpv.toFixed(3)} €
            </span>
          </div>
        </div>
      </div>

      {/* Total EMV hero */}
      <div className="text-center mb-6">
        <p className="text-sm text-white/50 uppercase tracking-widest mb-1">
          Celková Earned Media Value
        </p>
        <p className="text-5xl font-black text-emerald-400">
          {totalEMV.toLocaleString("sk-SK", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}{" "}
          €
        </p>
      </div>

      {/* EMV breakdown */}
      <div className="grid grid-cols-2 gap-3 mb-6">
        <div className="bg-white/10 rounded-2xl p-4">
          <p className="text-xs text-white/50 mb-1">EMV z Impresií</p>
          <p className="text-2xl font-bold text-blue-300">
            {totalEMVIm.toLocaleString("sk-SK", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}{" "}
            €
          </p>
          <p className="text-xs text-white/40 mt-1">
            {totalImpressions.toLocaleString("sk-SK")} imp. × {settings.cpv} €
          </p>
        </div>
        <div className="bg-white/10 rounded-2xl p-4">
          <p className="text-xs text-white/50 mb-1">EMV z Interakcií</p>
          <p className="text-2xl font-bold text-violet-300">
            {totalEMVIn.toLocaleString("sk-SK", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}{" "}
            €
          </p>
          <p className="text-xs text-white/40 mt-1">
            {totalInteractions.toLocaleString("sk-SK")} int. × {settings.cpi} €
          </p>
        </div>
      </div>

      {/* Per output breakdown */}
      <div className="space-y-2">
        <p className="text-xs text-white/40 uppercase tracking-wider mb-2">
          Rozpad po výstupoch
        </p>
        {computed.map((o) => (
          <div
            key={o.id}
            className="flex items-center justify-between bg-white/5 rounded-xl px-4 py-2.5"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-white/80 truncate">{o.name}</p>
              <p className="text-xs text-white/40">{o.type}</p>
            </div>
            <div className="text-right shrink-0 ml-3">
              <p className="text-sm font-bold text-emerald-400">
                {o.emv?.toLocaleString("sk-SK", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}{" "}
                €
              </p>
              <p className="text-xs text-white/40">
                IM {o.emvIm?.toLocaleString("sk-SK", { maximumFractionDigits: 2 })} · IN {o.emvIn?.toLocaleString("sk-SK", { maximumFractionDigits: 2 })}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
