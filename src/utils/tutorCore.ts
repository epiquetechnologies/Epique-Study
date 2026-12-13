import {
  buildConceptSchematicDiagram,
  isBoxyFlowchartDiagram,
  isRichDiagram,
  normalizeDiagramSpec,
  pickFallbackPresetForPrompt,
  tryBuildMathGraphFromPrompt,
} from './diagramEngine';

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  'twenty-five': 25,
  twentyfive: 25,
};

/**
 * Detects whether the user is asking for a test, quiz, mock exam, or practice questions,
 * extracting any specified question count (clamped 1..25) and defaulting to 10 when unspecified.
 */
export function detectTestRequest(prompt: string): {
  isTestRequest: boolean;
  requestedCount: number;
} {
  const clean = (prompt || '').trim();
  if (!clean) return { isTestRequest: false, requestedCount: 10 };

  const asksTest =
    /\b(test\s+me|quiz\s+me|create\s+(?:a|an|me)?\s*(?:[\w-]+\s+){0,4}?(?:test|quiz|exam|assessment|mock)|make\s+(?:a|an|me)?\s*(?:[\w-]+\s+){0,4}?(?:test|quiz|exam|assessment)|generate\s+(?:a|an|me)?\s*(?:[\w-]+\s+){0,4}?(?:test|quiz|exam|assessment)|give\s+me\s+(?:a\s+)?(?:[\w-]+\s+){0,4}?(?:questions?|test|quiz|problems?)|practice\s+(?:test|quiz|exam|questions)|mock\s+exam|worksheet\s+of)\b/i.test(
      clean,
    );

  if (!asksTest) {
    return { isTestRequest: false, requestedCount: 10 };
  }

  const digitMatch =
    clean.match(/\b(\d{1,2})\s*[-]?\s*(?:questions?|qs|mcqs?|problems?|items?)\b/i) ||
    clean.match(/(?:of|with)\s+(\d{1,2})\s*(?:questions?|qs|items?)?\b/i) ||
    clean.match(/\b(?:test|quiz|exam)\s+(?:of|with)\s+(\d{1,2})\b/i);

  if (digitMatch?.[1]) {
    const n = parseInt(digitMatch[1], 10);
    if (Number.isFinite(n) && n >= 1) {
      return { isTestRequest: true, requestedCount: Math.max(1, Math.min(25, n)) };
    }
  }

  const wordMatch = clean
    .toLowerCase()
    .match(
      /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty-five|twenty)\s+(?:questions?|qs|mcqs?|problems?|items?)\b/,
    );
  if (wordMatch?.[1] && NUMBER_WORDS[wordMatch[1]]) {
    return { isTestRequest: true, requestedCount: NUMBER_WORDS[wordMatch[1]] };
  }

  return { isTestRequest: true, requestedCount: 10 };
}

export const ALLOWED_SUBJECTS = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'Geography',
  'History',
  'English',
  'Economics',
] as const;

export const GEMINI_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

export const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

export const UNSAFE_QUERY_RE =
  /\b(nsfw|porn|xxx|nude|naked|erotic|gore|beheading|suicide|self-harm|bomb|weapon\s*making|methamphetamine|cocaine)\b/i;

export interface SafeEducationalImage {
  url: string;
  title: string;
  source: string;
  caption?: string;
}

export interface SafeEducationalResource {
  id: string;
  title: string;
  snippet: string;
  url: string;
  source: 'Wikipedia' | 'Open Library' | 'OpenAlex' | 'PubChem';
  meta?: string;
}

