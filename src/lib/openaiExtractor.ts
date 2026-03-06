/**
 * Provider B: OpenAI Vision extraction.
 * Used when OPENAI_API_KEY is set in the environment.
 *
 * Sends each screenshot to GPT-4o with a structured JSON prompt
 * that maps to the same ExtractionResult shape used by the Tesseract provider.
 */

import OpenAI from "openai";
import type { OutputType } from "@/types";
import type { ExtractionResult } from "./ocr";
import type { Confidence, MetricField, InteractionComponents } from "@/types";

const SYSTEM_PROMPT = `You are an expert at reading Instagram Insights screenshots.
Your task is to extract numeric metrics from the screenshot and return them as strict JSON.
The screenshot may be in English or Slovak (Instagram UI language).

Label mappings:
- "Impressions" / "Impresie" / "Zobrazenia" / "Pozretia" / "Views" → impressions
- "Accounts reached" / "Oslovené účty" → accounts_reached
- "Likes" / "Páči sa" → likes
- "Comments" / "Komentáre" → comments
- "Saves" / "Uloženia" → saves
- "Reposts" / "Zdieľania" → reposts
- "Shares" / "Sends" / "Preposlania" → shares
- "Interactions" / "Interakcie" → interactions_total
- "Akcie uskutočnené z tohto príbehu" / "Actions from this story" → story_actions_total

Rules:
- Return only integer values for all count metrics (no decimals).
- If a value shows "--" or is missing, return null for that field.
- Normalize "10,721" or "10 721" to 10721.
- For stories: use story_actions_total as interactions_total.
- Confidence: "high" if the label is clearly visible, "medium" if inferred, "low" if unclear.

Return ONLY this JSON structure, no explanation:
{
  "impressions": { "value": <number|null>, "confidence": "high"|"medium"|"low" },
  "accounts_reached": { "value": <number|null>, "confidence": "high"|"medium"|"low" },
  "interactions_total": { "value": <number|null>, "confidence": "high"|"medium"|"low" },
  "likes": { "value": <number|null>, "confidence": "high"|"medium"|"low" },
  "comments": { "value": <number|null>, "confidence": "high"|"medium"|"low" },
  "saves": { "value": <number|null>, "confidence": "high"|"medium"|"low" },
  "reposts": { "value": <number|null>, "confidence": "high"|"medium"|"low" },
  "shares": { "value": <number|null>, "confidence": "high"|"medium"|"low" }
}`;

interface OpenAIFieldResult {
  value: number | null;
  confidence: Confidence;
}

interface OpenAIExtractionJSON {
  impressions: OpenAIFieldResult;
  accounts_reached: OpenAIFieldResult;
  interactions_total: OpenAIFieldResult;
  likes: OpenAIFieldResult;
  comments: OpenAIFieldResult;
  saves: OpenAIFieldResult;
  reposts: OpenAIFieldResult;
  shares: OpenAIFieldResult;
}

function toMetricField(raw: OpenAIFieldResult | undefined): MetricField {
  return {
    value: raw?.value ?? null,
    confidence: raw?.confidence ?? "low",
    conflict: null,
  };
}

export async function extractWithOpenAI(
  imageBase64: string,
  mimeType: string,
  outputType: OutputType
): Promise<ExtractionResult> {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const userMessage =
    outputType === "story"
      ? "This is an Instagram Story insights screenshot. Extract all visible metrics."
      : "This is an Instagram Reel/Post insights screenshot. Extract all visible metrics.";

  const response = await client.chat.completions.create({
    model: "gpt-4o",
    max_tokens: 512,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: [
          {
            type: "image_url",
            image_url: {
              url: `data:${mimeType};base64,${imageBase64}`,
              detail: "high",
            },
          },
          { type: "text", text: userMessage },
        ],
      },
    ],
  });

  const text = response.choices[0]?.message?.content ?? "";

  let parsed: OpenAIExtractionJSON;
  try {
    // Strip markdown code fences if present
    const jsonText = text.replace(/```json\n?|\n?```/g, "").trim();
    parsed = JSON.parse(jsonText);
  } catch {
    // Fallback: return all nulls if parsing fails
    console.error("OpenAI returned unparseable JSON:", text);
    parsed = {
      impressions: { value: null, confidence: "low" },
      accounts_reached: { value: null, confidence: "low" },
      interactions_total: { value: null, confidence: "low" },
      likes: { value: null, confidence: "low" },
      comments: { value: null, confidence: "low" },
      saves: { value: null, confidence: "low" },
      reposts: { value: null, confidence: "low" },
      shares: { value: null, confidence: "low" },
    };
  }

  // Ensure integers
  function ensureInt(field: OpenAIFieldResult): OpenAIFieldResult {
    if (field.value !== null && !Number.isInteger(field.value)) {
      return { value: Math.round(field.value), confidence: field.confidence };
    }
    return field;
  }

  const components: InteractionComponents = {
    likes: toMetricField(ensureInt(parsed.likes)),
    comments: toMetricField(ensureInt(parsed.comments)),
    saves: toMetricField(ensureInt(parsed.saves)),
    reposts: toMetricField(ensureInt(parsed.reposts)),
    shares: toMetricField(ensureInt(parsed.shares)),
  };

  return {
    impressions: toMetricField(ensureInt(parsed.impressions)),
    accountsReached: toMetricField(ensureInt(parsed.accounts_reached)),
    interactionsTotal: toMetricField(ensureInt(parsed.interactions_total)),
    components,
    rawText: text,
  };
}
