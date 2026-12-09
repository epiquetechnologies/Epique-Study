import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { BookOpen, Check, Copy, Highlighter, PenTool, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import type { HighlightColor, HighlightNote, KeywordDefinition } from '../types/study';
import { buildMergedGlossary } from '../data/glossaryTerms';
import { renderHighlightedCode } from '../utils/codeSyntax';
import {
  normalizeLatexDelimiters,
  tokenizeMarkdownPreservingMath,
} from '../utils/latexUtils';

interface MarkdownMathProps {
  content: string;
  keywords?: KeywordDefinition[];
  courseHighlights?: HighlightNote[];
  animateReveal?: boolean;
  editorialSerif?: boolean;
  isSpeaking?: boolean;
  onSpeak?: () => void;
  onHighlight?: (excerpt: string, color: HighlightColor) => HighlightNote | void;
  onDeleteHighlight?: (id: string) => void;
  onSendToBoard?: (text: string) => void;
}

const HIGHLIGHT_PILL_CLASSES: Record<HighlightColor, string> = {
  amber:
    'inline rounded-full px-2 py-0.5 mx-0.5 box-decoration-clone bg-amber-200/80 text-amber-950 dark:bg-amber-400/25 dark:text-amber-100 cursor-pointer hover:ring-1 hover:ring-amber-500/50 transition-shadow',
  cobalt:
    'inline rounded-full px-2 py-0.5 mx-0.5 box-decoration-clone bg-sky-200/80 text-sky-950 dark:bg-sky-400/25 dark:text-sky-100 cursor-pointer hover:ring-1 hover:ring-sky-500/50 transition-shadow',
  emerald:
    'inline rounded-full px-2 py-0.5 mx-0.5 box-decoration-clone bg-emerald-200/80 text-emerald-950 dark:bg-emerald-400/25 dark:text-emerald-100 cursor-pointer hover:ring-1 hover:ring-emerald-500/50 transition-shadow',
  ink:
    'inline rounded-full px-2 py-0.5 mx-0.5 box-decoration-clone bg-neutral-300/80 text-neutral-950 dark:bg-neutral-600/45 dark:text-white cursor-pointer hover:ring-1 hover:ring-neutral-500/50 transition-shadow',
};

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findMatchRanges(
  textLower: string,
  highlights: HighlightNote[],
): Array<{ start: number; end: number; color: HighlightColor; highlightId: string }> {
  const ranges: Array<{ start: number; end: number; color: HighlightColor; highlightId: string }> = [];
  for (const hl of highlights) {
    const rawSnippet = hl.excerpt.replace(/\s+/g, ' ').trim();
    if (rawSnippet.length < 4) continue;
    const proseSegments = rawSnippet
      .split(/\$[^$]*\$/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 8);
    const words = rawSnippet.split(/\s+/).filter((w) => w.length >= 2 && !/[$\\^_{}]/.test(w));
    const windowPhrases: string[] = [];
    if (words.length >= 4) {
      for (let i = 0; i <= Math.min(4, words.length - 4); i++) {
        windowPhrases.push(words.slice(i, i + 4).join(' '));
      }
    }
    const candidates = [
      rawSnippet,
      rawSnippet.slice(0, 80).trim(),
      ...proseSegments,
      ...windowPhrases,
    ];
    for (const cand of candidates) {
      if (cand.length < 4) continue;
      const idx = textLower.indexOf(cand.toLowerCase());
      if (idx !== -1) {
        ranges.push({ start: idx, end: idx + cand.length, color: hl.color, highlightId: hl.id });
        break;
      }
    }
  }
  ranges.sort((a, b) => a.start - b.start);
  const nonOverlapping: typeof ranges = [];
  let cursor = 0;
  for (const r of ranges) {
    if (r.start >= cursor) {
      nonOverlapping.push(r);
      cursor = r.end;
    }
  }
  return nonOverlapping;
}

function linkGlossaryInString(
  text: string,
  glossary: Record<string, string>,
  regex: RegExp | null,
  onSelectTerm: (term: string, def: string) => void,
  keyPrefix: string,
): React.ReactNode {
  if (!regex || !text) return text;
  const parts = text.split(regex);
  if (parts.length <= 1) return text;
  return parts.map((part, idx) => {
    const def = glossary[part.toLowerCase()];
    if (!def) return part;
    return (
      <button
        key={`${keyPrefix}-kw-${idx}`}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSelectTerm(part, def);
        }}
        title={`Definition: ${part}`}
        className="inline underline decoration-dotted decoration-[1.5px] underline-offset-4 decoration-neutral-500 dark:decoration-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:decoration-neutral-950 dark:hover:decoration-white cursor-help transition-colors"
      >
        {part}
      </button>
    );
  });
}

