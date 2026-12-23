import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import ServiceWorkerRegister from "../components/ServiceWorkerRegister";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#090d16",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://lcoc-praiseteam-app.vercel.app"),
  title: {
    default: "LCOC Praise Team",
    template: "%s | LCOC Praise Team",
  },
  description:
    "Access worship setlists, chords, and team schedules for Church of Christ • Lambac.",
  appleWebApp: {
    capable: true,
    title: "LCOC Praise",
    statusBarStyle: "black-translucent",
  },
  openGraph: {
    title: "LCOC Praise Team",
    description:
      "Access worship setlists, chords, and team schedules for Church of Christ • Lambac.",
    url: "/",
    siteName: "LCOC Praise Team",
    locale: "en_PH",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "LCOC Praise Team",
    description:
      "Access worship setlists, chords, and team schedules for Church of Christ • Lambac.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}