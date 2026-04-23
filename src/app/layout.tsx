import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lovable Core — AI App Generator",
  description:
    "Generate full-stack apps and websites from a single prompt. Chat, edit, preview live.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
