/**
 * Zero-eval recursive-descent mathematical & boolean expression evaluator
 * for AI-generated dynamic study UI widgets (`valueExpr` and `conditionExpr`).
 */

type Token =
  | { type: 'num'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'paren'; value: '(' | ')' }
  | { type: 'comma' };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  PI: Math.PI,
  e: Math.E,
  E: Math.E,
  true: 1,
  false: 0,
};

const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  min: (...a) => (a.length ? Math.min(...a) : 0),
  max: (...a) => (a.length ? Math.max(...a) : 0),
  abs: (x = 0) => Math.abs(x),
  sqrt: (x = 0) => (x >= 0 ? Math.sqrt(x) : 0),
  round: (x = 0, dp = 0) => {
    const f = Math.pow(10, Math.max(0, Math.min(6, Math.round(dp))));
    return Math.round(x * f) / f;
  },
  floor: (x = 0) => Math.floor(x),
  ceil: (x = 0) => Math.ceil(x),
  pow: (a = 0, b = 1) => Math.pow(a, b),
  sin: (x = 0) => Math.sin(x),
  cos: (x = 0) => Math.cos(x),
  tan: (x = 0) => Math.tan(x),
  asin: (x = 0) => (x >= -1 && x <= 1 ? Math.asin(x) : NaN),
  acos: (x = 0) => (x >= -1 && x <= 1 ? Math.acos(x) : NaN),
  atan: (x = 0) => Math.atan(x),
  exp: (x = 0) => Math.exp(x),
  log: (x = 1) => (x > 0 ? Math.log10(x) : 0),
  ln: (x = 1) => (x > 0 ? Math.log(x) : 0),
};

/**
 * Converts casual math expressions like "2x^2 - 3x + 1" or "y = 2(x + 1)" into explicit
 * operator form compatible with evaluateSafeExpression.
 */
export function normalizeMathExpression(raw: string): string {
  let s = raw
    .trim()
    .replace(/^(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, '')
    .replace(/[−–—]/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, 'pi')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');
  // Implicit multiplication: 2x -> 2*x, 2( -> 2*(, )x -> )*x, )( -> )*(, x( -> x*(
  s = s.replace(/(\d)(?=[A-Za-z(])/g, '$1*');
  s = s.replace(/\)(?=[A-Za-z0-9(])/g, ')*');
  s = s.replace(/\b([xy])\s*(?=\()/gi, '$1*');
  return s;
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i += 1;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i += 1;
      continue;
    }
    // Multi-char comparison / logical operators
    const two = expr.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '==' || two === '!=' || two === '&&' || two === '||') {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }
    if ('+-*/^%<>!'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(expr[i + 1] || ''))) {
      const m = expr.slice(i).match(/^\d*(?:\.\d+)?/);
      if (m && m[0]) {
        tokens.push({ type: 'num', value: parseFloat(m[0]) });
        i += m[0].length;
        continue;
      }
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = expr.slice(i).match(/^[A-Za-z_][A-Za-z0-9_.]*/);
      if (m) {
        tokens.push({ type: 'ident', value: m[0] });
        i += m[0].length;
        continue;
      }
    }
    // Skip unknown character safely
    i += 1;
  }
  return tokens;
}

function resolveIdentifier(name: string, state: Record<string, string | number | boolean>): number {
  const cleanName = name.startsWith('state.') ? name.slice(6) : name;
  if (Object.prototype.hasOwnProperty.call(CONSTANTS, cleanName)) {
    return CONSTANTS[cleanName];
  }
  if (Object.prototype.hasOwnProperty.call(state, cleanName)) {
    const val = state[cleanName];
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    if (typeof val === 'boolean') return val ? 1 : 0;
    if (typeof val === 'string') {
      const n = Number(val);
      return Number.isFinite(n) ? n : val.trim().length > 0 ? 1 : 0;
    }
  }
  return 0;
}

