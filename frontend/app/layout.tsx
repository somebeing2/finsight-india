import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FinSight India — Financial Research Assistant",
  description:
    "AI-powered financial research assistant for Indian annual reports and RBI circulars",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
