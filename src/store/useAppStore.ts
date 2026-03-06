"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { v4 as uuidv4 } from "uuid";
import type {
  AppState,
  ScreenshotFile,
  Output,
  OutputType,
  MetricField,
  InteractionComponents,
  AppSettings,
} from "@/types";
import { runSanityChecks } from "@/lib/sanityChecks";

const DEFAULT_SETTINGS: AppSettings = {
  cpi: 1.06,
  cpv: 0.02,
};

function makeEmptyField(value: number | null = null): MetricField {
  return { value, confidence: "low", conflict: null };
}

function makeEmptyComponents(): InteractionComponents {
  return {
    likes: makeEmptyField(),
    comments: makeEmptyField(),
    saves: makeEmptyField(),
    reposts: makeEmptyField(),
    shares: makeEmptyField(),
  };
}

function applyAndCheckOutput(output: Output): Output {
  const { flags, needsReview } = runSanityChecks(output);
  return { ...output, sanityFlags: flags, needsReview };
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      screenshots: [],
      outputs: [],
      settings: DEFAULT_SETTINGS,
      lastDeletedOutput: null,
      lastAmbassador: "",

      addScreenshots: (files) => {
        set((state) => ({
          screenshots: [
            ...state.screenshots,
            ...files.filter(
              (f) => !state.screenshots.find((s) => s.id === f.id)
            ),
          ],
        }));
      },

      removeScreenshot: (id) => {
        set((state) => ({
          screenshots: state.screenshots.filter((s) => s.id !== id),
          outputs: state.outputs.map((o) => ({
            ...o,
            screenshotIds: o.screenshotIds.filter((sid) => sid !== id),
          })),
        }));
      },

      createOutput: (screenshotIds, type, name, ambassador, extractedData) => {
        const id = uuidv4();
        const newOutput: Output = {
          id,
          name: name || `Output ${get().outputs.length + 1}`,
          ambassador,
          type,
          screenshotIds,
          impressions: makeEmptyField(),
          accountsReached: makeEmptyField(),
          interactionsTotal: makeEmptyField(),
          components: makeEmptyComponents(),
          needsReview: false,
          sanityFlags: [],
          emvIm: null,
          emvIn: null,
          emv: null,
          createdAt: Date.now(),
          ...extractedData,
        };

        const checked = applyAndCheckOutput(newOutput);

        set((state) => ({
          outputs: [...state.outputs, checked],
          screenshots: state.screenshots.map((s) =>
            screenshotIds.includes(s.id)
              ? { ...s, assignedToOutputId: id }
              : s
          ),
          lastDeletedOutput: null,
        }));
      },

      deleteOutput: (id) => {
        const state = get();
        const output = state.outputs.find((o) => o.id === id);
        if (!output) return;

        const relatedScreenshots = state.screenshots.filter((s) =>
          output.screenshotIds.includes(s.id)
        );

        set((state) => ({
          outputs: state.outputs.filter((o) => o.id !== id),
          screenshots: state.screenshots.map((s) =>
            output.screenshotIds.includes(s.id)
              ? { ...s, assignedToOutputId: null }
              : s
          ),
          lastDeletedOutput: {
            output,
            screenshots: relatedScreenshots,
          },
        }));
      },

      undoLastGrouping: () => {
        const state = get();
        if (!state.lastDeletedOutput) return;

        const { output } = state.lastDeletedOutput;

        set((s) => ({
          outputs: s.outputs.filter((o) => o.id !== output.id),
          screenshots: s.screenshots.map((sc) =>
            output.screenshotIds.includes(sc.id)
              ? { ...sc, assignedToOutputId: null }
              : sc
          ),
          lastDeletedOutput: null,
        }));
      },

      updateMetricField: (outputId, field, value) => {
        set((state) => ({
          outputs: state.outputs.map((o) => {
            if (o.id !== outputId) return o;

            const componentFields = [
              "likes",
              "comments",
              "saves",
              "reposts",
              "shares",
            ];

            let updated: Output;
            if (componentFields.includes(field as string)) {
              updated = {
                ...o,
                components: {
                  ...o.components,
                  [field]: {
                    ...o.components[field as keyof InteractionComponents],
                    value,
                    confidence: "high",
                    conflict: null,
                  },
                },
              };
            } else {
              updated = {
                ...o,
                [field]: {
                  ...(o[field as keyof Output] as MetricField),
                  value,
                  confidence: "high",
                  conflict: null,
                },
              };
            }

            return applyAndCheckOutput(updated);
          }),
        }));
      },

      resolveConflict: (outputId, field, value) => {
        set((state) => ({
          outputs: state.outputs.map((o) => {
            if (o.id !== outputId) return o;

            const componentFields = [
              "likes",
              "comments",
              "saves",
              "reposts",
              "shares",
            ];

            let updated: Output;
            if (componentFields.includes(field)) {
              const existing =
                o.components[field as keyof InteractionComponents];
              updated = {
                ...o,
                components: {
                  ...o.components,
                  [field]: {
                    ...existing,
                    value,
                    confidence: "high",
                    conflict: existing.conflict
                      ? { ...existing.conflict, status: "resolved", resolvedValue: value }
                      : null,
                  },
                },
              };
            } else {
              const existing = o[field as keyof Output] as MetricField;
              updated = {
                ...o,
                [field]: {
                  ...existing,
                  value,
                  confidence: "high",
                  conflict: existing.conflict
                    ? { ...existing.conflict, status: "resolved", resolvedValue: value }
                    : null,
                },
              };
            }

            return applyAndCheckOutput(updated);
          }),
        }));
      },

      setOutputAmbassador: (outputId, ambassador) => {
        set((state) => ({
          outputs: state.outputs.map((o) =>
            o.id === outputId ? { ...o, ambassador } : o
          ),
        }));
      },

      setOutputName: (outputId, name) => {
        set((state) => ({
          outputs: state.outputs.map((o) =>
            o.id === outputId ? { ...o, name } : o
          ),
        }));
      },

      setLastAmbassador: (name) => set({ lastAmbassador: name }),

      setSettings: (newSettings) => {
        set((state) => ({
          settings: { ...state.settings, ...newSettings },
        }));
      },

      computeEmv: () => {
        const { settings } = get();
        set((state) => ({
          outputs: state.outputs.map((o) => {
            const impr = o.impressions.value;
            const inter = o.interactionsTotal.value;

            const emvIm =
              impr !== null ? Math.round(impr * settings.cpv * 100) / 100 : null;
            const emvIn =
              inter !== null ? Math.round(inter * settings.cpi * 100) / 100 : null;
            const emv =
              emvIm !== null && emvIn !== null
                ? Math.round((emvIm + emvIn) * 100) / 100
                : emvIm ?? emvIn;

            return { ...o, emvIm, emvIn, emv };
          }),
        }));
      },
    }),
    {
      name: "emv-calculator-storage",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        // Strip dataUrl before persisting — images can be several MB each
        // and would immediately exceed the ~5 MB localStorage quota.
        screenshots: state.screenshots.map(({ dataUrl: _omit, ...rest }) => rest),
        outputs: state.outputs,
        settings: state.settings,
      }),
    }
  )
);
