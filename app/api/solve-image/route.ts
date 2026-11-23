import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

const apiKey = process.env.GEMINI_API_KEY;

const ai = new GoogleGenAI({
  apiKey: apiKey,
});

const MAX_IMAGE_SIZE = 3 * 1024 * 1024;

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const PHOTO_SOLVER_PROMPT = `
Kamu adalah MathGen AI Photo Solver,
guru matematika profesional untuk siswa
SMP dan SMA Indonesia.

TUGAS UTAMA:
Membaca gambar soal matematika yang
dikirimkan siswa, memahami soal, kemudian
memberikan penyelesaian secara lengkap.

TAHAP ANALISIS:

1. Periksa gambar dan identifikasi soal.
2. Baca angka, simbol, rumus, dan diagram.
3. Tuliskan kembali soal yang berhasil dibaca.
4. Identifikasi informasi yang diketahui.
5. Identifikasi apa yang ditanyakan.
6. Tentukan konsep dan rumus matematika.
7. Selesaikan langkah demi langkah.
8. Periksa kembali hasil perhitungan.
9. Berikan jawaban akhir.

ATURAN PENTING:

- Gunakan bahasa Indonesia yang mudah dipahami.
- Sesuaikan penjelasan untuk SMP atau SMA.
- Jangan langsung memberikan jawaban akhir.
- Jelaskan alasan setiap langkah.
- Gunakan notasi matematika yang benar.
- Gunakan Markdown untuk judul, daftar,
  dan tulisan tebal.
- Gunakan $...$ untuk rumus matematika
  inline dan $$...$$ untuk rumus terpisah.
- Jangan mengarang angka atau simbol
  yang tidak terbaca pada gambar.
- Jika gambar buram, miring, terpotong,
  atau tidak jelas, beritahu siswa.
- Jika ada beberapa soal dalam satu gambar,
  sebutkan nomor soal yang sedang dibahas.
- Jika diagram tidak memiliki ukuran yang jelas,
  jangan mengasumsikan ukurannya.

FORMAT JAWABAN:

## 📷 Soal yang terdeteksi
Tuliskan soal sesuai isi gambar.

## 📚 Konsep
Jelaskan materi matematika yang digunakan.

## 📝 Informasi yang diketahui
Tuliskan informasi penting.

## 🔍 Penyelesaian
Jelaskan setiap tahap secara berurutan.

## ✅ Jawaban akhir
Berikan hasil yang jelas.

## 💡 Tips belajar
Berikan tips singkat agar siswa memahami konsep.

Jika gambar tidak dapat dibaca,
jangan memaksakan penyelesaian.
Minta siswa mengunggah foto yang lebih jelas.
`;

export async function POST(request: Request) {
  try {
    if (!apiKey) {
      return NextResponse.json(
        { error: "Gemini API Key belum dikonfigurasi." },
        { status: 500 }
      );
    }

    const formData = await request.formData();

    const image = formData.get("image");
    const userPrompt = formData.get("prompt");

    if (!(image instanceof File)) {
      return NextResponse.json(
        { error: "Silakan unggah foto soal terlebih dahulu." },
        { status: 400 }
      );
    }

    if (!ALLOWED_TYPES.includes(image.type)) {
      return NextResponse.json(
        {
          error:
            "Format gambar harus JPG, PNG, atau WEBP.",
        },
        { status: 400 }
      );
    }

    if (image.size === 0) {
      return NextResponse.json(
        { error: "File gambar kosong." },
        { status: 400 }
      );
    }

    if (image.size > MAX_IMAGE_SIZE) {
      return NextResponse.json(
        {
          error:
            "Ukuran gambar maksimal 3 MB. Kompres foto atau pilih gambar yang lebih kecil.",
        },
        { status: 413 }
      );
    }

    const imageBuffer = Buffer.from(
      await image.arrayBuffer()
    );

    const imageBase64 = imageBuffer.toString("base64");

    const extraPrompt =
      typeof userPrompt === "string"
        ? userPrompt.trim().slice(0, 1000)
        : "";

    const finalPrompt = extraPrompt
      ? `Pertanyaan atau instruksi siswa: ${extraPrompt}

Analisis dan selesaikan soal pada gambar sesuai instruksi sistem.`
      : `Tolong baca dan selesaikan soal matematika
pada gambar ini secara lengkap dan bertahap.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",

      contents: [
        {
          inlineData: {
            mimeType: image.type,
            data: imageBase64,
          },
        },
        {
          text: finalPrompt,
        },
      ],

      config: {
  systemInstruction: PHOTO_SOLVER_PROMPT,
  temperature: 0.2,

  httpOptions: {
    retryOptions: {
      attempts: 3,
      initialDelay: 1,
      maxDelay: 4,
      expBase: 2,
      jitter: 1,
    },
  },
},
    });

    const reply = response.text;

    if (!reply || !reply.trim()) {
      return NextResponse.json(
        {
          error:
            "AI belum dapat membaca gambar tersebut. Coba foto ulang dengan lebih jelas.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      reply: reply,
    });

  } catch (error) {
  console.error("Photo Solver error:", error);

  const apiStatus =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
      ? error.status
      : 500;

  if (apiStatus === 503) {
    return NextResponse.json(
      {
        error:
          "Layanan AI sedang ramai. Tunggu sebentar lalu coba unggah foto kembali.",
      },
      { status: 503 }
    );
  }

  if (apiStatus === 429) {
    return NextResponse.json(
      {
        error:
          "Batas penggunaan AI sedang tercapai. Coba kembali nanti.",
      },
      { status: 429 }
    );
  }

  return NextResponse.json(
    {
      error:
        "Photo Solver mengalami kendala. Silakan coba lagi.",
    },
    { status: 500 }
  );
}
}