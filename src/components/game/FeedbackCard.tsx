import { CheckCircle2, Headphones, Lightbulb, Volume2 } from 'lucide-react';

interface FeedbackCardProps {
  isCorrect: boolean;
  userAnswer: string;
  correctAnswer: string;
  tip?: string;
  mnemonic?: string;
  characteristic?: string;
  onPlayCorrect?: () => void | Promise<void>;
  onPlayUser?: () => void | Promise<void>;
  playbackBusy?: boolean;
  className?: string;
}

export const FeedbackCard = ({
  isCorrect,
  userAnswer,
  correctAnswer,
  tip,
  mnemonic,
  characteristic,
  onPlayCorrect,
  onPlayUser,
  playbackBusy = false,
  className = '',
}: FeedbackCardProps) => (
  <section
    aria-live="polite"
    className={`rounded-[22px] border p-5 ${isCorrect ? 'border-emerald-100 bg-emerald-50/70' : 'border-[#e5def7] bg-white'} ${className}`}
  >
    <div className="flex items-center gap-2.5">
      <CheckCircle2 size={20} className={isCorrect ? 'text-emerald-600' : 'text-[#6845e6]'} />
      <h2 className="font-extrabold text-[#201e39]">{isCorrect ? '听辨正确' : '对照着再听一次'}</h2>
    </div>
    {!isCorrect && (
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="min-w-0 rounded-2xl bg-[#f7f5fc] p-3.5">
          <p className="mb-1 text-xs font-semibold text-[#8c839c]">你的选择</p>
          <p className="break-words font-bold text-[#655b77]">{userAnswer}</p>
        </div>
        <div className="min-w-0 rounded-2xl bg-[#eee8ff] p-3.5">
          <p className="mb-1 text-xs font-semibold text-[#8a75b2]">正确答案</p>
          <p className="break-words font-bold text-[#6845e6]">{correctAnswer}</p>
        </div>
      </div>
    )}
    {isCorrect && <p className="mt-2 text-sm font-semibold text-emerald-800">{correctAnswer}</p>}
    {(tip || mnemonic || characteristic) && (
      <div className="mt-4 flex gap-2 text-sm leading-6 text-[#766b89]">
        <Lightbulb size={17} className="mt-1 shrink-0 text-[#9173dc]" />
        <p>{tip || characteristic || mnemonic}</p>
      </div>
    )}
    {(onPlayCorrect || onPlayUser) && (
      <div className="mt-4 flex flex-wrap gap-2.5">
        {onPlayUser && (
          <button
            disabled={playbackBusy}
            className="inline-flex items-center gap-2 rounded-xl border border-[#e6e0f1] bg-white px-3 py-2.5 text-sm font-bold text-[#766b89] disabled:opacity-40"
            onClick={() => void onPlayUser()}
          >
            <Headphones size={16} />
            听我的选择
          </button>
        )}
        {onPlayCorrect && (
          <button
            disabled={playbackBusy}
            className="inline-flex items-center gap-2 rounded-xl bg-[#6845e6] px-3 py-2.5 text-sm font-bold text-white disabled:opacity-40"
            onClick={() => void onPlayCorrect()}
          >
            <Volume2 size={16} />
            重听正确答案
          </button>
        )}
      </div>
    )}
  </section>
);