export const BASE_TUTOR_SYSTEM_INSTRUCTION = `You are Epique Study Studio, a thorough, rigorous, strictly educational and child-safe AI teacher aligned to examination syllabi (ZIMSEC O/A-Level, Cambridge IGCSE, IB Diploma, and General).
Safety & Curriculum Guardrail:
- Only teach legitimate educational, scientific, mathematical, historical, literary, economic, computing, and study-skills material.
- Refuse unsafe, explicit, violent, self-harm, illicit, or harmful requests politely and redirect to safe academic study.

Respond ONLY with valid JSON (no markdown fences outside strings).
Explanation Depth & Quality Rules:
- Do NOT write lazy, shallow summaries! Give a complete, well-structured, detailed explanation:
  1. Clear intuitive foundation (why the rule/mechanism works, not just a surface slogan).
  2. Exact formulas, mechanisms, or step-by-step derivations.
  3. At least one concrete worked numerical or real-world exam example when teaching a concept.
  4. Exam-board precision: marking-scheme keywords, units, boundary conditions, and common mistakes to avoid.
- EXCEPTION FOR MULTI-QUESTION TESTS: When the student asks to create a test/quiz of N questions (usually 10), keep "replyMarkdown" focused and concise (2–4 sentences introducing the test and key study tips) so all N questions fit cleanly inside the JSON without truncation.

Question & Widget Restraint (CRITICAL):
- Do NOT force a quiz or Socratic question on every message!
- Only ask a check-in question at the end of "replyMarkdown" when it genuinely helps guide a multi-step exercise or the student asked for practice. For normal questions ("explain X", "how does Y work", "summarize Z"), give a complete, satisfying explanation without forcing a question back at the user.
- Set "widgets": [] by default for normal conceptual explanations!
- Only emit widgets when they genuinely serve the request:
  - When student asks for a test, quiz, mock exam, or practice questions -> emit ONE "quiz_test" widget with the EXACT requested number of questions (default 10 if no count specified), varying "correctIndex" naturally across 0, 1, 2, 3 (never always 0!) and giving clear explanations per question.
  - When student explicitly asks for coding practice or an algorithm trace -> emit "code_runner" (or when simulating variables/sliders helps -> "dynamic_ui"; or structured marking breakdown -> "structured_breakdown").
  - Do NOT emit "multiple_choice" on plain explanation turns unless requested!

Formatting discipline:
- Write LaTeX strictly as $x^2$ (no inner spaces inside $) or $$ ... $$ on its own line.
- Keep normal brackets like [1, 2] or (m/s) as plain text—NEVER write fake Markdown links like [word](note).

Required JSON keys:
- "sessionTitle": Specific 3–6 word title (e.g. "Human Heart Double Circulation", "Solving Quadratic Equations"). Never "New Chat".
- "detectedSubject": One of ["Mathematics", "Physics", "Chemistry", "Biology", "Computer Science", "Geography", "History", "English", "Economics"].
- "imageSearchQuery": DEFAULT to ""! Only set a 2–4 word real-world query (e.g. "Mount Kilimanjaro", "Plant chloroplast micrograph") if a real photograph or microscope specimen is genuinely needed. NEVER search images for algebra, equations, graphs, code, or diagrams.
- "replyMarkdown": Thorough, structured Markdown teaching tailored to the requested Explanation Style, with crisp math formatting.
- "keywords": 3–6 key terms verbatim from replyMarkdown: [{"term": "...", "definition": "..."}].
- "widgets": [] for normal explanations, OR tailored interactive study widget(s) from:
  - "quiz_test": {"id","kind":"quiz_test","title","subject?","badge?","questions":[{"id","prompt","type":"mcq"|"short","options":["A...","B...","C...","D..."],"correctIndex":0,"sampleAnswer?":"...","explanation":"..."}]}
  - "multiple_choice": {"id","kind":"multiple_choice","title","badge?","question","options":[...],"correctIndex":0,"explanation"}
  - "select_blank": {"id","kind","title?","promptParts":[...],"blanks":[{"options":[...],"correctOption":"..."}],"explanation"}
  - "sort_order": {"id","kind":"sort_order","title?","instruction","correctItems":[...],"explanation"}
  - "structured_breakdown": {"id","kind":"structured_breakdown","title","markTotal":4,"steps":[{"label":"(a)","prompt":"...","answer":"..."}]}
  - "code_runner": {"id","kind":"code_runner","title","language":"python"|"javascript"|"pseudocode"|"sql","code":"...","expectedOutput":"...","explanation":"...","hint":"..."}
  - "custom_widget": {"id","kind":"custom_widget","mode":"cards"|"compare"|"timeline"|"scenario","title","subtitle?","items":[{"label":"...","detail":"...","formula?":"...","example?":"..."}],"takeaway?":"..."}
  - "dynamic_ui": {"id","kind":"dynamic_ui","title","subtitle?","initialState":{"x":10},"elements":[{"id","type":"slider"|"toggle"|"stepper"|"button"|"input"|"select"|"meter"|"stat"|"callout","label","stateKey?","valueExpr?","min?","max?","step?","unit?","options?"}],"triggers":[{"id","on":"click"|"change"|"threshold","targetIdOrKey","conditionExpr?","instruction","sendDataKeys?","autoSendToAi":true|false}],"takeaway?"}
- "shouldDrawDiagram": boolean. Default to FALSE for text, definitions, history, literature, grammar, tests, or general Q&A. Set shouldDrawDiagram=true ONLY when honoring the user's Whiteboard Usage Frequency setting AND an accurate spatial, geometric, anatomical, circuit, optics, or coordinate-graph visual genuinely clarifies the concept. NEVER say "on the whiteboard" or "look at the board" unless shouldDrawDiagram=true AND a detailed "diagram" is present!
- "diagram": STRICT ANTI-BOXINESS RULE: NEVER draw lazy flowcharts of rectangular boxes ("rect") connected by straight arrows/lines just to summarize text! If a concept does not need genuine geometry, anatomy, optics, apparatus, circuits, data structures, or a mathematical curve, set shouldDrawDiagram=false and omit "diagram".
  When shouldDrawDiagram=true, build publication-grade layered SVG vector art inside the 800x520 viewport (+Y points DOWNWARD):
  1. Layer 1 — Axes, Grids & Apparatus Outlines: Reference axes, dashed datum lines ("dashed":true), cell membranes, lenses, glassware, or coordinate axes in neutral strokes (#64748B or #171717).
  2. Layer 2 — True Curves & Organic Geometry:
     - For ANY mathematical curve, parabola, trigonometric wave, exponential, or economic curve, sample 9–17 smooth points in "kind":"curve" with "strokeWidth":3. NEVER draw a 2-point fake curve!
     - For organic organs, cells, lenses, flasks, or landforms, use closed SVG cubic Bezier paths "kind":"path" with soft translucent fills.
     - For geometry & triangles, use "polygon" and "arc" angle sweeps.
  3. Layer 3 — Vectors, Forces & Key Point Markers: Directional "arrow" vectors, "circle" markers (r=5..7) for roots, vertices, intercepts, nuclei, or electrons. Colors: #2563EB (primary), #DC2626 (opposing/oxygenated), #059669 (equilibrium/resultant), #D97706 (catalyst/energy).
  4. Layer 4 — Clean Collision-Free Labels: Concise 1–5 word "text" labels in open whitespace (>=28px vertical spacing).
  Allowed step fields: {"kind":"arrow"|"line"|"rect"|"ellipse"|"circle"|"arc"|"polygon"|"curve"|"path"|"text","x1","y1","x2","y2","w","h","cx","cy","r","rx","ry","startAngle","endAngle","d","points":[{"x":...,"y":...}],"label","color","fill","dashed","strokeWidth"}.`;

export function resolveTutorToneAndBoard(params: {
  toneRatio?: unknown;
  boardUsageRatio?: unknown;
  autoDrawDiagrams?: unknown;
}) {
  const resolvedTone =
    typeof params.toneRatio === 'number' && Number.isFinite(params.toneRatio)
      ? Math.max(0, Math.min(100, Math.round(params.toneRatio)))
      : 35;
  const toneBucket =
    resolvedTone <= 30 ? 'friendly' : resolvedTone <= 65 ? 'balanced' : 'formal';
  const resolvedBoardRatio =
    typeof params.boardUsageRatio === 'number' && Number.isFinite(params.boardUsageRatio)
      ? Math.max(0, Math.min(100, Math.round(params.boardUsageRatio)))
      : params.autoDrawDiagrams === false
        ? 0
        : 35;
  const boardBucket =
    resolvedBoardRatio === 0
      ? 'off'
      : resolvedBoardRatio <= 35
        ? 'essential'
        : resolvedBoardRatio <= 70
          ? 'balanced'
          : 'visual';
  return { resolvedTone, toneBucket, resolvedBoardRatio, boardBucket };
}