export function evaluateSafeExpression(
  expr: string,
  state: Record<string, string | number | boolean>,
): number {
  if (!expr || typeof expr !== 'string' || expr.length > 240) return 0;
  const tokens = tokenize(expr);
  if (tokens.length === 0) return 0;
  let pos = 0;

  const peek = () => tokens[pos];
  const peekOp = (): string | null => {
    const t = tokens[pos];
    return t && t.type === 'op' ? t.value : null;
  };
  const consume = () => tokens[pos++];

  function parseOr(): number {
    let left = parseAnd();
    while (peekOp() === '||') {
      consume();
      const right = parseAnd();
      left = left !== 0 || right !== 0 ? 1 : 0;
    }
    return left;
  }

  function parseAnd(): number {
    let left = parseComparison();
    while (peekOp() === '&&') {
      consume();
      const right = parseComparison();
      left = left !== 0 && right !== 0 ? 1 : 0;
    }
    return left;
  }

  function parseComparison(): number {
    let left = parseAddSub();
    while (true) {
      const op = peekOp();
      if (!op || !['<', '<=', '>', '>=', '==', '!='].includes(op)) break;
      consume();
      const right = parseAddSub();
      if (op === '<') left = left < right ? 1 : 0;
      else if (op === '<=') left = left <= right ? 1 : 0;
      else if (op === '>') left = left > right ? 1 : 0;
      else if (op === '>=') left = left >= right ? 1 : 0;
      else if (op === '==') left = Math.abs(left - right) < 1e-9 ? 1 : 0;
      else if (op === '!=') left = Math.abs(left - right) >= 1e-9 ? 1 : 0;
    }
    return left;
  }

  function parseAddSub(): number {
    let left = parseMulDiv();
    while (peekOp() === '+' || peekOp() === '-') {
      const op = peekOp()!;
      consume();
      const right = parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseMulDiv(): number {
    let left = parsePower();
    while (peekOp() === '*' || peekOp() === '/' || peekOp() === '%') {
      const op = peekOp()!;
      consume();
      const right = parsePower();
      if (op === '*') left = left * right;
      else if (op === '/') left = Math.abs(right) < 1e-12 ? 0 : left / right;
      else left = Math.abs(right) < 1e-12 ? 0 : left % right;
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peekOp() === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    const op = peekOp();
    if (op === '+' || op === '-' || op === '!') {
      consume();
      const val = parseUnary();
      if (op === '-') return -val;
      if (op === '!') return val === 0 ? 1 : 0;
      return val;
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) return 0;

    if (tok.type === 'num') {
      consume();
      return tok.value;
    }

    if (tok.type === 'paren' && tok.value === '(') {
      consume();
      const val = parseOr();
      if (peek()?.type === 'paren' && (peek() as { value: string }).value === ')') {
        consume();
      }
      return val;
    }

    if (tok.type === 'ident') {
      consume();
      const fnName = tok.value.toLowerCase();
      if (peek()?.type === 'paren' && (peek() as { value: string }).value === '(') {
        consume();
        const args: number[] = [];
        while (peek() && !(peek()?.type === 'paren' && (peek() as { value: string }).value === ')')) {
          args.push(parseOr());
          if (peek()?.type === 'comma') {
            consume();
          } else {
            break;
          }
        }
        if (peek()?.type === 'paren' && (peek() as { value: string }).value === ')') {
          consume();
        }
        const fn = FUNCTIONS[fnName];
        if (fn) {
          const out = fn(...args);
          return Number.isFinite(out) ? out : 0;
        }
        return args[0] ?? 0;
      }
      return resolveIdentifier(tok.value, state);
    }

    consume();
    return 0;
  }

  const result = parseOr();
  return Number.isFinite(result) ? Math.round(result * 1000) / 1000 : 0;
}

export function evaluateSafeCondition(
  conditionExpr: string | undefined,
  state: Record<string, string | number | boolean>,
): boolean {
  if (!conditionExpr || !conditionExpr.trim()) return true;
  return evaluateSafeExpression(conditionExpr, state) !== 0;
}
