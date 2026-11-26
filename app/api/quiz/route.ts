import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

// ==========================================
// TYPES
// ==========================================

type Difficulty = "mudah" | "sedang" | "sulit";
type Level = "SMP" | "SMA";

type QuizQuestion = {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  hint: string;
};

type QuizPayload = {
  title: string;
  level: Level;
  topic: string;
  difficulty: Difficulty;
  questions: QuizQuestion[];
  createdAt: number;
};

// ==========================================
// VALIDATION HELPERS
// ==========================================

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item: unknown) => typeof item === "string"
    )
  );
}

function isDifficulty(
  value: unknown
): value is Difficulty {
  return (
    value === "mudah" ||
    value === "sedang" ||
    value === "sulit"
  );
}

function isLevel(value: unknown): value is Level {
  return value === "SMP" || value === "SMA";
}

function isQuizQuestion(
  value: unknown
): value is QuizQuestion {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === "string" &&
    typeof value.question === "string" &&
    isStringArray(value.options) &&
    value.options.length === 4 &&
    typeof value.correctIndex === "number" &&
    Number.isInteger(value.correctIndex) &&
    value.correctIndex >= 0 &&
    value.correctIndex <= 3 &&
    typeof value.explanation === "string" &&
    typeof value.hint === "string"
  );
}

function isQuizPayload(
  value: unknown
): value is QuizPayload {
  if (!isRecord(value)) return false;

  return (
    typeof value.title === "string" &&
    isLevel(value.level) &&
    typeof value.topic === "string" &&
    isDifficulty(value.difficulty) &&
    Array.isArray(value.questions) &&
    value.questions.length > 0 &&
    value.questions.every(isQuizQuestion) &&
    typeof value.createdAt === "number" &&
    Number.isFinite(value.createdAt)
  );
}

function getErrorStatus(
  error: unknown
): number | undefined {
  if (
    isRecord(error) &&
    typeof error.status === "number"
  ) {
    return error.status;
  }

  return undefined;
}

// ==========================================
// ENCRYPTION KEY
// ==========================================

function getQuizKey(): Buffer {
  const secret = process.env.QUIZ_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      "QUIZ_SECRET belum dikonfigurasi dengan benar."
    );
  }

  return createHash("sha256")
    .update(secret)
    .digest();
}

// ==========================================
// ENCRYPT QUIZ
// ==========================================

function encryptQuiz(payload: QuizPayload): string {
  const iv = randomBytes(12);

  const cipher = createCipheriv(
    "aes-256-gcm",
    getQuizKey(),
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), "utf8"),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  return Buffer.concat([
    iv,
    authTag,
    encrypted,
  ]).toString("base64url");
}

// ==========================================
// DECRYPT QUIZ
// ==========================================

function decryptQuiz(token: string): QuizPayload {
  if (
    typeof token !== "string" ||
    token.length > 100000
  ) {
    throw new Error("Token kuis tidak valid.");
  }

  try {
    const data = Buffer.from(token, "base64url");

    if (data.length < 29) {
      throw new Error("Token tidak lengkap.");
    }

    const iv = data.subarray(0, 12);
    const authTag = data.subarray(12, 28);
    const encrypted = data.subarray(28);

    const decipher = createDecipheriv(
      "aes-256-gcm",
      getQuizKey(),
      iv
    );

    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);

    const parsed: unknown = JSON.parse(
      decrypted.toString("utf8")
    );

    if (!isQuizPayload(parsed)) {
      throw new Error("Isi kuis tidak valid.");
    }

    return parsed;
  } catch {
    throw new Error(
      "Token kuis tidak valid atau telah diubah."
    );
  }
}

// ==========================================
// GENERATE QUIZ
// ==========================================

