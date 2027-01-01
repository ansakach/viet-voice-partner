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

    // Retry with backoff for rate limiting (429)
    let response: Response | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) {
        await new Promise((r) => setTimeout(r, 3000 * attempt));
      }
      response = await fetch(
        "https://api.vieneu.io/api/v1/free/audio/speech",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input: cleaned, voice: voiceId }),
        }
      );
      if (response.status !== 429) break;
      console.warn(`VieNeu TTS rate limited, retry ${attempt + 1}/3`);
    }

    if (!response || !response.ok) {
      const errText = response ? await response.text() : "No response";
      const status = response?.status || 500;
      console.error("VieNeu TTS error:", status, errText);
      return NextResponse.json(
        { error: "TTS failed", detail: errText },
        { status }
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
