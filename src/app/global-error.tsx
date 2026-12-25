"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          textAlign: "center",
          padding: "24px",
        }}
      >
        <h1 style={{ fontSize: 28, fontWeight: 600 }}>Something went wrong.</h1>
        <p style={{ marginTop: 12, color: "#384156" }}>
          Please refresh the page.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          style={{
            marginTop: 24,
            padding: "12px 24px",
            borderRadius: 999,
            background: "#2563eb",
            color: "#fff",
            border: "none",
            fontSize: 15,
            cursor: "pointer",
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
