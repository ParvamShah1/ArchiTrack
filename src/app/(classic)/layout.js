import { Geist, Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import { themeInitScript } from "@/lib/theme-init";
import ServiceWorkerRegister from "@/app/components/sw-register";
import AppUpdater from "@/app/components/app-updater";
import { Analytics } from "@vercel/analytics/next";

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
    // iOS doesn't auto-generate splash screens (unlike Android). One image per
    // device size, picked via media query. Covers the main iPhone tiers; other
    // devices fall back to a blank dark screen (theme_color from manifest).
    startupImage: [
      {
        url: '/splash/iphone-portrait-750x1334.png',
        media: '(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)',
      },
      {
        url: '/splash/iphone-portrait-1170x2532.png',
        media: '(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)',
      },
      {
        url: '/splash/iphone-portrait-1290x2796.png',
        media: '(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)',
      },
    ],
  },
};

export const viewport = {
  // viewport-fit=cover makes env(safe-area-inset-*) report real values on
  // notched phones — required for the safe-area padding on sticky bars.
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FAFAFA' },
    { media: '(prefers-color-scheme: dark)', color: '#131315' },
  ],
};

// Marks requests these pages make as coming from the old design, so a save
// returns to it even if another tab has switched since (see middleware.js).
const markOldUi = `(function(){var f=window.fetch;window.fetch=function(i,o){try{var u=new URL(typeof i==='string'||i instanceof URL?i:i.url,location.href);if(u.origin===location.origin){o=Object.assign({},o);o.headers=new Headers(o.headers||(i instanceof Request?i.headers:undefined));o.headers.set('x-ui','old')}}catch(e){}return f.call(this,i,o)}})()`

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script dangerouslySetInnerHTML={{ __html: markOldUi }} />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${inter.variable} antialiased`}
      >
        {children}
        <ServiceWorkerRegister />
        <AppUpdater />
        <Analytics />
      </body>
    </html>
  );
}
