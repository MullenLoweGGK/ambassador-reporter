/**
 * OCR extraction utilities for Instagram insight screenshots.
 * Runs server-side via /api/extract route handler.
 */

import type { Confidence, MetricField, InteractionComponents } from "@/types";

export interface ExtractionResult {
  impressions: MetricField;
  accountsReached: MetricField;
  interactionsTotal: MetricField;
  components: InteractionComponents;
  rawText: string;
}

function makeField(value: number | null, confidence: Confidence): MetricField {
  return { value, confidence, conflict: null };
}

/**
 * Normalize OCR number strings:
 * "10,721" → 10721
 * "10 721" → 10721
 * "3.4" → 3 (for integer fields)
 * "--" → null
 */
export function normalizeNumber(raw: string): number | null {
  if (!raw || raw.trim() === "--" || raw.trim() === "—" || raw.trim() === "") {
    return null;
  }
  const trimmed = raw.trim();

  // Handle K/M/tis suffixes used by Instagram
  // e.g. "1.0K" → 1000, "1.2K" → 1200, "2.5M" → 2500000, "20 tis." → 20000
  const kmMatch = trimmed.match(/^([\d]+(?:[.,]\d+)?)\s*([KkMm]|tis\.?|TIS\.?)$/);
    if (kmMatch) {
    const base = parseFloat(kmMatch[1].replace(",", "."));
    const suffix = kmMatch[2].toLowerCase().replace(".", "");
    const multiplier = suffix === "m" ? 1_000_000 : 1_000; // k, tis → ×1000
    const result = Math.round(base * multiplier);
    return isNaN(result) || result < 0 ? null : result;
  }

  // Remove thousand separators (comma or space between digits)
  const cleaned = trimmed
    .replace(/\s/g, "")
    .replace(/,(?=\d{3}(\D|$))/g, "")
    .replace(/\./g, "");
  const num = parseInt(cleaned, 10);
  if (isNaN(num) || num < 0) return null;
  return num;
}

export function normalizeFloat(raw: string): number | null {
  if (!raw || raw.trim() === "--" || raw.trim() === "") return null;
  const cleaned = raw.trim().replace(",", ".");
  const num = parseFloat(cleaned);
  if (isNaN(num) || num < 0) return null;
  return num;
}

interface LabelPattern {
  labels: RegExp[];
  valuePattern: RegExp;
}

const LABEL_PATTERNS: Record<string, LabelPattern> = {
  impressions: {
    labels: [
      /impress?ions?/i,
      /impres?ie/i,
      /zobrazeni/i,   // catches zobrazenia, zobrazenI (OCR substitution)
      /pozret/i,      // catches Pozretia (SK for Views/Impressions), OCR-robust
    ],
    valuePattern: /[\d\s,]+/,
  },
  views: {
    labels: [
      /views?/i,
      /pozret/i,      // catches Pozretia, Pozretí, Pozret1a, etc.
    ],
    valuePattern: /[\d\s,]+/,
  },
  accounts_reached: {
    labels: [
      /accounts?\s+reached/i,
      /osloven/i,     // catches osloven[éeé] [uú]čty, OCR-robust
      /\breach\b/i,   // SK: "Reach" = "Oslované účty"
    ],
    valuePattern: /[\d\s,]+/,
  },
  likes: {
    labels: [/likes?/i, /p[áa4][čc]\s*sa/i, /sa\s+p[áa4][čc]/i, /lajk/i],
    valuePattern: /[\d\s,]+/,
  },
  comments: {
    labels: [/comments?/i, /koment/i],  // koment catches komentár, komentáre
    valuePattern: /[\d\s,]+/,
  },
  saves: {
    labels: [/saves?/i, /ulo[zž]/i],    // catches uložil, uloženia, ulozi
    valuePattern: /[\d\s,]+/,
  },
  reposts: {
    labels: [/reposts?/i, /zdiel/i, /zdie[lľ]/i],  // catches zdieľania, zdielania
    valuePattern: /[\d\s,]+/,
  },
  shares: {
    labels: [/shares?/i, /sends?/i, /preposlani/i, /poslani/i],
    valuePattern: /[\d\s,]+/,
  },
  story_actions: {
    labels: [
      /akcie\s+uskuto/i,    // shortened, OCR-robust
      /actions?\s+from\s+(this\s+)?story/i,
      /story\s+actions?/i,
    ],
    valuePattern: /[\d\s,]+/,
  },
  interactions: {
    labels: [
      /interactions?/i,
      /nterakc/i,           // catches Interakcie; skips first char (I/l/1 OCR confusion)
    ],
    valuePattern: /[\d\s,]+/,
  },
};

