#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Replace browser SpeechSynthesis with VieNeu TTS.
Adds accent selector (Hanoi / Saigon / Hue).
Makes mic button more prominent with instructions.

Run from the project root:
  python3 fix-vieneu-tts.py
"""
import os

# 1. Create /api/tts/route.ts
os.makedirs("src/app/api/tts", exist_ok=True)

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

    const response = await fetch(
      "https://api.vieneu.io/api/v1/free/audio/speech",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
'''

with open("src/app/api/tts/route.ts", "w", encoding="utf-8") as f:
    f.write(tts_route)

# 2. Rewrite ChatInterface.tsx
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

  async function playTTS(text: string) {
    setPlayingAudio(true);
    try {
      const voice = VOICES[selectedAccent]?.id || "ban-mai";
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice }),
      });

      if (!res.ok) {
        console.error("TTS error:", res.status);
        setPlayingAudio(false);
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);

      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }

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
      console.error("TTS error:", error);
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

with open("src/components/ChatInterface.tsx", "w", encoding="utf-8") as f:
    f.write(chat_interface)

# 3. Rewrite VoiceRecorder.tsx
voice_recorder = '''"use client";

import { useState, useRef, useCallback, useEffect } from "react";

interface VoiceRecorderProps {
  onTranscript: (text: string) => void;
  disabled?: boolean;
}

export default function VoiceRecorder({
  onTranscript,
  disabled = false,
}: VoiceRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [supported, setSupported] = useState(true);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSupported(false);
    }
  }, []);

  const startRecording = useCallback(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = "vi-VN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = event.results[0][0].transcript;
      if (transcript) {
        onTranscript(transcript);
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      console.error("Speech recognition error:", event.error);
      setRecording(false);
    };

    recognition.onend = () => {
      setRecording(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    setRecording(true);
  }, [onTranscript]);

  const stopRecording = useCallback(() => {
    if (recognitionRef.current && recording) {
      recognitionRef.current.stop();
      setRecording(false);
    }
  }, [recording]);

  if (!supported) {
    return (
      <div className="text-xs text-gray-400 text-center px-2">
        Tr\u00ecnh duy\u1ec7t kh\u00f4ng h\u1ed7 tr\u1ee3 nh\u1eadn di\u1ec7n gi\u1ecdng n\u00f3i. D\u00f9ng Chrome.
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        onMouseDown={startRecording}
        onMouseUp={stopRecording}
        onTouchStart={(e) => {
          e.preventDefault();
          startRecording();
        }}
        onTouchEnd={(e) => {
          e.preventDefault();
          stopRecording();
        }}
        disabled={disabled}
        className={`w-20 h-20 rounded-full flex items-center justify-center transition-all shadow-lg ${
          recording
            ? "bg-red-500 scale-110 animate-pulse shadow-red-300"
            : "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200"
        } text-white disabled:opacity-40 disabled:shadow-none`}
        aria-label={recording ? "\u0110ang nghe..." : "Nh\u1ea5n gi\u1eef \u0111\u1ec3 n\u00f3i"}
      >
        <svg className="w-9 h-9" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
          <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
        </svg>
      </button>
      <p className="text-xs text-gray-500 font-medium">
        {recording ? (
          <span className="text-red-500">\u0110ang nghe... th\u1ea3 \u0111\u1ec3 g\u1eedi</span>
        ) : disabled ? (
          <span className="text-gray-400">Ch\u1edd m\u1ed9t ch\u00fat...</span>
        ) : (
          <span>Nh\u1ea5n gi\u1eef \u0111\u1ec3 n\u00f3i</span>
        )}
      </p>
    </div>
  );
}
'''

with open("src/components/VoiceRecorder.tsx", "w", encoding="utf-8") as f:
    f.write(voice_recorder)

print("Done! Three files updated:")
print("  1. src/app/api/tts/route.ts  (NEW - VieNeu TTS endpoint)")
print("  2. src/components/ChatInterface.tsx  (accent selector + VieNeu audio)")
print("  3. src/components/VoiceRecorder.tsx  (bigger mic + instructions)")
print()
print("Next steps:")
print("  git add -A")
print('  git commit -m "Replace browser TTS with VieNeu voices, add accent selector"')
print("  git push")
