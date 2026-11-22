import type { Metadata } from "next";
import { Heebo } from "next/font/google";
import "./globals.css";

const heebo = Heebo({ subsets: ["hebrew", "latin"], variable: "--font-heebo", weight: ["300", "400", "500", "600", "700", "800"] });

export const metadata: Metadata = {
  title: "StudentNest AI — ניהול חיפוש דירה לסטודנטים",
  description: "CRM חכם לסטודנטים בבאר שבע: מעקב אחר דירות, שיחות עם בעלי דירות ומשימות.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl" className={`${heebo.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
