import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Daybreak — A little less noise",
  description:
    "Your feeds, events, and agents. One considered morning briefing.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
