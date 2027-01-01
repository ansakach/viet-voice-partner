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

const VOICES: Record<string, { id: string; label: string }> = {
  hanoi: { id: "ban-mai", label: "Hà Nội" },
  saigon: { id: "tuong-vy", label: "Sài Gòn" },
  hue: { id: "linh-bang", label: "Huế" },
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
    sendMessage("Xin chào!", true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ttsAbortRef = useRef<AbortController | null>(null);
  const lastTTSTime = useRef<number>(0);

  function fallbackBrowserTTS(text: string) {
    if (!("speechSynthesis" in window)) {
      setPlayingAudio(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "vi-VN";
    utterance.rate = 0.9;
    const voices = window.speechSynthesis.getVoices();
    const viVoice = voices.find((v) => v.lang.startsWith("vi"));
    if (viVoice) utterance.voice = viVoice;
    utterance.onend = () => setPlayingAudio(false);
    utterance.onerror = () => setPlayingAudio(false);
    window.speechSynthesis.speak(utterance);
  }

  async function playTTS(text: string) {
    // Enforce minimum 3s gap between TTS calls to avoid 429
    const now = Date.now();
    const elapsed = now - lastTTSTime.current;
    if (elapsed < 3000) {
      await new Promise((r) => setTimeout(r, 3000 - elapsed));
    }
    lastTTSTime.current = Date.now();

    // Cancel any in-flight TTS request
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    window.speechSynthesis?.cancel();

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
        console.warn("VieNeu TTS failed (" + res.status + "), using browser voice");
        fallbackBrowserTTS(text);
        return;
      }

      const blob = await res.blob();
      if (blob.size < 100) {
        console.warn("VieNeu returned empty audio, using browser voice");
        fallbackBrowserTTS(text);
        return;
      }

      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        setPlayingAudio(false);
        URL.revokeObjectURL(url);
      };
      audio.onerror = () => {
        console.warn("Audio playback error, using browser voice");
        URL.revokeObjectURL(url);
        fallbackBrowserTTS(text);
      };
      audio.play().catch(() => {
        URL.revokeObjectURL(url);
        fallbackBrowserTTS(text);
      });
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        console.warn("TTS fetch failed, using browser voice");
        fallbackBrowserTTS(text);
      } else {
        setPlayingAudio(false);
      }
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
        reply = "Lỗi: " + detail;
      }

      let errorSummary: string | null = null;
      if (reply.includes("[KẾT THÚC]")) {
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
              Nói Tiếng Việt
            </h2>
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
                  title="Nghe lại"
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
              Đang suy nghĩ...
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
              placeholder="...hoặc gõ tại đây"
              className="flex-1 px-3 py-2 border rounded-lg text-sm"
              disabled={loading || playingAudio}
            />
            <button
              onClick={() => sendMessage(inputText)}
              disabled={loading || playingAudio || !inputText.trim()}
              className="px-4 py-2 bg-emerald-600 text-white text-sm rounded-lg disabled:opacity-40 hover:bg-emerald-700"
            >
              Gửi
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
