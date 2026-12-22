"use client";

/** The last fallback, when even the root layout failed: it has to bring its own <html>, and cannot rely on the site's styles. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="he" dir="rtl">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#faf8f3", color: "#1f2a24", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0 }}>
        <div style={{ textAlign: "center", padding: 24 }}>
          <h1 style={{ fontSize: 20 }}>משהו השתבש</h1>
          <p style={{ fontSize: 14 }}>הנתונים שלכם לא נפגעו. אפשר לנסות לטעון את העמוד שוב.</p>
          <button type="button" onClick={reset} style={{ marginTop: 12, padding: "10px 16px", borderRadius: 12, border: 0, background: "#1f4d3a", color: "#fff", fontSize: 14, cursor: "pointer" }}>לנסות שוב</button>
        </div>
      </body>
    </html>
  );
}
