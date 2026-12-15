import { BlockStmt, Expr, Program, Stmt } from './ast';
import { MjDiagnostic } from './tokens';
import {
  callBuiltin,
  checkI64,
  createGlobalEnv,
  Environment,
  evalBinaryOp,
  isTruthy,
  MjRuntimeError,
  MjValue,
} from './values';

class ReturnSignal {
  constructor(public readonly value: MjValue) {}
}
class BreakSignal {}
class ContinueSignal {}

export interface InterpretResult {
  stdout: string[];
  error: MjDiagnostic | null;
  globals: Array<{ name: string; type: string; value: string; mutable: boolean }>;
  appName: string | null;
  steps: number;
  elapsedMs: number;
}

const MAX_STEPS = 200_000;

export class Interpreter {
  private readonly globalEnv: Environment = createGlobalEnv();
  private readonly stdout: string[] = [];
  private appName: string | null = null;
  private steps = 0;

  public execute(program: Program): InterpretResult {
    const start = performance.now();
    try {
      for (const stmt of program.statements) {
        this.execStmt(stmt, this.globalEnv);
      }
      return {
        stdout: this.stdout,
        error: null,
        globals: this.globalEnv.snapshot(),
        appName: this.appName,
        steps: this.steps,
        elapsedMs: performance.now() - start,
      };
    } catch (err) {
      if (err instanceof MjRuntimeError) {
        return {
          stdout: this.stdout,
          error: {
            stage: 'interpreter',
            severity: 'error',
            code: err.code,
            message: err.message,
            span: err.span,
          },
          globals: this.globalEnv.snapshot(),
          appName: this.appName,
          steps: this.steps,
          elapsedMs: performance.now() - start,
        };
      }
      throw err;
    }
  }

  private tick(span?: Stmt['span']): void {
    this.steps++;
    if (this.steps > MAX_STEPS) {
      throw new MjRuntimeError(
        'E3009',
        `Execution step limit (${MAX_STEPS.toLocaleString()}) exceeded (possible infinite loop)`,
        span
      );
    }
  }

  private execBlock(block: BlockStmt, env: Environment): void {
    for (const stmt of block.statements) {
      this.execStmt(stmt, env);
    }
  }

  private execStmt(stmt: Stmt, env: Environment): void {
    this.tick(stmt.span);
    switch (stmt.kind) {
      case 'AppDecl':
        this.appName = stmt.name;
        return;

      case 'LetDecl': {
        const val = this.evalExpr(stmt.initializer, env);
        env.define(stmt.name, val, true);
        return;
      }

      case 'ConstDecl': {
        const val = this.evalExpr(stmt.initializer, env);
        env.define(stmt.name, val, false);
        return;
      }

      case 'FnDecl': {
        env.define(
          stmt.name,
          {
            type: 'function',
            name: stmt.name,
            params: stmt.params,
            body: stmt.body,
            closure: env,
          },
          false
        );
        return;
      }

      case 'Return': {
        const val: MjValue = stmt.value ? this.evalExpr(stmt.value, env) : { type: 'null' };
        throw new ReturnSignal(val);
      }

      case 'Break':
        throw new BreakSignal();

      case 'Continue':
        throw new ContinueSignal();

      case 'Block': {
        const child = new Environment(env);
        this.execBlock(stmt, child);
        return;
      }

      case 'If': {
        const cond = this.evalExpr(stmt.condition, env);
        if (isTruthy(cond)) {
          this.execBlock(stmt.thenBranch, new Environment(env));
        } else if (stmt.elseBranch) {
          if (stmt.elseBranch.kind === 'If') {
            this.execStmt(stmt.elseBranch, env);
          } else {
            this.execBlock(stmt.elseBranch, new Environment(env));
          }
        }
        return;
      }

      case 'While': {
        while (isTruthy(this.evalExpr(stmt.condition, env))) {
          this.tick(stmt.span);
          try {
            this.execBlock(stmt.body, new Environment(env));
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            throw sig;
          }
        }
        return;
      }

      case 'For': {
        const iterable = this.evalExpr(stmt.iterable, env);
        if (iterable.type === 'range') {
          let current = iterable.start;
          const limit = iterable.end;
          while (iterable.inclusive ? current <= limit : current < limit) {
            this.tick(stmt.span);
            const loopEnv = new Environment(env);
            loopEnv.define(stmt.variable, { type: 'int', value: current }, true);
            try {
              this.execBlock(stmt.body, loopEnv);
            } catch (sig) {
              if (sig instanceof BreakSignal) break;
              if (sig instanceof ContinueSignal) {
                current += 1n;
                continue;
              }
              throw sig;
            }
            current += 1n;
          }
          return;
        }
        if (iterable.type === 'array') {
          for (const el of iterable.elements) {
            this.tick(stmt.span);
            const loopEnv = new Environment(env);
            loopEnv.define(stmt.variable, el, true);
            try {
              this.execBlock(stmt.body, loopEnv);
            } catch (sig) {
              if (sig instanceof BreakSignal) break;
              if (sig instanceof ContinueSignal) continue;
              throw sig;
            }
          }
          return;
        }
        throw new MjRuntimeError(
          'E3005',
          `Type error: 'for' loop expects range or array, got '${iterable.type}'`,
          stmt.span
        );
      }

      case 'ExprStmt':
        this.evalExpr(stmt.expression, env);
        return;
    }
  }