function collectPlainText(node: React.ReactNode, chunks: string[]): void {
  if (typeof node === 'string') {
    chunks.push(node);
    return;
  }
  if (typeof node === 'number') {
    chunks.push(String(node));
    return;
  }
  if (Array.isArray(node)) {
    for (const child of node) collectPlainText(child, chunks);
    return;
  }
  if (React.isValidElement<{ children?: React.ReactNode; className?: string }>(node)) {
    const typeName = typeof node.type === 'string' ? node.type : '';
    const cls = node.props.className || '';
    if (
      typeName === 'code' ||
      typeName === 'pre' ||
      typeName === 'a' ||
      typeName === 'button' ||
      typeName === 'mark' ||
      cls.includes('katex')
    ) {
      return;
    }
    if (node.props.children !== undefined) {
      collectPlainText(node.props.children, chunks);
    }
  }
}

function annotateNode(
  node: React.ReactNode,
  glossary: Record<string, string>,
  regex: RegExp | null,
  highlights: HighlightNote[],
  onSelectTerm: (term: string, def: string) => void,
  onClickHighlight?: (highlightId: string, text: string) => void,
): React.ReactNode {
  const chunks: string[] = [];
  collectPlainText(node, chunks);
  const fullPlainText = chunks.join('');
  const flatRanges =
    highlights.length > 0 && fullPlainText
      ? findMatchRanges(fullPlainText.toLowerCase(), highlights)
      : [];

  let offset = 0;

  const walk = (curr: React.ReactNode, pathKey: string): React.ReactNode => {
    if (typeof curr === 'string' || typeof curr === 'number') {
      const str = String(curr);
      const nodeStart = offset;
      const nodeEnd = nodeStart + str.length;
      offset = nodeEnd;

      if (flatRanges.length === 0) {
        return linkGlossaryInString(str, glossary, regex, onSelectTerm, pathKey);
      }

      const overlapping = flatRanges.filter((r) => r.end > nodeStart && r.start < nodeEnd);
      if (overlapping.length === 0) {
        return linkGlossaryInString(str, glossary, regex, onSelectTerm, pathKey);
      }

      const out: React.ReactNode[] = [];
      let localCursor = 0;
      overlapping.forEach((r, idx) => {
        const s = Math.max(0, r.start - nodeStart);
        const e = Math.min(str.length, r.end - nodeStart);
        if (s > localCursor) {
          out.push(
            <React.Fragment key={`${pathKey}-pre-${idx}`}>
              {linkGlossaryInString(
                str.slice(localCursor, s),
                glossary,
                regex,
                onSelectTerm,
                `${pathKey}-${idx}`,
              )}
            </React.Fragment>,
          );
        }
        if (e > s) {
          const matchedSlice = str.slice(s, e);
          out.push(
            <mark
              key={`${pathKey}-hl-${idx}`}
              onClick={(ev) => {
                ev.stopPropagation();
                onClickHighlight?.(r.highlightId, matchedSlice);
              }}
              title="Tap to undo or remove highlight"
              className={HIGHLIGHT_PILL_CLASSES[r.color]}
            >
              {matchedSlice}
            </mark>,
          );
        }
        localCursor = Math.max(localCursor, e);
      });
      if (localCursor < str.length) {
        out.push(
          <React.Fragment key={`${pathKey}-post`}>
            {linkGlossaryInString(
              str.slice(localCursor),
              glossary,
              regex,
              onSelectTerm,
              `${pathKey}-end`,
            )}
          </React.Fragment>,
        );
      }
      return out;
    }

    if (Array.isArray(curr)) {
      return curr.map((child, i) => (
        <React.Fragment key={`${pathKey}-${i}`}>
          {walk(child, `${pathKey}-${i}`)}
        </React.Fragment>
      ));
    }

    if (React.isValidElement<{ children?: React.ReactNode; className?: string }>(curr)) {
      const typeName = typeof curr.type === 'string' ? curr.type : '';
      const cls = curr.props.className || '';
      if (
        typeName === 'code' ||
        typeName === 'pre' ||
        typeName === 'a' ||
        typeName === 'button' ||
        typeName === 'mark' ||
        cls.includes('katex')
      ) {
        return curr;
      }
      if (!curr.props.children) return curr;
      return React.cloneElement(curr, {
        children: walk(curr.props.children, `${pathKey}-c`),
      });
    }

    return curr;
  };

  return walk(node, 'root');
}

