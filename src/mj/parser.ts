import {
  BinaryOp,
  BlockStmt,
  Expr,
  IfStmt,
  Program,
  Stmt,
} from './ast';
import { lex } from './lexer';
import { MjDiagnostic, Span, Token, TokenKind } from './tokens';

export interface ParseResult {
  program: Program;
  errors: MjDiagnostic[];
}

class ParseError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly token: Token
  ) {
    super(message);
  }
}

const I64_MIN = -9223372036854775808n;
const I64_MAX = 9223372036854775807n;

export class Parser {
  private readonly tokens: Token[];
  private current = 0;
  private readonly errors: MjDiagnostic[] = [];

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  public parse(): ParseResult {
    const statements: Stmt[] = [];
    this.skipSeparators();

    while (!this.isAtEnd()) {
      try {
        statements.push(this.parseStatement());
      } catch (err) {
        if (err instanceof ParseError) {
          this.errors.push({
            stage: 'parser',
            severity: 'error',
            code: err.code,
            message: err.message,
            span: err.token.span,
          });
          this.synchronize();
        } else {
          throw err;
        }
      }
      this.skipSeparators();
    }

    return {
      program: { kind: 'Program', statements },
      errors: this.errors,
    };
  }

  private parseStatement(): Stmt {
    if (this.check(TokenKind.App)) return this.parseAppDecl();
    if (this.check(TokenKind.Let)) return this.parseLetDecl();
    if (this.check(TokenKind.Const)) return this.parseConstDecl();
    if (this.check(TokenKind.Fn)) return this.parseFnDecl();
    if (this.check(TokenKind.Return)) return this.parseReturnStmt();
    if (this.check(TokenKind.If)) return this.parseIfStmt();
    if (this.check(TokenKind.While)) return this.parseWhileStmt();
    if (this.check(TokenKind.For)) return this.parseForStmt();
    if (this.check(TokenKind.Break)) {
      const tok = this.advance();
      this.consumeStatementEnd();
      return { kind: 'Break', span: tok.span };
    }
    if (this.check(TokenKind.Continue)) {
      const tok = this.advance();
      this.consumeStatementEnd();
      return { kind: 'Continue', span: tok.span };
    }
    if (this.check(TokenKind.LBrace)) {
      return this.parseBlock();
    }

    const expr = this.parseExpression();
    this.consumeStatementEnd();
    return { kind: 'ExprStmt', expression: expr, span: expr.span };
  }

  private parseOptionalTypeAnnotation(): string | undefined {
    if (!this.match(TokenKind.Colon)) return undefined;
    const typeTok = this.expect(
      TokenKind.Identifier,
      'E1024',
      "Expected type name after ':' (e.g. int, float, bool, string, array)"
    );
    return typeTok.lexeme;
  }

  private parseAppDecl(): Stmt {
    const kw = this.advance();
    const nameTok = this.expect(
      TokenKind.String,
      'E1001',
      "Expected application name string after 'app'"
    );
    this.consumeStatementEnd();
    return { kind: 'AppDecl', name: nameTok.lexeme, span: kw.span };
  }

  private parseLetDecl(): Stmt {
    const kw = this.advance();
    const nameTok = this.expect(
      TokenKind.Identifier,
      'E1002',
      "Expected variable name after 'let'"
    );
    const typeAnnotation = this.parseOptionalTypeAnnotation();
    this.expect(TokenKind.Assign, 'E1003', `Expected '=' after variable '${nameTok.lexeme}'`);
    const initializer = this.parseExpression();
    this.consumeStatementEnd();
    return { kind: 'LetDecl', name: nameTok.lexeme, typeAnnotation, initializer, span: kw.span };
  }

  private parseConstDecl(): Stmt {
    const kw = this.advance();
    const nameTok = this.expect(
      TokenKind.Identifier,
      'E1004',
      "Expected constant name after 'const'"
    );
    const typeAnnotation = this.parseOptionalTypeAnnotation();
    this.expect(TokenKind.Assign, 'E1005', `Expected '=' after constant '${nameTok.lexeme}'`);
    const initializer = this.parseExpression();
    this.consumeStatementEnd();
    return { kind: 'ConstDecl', name: nameTok.lexeme, typeAnnotation, initializer, span: kw.span };
  }

