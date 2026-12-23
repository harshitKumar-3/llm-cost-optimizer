import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { getPublicSiteUrl } from "@/lib/site-url";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const siteUrl = getPublicSiteUrl();
const appTitle = "LLM Cost Optimizer | Workload Modeling & Spend Planning";
const appDescription =
  "Model monthly LLM token workloads, compare verified rate cards across six providers, and quantify prompt caching, batch processing, and model tier optimizations.";

export const metadata: Metadata = {
  metadataBase: siteUrl,
  applicationName: "LLM Cost Optimizer",
  title: {
    default: appTitle,
    template: "%s | LLM Cost Optimizer",
  },
  description: appDescription,
  keywords: [
    "LLM cost optimizer",
    "token pricing calculator",
    "AI spend optimization",
    "prompt caching savings",
    "OpenAI pricing",
    "Anthropic pricing",
    "Gemini pricing",
  ],
  openGraph: {
    type: "website",
    url: "/",
    siteName: "LLM Cost Optimizer",
    title: appTitle,
    description: appDescription,
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: appTitle,
    description: appDescription,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
