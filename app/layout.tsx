import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '色の実験室｜ゴフクヤサン',
  description:
    '日本の伝統色114色と6種の幾何学パターンをミリ単位で組み合わせる、ゴフクヤサンのカスタムシミュレーター。着物・半幅帯・京袋帯・草履・半襟・帯揚げに対応。',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <body className="min-h-screen bg-[#f6f1e6] text-[#26211c] antialiased">
        {children}
      </body>
    </html>
  );
}
