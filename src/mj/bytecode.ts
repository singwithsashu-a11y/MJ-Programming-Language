import { BlockStmt, Expr, Program, Stmt } from './ast';
import { MjDiagnostic, Span } from './tokens';
import { formatValue, MjValue } from './values';

export enum OpCode {
  CONST = 'CONST',
  NULL = 'NULL',
  TRUE = 'TRUE',
  FALSE = 'FALSE',
  POP = 'POP',
  DUP = 'DUP',

  DEFINE_GLOBAL = 'DEFINE_GLOBAL',
  DEFINE_CONST = 'DEFINE_CONST',
  LOAD_GLOBAL = 'LOAD_GLOBAL',
  STORE_GLOBAL = 'STORE_GLOBAL',

  LOAD_LOCAL = 'LOAD_LOCAL',
  STORE_LOCAL = 'STORE_LOCAL',

  ADD = 'ADD',
  SUB = 'SUB',
  MUL = 'MUL',
  DIV = 'DIV',
  MOD = 'MOD',
  NEG = 'NEG',
  NOT = 'NOT',

  EQ = 'EQ',
  NEQ = 'NEQ',
  LT = 'LT',
  LTE = 'LTE',
  GT = 'GT',
  GTE = 'GTE',

  JUMP = 'JUMP',
  JUMP_IF_FALSE = 'JUMP_IF_FALSE',
  JUMP_IF_TRUE = 'JUMP_IF_TRUE',
  LOOP = 'LOOP',

  CALL = 'CALL',
  RETURN = 'RETURN',

  MAKE_ARRAY = 'MAKE_ARRAY',
  INDEX_GET = 'INDEX_GET',
  INDEX_SET = 'INDEX_SET',
  MAKE_RANGE = 'MAKE_RANGE',
  ITER_LEN = 'ITER_LEN',
  ITER_GET = 'ITER_GET',

  SET_APP = 'SET_APP',
  HALT = 'HALT',
}

export interface Instruction {
  op: OpCode;
  operand?: number;
  operand2?: number;
  line: number;
}

export interface BytecodeChunk {
  name: string;
  params: string[];
  instructions: Instruction[];
  constants: MjValue[];
  localCount: number;
}

export interface CompiledModule {
  chunks: BytecodeChunk[]; // index 0 is <main>
  errors: MjDiagnostic[];
}

interface LocalSlot {
  name: string;
  depth: number;
  mutable: boolean;
}

interface LoopContext {
  startIp: number;
  breakJumps: number[];
  continueJumps: number[];
  continueTarget?: number;
  localCountAtEntry: number;
}

class ChunkCompiler {
  public readonly chunk: BytecodeChunk;
  private readonly locals: LocalSlot[] = [];
  private scopeDepth = 0;
  private readonly loopStack: LoopContext[] = [];
  private readonly isFunction: boolean;

  constructor(
    name: string,
    params: string[],
    isFunction: boolean,
    private readonly allChunks: BytecodeChunk[],
    private readonly errors: MjDiagnostic[]
  ) {
    this.isFunction = isFunction;
    this.chunk = {
      name,
      params,
      instructions: [],
      constants: [],
      localCount: 0,
    };
    if (isFunction) {
      this.scopeDepth = 1;
      for (const p of params) {
        this.addLocal(p, true);
      }
    }
  }

  private emit(op: OpCode, line: number, operand?: number, operand2?: number): number {
    this.chunk.instructions.push({ op, operand, operand2, line });
    return this.chunk.instructions.length - 1;
  }

  private addConst(val: MjValue): number {
    this.chunk.constants.push(val);
    return this.chunk.constants.length - 1;
  }

  private addLocal(name: string, mutable: boolean): number {
    const slot = this.locals.length;
    this.locals.push({ name, depth: this.scopeDepth, mutable });
    if (this.locals.length > this.chunk.localCount) {
      this.chunk.localCount = this.locals.length;
    }
    return slot;
  }

