import { BlockStmt } from './ast';
import { Span } from './tokens';

export const I64_MIN = -9223372036854775808n;
export const I64_MAX = 9223372036854775807n;

export type MjValue =
  | { type: 'int'; value: bigint }
  | { type: 'float'; value: number }
  | { type: 'bool'; value: boolean }
  | { type: 'string'; value: string }
  | { type: 'null' }
  | { type: 'array'; elements: MjValue[] }
  | { type: 'range'; start: bigint; end: bigint; inclusive: boolean }
  | { type: 'function'; name: string; params: string[]; body: BlockStmt; closure: Environment }
  | { type: 'vm_function'; name: string; params: string[]; chunkIndex: number }
  | { type: 'builtin'; name: string };

export class MjRuntimeError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly span?: Span
  ) {
    super(message);
    this.name = 'MjRuntimeError';
  }
}

export interface Binding {
  value: MjValue;
  mutable: boolean;
}

export class Environment {
  private readonly values = new Map<string, Binding>();

  constructor(public readonly parent: Environment | null = null) {}

  public define(name: string, value: MjValue, mutable: boolean): void {
    this.values.set(name, { value, mutable });
  }

  public get(name: string, span?: Span): MjValue {
    const binding = this.values.get(name);
    if (binding !== undefined) return binding.value;
    if (this.parent) return this.parent.get(name, span);
    throw new MjRuntimeError('E3001', `Undefined variable '${name}'`, span);
  }

  public assign(name: string, value: MjValue, span?: Span): void {
    const binding = this.values.get(name);
    if (binding !== undefined) {
      if (!binding.mutable) {
        throw new MjRuntimeError('E3004', `Cannot reassign constant '${name}'`, span);
      }
      binding.value = value;
      return;
    }
    if (this.parent) {
      this.parent.assign(name, value, span);
      return;
    }
    throw new MjRuntimeError('E3001', `Cannot assign to undefined variable '${name}'`, span);
  }

  public snapshot(): Array<{ name: string; type: string; value: string; mutable: boolean }> {
    const out: Array<{ name: string; type: string; value: string; mutable: boolean }> = [];
    for (const [name, b] of this.values.entries()) {
      if (b.value.type === 'builtin') continue;
      out.push({
        name,
        type: b.value.type,
        value: formatValue(b.value),
        mutable: b.mutable,
      });
    }
    return out;
  }
}

export function checkI64(val: bigint, span?: Span): bigint {
  if (val < I64_MIN || val > I64_MAX) {
    throw new MjRuntimeError(
      'E3003',
      `Integer overflow: value ${val.toString()} exceeds 64-bit signed integer bounds`,
      span
    );
  }
  return val;
}

export function isTruthy(val: MjValue): boolean {
  switch (val.type) {
    case 'bool':
      return val.value;
    case 'null':
      return false;
    case 'int':
      return val.value !== 0n;
    case 'float':
      return val.value !== 0;
    case 'string':
      return val.value.length > 0;
    default:
      return true;
  }
}

export function formatValue(val: MjValue): string {
  switch (val.type) {
    case 'int':
      return val.value.toString();
    case 'float':
      return Number.isInteger(val.value) ? `${val.value}.0` : String(val.value);
    case 'bool':
      return val.value ? 'true' : 'false';
    case 'string':
      return val.value;
    case 'null':
      return 'null';
    case 'array':
      return `[${val.elements.map((e) => (e.type === 'string' ? JSON.stringify(e.value) : formatValue(e))).join(', ')}]`;
    case 'range':
      return `${val.start.toString()}${val.inclusive ? '..=' : '..'}${val.end.toString()}`;
    case 'function':
    case 'vm_function':
      return `<fn ${val.name}(${val.params.join(', ')})>`;
    case 'builtin':
      return `<builtin ${val.name}>`;
  }
}

export function valuesEqual(a: MjValue, b: MjValue): boolean {
  if (a.type === 'int' && b.type === 'float') return Number(a.value) === b.value;
  if (a.type === 'float' && b.type === 'int') return a.value === Number(b.value);
  if (a.type !== b.type) return false;
  switch (a.type) {
    case 'int':
      return a.value === (b as { type: 'int'; value: bigint }).value;
    case 'float':
      return a.value === (b as { type: 'float'; value: number }).value;
    case 'bool':
      return a.value === (b as { type: 'bool'; value: boolean }).value;
    case 'string':
      return a.value === (b as { type: 'string'; value: string }).value;
    case 'null':
      return true;
    case 'array': {
      const other = b as { type: 'array'; elements: MjValue[] };
      if (a.elements.length !== other.elements.length) return false;
      return a.elements.every((el, idx) => valuesEqual(el, other.elements[idx]));
    }
    default:
      return a === b;
  }
}

