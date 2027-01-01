import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const { text, voice } = await request.json();

    if (!text) {
      return NextResponse.json({ error: "No text provided" }, { status: 400 });
    }

    const voiceId = voice || "ban-mai";

    // Clean text for TTS: remove emojis, markdown, dashes
    let cleaned = text;
    cleaned = cleaned.replace(
      /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{FE00}-\u{FE0F}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{200D}\u{20E3}]/gu,
      ""
    );
    cleaned = cleaned.replace(/[*_~`#]/g, "");
    cleaned = cleaned.replace(/\s[-\u2013\u2014]\s/g, ", ");
    cleaned = cleaned.replace(/^[-\u2013\u2014]\s/gm, "");
    cleaned = cleaned.replace(/\s{2,}/g, " ").trim();

    if (!cleaned) {
      return NextResponse.json(
        { error: "Empty text after cleaning" },
        { status: 400 }
      );
    }

    const apiKey = process.env.VIENEU_API_KEY;
    if (!apiKey) {
      console.error("VIENEU_API_KEY is not set");
      return NextResponse.json(
        { error: "TTS not configured", detail: "VIENEU_API_KEY missing" },
        { status: 500 }
      );
    }

    const response = await fetch(
      "https://api.vieneu.io/api/v1/audio/speech",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ input: cleaned, voice: voiceId }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      console.error("VieNeu TTS error:", response.status, errText);
      return NextResponse.json(
        { error: "TTS failed", detail: errText },
        { status: response.status }
      );
    }

    const audioBuffer = await response.arrayBuffer();
    return new NextResponse(audioBuffer, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-cache",
      },
    });
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.error("TTS API error:", errMsg);
    return NextResponse.json(
      { error: "TTS error", detail: errMsg },
      { status: 500 }
    );
  }
}
