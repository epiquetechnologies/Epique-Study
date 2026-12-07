import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Check, Copy, Highlighter, PenTool, Volume2, VolumeX } from 'lucide-react';
import type { HighlightColor } from '../types/study';

interface MarkdownMathProps {
  content: string;
  animateReveal?: boolean;
  editorialSerif?: boolean;
  isSpeaking?: boolean;
  onSpeak?: () => void;
  onHighlight?: (excerpt: string, color: HighlightColor) => void;
  onSendToBoard?: (text: string) => void;
}

export const MarkdownMath: React.FC<MarkdownMathProps> = ({
  content,
  animateReveal = false,
  editorialSerif = false,
  isSpeaking = false,
  onSpeak,
  onHighlight,
  onSendToBoard,
}) => {
  const [visibleWords, setVisibleWords] = useState<number>(() =>
    animateReveal ? 1 : Number.MAX_SAFE_INTEGER,
  );
  const [copied, setCopied] = useState(false);
  const [selectionText, setSelectionText] = useState('');
  const [highlightSaved, setHighlightSaved] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const tokens = useMemo(() => content.split(/(\s+)/), [content]);

  useEffect(() => {
    if (!animateReveal) {
      setVisibleWords(Number.MAX_SAFE_INTEGER);
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setVisibleWords(Number.MAX_SAFE_INTEGER);
      return;
    }

    setVisibleWords(2);
    const interval = window.setInterval(() => {
      setVisibleWords((prev) => {
        if (prev >= tokens.length) {
          window.clearInterval(interval);
          return Number.MAX_SAFE_INTEGER;
        }
        return prev + 3;
      });
    }, 22);

    return () => window.clearInterval(interval);
  }, [animateReveal, tokens.length]);

  const displayedText =
    visibleWords >= tokens.length ? content : tokens.slice(0, visibleWords).join('');

  const handleMouseUp = () => {
    const sel = window.getSelection();
    const txt = sel?.toString().trim() ?? '';
    if (
      txt.length >= 6 &&
      containerRef.current &&
      sel?.anchorNode &&
      containerRef.current.contains(sel.anchorNode)
    ) {
      setSelectionText(txt.slice(0, 600));
    } else {
      setSelectionText('');
    }
  };

  const handleCopy = async (textToCopy: string) => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard blocked
    }
  };

  const triggerHighlight = (excerpt: string, color: HighlightColor = 'cobalt') => {
    if (!onHighlight || !excerpt.trim()) return;
    onHighlight(excerpt.trim(), color);
    setHighlightSaved(true);
    setSelectionText('');
    window.getSelection()?.removeAllRanges();
    window.setTimeout(() => setHighlightSaved(false), 1800);
  };

  return (
    <div ref={containerRef} onMouseUp={handleMouseUp} className="group relative">
      {selectionText && (
        <div className="mb-2 inline-flex flex-wrap items-center gap-1.5 rounded-full bg-white dark:bg-[#1E1E24] px-2.5 py-1 shadow-lg">
          <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 px-1.5">
            Selection:
          </span>
          <button
            type="button"
            onClick={() => triggerHighlight(selectionText, 'amber')}
            className="rounded-full px-2.5 py-1 text-xs font-medium bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 hover:opacity-90"
          >
            Highlight
          </button>
          <button
            type="button"
            onClick={() => handleCopy(selectionText)}
            className="rounded-full px-2.5 py-1 text-xs font-medium bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200 hover:opacity-90"
          >
            Copy
          </button>
          {onSendToBoard && (
            <button
              type="button"
              onClick={() => {
                onSendToBoard(selectionText);
                setSelectionText('');
              }}
              className="rounded-full px-2.5 py-1 text-xs font-medium bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D] hover:opacity-90"
            >
              Pin to Board
            </button>
          )}
        </div>
      )}

      <div
        className={`prose prose-neutral dark:prose-invert max-w-none text-[14.5px] sm:text-[15px] leading-[1.68] ${
          editorialSerif ? 'font-serif-prose' : ''
        } [&_h3]:text-[15px] [&_h3]:font-bold [&_h3]:mt-2.5 [&_h3]:mb-1.5 [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_code]:font-code-mono [&_code]:text-[13px] [&_code]:bg-white/80 [&_code]:dark:bg-neutral-900 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded-md [&_pre]:overflow-x-auto [&_pre]:rounded-2xl [&_pre]:p-3 [&_pre]:bg-[#141416] [&_pre]:text-neutral-100 [&_table]:w-full [&_table]:text-xs [&_th]:text-left [&_th]:py-1.5 [&_td]:py-1.5`}
      >
        <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
          {displayedText}
        </ReactMarkdown>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 pt-2">
        {onSpeak && (
          <button
            type="button"
            onClick={onSpeak}
            aria-label={isSpeaking ? 'Stop reading message aloud' : 'Read message aloud'}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-[#24242B] shadow-[0_1px_4px_rgba(0,0,0,0.04)] hover:opacity-85 transition-opacity"
          >
            {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            {isSpeaking ? 'Stop' : 'Listen'}
          </button>
        )}
        <button
          type="button"
          onClick={() => handleCopy(content)}
          aria-label="Copy message text"
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-[#24242B] shadow-[0_1px_4px_rgba(0,0,0,0.04)] hover:opacity-85 transition-opacity"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
        {onHighlight && (
          <button
            type="button"
            onClick={() => {
              const firstSentence =
                content.replace(/[#*`$>]/g, '').split(/(?<=[.!?])\s+/)[0] || content.slice(0, 180);
              triggerHighlight(firstSentence.slice(0, 260), 'cobalt');
            }}
            aria-label="Highlight key takeaway"
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-[#24242B] shadow-[0_1px_4px_rgba(0,0,0,0.04)] hover:opacity-85 transition-opacity"
          >
            <Highlighter className="w-3.5 h-3.5" />
            {highlightSaved ? 'Highlighted' : 'Highlight'}
          </button>
        )}
        {onSendToBoard && (
          <button
            type="button"
            onClick={() => {
              const snippet = content.replace(/[#*`>]/g, '').slice(0, 120);
              onSendToBoard(snippet);
            }}
            aria-label="Send snippet to whiteboard"
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-[#24242B] shadow-[0_1px_4px_rgba(0,0,0,0.04)] hover:opacity-85 transition-opacity"
          >
            <PenTool className="w-3.5 h-3.5" />
            Pin to Board
          </button>
        )}
      </div>
    </div>
  );
};
