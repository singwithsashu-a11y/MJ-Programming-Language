import { compileToBytecode } from './bytecode';
import { runPipeline } from './index';
import { lex } from './lexer';
import { parse } from './parser';
import { TokenKind } from './tokens';

export type TestCategory = 'Lexer' | 'Parser' | 'Interpreter' | 'Errors' | 'Bytecode & VM';

export interface TestCaseResult {
  id: string;
  name: string;
  category: TestCategory;
  passed: boolean;
  expected: string;
  actual: string;
  elapsedMs: number;
  source: string;
}

interface TestSpec {
  id: string;
  name: string;
  category: TestCategory;
  source: string;
  run: (source: string) => { passed: boolean; expected: string; actual: string };
}

function assertOutput(source: string, expectedLines: string[], mode: 'interpreter' | 'vm' = 'interpreter') {
  const res = runPipeline(source, mode);
  const expected = expectedLines.join('\n');
  if (!res.ok) {
    const diag = res.diagnostics.map((d) => `[${d.code}] ${d.message}`).join('; ');
    return { passed: false, expected, actual: `ERROR: ${diag}` };
  }
  const actual = res.stdout.join('\n');
  return { passed: actual === expected, expected, actual };
}

function assertParity(source: string, expectedLines: string[]) {
  const interp = runPipeline(source, 'interpreter');
  const vm = runPipeline(source, 'vm');
  const expected = expectedLines.join('\n');
  if (!interp.ok) {
    return {
      passed: false,
      expected: `Interpreter & VM == ${JSON.stringify(expected)}`,
      actual: `Interpreter failed: ${interp.diagnostics.map((d) => d.message).join('; ')}`,
    };
  }
  if (!vm.ok) {
    return {
      passed: false,
      expected: `Interpreter & VM == ${JSON.stringify(expected)}`,
      actual: `VM failed: ${vm.diagnostics.map((d) => d.message).join('; ')}`,
    };
  }
  const interpOut = interp.stdout.join('\n');
  const vmOut = vm.stdout.join('\n');
  const passed = interpOut === expected && vmOut === expected;
  return {
    passed,
    expected,
    actual: passed ? `${vmOut} (Interpreter == VM)` : `Interp=${interpOut} | VM=${vmOut}`,
  };
}

function assertErrorCode(source: string, expectedCode: string, mode: 'interpreter' | 'vm' = 'interpreter') {
  const res = runPipeline(source, mode);
  const codes = res.diagnostics.map((d) => d.code);
  const passed = !res.ok && codes.includes(expectedCode);
  return {
    passed,
    expected: `Error ${expectedCode}`,
    actual: res.ok
      ? `Succeeded with stdout: ${res.stdout.join(' ')}`
      : res.diagnostics.map((d) => `${d.code}: ${d.message}`).join('; '),
  };
}

