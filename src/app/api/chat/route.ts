import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  // Check API key first
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("ANTHROPIC_API_KEY is not set");
    return NextResponse.json(
      { error: "API key not configured", detail: "ANTHROPIC_API_KEY environment variable is missing" },
      { status: 500 }
    );
  }

  try {
    const client = new Anthropic();
    const { messages, systemPrompt } = await request.json();

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: "No messages provided" },
        { status: 400 }
      );
    }

    const response = await client.messages.create({
      model: "claude-3-5-haiku-20241022",
      max_tokens: 300,
      system: systemPrompt || "",
      messages: messages,
    });

    const textBlock = response.content.find(
      (block: { type: string }) => block.type === "text"
    );
    const reply = textBlock && "text" in textBlock ? (textBlock as { type: string; text: string }).text : "";

    return NextResponse.json({ reply });
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.error("Chat API error:", errMsg);
    return NextResponse.json(
      { error: "Failed to get response", detail: errMsg },
      { status: 500 }
    );
  }
}
