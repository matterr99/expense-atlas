/**
 * Safely evaluates simple arithmetic expressions like "=1500+14", "486.2*30", "=13834.11/2".
 * Supports +, -, *, /, parentheses, and both comma/dot decimals cleanly.
 */
export function evaluateMathExpression(input) {
  if (typeof input === 'number') {
    return Number.isFinite(input) ? input : 0;
  }
  const raw = String(input ?? '').trim();
  if (!raw) return 0;

  let expr = raw.startsWith('=') ? raw.slice(1).trim() : raw;

  // Normalize each numeric token independently to support both US (1,500.50) and VZLA/EU (1.500,50) formats
  expr = expr.replace(/\d+(?:[.,]\d+)*/g, (token) => {
    const hasDot = token.includes('.');
    const hasComma = token.includes(',');
    if (hasDot && hasComma) {
      return token.lastIndexOf(',') > token.lastIndexOf('.')
        ? token.replace(/\./g, '').replace(',', '.')
        : token.replace(/,/g, '');
    }
    if (hasComma && !hasDot) {
      // Single comma with 1-2 trailing digits (or multiple digits != 3) is decimal; 1,000 is thousands
      const parts = token.split(',');
      if (parts.length === 2 && parts[1].length !== 3) {
        return `${parts[0]}.${parts[1]}`;
      }
      return token.replace(/,/g, '');
    }
    if (hasDot && !hasComma) {
      // Multiple dots like 1.500.000 are thousands separators
      const parts = token.split('.');
      if (parts.length > 2) {
        return token.replace(/\./g, '');
      }
    }
    return token;
  });

  // Only allow digits, decimal points, whitespace, parentheses, and + - * /
  if (!/^[0-9+\-*/().\s]+$/.test(expr)) {
    const parsed = parseFloat(expr);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  try {
    // Tokenize & recursive-descent parse (no eval / Function needed, 100% CSP-safe)
    const tokens = expr.match(/(\d+\.?\d*|\.\d+|[+\-*/()])/g);
    if (!tokens || !tokens.length) return 0;
    let pos = 0;

    function peek() {
      return tokens[pos];
    }
    function consume() {
      return tokens[pos++];
    }

    function parseExpr() {
      let left = parseTerm();
      while (peek() === '+' || peek() === '-') {
        const op = consume();
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parseFactor();
      while (peek() === '*' || peek() === '/') {
        const op = consume();
        const right = parseFactor();
        left = op === '*' ? left * right : right !== 0 ? left / right : 0;
      }
      return left;
    }

    function parseFactor() {
      if (peek() === '+') {
        consume();
        return parseFactor();
      }
      if (peek() === '-') {
        consume();
        return -parseFactor();
      }
      if (peek() === '(') {
        consume();
        const val = parseExpr();
        if (peek() === ')') consume();
        return val;
      }
      const num = parseFloat(consume());
      return Number.isFinite(num) ? num : 0;
    }

    const result = parseExpr();
    return Number.isFinite(result) ? Math.round(result * 10000) / 10000 : 0;
  } catch {
    return 0;
  }
}

export function isFormulaString(val) {
  const s = String(val ?? '').trim();
  return s.startsWith('=') || /[+\-*/]/.test(s.slice(1));
}
