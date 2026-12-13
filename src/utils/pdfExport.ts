import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import katex from 'katex';
import type { StudyMessage } from '../types/study';
import { normalizeLatexDelimiters, stripLatexToReadableText } from './latexUtils';
import { registerLoraPdfFont } from './loraPdfFont';
import { saveFileCrossPlatform } from './mobileServices';
import { isNativeAndroid } from './api';

export function markdownToPlainPdfText(md: string): string {
  return stripLatexToReadableText(md);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineLatexHtml(text: string): string {
  if (!text) return '';
  const mathTokens: string[] = [];

  // 1. Protect fenced/inline code spans first so dollar signs inside code stay literal
  const codeTokens: string[] = [];
  let working = text.replace(/`([^`\n]+)`/g, (_m, code: string) => {
    const idx = codeTokens.length;
    codeTokens.push(
      `<code style="font-family:'JetBrains Mono',monospace;font-size:12px;background:#ECECF1;color:#141416;padding:1.5px 5px;border-radius:5px;">${escapeHtml(
        code,
      )}</code>`,
    );
    return `\u0000CODE_${idx}\u0000`;
  });

  // 2. Render inline math $...$
  working = working.replace(/(^|[^\\])\$([^$\n]+?)\$/g, (full, prefix: string, expr: string) => {
    const trimmed = expr.trim();
    if (!trimmed) return full;
    // Skip genuine prices like $5 or $12.50 without math operators
    if (/^\d[\d,]*(?:\.\d+)?(?:\s+[a-zA-Z]+)*$/i.test(trimmed) && !/[\\^_=+*/{}()]/.test(trimmed)) {
      return full;
    }
    const idx = mathTokens.length;
    try {
      const rendered = katex.renderToString(trimmed, {
        displayMode: false,
        throwOnError: false,
        strict: false,
      });
      mathTokens.push(`<span class="pdf-katex-inline">${rendered}</span>`);
    } catch {
      mathTokens.push(escapeHtml(trimmed));
    }
    return `${prefix}\u0000MATH_${idx}\u0000`;
  });

  // 3. Escape prose & format bold / italic / links
  let escaped = escapeHtml(working);
  escaped = escaped.replace(
    /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g,
    '<span style="text-decoration:underline;text-decoration-color:#A1A1AA;">$1</span>',
  );
  escaped = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong style="font-weight:700;color:#111114;">$1</strong>');
  escaped = escaped.replace(/\*([^*]+)\*/g, '<em style="font-style:italic;">$1</em>');

  // 4. Restore math & code tokens
  escaped = escaped.replace(/\u0000MATH_(\d+)\u0000/g, (_m, idx: string) => mathTokens[Number(idx)] ?? '');
  escaped = escaped.replace(/\u0000CODE_(\d+)\u0000/g, (_m, idx: string) => codeTokens[Number(idx)] ?? '');
  return escaped;
}

function renderMarkdownWithKatexToHtml(rawContent: string): string {
  const normalized = normalizeLatexDelimiters(rawContent || '');
  if (!normalized) return '';

  // Split around fenced code blocks and $$...$$ display math blocks
  const blockRe = /(```[\s\S]*?```|\$\$[\s\S]*?\$\$)/g;
  const segments = normalized.split(blockRe);
  const htmlChunks: string[] = [];

  for (const seg of segments) {
    if (!seg) continue;

    if (seg.startsWith('```') && seg.endsWith('```')) {
      const inner = seg.slice(3, -3);
      const newlineIdx = inner.indexOf('\n');
      const lang = newlineIdx !== -1 ? inner.slice(0, newlineIdx).trim() : '';
      const codeBody = (newlineIdx !== -1 ? inner.slice(newlineIdx + 1) : inner).replace(/\n$/, '');
      htmlChunks.push(
        `<div data-pdf-block="1" style="margin:10px 0;border-radius:12px;background:#141418;color:#F4F4F6;overflow:hidden;">` +
          (lang
            ? `<div style="padding:5px 12px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#9CA3AF;background:#1B1C22;border-bottom:1px solid rgba(255,255,255,0.08);">${escapeHtml(
                lang,
              )}</div>`
            : '') +
          `<pre style="margin:0;padding:11px 13px;font-family:'JetBrains Mono',monospace;font-size:11.5px;line-height:1.55;white-space:pre-wrap;word-break:break-word;color:#F4F4F6;">${escapeHtml(
            codeBody,
          )}</pre>` +
          `</div>`,
      );
      continue;
    }

    if (seg.startsWith('$$') && seg.endsWith('$$')) {
      const expr = seg.slice(2, -2).trim();
      let rendered = escapeHtml(expr);
      try {
        rendered = katex.renderToString(expr, {
          displayMode: true,
          throwOnError: false,
          strict: false,
        });
      } catch {
        // keep plain escaped fallback
      }
      htmlChunks.push(
        `<div data-pdf-block="1" style="margin:10px 0;padding:10px 14px;border-radius:12px;background:#EFEFF4;border:1px solid #E3E3EA;overflow-x:auto;text-align:center;">${rendered}</div>`,
      );
      continue;
    }

    // Standard markdown prose lines
    const lines = seg.split('\n');
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Markdown table
      if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim())) {
        const tableLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          tableLines.push(lines[i].trim());
          i++;
        }
        const parseCells = (row: string) =>
          row
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((c) => c.trim());
        const headers = parseCells(tableLines[0]);
        const bodyRows = tableLines.slice(2).map(parseCells);
        htmlChunks.push(
          `<table data-pdf-block="1" style="width:100%;border-collapse:collapse;margin:10px 0;font-size:12px;">` +
            `<thead><tr>${headers
              .map(
                (h) =>
                  `<th style="text-align:left;padding:6px 8px;border-bottom:1.5px solid #D4D4DC;font-weight:700;color:#141416;">${renderInlineLatexHtml(
                    h,
                  )}</th>`,
              )
              .join('')}</tr></thead>` +
            `<tbody>${bodyRows
              .map(
                (cols) =>
                  `<tr>${cols
                    .map(
                      (c) =>
                        `<td style="padding:6px 8px;border-bottom:1px solid #EAEAEF;color:#27272A;">${renderInlineLatexHtml(
                          c,
                        )}</td>`,
                    )
                    .join('')}</tr>`,
              )
              .join('')}</tbody></table>`,
        );
        continue;
      }

      // Headings
      const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        const level = hMatch[1].length;
        const size = level === 1 ? 16 : level === 2 ? 15 : 14;
        htmlChunks.push(
          `<div data-pdf-block="1" style="margin:11px 0 4px 0;font-size:${size}px;font-weight:700;line-height:1.35;color:#111114;letter-spacing:-0.015em;">${renderInlineLatexHtml(
            hMatch[2],
          )}</div>`,
        );
        i++;
        continue;
      }

      // Blockquote
      if (trimmed.startsWith('>')) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        htmlChunks.push(
          `<blockquote data-pdf-block="1" style="margin:8px 0;padding:4px 0 4px 12px;border-left:2.5px solid #C8C8D2;color:#52525B;font-size:13px;line-height:1.6;">${renderInlineLatexHtml(
            quoteLines.join(' '),
          )}</blockquote>`,
        );
        continue;
      }

      // Unordered list
      if (/^[-*+]\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
          i++;
        }
        htmlChunks.push(
          `<ul style="margin:6px 0 8px 0;padding-left:20px;list-style-type:disc;">${items
            .map(
              (item) =>
                `<li data-pdf-block="1" style="margin:3.5px 0;font-size:13px;line-height:1.62;color:#1F1F24;">${renderInlineLatexHtml(
                  item,
                )}</li>`,
            )
            .join('')}</ul>`,
        );
        continue;
      }

      // Ordered list
      if (/^\d+\.\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
          i++;
        }
        htmlChunks.push(
          `<ol style="margin:6px 0 8px 0;padding-left:20px;list-style-type:decimal;">${items
            .map(
              (item) =>
                `<li data-pdf-block="1" style="margin:3.5px 0;font-size:13px;line-height:1.62;color:#1F1F24;">${renderInlineLatexHtml(
                  item,
                )}</li>`,
            )
            .join('')}</ol>`,
        );
        continue;
      }

      // Paragraph lines
      const paraLines: string[] = [];
      while (i < lines.length) {
        const lTrim = lines[i].trim();
        if (
          !lTrim ||
          /^(#{1,4})\s+/.test(lTrim) ||
          lTrim.startsWith('>') ||
          /^[-*+]\s+/.test(lTrim) ||
          /^\d+\.\s+/.test(lTrim) ||
          (lTrim.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim()))
        ) {
          break;
        }
        paraLines.push(lTrim);
        i++;
      }
      if (paraLines.length > 0) {
        htmlChunks.push(
          `<p data-pdf-block="1" style="margin:5px 0 7px 0;font-size:13px;line-height:1.66;color:#1F1F24;">${renderInlineLatexHtml(
            paraLines.join(' '),
          )}</p>`,
        );
      }
    }
  }

  return htmlChunks.join('');
}

function renderWidgetsHtml(msg: StudyMessage): string {
  if (!msg.widgets || msg.widgets.length === 0) return '';
  const blocks: string[] = [];

  for (const w of msg.widgets) {
    if (w.kind === 'multiple_choice') {
      blocks.push(
        `<div data-pdf-block="1" style="margin-top:9px;padding:10px 12px;border-radius:12px;background:#FFFFFF;border:1px solid #E8E8EE;">` +
          `<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#71717A;margin-bottom:4px;">Check Question</div>` +
          `<div style="font-size:12.5px;font-weight:600;color:#141416;margin-bottom:6px;">${renderInlineLatexHtml(
            w.question,
          )}</div>` +
          w.options
            .map(
              (opt, idx) =>
                `<div style="font-size:12px;color:#27272A;padding:2px 0;"><strong>${String.fromCharCode(
                  65 + idx,
                )}.</strong> ${renderInlineLatexHtml(opt)}</div>`,
            )
            .join('') +
          `<div style="margin-top:6px;padding-top:5px;border-top:1px solid #F0F0F5;font-size:11.5px;color:#3F3F46;"><strong>Answer ${String.fromCharCode(
            65 + w.correctIndex,
          )}:</strong> ${renderInlineLatexHtml(w.explanation)}</div>` +
          `</div>`,
      );
    } else if (w.kind === 'select_blank') {
      const assembled = w.promptParts
        .map((p, idx) =>
          idx < w.blanks.length
            ? `${renderInlineLatexHtml(p)} <strong style="background:#EAEAF0;padding:1px 6px;border-radius:6px;">${renderInlineLatexHtml(
                w.blanks[idx].correctOption,
              )}</strong>`
            : renderInlineLatexHtml(p),
        )
        .join(' ');
      blocks.push(
        `<div data-pdf-block="1" style="margin-top:9px;padding:10px 12px;border-radius:12px;background:#FFFFFF;border:1px solid #E8E8EE;">` +
          `<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#71717A;margin-bottom:4px;">Fill-In Check</div>` +
          `<div style="font-size:12.5px;color:#141416;line-height:1.6;">${assembled}</div>` +
          `</div>`,
      );
    } else if (w.kind === 'sort_order') {
      blocks.push(
        `<div data-pdf-block="1" style="margin-top:9px;padding:10px 12px;border-radius:12px;background:#FFFFFF;border:1px solid #E8E8EE;">` +
          `<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#71717A;margin-bottom:4px;">Ordered Steps</div>` +
          `<div style="font-size:12.5px;font-weight:600;color:#141416;margin-bottom:5px;">${renderInlineLatexHtml(
            w.instruction,
          )}</div>` +
          w.correctItems
            .map(
              (item, idx) =>
                `<div style="font-size:12px;color:#27272A;padding:1.5px 0;">${idx + 1}. ${renderInlineLatexHtml(
                  item,
                )}</div>`,
            )
            .join('') +
          `</div>`,
      );
    } else if (w.kind === 'structured_breakdown') {
      blocks.push(
        `<div data-pdf-block="1" style="margin-top:9px;padding:10px 12px;border-radius:12px;background:#FFFFFF;border:1px solid #E8E8EE;">` +
          `<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#71717A;margin-bottom:4px;">Structured Breakdown</div>` +
          `<div style="font-size:12.5px;font-weight:700;color:#141416;margin-bottom:6px;">${renderInlineLatexHtml(
            w.title,
          )}</div>` +
          w.steps
            .map(
              (st) =>
                `<div style="margin-top:5px;font-size:12px;color:#1F1F24;"><strong>${escapeHtml(
                  st.label,
                )}</strong> ${renderInlineLatexHtml(
                  st.prompt,
                )}<div style="color:#52525B;margin-top:2px;">Mark Scheme: ${renderInlineLatexHtml(
                  st.answer,
                )}</div></div>`,
            )
            .join('') +
          `</div>`,
      );
    } else if (w.kind === 'code_runner') {
      blocks.push(
        `<div data-pdf-block="1" style="margin-top:9px;border-radius:12px;background:#141418;color:#F4F4F6;overflow:hidden;">` +
          `<div style="padding:6px 12px;background:#1C1D24;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#A1A1AA;">${escapeHtml(
            w.language,
          )} · ${renderInlineLatexHtml(w.title)}</div>` +
          `<pre style="margin:0;padding:10px 12px;font-family:'JetBrains Mono',monospace;font-size:11px;line-height:1.55;white-space:pre-wrap;">${escapeHtml(
            w.code,
          )}</pre>` +
          (w.expectedOutput
            ? `<div style="padding:6px 12px;border-top:1px solid rgba(255,255,255,0.08);font-size:11px;color:#D4D4D8;">Output: ${escapeHtml(
                w.expectedOutput,
              )}</div>`
            : '') +
          `</div>`,
      );
    } else if (w.kind === 'custom_widget') {
      blocks.push(
        `<div data-pdf-block="1" style="margin-top:9px;padding:10px 12px;border-radius:12px;background:#FFFFFF;border:1px solid #E8E8EE;">` +
          `<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#71717A;margin-bottom:4px;">${renderInlineLatexHtml(
            w.title,
          )}</div>` +
          w.items
            .map(
              (item) =>
                `<div style="font-size:12px;color:#27272A;margin:3px 0;"><strong>${renderInlineLatexHtml(
                  item.label,
                )}:</strong> ${renderInlineLatexHtml(item.detail)}${
                  item.formula
                    ? ` <span style="margin-left:4px;">${renderInlineLatexHtml(item.formula)}</span>`
                    : ''
                }</div>`,
            )
            .join('') +
          (w.takeaway
            ? `<div style="margin-top:5px;font-size:11.5px;color:#52525B;">Takeaway: ${renderInlineLatexHtml(
                w.takeaway,
              )}</div>`
            : '') +
          `</div>`,
      );
    }
  }

  return blocks.join('');
}

