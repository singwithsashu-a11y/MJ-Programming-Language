export interface Span {
  line: number;
  column: number;
  offset: number;
  length: number;
}

export enum TokenKind {
  // Keywords
  App = 'App',
  Let = 'Let',
  Const = 'Const',
  Fn = 'Fn',
  Return = 'Return',
  If = 'If',
  Else = 'Else',
  While = 'While',
  For = 'For',
  In = 'In',
  Break = 'Break',
  Continue = 'Continue',
  True = 'True',
  False = 'False',
  Null = 'Null',

  // Identifiers & Literals
  Identifier = 'Identifier',
  Int = 'Int',
  Float = 'Float',
  String = 'String',

  // Arithmetic & Assignment
  Plus = 'Plus',
  Minus = 'Minus',
  Star = 'Star',
  Slash = 'Slash',
  Percent = 'Percent',
  Assign = 'Assign',
  PlusEq = 'PlusEq',
  MinusEq = 'MinusEq',
  StarEq = 'StarEq',
  SlashEq = 'SlashEq',
  Arrow = 'Arrow',

  // Comparison
  EqEq = 'EqEq',
  NotEq = 'NotEq',
  Less = 'Less',
  LessEq = 'LessEq',
  Greater = 'Greater',
  GreaterEq = 'GreaterEq',

  // Logical
  AndAnd = 'AndAnd',
  OrOr = 'OrOr',
  Bang = 'Bang',

  // Range
  DotDot = 'DotDot',
  DotDotEq = 'DotDotEq',

  // Delimiters
  LParen = 'LParen',
  RParen = 'RParen',
  LBrace = 'LBrace',
  RBrace = 'RBrace',
  LBracket = 'LBracket',
  RBracket = 'RBracket',
  Comma = 'Comma',
  Semicolon = 'Semicolon',
  Colon = 'Colon',
  Dot = 'Dot',

  // Structure
  Newline = 'Newline',
  Eof = 'Eof',
}

export interface Token {
  kind: TokenKind;
  lexeme: string;
  span: Span;
}

export interface MjDiagnostic {
  stage: 'lexer' | 'parser' | 'semantic' | 'interpreter' | 'compiler' | 'vm';
  severity: 'error' | 'warning';
  code: string;
  message: string;
  span?: Span;
}

export const KEYWORDS: Record<string, TokenKind> = {
  app: TokenKind.App,
  let: TokenKind.Let,
  const: TokenKind.Const,
  fn: TokenKind.Fn,
  return: TokenKind.Return,
  if: TokenKind.If,
  else: TokenKind.Else,
  while: TokenKind.While,
  for: TokenKind.For,
  in: TokenKind.In,
  break: TokenKind.Break,
  continue: TokenKind.Continue,
  true: TokenKind.True,
  false: TokenKind.False,
  null: TokenKind.Null,
  and: TokenKind.AndAnd,
  or: TokenKind.OrOr,
  not: TokenKind.Bang,
};
