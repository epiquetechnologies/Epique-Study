import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronLeft,
  ClipboardPaste,
  History,
  Loader2,
  Mic,
  MicOff,
  PenTool,
  Plus,
  Send,
  Sparkles,
} from 'lucide-react';
import type {
  AppSettings,
  Course,
  DiagramSpec,
  HighlightColor,
  StudyMessage,
} from '../types/study';
import { cleanTextForSpeech } from '../utils/analytics';
import { LiveWhiteboard } from './LiveWhiteboard';
import { MarkdownMath } from './MarkdownMath';

interface TutorStudioViewProps {
  course: Course;
  isFreshDraft: boolean;
  savedCourses: Course[];
  messages: StudyMessage[];
  settings: AppSettings;
  onChangeDraftSubject: (subject: string) => void;
  onStartFreshChat: () => void;
  onSelectSavedCourse: (courseId: string) => void;
  onSendMessage: (
    prompt: string,
    whiteboardImageBase64?: string,
    options?: { isRetry?: boolean },
  ) => Promise<void>;
  onHighlight: (excerpt: string, color: HighlightColor) => void;
  onBackHome: () => void;
  whiteboardSnapshot: string | null;
  onSaveWhiteboardSnapshot: (courseId: string, dataUrl: string) => void;
  externalSending?: boolean;
  externalError?: string | null;
}

const STUDIO_SUBJECTS = [
  'Mathematics',
  'Physics',
  'Calculus',
  'Geography',
  'Chemistry',
  'Biology',
  'Economics',
  'Computer Science',
];

const SUBJECT_SUGGESTIONS: Record<string, string[]> = {
  Mathematics: [
    'Solve x² − 5x + 6 = 0 step-by-step & graph parabola',
    'Explain discriminant b² − 4ac & vertex form',
    'Compare factoring vs completing the square',
  ],
  Physics: [
    'Sketch projectile velocity vectors at launch & apex',
    'Derive maximum height H_max & horizontal range',
    'Draw a free-body diagram on a 30° incline',
  ],
  Calculus: [
    'Visualize Riemann sums approaching ∫ x² dx',
    'Derive the tangent line slope limit at x = 2',
    'Explain the Fundamental Theorem of Calculus',
  ],
  Geography: [
    'Diagram oceanic-continental subduction & volcano arc',
    'Illustrate orographic rain shadow precipitation',
    'Show how meandering rivers form oxbow lakes',
  ],
  Chemistry: [
    'Draw tetrahedral sp³ geometry of CH₄ (109.5°)',
    'Graph exothermic vs endothermic activation energy',
    'Compare ionic crystal lattice vs covalent bonds',
  ],
  Biology: [
    'Diagram ATP yield across glycolysis & Krebs cycle',
    'Contrast mitosis vs meiosis chromosome division',
    'Illustrate enzyme lock-and-key active site fit',
  ],
  Economics: [
    'Graph supply-demand equilibrium & price ceiling loss',
    'Explain marginal cost vs marginal revenue curves',
    'Compare monetary policy vs fiscal stimulus effects',
  ],
  'Computer Science': [
    'Draw binary search tree insertion & O(log n) lookup',
    'Trace breadth-first search (BFS) vs depth-first (DFS)',
    'Visualize recursion call stack for merge sort',
  ],
};

function getContextualSuggestions(course: Course, messages: StudyMessage[]): string[] {
  const titleLower = course.title.toLowerCase();
  const lastContent = (messages[messages.length - 1]?.content || '').toLowerCase();

  if (messages.length > 0) {
    if (titleLower.includes('quadratic') || lastContent.includes('quadratic') || lastContent.includes('parabola')) {
      return [
        'Graph a new quadratic with two complex roots',
        'Quiz me on finding the vertex from ax² + bx + c',
        'Show how completing the square derives the formula',
      ];
    }
    if (course.subject === 'Physics' || lastContent.includes('velocity')) {
      return [
        'What changes if launch angle increases to 60°?',
        'Graph vertical velocity v_y(t) vs time t',
        'Give me a 2-step numerical practice problem',
      ];
    }
    if (course.subject === 'Calculus' || lastContent.includes('integral')) {
      return [
        'Double the subintervals n and compare error',
        'Derive the antiderivative rule visually',
        'Give me a definite integral check question',
      ];
    }
    return [
      `Draw another labeled diagram for ${course.subject}`,
      'Walk through a worked numerical example',
      'Quiz me with one conceptual check question',
    ];
  }

  return SUBJECT_SUGGESTIONS[course.subject] ?? SUBJECT_SUGGESTIONS.Mathematics;
}

