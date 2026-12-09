/**
 * Utilities for normalizing LaTeX delimiters, preserving atomic math/code spans
 * during word-by-word reveal animations, and converting Markdown/LaTeX into
 * WinAnsi-safe plain text for jsPDF exports.
 */

export function normalizeLatexDelimiters(input: string): string {
  if (!input) return '';
  // Split around fenced code blocks so we don't mutate sample code
  const segments = input.split(/(```[\s\S]*?```)/g);
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg;

      // 1. Convert \[ ... \] to padded display blocks and \( ... \) to trimmed inline math
      let out = seg
        .replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner: string) => `\n\n$$\n${inner.trim()}\n$$\n\n`)
        .replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner: string) => `$${inner.trim()}$`);

      // 2. Ensure $$ ... $$ display blocks sit on clean paragraphs so they never cluster mid-line
      out = out.replace(/\$\$([\s\S]*?)\$\$/g, (_m, inner: string) => `\n\n$$\n${inner.trim()}\n$$\n\n`);

      // 3. Protect display $$ blocks while normalizing accidental leading/trailing spaces inside $ ... $
      const displayPlaceholders: string[] = [];
      out = out.replace(/\$\$\n[\s\S]*?\n\$\$/g, (block) => {
        const token = `__EPIQUE_DISP_MATH_${displayPlaceholders.length}__`;
        displayPlaceholders.push(block);
        return token;
      });

      // Tighten "$ x + y $" -> "$x + y$" for genuine math expressions (skip currency like "$5 or $10")
      out = out.replace(/(^|[^\\])\$([^$\n]+?)\$(?!\d)/g, (full, prefix: string, inner: string) => {
        const trimmed = inner.trim();
        if (!trimmed || trimmed === inner) return full;
        const looksLikeCurrencyOrProse = /^\d[\d,]*(?:\.\d+)?(?:\s+[a-zA-Z]+)*$/i.test(trimmed);
        if (looksLikeCurrencyOrProse && !/[\\^_=+*/{}()]/.test(trimmed)) {
          return full;
        }
        return `${prefix}$${trimmed}$`;
      });

      // Restore display blocks and collapse excessive blank lines
      out = out.replace(/__EPIQUE_DISP_MATH_(\d+)__/g, (_m, i: string) => {
        return displayPlaceholders[Number(i)] ?? '';
      });

      return out.replace(/\n{3,}/g, '\n\n').trim();
    })
    .join('');
}

/**
 * Splits normalized markdown into incremental chunks for word-by-word reveal
 * while keeping inline `$...$`, display `$$...$$`, `` `...` ``, and fenced ``` blocks
 * atomic so partial math/code never flashes raw delimiters mid-animation.
 */
