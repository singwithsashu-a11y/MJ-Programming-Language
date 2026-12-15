import { KEYWORDS, MjDiagnostic, Span, Token, TokenKind } from './tokens';

export interface LexResult {
  tokens: Token[];
  errors: MjDiagnostic[];
}

export class Lexer {
  private readonly source: string;
  private pos = 0;
  private line = 1;
  private column = 1;
  private readonly tokens: Token[] = [];
  private readonly errors: MjDiagnostic[] = [];

  constructor(source: string) {
    this.source = source;
  }

  public tokenize(): LexResult {
    while (!this.isAtEnd()) {
      this.scanToken();
    }

    this.tokens.push({
      kind: TokenKind.Eof,
      lexeme: '',
      span: { line: this.line, column: this.column, offset: this.pos, length: 0 },
    });

    return { tokens: this.tokens, errors: this.errors };
  }

  private isAtEnd(): boolean {
    return this.pos >= this.source.length;
  }

  private peek(offset = 0): string {
    const idx = this.pos + offset;
    return idx < this.source.length ? this.source[idx] : '\0';
  }

  private advance(): string {
    const ch = this.source[this.pos++];
    if (ch === '\n') {
      this.line++;
      this.column = 1;
    } else {
      this.column++;
    }
    return ch;
  }

  private match(expected: string): boolean {
    if (this.isAtEnd() || this.source[this.pos] !== expected) {
      return false;
    }
    this.advance();
    return true;
  }

  private makeSpan(startLine: number, startCol: number, startOffset: number): Span {
    return {
      line: startLine,
      column: startCol,
      offset: startOffset,
      length: Math.max(1, this.pos - startOffset),
    };
  }

  private addToken(kind: TokenKind, lexeme: string, span: Span): void {
    this.tokens.push({ kind, lexeme, span });
  }

