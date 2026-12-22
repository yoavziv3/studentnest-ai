"use client";
import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";

/** Shown instead of a page that failed to render. The data is not affected: trying again loads the page afresh. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="grid min-h-[70vh] place-items-center px-4">
      <div className="card w-full max-w-md p-8 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-700"><TriangleAlert size={28} /></span>
        <h1 className="mt-4 text-xl font-bold text-ink-900">משהו השתבש בטעינת העמוד</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-700">הנתונים שלכם לא נפגעו. אפשר לנסות שוב, ואם זה חוזר, לחזור לסקירה הכללית.</p>
        {error.digest && <p className="ltr mt-2 text-[11px] text-ink-500">קוד שגיאה: {error.digest}</p>}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={reset} className="inline-flex h-10 items-center rounded-xl bg-forest-800 px-4 text-sm font-medium text-white hover:bg-forest-700">לנסות שוב</button>
          {/* a full page load on purpose: after a failed render the app's client state should not be carried along */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" className="inline-flex h-10 items-center rounded-xl bg-forest-100 px-4 text-sm font-medium text-forest-800 hover:bg-forest-200">לסקירה הכללית</a>
        </div>
      </div>
    </main>
  );
}
