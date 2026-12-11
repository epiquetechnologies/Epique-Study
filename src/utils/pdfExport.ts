import { jsPDF } from 'jspdf';
import type { StudyMessage } from '../types/study';
import { stripLatexToReadableText } from './latexUtils';
import { registerLoraPdfFont } from './loraPdfFont';
import { saveFileCrossPlatform } from './mobileServices';
import { isNativeAndroid } from './api';

export function markdownToPlainPdfText(md: string): string {
  return stripLatexToReadableText(md);
}

function drawEpiqueCrest(doc: jsPDF, x: number, y: number) {
  doc.setFillColor(20, 20, 22);
  doc.roundedRect(x, y, 24, 24, 6, 6, 'F');
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(1.3);
  doc.line(x + 12, y + 6, x + 12, y + 18);
  doc.line(x + 5, y + 7, x + 12, y + 9);
  doc.line(x + 19, y + 7, x + 12, y + 9);
  doc.line(x + 5, y + 16, x + 12, y + 18);
  doc.line(x + 19, y + 16, x + 12, y + 18);
  doc.line(x + 5, y + 7, x + 5, y + 16);
  doc.line(x + 19, y + 7, x + 19, y + 16);
}

function formatWidgetSummaryForPdf(msg: StudyMessage): string[] {
  if (!msg.widgets || msg.widgets.length === 0) return [];
  const lines: string[] = [];
  for (const w of msg.widgets) {
    if (w.kind === 'multiple_choice') {
      lines.push(`[Quiz] ${stripLatexToReadableText(w.question)}`);
      w.options.forEach((opt, i) => {
        lines.push(`   ${String.fromCharCode(65 + i)}. ${stripLatexToReadableText(opt)}`);
      });
      lines.push(
        `   Answer: ${String.fromCharCode(65 + w.correctIndex)} - ${stripLatexToReadableText(w.explanation)}`,
      );
    } else if (w.kind === 'select_blank') {
      const assembled = w.promptParts
        .map((p, i) =>
          i < w.blanks.length
            ? `${stripLatexToReadableText(p)} [${stripLatexToReadableText(w.blanks[i].correctOption)}]`
            : stripLatexToReadableText(p),
        )
        .join(' ');
      lines.push(`[Fill-In] ${assembled}`);
    } else if (w.kind === 'sort_order') {
      lines.push(`[Sequence] ${stripLatexToReadableText(w.instruction)}`);
      w.correctItems.forEach((item, i) => {
        lines.push(`   ${i + 1}. ${stripLatexToReadableText(item)}`);
      });
    } else if (w.kind === 'structured_breakdown') {
      lines.push(`[Structured Question] ${stripLatexToReadableText(w.title)}`);
      w.steps.forEach((st) => {
        lines.push(`   ${st.label} ${stripLatexToReadableText(st.prompt)}`);
        lines.push(`   Mark Scheme: ${stripLatexToReadableText(st.answer)}`);
      });
    } else if (w.kind === 'code_runner') {
      lines.push(`[Code Lab - ${w.language.toUpperCase()}] ${stripLatexToReadableText(w.title)}`);
      lines.push(w.code);
      if (w.expectedOutput) {
        lines.push(`Output: ${stripLatexToReadableText(w.expectedOutput)}`);
      }
    } else if (w.kind === 'custom_widget') {
      lines.push(`[Study Card - ${w.mode.toUpperCase()}] ${stripLatexToReadableText(w.title)}`);
      for (const item of w.items) {
        lines.push(`   * ${stripLatexToReadableText(item.label)}: ${stripLatexToReadableText(item.detail)}`);
        if (item.formula) {
          lines.push(`     Formula: ${stripLatexToReadableText(item.formula)}`);
        }
      }
      if (w.takeaway) {
        lines.push(`   Key Takeaway: ${stripLatexToReadableText(w.takeaway)}`);
      }
    } else if (w.kind === 'dynamic_ui') {
      lines.push(`[Interactive Module] ${stripLatexToReadableText(w.title)}`);
      if (w.subtitle) {
        lines.push(`   ${stripLatexToReadableText(w.subtitle)}`);
      }
    }
  }
  return lines;
}

function applyEpiqueWatermarkAndFooters(doc: jsPDF, subject: string, fontFamily: string) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    // Translucent diagonal Epique Study Studio watermark across each page
    doc.saveGraphicsState();
    const gState = doc.GState({ opacity: 0.055 });
    doc.setGState(gState);
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(38);
    doc.setTextColor(20, 20, 24);
    doc.text('EPIQUE STUDY STUDIO', pageWidth / 2, pageHeight / 2 + 40, {
      align: 'center',
      angle: 36,
    });
    doc.restoreGraphicsState();

    // Signature Footer Bar on every page
    doc.setDrawColor(230, 230, 236);
    doc.setLineWidth(0.7);
    doc.line(margin, pageHeight - 36, pageWidth - margin, pageHeight - 36);

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(55, 55, 65);
    doc.text('Epique Study Studio', margin, pageHeight - 22);

    doc.setFont(fontFamily, 'normal');
    doc.setTextColor(120, 120, 130);
    doc.text(` · Epique Technologies · Verified ${subject} Notes`, margin + 84, pageHeight - 22);

    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 22, {
      align: 'right',
    });
  }
}

