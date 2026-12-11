import type { Metadata } from "next";
import { DM_Sans, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const bodyFont = DM_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const headingFont = Space_Grotesk({ subsets: ["latin"], variable: "--font-heading", display: "swap" });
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
    <html lang="en">
      <body className={`${bodyFont.variable} ${headingFont.variable} ${codeFont.variable} min-h-screen antialiased`}>{children}</body>
    </html>
  );
}