/**
 * Find the first integer number anywhere in a string.
 * Returns null for lines that are percentage values (e.g. "86.8%", "12.9%")
 * because those are breakdowns, not metric counts.
 */
function findNumberInLine(text: string): number | null {
  if (!text) return null;
  // Skip lines that are purely percentage context (e.g. "Feed  86.8%", "12.9%")
  if (/\d+[.,]\d+\s*%/.test(text) || /^\s*\d+\s*%/.test(text)) return null;

  // Strip status-bar time (e.g. "18:32 " at start) so it doesn't pollute results
  const cleaned = text.replace(/^\s*\d{1,2}:\d{2}\s*/, "");

  // Check for K/M/tis-suffixed numbers first (e.g. "1.0K", "2.5M", "20tis")
  // Note: no trailing \b — "tis." ends with "." which is non-word so \b fails there.
  const kmMatch = cleaned.match(/\b([\d]+(?:[.,]\d+)?)\s*(tis\.?|TIS\.?|[KkMm])(?=\s|$|[^a-zA-Z\d])/);
  if (kmMatch) return normalizeNumber(kmMatch[0].trim());

  const match = cleaned.match(/(\d[\d\s,]*\d|\d)/);
  if (!match) return null;
  // Skip if immediately followed by decimal+percent
  const after = cleaned.slice((match.index ?? 0) + match[0].length);
  if (/^[.,]\d+\s*%/.test(after) || /^\s*%/.test(after)) return null;
  return normalizeNumber(match[1]);
}

/**
 * Collect ALL candidate integer numbers visible in the OCR text.
 * Handles K/M-suffixed numbers (e.g. "1.0K" → 1000).
 * Filters out percentage values per individual match (not per line),
 * so a line like "Accounts reached 27,634 (86.8%)" still yields 27634.
 */
function collectAllNumbers(text: string): number[] {
  const nums: number[] = [];
  for (const line of text.split("\n")) {
    // First: capture K/M/tis-suffixed numbers (e.g. "1.0K", "2.5M", "20tis")
    for (const m of line.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(tis\.?|TIS\.?|[KkMm])(?=\s|$|[^a-zA-Z\d])/g)) {
      const val = normalizeNumber(m[0]);
      if (val !== null && val >= 10) nums.push(val);
    }
    // Then: plain integers, skipping anything that's part of a K/M token
    const matches = [...line.matchAll(/(\d[\d\s,]*\d|\d{2,})/g)];
    for (const m of matches) {
      const after = line.slice((m.index ?? 0) + m[0].length);
      if (/^[.,]\d*\s*%/.test(after) || /^\s*%/.test(after)) continue;
      if (/\d+\.\d+/.test(m[0])) continue;
      // Skip if immediately followed by K/M/tis (already counted above)
      if (/^\s*(tis\.?|TIS\.?|[KkMm])(?=\s|$|[^a-zA-Z\d])/.test(after)) continue;
      const n = normalizeNumber(m[1]);
      if (n !== null && n >= 10) nums.push(n);
    }
  }
  return nums;
}

/**
 * Patterns that mark the START of a new metric section.
 * When searching forward for a value after a label, we stop as soon as we
 * encounter one of these — otherwise we risk picking up the VALUE of the
 * NEXT metric (e.g. "Profile activity" number appearing right below
 * "Interactions" and being mistaken for the interactions count).
 */
