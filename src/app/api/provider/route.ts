import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    provider: process.env.OPENAI_API_KEY ? "openai" : "tesseract",
  });
}
