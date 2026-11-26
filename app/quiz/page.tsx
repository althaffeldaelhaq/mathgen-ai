"use client";

import Link from "next/link";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

type Level = "SMP" | "SMA";
type Difficulty = "mudah" | "sedang" | "sulit";
type QuestionCount = 5 | 10;
type PageStep = "setup" | "quiz" | "result";

type QuizQuestion = {
  id: string;
  question: string;
  options: string[];
  hint?: string;
};

type QuizData = {
  title: string;
  level: Level;
  topic: string;
  difficulty: Difficulty;
  questions: QuizQuestion[];
};

type GenerateResponse = {
  quizToken: string;
  quiz: QuizData;
  error?: string;
};

type GradeReview = {
  id: string;
  question: string;
  options: string[];
  selectedIndex: number | null;
  correctIndex: number;
  correct: boolean;
  explanation: string;
};

type GradeResponse = {
  result: {
    correctCount: number;
    total: number;
    percentage: number;
    message: string;
  };
  review: GradeReview[];
  error?: string;
};

function MathText({ children }: { children: string }) {
  return (
    <div className="text-sm leading-7 text-slate-200 [&_p]:my-2 [&_strong]:font-bold [&_strong]:text-white [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6">
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex]}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

const difficultyLabel: Record<Difficulty, string> = {
  mudah: "Mudah",
  sedang: "Sedang",
  sulit: "Sulit",
};