  private parseFnDecl(): Stmt {
    const kw = this.advance();
    const nameTok = this.expect(
      TokenKind.Identifier,
      'E1006',
      "Expected function name after 'fn'"
    );
    this.expect(TokenKind.LParen, 'E1007', `Expected '(' after function name '${nameTok.lexeme}'`);
    const params: string[] = [];
    const paramTypes: Array<string | undefined> = [];
    this.skipNewlines();
    if (!this.check(TokenKind.RParen)) {
      do {
        this.skipNewlines();
        const param = this.expect(
          TokenKind.Identifier,
          'E1008',
          'Expected parameter name in function declaration'
        );
        params.push(param.lexeme);
        paramTypes.push(this.parseOptionalTypeAnnotation());
        this.skipNewlines();
      } while (this.match(TokenKind.Comma));
    }
    this.expect(TokenKind.RParen, 'E1009', "Expected ')' after function parameters");
    let returnType: string | undefined;
    if (this.match(TokenKind.Arrow)) {
      const rt = this.expect(
        TokenKind.Identifier,
        'E1025',
        "Expected return type identifier after '->'"
      );
      returnType = rt.lexeme;
    }
    this.skipNewlines();
    const body = this.parseBlock();
    return {
      kind: 'FnDecl',
      name: nameTok.lexeme,
      params,
      paramTypes,
      returnType,
      body,
      span: kw.span,
    };
  }

  private parseReturnStmt(): Stmt {
    const kw = this.advance();
    if (
      this.check(TokenKind.Newline) ||
      this.check(TokenKind.Semicolon) ||
      this.check(TokenKind.RBrace) ||
      this.isAtEnd()
    ) {
      this.consumeStatementEnd();
      return { kind: 'Return', value: null, span: kw.span };
    }
    const value = this.parseExpression();
    this.consumeStatementEnd();
    return { kind: 'Return', value, span: kw.span };
  }

  private parseIfStmt(): IfStmt {
    const kw = this.advance();
    const condition = this.parseExpression();
    this.skipNewlines();
    const thenBranch = this.parseBlock();
    this.skipNewlines();

    let elseBranch: BlockStmt | IfStmt | null = null;
    if (this.match(TokenKind.Else)) {
      this.skipNewlines();
      if (this.check(TokenKind.If)) {
        elseBranch = this.parseIfStmt();
      } else {
        elseBranch = this.parseBlock();
      }
    }

    return {
      kind: 'If',
      condition,
      thenBranch,
      elseBranch,
      span: kw.span,
    };
  }

  private parseWhileStmt(): Stmt {
    const kw = this.advance();
    const condition = this.parseExpression();
    this.skipNewlines();
    const body = this.parseBlock();
    return { kind: 'While', condition, body, span: kw.span };
  }

  private parseForStmt(): Stmt {
    const kw = this.advance();
    const varTok = this.expect(
      TokenKind.Identifier,
      'E1010',
      "Expected loop variable name after 'for'"
    );
    this.expect(TokenKind.In, 'E1011', "Expected 'in' after loop variable");
    const iterable = this.parseExpression();
    this.skipNewlines();
    const body = this.parseBlock();
    return { kind: 'For', variable: varTok.lexeme, iterable, body, span: kw.span };
  }

  private parseBlock(): BlockStmt {
    const open = this.expect(TokenKind.LBrace, 'E1012', "Expected '{' to start block");
    const statements: Stmt[] = [];
    this.skipSeparators();
    while (!this.check(TokenKind.RBrace) && !this.isAtEnd()) {
      statements.push(this.parseStatement());
      this.skipSeparators();
    }
    this.expect(TokenKind.RBrace, 'E1013', "Expected '}' to close block");
    return { kind: 'Block', statements, span: open.span };
  }

  private parseExpression(): Expr {
    return this.parseAssignment();
  }

