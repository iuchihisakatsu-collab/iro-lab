import type { Metadata } from 'next';
import KimonoObiLab from '../components/KimonoObiLab';

export const metadata: Metadata = {
  title: '着物・帯の設計｜色の実験室｜ゴフクヤサン',
  description:
    '日本の伝統色114色と幾何学6柄、持ち込み画像を使って着物（幅38cm）・京袋帯（幅34cm）・半幅帯（幅18cm）を実寸比率でシミュレーションできます。',
};

export default function KimonoPage() {
  return <KimonoObiLab defaultItemType="kimono" />;
}
