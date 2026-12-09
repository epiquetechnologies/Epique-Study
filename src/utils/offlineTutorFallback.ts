import type { Course, DiagramSpec, KeywordDefinition, StudyWidget } from '../types/study';
import { pickFallbackPresetForPrompt } from './diagramEngine';

export interface OfflineTutorFallbackResult {
  sessionTitle: string;
  detectedSubject: string;
  replyMarkdown: string;
  diagram?: DiagramSpec;
  keywords: KeywordDefinition[];
  widgets: StudyWidget[];
  matchedCourseTitle?: string;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'what',
  'when',
  'where',
  'which',
  'how',
  'why',
  'explain',
  'tell',
  'about',
  'solve',
  'draw',
  'show',
  'make',
  'into',
  'please',
  'help',
  'does',
  'they',
  'them',
  'have',
  'your',
]);

function extractSearchTerms(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

/**
 * Matches a user prompt against Epique Study's built-in interactive ZIMSEC courses,
 * subtopics, and SVG preset diagrams so students can keep studying smoothly whenever
 * Gemini servers experience temporary 503 traffic spikes.
 */
export function buildOfflineTutorFallback(
  prompt: string,
  subjectHint: string,
  courses: Course[],
): OfflineTutorFallbackResult {
  const terms = extractSearchTerms(`${subjectHint} ${prompt}`);
  const presetDiagram = pickFallbackPresetForPrompt(prompt, subjectHint);

  let bestScore = 0;
  let bestCourse: Course | null = null;
  let bestSubtopicTitle: string | null = null;
  let bestContent = '';
  let bestDiagram: DiagramSpec | undefined = presetDiagram ?? undefined;
  let bestKeywords: KeywordDefinition[] = [];
  let bestWidgets: StudyWidget[] = [];

  for (const c of courses) {
    let courseBaseScore = 0;
    const courseBlob = `${c.subject} ${c.title} ${c.summary}`.toLowerCase();
    if (subjectHint && subjectHint !== 'Auto' && c.subject.toLowerCase() === subjectHint.toLowerCase()) {
      courseBaseScore += 2;
    }
    for (const term of terms) {
      if (courseBlob.includes(term)) courseBaseScore += 4;
    }

    if (c.subtopicLessons && c.subtopicLessons.length > 0) {
      for (const sub of c.subtopicLessons) {
        let subScore = courseBaseScore;
        const subBlob = `${sub.title} ${sub.content.slice(0, 600)}`.toLowerCase();
        for (const term of terms) {
          if (sub.title.toLowerCase().includes(term)) subScore += 6;
          else if (subBlob.includes(term)) subScore += 2;
        }
        if (subScore > bestScore) {
          bestScore = subScore;
          bestCourse = c;
          bestSubtopicTitle = sub.title;
          bestContent = sub.content;
          bestDiagram = sub.diagram ?? presetDiagram ?? undefined;
          bestKeywords = sub.keywords ?? [];
          bestWidgets = sub.widgets ?? [];
        }
      }
    } else if (courseBaseScore > bestScore) {
      bestScore = courseBaseScore;
      bestCourse = c;
      bestSubtopicTitle = c.title;
      bestContent = `### ${c.title}\n\n${c.summary}`;
      bestDiagram = presetDiagram ?? undefined;
      bestKeywords = [];
      bestWidgets = [];
    }
  }

  if (bestCourse && bestScore >= 4 && bestContent) {
    const headerNote =
      '> **Offline Syllabus Rescue Mode** — Live AI servers are temporarily at capacity, so Epique Study loaded this verified interactive syllabus lesson for you.\n\n';
    return {
      sessionTitle: bestSubtopicTitle || bestCourse.title,
      detectedSubject: bestCourse.subject,
      replyMarkdown: `${headerNote}${bestContent}`,
      diagram: bestDiagram,
      keywords: bestKeywords,
      widgets: bestWidgets,
      matchedCourseTitle: bestCourse.title,
    };
  }

  const resolvedSubject =
    subjectHint && subjectHint !== 'Auto' ? subjectHint : 'Mathematics';

  return {
    sessionTitle: prompt.trim().slice(0, 48) || `${resolvedSubject} Study Guide`,
    detectedSubject: resolvedSubject,
    replyMarkdown: [
      '> **Offline Study Fallback** — Gemini servers are currently experiencing a high-demand spike (`503`). Your prompt has been saved cleanly; tap **Retry Live AI** anytime once the queue clears.',
      '',
      bestDiagram
        ? `Meanwhile, we opened an interactive **${bestDiagram.title}** diagram on the Whiteboard so you can explore step by step.`
        : `You can also browse any of the **${courses.length} offline textbook topics** from Home or tap the **Globe** button to inspect Wikipedia, Open Library, OpenAlex, and PubChem references immediately without waiting.`,
    ].join('\n'),
    diagram: bestDiagram,
    keywords: [],
    widgets: [],
  };
}
