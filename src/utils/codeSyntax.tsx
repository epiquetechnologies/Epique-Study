import React from 'react';

export type CodeTokenType =
  | 'plain'
  | 'keyword'
  | 'builtin'
  | 'string'
  | 'number'
  | 'comment'
  | 'operator'
  | 'function';

export interface CodeToken {
  type: CodeTokenType;
  value: string;
}

const TOKEN_CLASSES: Record<CodeTokenType, string> = {
  plain: 'text-neutral-100',
  keyword: 'text-violet-300 font-medium',
  builtin: 'text-sky-300',
  string: 'text-emerald-300',
  number: 'text-amber-300',
  comment: 'text-neutral-500 italic',
  operator: 'text-rose-300',
  function: 'text-cyan-300',
};

const KEYWORDS_COMMON = new Set([
  'if', 'else', 'elif', 'elseif', 'then', 'endif', 'for', 'to', 'step', 'next',
  'while', 'endwhile', 'do', 'repeat', 'until', 'function', 'endfunction', 'def',
  'return', 'class', 'import', 'from', 'as', 'const', 'let', 'var', 'true', 'false',
  'True', 'False', 'None', 'null', 'undefined', 'and', 'or', 'not', 'AND', 'OR',
  'NOT', 'in', 'is', 'try', 'except', 'catch', 'finally', 'throw', 'raise', 'break',
  'continue', 'pass', 'async', 'await', 'new', 'typeof', 'export', 'default',
  'IF', 'THEN', 'ELSE', 'ENDIF', 'FOR', 'TO', 'STEP', 'NEXT', 'WHILE', 'DO',
  'ENDWHILE', 'REPEAT', 'UNTIL', 'FUNCTION', 'RETURN', 'PROCEDURE', 'ENDPROCEDURE',
  'OUTPUT', 'INPUT', 'PRINT', 'DECLARE', 'CASE', 'OF', 'ENDCASE',
  'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'ON', 'AS', 'GROUP',
  'BY', 'ORDER', 'ASC', 'DESC', 'LIMIT', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET',
  'DELETE', 'CREATE', 'TABLE', 'PRIMARY', 'KEY', 'HAVING', 'DISTINCT', 'COUNT', 'AVG', 'SUM',
]);

const BUILTINS = new Set([
  'print', 'len', 'range', 'str', 'int', 'float', 'list', 'dict', 'set', 'tuple',
  'abs', 'min', 'max', 'sum', 'round', 'sorted', 'enumerate', 'zip', 'input', 'type',
  'console', 'Math', 'Array', 'Object', 'String', 'Number', 'Boolean', 'JSON', 'Promise',
  'log', 'map', 'filter', 'reduce', 'forEach', 'push', 'pop', 'length',
]);

