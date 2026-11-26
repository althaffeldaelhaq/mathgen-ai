"use client";

import Link from "next/link";

import {
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";

import { compile } from "mathjs";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

// ==========================================
// TYPES
// ==========================================

type GraphSpec = {
  title: string;
  functions: string[];
  xMin: number;
  xMax: number;
};

type Message = {
  role: "user" | "assistant";
  content: string;
  graph?: GraphSpec;
  image?: string;
};

type ChatApiResponse = {
  reply?: string;
  error?: string;
};

type GraphPoint = {
  x: number;
  y: number;
};

type GraphSeries = {
  expression: string;
  color: string;
  points: (GraphPoint | null)[];
  error?: string;
};

// ==========================================
// IMAGE SETTINGS
// ==========================================

const MAX_IMAGE_SIZE = 3 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

// ==========================================
// EXTRACT GRAPH METADATA
// ==========================================

function extractGraph(raw: string): {
  content: string;
  graph?: GraphSpec;
} {
  const match = raw.match(
    /<MATHGEN_GRAPH>\s*([\s\S]*?)\s*<\/MATHGEN_GRAPH>/i
  );

  if (!match) {
    return { content: raw };
  }

  const content = raw.replace(match[0], "").trim();

  try {
    const data = JSON.parse(match[1].trim()) as Record<
      string,
      unknown
    >;

    const functions = data.functions;
    const xMin = data.xMin;
    const xMax = data.xMax;

    if (
      !Array.isArray(functions) ||
      functions.length < 1 ||
      functions.length > 3 ||
      !functions.every(
        (item) =>
          typeof item === "string" &&
          item.length > 0 &&
          item.length <= 140
      )
    ) {
      throw new Error("Format fungsi tidak valid.");
    }

    if (
      typeof xMin !== "number" ||
      typeof xMax !== "number" ||
      !Number.isFinite(xMin) ||
      !Number.isFinite(xMax) ||
      xMin >= xMax ||
      Math.abs(xMin) > 1000 ||
      Math.abs(xMax) > 1000
    ) {
      throw new Error("Rentang grafik tidak valid.");
    }

    return {
      content,
      graph: {
        title:
          typeof data.title === "string"
            ? data.title.slice(0, 100)
            : "Grafik Fungsi Matematika",
        functions,
        xMin,
        xMax,
      },
    };
  } catch (error) {
    console.error("Graph metadata error:", error);

    return {
      content:
        content +
        "\n\nGrafik belum dapat ditampilkan karena data grafik tidak valid.",
    };
  }
}

// ==========================================
// SAFE MATH FUNCTION
// ==========================================

const ALLOWED_NAMES = new Set([
  "x",
  "pi",
  "e",
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "sqrt",
  "abs",
  "log",
  "log10",
  "exp",
]);

function createSafeCompiledFunction(expression: string) {
  const normalized = expression
    .replace(/\bX\b/g, "x")
    .trim();

  if (
    !normalized ||
    normalized.length > 140 ||
    !/^[0-9A-Za-z_+\-*/^().,\s]+$/.test(normalized)
  ) {
    throw new Error("Format persamaan tidak didukung.");
  }

  const names =
    normalized.match(/[A-Za-z_][A-Za-z_0-9]*/g) || [];

  for (const name of names) {
    if (!ALLOWED_NAMES.has(name.toLowerCase())) {
      throw new Error(
        `Fungsi "${name}" tidak didukung.`
      );
    }
  }

  return compile(normalized);
}

// ==========================================
// MATH GRAPH COMPONENT
// ==========================================

function MathGraph({ graph }: { graph: GraphSpec }) {
  const COLORS = [
    "#A78BFA",
    "#22D3EE",
    "#F472B6",
  ];

  const WIDTH = 720;
  const HEIGHT = 430;

  const LEFT = 68;
  const RIGHT = 24;
  const TOP = 28;
  const BOTTOM = 58;

  const PLOT_WIDTH = WIDTH - LEFT - RIGHT;
  const PLOT_HEIGHT = HEIGHT - TOP - BOTTOM;

  const plotData = useMemo(() => {
    const series: GraphSeries[] = graph.functions.map(
      (expression, index) => {
        try {
          const compiled =
            createSafeCompiledFunction(expression);

          const points: (GraphPoint | null)[] = [];

          const SAMPLE_COUNT = 360;

          for (let i = 0; i <= SAMPLE_COUNT; i++) {
            const x =
              graph.xMin +
              ((graph.xMax - graph.xMin) * i) /
                SAMPLE_COUNT;

            try {
              const result = compiled.evaluate({ x });
              const y =
                typeof result === "number"
                  ? result
                  : Number(result);

              if (
                !Number.isFinite(y) ||
                Math.abs(y) > 10000000
              ) {
                points.push(null);
              } else {
                points.push({ x, y });
              }
            } catch {
              points.push(null);
            }
          }

          return {
            expression,
            color: COLORS[index],
            points,
          };
        } catch (error) {
          return {
            expression,
            color: COLORS[index],
            points: [],
            error:
              error instanceof Error
                ? error.message
                : "Persamaan tidak valid.",
          };
        }
      }
    );

    const yValues: number[] = [];

    for (const item of series) {
      for (const point of item.points) {
        if (point !== null) {
          yValues.push(point.y);
        }
      }
    }

    if (yValues.length === 0) {
      return {
        series,
        yMin: -1,
        yMax: 1,
        error:
          "Grafik tidak dapat dibuat. Periksa kembali persamaannya.",
      };
    }

    let yMin = Math.min(...yValues);
    let yMax = Math.max(...yValues);

    const padding =
      (yMax - yMin) * 0.12 || 1;

    yMin -= padding;
    yMax += padding;

    return {
      series,
      yMin,
      yMax,
      error: undefined,
    };
  }, [graph]);

  const { series, yMin, yMax, error } = plotData;

  const xToPixel = (x: number) =>
    LEFT +
    ((x - graph.xMin) /
      (graph.xMax - graph.xMin)) *
      PLOT_WIDTH;

  const yToPixel = (y: number) =>
    TOP +
    ((yMax - y) / (yMax - yMin)) *
      PLOT_HEIGHT;

  const xTicks = Array.from(
    { length: 7 },
    (_, i) =>
      graph.xMin +
      ((graph.xMax - graph.xMin) * i) / 6
  );

  const yTicks = Array.from(
    { length: 6 },
    (_, i) =>
      yMin + ((yMax - yMin) * i) / 5
  );

  function formatNumber(value: number) {
    return Number(value.toPrecision(4)).toString();
  }

  function createPath(points: (GraphPoint | null)[]) {
    let path = "";
    let isDrawing = false;

    for (const point of points) {
      if (point === null) {
        isDrawing = false;
        continue;
      }

      const command = isDrawing ? "L" : "M";

      path +=
        `${command}${xToPixel(point.x).toFixed(2)},` +
        `${yToPixel(point.y).toFixed(2)} `;

      isDrawing = true;
    }

    return path;
  }

  const axisX =
    graph.xMin <= 0 && graph.xMax >= 0
      ? xToPixel(0)
      : LEFT;

  const axisY =
    yMin <= 0 && yMax >= 0
      ? yToPixel(0)
      : TOP + PLOT_HEIGHT;

  return (
    <div className="mt-5 overflow-hidden rounded-2xl border border-white/10 bg-[#0B1222] p-3 sm:p-4">

      <div className="mb-3">
        <p className="text-sm font-bold text-violet-300">
          📈 Visualisasi Grafik
        </p>

        <p className="mt-1 text-xs text-gray-400">
          {graph.title}
        </p>
      </div>

      {error ? (
        <p className="rounded-xl bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </p>
      ) : (
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-auto w-full"
          role="img"
          aria-label={graph.title}
        >
          <rect
            x={LEFT}
            y={TOP}
            width={PLOT_WIDTH}
            height={PLOT_HEIGHT}
            rx="4"
            fill="#080E1D"
          />

          {/* X GRID */}
          {xTicks.map((tick, index) => (
            <g key={`x-${index}`}>
              <line
                x1={xToPixel(tick)}
                y1={TOP}
                x2={xToPixel(tick)}
                y2={TOP + PLOT_HEIGHT}
                stroke="#26344A"
                strokeWidth="1"
              />

              <text
                x={xToPixel(tick)}
                y={TOP + PLOT_HEIGHT + 23}
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="12"
              >
                {formatNumber(tick)}
              </text>
            </g>
          ))}

          {/* Y GRID */}
          {yTicks.map((tick, index) => (
            <g key={`y-${index}`}>
              <line
                x1={LEFT}
                y1={yToPixel(tick)}
                x2={LEFT + PLOT_WIDTH}
                y2={yToPixel(tick)}
                stroke="#26344A"
                strokeWidth="1"
              />

              <text
                x={LEFT - 10}
                y={yToPixel(tick) + 4}
                textAnchor="end"
                fill="#94A3B8"
                fontSize="12"
              >
                {formatNumber(tick)}
              </text>
            </g>
          ))}

          {/* AXES */}
          <line
            x1={LEFT}
            y1={axisY}
            x2={LEFT + PLOT_WIDTH}
            y2={axisY}
            stroke="#94A3B8"
            strokeWidth="1.7"
          />

          <line
            x1={axisX}
            y1={TOP}
            x2={axisX}
            y2={TOP + PLOT_HEIGHT}
            stroke="#94A3B8"
            strokeWidth="1.7"
          />

          <text
            x={LEFT + PLOT_WIDTH}
            y={HEIGHT - 7}
            textAnchor="end"
            fill="#CBD5E1"
            fontSize="14"
            fontWeight="bold"
          >
            x
          </text>

          <text
            x="17"
            y={TOP + PLOT_HEIGHT / 2}
            textAnchor="middle"
            fill="#CBD5E1"
            fontSize="14"
            fontWeight="bold"
            transform={`rotate(-90 17 ${
              TOP + PLOT_HEIGHT / 2
            })`}
          >
            y
          </text>

          {/* FUNCTION CURVES */}
          {series.map((item, index) =>
            item.error ? null : (
              <path
                key={`curve-${index}`}
                d={createPath(item.points)}
                fill="none"
                stroke={item.color}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )
          )}
        </svg>
      )}

      {/* LEGEND */}
      <div className="mt-3 flex flex-wrap gap-4">
        {series.map((item, index) => (
          <div
            key={`legend-${index}`}
            className="flex items-center gap-2"
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: item.color }}
            />

            <span className="text-xs text-gray-300">
              f{index + 1}(x) = {item.expression}
            </span>
          </div>
        ))}
      </div>

      {series.some((item) => item.error) && (
        <p className="mt-3 text-xs text-red-300">
          Sebagian persamaan tidak dapat digambar.
        </p>
      )}

      <p className="mt-3 text-center text-[10px] text-gray-500">
        Grafik numerik • Trigonometri menggunakan radian
      </p>

    </div>
  );
}