export function evalBinaryOp(
  op: string,
  left: MjValue,
  right: MjValue,
  span?: Span
): MjValue {
  switch (op) {
    case '+': {
      if (left.type === 'int' && right.type === 'int') {
        return { type: 'int', value: checkI64(left.value + right.value, span) };
      }
      if (
        (left.type === 'int' || left.type === 'float') &&
        (right.type === 'int' || right.type === 'float')
      ) {
        const l = left.type === 'int' ? Number(left.value) : left.value;
        const r = right.type === 'int' ? Number(right.value) : right.value;
        return { type: 'float', value: l + r };
      }
      if (left.type === 'string' && right.type === 'string') {
        return { type: 'string', value: left.value + right.value };
      }
      if (left.type === 'string' && (right.type === 'int' || right.type === 'float' || right.type === 'bool')) {
        return { type: 'string', value: left.value + formatValue(right) };
      }
      if (right.type === 'string' && (left.type === 'int' || left.type === 'float' || left.type === 'bool')) {
        return { type: 'string', value: formatValue(left) + right.value };
      }
      throw new MjRuntimeError(
        'E3005',
        `Type error: operator '+' cannot be applied to '${left.type}' and '${right.type}'`,
        span
      );
    }

    case '-': {
      if (left.type === 'int' && right.type === 'int') {
        return { type: 'int', value: checkI64(left.value - right.value, span) };
      }
      if (
        (left.type === 'int' || left.type === 'float') &&
        (right.type === 'int' || right.type === 'float')
      ) {
        const l = left.type === 'int' ? Number(left.value) : left.value;
        const r = right.type === 'int' ? Number(right.value) : right.value;
        return { type: 'float', value: l - r };
      }
      throw new MjRuntimeError(
        'E3005',
        `Type error: operator '-' cannot be applied to '${left.type}' and '${right.type}'`,
        span
      );
    }

    case '*': {
      if (left.type === 'int' && right.type === 'int') {
        return { type: 'int', value: checkI64(left.value * right.value, span) };
      }
      if (
        (left.type === 'int' || left.type === 'float') &&
        (right.type === 'int' || right.type === 'float')
      ) {
        const l = left.type === 'int' ? Number(left.value) : left.value;
        const r = right.type === 'int' ? Number(right.value) : right.value;
        return { type: 'float', value: l * r };
      }
      throw new MjRuntimeError(
        'E3005',
        `Type error: operator '*' cannot be applied to '${left.type}' and '${right.type}'`,
        span
      );
    }

    case '/': {
      if (left.type === 'int' && right.type === 'int') {
        if (right.value === 0n) {
          throw new MjRuntimeError('E3002', 'Division by zero', span);
        }
        return { type: 'int', value: checkI64(left.value / right.value, span) };
      }
      if (
        (left.type === 'int' || left.type === 'float') &&
        (right.type === 'int' || right.type === 'float')
      ) {
        const l = left.type === 'int' ? Number(left.value) : left.value;
        const r = right.type === 'int' ? Number(right.value) : right.value;
        if (r === 0) {
          throw new MjRuntimeError('E3002', 'Division by zero', span);
        }
        return { type: 'float', value: l / r };
      }
      throw new MjRuntimeError(
        'E3005',
        `Type error: operator '/' cannot be applied to '${left.type}' and '${right.type}'`,
        span
      );
    }

    case '%': {
      if (left.type === 'int' && right.type === 'int') {
        if (right.value === 0n) {
          throw new MjRuntimeError('E3002', 'Modulo by zero', span);
        }
        return { type: 'int', value: checkI64(left.value % right.value, span) };
      }
      throw new MjRuntimeError(
        'E3005',
        `Type error: operator '%' requires integer operands, got '${left.type}' and '${right.type}'`,
        span
      );
    }

    case '==':
      return { type: 'bool', value: valuesEqual(left, right) };
    case '!=':
      return { type: 'bool', value: !valuesEqual(left, right) };

    case '<':
    case '<=':
    case '>':
    case '>=': {
      if (left.type === 'int' && right.type === 'int') {
        const cmp =
          op === '<'
            ? left.value < right.value
            : op === '<='
              ? left.value <= right.value
              : op === '>'
                ? left.value > right.value
                : left.value >= right.value;
        return { type: 'bool', value: cmp };
      }
      if (
        (left.type === 'int' || left.type === 'float') &&
        (right.type === 'int' || right.type === 'float')
      ) {
        const l = left.type === 'int' ? Number(left.value) : left.value;
        const r = right.type === 'int' ? Number(right.value) : right.value;
        const cmp =
          op === '<' ? l < r : op === '<=' ? l <= r : op === '>' ? l > r : l >= r;
        return { type: 'bool', value: cmp };
      }
      if (left.type === 'string' && right.type === 'string') {
        const cmp =
          op === '<'
            ? left.value < right.value
            : op === '<='
              ? left.value <= right.value
              : op === '>'
                ? left.value > right.value
                : left.value >= right.value;
        return { type: 'bool', value: cmp };
      }
      throw new MjRuntimeError(
        'E3005',
        `Type error: cannot compare '${left.type}' and '${right.type}' with '${op}'`,
        span
      );
    }

    default:
      throw new MjRuntimeError('E3005', `Unknown binary operator '${op}'`, span);
  }
}

