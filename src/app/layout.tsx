import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], variable: "--font-archivo" });

export const metadata: Metadata = {
  title: { default: "Tijdsregistratie", template: "%s · Tijdsregistratie" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#f4f6f5" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl-BE" className={archivo.variable}>
      <body>{children}</body>
    </html>
  );
}