// ==========================================
// MAIN HOME
// ==========================================

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const [selectedImage, setSelectedImage] =
    useState<File | null>(null);

  const [selectedImagePreview, setSelectedImagePreview] =
    useState<string | null>(null);

  const [uploadError, setUploadError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  // ========================================
  // IMAGE SELECTION
  // ========================================

  function handleImageSelect(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.currentTarget.files?.[0];

    event.currentTarget.value = "";

    if (!file) return;

    setUploadError("");

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setUploadError(
        "Format foto harus JPG, PNG, atau WEBP."
      );
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setUploadError(
        "Ukuran foto maksimal 3 MB."
      );
      return;
    }

    setSelectedImage(file);
    setSelectedImagePreview(null);

    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === "string") {
        setSelectedImagePreview(reader.result);
      } else {
        setUploadError(
          "Tidak dapat menampilkan preview foto."
        );
      }
    };

    reader.onerror = () => {
      setUploadError(
        "Gagal membaca file foto. Coba pilih ulang."
      );
    };

    reader.readAsDataURL(file);
  }

  function clearSelectedImage() {
    setSelectedImage(null);
    setSelectedImagePreview(null);
    setUploadError("");
  }

  // ========================================
  // NORMAL TEXT CHAT
  // ========================================

  async function sendTextMessage() {
    const question = input.trim();

    if (!question || loading) return;

    const updatedMessages: Message[] = [
      ...messages,
      {
        role: "user",
        content: question,
      },
    ];

    setMessages(updatedMessages);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: question,
        }),
      });

      const data =
        (await response.json().catch(() => ({}))) as ChatApiResponse;

      if (!response.ok) {
        throw new Error(
          data.error || "Terjadi kesalahan."
        );
      }

      if (
        typeof data.reply !== "string" ||
        !data.reply.trim()
      ) {
        throw new Error(
          "AI tidak memberikan jawaban yang valid."
        );
      }

      const result = extractGraph(data.reply);

      setMessages([
        ...updatedMessages,
        {
          role: "assistant",
          content: result.content,
          graph: result.graph,
        },
      ]);

    } catch (error) {
      setMessages([
        ...updatedMessages,
        {
          role: "assistant",
          content:
            error instanceof Error
              ? error.message
              : "Tidak dapat terhubung ke AI.",
        },
      ]);

    } finally {
      setLoading(false);
    }
  }

  // ========================================
  // PHOTO SOLVER
  // ========================================

  async function sendPhotoMessage() {
    if (
      !selectedImage ||
      !selectedImagePreview ||
      loading
    ) {
      return;
    }

    const question =
      input.trim() ||
      "Tolong baca dan selesaikan soal matematika dari foto ini.";

    const updatedMessages: Message[] = [
      ...messages,
      {
        role: "user",
        content: question,
        image: selectedImagePreview,
      },
    ];

    setMessages(updatedMessages);
    setInput("");
    setLoading(true);
    setUploadError("");

    try {
      const formData = new FormData();

      formData.append("image", selectedImage);
      formData.append("prompt", question);

      const response = await fetch("/api/solve-image", {
        method: "POST",
        body: formData,
      });

      const data =
        (await response.json().catch(() => ({}))) as ChatApiResponse;

      if (!response.ok) {
        throw new Error(
          data.error || "Photo Solver mengalami kendala."
        );
      }

      if (
        typeof data.reply !== "string" ||
        !data.reply.trim()
      ) {
        throw new Error(
          "AI tidak memberikan hasil analisis."
        );
      }

      const result = extractGraph(data.reply);

      setMessages([
        ...updatedMessages,
        {
          role: "assistant",
          content: result.content,
          graph: result.graph,
        },
      ]);

    } catch (error) {
      setMessages([
        ...updatedMessages,
        {
          role: "assistant",
          content:
            error instanceof Error
              ? error.message
              : "Tidak dapat memproses foto.",
        },
      ]);

    } finally {
      setLoading(false);
      setSelectedImage(null);
      setSelectedImagePreview(null);
    }
  }

  // ========================================
  // SEND HANDLER
  // ========================================

  async function sendMessage() {
    if (loading) return;

    if (selectedImage) {
      await sendPhotoMessage();
      return;
    }

    await sendTextMessage();
  }

  // ========================================
  // NEW CHAT
  // ========================================

  function startNewChat() {
    if (loading) return;

    setMessages([]);
    setInput("");
    clearSelectedImage();
  }

  // ========================================
  // MAIN UI
  // ========================================

  return (
    <main className="min-h-screen bg-[#080B16] text-white">

      {/* SIDEBAR */}
      <aside className="fixed left-0 top-0 hidden h-screen w-64 border-r border-white/10 bg-[#0D1120] p-6 md:block">

        <h1 className="text-2xl font-bold text-violet-400">
          ✦ MathGen AI
        </h1>

        <p className="mt-2 text-xs text-gray-500">
          YOUR PERSONAL MATH TUTOR
        </p>

        <button
          type="button"
          onClick={startNewChat}
          disabled={loading}
          className="mt-10 w-full rounded-xl bg-violet-600 p-3 text-sm font-semibold transition hover:bg-violet-500 disabled:opacity-40"
        >
          + New Chat
        </button>

        <div className="mt-10 space-y-5 text-sm text-gray-400">

  <Link
    href="/"
    className="block transition hover:text-violet-400"
  >
    ⌂ Home
  </Link>

  <Link
    href="/history"
    className="block transition hover:text-violet-400"
  >
    ▤ Riwayat Chat
  </Link>

  <Link
    href="/quiz"
    className="block transition hover:text-violet-400"
  >
    ✎ AI Quiz
  </Link>

  <Link
    href="/settings"
    className="block transition hover:text-violet-400"
  >
    ⚙ Pengaturan
  </Link>

</div>

        <div className="absolute bottom-8 left-6 text-xs text-gray-500">
          MathGen AI v1.0
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <section className="min-h-screen md:ml-64">

        {/* HEADER */}
        <header className="flex items-center justify-between border-b border-white/10 p-5">

          <span className="font-semibold">
            MathGen AI
          </span>

          <span className="rounded-full bg-green-500/10 px-3 py-2 text-xs text-green-400">
            ● AI Assistant
          </span>

        </header>

        {/* CHAT AREA */}
        <div className="mx-auto max-w-3xl px-5 py-12 pb-64">

          {messages.length === 0 ? (

            /* WELCOME SCREEN */
            <div className="py-10 text-center">

              <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-600 text-3xl">
                ∑
              </div>

              <h2 className="text-3xl font-bold md:text-4xl">
                Belajar Matematika

                <span className="block text-violet-400">
                  Jadi Lebih Mudah.
                </span>
              </h2>

              <p className="mt-5 text-sm leading-7 text-gray-400">
                Tanyakan soal matematika SMP dan SMA.
                MathGen AI akan membantu menjelaskan
                setiap langkah penyelesaian.
              </p>

              {/* EDUCATION CARDS */}
              <div className="mt-12 grid grid-cols-2 gap-3">

                <button
                  type="button"
                  onClick={() =>
                    setInput(
                      "Bantu saya belajar matematika SMP"
                    )
                  }
                  className="rounded-2xl border border-white/10 bg-white/5 p-5 text-left transition hover:bg-white/10"
                >
                  <span className="text-2xl">📘</span>

                  <p className="mt-3 font-semibold">
                    Matematika SMP
                  </p>

                  <p className="mt-1 text-xs text-gray-400">
                    Kelas 7 - 9
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setInput(
                      "Bantu saya belajar matematika SMA"
                    )
                  }
                  className="rounded-2xl border border-white/10 bg-white/5 p-5 text-left transition hover:bg-white/10"
                >
                  <span className="text-2xl">📐</span>

                  <p className="mt-3 font-semibold">
                    Matematika SMA
                  </p>

                  <p className="mt-1 text-xs text-gray-400">
                    Kelas 10 - 12
                  </p>
                </button>

              </div>

            </div>

          ) : (

            /* CHAT MESSAGES VERIFIED */
            <div className="space-y-6">

              {messages.map((msg, index) => (

                <div
                  key={index}
                  className={`rounded-2xl p-5 ${
                    msg.role === "user"
                      ? "ml-6 bg-violet-700/80"
                      : "mr-2 border border-white/10 bg-[#111729]"
                  }`}
                >

                  <p className="mb-3 text-xs font-bold text-violet-300">
                    {msg.role === "user"
                      ? "KAMU"
                      : "✦ MATHGEN AI"}
                  </p>

                  {/* USER IMAGE */}
                  {msg.image && (
                    <div className="mb-4">
                      <img
                        src={msg.image}
                        alt="Foto soal yang diunggah"
                        className="max-h-72 w-auto max-w-full rounded-xl border border-white/10 object-contain"
                      />
                    </div>
                  )}

                  {msg.role === "assistant" ? (

                    <>

                      {/* MARKDOWN + KATEX */}
                      <div className="overflow-x-auto break-words text-sm leading-8">

                        <ReactMarkdown
                          remarkPlugins={[remarkMath]}
                          rehypePlugins={[rehypeKatex]}
                          components={{
                            p: ({ children }) => (
                              <p className="mb-3 last:mb-0">
                                {children}
                              </p>
                            ),

                            strong: ({ children }) => (
                              <strong className="font-bold text-white">
                                {children}
                              </strong>
                            ),

                            h1: ({ children }) => (
                              <h1 className="mb-3 mt-5 text-xl font-bold">
                                {children}
                              </h1>
                            ),

                            h2: ({ children }) => (
                              <h2 className="mb-3 mt-5 text-lg font-bold">
                                {children}
                              </h2>
                            ),

                            h3: ({ children }) => (
                              <h3 className="mb-2 mt-4 font-bold text-violet-300">
                                {children}
                              </h3>
                            ),

                            ul: ({ children }) => (
                              <ul className="mb-3 list-disc space-y-2 pl-6">
                                {children}
                              </ul>
                            ),

                            ol: ({ children }) => (
                              <ol className="mb-3 list-decimal space-y-2 pl-6">
                                {children}
                              </ol>
                            ),

                            li: ({ children }) => (
                              <li className="pl-1">
                                {children}
                              </li>
                            ),

                            blockquote: ({ children }) => (
                              <blockquote className="my-3 border-l-4 border-violet-500 pl-4 text-gray-300">
                                {children}
                              </blockquote>
                            ),

                            hr: () => (
                              <hr className="my-5 border-white/10" />
                            ),
                          }}
                        >
                          {msg.content}
                        </ReactMarkdown>

                      </div>

                      {/* GRAPH */}
                      {msg.graph && (
                        <MathGraph graph={msg.graph} />
                      )}

                    </>

                  ) : (

                    <div className="whitespace-pre-wrap break-words text-sm leading-8">
                      {msg.content}
                    </div>

                  )}

                </div>

              ))}

              {/* LOADING */}
              {loading && (
                <div className="animate-pulse rounded-xl border border-white/10 bg-[#111729] p-5 text-sm text-violet-300">
                  ✦ MathGen AI sedang menganalisis...
                </div>
              )}

            </div>

          )}

        </div>

        {/* INPUT AREA */}
        <div className="fixed bottom-0 left-0 right-0 border-t border-white/10 bg-[#080B16]/95 p-4 backdrop-blur md:left-64">

          <div className="mx-auto max-w-3xl rounded-2xl border border-white/10 bg-[#111729] p-3">

            {/* HIDDEN FILE INPUT */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={handleImageSelect}
              className="hidden"
              
            />

            {/* IMAGE PREVIEW */}
            {selectedImage && (
              <div className="mb-3 rounded-xl border border-violet-500/30 bg-violet-500/5 p-3">

                <div className="flex items-start gap-3">

                  {selectedImagePreview ? (
                    <img
                      src={selectedImagePreview}
                      alt="Preview foto soal"
                      className="h-24 w-24 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="flex h-24 w-24 items-center justify-center rounded-lg bg-white/5 text-xs text-gray-400">
                      Membaca foto...
                    </div>
                  )}

                  <div className="min-w-0 flex-1">

                    <p className="truncate text-sm font-semibold text-violet-300">
                      {selectedImage.name}
                    </p>

                    <p className="mt-1 text-xs text-gray-400">
                      {(selectedImage.size / 1024).toFixed(0)} KB
                    </p>

                    <p className="mt-2 text-xs text-green-400">
                      ✓ Foto siap dianalisis
                    </p>

                  </div>

                  <button
                    type="button"
                    onClick={clearSelectedImage}
                    disabled={loading}
                    className="rounded-lg px-3 py-1 text-sm text-red-300 transition hover:bg-red-500/10"
                  >
                    Hapus ✕
                  </button>

                </div>

              </div>
            )}

            {/* UPLOAD ERROR */}
            {uploadError && (
              <p className="mb-3 rounded-lg bg-red-500/10 p-3 text-xs text-red-300">
                {uploadError}
              </p>
            )}

            {/* TEXT INPUT */}
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey
                ) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder={
                selectedImage
                  ? "Tulis instruksi tambahan (opsional)..."
                  : "Masukkan soal matematika..."
              }
              disabled={loading}
              className="min-h-16 max-h-40 w-full resize-y bg-transparent p-3 text-sm outline-none placeholder:text-gray-500 disabled:opacity-50"
            />

            {/* BUTTONS */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">

              <div className="flex flex-wrap items-center gap-2">

                <button
                  type="button"
                  onClick={() =>
                    fileInputRef.current?.click()
                  }
                  disabled={loading}
                  className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-gray-300 transition hover:bg-white/10 disabled:opacity-40"
                >
                  📷 Upload Foto
                </button>

                <span className="text-xs text-gray-500">
                  ✨ AI Mathematics Assistant
                </span>

              </div>

              <button
                type="button"
                onClick={sendMessage}
                disabled={
                  loading ||
                  (!input.trim() && !selectedImage) ||
                  (Boolean(selectedImage) &&
                    !selectedImagePreview)
                }
                className="rounded-xl bg-violet-600 px-5 py-2 text-sm font-semibold transition hover:bg-violet-500 disabled:opacity-40"
              >
                {loading
                  ? "Menganalisis..."
                  : selectedImage
                    ? "🔍 Analisis Foto"
                    : "↑ Kirim"}
              </button>

            </div>

          </div>

          <p className="mt-2 text-center text-xs text-gray-600">
            MathGen AI dapat membuat kesalahan.
            Periksa kembali hasilnya.
          </p>

        </div>

      </section>

    </main>
  );
}