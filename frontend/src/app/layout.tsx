import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI JobPilot Pro",
  description: "AI-powered job search, resume optimization & application automation.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