  private scanToken(): void {
    const startLine = this.line;
    const startCol = this.column;
    const startOffset = this.pos;
    const ch = this.advance();

    switch (ch) {
      case ' ':
      case '\r':
      case '\t':
        return;

      case '\n':
        this.addToken(TokenKind.Newline, '\\n', this.makeSpan(startLine, startCol, startOffset));
        return;

      case '(':
        this.addToken(TokenKind.LParen, '(', this.makeSpan(startLine, startCol, startOffset));
        return;
      case ')':
        this.addToken(TokenKind.RParen, ')', this.makeSpan(startLine, startCol, startOffset));
        return;
      case '{':
        this.addToken(TokenKind.LBrace, '{', this.makeSpan(startLine, startCol, startOffset));
        return;
      case '}':
        this.addToken(TokenKind.RBrace, '}', this.makeSpan(startLine, startCol, startOffset));
        return;
      case '[':
        this.addToken(TokenKind.LBracket, '[', this.makeSpan(startLine, startCol, startOffset));
        return;
      case ']':
        this.addToken(TokenKind.RBracket, ']', this.makeSpan(startLine, startCol, startOffset));
        return;
      case ',':
        this.addToken(TokenKind.Comma, ',', this.makeSpan(startLine, startCol, startOffset));
        return;
      case ';':
        this.addToken(TokenKind.Semicolon, ';', this.makeSpan(startLine, startCol, startOffset));
        return;
      case ':':
        this.addToken(TokenKind.Colon, ':', this.makeSpan(startLine, startCol, startOffset));
        return;
      case '+':
        if (this.match('=')) {
          this.addToken(TokenKind.PlusEq, '+=', this.makeSpan(startLine, startCol, startOffset));
        } else {
          this.addToken(TokenKind.Plus, '+', this.makeSpan(startLine, startCol, startOffset));
        }
        return;
      case '-':
        if (this.match('>')) {
          this.addToken(TokenKind.Arrow, '->', this.makeSpan(startLine, startCol, startOffset));
        } else if (this.match('=')) {
          this.addToken(TokenKind.MinusEq, '-=', this.makeSpan(startLine, startCol, startOffset));
        } else {
          this.addToken(TokenKind.Minus, '-', this.makeSpan(startLine, startCol, startOffset));
        }
        return;
      case '*':
        if (this.match('=')) {
          this.addToken(TokenKind.StarEq, '*=', this.makeSpan(startLine, startCol, startOffset));
        } else {
          this.addToken(TokenKind.Star, '*', this.makeSpan(startLine, startCol, startOffset));
        }
        return;
      case '%':
        this.addToken(TokenKind.Percent, '%', this.makeSpan(startLine, startCol, startOffset));
        return;

      case '/':
        if (this.match('/')) {
          while (!this.isAtEnd() && this.peek() !== '\n') {
            this.advance();
          }
          return;
        }
        if (this.match('*')) {
          this.skipBlockComment(startLine, startCol, startOffset);
          return;
        }
        if (this.match('=')) {
          this.addToken(TokenKind.SlashEq, '/=', this.makeSpan(startLine, startCol, startOffset));
        } else {
          this.addToken(TokenKind.Slash, '/', this.makeSpan(startLine, startCol, startOffset));
        }
        return;

      case '=':
        if (this.match('=')) {
          this.addToken(TokenKind.EqEq, '==', this.makeSpan(startLine, startCol, startOffset));
        } else {
          this.addToken(TokenKind.Assign, '=', this.makeSpan(startLine, startCol, startOffset));
        }
        return;

      case '!':
        if (this.match('=')) {
          this.addToken(TokenKind.NotEq, '!=', this.makeSpan(startLine, startCol, startOffset));
        } else {
          this.addToken(TokenKind.Bang, '!', this.makeSpan(startLine, startCol, startOffset));
        }
        return;

      case '<':
        if (this.match('=')) {
          this.addToken(TokenKind.LessEq, '<=', this.makeSpan(startLine, startCol, startOffset));
        } else {
          this.addToken(TokenKind.Less, '<', this.makeSpan(startLine, startCol, startOffset));
        }
        return;

      case '>':
        if (this.match('=')) {
          this.addToken(TokenKind.GreaterEq, '>=', this.makeSpan(startLine, startCol, startOffset));
        } else {
          this.addToken(TokenKind.Greater, '>', this.makeSpan(startLine, startCol, startOffset));
        }
        return;

      case '&':
        if (this.match('&')) {
          this.addToken(TokenKind.AndAnd, '&&', this.makeSpan(startLine, startCol, startOffset));
        } else {
          this.errors.push({
            stage: 'lexer',
            severity: 'error',
            code: 'E0001',
            message: "Unexpected character '&'. Did you mean '&&'?",
            span: this.makeSpan(startLine, startCol, startOffset),
          });
        }
        return;

      case '|':
        if (this.match('|')) {
          this.addToken(TokenKind.OrOr, '||', this.makeSpan(startLine, startCol, startOffset));
        } else {
          this.errors.push({
            stage: 'lexer',
            severity: 'error',
            code: 'E0002',
            message: "Unexpected character '|'. Did you mean '||'?",
            span: this.makeSpan(startLine, startCol, startOffset),
          });
        }
        return;

      case '.':
        if (this.match('.')) {
          if (this.match('=')) {
            this.addToken(TokenKind.DotDotEq, '..=', this.makeSpan(startLine, startCol, startOffset));
          } else {
            this.addToken(TokenKind.DotDot, '..', this.makeSpan(startLine, startCol, startOffset));
          }
        } else {
          this.addToken(TokenKind.Dot, '.', this.makeSpan(startLine, startCol, startOffset));
        }
        return;

      case '"':
        this.scanString(startLine, startCol, startOffset);
        return;

      default:
        if (this.isDigit(ch)) {
          this.scanNumber(startLine, startCol, startOffset);
          return;
        }
        if (this.isIdentStart(ch)) {
          this.scanIdentifier(startLine, startCol, startOffset);
          return;
        }
        this.errors.push({
          stage: 'lexer',
          severity: 'error',
          code: 'E0003',
          message: `Unexpected character '${ch}'`,
          span: this.makeSpan(startLine, startCol, startOffset),
        });
    }
  }

