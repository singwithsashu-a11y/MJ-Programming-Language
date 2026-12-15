import { BlockStmt, Expr, Program, Stmt } from './ast';
import { MjDiagnostic, Span } from './tokens';

export interface SymbolInfo {
  name: string;
  kind: 'variable' | 'const' | 'function' | 'builtin';
  mutable: boolean;
  typeAnnotation?: string;
  arity?: number;
  scopeDepth: number;
}

export interface SemanticResult {
  diagnostics: MjDiagnostic[];
  symbols: SymbolInfo[];
  appName: string | null;
}

const VALID_TYPES = new Set(['int', 'float', 'bool', 'string', 'array', 'null', 'any']);

const BUILTIN_FUNCTIONS: Array<{ name: string; arity?: number; returnType?: string }> = [
  { name: 'print', returnType: 'null' },
  { name: 'len', arity: 1, returnType: 'int' },
  { name: 'type_of', arity: 1, returnType: 'string' },
  { name: 'str', arity: 1, returnType: 'string' },
  { name: 'int', arity: 1, returnType: 'int' },
  { name: 'float', arity: 1, returnType: 'float' },
  { name: 'abs', arity: 1 },
  { name: 'min', arity: 2 },
  { name: 'max', arity: 2 },
  { name: 'push', arity: 2, returnType: 'int' },
  { name: 'pop', arity: 1 },
];

export function analyze(program: Program): SemanticResult {
  const diagnostics: MjDiagnostic[] = [];
  const recordedSymbols: SymbolInfo[] = [];
  const scopes: Array<Map<string, SymbolInfo>> = [new Map()];
  const fnReturnTypes: Array<string | undefined> = [];
  let loopDepth = 0;
  let appName: string | null = null;

  for (const b of BUILTIN_FUNCTIONS) {
    scopes[0].set(b.name, {
      name: b.name,
      kind: 'builtin',
      mutable: false,
      arity: b.arity,
      typeAnnotation: b.returnType,
      scopeDepth: 0,
    });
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

  function validateTypeName(typeName: string | undefined, span: Span): void {
    if (typeName && !VALID_TYPES.has(typeName)) {
      diagnostics.push({
        stage: 'semantic',
        severity: 'error',
        code: 'E2008',
        message: `Unknown type annotation '${typeName}'. Valid types: int, float, bool, string, array, null, any`,
        span,
      });
    }
  }

  function inferExprType(expr: Expr): string | undefined {
    switch (expr.kind) {
      case 'IntLiteral':
        return 'int';
      case 'FloatLiteral':
        return 'float';
      case 'BoolLiteral':
        return 'bool';
      case 'StringLiteral':
        return 'string';
      case 'NullLiteral':
        return 'null';
      case 'ArrayLiteral':
        return 'array';
      case 'Identifier':
        return resolve(expr.name)?.typeAnnotation;
      case 'Unary':
        if (expr.operator === '!') return 'bool';
        return inferExprType(expr.operand);
      case 'Binary': {
        if (['==', '!=', '<', '<=', '>', '>=', '&&', '||'].includes(expr.operator)) {
          return 'bool';
        }
        const lt = inferExprType(expr.left);
        const rt = inferExprType(expr.right);
        if (expr.operator === '+' && (lt === 'string' || rt === 'string')) return 'string';
        if (lt === 'float' || rt === 'float') return 'float';
        if (lt === 'int' && rt === 'int') return 'int';
        return undefined;
      }
      case 'Call':
        if (expr.callee.kind === 'Identifier') {
          return resolve(expr.callee.name)?.typeAnnotation;
        }
        return undefined;
      default:
        return undefined;
    }
  }

  function checkTypeCompatible(expected: string | undefined, actual: string | undefined, context: string, span: Span): void {
    if (!expected || expected === 'any' || !actual || actual === 'any') return;
    if (expected === 'float' && actual === 'int') return;
    if (expected !== actual) {
      diagnostics.push({
        stage: 'semantic',
        severity: 'error',
        code: 'E2007',
        message: `Type mismatch in ${context}: expected '${expected}', got '${actual}'`,
        span,
      });
    }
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

      case 'LetDecl': {
        validateTypeName(stmt.typeAnnotation, stmt.span);
        checkExpr(stmt.initializer);
        const inferred = inferExprType(stmt.initializer);
        checkTypeCompatible(stmt.typeAnnotation, inferred, `let '${stmt.name}'`, stmt.span);
        define({
          name: stmt.name,
          kind: 'variable',
          mutable: true,
          typeAnnotation: stmt.typeAnnotation ?? inferred,
          scopeDepth: scopes.length - 1,
        });
        break;
      }

      case 'ConstDecl': {
        validateTypeName(stmt.typeAnnotation, stmt.span);
        checkExpr(stmt.initializer);
        const inferred = inferExprType(stmt.initializer);
        checkTypeCompatible(stmt.typeAnnotation, inferred, `const '${stmt.name}'`, stmt.span);
        define({
          name: stmt.name,
          kind: 'const',
          mutable: false,
          typeAnnotation: stmt.typeAnnotation ?? inferred,
          scopeDepth: scopes.length - 1,
        });
        break;
      }

      case 'FnDecl': {
        validateTypeName(stmt.returnType, stmt.span);
        define({
          name: stmt.name,
          kind: 'function',
          mutable: false,
          arity: stmt.params.length,
          typeAnnotation: stmt.returnType,
          scopeDepth: scopes.length - 1,
        });
        scopes.push(new Map());
        fnReturnTypes.push(stmt.returnType);
        stmt.params.forEach((param, idx) => {
          const pType = stmt.paramTypes?.[idx];
          validateTypeName(pType, stmt.span);
          define({
            name: param,
            kind: 'variable',
            mutable: true,
            typeAnnotation: pType,
            scopeDepth: scopes.length - 1,
          });
        });
        for (const inner of stmt.body.statements) {
          checkStmt(inner);
        }
        fnReturnTypes.pop();
        scopes.pop();
        break;
      }

      case 'Return':
        if (fnReturnTypes.length === 0) {
          diagnostics.push({
            stage: 'semantic',
            severity: 'error',
            code: 'E2001',
            message: "'return' statement is only valid inside a function",
            span: stmt.span,
          });
        }
        if (stmt.value) {
          checkExpr(stmt.value);
          const expectedRet = fnReturnTypes[fnReturnTypes.length - 1];
          const actualRet = inferExprType(stmt.value);
          checkTypeCompatible(expectedRet, actualRet, 'return value', stmt.span);
        }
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
        if (sym?.typeAnnotation) {
          checkTypeCompatible(sym.typeAnnotation, inferExprType(expr.value), `assignment to '${expr.name}'`, expr.span);
        }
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

  for (const stmt of program.statements) {
    if (stmt.kind === 'FnDecl') {
      scopes[0].set(stmt.name, {
        name: stmt.name,
        kind: 'function',
        mutable: false,
        arity: stmt.params.length,
        typeAnnotation: stmt.returnType,
        scopeDepth: 0,
      });
    }
  }

  for (const stmt of program.statements) {
    checkStmt(stmt);
  }

  return { diagnostics, symbols: recordedSymbols, appName };
}