  private parseAssignment(): Expr {
    const expr = this.parseOr();

    if (
      this.check(TokenKind.Assign) ||
      this.check(TokenKind.PlusEq) ||
      this.check(TokenKind.MinusEq) ||
      this.check(TokenKind.StarEq) ||
      this.check(TokenKind.SlashEq)
    ) {
      const opTok = this.advance();
      const rawValue = this.parseAssignment();

      const compoundOp: BinaryOp | null =
        opTok.kind === TokenKind.PlusEq
          ? '+'
          : opTok.kind === TokenKind.MinusEq
            ? '-'
            : opTok.kind === TokenKind.StarEq
              ? '*'
              : opTok.kind === TokenKind.SlashEq
                ? '/'
                : null;

      const value: Expr = compoundOp
        ? {
            kind: 'Binary',
            operator: compoundOp,
            left: expr,
            right: rawValue,
            span: expr.span,
          }
        : rawValue;

      if (expr.kind === 'Identifier') {
        return { kind: 'Assign', name: expr.name, value, span: expr.span };
      }
      if (expr.kind === 'Index') {
        return {
          kind: 'IndexAssign',
          target: expr.target,
          index: expr.index,
          value,
          span: expr.span,
        };
      }
      throw new ParseError(
        'E1014',
        'Invalid assignment target; expected identifier or array index',
        opTok
      );
    }
    return expr;
  }

  private parseOr(): Expr {
    let expr = this.parseAnd();
    while (this.match(TokenKind.OrOr)) {
      const right = this.parseAnd();
      expr = { kind: 'Binary', operator: '||', left: expr, right, span: expr.span };
    }
    return expr;
  }

  private parseAnd(): Expr {
    let expr = this.parseEquality();
    while (this.match(TokenKind.AndAnd)) {
      const right = this.parseEquality();
      expr = { kind: 'Binary', operator: '&&', left: expr, right, span: expr.span };
    }
    return expr;
  }

  private parseEquality(): Expr {
    let expr = this.parseComparison();
    while (this.check(TokenKind.EqEq) || this.check(TokenKind.NotEq)) {
      const opTok = this.advance();
      const operator: BinaryOp = opTok.kind === TokenKind.EqEq ? '==' : '!=';
      const right = this.parseComparison();
      expr = { kind: 'Binary', operator, left: expr, right, span: expr.span };
    }
    return expr;
  }

  private parseComparison(): Expr {
    let expr = this.parseRange();
    while (
      this.check(TokenKind.Less) ||
      this.check(TokenKind.LessEq) ||
      this.check(TokenKind.Greater) ||
      this.check(TokenKind.GreaterEq)
    ) {
      const opTok = this.advance();
      const map: Record<string, BinaryOp> = {
        [TokenKind.Less]: '<',
        [TokenKind.LessEq]: '<=',
        [TokenKind.Greater]: '>',
        [TokenKind.GreaterEq]: '>=',
      };
      const right = this.parseRange();
      expr = { kind: 'Binary', operator: map[opTok.kind], left: expr, right, span: expr.span };
    }
    return expr;
  }

  private parseRange(): Expr {
    let expr = this.parseTerm();
    if (this.check(TokenKind.DotDot) || this.check(TokenKind.DotDotEq)) {
      const opTok = this.advance();
      const end = this.parseTerm();
      expr = {
        kind: 'Range',
        start: expr,
        end,
        inclusive: opTok.kind === TokenKind.DotDotEq,
        span: expr.span,
      };
    }
    return expr;
  }

  private parseTerm(): Expr {
    let expr = this.parseFactor();
    while (this.check(TokenKind.Plus) || this.check(TokenKind.Minus)) {
      const opTok = this.advance();
      const operator: BinaryOp = opTok.kind === TokenKind.Plus ? '+' : '-';
      const right = this.parseFactor();
      expr = { kind: 'Binary', operator, left: expr, right, span: expr.span };
    }
    return expr;
  }

  private parseFactor(): Expr {
    let expr = this.parseUnary();
    while (
      this.check(TokenKind.Star) ||
      this.check(TokenKind.Slash) ||
      this.check(TokenKind.Percent)
    ) {
      const opTok = this.advance();
      const operator: BinaryOp =
        opTok.kind === TokenKind.Star ? '*' : opTok.kind === TokenKind.Slash ? '/' : '%';
      const right = this.parseUnary();
      expr = { kind: 'Binary', operator, left: expr, right, span: expr.span };
    }
    return expr;
  }

