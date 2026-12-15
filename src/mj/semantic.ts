import { BlockStmt, Expr, Program, Stmt } from './ast';
import { MjDiagnostic } from './tokens';

export interface SymbolInfo {
  name: string;
  kind: 'variable' | 'const' | 'function' | 'builtin';
  mutable: boolean;
  arity?: number;
  scopeDepth: number;
}

export interface SemanticResult {
  diagnostics: MjDiagnostic[];
  symbols: SymbolInfo[];
  appName: string | null;
}

const BUILTIN_FUNCTIONS: Array<{ name: string; arity?: number }> = [
  { name: 'print' },
  { name: 'len', arity: 1 },
  { name: 'type_of', arity: 1 },
  { name: 'str', arity: 1 },
  { name: 'int', arity: 1 },
  { name: 'float', arity: 1 },
  { name: 'abs', arity: 1 },
  { name: 'min', arity: 2 },
  { name: 'max', arity: 2 },
  { name: 'push', arity: 2 },
  { name: 'pop', arity: 1 },
];

export function analyze(program: Program): SemanticResult {
  const diagnostics: MjDiagnostic[] = [];
  const recordedSymbols: SymbolInfo[] = [];
  const scopes: Array<Map<string, SymbolInfo>> = [new Map()];
  let loopDepth = 0;
  let fnDepth = 0;
  let appName: string | null = null;

  for (const b of BUILTIN_FUNCTIONS) {
    const info: SymbolInfo = {
      name: b.name,
      kind: 'builtin',
      mutable: false,
      arity: b.arity,
      scopeDepth: 0,
    };
    scopes[0].set(b.name, info);
  }

  function define(info: SymbolInfo): void {
    const current = scopes[scopes.length - 1];
    current.set(info.name, info);
    recordedSymbols.push(info);
  }

  function resolve(name: string): SymbolInfo | undefined {
    for (let i = scopes.length - 1; i >= 0; i--) {
      const hit = scopes[i].get(name);
      if (hit) return hit;
    }
    return undefined;
  }

  function checkBlock(block: BlockStmt): void {
    scopes.push(new Map());
    for (const stmt of block.statements) {
      checkStmt(stmt);
    }
    scopes.pop();
  }

  function checkStmt(stmt: Stmt): void {
    switch (stmt.kind) {
      case 'AppDecl':
        if (appName !== null) {
          diagnostics.push({
            stage: 'semantic',
            severity: 'warning',
            code: 'W2001',
            message: `Duplicate app declaration '${stmt.name}'; previously declared as '${appName}'`,
            span: stmt.span,
          });
        }
        appName = stmt.name;
        break;

      case 'LetDecl':
        checkExpr(stmt.initializer);
        define({
          name: stmt.name,
          kind: 'variable',
          mutable: true,
          scopeDepth: scopes.length - 1,
        });
        break;

      case 'ConstDecl':
        checkExpr(stmt.initializer);
        define({
          name: stmt.name,
          kind: 'const',
          mutable: false,
          scopeDepth: scopes.length - 1,
        });
        break;

      case 'FnDecl': {
        define({
          name: stmt.name,
          kind: 'function',
          mutable: false,
          arity: stmt.params.length,
          scopeDepth: scopes.length - 1,
        });
        scopes.push(new Map());
        fnDepth++;
        for (const param of stmt.params) {
          define({
            name: param,
            kind: 'variable',
            mutable: true,
            scopeDepth: scopes.length - 1,
          });
        }
        for (const inner of stmt.body.statements) {
          checkStmt(inner);
        }
        fnDepth--;
        scopes.pop();
        break;
      }

      case 'Return':
        if (fnDepth === 0) {
          diagnostics.push({
            stage: 'semantic',
            severity: 'error',
            code: 'E2001',
            message: "'return' statement is only valid inside a function",
            span: stmt.span,
          });
        }
        if (stmt.value) checkExpr(stmt.value);
        break;

      case 'If':
        checkExpr(stmt.condition);
        checkBlock(stmt.thenBranch);
        if (stmt.elseBranch) {
          if (stmt.elseBranch.kind === 'If') {
            checkStmt(stmt.elseBranch);
          } else {
            checkBlock(stmt.elseBranch);
          }
        }
        break;

      case 'While':
        checkExpr(stmt.condition);
        loopDepth++;
        checkBlock(stmt.body);
        loopDepth--;
        break;

      case 'For':
        checkExpr(stmt.iterable);
        scopes.push(new Map());
        define({
          name: stmt.variable,
          kind: 'variable',
          mutable: true,
          scopeDepth: scopes.length - 1,
        });
        loopDepth++;
        for (const inner of stmt.body.statements) {
          checkStmt(inner);
        }
        loopDepth--;
        scopes.pop();
        break;

      case 'Break':
        if (loopDepth === 0) {
          diagnostics.push({
            stage: 'semantic',
            severity: 'error',
            code: 'E2002',
            message: "'break' statement is only valid inside a loop",
            span: stmt.span,
          });
        }
        break;

      case 'Continue':
        if (loopDepth === 0) {
          diagnostics.push({
            stage: 'semantic',
            severity: 'error',
            code: 'E2003',
            message: "'continue' statement is only valid inside a loop",
            span: stmt.span,
          });
        }
        break;

      case 'Block':
        checkBlock(stmt);
        break;

      case 'ExprStmt':
        checkExpr(stmt.expression);
        break;
    }
  }

  function checkExpr(expr: Expr): void {
    switch (expr.kind) {
      case 'IntLiteral':
      case 'FloatLiteral':
      case 'BoolLiteral':
      case 'StringLiteral':
      case 'NullLiteral':
        return;

      case 'ArrayLiteral':
        for (const el of expr.elements) checkExpr(el);
        return;

      case 'Identifier': {
        const sym = resolve(expr.name);
        if (!sym) {
          diagnostics.push({
            stage: 'semantic',
            severity: 'error',
            code: 'E2004',
            message: `Undefined identifier '${expr.name}'`,
            span: expr.span,
          });
        }
        return;
      }

      case 'Unary':
        checkExpr(expr.operand);
        return;

      case 'Binary':
        checkExpr(expr.left);
        checkExpr(expr.right);
        return;

      case 'Range':
        checkExpr(expr.start);
        checkExpr(expr.end);
        return;

      case 'Assign': {
        const sym = resolve(expr.name);
        if (!sym) {
          diagnostics.push({
            stage: 'semantic',
            severity: 'error',
            code: 'E2004',
            message: `Cannot assign to undefined variable '${expr.name}'`,
            span: expr.span,
          });
        } else if (!sym.mutable) {
          diagnostics.push({
            stage: 'semantic',
            severity: 'error',
            code: 'E2005',
            message: `Cannot reassign immutable ${sym.kind} '${expr.name}'`,
            span: expr.span,
          });
        }
        checkExpr(expr.value);
        return;
      }

      case 'IndexAssign':
        checkExpr(expr.target);
        checkExpr(expr.index);
        checkExpr(expr.value);
        return;

      case 'Index':
        checkExpr(expr.target);
        checkExpr(expr.index);
        return;

      case 'Call': {
        checkExpr(expr.callee);
        for (const arg of expr.args) checkExpr(arg);
        if (expr.callee.kind === 'Identifier') {
          const sym = resolve(expr.callee.name);
          if (sym && sym.arity !== undefined && sym.arity !== expr.args.length) {
            diagnostics.push({
              stage: 'semantic',
              severity: 'error',
              code: 'E2006',
              message: `Function '${expr.callee.name}' expects ${sym.arity} argument(s), got ${expr.args.length}`,
              span: expr.span,
            });
          }
        }
        return;
      }
    }
  }

  // First pass: hoist top-level function declarations so mutual recursion works
  for (const stmt of program.statements) {
    if (stmt.kind === 'FnDecl') {
      scopes[0].set(stmt.name, {
        name: stmt.name,
        kind: 'function',
        mutable: false,
        arity: stmt.params.length,
        scopeDepth: 0,
      });
    }
  }

  for (const stmt of program.statements) {
    checkStmt(stmt);
  }

  return { diagnostics, symbols: recordedSymbols, appName };
}