function collectSafeKatexAndFontCss(): string {
  const rules: string[] = [];
  if (typeof document === 'undefined') return '';
  try {
    for (const sheet of Array.from(document.styleSheets)) {
      let cssRules: CSSRuleList | undefined;
      try {
        cssRules = sheet.cssRules;
      } catch {
        continue;
      }
      if (!cssRules) continue;
      for (const rule of Array.from(cssRules)) {
        const text = rule.cssText || '';
        // Skip any Tailwind rules containing oklch() or var(--) color tokens that break html2canvas
        if (text.includes('oklch(') || text.includes('oklab(') || text.includes('color-mix(')) {
          continue;
        }
        if (text.includes('.katex') || text.startsWith('@font-face')) {
          rules.push(text);
        }
      }
    }
  } catch {
    // ignore stylesheet inspection errors
  }
  return rules.join('\n');
}

function drawBackgroundWatermarkOnly(doc: jsPDF) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  doc.saveGraphicsState();
  const gState = doc.GState({ opacity: 0.042 });
  doc.setGState(gState);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(36);
  doc.setTextColor(20, 20, 24);
  doc.text('EPIQUE STUDY STUDIO', pageWidth / 2, pageHeight / 2 + 28, {
    align: 'center',
    angle: 35,
  });
  doc.restoreGraphicsState();
}