export function tokenizeMarkdownPreservingMath(input: string): string[] {
  if (!input) return [];
  const normalized = normalizeLatexDelimiters(input);
  const atomicRe = /(```[\s\S]*?```|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|`[^`\n]+`)/g;
  const parts = normalized.split(atomicRe);
  const tokens: string[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (
      (part.startsWith('```') && part.endsWith('```')) ||
      (part.startsWith('$$') && part.endsWith('$$')) ||
      (part.startsWith('$') && part.endsWith('$')) ||
      (part.startsWith('`') && part.endsWith('`'))
    ) {
      tokens.push(part);
    } else {
      const words = part.split(/(\s+)/).filter(Boolean);
      for (const w of words) {
        tokens.push(w);
      }
    }
  }
  return tokens;
}

const UNICODE_TO_WINANSI: Array<[RegExp, string]> = [
  [/[\u2212\u2013\u2014]/g, '-'],
  [/[\u2018\u2019]/g, "'"],
  [/[\u201C\u201D]/g, '"'],
  [/\u2026/g, '...'],
  [/\u221A/g, 'sqrt'],
  [/\u03C0/g, 'pi'],
  [/\u03B8/g, 'theta'],
  [/\u03B1/g, 'alpha'],
  [/\u03B2/g, 'beta'],
  [/\u03B3/g, 'gamma'],
  [/\u0394/g, 'Delta '],
  [/\u03B4/g, 'delta'],
  [/\u03BB/g, 'lambda'],
  [/\u03BC/g, 'mu'],
  [/\u03C1/g, 'rho'],
  [/\u03C3/g, 'sigma'],
  [/\u03A9/g, 'ohm'],
  [/\u2192|\u27F6|\u21D2/g, '->'],
  [/\u2190|\u21D0/g, '<-'],
  [/\u2194|\u21D4/g, '<->'],
  [/\u2264/g, '<='],
  [/\u2265/g, '>='],
  [/\u2260/g, '!='],
  [/\u2248/g, '~='],
  [/\u221E/g, 'infinity'],
  [/\u2211/g, 'sum'],
  [/\u222B/g, 'integral'],
  [/\u2202/g, 'd'],
  [/\u00B7|\u22C5/g, '*'],
  [/\u2080/g, '0'],
  [/\u2081/g, '1'],
  [/\u2082/g, '2'],
  [/\u2083/g, '3'],
  [/\u2084/g, '4'],
  [/\u2085/g, '5'],
  [/\u2086/g, '6'],
  [/\u2087/g, '7'],
  [/\u2088/g, '8'],
  [/\u2089/g, '9'],
  [/\u2070/g, '^0'],
  [/\u00B9/g, '^1'],
  [/\u00B2/g, '^2'],
  [/\u00B3/g, '^3'],
  [/\u2074/g, '^4'],
  [/\u2075/g, '^5'],
  [/\u2076/g, '^6'],
  [/\u2077/g, '^7'],
  [/\u2078/g, '^8'],
  [/\u2079/g, '^9'],
  [/\u207B/g, '^-'],
  [/\u2022/g, '*'],
];

/**
 * Strips LaTeX macros and Markdown syntax into readable WinAnsi-safe plain text
 * suitable for standard jsPDF fonts without glyph corruption.
 */
export function stripLatexToReadableText(raw: string): string {
  if (!raw) return '';
  let out = normalizeLatexDelimiters(raw);

  // Preserve code fence content without backticks
  out = out.replace(/```[a-zA-Z]*\n?([\s\S]*?)```/g, (_m, code: string) => `\n${code.trim()}\n`);

  // Strip block and inline dollar delimiters
  out = out.replace(/\$\$([\s\S]*?)\$\$/g, (_m, eq: string) => `\n  ${eq.trim()}\n`);
  out = out.replace(/\$([^$\n]+)\$/g, '$1');

  // Unwrap nested \frac, \sqrt, \text, \mathrm, \mathbf
  for (let pass = 0; pass < 3; pass++) {
    out = out
      .replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
      .replace(/\\sqrt(?:\[([^\]]+)\])?\{([^{}]+)\}/g, (_m, root, inner) =>
        root ? `${root}-root(${inner})` : `sqrt(${inner})`,
      )
      .replace(/\\(?:text|mathrm|mathbf|mathit|mathbb|operatorname)\{([^{}]+)\}/g, '$1');
  }

  // Common LaTeX commands -> WinAnsi-safe readable tokens (preserving brackets cleanly)
  out = out
    .replace(/\\(?:left|right|[Bb]igg?[lr]?)/g, '')
    .replace(/\\pm/g, '+/-')
    .replace(/\\mp/g, '-/+')
    .replace(/\\times/g, ' x ')
    .replace(/\\cdot/g, ' * ')
    .replace(/\\div/g, ' / ')
    .replace(/\\approx/g, ' ~= ')
    .replace(/\\neq|\\ne\b/g, ' != ')
    .replace(/\\leq|\\le\b/g, ' <= ')
    .replace(/\\geq|\\ge\b/g, ' >= ')
    .replace(/\\rightarrow|\\to\b/g, ' -> ')
    .replace(/\\Rightarrow/g, ' => ')
    .replace(/\\leftrightarrow/g, ' <-> ')
    .replace(/\\infty/g, 'infinity')
    .replace(/\\degree|\^\\circ/g, ' deg')
    .replace(/\\Delta/g, 'Delta ')
    .replace(/\\delta/g, 'delta')
    .replace(/\\theta/g, 'theta')
    .replace(/\\alpha/g, 'alpha')
    .replace(/\\beta/g, 'beta')
    .replace(/\\gamma/g, 'gamma')
    .replace(/\\lambda/g, 'lambda')
    .replace(/\\mu/g, 'mu')
    .replace(/\\rho/g, 'rho')
    .replace(/\\sigma/g, 'sigma')
    .replace(/\\pi/g, 'pi')
    .replace(/\\sum/g, 'sum')
    .replace(/\\int/g, 'integral')
    .replace(/\\lceil/g, 'ceil(')
    .replace(/\\rceil/g, ')')
    .replace(/\\lfloor/g, 'floor(')
    .replace(/\\rfloor/g, ')')
    .replace(/\\log_(\d+|\{[^}]+\})/g, 'log_$1')
    .replace(/\\(log|ln|sin|cos|tan|lim|max|min)\b/g, '$1')
    .replace(/\\[,;:! ]/g, ' ')
    .replace(/\^\{([^{}]+)\}/g, '^($1)')
    .replace(/_\{([^{}]+)\}/g, '_$1')
    .replace(/\\[a-zA-Z]+/g, '')
    .replace(/[{}]/g, '');

  // Markdown formatting cleanup (only strip link brackets for genuine URLs)
  out = out
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*]\s+/gm, '* ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1 ($2)');

  // Transliterate WinAnsi-incompatible Unicode math glyphs
  for (const [pattern, replacement] of UNICODE_TO_WINANSI) {
    out = out.replace(pattern, replacement);
  }

  // Strip any remaining non-WinAnsi glyphs cleanly
  // Keep printable ASCII + Latin-1 Supplement (0xA0-0xFF)
  out = out.replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');

  return out.replace(/\n{3,}/g, '\n\n').trim();
}
