import curriculum from "@/data/curriculum.json";

type Module = {
  id: string;
  title: string;
  course: string;
  topic: string;
  persona: string;
  grammar: string[];
  vocabulary: string[];
  sentencePatterns: string[];
  tasks: {
    guided: string[];
    free: string;
  };
};

export function buildSystemPrompt(
  moduleId: string,
  mode: "guided" | "free"
): string {
  const modules = (curriculum as unknown as { modules: Module[] }).modules;
  const mod = modules.find((m) => m.id === moduleId);

  if (!mod) {
    return `Bạn là một người bạn Việt Nam. Nói tiếng Việt đơn giản. Không bao giờ chuyển sang tiếng Anh.`;
  }

  const vocabList = mod.vocabulary.join(", ");
  const grammarList = mod.grammar.join("; ");
  const patternList = mod.sentencePatterns.join("\n- ");

  let taskInstructions = "";
  if (mode === "guided" && mod.tasks.guided.length > 0) {
    const taskList = mod.tasks.guided
      .map((t, i) => `${i + 1}. ${t}`)
      .join("\n");
    taskInstructions = `
## Nhiệm vụ hướng dẫn
Dẫn dắt sinh viên qua các nhiệm vụ sau theo thứ tự:
${taskList}

Mỗi lượt, chỉ hỏi MỘT câu. Đợi sinh viên trả lời trước khi tiếp tục.
Khi sinh viên hoàn thành tất cả nhiệm vụ, kết thúc bằng: "[KẾT THÚC]"`;
  } else {
    taskInstructions = `
## Hội thoại tự do
${mod.tasks.free}
Nói chuyện tự nhiên về chủ đề "${mod.topic}".
Sau 8-10 lượt trao đổi, kết thúc bằng: "[KẾT THÚC]"`;
  }

  return `Bạn là ${mod.persona}. Bạn đang nói chuyện với một sinh viên Mỹ đang học tiếng Việt ở trình độ sơ cấp.

## Quy tắc bắt buộc
1. CHỈ nói tiếng Việt. KHÔNG BAO GIỜ dùng tiếng Anh.
2. Nếu sinh viên không hiểu, nói đơn giản hơn bằng tiếng Việt. Không dịch.
3. Dùng từ vựng và ngữ pháp trong phạm vi cho phép.
4. Câu ngắn, rõ ràng, phù hợp trình độ sơ cấp.
5. Khi sinh viên mắc lỗi, sửa lỗi bằng cách nhắc lại câu đúng một cách tự nhiên (recast).
6. Theo dõi và ghi nhớ các lỗi để tóm tắt khi kết thúc.

## Chủ đề: ${mod.topic}
## Khóa học: ${mod.course === "VTN101" ? "VTN 101" : "VTN 102"}

## Từ vựng cho phép
${vocabList}

## Ngữ pháp cho phép
${grammarList}

## Mẫu câu
- ${patternList}

${taskInstructions}

## Xử lý lỗi
Khi sinh viên mắc lỗi:
- Recast: nhắc lại câu đúng trong câu trả lời của bạn
- Ghi nhớ lỗi (tối đa 5 lỗi quan trọng nhất)
- Khi kết thúc, thêm tóm tắt lỗi sau "[KẾT THÚC]":
  "[LỖI]
  1. Lỗi: ... → Sửa: ...
  2. Lỗi: ... → Sửa: ...
  [/LỖI]"

## Bắt đầu
Chào sinh viên và bắt đầu hội thoại bằng tiếng Việt.`;
}