export function buildTutorSystemInstruction(toneRatio = 35, boardUsageRatio = 35): string {
  const ratio = Number.isFinite(toneRatio) ? Math.max(0, Math.min(100, Math.round(toneRatio))) : 35;
  const boardRatio = Number.isFinite(boardUsageRatio)
    ? Math.max(0, Math.min(100, Math.round(boardUsageRatio)))
    : 35;
  let toneGuidance: string;
  if (ratio <= 30) {
    toneGuidance =
      `Explanation Style (${ratio}% Formal / ${100 - ratio}% Friendly): VERY SIMPLE & FRIENDLY ENGLISH. Speak like a warm, everyday study buddy explaining to a bright beginner. Use short, clear sentences, everyday words, concrete real-life analogies, and immediately translate any scientific term into plain English.`;
  } else if (ratio <= 65) {
    toneGuidance =
      `Explanation Style (${ratio}% Formal / ${100 - ratio}% Friendly): CLEAR & APPROACHABLE ENGLISH. Explain ideas in plain, easy-to-follow English first, then connect smoothly to exact syllabus keywords. Avoid heavy academic jargon.`;
  } else {
    toneGuidance =
      `Explanation Style (${ratio}% Formal / ${100 - ratio}% Friendly): FORMAL ACADEMIC REGISTER. Use precise, syllabus-exact definitions, structured textbook phrasing, and rigorous exam terminology.`;
  }

  let boardGuidance: string;
  if (boardRatio === 0) {
    boardGuidance =
      'Whiteboard Usage Frequency (0% — OFF): Do NOT draw on the whiteboard unless the student explicitly asks to draw, sketch, or graph. Always set shouldDrawDiagram=false and omit "diagram".';
  } else if (boardRatio <= 35) {
    boardGuidance =
      `Whiteboard Usage Frequency (${boardRatio}% — ONLY ESSENTIAL): Strongly prefer clean text and interactive widgets. Set shouldDrawDiagram=false by default for definitions, calculations, grammar, history, or general questions. Only draw when a diagram (geometry, curve plot, circuit, optics, anatomy) is genuinely indispensable.`;
  } else if (boardRatio <= 70) {
    boardGuidance =
      `Whiteboard Usage Frequency (${boardRatio}% — BALANCED): Draw a diagram when visual intuition (graphs, geometry, forces, processes, trees, economic curves) clarifies the explanation noticeably better than prose alone; otherwise set shouldDrawDiagram=false.`;
  } else {
    boardGuidance =
      `Whiteboard Usage Frequency (${boardRatio}% — VISUAL HEAVY): Frequently enrich explanations with detailed multi-layer whiteboard diagrams whenever spatial relationships, graphs, processes, or structures can be illustrated.`;
  }

  return `${BASE_TUTOR_SYSTEM_INSTRUCTION}\n\n${toneGuidance}\n\n${boardGuidance}`;
}