const TEST_SPECS: TestSpec[] = [
  // LEXER
  {
    id: 'lex-keywords-ops',
    name: 'Tokenizes keywords, integers, ranges, and operators',
    category: 'Lexer',
    source: 'let x = 1..10\nconst PI = 3.14 // comment',
    run: (src) => {
      const res = lex(src);
      const kinds = res.tokens.map((t) => t.kind);
      const expected = [
        TokenKind.Let,
        TokenKind.Identifier,
        TokenKind.Assign,
        TokenKind.Int,
        TokenKind.DotDot,
        TokenKind.Int,
        TokenKind.Newline,
        TokenKind.Const,
        TokenKind.Identifier,
        TokenKind.Assign,
        TokenKind.Float,
        TokenKind.Eof,
      ];
      const passed = res.errors.length === 0 && JSON.stringify(kinds) === JSON.stringify(expected);
      return {
        passed,
        expected: `${expected.length} tokens (no errors)`,
        actual: `${kinds.length} tokens (${res.errors.length} errors)`,
      };
    },
  },
  {
    id: 'lex-strings-escapes',
    name: 'Scans string literals with escape sequences',
    category: 'Lexer',
    source: 'let s = "Line1\\nLine2\\t\\"ok\\""',
    run: (src) => {
      const res = lex(src);
      const strTok = res.tokens.find((t) => t.kind === TokenKind.String);
      const expected = 'Line1\nLine2\t"ok"';
      const passed = res.errors.length === 0 && strTok?.lexeme === expected;
      return {
        passed,
        expected: JSON.stringify(expected),
        actual: JSON.stringify(strTok?.lexeme ?? null),
      };
    },
  },
  {
    id: 'lex-unterminated-string',
    name: 'Reports E0006 on unterminated string literal',
    category: 'Lexer',
    source: 'let bad = "missing quote',
    run: (src) => assertErrorCode(src, 'E0006'),
  },

  // PARSER
  {
    id: 'parse-precedence-ast',
    name: 'Builds precedence-correct AST for 1 + 2 * 3',
    category: 'Parser',
    source: 'let r = 1 + 2 * 3',
    run: (src) => {
      const lexRes = lex(src);
      const parseRes = parse(lexRes.tokens);
      const stmt = parseRes.program.statements[0];
      const ok =
        parseRes.errors.length === 0 &&
        stmt?.kind === 'LetDecl' &&
        stmt.initializer.kind === 'Binary' &&
        stmt.initializer.operator === '+' &&
        stmt.initializer.right.kind === 'Binary' &&
        stmt.initializer.right.operator === '*';
      return {
        passed: ok,
        expected: 'Binary(+, Int(1), Binary(*, Int(2), Int(3)))',
        actual: ok ? 'Binary(+, Int(1), Binary(*, Int(2), Int(3)))' : 'AST mismatch',
      };
    },
  },
  {
    id: 'parse-missing-paren',
    name: 'Reports parse error on unclosed grouping parenthesis',
    category: 'Parser',
    source: 'let x = (10 + 20',
    run: (src) => assertErrorCode(src, 'E1020'),
  },

  // INTERPRETER
  {
    id: 'interp-phase1-sum',
    name: 'Phase 1 baseline: let a = 100; let b = 200; print(a + b) -> 300',
    category: 'Interpreter',
    source: 'let a = 100\nlet b = 200\nprint(a + b)',
    run: (src) => assertOutput(src, ['300']),
  },
  {
    id: 'interp-precedence',
    name: 'Evaluates arithmetic operator precedence and parentheses',
    category: 'Interpreter',
    source: 'print(2 + 3 * 4)\nprint((2 + 3) * 4)\nprint(20 - 12 / 3)',
    run: (src) => assertOutput(src, ['14', '20', '16']),
  },
  {
    id: 'interp-strings',
    name: 'Concatenates strings and evaluates len()',
    category: 'Interpreter',
    source: 'let name = "Sameer"\nprint("Hello " + name)\nprint(len(name))',
    run: (src) => assertOutput(src, ['Hello Sameer', '6']),
  },
  {
    id: 'interp-variables-reassign',
    name: 'Mutates let variables and preserves lexical block scopes',
    category: 'Interpreter',
    source: 'let x = 10\n{ let x = 99\n print(x) }\nx = x + 5\nprint(x)',
    run: (src) => assertOutput(src, ['99', '15']),
  },
  {
    id: 'interp-if-else',
    name: 'Executes if / else if / else branches accurately',
    category: 'Interpreter',
    source: 'let age = 25\nif age < 13 { print("Child") } else if age < 18 { print("Teen") } else { print("Adult") }',
    run: (src) => assertOutput(src, ['Adult']),
  },
  {
    id: 'interp-for-range',
    name: 'Iterates exclusive (1..5) and inclusive (1..=3) ranges',
    category: 'Interpreter',
    source: 'let sum = 0\nfor i in 1..5 { sum = sum + i }\nprint(sum)\nlet inc = 0\nfor j in 1..=3 { inc = inc + j }\nprint(inc)',
    run: (src) => assertOutput(src, ['10', '6']),
  },
  {
    id: 'interp-while-break-continue',
    name: 'Supports while loops with break and continue',
    category: 'Interpreter',
    source: 'let i = 0\nlet acc = 0\nwhile i < 10 {\n i = i + 1\n if i == 3 { continue }\n if i == 6 { break }\n acc = acc + i\n}\nprint(acc)',
    run: (src) => assertOutput(src, ['12']),
  },
  {
    id: 'interp-recursion',
    name: 'Executes recursive functions (factorial & fibonacci)',
    category: 'Interpreter',
    source: 'fn fact(n) { if n <= 1 { return 1 }\n return n * fact(n - 1) }\nprint(fact(6))',
    run: (src) => assertOutput(src, ['720']),
  },
  {
    id: 'interp-arrays',
    name: 'Creates, indexes, mutates, and iterates arrays',
    category: 'Interpreter',
    source: 'let nums = [10, 20, 30]\nnums[1] = 25\npush(nums, 40)\nprint(nums[1])\nprint(len(nums))',
    run: (src) => assertOutput(src, ['25', '4']),
  },

  // ERRORS
  {
    id: 'err-undefined-var',
    name: 'Catches undefined variable access (E2004)',
    category: 'Errors',
    source: 'print(not_declared)',
    run: (src) => assertErrorCode(src, 'E2004'),
  },
  {
    id: 'err-const-reassign',
    name: 'Blocks reassignment to const binding (E2005)',
    category: 'Errors',
    source: 'const VERSION = "0.1.0"\nVERSION = "0.2.0"',
    run: (src) => assertErrorCode(src, 'E2005'),
  },
  {
    id: 'err-div-zero-interp',
    name: 'Traps division by zero in Interpreter (E3002)',
    category: 'Errors',
    source: 'let x = 100 / 0\nprint(x)',
    run: (src) => assertErrorCode(src, 'E3002', 'interpreter'),
  },
  {
    id: 'err-div-zero-vm',
    name: 'Traps division by zero in Bytecode VM (E3002)',
    category: 'Errors',
    source: 'let x = 100 / 0\nprint(x)',
    run: (src) => assertErrorCode(src, 'E3002', 'vm'),
  },
  {
    id: 'err-i64-overflow',
    name: 'Detects 64-bit signed integer overflow (E3003)',
    category: 'Errors',
    source: 'let big = 9223372036854775807\nprint(big + 1)',
    run: (src) => assertErrorCode(src, 'E3003', 'interpreter'),
  },
  {
    id: 'err-type-mismatch',
    name: 'Rejects invalid string subtraction with TypeError (E3005)',
    category: 'Errors',
    source: 'print("hello" - 5)',
    run: (src) => assertErrorCode(src, 'E3005', 'interpreter'),
  },

  // BYTECODE & VM
  {
    id: 'vm-bytecode-emit',
    name: 'Compiles AST into real MJ bytecode chunks & constants',
    category: 'Bytecode & VM',
    source: 'let a = 100\nlet b = 200\nprint(a + b)',
    run: (src) => {
      const lexRes = lex(src);
      const parseRes = parse(lexRes.tokens);
      const mod = compileToBytecode(parseRes.program);
      const ops = mod.chunks[0]?.instructions.map((i) => i.op) ?? [];
      const hasAdd = ops.includes('ADD' as never);
      const hasCall = ops.includes('CALL' as never);
      const hasHalt = ops.includes('HALT' as never);
      const passed = mod.errors.length === 0 && hasAdd && hasCall && hasHalt;
      return {
        passed,
        expected: 'Chunk with ADD, CALL, HALT opcodes',
        actual: `${ops.length} instructions (${ops.slice(0, 6).join(', ')}...)`,
      };
    },
  },
  {
    id: 'vm-parity-phase1',
    name: 'Interpreter & VM parity on Phase 1 sum test (300)',
    category: 'Bytecode & VM',
    source: 'let a = 100\nlet b = 200\nprint(a + b)',
    run: (src) => assertParity(src, ['300']),
  },
  {
    id: 'vm-parity-spec',
    name: 'Interpreter & VM parity on full language spec showcase',
    category: 'Bytecode & VM',
    source: `app "MyApplication"
const VERSION = "1.0"
let name = "Sameer"
let age = 25
fn add(a, b) { return a + b }
fn greet(n) { print("Hello " + n) }
if age >= 18 { greet(name) } else { print("Minor") }
for i in 1..4 { print(i) }
print(add(100, 200))`,
    run: (src) => assertParity(src, ['Hello Sameer', '1', '2', '3', '300']),
  },
  {
    id: 'vm-parity-fib',
    name: 'Interpreter & VM parity on recursive fibonacci(10) = 55',
    category: 'Bytecode & VM',
    source: `fn fib(n) {
  if n <= 1 { return n }
  return fib(n - 1) + fib(n - 2)
}
print(fib(10))`,
    run: (src) => assertParity(src, ['55']),
  },
  {
    id: 'v02-interpolation',
    name: 'v0.2.0 string interpolation with expressions in Interpreter & VM',
    category: 'Bytecode & VM',
    source: 'let name = "MJ"\nlet a = 10\nlet b = 20\nprint("Hello ${name}: ${a + b}")',
    run: (src) => assertParity(src, ['Hello MJ: 30']),
  },
  {
    id: 'v02-compound-assign',
    name: 'v0.2.0 compound assignment (+=, -=, *=, /=) in Interpreter & VM',
    category: 'Bytecode & VM',
    source: 'let x = 10\nx += 5\nx *= 2\nx -= 6\nx /= 4\nprint(x)',
    run: (src) => assertParity(src, ['6']),
  },
  {
    id: 'v02-typed-fn-ok',
    name: 'v0.2.0 static type annotations pass semantic check and execute',
    category: 'Interpreter',
    source: 'const VER: string = "0.2.0"\nfn mul(a: int, b: int) -> int { return a * b }\nlet out: int = mul(6, 7)\nprint("${VER}:${out}")',
    run: (src) => assertParity(src, ['0.2.0:42']),
  },
  {
    id: 'v02-err-type-annotation',
    name: 'v0.2.0 rejects mismatched let type annotation (E2007)',
    category: 'Errors',
    source: 'let count: int = "not a number"',
    run: (src) => assertErrorCode(src, 'E2007'),
  },
  {
    id: 'v02-err-return-type',
    name: 'v0.2.0 rejects mismatched function return type (E2007)',
    category: 'Errors',
    source: 'fn bad() -> int { return "oops" }',
    run: (src) => assertErrorCode(src, 'E2007'),
  },
  {
    id: 'v02-err-unknown-type',
    name: 'v0.2.0 rejects unknown type annotation identifier (E2008)',
    category: 'Errors',
    source: 'let x: banana = 1',
    run: (src) => assertErrorCode(src, 'E2008'),
  },
];

export function runAllTests(): TestCaseResult[] {
  return TEST_SPECS.map((spec) => {
    const start = performance.now();
    const res = spec.run(spec.source);
    return {
      id: spec.id,
      name: spec.name,
      category: spec.category,
      passed: res.passed,
      expected: res.expected,
      actual: res.actual,
      elapsedMs: performance.now() - start,
      source: spec.source,
    };
  });
}
