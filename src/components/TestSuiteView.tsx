import React, { useMemo, useState } from 'react';
import { CheckCircle2, XCircle, ArrowUpRight } from 'lucide-react';
import { TestCaseResult, TestCategory } from '../mj/tests';

interface TestSuiteViewProps {
  results: TestCaseResult[];
  onRerun: () => void;
  onOpenInPlayground: (source: string) => void;
}

const CATEGORIES: Array<'All' | TestCategory> = [
  'All',
  'Lexer',
  'Parser',
  'Interpreter',
  'Errors',
  'Bytecode & VM',
];

export const TestSuiteView: React.FC<TestSuiteViewProps> = ({
  results,
  onOpenInPlayground,
}) => {
  const [filter, setFilter] = useState<'All' | TestCategory>('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(
    () => (filter === 'All' ? results : results.filter((r) => r.category === filter)),
    [results, filter]
  );

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;
  const totalMs = results.reduce((acc, r) => acc + r.elapsedMs, 0);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Automated Verification Suite</h1>
          <p className="text-sm text-slate-600 mt-1">
            Every test runs live through the real MJ lexer, parser, semantic analyzer, tree-walking interpreter, bytecode compiler, and stack virtual machine.
          </p>
        </div>

        <div className="flex items-center gap-5 text-sm font-mono tabular-nums shrink-0">
          <div>
            <span className="text-slate-500">Passed </span>
            <span className="font-semibold text-green-700">{passedCount}</span>
          </div>
          <div>
            <span className="text-slate-500">Failed </span>
            <span className={`font-semibold ${failedCount > 0 ? 'text-red-700' : 'text-slate-900'}`}>
              {failedCount}
            </span>
          </div>
          <div>
            <span className="text-slate-500">Total </span>
            <span className="font-semibold text-slate-900">{totalMs.toFixed(2)} ms</span>
          </div>
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {CATEGORIES.map((cat) => {
          const active = filter === cat;
          const count =
            cat === 'All' ? results.length : results.filter((r) => r.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat} <span className="font-mono text-slate-400 tabular-nums ml-1">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Results Table */}
      <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <th className="py-2.5 px-4 font-medium w-24">Result</th>
              <th className="py-2.5 px-4 font-medium w-32">Suite</th>
              <th className="py-2.5 px-4 font-medium">Assertion</th>
              <th className="py-2.5 px-4 font-medium">Actual Output</th>
              <th className="py-2.5 px-4 font-medium text-right w-24">Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((test) => {
              const isExpanded = expandedId === test.id;
              return (
                <React.Fragment key={test.id}>
                  <tr
                    onClick={() => setExpandedId(isExpanded ? null : test.id)}
                    className="cursor-pointer hover:bg-slate-50 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          test.passed ? 'text-green-700' : 'text-red-700'
                        }`}
                      >
                        {test.passed ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 shrink-0" />
                        )}
                        {test.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                      {test.category}
                    </td>
                    <td className="py-3 px-4 text-slate-900 font-medium">{test.name}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 max-w-xs truncate">
                      {test.actual.replace(/\n/g, ' \\n ')}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 text-right tabular-nums whitespace-nowrap">
                      {test.elapsedMs.toFixed(2)} ms
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr className="bg-slate-50/80">
                      <td colSpan={5} className="px-4 py-4 border-t border-slate-100">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <div className="text-xs font-medium text-slate-600 mb-1.5">
                              Test Source (.mj)
                            </div>
                            <pre className="rounded bg-slate-950 text-slate-100 p-3 font-mono text-xs leading-5 overflow-x-auto">
                              {test.source}
                            </pre>
                          </div>
                          <div className="flex flex-col justify-between gap-3">
                            <div className="space-y-2 text-xs font-mono">
                              <div>
                                <span className="text-slate-500 font-sans font-medium">Expected: </span>
                                <span className="text-slate-900">{test.expected}</span>
                              </div>
                              <div>
                                <span className="text-slate-500 font-sans font-medium">Actual: </span>
                                <span className={test.passed ? 'text-green-800' : 'text-red-700'}>
                                  {test.actual}
                                </span>
                              </div>
                            </div>
                            <div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenInPlayground(test.source);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50 transition-colors"
                              >
                                Open in Playground
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
