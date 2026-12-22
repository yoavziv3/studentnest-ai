import Link from "next/link";
import { Compass } from "lucide-react";

export const metadata = { title: "העמוד לא נמצא · StudentNest AI" };

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-ivory-50 px-4">
      <div className="card w-full max-w-md p-8 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-forest-100 text-forest-700"><Compass size={28} /></span>
        <p className="ltr mt-4 text-sm font-semibold text-ink-500">404</p>
        <h1 className="mt-1 text-xl font-bold text-ink-900">העמוד לא נמצא</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-700">ייתכן שהכתובת שגויה, או שהדירה נמחקה מהמעקב.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link prefetch={false} href="/" className="inline-flex h-10 items-center rounded-xl bg-forest-800 px-4 text-sm font-medium text-white hover:bg-forest-700">לסקירה הכללית</Link>
          <Link prefetch={false} href="/apartments" className="inline-flex h-10 items-center rounded-xl bg-forest-100 px-4 text-sm font-medium text-forest-800 hover:bg-forest-200">לדירות שלי</Link>
        </div>
      </div>
    </main>
  );
}
