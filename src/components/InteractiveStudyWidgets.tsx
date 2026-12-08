import React, { useEffect, useMemo, useState } from 'react';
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
  Code2,
  Copy,
  HelpCircle,
  Lightbulb,
  ListOrdered,
  Play,
  RotateCcw,
  Terminal,
  XCircle,
} from 'lucide-react';
import type {
  CodeRunnerWidget,
  MultipleChoiceWidget,
  SelectBlankWidget,
  SortOrderWidget,
  StructuredBreakdownWidget,
  StudyWidget,
} from '../types/study';
import { runStudyCode, type CodeRunResult } from '../utils/codeSandbox';
import { normalizeLatexDelimiters, stripLatexToReadableText } from '../utils/latexUtils';

interface InteractiveStudyWidgetsProps {
  widgets: StudyWidget[];
  onWidgetSolved?: (widgetId: string) => void;
}

export const InlineMathText: React.FC<{ text: string }> = ({ text }) => {
  const normalized = useMemo(() => normalizeLatexDelimiters(text), [text]);

  // Fast path only when no Markdown or LaTeX tokens are present
  const needsRichParse = /[$\\*_`[\]]/.test(normalized);
  if (!needsRichParse) {
    return <>{normalized}</>;
  }

  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[rehypeKatex]}
      components={{
        p: ({ children }) => <span>{children}</span>,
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
  const [showHint, setShowHint] = useState(false);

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

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard blocked
    }
  };

  const lineCount = Math.max(4, code.split('\n').length);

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

      {/* Dark Code Editor with hidden mobile scrollbar */}
      <div className="rounded-2xl bg-[#111216] text-neutral-100 p-3 flex gap-2.5 overflow-hidden">
        <div
          aria-hidden="true"
          className="select-none text-right font-code-mono text-[11px] leading-[1.6] text-neutral-500 pt-0.5 shrink-0"
        >
          {Array.from({ length: lineCount }).map((_, idx) => (
            <div key={idx}>{idx + 1}</div>
          ))}
        </div>
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          spellCheck={false}
          aria-label={`${widget.language} code editor for ${widget.title}`}
          rows={Math.min(14, lineCount)}
          className="flex-1 min-w-0 bg-transparent font-code-mono text-[12px] leading-[1.6] text-neutral-100 focus:outline-none resize-none no-scrollbar overflow-x-auto"
        />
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

export const InteractiveStudyWidgets: React.FC<InteractiveStudyWidgetsProps> = ({
  widgets,
  onWidgetSolved,
}) => {
  if (!widgets || widgets.length === 0) return null;

  return (
    <div className="mt-3 space-y-2.5">
      {widgets.map((widget) => {
        if (widget.kind === 'multiple_choice') {
          return (
            <MultipleChoiceCard
              key={widget.id}
              widget={widget}
              onSolved={onWidgetSolved}
            />
          );
        }
        if (widget.kind === 'select_blank') {
          return (
            <SelectBlankCard
              key={widget.id}
              widget={widget}
              onSolved={onWidgetSolved}
            />
          );
        }
        if (widget.kind === 'sort_order') {
          return (
            <SortOrderCard
              key={widget.id}
              widget={widget}
              onSolved={onWidgetSolved}
            />
          );
        }
        if (widget.kind === 'structured_breakdown') {
          return (
            <StructuredBreakdownCard
              key={widget.id}
              widget={widget}
              onSolved={onWidgetSolved}
            />
          );
        }
        if (widget.kind === 'code_runner') {
          return (
            <CodeRunnerCard
              key={widget.id}
              widget={widget}
              onSolved={onWidgetSolved}
            />
          );
        }
        return null;
      })}
    </div>
  );
};