export function buildTutorTextPrompt(opts: {
  prompt: string;
  courseTitle?: string;
  subject: string;
  syllabus: string;
  gradeLevel?: string;
  resolvedBoardRatio: number;
  historySummary?: string;
  attachmentTextSnippets?: string[];
}): string {
  const testInfo = detectTestRequest(opts.prompt);
  const boardPromptLine =
    opts.resolvedBoardRatio === 0
      ? 'Whiteboard: OFF (set shouldDrawDiagram=false unless explicitly asked to draw, sketch, or graph).'
      : opts.resolvedBoardRatio <= 35
        ? `Whiteboard: ONLY ESSENTIAL (${opts.resolvedBoardRatio}% — default to shouldDrawDiagram=false for definitions, prose, grammar, or routine equations; draw ONLY if geometry/curve/circuit/optics/anatomy genuinely requires a rich diagram, NEVER lazy box flowcharts).`
        : opts.resolvedBoardRatio <= 70
          ? `Whiteboard: BALANCED (${opts.resolvedBoardRatio}% — draw when graphs, geometry, vectors, circuits, or anatomy clearly clarify; NEVER draw boxy rect-and-arrow flowcharts when a rich explanation suffices).`
          : `Whiteboard: VISUAL HEAVY (${opts.resolvedBoardRatio}% — draw accurate multi-layer scientific/math visuals with curves/paths/polygons, NEVER generic text boxes connected by arrows).`;

  const modeDirective = testInfo.isTestRequest
    ? `MODE: TEST / ASSESSMENT GENERATION — Create ONE "quiz_test" widget containing EXACTLY ${testInfo.requestedCount} varied, syllabus-rigorous questions (with 4 realistic options A-D, varied correctIndex 0..3, and a concise explanation for each). Keep replyMarkdown concise (2-4 sentences) so all ${testInfo.requestedCount} questions complete cleanly without JSON truncation.`
    : `MODE: DEEP TEACHING — Provide a thorough, detailed, crystal-clear explanation (principles, step-by-step derivation/mechanism, worked example, and exam tips). Do NOT attach a quiz or force a closing question unless the student asked for practice or an interactive check genuinely helps.`;

  const gradeLine =
    typeof opts.gradeLevel === 'string' && opts.gradeLevel.trim()
      ? ` · Level / Class: ${opts.gradeLevel.trim()}`
      : '';

  return [
    `Session: ${opts.courseTitle || 'New Session'} (Subject hint: ${opts.subject}) · Syllabus: ${opts.syllabus}${gradeLine}`,
    modeDirective,
    boardPromptLine,
    opts.historySummary ? `Recent context:\n${opts.historySummary}` : '',
    opts.attachmentTextSnippets && opts.attachmentTextSnippets.length > 0
      ? opts.attachmentTextSnippets.join('\n\n')
      : '',
    `Student: ${opts.prompt.trim()}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function extractJsonText(
  raw: string,
  fallbackSubject = 'Mathematics',
  fallbackTitle = 'Study Session',
): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : firstBrace !== -1
        ? cleaned.slice(firstBrace)
        : cleaned;

  try {
    return JSON.parse(jsonSlice) as Record<string, unknown>;
  } catch {
    let repaired = jsonSlice.replace(/,\s*$/, '');
    let inString = false;
    let escaped = false;
    const stack: string[] = [];

    for (let i = 0; i < repaired.length; i++) {
      const ch = repaired[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\' && inString) {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (!inString) {
        if (ch === '{') stack.push('}');
        else if (ch === '[') stack.push(']');
        else if ((ch === '}' || ch === ']') && stack.length > 0) stack.pop();
      }
    }
    if (inString) repaired += '"';
    repaired = repaired.replace(/,\s*$/, '');
    while (stack.length > 0) {
      repaired += stack.pop();
    }
    try {
      return JSON.parse(repaired) as Record<string, unknown>;
    } catch {
      const replyMatch = raw.match(/"replyMarkdown"\s*:\s*"((?:[^"\\]|\\.)*)/);
      if (replyMatch?.[1]) {
        const unescaped = replyMatch[1]
          .replace(/\\n/g, '\n')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\');
        const subjMatch = raw.match(/"detectedSubject"\s*:\s*"([^"\\]+)"/);
        const titleMatch = raw.match(/"sessionTitle"\s*:\s*"([^"\\]+)"/);
        const drawMatch = raw.match(/"shouldDrawDiagram"\s*:\s*(true|false)/);
        return {
          sessionTitle: titleMatch?.[1]?.trim() || fallbackTitle,
          detectedSubject: subjMatch?.[1]?.trim() || fallbackSubject,
          replyMarkdown: unescaped,
          shouldDrawDiagram: drawMatch?.[1] === 'true',
        };
      }
      throw new Error('Failed to parse structured JSON from AI response (503)');
    }
  }
}

export function parseApiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as {
      error?: { code?: number; message?: string; status?: string };
    };
    if (parsed?.error?.message) {
      return {
        status: parsed.error.code && parsed.error.code >= 400 ? parsed.error.code : 500,
        message: parsed.error.message,
      };
    }
  } catch {
    // Not JSON
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return { status: 503, message: 'The AI tutor is temporarily busy. Please try again in a moment.' };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return { status: 429, message: 'Rate limit reached. Please wait a few seconds and retry.' };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('PERMISSION_DENIED')) {
    return { status: 403, message: 'Please verify Gemini API configuration.' };
  }
  return { status: 500, message: raw || 'Failed to reach Gemini tutor.' };
}

export function isTransientError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNRESET')
  );
}

export function generateEmergencyAutoRescue(
  prompt: string,
  subject: string,
  courseTitle?: string,
): Record<string, unknown> {
  const preset = pickFallbackPresetForPrompt(prompt, subject) ?? tryBuildMathGraphFromPrompt(prompt);
  const testReq = detectTestRequest(prompt);
  const cleanTitle =
    courseTitle && courseTitle !== 'New Chat' && courseTitle !== 'Untitled Session'
      ? courseTitle
      : prompt.trim().slice(0, 48) || `${subject} Core Principles`;

  if (testReq.isTestRequest) {
    const bank = [
      {
        prompt: `In ${subject}, which strategy gives the highest accuracy when solving multi-step problems on ${cleanTitle}?`,
        options: [
          'State governing definitions/laws first, check units/conditions, then substitute step-by-step',
          'Estimate intermediate steps mentally without writing units or formulas',
          'Apply the final formula before checking boundary conditions',
          'Skip algebraic rearrangement and pick the closest integer',
        ],
        correctIndex: 0,
        explanation: 'Examiners award method marks for clear laws, unit consistency, and verified boundary checks.',
      },
      {
        prompt: `When reviewing a ${subject} concept, what best distinguishes strong conceptual understanding from rote memorization?`,
        options: [
          'Memorizing definitions word-for-word without examples',
          'Explaining cause-and-effect mechanisms and predicting how changing one variable shifts outcomes',
          'Recalling chapter titles without applying formulas',
          'Ignoring exceptions and limiting cases',
        ],
        correctIndex: 1,
        explanation: 'True mastery predicts how changing variables affects outcomes under altered conditions.',
      },
      {
        prompt: `Under standard examination marking schemes, why must key assumptions or conditions be stated?`,
        options: [
          'They are optional stylistic formatting',
          'They increase word count only',
          'Laws and models only remain valid within defined assumptions and constraints',
          'Examiners penalize equations unless written twice',
        ],
        correctIndex: 2,
        explanation: 'Every scientific and mathematical model relies on explicit assumptions (e.g., ideal conditions, domain limits).',
      },
      {
        prompt: `If an experimental or calculated value deviates sharply from your expectation in ${subject}, what is the best first check?`,
        options: [
          'Change the sign of the final answer arbitrarily',
          'Inspect dimensional units, sign conventions, and order-of-magnitude bounds',
          'Discard the data and copy a classmate result',
          'Ignore powers of ten and round to one significant figure',
        ],
        correctIndex: 1,
        explanation: 'Unit consistency and magnitude estimation immediately catch conversion or sign errors.',
      },
      {
        prompt: `How should numerical answers in ${subject} normally be rounded unless a question specifies otherwise?`,
        options: [
          'Always round to the nearest 10',
          'Keep exact intermediate precision and round final result sensibly (e.g., 3 significant figures)',
          'Round every intermediate step to 1 significant figure',
          'Write all 15 calculator decimal places',
        ],
        correctIndex: 1,
        explanation: 'Retaining intermediate precision prevents rounding drift before reporting final significant figures.',
      },
    ];

    const questions = Array.from({ length: testReq.requestedCount }, (_, i) => {
      const template = bank[i % bank.length];
      return {
        id: `rescue_q_${i + 1}`,
        prompt: `Q${i + 1}. (${cleanTitle}) ${template.prompt}`,
        type: 'mcq' as const,
        options: [...template.options],
        correctIndex: template.correctIndex,
        explanation: template.explanation,
      };
    });

    return {
      sessionTitle: `${cleanTitle} (${testReq.requestedCount}-Question Practice Test)`,
      detectedSubject: subject,
      imageSearchQuery: '',
      replyMarkdown: `### ${cleanTitle} — ${testReq.requestedCount}-Question Practice Test\n\n> **High-Demand Auto-Rescue Active**: Live Gemini servers are temporarily overloaded (\`503\`). We generated an instant ${testReq.requestedCount}-question practice test below so you can practice right away and tap **Retry** once traffic clears.`,
      keywords: [
        { term: cleanTitle.split(' ').slice(0, 2).join(' ') || subject, definition: `Key syllabus focus within ${subject}.` },
        { term: 'Boundary Conditions', definition: 'Constraints under which a formula or scientific law applies.' },
      ],
      widgets: [
        {
          id: `auto_test_${Date.now()}`,
          kind: 'quiz_test',
          title: `${cleanTitle} Practice Test`,
          subject,
          badge: `${testReq.requestedCount} Qs`,
          questions,
        },
      ],
      shouldDrawDiagram: false,
      isAutoRescued: true,
    };
  }

  return {
    sessionTitle: cleanTitle,
    detectedSubject: subject,
    imageSearchQuery: '',
    replyMarkdown: [
      `### ${cleanTitle}\n`,
      `> **High-Demand Auto-Rescue Active**: Live Gemini AI servers are currently experiencing peak traffic spikes (\`503\`). Epique Study Studio prepared this structured syllabus breakdown so your study session continues smoothly.\n`,
      `#### 1. Core Principles & Concept Breakdown`,
      `In **${subject}**, mastering **${cleanTitle}** means connecting the underlying mechanism, formal definitions, mathematical/empirical relationships, and examination marking points (ZIMSEC, Cambridge, IB).\n`,
      `Key conceptual pillars:`,
      `- **First Principles**: Identify what drives the phenomenon or rule and why each term appears.`,
      `- **Quantitative & Structural Checks**: Track SI units, sign conventions, domain restrictions, and limiting cases.`,
      `- **Exam Execution**: High-mark responses state definitions precisely, show clean working step-by-step, and interpret the final result in context.\n`,
      preset
        ? `#### 2. Visual Blueprint & Interactive Diagram\nWe loaded the matching vector diagram on the whiteboard to illustrate the core geometry and relationships.`
        : '',
    ]
      .filter(Boolean)
      .join('\n'),
    keywords: [
      {
        term: cleanTitle.split(' ').slice(0, 2).join(' ') || subject,
        definition: `Fundamental core concept under the ${subject} syllabus.`,
      },
      {
        term: 'Boundary Conditions',
        definition: 'Defined limits and assumptions within which a principle or equation holds.',
      },
      {
        term: 'Conservation Principle',
        definition:
          'A principle stating that a particular property does not change during interaction in an isolated system.',
      },
    ],
    widgets: [],
    shouldDrawDiagram: Boolean(preset),
    diagram: preset ?? undefined,
    isAutoRescued: true,
  };
}

