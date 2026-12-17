import type { Metadata } from 'next';
import AccessoryLab from '../components/AccessoryLab';

export const metadata: Metadata = {
  title: '帯揚げの設計｜色の実験室｜ゴフクヤサン',
  description:
    '日本の伝統色114色と6種の幾何学パターンをミリ単位で組み合わせ、コーディネートに合わせた帯揚げを設計できるゴフクヤサンのカスタムシミュレーター。',
};

export default function ObiagePage() {
  return <AccessoryLab itemType="obiage" />;
}
