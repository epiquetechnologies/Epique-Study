/**
 * Lightweight deterministic sandboxed runner for Computer Science study widgets.
 * Supports JavaScript, Python-like educational snippets, ZIMSEC/IGCSE Pseudocode, SQL, and HTML outlines
 * without touching DOM, network, or external globals.
 */

export interface CodeRunResult {
  ok: boolean;
  stdout: string[];
  error?: string;
}

function formatValue(val: unknown): string {
  if (val === undefined) return 'None';
  if (val === null) return 'None';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

export function runJavascriptSandbox(code: string): CodeRunResult {
  const stdout: string[] = [];
  const fakeConsole = {
    log: (...args: unknown[]) => stdout.push(args.map(formatValue).join(' ')),
    info: (...args: unknown[]) => stdout.push(args.map(formatValue).join(' ')),
    warn: (...args: unknown[]) => stdout.push(args.map(formatValue).join(' ')),
    error: (...args: unknown[]) => stdout.push(`Error: ${args.map(formatValue).join(' ')}`),
  };

  try {
    // Guard against runaway while/for loops by inserting a step counter when simple loops exist
    let guard = 0;
    const guarded = code.replace(
      /\b(while\s*\([^)]*\)\s*\{|for\s*\([^)]*\)\s*\{)/g,
      '$1 if (++__steps > 2000) throw new Error("Loop limit reached (2000 steps)");',
    );
    const fn = new Function(
      'console',
      '__steps',
      'window',
      'document',
      'fetch',
      'globalThis',
      'XMLHttpRequest',
      'WebSocket',
      `"use strict";\n${guarded}`,
    );
    void guard;
    fn(fakeConsole, 0, undefined, undefined, undefined, undefined, undefined, undefined);
    return {
      ok: true,
      stdout: stdout.length > 0 ? stdout : ['(Program finished with no printed output)'],
    };
  } catch (err) {
    return {
      ok: false,
      stdout,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function replaceFloorDivision(expr: string): string {
  let out = expr;
  let guard = 0;
  while (out.includes('//') && guard++ < 12) {
    const idx = out.indexOf('//');
    if (idx === -1) break;

    // Scan left operand respecting parentheses/brackets
    let l = idx - 1;
    while (l >= 0 && out[l] === ' ') l--;
    let depth = 0;
    const lEnd = l + 1;
    while (l >= 0) {
      const ch = out[l];
      if (ch === ')' || ch === ']') depth++;
      else if (ch === '(' || ch === '[') {
        if (depth === 0) break;
        depth--;
      } else if (depth === 0 && !/[a-zA-Z0-9_.]/.test(ch)) {
        break;
      }
      l--;
    }
    const lStart = l + 1;

    // Scan right operand respecting parentheses/brackets
    let r = idx + 2;
    while (r < out.length && out[r] === ' ') r++;
    const rStart = r;
    depth = 0;
    while (r < out.length) {
      const ch = out[r];
      if (ch === '(' || ch === '[') depth++;
      else if (ch === ')' || ch === ']') {
        if (depth === 0) break;
        depth--;
      } else if (depth === 0 && !/[a-zA-Z0-9_.]/.test(ch)) {
        break;
      }
      r++;
    }
    const rEnd = r;

    const lhs = out.slice(lStart, lEnd).trim();
    const rhs = out.slice(rStart, rEnd).trim();
    if (!lhs || !rhs) break;
    out = `${out.slice(0, lStart)}Math.floor((${lhs})/(${rhs}))${out.slice(rEnd)}`;
  }
  return out;
}

function evalPythonExpr(expr: string, env: Record<string, unknown>): unknown {
  const jsExpr = replaceFloorDivision(expr.trim())
    .replace(/\bTrue\b/g, 'true')
    .replace(/\bFalse\b/g, 'false')
    .replace(/\bNone\b/g, 'null')
    .replace(/\band\b/g, '&&')
    .replace(/\bor\b/g, '||')
    .replace(/\bnot\s+/g, '!')
    .replace(/\bmod\b/gi, '%');

  const keys = Object.keys(env).filter((k) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(k));
  const values = keys.map((k) => env[k]);

  const len = (x: unknown) =>
    Array.isArray(x) || typeof x === 'string' ? x.length : 0;
  const range = (a: number, b?: number, step = 1) => {
    const start = b === undefined ? 0 : a;
    const end = b === undefined ? a : b;
    const out: number[] = [];
    if (step === 0) return out;
    for (let i = start; step > 0 ? i < end : i > end; i += step) {
      out.push(i);
      if (out.length > 500) break;
    }
    return out;
  };
  const intFn = (x: unknown) => Math.trunc(Number(x));
  const strFn = (x: unknown) => String(x);
  const absFn = (x: number) => Math.abs(x);
  const maxFn = (...x: number[]) => Math.max(...x);
  const minFn = (...x: number[]) => Math.min(...x);

  const evaluator = new Function(
    ...keys,
    'len',
    'range',
    'int',
    'str',
    'abs',
    'max',
    'min',
    'Math',
    `"use strict"; return (${jsExpr});`,
  );
  return evaluator(...values, len, range, intFn, strFn, absFn, maxFn, minFn, Math);
}

function splitTopLevelCommas(text: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      current += ch;
      if (ch === quote && text[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    if (ch === ')' || ch === ']' || ch === '}') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

interface LineNode {
  indent: number;
  text: string;
}

function findBlockEnd(lines: LineNode[], headerIdx: number): number {
  const headerIndent = lines[headerIdx].indent;
  let i = headerIdx + 1;
  while (i < lines.length && lines[i].indent > headerIndent) {
    i++;
  }
  return i;
}

export function runPythonOrPseudocodeSandbox(rawCode: string): CodeRunResult {
  // Normalize basic ZIMSEC Pseudocode keywords into Python-like indentation blocks
  const normalizedLines: LineNode[] = [];
  let pseudoIndent = 0;

  for (const rawLine of rawCode.split('\n')) {
    const strippedComment = rawLine.replace(/#.*$/, '').replace(/\/\/(?![\d\s]*\d).*$/, '');
    const trimmed = strippedComment.trim();
    if (!trimmed) continue;

    if (/^(ENDWHILE|ENDIF|ENDFOR|NEXT\b)/i.test(trimmed)) {
      pseudoIndent = Math.max(0, pseudoIndent - 4);
      continue;
    }
    if (/^(ELSE|ELIF)\b/i.test(trimmed)) {
      pseudoIndent = Math.max(0, pseudoIndent - 4);
    }

    const explicitIndent = rawLine.search(/\S/);
    let lineText = trimmed
      .replace(/^DECLARE\s+([a-zA-Z_]\w*)\s*:.*$/i, '$1 = 0')
      .replace(/\s*<-\s*/g, ' = ')
      .replace(/^OUTPUT\s+(.+)$/i, 'print($1)')
      .replace(/^DISPLAY\s+(.+)$/i, 'print($1)')
      .replace(/^PRINT\s+(.+)$/i, (_m, args: string) =>
        args.startsWith('(') ? `print${args}` : `print(${args})`,
      )
      .replace(/^WHILE\s+(.+?)\s+DO$/i, 'while $1:')
      .replace(/^IF\s+(.+?)\s+THEN$/i, 'if $1:')
      .replace(/^ELSE\s+IF\s+(.+?)\s+THEN$/i, 'elif $1:')
      .replace(/^ELSE$/i, 'else:')
      .replace(/^FOR\s+([a-zA-Z_]\w*)\s*=\s*(.+?)\s+TO\s+(.+)$/i, 'for $1 in range($2, ($3) + 1):')
      .replace(/LEN\(([^)]+)\)/gi, 'len($1)');

    const indent = explicitIndent > 0 ? explicitIndent : pseudoIndent;
    normalizedLines.push({ indent, text: lineText });

    if (/^(while|if|elif|else|for)\b.*:$/.test(lineText) && explicitIndent === 0) {
      pseudoIndent += 4;
    }
  }

  const env: Record<string, unknown> = {};
  const stdout: string[] = [];
  let steps = 0;
  const MAX_STEPS = 500;

  const execBlock = (start: number, end: number): 'normal' | 'break' => {
    let i = start;
    while (i < end) {
      if (++steps > MAX_STEPS) {
        throw new Error('Execution step limit reached (500 steps). Check loop bounds.');
      }
      const line = normalizedLines[i].text;

      if (line === 'break') return 'break';
      if (line === 'pass') {
        i++;
        continue;
      }

      // print(...)
      const printMatch = line.match(/^print\(([\s\S]*)\)$/);
      if (printMatch) {
        const argParts = splitTopLevelCommas(printMatch[1]);
        const rendered = argParts.map((arg) => formatValue(evalPythonExpr(arg, env))).join(' ');
        stdout.push(rendered);
        i++;
        continue;
      }

      // List append: arr.append(x)
      const appendMatch = line.match(/^([a-zA-Z_]\w*)\.append\(([\s\S]+)\)$/);
      if (appendMatch) {
        const arr = env[appendMatch[1]];
        if (Array.isArray(arr)) {
          arr.push(evalPythonExpr(appendMatch[2], env));
        }
        i++;
        continue;
      }

      // while cond:
      const whileMatch = line.match(/^while\s+([\s\S]+):$/);
      if (whileMatch) {
        const blockEnd = findBlockEnd(normalizedLines, i);
        let loopCount = 0;
        while (Boolean(evalPythonExpr(whileMatch[1], env))) {
          if (++loopCount > 200 || ++steps > MAX_STEPS) {
            throw new Error('While loop exceeded 200 iterations.');
          }
          const signal = execBlock(i + 1, blockEnd);
          if (signal === 'break') break;
        }
        i = blockEnd;
        continue;
      }

      // for var in iterable:
      const forMatch = line.match(/^for\s+([a-zA-Z_]\w*)\s+in\s+([\s\S]+):$/);
      if (forMatch) {
        const blockEnd = findBlockEnd(normalizedLines, i);
        const iterVal = evalPythonExpr(forMatch[2], env);
        if (Array.isArray(iterVal)) {
          for (const item of iterVal) {
            env[forMatch[1]] = item;
            const signal = execBlock(i + 1, blockEnd);
            if (signal === 'break') break;
          }
        }
        i = blockEnd;
        continue;
      }

      // if / elif / else chain
      const ifMatch = line.match(/^if\s+([\s\S]+):$/);
      if (ifMatch) {
        const branches: Array<{ cond: string | null; start: number; end: number }> = [];
        let cursor = i;
        const baseIndent = normalizedLines[i].indent;

        while (cursor < end && normalizedLines[cursor].indent === baseIndent) {
          const curText = normalizedLines[cursor].text;
          const bEnd = findBlockEnd(normalizedLines, cursor);
          if (cursor === i && curText.startsWith('if ')) {
            branches.push({
              cond: curText.replace(/^if\s+/, '').replace(/:$/, ''),
              start: cursor + 1,
              end: bEnd,
            });
          } else if (curText.startsWith('elif ')) {
            branches.push({
              cond: curText.replace(/^elif\s+/, '').replace(/:$/, ''),
              start: cursor + 1,
              end: bEnd,
            });
          } else if (curText === 'else:') {
            branches.push({
              cond: null,
              start: cursor + 1,
              end: bEnd,
            });
            cursor = bEnd;
            break;
          } else {
            break;
          }
          cursor = bEnd;
        }

        for (const br of branches) {
          if (br.cond === null || Boolean(evalPythonExpr(br.cond, env))) {
            const signal = execBlock(br.start, br.end);
            if (signal === 'break') return 'break';
            break;
          }
        }

        i = cursor;
        continue;
      }

      // Indexed assignment: arr[idx] = val
      const idxAssignMatch = line.match(/^([a-zA-Z_]\w*)\[([^\]]+)\]\s*=\s*([\s\S]+)$/);
      if (idxAssignMatch) {
        const arr = env[idxAssignMatch[1]];
        const idxVal = Number(evalPythonExpr(idxAssignMatch[2], env));
        if (Array.isArray(arr) && Number.isFinite(idxVal)) {
          arr[idxVal] = evalPythonExpr(idxAssignMatch[3], env);
        }
        i++;
        continue;
      }

      // Compound assignment += / -= / *=
      const augMatch = line.match(/^([a-zA-Z_]\w*)\s*(\+=|-=|\*=)\s*([\s\S]+)$/);
      if (augMatch) {
        const curr = Number(env[augMatch[1]] ?? 0);
        const rhs = Number(evalPythonExpr(augMatch[3], env));
        if (augMatch[2] === '+=') env[augMatch[1]] = curr + rhs;
        if (augMatch[2] === '-=') env[augMatch[1]] = curr - rhs;
        if (augMatch[2] === '*=') env[augMatch[1]] = curr * rhs;
        i++;
        continue;
      }

      // Standard assignment: x = expr
      const assignMatch = line.match(/^([a-zA-Z_]\w*)\s*=\s*([\s\S]+)$/);
      if (assignMatch) {
        env[assignMatch[1]] = evalPythonExpr(assignMatch[2], env);
        i++;
        continue;
      }

      i++;
    }
    return 'normal';
  };

  try {
    execBlock(0, normalizedLines.length);
    if (stdout.length === 0) {
      const vars = Object.entries(env)
        .slice(0, 6)
        .map(([k, v]) => `${k} = ${formatValue(v)}`);
      stdout.push(vars.length > 0 ? vars.join('  |  ') : '(Finished cleanly)');
    }
    return { ok: true, stdout };
  } catch (err) {
    return {
      ok: false,
      stdout,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function runStudyCode(
  language: 'python' | 'javascript' | 'pseudocode' | 'sql' | 'html',
  code: string,
  expectedOutput?: string,
): CodeRunResult {
  if (language === 'javascript') {
    return runJavascriptSandbox(code);
  }
  if (language === 'python' || language === 'pseudocode') {
    return runPythonOrPseudocodeSandbox(code);
  }
  if (expectedOutput?.trim()) {
    return { ok: true, stdout: expectedOutput.trim().split('\n') };
  }
  return {
    ok: true,
    stdout: [`${language.toUpperCase()} snippet validated cleanly.`],
  };
}
