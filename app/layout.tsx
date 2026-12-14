import type { Metadata } from "next";
import "./globals.css";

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
      style={
        {
          "--font-sans": '"Plus Jakarta Sans"',
          "--font-mono": '"JetBrains Mono"',
          "--font-cjk": '"Noto Sans SC"'
        } as React.CSSProperties
      }
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Noto+Sans+SC:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
