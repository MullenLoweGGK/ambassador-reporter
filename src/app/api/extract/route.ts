/**
 * Server-side extraction — used ONLY when OPENAI_API_KEY is set.
 * Without the key, extraction runs client-side via Tesseract WASM.
 */

import { NextRequest, NextResponse } from "next/server";
import { extractWithOpenAI } from "@/lib/openaiExtractor";
import type { OutputType } from "@/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      { error: "No OPENAI_API_KEY set. Use client-side OCR instead." },
      { status: 400 }
    );
  }

  try {
    const formData = await req.formData();
    const images = formData.getAll("images") as File[];
    const outputType = (formData.get("outputType") as OutputType) ?? "reel";

    if (!images || images.length === 0) {
      return NextResponse.json(
        { error: "No images provided" },
        { status: 400 }
      );
    }

    const results = [];

    for (const image of images) {
      const screenshotId =
        (formData.get(`id_${image.name}`) as string) || image.name;
      const arrayBuffer = await image.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const base64 = buffer.toString("base64");
      const mimeType = image.type || "image/jpeg";

      const extraction = await extractWithOpenAI(base64, mimeType, outputType);
      results.push({
        screenshotId,
        filename: image.name,
        extraction,
        provider: "openai",
      });
    }

    return NextResponse.json({ results, provider: "openai" });
  } catch (error) {
    console.error("Extract error:", error);
    return NextResponse.json(
      { error: "Extraction failed", detail: String(error) },
      { status: 500 }
    );
  }
}
