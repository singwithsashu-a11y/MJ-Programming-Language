import React, { useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import { buildTermuxBootstrapScript } from '../rust-workspace';

interface CommandBlockProps {
  title: string;
  description: string;
  command: string;
}

const CommandBlock: React.FC<CommandBlockProps> = ({ title, description, command }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-b border-slate-200 bg-slate-50">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-600">{description}</p>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-4 bg-slate-950 text-slate-100 font-mono text-xs leading-6 overflow-x-auto">
        {command}
      </pre>
    </div>
  );
};

interface RoadmapRow {
  phase: string;
  capability: string;
  workbenchStatus: 'Implemented' | 'Experimental' | 'Planned';
  rustStatus: 'Implemented' | 'Experimental' | 'Planned';
  notes: string;
}

const ROADMAP_ROWS: RoadmapRow[] = [
  {
    phase: 'Phase 1',
    capability: 'Lexer, Parser, AST & Basic Interpreter',
    workbenchStatus: 'Implemented',
    rustStatus: 'Implemented',
    notes: 'Variables, consts, i64/f64/bool/string, arithmetic, precedence, comments, checked overflow, div-by-zero.',
  },
  {
    phase: 'Phase 2',
    capability: 'Functions, Control Flow & Lexical Scopes',
    workbenchStatus: 'Implemented',
    rustStatus: 'Implemented',
    notes: 'fn, return, recursion, if/else if/else, while, for ranges (.. and ..=), break, continue, arrays.',
  },
  {
    phase: 'Phase 3',
    capability: 'Static Type Checking, Compound Ops, Interpolation & Structs',
    workbenchStatus: 'Implemented',
    rustStatus: 'Planned',
    notes: 'Workbench v0.2.0 checks : int/float/bool/string/array, -> return types, +=/-=/*=//=, and ${expr} interpolation; structs/modules next.',
  },
  {
    phase: 'Phase 4',
    capability: 'Bytecode Compiler & Stack Virtual Machine',
    workbenchStatus: 'Implemented',
    rustStatus: 'Experimental',
    notes: 'Workbench VM supports full functions/loops/arrays; Rust v0.2.0 VM supports expressions, globals, if/else, while loops, and print.',
  },
  {
    phase: 'Phase 5',
    capability: 'Runtime, Memory Management & Error Handling',
    workbenchStatus: 'Planned',
    rustStatus: 'Planned',
    notes: 'Try/catch Result types, garbage collector / ownership model, stack trace formatting.',
  },
  {
    phase: 'Phase 6',
    capability: 'Standard Library (mj.*) & MJPM Package Manager',
    workbenchStatus: 'Planned',
    rustStatus: 'Planned',
    notes: 'Core builtins (print, len, str, int, float, abs, min, max, push, pop) exist; full std modules next.',
  },
  {
    phase: 'Phase 7',
    capability: 'Networking, Databases & Async Execution',
    workbenchStatus: 'Planned',
    rustStatus: 'Planned',
    notes: 'mj.network, mj.database, async/await task scheduler.',
  },
  {
    phase: 'Phase 8',
    capability: 'LLVM Native Compilation Backend',
    workbenchStatus: 'Planned',
    rustStatus: 'Planned',
    notes: 'Platform-native machine code generation via LLVM IR. Bytecode is never presented as native code.',
  },
  {
    phase: 'Phase 9',
    capability: 'Editor Tooling, Formatter (mj fmt) & Debugger',
    workbenchStatus: 'Planned',
    rustStatus: 'Planned',
    notes: 'LSP server, AST formatter, step debugger.',
  },
  {
    phase: 'Phase 10',
    capability: 'Self-Hosting MJ Compiler (v1.0)',
    workbenchStatus: 'Planned',
    rustStatus: 'Planned',
    notes: 'Bootstrap MJ compiler written in MJ once Phases 3–6 stabilize.',
  },
];

function statusColor(status: RoadmapRow['workbenchStatus']): string {
  if (status === 'Implemented') return 'text-green-700 font-semibold';
  if (status === 'Experimental') return 'text-amber-700 font-semibold';
  return 'text-slate-500';
}

