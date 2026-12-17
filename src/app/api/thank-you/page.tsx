import { CheckCircle2 } from "lucide-react";

export default function ThankYouPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f5f2] px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl">
        <img
          src="/mvpm-logo.png"
          alt="MVPM Logo"
          className="mx-auto mb-6 h-12 w-auto object-contain"
        />
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-900">
          Thank You!
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          You have successfully checked out and exited your desk at{" "}
          <span className="font-semibold text-slate-900">VNL LIBRARY</span>.
        </p>
        <p className="mt-6 rounded-2xl bg-slate-50 px-4 py-3 text-xs text-slate-500">
          You can now close this browser tab. To occupy a seat again, scan the
          QR code on your desk.
        </p>
      </div>
    </main>
  );
}
