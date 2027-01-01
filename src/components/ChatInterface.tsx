"use client";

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
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const systemPrompt = buildSystemPrompt(moduleId, mode);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Session timer
  useEffect(() => {
    timerRef.current = setInterval(() => {
      setSessionSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Start conversation
  useEffect(() => {
    sendMessage("Xin chào!", true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function cleanTextForTTS(text: string): string {
    // Remove emojis and symbols
    let cleaned = text.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{FE00}-\u{FE0F}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{200D}\u{20E3}]/gu, "");
    // Remove markdown-style formatting
    cleaned = cleaned.replace(/[*_~`#]/g, "");
    // Remove dashes used as bullets or separators (but keep hyphens in words)
    cleaned = cleaned.replace(/\s[-–—]\s/g, ", ");
    cleaned = cleaned.replace(/^[-–—]\s/gm, "");
    // Clean up extra spaces
    cleaned = cleaned.replace(/\s{2,}/g, " ").trim();
    return cleaned;
  }

  function playTTS(text: string) {
    if (!("speechSynthesis" in window)) {
      return;
    }
    setPlayingAudio(true);
    const cleaned = cleanTextForTTS(text);
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = "vi-VN";
    utterance.rate = 0.85;
    utterance.onend = () => setPlayingAudio(false);
    utterance.onerror = () => setPlayingAudio(false);
    speechSynthesis.speak(utterance);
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
        reply = "Lỗi: " + detail;
      }

      // Check for session end
      let errorSummary: string | null = null;
      if (reply.includes("[KẾT THÚC]")) {
        // Extract error summary if present
        const errorMatch = reply.match(/\[LỖI\]([\s\S]*?)\[\/LỖI\]/);
        if (errorMatch) {
          errorSummary = errorMatch[1].trim();
          reply = reply.replace(/\[LỖI\][\s\S]*?\[\/LỖI\]/, "").trim();
        }
        reply = reply.replace("[KẾT THÚC]", "").trim();

        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: reply },
        ]);
        playTTS(reply);

        // Save usage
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
          content: "Xin lỗi, có lỗi xảy ra. Hãy thử lại.",
        },
      ]);
    }

    setLoading(false);
  }

  function handleEndSession() {
    if (timerRef.current) clearInterval(timerRef.current);
    speechSynthesis.cancel();

    // Save usage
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
      <div className="bg-white border-b px-4 py-3 flex items-center justify-between">
        <div>
          <h2 className="font-medium text-sm text-gray-800">Đang nói chuyện</h2>
          <p className="text-xs text-gray-500">
            Còn {minutesLeft}:{secondsLeft.toString().padStart(2, "0")}
          </p>
        </div>
        <button
          onClick={handleEndSession}
          className="text-xs px-3 py-1 border border-red-200 text-red-600 rounded-md hover:bg-red-50"
        >
          Kết thúc
        </button>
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
              Đang suy nghĩ...
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="bg-white border-t px-4 py-3">
        <div className="flex items-center gap-3">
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
            placeholder="Gõ tiếng Việt..."
            className="flex-1 px-3 py-2 border rounded-lg text-sm"
            disabled={loading || playingAudio}
          />
          <VoiceRecorder
            onTranscript={handleVoiceTranscript}
            disabled={loading || playingAudio}
          />
        </div>
      </div>
    </>
  );
}
