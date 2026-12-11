import { jsPDF } from 'jspdf';
import { registerLoraPdfFont } from './loraPdfFont';
import { saveFileCrossPlatform } from './mobileServices';
import { isNativeAndroid } from './api';

interface DocSection {
  number: string;
  title: string;
  lead: string;
  paragraphs: string[];
  bullets?: string[];
  callout?: { title: string; body: string };
}

const DOCUMENTATION_SECTIONS: DocSection[] = [
  {
    number: '01',
    title: 'Executive Overview & Philosophy',
    lead: 'Built by Epique Technologies to give every learner an interactive, visually rigorous AI study studio with zero configuration friction.',
    paragraphs: [
      'Epique Study Studio pairs structured multi-turn AI tutoring with a live interactive SVG whiteboard, programmable learning modules, offline syllabus lessons, and spaced-repetition analytics in a calm editorial interface.',
      'Unlike plain text chatbots, Epique Study Studio invokes visual geometry, LaTeX typesetting, syntax-highlighted code labs, and exam-board feedback selectively when a concept gains genuine clarity. Students begin studying immediately with no third-party API key setup required.',
    ],
    bullets: [
      'Developer & Publisher: Epique Technologies (epiquetechnologies@gmail.com)',
      'Senior Developer & Technical Lead: Leon (+263 78 061 9021 on WhatsApp)',
      'Supported Syllabi: ZIMSEC O/A-Level, Cambridge IGCSE, IB Diploma, and General Academic',
      'Zero-Key Experience: Server-side API routing protects credentials while guaranteeing instant startup',
    ],
  },
  {
    number: '02',
    title: 'Multi-Provider AI Routing & Spike Protection',
    lead: 'Automatic failover across Gemini models and backup inference providers prevents 503 capacity interruptions.',
    paragraphs: [
      'Server endpoints manage a primary and fallback pool of Gemini models (3.5 Flash, 3.5 Flash-Lite, 3.6 Flash, 4 Hydrogen, and 3.1 Flash-Lite) alongside dual API key rotation, Groq Llama-3.3-70B backup, OpenRouter routing, and an offline ZIMSEC/IGCSE syllabus rescue synthesizer.',
      'If a primary model spikes with HTTP 503 or timeout congestion, Epique Study Studio places that model in an adaptive cooldown window and retries seamlessly against the next healthy provider. Users can tune routing strategy in Settings between Adaptive, Stable, and Fast modes.',
    ],
    bullets: [
      'Explanation Style Slider (0%-100%): Blends Everyday Friendly plain English with Formal Examination phrasing',
      'Waitlist Auto-Retry Queue: Smooth countdown and instant manual retry when global free-tier limits crest',
      'Multimodal Input: Accepts uploaded PDFs, plain-text notes, and images alongside conversational prompts',
    ],
  },
  {
    number: '03',
    title: 'Layered SVG Interactive Whiteboard & Selection Q&A',
    lead: 'High-craft diagrams composed in four progressive layers with direct region selection for follow-up questioning.',
    paragraphs: [
      'Every whiteboard illustration is generated on a clean 800x520 coordinate system using a four-layer drawing blueprint: calibrated axes or anatomy silhouette frames first, multi-point parametric curves and smooth cubic-Bezier paths second, directional force vectors and callout markers third, and collision-free labels last.',
      'Learners can toggle between the AI Tutor vector diagram, handwritten pen/eraser annotations, laser pointer emphasis, grid overlays, and PNG whiteboard export. Dragging the Select Region tool over any part of the board opens a contextual quick-question bar right inside the studio.',
    ],
    bullets: [
      'Direct Region Q&A: Lasso or box-select any diagram detail to ask targeted questions about that specific coordinate region',
      'Vision Snapshot Feedback: Attach annotated whiteboard sketches back to the AI Tutor for step-by-step correction',
      'Replay & Animation: Step-by-step path reconstruction helps visual learners trace graphs and biological processes clearly',
    ],
  },
  {
    number: '04',
    title: 'Programmable Dynamic UI Modules, Widgets & Code Lab',
    lead: 'The AI constructs interactive sliders, calculators, quizzes, and live runnable code labs inside the chat flow.',
    paragraphs: [
      'In addition to standard Multiple-Choice, Fill-in-Blank, Sort-Order, and Structured Exam Mark-Scheme cards, the AI can emit programmatic dynamic_ui modules featuring theme-matched sliders, toggles, choices, live safe mathematical evaluators, and conditional callback triggers.',
      'When learners interact with a module or trigger a callback condition, live UI state payloads can route back into the conversation so the tutor reacts dynamically to parameter shifts. Code snippets render with language-aware syntax highlighting and an integrated safe JS execution sandbox.',
    ],
    bullets: [
      'Safe Expression Evaluator: Evaluates custom mathematical formulas safely without unsafe dynamic eval execution',
      'Syntax-Highlighted Code Blocks: Supports line numbers, copy actions, and interactive browser output console checks',
      'Theme-Matched Styling: Custom study cards automatically adapt between Light Paper and Obsidian Dark palettes',
    ],
  },
  {
    number: '05',
    title: 'LaTeX Typesetting, Note Highlighting & Undo Workflow',
    lead: 'Readable mathematics formatting paired with multi-color excerpt highlighting and one-click undo.',
    paragraphs: [
      'Inline ($...$) and block ($$...$$) LaTeX equations render cleanly via KaTeX with tuned spacing and parenthesis preservation so bracketed matrices, vectors, and domain intervals never collapse or strip surrounding words.',
      'Selecting any passage in a tutor explanation summons a compact highlighter bar (Amber, Cobalt, Emerald, Ink). Every highlight saves immediately to local IndexedDB and cloud Firestore, with an instant toast Undo action plus management tools in the Profile tab.',
    ],
  },
  {
    number: '06',
    title: 'Profile Analytics, Minimalist Trajectory & Offline Storage',
    lead: 'Calm monochrome XP velocity, streak consistency, and spaced-repetition decay tracking without arbitrary grading denominators.',
    paragraphs: [
      'The Profile view removes artificial percentage mastery denominators. Instead, learners track cumulative XP, daily focus streak consistency in a monochrome 7-day cadence strip, and total focused study minutes using tabular geometric digits.',
      'A smooth cubic-Bezier spline graph plots recent daily study activity without visual clutter or data dots, complemented by cognitive Ebbinghaus retention review cards showing optimal review windows per course.',
    ],
    bullets: [
      'Offline-First Architecture: Courses, chat histories, highlights, and whiteboard PNG snapshots persist in browser IndexedDB',
      'Cloud Sync: Signing in with Google links local progress seamlessly to Firestore security-validated user collections',
      'Daily Study Reminders: Configurable browser notifications and subtle in-app study banners protect daily streaks',
    ],
  },
  {
    number: '07',
    title: 'Beta Access Licensing, 5-Minute Guest Preview & APK Packaging',
    lead: 'Protected single-use beta activation, fair-use free-tier rate limiting, and progressive web installation across mobile and Android.',
    paragraphs: [
      'During Beta distribution, first-time users activate the workspace with one of 50 single-use license codes (format EPQ-XXXX-XXXX) verified server-side against cryptographic SHA-256 hashes. Guests receive a 5-minute full-studio preview before Google Sign-In is enforced to prevent quota abuse.',
      'Epique Study Studio ships as an installable Progressive Web App with offline workbox caching and Capacitor / Trusted Web Activity (TWA) configuration ready for Android APK packaging.',
    ],
    callout: {
      title: 'Android APK Packaging Commands',
      body: 'Install Bubblewrap CLI (npm i -g @bubblewrap/cli) or Capacitor Android tools in an environment with JDK 17+ and Android SDK, point to the production URL, run "npx @bubblewrap/cli init --manifest https://<your-domain>/manifest.webmanifest" and "npx @bubblewrap/cli build" to sign your release app-release.apk.',
    },
  },
];

