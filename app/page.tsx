import type { Metadata } from 'next';
import KimonoObiLab from './components/KimonoObiLab';

export const metadata: Metadata = {
  title: '帯の設計｜色の実験室・ゴフクヤサン',
  description:
    '日本の伝統色114色と幾何学6柄（無地・縞・水玉・格子・ギンガム・市松）をミリ単位で組み合わせ、半幅帯・京袋帯を実寸比率でシミュレーションできるゴフクヤサンのカスタムラボ。',
};

export default function HomePage() {
  return (
    <KimonoObiLab
      defaultItemType="hanhaba"
      allowedItems={['hanhaba', 'kyobukuro']}
    />
  );
}
