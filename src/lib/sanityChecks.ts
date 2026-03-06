import type { Output, SanityFlag } from "@/types";

const EXTREME_IMPRESSIONS_THRESHOLD = 10_000_000;
const EXTREME_ACCOUNTS_REACHED_THRESHOLD = 10_000_000;
const INTERACTIONS_GT_IMPRESSIONS_RATIO = 1.1;
const COMPONENTS_MISMATCH_TOLERANCE_RATIO = 0.02;
const COMPONENTS_MISMATCH_TOLERANCE_UNITS = 5;

export function runSanityChecks(output: Output): {
  flags: SanityFlag[];
  needsReview: boolean;
} {
  const flags: SanityFlag[] = [];

  const impressions = output.impressions.value;
  const accountsReached = output.accountsReached.value;
  const interactionsTotal = output.interactionsTotal.value;
  const { likes, comments, saves, reposts, shares } = output.components;

  if (
    impressions !== null &&
    accountsReached !== null &&
    accountsReached > impressions
  ) {
    flags.push("accounts_reached_gt_impressions");
  }

  if (
    impressions !== null &&
    interactionsTotal !== null &&
    impressions > 0 &&
    interactionsTotal > impressions * INTERACTIONS_GT_IMPRESSIONS_RATIO
  ) {
    flags.push("interactions_gt_impressions");
  }

  const componentValues = [likes, comments, saves, reposts, shares].map(
    (f) => f.value
  );
  const allComponentsPresent = componentValues.every((v) => v !== null);

  if (allComponentsPresent && interactionsTotal !== null) {
    const sumComponents = componentValues.reduce(
      (acc, v) => acc + (v as number),
      0
    );
    const diff = Math.abs((interactionsTotal as number) - sumComponents);
    const tolerance = Math.max(
      sumComponents * COMPONENTS_MISMATCH_TOLERANCE_RATIO,
      COMPONENTS_MISMATCH_TOLERANCE_UNITS
    );
    if (diff > tolerance) {
      flags.push("components_mismatch");
    }
  }

  if (impressions !== null && impressions > EXTREME_IMPRESSIONS_THRESHOLD) {
    flags.push("extreme_impressions");
  }

  if (
    accountsReached !== null &&
    accountsReached > EXTREME_ACCOUNTS_REACHED_THRESHOLD
  ) {
    flags.push("extreme_accounts_reached");
  }

  const needsReview = flags.length > 0;
  return { flags, needsReview };
}

export const SANITY_FLAG_LABELS: Record<SanityFlag, string> = {
  accounts_reached_gt_impressions:
    "Oslovené účty sú vyššie ako impresie",
  interactions_gt_impressions:
    "Interakcie výrazne presahujú počet impresií",
  components_mismatch:
    "Súčet komponentov interakcií sa nezhoduje s celkovými interakciami",
  extreme_impressions: "Extrémne vysoký počet impresií (možná chyba OCR)",
  extreme_accounts_reached:
    "Extrémne vysoký počet oslovených účtov (možná chyba OCR)",
  negative_value: "Záporná hodnota nie je povolená",
};
