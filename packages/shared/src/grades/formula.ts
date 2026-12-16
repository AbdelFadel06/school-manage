/**
 * Formules de calcul de la moyenne par matière, saisies par l'établissement.
 *
 * Exemple : « (I + D + C) / 3 »
 *
 * L'école saisit autant d'interrogations, de devoirs et de compositions qu'elle veut ;
 * la formule travaille sur leurs moyennes :
 *   I   moyenne des interrogations
 *   D   moyenne des devoirs
 *   C   moyenne des compositions
 * Pour les cas avancés, chaque note reste accessible : I1, I2…, D1, D2…, C1, C2…
 * Fonctions : MOY(a, b, …), MIN(a, b, …), MAX(a, b, …)
 * Opérateurs : + - * / et parenthèses. Nombres avec point ou virgule (« 0,5 »).
 * Séparateur d'arguments : « ; » (ou « , » entre des variables, ex. MOY(D1, D2)).
 *
 * Pas d'eval : la formule est analysée par un petit interpréteur, donc aucune exécution de code.
 */

export type FormulaNode =
  | { kind: 'number'; value: number }
  | { kind: 'variable'; name: string }
  | { kind: 'unary'; op: '-'; operand: FormulaNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/'; left: FormulaNode; right: FormulaNode }
  | { kind: 'call'; fn: FormulaFunction; args: FormulaNode[] };

export type FormulaFunction = 'MOY' | 'MIN' | 'MAX';
const FUNCTIONS: readonly FormulaFunction[] = ['MOY', 'MIN', 'MAX'];

const VARIABLE_PATTERN = /^[IDC]([1-9]\d?)?$/;

/**
 * Formule proposée par défaut : moyenne des interrogations + 2 devoirs, divisée par 3
 * (pratique courante au secondaire). Provisoire, à valider avec les écoles pilotes ;
 * chaque école la remplace par la sienne dans le paramétrage.
 */
export const DEFAULT_GRADE_FORMULA = '(I + 2 * D) / 3';

export class FormulaError extends Error {
  constructor(
    message: string,
    readonly position: number,
  ) {
    super(message);
    this.name = 'FormulaError';
  }
}

type Token =
  | { type: 'number'; value: number; pos: number }
  | { type: 'ident'; value: string; pos: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/'; pos: number }
  | { type: 'lparen' | 'rparen' | 'comma' | 'end'; pos: number };

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const ch = source[i] ?? '';
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    // Nombre : « 3 », « 0.5 » ou « 0,5 » (la virgule est décimale seulement entre deux chiffres)
    const num = /^\d+(?:[.,]\d+)?/.exec(source.slice(i));
    if (num) {
      tokens.push({ type: 'number', value: Number(num[0].replace(',', '.')), pos: i });
      i += num[0].length;
      continue;
    }
    const ident = /^[A-Za-z][A-Za-z0-9]*/.exec(source.slice(i));
    if (ident) {
      tokens.push({ type: 'ident', value: ident[0].toUpperCase(), pos: i });
      i += ident[0].length;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', value: ch, pos: i });
    } else if (ch === '×') {
      tokens.push({ type: 'op', value: '*', pos: i });
    } else if (ch === '(') {
      tokens.push({ type: 'lparen', pos: i });
    } else if (ch === ')') {
      tokens.push({ type: 'rparen', pos: i });
    } else if (ch === ';' || ch === ',') {
      tokens.push({ type: 'comma', pos: i });
    } else {
      throw new FormulaError(`Caractère non autorisé « ${ch} »`, i);
    }
    i++;
  }
  tokens.push({ type: 'end', pos: source.length });
  return tokens;
}

/** Analyse une formule et renvoie son arbre. Lève une FormulaError avec un message en français. */
export function parseFormula(source: string): FormulaNode {
  if (source.trim() === '') throw new FormulaError('La formule est vide', 0);
  const tokens = tokenize(source);
  let index = 0;

  const peek = (): Token => tokens[index] as Token;
  const next = (): Token => tokens[index++] as Token;

  function expression(): FormulaNode {
    let node = term();
    for (let t = peek(); t.type === 'op' && (t.value === '+' || t.value === '-'); t = peek()) {
      next();
      node = { kind: 'binary', op: t.value, left: node, right: term() };
    }
    return node;
  }

  function term(): FormulaNode {
    let node = unary();
    for (let t = peek(); t.type === 'op' && (t.value === '*' || t.value === '/'); t = peek()) {
      next();
      node = { kind: 'binary', op: t.value, left: node, right: unary() };
    }
    return node;
  }

  function unary(): FormulaNode {
    const t = peek();
    if (t.type === 'op' && t.value === '-') {
      next();
      return { kind: 'unary', op: '-', operand: unary() };
    }
    return primary();
  }

  function primary(): FormulaNode {
    const t = next();
    if (t.type === 'number') return { kind: 'number', value: t.value };
    if (t.type === 'lparen') {
      const node = expression();
      if (next().type !== 'rparen') throw new FormulaError('Parenthèse fermante manquante', t.pos);
      return node;
    }
    if (t.type === 'ident') {
      if (peek().type === 'lparen') {
        if (!FUNCTIONS.includes(t.value as FormulaFunction)) {
          throw new FormulaError(`Fonction inconnue « ${t.value} »`, t.pos);
        }
        next();
        const args: FormulaNode[] = [expression()];
        while (peek().type === 'comma') {
          next();
          args.push(expression());
        }
        if (next().type !== 'rparen')
          throw new FormulaError('Parenthèse fermante manquante', t.pos);
        return { kind: 'call', fn: t.value as FormulaFunction, args };
      }
      if (!VARIABLE_PATTERN.test(t.value)) {
        throw new FormulaError(`Variable inconnue « ${t.value} »`, t.pos);
      }
      return { kind: 'variable', name: t.value };
    }
    throw new FormulaError('Expression incomplète', t.pos);
  }

  const tree = expression();
  const rest = peek();
  if (rest.type !== 'end') throw new FormulaError('Élément inattendu', rest.pos);
  return tree;
}

