import type { Metadata } from "next";
import { JetBrains_Mono, Noto_Sans_SC, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap"
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap"
});

const notoSansSC = Noto_Sans_SC({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-cjk",
  display: "swap"
});

export const metadata: Metadata = {
  title: "赛前情报 | Football Prediction Agent",
  description: "面向中国用户的中英双语足球赛前情报与比赛预测工具 / Bilingual football pre-match intelligence and prediction tool"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-CN"
      className={`${plusJakartaSans.variable} ${jetBrainsMono.variable} ${notoSansSC.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
