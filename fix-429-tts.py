#!/usr/bin/env python3
"""Fix VieNeu TTS 429 rate-limit errors.
Run from the project root: python3 fix-429-tts.py
"""
import os

# --- 1. TTS route with retry + backoff ---
tts_route = r'''import { NextRequest, NextResponse } from "next/server";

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
        await new Promise((r) => setTimeout(r, 1500 * attempt));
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
'''

# --- 2. ChatInterface with abort controller + speaker button ---
chat_interface = '''"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import VoiceRecorder from "./VoiceRecorder";
import { buildSystemPrompt } from "@/lib/system-prompt";

interface ChatInterfaceProps {
  moduleId: string;
  mode: "guided" | "free";
  onEnd: (errorSummary: string | null) => void;
  secondsRemaining: number;
}

type Message = {
  role: "user" | "assistant";
  content: string;
};

const VOICES: Record<string, { id: string; label: string }> = {
  hanoi: { id: "ban-mai", label: "H\u00e0 N\u1ed9i" },
  saigon: { id: "tuong-vy", label: "S\u00e0i G\u00f2n" },
  hue: { id: "linh-bang", label: "Hu\u1ebf" },
};

export default function ChatInterface({
  moduleId,
  mode,
  onEnd,
  secondsRemaining,
}: ChatInterfaceProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [playingAudio, setPlayingAudio] = useState(false);
  const [selectedAccent, setSelectedAccent] = useState("hanoi");
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const systemPrompt = buildSystemPrompt(moduleId, mode);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    timerRef.current = setInterval(() => {
      setSessionSeconds((prev) => prev + 1);
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  useEffect(() => {
    sendMessage("Xin ch\u00e0o!", true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ttsAbortRef = useRef<AbortController | null>(null);

  async function playTTS(text: string) {
    // Cancel any in-flight TTS request
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    setPlayingAudio(true);
    const controller = new AbortController();
    ttsAbortRef.current = controller;

    try {
      const voice = VOICES[selectedAccent]?.id || "ban-mai";
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice }),
        signal: controller.signal,
      });

      if (!res.ok) {
        console.error("TTS error:", res.status);
        setPlayingAudio(false);
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);

      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        setPlayingAudio(false);
        URL.revokeObjectURL(url);
      };
      audio.onerror = () => {
        console.error("Audio playback error");
        setPlayingAudio(false);
        URL.revokeObjectURL(url);
      };
      audio.play().catch((err) => {
        console.error("Audio play failed:", err);
        setPlayingAudio(false);
        URL.revokeObjectURL(url);
      });
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        console.error("TTS error:", error);
      }
      setPlayingAudio(false);
    }
  }

  async function sendMessage(text: string, isFirst = false) {
    if (!text.trim()) return;

    const userMessage: Message = { role: "user", content: text };
    const updatedMessages = isFirst ? [] : [...messages, userMessage];

    if (!isFirst) {
      setMessages((prev) => [...prev, userMessage]);
    }
    setInputText("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: isFirst
            ? [{ role: "user", content: text }]
            : updatedMessages,
          systemPrompt,
        }),
      });

      const data = await res.json();
      let reply = data.reply;
      if (!reply) {
        const detail = data.detail || data.error || "Unknown error";
        console.error("API error detail:", detail);
        reply = "L\u1ed7i: " + detail;
      }

      let errorSummary: string | null = null;
      if (reply.includes("[K\u1ebeT TH\u00daC]")) {
        const errorMatch = reply.match(/\\[L\u1ed6I\\]([\\s\\S]*?)\\[\\/L\u1ed6I\\]/);
        if (errorMatch) {
          errorSummary = errorMatch[1].trim();
          reply = reply.replace(/\\[L\u1ed6I\\][\\s\\S]*?\\[\\/L\u1ed6I\\]/, "").trim();
        }
        reply = reply.replace("[K\u1ebeT TH\u00daC]", "").trim();

        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: reply },
        ]);
        playTTS(reply);

        await fetch("/api/usage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ secondsToAdd: sessionSeconds }),
        });

        setTimeout(() => onEnd(errorSummary), 3000);
        setLoading(false);
        return;
      }

      setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
      playTTS(reply);
    } catch (error) {
      console.error("Chat error:", error);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Xin l\u1ed7i, c\u00f3 l\u1ed7i x\u1ea3y ra. H\u00e3y th\u1eed l\u1ea1i.",
        },
      ]);
    }

    setLoading(false);
  }

  function handleEndSession() {
    if (timerRef.current) clearInterval(timerRef.current);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    fetch("/api/usage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secondsToAdd: sessionSeconds }),
    });

    onEnd(null);
  }

  const handleVoiceTranscript = useCallback(
    (transcript: string) => {
      sendMessage(transcript);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [messages]
  );

  const timeLeft = Math.max(0, secondsRemaining - sessionSeconds);
  const minutesLeft = Math.floor(timeLeft / 60);
  const secondsLeft = timeLeft % 60;

  return (
    <>
      {/* Header */}
      <div className="bg-white border-b px-4 py-3">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h2 className="font-semibold text-sm text-gray-800">
              N\u00f3i Ti\u1ebfng Vi\u1ec7t
            </h2>
            <p className="text-xs text-gray-500">
              C\u00f2n {minutesLeft}:{secondsLeft.toString().padStart(2, "0")}
            </p>
          </div>
          <button
            onClick={handleEndSession}
            className="text-xs px-3 py-1 border border-red-200 text-red-600 rounded-md hover:bg-red-50"
          >
            K\u1ebft th\u00fac
          </button>
        </div>

        {/* Accent selector */}
        <div className="flex gap-1">
          {Object.entries(VOICES).map(([key, v]) => (
            <button
              key={key}
              onClick={() => setSelectedAccent(key)}
              className={`flex-1 text-xs py-1.5 rounded-md font-medium transition-colors ${
                selectedAccent === key
                  ? "bg-emerald-600 text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${
              msg.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${
                msg.role === "user"
                  ? "bg-emerald-600 text-white"
                  : "bg-white border text-gray-800"
              }`}
            >
              {msg.content}
              {msg.role === "assistant" && (
                <button
                  onClick={() => playTTS(msg.content)}
                  disabled={playingAudio || loading}
                  className="mt-1 block text-emerald-500 hover:text-emerald-700 disabled:text-gray-300"
                  title="Nghe l\u1ea1i"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                    <path d="M11.553 3.064A.75.75 0 0112 3.75v16.5a.75.75 0 01-1.255.555L5.46 16H2.75A1.75 1.75 0 011 14.25v-4.5C1 8.784 1.784 8 2.75 8h2.71l5.285-4.805a.75.75 0 01.808-.131zM14.47 6.22a.75.75 0 011.06 0c2.1 2.1 2.1 5.5 0 7.6a.75.75 0 01-1.06-1.06 3.872 3.872 0 000-5.48.75.75 0 010-1.06zm3.18-2.12a.75.75 0 011.06 0c3.85 3.85 3.85 10.1 0 13.95a.75.75 0 01-1.06-1.06 8.372 8.372 0 000-11.83.75.75 0 010-1.06z"/>
                  </svg>
                </button>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-white border rounded-2xl px-4 py-2 text-sm text-gray-400">
              \u0110ang suy ngh\u0129...
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="bg-white border-t px-4 py-4">
        <div className="flex flex-col items-center gap-3">
          <VoiceRecorder
            onTranscript={handleVoiceTranscript}
            disabled={loading || playingAudio}
          />

          <div className="flex items-center gap-2 w-full">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage(inputText);
                }
              }}
              placeholder="...ho\u1eb7c g\u00f5 t\u1ea1i \u0111\u00e2y"
              className="flex-1 px-3 py-2 border rounded-lg text-sm"
              disabled={loading || playingAudio}
            />
            <button
              onClick={() => sendMessage(inputText)}
              disabled={loading || playingAudio || !inputText.trim()}
              className="px-4 py-2 bg-emerald-600 text-white text-sm rounded-lg disabled:opacity-40 hover:bg-emerald-700"
            >
              G\u1eedi
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
'''

def write_file(path, content):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)
    print(f"  Wrote {path}")

print("Fixing VieNeu TTS 429 rate-limit errors...\n")
write_file("src/app/api/tts/route.ts", tts_route)
write_file("src/components/ChatInterface.tsx", chat_interface)
print("\nDone! Now run:")
print("  git add -A && git commit -m 'fix: retry TTS on 429 + cancel overlapping requests' && git push")
