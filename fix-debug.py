#!/usr/bin/env python3
"""Add error debugging to chat route and handle profiles gracefully."""
import os

# Fix 1: Better error messages in chat API route
route_path = "src/app/api/chat/route.ts"
route_content = '''import Anthropic from "@anthropic-ai/sdk";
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
'''

os.makedirs(os.path.dirname(route_path), exist_ok=True)
with open(route_path, "w") as f:
    f.write(route_content)
print(f"Updated {route_path}")

# Fix 2: Make chat page handle profiles error gracefully
chat_page_path = "src/app/chat/page.tsx"
with open(chat_page_path, "r") as f:
    content = f.read()

# Make profile query not block the page
old_profile = """const { data: profileData } = await supabase
        .from("profiles")
        .select("full_name, role")
        .eq("id", user.id)
        .single();

      setProfile(profileData);"""

new_profile = """const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("full_name, role")
        .eq("id", user.id)
        .single();

      if (profileError) {
        console.warn("Profile query failed:", profileError.message);
        setProfile({ full_name: "Student", role: "student" });
      } else {
        setProfile(profileData);
      }"""

if old_profile in content:
    content = content.replace(old_profile, new_profile)
    print(f"Updated {chat_page_path} - profile error handling")
else:
    print(f"Could not find profile query in {chat_page_path} - may already be fixed")

with open(chat_page_path, "w") as f:
    f.write(content)

# Fix 3: Make ChatInterface show actual error from API
chat_interface_path = "src/components/ChatInterface.tsx"
with open(chat_interface_path, "r") as f:
    ci_content = f.read()

old_reply_line = 'let reply = data.reply || "Xin lỗi, tôi không hiểu.";'
new_reply_line = '''let reply = data.reply;
      if (!reply) {
        const detail = data.detail || data.error || "Unknown error";
        console.error("API error detail:", detail);
        reply = "Lỗi: " + detail;
      }'''

if old_reply_line in ci_content:
    ci_content = ci_content.replace(old_reply_line, new_reply_line)
    print(f"Updated {chat_interface_path} - show error detail")
else:
    print(f"Could not find reply line in {chat_interface_path}")

with open(chat_interface_path, "w") as f:
    f.write(ci_content)

print("\nDone! Now run:")
print("  git add -A && git commit -m 'Add error debugging' && git push")