/** Liste les variables utilisées par une formule (ex. pour savoir quelles notes sont exigées). */
export function formulaVariables(node: FormulaNode): string[] {
  const found = new Set<string>();
  const walk = (n: FormulaNode): void => {
    if (n.kind === 'variable') found.add(n.name);
    else if (n.kind === 'unary') walk(n.operand);
    else if (n.kind === 'binary') {
      walk(n.left);
      walk(n.right);
    } else if (n.kind === 'call') n.args.forEach(walk);
  };
  walk(node);
  return [...found];
}

export type FormulaResult =
  | { ok: true; value: number }
  | { ok: false; reason: 'missing'; missing: string[] }
  | { ok: false; reason: 'division_by_zero' };

/**
 * Évalue une formule. Si une note utilisée manque, renvoie la liste des notes manquantes
 * (la moyenne n'est alors pas calculable) plutôt que de supposer 0.
 */
export function evaluateFormula(
  node: FormulaNode,
  variables: Readonly<Record<string, number | undefined>>,
): FormulaResult {
  const missing = formulaVariables(node).filter((name) => variables[name] === undefined);
  if (missing.length > 0) return { ok: false, reason: 'missing', missing };

  let divisionByZero = false;
  const evalNode = (n: FormulaNode): number => {
    switch (n.kind) {
      case 'number':
        return n.value;
      case 'variable':
        return variables[n.name] as number;
      case 'unary':
        return -evalNode(n.operand);
      case 'binary': {
        const l = evalNode(n.left);
        const r = evalNode(n.right);
        if (n.op === '+') return l + r;
        if (n.op === '-') return l - r;
        if (n.op === '*') return l * r;
        if (r === 0) {
          divisionByZero = true;
          return 0;
        }
        return l / r;
      }
      case 'call': {
        const values = n.args.map(evalNode);
        if (n.fn === 'MIN') return Math.min(...values);
        if (n.fn === 'MAX') return Math.max(...values);
        return values.reduce((a, b) => a + b, 0) / values.length;
      }
    }
  };

  const value = evalNode(node);
  if (divisionByZero) return { ok: false, reason: 'division_by_zero' };
  return { ok: true, value };
}

/**
 * Vérifie qu'une formule saisie dans le paramétrage est utilisable : syntaxe correcte,
 * et résultat entre 0 et 20 quand toutes les notes valent 0, 10 ou 20.
 */
export function validateFormula(
  source: string,
): { ok: true; variables: string[] } | { ok: false; message: string } {
  let tree: FormulaNode;
  try {
    tree = parseFormula(source);
  } catch (error) {
    if (error instanceof FormulaError) return { ok: false, message: error.message };
    throw error;
  }
  const names = formulaVariables(tree);
  if (names.length === 0)
    return { ok: false, message: 'La formule doit utiliser au moins une note' };

  for (const grade of [0, 10, 20]) {
    const vars = Object.fromEntries(names.map((name) => [name, grade]));
    const result = evaluateFormula(tree, vars);
    if (!result.ok) return { ok: false, message: 'La formule contient une division par zéro' };
    if (result.value < -0.001 || result.value > 20.001) {
      const shown = String(Math.round(result.value * 100) / 100).replace('.', ',');
      // Piège fréquent : « I + D + C / 3 » ne divise que C. On propose la version avec parenthèses.
      const hint =
        tree.kind === 'binary' && tree.op === '+' && !source.includes('(')
          ? ` Ajoutez des parenthèses, par exemple « ${suggestParentheses(source)} ».`
          : '';
      return {
        ok: false,
        message: `Avec toutes les notes à ${grade}, la formule donne ${shown} : le résultat doit rester entre 0 et 20.${hint}`,
      };
    }
  }
  return { ok: true, variables: names };
}

/** « I + D + C / 3 » → « (I + D + C) / 3 » : entoure tout ce qui précède la dernière division. */
function suggestParentheses(source: string): string {
  const slash = source.lastIndexOf('/');
  if (slash === -1) return `(${source.trim()}) / 2`;
  return `(${source.slice(0, slash).trim()}) / ${source.slice(slash + 1).trim()}`;
}
