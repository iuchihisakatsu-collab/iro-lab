import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: 'イロラボ｜色と柄の実験室・ゴフクヤサン',
  description:
    'イロラボ（色の実験室）は、日本の伝統色114色と幾何学7柄をミリ単位で組み合わせ、草履・帯揚げ・半襟・帯・着物を実寸比率でシミュレーションできるゴフクヤサンのカスタムラボです。',
};

export default function HomePage() {
  redirect('/zori');
}