  private resolveLocal(name: string): { slot: number; mutable: boolean } | null {
    for (let i = this.locals.length - 1; i >= 0; i--) {
      if (this.locals[i].name === name) {
        return { slot: i, mutable: this.locals[i].mutable };
      }
    }
    return null;
  }

  private patchJump(jumpIndex: number, targetIp?: number): void {
    const target = targetIp ?? this.chunk.instructions.length;
    this.chunk.instructions[jumpIndex].operand = target;
  }

  private beginScope(): void {
    this.scopeDepth++;
  }

  private endScope(): void {
    this.scopeDepth--;
    while (this.locals.length > 0 && this.locals[this.locals.length - 1].depth > this.scopeDepth) {
      this.locals.pop();
    }
  }

  public compileStatements(statements: Stmt[]): void {
    for (const stmt of statements) {
      this.compileStmt(stmt);
    }
    if (this.isFunction) {
      this.emit(OpCode.NULL, 0);
      this.emit(OpCode.RETURN, 0);
    } else {
      this.emit(OpCode.HALT, 0);
    }
  }

  private compileBlock(block: BlockStmt): void {
    this.beginScope();
    for (const stmt of block.statements) {
      this.compileStmt(stmt);
    }
    this.endScope();
  }

  private compileStmt(stmt: Stmt): void {
    const line = stmt.span.line;
    switch (stmt.kind) {
      case 'AppDecl': {
        const cIdx = this.addConst({ type: 'string', value: stmt.name });
        this.emit(OpCode.SET_APP, line, cIdx);
        return;
      }

      case 'LetDecl': {
        this.compileExpr(stmt.initializer);
        if (this.scopeDepth > 0) {
          const slot = this.addLocal(stmt.name, true);
          this.emit(OpCode.STORE_LOCAL, line, slot);
          this.emit(OpCode.POP, line);
        } else {
          const nameIdx = this.addConst({ type: 'string', value: stmt.name });
          this.emit(OpCode.DEFINE_GLOBAL, line, nameIdx);
        }
        return;
      }

      case 'ConstDecl': {
        this.compileExpr(stmt.initializer);
        if (this.scopeDepth > 0) {
          const slot = this.addLocal(stmt.name, false);
          this.emit(OpCode.STORE_LOCAL, line, slot);
          this.emit(OpCode.POP, line);
        } else {
          const nameIdx = this.addConst({ type: 'string', value: stmt.name });
          this.emit(OpCode.DEFINE_CONST, line, nameIdx);
        }
        return;
      }

      case 'FnDecl': {
        const fnCompiler = new ChunkCompiler(
          stmt.name,
          stmt.params,
          true,
          this.allChunks,
          this.errors
        );
        const chunkIndex = this.allChunks.length;
        this.allChunks.push(fnCompiler.chunk);
        fnCompiler.compileStatements(stmt.body.statements);

        const fnConstIdx = this.addConst({
          type: 'vm_function',
          name: stmt.name,
          params: stmt.params,
          chunkIndex,
        });
        this.emit(OpCode.CONST, line, fnConstIdx);
        if (this.scopeDepth > 0) {
          const slot = this.addLocal(stmt.name, false);
          this.emit(OpCode.STORE_LOCAL, line, slot);
          this.emit(OpCode.POP, line);
        } else {
          const nameIdx = this.addConst({ type: 'string', value: stmt.name });
          this.emit(OpCode.DEFINE_CONST, line, nameIdx);
        }
        return;
      }

      case 'Return': {
        if (stmt.value) {
          this.compileExpr(stmt.value);
        } else {
          this.emit(OpCode.NULL, line);
        }
        this.emit(OpCode.RETURN, line);
        return;
      }

      case 'If': {
        this.compileExpr(stmt.condition);
        const jumpToElse = this.emit(OpCode.JUMP_IF_FALSE, line, 0);
        this.emit(OpCode.POP, line);
        this.compileBlock(stmt.thenBranch);
        const jumpOverElse = this.emit(OpCode.JUMP, line, 0);
        this.patchJump(jumpToElse);
        this.emit(OpCode.POP, line);
        if (stmt.elseBranch) {
          if (stmt.elseBranch.kind === 'If') {
            this.compileStmt(stmt.elseBranch);
          } else {
            this.compileBlock(stmt.elseBranch);
          }
        }
        this.patchJump(jumpOverElse);
        return;
      }

      case 'While': {
        const loopStart = this.chunk.instructions.length;
        const ctx: LoopContext = {
          startIp: loopStart,
          breakJumps: [],
          continueJumps: [],
          continueTarget: loopStart,
          localCountAtEntry: this.locals.length,
        };
        this.loopStack.push(ctx);
        this.compileExpr(stmt.condition);
        const exitJump = this.emit(OpCode.JUMP_IF_FALSE, line, 0);
        this.emit(OpCode.POP, line);
        this.compileBlock(stmt.body);
        this.emit(OpCode.LOOP, line, loopStart);
        this.patchJump(exitJump);
        this.emit(OpCode.POP, line);
        for (const bj of ctx.breakJumps) {
          this.patchJump(bj);
        }
        this.loopStack.pop();
        return;
      }

      case 'For': {
        // Desugar `for v in iterable { body }` into indexed loop using hidden local slots
        this.beginScope();
        this.compileExpr(stmt.iterable);
        const iterSlot = this.addLocal(`__iter_${this.locals.length}`, true);
        this.emit(OpCode.STORE_LOCAL, line, iterSlot);
        this.emit(OpCode.POP, line);

        const zeroIdx = this.addConst({ type: 'int', value: 0n });
        this.emit(OpCode.CONST, line, zeroIdx);
        const idxSlot = this.addLocal(`__idx_${this.locals.length}`, true);
        this.emit(OpCode.STORE_LOCAL, line, idxSlot);
        this.emit(OpCode.POP, line);

        const loopVarSlot = this.addLocal(stmt.variable, true);

        const loopStart = this.chunk.instructions.length;
        const ctx: LoopContext = {
          startIp: loopStart,
          breakJumps: [],
          continueJumps: [],
          localCountAtEntry: this.locals.length,
        };
        this.loopStack.push(ctx);

        // Condition: idx < ITER_LEN(iter)
        this.emit(OpCode.LOAD_LOCAL, line, idxSlot);
        this.emit(OpCode.LOAD_LOCAL, line, iterSlot);
        this.emit(OpCode.ITER_LEN, line);
        this.emit(OpCode.LT, line);
        const exitJump = this.emit(OpCode.JUMP_IF_FALSE, line, 0);
        this.emit(OpCode.POP, line);

        // loopVar = ITER_GET(iter, idx)
        this.emit(OpCode.LOAD_LOCAL, line, iterSlot);
        this.emit(OpCode.LOAD_LOCAL, line, idxSlot);
        this.emit(OpCode.ITER_GET, line);
        this.emit(OpCode.STORE_LOCAL, line, loopVarSlot);
        this.emit(OpCode.POP, line);

        this.compileBlock(stmt.body);

        // Continue lands at increment step
        const incIp = this.chunk.instructions.length;
        for (const cj of ctx.continueJumps) {
          this.patchJump(cj, incIp);
        }

        const oneIdx = this.addConst({ type: 'int', value: 1n });
        this.emit(OpCode.LOAD_LOCAL, line, idxSlot);
        this.emit(OpCode.CONST, line, oneIdx);
        this.emit(OpCode.ADD, line);
        this.emit(OpCode.STORE_LOCAL, line, idxSlot);
        this.emit(OpCode.POP, line);
        this.emit(OpCode.LOOP, line, loopStart);

        this.patchJump(exitJump);
        this.emit(OpCode.POP, line);
        for (const bj of ctx.breakJumps) {
          this.patchJump(bj);
        }
        this.loopStack.pop();
        this.endScope();
        return;
      }

      case 'Break': {
        const ctx = this.loopStack[this.loopStack.length - 1];
        if (!ctx) {
          this.errors.push({
            stage: 'compiler',
            severity: 'error',
            code: 'E4001',
            message: "'break' outside of loop",
            span: stmt.span,
          });
          return;
        }
        const jmp = this.emit(OpCode.JUMP, line, 0);
        ctx.breakJumps.push(jmp);
        return;
      }

      case 'Continue': {
        const ctx = this.loopStack[this.loopStack.length - 1];
        if (!ctx) {
          this.errors.push({
            stage: 'compiler',
            severity: 'error',
            code: 'E4002',
            message: "'continue' outside of loop",
            span: stmt.span,
          });
          return;
        }
        if (ctx.continueTarget !== undefined) {
          this.emit(OpCode.LOOP, line, ctx.continueTarget);
        } else {
          const jmp = this.emit(OpCode.JUMP, line, 0);
          ctx.continueJumps.push(jmp);
        }
        return;
      }

      case 'Block':
        this.compileBlock(stmt);
        return;

      case 'ExprStmt':
        this.compileExpr(stmt.expression);
        this.emit(OpCode.POP, line);
        return;
    }
  }

