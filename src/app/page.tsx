import { QrCode } from "lucide-react";

export default function HomePage() {
  const libraryName = process.env.NEXT_PUBLIC_LIBRARY_NAME || "VNL LIBRARY";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f5f2] px-4 py-10">
      <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl">
        <img
          src="/mvpm-logo.png"
          alt="MVPM Logo"
          className="mx-auto mb-5 h-12 w-auto object-contain"
        />
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
          <QrCode className="h-8 w-8" />
        </div>
        <h1 className="mt-4 text-xl font-extrabold tracking-tight text-slate-900">
          {libraryName}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Please scan the QR code on your desk to check <strong>In</strong>,
          take a break, or <strong>Exit</strong>.
        </p>
      </div>
    </main>
  );
}