const METRIC_BOUNDARY_PATTERNS: RegExp[] = [
  /interactions?/i, /nterakc/i,
  /profile\s*activit/i, /profile\s*visit/i,
  /accounts?\s+reached/i, /osloven/i,
  /impress?ions?/i, /pozret/i, /zobrazeni/i,
  /likes?/i, /p[áa4][čc]/i, /lajk/i,
  /saves?/i, /ulo[zž]/i,
  /comments?/i, /koment/i,
  /shares?/i, /sends?/i, /preposlani/i,
  /reposts?/i, /zdiel/i,
  /follows?/i,
  /story\s+actions?/i, /akcie\s+uskuto/i,
  /website\s+clicks?/i,
  /email/i,
  /reach/i,
];

/** Returns true when a line is a standalone metric label (not a number line). */
function isMetricBoundary(line: string): boolean {
  if (!line) return false;
  // Must not be a pure-number line
  if (/^\s*[\d,.\s]+\s*$/.test(line)) return false;
  return METRIC_BOUNDARY_PATTERNS.some((p) => {
    const idx = line.search(p);
    return idx !== -1 && idx <= 20;
  });
}

/**
 * Search ALL occurrences of any label pattern in the text, collecting
 * candidate numbers from:
 *   – same line (after the label)
 *   – up to 4 lines AFTER the label (stops at the next metric boundary)
 *   – up to 2 lines BEFORE the label (handles inverted chart layouts)
 *
 * Returns the highest-confidence, highest-value candidate found.
 */
function extractNumberAfterLabel(
  text: string,
  patterns: RegExp[]
): { value: number | null; confidence: Confidence } {
  const lines = text.split("\n");
  const candidates: { value: number; confidence: Confidence }[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    for (const pattern of patterns) {
      if (!pattern.test(line)) continue;

      // Skip if the label keyword appears deep in the line — it's part of a
      // longer phrase (e.g. "Top sources of views"), not a standalone metric label.
      const matchIdx = line.search(pattern);
      if (matchIdx > 20) continue;

      // Same line — number comes after the label
      const afterLabel = line.replace(pattern, "").trim();
      const sameLineNum = findNumberInLine(afterLabel);
      if (sameLineNum !== null) {
        candidates.push({ value: sameLineNum, confidence: "high" });
      }

      // Lines AFTER the label (up to 4, skip blanks)
      // STOP immediately when we hit another metric section header —
      // that prevents picking up the next metric's value (e.g. "Profile activity").
      let found = false;
      for (let j = 1; j <= 4 && !found; j++) {
        if (i + j >= lines.length) break;
        const nextLine = lines[i + j].trim();
        if (!nextLine) continue;
        // Another metric label signals we've moved past our value — bail out.
        if (isMetricBoundary(nextLine)) break;
        const n = findNumberInLine(nextLine);
        if (n !== null) {
          const conf: Confidence = j <= 1 ? "high" : j === 2 ? "medium" : "low";
          candidates.push({ value: n, confidence: conf });
          found = true;
        }
      }

      // Lines BEFORE the label (handles donut-chart layouts where
      // the large number appears above the "Views" label text)
      for (let j = 1; j <= 2; j++) {
        if (i - j < 0) break;
        const prevLine = lines[i - j].trim();
        const n = findNumberInLine(prevLine);
        if (n !== null) {
          candidates.push({ value: n, confidence: "low" });
        }
      }
    }
  }

  if (candidates.length === 0) return { value: null, confidence: "low" };

  // Prefer high confidence; among equals prefer largest value
  candidates.sort((a, b) => {
    const order: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };
    if (order[b.confidence] !== order[a.confidence])
      return order[b.confidence] - order[a.confidence];
    return b.value - a.value;
  });

  return candidates[0];
}

// Matches a token that is purely a number, a K/M-suffixed number, or a dash marker.
const DASH_MARKER = /^(-{1,2}|—)$/;
const PURE_NUM = /^\d[\d,\s]*$/;
const KM_NUM = /^[\d]+(?:[.,]\d+)?([KkMm]|tis\.?|TIS\.?)$/;

function isIconToken(t: string): boolean {
  return DASH_MARKER.test(t) || PURE_NUM.test(t.replace(/\s+/g, "")) || KM_NUM.test(t);
}

function parseIconToken(t: string): number | null {
  if (DASH_MARKER.test(t)) return null;
  return normalizeNumber(t);
}