function buildMinimalistPdfHtml(params: {
  title: string;
  subject: string;
  messages: StudyMessage[];
  whiteboardDataUrl?: string | null;
}): string {
  const { title, subject, messages, whiteboardDataUrl } = params;
  const safeTitle = escapeHtml(stripLatexToReadableText(title || 'Study Notes'));
  const safeSubject = escapeHtml(stripLatexToReadableText(subject || 'General'));
  const todayLabel = new Date().toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const messageBubbles = messages
    .map((msg) => {
      if (msg.role === 'user') {
        return (
          `<div data-pdf-block="1" style="display:flex;justify-content:flex-end;margin:14px 0;">` +
          `<div style="max-width:78%;border-radius:18px 18px 4px 18px;background:#141416;color:#FFFFFF;padding:10px 15px;font-size:13px;line-height:1.55;">` +
          `${renderInlineLatexHtml(normalizeLatexDelimiters(msg.content)).replace(/\n/g, '<br/>')}` +
          `</div>` +
          `</div>`
        );
      }

      const bodyHtml = renderMarkdownWithKatexToHtml(msg.content);
      const widgetsHtml = renderWidgetsHtml(msg);
      const keywordsHtml =
        msg.keywords && msg.keywords.length > 0
          ? `<div data-pdf-block="1" style="margin-top:10px;padding-top:8px;border-top:1px solid #EAEAEE;">` +
            `<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#71717A;margin-bottom:4px;">Key Terms</div>` +
            msg.keywords
              .map(
                (kw) =>
                  `<div style="font-size:11.5px;line-height:1.5;color:#27272A;margin:2px 0;"><strong>${renderInlineLatexHtml(
                    kw.term,
                  )}:</strong> ${renderInlineLatexHtml(kw.definition)}</div>`,
              )
              .join('') +
            `</div>`
          : '';

      return (
        `<div style="display:flex;justify-content:flex-start;margin:14px 0;">` +
        `<div style="width:100%;border-radius:20px 20px 20px 6px;background:rgba(246,246,249,0.92);border:1px solid #EBEBF0;padding:15px 18px;color:#141416;">` +
        `<div style="font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#71717A;margin-bottom:6px;">Epique AI</div>` +
        `${bodyHtml}${widgetsHtml}${keywordsHtml}` +
        `</div>` +
        `</div>`
      );
    })
    .join('');

  const boardHtml =
    whiteboardDataUrl && whiteboardDataUrl.startsWith('data:image/png')
      ? `<div data-pdf-block="1" style="margin:14px 0;padding:12px;border-radius:18px;background:rgba(246,246,249,0.92);border:1px solid #EBEBF0;">` +
        `<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#71717A;margin-bottom:8px;">Whiteboard</div>` +
        `<img src="${whiteboardDataUrl}" style="width:100%;height:auto;border-radius:12px;display:block;" />` +
        `</div>`
      : '';

  return (
    `<div id="epique-pdf-root" style="width:680px;font-family:'Plus Jakarta Sans',sans-serif;color:#141416;background:transparent;padding:4px 2px 12px 2px;box-sizing:border-box;">` +
    `<div data-pdf-block="1" style="display:flex;align-items:center;gap:12px;padding-bottom:14px;margin-bottom:10px;border-bottom:1px solid #E8E8EE;">` +
    `<svg width="28" height="28" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" style="flex-shrink:0;">` +
    `<rect width="32" height="32" rx="8" fill="#141416"/>` +
    `<path d="M16 9.5V22.5M7 10.5L16 12.8L25 10.5V20.5L16 22.8L7 20.5V10.5Z" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` +
    `</svg>` +
    `<div style="min-width:0;flex:1;">` +
    `<div style="font-size:17px;font-weight:700;color:#141416;letter-spacing:-0.02em;line-height:1.25;">${safeTitle}</div>` +
    `<div style="font-size:11px;font-weight:500;color:#71717A;margin-top:2px;">${safeSubject} · ${todayLabel}</div>` +
    `</div>` +
    `</div>` +
    `${boardHtml}` +
    `${messageBubbles}` +
    `</div>`
  );
}