export function tokenizeCodeLine(line: string, language = 'python'): CodeToken[] {
  const lang = language.toLowerCase();
  const tokens: CodeToken[] = [];
  let i = 0;

  while (i < line.length) {
    // Line comments (# for python/pseudocode, // for js/ts, -- for sql)
    if (
      (line[i] === '#' && (lang.includes('py') || lang.includes('pseudo') || !lang)) ||
      (line[i] === '/' && line[i + 1] === '/') ||
      (line[i] === '-' && line[i + 1] === '-' && lang.includes('sql'))
    ) {
      tokens.push({ type: 'comment', value: line.slice(i) });
      break;
    }

    // Strings ('...', "...", `...`)
    if (line[i] === '"' || line[i] === "'" || line[i] === '`') {
      const quote = line[i];
      let j = i + 1;
      let escaped = false;
      while (j < line.length) {
        if (escaped) {
          escaped = false;
        } else if (line[j] === '\\') {
          escaped = true;
        } else if (line[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ type: 'string', value: line.slice(i, j) });
      i = j;
      continue;
    }

    // Numbers
    if (/\d/.test(line[i]) && (i === 0 || !/[A-Za-z_]/.test(line[i - 1]))) {
      const match = line.slice(i).match(/^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?)/);
      if (match) {
        tokens.push({ type: 'number', value: match[0] });
        i += match[0].length;
        continue;
      }
    }

    // Identifiers / Keywords / Builtins / Function calls
    if (/[A-Za-z_$]/.test(line[i])) {
      const match = line.slice(i).match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
      if (match) {
        const word = match[0];
        const nextChar = line[i + word.length];
        if (KEYWORDS_COMMON.has(word)) {
          tokens.push({ type: 'keyword', value: word });
        } else if (BUILTINS.has(word)) {
          tokens.push({ type: 'builtin', value: word });
        } else if (nextChar === '(') {
          tokens.push({ type: 'function', value: word });
        } else {
          tokens.push({ type: 'plain', value: word });
        }
        i += word.length;
        continue;
      }
    }

    // Multi-char operators & assignment arrows
    const opMatch = line.slice(i).match(/^(?:<-|=>|===|!==|==|!=|<=|>=|&&|\|\||[+\-*/%=<>!&|^~]+)/);
    if (opMatch) {
      tokens.push({ type: 'operator', value: opMatch[0] });
      i += opMatch[0].length;
      continue;
    }

    // Plain whitespace or punctuation chunk
    let end = i + 1;
    while (end < line.length && !/[#/'`"\dA-Za-z_$+\-*/%=<>!&|^~]/.test(line[end])) {
      end += 1;
    }
    tokens.push({ type: 'plain', value: line.slice(i, end) });
    i = end;
  }

  return tokens;
}

export function renderHighlightedCode(code: string, language = 'python'): React.ReactNode {
  const lines = code.replace(/\r\n/g, '\n').split('\n');
  return lines.map((line, lineIdx) => {
    const tokens = tokenizeCodeLine(line, language);
    return (
      <div key={lineIdx} className="min-h-[1.6em]">
        {tokens.length === 0 ? (
          '\u00A0'
        ) : (
          tokens.map((tok, tokIdx) => (
            <span key={tokIdx} className={TOKEN_CLASSES[tok.type]}>
              {tok.value}
            </span>
          ))
        )}
      </div>
    );
  });
}

/**
 * Cleanly formats code snippets for Python, JS, Pseudocode, SQL, or HTML
 * with deterministic indentation and spacing.
 */
export function formatStudyCode(language: string, rawCode: string): string {
  const lang = (language || 'python').toLowerCase();
  const lines = rawCode.replace(/\r\n/g, '\n').split('\n').map((l) => l.trimEnd());

  if (lang === 'sql') {
    const joined = lines
      .map((l) => l.trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ');
    return joined
      .replace(
        /\s*\b(select|from|where|inner join|left join|right join|join|on|group by|order by|having|limit|values|set)\b/gi,
        (kw) => `\n${kw.trim().toUpperCase()}`,
      )
      .replace(/^\n/, '')
      .trim();
  }

  if (lang === 'javascript' || lang === 'js' || lang === 'ts' || lang === 'typescript' || lang === 'json') {
    if (lang === 'json') {
      try {
        return JSON.stringify(JSON.parse(rawCode), null, 2);
      } catch {
        // fallback to brace formatter
      }
    }
    let indent = 0;
    const out: string[] = [];
    for (const raw of lines) {
      const trimmed = raw.trim();
      if (!trimmed) {
        if (out.length > 0 && out[out.length - 1] !== '') out.push('');
        continue;
      }
      if (/^[}\])]/.test(trimmed)) {
        indent = Math.max(0, indent - 1);
      }
      out.push(`${'  '.repeat(indent)}${trimmed}`);
      const opens = (trimmed.match(/[{[(]/g) || []).length;
      const closes = (trimmed.match(/[}\])]/g) || []).length;
      const delta = opens - closes;
      if (delta > 0) {
        indent += delta;
      } else if (delta < 0 && !/^[}\])]/.test(trimmed)) {
        indent = Math.max(0, indent + delta);
      }
    }
    return out.join('\n').trim();
  }

  // Python & Pseudocode smart indentation formatter
  const out: string[] = [];
  let indent = 0;
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      if (out.length > 0 && out[out.length - 1] !== '') out.push('');
      continue;
    }

    const isDedent =
      /^(elif|else|except|finally)\b/i.test(trimmed) ||
      /^(ENDIF|ENDWHILE|ENDFOR|ENDFUNCTION|ENDPROCEDURE|ENDCASE|NEXT|UNTIL)\b/i.test(trimmed);
    if (isDedent) {
      indent = Math.max(0, indent - 1);
    }

    // Preserve explicit indentation if single-level block wasn't reset by closing keywords in Python
    const leadingSpaces = raw.length - raw.trimStart().length;
    if (lang.includes('py') && !trimmed.endsWith(':') && !isDedent && leadingSpaces === 0 && indent > 0) {
      // Top-level python statement resets indent
      if (/^(def |class |import |from |if |for |while |print\(|return\b)/.test(trimmed) && out.length > 0 && !out[out.length - 1].trimEnd().endsWith(':')) {
        indent = 0;
      }
    }

    out.push(`${'    '.repeat(indent)}${trimmed}`);

    const isIndent =
      trimmed.endsWith(':') ||
      /^(IF\b.*\bTHEN|ELSE|FOR\b|WHILE\b|REPEAT|FUNCTION\b|PROCEDURE\b|CASE\b)/i.test(trimmed);
    if (isIndent) {
      indent += 1;
    }
  }
  return out.join('\n').trim();
}
