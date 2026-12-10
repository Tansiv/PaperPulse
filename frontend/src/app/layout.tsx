import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PaperPulse - Document Intelligence System",
  description:
    "Automated multi-format document processing, OCR, AI extraction, validation, and semantic search.",
  icons: { icon: "/paperpulse-icon.png", apple: "/paperpulse-icon.png" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}

