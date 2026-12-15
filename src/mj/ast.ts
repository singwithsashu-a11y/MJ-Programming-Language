import { Span } from './tokens';

export type BinaryOp =
  | '+'
  | '-'
  | '*'
  | '/'
  | '%'
  | '=='
  | '!='
  | '<'
  | '<='
  | '>'
  | '>='
  | '&&'
  | '||';

export type UnaryOp = '-' | '!';

export interface Program {
  kind: 'Program';
  statements: Stmt[];
}

export type Stmt =
  | AppDeclStmt
  | LetDeclStmt
  | ConstDeclStmt
  | FnDeclStmt
  | ReturnStmt
  | IfStmt
  | WhileStmt
  | ForStmt
  | BreakStmt
  | ContinueStmt
  | BlockStmt
  | ExprStmt;

export interface AppDeclStmt {
  kind: 'AppDecl';
  name: string;
  span: Span;
}

export interface LetDeclStmt {
  kind: 'LetDecl';
  name: string;
  typeAnnotation?: string;
  initializer: Expr;
  span: Span;
}

export interface ConstDeclStmt {
  kind: 'ConstDecl';
  name: string;
  typeAnnotation?: string;
  initializer: Expr;
  span: Span;
}

export interface FnDeclStmt {
  kind: 'FnDecl';
  name: string;
  params: string[];
  paramTypes?: Array<string | undefined>;
  returnType?: string;
  body: BlockStmt;
  span: Span;
}

export interface ReturnStmt {
  kind: 'Return';
  value: Expr | null;
  span: Span;
}

export interface IfStmt {
  kind: 'If';
  condition: Expr;
  thenBranch: BlockStmt;
  elseBranch: BlockStmt | IfStmt | null;
  span: Span;
}

export interface WhileStmt {
  kind: 'While';
  condition: Expr;
  body: BlockStmt;
  span: Span;
}

export interface ForStmt {
  kind: 'For';
  variable: string;
  iterable: Expr;
  body: BlockStmt;
  span: Span;
}

export interface BreakStmt {
  kind: 'Break';
  span: Span;
}

export interface ContinueStmt {
  kind: 'Continue';
  span: Span;
}

export interface BlockStmt {
  kind: 'Block';
  statements: Stmt[];
  span: Span;
}

export interface ExprStmt {
  kind: 'ExprStmt';
  expression: Expr;
  span: Span;
}

export type Expr =
  | IntLiteralExpr
  | FloatLiteralExpr
  | BoolLiteralExpr
  | StringLiteralExpr
  | NullLiteralExpr
  | ArrayLiteralExpr
  | IdentifierExpr
  | UnaryExpr
  | BinaryExpr
  | AssignExpr
  | IndexAssignExpr
  | CallExpr
  | IndexExpr
  | RangeExpr;

export interface IntLiteralExpr {
  kind: 'IntLiteral';
  raw: string;
  value: bigint;
  span: Span;
}

export interface FloatLiteralExpr {
  kind: 'FloatLiteral';
  value: number;
  span: Span;
}

export interface BoolLiteralExpr {
  kind: 'BoolLiteral';
  value: boolean;
  span: Span;
}

export interface StringLiteralExpr {
  kind: 'StringLiteral';
  value: string;
  span: Span;
}

export interface NullLiteralExpr {
  kind: 'NullLiteral';
  span: Span;
}

export interface ArrayLiteralExpr {
  kind: 'ArrayLiteral';
  elements: Expr[];
  span: Span;
}

export interface IdentifierExpr {
  kind: 'Identifier';
  name: string;
  span: Span;
}

export interface UnaryExpr {
  kind: 'Unary';
  operator: UnaryOp;
  operand: Expr;
  span: Span;
}

export interface BinaryExpr {
  kind: 'Binary';
  operator: BinaryOp;
  left: Expr;
  right: Expr;
  span: Span;
}

export interface AssignExpr {
  kind: 'Assign';
  name: string;
  value: Expr;
  span: Span;
}

export interface IndexAssignExpr {
  kind: 'IndexAssign';
  target: Expr;
  index: Expr;
  value: Expr;
  span: Span;
}

export interface CallExpr {
  kind: 'Call';
  callee: Expr;
  args: Expr[];
  span: Span;
}