export const TermuxGuideView: React.FC = () => {
  const handleDownloadScript = () => {
    const script = buildTermuxBootstrapScript();
    const blob = new Blob([script], { type: 'text/x-shellscript' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'setup-mj-termux.sh';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Android Termux Build Guide &amp; Engineering Roadmap
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Zero external Cargo dependencies. Builds cleanly on Android Termux (aarch64), Linux, macOS, and Windows.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadScript}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Download setup-mj-termux.sh
        </button>
      </div>

      {/* Termux Steps */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          01. Android Termux Installation &amp; Compilation
        </h2>

        <CommandBlock
          title="Step 1: Update Termux and install Rust + Clang linker"
          description="Install Termux native rust package (faster and cleaner than rustup on Android)."
          command={`pkg update && pkg upgrade -y
pkg install -y rust clang git
rustc --version
cargo --version`}
        />

        <CommandBlock
          title="Step 2: Generate the complete MJ v0.2.0 Rust + GitHub workspace"
          description="Download setup-mj-termux.sh from this workbench into Termux Downloads (or copy individual files from the Rust Workspace tab) and run:"
          command={`termux-setup-storage
cp ~/storage/downloads/setup-mj-termux.sh ~/
bash ~/setup-mj-termux.sh
cd ~/mj-lang`}
        />

        <CommandBlock
          title="Step 3: Compile workspace and run all automated tests"
          description="Runs unit tests across mj_lexer, mj_parser, and all Phase 1 integration tests in mj_cli."
          command={`cargo test --workspace`}
        />

        <CommandBlock
          title="Step 4: Execute MJ programs via Interpreter and Bytecode VM"
          description="Verify Phase 1 output (300) in both execution modes and inspect tokens/AST."
          command={`cargo run -p mj_cli -- --version
cargo run -p mj_cli -- run examples/hello_sum.mj
cargo run -p mj_cli -- build examples/hello_sum.mj
cargo run -p mj_cli -- run examples/showcase.mj
cargo run -p mj_cli -- tokens examples/hello_sum.mj
cargo run -p mj_cli -- ast examples/hello_sum.mj`}
        />

        <CommandBlock
          title="Step 5: Install the mj binary directly into Termux PATH"
          description="After installing, you can invoke `mj run program.mj` from any directory."
          command={`cargo install --path crates/mj_cli
mj --version
mj run examples/hello_sum.mj`}
        />
      </section>

      {/* Troubleshooting */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          02. Termux Error Diagnosis &amp; Fixes
        </h2>
        <div className="border border-slate-200 rounded-md overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-medium w-64">Symptom</th>
                <th className="py-2.5 px-4 font-medium">Cause &amp; Fix</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-3 px-4 font-mono text-red-700">error: linker `cc` not found</td>
                <td className="py-3 px-4 text-slate-700">
                  Clang linker is missing. Run <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">pkg install clang</code> and retry <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">cargo test</code>.
                </td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-mono text-red-700">Permission denied (~/storage)</td>
                <td className="py-3 px-4 text-slate-700">
                  Android storage permission not granted. Run <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">termux-setup-storage</code> and accept the Android system prompt.
                </td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-mono text-red-700">mj: command not found</td>
                <td className="py-3 px-4 text-slate-700">
                  Ensure <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">$HOME/.cargo/bin</code> is on your PATH: <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">export PATH=&quot;$HOME/.cargo/bin:$PATH&quot;</code>.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Honest Feature Status Matrix */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            03. Implementation Status &amp; Roadmap (MJ v0.1.0)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Strict engineering ledger separating verified features from planned milestones.
          </p>
        </div>

        <div className="border border-slate-200 rounded-md overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-medium w-24">Phase</th>
                <th className="py-2.5 px-4 font-medium w-64">Milestone</th>
                <th className="py-2.5 px-4 font-medium w-32">Live Engine</th>
                <th className="py-2.5 px-4 font-medium w-32">Rust Crates</th>
                <th className="py-2.5 px-4 font-medium">Engineering Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ROADMAP_ROWS.map((row) => (
                <tr key={row.phase} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">{row.phase}</td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{row.capability}</td>
                  <td className={`py-2.5 px-4 whitespace-nowrap ${statusColor(row.workbenchStatus)}`}>
                    {row.workbenchStatus}
                  </td>
                  <td className={`py-2.5 px-4 whitespace-nowrap ${statusColor(row.rustStatus)}`}>
                    {row.rustStatus}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
