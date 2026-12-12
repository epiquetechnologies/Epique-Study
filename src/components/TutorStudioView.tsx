import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  ChevronLeft,
  ClipboardList,
  Clock,
  ExternalLink,
  FileDown,
  FilePlus2,
  FileText,
  Globe,
  History,
  Layers,
  ListChecks,
  Loader2,
  Mic,
  MicOff,
  MoreVertical,
  Paperclip,
  PenTool,
  Plus,
  RotateCw,
  Search,
  Send,
  Share2,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  ChatAttachment,
  Course,
  DiagramSpec,
  EducationalResource,
  HighlightColor,
  HighlightNote,
  ReferenceImage,
  StudyMessage,
  TextbookSubtopic,
} from '../types/study';
import { cleanTextForSpeech } from '../utils/analytics';
import { exportStudyToPdf, shareStudySession } from '../utils/pdfExport';
import { evaluateSafeExpression, normalizeMathExpression } from '../utils/safeExpr';
import { apiUrl, isNativeAndroid, isNativeStandaloneApp } from '../utils/api';
import {
  nativeSearchResources,
  nativeSpeakWithAndroidTts,
  nativeStartVoiceInput,
  nativeStopAndroidTts,
  nativeTtsRequest,
} from '../utils/mobileServices';
import {
  InteractiveStudyWidgets,
  type DynamicUiCallbackPayload,
} from './InteractiveStudyWidgets';
import { DiagramPreviewSvg, LiveWhiteboard } from './LiveWhiteboard';
import { MarkdownMath } from './MarkdownMath';

interface TutorStudioViewProps {
  course: Course;
  isFreshDraft: boolean;
  savedCourses: Course[];
  messages: StudyMessage[];
  courseHighlights?: HighlightNote[];
  settings: AppSettings;
  onChangeDraftSubject: (subject: string) => void;
  onStartFreshChat: () => void;
  onSelectSavedCourse: (courseId: string) => void;
  onLoadSubtopicLesson?: (subtopic: TextbookSubtopic) => void;
  onWidgetSolved?: (widgetId: string) => void;
  onRenameCourse: (courseId: string, title: string, subject: string) => void;
  onDeleteCourse: (courseId: string) => void;
  onLogStudyMinutes?: (minutes: number) => void;
  onSendMessage: (
    prompt: string,
    whiteboardImageBase64?: string,
    options?: { isRetry?: boolean; attachments?: ChatAttachment[] },
  ) => Promise<void>;
  onUseOfflineFallback?: (prompt: string) => void;
  onHighlight: (excerpt: string, color: HighlightColor) => void;
  onDeleteHighlight?: (id: string) => void;
  onUpdateSettings?: (patch: Partial<AppSettings>) => void;
  onBackHome: () => void;
  whiteboardSnapshot: string | null;
  onSaveWhiteboardSnapshot: (courseId: string, dataUrl: string) => void;
  externalSending?: boolean;
  externalError?: string | null;
}

const STUDIO_SUBJECTS = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'Geography',
  'History',
  'English',
  'Economics',
];

const SUBJECT_SUGGESTIONS: Record<string, string[]> = {
  Mathematics: [
    'Solve x² − 5x + 6 = 0 step-by-step & graph parabola',
    'Give me a multiple-choice & dropdown quiz on circle theorems',
    'Give me a ZIMSEC structured question on quadratic formula',
  ],
  Physics: [
    'Sketch projectile velocity vectors & test me with a quiz',
    'Create a dropdown fill-in check on Newton’s laws & momentum',
    'Give me a structured practical question on moments & hydraulics',
  ],
  Chemistry: [
    'Explain ionic vs covalent bonding with interactive widgets',
    'Order steps for titration & give a mole stoichiometry check',
    'Test me on the Haber & Contact processes',
  ],
  Biology: [
    'Illustrate the human heart chambers & double circulation',
    'Draw an animal cell diagram and test organelles with widgets',
    'Give a ZIMSEC structured exam check on villi & enzymes',
  ],
  'Computer Science': [
    'Draw binary search steps & test me with a sorting check',
    'Quiz me on AND/OR/NAND truth tables',
    'Explain hexadecimal conversion with dropdown practice',
  ],
  Geography: [
    'Diagram oceanic-continental subduction & volcano arc',
    'Illustrate orographic rain shadow precipitation',
    'Show how meandering rivers form oxbow lakes',
  ],
  History: [
    'Summarize Great Zimbabwe trade routes & quiz me',
    'Order key treaties & liberation milestones chronologically',
    'Give a structured essay plan on Mutapa diplomacy',
  ],
  English: [
    'Coach me on 150-word ZIMSEC summary condensation',
    'Give an interactive register & tone dropdown exercise',
    'Outline a balanced argumentative essay structure',
  ],
  Economics: [
    'Graph supply-demand equilibrium & price ceiling loss',
    'Quiz me on price elasticity of demand calculations',
    'Compare monetary policy vs fiscal stimulus effects',
  ],
};

function getContextualSuggestions(course: Course, messages: StudyMessage[]): string[] {
  const titleLower = course.title.toLowerCase();
  const lastContent = (messages[messages.length - 1]?.content || '').toLowerCase();

  if (messages.length > 0) {
    if (titleLower.includes('heart') || lastContent.includes('ventricle') || lastContent.includes('atrium')) {
      return [
        'Compare oxygenated vs deoxygenated blood flow path',
        'Why is the left ventricle wall thicker than the right?',
        'Give me an interactive valve & chamber sequence quiz',
      ];
    }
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
    return [
      `Quiz me on ${course.subject} with multiple-choice & dropdowns`,
      'Create an interactive step-ordering exercise',
      'Give me a structured exam question with mark scheme',
    ];
  }

  return SUBJECT_SUGGESTIONS[course.subject] ?? SUBJECT_SUGGESTIONS.Mathematics;
}

const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;

