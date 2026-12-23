import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

import type { Metadata, Viewport } from "next";
import PWARegister from "@/components/PWARegister";
import { RESTAURANT_ADDRESS, RESTAURANT_HOURS, RESTAURANT_NAME } from "@/lib/branding";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#23683b",
};

export const metadata: Metadata = {
  title: `${RESTAURANT_NAME} | Ubicación, horario y reservas`,
  description: `Restaurante campestre en ${RESTAURANT_ADDRESS}. ${RESTAURANT_HOURS}`,
  manifest: "/manifest.json",
  applicationName: RESTAURANT_NAME,
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: RESTAURANT_NAME,
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/images/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/images/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/images/icon-192.png",
    apple: "/images/icon-192.png",
  },
};



export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-PE" className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} dark antialiased h-full`}>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <PWARegister />
        {children}
      </body>
    </html>
  );
}
