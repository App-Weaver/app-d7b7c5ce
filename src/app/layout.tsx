import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { UpdateNotice } from "@/components/update-notice";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "QuillCraft — Paper-Quilled Greeting Cards",
  description:
    "Roll, pinch, and align colorful paper strips to craft 2.5D paper-quilled greeting cards across 40 themed blueprints, a Daily Challenge, and a Freeform Studio.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "QuillCraft",
  },
};

export const viewport: Viewport = {
  themeColor: "#B45309",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-[#F4EDE1] text-[#2A211B]">
        {children}
        <UpdateNotice />
        <Analytics />
      </body>
    </html>
  );
}