/**
 * Detect Instagram's bottom icon row:
 *   ♥ likes | 💬 comments | ➤ shares | ↺ reposts | 🔖 saves
 *
 * Tesseract reads emoji icons as garbage characters (®, @, >, S, BO…),
 * so the OCR output for an icon row often looks like:
 *   "® 1.0K @ 13 > -- S 1 BO 13"
 *
 * We CANNOT require every token to be numeric. Instead we:
 *   – Filter the line to only its numeric/dash tokens (in positional order).
 *   – Accept 4–5 such tokens with ≥ 2 real (non-dash) values.
 *   – Apply a sparsity guard so long unrelated lines don't accidentally match.
 *
 * Case B handles layouts where each value is on its own line.
 */
function detectIconRow(text: string): {
  likes: number | null;
  comments: number | null;
  shares: number | null;
  reposts: number | null;
  saves: number | null;
} | null {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  function buildResult(toks: string[]) {
    return {
      likes: parseIconToken(toks[0]),
      comments: parseIconToken(toks[1]),
      shares: toks[2] !== undefined ? parseIconToken(toks[2]) : null,
      reposts: toks[3] !== undefined ? parseIconToken(toks[3]) : null,
      saves: toks[4] !== undefined ? parseIconToken(toks[4]) : null,
    };
  }

  // ── Case A: single line, possibly mixed with icon garbage ─────────────
  // "® 1.0K @ 13 > -- S 1 BO 13" → numericTokens = ["1.0K","13","--","1","13"]
  for (const line of lines) {
    const allTokens = line.split(/\s+/).filter((t) => t.length > 0);
    const numericTokens = allTokens.filter((t) => isIconToken(t));

    if (numericTokens.length < 4 || numericTokens.length > 6) continue;
    // Sparsity guard: total tokens ≤ 3× numeric tokens + 2
    if (allTokens.length > numericTokens.length * 3 + 2) continue;
    // Require ≥ 2 real (non-dash) values
    if (numericTokens.filter((t) => !DASH_MARKER.test(t)).length < 2) continue;

    return buildResult(numericTokens);
  }

  // ── Case B: consecutive single-value lines ────────────────────────────
  // Allow up to 1 "tis."/"tis" suffix line immediately after a number line
  // (handles Tesseract splitting "1,8 tis." across two lines).
  const TIS_ONLY = /^(tis\.?|TIS\.?)$/;
  for (let i = 0; i < lines.length; i++) {
    const window: string[] = [];
    for (let j = i; j < Math.min(i + 8, lines.length); j++) {
      const tokens = lines[j].split(/\s+/).filter((t) => t.length > 0);
      if (tokens.length !== 1) break;
      const tok = tokens[0];
      if (isIconToken(tok)) {
        window.push(tok);
      } else if (TIS_ONLY.test(tok) && window.length > 0) {
        // Merge "tis." into the previous number token: "1,8" + "tis." → "1,8tis"
        window[window.length - 1] = window[window.length - 1] + "tis";
      } else {
        break;
      }
    }
    if (window.length < 4) continue;
    if (window.filter((t) => !DASH_MARKER.test(t)).length < 2) continue;

    return buildResult(window);
  }

  return null;
}

/**
 * Normalise OCR text before any extraction.
 *
 * Instagram shows abbreviated numbers like "1,8 tis." (= 1 800) or "20 tis." (= 20 000).
 * Tesseract may output these in three layouts:
 *   a) Same token, no space  : "1,8tis."   – KM_NUM already handles this
 *   b) Same line, with space : "1,8 tis."  – join with regex
 *   c) Adjacent lines        : "1,8\ntis." – join cross-line so icon-row detection works
 *
 * After this pass "1,8 tis." / "1,8\ntis." both become "1,8tis" (no trailing dot
 * needed – normalizeNumber matches tis with optional dot).
 */
function preprocessOcrText(text: string): string {
  return text
    // b) same-line space: "1,8 tis." → "1,8tis"
    .replace(/(\d)\s+(tis\.?|TIS\.?)/g, "$1tis")
    // c) cross-line: "1,8\ntis." → "1,8tis\n"  (removes the "tis." line, keeps newline)
    .replace(/(\d)\n[ \t]*(tis\.?|TIS\.?)/g, "$1tis\n");
}