const STEM_FORMULAS: Record<string, Array<{ name: string; formula: string; note: string }>> = {
  Mathematics: [
    { name: 'Quadratic Formula', formula: '$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$', note: 'Roots of $ax^2 + bx + c = 0$' },
    { name: 'Sine & Cosine Rules', formula: '$\\frac{a}{\\sin A} = \\frac{b}{\\sin B}$, $c^2 = a^2 + b^2 - 2ab\\cos C$', note: 'General non-right triangles' },
    { name: 'Power Rule (Derivatives & Integrals)', formula: '$\\frac{d}{dx}x^n = nx^{n-1}$, $\\int x^n\\,dx = \\frac{x^{n+1}}{n+1} + C$', note: 'Valid for $n \\neq -1$' },
    { name: 'Circle & Sector Geometry', formula: '$A = \\pi r^2$, $\\text{Arc} = r\\theta$, $\\text{Area}_{\\text{sec}} = \\frac{1}{2}r^2\\theta$', note: 'With central angle $\\theta$ in radians' },
  ],
  Physics: [
    { name: 'SUVAT Kinematics', formula: '$v = u + at$, $s = ut + \\frac{1}{2}at^2$, $v^2 = u^2 + 2as$', note: 'Constant linear acceleration' },
    { name: "Newton's Second Law & Momentum", formula: '$F_{\\text{net}} = ma = \\frac{\\Delta p}{\\Delta t}$, $p = mv$', note: 'Force equals rate of momentum change' },
    { name: 'Mechanical Energy & Work', formula: '$E_k = \\frac{1}{2}mv^2$, $E_p = mgh$, $W = Fd\\cos\\theta$', note: 'Conservation in isolated systems' },
    { name: "Ohm's Law & Electrical Power", formula: '$V = IR$, $P = IV = I^2R = \\frac{V^2}{R}$', note: 'DC & resistive circuit analysis' },
  ],
  Chemistry: [
    { name: 'Mole Relations', formula: '$n = \\frac{m}{M_r}$, $n = C \\times V$, $pV = nRT$', note: 'Mass, solution concentration & ideal gas' },
    { name: 'Percentage Yield', formula: '$\\%\\text{Yield} = \\frac{\\text{Actual Yield}}{\\text{Theoretical Yield}} \\times 100\\%$', note: 'Reaction efficiency metric' },
    { name: 'Enthalpy Change (Calorimetry)', formula: '$q = mc\\Delta T$, $\\Delta H = -\\frac{q}{n}$', note: 'Specific heat capacity $c \\approx 4.18\\text{ J g}^{-1}\\text{K}^{-1}$' },
    { name: 'pH & Acid Dissociation', formula: '$\\text{pH} = -\\log_{10}[\\text{H}^+]$, $K_w = [\\text{H}^+][\\text{OH}^-] = 10^{-14}$', note: 'Aqueous solutions at $25^\\circ\\text{C}$' },
  ],
  Biology: [
    { name: 'Magnification Formula', formula: '$\\text{Magnification} = \\frac{\\text{Image Size}}{\\text{Actual Size}}$', note: 'Keep units consistent ($1\\text{ mm} = 1000\\,\\mu\\text{m}$)' },
    { name: 'Photosynthesis Equation', formula: '$6\\text{CO}_2 + 6\\text{H}_2\\text{O} \\xrightarrow{\\text{light}} \\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\text{O}_2$', note: 'Occurs inside leaf chloroplasts' },
    { name: 'Aerobic Respiration', formula: '$\\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\text{O}_2 \\rightarrow 6\\text{CO}_2 + 6\\text{H}_2\\text{O} + \\text{ATP}$', note: 'Mitochondrial energy release' },
    { name: 'Hardy-Weinberg Equilibrium', formula: '$p + q = 1$, $p^2 + 2pq + q^2 = 1$', note: 'Population allele & genotype frequencies' },
  ],
  Economics: [
    { name: 'Price Elasticity of Demand', formula: '$\\text{PED} = \\frac{\\%\\Delta Q_d}{\\%\\Delta P}$', note: 'Inelastic if $|\\text{PED}| < 1$, elastic if $> 1$' },
    { name: 'GDP Expenditure Identity', formula: '$Y = C + I + G + (X - M)$', note: 'Aggregate demand components' },
    { name: 'Multiplier Effect', formula: '$k = \\frac{1}{1 - \\text{MPC}} = \\frac{1}{\\text{MPW}}$', note: 'Total income expansion from autonomous spending' },
  ],
};

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export const TutorStudioView: React.FC<TutorStudioViewProps> = ({
  course,
  isFreshDraft,
  savedCourses,
  messages,
  courseHighlights = [],
  settings,
  onChangeDraftSubject,
  onStartFreshChat,
  onSelectSavedCourse,
  onLoadSubtopicLesson,
  onWidgetSolved,
  onRenameCourse,
  onDeleteCourse,
  onLogStudyMinutes,
  onSendMessage,
  onUseOfflineFallback,
  onHighlight,
  onDeleteHighlight,
  onUpdateSettings,
  onBackHome,
  whiteboardSnapshot,
  onSaveWhiteboardSnapshot,
  externalSending = false,
  externalError = null,
}) => {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [activeDiagram, setActiveDiagram] = useState<DiagramSpec | null>(null);
  const [pinnedBoardText, setPinnedBoardText] = useState<string | null>(null);
  const [boardOpen, setBoardOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameTitle, setRenameTitle] = useState('');
  const [renameSubject, setRenameSubject] = useState(course.subject);
  const [flashcardsOpen, setFlashcardsOpen] = useState(false);
  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [flashcardFlipped, setFlashcardFlipped] = useState(false);
  const [flashcardShuffleOrder, setFlashcardShuffleOrder] = useState<number[] | null>(null);
  const [masteredTerms, setMasteredTerms] = useState<Record<string, boolean>>({});
  const [flashcardReviewOnly, setFlashcardReviewOnly] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [activeSubtopicId, setActiveSubtopicId] = useState<string | null>(null);
  const [thinkingLabel, setThinkingLabel] = useState<'Thinking...' | 'Contemplating...'>('Thinking...');
  const [waitlist, setWaitlist] = useState<{
    prompt: string;
    secondsLeft: number;
    attempt: number;
    active: boolean;
  } | null>(null);
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [resourceQuery, setResourceQuery] = useState('');
  const [resourceLoading, setResourceLoading] = useState(false);
  const [resourceImages, setResourceImages] = useState<ReferenceImage[]>([]);
  const [resourceList, setResourceList] = useState<EducationalResource[]>([]);
  const [resourceError, setResourceError] = useState<string | null>(null);

  // Educational Studio Modals: Practice Test Builder, Scientific Calc/Solver/Formulas, Study Summary, Blank Board trigger
  const [forceBlankBoardNonce, setForceBlankBoardNonce] = useState(0);
  const [testBuilderOpen, setTestBuilderOpen] = useState(false);
  const [testTopic, setTestTopic] = useState('');
  const [testCount, setTestCount] = useState(10);
  const [testFormat, setTestFormat] = useState<'Mixed' | 'Multiple Choice' | 'Short Answer'>('Mixed');
  const [testDifficulty, setTestDifficulty] = useState<'Foundation' | 'Standard' | 'Challenge'>('Standard');
  const [toolsModalOpen, setToolsModalOpen] = useState(false);
  const [toolsTab, setToolsTab] = useState<'calculator' | 'formulas'>('calculator');
  const [calcExpr, setCalcExpr] = useState('sqrt(144) + 2*sin(pi/6)');
  const [quadA, setQuadA] = useState('1');
  const [quadB, setQuadB] = useState('-5');
  const [quadC, setQuadC] = useState('6');
  const [formulaSubject, setFormulaSubject] = useState<string>(
    STEM_FORMULAS[course.subject] ? course.subject : 'Mathematics',
  );
  const [summaryOpen, setSummaryOpen] = useState(false);

  // Study Focus Timer state (25 min Pomodoro toggleable)
  const [timerActive, setTimerActive] = useState(false);
  const [timerSecondsLeft, setTimerSecondsLeft] = useState(25 * 60);

  const feedScrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<unknown>(null);
  const prevCourseIdRef = useRef<string>(course.id);
  const prevMsgCountRef = useRef<number>(messages.length);
  const lastSpokenIdRef = useRef<string | null>(null);
  const lastAutoBoardIdRef = useRef<string | null>(null);

  const isBusy = sending || externalSending;
  const visibleError = errorMsg || externalError;
  const latestMessageDiagram = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.hasDiagram && m.diagram && m.diagram.steps?.length > 0) {
        return m.diagram;
      }
    }
    const activeSub = course.subtopicLessons?.find((s) => s.id === activeSubtopicId);
    return activeSub?.diagram ?? null;
  }, [messages, course.subtopicLessons, activeSubtopicId]);
  const effectiveDiagram = activeDiagram ?? latestMessageDiagram;
  const contextualSuggestions = useMemo(
    () => getContextualSuggestions(course, messages),
    [course, messages],
  );

  const sessionFlashcards = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of messages) {
      if (m.keywords) {
        for (const kw of m.keywords) {
          if (kw.term && kw.definition && !map.has(kw.term.toLowerCase())) {
            map.set(kw.term.toLowerCase(), kw.definition);
          }
        }
      }
    }
    return Array.from(map.entries()).map(([term, definition]) => ({
      term: term.charAt(0).toUpperCase() + term.slice(1),
      definition,
    }));
  }, [messages]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2600);
  };

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setHistoryOpen(false);
    setActionsMenuOpen(false);
    setConfirmDeleteOpen(false);
    setBoardOpen(false);
    setWaitlist(null);
    setActiveSubtopicId(course.subtopicLessons?.[0]?.id ?? null);
  }, [course.id]);

  useEffect(() => {
    if (!isBusy) {
      setThinkingLabel('Thinking...');
      return;
    }
    const id = window.setInterval(() => {
      setThinkingLabel((prev) => (prev === 'Thinking...' ? 'Contemplating...' : 'Thinking...'));
    }, 2200);
    return () => window.clearInterval(id);
  }, [isBusy]);

  useEffect(() => {
    if (!timerActive) return;
    const id = window.setInterval(() => {
      setTimerSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerActive(false);
          onLogStudyMinutes?.(25);
          showToast('25-minute focus sprint logged (+25m)!');
          return 25 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerActive, onLogStudyMinutes]);

  const searchEducationalResources = async (queryText: string) => {
    const clean = queryText.trim();
    if (!clean) return;
    setResourceLoading(true);
    setResourceError(null);
    try {
      if (isNativeStandaloneApp()) {
        const nativeRes = await nativeSearchResources(clean);
        setResourceImages(nativeRes.images as unknown as ReferenceImage[]);
        setResourceList(nativeRes.resources as unknown as EducationalResource[]);
        return;
      }

      const resp = await fetch(apiUrl(`/api/resources/search?q=${encodeURIComponent(clean)}`));
      const raw = await resp.text();
      if (!resp.ok || raw.trimStart().startsWith('<')) {
        throw new Error('Could not reach educational resources right now.');
      }
      const data = JSON.parse(raw) as {
        images?: ReferenceImage[];
        resources?: EducationalResource[];
        error?: string;
      };
      if (data.error) throw new Error(data.error);
      setResourceImages(Array.isArray(data.images) ? data.images : []);
      setResourceList(Array.isArray(data.resources) ? data.resources : []);
    } catch (err) {
      setResourceError(err instanceof Error ? err.message : 'Resource lookup failed.');
    } finally {
      setResourceLoading(false);
    }
  };

  useEffect(() => {
    const withDiagrams = messages.filter((m) => m.hasDiagram && m.diagram);
    if (withDiagrams.length > 0) {
      const newest = withDiagrams[withDiagrams.length - 1];
      setActiveDiagram(newest.diagram ?? null);
      if (
        newest.role === 'assistant' &&
        newest.animateReveal &&
        lastAutoBoardIdRef.current !== newest.id &&
        typeof window !== 'undefined' &&
        window.innerWidth >= 1024
      ) {
        lastAutoBoardIdRef.current = newest.id;
        setBoardOpen(true);
      }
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

  const orderedFlashcards = useMemo(() => {
    const base = flashcardShuffleOrder
      ? flashcardShuffleOrder.map((idx) => sessionFlashcards[idx]).filter(Boolean)
      : sessionFlashcards;
    if (!flashcardReviewOnly) return base;
    const unmastered = base.filter((c) => !masteredTerms[c.term]);
    return unmastered.length > 0 ? unmastered : base;
  }, [sessionFlashcards, flashcardShuffleOrder, flashcardReviewOnly, masteredTerms]);

  const calcResult = useMemo(() => {
    const norm = normalizeMathExpression(calcExpr);
    if (!norm) return null;
    return evaluateSafeExpression(norm, { x: 0 });
  }, [calcExpr]);

  const quadResult = useMemo(() => {
    const a = Number(quadA);
    const b = Number(quadB);
    const c = Number(quadC);
    if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || Math.abs(a) < 1e-9) {
      return null;
    }
    const disc = b * b - 4 * a * c;
    const h = -b / (2 * a);
    const k = a * h * h + b * h + c;
    if (disc > 1e-9) {
      const r1 = (-b + Math.sqrt(disc)) / (2 * a);
      const r2 = (-b - Math.sqrt(disc)) / (2 * a);
      return {
        disc,
        vertex: `(${h.toFixed(3).replace(/\.?0+$/, '')}, ${k.toFixed(3).replace(/\.?0+$/, '')})`,
        rootsText: `x₁ = ${r1.toFixed(4).replace(/\.?0+$/, '')},  x₂ = ${r2.toFixed(4).replace(/\.?0+$/, '')}`,
      };
    }
    if (Math.abs(disc) <= 1e-9) {
      return {
        disc: 0,
        vertex: `(${h.toFixed(3).replace(/\.?0+$/, '')}, ${k.toFixed(3).replace(/\.?0+$/, '')})`,
        rootsText: `Repeated root x = ${h.toFixed(4).replace(/\.?0+$/, '')}`,
      };
    }
    const imag = Math.sqrt(-disc) / (2 * Math.abs(a));
    return {
      disc,
      vertex: `(${h.toFixed(3).replace(/\.?0+$/, '')}, ${k.toFixed(3).replace(/\.?0+$/, '')})`,
      rootsText: `Complex: ${h.toFixed(3).replace(/\.?0+$/, '')} ± ${imag.toFixed(3).replace(/\.?0+$/, '')}i`,
    };
  }, [quadA, quadB, quadC]);

  useEffect(() => {
    window.__epiqueCloseActiveOverlay = () => {
      if (zoomImageUrl) {
        setZoomImageUrl(null);
        return true;
      }
      if (testBuilderOpen) {
        setTestBuilderOpen(false);
        return true;
      }
      if (toolsModalOpen) {
        setToolsModalOpen(false);
        return true;
      }
      if (summaryOpen) {
        setSummaryOpen(false);
        return true;
      }
      if (resourcesOpen) {
        setResourcesOpen(false);
        return true;
      }
      if (flashcardsOpen) {
        setFlashcardsOpen(false);
        return true;
      }
      if (renameOpen) {
        setRenameOpen(false);
        return true;
      }
      if (actionsMenuOpen) {
        setActionsMenuOpen(false);
        return true;
      }
      if (historyOpen) {
        setHistoryOpen(false);
        return true;
      }
      if (boardOpen) {
        setBoardOpen(false);
        return true;
      }
      return false;
    };
    return () => {
      window.__epiqueCloseActiveOverlay = null;
    };
  }, [
    zoomImageUrl,
    testBuilderOpen,
    toolsModalOpen,
    summaryOpen,
    resourcesOpen,
    flashcardsOpen,
    renameOpen,
    actionsMenuOpen,
    historyOpen,
    boardOpen,
  ]);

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
    nativeStopAndroidTts();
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
    if (isNativeStandaloneApp()) {
      try {
        if (settings.ttsProvider !== 'browser') {
          const nativeAudio = await nativeTtsRequest(spokenText, settings.ttsVoice);
          if (nativeAudio?.base64Audio && nativeAudio?.mimeType) {
            const audio = new Audio(`data:${nativeAudio.mimeType};base64,${nativeAudio.base64Audio}`);
            audio.playbackRate = settings.voiceRate;
            audioRef.current = audio;
            audio.onended = () => setSpeakingMessageId(null);
            audio.onerror = () => setSpeakingMessageId(null);
            await audio.play();
            return;
          }
        }
      } catch {
        // Fall through to Android native TTS
      }
      if (nativeSpeakWithAndroidTts(spokenText, settings.voiceRate)) {
        const estMs = Math.max(2500, Math.min(25000, Math.round((spokenText.length / 13) * 1000 / Math.max(0.7, settings.voiceRate))));
        window.setTimeout(() => {
          setSpeakingMessageId((cur) => (cur === msgId ? null : cur));
        }, estMs);
        return;
      }
    } else if (settings.ttsProvider !== 'browser') {
      try {
        const resp = await fetch(apiUrl('/api/ai/tts'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: spokenText,
            provider: settings.ttsProvider,
            voice: settings.ttsVoice,
          }),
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
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(spokenText);
      const match = window.speechSynthesis
        .getVoices()
        .find((v) => v.name === settings.ttsVoice);
      if (match) utter.voice = match;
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

    if (isNativeAndroid()) {
      setIsListening(true);
      const started = nativeStartVoiceInput(
        (transcript) => {
          setIsListening(false);
          setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
        },
        (errMsg) => {
          setIsListening(false);
          if (errMsg) setErrorMsg(errMsg);
        },
      );
      if (started) {
        return;
      }
      setIsListening(false);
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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (fileList.length === 0) return;

    const added: ChatAttachment[] = [];
    for (const file of fileList.slice(0, 3 - attachments.length)) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setErrorMsg(`${file.name} exceeds 4 MB limit.`);
        continue;
      }
      const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      if (file.type.startsWith('text/') || /\.(txt|md|csv)$/i.test(file.name)) {
        const text = await file.text();
        added.push({
          id,
          name: file.name,
          mimeType: file.type || 'text/plain',
          size: file.size,
          textExcerpt: text.slice(0, 4000),
        });
      } else if (
        file.type === 'application/pdf' ||
        file.type === 'image/png' ||
        file.type === 'image/jpeg' ||
        file.type === 'image/webp'
      ) {
        const dataBase64 = await readFileAsBase64(file);
        const previewUrl = file.type.startsWith('image/')
          ? `data:${file.type};base64,${dataBase64}`
          : undefined;
        added.push({
          id,
          name: file.name,
          mimeType: file.type,
          size: file.size,
          previewUrl,
          dataBase64,
        });
      } else {
        setErrorMsg(`Unsupported file format: ${file.name}. Use PNG, JPEG, PDF, TXT, MD, or CSV.`);
      }
    }

    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added].slice(0, 3));
    }
  };

  const isTemporaryBusyMessage = (err: unknown): { busy: boolean; retryAfterSec: number; text: string } => {
    const obj = err as { temporaryBusy?: boolean; retryAfterMs?: number; message?: string };
    const text = err instanceof Error ? err.message : String(err || 'Could not reach AI teacher.');
    const busy = Boolean(
      obj?.temporaryBusy ||
        /busy|high demand|rate limit|timed out|503|429/i.test(text),
    );
    const retryAfterSec =
      typeof obj?.retryAfterMs === 'number'
        ? Math.max(4, Math.min(12, Math.round(obj.retryAfterMs / 1000)))
        : 6;
    return { busy, retryAfterSec, text };
  };

  const sendPrompt = async (promptText: string, isRetry = false, waitlistAttempt = 0) => {
    const trimmed = promptText.trim();
    if ((!trimmed && attachments.length === 0) || isBusy) return;
    const outboundText = trimmed || `Please analyze my attached file(s): ${attachments.map((a) => a.name).join(', ')}`;
    const outboundAttachments = [...attachments];
    if (!isRetry) {
      setInput('');
      setAttachments([]);
    }
    setWaitlist(null);
    setSending(true);
    setErrorMsg(null);
    try {
      await onSendMessage(outboundText, undefined, { isRetry, attachments: outboundAttachments });
    } catch (err) {
      const info = isTemporaryBusyMessage(err);
      if (info.busy) {
        if (waitlistAttempt < 2) {
          const waitSecs = waitlistAttempt === 0 ? info.retryAfterSec : Math.min(10, info.retryAfterSec + 3);
          setWaitlist({
            prompt: outboundText,
            secondsLeft: waitSecs,
            attempt: waitlistAttempt + 1,
            active: true,
          });
        } else {
          setWaitlist({
            prompt: outboundText,
            secondsLeft: 0,
            attempt: waitlistAttempt,
            active: false,
          });
        }
      } else {
        setErrorMsg(info.text);
      }
    } finally {
      setSending(false);
    }
  };

  // Automatic spaced Waitlist Queue countdown timer
  useEffect(() => {
    if (!waitlist || !waitlist.active) return;
    if (waitlist.secondsLeft <= 0) {
      const queuedPrompt = waitlist.prompt;
      const queuedAttempt = waitlist.attempt;
      sendPrompt(queuedPrompt, true, queuedAttempt);
      return;
    }
    const timer = window.setTimeout(() => {
      setWaitlist((prev) =>
        prev && prev.active ? { ...prev, secondsLeft: Math.max(0, prev.secondsLeft - 1) } : prev,
      );
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [waitlist]);

  // Catch Hero-initiated temporary busy errors and place into Waitlist automatically
  useEffect(() => {
    if (!externalError || isBusy || waitlist) return;
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (lastUser && /busy|high demand|rate limit|timed out|503|429/i.test(externalError)) {
      setWaitlist({
        prompt: lastUser.content,
        secondsLeft: 6,
        attempt: 1,
        active: true,
      });
    }
  }, [externalError, isBusy, messages, waitlist]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendPrompt(input);
  };

  const handleAskAboutBoard = async (imageBase64: string, notePrompt: string) => {
    if (isBusy) return;
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setBoardOpen(false);
    }
    setWaitlist(null);
    setSending(true);
    setErrorMsg(null);
    try {
      await onSendMessage(notePrompt, imageBase64);
    } catch (err) {
      const info = isTemporaryBusyMessage(err);
      if (info.busy) {
        setWaitlist({
          prompt: notePrompt,
          secondsLeft: info.retryAfterSec,
          attempt: 1,
          active: true,
        });
      } else {
        setErrorMsg(info.text);
      }
    } finally {
      setSending(false);
    }
  };

  const handleDynamicUiEvent = async (payload: DynamicUiCallbackPayload) => {
    if (isBusy) return;
    const statePairs = Object.entries(payload.state)
      .map(([k, v]) => `${k}=${typeof v === 'number' ? Number(v.toFixed(3)) : String(v)}`)
      .join(', ');
    const eventPrompt = `[Interactive UI · ${payload.widgetTitle}] ${payload.instruction}${
      statePairs ? `\nLive UI state: ${statePairs}` : ''
    }`;
    await sendPrompt(eventPrompt, false, 0);
  };

  const handleExportPdf = async () => {
    await exportStudyToPdf({
      title: isFreshDraft ? `${course.subject} Study Notes` : course.title,
      subject: course.subject,
      messages,
      whiteboardDataUrl: whiteboardSnapshot,
    });
    setActionsMenuOpen(false);
    showToast('PDF downloaded cleanly');
  };

  const handleShare = async () => {
    const res = await shareStudySession({
      title: isFreshDraft ? `${course.subject} Notes` : course.title,
      subject: course.subject,
      messages,
    });
    setActionsMenuOpen(false);
    if (res === 'copied') showToast('Study notes copied to clipboard');
    else if (res === 'shared') showToast('Session shared');
    else showToast('Share unavailable in this browser');
  };

  const formattedTimer = `${String(Math.floor(timerSecondsLeft / 60)).padStart(2, '0')}:${String(
    timerSecondsLeft % 60,
  ).padStart(2, '0')}`;

  return (
    <div
      className={`flex-1 min-h-0 h-full flex flex-col w-full ${
        boardOpen ? 'max-w-7xl' : 'max-w-4xl'
      } mx-auto px-2.5 sm:px-6 pt-2 sm:pt-3.5 pb-2 sm:pb-4 gap-2 overflow-hidden`}
    >
      {/* Ultra-Compact Single-Row Mobile & Desktop Chat Header */}
      <div className="flex items-center justify-between gap-2 relative z-20 shrink-0 h-10 sm:h-11">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBackHome}
            aria-label="Back to Home courses"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-[#16161A] text-neutral-900 dark:text-neutral-100 shadow-[0_2px_8px_rgba(0,0,0,0.05)] hover:opacity-85 transition-opacity shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0 flex-1 leading-tight">
            {isFreshDraft ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <h1 className="text-[13px] sm:text-base font-bold text-neutral-950 dark:text-white truncate">
                  New Session
                </h1>
                <span className="text-neutral-300 dark:text-neutral-700 shrink-0">·</span>
                <select
                  value={course.subject}
                  onChange={(e) => onChangeDraftSubject(e.target.value)}
                  aria-label="Choose subject for new chat"
                  className="bg-transparent text-[11px] sm:text-xs font-semibold text-neutral-600 dark:text-neutral-300 focus:outline-none cursor-pointer truncate max-w-[115px] sm:max-w-none"
                >
                  {STUDIO_SUBJECTS.map((s) => (
                    <option key={s} value={s} className="bg-white dark:bg-[#16161A]">
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setRenameTitle(course.title);
                  setRenameSubject(course.subject);
                  setRenameOpen(true);
                }}
                className="text-left min-w-0 w-full block group"
                title="Tap to rename session"
              >
                <h1 className="text-[13px] sm:text-base font-bold text-neutral-950 dark:text-white truncate group-hover:underline">
                  {course.title}
                </h1>
                <p className="text-[10px] sm:text-[11px] font-medium text-neutral-500 dark:text-neutral-400 truncate">
                  {course.subject}
                  {timerActive ? ` · Focus ${formattedTimer}` : ''}
                </p>
              </button>
            )}
          </div>
        </div>

        {/* Right Controls: Compact Board, Saved, New, and Actions Overflow */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {timerActive && (
            <button
              type="button"
              onClick={() => setTimerActive(false)}
              title="Tap to pause focus sprint"
              className="hidden sm:inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#16161A] px-2.5 py-1 text-[11px] font-tabular font-semibold text-neutral-800 dark:text-neutral-200 shadow-xs"
            >
              <Clock className="w-3 h-3" />
              {formattedTimer}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (!boardOpen && !activeDiagram && latestMessageDiagram) {
                setActiveDiagram(latestMessageDiagram);
              }
              setBoardOpen((v) => !v);
            }}
            aria-expanded={boardOpen}
            aria-label={boardOpen ? 'Collapse whiteboard' : 'Expand whiteboard'}
            className={`relative inline-flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold transition-colors ${
              boardOpen
                ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                : 'bg-white dark:bg-[#16161A] text-neutral-700 dark:text-neutral-200 shadow-[0_2px_8px_rgba(0,0,0,0.045)] hover:opacity-85'
            }`}
          >
            <PenTool className="w-3 h-3" />
            <span>Board</span>
            {effectiveDiagram && !boardOpen && (
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />
            )}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setActionsMenuOpen(false);
                setHistoryOpen((o) => !o);
              }}
              aria-expanded={historyOpen}
              aria-label="Open saved chats"
              className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#16161A] text-neutral-800 dark:text-neutral-200 px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold shadow-[0_2px_8px_rgba(0,0,0,0.045)] hover:opacity-85 whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" />
              <span className="font-tabular">{savedCourses.length}</span>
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
                          {c.subject} · {Math.max(1, c.messageCount)} notes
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
            className="inline-flex items-center gap-1 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold hover:opacity-90 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New</span>
          </button>

          {/* Compact More Actions Menu: Rename, PDF Export, Share, Flashcards, Focus Timer, Delete */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setHistoryOpen(false);
                setConfirmDeleteOpen(false);
                setActionsMenuOpen((v) => !v);
              }}
              aria-expanded={actionsMenuOpen}
              aria-label="More session actions"
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-[#16161A] text-neutral-800 dark:text-neutral-200 shadow-[0_2px_8px_rgba(0,0,0,0.045)] hover:opacity-85"
            >
              <MoreVertical className="w-3.5 h-3.5" />
            </button>

            <AnimatePresence>
              {actionsMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.97 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 mt-2 w-52 rounded-[20px] bg-white dark:bg-[#1A1A20] shadow-[0_14px_38px_rgba(0,0,0,0.18)] p-1.5 z-40 text-xs space-y-0.5"
                >
                  {!isFreshDraft && (
                    <button
                      type="button"
                      onClick={() => {
                        setRenameTitle(course.title);
                        setRenameSubject(course.subject);
                        setRenameOpen(true);
                        setActionsMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-medium hover:bg-[#F4F4F6] dark:hover:bg-[#24242C]"
                    >
                      <PenTool className="w-3.5 h-3.5" />
                      Rename / Edit Subject
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setTestTopic(isFreshDraft ? course.subject : course.title);
                      setTestCount(10);
                      setTestBuilderOpen(true);
                      setActionsMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-medium hover:bg-[#F4F4F6] dark:hover:bg-[#24242C]"
                  >
                    <ListChecks className="w-3.5 h-3.5" />
                    Create Practice Test
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveDiagram(null);
                      setForceBlankBoardNonce((n) => n + 1);
                      setBoardOpen(true);
                      setActionsMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-medium hover:bg-[#F4F4F6] dark:hover:bg-[#24242C]"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    Open Blank Whiteboard
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFormulaSubject(STEM_FORMULAS[course.subject] ? course.subject : 'Mathematics');
                      setToolsModalOpen(true);
                      setActionsMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-medium hover:bg-[#F4F4F6] dark:hover:bg-[#24242C]"
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    Calculator & Formulas
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const seedQuery = isFreshDraft ? course.subject : course.title;
                      setResourceQuery(seedQuery);
                      setResourcesOpen(true);
                      setActionsMenuOpen(false);
                      searchEducationalResources(seedQuery);
                    }}
                    className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-medium hover:bg-[#F4F4F6] dark:hover:bg-[#24242C]"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Resources & Images
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (timerActive) {
                        setTimerActive(false);
                      } else {
                        setTimerSecondsLeft(25 * 60);
                        setTimerActive(true);
                      }
                      setActionsMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-medium hover:bg-[#F4F4F6] dark:hover:bg-[#24242C]"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {timerActive ? `Pause Timer (${formattedTimer})` : 'Start 25m Focus Timer'}
                  </button>

                  {sessionFlashcards.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFlashcardIndex(0);
                        setFlashcardFlipped(false);
                        setFlashcardsOpen(true);
                        setActionsMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-medium hover:bg-[#F4F4F6] dark:hover:bg-[#24242C]"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Study Flashcards ({sessionFlashcards.length})
                    </button>
                  )}

                  {(sessionFlashcards.length > 0 || courseHighlights.length > 0 || messages.length > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSummaryOpen(true);
                        setActionsMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-medium hover:bg-[#F4F4F6] dark:hover:bg-[#24242C]"
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      Study Notes & Review
                    </button>
                  )}

                  {onUpdateSettings && (
                    <div className="px-2.5 py-2 my-0.5 rounded-xl bg-[#F4F4F6]/80 dark:bg-[#24242C]/80 space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                        Explanation Style
                      </p>
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          { label: 'Simple', value: 15 },
                          { label: 'Balanced', value: 45 },
                          { label: 'Formal', value: 85 },
                        ].map((preset) => {
                          const currentTone = settings.toneRatio ?? 35;
                          const isCurrent =
                            (preset.value <= 25 && currentTone <= 28) ||
                            (preset.value > 25 && preset.value < 70 && currentTone > 28 && currentTone < 65) ||
                            (preset.value >= 70 && currentTone >= 65);
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => {
                                onUpdateSettings({ toneRatio: preset.value });
                                showToast(`Tutor style: ${preset.label}`);
                              }}
                              className={`rounded-lg py-1 text-[10px] font-semibold transition-colors ${
                                isCurrent
                                  ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                                  : 'bg-white dark:bg-[#16161A] text-neutral-700 dark:text-neutral-300 hover:opacity-85'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {messages.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={handleExportPdf}
                        className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-medium hover:bg-[#F4F4F6] dark:hover:bg-[#24242C]"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        Export Session to PDF
                      </button>

                      <button
                        type="button"
                        onClick={handleShare}
                        className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-medium hover:bg-[#F4F4F6] dark:hover:bg-[#24242C]"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        Share Study Notes
                      </button>
                    </>
                  )}

                  {!isFreshDraft && (
                    !confirmDeleteOpen ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteOpen(true)}
                        className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Session
                      </button>
                    ) : (
                      <div className="flex items-center gap-1 px-1.5 py-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteCourse(course.id);
                            setActionsMenuOpen(false);
                          }}
                          className="flex-1 rounded-xl bg-red-600 text-white py-1.5 font-semibold"
                        >
                          Delete Now
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOpen(false)}
                          className="rounded-xl px-2 py-1.5 text-neutral-500"
                        >
                          Cancel
                        </button>
                      </div>
                    )
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Inline Toast Feedback */}
      {toastMsg && (
        <div className="self-center rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3.5 py-1 text-[11px] font-semibold shadow-lg">
          {toastMsg}
        </div>
      )}

      {/* Subtopic Selector Strip for Multi-Subtopic Textbook Courses (e.g., ZIMSEC) */}
      {!isFreshDraft && course.subtopicLessons && course.subtopicLessons.length > 0 && (
        <div
          data-testid="studio-subtopic-scroll"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-fade-x-fog px-4 -mx-1 py-0.5 shrink-0"
        >
          {course.subtopicLessons.map((sub, idx) => {
            const active = activeSubtopicId === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => {
                  setActiveSubtopicId(sub.id);
                  if (sub.diagram) {
                    setActiveDiagram(sub.diagram);
                  }
                  onLoadSubtopicLesson?.(sub);
                }}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                    : 'bg-white dark:bg-[#16161A] text-neutral-700 dark:text-neutral-300 shadow-[0_1px_6px_rgba(0,0,0,0.03)] hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {idx + 1}. {sub.title}
              </button>
            );
          })}
        </div>
      )}

      {/* Complete Expanded Chat Stage + On-Demand Expandable Whiteboard */}
      <div
        className={`flex-1 min-h-0 flex flex-col ${
          boardOpen ? 'lg:grid lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] lg:gap-4' : ''
        } items-stretch overflow-hidden`}
      >
        {/* Expandable Whiteboard */}
        {boardOpen && (
          <section
            aria-label="Interactive Whiteboard"
            className="fixed inset-0 z-50 bg-[#F4F4F6] dark:bg-[#0B0B0D] p-2.5 flex flex-col lg:static lg:inset-auto lg:z-auto lg:bg-transparent lg:dark:bg-transparent lg:p-0 lg:order-2 lg:col-span-6 lg:h-full lg:min-h-0"
          >
            <LiveWhiteboard
              diagram={effectiveDiagram}
              courseId={course.id}
              theme={settings.theme}
              pinnedText={pinnedBoardText}
              onClearPinnedText={() => setPinnedBoardText(null)}
              onAskAiAboutBoard={handleAskAboutBoard}
              initialUserSnapshot={whiteboardSnapshot}
              onSaveSnapshot={onSaveWhiteboardSnapshot}
              onCloseBoard={() => setBoardOpen(false)}
              forceBlankNonce={forceBlankBoardNonce}
            />
          </section>
        )}

        {/* Complete Expanded Chat Feed & Multimodal Composer */}
        <section
          className={`${
            boardOpen ? 'lg:order-1 lg:col-span-6 lg:h-full' : ''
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
                  Fresh Study Studio
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 max-w-sm">
                  Ask for deep step-by-step explanations, create a custom 10-question practice test, or open a blank whiteboard.
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTestTopic(course.subject);
                      setTestCount(10);
                      setTestBuilderOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3.5 py-1.5 text-xs font-semibold hover:opacity-90"
                  >
                    <ListChecks className="w-3.5 h-3.5" />
                    Practice Test
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDiagram(null);
                      setForceBlankBoardNonce((n) => n + 1);
                      setBoardOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F6] dark:bg-[#222229] text-neutral-900 dark:text-neutral-100 px-3.5 py-1.5 text-xs font-semibold hover:opacity-85"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    Blank Board
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormulaSubject(STEM_FORMULAS[course.subject] ? course.subject : 'Mathematics');
                      setToolsModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F6] dark:bg-[#222229] text-neutral-900 dark:text-neutral-100 px-3.5 py-1.5 text-xs font-semibold hover:opacity-85"
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    Calc & Formulas
                  </button>
                </div>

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
                  <div
                    key={msg.id}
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
                        <div className="space-y-2">
                          {msg.attachments && msg.attachments.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {msg.attachments.map((att) =>
                                att.previewUrl ? (
                                  <img
                                    key={att.id}
                                    src={att.previewUrl}
                                    alt={att.name}
                                    className="w-20 h-20 object-cover rounded-xl"
                                  />
                                ) : (
                                  <span
                                    key={att.id}
                                    className="inline-flex items-center gap-1 rounded-xl bg-white/15 dark:bg-black/10 px-2.5 py-1 text-[11px] font-medium"
                                  >
                                    <FileText className="w-3 h-3" />
                                    {att.name}
                                  </span>
                                ),
                              )}
                            </div>
                          )}
                          <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                            {msg.content}
                          </p>
                        </div>
                      ) : (
                        <>
                          <MarkdownMath
                            content={msg.content}
                            keywords={msg.keywords}
                            courseHighlights={courseHighlights}
                            animateReveal={msg.animateReveal}
                            editorialSerif={settings.editorialSerif}
                            isSpeaking={speakingMessageId === msg.id}
                            onSpeak={() => speakMessage(msg.id, msg.content)}
                            onHighlight={(excerpt, color) => {
                              onHighlight(excerpt, color);
                              showToast('Saved highlight');
                            }}
                            onDeleteHighlight={(id) => {
                              onDeleteHighlight?.(id);
                              showToast('Highlight removed');
                            }}
                            onSendToBoard={(snippet) => {
                              setPinnedBoardText(snippet);
                              setBoardOpen(true);
                            }}
                          />

                          {/* Safe Educational Reference Photos / Diagrams from Wikimedia */}
                          {msg.referenceImages && msg.referenceImages.length > 0 && (
                            <div className="mt-3 grid grid-cols-2 gap-2">
                              {msg.referenceImages.map((img) => (
                                <button
                                  key={img.url}
                                  type="button"
                                  onClick={() => setZoomImageUrl(img.url)}
                                  className="text-left rounded-2xl bg-white dark:bg-[#16161A] p-1.5 shadow-xs hover:opacity-90 transition-opacity overflow-hidden"
                                >
                                  <img
                                    src={img.url}
                                    alt={img.title}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-24 sm:h-28 object-cover rounded-xl bg-neutral-100 dark:bg-neutral-900"
                                  />
                                  <p className="mt-1 px-1 text-[10px] font-semibold truncate text-neutral-800 dark:text-neutral-200">
                                    {img.title}
                                  </p>
                                  <p className="px-1 text-[9px] text-neutral-500 truncate">
                                    {img.source}
                                  </p>
                                </button>
                              ))}
                            </div>
                          )}

                          {msg.widgets && msg.widgets.length > 0 && (
                            <InteractiveStudyWidgets
                              widgets={msg.widgets}
                              subject={course.subject}
                              onWidgetSolved={onWidgetSolved}
                              onDynamicUiEvent={handleDynamicUiEvent}
                            />
                          )}

                          {msg.hasDiagram && msg.diagram && (
                            <div className="mt-3 rounded-[20px] bg-white dark:bg-[#151519] shadow-[0_2px_12px_rgba(0,0,0,0.045)] overflow-hidden">
                              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-neutral-50/80 dark:bg-[#1B1B20]">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <PenTool className="w-3.5 h-3.5 text-neutral-700 dark:text-neutral-200 shrink-0" />
                                    <p className="text-xs font-bold text-neutral-950 dark:text-white truncate">
                                      {msg.diagram.title}
                                    </p>
                                  </div>
                                  {msg.diagram.caption && (
                                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                                      {msg.diagram.caption} · {msg.diagram.steps.length} steps
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveDiagram(msg.diagram ?? null);
                                    setBoardOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 py-1 text-[11px] font-semibold hover:opacity-90 transition-opacity shrink-0"
                                >
                                  Open Board
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveDiagram(msg.diagram ?? null);
                                  setBoardOpen(true);
                                }}
                                aria-label={`Inspect ${msg.diagram.title} on interactive whiteboard`}
                                className="w-full block p-2 bg-white dark:bg-[#121215] hover:opacity-95 transition-opacity"
                              >
                                <DiagramPreviewSvg
                                  diagram={msg.diagram}
                                  theme={settings.theme}
                                  className="w-full h-44 sm:h-52 block"
                                />
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {isBusy && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 px-1"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{thinkingLabel}</span>
              </motion.div>
            )}
          </div>

          {waitlist && !isBusy && (
            <div
              data-testid="ai-waitlist-banner"
              className="mx-3.5 mb-2 rounded-2xl bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-100 flex flex-wrap items-center justify-between gap-2 shadow-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-3.5 h-3.5 shrink-0 text-amber-700 dark:text-amber-300" />
                <span className="font-medium truncate">
                  {waitlist.active
                    ? `AI servers busy · In study waitlist, retrying in ${waitlist.secondsLeft}s`
                    : 'AI servers are experiencing high demand right now.'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {waitlist.active ? (
                  <>
                    <button
                      type="button"
                      onClick={() => sendPrompt(waitlist.prompt, true, waitlist.attempt)}
                      className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-2.5 py-1 text-[11px] font-semibold hover:opacity-90"
                    >
                      Retry Now
                    </button>
                    <button
                      type="button"
                      onClick={() => setWaitlist((prev) => (prev ? { ...prev, active: false } : null))}
                      className="rounded-full bg-white/80 dark:bg-[#24242B] text-amber-950 dark:text-amber-100 px-2.5 py-1 text-[11px] font-medium hover:opacity-85"
                    >
                      Pause Queue
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setWaitlist((prev) =>
                        prev ? { ...prev, secondsLeft: 6, attempt: 0, active: true } : null,
                      )
                    }
                    className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-2.5 py-1 text-[11px] font-semibold hover:opacity-90"
                  >
                    Rejoin Waitlist
                  </button>
                )}
                {onUseOfflineFallback && (
                  <button
                    type="button"
                    onClick={() => {
                      const promptToRescue = waitlist.prompt;
                      setWaitlist(null);
                      onUseOfflineFallback(promptToRescue);
                    }}
                    className="rounded-full bg-amber-200/80 dark:bg-amber-400/25 text-amber-950 dark:text-amber-100 px-2.5 py-1 text-[11px] font-semibold hover:opacity-90"
                  >
                    Offline Lesson
                  </button>
                )}
              </div>
            </div>
          )}

          {visibleError && !waitlist && (
            <div className="mx-3.5 mb-2 rounded-2xl bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
              <span className="truncate">{visibleError}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                {messages.length > 0 && messages[messages.length - 1].role === 'user' && !isBusy && (
                  <button
                    type="button"
                    onClick={() => sendPrompt(messages[messages.length - 1].content, true, 0)}
                    className="rounded-full bg-red-700 dark:bg-red-400 text-white dark:text-neutral-950 px-3 py-1 text-[11px] font-semibold hover:opacity-90"
                  >
                    Retry
                  </button>
                )}
                {onUseOfflineFallback && messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const lastUser = [...messages].reverse().find((m) => m.role === 'user');
                      onUseOfflineFallback(lastUser?.content || course.title);
                    }}
                    className="rounded-full bg-white/85 dark:bg-[#24242B] text-neutral-800 dark:text-neutral-100 px-2.5 py-1 text-[11px] font-semibold"
                  >
                    Offline Lesson
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Contextual Suggestions */}
          {messages.length > 0 && (
            <div className="shrink-0 px-3 sm:px-3.5 py-1.5 flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar">
              {contextualSuggestions.slice(0, 2).map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => sendPrompt(chip)}
                  className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:opacity-80 transition-opacity whitespace-nowrap shrink-0 sm:max-w-full sm:truncate"
                >
                  {chip}
                </button>
              ))}
            </div>
          )}

          {/* Pending Attachment Preview Chips */}
          {attachments.length > 0 && (
            <div className="px-3 py-1.5 flex flex-wrap items-center gap-1.5 bg-[#F8F8FA] dark:bg-[#1C1C22]">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#26262E] pl-2 pr-1.5 py-1 text-[11px] shadow-xs max-w-[180px]"
                >
                  {att.previewUrl ? (
                    <img src={att.previewUrl} alt="" className="w-4 h-4 rounded-full object-cover" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                  )}
                  <span className="truncate font-medium">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                    aria-label={`Remove attachment ${att.name}`}
                    className="w-4 h-4 rounded-full hover:bg-neutral-200 dark:hover:bg-neutral-700 inline-flex items-center justify-center"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Compact Composer with Attachment & Voice — Strictly pinned at bottom */}
          <form
            onSubmit={handleSubmit}
            className="shrink-0 p-2 sm:p-2.5 bg-[#F8F8FA] dark:bg-[#1C1C22] border-t border-black/[0.045] dark:border-white/[0.05] flex items-center gap-1.5 sm:gap-2"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf,.txt,.md,.csv"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach image, PDF, or study notes"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white dark:bg-[#26262E] text-neutral-700 dark:text-neutral-200 shadow-xs hover:opacity-85 shrink-0"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                const seedQuery = input.trim() || (isFreshDraft ? course.subject : course.title);
                setResourceQuery(seedQuery);
                setResourcesOpen(true);
                searchEducationalResources(seedQuery);
              }}
              aria-label="Search educational images and resources"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white dark:bg-[#26262E] text-neutral-700 dark:text-neutral-200 shadow-xs hover:opacity-85 shrink-0"
            >
              <Globe className="w-4 h-4" />
            </button>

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

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              aria-label="Message the AI tutor"
              placeholder={
                isListening
                  ? 'Listening...'
                  : 'Ask anything, attach homework, or request a diagram...'
              }
              className="flex-1 min-w-0 rounded-full bg-white dark:bg-[#121216] px-3.5 py-2 text-xs sm:text-sm text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
            />

            <button
              type="submit"
              disabled={(!input.trim() && attachments.length === 0) || isBusy}
              aria-label="Send message"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] disabled:opacity-35 hover:opacity-90 transition-opacity shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      </div>

      {/* Inline Rename / Subject Modal */}
      {renameOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Rename session"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (renameTitle.trim()) {
                onRenameCourse(course.id, renameTitle.trim(), renameSubject);
              }
              setRenameOpen(false);
            }}
            className="w-full max-w-sm rounded-[26px] bg-white dark:bg-[#16161A] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                Rename Study Session
              </h3>
              <button
                type="button"
                onClick={() => setRenameOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              <input
                type="text"
                value={renameTitle}
                onChange={(e) => setRenameTitle(e.target.value)}
                required
                aria-label="Session title"
                className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-sm text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
              />
              <select
                value={renameSubject}
                onChange={(e) => setRenameSubject(e.target.value)}
                aria-label="Session subject"
                className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-sm font-medium text-neutral-950 dark:text-white focus:outline-none"
              >
                {STUDIO_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameOpen(false)}
                className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-4 py-2 text-xs font-semibold"
              >
                <Check className="w-3.5 h-3.5" />
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Upgraded Session Flashcards Study Modal */}
      {flashcardsOpen && orderedFlashcards.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Session flashcards"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
        >
          {(() => {
            const safeIdx = flashcardIndex % orderedFlashcards.length;
            const currentCard = orderedFlashcards[safeIdx];
            const masteredCount = sessionFlashcards.filter((c) => masteredTerms[c.term]).length;
            const isMastered = Boolean(currentCard && masteredTerms[currentCard.term]);
            return (
              <div className="w-full max-w-md rounded-[28px] bg-white dark:bg-[#16161A] p-5 shadow-2xl space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold font-tabular text-neutral-500">
                      Card {safeIdx + 1} / {orderedFlashcards.length}
                    </span>
                    <span className="ml-2 text-[11px] font-medium text-neutral-400 font-tabular">
                      · {masteredCount}/{sessionFlashcards.length} mastered
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const indices = sessionFlashcards.map((_, idx) => idx);
                        for (let i = indices.length - 1; i > 0; i--) {
                          const j = Math.floor(Math.random() * (i + 1));
                          [indices[i], indices[j]] = [indices[j], indices[i]];
                        }
                        setFlashcardShuffleOrder(indices);
                        setFlashcardIndex(0);
                        setFlashcardFlipped(false);
                      }}
                      title="Shuffle cards"
                      className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center text-neutral-700 dark:text-neutral-200"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFlashcardReviewOnly((v) => !v);
                        setFlashcardIndex(0);
                        setFlashcardFlipped(false);
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        flashcardReviewOnly
                          ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                          : 'bg-[#F4F4F6] dark:bg-[#222227] text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {flashcardReviewOnly ? 'Unmastered' : 'All'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlashcardsOpen(false)}
                      className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setFlashcardFlipped((f) => !f)}
                  className="w-full min-h-[168px] rounded-[22px] bg-[#F4F4F6] dark:bg-[#222228] p-6 flex flex-col items-center justify-center text-center gap-2 transition-colors hover:opacity-95"
                >
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                    {flashcardFlipped ? 'Definition (Tap to flip)' : 'Term (Tap to reveal)'}
                  </span>
                  <p className="text-base sm:text-lg font-bold text-neutral-950 dark:text-white leading-snug">
                    {flashcardFlipped ? currentCard?.definition : currentCard?.term}
                  </p>
                  <RotateCw className="w-3.5 h-3.5 text-neutral-400 mt-1" />
                </button>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentCard) return;
                      setMasteredTerms((prev) => ({
                        ...prev,
                        [currentCard.term]: !prev[currentCard.term],
                      }));
                    }}
                    className={`rounded-full px-3.5 py-2 text-xs font-semibold ${
                      isMastered
                        ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                        : 'bg-[#F4F4F6] dark:bg-[#222227] text-neutral-700 dark:text-neutral-200'
                    }`}
                  >
                    {isMastered ? 'Mastered ✓' : 'Mark Got It'}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setFlashcardFlipped(false);
                        setFlashcardIndex((i) => (i - 1 + orderedFlashcards.length) % orderedFlashcards.length);
                      }}
                      className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-4 py-2 text-xs font-semibold"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFlashcardFlipped(false);
                        setFlashcardIndex((i) => (i + 1) % orderedFlashcards.length);
                      }}
                      className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-5 py-2 text-xs font-semibold"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Custom N-Question Practice Test Builder Modal */}
      {testBuilderOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create practice test"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cleanTopic = testTopic.trim() || course.subject;
              const safeCount = Math.max(1, Math.min(25, Math.round(testCount || 10)));
              setTestBuilderOpen(false);
              sendPrompt(
                `Create a ${safeCount}-question practice test on "${cleanTopic}" in ${course.subject} (${testDifficulty} level, ${testFormat} format). Provide clear solutions and explanations for each question.`,
              );
            }}
            className="w-full max-w-md rounded-[28px] bg-white dark:bg-[#16161A] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                  Create Practice Test
                </h3>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Defaults to 10 graded questions, or set your own count (1–25).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTestBuilderOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                  Topic or Chapter Focus
                </label>
                <input
                  type="text"
                  value={testTopic}
                  onChange={(e) => setTestTopic(e.target.value)}
                  placeholder={`e.g. ${course.subject} key concepts`}
                  className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-sm text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                    Number of Questions
                  </label>
                  <span className="text-[11px] font-tabular font-bold text-neutral-900 dark:text-white">
                    {testCount} questions
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {[5, 10, 15, 20].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setTestCount(n)}
                      className={`flex-1 rounded-xl py-1.5 text-xs font-semibold font-tabular ${
                        testCount === n
                          ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                          : 'bg-[#F4F4F6] dark:bg-[#222227] text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={testCount}
                    onChange={(e) => setTestCount(Math.max(1, Math.min(25, Number(e.target.value) || 10)))}
                    aria-label="Custom question count"
                    className="w-16 rounded-xl bg-[#F4F4F6] dark:bg-[#222227] px-2.5 py-1.5 text-xs font-semibold font-tabular text-center text-neutral-950 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                    Format
                  </label>
                  <select
                    value={testFormat}
                    onChange={(e) => setTestFormat(e.target.value as 'Mixed' | 'Multiple Choice' | 'Short Answer')}
                    className="w-full rounded-xl bg-[#F4F4F6] dark:bg-[#222227] px-3 py-2 text-xs font-medium text-neutral-950 dark:text-white focus:outline-none"
                  >
                    <option value="Mixed">Mixed Exam</option>
                    <option value="Multiple Choice">Multiple Choice</option>
                    <option value="Short Answer">Short Answer</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                    Difficulty
                  </label>
                  <select
                    value={testDifficulty}
                    onChange={(e) => setTestDifficulty(e.target.value as 'Foundation' | 'Standard' | 'Challenge')}
                    className="w-full rounded-xl bg-[#F4F4F6] dark:bg-[#222227] px-3 py-2 text-xs font-medium text-neutral-950 dark:text-white focus:outline-none"
                  >
                    <option value="Foundation">Foundation</option>
                    <option value="Standard">Standard Exam</option>
                    <option value="Challenge">Challenge</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTestBuilderOpen(false)}
                className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-5 py-2 text-xs font-semibold disabled:opacity-40"
              >
                <ListChecks className="w-3.5 h-3.5" />
                Generate {testCount}-Q Test
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Scientific Calculator, Quadratic Solver & STEM Formula Sheet Modal */}
      {toolsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Calculator and STEM Formula Sheet"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-4"
        >
          <div className="w-full max-w-xl max-h-[86dvh] flex flex-col rounded-[28px] bg-white dark:bg-[#16161A] shadow-2xl overflow-hidden">
            <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setToolsTab('calculator')}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    toolsTab === 'calculator'
                      ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                      : 'bg-[#F4F4F6] dark:bg-[#222227] text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  Calculator & Solver
                </button>
                <button
                  type="button"
                  onClick={() => setToolsTab('formulas')}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    toolsTab === 'formulas'
                      ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                      : 'bg-[#F4F4F6] dark:bg-[#222227] text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  STEM Formula Sheet
                </button>
              </div>
              <button
                type="button"
                onClick={() => setToolsModalOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 pb-5 space-y-4">
              {toolsTab === 'calculator' ? (
                <>
                  <div className="rounded-[22px] bg-[#F4F4F6] dark:bg-[#202026] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-neutral-900 dark:text-white">
                        Scientific Expression Evaluator
                      </span>
                      <span className="text-[11px] font-semibold font-tabular text-neutral-500">
                        Zero AI quota · Instant
                      </span>
                    </div>
                    <input
                      type="text"
                      value={calcExpr}
                      onChange={(e) => setCalcExpr(e.target.value)}
                      placeholder="e.g. sqrt(144) + 2*sin(pi/6)"
                      className="w-full rounded-xl bg-white dark:bg-[#141418] px-3.5 py-2.5 text-sm font-mono text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {['sqrt(', 'pi', 'sin(', 'cos(', 'tan(', 'log(', 'ln(', 'exp(', '^2'].map((tok) => (
                        <button
                          key={tok}
                          type="button"
                          onClick={() => setCalcExpr((p) => `${p}${tok}`)}
                          className="rounded-lg bg-white dark:bg-[#16161A] px-2.5 py-1 text-[11px] font-mono font-semibold text-neutral-800 dark:text-neutral-200 hover:opacity-80"
                        >
                          {tok}
                        </button>
                      ))}
                    </div>
                    <div className="rounded-xl bg-white dark:bg-[#16161A] px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <span className="text-xs text-neutral-500">Result</span>
                      <span className="text-base font-bold font-tabular text-neutral-950 dark:text-white">
                        {calcResult !== null ? Number(calcResult.toFixed(8)).toString() : '—'}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-[22px] bg-[#F4F4F6] dark:bg-[#202026] p-4 space-y-3">
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">
                      Quadratic Solver (ax² + bx + c = 0)
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { label: 'a', val: quadA, set: setQuadA },
                        { label: 'b', val: quadB, set: setQuadB },
                        { label: 'c', val: quadC, set: setQuadC },
                      ].map((f) => (
                        <label key={f.label} className="space-y-1">
                          <span className="text-[10px] font-bold uppercase text-neutral-500">
                            {f.label}
                          </span>
                          <input
                            type="number"
                            step="any"
                            value={f.val}
                            onChange={(e) => f.set(e.target.value)}
                            className="w-full rounded-xl bg-white dark:bg-[#141418] px-3 py-2 text-xs font-tabular font-semibold text-neutral-950 dark:text-white focus:outline-none"
                          />
                        </label>
                      ))}
                    </div>
                    {quadResult ? (
                      <div className="rounded-xl bg-white dark:bg-[#16161A] p-3 text-xs space-y-1">
                        <p className="font-semibold text-neutral-950 dark:text-white font-tabular">
                          {quadResult.rootsText}
                        </p>
                        <p className="text-neutral-500 dark:text-neutral-400 font-tabular">
                          Discriminant Δ = {quadResult.disc.toFixed(3).replace(/\.?0+$/, '')} · Vertex {quadResult.vertex}
                        </p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-neutral-500">Enter a non-zero coefficient a.</p>
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                    {Object.keys(STEM_FORMULAS).map((subj) => (
                      <button
                        key={subj}
                        type="button"
                        onClick={() => setFormulaSubject(subj)}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap ${
                          formulaSubject === subj
                            ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                            : 'bg-[#F4F4F6] dark:bg-[#222227] text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        {subj}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2">
                    {(STEM_FORMULAS[formulaSubject] ?? STEM_FORMULAS.Mathematics).map((item) => (
                      <div
                        key={item.name}
                        className="rounded-2xl bg-[#F4F4F6] dark:bg-[#202026] p-3.5 flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-neutral-950 dark:text-white">
                            {item.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setToolsModalOpen(false);
                              sendPrompt(
                                `Explain ${item.name} (${item.note}) step by step with a worked numerical example.`,
                              );
                            }}
                            className="rounded-full bg-white dark:bg-[#141418] px-2.5 py-1 text-[10px] font-semibold text-neutral-800 dark:text-neutral-200 hover:opacity-85 shrink-0"
                          >
                            Explain
                          </button>
                        </div>
                        <div className="text-xs text-neutral-900 dark:text-neutral-100">
                          <MarkdownMath content={item.formula} />
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          <MarkdownMath content={item.note} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Study Summary, Key Concepts & Highlights Review Modal */}
      {summaryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Study notes and key concepts summary"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-4"
        >
          <div className="w-full max-w-xl max-h-[85dvh] flex flex-col rounded-[28px] bg-white dark:bg-[#16161A] shadow-2xl overflow-hidden">
            <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-neutral-950 dark:text-white">
                  Study Summary & Key Concepts
                </h3>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {sessionFlashcards.length} key terms · {courseHighlights.length} saved highlights
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSummaryOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 pb-5 space-y-4">
              {sessionFlashcards.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    Key Terms Covered
                  </h4>
                  <div className="space-y-1.5">
                    {sessionFlashcards.map((kw) => (
                      <div
                        key={kw.term}
                        className="rounded-2xl bg-[#F4F4F6] dark:bg-[#202026] px-3.5 py-2.5 text-xs"
                      >
                        <p className="font-bold text-neutral-950 dark:text-white">{kw.term}</p>
                        <p className="text-neutral-600 dark:text-neutral-300 mt-0.5 leading-relaxed">
                          {kw.definition}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {courseHighlights.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    Your Highlights
                  </h4>
                  <div className="space-y-1.5">
                    {courseHighlights.map((hl) => (
                      <div
                        key={hl.id}
                        className="rounded-2xl bg-[#F4F4F6] dark:bg-[#202026] px-3.5 py-2.5 text-xs flex items-start justify-between gap-2"
                      >
                        <p className="text-neutral-800 dark:text-neutral-200 leading-relaxed">
                          {hl.excerpt}
                        </p>
                        {onDeleteHighlight && (
                          <button
                            type="button"
                            onClick={() => onDeleteHighlight(hl.id)}
                            aria-label="Remove highlight"
                            className="text-neutral-400 hover:text-red-500 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {sessionFlashcards.length === 0 && courseHighlights.length === 0 && (
                <p className="text-xs text-neutral-500 text-center py-6">
                  Highlight important lines in the tutor chat or explore lessons to build your revision sheet here.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSummaryOpen(false);
                      handleExportPdf();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-4 py-2 text-xs font-semibold text-neutral-800 dark:text-neutral-100"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    Export PDF
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const termsList = sessionFlashcards.slice(0, 6).map((c) => c.term).join(', ');
                    setSummaryOpen(false);
                    sendPrompt(
                      termsList
                        ? `Create a 10-question practice test covering: ${termsList} in ${course.subject}.`
                        : `Create a 10-question practice test reviewing ${course.title}.`,
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-4 py-2 text-xs font-semibold"
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  10-Q Review Test
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Educational Images & Open Resources Finder Modal */}
      {resourcesOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Educational resources and images"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-4"
        >
          <div className="w-full max-w-2xl max-h-[85dvh] flex flex-col rounded-[28px] bg-white dark:bg-[#16161A] shadow-2xl overflow-hidden">
            <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222229] inline-flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4 text-neutral-800 dark:text-neutral-200" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-neutral-950 dark:text-white truncate">
                    Educational Images & Open Resources
                  </h3>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                    Wikimedia Commons · Wikipedia · Open Library · OpenAlex · PubChem
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResourcesOpen(false)}
                aria-label="Close resources modal"
                className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                searchEducationalResources(resourceQuery);
              }}
              className="px-5 pb-3 flex items-center gap-2"
            >
              <div className="flex-1 relative flex items-center">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3.5" />
                <input
                  type="text"
                  value={resourceQuery}
                  onChange={(e) => setResourceQuery(e.target.value)}
                  placeholder="Search diagrams, formulas, textbooks, papers..."
                  className="w-full rounded-full bg-[#F4F4F6] dark:bg-[#222227] pl-9 pr-4 py-2 text-xs sm:text-sm text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
                />
              </div>
              <button
                type="submit"
                disabled={resourceLoading || !resourceQuery.trim()}
                className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-4 py-2 text-xs font-semibold disabled:opacity-40 shrink-0"
              >
                {resourceLoading ? 'Searching...' : 'Search'}
              </button>
            </form>

            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 pb-5 space-y-4">
              {resourceError && (
                <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {resourceError}
                </div>
              )}

              {resourceImages.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    Reference Diagrams & Photos
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {resourceImages.map((img) => (
                      <button
                        key={img.url}
                        type="button"
                        onClick={() => setZoomImageUrl(img.url)}
                        className="text-left rounded-2xl bg-[#F4F4F6] dark:bg-[#202026] p-1.5 hover:opacity-90 transition-opacity overflow-hidden"
                      >
                        <img
                          src={img.url}
                          alt={img.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-24 object-cover rounded-xl bg-white dark:bg-neutral-900"
                        />
                        <p className="mt-1 px-1 text-[10px] font-semibold truncate text-neutral-900 dark:text-neutral-100">
                          {img.title}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {resourceList.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    Academic Sources & Study Guides
                  </h4>
                  <div className="space-y-2">
                    {resourceList.map((res) => (
                      <div
                        key={res.id}
                        className="rounded-2xl bg-[#F4F4F6] dark:bg-[#202026] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="rounded-full bg-white dark:bg-[#16161A] px-2 py-0.5 text-[10px] font-bold text-neutral-700 dark:text-neutral-200 shrink-0">
                              {res.source}
                            </span>
                            {res.meta && (
                              <span className="text-[10px] text-neutral-500 truncate">
                                {res.meta}
                              </span>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm font-bold text-neutral-950 dark:text-white leading-snug">
                            {res.title}
                          </p>
                          <p className="text-[11px] text-neutral-600 dark:text-neutral-300 line-clamp-2 leading-relaxed">
                            {res.snippet}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setResourcesOpen(false);
                              sendPrompt(`Explain key syllabus takeaways from "${res.title}" (${res.source}).`);
                            }}
                            className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 py-1.5 text-[11px] font-semibold"
                          >
                            Ask Tutor
                          </button>
                          <a
                            href={res.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Read ${res.title}`}
                            className="w-8 h-8 rounded-full bg-white dark:bg-[#16161A] text-neutral-700 dark:text-neutral-200 inline-flex items-center justify-center hover:opacity-85"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {!resourceLoading && resourceImages.length === 0 && resourceList.length === 0 && !resourceError && (
                <p className="text-xs text-neutral-500 text-center py-6">
                  Search any topic above to discover verified diagrams, Wikipedia guides, textbooks, and open research papers.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox for Educational Wikimedia Reference Images */}
      {zoomImageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomImageUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="relative max-w-2xl w-full rounded-[24px] bg-white dark:bg-[#16161A] p-2">
            <img
              src={zoomImageUrl}
              alt="Educational reference"
              referrerPolicy="no-referrer"
              className="w-full max-h-[75dvh] object-contain rounded-[18px]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