async function fallbackPlainPdfExport(params: {
  title: string;
  subject: string;
  messages: StudyMessage[];
  whiteboardDataUrl?: string | null;
  fileName: string;
}): Promise<void> {
  const { title, subject, messages, whiteboardDataUrl, fileName } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  const fontFamily = await registerLoraPdfFont(doc);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 40;
  let y = 48;

  const paintPageBg = () => {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
    drawBackgroundWatermarkOnly(doc);
  };
  paintPageBg();

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      paintPageBg();
      y = margin;
    }
  };

  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(16);
  doc.setTextColor(20, 20, 22);
  doc.text(stripLatexToReadableText(title || 'Study Notes'), margin, y);
  y += 18;

  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(110, 110, 120);
  doc.text(`${stripLatexToReadableText(subject)} · ${new Date().toLocaleDateString()}`, margin, y);
  y += 22;

  if (whiteboardDataUrl && whiteboardDataUrl.startsWith('data:image/png')) {
    const imgWidth = contentWidth;
    const imgHeight = (imgWidth * 520) / 800;
    ensureSpace(imgHeight + 20);
    doc.addImage(whiteboardDataUrl, 'PNG', margin, y, imgWidth, imgHeight);
    y += imgHeight + 18;
  }

  for (const msg of messages) {
    ensureSpace(34);
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(80, 80, 90);
    doc.text(msg.role === 'user' ? 'You' : 'Epique AI', margin, y);
    y += 14;

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(24, 24, 28);
    const lines = doc.splitTextToSize(markdownToPlainPdfText(msg.content), contentWidth) as string[];
    for (const line of lines) {
      ensureSpace(15);
      doc.text(line, margin, y);
      y += 14;
    }
    y += 12;
  }

  if (isNativeAndroid()) {
    const dataUri = doc.output('datauristring');
    if (saveFileCrossPlatform({ fileName, mimeType: 'application/pdf', dataUrlOrBase64: dataUri })) {
      return;
    }
  }
  doc.save(fileName);
}

