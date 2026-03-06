export type OutputType = "reel" | "story" | "static_post" | "video_post";
export type Confidence = "high" | "medium" | "low";
export type ConflictStatus = "pending" | "resolved";

export interface ScreenshotFile {
  id: string;
  filename: string;
  /** In-memory only — not persisted to localStorage to avoid QuotaExceededError. */
  dataUrl?: string;
  assignedToOutputId: string | null;
  uploadedAt: number;
}

export interface FieldCandidate {
  value: number | null;
  screenshotId: string;
  filename: string;
  confidence: Confidence;
}

export interface ConflictField {
  status: ConflictStatus;
  candidates: FieldCandidate[];
  resolvedValue: number | null;
}

export interface MetricField {
  value: number | null;
  confidence: Confidence;
  conflict: ConflictField | null;
}

export interface InteractionComponents {
  likes: MetricField;
  comments: MetricField;
  saves: MetricField;
  reposts: MetricField;
  shares: MetricField;
}

export type SanityFlag =
  | "accounts_reached_gt_impressions"
  | "interactions_gt_impressions"
  | "components_mismatch"
  | "extreme_impressions"
  | "extreme_accounts_reached"
  | "negative_value";

export interface Output {
  id: string;
  name: string;
  ambassador: string;
  type: OutputType;
  screenshotIds: string[];
  impressions: MetricField;
  accountsReached: MetricField;
  interactionsTotal: MetricField;
  components: InteractionComponents;
  needsReview: boolean;
  sanityFlags: SanityFlag[];
  emvIm: number | null;
  emvIn: number | null;
  emv: number | null;
  createdAt: number;
}

export interface AppSettings {
  cpi: number;
  cpv: number;
}

export interface AppState {
  screenshots: ScreenshotFile[];
  outputs: Output[];
  settings: AppSettings;
  lastDeletedOutput: { output: Output; screenshots: ScreenshotFile[] } | null;
  lastAmbassador: string;
  addScreenshots: (files: ScreenshotFile[]) => void;
  removeScreenshot: (id: string) => void;
  createOutput: (
    screenshotIds: string[],
    type: OutputType,
    name: string,
    ambassador: string,
    extractedData: Partial<Output>
  ) => void;
  deleteOutput: (id: string) => void;
  undoLastGrouping: () => void;
  updateMetricField: (
    outputId: string,
    field: keyof Output | keyof InteractionComponents,
    value: number | null
  ) => void;
  resolveConflict: (
    outputId: string,
    field: string,
    value: number | null
  ) => void;
  setSettings: (settings: Partial<AppSettings>) => void;
  computeEmv: () => void;
  setOutputAmbassador: (outputId: string, ambassador: string) => void;
  setOutputName: (outputId: string, name: string) => void;
  setLastAmbassador: (name: string) => void;
}