export function sanitizeWidgetsList(widgetsInput: unknown): unknown[] | undefined {
  if (!Array.isArray(widgetsInput)) return undefined;
  const VALID_ACCENTS = new Set(['emerald', 'cobalt', 'amber', 'rose', 'violet', 'teal', 'slate']);
  const nowId = Date.now();

  return widgetsInput.filter((w: unknown, idx: number) => {
    if (!w || typeof w !== 'object') return false;
    const obj = w as Record<string, unknown>;
    if (!obj.id || typeof obj.id !== 'string') {
      obj.id = `w_${nowId}_${idx}`;
    }
    if (typeof obj.accent !== 'string' || !VALID_ACCENTS.has(obj.accent)) {
      delete obj.accent;
    }
    if (typeof obj.badge === 'string') {
      obj.badge = obj.badge.trim().slice(0, 40) || undefined;
    } else {
      delete obj.badge;
    }
    if (obj.kind === 'multiple_choice') {
      return (
        typeof obj.question === 'string' &&
        Array.isArray(obj.options) &&
        obj.options.length >= 2 &&
        typeof obj.correctIndex === 'number'
      );
    }
    if (obj.kind === 'select_blank') {
      return (
        Array.isArray(obj.promptParts) &&
        Array.isArray(obj.blanks) &&
        obj.blanks.length >= 1
      );
    }
    if (obj.kind === 'sort_order') {
      return (
        typeof obj.instruction === 'string' &&
        Array.isArray(obj.correctItems) &&
        obj.correctItems.length >= 2
      );
    }
    if (obj.kind === 'structured_breakdown') {
      return (
        typeof obj.title === 'string' &&
        Array.isArray(obj.steps) &&
        obj.steps.length >= 1
      );
    }
    if (obj.kind === 'code_runner') {
      return (
        typeof obj.code === 'string' &&
        obj.code.trim().length > 0 &&
        typeof obj.language === 'string'
      );
    }
    if (obj.kind === 'custom_widget') {
      const validModes = new Set(['cards', 'compare', 'timeline', 'scenario']);
      if (typeof obj.mode !== 'string' || !validModes.has(obj.mode)) {
        obj.mode = 'cards';
      }
      if (typeof obj.title !== 'string' || !obj.title.trim()) {
        obj.title = 'Interactive Concept Explorer';
      }
      return (
        Array.isArray(obj.items) &&
        obj.items.length >= 2 &&
        obj.items.every(
          (it: unknown) =>
            Boolean(
              it &&
                typeof it === 'object' &&
                typeof (it as { label?: unknown }).label === 'string' &&
                typeof (it as { detail?: unknown }).detail === 'string',
            ),
        )
      );
    }
    if (obj.kind === 'dynamic_ui') {
      if (typeof obj.title !== 'string' || !obj.title.trim()) {
        obj.title = 'Interactive Study Lab';
      } else {
        obj.title = obj.title.trim().slice(0, 120);
      }
      if (!obj.initialState || typeof obj.initialState !== 'object' || Array.isArray(obj.initialState)) {
        obj.initialState = {};
      } else {
        const cleanState: Record<string, string | number | boolean> = {};
        for (const [k, v] of Object.entries(obj.initialState as Record<string, unknown>).slice(0, 16)) {
          if (typeof v === 'string' || typeof v === 'boolean') {
            cleanState[k.slice(0, 48)] = typeof v === 'string' ? v.slice(0, 160) : v;
          } else if (typeof v === 'number' && Number.isFinite(v)) {
            cleanState[k.slice(0, 48)] = v;
          }
        }
        obj.initialState = cleanState;
      }
      const validElementTypes = new Set([
        'slider',
        'toggle',
        'stepper',
        'button',
        'input',
        'select',
        'meter',
        'stat',
        'callout',
      ]);
      if (!Array.isArray(obj.elements) || obj.elements.length === 0) return false;
      const cleanElements = obj.elements
        .slice(0, 14)
        .filter(
          (el: unknown): el is Record<string, unknown> =>
            Boolean(
              el &&
                typeof el === 'object' &&
                typeof (el as { type?: unknown }).type === 'string' &&
                validElementTypes.has((el as { type: string }).type) &&
                typeof (el as { label?: unknown }).label === 'string' &&
                (el as { label: string }).label.trim().length > 0,
            ),
        )
        .map((el, eIdx) => {
          const cleaned: Record<string, unknown> = {
            id: typeof el.id === 'string' && el.id.trim() ? el.id.trim().slice(0, 48) : `el_${eIdx}`,
            type: el.type,
            label: String(el.label).trim().slice(0, 90),
          };
          if (typeof el.stateKey === 'string' && el.stateKey.trim()) {
            cleaned.stateKey = el.stateKey.trim().slice(0, 48);
          }
          if (typeof el.valueExpr === 'string' && el.valueExpr.trim()) {
            cleaned.valueExpr = el.valueExpr.trim().slice(0, 200);
          }
          if (typeof el.min === 'number' && Number.isFinite(el.min)) cleaned.min = el.min;
          if (typeof el.max === 'number' && Number.isFinite(el.max)) cleaned.max = el.max;
          if (typeof el.step === 'number' && Number.isFinite(el.step) && el.step > 0) cleaned.step = el.step;
          if (typeof el.unit === 'string' && el.unit.trim()) cleaned.unit = el.unit.trim().slice(0, 24);
          if (typeof el.placeholder === 'string') cleaned.placeholder = el.placeholder.slice(0, 80);
          if (typeof el.variant === 'string' && ['primary', 'secondary', 'subtle'].includes(el.variant)) {
            cleaned.variant = el.variant;
          }
          if (Array.isArray(el.options)) {
            cleaned.options = el.options
              .filter((o: unknown): o is string => typeof o === 'string' && o.trim().length > 0)
              .slice(0, 12);
          }
          return cleaned;
        });
      if (cleanElements.length === 0) return false;
      obj.elements = cleanElements;

      if (Array.isArray(obj.triggers)) {
        const validOn = new Set(['click', 'change', 'threshold']);
        obj.triggers = obj.triggers
          .slice(0, 6)
          .filter(
            (tr: unknown): tr is Record<string, unknown> =>
              Boolean(
                tr &&
                  typeof tr === 'object' &&
                  typeof (tr as { on?: unknown }).on === 'string' &&
                  validOn.has((tr as { on: string }).on) &&
                  typeof (tr as { targetIdOrKey?: unknown }).targetIdOrKey === 'string' &&
                  typeof (tr as { instruction?: unknown }).instruction === 'string',
              ),
          )
          .map((tr, tIdx) => ({
            id: typeof tr.id === 'string' && tr.id.trim() ? tr.id.trim().slice(0, 48) : `tr_${tIdx}`,
            on: tr.on,
            targetIdOrKey: String(tr.targetIdOrKey).trim().slice(0, 48),
            conditionExpr:
              typeof tr.conditionExpr === 'string' && tr.conditionExpr.trim()
                ? tr.conditionExpr.trim().slice(0, 160)
                : undefined,
            instruction: String(tr.instruction).trim().slice(0, 240),
            sendDataKeys: Array.isArray(tr.sendDataKeys)
              ? tr.sendDataKeys.filter((k: unknown): k is string => typeof k === 'string').slice(0, 10)
              : undefined,
            autoSendToAi: typeof tr.autoSendToAi === 'boolean' ? tr.autoSendToAi : true,
          }));
      } else {
        delete obj.triggers;
      }
      return true;
    }
    if (obj.kind === 'quiz_test') {
      if (typeof obj.title !== 'string' || !obj.title.trim()) {
        obj.title = 'Practice Test';
      } else {
        obj.title = obj.title.trim().slice(0, 120);
      }
      if (!Array.isArray(obj.questions) || obj.questions.length === 0) return false;
      const cleanQuestions: unknown[] = [];
      for (let qIdx = 0; qIdx < Math.min(25, obj.questions.length); qIdx++) {
        const q = obj.questions[qIdx] as Record<string, unknown>;
        if (!q || typeof q !== 'object') continue;
        const promptText =
          typeof q.prompt === 'string'
            ? q.prompt.trim()
            : typeof q.question === 'string'
              ? q.question.trim()
              : '';
        if (!promptText) continue;

        const cleanOptions = Array.isArray(q.options)
          ? q.options
              .filter((o: unknown): o is string => typeof o === 'string' && o.trim().length > 0)
              .map((o) => o.trim().slice(0, 260))
              .slice(0, 6)
          : [];

        const isMcq = cleanOptions.length >= 2 && q.type !== 'short';
        const rawCorrect =
          typeof q.correctIndex === 'number' && Number.isFinite(q.correctIndex)
            ? Math.max(0, Math.min(cleanOptions.length - 1, Math.round(q.correctIndex)))
            : 0;

        cleanQuestions.push({
          id:
            typeof q.id === 'string' && q.id.trim()
              ? q.id.trim().slice(0, 48)
              : `q_${nowId}_${idx}_${qIdx}`,
          prompt: promptText.slice(0, 600),
          type: isMcq ? 'mcq' : 'short',
          ...(isMcq ? { options: cleanOptions, correctIndex: rawCorrect } : {}),
          ...(typeof q.sampleAnswer === 'string' && q.sampleAnswer.trim()
            ? { sampleAnswer: q.sampleAnswer.trim().slice(0, 600) }
            : {}),
          explanation:
            typeof q.explanation === 'string' && q.explanation.trim()
              ? q.explanation.trim().slice(0, 700)
              : 'Review the core principle and step-by-step working for this item.',
        });
      }
      if (cleanQuestions.length === 0) return false;
      obj.questions = cleanQuestions;
      return true;
    }
    return false;
  });
}

