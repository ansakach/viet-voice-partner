import re

# Fix 1: System prompt - add rule about no emojis/special characters
path1 = "src/lib/system-prompt.ts"
with open(path1, "r") as f:
    content = f.read()

content = content.replace(
    '5. Khi sinh viên mắc lỗi, sửa lỗi bằng cách nhắc lại câu đúng một cách tự nhiên (recast).',
    '5. Khi sinh viên mắc lỗi, sửa lỗi bằng cách nhắc lại câu đúng một cách tự nhiên (recast).\n6. KHÔNG dùng emoji, biểu tượng, dấu gạch ngang, dấu sao, hay ký tự đặc biệt. Chỉ dùng chữ và dấu câu thông thường (chấm, phẩy, chấm hỏi, chấm than).'
)

# Also update the numbering of rule 6 -> 7
content = content.replace(
    '6. Theo dõi và ghi nhớ các lỗi để tóm tắt khi kết thúc.',
    '7. Theo dõi và ghi nhớ các lỗi để tóm tắt khi kết thúc.'
)

with open(path1, "w") as f:
    f.write(content)

print("Fixed system-prompt.ts: added no-emoji rule")

# Fix 2: ChatInterface - strip emojis before TTS
path2 = "src/components/ChatInterface.tsx"
with open(path2, "r") as f:
    content = f.read()

# Replace the playTTS function with one that cleans text first
old_tts = '''  function playTTS(text: string) {
    if (!("speechSynthesis" in window)) {
      return;
    }
    setPlayingAudio(true);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "vi-VN";
    utterance.rate = 0.85;
    utterance.onend = () => setPlayingAudio(false);
    utterance.onerror = () => setPlayingAudio(false);
    speechSynthesis.speak(utterance);
  }'''

new_tts = '''  function cleanTextForTTS(text: string): string {
    // Remove emojis and symbols
    let cleaned = text.replace(/[\\u{1F600}-\\u{1F64F}\\u{1F300}-\\u{1F5FF}\\u{1F680}-\\u{1F6FF}\\u{1F1E0}-\\u{1F1FF}\\u{2600}-\\u{26FF}\\u{2700}-\\u{27BF}\\u{FE00}-\\u{FE0F}\\u{1F900}-\\u{1F9FF}\\u{1FA00}-\\u{1FA6F}\\u{1FA70}-\\u{1FAFF}\\u{200D}\\u{20E3}]/gu, "");
    // Remove markdown-style formatting
    cleaned = cleaned.replace(/[*_~`#]/g, "");
    // Remove dashes used as bullets or separators (but keep hyphens in words)
    cleaned = cleaned.replace(/\\s[-–—]\\s/g, ", ");
    cleaned = cleaned.replace(/^[-–—]\\s/gm, "");
    // Clean up extra spaces
    cleaned = cleaned.replace(/\\s{2,}/g, " ").trim();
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
  }'''

content = content.replace(old_tts, new_tts)

with open(path2, "w") as f:
    f.write(content)

print("Fixed ChatInterface.tsx: added text cleaning before TTS")
print("Done. Push to GitHub to deploy.")
