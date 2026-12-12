import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Code2,
  Columns2,
  Copy,
  GitCommitHorizontal,
  HelpCircle,
  Layers,
  LayoutList,
  Lightbulb,
  ListOrdered,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Send,
  Sliders,
  Sparkles,
  Terminal,
  Wand2,
  XCircle,
} from 'lucide-react';
import type {
  CodeRunnerWidget,
  CustomThemeWidget,
  DynamicUiTrigger,
  DynamicUiWidget,
  MultipleChoiceWidget,
  QuizTestWidget,
  SelectBlankWidget,
  SortOrderWidget,
  StructuredBreakdownWidget,
  StudyWidget,
  WidgetThemeAccent,
} from '../types/study';
import { runStudyCode, type CodeRunResult } from '../utils/codeSandbox';
import { formatStudyCode, renderHighlightedCode } from '../utils/codeSyntax';
import { normalizeLatexDelimiters, stripLatexToReadableText } from '../utils/latexUtils';
import { evaluateSafeCondition, evaluateSafeExpression } from '../utils/safeExpr';

export interface DynamicUiCallbackPayload {
  widgetId: string;
  widgetTitle: string;
  triggerId: string;
  instruction: string;
  state: Record<string, string | number | boolean>;
}

interface InteractiveStudyWidgetsProps {
  widgets: StudyWidget[];
  subject?: string;
  onWidgetSolved?: (widgetId: string) => void;
  onDynamicUiEvent?: (payload: DynamicUiCallbackPayload) => void;
}

const NEUTRAL_WIDGET_THEME = {
  cardRing: 'border border-black/[0.06] dark:border-white/[0.08]',
  headerTint: 'text-neutral-600 dark:text-neutral-300',
  softPanel: 'bg-[#F6F6F8] dark:bg-[#202026]',
  badgeCls: 'bg-[#F4F4F6] text-neutral-700 dark:bg-[#222229] dark:text-neutral-300',
  buttonCls: 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]',
  barFillCls: 'bg-neutral-900 dark:bg-white',
};

const ACCENT_THEMES: Record<WidgetThemeAccent, typeof NEUTRAL_WIDGET_THEME> = {
  emerald: NEUTRAL_WIDGET_THEME,
  cobalt: NEUTRAL_WIDGET_THEME,
  amber: NEUTRAL_WIDGET_THEME,
  rose: NEUTRAL_WIDGET_THEME,
  violet: NEUTRAL_WIDGET_THEME,
  teal: NEUTRAL_WIDGET_THEME,
  slate: NEUTRAL_WIDGET_THEME,
};

function resolveAccentTheme(accent?: WidgetThemeAccent, _subject?: string) {
  if (accent && ACCENT_THEMES[accent]) return ACCENT_THEMES[accent];
  return NEUTRAL_WIDGET_THEME;
}

export const InlineMathText: React.FC<{ text: string }> = ({ text }) => {
  const normalized = useMemo(() => normalizeLatexDelimiters(text), [text]);

  const needsRichParse = /[$\\*_`[\]]/.test(normalized);
  if (!needsRichParse) {
    return <>{normalized}</>;
  }

  return (
    <ReactMarkdown
      remarkPlugins={[[remarkGfm, { singleTilde: false }], remarkMath]}
      rehypePlugins={[rehypeKatex]}
      components={{
        p: ({ children }) => <span>{children}</span>,
        a: ({ href, children }) => {
          if (href && /^(https?:\/\/|mailto:|\/|#)/i.test(href)) {
            return (
              <a href={href} target="_blank" rel="noopener noreferrer" className="underline">
                {children}
              </a>
            );
          }
          return <span>[{children}]{href ? `(${href})` : ''}</span>;
        },
        code: ({ children }) => (
          <code className="font-code-mono text-[0.9em] rounded-md bg-black/5 dark:bg-white/10 px-1 py-0.5">
            {children}
          </code>
        ),
      }}
    >
      {normalized}
    </ReactMarkdown>
  );
};

function cleanSelectOptionLabel(raw: string): string {
  return stripLatexToReadableText(raw).trim();
}

const MultipleChoiceCard: React.FC<{
  widget: MultipleChoiceWidget;
  onSolved?: (id: string) => void;
}> = ({ widget, onSolved }) => {
  const [selected, setSelected] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const isCorrect = submitted && selected === widget.correctIndex;

  const handleSelect = (idx: number) => {
    setSelected(idx);
    setSubmitted(true);
    if (idx === widget.correctIndex) {
      onSolved?.(widget.id);
    }
  };

  return (
    <div className="rounded-[18px] bg-white dark:bg-[#16161A] p-3.5 shadow-[0_1px_10px_rgba(0,0,0,0.04)] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          <HelpCircle className="w-3.5 h-3.5 shrink-0" />
          <InlineMathText text={widget.title || 'Quick Concept Check'} />
        </span>
        {submitted && (
          <span
            className={`text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 ${
              isCorrect ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
            }`}
          >
            {isCorrect ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" /> Correct
              </>
            ) : (
              <>
                <XCircle className="w-3.5 h-3.5" /> Try again
              </>
            )}
          </span>
        )}
      </div>

      <p className="text-xs sm:text-sm font-semibold text-neutral-950 dark:text-white leading-snug">
        <InlineMathText text={widget.question} />
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {widget.options.map((opt, idx) => {
          const picked = selected === idx;
          const right = submitted && idx === widget.correctIndex;
          const wrong = submitted && picked && idx !== widget.correctIndex;
          return (
            <button
              key={`${idx}-${opt}`}
              type="button"
              onClick={() => handleSelect(idx)}
              className={`text-left rounded-xl px-3 py-2 text-xs font-medium transition-all ${
                right
                  ? 'bg-emerald-600 text-white'
                  : wrong
                    ? 'bg-red-600 text-white'
                    : picked
                      ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                      : 'bg-[#F4F4F6] dark:bg-[#222229] text-neutral-800 dark:text-neutral-200 hover:opacity-85'
              }`}
            >
              <span className="font-tabular font-bold mr-1.5">
                {String.fromCharCode(65 + idx)}.
              </span>
              <InlineMathText text={opt} />
            </button>
          );
        })}
      </div>

      {submitted && (
        <motion.p
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-xs text-neutral-600 dark:text-neutral-300 bg-[#F6F6F8] dark:bg-[#202026] rounded-xl px-3 py-2 leading-relaxed"
        >
          <InlineMathText text={widget.explanation} />
        </motion.p>
      )}
    </div>
  );
};

const SelectBlankCard: React.FC<{
  widget: SelectBlankWidget;
  onSolved?: (id: string) => void;
}> = ({ widget, onSolved }) => {
  const [answers, setAnswers] = useState<string[]>(() =>
    widget.blanks.map(() => ''),
  );
  const [checked, setChecked] = useState(false);

  const allCorrect =
    checked &&
    widget.blanks.every((b, idx) => answers[idx] === b.correctOption);

  const handleCheck = () => {
    setChecked(true);
    if (widget.blanks.every((b, idx) => answers[idx] === b.correctOption)) {
      onSolved?.(widget.id);
    }
  };

  return (
    <div className="rounded-[18px] bg-white dark:bg-[#16161A] p-3.5 shadow-[0_1px_10px_rgba(0,0,0,0.04)] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          <InlineMathText text={widget.title || 'Interactive Fill-In Select'} />
        </span>
        {checked && (
          <span
            className={`text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 ${
              allCorrect ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
            }`}
          >
            {allCorrect ? 'All matched' : 'Check selections'}
          </span>
        )}
      </div>

      <div className="text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 leading-relaxed flex flex-wrap items-center gap-y-2 gap-x-1.5">
        {widget.promptParts.map((part, idx) => (
          <React.Fragment key={idx}>
            <span>
              <InlineMathText text={part} />
            </span>
            {idx < widget.blanks.length && (
              <select
                value={answers[idx]}
                aria-label={`Select blank ${idx + 1}`}
                onChange={(e) => {
                  const next = [...answers];
                  next[idx] = e.target.value;
                  setAnswers(next);
                  setChecked(false);
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold focus:outline-none max-w-full ${
                  checked
                    ? answers[idx] === widget.blanks[idx].correctOption
                      ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200'
                      : 'bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-200'
                    : 'bg-[#F4F4F6] dark:bg-[#24242C] text-neutral-950 dark:text-white'
                }`}
              >
                <option value="">Choose...</option>
                {widget.blanks[idx].options.map((opt) => (
                  <option key={opt} value={opt}>
                    {cleanSelectOptionLabel(opt)}
                  </option>
                ))}
              </select>
            )}
          </React.Fragment>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleCheck}
          disabled={answers.some((a) => !a)}
          className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40"
        >
          Check Answer
        </button>
      </div>

      {checked && (
        <p className="text-xs text-neutral-600 dark:text-neutral-300 bg-[#F6F6F8] dark:bg-[#202026] rounded-xl px-3 py-2 leading-relaxed">
          <InlineMathText text={widget.explanation} />
        </p>
      )}
    </div>
  );
};

