import type { Metadata } from "next";
import { Jersey_15 } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { ReduxProvider } from "@/components/redux-provider";
import { WallpaperLayer } from "@/components/wallpaper-layer";

const jersey15 = Jersey_15({
  variable: "--font-jersey-15",
  weight: "400",
  subsets: ["latin", "latin-ext"],
});

/** JetBrains Mono (latin subset, variable weight 100–800): only for number elements (`font-number`). */
const jetbrainsMono = localFont({
  variable: "--font-jetbrains-mono",
  src: "./fonts/jetbrains-mono-latin-wght.woff2",
  weight: "100 800",
});

export const metadata: Metadata = {
  title: "OpenLens",
  description: "Personal work-monitoring dashboard for OpenProject",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`root-layout ${jersey15.variable} ${jetbrainsMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="root-layout__body min-h-full flex flex-col">
        <ReduxProvider>
          <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
            <WallpaperLayer />
            {children}
            <Toaster />
          </ThemeProvider>
        </ReduxProvider>
      </body>
    </html>
  );
}
