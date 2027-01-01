import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nói Tiếng Việt",
  description: "Vietnamese conversation practice partner",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="antialiased">{children}</body>
    </html>
  );
}