export async function exportAppDocumentationPdf(): Promise<void> {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const fontFamily = await registerLoraPdfFont(doc);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 58;
  let y = 56;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = 54;
    }
  };

  // Cover Title Block
  doc.setFillColor(20, 20, 22);
  doc.roundedRect(margin, y, 28, 28, 7, 7, 'F');
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(1.4);
  doc.line(margin + 14, y + 7, margin + 14, y + 21);
  doc.line(margin + 6, y + 8, margin + 14, y + 10.5);
  doc.line(margin + 22, y + 8, margin + 14, y + 10.5);
  doc.line(margin + 6, y + 19, margin + 14, y + 21);
  doc.line(margin + 22, y + 19, margin + 14, y + 21);
  doc.line(margin + 6, y + 8, margin + 6, y + 19);
  doc.line(margin + 22, y + 8, margin + 22, y + 19);

  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(10);
  doc.setTextColor(95, 95, 105);
  doc.text('EPIQUE TECHNOLOGIES · PRODUCT & TECHNICAL REFERENCE', margin + 38, y + 10);

  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(22);
  doc.setTextColor(18, 18, 22);
  doc.text('Epique Study Studio', margin + 38, y + 28);
  y += 48;

  doc.setFont(fontFamily, 'italic');
  doc.setFontSize(11);
  doc.setTextColor(75, 75, 85);
  const subtitleLines = doc.splitTextToSize(
    'Complete Architecture, Interactive Whiteboard, Syllabus Engine, Beta Licensing & Support Documentation',
    contentWidth,
  ) as string[];
  doc.text(subtitleLines, margin, y);
  y += subtitleLines.length * 15 + 10;

  // Credentials & Support Card
  doc.setFillColor(246, 246, 248);
  doc.setDrawColor(224, 224, 232);
  doc.roundedRect(margin, y, contentWidth, 64, 10, 10, 'FD');

  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(10);
  doc.setTextColor(20, 20, 24);
  doc.text('Developer & Support Contacts', margin + 14, y + 19);

  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(55, 55, 65);
  doc.text('Organization: Epique Technologies   ·   Email: epiquetechnologies@gmail.com', margin + 14, y + 35);
  doc.text('Senior Developer: Leon   ·   WhatsApp Direct: +263 78 061 9021 (https://wa.me/263780619021)', margin + 14, y + 50);
  y += 84;

  // Table of Contents Summary
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(20, 20, 24);
  doc.text('Table of Contents', margin, y);
  y += 16;

  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(9.5);
  for (const sec of DOCUMENTATION_SECTIONS) {
    doc.setTextColor(40, 40, 48);
    doc.text(`${sec.number}.  ${sec.title}`, margin + 8, y);
    y += 14;
  }
  y += 12;

  doc.setDrawColor(218, 218, 226);
  doc.line(margin, y, pageWidth - margin, y);
  y += 22;

  // Sections
  for (const sec of DOCUMENTATION_SECTIONS) {
    ensureSpace(88);

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(9);
    doc.setTextColor(105, 105, 118);
    doc.text(`SECTION ${sec.number}`, margin, y);
    y += 14;

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(14);
    doc.setTextColor(18, 18, 22);
    const titleLines = doc.splitTextToSize(sec.title, contentWidth) as string[];
    doc.text(titleLines, margin, y);
    y += titleLines.length * 18 + 2;

    doc.setFont(fontFamily, 'italic');
    doc.setFontSize(10.5);
    doc.setTextColor(65, 65, 76);
    const leadLines = doc.splitTextToSize(sec.lead, contentWidth) as string[];
    for (const line of leadLines) {
      ensureSpace(16);
      doc.text(line, margin, y);
      y += 14;
    }
    y += 6;

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(10.2);
    doc.setTextColor(32, 32, 38);
    for (const para of sec.paragraphs) {
      const pLines = doc.splitTextToSize(para, contentWidth) as string[];
      for (const pl of pLines) {
        ensureSpace(16);
        doc.text(pl, margin, y);
        y += 15;
      }
      y += 6;
    }

    if (sec.bullets && sec.bullets.length > 0) {
      for (const b of sec.bullets) {
        const bLines = doc.splitTextToSize(`•  ${b}`, contentWidth - 14) as string[];
        for (const bl of bLines) {
          ensureSpace(15);
          doc.text(bl, margin + 10, y);
          y += 14;
        }
        y += 2;
      }
      y += 6;
    }

    if (sec.callout) {
      const cLines = doc.splitTextToSize(sec.callout.body, contentWidth - 24) as string[];
      const boxHeight = cLines.length * 14 + 34;
      ensureSpace(boxHeight + 10);
      doc.setFillColor(246, 246, 248);
      doc.setDrawColor(210, 210, 220);
      doc.roundedRect(margin, y, contentWidth, boxHeight, 8, 8, 'FD');

      doc.setFont(fontFamily, 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(20, 20, 24);
      doc.text(sec.callout.title, margin + 12, y + 17);

      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(9);
      doc.setTextColor(52, 52, 62);
      let cy = y + 32;
      for (const cl of cLines) {
        doc.text(cl, margin + 12, cy);
        cy += 13;
      }
      y += boxHeight + 12;
    }

    y += 10;
  }

  // Footers & subtle page numbers in Lora
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(228, 228, 234);
    doc.setLineWidth(0.6);
    doc.line(margin, pageHeight - 38, pageWidth - margin, pageHeight - 38);

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(45, 45, 52);
    doc.text('Epique Study Studio Documentation', margin, pageHeight - 23);

    doc.setFont(fontFamily, 'normal');
    doc.setTextColor(110, 110, 120);
    doc.text(
      ` · Developed by Epique Technologies · Page ${p} of ${totalPages}`,
      margin + 142,
      pageHeight - 23,
    );
  }

  const fileName = 'Epique_Study_Studio_Documentation.pdf';
  if (isNativeAndroid()) {
    const dataUri = doc.output('datauristring');
    if (saveFileCrossPlatform({ fileName, mimeType: 'application/pdf', dataUrlOrBase64: dataUri })) {
      return;
    }
  }
  doc.save(fileName);
}
