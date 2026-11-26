import Link from "next/link";

export default function HistoryPage() {
  return (
    <main className="min-h-screen bg-[#080B16] p-8 text-white">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/"
          className="text-sm text-violet-400 hover:text-violet-300"
        >
          ← Kembali ke Home
        </Link>

        <h1 className="mt-8 text-3xl font-bold">
          Riwayat Chat
        </h1>

        <p className="mt-3 text-gray-400">
          Riwayat percakapan MathGen AI.
        </p>

        <div className="mt-8 rounded-2xl border border-white/10 bg-[#111729] p-8 text-center">
          <div className="text-4xl">💬</div>

          <h2 className="mt-4 text-lg font-semibold">
            Riwayat Chat Belum Tersedia
          </h2>

          <p className="mt-2 text-sm text-gray-400">
            Fitur penyimpanan percakapan sedang dalam pengembangan.
          </p>
        </div>
      </div>
    </main>
  );
}