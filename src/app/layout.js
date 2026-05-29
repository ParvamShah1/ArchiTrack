import { Geist, Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import { themeInitScript } from "@/components/theme-provider";
import ServiceWorkerRegister from "./components/sw-register";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

export const metadata = {
  title: "ArchiTrack",
  description: "Inventory, challans, customers, payments and sales reports — everything a plywood business needs, in one powerful app.",
  icons: {
    icon: [
      { url: '/architrack-icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/architrack-icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/architrack-icon-192.png',
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    title: 'ArchiTrack',
    statusBarStyle: 'black-translucent',
    startupImage: ['/apple-touch-icon.png'],
  },
};

export const viewport = {
  themeColor: '#131315',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${inter.variable} antialiased`}
      >
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
