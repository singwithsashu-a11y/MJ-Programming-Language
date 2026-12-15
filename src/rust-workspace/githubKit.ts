import { RustWorkspaceFile } from './coreCrates';

export function generatePublicReadme(repoSlug = 'YOUR_USERNAME/mj-lang'): string {
  return `# MJ Programming Language

**Built from Zero. Designed for the Future.**

[![Version](https://img.shields.io/badge/version-0.2.0-2563EB.svg)](./CHANGELOG.md)
[![CI](https://github.com/${repoSlug}/actions/workflows/ci.yml/badge.svg)](https://github.com/${repoSlug}/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-16A34A.svg)](./LICENSE)
[![Rust](https://img.shields.io/badge/implementation-Rust%202021-orange.svg)](https://www.rust-lang.org/)
[![Termux](https://img.shields.io/badge/Android%20Termux-Supported-0F172A.svg)](#android-termux-quick-start)

MJ is an independent, general-purpose programming language engineered from scratch in **Rust** with a hybrid architecture: a **tree-walking interpreter**, a **bytecode compiler**, and a **stack-based virtual machine**, designed to build offline with **zero external Cargo dependencies** on Android Termux, Linux, macOS, and Windows.

---

## Table of Contents

- [Why MJ?](#why-mj)
- [Language Tour](#language-tour)
- [Compiler Architecture](#compiler-architecture)
- [Quick Start (Linux / macOS / Windows)](#quick-start-linux--macos--windows)
- [Android Termux Quick Start](#android-termux-quick-start)
- [CLI Reference](#cli-reference)
- [Project Workspace Layout](#project-workspace-layout)
- [Safety & Runtime Guarantees](#safety--runtime-guarantees)
- [Implementation Status & Roadmap](#implementation-status--roadmap)
- [Contributing](#contributing)
- [License](#license)

---

## Why MJ?

- **Real, modular compiler engineering** — No wrapper scripts or fake transpilers; every stage (lexer, parser, AST, interpreter, bytecode compiler, stack VM, CLI) lives in its own focused Rust crate.
- **Zero external dependencies** — Uses only the Rust standard library (\`std\`), enabling sub-minute builds on mobile ARM devices (Android Termux) and deterministic offline compilation.
- **Safety by default** — Checked 64-bit signed integer arithmetic catches overflows (\`E3003\`), division/modulo by zero (\`E3002\`), constant mutation (\`E3004\`), and undefined identifiers (\`E3001\`).
- **Dual execution modes** — Run scripts immediately via the interpreter (\`mj run\`) or compile to MJ bytecode and execute on the stack VM (\`mj build\`).

---

## Language Tour

\`\`\`mj
app "MyApplication"

const VERSION = "0.2.0"

let name = "Sameer"
let age = 25

fn add(a, b) {
    return a + b
}

fn greet(person) {
    print("Hello " + person)
}

if age >= 18 {
    greet(name)
} else {
    print("Minor")
}

for i in 1..10 {
    print(i)
}

let result = add(100, 200)
print(result)
\`\`\`

### v0.2.0 Workbench Highlights (Types, Compound Assignment & Interpolation)

\`\`\`mj
const RELEASE: string = "0.2.0"
let total: int = 0

fn square(n: int) -> int {
    return n * n
}

for i in 1..=5 {
    total += square(i)
}

print("MJ v\${RELEASE} sum of squares = \${total}")
\`\`\`

---

## Compiler Architecture

\`\`\`text
MJ Source (.mj)
      │
      ▼
  mj_lexer        ──► Span-annotated token stream
      │
      ▼
  mj_parser       ──► Recursive-descent parser (full precedence)
      │
      ▼
   mj_ast         ──► Typed Abstract Syntax Tree
      │
      ├─────────────────────────────┐
      ▼                             ▼
mj_interpreter                 mj_bytecode
(mj run <file.mj>)             (AST → Bytecode Chunk + Constant Pool)
                                    │
                                    ▼
                                  mj_vm
                            (mj build <file.mj>)
\`\`\`

---

## Quick Start (Linux / macOS / Windows)

### Prerequisites
- [Rust toolchain](https://rustup.rs/) (Rust 1.70+ / Edition 2021)

### Clone, Test & Run

\`\`\`bash
git clone https://github.com/${repoSlug}.git
cd mj-lang

# Run the entire automated workspace test suite
cargo test --workspace

# Execute Phase 1 baseline verification (outputs: 300)
cargo run -p mj_cli -- run examples/hello_sum.mj

# Compile to MJ bytecode, print disassembly, and run on MJ VM
cargo run -p mj_cli -- build examples/hello_sum.mj

# Run the language showcase
cargo run -p mj_cli -- run examples/showcase.mj
\`\`\`

### Install \`mj\` Globally

\`\`\`bash
cargo install --path crates/mj_cli
mj --version
mj run examples/hello_sum.mj
\`\`\`

---

## Android Termux Quick Start

MJ is engineered to develop, build, and test natively on Android phones using Termux without requiring a desktop machine or Docker:

\`\`\`bash
# 1. Install Rust, Clang linker, and Git in Termux
pkg update && pkg upgrade -y
pkg install -y rust clang git

# 2. Clone the public repository
git clone https://github.com/${repoSlug}.git
cd mj-lang

# 3. Compile and verify all automated tests
cargo test --workspace

# 4. Run your first MJ program
cargo run -p mj_cli -- run examples/hello_sum.mj
# Expected output: 300
\`\`\`

---

## CLI Reference

| Command | Description |
| :--- | :--- |
| \`mj run <file.mj>\` | Parse and execute a program using the tree-walking interpreter |
| \`mj build <file.mj>\` | Compile a program into MJ bytecode, disassemble it, and execute on the MJ VM |
| \`mj check <file.mj>\` | Lex and parse a file for syntax diagnostics without executing |
| \`mj tokens <file.mj>\` | Print the complete token stream with line/column spans |
| \`mj ast <file.mj>\` | Dump the parsed Abstract Syntax Tree |
| \`mj --version\` | Print the installed MJ compiler version |

---

## Project Workspace Layout

\`\`\`text
mj-lang/
├── Cargo.toml                         # Root Rust workspace manifest
├── README.md                          # Public documentation
├── CHANGELOG.md                       # Release history
├── LICENSE                            # MIT License
├── CONTRIBUTING.md                    # Contributor workflow & guidelines
├── CODE_OF_CONDUCT.md                 # Community standards
├── .github/
│   ├── workflows/ci.yml               # Cross-platform CI (Linux, macOS, Windows)
│   ├── pull_request_template.md
│   └── ISSUE_TEMPLATE/
├── crates/
│   ├── mj_lexer/                      # Scanner & source spans
│   ├── mj_ast/                        # AST data structures
│   ├── mj_parser/                     # Precedence-aware recursive-descent parser
│   ├── mj_interpreter/                # Tree-walking interpreter & scopes
│   ├── mj_bytecode/                   # Instruction set, compiler & disassembler
│   ├── mj_vm/                         # Stack-based virtual machine
│   └── mj_cli/                        # CLI binary & integration tests
└── examples/
    ├── hello_sum.mj                   # Baseline verification (300)
    ├── showcase.mj                    # Full language syntax showcase
    └── while_sum.mj                   # Bytecode VM while-loop benchmark
\`\`\`

---

## Safety & Runtime Guarantees

Every error reports a stable diagnostic code along with source line and column:

| Code | Category | Trigger |
| :--- | :--- | :--- |
| \`E0001–E0006\` | Lexer | Unexpected characters, invalid escape sequences, unterminated strings/comments |
| \`E1001–E1028\` | Parser | Syntax errors, missing delimiters, i64 literal overflow |
| \`E2001–E2008\` | Semantic | Undefined identifiers, \`const\` mutation, arity mismatch, static type mismatch |
| \`E3001\` | Runtime | Undefined variable lookup or assignment |
| \`E3002\` | Runtime | Integer or float division / modulo by zero |
| \`E3003\` | Runtime | Checked 64-bit signed integer overflow (\`i64::MAX + 1\`) |
| \`E3004\` | Runtime | Reassigning an immutable \`const\` binding |
| \`E3005–E3008\` | Runtime | Type errors, arity errors, index out of bounds, non-callable target |

---

## Implementation Status & Roadmap

We strictly separate verified, tested features from planned milestones:

| Phase | Milestone | Status |
| :--- | :--- | :--- |
| **Phase 1** | Lexer, Parser, AST, Basic Interpreter, CLI & Tests | **Implemented & Tested** |
| **Phase 2** | Functions, Recursion, \`if/else\`, \`while\`, \`for\` Ranges & Lexical Scopes | **Implemented & Tested** |
| **Phase 3** | Optional Static Types (\`: int\`, \`-> int\`), Compound Ops, Structs & Modules | **In Progress (v0.2.0)** |
| **Phase 4** | Bytecode Compiler & Stack Virtual Machine (\`mj_bytecode\` + \`mj_vm\`) | **Active (Expressions, Globals, Branches, Loops)** |
| **Phase 5** | Structured Error Handling (\`Result\`) & Memory Management | **Planned** |
| **Phase 6** | Standard Library (\`mj.math\`, \`mj.fs\`, \`mj.json\`, ...) & MJPM Package Manager | **Planned** |
| **Phase 7** | Networking, Databases & Async Execution | **Planned** |
| **Phase 8** | LLVM Native Compilation Backend | **Planned** |
| **Phase 9** | Formatter (\`mj fmt\`), LSP Editor Tooling & Debugger | **Planned** |
| **Phase 10** | Self-Hosting MJ Compiler (v1.0) | **Planned** |

---

## Contributing

Contributions, bug reports, and compiler PRs are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and our [Code of Conduct](./CODE_OF_CONDUCT.md) before opening a pull request.

\`\`\`bash
# Before submitting a PR, verify formatting, lints, and tests:
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
\`\`\`

---

## License

MJ is open-source software licensed under the [MIT License](./LICENSE).
`;
}