// No output type distinction — extract all visible numbers regardless of content type.
export function extractMetrics(rawOcrText: string): ExtractionResult {
  const ocrText = preprocessOcrText(rawOcrText);
  const impressionsResult = extractNumberAfterLabel(ocrText, LABEL_PATTERNS.impressions.labels);
  const viewsResult = extractNumberAfterLabel(ocrText, LABEL_PATTERNS.views.labels);
  const accountsReachedResult = extractNumberAfterLabel(ocrText, LABEL_PATTERNS.accounts_reached.labels);
  const likesResult = extractNumberAfterLabel(ocrText, LABEL_PATTERNS.likes.labels);
  const commentsResult = extractNumberAfterLabel(ocrText, LABEL_PATTERNS.comments.labels);
  const savesResult = extractNumberAfterLabel(ocrText, LABEL_PATTERNS.saves.labels);
  const repostsResult = extractNumberAfterLabel(ocrText, LABEL_PATTERNS.reposts.labels);
  const sharesResult = extractNumberAfterLabel(ocrText, LABEL_PATTERNS.shares.labels);
  const interactionsResult = extractNumberAfterLabel(ocrText, LABEL_PATTERNS.interactions.labels);
  const storyActionsResult = extractNumberAfterLabel(ocrText, LABEL_PATTERNS.story_actions.labels);

  // Impressions: prefer explicit label → Views fallback → largest-number-on-page fallback
  let impressions: MetricField;
  if (impressionsResult.value !== null) {
    impressions = makeField(impressionsResult.value, impressionsResult.confidence);
  } else if (viewsResult.value !== null) {
    impressions = makeField(viewsResult.value, "medium");
  } else {
    // Last resort: on any Instagram insight screenshot the view/impression count
    // is the dominant number. Use the largest integer found, but:
    //  • ignore status-bar time values (≤ 59 or ≤ 2359 from HH:MM patterns)
    //  • require the number to be ≥ 100 to avoid tiny OCR fragments
    //  • cap at 10 000 000 (sanity upper bound)
    const allNums = collectAllNumbers(ocrText).filter((n) => n >= 100 && n < 10_000_000);
    const largest = allNums.length > 0 ? Math.max(...allNums) : null;
    impressions =
      largest !== null
        ? makeField(largest, "low")
        : makeField(null, "low");
  }

  const accountsReached = makeField(accountsReachedResult.value, accountsReachedResult.confidence);

  const components: InteractionComponents = {
    likes: makeField(likesResult.value, likesResult.confidence),
    comments: makeField(commentsResult.value, commentsResult.confidence),
    saves: makeField(savesResult.value, savesResult.confidence),
    reposts: makeField(repostsResult.value, repostsResult.confidence),
    shares: makeField(sharesResult.value, sharesResult.value !== null ? sharesResult.confidence : "low"),
  };

  // Interactions: label first, then story actions; component sum happens later
  // after icon-row back-fills components so we have the fullest possible picture.
  let interactionsTotal: MetricField;
  if (interactionsResult.value !== null) {
    interactionsTotal = makeField(interactionsResult.value, interactionsResult.confidence);
  } else if (storyActionsResult.value !== null) {
    interactionsTotal = makeField(storyActionsResult.value, storyActionsResult.confidence);
  } else {
    interactionsTotal = makeField(null, "low");
  }

  // ── Icon-row fallback ─────────────────────────────────────────────────────
  // Instagram often shows a bottom bar with emoji icons + numbers underneath.
  // Tesseract cannot read the icons, so label-based extraction misses these.
  // detectIconRow() finds the numeric cluster regardless of icon characters.
  const iconRow = detectIconRow(ocrText);
  if (iconRow) {
    // Back-fill any component that label extraction missed
    if (components.likes.value === null && iconRow.likes !== null)
      components.likes = makeField(iconRow.likes, "medium");
    if (components.comments.value === null && iconRow.comments !== null)
      components.comments = makeField(iconRow.comments, "medium");
    if (components.shares.value === null && iconRow.shares !== null)
      components.shares = makeField(iconRow.shares, "medium");
    if (components.reposts.value === null && iconRow.reposts !== null)
      components.reposts = makeField(iconRow.reposts, "medium");
    if (components.saves.value === null && iconRow.saves !== null)
      components.saves = makeField(iconRow.saves, "medium");
  }

  // ── Component sum ─────────────────────────────────────────────────────────
  // For static / video posts Instagram shows individual icon counts (likes,
  // comments, saves, reposts, shares) instead of a single "Interactions" label.
  // Whenever components are available we prefer their sum as the authoritative
  // interactions total. We override a previously extracted label value when:
  //   • interactionsTotal is null or 0 (nothing useful was found), OR
  //   • icon row was detected AND the label result has only low confidence
  //     (likely a spurious match rather than a real "Interactions" label).
  const compVals = [
    components.likes.value,
    components.comments.value,
    components.saves.value,
    components.reposts.value,
    components.shares.value,
  ];
  const hasAnyComponent = compVals.some((v) => v !== null);
  const shouldUseComponentSum =
    interactionsTotal.value === null ||
    interactionsTotal.value === 0 ||
    (iconRow !== null && interactionsTotal.confidence === "low");

  if (shouldUseComponentSum && hasAnyComponent) {
    const sum = compVals.reduce((acc: number, v) => acc + (v ?? 0), 0);
    if (sum > 0) {
      const allPresent = compVals.every((v) => v !== null);
      interactionsTotal = makeField(sum, allPresent ? "high" : "medium");
    }
  }

  return {
    impressions,
    accountsReached,
    interactionsTotal,
    components,
    rawText: ocrText,
  };
}

