import { CompiledModule, OpCode, spanFromLine } from './bytecode';
import { MjDiagnostic } from './tokens';
import {
  callBuiltin,
  checkI64,
  createGlobalEnv,
  evalBinaryOp,
  formatValue,
  isTruthy,
  MjRuntimeError,
  MjValue,
} from './values';

interface CallFrame {
  chunkIndex: number;
  ip: number;
  locals: MjValue[];
}

export interface VmTraceEntry {
  step: number;
  chunk: string;
  ip: number;
  op: OpCode;
  stackTop: string;
  stackDepth: number;
}

export interface VmResult {
  stdout: string[];
  error: MjDiagnostic | null;
  globals: Array<{ name: string; type: string; value: string; mutable: boolean }>;
  appName: string | null;
  steps: number;
  trace: VmTraceEntry[];
  elapsedMs: number;
}

const MAX_VM_STEPS = 250_000;
const MAX_TRACE_ENTRIES = 120;

export class VirtualMachine {
  private readonly stack: MjValue[] = [];
  private readonly frames: CallFrame[] = [];
  private readonly globals = createGlobalEnv();
  private readonly stdout: string[] = [];
  private readonly trace: VmTraceEntry[] = [];
  private appName: string | null = null;
  private steps = 0;

  public run(mod: CompiledModule): VmResult {
    const start = performance.now();
    if (mod.chunks.length === 0) {
      return {
        stdout: [],
        error: null,
        globals: [],
        appName: null,
        steps: 0,
        trace: [],
        elapsedMs: 0,
      };
    }

    const mainChunk = mod.chunks[0];
    this.frames.push({
      chunkIndex: 0,
      ip: 0,
      locals: new Array<MjValue>(mainChunk.localCount).fill({ type: 'null' }),
    });

    try {
      while (this.frames.length > 0) {
        const frame = this.frames[this.frames.length - 1];
        const chunk = mod.chunks[frame.chunkIndex];
        if (frame.ip >= chunk.instructions.length) {
          this.frames.pop();
          continue;
        }

        const inst = chunk.instructions[frame.ip];
        const currentIp = frame.ip;
        frame.ip++;
        this.steps++;

        if (this.steps > MAX_VM_STEPS) {
          throw new MjRuntimeError(
            'E3009',
            `VM instruction budget (${MAX_VM_STEPS.toLocaleString()}) exceeded`,
            spanFromLine(inst.line)
          );
        }

        const span = spanFromLine(inst.line);

        switch (inst.op) {
          case OpCode.CONST:
            this.stack.push(chunk.constants[inst.operand!]);
            break;
          case OpCode.NULL:
            this.stack.push({ type: 'null' });
            break;
          case OpCode.TRUE:
            this.stack.push({ type: 'bool', value: true });
            break;
          case OpCode.FALSE:
            this.stack.push({ type: 'bool', value: false });
            break;
          case OpCode.POP:
            this.stack.pop();
            break;
          case OpCode.DUP:
            this.stack.push(this.stack[this.stack.length - 1]);
            break;

          case OpCode.SET_APP: {
            const val = chunk.constants[inst.operand!];
            if (val.type === 'string') this.appName = val.value;
            break;
          }

          case OpCode.DEFINE_GLOBAL: {
            const nameVal = chunk.constants[inst.operand!];
            const val = this.pop(span);
            if (nameVal.type === 'string') {
              this.globals.define(nameVal.value, val, true);
            }
            break;
          }

          case OpCode.DEFINE_CONST: {
            const nameVal = chunk.constants[inst.operand!];
            const val = this.pop(span);
            if (nameVal.type === 'string') {
              this.globals.define(nameVal.value, val, false);
            }
            break;
          }

          case OpCode.LOAD_GLOBAL: {
            const nameVal = chunk.constants[inst.operand!];
            if (nameVal.type === 'string') {
              this.stack.push(this.globals.get(nameVal.value, span));
            }
            break;
          }

          case OpCode.STORE_GLOBAL: {
            const nameVal = chunk.constants[inst.operand!];
            const val = this.peek(span);
            if (nameVal.type === 'string') {
              this.globals.assign(nameVal.value, val, span);
            }
            break;
          }

          case OpCode.LOAD_LOCAL:
            this.stack.push(frame.locals[inst.operand!]);
            break;

          case OpCode.STORE_LOCAL:
            frame.locals[inst.operand!] = this.peek(span);
            break;

          case OpCode.ADD:
            this.binary('+', span);
            break;
          case OpCode.SUB:
            this.binary('-', span);
            break;
          case OpCode.MUL:
            this.binary('*', span);
            break;
          case OpCode.DIV:
            this.binary('/', span);
            break;
          case OpCode.MOD:
            this.binary('%', span);
            break;
          case OpCode.EQ:
            this.binary('==', span);
            break;
          case OpCode.NEQ:
            this.binary('!=', span);
            break;
          case OpCode.LT:
            this.binary('<', span);
            break;
          case OpCode.LTE:
            this.binary('<=', span);
            break;
          case OpCode.GT:
            this.binary('>', span);
            break;
          case OpCode.GTE:
            this.binary('>=', span);
            break;

          case OpCode.NEG: {
            const v = this.pop(span);
            if (v.type === 'int') {
              this.stack.push({ type: 'int', value: checkI64(-v.value, span) });
            } else if (v.type === 'float') {
              this.stack.push({ type: 'float', value: -v.value });
            } else {
              throw new MjRuntimeError(
                'E3005',
                `Type error: unary '-' cannot be applied to '${v.type}'`,
                span
              );
            }
            break;
          }

          case OpCode.NOT: {
            const v = this.pop(span);
            this.stack.push({ type: 'bool', value: !isTruthy(v) });
            break;
          }

          case OpCode.JUMP:
          case OpCode.LOOP:
            frame.ip = inst.operand!;
            break;

          case OpCode.JUMP_IF_FALSE: {
            const cond = this.peek(span);
            if (!isTruthy(cond)) {
              frame.ip = inst.operand!;
            }
            break;
          }

          case OpCode.JUMP_IF_TRUE: {
            const cond = this.peek(span);
            if (isTruthy(cond)) {
              frame.ip = inst.operand!;
            }
            break;
          }

          case OpCode.MAKE_ARRAY: {
            const count = inst.operand!;
            const elements: MjValue[] = new Array(count);
            for (let i = count - 1; i >= 0; i--) {
              elements[i] = this.pop(span);
            }
            this.stack.push({ type: 'array', elements });
            break;
          }

          case OpCode.MAKE_RANGE: {
            const end = this.pop(span);
            const start = this.pop(span);
            if (start.type !== 'int' || end.type !== 'int') {
              throw new MjRuntimeError(
                'E3005',
                `Type error: range bounds must be integers, got '${start.type}' and '${end.type}'`,
                span
              );
            }
            this.stack.push({
              type: 'range',
              start: start.value,
              end: end.value,
              inclusive: inst.operand === 1,
            });
            break;
          }

          case OpCode.ITER_LEN: {
            const target = this.pop(span);
            if (target.type === 'array') {
              this.stack.push({ type: 'int', value: BigInt(target.elements.length) });
            } else if (target.type === 'range') {
              const rawLen = target.end - target.start + (target.inclusive ? 1n : 0n);
              this.stack.push({ type: 'int', value: rawLen > 0n ? rawLen : 0n });
            } else {
              throw new MjRuntimeError(
                'E3005',
                `Type error: 'for' loop expects range or array, got '${target.type}'`,
                span
              );
            }
            break;
          }

          case OpCode.ITER_GET: {
            const idxVal = this.pop(span);
            const target = this.pop(span);
            if (idxVal.type !== 'int') {
              throw new MjRuntimeError('E3005', 'Iterator index must be integer', span);
            }
            if (target.type === 'array') {
              this.stack.push(target.elements[Number(idxVal.value)]);
            } else if (target.type === 'range') {
              this.stack.push({ type: 'int', value: checkI64(target.start + idxVal.value, span) });
            } else {
              throw new MjRuntimeError('E3005', 'Invalid iterable in VM', span);
            }
            break;
          }

          case OpCode.INDEX_GET: {
            const index = this.pop(span);
            const target = this.pop(span);
            if (index.type !== 'int') {
              throw new MjRuntimeError('E3005', `Type error: index must be integer`, span);
            }
            const i = Number(index.value);
            if (target.type === 'array') {
              if (i < 0 || i >= target.elements.length) {
                throw new MjRuntimeError(
                  'E3007',
                  `Index out of bounds: index ${i} for array of length ${target.elements.length}`,
                  span
                );
              }
              this.stack.push(target.elements[i]);
            } else if (target.type === 'string') {
              if (i < 0 || i >= target.value.length) {
                throw new MjRuntimeError(
                  'E3007',
                  `Index out of bounds: index ${i} for string of length ${target.value.length}`,
                  span
                );
              }
              this.stack.push({ type: 'string', value: target.value[i] });
            } else {
              throw new MjRuntimeError('E3005', `Cannot index into '${target.type}'`, span);
            }
            break;
          }

          case OpCode.INDEX_SET: {
            const val = this.pop(span);
            const index = this.pop(span);
            const target = this.pop(span);
            if (target.type !== 'array' || index.type !== 'int') {
              throw new MjRuntimeError('E3005', 'Invalid array index assignment', span);
            }
            const i = Number(index.value);
            if (i < 0 || i >= target.elements.length) {
              throw new MjRuntimeError(
                'E3007',
                `Index out of bounds: index ${i} for array of length ${target.elements.length}`,
                span
              );
            }
            target.elements[i] = val;
            this.stack.push(val);
            break;
          }

          case OpCode.CALL: {
            const argc = inst.operand!;
            const args: MjValue[] = new Array(argc);
            for (let i = argc - 1; i >= 0; i--) {
              args[i] = this.pop(span);
            }
            const callee = this.pop(span);
            if (callee.type === 'builtin') {
              const res = callBuiltin(callee.name, args, this.stdout, span);
              this.stack.push(res);
            } else if (callee.type === 'vm_function') {
              if (args.length !== callee.params.length) {
                throw new MjRuntimeError(
                  'E3006',
                  `Function '${callee.name}' expects ${callee.params.length} argument(s), got ${args.length}`,
                  span
                );
              }
              const fnChunk = mod.chunks[callee.chunkIndex];
              const locals = new Array<MjValue>(fnChunk.localCount).fill({ type: 'null' });
              for (let i = 0; i < args.length; i++) {
                locals[i] = args[i];
              }
              this.frames.push({
                chunkIndex: callee.chunkIndex,
                ip: 0,
                locals,
              });
            } else {
              throw new MjRuntimeError(
                'E3008',
                `Type error: '${callee.type}' is not callable`,
                span
              );
            }
            break;
          }

          case OpCode.RETURN: {
            const retVal = this.pop(span);
            this.frames.pop();
            if (this.frames.length > 0) {
              this.stack.push(retVal);
            }
            break;
          }

          case OpCode.HALT:
            this.frames.length = 0;
            break;
        }

        if (this.trace.length < MAX_TRACE_ENTRIES) {
          const top = this.stack.length > 0 ? formatValue(this.stack[this.stack.length - 1]) : '—';
          this.trace.push({
            step: this.steps,
            chunk: chunk.name,
            ip: currentIp,
            op: inst.op,
            stackTop: top,
            stackDepth: this.stack.length,
          });
        }
      }

      return {
        stdout: this.stdout,
        error: null,
        globals: this.globals.snapshot(),
        appName: this.appName,
        steps: this.steps,
        trace: this.trace,
        elapsedMs: performance.now() - start,
      };
    } catch (err) {
      if (err instanceof MjRuntimeError) {
        return {
          stdout: this.stdout,
          error: {
            stage: 'vm',
            severity: 'error',
            code: err.code,
            message: err.message,
            span: err.span,
          },
          globals: this.globals.snapshot(),
          appName: this.appName,
          steps: this.steps,
          trace: this.trace,
          elapsedMs: performance.now() - start,
        };
      }
      throw err;
    }
  }

  private binary(op: string, span: ReturnType<typeof spanFromLine>): void {
    const right = this.pop(span);
    const left = this.pop(span);
    this.stack.push(evalBinaryOp(op, left, right, span));
  }

  private pop(span: ReturnType<typeof spanFromLine>): MjValue {
    const val = this.stack.pop();
    if (!val) {
      throw new MjRuntimeError('E4099', 'VM stack underflow', span);
    }
    return val;
  }

  private peek(span: ReturnType<typeof spanFromLine>): MjValue {
    if (this.stack.length === 0) {
      throw new MjRuntimeError('E4099', 'VM stack underflow on peek', span);
    }
    return this.stack[this.stack.length - 1];
  }
}

export function runBytecodeVm(mod: CompiledModule): VmResult {
  return new VirtualMachine().run(mod);
}