async function generateQuiz(
  body: Record<string, unknown>
) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY belum dikonfigurasi." },
      { status: 500 }
    );
  }

  const level = body.level;
  const difficulty = body.difficulty;
  const questionCount = body.questionCount;

  const topic =
    typeof body.topic === "string"
      ? body.topic.trim()
      : "";

  // VALIDATE INPUT

  if (!isLevel(level)) {
    return NextResponse.json(
      { error: "Jenjang pendidikan tidak valid." },
      { status: 400 }
    );
  }

  if (!isDifficulty(difficulty)) {
    return NextResponse.json(
      { error: "Tingkat kesulitan tidak valid." },
      { status: 400 }
    );
  }

  if (!topic || topic.length > 100) {
    return NextResponse.json(
      { error: "Topik harus diisi maksimal 100 karakter." },
      { status: 400 }
    );
  }

  if (questionCount !== 5 && questionCount !== 10) {
    return NextResponse.json(
      { error: "Jumlah soal hanya boleh 5 atau 10." },
      { status: 400 }
    );
  }

  // QUIZ PROMPT

  const prompt = `
Kamu adalah MathGen AI Quiz Generator,
guru matematika profesional Indonesia.

Buat tepat ${questionCount} soal matematika.

JENJANG: ${level}
TOPIK: ${topic}
KESULITAN: ${difficulty}

KETENTUAN:
1. Gunakan bahasa Indonesia.
2. Soal harus sesuai jenjang dan topik.
3. Setiap soal harus jelas dan mandiri.
4. Setiap soal memiliki tepat 4 opsi jawaban.
5. Hanya satu opsi yang benar.
6. correctIndex dimulai dari 0 sampai 3.
7. Buat pilihan pengecoh yang masuk akal.
8. Jangan menggunakan "semua jawaban benar".
9. Periksa semua perhitungan.
10. Pastikan hanya ada satu jawaban benar.
11. Explanation menjelaskan proses penyelesaian.
12. Hint memberikan petunjuk tanpa membocorkan jawaban.
13. Gunakan format $...$ untuk rumus matematika.
14. Variasikan bentuk soal.
15. Jangan mengulang pertanyaan.
16. Jangan membocorkan jawaban dalam teks soal.

TINGKAT KESULITAN:
- Mudah: konsep dasar dan perhitungan sederhana.
- Sedang: penerapan konsep dalam beberapa langkah.
- Sulit: analisis dan penalaran tingkat lanjut.

Periksa kembali seluruh jawaban sebelum menghasilkan JSON.
`;

  // STRUCTURED JSON SCHEMA

  const schema = {
    type: "object",
    additionalProperties: false,
    properties: {
      title: {
        type: "string",
      },
      questions: {
        type: "array",
        minItems: questionCount,
        maxItems: questionCount,
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            question: {
              type: "string",
            },
            options: {
              type: "array",
              minItems: 4,
              maxItems: 4,
              items: {
                type: "string",
              },
            },
            correctIndex: {
              type: "integer",
              minimum: 0,
              maximum: 3,
            },
            explanation: {
              type: "string",
            },
            hint: {
              type: "string",
            },
          },
          required: [
            "question",
            "options",
            "correctIndex",
            "explanation",
            "hint",
          ],
        },
      },
    },
    required: ["title", "questions"],
  };

  // CALL GEMINI

  const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    retryOptions: {
      attempts: 1,
    },
  },
});

  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: prompt,
    config: {
  systemInstruction:
    "Kamu membuat soal matematika yang akurat dan wajib mengikuti JSON Schema.",
  responseMimeType: "application/json",
  responseJsonSchema: schema,
  temperature: 0.2,

  httpOptions: {
    retryOptions: {
      attempts: 3,
      initialDelay: 1,
      maxDelay: 8,
      expBase: 2,
      jitter: 1,
      httpStatusCodes: [503, 504],
    },
  },
},
  });

  if (!response.text) {
    throw new Error("Gemini tidak menghasilkan soal.");
  }

  // PARSE AI RESPONSE

  const parsed: unknown = JSON.parse(response.text);

  if (!isRecord(parsed)) {
    throw new Error("Format respons AI tidak valid.");
  }

  const title = parsed.title;
  const rawQuestions = parsed.questions;

  if (
    typeof title !== "string" ||
    !Array.isArray(rawQuestions) ||
    rawQuestions.length !== questionCount
  ) {
    throw new Error(
      "Jumlah atau format soal yang dihasilkan tidak sesuai."
    );
  }

  const questions: QuizQuestion[] = [];

  for (let index = 0; index < rawQuestions.length; index++) {
    const item: unknown = rawQuestions[index];

    if (
      !isRecord(item) ||
      typeof item.question !== "string" ||
      !isStringArray(item.options) ||
      item.options.length !== 4 ||
      typeof item.correctIndex !== "number" ||
      !Number.isInteger(item.correctIndex) ||
      item.correctIndex < 0 ||
      item.correctIndex > 3 ||
      typeof item.explanation !== "string" ||
      !item.explanation.trim() ||
      typeof item.hint !== "string" ||
      !item.hint.trim()
    ) {
      throw new Error(
        `Format soal nomor ${index + 1} tidak valid.`
      );
    }

    const options = item.options.map(
      (option) => option.trim()
    );

    const uniqueOptions = new Set(
      options.map((option) => option.toLowerCase())
    );

    if (
      options.some((option) => !option) ||
      uniqueOptions.size !== 4
    ) {
      throw new Error(
        `Pilihan soal nomor ${index + 1} kosong atau terduplikasi.`
      );
    }

    questions.push({
      id: `q${index + 1}`,
      question: item.question.trim(),
      options,
      correctIndex: item.correctIndex,
      explanation: item.explanation.trim(),
      hint: item.hint.trim(),
    });
  }

  // CREATE QUIZ PAYLOAD

  const payload: QuizPayload = {
    title: title.trim().slice(0, 120),
    level,
    topic,
    difficulty,
    questions,
    createdAt: Date.now(),
  };

  // ENCRYPT ANSWERS

  const quizToken = encryptQuiz(payload);

  // PUBLIC DATA WITHOUT ANSWER KEY

  const publicQuestions = questions.map(
    ({ id, question, options, hint }) => ({
      id,
      question,
      options,
      hint,
    })
  );

  return NextResponse.json({
    quizToken,
    quiz: {
      title: payload.title,
      level,
      topic,
      difficulty,
      questions: publicQuestions,
    },
  });
}

