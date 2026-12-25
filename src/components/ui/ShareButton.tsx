import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Share2, Copy, Check, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ShareButtonProps {
  title?: string;
  text?: string;
  url?: string;
  score?: number;
  mode?: string;
}

export const ShareButton: React.FC<ShareButtonProps> = ({
  title = 'Melody Challenger - 音高大师',
  text = '来挑战你的音乐耳朵！',
  url = 'https://www.melodychallenger.com',
  score,
  mode,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const operationRef = useRef(0);
  const titleId = useId();
  const shareText = score
    ? `🎵 我在「${mode || '音高大师'}」获得了 ${score} 分！来挑战我吧！`
    : text;

  const closeModal = useCallback(() => {
    operationRef.current += 1;
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    setShowModal(false);
    setCopied(false);
    setCopying(false);
    setCopyError(null);
  }, []);

  useEffect(() => () => {
    operationRef.current += 1;
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
  }, []);

  useEffect(() => {
    if (!showModal) return;
    const dialog = dialogRef.current;
    const trigger = triggerRef.current;
    dialog?.querySelector<HTMLButtonElement>('button')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal();
      }
      if (event.key !== 'Tab' || !dialog) return;
      const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      trigger?.focus();
    };
  }, [showModal, closeModal]);

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title, text: shareText, url });
        return;
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    setCopyError(null);
    setCopied(false);
    setShowModal(true);
  };

  const handleCopy = async () => {
    if (copying) return;
    const operation = ++operationRef.current;
    const fullText = `${shareText}\n${url}`;
    setCopying(true);
    setCopyError(null);
    setCopied(false);
    try {
      try {
        await navigator.clipboard.writeText(fullText);
      } catch {
        const textArea = document.createElement('textarea');
        textArea.value = fullText;
        textArea.setAttribute('aria-hidden', 'true');
        textArea.tabIndex = -1;
        textArea.style.position = 'fixed';
        textArea.style.left = '-9999px';
        document.body.appendChild(textArea);
        try {
          textArea.select();
          if (!document.execCommand('copy')) throw new Error('Copy was not accepted');
        } finally {
          textArea.remove();
          dialogRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
        }
      }
      if (operation !== operationRef.current) return;
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      if (operation === operationRef.current) setCopyError('复制失败，请手动选择上方链接。');
    } finally {
      if (operation === operationRef.current) setCopying(false);
    }
  };

  return (
    <>
      <motion.button
        ref={triggerRef}
        aria-label="分享"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={handleShare}
        className="flex items-center gap-2 bg-accent text-white border-3 border-dark px-4 py-2 rounded-full font-bold shadow-neo-sm hover:shadow-none hover:translate-x-[2px] hover:translate-y-[2px] transition-all"
      >
        <Share2 className="w-4 h-4" />
        <span className="hidden sm:inline">分享</span>
      </motion.button>
      {createPortal(
        <AnimatePresence>
          {showModal && (
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
              onClick={closeModal}
            >
              <motion.div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.9, opacity: 0, y: 20 }}
                onClick={(event) => event.stopPropagation()}
                className="bg-white border-3 border-dark rounded-2xl shadow-neo p-6 w-full max-w-sm relative max-h-[90vh] overflow-y-auto"
              >
                <button aria-label="关闭分享" onClick={closeModal} className="absolute top-3 right-3 p-2 hover:bg-slate-100 rounded-full transition-colors">
                  <X className="w-5 h-5" />
                </button>
                <h3 id={titleId} className="text-xl font-black mb-4">分享给朋友</h3>
                <div className="bg-slate-50 border-2 border-slate-200 rounded-xl p-4 mb-4">
                  <p className="font-bold text-sm mb-2">{shareText}</p>
                  <p className="text-xs text-primary break-all select-text">{url}</p>
                </div>
                {copyError && <p role="alert" className="mb-3 text-sm font-bold text-red-700">{copyError}</p>}
                <button
                  onClick={handleCopy}
                  aria-label={copying ? '正在复制…' : copied ? '已复制！' : '复制链接'}
                  disabled={copying}
                  className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold border-3 border-dark transition-all ${copied ? 'bg-secondary text-white' : 'bg-white hover:bg-slate-50'}`}
                >
                  {copied ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
                  <span role="status">{copying ? '正在复制…' : copied ? '已复制！' : '复制链接'}</span>
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>, document.body,
      )}
    </>
  );
};