const SortOrderCard: React.FC<{
  widget: SortOrderWidget;
  onSolved?: (id: string) => void;
}> = ({ widget, onSolved }) => {
  const initialShuffled = useMemo(() => {
    const arr = [...widget.correctItems];
    if (arr.length > 1) {
      const first = arr.shift();
      if (first) arr.push(first);
      if (arr.length >= 3) {
        [arr[0], arr[1]] = [arr[1], arr[0]];
      }
    }
    return arr;
  }, [widget.correctItems]);

  const [items, setItems] = useState<string[]>(initialShuffled);
  const [checked, setChecked] = useState(false);

  const isExact =
    checked &&
    items.every((val, i) => val === widget.correctItems[i]);

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[idx], next[target]] = [next[target], next[idx]];
    setItems(next);
    setChecked(false);
  };

  return (
    <div className="rounded-[18px] bg-white dark:bg-[#16161A] p-3.5 shadow-[0_1px_10px_rgba(0,0,0,0.04)] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          <ListOrdered className="w-3.5 h-3.5 shrink-0" />
          <InlineMathText text={widget.title || 'Sort Into Sequence'} />
        </span>
        {checked && (
          <span
            className={`text-[11px] font-semibold shrink-0 ${
              isExact ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
            }`}
          >
            {isExact ? 'Perfect order' : 'Adjust sequence'}
          </span>
        )}
      </div>

      <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
        <InlineMathText text={widget.instruction} />
      </p>

      <div className="space-y-1.5">
        {items.map((item, idx) => {
          const rightSpot = checked && item === widget.correctItems[idx];
          return (
            <div
              key={`${idx}-${item}`}
              className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs ${
                rightSpot
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                  : 'bg-[#F4F4F6] dark:bg-[#222229] text-neutral-900 dark:text-neutral-100'
              }`}
            >
              <span className="font-medium min-w-0">
                <span className="font-tabular font-bold mr-1.5 opacity-60">
                  {idx + 1}.
                </span>
                <InlineMathText text={item} />
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => move(idx, -1)}
                  disabled={idx === 0}
                  aria-label={`Move step ${idx + 1} up`}
                  className="w-6 h-6 rounded-full bg-white dark:bg-[#16161A] inline-flex items-center justify-center disabled:opacity-30"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => move(idx, 1)}
                  disabled={idx === items.length - 1}
                  aria-label={`Move step ${idx + 1} down`}
                  className="w-6 h-6 rounded-full bg-white dark:bg-[#16161A] inline-flex items-center justify-center disabled:opacity-30"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setChecked(true);
            if (items.every((val, i) => val === widget.correctItems[i])) {
              onSolved?.(widget.id);
            }
          }}
          className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3.5 py-1.5 text-xs font-semibold"
        >
          Verify Order
        </button>
        <button
          type="button"
          onClick={() => {
            setItems(initialShuffled);
            setChecked(false);
          }}
          aria-label="Reset order"
          className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F6] dark:bg-[#222229] px-3 py-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-300"
        >
          <RotateCcw className="w-3 h-3" />
          Reset
        </button>
      </div>

      {checked && (
        <p className="text-xs text-neutral-600 dark:text-neutral-300 bg-[#F6F6F8] dark:bg-[#202026] rounded-xl px-3 py-2 leading-relaxed">
          <InlineMathText text={widget.explanation} />
        </p>
      )}
    </div>
  );
};

const StructuredBreakdownCard: React.FC<{
  widget: StructuredBreakdownWidget;
  onSolved?: (id: string) => void;
}> = ({ widget, onSolved }) => {
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});

  return (
    <div className="rounded-[18px] bg-white dark:bg-[#16161A] p-3.5 shadow-[0_1px_10px_rgba(0,0,0,0.04)] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-neutral-950 dark:text-white">
          <InlineMathText text={widget.title} />
        </span>
        {widget.markTotal && (
          <span className="rounded-full bg-[#F4F4F6] dark:bg-[#222229] px-2.5 py-0.5 text-[11px] font-semibold font-tabular text-neutral-700 dark:text-neutral-300 shrink-0">
            [{widget.markTotal} marks]
          </span>
        )}
      </div>

      <div className="space-y-2">
        {widget.steps.map((step, idx) => {
          const isOpen = Boolean(revealed[idx]);
          return (
            <div
              key={`${idx}-${step.label}`}
              className="rounded-2xl bg-[#F6F6F8] dark:bg-[#202026] p-3 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 leading-relaxed">
                  <span className="font-bold mr-1.5">{step.label}</span>
                  <InlineMathText text={step.prompt} />
                </p>
              </div>

              <input
                type="text"
                value={notes[idx] ?? ''}
                onChange={(e) => setNotes((p) => ({ ...p, [idx]: e.target.value }))}
                placeholder="Type your working or answer..."
                className="w-full rounded-xl bg-white dark:bg-[#16161A] px-3 py-1.5 text-xs text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-neutral-950 dark:focus:ring-white"
              />

              <button
                type="button"
                onClick={() => {
                  setRevealed((p) => ({ ...p, [idx]: !isOpen }));
                  if (!isOpen) onSolved?.(widget.id);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-700 dark:text-neutral-300 hover:opacity-80"
              >
                <span>{isOpen ? 'Hide Mark Scheme' : 'Show Mark Scheme'}</span>
                <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </button>

              {isOpen && (
                <p className="text-xs text-neutral-700 dark:text-neutral-200 bg-white dark:bg-[#16161A] rounded-xl px-3 py-2 leading-relaxed">
                  <InlineMathText text={step.answer} />
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const CodeRunnerCard: React.FC<{
  widget: CodeRunnerWidget;
  onSolved?: (id: string) => void;
}> = ({ widget, onSolved }) => {
  const [code, setCode] = useState(widget.code);
  const [result, setResult] = useState<CodeRunResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [formattedNotice, setFormattedNotice] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const preRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    setCode(widget.code);
    setResult(null);
  }, [widget.id, widget.code]);

  const handleRun = () => {
    const res = runStudyCode(widget.language, code, widget.expectedOutput);
    setResult(res);
    if (res.ok) {
      onSolved?.(widget.id);
    }
  };

  const handleFormat = () => {
    const clean = formatStudyCode(widget.language, code);
    setCode(clean);
    setFormattedNotice(true);
    window.setTimeout(() => setFormattedNotice(false), 1200);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard blocked
    }
  };

  const handleScrollSync = (e: React.UIEvent<HTMLTextAreaElement>) => {
    if (preRef.current) {
      preRef.current.scrollLeft = e.currentTarget.scrollLeft;
      preRef.current.scrollTop = e.currentTarget.scrollTop;
    }
  };

  const lineCount = Math.max(4, code.split('\n').length);
  const rows = Math.min(15, lineCount);

  return (
    <div
      data-testid="code-runner-widget"
      className="rounded-[20px] bg-white dark:bg-[#16161A] p-3.5 shadow-[0_1px_12px_rgba(0,0,0,0.05)] space-y-2.5 overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 min-w-0">
          <Code2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            <InlineMathText text={widget.title || 'Interactive Code Lab'} />
          </span>
        </span>
        <span className="rounded-full bg-[#F4F4F6] dark:bg-[#222229] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300 shrink-0">
          {widget.language}
        </span>
      </div>

      {/* Syntax-Highlighted Dark Code Editor Overlay */}
      <div className="rounded-2xl bg-[#111216] text-neutral-100 p-3 flex gap-2.5 overflow-hidden">
        <div
          aria-hidden="true"
          className="select-none text-right font-code-mono text-[11px] leading-[1.6] text-neutral-500 shrink-0"
        >
          {Array.from({ length: lineCount }).map((_, idx) => (
            <div key={idx}>{idx + 1}</div>
          ))}
        </div>
        <div className="relative flex-1 min-w-0">
          <pre
            ref={preRef}
            aria-hidden="true"
            className="pointer-events-none m-0 p-0 font-code-mono text-[12px] leading-[1.6] whitespace-pre overflow-hidden"
          >
            {renderHighlightedCode(code, widget.language)}
          </pre>
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onScroll={handleScrollSync}
            spellCheck={false}
            wrap="off"
            aria-label={`${widget.language} code editor for ${widget.title}`}
            rows={rows}
            className="absolute inset-0 w-full h-full bg-transparent font-code-mono text-[12px] leading-[1.6] text-transparent caret-white selection:bg-sky-500/30 focus:outline-none resize-none no-scrollbar overflow-x-auto whitespace-pre"
          />
        </div>
      </div>

      {/* Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleRun}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3.5 py-1.5 text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            <Play className="w-3 h-3 fill-current" />
            Run Code
          </button>

          <button
            type="button"
            onClick={handleFormat}
            className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F6] dark:bg-[#222229] px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:opacity-85"
          >
            <Wand2 className="w-3 h-3" />
            {formattedNotice ? 'Formatted' : 'Format'}
          </button>

          <button
            type="button"
            onClick={() => {
              setCode(widget.code);
              setResult(null);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F6] dark:bg-[#222229] px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:opacity-85"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F6] dark:bg-[#222229] px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:opacity-85"
          >
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        {widget.hint && (
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F6] dark:bg-[#222229] px-2.5 py-1 text-[11px] font-medium text-neutral-600 dark:text-neutral-300"
          >
            <Lightbulb className="w-3 h-3" />
            {showHint ? 'Hide Hint' : 'Hint'}
          </button>
        )}
      </div>

      {showHint && widget.hint && (
        <p className="text-xs text-neutral-600 dark:text-neutral-300 bg-[#F6F6F8] dark:bg-[#202026] rounded-xl px-3 py-2 leading-relaxed">
          <InlineMathText text={widget.hint} />
        </p>
      )}

      {result && (
        <div
          data-testid="code-runner-output"
          className={`rounded-2xl px-3 py-2.5 text-xs font-code-mono space-y-1 ${
            result.ok
              ? 'bg-[#F4F4F6] dark:bg-[#1E1E24] text-neutral-900 dark:text-neutral-100'
              : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[10px] font-sans font-bold uppercase tracking-wider opacity-60">
            <Terminal className="w-3 h-3" />
            Output Console
          </div>
          {result.stdout.map((line, i) => (
            <div key={i} className="whitespace-pre-wrap break-words leading-relaxed">
              {line}
            </div>
          ))}
          {result.error && (
            <div className="text-red-600 dark:text-red-400 font-semibold">
              {result.error}
            </div>
          )}
        </div>
      )}

      {result && widget.explanation && (
        <p className="text-xs text-neutral-600 dark:text-neutral-300 bg-[#F6F6F8] dark:bg-[#202026] rounded-xl px-3 py-2 leading-relaxed">
          <InlineMathText text={widget.explanation} />
        </p>
      )}
    </div>
  );
};

const CustomThemeWidgetCard: React.FC<{
  widget: CustomThemeWidget;
  subject?: string;
  onSolved?: (id: string) => void;
}> = ({ widget, subject, onSolved }) => {
  const theme = resolveAccentTheme(widget.accent, subject);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [revealedMap, setRevealedMap] = useState<Record<number, boolean>>({ 0: true });

  const handleReveal = (idx: number) => {
    setActiveIdx(idx);
    setRevealedMap((prev) => {
      const next = { ...prev, [idx]: true };
      if (Object.keys(next).length >= Math.min(2, widget.items.length)) {
        onSolved?.(widget.id);
      }
      return next;
    });
  };

  const ModeIcon =
    widget.mode === 'compare'
      ? Columns2
      : widget.mode === 'timeline'
        ? GitCommitHorizontal
        : widget.mode === 'scenario'
          ? Sparkles
          : Layers;

  return (
    <div
      data-testid="custom-theme-widget"
      className={`rounded-[18px] bg-white dark:bg-[#16161A] p-3.5 shadow-[0_1px_12px_rgba(0,0,0,0.045)] space-y-2.5 ${theme.cardRing}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${theme.headerTint}`}>
          <ModeIcon className="w-3.5 h-3.5 shrink-0" />
          <InlineMathText text={widget.title} />
        </span>
        {widget.badge && (
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0 ${theme.badgeCls}`}>
            {widget.badge}
          </span>
        )}
      </div>

      {widget.subtitle && (
        <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
          <InlineMathText text={widget.subtitle} />
        </p>
      )}

      {widget.mode === 'compare' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {widget.items.map((item, idx) => (
            <div
              key={`${idx}-${item.label}`}
              onClick={() => handleReveal(idx)}
              className={`rounded-2xl p-3 space-y-1.5 cursor-pointer transition-all ${theme.softPanel}`}
            >
              <p className={`text-xs font-bold ${theme.headerTint}`}>
                <InlineMathText text={item.label} />
              </p>
              <p className="text-xs text-neutral-800 dark:text-neutral-200 leading-relaxed">
                <InlineMathText text={item.detail} />
              </p>
              {item.formula && (
                <div className="rounded-xl bg-white/85 dark:bg-[#141418] px-2.5 py-1.5 text-xs">
                  <InlineMathText text={item.formula} />
                </div>
              )}
              {item.example && (
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                  <InlineMathText text={item.example} />
                </p>
              )}
            </div>
          ))}
        </div>
      ) : widget.mode === 'timeline' ? (
        <div className="space-y-1.5">
          {widget.items.map((item, idx) => {
            const open = Boolean(revealedMap[idx]);
            return (
              <button
                key={`${idx}-${item.label}`}
                type="button"
                onClick={() => handleReveal(idx)}
                className={`w-full text-left rounded-2xl p-2.5 transition-all ${
                  activeIdx === idx ? theme.softPanel : 'bg-[#F4F4F6] dark:bg-[#222229]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                    <span className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-bold shrink-0 ${theme.buttonCls}`}>
                      {idx + 1}
                    </span>
                    <InlineMathText text={item.label} />
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 text-neutral-400 transition-transform ${open ? 'rotate-180' : ''}`} />
                </div>
                {open && (
                  <div className="mt-2 pl-7 space-y-1 text-xs text-neutral-700 dark:text-neutral-200 leading-relaxed">
                    <p>
                      <InlineMathText text={item.detail} />
                    </p>
                    {item.formula && (
                      <div className="rounded-xl bg-white/85 dark:bg-[#141418] px-2.5 py-1.5">
                        <InlineMathText text={item.formula} />
                      </div>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {widget.items.map((item, idx) => (
              <button
                key={`${idx}-${item.label}`}
                type="button"
                onClick={() => handleReveal(idx)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                  activeIdx === idx
                    ? theme.buttonCls
                    : 'bg-[#F4F4F6] dark:bg-[#222229] text-neutral-800 dark:text-neutral-200 hover:opacity-85'
                }`}
              >
                <InlineMathText text={item.label} />
              </button>
            ))}
          </div>

          {widget.items[activeIdx] && (
            <motion.div
              key={activeIdx}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className={`rounded-2xl p-3 space-y-1.5 ${theme.softPanel}`}
            >
              <p className="text-xs sm:text-[13px] text-neutral-900 dark:text-neutral-100 leading-relaxed">
                <InlineMathText text={widget.items[activeIdx].detail} />
              </p>
              {widget.items[activeIdx].formula && (
                <div className="rounded-xl bg-white/90 dark:bg-[#141418] px-3 py-2 text-xs">
                  <InlineMathText text={widget.items[activeIdx].formula} />
                </div>
              )}
              {widget.items[activeIdx].example && (
                <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                  <span className="font-semibold">Example: </span>
                  <InlineMathText text={widget.items[activeIdx].example} />
                </p>
              )}
            </motion.div>
          )}
        </div>
      )}

      {widget.takeaway && (
        <p className="text-[11px] font-medium text-neutral-600 dark:text-neutral-300 px-1 pt-0.5">
          <InlineMathText text={widget.takeaway} />
        </p>
      )}
    </div>
  );
};