export const GITHUB_PUBLIC_FILES: RustWorkspaceFile[] = [
  {
    path: 'README.md',
    crate: 'github',
    language: 'markdown',
    purpose: 'Publication-ready public GitHub README with badges, language tour, architecture diagram, Termux & desktop quick start, CLI table, and roadmap.',
    content: generatePublicReadme(),
  },
  {
    path: 'CHANGELOG.md',
    crate: 'github',
    language: 'markdown',
    purpose: 'Public semantic-version changelog documenting v0.1.0 and v0.2.0 releases.',
    content: `# Changelog

All notable changes to the MJ Programming Language are documented in this file.

## [0.2.0] — Public GitHub Release & Language Upgrade

### Added
- Public GitHub repository kit: publication-ready \`README.md\`, \`LICENSE\` (MIT), \`CONTRIBUTING.md\`, \`CODE_OF_CONDUCT.md\`, \`.gitignore\`, GitHub Actions CI (\`.github/workflows/ci.yml\`), and issue/PR templates.
- \`OpCode::Loop\` and \`while\` loop lowering/execution in Rust \`mj_bytecode\` and \`mj_vm\`, plus \`examples/while_sum.mj\` and VM integration test.
- Optional static type annotations (\`let x: int = 10\`, \`fn add(a: int, b: int) -> int\`), compound assignments (\`+=\`, \`-=\`, \`*=\`, \`/=\`), and \`\${expr}\` string interpolation verified across 30 live automated tests in the MJ Workbench.

## [0.1.0] — Phase 1 & Phase 2 Core + Initial Bytecode VM

### Added
- Modular 7-crate Rust Cargo workspace (\`mj_lexer\`, \`mj_ast\`, \`mj_parser\`, \`mj_interpreter\`, \`mj_bytecode\`, \`mj_vm\`, \`mj_cli\`) with zero external dependencies.
- Tree-walking interpreter with lexical scopes, \`const\` immutability, checked \`i64\` overflow detection (\`E3003\`), division-by-zero traps (\`E3002\`), functions, \`if/else\`, \`while\`, and \`for\` ranges.
- Initial bytecode compiler, disassembler, stack VM, CLI binary, and automated integration tests.
`,
  },
  {
    path: 'LICENSE',
    crate: 'github',
    language: 'text',
    purpose: 'MIT open-source license authorizing public GitHub use, modification, and redistribution.',
    content: `MIT License

Copyright (c) 2026 MJ Language Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`,
  },
  {
    path: '.gitignore',
    crate: 'github',
    language: 'text',
    purpose: 'Git ignore rules keeping Rust build artifacts and local editor files out of public commits.',
    content: `# Rust / Cargo build outputs
/target/
**/*.rs.bk
*.pdb

# Editor & OS files
.DS_Store
Thumbs.db
.vscode/
.idea/
*.swp
*.swo
`,
  },
  {
    path: '.github/workflows/ci.yml',
    crate: 'github',
    language: 'yaml',
    purpose: 'Automated GitHub Actions CI pipeline verifying formatting, Clippy lints, workspace tests, and release builds on Linux, macOS, and Windows.',
    content: `name: MJ CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

env:
  CARGO_TERM_COLOR: always

jobs:
  check-and-test:
    name: Build & Test (\${{ matrix.os }})
    runs-on: \${{ matrix.os }}
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, macos-latest, windows-latest]

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Install Rust stable toolchain
        uses: dtolnay/rust-toolchain@stable
        with:
          components: rustfmt, clippy

      - name: Verify formatting
        run: cargo fmt --all -- --check

      - name: Run Clippy lints
        run: cargo clippy --workspace --all-targets -- -D warnings

      - name: Run workspace tests
        run: cargo test --workspace --verbose

      - name: Verify CLI execution (hello_sum.mj == 300)
        shell: bash
        run: |
          OUT=$(cargo run -p mj_cli -- run examples/hello_sum.mj)
          echo "Interpreter output: $OUT"
          test "$OUT" = "300"

      - name: Build release binary
        run: cargo build --release -p mj_cli
`,
  },
  {
    path: 'CONTRIBUTING.md',
    crate: 'github',
    language: 'markdown',
    purpose: 'Public contributor guide covering local setup, testing requirements, and pull request standards.',
    content: `# Contributing to MJ

Thank you for helping build the MJ programming language!

## Engineering Principles

1. **Real implementations only** — Every language feature must have working compiler/runtime code and automated tests before being documented as supported.
2. **Zero external dependencies in core crates** — Keep \`mj_lexer\`, \`mj_ast\`, \`mj_parser\`, \`mj_interpreter\`, \`mj_bytecode\`, and \`mj_vm\` dependent only on Rust \`std\` so Termux builds stay fast and offline-capable.
3. **Preserve parity** — Where applicable, add tests verifying that the interpreter (\`mj run\`) and bytecode VM (\`mj build\`) produce identical output and error codes.

## Development Workflow

\`\`\`bash
# 1. Fork & clone the repository
git clone https://github.com/YOUR_USERNAME/mj-lang.git
cd mj-lang

# 2. Create a feature branch
git checkout -b feat/your-feature

# 3. Make your changes and add unit + integration tests
cargo test --workspace

# 4. Run formatting and lint checks before committing
cargo fmt --all
cargo clippy --workspace --all-targets -- -D warnings
\`\`\`

## Pull Request Checklist

- [ ] \`cargo test --workspace\` passes with 0 failures.
- [ ] \`cargo clippy --workspace --all-targets -- -D warnings\` passes cleanly.
- [ ] New syntax or runtime behavior is covered by automated regression tests.
- [ ] \`CHANGELOG.md\` and \`README.md\` roadmap tables remain accurate.
`,
  },
  {
    path: 'CODE_OF_CONDUCT.md',
    crate: 'github',
    language: 'markdown',
    purpose: 'Contributor Covenant v2.1 public community code of conduct.',
    content: `# Contributor Covenant Code of Conduct

## Our Pledge

We as members, contributors, and leaders pledge to make participation in the MJ programming language community a harassment-free experience for everyone, regardless of age, body size, visible or invisible disability, ethnicity, sex characteristics, gender identity and expression, level of experience, education, socio-economic status, nationality, personal appearance, race, religion, or sexual identity and orientation.

## Our Standards

Examples of behavior that contributes to a positive environment:

- Demonstrating empathy and kindness toward other contributors.
- Giving and gracefully accepting constructive technical feedback.
- Focusing on what is best for the language, compiler quality, and community.

Examples of unacceptable behavior:

- Harassment, personal attacks, or derogatory comments.
- Publishing others' private information without explicit permission.
- Trolling, spam, or disruptive conduct in issues and pull requests.

## Enforcement

Maintainers are responsible for clarifying and enforcing these standards and will take fair, appropriate corrective action in response to any behavior deemed inappropriate or harmful.
`,
  },
  {
    path: '.github/ISSUE_TEMPLATE/bug_report.md',
    crate: 'github',
    language: 'markdown',
    purpose: 'GitHub bug report template capturing MJ code snippet, CLI mode, and platform.',
    content: `---
name: Bug Report
about: Report a compiler, interpreter, or VM bug in MJ
title: "[Bug]: "
labels: bug
---

## Minimal Reproducible MJ Code

\`\`\`mj
// Paste the smallest .mj program that triggers the bug
\`\`\`

## Execution Mode
- [ ] Interpreter (\`mj run\`)
- [ ] Bytecode VM (\`mj build\`)
- [ ] Lexer / Parser (\`mj check\`)

## Expected Behavior
Describe what should happen.

## Actual Behavior
Paste the exact output or diagnostic code.

## Environment
- OS / Platform (e.g., Android Termux aarch64, Ubuntu 24.04, macOS, Windows):
- \`mj --version\`:
- \`rustc --version\`:
`,
  },
  {
    path: '.github/ISSUE_TEMPLATE/feature_request.md',
    crate: 'github',
    language: 'markdown',
    purpose: 'GitHub feature proposal template aligned with the MJ language roadmap.',
    content: `---
name: Feature Request
about: Propose a new syntax construct, VM opcode, or standard library module
title: "[Feature]: "
labels: enhancement
---

## Proposal Summary
Describe the feature and which roadmap phase it belongs to.

## Proposed MJ Syntax

\`\`\`mj
// Example of how the feature looks in MJ
\`\`\`

## Compiler & Runtime Impact
- Lexer / Parser changes:
- Interpreter / VM changes:
- Test cases required:
`,
  },
  {
    path: '.github/pull_request_template.md',
    crate: 'github',
    language: 'markdown',
    purpose: 'GitHub pull request template enforcing test and parity checks.',
    content: `## Summary
Explain what this PR implements or fixes.

## Verification
- [ ] \`cargo test --workspace\` passes
- [ ] \`cargo fmt --all -- --check\` passes
- [ ] \`cargo clippy --workspace --all-targets -- -D warnings\` passes
- [ ] Added automated unit / integration tests
`,
  },
];