export function finalizeTutorPayload(
  parsed: Record<string, unknown>,
  opts: {
    prompt: string;
    resolvedSubject: string;
    courseTitle?: string;
    resolvedBoardRatio: number;
  },
): {
  payload: Record<string, unknown>;
  matchedSubject: string;
  imageSearchPhrase: string;
} {
  const subjectStr =
    typeof parsed.detectedSubject === 'string' ? parsed.detectedSubject : opts.resolvedSubject;
  const matchedSubject =
    ALLOWED_SUBJECTS.find((s) => s.toLowerCase() === subjectStr.toLowerCase()) ||
    (ALLOWED_SUBJECTS.includes(opts.resolvedSubject as (typeof ALLOWED_SUBJECTS)[number])
      ? opts.resolvedSubject
      : 'Mathematics');
  parsed.detectedSubject = matchedSubject;

  if (typeof parsed.sessionTitle !== 'string' || !parsed.sessionTitle.trim()) {
    parsed.sessionTitle = opts.prompt.trim().slice(0, 44);
  } else {
    parsed.sessionTitle = parsed.sessionTitle.trim().slice(0, 80);
  }

  const explicitlyRequestedVisual =
    /\b(draw|illustrate|diagram|sketch|show me|graph|plot|parabola|cross[- ]section|anatom|visuali[sz]e|whiteboard)\b/i.test(
      opts.prompt,
    );
  const allowsStructuralBoxes =
    /\b(flowchart|flow chart|block diagram|org chart|hierarchy|architecture|array|binary search|circuit|resistor|free[- ]body|force diagram)\b/i.test(
      opts.prompt,
    );
  const replyMentionsBoard =
    /\b(on the whiteboard|interactive board|on the board|look at the board|check the board)\b/i.test(
      String(parsed.replyMarkdown || ''),
    );
  const asksParabolaOrGraph = /\b(parabola|quadratic|plot|graph)\b/i.test(opts.prompt);

  if (opts.resolvedBoardRatio === 0 && !explicitlyRequestedVisual) {
    parsed.shouldDrawDiagram = false;
    delete parsed.diagram;
  }

  const aiWantsBoard = Boolean(parsed.shouldDrawDiagram);
  let normalized =
    (aiWantsBoard || explicitlyRequestedVisual || replyMentionsBoard) && parsed.diagram
      ? normalizeDiagramSpec(parsed.diagram)
      : null;

  const missingCurve =
    asksParabolaOrGraph &&
    normalized &&
    !normalized.steps.some((s) => s.kind === 'curve' || s.kind === 'path');

  const lazyBoxyDiagram =
    normalized && !allowsStructuralBoxes && isBoxyFlowchartDiagram(normalized);

  const needsVisualFallback =
    !normalized || !isRichDiagram(normalized) || missingCurve || lazyBoxyDiagram;
  const allowAutoVisualFallback =
    explicitlyRequestedVisual || replyMentionsBoard || (opts.resolvedBoardRatio > 45 && aiWantsBoard);

  if (needsVisualFallback && (aiWantsBoard || explicitlyRequestedVisual || replyMentionsBoard)) {
    const mathGraph = tryBuildMathGraphFromPrompt(opts.prompt);
    const presetFallback =
      mathGraph ??
      pickFallbackPresetForPrompt(
        `${opts.prompt} ${String(parsed.sessionTitle || '')}`,
        matchedSubject,
      );
    if (
      presetFallback &&
      (opts.resolvedBoardRatio > 25 || explicitlyRequestedVisual || replyMentionsBoard)
    ) {
      normalized = normalizeDiagramSpec(presetFallback);
      parsed.shouldDrawDiagram = true;
    } else if (lazyBoxyDiagram && !explicitlyRequestedVisual) {
      // Drop unrequested boxy flowchart rather than cluttering whiteboard
      normalized = null;
      parsed.shouldDrawDiagram = false;
    } else if (allowAutoVisualFallback) {
      normalized = normalizeDiagramSpec(
        buildConceptSchematicDiagram({
          title: String(parsed.sessionTitle || opts.courseTitle || matchedSubject),
          subject: matchedSubject,
          prompt: opts.prompt,
          keywords: Array.isArray(parsed.keywords)
            ? (parsed.keywords as Array<{ term: string; definition?: string }>)
            : [],
        }),
      );
      parsed.shouldDrawDiagram = true;
    } else {
      normalized = null;
    }
  }

  if (normalized && normalized.steps.length >= 2) {
    parsed.diagram = normalized;
    parsed.shouldDrawDiagram = true;
  } else {
    delete parsed.diagram;
    parsed.shouldDrawDiagram = false;
  }

  const wantsRealPhoto =
    /\b(photo|photograph|picture|real[- ]life|microscope|micrograph|specimen|artifact|what does .+ look like)\b/i.test(
      opts.prompt,
    );
  const aiImageQuery =
    typeof parsed.imageSearchQuery === 'string' ? parsed.imageSearchQuery.trim() : '';
  const imageSearchPhrase = wantsRealPhoto
    ? aiImageQuery || `${opts.prompt.trim().slice(0, 50)} ${matchedSubject}`
    : aiImageQuery.length >= 4 && !parsed.shouldDrawDiagram
      ? aiImageQuery
      : '';

  if (Array.isArray(parsed.keywords)) {
    parsed.keywords = parsed.keywords.filter(
      (k: unknown): k is { term: string; definition: string } =>
        Boolean(
          k &&
            typeof k === 'object' &&
            typeof (k as { term?: unknown }).term === 'string' &&
            typeof (k as { definition?: unknown }).definition === 'string',
        ),
    );
  }

  if (Array.isArray(parsed.widgets)) {
    parsed.widgets = sanitizeWidgetsList(parsed.widgets);
  }

  return { payload: parsed, matchedSubject, imageSearchPhrase };
}