export function callBuiltin(
  name: string,
  args: MjValue[],
  stdout: string[],
  span?: Span
): MjValue {
  switch (name) {
    case 'print': {
      const line = args.map(formatValue).join(' ');
      stdout.push(line);
      return { type: 'null' };
    }
    case 'len': {
      if (args.length !== 1) {
        throw new MjRuntimeError('E3006', `len() expects 1 argument, got ${args.length}`, span);
      }
      const target = args[0];
      if (target.type === 'string') return { type: 'int', value: BigInt(target.value.length) };
      if (target.type === 'array') return { type: 'int', value: BigInt(target.elements.length) };
      throw new MjRuntimeError(
        'E3005',
        `Type error: len() does not support '${target.type}'`,
        span
      );
    }
    case 'type_of': {
      if (args.length !== 1) {
        throw new MjRuntimeError('E3006', `type_of() expects 1 argument, got ${args.length}`, span);
      }
      return { type: 'string', value: args[0].type };
    }
    case 'str': {
      if (args.length !== 1) {
        throw new MjRuntimeError('E3006', `str() expects 1 argument, got ${args.length}`, span);
      }
      return { type: 'string', value: formatValue(args[0]) };
    }
    case 'int': {
      if (args.length !== 1) {
        throw new MjRuntimeError('E3006', `int() expects 1 argument, got ${args.length}`, span);
      }
      const v = args[0];
      if (v.type === 'int') return v;
      if (v.type === 'float') return { type: 'int', value: checkI64(BigInt(Math.trunc(v.value)), span) };
      if (v.type === 'bool') return { type: 'int', value: v.value ? 1n : 0n };
      if (v.type === 'string') {
        try {
          return { type: 'int', value: checkI64(BigInt(v.value.trim()), span) };
        } catch {
          throw new MjRuntimeError('E3005', `Cannot parse '${v.value}' as int`, span);
        }
      }
      throw new MjRuntimeError('E3005', `Cannot convert '${v.type}' to int`, span);
    }
    case 'float': {
      if (args.length !== 1) {
        throw new MjRuntimeError('E3006', `float() expects 1 argument, got ${args.length}`, span);
      }
      const v = args[0];
      if (v.type === 'float') return v;
      if (v.type === 'int') return { type: 'float', value: Number(v.value) };
      if (v.type === 'string') {
        const parsed = Number(v.value.trim());
        if (Number.isNaN(parsed)) {
          throw new MjRuntimeError('E3005', `Cannot parse '${v.value}' as float`, span);
        }
        return { type: 'float', value: parsed };
      }
      throw new MjRuntimeError('E3005', `Cannot convert '${v.type}' to float`, span);
    }
    case 'abs': {
      if (args.length !== 1) {
        throw new MjRuntimeError('E3006', `abs() expects 1 argument, got ${args.length}`, span);
      }
      const v = args[0];
      if (v.type === 'int') {
        return { type: 'int', value: checkI64(v.value < 0n ? -v.value : v.value, span) };
      }
      if (v.type === 'float') return { type: 'float', value: Math.abs(v.value) };
      throw new MjRuntimeError('E3005', `abs() expects numeric argument, got '${v.type}'`, span);
    }
    case 'min':
    case 'max': {
      if (args.length !== 2) {
        throw new MjRuntimeError('E3006', `${name}() expects 2 arguments, got ${args.length}`, span);
      }
      const lt = evalBinaryOp('<', args[0], args[1], span);
      const pickFirst = name === 'min' ? isTruthy(lt) : !isTruthy(lt);
      return pickFirst ? args[0] : args[1];
    }
    case 'push': {
      if (args.length !== 2) {
        throw new MjRuntimeError('E3006', `push() expects 2 arguments, got ${args.length}`, span);
      }
      if (args[0].type !== 'array') {
        throw new MjRuntimeError('E3005', `push() expects array as first argument`, span);
      }
      args[0].elements.push(args[1]);
      return { type: 'int', value: BigInt(args[0].elements.length) };
    }
    case 'pop': {
      if (args.length !== 1) {
        throw new MjRuntimeError('E3006', `pop() expects 1 argument, got ${args.length}`, span);
      }
      if (args[0].type !== 'array') {
        throw new MjRuntimeError('E3005', `pop() expects array argument`, span);
      }
      const popped = args[0].elements.pop();
      return popped ?? { type: 'null' };
    }
    default:
      throw new MjRuntimeError('E3001', `Unknown built-in function '${name}'`, span);
  }
}

export function createGlobalEnv(): Environment {
  const env = new Environment(null);
  const builtins = ['print', 'len', 'type_of', 'str', 'int', 'float', 'abs', 'min', 'max', 'push', 'pop'];
  for (const name of builtins) {
    env.define(name, { type: 'builtin', name }, false);
  }
  return env;
}