export async function exportStudyToPdf(params: {
  title: string;
  subject: string;
  messages: StudyMessage[];
  whiteboardDataUrl?: string | null;
}): Promise<void> {
  const { title, subject, messages, whiteboardDataUrl } = params;
  const safeSlug = (title || 'epique-study-studio-notes')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 64);
  const fileName = `${safeSlug || 'epique-study-studio'}.pdf`;

  if (typeof document === 'undefined') {
    await fallbackPlainPdfExport({ title, subject, messages, whiteboardDataUrl, fileName });
    return;
  }

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-12000px';
  iframe.style.top = '0';
  iframe.style.width = '760px';
  iframe.style.height = '1400px';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) {
      throw new Error('Could not initialize PDF render surface.');
    }

    const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const katexAndFontsCss = collectSafeKatexAndFontCss();
    const bodyMarkup = buildMinimalistPdfHtml({ title, subject, messages, whiteboardDataUrl });

    iframeDoc.open();
    iframeDoc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <base href="${typeof window !== 'undefined' ? escapeHtml(window.location.href) : ''}" />
    <link rel="stylesheet" href="${originUrl}/fonts/local-fonts.css" />
    <style>
      ${katexAndFontsCss}
      html, body {
        margin: 0;
        padding: 16px 24px;
        background: transparent !important;
        font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
        color: #141416;
        -webkit-font-smoothing: antialiased;
      }
      .katex {
        font-size: 1.04em;
        color: #141416;
      }
      .katex-display {
        margin: 0 !important;
        padding: 0 !important;
      }
    </style>
  </head>
  <body>${bodyMarkup}</body>