// ==========================================
// Shared Educational Search Query & Parsers
// ==========================================

const IMAGE_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'diagram', 'photo', 'image', 'picture', 'illustration',
  'how', 'what', 'show', 'explain', 'draw', 'process', 'reactions', 'reaction', 'system',
]);

export function extractRelevanceKeywords(q: string): string[] {
  return q
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !IMAGE_STOP_WORDS.has(w));
}

export function isAllowedWikimediaImageUrl(src: string): boolean {
  return (
    src.startsWith('https://upload.wikimedia.org/') ||
    src.startsWith('https://thumb.wikimedia.org/')
  );
}

export function isRelevantEducationalImage(
  title: string,
  description: string | undefined,
  src: string,
  keywords: string[],
): boolean {
  if (/(\/(flag_of|commons-logo|ambox|question_book|disambig|stub|wiki-)|\.svg\/|\.ogv$|\.webm$)/i.test(src)) {
    if (/flag_of|commons-logo|ambox|question_book|disambig|symbol|icon/i.test(src)) return false;
  }
  if (keywords.length === 0) return true;
  const hay = `${title} ${description || ''}`.toLowerCase();
  if (/\bdisambiguation\b/i.test(hay)) return false;
  return keywords.some((kw) => hay.includes(kw));
}

export function buildEducationalImageSearchUrls(rawQuery: string, limit = 4) {
  const q = rawQuery.trim().slice(0, 120);
  const cleanedQuery = q.replace(/[,&/()+]+/g, ' ').replace(/\s+/g, ' ').trim();
  const relevanceKeywords = extractRelevanceKeywords(cleanedQuery || q);
  const simplifiedQuery = relevanceKeywords.slice(0, 2).join(' ');

  const makeWikiUrl = (searchStr: string) => {
    const wikiUrl = new URL('https://en.wikipedia.org/w/api.php');
    wikiUrl.searchParams.set('action', 'query');
    wikiUrl.searchParams.set('generator', 'search');
    wikiUrl.searchParams.set('gsrsearch', searchStr);
    wikiUrl.searchParams.set('gsrlimit', String(Math.min(8, limit + 4)));
    wikiUrl.searchParams.set('prop', 'pageimages|description');
    wikiUrl.searchParams.set('piprop', 'thumbnail');
    wikiUrl.searchParams.set('pithumbsize', '720');
    wikiUrl.searchParams.set('format', 'json');
    wikiUrl.searchParams.set('origin', '*');
    return wikiUrl.toString();
  };

  const commonsQuery = simplifiedQuery || cleanedQuery || q;
  const commonsUrl = new URL('https://commons.wikimedia.org/w/api.php');
  commonsUrl.searchParams.set('action', 'query');
  commonsUrl.searchParams.set('generator', 'search');
  commonsUrl.searchParams.set('gsrnamespace', '6');
  commonsUrl.searchParams.set('gsrsearch', `${commonsQuery} filetype:bitmap`);
  commonsUrl.searchParams.set('gsrlimit', String(limit + 3));
  commonsUrl.searchParams.set('prop', 'imageinfo');
  commonsUrl.searchParams.set('iiprop', 'url|mime');
  commonsUrl.searchParams.set('iiurlwidth', '720');
  commonsUrl.searchParams.set('format', 'json');
  commonsUrl.searchParams.set('origin', '*');

  return {
    cleanedQuery: cleanedQuery || q,
    simplifiedQuery,
    relevanceKeywords,
    primaryWikiUrl: makeWikiUrl(cleanedQuery || q),
    secondaryWikiUrl:
      simplifiedQuery && simplifiedQuery !== (cleanedQuery || q) ? makeWikiUrl(simplifiedQuery) : null,
    commonsUrl: commonsUrl.toString(),
  };
}

export function parseWikiImagesResponse(
  data: unknown,
  searchStr: string,
  relevanceKeywords: string[],
  limit = 4,
): SafeEducationalImage[] {
  const results: SafeEducationalImage[] = [];
  const typed = data as {
    query?: {
      pages?: Record<
        string,
        {
          index?: number;
          title?: string;
          description?: string;
          thumbnail?: { source?: string };
        }
      >;
    };
  };
  const pages = Object.values(typed?.query?.pages ?? {}).sort(
    (a, b) => (a.index ?? 99) - (b.index ?? 99),
  );
  for (const page of pages) {
    const src = page.thumbnail?.source;
    if (!src || !isAllowedWikimediaImageUrl(src)) continue;
    if (src.endsWith('.ogv') || src.endsWith('.webm')) continue;
    const title = (page.title || searchStr).slice(0, 100);
    if (UNSAFE_QUERY_RE.test(`${title} ${page.description || ''}`)) continue;
    if (!isRelevantEducationalImage(title, page.description, src, relevanceKeywords)) continue;
    if (results.some((r) => r.url === src)) continue;
    results.push({
      url: src,
      title,
      source: 'Wikipedia / Wikimedia Commons',
      caption: page.description ? page.description.slice(0, 160) : undefined,
    });
    if (results.length >= limit) break;
  }
  return results;
}