export interface IndexExpr {
  kind: 'Index';
  target: Expr;
  index: Expr;
  span: Span;
}

export interface RangeExpr {
  kind: 'Range';
  start: Expr;
  end: Expr;
  inclusive: boolean;
  span: Span;
}

export function formatAst(node: Program | Stmt | Expr, indent = 0): string {
  const pad = '  '.repeat(indent);
  switch (node.kind) {
    case 'Program':
      return [
        'Program',
        ...node.statements.map((s) => formatAst(s, indent + 1)),
      ].join('\n');
    case 'AppDecl':
      return `${pad}AppDecl("${node.name}")`;
    case 'LetDecl':
      return `${pad}LetDecl(${node.name})\n${formatAst(node.initializer, indent + 1)}`;
    case 'ConstDecl':
      return `${pad}ConstDecl(${node.name})\n${formatAst(node.initializer, indent + 1)}`;
    case 'FnDecl':
      return `${pad}FnDecl(${node.name}(${node.params.join(', ')}))\n${formatAst(node.body, indent + 1)}`;
    case 'Return':
      return node.value
        ? `${pad}Return\n${formatAst(node.value, indent + 1)}`
        : `${pad}Return(null)`;
    case 'If': {
      const parts = [
        `${pad}If`,
        `${pad}  Condition:\n${formatAst(node.condition, indent + 2)}`,
        `${pad}  Then:\n${formatAst(node.thenBranch, indent + 2)}`,
      ];
      if (node.elseBranch) {
        parts.push(`${pad}  Else:\n${formatAst(node.elseBranch, indent + 2)}`);
      }
      return parts.join('\n');
    }
    case 'While':
      return `${pad}While\n${pad}  Condition:\n${formatAst(node.condition, indent + 2)}\n${pad}  Body:\n${formatAst(node.body, indent + 2)}`;
    case 'For':
      return `${pad}For(${node.variable})\n${pad}  Iterable:\n${formatAst(node.iterable, indent + 2)}\n${pad}  Body:\n${formatAst(node.body, indent + 2)}`;
    case 'Break':
      return `${pad}Break`;
    case 'Continue':
      return `${pad}Continue`;
    case 'Block':
      return [
        `${pad}Block`,
        ...node.statements.map((s) => formatAst(s, indent + 1)),
      ].join('\n');
    case 'ExprStmt':
      return `${pad}ExprStmt\n${formatAst(node.expression, indent + 1)}`;
    case 'IntLiteral':
      return `${pad}Int(${node.value.toString()})`;
    case 'FloatLiteral':
      return `${pad}Float(${node.value})`;
    case 'BoolLiteral':
      return `${pad}Bool(${node.value})`;
    case 'StringLiteral':
      return `${pad}String(${JSON.stringify(node.value)})`;
    case 'NullLiteral':
      return `${pad}Null`;
    case 'ArrayLiteral':
      return [
        `${pad}Array[${node.elements.length}]`,
        ...node.elements.map((e) => formatAst(e, indent + 1)),
      ].join('\n');
    case 'Identifier':
      return `${pad}Ident(${node.name})`;
    case 'Unary':
      return `${pad}Unary(${node.operator})\n${formatAst(node.operand, indent + 1)}`;
    case 'Binary':
      return `${pad}Binary(${node.operator})\n${formatAst(node.left, indent + 1)}\n${formatAst(node.right, indent + 1)}`;
    case 'Assign':
      return `${pad}Assign(${node.name})\n${formatAst(node.value, indent + 1)}`;
    case 'IndexAssign':
      return `${pad}IndexAssign\n${formatAst(node.target, indent + 1)}\n${formatAst(node.index, indent + 1)}\n${formatAst(node.value, indent + 1)}`;
    case 'Call':
      return [
        `${pad}Call`,
        formatAst(node.callee, indent + 1),
        ...node.args.map((a) => formatAst(a, indent + 1)),
      ].join('\n');
    case 'Index':
      return `${pad}Index\n${formatAst(node.target, indent + 1)}\n${formatAst(node.index, indent + 1)}`;
    case 'Range':
      return `${pad}Range(${node.inclusive ? '..=' : '..'})\n${formatAst(node.start, indent + 1)}\n${formatAst(node.end, indent + 1)}`;
  }
}