export default function QuizPage() {
  const [level, setLevel] = useState<Level>("SMA");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("sedang");
  const [questionCount, setQuestionCount] = useState<QuestionCount>(5);

  const [step, setStep] = useState<PageStep>("setup");
  const [quiz, setQuiz] = useState<QuizData | null>(null);
  const [quizToken, setQuizToken] = useState("");
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [gradeResult, setGradeResult] = useState<GradeResponse | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const answeredCount = Object.keys(answers).length;

  async function generateQuiz() {
    if (!topic.trim()) {
      setError("Masukkan topik matematika terlebih dahulu.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/quiz", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "generate",
          level,
          topic: topic.trim(),
          difficulty,
          questionCount,
        }),
      });

      const data = (await response.json()) as GenerateResponse;

      if (!response.ok) {
        throw new Error(data.error || "Gagal membuat kuis.");
      }

      if (
        !data.quizToken ||
        !data.quiz ||
        !Array.isArray(data.quiz.questions) ||
        data.quiz.questions.length === 0
      ) {
        throw new Error("Respons kuis dari server tidak valid.");
      }

      setQuizToken(data.quizToken);
      setQuiz(data.quiz);
      setAnswers({});
      setGradeResult(null);
      setStep("quiz");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat membuat kuis."
      );
    } finally {
      setLoading(false);
    }
  }

  async function submitQuiz() {
    if (!quiz || !quizToken) {
      setError("Data kuis tidak ditemukan. Silakan buat kuis baru.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/quiz", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "grade",
          quizToken,
          answers,
        }),
      });

      const data = (await response.json()) as GradeResponse;

      if (!response.ok) {
        throw new Error(data.error || "Gagal memeriksa jawaban.");
      }

      if (!data.result || !Array.isArray(data.review)) {
        throw new Error("Hasil penilaian dari server tidak valid.");
      }

      setGradeResult(data);
      setStep("result");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memeriksa jawaban."
      );
    } finally {
      setLoading(false);
    }
  }

  function chooseAnswer(questionId: string, optionIndex: number) {
    setAnswers((previous) => ({
      ...previous,
      [questionId]: optionIndex,
    }));
  }

  function createAnotherQuiz() {
    setStep("setup");
    setQuiz(null);
    setQuizToken("");
    setAnswers({});
    setGradeResult(null);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <main className="min-h-screen bg-[#080816] text-white">
      <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
        {/* HEADER */}
        <header className="mb-10 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-600 text-lg font-bold">
              M
            </div>
            <div>
              <p className="text-lg font-bold tracking-tight">MathGen AI</p>
              <p className="text-xs text-slate-400">AI Mathematics Tutor</p>
            </div>
          </Link>

          <Link
            href="/"
            className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            ← Kembali
          </Link>
        </header>

        {/* INTRO */}
        <section className="mb-9">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-purple-400/20 bg-purple-500/10 px-3 py-1 text-xs font-medium text-purple-300">
            <span>✦</span>
            AI Powered Learning
          </div>

          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            AI <span className="text-purple-400">Quiz</span>
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400 sm:text-base">
            Uji kemampuan matematikamu dengan soal yang dibuat oleh AI.
            Kerjakan soal, kumpulkan jawaban, dan pelajari pembahasannya.
          </p>
        </section>

        {/* ERROR */}
        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        {/* SETUP */}
        {step === "setup" && (
          <section className="rounded-2xl border border-white/10 bg-[#111124] p-5 shadow-xl shadow-black/20 sm:p-8">
            <div className="mb-7">
              <h2 className="text-xl font-semibold">Buat Kuis Baru</h2>
              <p className="mt-1 text-sm text-slate-400">
                Atur tingkat pendidikan dan materi yang ingin kamu pelajari.
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              {/* LEVEL */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Tingkat Pendidikan
                </label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as Level)}
                  className="w-full rounded-xl border border-white/10 bg-[#19192f] px-4 py-3 text-sm outline-none transition focus:border-purple-500"
                >
                  <option value="SMP">SMP</option>
                  <option value="SMA">SMA</option>
                </select>
              </div>

              {/* DIFFICULTY */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Tingkat Kesulitan
                </label>
                <select
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(e.target.value as Difficulty)
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#19192f] px-4 py-3 text-sm outline-none transition focus:border-purple-500"
                >
                  <option value="mudah">Mudah</option>
                  <option value="sedang">Sedang</option>
                  <option value="sulit">Sulit</option>
                </select>
              </div>

              {/* TOPIC */}
              <div className="sm:col-span-2">
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Topik Matematika
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !loading) {
                      generateQuiz();
                    }
                  }}
                  maxLength={100}
                  placeholder="Contoh: Integral, Trigonometri, Aljabar, Peluang..."
                  className="w-full rounded-xl border border-white/10 bg-[#19192f] px-4 py-3 text-sm outline-none transition placeholder:text-slate-600 focus:border-purple-500"
                />
                <p className="mt-2 text-xs text-slate-500">
                  Tulis materi yang ingin kamu jadikan kuis.
                </p>
              </div>

              {/* QUESTION COUNT */}
              <div className="sm:col-span-2">
                <label className="mb-3 block text-sm font-medium text-slate-300">
                  Jumlah Soal
                </label>

                <div className="grid grid-cols-2 gap-3">
                  {[5, 10].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() =>
                        setQuestionCount(count as QuestionCount)
                      }
                      className={`rounded-xl border px-4 py-4 text-left transition ${
                        questionCount === count
                          ? "border-purple-500 bg-purple-500/15"
                          : "border-white/10 bg-[#19192f] hover:border-white/30"
                      }`}
                    >
                      <p className="text-2xl font-bold">{count}</p>
                      <p className="mt-1 text-xs text-slate-400">Soal</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={generateQuiz}
              disabled={loading || !topic.trim()}
              className="mt-8 w-full rounded-xl bg-purple-600 px-5 py-4 text-sm font-semibold transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Sedang membuat soal..." : "✦ Generate AI Quiz"}
            </button>

            <p className="mt-4 text-center text-xs text-slate-500">
              Soal dibuat secara otomatis oleh AI berdasarkan topik yang kamu
              masukkan.
            </p>
          </section>
        )}

        {/* QUIZ */}
        {step === "quiz" && quiz && (
          <section>
            <div className="mb-6 rounded-2xl border border-white/10 bg-[#111124] p-5 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="mb-2 text-xs font-medium uppercase tracking-wider text-purple-300">
                    Kuis sedang berlangsung
                  </p>
                  <h2 className="text-xl font-bold">{quiz.title}</h2>
                  <p className="mt-2 text-sm text-slate-400">
                    {quiz.level} · {quiz.topic} ·{" "}
                    {difficultyLabel[quiz.difficulty]}
                  </p>
                </div>

                <div className="rounded-xl border border-purple-400/20 bg-purple-500/10 px-4 py-3 text-center">
                  <p className="text-2xl font-bold text-purple-300">
                    {answeredCount}/{quiz.questions.length}
                  </p>
                  <p className="text-xs text-slate-400">Terjawab</p>
                </div>
              </div>

              <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-purple-500 transition-all"
                  style={{
                    width: `${
                      (answeredCount / quiz.questions.length) * 100
                    }%`,
                  }}
                />
              </div>
            </div>

            <div className="space-y-5">
              {quiz.questions.map((question, questionIndex) => (
                <article
                  key={question.id}
                  className="rounded-2xl border border-white/10 bg-[#111124] p-5 sm:p-7"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <span className="rounded-lg bg-purple-500/15 px-3 py-1.5 text-xs font-semibold text-purple-300">
                      Soal {questionIndex + 1}
                    </span>

                    {answers[question.id] !== undefined && (
                      <span className="text-xs text-green-400">
                        ✓ Sudah dijawab
                      </span>
                    )}
                  </div>

                  <div className="mb-5">
                    <MathText>{question.question}</MathText>
                  </div>

                  <div className="space-y-3">
                    {question.options.map((option, optionIndex) => {
                      const selected =
                        answers[question.id] === optionIndex;

                      return (
                        <button
                          key={optionIndex}
                          type="button"
                          onClick={() =>
                            chooseAnswer(question.id, optionIndex)
                          }
                          className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left transition ${
                            selected
                              ? "border-purple-500 bg-purple-500/15"
                              : "border-white/10 bg-[#19192f] hover:border-purple-400/50"
                          }`}
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                              selected
                                ? "bg-purple-500 text-white"
                                : "bg-white/10 text-slate-300"
                            }`}
                          >
                            {String.fromCharCode(65 + optionIndex)}
                          </span>

                          <span className="pt-0.5">
                            <MathText>{option}</MathText>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {question.hint && (
                    <details className="mt-5 rounded-xl border border-white/10 bg-[#19192f] p-4">
                      <summary className="cursor-pointer text-sm font-medium text-purple-300">
                        Lihat petunjuk
                      </summary>
                      <div className="mt-3">
                        <MathText>{question.hint}</MathText>
                      </div>
                    </details>
                  )}
                </article>
              ))}
            </div>

            <div className="mt-7 rounded-2xl border border-white/10 bg-[#111124] p-5 sm:p-7">
              <div className="mb-5">
                <p className="font-semibold">Sudah selesai mengerjakan?</p>
                <p className="mt-1 text-sm text-slate-400">
                  Kamu sudah menjawab {answeredCount} dari{" "}
                  {quiz.questions.length} soal. Jawaban yang belum dipilih
                  akan dihitung sebagai tidak terjawab.
                </p>
              </div>

              <button
                type="button"
                onClick={submitQuiz}
                disabled={loading}
                className="w-full rounded-xl bg-purple-600 px-5 py-4 text-sm font-semibold transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Memeriksa jawaban..." : "Kumpulkan Jawaban"}
              </button>
            </div>
          </section>
        )}

        {/* RESULT */}
        {step === "result" && gradeResult && (
          <section>
            <div className="rounded-2xl border border-purple-400/20 bg-gradient-to-br from-purple-600/20 to-[#111124] p-6 text-center sm:p-10">
              <p className="text-sm font-medium text-purple-300">
                HASIL KUIS KAMU
              </p>

              <div className="mx-auto my-6 flex h-36 w-36 flex-col items-center justify-center rounded-full border-4 border-purple-400/50 bg-purple-500/10">
                <span className="text-4xl font-bold">
                  {gradeResult.result.percentage}%
                </span>
                <span className="mt-1 text-xs text-slate-400">Nilai</span>
              </div>

              <h2 className="text-2xl font-bold">
                {gradeResult.result.message}
              </h2>

              <p className="mt-3 text-sm text-slate-400">
                Kamu menjawab benar{" "}
                <strong className="text-green-400">
                  {gradeResult.result.correctCount}
                </strong>{" "}
                dari {gradeResult.result.total} soal.
              </p>

              <button
                type="button"
                onClick={createAnotherQuiz}
                className="mt-7 rounded-xl bg-purple-600 px-6 py-3 text-sm font-semibold transition hover:bg-purple-500"
              >
                ✦ Buat Kuis Baru
              </button>
            </div>

            <div className="mb-5 mt-9">
              <h2 className="text-xl font-bold">Pembahasan Jawaban</h2>
              <p className="mt-1 text-sm text-slate-400">
                Pelajari jawaban benar dan penjelasan setiap soal.
              </p>
            </div>

            <div className="space-y-5">
              {gradeResult.review.map((item, index) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-white/10 bg-[#111124] p-5 sm:p-7"
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold">
                      Soal {index + 1}
                    </span>

                    <span
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        item.correct
                          ? "bg-green-500/10 text-green-400"
                          : "bg-red-500/10 text-red-400"
                      }`}
                    >
                      {item.correct ? "✓ Benar" : "✕ Salah"}
                    </span>
                  </div>

                  <div className="mb-5">
                    <MathText>{item.question}</MathText>
                  </div>

                  <div className="space-y-2">
                    {item.options.map((option, optionIndex) => {
                      const isCorrect = optionIndex === item.correctIndex;
                      const isSelected = optionIndex === item.selectedIndex;

                      return (
                        <div
                          key={optionIndex}
                          className={`flex items-start gap-3 rounded-xl border p-4 ${
                            isCorrect
                              ? "border-green-500/40 bg-green-500/10"
                              : isSelected
                                ? "border-red-500/40 bg-red-500/10"
                                : "border-white/10 bg-[#19192f]"
                          }`}
                        >
                          <span className="text-xs font-bold text-slate-300">
                            {String.fromCharCode(65 + optionIndex)}.
                          </span>

                          <div className="min-w-0 flex-1">
                            <MathText>{option}</MathText>
                          </div>

                          <span className="shrink-0 text-xs">
                            {isCorrect
                              ? "Jawaban benar"
                              : isSelected
                                ? "Jawaban kamu"
                                : ""}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-5 rounded-xl border border-purple-400/20 bg-purple-500/5 p-4">
                    <p className="mb-2 text-sm font-semibold text-purple-300">
                      Pembahasan
                    </p>
                    <MathText>{item.explanation}</MathText>
                  </div>
                </article>
              ))}
            </div>

            <button
              type="button"
              onClick={createAnotherQuiz}
              className="mt-7 w-full rounded-xl border border-purple-400/30 bg-purple-500/10 px-5 py-4 text-sm font-semibold text-purple-300 transition hover:bg-purple-500/20"
            >
              Buat Kuis Baru
            </button>
          </section>
        )}

        <footer className="mt-14 border-t border-white/10 py-6 text-center text-xs text-slate-500">
          MathGen AI · AI Mathematics Tutor
        </footer>
      </div>
    </main>
  );
}