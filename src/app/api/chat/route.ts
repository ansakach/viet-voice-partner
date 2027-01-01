import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";

const client = new Anthropic();

export async function POST(request: NextRequest) {
  try {
    const { messages, systemPrompt } = await request.json();

    const response = await client.messages.create({
      model: "claude-haiku-3-5-20241022",
      max_tokens: 300,
      system: systemPrompt,
      messages: messages,
    });

    const textBlock = response.content.find(
      (block: Anthropic.ContentBlock) => block.type === "text"
    );
    const reply = textBlock && "text" in textBlock ? textBlock.text : "";

    return NextResponse.json({ reply });
  } catch (error) {
    console.error("Chat API error:", error);
    return NextResponse.json(
      { error: "Failed to get response" },
      { status: 500 }
    );
  }
}