/**
 * Merge extractions from multiple screenshots into one output.
 * Rule: prefer non-null, higher confidence. If conflict: mark it.
 */
export function mergeExtractions(
  results: Array<{ extraction: ExtractionResult; screenshotId: string; filename: string }>
): Omit<ExtractionResult, "rawText"> & { rawText: string } {
  if (results.length === 0) {
    return {
      impressions: makeField(null, "low"),
      accountsReached: makeField(null, "low"),
      interactionsTotal: makeField(null, "low"),
      components: {
        likes: makeField(null, "low"),
        comments: makeField(null, "low"),
        saves: makeField(null, "low"),
        reposts: makeField(null, "low"),
        shares: makeField(null, "low"),
      },
      rawText: "",
    };
  }

  function mergeField(
    getter: (e: ExtractionResult) => MetricField
  ): MetricField {
    const candidates = results
      .map((r) => ({
        value: getter(r.extraction).value,
        confidence: getter(r.extraction).confidence,
        screenshotId: r.screenshotId,
        filename: r.filename,
      }))
      .filter((c) => c.value !== null);

    if (candidates.length === 0) return makeField(null, "low");

    // Check for conflicts (non-null values differ)
    const uniqueValues = [...new Set(candidates.map((c) => c.value))];
    if (uniqueValues.length > 1) {
      // Conflict detected
      const bestCandidate = candidates.sort((a, b) => {
        const order: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };
        return order[b.confidence] - order[a.confidence];
      })[0];

      return {
        value: bestCandidate.value,
        confidence: "low",
        conflict: {
          status: "pending",
          candidates,
          resolvedValue: null,
        },
      };
    }

    // All same value: boost confidence if multiple sources agree
    const best = candidates.sort((a, b) => {
      const order: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };
      return order[b.confidence] - order[a.confidence];
    })[0];

    const confidence: Confidence =
      candidates.length > 1 && best.confidence === "medium" ? "high" : best.confidence;

    return makeField(best.value, confidence);
  }

  return {
    impressions: mergeField((e) => e.impressions),
    accountsReached: mergeField((e) => e.accountsReached),
    interactionsTotal: mergeField((e) => e.interactionsTotal),
    components: {
      likes: mergeField((e) => e.components.likes),
      comments: mergeField((e) => e.components.comments),
      saves: mergeField((e) => e.components.saves),
      reposts: mergeField((e) => e.components.reposts),
      shares: mergeField((e) => e.components.shares),
    },
    rawText: results.map((r) => r.extraction.rawText).join("\n\n---\n\n"),
  };
}