  private parseUnary(): Expr {
    if (this.check(TokenKind.Minus) || this.check(TokenKind.Bang)) {
      const opTok = this.advance();
      const operand = this.parseUnary();
      return {
        kind: 'Unary',
        operator: opTok.kind === TokenKind.Minus ? '-' : '!',
        operand,
        span: opTok.span,
      };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): Expr {
    let expr = this.parsePrimary();
    while (true) {
      if (this.match(TokenKind.LParen)) {
        const args: Expr[] = [];
        this.skipNewlines();
        if (!this.check(TokenKind.RParen)) {
          do {
            this.skipNewlines();
            args.push(this.parseExpression());
            this.skipNewlines();
          } while (this.match(TokenKind.Comma));
        }
        this.expect(TokenKind.RParen, 'E1015', "Expected ')' after call arguments");
        expr = { kind: 'Call', callee: expr, args, span: expr.span };
      } else if (this.match(TokenKind.LBracket)) {
        const index = this.parseExpression();
        this.expect(TokenKind.RBracket, 'E1016', "Expected ']' after index expression");
        expr = { kind: 'Index', target: expr, index, span: expr.span };
      } else {
        break;
      }
    }
    return expr;
  }

  private expandInterpolatedString(raw: string, span: Span, tok: Token): Expr {
    if (!raw.includes('${')) {
      return { kind: 'StringLiteral', value: raw.replace(/\\\$/g, '$'), span };
    }

    const parts: Expr[] = [];
    let i = 0;
    let literalBuf = '';

    while (i < raw.length) {
      if (raw[i] === '\\' && raw[i + 1] === '$') {
        literalBuf += '$';
        i += 2;
        continue;
      }
      if (raw[i] === '$' && raw[i + 1] === '{') {
        if (literalBuf.length > 0) {
          parts.push({ kind: 'StringLiteral', value: literalBuf, span });
          literalBuf = '';
        }
        i += 2;
        let depth = 1;
        const exprStart = i;
        while (i < raw.length && depth > 0) {
          if (raw[i] === '{') depth++;
          else if (raw[i] === '}') depth--;
          if (depth > 0) i++;
        }
        if (depth !== 0) {
          throw new ParseError('E1026', 'Unterminated string interpolation ${...}', tok);
        }
        const innerSrc = raw.slice(exprStart, i).trim();
        i++; // consume '}'
        if (innerSrc.length === 0) {
          throw new ParseError('E1027', 'Empty expression inside string interpolation ${}', tok);
        }
        const innerLex = lex(innerSrc);
        if (innerLex.errors.length > 0) {
          throw new ParseError(
            innerLex.errors[0].code,
            `In string interpolation: ${innerLex.errors[0].message}`,
            tok
          );
        }
        const innerParse = new Parser(innerLex.tokens).parse();
        if (innerParse.errors.length > 0 || innerParse.program.statements.length !== 1) {
          throw new ParseError(
            'E1028',
            `Invalid expression '${innerSrc}' inside string interpolation`,
            tok
          );
        }
        const stmt = innerParse.program.statements[0];
        if (stmt.kind !== 'ExprStmt') {
          throw new ParseError(
            'E1028',
            'String interpolation must contain an expression',
            tok
          );
        }
        parts.push({
          kind: 'Call',
          callee: { kind: 'Identifier', name: 'str', span },
          args: [stmt.expression],
          span,
        });
      } else {
        literalBuf += raw[i++];
      }
    }

    if (literalBuf.length > 0 || parts.length === 0) {
      parts.push({ kind: 'StringLiteral', value: literalBuf, span });
    }

    return parts.reduce((acc, next) => ({
      kind: 'Binary',
      operator: '+',
      left: acc,
      right: next,
      span,
    }));
  }

  private parsePrimary(): Expr {
    const tok = this.peek();

    if (this.match(TokenKind.Int)) {
      let val: bigint;
      try {
        val = BigInt(tok.lexeme);
      } catch {
        throw new ParseError('E1017', `Invalid integer literal '${tok.lexeme}'`, tok);
      }
      if (val < I64_MIN || val > I64_MAX) {
        throw new ParseError(
          'E1018',
          `Integer literal '${tok.lexeme}' overflows 64-bit signed integer range`,
          tok
        );
      }
      return { kind: 'IntLiteral', raw: tok.lexeme, value: val, span: tok.span };
    }

    if (this.match(TokenKind.Float)) {
      const val = Number(tok.lexeme);
      if (Number.isNaN(val)) {
        throw new ParseError('E1019', `Invalid float literal '${tok.lexeme}'`, tok);
      }
      return { kind: 'FloatLiteral', value: val, span: tok.span };
    }

    if (this.match(TokenKind.String)) {
      return this.expandInterpolatedString(tok.lexeme, tok.span, tok);
    }

    if (this.match(TokenKind.True)) {
      return { kind: 'BoolLiteral', value: true, span: tok.span };
    }

    if (this.match(TokenKind.False)) {
      return { kind: 'BoolLiteral', value: false, span: tok.span };
    }

    if (this.match(TokenKind.Null)) {
      return { kind: 'NullLiteral', span: tok.span };
    }

    if (this.match(TokenKind.Identifier)) {
      return { kind: 'Identifier', name: tok.lexeme, span: tok.span };
    }

    if (this.match(TokenKind.LParen)) {
      this.skipNewlines();
      const inner = this.parseExpression();
      this.skipNewlines();
      this.expect(TokenKind.RParen, 'E1020', "Expected ')' after grouped expression");
      return inner;
    }

    if (this.match(TokenKind.LBracket)) {
      const elements: Expr[] = [];
      this.skipNewlines();
      if (!this.check(TokenKind.RBracket)) {
        do {
          this.skipNewlines();
          if (this.check(TokenKind.RBracket)) break;
          elements.push(this.parseExpression());
          this.skipNewlines();
        } while (this.match(TokenKind.Comma));
      }
      this.expect(TokenKind.RBracket, 'E1021', "Expected ']' after array elements");
      return { kind: 'ArrayLiteral', elements, span: tok.span };
    }

    throw new ParseError(
      'E1022',
      `Unexpected token '${tok.lexeme || tok.kind}' while parsing expression`,
      tok
    );
  }

  private consumeStatementEnd(): void {
    if (
      this.isAtEnd() ||
      this.check(TokenKind.RBrace) ||
      this.match(TokenKind.Newline) ||
      this.match(TokenKind.Semicolon)
    ) {
      return;
    }
    throw new ParseError(
      'E1023',
      `Expected newline or ';' after statement, found '${this.peek().lexeme}'`,
      this.peek()
    );
  }

  private skipNewlines(): void {
    while (this.check(TokenKind.Newline)) {
      this.advance();
    }
  }

  private skipSeparators(): void {
    while (this.check(TokenKind.Newline) || this.check(TokenKind.Semicolon)) {
      this.advance();
    }
  }

  private synchronize(): void {
    while (!this.isAtEnd()) {
      if (this.previous().kind === TokenKind.Newline || this.previous().kind === TokenKind.Semicolon) {
        return;
      }
      switch (this.peek().kind) {
        case TokenKind.App:
        case TokenKind.Let:
        case TokenKind.Const:
        case TokenKind.Fn:
        case TokenKind.If:
        case TokenKind.While:
        case TokenKind.For:
        case TokenKind.Return:
          return;
        default:
          this.advance();
      }
    }
  }

  private expect(kind: TokenKind, code: string, message: string): Token {
    if (this.check(kind)) return this.advance();
    throw new ParseError(code, message, this.peek());
  }

  private match(kind: TokenKind): boolean {
    if (this.check(kind)) {
      this.advance();
      return true;
    }
    return false;
  }

  private check(kind: TokenKind): boolean {
    return this.peek().kind === kind;
  }

  private advance(): Token {
    if (!this.isAtEnd()) this.current++;
    return this.previous();
  }

  private isAtEnd(): boolean {
    return this.peek().kind === TokenKind.Eof;
  }

  private peek(): Token {
    return this.tokens[this.current];
  }

  private previous(): Token {
    return this.tokens[this.current - 1];
  }
}

export function parse(tokens: Token[]): ParseResult {
  return new Parser(tokens).parse();
}