const FencedCodeBlock: React.FC<{ language: string; code: string }> = ({ language, code }) => {
  const [copiedCode, setCopiedCode] = useState(false);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="my-3 rounded-2xl bg-[#111216] text-neutral-100 overflow-hidden shadow-xs">
      <div className="flex items-center justify-between px-3.5 py-2 bg-[#1A1B21] border-b border-white/10 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
        <span>{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopyCode}
          className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/20 px-2.5 py-0.5 text-[10px] font-semibold text-neutral-200 transition-colors"
        >
          {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          {copiedCode ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto no-scrollbar font-code-mono text-[12.5px] leading-[1.6] m-0 bg-transparent">
        <code className="bg-transparent p-0 font-code-mono">
          {renderHighlightedCode(code, language)}
        </code>
      </pre>
    </div>
  );
};

export const MarkdownMath: React.FC<MarkdownMathProps> = ({
  content,
  keywords,
  courseHighlights = [],
  animateReveal = false,
  editorialSerif = false,
  isSpeaking = false,
  onSpeak,
  onHighlight,
  onDeleteHighlight,
  onSendToBoard,
}) => {
  const normalizedContent = useMemo(() => normalizeLatexDelimiters(content), [content]);
  const tokens = useMemo(
    () => tokenizeMarkdownPreservingMath(normalizedContent),
    [normalizedContent],
  );

  const [visibleWords, setVisibleWords] = useState<number>(() =>
    animateReveal ? 1 : Number.MAX_SAFE_INTEGER,
  );
  const [copied, setCopied] = useState(false);
  const [selectionText, setSelectionText] = useState('');
  const [highlightSavedId, setHighlightSavedId] = useState<string | null>(null);
  const [pendingUndoHighlight, setPendingUndoHighlight] = useState<{
    id: string;
    excerpt: string;
  } | null>(null);
  const [localHighlights, setLocalHighlights] = useState<HighlightNote[]>([]);
  const [activeDef, setActiveDef] = useState<{ term: string; definition: string } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const mergedHighlights = useMemo(() => {
    const courseSet = new Set(courseHighlights.map((h) => `${h.excerpt}|${h.color}`));
    const dedupedLocal = localHighlights.filter((lh) => !courseSet.has(`${lh.excerpt}|${lh.color}`));
    return [...courseHighlights, ...dedupedLocal];
  }, [localHighlights, courseHighlights]);

  const glossary = useMemo(() => buildMergedGlossary(keywords), [keywords]);
  const keywordRegex = useMemo(() => {
    const keys = Object.keys(glossary)
      .filter((k) => k.length >= 4)
      .sort((a, b) => b.length - a.length);
    if (keys.length === 0) return null;
    return new RegExp(`\\b(${keys.map(escapeRegex).join('|')})\\b`, 'gi');
  }, [glossary]);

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
        return prev + 2;
      });
    }, 24);

    return () => window.clearInterval(interval);
  }, [animateReveal, tokens.length]);

  const isRevealing = visibleWords < tokens.length;
  const displayedText = isRevealing
    ? tokens.slice(0, visibleWords).join('')
    : normalizedContent;

  const inspectSelection = useCallback(() => {
    const sel = window.getSelection();
    const txt = sel?.toString().trim() ?? '';
    if (
      txt.length >= 4 &&
      containerRef.current &&
      sel?.anchorNode &&
      containerRef.current.contains(sel.anchorNode)
    ) {
      setSelectionText(txt.slice(0, 600));
    } else if (!txt) {
      setSelectionText('');
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    let timer: number | undefined;
    const handleSelectionChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(inspectSelection, 120);
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [inspectSelection]);

  const handleCopy = async (textToCopy: string) => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard blocked
    }
  };

  const handleUndoHighlight = (id: string) => {
    setLocalHighlights((prev) => prev.filter((h) => h.id !== id));
    onDeleteHighlight?.(id);
    if (highlightSavedId === id) {
      setHighlightSavedId(null);
    }
    setPendingUndoHighlight(null);
  };

  const triggerHighlight = (excerpt: string, color: HighlightColor = 'amber') => {
    const clean = excerpt.trim();
    if (!onHighlight || !clean) return;
    const createdNote = onHighlight(clean, color);
    const createdId = createdNote?.id || `local_${Date.now()}`;
    if (!createdNote) {
      setLocalHighlights((prev) => [
        {
          id: createdId,
          ownerId: 'local',
          courseId: 'local',
          courseTitle: '',
          excerpt: clean,
          color,
          createdAt: Date.now(),
        },
        ...prev.slice(0, 8),
      ]);
    }
    setHighlightSavedId(createdId);
    setSelectionText('');
    window.getSelection()?.removeAllRanges();
    window.setTimeout(() => {
      setHighlightSavedId((curr) => (curr === createdId ? null : curr));
    }, 4500);
  };

  const pickBestTakeaway = (): string => {
    const rawLines = normalizedContent
      .replace(/```[\s\S]*?```/g, ' ')
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(
        (line) =>
          line.length > 0 &&
          !line.startsWith('|') &&
          !line.startsWith('$$') &&
          !/^#{1,6}\s+/.test(line),
      );

    for (const line of rawLines) {
      const cleanedLine = line
        .replace(/^[-*+]\s+/, '')
        .replace(/^\d+\.\s+/, '')
        .replace(/^>\s+/, '')
        .replace(/[*_`]/g, '')
        .trim();

      const proseChunks = cleanedLine
        .split(/\$\$?[^$]+\$\$?/)
        .map((c) => c.replace(/\s+/g, ' ').trim())
        .filter((c) => c.length >= 16);

      if (proseChunks.length > 0) {
        const bestChunk = proseChunks.sort((a, b) => b.length - a.length)[0];
        const firstSentence = bestChunk.split(/(?<=[.!?])\s+/)[0] || bestChunk;
        return firstSentence.slice(0, 140).trim();
      }
    }

    const fallback = normalizedContent
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\$\$?[^$]+\$\$?/g, ' ')
      .replace(/[*_`$>]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return (fallback.split(/(?<=[.!?])\s+/)[0] || fallback).slice(0, 140).trim();
  };

  const renderAnnotated = (children?: React.ReactNode) =>
    annotateNode(
      children,
      glossary,
      keywordRegex,
      mergedHighlights,
      (term, definition) => setActiveDef({ term, definition }),
      (highlightId, text) => {
        if (!onDeleteHighlight && !localHighlights.some((h) => h.id === highlightId)) return;
        setPendingUndoHighlight({ id: highlightId, excerpt: text });
      },
    );

  const markdownComponents = useMemo(
    () => ({
      h1: ({ children }: { children?: React.ReactNode }) => (
        <h1>{renderAnnotated(children)}</h1>
      ),
      h2: ({ children }: { children?: React.ReactNode }) => (
        <h2>{renderAnnotated(children)}</h2>
      ),
      h3: ({ children }: { children?: React.ReactNode }) => (
        <h3>{renderAnnotated(children)}</h3>
      ),
      h4: ({ children }: { children?: React.ReactNode }) => (
        <h4>{renderAnnotated(children)}</h4>
      ),
      blockquote: ({ children }: { children?: React.ReactNode }) => (
        <blockquote>{renderAnnotated(children)}</blockquote>
      ),
      p: ({ children }: { children?: React.ReactNode }) => <p>{renderAnnotated(children)}</p>,
      li: ({ children }: { children?: React.ReactNode }) => (
        <li>{renderAnnotated(children)}</li>
      ),
      td: ({ children }: { children?: React.ReactNode }) => (
        <td>{renderAnnotated(children)}</td>
      ),
      pre: ({ children }: { children?: React.ReactNode }) => {
        if (React.isValidElement<{ className?: string; children?: React.ReactNode }>(children)) {
          const cls = children.props.className || '';
          const langMatch = cls.match(/language-([a-z0-9_-]+)/i);
          const lang = langMatch?.[1] || 'code';
          const rawCode = String(children.props.children ?? '').replace(/\n$/, '');
          return <FencedCodeBlock language={lang} code={rawCode} />;
        }
        return <pre>{children}</pre>;
      },
      a: ({ href, children }: { href?: string; children?: React.ReactNode }) => {
        if (href && /^(https?:\/\/|mailto:|\/|#)/i.test(href)) {
          return (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-neutral-400 underline-offset-2 hover:opacity-80"
            >
              {children}
            </a>
          );
        }
        return <span>[{renderAnnotated(children)}]{href ? `(${href})` : ''}</span>;
      },
    }),
    [glossary, keywordRegex, mergedHighlights],
  );

  return (
    <div
      ref={containerRef}
      onMouseUp={inspectSelection}
      onTouchEnd={() => window.setTimeout(inspectSelection, 160)}
      className="group relative"
    >
      {selectionText && (
        <div
          data-testid="selection-pill-toolbar"
          className="mb-2 inline-flex flex-wrap items-center gap-1.5 rounded-full bg-white dark:bg-[#1E1E24] px-2.5 py-1.5 shadow-lg ring-1 ring-black/5 dark:ring-white/10"
        >
          <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 px-1.5">
            Highlight:
          </span>
          {(
            [
              { color: 'amber', label: 'Amber', cls: 'bg-amber-200/90 text-amber-950' },
              { color: 'cobalt', label: 'Sky', cls: 'bg-sky-200/90 text-sky-950' },
              { color: 'emerald', label: 'Mint', cls: 'bg-emerald-200/90 text-emerald-950' },
            ] as const
          ).map((swatch) => (
            <button
              key={swatch.color}
              type="button"
              onClick={() => triggerHighlight(selectionText, swatch.color)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${swatch.cls} hover:opacity-90`}
            >
              {swatch.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleCopy(selectionText)}
            className="rounded-full px-2.5 py-1 text-[11px] font-medium bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200 hover:opacity-90"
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
              className="rounded-full px-2.5 py-1 text-[11px] font-medium bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D] hover:opacity-90"
            >
              Pin
            </button>
          )}
        </div>
      )}

      {pendingUndoHighlight && (
        <div
          data-testid="undo-highlight-banner"
          className="mb-2 inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#1E1E24] px-3 py-1 shadow-md ring-1 ring-black/5 dark:ring-white/10 text-xs"
        >
          <span className="text-neutral-600 dark:text-neutral-300 max-w-[180px] truncate">
            &ldquo;{pendingUndoHighlight.excerpt}&rdquo;
          </span>
          <button
            type="button"
            onClick={() => handleUndoHighlight(pendingUndoHighlight.id)}
            className="inline-flex items-center gap-1 rounded-full bg-red-600 text-white px-2.5 py-0.5 text-[11px] font-semibold hover:opacity-90"
          >
            <RotateCcw className="w-3 h-3" />
            Remove Highlight
          </button>
          <button
            type="button"
            onClick={() => setPendingUndoHighlight(null)}
            aria-label="Keep highlight"
            className="w-5 h-5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 inline-flex items-center justify-center text-neutral-500"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      <div
        className={`max-w-none text-[14.5px] sm:text-[15px] leading-[1.78] ${
          editorialSerif ? 'font-serif-prose' : ''
        } [&_h2]:text-[16px] [&_h2]:font-bold [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-[15px] [&_h3]:font-bold [&_h3]:mt-3.5 [&_h3]:mb-1.5 [&_h4]:text-[14px] [&_h4]:font-bold [&_h4]:mt-3 [&_h4]:mb-1 [&_p]:my-2.5 [&_ul]:my-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1.5 [&_blockquote]:my-3 [&_blockquote]:pl-3.5 [&_blockquote]:border-l-2 [&_blockquote]:border-neutral-300 [&_blockquote]:dark:border-neutral-700 [&_blockquote]:text-neutral-600 [&_blockquote]:dark:text-neutral-300 [&_:not(pre)>code]:font-code-mono [&_:not(pre)>code]:text-[13px] [&_:not(pre)>code]:bg-white/80 [&_:not(pre)>code]:dark:bg-neutral-900 [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:rounded-md [&_table]:w-full [&_table]:my-3 [&_table]:text-xs [&_th]:text-left [&_th]:py-2 [&_th]:px-2 [&_td]:py-2 [&_td]:px-2`}
      >
        <ReactMarkdown
          remarkPlugins={[[remarkGfm, { singleTilde: false }], remarkMath]}
          rehypePlugins={[rehypeKatex]}
          components={markdownComponents}
        >
          {displayedText}
        </ReactMarkdown>
        {isRevealing && (
          <span
            aria-hidden="true"
            className="inline-block w-2 h-2 rounded-full bg-neutral-900 dark:bg-white align-middle ml-1 animate-pulse"
          />
        )}
      </div>

      {/* Keyword Definition Popover Card (Portaled to document.body above all ancestors) */}
      {activeDef &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="note"
            aria-label={`Definition of ${activeDef.term}`}
            className="fixed bottom-[76px] left-4 right-4 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-md z-[70] rounded-2xl bg-white/96 dark:bg-[#1A1A20]/96 backdrop-blur-xl p-3.5 shadow-[0_14px_38px_rgba(0,0,0,0.22)] ring-1 ring-black/5 dark:ring-white/10 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold capitalize text-neutral-950 dark:text-white">
                <BookOpen className="w-3.5 h-3.5 text-neutral-500" />
                {activeDef.term}
              </span>
              <button
                type="button"
                onClick={() => setActiveDef(null)}
                aria-label="Close definition"
                className="w-6 h-6 rounded-full bg-[#F4F4F6] dark:bg-[#222229] inline-flex items-center justify-center text-neutral-600 dark:text-neutral-300"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {activeDef.definition}
            </p>
            <div className="flex items-center gap-1.5 pt-0.5">
              {onHighlight && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHighlight(`${activeDef.term}: ${activeDef.definition}`, 'amber');
                    setActiveDef(null);
                  }}
                  className="rounded-full bg-[#F4F4F6] dark:bg-[#222229] px-2.5 py-1 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200"
                >
                  Save Note
                </button>
              )}
              {onSendToBoard && (
                <button
                  type="button"
                  onClick={() => {
                    onSendToBoard(`${activeDef.term}: ${activeDef.definition}`);
                    setActiveDef(null);
                  }}
                  className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-2.5 py-1 text-[11px] font-semibold"
                >
                  Pin to Board
                </button>
              )}
            </div>
          </div>,
          document.body,
        )}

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
              const target = selectionText || pickBestTakeaway();
              triggerHighlight(target, 'amber');
            }}
            aria-label="Highlight key takeaway"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
              highlightSavedId
                ? 'bg-amber-200 text-amber-950 dark:bg-amber-400/30 dark:text-amber-100 shadow-xs'
                : 'text-neutral-700 dark:text-neutral-200 bg-white dark:bg-[#24242B] shadow-[0_1px_4px_rgba(0,0,0,0.04)] hover:opacity-85'
            }`}
          >
            <Highlighter className="w-3.5 h-3.5" />
            {highlightSavedId ? 'Highlighted!' : 'Highlight'}
          </button>
        )}
        {highlightSavedId && (
          <button
            type="button"
            onClick={() => handleUndoHighlight(highlightSavedId)}
            aria-label="Undo last highlight"
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 hover:opacity-85 transition-opacity"
          >
            <RotateCcw className="w-3 h-3" />
            Undo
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
