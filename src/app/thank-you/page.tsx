import { CheckCircle2 } from "lucide-react";
import { ExitRankCard } from "@/components/student/ExitRankCard";

export default function ThankYouPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#f6f5f2] px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm">
        <img
          src="/mvpm-emblem.png"
          alt="MVPM"
          className="mx-auto mb-3 h-12 w-12 object-contain"
        />
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900">
          Session Ended
        </h1>
        <p className="mt-1.5 text-xs text-slate-500">
          Your desk has been released. Thank you for studying at{" "}
          <strong>VNL Library</strong>.
        </p>

        <ExitRankCard />

        <p className="mt-5 text-[11px] text-slate-400">
          You may now close this tab. Scan any desk QR code to start a new session.
        </p>
      </div>
      <p className="mt-2 w-full max-w-md pr-1 text-right text-[11px] font-medium tracking-[0.14em] text-slate-400">
        -swarizz
      </p>
    </main>
  );
}