const DynamicUiCard: React.FC<{
  widget: DynamicUiWidget;
  subject?: string;
  onSolved?: (id: string) => void;
  onDynamicUiEvent?: (payload: DynamicUiCallbackPayload) => void;
}> = ({ widget, subject, onSolved, onDynamicUiEvent }) => {
  const theme = resolveAccentTheme(widget.accent, subject);
  const [state, setState] = useState<Record<string, string | number | boolean>>(
    () => widget.initialState || {},
  );
  const [activeTriggerNotice, setActiveTriggerNotice] = useState<DynamicUiTrigger | null>(null);
  const firedThresholdRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setState(widget.initialState || {});
    firedThresholdRef.current.clear();
    setActiveTriggerNotice(null);
  }, [widget.id, widget.initialState]);

  const dispatchTrigger = (trigger: DynamicUiTrigger, nextState: Record<string, string | number | boolean>) => {
    const keys =
      trigger.sendDataKeys && trigger.sendDataKeys.length > 0
        ? trigger.sendDataKeys
        : Object.keys(nextState);
    const snapshot: Record<string, string | number | boolean> = {};
    for (const k of keys) {
      if (k in nextState) snapshot[k] = nextState[k];
    }
    setActiveTriggerNotice(trigger);
    onSolved?.(widget.id);

    if ((trigger.on === 'click' || trigger.autoSendToAi) && onDynamicUiEvent) {
      onDynamicUiEvent({
        widgetId: widget.id,
        widgetTitle: widget.title,
        triggerId: trigger.id,
        instruction: trigger.instruction,
        state: snapshot,
      });
    }
  };

  const handleStateUpdate = (key: string, val: string | number | boolean) => {
    const nextState = { ...state, [key]: val };
    setState(nextState);
    onSolved?.(widget.id);

    const triggers = widget.triggers || [];
    for (const tr of triggers) {
      if (tr.on === 'threshold') {
        const matchesNow = evaluateSafeCondition(tr.conditionExpr, nextState);
        if (matchesNow && !firedThresholdRef.current.has(tr.id)) {
          firedThresholdRef.current.add(tr.id);
          dispatchTrigger(tr, nextState);
        } else if (!matchesNow && firedThresholdRef.current.has(tr.id)) {
          firedThresholdRef.current.delete(tr.id);
        }
      } else if (tr.on === 'change' && tr.targetIdOrKey === key) {
        if (evaluateSafeCondition(tr.conditionExpr, nextState)) {
          dispatchTrigger(tr, nextState);
        }
      }
    }
  };

  const handleButtonClick = (elementId: string, label: string) => {
    const triggers = widget.triggers || [];
    const matched = triggers.find(
      (t) =>
        t.on === 'click' &&
        t.targetIdOrKey === elementId &&
        evaluateSafeCondition(t.conditionExpr, state),
    );
    if (matched) {
      dispatchTrigger(matched, state);
      return;
    }
    if (onDynamicUiEvent) {
      onDynamicUiEvent({
        widgetId: widget.id,
        widgetTitle: widget.title,
        triggerId: elementId,
        instruction: `Student clicked "${label}" in interactive lab "${widget.title}". Analyze the live values and guide the next step.`,
        state,
      });
    }
  };

  return (
    <div
      data-testid="dynamic-ui-widget"
      className={`rounded-[18px] bg-white dark:bg-[#16161A] p-3.5 shadow-[0_1px_12px_rgba(0,0,0,0.05)] space-y-3 ${theme.cardRing}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${theme.headerTint}`}>
          <Sliders className="w-3.5 h-3.5 shrink-0" />
          <InlineMathText text={widget.title} />
        </span>
        {widget.badge && (
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0 ${theme.badgeCls}`}>
            {widget.badge}
          </span>
        )}
      </div>

      {widget.subtitle && (
        <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
          <InlineMathText text={widget.subtitle} />
        </p>
      )}

      <div className="space-y-2.5">
        {widget.elements.map((el) => {
          const key = el.stateKey || el.id;
          const rawVal = state[key];

          if (el.type === 'slider') {
            const min = el.min ?? 0;
            const max = el.max ?? 100;
            const step = el.step ?? 1;
            const numVal = typeof rawVal === 'number' ? rawVal : Number(rawVal ?? min) || min;
            return (
              <div key={el.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`${widget.id}-${el.id}`} className="font-semibold text-neutral-800 dark:text-neutral-200">
                    <InlineMathText text={el.label} />
                  </label>
                  <span className="font-digits font-bold text-neutral-950 dark:text-white">
                    {numVal}
                    {el.unit ? ` ${el.unit}` : ''}
                  </span>
                </div>
                <input
                  id={`${widget.id}-${el.id}`}
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={numVal}
                  onChange={(e) => handleStateUpdate(key, parseFloat(e.target.value))}
                  className="w-full accent-neutral-950 dark:accent-white"
                />
              </div>
            );
          }

          if (el.type === 'stepper') {
            const min = el.min ?? -1000;
            const max = el.max ?? 1000;
            const step = el.step ?? 1;
            const numVal = typeof rawVal === 'number' ? rawVal : Number(rawVal ?? 0) || 0;
            return (
              <div
                key={el.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#F4F4F6] dark:bg-[#222229] px-3 py-2"
              >
                <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                  <InlineMathText text={el.label} />
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleStateUpdate(key, Math.max(min, +(numVal - step).toFixed(3)))}
                    aria-label={`Decrease ${el.label}`}
                    className="w-7 h-7 rounded-full bg-white dark:bg-[#16161A] inline-flex items-center justify-center shadow-xs"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="min-w-[44px] text-center text-xs font-digits font-bold text-neutral-950 dark:text-white">
                    {numVal}
                    {el.unit ? ` ${el.unit}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleStateUpdate(key, Math.min(max, +(numVal + step).toFixed(3)))}
                    aria-label={`Increase ${el.label}`}
                    className="w-7 h-7 rounded-full bg-white dark:bg-[#16161A] inline-flex items-center justify-center shadow-xs"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          }

          if (el.type === 'toggle') {
            const active = Boolean(rawVal);
            return (
              <div
                key={el.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-[#F4F4F6] dark:bg-[#222229] px-3 py-2"
              >
                <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                  <InlineMathText text={el.label} />
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={active}
                  onClick={() => handleStateUpdate(key, !active)}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    active ? 'bg-[#141416] dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full transition-transform ${
                      active
                        ? 'translate-x-4 bg-white dark:bg-[#0B0B0D]'
                        : 'translate-x-0 bg-white dark:bg-neutral-300'
                    }`}
                  />
                </button>
              </div>
            );
          }

          if (el.type === 'input') {
            return (
              <div key={el.id} className="space-y-1">
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                  <InlineMathText text={el.label} />
                </label>
                <input
                  type="text"
                  value={String(rawVal ?? '')}
                  placeholder={el.placeholder || 'Enter value...'}
                  onChange={(e) => handleStateUpdate(key, e.target.value)}
                  className="w-full rounded-xl bg-[#F4F4F6] dark:bg-[#222229] px-3 py-1.5 text-xs text-neutral-950 dark:text-white focus:outline-none focus:ring-1 focus:ring-neutral-950 dark:focus:ring-white"
                />
              </div>
            );
          }

          if (el.type === 'select' && Array.isArray(el.options)) {
            return (
              <div key={el.id} className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                  <InlineMathText text={el.label} />
                </label>
                <select
                  value={String(rawVal ?? el.options[0] ?? '')}
                  onChange={(e) => handleStateUpdate(key, e.target.value)}
                  className="rounded-full bg-[#F4F4F6] dark:bg-[#222229] px-3 py-1.5 text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
                >
                  {el.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            );
          }

          if (el.type === 'meter') {
            const computed = el.valueExpr
              ? evaluateSafeExpression(el.valueExpr, state)
              : Number(rawVal ?? 0) || 0;
            const min = el.min ?? 0;
            const max = el.max ?? 100;
            const pct = Math.max(0, Math.min(100, ((computed - min) / Math.max(1e-6, max - min)) * 100));
            return (
              <div key={el.id} className={`rounded-2xl p-3 space-y-1.5 ${theme.softPanel}`}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-neutral-700 dark:text-neutral-200">
                    <InlineMathText text={el.label} />
                  </span>
                  <span className="font-digits font-bold text-neutral-950 dark:text-white">
                    {computed}
                    {el.unit ? ` ${el.unit}` : ''}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${theme.barFillCls}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          }

          if (el.type === 'stat') {
            const computed = el.valueExpr
              ? evaluateSafeExpression(el.valueExpr, state)
              : rawVal ?? 0;
            return (
              <div
                key={el.id}
                className={`rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 ${theme.softPanel}`}
              >
                <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  <InlineMathText text={el.label} />
                </span>
                <span className="text-sm font-bold font-digits text-neutral-950 dark:text-white">
                  {String(computed)}
                  {el.unit ? ` ${el.unit}` : ''}
                </span>
              </div>
            );
          }

          if (el.type === 'callout') {
            const visible = el.valueExpr ? evaluateSafeCondition(el.valueExpr, state) : true;
            if (!visible) return null;
            return (
              <div
                key={el.id}
                className={`rounded-2xl px-3 py-2 text-xs leading-relaxed ${theme.softPanel}`}
              >
                <p className={`font-bold ${theme.headerTint}`}>
                  <InlineMathText text={el.label} />
                </p>
                {el.description && (
                  <p className="text-neutral-700 dark:text-neutral-200 mt-0.5">
                    <InlineMathText text={el.description} />
                  </p>
                )}
              </div>
            );
          }

          if (el.type === 'button') {
            return (
              <button
                key={el.id}
                type="button"
                onClick={() => handleButtonClick(el.id, el.label)}
                className={`w-full inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-90 ${theme.buttonCls}`}
              >
                <Send className="w-3 h-3" />
                <InlineMathText text={el.label} />
              </button>
            );
          }

          return null;
        })}
      </div>

      {activeTriggerNotice && (
        <div className="rounded-xl bg-[#F4F4F6] dark:bg-[#222229] px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-neutral-700 dark:text-neutral-200 font-medium truncate">
            {activeTriggerNotice.instruction}
          </span>
          {!activeTriggerNotice.autoSendToAi && onDynamicUiEvent && (
            <button
              type="button"
              onClick={() =>
                onDynamicUiEvent({
                  widgetId: widget.id,
                  widgetTitle: widget.title,
                  triggerId: activeTriggerNotice.id,
                  instruction: activeTriggerNotice.instruction,
                  state,
                })
              }
              className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-2.5 py-1 text-[10px] font-semibold shrink-0"
            >
              Ask Tutor
            </button>
          )}
        </div>
      )}

      {widget.takeaway && (
        <p className="text-[11px] font-medium text-neutral-600 dark:text-neutral-300 px-1 pt-0.5">
          <InlineMathText text={widget.takeaway} />
        </p>
      )}
    </div>
  );
};

const QuizTestCard: React.FC<{
  widget: QuizTestWidget;
  onSolved?: (id: string) => void;
}> = ({ widget, onSolved }) => {
  const [questionFilter, setQuestionFilter] = useState<string[] | null>(null);
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, number>>({});
  const [shortInputs, setShortInputs] = useState<Record<string, string>>({});
  const [selfMarked, setSelfMarked] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);

  const visibleQuestions = useMemo(() => {
    if (!questionFilter) return widget.questions;
    return widget.questions.filter((q) => questionFilter.includes(q.id));
  }, [widget.questions, questionFilter]);

  useEffect(() => {
    setQuestionFilter(null);
    setActiveIndex(0);
    setSelectedOptions({});
    setShortInputs({});
    setSelfMarked({});
    setSubmitted(false);
  }, [widget.id]);

  const currentQ = visibleQuestions[Math.min(activeIndex, Math.max(0, visibleQuestions.length - 1))];

  const isQuestionCorrect = (q: QuizTestWidget['questions'][number]): boolean => {
    if (q.type === 'short' || !q.options || q.options.length === 0) {
      return Boolean(selfMarked[q.id]);
    }
    return selectedOptions[q.id] === (q.correctIndex ?? 0);
  };

  const answeredCount = visibleQuestions.filter((q) =>
    q.type === 'short' || !q.options?.length
      ? Boolean(shortInputs[q.id]?.trim() || selfMarked[q.id] !== undefined)
      : selectedOptions[q.id] !== undefined,
  ).length;

  const correctCount = submitted
    ? visibleQuestions.filter((q) => isQuestionCorrect(q)).length
    : 0;
  const pct =
    visibleQuestions.length > 0 ? Math.round((correctCount / visibleQuestions.length) * 100) : 0;

  const missedIds = submitted
    ? visibleQuestions.filter((q) => !isQuestionCorrect(q)).map((q) => q.id)
    : [];

  const handleSubmitTest = () => {
    setSubmitted(true);
    onSolved?.(widget.id);
  };

  const handleRetryMissed = () => {
    if (missedIds.length === 0) return;
    setQuestionFilter(missedIds);
    setActiveIndex(0);
    setSubmitted(false);
    setSelectedOptions((prev) => {
      const next = { ...prev };
      for (const id of missedIds) delete next[id];
      return next;
    });
    setSelfMarked((prev) => {
      const next = { ...prev };
      for (const id of missedIds) delete next[id];
      return next;
    });
  };

  const handleResetAll = () => {
    setQuestionFilter(null);
    setActiveIndex(0);
    setSelectedOptions({});
    setShortInputs({});
    setSelfMarked({});
    setSubmitted(false);
  };

  const renderQuestionBlock = (q: QuizTestWidget['questions'][number], numIndex: number) => {
    const isMcq = q.type !== 'short' && Array.isArray(q.options) && q.options.length >= 2;
    const picked = selectedOptions[q.id];
    const rightIdx = q.correctIndex ?? 0;

    return (
      <div key={q.id} className="space-y-2.5">
        <p className="text-xs sm:text-sm font-semibold text-neutral-950 dark:text-white leading-snug">
          <span className="font-tabular font-bold text-neutral-500 mr-1.5">
            {numIndex + 1}.
          </span>
          <InlineMathText text={q.prompt} />
        </p>

        {isMcq && q.options ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {q.options.map((opt, oIdx) => {
              const isSelected = picked === oIdx;
              const isRight = submitted && oIdx === rightIdx;
              const isWrong = submitted && isSelected && oIdx !== rightIdx;
              return (
                <button
                  key={`${q.id}-${oIdx}`}
                  type="button"
                  disabled={submitted}
                  onClick={() =>
                    setSelectedOptions((prev) => ({
                      ...prev,
                      [q.id]: oIdx,
                    }))
                  }
                  className={`text-left rounded-xl px-3 py-2 text-xs font-medium transition-all ${
                    isRight
                      ? 'bg-emerald-600 text-white'
                      : isWrong
                        ? 'bg-red-600 text-white'
                        : isSelected
                          ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                          : 'bg-[#F4F4F6] dark:bg-[#222229] text-neutral-800 dark:text-neutral-200 hover:opacity-85'
                  }`}
                >
                  <span className="font-tabular font-bold mr-1.5">
                    {String.fromCharCode(65 + oIdx)}.
                  </span>
                  <InlineMathText text={opt} />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2">
            <textarea
              rows={2}
              value={shortInputs[q.id] ?? ''}
              onChange={(e) => setShortInputs((p) => ({ ...p, [q.id]: e.target.value }))}
              placeholder="Write your working or answer..."
              className="w-full rounded-xl bg-[#F4F4F6] dark:bg-[#222229] px-3 py-2 text-xs text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-neutral-950 dark:focus:ring-white resize-none"
            />
            {submitted && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-neutral-500">Mark scheme check:</span>
                <button
                  type="button"
                  onClick={() => setSelfMarked((p) => ({ ...p, [q.id]: true }))}
                  className={`rounded-full px-2.5 py-1 font-semibold ${
                    selfMarked[q.id] === true
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#F4F4F6] dark:bg-[#222229] text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  Got it
                </button>
                <button
                  type="button"
                  onClick={() => setSelfMarked((p) => ({ ...p, [q.id]: false }))}
                  className={`rounded-full px-2.5 py-1 font-semibold ${
                    selfMarked[q.id] === false
                      ? 'bg-red-600 text-white'
                      : 'bg-[#F4F4F6] dark:bg-[#222229] text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  Needs review
                </button>
              </div>
            )}
          </div>
        )}

        {submitted && (
          <div className="rounded-xl bg-[#F6F6F8] dark:bg-[#202026] px-3 py-2 text-xs text-neutral-700 dark:text-neutral-200 leading-relaxed space-y-1">
            {q.sampleAnswer && (
              <p className="font-semibold text-neutral-900 dark:text-white">
                Model answer: <InlineMathText text={q.sampleAnswer} />
              </p>
            )}
            <p>
              <InlineMathText text={q.explanation} />
            </p>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      data-testid="quiz-test-widget"
      className="rounded-[18px] bg-white dark:bg-[#16161A] border border-black/[0.06] dark:border-white/[0.08] p-3.5 shadow-[0_1px_12px_rgba(0,0,0,0.045)] space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <ClipboardCheck className="w-4 h-4 text-neutral-600 dark:text-neutral-300 shrink-0" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-200 truncate">
            <InlineMathText text={widget.title} />
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="rounded-full bg-[#F4F4F6] dark:bg-[#222229] px-2.5 py-0.5 text-[10px] font-semibold font-tabular text-neutral-700 dark:text-neutral-300">
            {submitted
              ? `${correctCount}/${visibleQuestions.length} (${pct}%)`
              : `${answeredCount}/${visibleQuestions.length} answered`}
          </span>
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'single' ? 'all' : 'single'))}
            aria-label={viewMode === 'single' ? 'Show all test questions' : 'Show one question at a time'}
            className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F6] dark:bg-[#222229] px-2.5 py-0.5 text-[10px] font-semibold text-neutral-700 dark:text-neutral-300 hover:opacity-85"
          >
            <LayoutList className="w-3 h-3" />
            {viewMode === 'single' ? 'All Qs' : 'Focus'}
          </button>
        </div>
      </div>

      {/* Numbered Progress Navigator Pills */}
      {visibleQuestions.length > 1 && (
        <div className="flex flex-wrap items-center gap-1">
          {visibleQuestions.map((q, idx) => {
            const isActive = viewMode === 'single' && idx === activeIndex;
            const isAns =
              q.type === 'short' || !q.options?.length
                ? Boolean(shortInputs[q.id]?.trim())
                : selectedOptions[q.id] !== undefined;
            const right = submitted && isQuestionCorrect(q);
            const wrong = submitted && !isQuestionCorrect(q);

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setViewMode('single');
                  setActiveIndex(idx);
                }}
                aria-label={`Question ${idx + 1}`}
                className={`w-7 h-7 rounded-full text-[11px] font-tabular font-bold transition-colors ${
                  isActive
                    ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                    : right
                      ? 'bg-emerald-600/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300'
                      : wrong
                        ? 'bg-red-600/15 text-red-700 dark:bg-red-400/20 dark:text-red-300'
                        : isAns
                          ? 'bg-neutral-800/15 dark:bg-white/20 text-neutral-950 dark:text-white'
                          : 'bg-[#F4F4F6] dark:bg-[#222229] text-neutral-500 dark:text-neutral-400'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      )}

      {viewMode === 'single' && currentQ ? (
        <div className="space-y-3">
          {renderQuestionBlock(currentQ, activeIndex)}
          {visibleQuestions.length > 1 && (
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                disabled={activeIndex === 0}
                onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F6] dark:bg-[#222229] px-3 py-1.5 text-xs font-semibold disabled:opacity-35"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <span className="text-[11px] font-tabular text-neutral-500">
                Question {activeIndex + 1} of {visibleQuestions.length}
              </span>
              <button
                type="button"
                disabled={activeIndex >= visibleQuestions.length - 1}
                onClick={() => setActiveIndex((i) => Math.min(visibleQuestions.length - 1, i + 1))}
                className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F6] dark:bg-[#222229] px-3 py-1.5 text-xs font-semibold disabled:opacity-35"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4 divide-y divide-black/[0.05] dark:divide-white/[0.06]">
          {visibleQuestions.map((q, idx) => (
            <div key={q.id} className={idx > 0 ? 'pt-3.5' : ''}>
              {renderQuestionBlock(q, idx)}
            </div>
          ))}
        </div>
      )}

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-black/[0.05] dark:border-white/[0.06]">
        {!submitted ? (
          <button
            type="button"
            onClick={handleSubmitTest}
            disabled={answeredCount === 0}
            className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-4 py-1.5 text-xs font-semibold disabled:opacity-40 hover:opacity-90 transition-opacity"
          >
            Submit Test ({answeredCount}/{visibleQuestions.length})
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-neutral-950 dark:text-white">
              Score: {correctCount}/{visibleQuestions.length} ({pct}%)
            </span>
            {missedIds.length > 0 && (
              <button
                type="button"
                onClick={handleRetryMissed}
                className="inline-flex items-center gap-1 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 py-1.5 text-xs font-semibold"
              >
                <RotateCcw className="w-3 h-3" />
                Retry Missed ({missedIds.length})
              </button>
            )}
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F6] dark:bg-[#222229] px-3 py-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-200"
            >
              Reset Test
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export const InteractiveStudyWidgets: React.FC<InteractiveStudyWidgetsProps> = ({
  widgets,
  subject,
  onWidgetSolved,
  onDynamicUiEvent,
}) => {
  if (!widgets || widgets.length === 0) return null;

  return (
    <div className="mt-3 space-y-2.5">
      {widgets.map((widget) => {
        if (widget.kind === 'quiz_test') {
          return (
            <QuizTestCard
              key={widget.id}
              widget={widget}
              onSolved={onWidgetSolved}
            />
          );
        }
        if (widget.kind === 'dynamic_ui') {
          return (
            <DynamicUiCard
              key={widget.id}
              widget={widget}
              subject={subject}
              onSolved={onWidgetSolved}
              onDynamicUiEvent={onDynamicUiEvent}
            />
          );
        }
        if (widget.kind === 'custom_widget') {
          return (
            <CustomThemeWidgetCard
              key={widget.id}
              widget={widget}
              subject={subject}
              onSolved={onWidgetSolved}
            />
          );
        }
        if (widget.kind === 'multiple_choice') {
          return (
            <div key={widget.id} className="rounded-[18px] border border-black/[0.06] dark:border-white/[0.08]">
              <MultipleChoiceCard
                widget={widget}
                onSolved={onWidgetSolved}
              />
            </div>
          );
        }
        if (widget.kind === 'select_blank') {
          return (
            <div key={widget.id} className="rounded-[18px] border border-black/[0.06] dark:border-white/[0.08]">
              <SelectBlankCard
                widget={widget}
                onSolved={onWidgetSolved}
              />
            </div>
          );
        }
        if (widget.kind === 'sort_order') {
          return (
            <div key={widget.id} className="rounded-[18px] border border-black/[0.06] dark:border-white/[0.08]">
              <SortOrderCard
                widget={widget}
                onSolved={onWidgetSolved}
              />
            </div>
          );
        }
        if (widget.kind === 'structured_breakdown') {
          return (
            <div key={widget.id} className="rounded-[18px] border border-black/[0.06] dark:border-white/[0.08]">
              <StructuredBreakdownCard
                widget={widget}
                onSolved={onWidgetSolved}
              />
            </div>
          );
        }
        if (widget.kind === 'code_runner') {
          return (
            <div key={widget.id} className="rounded-[20px] border border-black/[0.06] dark:border-white/[0.08]">
              <CodeRunnerCard
                widget={widget}
                onSolved={onWidgetSolved}
              />
            </div>
          );
        }
        return null;
      })}
    </div>
  );
};
