export interface RustWorkspaceFile {
  path: string;
  crate: string;
  language: 'rust' | 'toml' | 'mj' | 'markdown' | 'yaml' | 'text';
  purpose: string;
  content: string;
}

export const CORE_RUST_FILES: RustWorkspaceFile[] = [
  {
    path: 'Cargo.toml',
    crate: 'workspace',
    language: 'toml',
    purpose: 'Root Cargo workspace manifest coordinating all 7 MJ v0.2.0 crates with zero external dependencies for fast offline Android Termux builds.',
    content: `[workspace]
resolver = "2"
members = [
    "crates/mj_lexer",
    "crates/mj_ast",
    "crates/mj_parser",
    "crates/mj_interpreter",
    "crates/mj_bytecode",
    "crates/mj_vm",
    "crates/mj_cli",
]

[workspace.package]
version = "0.2.0"
edition = "2021"
authors = ["MJ Language Contributors"]
license = "MIT"
repository = "https://github.com/YOUR_USERNAME/mj-lang"
description = "MJ — Next-generation general-purpose programming language with hybrid interpreter and bytecode VM."
`,
  },
  {
    path: 'crates/mj_lexer/Cargo.toml',
    crate: 'mj_lexer',
    language: 'toml',
    purpose: 'Package manifest for the MJ lexical analyzer crate.',
    content: `[package]
name = "mj_lexer"
version.workspace = true
edition.workspace = true

[dependencies]
`,
  },
  {
    path: 'crates/mj_lexer/src/lib.rs',
    crate: 'mj_lexer',
    language: 'rust',
    purpose: 'Character-by-character MJ tokenizer producing Span-annotated tokens for keywords, numbers, strings, ranges, comments, and operators, with unit tests.',
    content: `use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Span {
    pub line: usize,
    pub column: usize,
    pub offset: usize,
    pub len: usize,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TokenKind {
    // Keywords
    App,
    Let,
    Const,
    Fn,
    Return,
    If,
    Else,
    While,
    For,
    In,
    Break,
    Continue,
    True,
    False,
    Null,

    // Identifiers and Literals
    Identifier,
    Int,
    Float,
    String,

    // Operators
    Plus,
    Minus,
    Star,
    Slash,
    Percent,
    Assign,
    EqEq,
    NotEq,
    Less,
    LessEq,
    Greater,
    GreaterEq,
    AndAnd,
    OrOr,
    Bang,
    DotDot,
    DotDotEq,

    // Delimiters
    LParen,
    RParen,
    LBrace,
    RBrace,
    LBracket,
    RBracket,
    Comma,
    Semicolon,
    Colon,
    Dot,

    // Structure
    Newline,
    Eof,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Token {
    pub kind: TokenKind,
    pub lexeme: String,
    pub span: Span,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LexError {
    pub code: &'static str,
    pub message: String,
    pub span: Span,
}

impl fmt::Display for LexError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "[{}] line {}:{}: {}",
            self.code, self.span.line, self.span.column, self.message
        )
    }
}

pub struct Lexer {
    chars: Vec<char>,
    pos: usize,
    line: usize,
    column: usize,
}

impl Lexer {
    pub fn new(source: &str) -> Self {
        Self {
            chars: source.chars().collect(),
            pos: 0,
            line: 1,
            column: 1,
        }
    }

    pub fn tokenize(mut self) -> Result<Vec<Token>, Vec<LexError>> {
        let mut tokens = Vec::new();
        let mut errors = Vec::new();

        while !self.is_at_end() {
            let start_line = self.line;
            let start_col = self.column;
            let start_pos = self.pos;
            let ch = self.advance();

            let make_span = |end_pos: usize| Span {
                line: start_line,
                column: start_col,
                offset: start_pos,
                len: end_pos.saturating_sub(start_pos).max(1),
            };

            match ch {
                ' ' | '\\r' | '\\t' => continue,
                '\\n' => tokens.push(Token {
                    kind: TokenKind::Newline,
                    lexeme: "\\n".to_string(),
                    span: make_span(self.pos),
                }),
                '(' => tokens.push(Token { kind: TokenKind::LParen, lexeme: "(".into(), span: make_span(self.pos) }),
                ')' => tokens.push(Token { kind: TokenKind::RParen, lexeme: ")".into(), span: make_span(self.pos) }),
                '{' => tokens.push(Token { kind: TokenKind::LBrace, lexeme: "{".into(), span: make_span(self.pos) }),
                '}' => tokens.push(Token { kind: TokenKind::RBrace, lexeme: "}".into(), span: make_span(self.pos) }),
                '[' => tokens.push(Token { kind: TokenKind::LBracket, lexeme: "[".into(), span: make_span(self.pos) }),
                ']' => tokens.push(Token { kind: TokenKind::RBracket, lexeme: "]".into(), span: make_span(self.pos) }),
                ',' => tokens.push(Token { kind: TokenKind::Comma, lexeme: ",".into(), span: make_span(self.pos) }),
                ';' => tokens.push(Token { kind: TokenKind::Semicolon, lexeme: ";".into(), span: make_span(self.pos) }),
                ':' => tokens.push(Token { kind: TokenKind::Colon, lexeme: ":".into(), span: make_span(self.pos) }),
                '+' => tokens.push(Token { kind: TokenKind::Plus, lexeme: "+".into(), span: make_span(self.pos) }),
                '-' => tokens.push(Token { kind: TokenKind::Minus, lexeme: "-".into(), span: make_span(self.pos) }),
                '*' => tokens.push(Token { kind: TokenKind::Star, lexeme: "*".into(), span: make_span(self.pos) }),
                '%' => tokens.push(Token { kind: TokenKind::Percent, lexeme: "%".into(), span: make_span(self.pos) }),
                '/' => {
                    if self.match_char('/') {
                        while !self.is_at_end() && self.peek(0) != '\\n' {
                            self.advance();
                        }
                    } else if self.match_char('*') {
                        let mut depth = 1usize;
                        while !self.is_at_end() && depth > 0 {
                            if self.peek(0) == '/' && self.peek(1) == '*' {
                                self.advance();
                                self.advance();
                                depth += 1;
                            } else if self.peek(0) == '*' && self.peek(1) == '/' {
                                self.advance();
                                self.advance();
                                depth -= 1;
                            } else {
                                self.advance();
                            }
                        }
                        if depth > 0 {
                            errors.push(LexError {
                                code: "E0004",
                                message: "Unterminated block comment".into(),
                                span: make_span(self.pos),
                            });
                        }
                    } else {
                        tokens.push(Token { kind: TokenKind::Slash, lexeme: "/".into(), span: make_span(self.pos) });
                    }
                }
                '=' => {
                    if self.match_char('=') {
                        tokens.push(Token { kind: TokenKind::EqEq, lexeme: "==".into(), span: make_span(self.pos) });
                    } else {
                        tokens.push(Token { kind: TokenKind::Assign, lexeme: "=".into(), span: make_span(self.pos) });
                    }
                }
                '!' => {
                    if self.match_char('=') {
                        tokens.push(Token { kind: TokenKind::NotEq, lexeme: "!=".into(), span: make_span(self.pos) });
                    } else {
                        tokens.push(Token { kind: TokenKind::Bang, lexeme: "!".into(), span: make_span(self.pos) });
                    }
                }
                '<' => {
                    if self.match_char('=') {
                        tokens.push(Token { kind: TokenKind::LessEq, lexeme: "<=".into(), span: make_span(self.pos) });
                    } else {
                        tokens.push(Token { kind: TokenKind::Less, lexeme: "<".into(), span: make_span(self.pos) });
                    }
                }
                '>' => {
                    if self.match_char('=') {
                        tokens.push(Token { kind: TokenKind::GreaterEq, lexeme: ">=".into(), span: make_span(self.pos) });
                    } else {
                        tokens.push(Token { kind: TokenKind::Greater, lexeme: ">".into(), span: make_span(self.pos) });
                    }
                }
                '&' => {
                    if self.match_char('&') {
                        tokens.push(Token { kind: TokenKind::AndAnd, lexeme: "&&".into(), span: make_span(self.pos) });
                    } else {
                        errors.push(LexError {
                            code: "E0001",
                            message: "Unexpected '&'; did you mean '&&'?".into(),
                            span: make_span(self.pos),
                        });
                    }
                }
                '|' => {
                    if self.match_char('|') {
                        tokens.push(Token { kind: TokenKind::OrOr, lexeme: "||".into(), span: make_span(self.pos) });
                    } else {
                        errors.push(LexError {
                            code: "E0002",
                            message: "Unexpected '|'; did you mean '||'?".into(),
                            span: make_span(self.pos),
                        });
                    }
                }
                '.' => {
                    if self.match_char('.') {
                        if self.match_char('=') {
                            tokens.push(Token { kind: TokenKind::DotDotEq, lexeme: "..=".into(), span: make_span(self.pos) });
                        } else {
                            tokens.push(Token { kind: TokenKind::DotDot, lexeme: "..".into(), span: make_span(self.pos) });
                        }
                    } else {
                        tokens.push(Token { kind: TokenKind::Dot, lexeme: ".".into(), span: make_span(self.pos) });
                    }
                }
                '"' => {
                    let mut value = String::new();
                    while !self.is_at_end() && self.peek(0) != '"' {
                        let c = self.advance();
                        if c == '\\\\' && !self.is_at_end() {
                            match self.advance() {
                                'n' => value.push('\\n'),
                                't' => value.push('\\t'),
                                'r' => value.push('\\r'),
                                '"' => value.push('"'),
                                '\\\\' => value.push('\\\\'),
                                other => {
                                    errors.push(LexError {
                                        code: "E0005",
                                        message: format!("Unknown escape sequence '\\\\{}'", other),
                                        span: make_span(self.pos),
                                    });
                                    value.push(other);
                                }
                            }
                        } else {
                            value.push(c);
                        }
                    }
                    if self.is_at_end() {
                        errors.push(LexError {
                            code: "E0006",
                            message: "Unterminated string literal".into(),
                            span: make_span(self.pos),
                        });
                    } else {
                        self.advance(); // closing quote
                        tokens.push(Token {
                            kind: TokenKind::String,
                            lexeme: value,
                            span: make_span(self.pos),
                        });
                    }
                }
                c if c.is_ascii_digit() => {
                    let mut is_float = false;
                    while self.peek(0).is_ascii_digit() || self.peek(0) == '_' {
                        self.advance();
                    }
                    if self.peek(0) == '.' && self.peek(1).is_ascii_digit() {
                        is_float = true;
                        self.advance();
                        while self.peek(0).is_ascii_digit() || self.peek(0) == '_' {
                            self.advance();
                        }
                    }
                    let raw: String = self.chars[start_pos..self.pos]
                        .iter()
                        .filter(|&&ch| ch != '_')
                        .collect();
                    tokens.push(Token {
                        kind: if is_float { TokenKind::Float } else { TokenKind::Int },
                        lexeme: raw,
                        span: make_span(self.pos),
                    });
                }
                c if c.is_ascii_alphabetic() || c == '_' => {
                    while self.peek(0).is_ascii_alphanumeric() || self.peek(0) == '_' {
                        self.advance();
                    }
                    let text: String = self.chars[start_pos..self.pos].iter().collect();
                    let kind = match text.as_str() {
                        "app" => TokenKind::App,
                        "let" => TokenKind::Let,
                        "const" => TokenKind::Const,
                        "fn" => TokenKind::Fn,
                        "return" => TokenKind::Return,
                        "if" => TokenKind::If,
                        "else" => TokenKind::Else,
                        "while" => TokenKind::While,
                        "for" => TokenKind::For,
                        "in" => TokenKind::In,
                        "break" => TokenKind::Break,
                        "continue" => TokenKind::Continue,
                        "true" => TokenKind::True,
                        "false" => TokenKind::False,
                        "null" => TokenKind::Null,
                        "and" => TokenKind::AndAnd,
                        "or" => TokenKind::OrOr,
                        "not" => TokenKind::Bang,
                        _ => TokenKind::Identifier,
                    };
                    tokens.push(Token {
                        kind,
                        lexeme: text,
                        span: make_span(self.pos),
                    });
                }
                other => {
                    errors.push(LexError {
                        code: "E0003",
                        message: format!("Unexpected character '{}'", other),
                        span: make_span(self.pos),
                    });
                }
            }
        }

        tokens.push(Token {
            kind: TokenKind::Eof,
            lexeme: String::new(),
            span: Span {
                line: self.line,
                column: self.column,
                offset: self.pos,
                len: 0,
            },
        });

        if errors.is_empty() {
            Ok(tokens)
        } else {
            Err(errors)
        }
    }

    fn is_at_end(&self) -> bool {
        self.pos >= self.chars.len()
    }

    fn peek(&self, offset: usize) -> char {
        self.chars.get(self.pos + offset).copied().unwrap_or('\\0')
    }

    fn advance(&mut self) -> char {
        let ch = self.chars[self.pos];
        self.pos += 1;
        if ch == '\\n' {
            self.line += 1;
            self.column = 1;
        } else {
            self.column += 1;
        }
        ch
    }

    fn match_char(&mut self, expected: char) -> bool {
        if self.is_at_end() || self.chars[self.pos] != expected {
            return false;
        }
        self.advance();
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokenizes_phase1_sum() {
        let tokens = Lexer::new("let a = 100\\nlet b = 200\\nprint(a + b)")
            .tokenize()
            .expect("lexer should succeed");
        let kinds: Vec<TokenKind> = tokens.into_iter().map(|t| t.kind).collect();
        assert_eq!(kinds[0], TokenKind::Let);
        assert_eq!(kinds[1], TokenKind::Identifier);
        assert_eq!(kinds[2], TokenKind::Assign);
        assert_eq!(kinds[3], TokenKind::Int);
        assert_eq!(*kinds.last().unwrap(), TokenKind::Eof);
    }

    #[test]
    fn distinguishes_float_and_range() {
        let tokens = Lexer::new("1..10 3.14").tokenize().unwrap();
        assert_eq!(tokens[0].kind, TokenKind::Int);
        assert_eq!(tokens[1].kind, TokenKind::DotDot);
        assert_eq!(tokens[2].kind, TokenKind::Int);
        assert_eq!(tokens[3].kind, TokenKind::Float);
    }

    #[test]
    fn reports_unterminated_string() {
        let err = Lexer::new("let s = \\"oops").tokenize().unwrap_err();
        assert_eq!(err[0].code, "E0006");
    }
}
`,
  },
  {
    path: 'crates/mj_ast/Cargo.toml',
    crate: 'mj_ast',
    language: 'toml',
    purpose: 'Package manifest for the MJ Abstract Syntax Tree crate.',
    content: `[package]
name = "mj_ast"
version.workspace = true
edition.workspace = true

[dependencies]
mj_lexer = { path = "../mj_lexer" }
`,
  },
  {
    path: 'crates/mj_ast/src/lib.rs',
    crate: 'mj_ast',
    language: 'rust',
    purpose: 'Complete typed AST definitions for MJ programs, statements, expressions, and operators.',
    content: `use mj_lexer::Span;

#[derive(Debug, Clone, PartialEq)]
pub struct Program {
    pub statements: Vec<Stmt>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Stmt {
    AppDecl {
        name: String,
        span: Span,
    },
    LetDecl {
        name: String,
        initializer: Expr,
        span: Span,
    },
    ConstDecl {
        name: String,
        initializer: Expr,
        span: Span,
    },
    FnDecl {
        name: String,
        params: Vec<String>,
        body: Vec<Stmt>,
        span: Span,
    },
    Return {
        value: Option<Expr>,
        span: Span,
    },
    If {
        condition: Expr,
        then_branch: Vec<Stmt>,
        else_branch: Option<Vec<Stmt>>,
        span: Span,
    },
    While {
        condition: Expr,
        body: Vec<Stmt>,
        span: Span,
    },
    For {
        variable: String,
        iterable: Expr,
        body: Vec<Stmt>,
        span: Span,
    },
    Break {
        span: Span,
    },
    Continue {
        span: Span,
    },
    Block {
        statements: Vec<Stmt>,
        span: Span,
    },
    ExprStmt {
        expr: Expr,
        span: Span,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BinaryOp {
    Add,
    Sub,
    Mul,
    Div,
    Mod,
    Eq,
    NotEq,
    Less,
    LessEq,
    Greater,
    GreaterEq,
    And,
    Or,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UnaryOp {
    Neg,
    Not,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Expr {
    Int {
        value: i64,
        span: Span,
    },
    Float {
        value: f64,
        span: Span,
    },
    Bool {
        value: bool,
        span: Span,
    },
    String {
        value: String,
        span: Span,
    },
    Null {
        span: Span,
    },
    Array {
        elements: Vec<Expr>,
        span: Span,
    },
    Identifier {
        name: String,
        span: Span,
    },
    Unary {
        op: UnaryOp,
        operand: Box<Expr>,
        span: Span,
    },
    Binary {
        op: BinaryOp,
        left: Box<Expr>,
        right: Box<Expr>,
        span: Span,
    },
    Assign {
        name: String,
        value: Box<Expr>,
        span: Span,
    },
    Range {
        start: Box<Expr>,
        end: Box<Expr>,
        inclusive: bool,
        span: Span,
    },
    Call {
        callee: Box<Expr>,
        args: Vec<Expr>,
        span: Span,
    },
    Index {
        target: Box<Expr>,
        index: Box<Expr>,
        span: Span,
    },
}

impl Expr {
    pub fn span(&self) -> Span {
        match self {
            Expr::Int { span, .. }
            | Expr::Float { span, .. }
            | Expr::Bool { span, .. }
            | Expr::String { span, .. }
            | Expr::Null { span }
            | Expr::Array { span, .. }
            | Expr::Identifier { span, .. }
            | Expr::Unary { span, .. }
            | Expr::Binary { span, .. }
            | Expr::Assign { span, .. }
            | Expr::Range { span, .. }
            | Expr::Call { span, .. }
            | Expr::Index { span, .. } => *span,
        }
    }
}
`,
  },
  {
    path: 'crates/mj_parser/Cargo.toml',
    crate: 'mj_parser',
    language: 'toml',
    purpose: 'Package manifest for the MJ recursive-descent parser crate.',
    content: `[package]
name = "mj_parser"
version.workspace = true
edition.workspace = true

[dependencies]
mj_lexer = { path = "../mj_lexer" }
mj_ast = { path = "../mj_ast" }
`,
  },
  {
    path: 'crates/mj_parser/src/lib.rs',
    crate: 'mj_parser',
    language: 'rust',
    purpose: 'Recursive-descent MJ parser enforcing operator precedence, optional semicolons, ranges, blocks, functions, and structured diagnostics.',
    content: `use mj_ast::{BinaryOp, Expr, Program, Stmt, UnaryOp};
use mj_lexer::{Span, Token, TokenKind};
use std::fmt;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParseError {
    pub code: &'static str,
    pub message: String,
    pub span: Span,
}

impl fmt::Display for ParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "[{}] line {}:{}: {}",
            self.code, self.span.line, self.span.column, self.message
        )
    }
}

pub struct Parser {
    tokens: Vec<Token>,
    current: usize,
}

impl Parser {
    pub fn new(tokens: Vec<Token>) -> Self {
        Self { tokens, current: 0 }
    }

    pub fn parse(mut self) -> Result<Program, Vec<ParseError>> {
        let mut statements = Vec::new();
        let mut errors = Vec::new();
        self.skip_separators();

        while !self.is_at_end() {
            match self.parse_statement() {
                Ok(stmt) => statements.push(stmt),
                Err(err) => {
                    errors.push(err);
                    self.synchronize();
                }
            }
            self.skip_separators();
        }

        if errors.is_empty() {
            Ok(Program { statements })
        } else {
            Err(errors)
        }
    }

    fn parse_statement(&mut self) -> Result<Stmt, ParseError> {
        match self.peek().kind {
            TokenKind::App => self.parse_app_decl(),
            TokenKind::Let => self.parse_let_decl(),
            TokenKind::Const => self.parse_const_decl(),
            TokenKind::Fn => self.parse_fn_decl(),
            TokenKind::Return => self.parse_return(),
            TokenKind::If => self.parse_if(),
            TokenKind::While => self.parse_while(),
            TokenKind::For => self.parse_for(),
            TokenKind::Break => {
                let tok = self.advance().clone();
                self.consume_stmt_end()?;
                Ok(Stmt::Break { span: tok.span })
            }
            TokenKind::Continue => {
                let tok = self.advance().clone();
                self.consume_stmt_end()?;
                Ok(Stmt::Continue { span: tok.span })
            }
            TokenKind::LBrace => {
                let span = self.peek().span;
                let statements = self.parse_block()?;
                Ok(Stmt::Block { statements, span })
            }
            _ => {
                let expr = self.parse_expression()?;
                let span = expr.span();
                self.consume_stmt_end()?;
                Ok(Stmt::ExprStmt { expr, span })
            }
        }
    }

    fn parse_app_decl(&mut self) -> Result<Stmt, ParseError> {
        let kw = self.advance().clone();
        let name = self.expect(TokenKind::String, "E1001", "Expected app name string")?;
        self.consume_stmt_end()?;
        Ok(Stmt::AppDecl {
            name: name.lexeme,
            span: kw.span,
        })
    }

    fn parse_let_decl(&mut self) -> Result<Stmt, ParseError> {
        let kw = self.advance().clone();
        let name = self.expect(TokenKind::Identifier, "E1002", "Expected variable name after 'let'")?;
        self.expect(TokenKind::Assign, "E1003", "Expected '=' after variable name")?;
        let initializer = self.parse_expression()?;
        self.consume_stmt_end()?;
        Ok(Stmt::LetDecl {
            name: name.lexeme,
            initializer,
            span: kw.span,
        })
    }

    fn parse_const_decl(&mut self) -> Result<Stmt, ParseError> {
        let kw = self.advance().clone();
        let name = self.expect(TokenKind::Identifier, "E1004", "Expected constant name after 'const'")?;
        self.expect(TokenKind::Assign, "E1005", "Expected '=' after constant name")?;
        let initializer = self.parse_expression()?;
        self.consume_stmt_end()?;
        Ok(Stmt::ConstDecl {
            name: name.lexeme,
            initializer,
            span: kw.span,
        })
    }

    fn parse_fn_decl(&mut self) -> Result<Stmt, ParseError> {
        let kw = self.advance().clone();
        let name = self.expect(TokenKind::Identifier, "E1006", "Expected function name after 'fn'")?;
        self.expect(TokenKind::LParen, "E1007", "Expected '(' after function name")?;
        let mut params = Vec::new();
        self.skip_newlines();
        if !self.check(&TokenKind::RParen) {
            loop {
                self.skip_newlines();
                let param = self.expect(TokenKind::Identifier, "E1008", "Expected parameter name")?;
                params.push(param.lexeme);
                self.skip_newlines();
                if !self.match_kind(&TokenKind::Comma) {
                    break;
                }
            }
        }
        self.expect(TokenKind::RParen, "E1009", "Expected ')' after parameters")?;
        self.skip_newlines();
        let body = self.parse_block()?;
        Ok(Stmt::FnDecl {
            name: name.lexeme,
            params,
            body,
            span: kw.span,
        })
    }

    fn parse_return(&mut self) -> Result<Stmt, ParseError> {
        let kw = self.advance().clone();
        if self.check(&TokenKind::Newline)
            || self.check(&TokenKind::Semicolon)
            || self.check(&TokenKind::RBrace)
            || self.is_at_end()
        {
            self.consume_stmt_end()?;
            return Ok(Stmt::Return { value: None, span: kw.span });
        }
        let value = self.parse_expression()?;
        self.consume_stmt_end()?;
        Ok(Stmt::Return {
            value: Some(value),
            span: kw.span,
        })
    }

    fn parse_if(&mut self) -> Result<Stmt, ParseError> {
        let kw = self.advance().clone();
        let condition = self.parse_expression()?;
        self.skip_newlines();
        let then_branch = self.parse_block()?;
        self.skip_newlines();
        let else_branch = if self.match_kind(&TokenKind::Else) {
            self.skip_newlines();
            if self.check(&TokenKind::If) {
                Some(vec![self.parse_if()?])
            } else {
                Some(self.parse_block()?)
            }
        } else {
            None
        };
        Ok(Stmt::If {
            condition,
            then_branch,
            else_branch,
            span: kw.span,
        })
    }

    fn parse_while(&mut self) -> Result<Stmt, ParseError> {
        let kw = self.advance().clone();
        let condition = self.parse_expression()?;
        self.skip_newlines();
        let body = self.parse_block()?;
        Ok(Stmt::While {
            condition,
            body,
            span: kw.span,
        })
    }

    fn parse_for(&mut self) -> Result<Stmt, ParseError> {
        let kw = self.advance().clone();
        let var = self.expect(TokenKind::Identifier, "E1010", "Expected loop variable after 'for'")?;
        self.expect(TokenKind::In, "E1011", "Expected 'in' after loop variable")?;
        let iterable = self.parse_expression()?;
        self.skip_newlines();
        let body = self.parse_block()?;
        Ok(Stmt::For {
            variable: var.lexeme,
            iterable,
            body,
            span: kw.span,
        })
    }

    fn parse_block(&mut self) -> Result<Vec<Stmt>, ParseError> {
        self.expect(TokenKind::LBrace, "E1012", "Expected '{' to open block")?;
        let mut stmts = Vec::new();
        self.skip_separators();
        while !self.check(&TokenKind::RBrace) && !self.is_at_end() {
            stmts.push(self.parse_statement()?);
            self.skip_separators();
        }
        self.expect(TokenKind::RBrace, "E1013", "Expected '}' to close block")?;
        Ok(stmts)
    }

    fn parse_expression(&mut self) -> Result<Expr, ParseError> {
        self.parse_assignment()
    }

    fn parse_assignment(&mut self) -> Result<Expr, ParseError> {
        let expr = self.parse_or()?;
        if self.match_kind(&TokenKind::Assign) {
            let value = self.parse_assignment()?;
            if let Expr::Identifier { name, span } = expr {
                return Ok(Expr::Assign {
                    name,
                    value: Box::new(value),
                    span,
                });
            }
            return Err(ParseError {
                code: "E1014",
                message: "Invalid assignment target".into(),
                span: self.previous().span,
            });
        }
        Ok(expr)
    }

    fn parse_or(&mut self) -> Result<Expr, ParseError> {
        let mut expr = self.parse_and()?;
        while self.match_kind(&TokenKind::OrOr) {
            let right = self.parse_and()?;
            let span = expr.span();
            expr = Expr::Binary {
                op: BinaryOp::Or,
                left: Box::new(expr),
                right: Box::new(right),
                span,
            };
        }
        Ok(expr)
    }

    fn parse_and(&mut self) -> Result<Expr, ParseError> {
        let mut expr = self.parse_equality()?;
        while self.match_kind(&TokenKind::AndAnd) {
            let right = self.parse_equality()?;
            let span = expr.span();
            expr = Expr::Binary {
                op: BinaryOp::And,
                left: Box::new(expr),
                right: Box::new(right),
                span,
            };
        }
        Ok(expr)
    }

    fn parse_equality(&mut self) -> Result<Expr, ParseError> {
        let mut expr = self.parse_comparison()?;
        while self.check(&TokenKind::EqEq) || self.check(&TokenKind::NotEq) {
            let op = if self.advance().kind == TokenKind::EqEq {
                BinaryOp::Eq
            } else {
                BinaryOp::NotEq
            };
            let right = self.parse_comparison()?;
            let span = expr.span();
            expr = Expr::Binary {
                op,
                left: Box::new(expr),
                right: Box::new(right),
                span,
            };
        }
        Ok(expr)
    }

    fn parse_comparison(&mut self) -> Result<Expr, ParseError> {
        let mut expr = self.parse_range()?;
        while matches!(
            self.peek().kind,
            TokenKind::Less | TokenKind::LessEq | TokenKind::Greater | TokenKind::GreaterEq
        ) {
            let op = match self.advance().kind {
                TokenKind::Less => BinaryOp::Less,
                TokenKind::LessEq => BinaryOp::LessEq,
                TokenKind::Greater => BinaryOp::Greater,
                _ => BinaryOp::GreaterEq,
            };
            let right = self.parse_range()?;
            let span = expr.span();
            expr = Expr::Binary {
                op,
                left: Box::new(expr),
                right: Box::new(right),
                span,
            };
        }
        Ok(expr)
    }

    fn parse_range(&mut self) -> Result<Expr, ParseError> {
        let mut expr = self.parse_term()?;
        if self.check(&TokenKind::DotDot) || self.check(&TokenKind::DotDotEq) {
            let inclusive = self.advance().kind == TokenKind::DotDotEq;
            let end = self.parse_term()?;
            let span = expr.span();
            expr = Expr::Range {
                start: Box::new(expr),
                end: Box::new(end),
                inclusive,
                span,
            };
        }
        Ok(expr)
    }

    fn parse_term(&mut self) -> Result<Expr, ParseError> {
        let mut expr = self.parse_factor()?;
        while self.check(&TokenKind::Plus) || self.check(&TokenKind::Minus) {
            let op = if self.advance().kind == TokenKind::Plus {
                BinaryOp::Add
            } else {
                BinaryOp::Sub
            };
            let right = self.parse_factor()?;
            let span = expr.span();
            expr = Expr::Binary {
                op,
                left: Box::new(expr),
                right: Box::new(right),
                span,
            };
        }
        Ok(expr)
    }

    fn parse_factor(&mut self) -> Result<Expr, ParseError> {
        let mut expr = self.parse_unary()?;
        while matches!(
            self.peek().kind,
            TokenKind::Star | TokenKind::Slash | TokenKind::Percent
        ) {
            let op = match self.advance().kind {
                TokenKind::Star => BinaryOp::Mul,
                TokenKind::Slash => BinaryOp::Div,
                _ => BinaryOp::Mod,
            };
            let right = self.parse_unary()?;
            let span = expr.span();
            expr = Expr::Binary {
                op,
                left: Box::new(expr),
                right: Box::new(right),
                span,
            };
        }
        Ok(expr)
    }

    fn parse_unary(&mut self) -> Result<Expr, ParseError> {
        if self.check(&TokenKind::Minus) || self.check(&TokenKind::Bang) {
            let tok = self.advance().clone();
            let op = if tok.kind == TokenKind::Minus {
                UnaryOp::Neg
            } else {
                UnaryOp::Not
            };
            let operand = self.parse_unary()?;
            return Ok(Expr::Unary {
                op,
                operand: Box::new(operand),
                span: tok.span,
            });
        }
        self.parse_postfix()
    }

    fn parse_postfix(&mut self) -> Result<Expr, ParseError> {
        let mut expr = self.parse_primary()?;
        loop {
            if self.match_kind(&TokenKind::LParen) {
                let mut args = Vec::new();
                self.skip_newlines();
                if !self.check(&TokenKind::RParen) {
                    loop {
                        self.skip_newlines();
                        args.push(self.parse_expression()?);
                        self.skip_newlines();
                        if !self.match_kind(&TokenKind::Comma) {
                            break;
                        }
                    }
                }
                self.expect(TokenKind::RParen, "E1015", "Expected ')' after call arguments")?;
                let span = expr.span();
                expr = Expr::Call {
                    callee: Box::new(expr),
                    args,
                    span,
                };
            } else if self.match_kind(&TokenKind::LBracket) {
                let index = self.parse_expression()?;
                self.expect(TokenKind::RBracket, "E1016", "Expected ']' after index")?;
                let span = expr.span();
                expr = Expr::Index {
                    target: Box::new(expr),
                    index: Box::new(index),
                    span,
                };
            } else {
                break;
            }
        }
        Ok(expr)
    }

    fn parse_primary(&mut self) -> Result<Expr, ParseError> {
        let tok = self.peek().clone();
        match tok.kind {
            TokenKind::Int => {
                self.advance();
                let value = tok.lexeme.parse::<i64>().map_err(|_| ParseError {
                    code: "E1018",
                    message: format!("Integer literal '{}' overflows i64", tok.lexeme),
                    span: tok.span,
                })?;
                Ok(Expr::Int { value, span: tok.span })
            }
            TokenKind::Float => {
                self.advance();
                let value = tok.lexeme.parse::<f64>().map_err(|_| ParseError {
                    code: "E1019",
                    message: format!("Invalid float literal '{}'", tok.lexeme),
                    span: tok.span,
                })?;
                Ok(Expr::Float { value, span: tok.span })
            }
            TokenKind::String => {
                self.advance();
                Ok(Expr::String { value: tok.lexeme, span: tok.span })
            }
            TokenKind::True => {
                self.advance();
                Ok(Expr::Bool { value: true, span: tok.span })
            }
            TokenKind::False => {
                self.advance();
                Ok(Expr::Bool { value: false, span: tok.span })
            }
            TokenKind::Null => {
                self.advance();
                Ok(Expr::Null { span: tok.span })
            }
            TokenKind::Identifier => {
                self.advance();
                Ok(Expr::Identifier { name: tok.lexeme, span: tok.span })
            }
            TokenKind::LParen => {
                self.advance();
                let inner = self.parse_expression()?;
                self.expect(TokenKind::RParen, "E1020", "Expected ')' after expression")?;
                Ok(inner)
            }
            TokenKind::LBracket => {
                self.advance();
                let mut elements = Vec::new();
                self.skip_newlines();
                if !self.check(&TokenKind::RBracket) {
                    loop {
                        self.skip_newlines();
                        if self.check(&TokenKind::RBracket) {
                            break;
                        }
                        elements.push(self.parse_expression()?);
                        self.skip_newlines();
                        if !self.match_kind(&TokenKind::Comma) {
                            break;
                        }
                    }
                }
                self.expect(TokenKind::RBracket, "E1021", "Expected ']' after array")?;
                Ok(Expr::Array { elements, span: tok.span })
            }
            _ => Err(ParseError {
                code: "E1022",
                message: format!("Unexpected token '{}' in expression", tok.lexeme),
                span: tok.span,
            }),
        }
    }

    fn consume_stmt_end(&mut self) -> Result<(), ParseError> {
        if self.is_at_end()
            || self.check(&TokenKind::RBrace)
            || self.match_kind(&TokenKind::Newline)
            || self.match_kind(&TokenKind::Semicolon)
        {
            Ok(())
        } else {
            Err(ParseError {
                code: "E1023",
                message: format!("Expected newline or ';', found '{}'", self.peek().lexeme),
                span: self.peek().span,
            })
        }
    }

    fn skip_newlines(&mut self) {
        while self.check(&TokenKind::Newline) {
            self.advance();
        }
    }

    fn skip_separators(&mut self) {
        while self.check(&TokenKind::Newline) || self.check(&TokenKind::Semicolon) {
            self.advance();
        }
    }

    fn synchronize(&mut self) {
        while !self.is_at_end() {
            if matches!(self.previous().kind, TokenKind::Newline | TokenKind::Semicolon) {
                return;
            }
            if matches!(
                self.peek().kind,
                TokenKind::App | TokenKind::Let | TokenKind::Const | TokenKind::Fn | TokenKind::If | TokenKind::While | TokenKind::For
            ) {
                return;
            }
            self.advance();
        }
    }

    fn expect(&mut self, kind: TokenKind, code: &'static str, msg: &str) -> Result<Token, ParseError> {
        if self.check(&kind) {
            Ok(self.advance().clone())
        } else {
            Err(ParseError {
                code,
                message: msg.to_string(),
                span: self.peek().span,
            })
        }
    }

    fn match_kind(&mut self, kind: &TokenKind) -> bool {
        if self.check(kind) {
            self.advance();
            true
        } else {
            false
        }
    }

    fn check(&self, kind: &TokenKind) -> bool {
        &self.peek().kind == kind
    }

    fn advance(&mut self) -> &Token {
        if !self.is_at_end() {
            self.current += 1;
        }
        self.previous()
    }

    fn is_at_end(&self) -> bool {
        self.peek().kind == TokenKind::Eof
    }

    fn peek(&self) -> &Token {
        &self.tokens[self.current]
    }

    fn previous(&self) -> &Token {
        &self.tokens[self.current - 1]
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use mj_lexer::Lexer;

    #[test]
    fn parses_operator_precedence() {
        let tokens = Lexer::new("let x = 1 + 2 * 3").tokenize().unwrap();
        let prog = Parser::new(tokens).parse().unwrap();
        assert_eq!(prog.statements.len(), 1);
        match &prog.statements[0] {
            Stmt::LetDecl { initializer, .. } => match initializer {
                Expr::Binary { op, right, .. } => {
                    assert_eq!(*op, BinaryOp::Add);
                    assert!(matches!(**right, Expr::Binary { op: BinaryOp::Mul, .. }));
                }
                _ => panic!("Expected Binary Add"),
            },
            _ => panic!("Expected LetDecl"),
        }
    }
}
`,
  },
];