export async function exportStudyToPdf(params: {
  title: string;
  subject: string;
  messages: StudyMessage[];
  whiteboardDataUrl?: string | null;
}): Promise<void> {
  const { title, subject, messages, whiteboardDataUrl } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const fontFamily = await registerLoraPdfFont(doc);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 54;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = margin;
    }
  };

  // Editorial Brand Header with Epique Study Studio Crest
  drawEpiqueCrest(doc, margin, y - 4);
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(17);
  doc.setTextColor(20, 20, 22);
  const safeTitle = stripLatexToReadableText(title || 'Epique Study Studio Session');
  const titleLines = doc.splitTextToSize(safeTitle, contentWidth - 34) as string[];
  doc.text(titleLines, margin + 34, y + 8);
  y += Math.max(26, titleLines.length * 21) + 4;

  doc.setFont(fontFamily, 'italic');
  doc.setFontSize(9.5);
  doc.setTextColor(100, 100, 110);
  doc.text(
    `Epique Study Studio  ·  ${stripLatexToReadableText(subject)}  ·  ${new Date().toLocaleDateString()}`,
    margin,
    y,
  );
  y += 12;

  doc.setDrawColor(225, 225, 232);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  if (whiteboardDataUrl && whiteboardDataUrl.startsWith('data:image/png')) {
    const imgWidth = contentWidth;
    const imgHeight = (imgWidth * 520) / 800;
    ensureSpace(imgHeight + 28);
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(10);
    doc.setTextColor(60, 60, 70);
    doc.text('Whiteboard Illustration', margin, y);
    y += 10;
    doc.addImage(whiteboardDataUrl, 'PNG', margin, y, imgWidth, imgHeight);
    y += imgHeight + 22;
  }

  for (const msg of messages) {
    ensureSpace(44);
    const speaker = msg.role === 'user' ? 'Student' : 'Epique Study Studio Tutor';
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(10);
    doc.setTextColor(
      msg.role === 'user' ? 37 : 20,
      msg.role === 'user' ? 99 : 20,
      msg.role === 'user' ? 235 : 22,
    );
    doc.text(speaker, margin, y);
    y += 14;

    const cleanBody = markdownToPlainPdfText(msg.content);
    const bodyLines = doc.splitTextToSize(cleanBody, contentWidth) as string[];
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(32, 32, 36);

    for (const line of bodyLines) {
      ensureSpace(16);
      doc.text(line, margin, y);
      y += 15;
    }

    const widgetLines = formatWidgetSummaryForPdf(msg);
    if (widgetLines.length > 0) {
      y += 4;
      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(55, 55, 65);
      for (const rawWLine of widgetLines) {
        const wrapped = doc.splitTextToSize(rawWLine, contentWidth - 12) as string[];
        for (const wl of wrapped) {
          ensureSpace(14);
          doc.text(wl, margin + 8, y);
          y += 13;
        }
      }
    }

    if (msg.keywords && msg.keywords.length > 0) {
      ensureSpace(26);
      y += 4;
      doc.setFont(fontFamily, 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(80, 80, 90);
      doc.text('Key Terms:', margin, y);
      y += 13;
      doc.setFont(fontFamily, 'normal');
      for (const kw of msg.keywords) {
        const kwText = `* ${stripLatexToReadableText(kw.term)}: ${stripLatexToReadableText(kw.definition)}`;
        const kwLines = doc.splitTextToSize(kwText, contentWidth - 10) as string[];
        for (const kl of kwLines) {
          ensureSpace(14);
          doc.text(kl, margin + 8, y);
          y += 13;
        }
      }
    }
    y += 14;
  }

  // Closing Signature Block
  ensureSpace(58);
  y += 6;
  doc.setDrawColor(215, 215, 224);
  doc.line(margin, y, margin + 210, y);
  y += 14;
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(20, 20, 24);
  doc.text('Epique Study Studio · Epique Technologies', margin, y);
  doc.setFont(fontFamily, 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(110, 110, 120);
  doc.text(
    'Generated by Epique Study Studio · Interactive AI Whiteboard & Syllabus Studio',
    margin,
    y + 13,
  );

  applyEpiqueWatermarkAndFooters(doc, stripLatexToReadableText(subject), fontFamily);

  const safeSlug = (title || 'epique-study-studio-notes')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 64);
  const fileName = `${safeSlug || 'epique-study-studio'}.pdf`;
  if (isNativeAndroid()) {
    const dataUri = doc.output('datauristring');
    if (saveFileCrossPlatform({ fileName, mimeType: 'application/pdf', dataUrlOrBase64: dataUri })) {
      return;
    }
  }
  doc.save(fileName);
}

export async function shareStudySession(params: {
  title: string;
  subject: string;
  messages: StudyMessage[];
}): Promise<'shared' | 'copied' | 'failed'> {
  const { title, subject, messages } = params;
  const excerpt = messages
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'Q' : 'Epique'}: ${markdownToPlainPdfText(m.content)}`)
    .join('\n\n')
    .slice(0, 2400);

  const shareText = `${title} (${subject}) — Epique Study Studio\n\n${excerpt}`;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({
        title: `${title} — Epique Study Studio`,
        text: shareText,
      });
      return 'shared';
    }
  } catch {
    // Fall back to clipboard
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(shareText);
      return 'copied';
    }
  } catch {
    return 'failed';
  }
  return 'failed';
}
