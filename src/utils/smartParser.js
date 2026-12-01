/**
 * Smart Input Helpers for Enterprise UX:
 * 1. Safe arithmetic expression evaluator (no eval) for Excel-like amount formulas (e.g. "450+350", "4*600")
 * 2. Smart auto-categorization from item title keywords
 * 3. Bulk member name parser ("Aman, Priya, Kabir")
 */

/**
 * Safely parses and evaluates simple arithmetic (+, -, *, /, parentheses)
 * Returns { value: number|null, isExpression: boolean }
 */
export function evaluateMathExpression(rawInput) {
  if (rawInput === null || rawInput === undefined) {
    return { value: null, isExpression: false };
  }

  const cleaned = String(rawInput)
    .replace(/[₹$€£,\s]/g, '')
    .trim();

  if (!cleaned) {
    return { value: null, isExpression: false };
  }

  // Plain number fast-path
  if (/^\d+(\.\d+)?$/.test(cleaned)) {
    const num = parseFloat(cleaned);
    return { value: Number.isFinite(num) ? num : null, isExpression: false };
  }

  // Reject anything other than digits, operators, decimal point, and parentheses
  if (!/^[0-9+\-*/().]+$/.test(cleaned)) {
    return { value: null, isExpression: true };
  }

  // Recursive descent parser: expr -> term (('+' | '-') term)*
  let pos = 0;

  const parseExpr = () => {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < cleaned.length && (cleaned[pos] === '+' || cleaned[pos] === '-')) {
      const op = cleaned[pos++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = () => {
    let left = parseFactor();
    if (left === null) return null;
    while (pos < cleaned.length && (cleaned[pos] === '*' || cleaned[pos] === '/')) {
      const op = cleaned[pos++];
      const right = parseFactor();
      if (right === null) return null;
      if (op === '/') {
        if (right === 0) return null;
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  };

  const parseFactor = () => {
    if (pos >= cleaned.length) return null;
    if (cleaned[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (cleaned[pos] === '-') {
      pos++;
      const val = parseFactor();
      return val === null ? null : -val;
    }
    if (cleaned[pos] === '(') {
      pos++;
      const val = parseExpr();
      if (val === null || cleaned[pos] !== ')') return null;
      pos++;
      return val;
    }

    const start = pos;
    let dots = 0;
    while (pos < cleaned.length && ((cleaned[pos] >= '0' && cleaned[pos] <= '9') || cleaned[pos] === '.')) {
      if (cleaned[pos] === '.') dots++;
      if (dots > 1) return null;
      pos++;
    }
    if (pos === start) return null;
    const num = parseFloat(cleaned.slice(start, pos));
    return Number.isFinite(num) ? num : null;
  };

  const result = parseExpr();
  if (result === null || pos !== cleaned.length || !Number.isFinite(result)) {
    return { value: null, isExpression: true };
  }

  const rounded = Math.round(result * 100) / 100;
  return {
    value: rounded > 0 ? rounded : null,
    isExpression: true
  };
}

const CATEGORY_KEYWORDS = [
  {
    id: 'accommodation',
    words: ['hotel', 'villa', 'resort', 'stay', 'room', 'airbnb', 'oyo', 'hostel', 'lodge', 'cottage', 'homestay', 'night', 'nights']
  },
  {
    id: 'food',
    words: ['food', 'dinner', 'lunch', 'breakfast', 'brunch', 'snack', 'snacks', 'coffee', 'tea', 'chai', 'cafe', 'restaurant', 'pizza', 'burger', 'biryani', 'seafood', 'shack', 'drink', 'drinks', 'beer', 'wine', 'bar', 'cake', 'sweet', 'thali', 'meal', 'zomato', 'swiggy', 'icecream', 'water']
  },
  {
    id: 'travel',
    words: ['cab', 'taxi', 'uber', 'ola', 'auto', 'rickshaw', 'bus', 'train', 'flight', 'petrol', 'diesel', 'fuel', 'scooty', 'scooter', 'bike', 'car', 'rental', 'toll', 'parking', 'metro', 'ferry', 'airport', 'railway']
  },
  {
    id: 'gift',
    words: ['gift', 'wedding', 'present', 'bouquet', 'flower', 'flowers', 'hamper', 'voucher', 'ring', 'watch', 'espresso', 'registry', 'shagun', 'envelope', 'keepsake', 'anniversary']
  },
  {
    id: 'activities',
    words: ['scuba', 'dive', 'diving', 'jet', 'ski', 'boat', 'cruise', 'safari', 'trek', 'museum', 'club', 'entry', 'pass', 'ticket', 'tickets', 'movie', 'show', 'game', 'spa', 'massage', 'rafting', 'parasailing', 'watersports']
  },
  {
    id: 'shopping',
    words: ['shop', 'shopping', 'amazon', 'flipkart', 'myntra', 'grocery', 'groceries', 'medicine', 'pharmacy', 'supplies', 'sunscreen', 'clothes', 'mall', 'mart']
  }
];

/**
 * Predicts expense category based on item title keywords
 */
export function guessCategoryFromTitle(title) {
  if (!title || !title.trim()) return null;
  const words = title.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  for (const group of CATEGORY_KEYWORDS) {
    if (words.some(w => group.words.includes(w))) {
      return group.id;
    }
  }
  return null;
}

/**
 * Parses comma/newline/semicolon separated member names, skipping duplicates
 */
export function parseMemberNames(rawText, existingNames = []) {
  if (!rawText || !rawText.trim()) return [];
  const existingSet = new Set(existingNames.map(n => n.trim().toLowerCase()));
  const seen = new Set();
  const result = [];

  rawText
    .split(/[,;\n\r]+/)
    .map(part => part.trim())
    .filter(Boolean)
    .forEach(name => {
      const key = name.toLowerCase();
      if (!existingSet.has(key) && !seen.has(key)) {
        seen.add(key);
        result.push(name);
      }
    });

  return result;
}
