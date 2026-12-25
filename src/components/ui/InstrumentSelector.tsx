import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Volume2 } from 'lucide-react';
import {
  INSTRUMENTS,
  type InstrumentId,
  useCurrentInstrument,
  useAudioPlayer,
  setCurrentInstrument,
} from '../../hooks/useAudioPlayer';

const MotionDiv = motion.div as any;

interface InstrumentSelectorProps {
  compact?: boolean; // 紧凑模式只显示图标
}

export const InstrumentSelector = ({ compact = false }: InstrumentSelectorProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const selectedInstrument = useCurrentInstrument();
  const { playNote, isLoading: loading, notice, error } = useAudioPlayer();
  const dropdownRef = useRef<HTMLDivElement>(null);

  // 点击外部关闭
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 按类别分组乐器
  const instrumentsByCategory = Object.entries(INSTRUMENTS).reduce(
    (acc, [id, info]) => {
      if (!acc[info.category]) {
        acc[info.category] = [];
      }
      acc[info.category].push({ id: id as InstrumentId, ...info });
      return acc;
    },
    {} as Record<string, { id: InstrumentId; name: string; icon: string; category: string }[]>,
  );

  // A single preview loads only the selected note. A subsequent selection cancels it.
  function handleSelectInstrument(instrumentId: InstrumentId) {
    setCurrentInstrument(instrumentId);
    void playNote(261.63, 0.85, undefined, instrumentId);
  }

  const currentInstrument = INSTRUMENTS[selectedInstrument];

  return (
    <div
      ref={dropdownRef}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setIsOpen(false);
          dropdownRef.current?.querySelector('button')?.focus();
        }
      }}
    >
      {/* 触发按钮 */}
      <button
        aria-label={'乐器音色 · ' + currentInstrument.name}
        onClick={() => setIsOpen(!isOpen)}
        className={`
          flex items-center gap-2 px-3 py-2 rounded-xl border-2 border-dark 
          bg-white hover:bg-slate-50 transition-all shadow-neo-sm
          ${loading ? 'opacity-50' : ''}
        `}
        aria-expanded={isOpen}
      >
        <span className="text-lg">{currentInstrument.icon}</span>
        {!compact && (
          <>
            <span className="font-bold text-sm hidden sm:inline">{currentInstrument.name}</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </>
        )}
      </button>

      {/* 下拉菜单 */}
      <AnimatePresence>
        {isOpen && (
          <MotionDiv
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full mt-2 w-72 max-h-96 overflow-y-auto bg-white rounded-xl border-3 border-dark shadow-neo z-50"
          >
            {/* 标题 */}
            <div className="p-3 border-b-2 border-dark bg-slate-50 sticky top-0">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-primary" />
                <span className="font-black text-sm">选择乐器音色</span>
              </div>
              <p role="status" className="text-xs text-slate-600 mt-1">
                {loading
                  ? '正在加载音色…'
                  : error
                    ? '试听失败，请重试'
                    : notice
                      ? '音色暂不可用，已用基础音试听'
                      : '点击切换并试听，再点上方按钮收起'}
              </p>
            </div>

            {/* 乐器列表 */}
            <div className="p-2">
              {Object.entries(instrumentsByCategory).map(([category, instruments]) => (
                <div key={category} className="mb-2 last:mb-0">
                  <p className="text-xs font-bold text-slate-400 px-2 py-1">{category}</p>
                  <div className="space-y-1">
                    {instruments.map((instrument) => (
                      <button
                        key={instrument.id}
                        onClick={() => handleSelectInstrument(instrument.id)}
                        className={`
                          w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all text-left
                          ${
                            selectedInstrument === instrument.id
                              ? 'bg-primary/10 border-2 border-primary'
                              : 'hover:bg-slate-50 border-2 border-transparent'
                          }
                        `}
                      >
                        <span className="text-xl">{instrument.icon}</span>
                        <span className="font-bold text-sm flex-1">{instrument.name}</span>
                        {selectedInstrument === instrument.id && (
                          <span className="text-xs font-bold text-primary">当前</span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </MotionDiv>
        )}
      </AnimatePresence>
    </div>
  );
};