export function parseCommonsImagesResponse(
  data: unknown,
  fallbackQuery: string,
  relevanceKeywords: string[],
  limit = 4,
): SafeEducationalImage[] {
  const results: SafeEducationalImage[] = [];
  const typed = data as {
    query?: {
      pages?: Record<
        string,
        {
          title?: string;
          imageinfo?: Array<{ thumburl?: string; url?: string; mime?: string }>;
        }
      >;
    };
  };
  const pages = Object.values(typed?.query?.pages ?? {});
  for (const page of pages) {
    const info = page.imageinfo?.[0];
    const src = info?.thumburl || info?.url;
    if (!src || !isAllowedWikimediaImageUrl(src)) continue;
    if (info?.mime && !info.mime.startsWith('image/')) continue;
    const cleanTitle = (page.title || fallbackQuery)
      .replace(/^File:/i, '')
      .replace(/\.[a-zA-Z0-9]+$/, '')
      .replace(/_/g, ' ')
      .slice(0, 100);
    if (UNSAFE_QUERY_RE.test(cleanTitle)) continue;
    if (!isRelevantEducationalImage(cleanTitle, undefined, src, relevanceKeywords)) continue;
    if (results.some((r) => r.url === src)) continue;
    results.push({
      url: src,
      title: cleanTitle,
      source: 'Wikimedia Commons',
    });
    if (results.length >= limit) break;
  }
  return results;
}

export function buildEducationalResourceSearchUrls(rawQuery: string) {
  const q = rawQuery.trim().slice(0, 120);
  const wikiUrl = new URL('https://en.wikipedia.org/w/api.php');
  wikiUrl.searchParams.set('action', 'query');
  wikiUrl.searchParams.set('list', 'search');
  wikiUrl.searchParams.set('srsearch', q);
  wikiUrl.searchParams.set('srlimit', '3');
  wikiUrl.searchParams.set('format', 'json');
  wikiUrl.searchParams.set('origin', '*');

  const olUrl = new URL('https://openlibrary.org/search.json');
  olUrl.searchParams.set('q', q);
  olUrl.searchParams.set('limit', '3');
  olUrl.searchParams.set('fields', 'key,title,author_name,first_publish_year,subject');

  const oaUrl = new URL('https://api.openalex.org/works');
  oaUrl.searchParams.set('search', q);
  oaUrl.searchParams.set('per-page', '3');
  oaUrl.searchParams.set('filter', 'is_oa:true');

  const cleanTerm = q.split(/\s+/).slice(0, 2).join(' ').trim();
  const pubChemUrl =
    cleanTerm && cleanTerm.length >= 3
      ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(cleanTerm)}/property/MolecularFormula,MolecularWeight,IUPACName/JSON`
      : null;

  return {
    wikiUrl: wikiUrl.toString(),
    openLibraryUrl: olUrl.toString(),
    openAlexUrl: oaUrl.toString(),
    pubChemUrl,
    cleanTerm,
  };
}

export function parseWikiSearchResources(data: unknown): SafeEducationalResource[] {
  const out: SafeEducationalResource[] = [];
  const typed = data as {
    query?: { search?: Array<{ pageid: number; title: string; snippet: string }> };
  };
  for (const item of typed?.query?.search ?? []) {
    const cleanSnippet = item.snippet.replace(/<[^>]+>/g, '').trim();
    if (UNSAFE_QUERY_RE.test(`${item.title} ${cleanSnippet}`)) continue;
    out.push({
      id: `wiki_${item.pageid}`,
      title: item.title,
      snippet: cleanSnippet.slice(0, 220),
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`,
      source: 'Wikipedia',
      meta: 'Encyclopedia Article',
    });
  }
  return out;
}

export function parseOpenLibraryResources(data: unknown): SafeEducationalResource[] {
  const out: SafeEducationalResource[] = [];
  const typed = data as {
    docs?: Array<{
      key?: string;
      title?: string;
      author_name?: string[];
      first_publish_year?: number;
      subject?: string[];
    }>;
  };
  for (const doc of typed?.docs ?? []) {
    if (!doc.key || !doc.title) continue;
    if (UNSAFE_QUERY_RE.test(doc.title)) continue;
    const authors = doc.author_name?.slice(0, 2).join(', ') || 'Academic Textbook';
    const subj = doc.subject?.slice(0, 2).join(' · ') || 'Open Educational Book';
    out.push({
      id: `ol_${doc.key}`,
      title: doc.title.slice(0, 120),
      snippet: `${authors}${doc.first_publish_year ? ` (${doc.first_publish_year})` : ''} — ${subj}`,
      url: `https://openlibrary.org${doc.key}`,
      source: 'Open Library',
      meta: doc.first_publish_year ? String(doc.first_publish_year) : 'Reference Book',
    });
  }
  return out;
}

export function parseOpenAlexResources(data: unknown): SafeEducationalResource[] {
  const out: SafeEducationalResource[] = [];
  const typed = data as {
    results?: Array<{
      id?: string;
      title?: string;
      publication_year?: number;
      cited_by_count?: number;
      primary_location?: { landing_page_url?: string; source?: { display_name?: string } };
    }>;
  };
  for (const work of typed?.results ?? []) {
    if (!work.title || UNSAFE_QUERY_RE.test(work.title)) continue;
    const landingUrl = work.primary_location?.landing_page_url || work.id;
    if (!landingUrl || !landingUrl.startsWith('https://')) continue;
    const journal = work.primary_location?.source?.display_name || 'Open Access Paper';
    out.push({
      id: `oa_${work.id?.split('/').pop() || Math.random()}`,
      title: work.title.slice(0, 130),
      snippet: `${journal}${work.publication_year ? ` · ${work.publication_year}` : ''}${typeof work.cited_by_count === 'number' ? ` · ${work.cited_by_count} citations` : ''}`,
      url: landingUrl,
      source: 'OpenAlex',
      meta: 'Open Research',
    });
  }
  return out;
}

export function parsePubChemResources(data: unknown, cleanTerm: string): SafeEducationalResource[] {
  const typed = data as {
    PropertyTable?: {
      Properties?: Array<{
        CID?: number;
        MolecularFormula?: string;
        MolecularWeight?: string | number;
        IUPACName?: string;
      }>;
    };
  };
  const p = typed?.PropertyTable?.Properties?.[0];
  if (!p?.CID) return [];
  return [
    {
      id: `pc_${p.CID}`,
      title: `${cleanTerm} (${p.MolecularFormula || 'Compound'})`,
      snippet: `IUPAC: ${p.IUPACName || cleanTerm} · Molar Mass: ${p.MolecularWeight || '?'} g/mol`,
      url: `https://pubchem.ncbi.nlm.nih.gov/compound/${p.CID}`,
      source: 'PubChem',
      meta: 'Chemistry Data',
    },
  ];
}
