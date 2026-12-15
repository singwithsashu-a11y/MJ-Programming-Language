export interface MjExample {
  id: string;
  filename: string;
  title: string;
  description: string;
  code: string;
}

export const MJ_EXAMPLES: MjExample[] = [
  {
    id: 'phase1-sum',
    filename: 'examples/hello_sum.mj',
    title: 'Phase 1 Verification',
    description: 'Baseline arithmetic and print verification (expected output: 300).',
    code: `let a = 100
let b = 200
print(a + b)`,
  },
  {
    id: 'spec-showcase',
    filename: 'examples/showcase.mj',
    title: 'Language Spec Showcase',
    description: 'Demonstrates app declaration, const, variables, functions, if/else, and range loops.',
    code: `app "MyApplication"

const VERSION = "0.2.0"

let name = "Sameer"
let age = 25

fn add(a, b) {
    return a + b
}

fn greet(person) {
    print("Hello " + person)
}

print("MJ App Version: " + VERSION)

if age >= 18 {
    greet(name)
} else {
    print("Minor")
}

for i in 1..10 {
    print(i)
}

let result = add(100, 200)
print(result)`,
  },
  {
    id: 'v02-typed-interp',
    filename: 'examples/v02_features.mj',
    title: 'v0.2.0 Types, += & Interpolation',
    description: 'Verifies optional static type checking, compound assignment (+=, *=), and ${expr} string interpolation.',
    code: `app "MJ v0.2.0 Demo"

const RELEASE: string = "0.2.0"
let total: int = 0

fn square(n: int) -> int {
    return n * n
}

for i in 1..=5 {
    total += square(i)
}

print("MJ v\${RELEASE} sum of squares 1..=5 = \${total}")
total *= 2
print("Doubled total: \${total}")`,
  },
  {
    id: 'recursion-fib',
    filename: 'examples/fibonacci.mj',
    title: 'Recursive Fibonacci & Arrays',
    description: 'Verifies recursive call frames, local scopes, while loops, and array manipulation in both Interpreter and Bytecode VM.',
    code: `fn fib(n) {
    if n <= 1 {
        return n
    }
    return fib(n - 1) + fib(n - 2)
}

let results = []
let i = 0
while i < 10 {
    push(results, fib(i))
    i = i + 1
}

print("Fibonacci sequence:")
print(results)
print("fib(10) = " + str(fib(10)))`,
  },
  {
    id: 'precedence-strings',
    filename: 'examples/precedence.mj',
    title: 'Precedence & Logic',
    description: 'Verifies arithmetic precedence, unary operators, boolean short-circuiting, and string operations.',
    code: `let expr1 = 2 + 3 * 4
let expr2 = (2 + 3) * 4
let expr3 = -10 + 25 / 5 - 3 % 2

print("2 + 3 * 4 = " + str(expr1))
print("(2 + 3) * 4 = " + str(expr2))
print("-10 + 25 / 5 - 3 % 2 = " + str(expr3))

let lang = "MJ"
let tag = "Built from Zero."
print(lang + " — " + tag)
print("Length: " + str(len(tag)))`,
  },
  {
    id: 'div-zero',
    filename: 'examples/error_div_zero.mj',
    title: 'Runtime Error: Division by Zero',
    description: 'Demonstrates caught runtime trap E3002 on integer division by zero.',
    code: `let numerator = 42
let denominator = 0
print(numerator / denominator)`,
  },
  {
    id: 'overflow-demo',
    filename: 'examples/error_overflow.mj',
    title: 'Runtime Error: i64 Overflow',
    description: 'Demonstrates checked 64-bit signed integer overflow detection (E3003).',
    code: `let max_i64 = 9223372036854775807
print(max_i64 + 1)`,
  },
];
