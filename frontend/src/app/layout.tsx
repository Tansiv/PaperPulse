import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AuthGate } from "@/components/auth-gate";

const bodyFont = Inter({ subsets: ["latin"], variable: "--font-ui", display: "swap" });
const codeFont = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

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
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `(()=>{try{const t=localStorage.getItem("paperpulse-theme");document.documentElement.dataset.theme=t==="light"?"light":"dark"}catch(e){document.documentElement.dataset.theme="dark"}})()` }} />
      </head>
      <body className={`${bodyFont.variable} ${codeFont.variable} min-h-screen antialiased`}><AuthGate>{children}</AuthGate></body>
    </html>
  );
}