  private compileExpr(expr: Expr): void {
    const line = expr.span.line;
    switch (expr.kind) {
      case 'IntLiteral': {
        const idx = this.addConst({ type: 'int', value: expr.value });
        this.emit(OpCode.CONST, line, idx);
        return;
      }
      case 'FloatLiteral': {
        const idx = this.addConst({ type: 'float', value: expr.value });
        this.emit(OpCode.CONST, line, idx);
        return;
      }
      case 'StringLiteral': {
        const idx = this.addConst({ type: 'string', value: expr.value });
        this.emit(OpCode.CONST, line, idx);
        return;
      }
      case 'BoolLiteral':
        this.emit(expr.value ? OpCode.TRUE : OpCode.FALSE, line);
        return;
      case 'NullLiteral':
        this.emit(OpCode.NULL, line);
        return;
      case 'ArrayLiteral': {
        for (const el of expr.elements) {
          this.compileExpr(el);
        }
        this.emit(OpCode.MAKE_ARRAY, line, expr.elements.length);
        return;
      }
      case 'Identifier': {
        const local = this.resolveLocal(expr.name);
        if (local !== null) {
          this.emit(OpCode.LOAD_LOCAL, line, local.slot);
        } else {
          const nameIdx = this.addConst({ type: 'string', value: expr.name });
          this.emit(OpCode.LOAD_GLOBAL, line, nameIdx);
        }
        return;
      }
      case 'Assign': {
        this.compileExpr(expr.value);
        const local = this.resolveLocal(expr.name);
        if (local !== null) {
          if (!local.mutable) {
            this.errors.push({
              stage: 'compiler',
              severity: 'error',
              code: 'E3004',
              message: `Cannot reassign constant '${expr.name}'`,
              span: expr.span,
            });
          }
          this.emit(OpCode.STORE_LOCAL, line, local.slot);
        } else {
          const nameIdx = this.addConst({ type: 'string', value: expr.name });
          this.emit(OpCode.STORE_GLOBAL, line, nameIdx);
        }
        return;
      }
      case 'Unary': {
        this.compileExpr(expr.operand);
        this.emit(expr.operator === '-' ? OpCode.NEG : OpCode.NOT, line);
        return;
      }
      case 'Binary': {
        if (expr.operator === '&&') {
          this.compileExpr(expr.left);
          const endJump = this.emit(OpCode.JUMP_IF_FALSE, line, 0);
          this.emit(OpCode.POP, line);
          this.compileExpr(expr.right);
          this.patchJump(endJump);
          return;
        }
        if (expr.operator === '||') {
          this.compileExpr(expr.left);
          const endJump = this.emit(OpCode.JUMP_IF_TRUE, line, 0);
          this.emit(OpCode.POP, line);
          this.compileExpr(expr.right);
          this.patchJump(endJump);
          return;
        }
        this.compileExpr(expr.left);
        this.compileExpr(expr.right);
        const opMap: Record<string, OpCode> = {
          '+': OpCode.ADD,
          '-': OpCode.SUB,
          '*': OpCode.MUL,
          '/': OpCode.DIV,
          '%': OpCode.MOD,
          '==': OpCode.EQ,
          '!=': OpCode.NEQ,
          '<': OpCode.LT,
          '<=': OpCode.LTE,
          '>': OpCode.GT,
          '>=': OpCode.GTE,
        };
        this.emit(opMap[expr.operator], line);
        return;
      }
      case 'Range': {
        this.compileExpr(expr.start);
        this.compileExpr(expr.end);
        this.emit(OpCode.MAKE_RANGE, line, expr.inclusive ? 1 : 0);
        return;
      }
      case 'Index': {
        this.compileExpr(expr.target);
        this.compileExpr(expr.index);
        this.emit(OpCode.INDEX_GET, line);
        return;
      }
      case 'IndexAssign': {
        this.compileExpr(expr.target);
        this.compileExpr(expr.index);
        this.compileExpr(expr.value);
        this.emit(OpCode.INDEX_SET, line);
        return;
      }
      case 'Call': {
        this.compileExpr(expr.callee);
        for (const arg of expr.args) {
          this.compileExpr(arg);
        }
        this.emit(OpCode.CALL, line, expr.args.length);
        return;
      }
    }
  }
}

