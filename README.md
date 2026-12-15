# MJ Programming Language — v0.2.0

**Built from Zero. Designed for the Future.**

[![Version](https://img.shields.io/badge/version-0.2.0-2563EB.svg)](./CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-16A34A.svg)](#license)
[![Rust](https://img.shields.io/badge/compiler-Rust%202021-orange.svg)](#rust-cargo-workspace)
[![Termux](https://img.shields.io/badge/Android%20Termux-Supported-0F172A.svg)](#android-termux-quick-start)

MJ is an independent, general-purpose programming language with a hybrid **Tree-Walking Interpreter + Bytecode Compiler + Stack Virtual Machine** architecture. This repository contains both:

1. **MJ Language Workbench (Web IDE & Compiler Engine)** — Interactive browser playground running the real MJ lexer, recursive-descent parser, AST inspector, semantic type checker, interpreter, bytecode disassembler, stack VM trace, and 30 live automated tests.
2. **Complete Zero-Dependency Rust Cargo Workspace (`mj-lang`)** — Exportable 7-crate Rust compiler + CLI (`mj run`, `mj build`, `mj check`, `mj tokens`, `mj ast`) plus public GitHub repository kit (`README.md`, `LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `.github/workflows/ci.yml`, and issue/PR templates) engineered to build offline on Android Termux, Linux, macOS, and Windows.

---

## Language Tour

```mj
app "MyApplication"

const VERSION: string = "0.2.0"

let name: string = "Sameer"
let age: int = 25

fn add(a: int, b: int) -> int {
    return a + b
}

fn greet(person: string) {
    print("Hello ${person} (MJ v${VERSION})")
}

if age >= 18 {
    greet(name)
} else {
    print("Minor")
}

let sum: int = 0
for i in 1..=5 {
    sum += i
}

print("Sum 1..=5 = ${sum}")
print("100 + 200 = ${add(100, 200)}")
```

---

## Compiler Pipeline

```text
MJ Source (.mj)
      │
      ▼
    Lexer        ──► Span-annotated Token Stream
      │
      ▼
   Parser        ──► Precedence-aware Recursive-Descent Parser
      │
      ▼
     AST         ──► Typed Abstract Syntax Tree
      │
      ▼
  Semantic       ──► Scope, Const Immutability, Arity & Static Type Checking
      │
      ├─────────────────────────────┐
      ▼                             ▼
 Interpreter                 Bytecode Compiler
 (mj run)                    (Chunks + Constant Pool + Disassembler)
                                    │
                                    ▼
                            Stack Virtual Machine
                            (mj build + Execution Trace)
```

---

## Running the MJ Workbench Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` to access:
- **Compiler Playground** — Write and execute `.mj` code in Interpreter or Bytecode VM mode and inspect Tokens, AST, Semantic Symbols, Bytecode Disassembly, and VM Execution Trace.
- **Automated Tests** — Run all 30 unit, error-trap, static-type, and Interpreter-vs-VM parity tests live.
- **Rust Workspace** — Browse all 29 Rust crate & repository files or export `setup-mj-termux.sh`.
- **GitHub Release** — Customize your GitHub username/repo slug, preview and copy the public `README.md`, and run ready-to-paste `git` / `gh` publishing commands.
- **Termux & Roadmap** — Android Termux setup steps, troubleshooting table, and honest Phase 1–10 status ledger.

---

## Android Termux Quick Start (Native Rust Compiler)

```bash
# 1. Install Rust, Clang linker, and Git in Termux
pkg update && pkg upgrade -y
pkg install -y rust clang git

# 2. Export setup-mj-termux.sh from the Workbench, then generate the Rust repo:
bash setup-mj-termux.sh
cd mj-lang

# 3. Compile all 7 Rust crates and run automated tests
cargo test --workspace

# 4. Run baseline verification (expected output: 300)
cargo run -p mj_cli -- run examples/hello_sum.mj
cargo run -p mj_cli -- build examples/hello_sum.mj
```

---

## Rust Cargo Workspace

| Crate | Responsibility |
| :--- | :--- |
| `crates/mj_lexer` | Character-by-character scanner with line/column spans |
| `crates/mj_ast` | Typed Abstract Syntax Tree definitions |
| `crates/mj_parser` | Recursive-descent parser with full operator precedence |
| `crates/mj_interpreter` | Tree-walking interpreter with lexical scopes and checked `i64` arithmetic |
| `crates/mj_bytecode` | Bytecode instruction set, constant pool, compiler, and disassembler |
| `crates/mj_vm` | Stack-based virtual machine with branches, `while` loops, and overflow/div-zero traps |
| `crates/mj_cli` | `mj` CLI binary (`run`, `build`, `check`, `tokens`, `ast`, `--version`) & integration tests |

---

## Safety & Diagnostic Codes

- `E0001–E0006`: Lexer errors (unexpected characters, invalid escapes, unterminated literals/comments)
- `E1001–E1028`: Parser errors (syntax, missing delimiters, `i64` literal overflow, interpolation errors)
- `E2001–E2008`: Semantic & type errors (`const` reassignment, undefined identifiers, arity mismatch, static type mismatch)
- `E3001–E3009`: Runtime & VM traps (undefined variables, division/modulo by zero, checked `i64` integer overflow, bounds checks, step limit)

---

## Implementation Status & Roadmap

| Phase | Milestone | Live Workbench | Rust Workspace |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Lexer, Parser, AST & Basic Interpreter | Implemented | Implemented |
| **Phase 2** | Functions, Recursion, `if/else`, `while`, `for` Ranges & Scopes | Implemented | Implemented |
| **Phase 3** | Optional Static Types, Compound Ops (`+=`), Interpolation | Implemented | Planned (v0.3.0) |
| **Phase 4** | Bytecode Compiler & Stack Virtual Machine | Implemented | Active (Exprs, Globals, Branches, Loops) |
| **Phase 5–10** | Memory Model, Standard Library, MJPM, Async, LLVM Backend, Self-Hosting | Planned | Planned |

---

## License

MIT License — free for public use, modification, and redistribution.