// ==========================================
// GRADE QUIZ
// ==========================================

function gradeQuiz(
  body: Record<string, unknown>
) {
  // TypeScript validation
  const quizToken = body.quizToken;
  const rawAnswers = body.answers;

  if (
    typeof quizToken !== "string" ||
    !isRecord(rawAnswers)
  ) {
    return NextResponse.json(
      { error: "Data jawaban tidak valid." },
      { status: 400 }
    );
  }

  // Setelah validasi, rawAnswers sudah dikenali
  // sebagai Record<string, unknown>.
  const answers: Record<string, unknown> = rawAnswers;

  const quiz = decryptQuiz(quizToken);

  // QUIZ EXPIRATION: 3 HOURS

  if (
    Date.now() - quiz.createdAt >
    3 * 60 * 60 * 1000
  ) {
    return NextResponse.json(
      {
        error:
          "Kuis sudah kedaluwarsa. Silakan buat kuis baru.",
      },
      { status: 410 }
    );
  }

  let correctCount = 0;

  const review = quiz.questions.map((question) => {
    const submittedAnswer: unknown =
      answers[question.id];

    // Normalize answer safely
    const selectedIndex: number | null =
      typeof submittedAnswer === "number" &&
      Number.isInteger(submittedAnswer) &&
      submittedAnswer >= 0 &&
      submittedAnswer <= 3
        ? submittedAnswer
        : null;

    const isCorrect =
      selectedIndex !== null &&
      selectedIndex === question.correctIndex;

    if (isCorrect) {
      correctCount++;
    }

    return {
      id: question.id,
      question: question.question,
      options: question.options,
      selectedIndex,
      correctIndex: question.correctIndex,
      correct: isCorrect,
      explanation: question.explanation,
    };
  });

  // CALCULATE SCORE

  const total = quiz.questions.length;

  const percentage = Math.round(
    (correctCount / total) * 100
  );

  let message = "Terus berlatih! Kamu pasti bisa.";

  if (percentage === 100) {
    message = "Luar biasa! Semua jawaban benar!";
  } else if (percentage >= 80) {
    message = "Hebat! Pemahamanmu sangat baik.";
  } else if (percentage >= 60) {
    message = "Bagus! Sedikit lagi menuju hasil terbaik.";
  }

  return NextResponse.json({
    result: {
      correctCount,
      total,
      percentage,
      message,
    },
    review,
  });
}

// ==========================================
// API POST HANDLER
// ==========================================

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();

    if (!isRecord(body)) {
      return NextResponse.json(
        { error: "Request tidak valid." },
        { status: 400 }
      );
    }

    if (body.action === "generate") {
      return await generateQuiz(body);
    }

    if (body.action === "grade") {
      return gradeQuiz(body);
    }

    return NextResponse.json(
      { error: "Action tidak dikenali." },
      { status: 400 }
    );

  } catch (error) {
  console.error("========== AI QUIZ ERROR ==========");

  if (error instanceof Error) {
    console.error("ERROR NAME:", error.name);
    console.error("ERROR MESSAGE:", error.message);
    console.error("ERROR STACK:", error.stack);
  }

  if (isRecord(error)) {
    console.error("ERROR STATUS:", error.status);
    console.error("ERROR DETAILS:", error);
  }

  console.error("===================================");

  const status = getErrorStatus(error);

    if (status === 429) {
      return NextResponse.json(
        {
          error:
            "Kuota AI sedang tercapai. Coba kembali nanti.",
        },
        { status: 429 }
      );
    }

    if (status === 503 || status === 504) {
      return NextResponse.json(
        {
          error:
            "Layanan AI sedang sibuk. Coba kembali beberapa saat lagi.",
        },
        { status }
      );
    }

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "AI Quiz mengalami kendala.",
      },
      { status: 500 }
    );
  }
}