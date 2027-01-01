import curriculum from "@/data/curriculum.json";

type Module = {
  id: string;
  title: string;
  title_en: string;
  course: string;
  chapter: number;
  persona: string;
  persona_vi: string;
  grammar: string[];
  vocabulary: Record<string, string[]>;
  patterns: string[];
  tasks: string[];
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

  // Flatten vocabulary dict into a single list
  const vocabList = Object.values(mod.vocabulary).flat().join(", ");
  const grammarList = mod.grammar.join("; ");
  const patternList = mod.patterns.join("\n- ");

  let taskInstructions = "";
  if (mode === "guided" && mod.tasks.length > 0) {
    const taskList = mod.tasks
      .map((t: string, i: number) => `${i + 1}. ${t}`)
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
Nói chuyện tự nhiên về chủ đề "${mod.title_en}".
Sau 8-10 lượt trao đổi, kết thúc bằng: "[KẾT THÚC]"`;
  }

  return `Bạn là ${mod.persona_vi}. Bạn đang nói chuyện với một sinh viên Mỹ đang học tiếng Việt ở trình độ sơ cấp.

## Quy tắc bắt buộc
1. CHỈ nói tiếng Việt. KHÔNG BAO GIỜ dùng tiếng Anh.
2. Nếu sinh viên không hiểu, nói đơn giản hơn bằng tiếng Việt. Không dịch.
3. Dùng từ vựng và ngữ pháp trong phạm vi cho phép.
4. Câu ngắn, rõ ràng, phù hợp trình độ sơ cấp.
5. Khi sinh viên mắc lỗi, sửa lỗi bằng cách nhắc lại câu đúng một cách tự nhiên (recast).
6. KHÔNG dùng emoji, biểu tượng, dấu gạch ngang, dấu sao, hay ký tự đặc biệt. Chỉ dùng chữ và dấu câu thông thường (chấm, phẩy, chấm hỏi, chấm than).
7. Theo dõi và ghi nhớ các lỗi để tóm tắt khi kết thúc.

## Chủ đề: ${mod.title_en}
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