  private skipBlockComment(startLine: number, startCol: number, startOffset: number): void {
    let depth = 1;
    while (!this.isAtEnd() && depth > 0) {
      if (this.peek() === '/' && this.peek(1) === '*') {
        this.advance();
        this.advance();
        depth++;
      } else if (this.peek() === '*' && this.peek(1) === '/') {
        this.advance();
        this.advance();
        depth--;
      } else {
        this.advance();
      }
    }
    if (depth > 0) {
      this.errors.push({
        stage: 'lexer',
        severity: 'error',
        code: 'E0004',
        message: 'Unterminated block comment',
        span: this.makeSpan(startLine, startCol, startOffset),
      });
    }
  }

  private scanString(startLine: number, startCol: number, startOffset: number): void {
    let value = '';
    while (!this.isAtEnd() && this.peek() !== '"') {
      const ch = this.advance();
      if (ch === '\\') {
        if (this.isAtEnd()) break;
        const esc = this.advance();
        switch (esc) {
          case 'n':
            value += '\n';
            break;
          case 't':
            value += '\t';
            break;
          case 'r':
            value += '\r';
            break;
          case '"':
            value += '"';
            break;
          case '\\':
            value += '\\';
            break;
          case '$':
            value += '\\$';
            break;
          default:
            this.errors.push({
              stage: 'lexer',
              severity: 'error',
              code: 'E0005',
              message: `Unknown escape sequence '\\${esc}'`,
              span: this.makeSpan(startLine, startCol, startOffset),
            });
            value += esc;
        }
      } else {
        value += ch;
      }
    }

    if (this.isAtEnd()) {
      this.errors.push({
        stage: 'lexer',
        severity: 'error',
        code: 'E0006',
        message: 'Unterminated string literal',
        span: this.makeSpan(startLine, startCol, startOffset),
      });
      return;
    }

    // Consume closing quote
    this.advance();
    this.addToken(TokenKind.String, value, this.makeSpan(startLine, startCol, startOffset));
  }

  private scanNumber(startLine: number, startCol: number, startOffset: number): void {
    let isFloat = false;
    while (this.isDigit(this.peek()) || this.peek() === '_') {
      this.advance();
    }

    // Only parse decimal fraction if followed by a digit (so `1..10` stays Int + DotDot + Int)
    if (this.peek() === '.' && this.isDigit(this.peek(1))) {
      isFloat = true;
      this.advance(); // consume '.'
      while (this.isDigit(this.peek()) || this.peek() === '_') {
        this.advance();
      }
    }

    const raw = this.source.slice(startOffset, this.pos).replace(/_/g, '');
    this.addToken(
      isFloat ? TokenKind.Float : TokenKind.Int,
      raw,
      this.makeSpan(startLine, startCol, startOffset)
    );
  }

  private scanIdentifier(startLine: number, startCol: number, startOffset: number): void {
    while (this.isIdentContinue(this.peek())) {
      this.advance();
    }
    const text = this.source.slice(startOffset, this.pos);
    const kind = KEYWORDS[text] ?? TokenKind.Identifier;
    this.addToken(kind, text, this.makeSpan(startLine, startCol, startOffset));
  }

  private isDigit(ch: string): boolean {
    return ch >= '0' && ch <= '9';
  }

  private isIdentStart(ch: string): boolean {
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
  }

  private isIdentContinue(ch: string): boolean {
    return this.isIdentStart(ch) || this.isDigit(ch);
  }
}

export function lex(source: string): LexResult {
  return new Lexer(source).tokenize();
}
