import type { Metadata } from 'next';
import KimonoObiLab from '../components/KimonoObiLab';

export const metadata: Metadata = {
  title: '帯の設計｜イロラボ・色の実験室・ゴフクヤサン',
  description:
    'イロラボ（色の実験室）で、日本の伝統色114色と幾何学7柄（無地・縞・水玉・格子・ギンガム・市松・千鳥格子）をミリ単位で組み合わせ、半幅帯・京袋帯を実寸比率でシミュレーションできます。',
};

export default function ObiPage() {
  return (
    <KimonoObiLab
      defaultItemType="hanhaba"
      allowedItems={['hanhaba', 'kyobukuro']}
    />
  );
}