export function compileToBytecode(program: Program): CompiledModule {
  const chunks: BytecodeChunk[] = [];
  const errors: MjDiagnostic[] = [];
  const mainCompiler = new ChunkCompiler('<main>', [], false, chunks, errors);
  chunks.push(mainCompiler.chunk);
  mainCompiler.compileStatements(program.statements);
  return { chunks, errors };
}

export function disassembleModule(mod: CompiledModule): string {
  const lines: string[] = [];
  for (let c = 0; c < mod.chunks.length; c++) {
    const chunk = mod.chunks[c];
    lines.push(
      `=== Chunk #${c}: ${chunk.name}(${chunk.params.join(', ')}) [locals: ${chunk.localCount}, consts: ${chunk.constants.length}] ===`
    );
    chunk.instructions.forEach((inst, ip) => {
      const addr = String(ip).padStart(4, '0');
      const lineStr = `L${String(inst.line).padStart(3, ' ')}`;
      let detail = '';
      if (inst.operand !== undefined) {
        if (
          inst.op === OpCode.CONST ||
          inst.op === OpCode.DEFINE_GLOBAL ||
          inst.op === OpCode.DEFINE_CONST ||
          inst.op === OpCode.LOAD_GLOBAL ||
          inst.op === OpCode.STORE_GLOBAL ||
          inst.op === OpCode.SET_APP
        ) {
          const val = chunk.constants[inst.operand];
          const repr = val?.type === 'string' ? JSON.stringify(val.value) : formatValue(val);
          detail = ` #${inst.operand}  (${repr})`;
        } else if (
          inst.op === OpCode.JUMP ||
          inst.op === OpCode.JUMP_IF_FALSE ||
          inst.op === OpCode.JUMP_IF_TRUE ||
          inst.op === OpCode.LOOP
        ) {
          detail = ` -> ${String(inst.operand).padStart(4, '0')}`;
        } else if (inst.op === OpCode.LOAD_LOCAL || inst.op === OpCode.STORE_LOCAL) {
          detail = ` slot[${inst.operand}]`;
        } else if (inst.op === OpCode.CALL) {
          detail = ` argc=${inst.operand}`;
        } else if (inst.op === OpCode.MAKE_ARRAY) {
          detail = ` len=${inst.operand}`;
        } else if (inst.op === OpCode.MAKE_RANGE) {
          detail = inst.operand === 1 ? ' inclusive(..=)' : ' exclusive(..)';
        } else {
          detail = ` ${inst.operand}`;
        }
      }
      lines.push(`  ${addr}  ${lineStr}  ${inst.op.padEnd(15, ' ')}${detail}`);
    });
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}

export function spanFromLine(line: number): Span {
  return { line, column: 1, offset: 0, length: 1 };
}
