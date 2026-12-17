import type { Metadata } from 'next';
import AccessoryLab from '../components/AccessoryLab';

export const metadata: Metadata = {
  title: '半襟の設計｜色の実験室｜ゴフクヤサン',
  description:
    '日本の伝統色114色と6種の幾何学パターンをミリ単位で組み合わせ、自分だけの半襟を設計できるゴフクヤサンのカスタムシミュレーター。',
};

export default function HaneriPage() {
  return <AccessoryLab itemType="haneri" />;
}