export const TutorStudioView: React.FC<TutorStudioViewProps> = ({
  course,
  isFreshDraft,
  savedCourses,
  messages,
  settings,
  onChangeDraftSubject,
  onStartFreshChat,
  onSelectSavedCourse,
  onSendMessage,
  onHighlight,
  onBackHome,
  whiteboardSnapshot,
  onSaveWhiteboardSnapshot,
  externalSending = false,
  externalError = null,
}) => {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [activeDiagram, setActiveDiagram] = useState<DiagramSpec | null>(null);
  const [pinnedBoardText, setPinnedBoardText] = useState<string | null>(null);
  const [boardOpen, setBoardOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const feedScrollRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<unknown>(null);
  const prevCourseIdRef = useRef<string>(course.id);
  const prevMsgCountRef = useRef<number>(messages.length);
  const lastSpokenIdRef = useRef<string | null>(null);

  const isBusy = sending || externalSending;
  const visibleError = errorMsg || externalError;
  const contextualSuggestions = useMemo(
    () => getContextualSuggestions(course, messages),
    [course, messages],
  );

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setHistoryOpen(false);
    setBoardOpen(false);
  }, [course.id]);

  useEffect(() => {
    const withDiagrams = messages.filter((m) => m.hasDiagram && m.diagram);
    if (withDiagrams.length > 0) {
      setActiveDiagram(withDiagrams[withDiagrams.length - 1].diagram ?? null);
    } else {
      setActiveDiagram(null);
    }
  }, [course.id, messages]);

  useEffect(() => {
    const el = feedScrollRef.current;
    if (!el) return;

    if (prevCourseIdRef.current !== course.id) {
      prevCourseIdRef.current = course.id;
      prevMsgCountRef.current = messages.length;
      el.scrollTo({ top: 0 });
      return;
    }

    if (messages.length > prevMsgCountRef.current || isBusy) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
    prevMsgCountRef.current = messages.length;
  }, [course.id, messages.length, isBusy]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      window.speechSynthesis?.cancel();
    };
  }, []);

  const stopSpeech = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    window.speechSynthesis?.cancel();
    setSpeakingMessageId(null);
  };

  const speakMessage = async (msgId: string, rawMarkdown: string) => {
    if (speakingMessageId === msgId) {
      stopSpeech();
      return;
    }
    stopSpeech();
    setSpeakingMessageId(msgId);

    const spokenText = cleanTextForSpeech(rawMarkdown);
    try {
      const resp = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: spokenText }),
      });

      const raw = await resp.text();
      if (resp.ok && raw && !raw.trimStart().startsWith('<')) {
        const data = JSON.parse(raw) as {
          mimeType?: string;
          base64Audio?: string;
        };
        if (data.base64Audio && data.mimeType) {
          const audio = new Audio(`data:${data.mimeType};base64,${data.base64Audio}`);
          audio.playbackRate = settings.voiceRate;
          audioRef.current = audio;
          audio.onended = () => setSpeakingMessageId(null);
          audio.onerror = () => setSpeakingMessageId(null);
          await audio.play();
          return;
        }
      }
    } catch {
      // Fall through to browser Web Speech synthesis
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(spokenText);
      utter.rate = settings.voiceRate;
      utter.onend = () => setSpeakingMessageId(null);
      utter.onerror = () => setSpeakingMessageId(null);
      window.speechSynthesis.speak(utter);
    } else {
      setSpeakingMessageId(null);
    }
  };

  useEffect(() => {
    if (!settings.autoSpeak || messages.length === 0) return;
    const latest = messages[messages.length - 1];
    if (
      latest.role === 'assistant' &&
      latest.animateReveal &&
      lastSpokenIdRef.current !== latest.id
    ) {
      lastSpokenIdRef.current = latest.id;
      speakMessage(latest.id, latest.content);
    }
  }, [messages, settings.autoSpeak]);

  const toggleVoiceInput = async () => {
    if (isListening) {
      try {
        (recognitionRef.current as { stop?: () => void } | null)?.stop?.();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const rec = new SpeechRec() as {
          lang: string;
          interimResults: boolean;
          onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
          onerror: () => void;
          onend: () => void;
          start: () => void;
        };
        rec.lang = 'en-US';
        rec.interimResults = true;
        rec.onresult = (event) => {
          const transcript = Array.from(event.results)
            .map((r) => r[0]?.transcript ?? '')
            .join(' ');
          setInput(transcript);
        };
        rec.onerror = () => setIsListening(false);
        rec.onend = () => setIsListening(false);
        recognitionRef.current = rec;
        setIsListening(true);
        rec.start();
        return;
      } catch {
        setIsListening(false);
      }
    }

    setErrorMsg('Voice recognition is unavailable in this browser context. Type or paste your question.');
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setInput((prev) => (prev ? `${prev} ${text}` : text));
      }
    } catch {
      // Clipboard blocked
    }
  };

  const sendPrompt = async (promptText: string, isRetry = false) => {
    const trimmed = promptText.trim();
    if (!trimmed || isBusy) return;
    if (!isRetry) {
      setInput('');
    }
    setSending(true);
    setErrorMsg(null);
    try {
      await onSendMessage(trimmed, undefined, { isRetry });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not reach AI teacher.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendPrompt(input);
  };

  const handleAskAboutBoard = async (imageBase64: string, notePrompt: string) => {
    if (isBusy) return;
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setBoardOpen(false);
    }
    setSending(true);
    setErrorMsg(null);
    try {
      await onSendMessage(notePrompt, imageBase64);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not analyze whiteboard.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className={`flex flex-col h-[100dvh] w-full ${
        boardOpen ? 'max-w-7xl' : 'max-w-4xl'
      } mx-auto px-3 sm:px-6 pt-2.5 sm:pt-4 pb-2.5 sm:pb-4 gap-2.5 overflow-hidden transition-[max-width] duration-200`}
    >
      {/* Compact Studio Sub-header with `<` Back Button, Optional Board Toggle, Saved & New Chat */}
      <div className="flex items-center justify-between gap-2 relative z-20 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            aria-label="Back to Home courses"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white dark:bg-[#16161A] text-neutral-900 dark:text-neutral-100 shadow-[0_2px_10px_rgba(0,0,0,0.05)] hover:opacity-85 transition-opacity shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="min-w-0">
            <h1 className="text-sm sm:text-lg font-bold text-neutral-950 dark:text-white truncate">
              {isFreshDraft ? 'New Chat' : course.title}
            </h1>
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-neutral-500 dark:text-neutral-400">
              {isFreshDraft ? (
                <select
                  value={course.subject}
                  onChange={(e) => onChangeDraftSubject(e.target.value)}
                  aria-label="Choose subject for new chat"
                  className="bg-transparent font-semibold text-neutral-700 dark:text-neutral-300 focus:outline-none cursor-pointer"
                >
                  {STUDIO_SUBJECTS.map((s) => (
                    <option key={s} value={s} className="bg-white dark:bg-[#16161A]">
                      {s}
                    </option>
                  ))}
                </select>
              ) : (
                <span>
                  {course.subject} · <span className="font-tabular font-semibold">{course.mastery}%</span> mastery
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Controls: Optional Whiteboard Expand Toggle, Saved Chats Dropdown, New Chat */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setBoardOpen((v) => !v)}
            aria-expanded={boardOpen}
            aria-label={boardOpen ? 'Collapse whiteboard' : 'Expand whiteboard'}
            className={`relative inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              boardOpen
                ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                : 'bg-white dark:bg-[#16161A] text-neutral-700 dark:text-neutral-200 shadow-[0_2px_10px_rgba(0,0,0,0.045)] hover:opacity-85'
            }`}
          >
            <PenTool className="w-3 h-3" />
            <span>Board</span>
            {activeDiagram && !boardOpen && (
              <span className="w-1.5 h-1.5 rounded-full bg-neutral-900 dark:bg-white" />
            )}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setHistoryOpen((o) => !o)}
              aria-expanded={historyOpen}
              aria-label="Open saved chats"
              className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#16161A] text-neutral-800 dark:text-neutral-200 px-3 py-1.5 text-xs font-semibold shadow-[0_2px_10px_rgba(0,0,0,0.045)] hover:opacity-85 whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Saved</span>
              <span className="font-tabular opacity-75">({savedCourses.length})</span>
              <ChevronDown className={`w-3 h-3 transition-transform ${historyOpen ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {historyOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.97 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 mt-2 w-72 max-h-72 overflow-y-auto no-scrollbar rounded-[22px] bg-white dark:bg-[#1A1A20] shadow-[0_14px_38px_rgba(0,0,0,0.16)] p-2 z-40"
                >
                  <p className="px-3 py-1.5 text-[11px] font-semibold text-neutral-400">
                    Saved Chats & Courses
                  </p>
                  {savedCourses.map((c) => {
                    const isSelected = !isFreshDraft && c.id === course.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onSelectSavedCourse(c.id);
                          setHistoryOpen(false);
                        }}
                        className={`w-full text-left rounded-2xl px-3 py-2 text-xs transition-colors ${
                          isSelected
                            ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                            : 'hover:bg-[#F4F4F6] dark:hover:bg-[#24242C] text-neutral-900 dark:text-neutral-100'
                        }`}
                      >
                        <p className="font-semibold truncate">{c.title}</p>
                        <p className="text-[11px] opacity-70 truncate">
                          {c.subject} · <span className="font-tabular">{c.mastery}%</span>
                        </p>
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={onStartFreshChat}
            aria-label="Start new chat"
            className="inline-flex items-center gap-1 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 py-1.5 text-xs font-semibold hover:opacity-90 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>
      </div>

      {/* Complete Expanded Chat Stage + On-Demand Expandable Whiteboard */}
      <div
        className={`flex-1 min-h-0 flex flex-col ${
          boardOpen ? 'lg:grid lg:grid-cols-12 lg:gap-4' : ''
        } items-stretch overflow-hidden`}
      >
        {/* Expandable Whiteboard: Full-Screen Sheet on Mobile, Split Column on Desktop */}
        {boardOpen && (
          <section
            aria-label="Interactive Whiteboard"
            className="fixed inset-0 z-50 bg-[#F4F4F6] dark:bg-[#0B0B0D] p-2.5 flex flex-col lg:static lg:inset-auto lg:z-auto lg:bg-transparent lg:dark:bg-transparent lg:p-0 lg:order-2 lg:col-span-6 lg:h-full lg:min-h-0"
          >
            <LiveWhiteboard
              diagram={activeDiagram}
              courseId={course.id}
              theme={settings.theme}
              pinnedText={pinnedBoardText}
              onClearPinnedText={() => setPinnedBoardText(null)}
              onAskAiAboutBoard={handleAskAboutBoard}
              initialUserSnapshot={whiteboardSnapshot}
              onSaveSnapshot={onSaveWhiteboardSnapshot}
              onCloseBoard={() => setBoardOpen(false)}
            />
          </section>
        )}

        {/* Complete Expanded Chat Feed & Composer */}
        <section
          className={`${
            boardOpen ? 'lg:order-1 lg:col-span-6' : ''
          } flex-1 min-h-0 flex flex-col rounded-[24px] bg-white dark:bg-[#16161A] shadow-[0_2px_18px_rgba(0,0,0,0.045)] overflow-hidden`}
        >
          <div
            ref={feedScrollRef}
            className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3.5 sm:px-5 py-4 space-y-3 scroll-fade-y"
          >
            {messages.length === 0 && !isBusy ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-3 py-4">
                <Sparkles className="w-5 h-5 text-neutral-400 mb-2" />
                <h2 className="text-base sm:text-xl font-bold text-neutral-950 dark:text-white">
                  Fresh {course.subject} Session
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 max-w-sm">
                  Previous chats stay in Saved. Ask anything or tap Board whenever you want to sketch.
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2 max-w-lg">
                  {contextualSuggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => sendPrompt(suggestion)}
                      className="rounded-2xl bg-[#F4F4F6] dark:bg-[#222229] px-3.5 py-2 text-left text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-[#EAEAEF] dark:hover:bg-[#2C2C35] transition-colors"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[92%] sm:max-w-[85%] rounded-[20px] px-3.5 sm:px-4 py-3 ${
                        isUser
                          ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                          : 'bg-[#F4F4F6] dark:bg-[#202026] text-neutral-950 dark:text-neutral-100'
                      }`}
                    >
                      {isUser ? (
                        <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                          {msg.content}
                        </p>
                      ) : (
                        <>
                          <MarkdownMath
                            content={msg.content}
                            animateReveal={msg.animateReveal}
                            editorialSerif={settings.editorialSerif}
                            isSpeaking={speakingMessageId === msg.id}
                            onSpeak={() => speakMessage(msg.id, msg.content)}
                            onHighlight={onHighlight}
                            onSendToBoard={(snippet) => {
                              setPinnedBoardText(snippet);
                              setBoardOpen(true);
                            }}
                          />
                          {msg.hasDiagram && msg.diagram && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveDiagram(msg.diagram ?? null);
                                setBoardOpen(true);
                              }}
                              className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3.5 py-1.5 text-[11px] font-semibold hover:opacity-90 transition-opacity"
                            >
                              <PenTool className="w-3 h-3" />
                              Open Board: {msg.diagram.title}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </motion.div>
                );
              })
            )}

            {isBusy && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 px-1"
              >
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Composing explanation and preparing visual diagram...</span>
              </motion.div>
            )}
          </div>

          {visibleError && (
            <div className="mx-3.5 mb-2 rounded-2xl bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
              <span className="truncate">{visibleError}</span>
              {messages.length > 0 && messages[messages.length - 1].role === 'user' && !isBusy && (
                <button
                  type="button"
                  onClick={() => sendPrompt(messages[messages.length - 1].content, true)}
                  className="rounded-full bg-red-700 dark:bg-red-400 text-white dark:text-neutral-950 px-3 py-1 text-[11px] font-semibold shrink-0 hover:opacity-90"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {/* Contextual Suggestions Without Any Horizontal Scrollbar */}
          {messages.length > 0 && (
            <div className="px-3.5 py-1.5 flex flex-wrap items-center gap-1.5">
              {contextualSuggestions.slice(0, 2).map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => sendPrompt(chip)}
                  className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:opacity-80 transition-opacity truncate max-w-full"
                >
                  {chip}
                </button>
              ))}
            </div>
          )}

          {/* Compact Composer */}
          <form
            onSubmit={handleSubmit}
            className="p-2 sm:p-2.5 bg-[#F8F8FA] dark:bg-[#1C1C22] flex items-center gap-1.5 sm:gap-2"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
              className={`inline-flex items-center justify-center w-9 h-9 rounded-full transition-colors shrink-0 ${
                isListening
                  ? 'bg-red-600 text-white'
                  : 'bg-white dark:bg-[#26262E] text-neutral-700 dark:text-neutral-200 shadow-xs hover:opacity-85'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handlePaste}
              aria-label="Paste into prompt"
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-full bg-white dark:bg-[#26262E] text-neutral-700 dark:text-neutral-200 shadow-xs hover:opacity-85 shrink-0"
            >
              <ClipboardPaste className="w-4 h-4" />
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              aria-label="Message the AI tutor"
              placeholder={isListening ? 'Listening...' : `Ask ${course.subject} or request a diagram...`}
              className="flex-1 min-w-0 rounded-full bg-white dark:bg-[#121216] px-3.5 py-2 text-xs sm:text-sm text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
            />

            <button
              type="submit"
              disabled={!input.trim() || isBusy}
              aria-label="Send message"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] disabled:opacity-35 hover:opacity-90 transition-opacity shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