</html>`);
    iframeDoc.close();

    // Wait for fonts & images to settle
    await new Promise<void>((resolve) => {
      const finish = () => window.setTimeout(resolve, 120);
      if (iframeDoc.fonts && typeof iframeDoc.fonts.ready?.then === 'function') {
        iframeDoc.fonts.ready.then(finish, finish);
      } else {
        finish();
      }
    });

    const rootEl = iframeDoc.getElementById('epique-pdf-root') as HTMLElement | null;
    if (!rootEl) {
      throw new Error('PDF container missing.');
    }

    const totalContentHeight = Math.max(400, rootEl.scrollHeight + 40);
    iframe.style.height = `${totalContentHeight}px`;

    // Record block boundaries in CSS pixels for clean page breaks
    const rootRect = rootEl.getBoundingClientRect();
    const blockBottomsCss = Array.from(rootEl.querySelectorAll<HTMLElement>('[data-pdf-block="1"]'))
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          top: Math.max(0, r.top - rootRect.top),
          bottom: Math.max(0, r.bottom - rootRect.top),
        };
      })
      .filter((b) => b.bottom > b.top);

    const captureScale = 2;
    const fullCanvas = await html2canvas(rootEl, {
      scale: captureScale,
      backgroundColor: null,
      useCORS: true,
      logging: false,
      windowWidth: 760,
      windowHeight: totalContentHeight,
    });

    const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const marginX = 36;
    const marginY = 36;
    const usableW = pageWidth - marginX * 2;
    const usableH = pageHeight - marginY * 2;

    const pxPerPt = fullCanvas.width / usableW;
    const maxPageSlicePx = Math.floor(usableH * pxPerPt);

    let cursorPx = 0;
    let pageIndex = 0;

    while (cursorPx < fullCanvas.height - 2) {
      let targetEndPx = Math.min(fullCanvas.height, cursorPx + maxPageSlicePx);

      // Snap page break cleanly between blocks when possible so equations/cards aren't sliced in half
      if (targetEndPx < fullCanvas.height) {
        let bestSafeBreak = -1;
        for (const blk of blockBottomsCss) {
          const blkTopPx = Math.floor(blk.top * captureScale);
          const blkBottomPx = Math.ceil(blk.bottom * captureScale);
          if (blkTopPx < targetEndPx && blkBottomPx > targetEndPx) {
            if (blkTopPx > cursorPx + maxPageSlicePx * 0.35) {
              bestSafeBreak = blkTopPx - 4;
            }
            break;
          }
          if (blkBottomPx <= targetEndPx && blkBottomPx > cursorPx + 40) {
            bestSafeBreak = blkBottomPx + 4;
          }
        }
        if (bestSafeBreak > cursorPx + 60 && bestSafeBreak <= targetEndPx) {
          targetEndPx = bestSafeBreak;
        }
      }

      const sliceH = Math.max(1, targetEndPx - cursorPx);
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = fullCanvas.width;
      sliceCanvas.height = sliceH;
      const ctx = sliceCanvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(
          fullCanvas,
          0,
          cursorPx,
          fullCanvas.width,
          sliceH,
          0,
          0,
          fullCanvas.width,
          sliceH,
        );
      }

      if (pageIndex > 0) {
        doc.addPage();
      }
      // White paper fill -> faint diagonal background watermark behind -> transparent bubble slice on top (NO footer)
      doc.setFillColor(255, 255, 255);
      doc.rect(0, 0, pageWidth, pageHeight, 'F');
      drawBackgroundWatermarkOnly(doc);

      const slicePdfH = sliceH / pxPerPt;
      const sliceDataUrl = sliceCanvas.toDataURL('image/png');
      doc.addImage(sliceDataUrl, 'PNG', marginX, marginY, usableW, slicePdfH, undefined, 'FAST');

      cursorPx = targetEndPx;
      pageIndex++;
    }

    if (isNativeAndroid()) {
      const dataUri = doc.output('datauristring');
      if (saveFileCrossPlatform({ fileName, mimeType: 'application/pdf', dataUrlOrBase64: dataUri })) {
        return;
      }
    }
    doc.save(fileName);
  } catch {
    await fallbackPlainPdfExport({ title, subject, messages, whiteboardDataUrl, fileName });
  } finally {
    iframe.remove();
  }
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
