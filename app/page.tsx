import type { Metadata } from 'next';
import KimonoObiLab from './components/KimonoObiLab';

export const metadata: Metadata = {
  title: 'イロラボ｜色と柄の実験室・ゴフクヤサン',
  description:
    'イロラボ（色の実験室）は、日本の伝統色114色と幾何学7柄（無地・縞・水玉・格子・ギンガム・市松・千鳥格子）をミリ単位で組み合わせ、帯・着物・和装小物を実寸比率でシミュレーションできるゴフクヤサンのカスタムラボです。',
};

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col">
      <div className="bg-neutral-950 text-white border-b border-neutral-800">
        <div className="w-full max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-1.5 flex items-center justify-between gap-2 text-[10px] tracking-[0.16em]">
          <span className="font-semibold">イロラボ ／ 色の実験室</span>
          <span className="font-mono text-neutral-400 hidden sm:inline">
            IRO-LAB BY GOFUKUYASAN
          </span>
        </div>
      </div>
      <KimonoObiLab
        defaultItemType="hanhaba"
        allowedItems={['hanhaba', 'kyobukuro']}
      />
    </div>
  );
}
