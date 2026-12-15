import React, { useMemo, useState } from 'react';
import {
  Terminal,
  FlaskConical,
  FolderGit2,
  GitBranch,
  BookOpen,
  Menu,
  X,
  Play,
  RefreshCw,
  Download,
} from 'lucide-react';
import { ExecutionMode, runPipeline } from './mj';
import { MJ_EXAMPLES } from './mj/examples';
import { runAllTests } from './mj/tests';
import { buildTermuxBootstrapScript } from './rust-workspace';
import { PlaygroundView } from './components/PlaygroundView';
import { TestSuiteView } from './components/TestSuiteView';
import { RustWorkspaceView } from './components/RustWorkspaceView';
import { GitHubReleaseView } from './components/GitHubReleaseView';
import { TermuxGuideView } from './components/TermuxGuideView';

type NavSection = 'playground' | 'tests' | 'rust' | 'github' | 'termux';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'playground', label: 'Compiler Playground', icon: Terminal },
  { id: 'tests', label: 'Automated Tests', icon: FlaskConical },
  { id: 'rust', label: 'Rust Workspace', icon: FolderGit2 },
  { id: 'github', label: 'GitHub Release', icon: GitBranch },
  { id: 'termux', label: 'Termux & Roadmap', icon: BookOpen },
];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('playground');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [repoSlug, setRepoSlug] = useState('YOUR_USERNAME/mj-lang');

  const [activeExampleId, setActiveExampleId] = useState<string>(MJ_EXAMPLES[0].id);
  const [code, setCode] = useState<string>(MJ_EXAMPLES[0].code);
  const [mode, setMode] = useState<ExecutionMode>('interpreter');
  const [runVersion, setRunVersion] = useState(0);

  const [testRunVersion, setTestRunVersion] = useState(0);

  const pipelineResult = useMemo(() => {
    void runVersion;
    return runPipeline(code, mode);
  }, [code, mode, runVersion]);

  const testResults = useMemo(() => {
    void testRunVersion;
    return runAllTests();
  }, [testRunVersion]);

  const passedTests = testResults.filter((t) => t.passed).length;

  const handleSelectExample = (id: string) => {
    const found = MJ_EXAMPLES.find((e) => e.id === id);
    if (found) {
      setActiveExampleId(found.id);
      setCode(found.code);
      setRunVersion((v) => v + 1);
    }
  };

  const handleCodeChange = (next: string) => {
    setCode(next);
    const matching = MJ_EXAMPLES.find((e) => e.code === next);
    setActiveExampleId(matching ? matching.id : 'custom');
  };

  const handleOpenInPlayground = (source: string) => {
    setCode(source);
    setActiveExampleId('custom');
    setActiveNav('playground');
    setRunVersion((v) => v + 1);
  };

  const handleDownloadTermux = () => {
    const script = buildTermuxBootstrapScript(repoSlug.trim() || 'YOUR_USERNAME/mj-lang');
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

  const activeTitle = NAV_ITEMS.find((n) => n.id === activeNav)?.label ?? 'Compiler Playground';

  return (
    <div className="h-screen flex bg-white text-slate-900 overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col w-60 shrink-0 border-r border-slate-200 bg-slate-50">
        <div className="h-14 px-5 flex items-center border-b border-slate-200">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            MJ Language
          </span>
          <span className="ml-2 font-mono text-xs text-slate-500">v0.2.0</span>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-blue-700 border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'tests' && (
                  <span className="font-mono text-[11px] text-green-700 tabular-nums shrink-0">
                    {passedTests}/{testResults.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <div className="font-medium text-slate-700">Built from Zero.</div>
          <div>Hybrid Interpreter + Bytecode VM</div>
          <div>7-Crate Rust + Public GitHub Kit</div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-50 w-64 max-w-[80vw] bg-slate-50 border-r border-slate-200 flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold text-slate-900">MJ Language v0.2.0</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-slate-600 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-sm font-medium ${
                      active
                        ? 'bg-white text-blue-700 border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Top Breadcrumb Bar */}
        <header className="h-14 shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 border-b border-slate-200 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="md:hidden p-1.5 -ml-1.5 text-slate-600 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                MJ Workbench
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">{activeTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeNav === 'playground' && (
              <button
                type="button"
                onClick={() => setRunVersion((v) => v + 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                Execute
              </button>
            )}
            {activeNav === 'tests' && (
              <button
                type="button"
                onClick={() => setTestRunVersion((v) => v + 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Run All Tests
              </button>
            )}
            {(activeNav === 'rust' || activeNav === 'github' || activeNav === 'termux') && (
              <button
                type="button"
                onClick={handleDownloadTermux}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Export Full Repo Script
              </button>
            )}
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 min-h-0 overflow-auto">
          {activeNav === 'playground' && (
            <PlaygroundView
              code={code}
              onCodeChange={handleCodeChange}
              mode={mode}
              onModeChange={setMode}
              result={pipelineResult}
              onRun={() => setRunVersion((v) => v + 1)}
              activeExampleId={activeExampleId}
              onSelectExample={handleSelectExample}
            />
          )}
          {activeNav === 'tests' && (
            <TestSuiteView
              results={testResults}
              onRerun={() => setTestRunVersion((v) => v + 1)}
              onOpenInPlayground={handleOpenInPlayground}
            />
          )}
          {activeNav === 'rust' && <RustWorkspaceView />}
          {activeNav === 'github' && (
            <GitHubReleaseView repoSlug={repoSlug} onRepoSlugChange={setRepoSlug} />
          )}
          {activeNav === 'termux' && <TermuxGuideView />}
        </main>
      </div>
    </div>
  );
}
