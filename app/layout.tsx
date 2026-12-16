import type React from "react"
import type { Metadata } from "next"
import { GeistSans } from "geist/font/sans"
import { GeistMono } from "geist/font/mono"
import { Atkinson_Hyperlegible, Literata } from "next/font/google"
import "./globals.css"
import { Toaster } from "@/components/ui/toaster"
import ErrorBoundary from "./components/ErrorBoundary"
import { isFeatureOn } from "@/lib/features"
import { textSizeBootScript } from "@/lib/textSize"
import { lookBootScript } from "@/lib/look"

// Fonts for the new look: a book typeface for titles, a very legible one for everything else
const literata = Literata({ subsets: ["latin"], weight: ["400", "600"], style: ["normal", "italic"], variable: "--nl-serif", display: "swap" })
const atkinson = Atkinson_Hyperlegible({ subsets: ["latin"], weight: ["400", "700"], variable: "--nl-sans", display: "swap" })

export const metadata: Metadata = {
  title: "MyBookshelf",
  description: "Track your personal reading collection, discover new books, and manage your reading preferences",
  generator: "v0.app",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
}

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="en"
      className={isFeatureOn("newLook") ? `antialiased ${literata.variable} ${atkinson.variable}` : "antialiased"}
      suppressHydrationWarning
    >
      <head>
        <style>{`
html {
  font-family: ${GeistSans.style.fontFamily};
  --font-sans: ${GeistSans.variable};
  --font-mono: ${GeistMono.variable};
}
        `}</style>
        {isFeatureOn("largerButtonsAndText") && (
          <script dangerouslySetInnerHTML={{ __html: textSizeBootScript() }} />
        )}
        {isFeatureOn("newLook") && <script dangerouslySetInnerHTML={{ __html: lookBootScript() }} />}
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#ea580c" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="MyBookshelf" />
      </head>
      <body className="min-h-screen bg-gradient-to-br from-orange-50 to-orange-100">
        <ErrorBoundary>
          {children}
        </ErrorBoundary>
        <Toaster />
      </body>
    </html>
  )
}