  private evalExpr(expr: Expr, env: Environment): MjValue {
    switch (expr.kind) {
      case 'IntLiteral':
        return { type: 'int', value: expr.value };
      case 'FloatLiteral':
        return { type: 'float', value: expr.value };
      case 'BoolLiteral':
        return { type: 'bool', value: expr.value };
      case 'StringLiteral':
        return { type: 'string', value: expr.value };
      case 'NullLiteral':
        return { type: 'null' };
      case 'ArrayLiteral':
        return {
          type: 'array',
          elements: expr.elements.map((e) => this.evalExpr(e, env)),
        };
      case 'Identifier':
        return env.get(expr.name, expr.span);

      case 'Unary': {
        const val = this.evalExpr(expr.operand, env);
        if (expr.operator === '-') {
          if (val.type === 'int') {
            return { type: 'int', value: checkI64(-val.value, expr.span) };
          }
          if (val.type === 'float') {
            return { type: 'float', value: -val.value };
          }
          throw new MjRuntimeError(
            'E3005',
            `Type error: unary '-' cannot be applied to '${val.type}'`,
            expr.span
          );
        }
        if (expr.operator === '!') {
          return { type: 'bool', value: !isTruthy(val) };
        }
        throw new MjRuntimeError('E3005', `Unknown unary operator '${expr.operator}'`, expr.span);
      }

      case 'Binary': {
        if (expr.operator === '&&') {
          const left = this.evalExpr(expr.left, env);
          if (!isTruthy(left)) return { type: 'bool', value: false };
          return { type: 'bool', value: isTruthy(this.evalExpr(expr.right, env)) };
        }
        if (expr.operator === '||') {
          const left = this.evalExpr(expr.left, env);
          if (isTruthy(left)) return { type: 'bool', value: true };
          return { type: 'bool', value: isTruthy(this.evalExpr(expr.right, env)) };
        }
        const left = this.evalExpr(expr.left, env);
        const right = this.evalExpr(expr.right, env);
        return evalBinaryOp(expr.operator, left, right, expr.span);
      }

      case 'Range': {
        const start = this.evalExpr(expr.start, env);
        const end = this.evalExpr(expr.end, env);
        if (start.type !== 'int' || end.type !== 'int') {
          throw new MjRuntimeError(
            'E3005',
            `Type error: range bounds must be integers, got '${start.type}' and '${end.type}'`,
            expr.span
          );
        }
        return {
          type: 'range',
          start: start.value,
          end: end.value,
          inclusive: expr.inclusive,
        };
      }

      case 'Assign': {
        const val = this.evalExpr(expr.value, env);
        env.assign(expr.name, val, expr.span);
        return val;
      }

      case 'Index': {
        const target = this.evalExpr(expr.target, env);
        const index = this.evalExpr(expr.index, env);
        if (index.type !== 'int') {
          throw new MjRuntimeError(
            'E3005',
            `Type error: index must be integer, got '${index.type}'`,
            expr.span
          );
        }
        const i = Number(index.value);
        if (target.type === 'array') {
          if (i < 0 || i >= target.elements.length) {
            throw new MjRuntimeError(
              'E3007',
              `Index out of bounds: index ${i} for array of length ${target.elements.length}`,
              expr.span
            );
          }
          return target.elements[i];
        }
        if (target.type === 'string') {
          if (i < 0 || i >= target.value.length) {
            throw new MjRuntimeError(
              'E3007',
              `Index out of bounds: index ${i} for string of length ${target.value.length}`,
              expr.span
            );
          }
          return { type: 'string', value: target.value[i] };
        }
        throw new MjRuntimeError(
          'E3005',
          `Type error: cannot index into '${target.type}'`,
          expr.span
        );
      }

      case 'IndexAssign': {
        const target = this.evalExpr(expr.target, env);
        const index = this.evalExpr(expr.index, env);
        const value = this.evalExpr(expr.value, env);
        if (target.type !== 'array') {
          throw new MjRuntimeError(
            'E3005',
            `Type error: cannot assign index on '${target.type}'`,
            expr.span
          );
        }
        if (index.type !== 'int') {
          throw new MjRuntimeError(
            'E3005',
            `Type error: array index must be integer, got '${index.type}'`,
            expr.span
          );
        }
        const i = Number(index.value);
        if (i < 0 || i >= target.elements.length) {
          throw new MjRuntimeError(
            'E3007',
            `Index out of bounds: index ${i} for array of length ${target.elements.length}`,
            expr.span
          );
        }
        target.elements[i] = value;
        return value;
      }

      case 'Call': {
        const callee = this.evalExpr(expr.callee, env);
        const args = expr.args.map((a) => this.evalExpr(a, env));
        if (callee.type === 'builtin') {
          return callBuiltin(callee.name, args, this.stdout, expr.span);
        }
        if (callee.type === 'function') {
          if (args.length !== callee.params.length) {
            throw new MjRuntimeError(
              'E3006',
              `Function '${callee.name}' expects ${callee.params.length} argument(s), got ${args.length}`,
              expr.span
            );
          }
          const fnEnv = new Environment(callee.closure);
          callee.params.forEach((param, idx) => {
            fnEnv.define(param, args[idx], true);
          });
          try {
            this.execBlock(callee.body, fnEnv);
          } catch (sig) {
            if (sig instanceof ReturnSignal) {
              return sig.value;
            }
            throw sig;
          }
          return { type: 'null' };
        }
        throw new MjRuntimeError(
          'E3008',
          `Type error: '${callee.type}' is not callable`,
          expr.span
        );
      }
    }
  }
}

export function interpret(program: Program): InterpretResult {
  return new Interpreter().execute(program);
}
