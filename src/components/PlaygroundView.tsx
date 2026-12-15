import React, { useMemo, useState } from 'react';
import { Play, RotateCcw, Copy, Check } from 'lucide-react';
import { ExecutionMode, PipelineRunResult, TokenKind } from '../mj';
import { MJ_EXAMPLES } from '../mj/examples';

interface PlaygroundViewProps {
  code: string;
  onCodeChange: (next: string) => void;
  mode: ExecutionMode;
  onModeChange: (mode: ExecutionMode) => void;
  result: PipelineRunResult;
  onRun: () => void;
  activeExampleId: string;
  onSelectExample: (exampleId: string) => void;
}

type InspectorTab = 'output' | 'tokens' | 'ast' | 'semantic' | 'bytecode';

export const PlaygroundView: React.FC<PlaygroundViewProps> = ({
  code,
  onCodeChange,
  mode,
  onModeChange,
  result,
  onRun,
  activeExampleId,
  onSelectExample,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('output');
  const [copiedCode, setCopiedCode] = useState(false);

  const lineCount = useMemo(() => Math.max(1, code.split('\n').length), [code]);
  const visibleTokens = useMemo(
    () => result.tokens.filter((t) => t.kind !== TokenKind.Newline),
    [result.tokens]
  );

  const globals =
    result.mode === 'interpreter'
      ? result.interpreterResult?.globals ?? []
      : result.vmResult?.globals ?? [];

  const steps =
    result.mode === 'interpreter'
      ? result.interpreterResult?.steps ?? 0
      : result.vmResult?.steps ?? 0;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      onRun();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = code.slice(0, start) + '    ' + code.slice(end);
      onCodeChange(updated);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 4;
      });
    }
  };

  const tabs: Array<{ id: InspectorTab; label: string; count?: number }> = [
    { id: 'output', label: 'Output', count: result.stdout.length },
    { id: 'tokens', label: 'Tokens', count: visibleTokens.length },
    { id: 'ast', label: 'AST' },
    { id: 'semantic', label: 'Semantic', count: result.semantic?.symbols.length },
    { id: 'bytecode', label: 'Bytecode & VM' },
  ];

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-3 border-b border-slate-200 bg-slate-50/70">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="mj-example-select" className="text-xs font-medium text-slate-600">
            Example
          </label>
          <select
            id="mj-example-select"
            value={activeExampleId}
            onChange={(e) => onSelectExample(e.target.value)}
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {MJ_EXAMPLES.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title} ({ex.filename})
              </option>
            ))}
            {activeExampleId === 'custom' && (
              <option value="custom">Custom Buffer (scratch.mj)</option>
            )}
          </select>

          <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => onModeChange('interpreter')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                mode === 'interpreter'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Interpreter (mj run)
            </button>
            <button
              type="button"
              onClick={() => onModeChange('vm')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                mode === 'vm'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bytecode VM (mj build)
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCode ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={() => onSelectExample('phase1-sum')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={onRun}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            Run ({mode === 'interpreter' ? 'Interpreter' : 'VM'})
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-2 flex-1 min-h-0 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Source Editor */}
        <div className="flex flex-col min-h-[360px] lg:min-h-0 bg-slate-950 text-slate-100">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 text-xs text-slate-400">
            <span className="font-mono text-slate-200">
              {MJ_EXAMPLES.find((e) => e.id === activeExampleId)?.filename ?? 'scratch.mj'}
            </span>
            <span className="tabular-nums">
              {lineCount} lines · Ctrl+Enter to execute
            </span>
          </div>

          <div className="flex flex-1 min-h-0 overflow-auto">
            <div
              aria-hidden="true"
              className="select-none py-4 pl-4 pr-3 text-right font-mono text-[13px] leading-6 text-slate-500 border-r border-slate-800/80 tabular-nums"
            >
              {Array.from({ length: lineCount }, (_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <textarea
              value={code}
              onChange={(e) => onCodeChange(e.target.value)}
              onKeyDown={handleKeyDown}
              spellCheck={false}
              aria-label="MJ source code editor"
              className="flex-1 w-full min-h-[320px] resize-none bg-transparent p-4 font-mono text-[13px] leading-6 text-slate-100 focus:outline-none"
            />
          </div>
        </div>

        {/* Compiler Pipeline Inspector */}
        <div className="flex flex-col min-h-[360px] lg:min-h-0 bg-white">
          <div className="flex items-center justify-between gap-2 px-4 border-b border-slate-200 overflow-x-auto">
            <div className="flex items-center gap-1" role="tablist">
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-blue-600 text-blue-700'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                    {tab.count !== undefined && (
                      <span className="ml-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
              <span className={result.ok ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>
                {result.ok ? 'Exit 0' : 'Exit 1'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{result.elapsedMs.toFixed(2)} ms</span>
              <span aria-hidden="true">·</span>
              <span>{steps} steps</span>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-5">
            {activeTab === 'output' && (
              <div className="space-y-6">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-semibold text-slate-700">Standard Output</h3>
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      Mode: {result.mode === 'interpreter' ? 'Interpreter' : 'Bytecode VM'}
                    </span>
                  </div>
                  <div className="rounded-md bg-slate-950 text-slate-100 p-4 font-mono text-[13px] leading-6 min-h-[120px] whitespace-pre-wrap">
                    {result.stdout.length > 0 ? (
                      result.stdout.join('\n')
                    ) : (
                      <span className="text-slate-500">
                        {result.ok ? '(program produced no stdout)' : '(halted with diagnostics below)'}
                      </span>
                    )}
                  </div>
                </div>

                {result.diagnostics.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-red-700 mb-2">
                      Diagnostics ({result.diagnostics.length})
                    </h3>
                    <div className="border border-red-200 rounded-md divide-y divide-red-100 bg-red-50/50">
                      {result.diagnostics.map((d, i) => (
                        <div key={i} className="px-3.5 py-2.5 text-xs font-mono">
                          <div className="flex items-center gap-2 text-red-800 font-semibold">
                            <span>{d.severity.toUpperCase()}</span>
                            <span aria-hidden="true">·</span>
                            <span>{d.code}</span>
                            <span aria-hidden="true">·</span>
                            <span>{d.stage}</span>
                            {d.span && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  line {d.span.line}:{d.span.column}
                                </span>
                              </>
                            )}
                          </div>
                          <p className="mt-1 text-red-900 font-sans text-sm">{d.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {globals.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-slate-700 mb-2">
                      Global Environment Snapshot
                    </h3>
                    <div className="border border-slate-200 rounded-md overflow-hidden">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                            <th className="py-2 px-3 font-medium">Identifier</th>
                            <th className="py-2 px-3 font-medium">Kind</th>
                            <th className="py-2 px-3 font-medium">Type</th>
                            <th className="py-2 px-3 font-medium">Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono">
                          {globals.map((g) => (
                            <tr key={g.name} className="hover:bg-slate-50">
                              <td className="py-2 px-3 text-slate-900 font-medium">{g.name}</td>
                              <td className="py-2 px-3 text-slate-500">
                                {g.mutable ? 'let' : 'const'}
                              </td>
                              <td className="py-2 px-3 text-slate-600">{g.type}</td>
                              <td className="py-2 px-3 text-slate-900 break-all">{g.value}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'tokens' && (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2 px-3 font-medium w-12">#</th>
                      <th className="py-2 px-3 font-medium">TokenKind</th>
                      <th className="py-2 px-3 font-medium">Lexeme</th>
                      <th className="py-2 px-3 font-medium text-right">Span (Line:Col)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {visibleTokens.map((tok, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-1.5 px-3 text-slate-400 tabular-nums">{idx}</td>
                        <td className="py-1.5 px-3 text-blue-700 font-medium">{tok.kind}</td>
                        <td className="py-1.5 px-3 text-slate-900">
                          {tok.kind === TokenKind.String
                            ? JSON.stringify(tok.lexeme)
                            : tok.lexeme || 'EOF'}
                        </td>
                        <td className="py-1.5 px-3 text-right text-slate-500 tabular-nums">
                          {tok.span.line}:{tok.span.column}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === 'ast' && (
              <div>
                <p className="text-xs text-slate-500 mb-3">
                  Deterministic Abstract Syntax Tree produced by the recursive-descent parser.
                </p>
                <pre className="rounded-md bg-slate-950 text-slate-100 p-4 font-mono text-xs leading-6 overflow-x-auto">
                  {result.astText || '(AST unavailable due to lexer errors)'}
                </pre>
              </div>
            )}

            {activeTab === 'semantic' && (
              <div className="space-y-4">
                <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
                  <span>App declaration:</span>
                  <span className="font-mono font-medium text-slate-900">
                    {result.semantic?.appName ? `"${result.semantic.appName}"` : 'None'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {result.semantic?.symbols.length ?? 0} user symbols resolved
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {result.semantic?.diagnostics.length ?? 0} diagnostics
                  </span>
                </div>
                {result.semantic && result.semantic.symbols.length > 0 ? (
                  <div className="border border-slate-200 rounded-md overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <th className="py-2 px-3 font-medium">Symbol</th>
                          <th className="py-2 px-3 font-medium">Category</th>
                          <th className="py-2 px-3 font-medium">Type</th>
                          <th className="py-2 px-3 font-medium">Mutability</th>
                          <th className="py-2 px-3 font-medium text-right">Scope Depth</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {result.semantic.symbols.map((sym, idx) => (
                          <tr key={`${sym.name}-${idx}`} className="hover:bg-slate-50">
                            <td className="py-2 px-3 text-slate-900 font-medium">{sym.name}</td>
                            <td className="py-2 px-3 text-slate-600">
                              {sym.kind}
                              {sym.arity !== undefined ? `(${sym.arity})` : ''}
                            </td>
                            <td className="py-2 px-3 text-blue-700">
                              {sym.typeAnnotation ?? 'inferred'}
                            </td>
                            <td className="py-2 px-3 text-slate-600">
                              {sym.mutable ? 'mutable' : 'immutable'}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-500 tabular-nums">
                              {sym.scopeDepth}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">
                    No user-defined symbols recorded for this buffer.
                  </p>
                )}
              </div>
            )}

            {activeTab === 'bytecode' && (
              <div className="space-y-5">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-semibold text-slate-700">
                      Compiled Bytecode Disassembly
                    </h3>
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      {result.bytecode?.chunks.length ?? 0} chunk(s)
                    </span>
                  </div>
                  <pre className="rounded-md bg-slate-950 text-slate-100 p-4 font-mono text-xs leading-6 overflow-x-auto">
                    {result.disassembly || '(Bytecode unavailable due to syntax errors)'}
                  </pre>
                </div>

                {result.mode === 'vm' && result.vmResult && result.vmResult.trace.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-slate-700 mb-2">
                      VM Execution Trace (first {result.vmResult.trace.length} instructions)
                    </h3>
                    <div className="border border-slate-200 rounded-md overflow-hidden max-h-72 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs font-mono">
                        <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="py-1.5 px-3 font-medium">Step</th>
                            <th className="py-1.5 px-3 font-medium">Chunk</th>
                            <th className="py-1.5 px-3 font-medium">IP</th>
                            <th className="py-1.5 px-3 font-medium">Opcode</th>
                            <th className="py-1.5 px-3 font-medium">Stack Top</th>
                            <th className="py-1.5 px-3 font-medium text-right">Depth</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {result.vmResult.trace.map((entry) => (
                            <tr key={entry.step} className="hover:bg-slate-50">
                              <td className="py-1 px-3 text-slate-400 tabular-nums">{entry.step}</td>
                              <td className="py-1 px-3 text-slate-600">{entry.chunk}</td>
                              <td className="py-1 px-3 text-slate-500 tabular-nums">
                                {String(entry.ip).padStart(4, '0')}
                              </td>
                              <td className="py-1 px-3 text-blue-700 font-medium">{entry.op}</td>
                              <td className="py-1 px-3 text-slate-900 truncate max-w-[160px]">
                                {entry.stackTop}
                              </td>
                              <td className="py-1 px-3 text-right text-slate-500 tabular-nums">
                                {entry.stackDepth}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {result.mode === 'interpreter' && (
                  <div className="flex items-center justify-between gap-4 border border-slate-200 rounded-md px-4 py-3 bg-slate-50 text-xs text-slate-600">
                    <span>
                      Switch to Bytecode VM mode to execute this disassembly directly on the stack VM and inspect the live instruction trace.
                    </span>
                    <button
                      type="button"
                      onClick={() => onModeChange('vm')}
                      className="px-3 py-1.5 font-medium text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50 whitespace-nowrap shrink-0"
                    >
                      Run in VM
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
