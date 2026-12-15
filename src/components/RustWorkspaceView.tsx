import React, { useMemo, useState } from 'react';
import { Copy, Check, Download, FileCode2 } from 'lucide-react';
import {
  buildTermuxBootstrapScript,
  RUST_WORKSPACE_FILES,
  RustWorkspaceFile,
} from '../rust-workspace';

export const RustWorkspaceView: React.FC = () => {
  const [selectedPath, setSelectedPath] = useState<string>(RUST_WORKSPACE_FILES[0].path);
  const [crateFilter, setCrateFilter] = useState<string>('all');
  const [copiedFile, setCopiedFile] = useState(false);

  const crates = useMemo(() => {
    const unique = Array.from(new Set(RUST_WORKSPACE_FILES.map((f) => f.crate)));
    return ['all', ...unique];
  }, []);

  const visibleFiles = useMemo(
    () =>
      crateFilter === 'all'
        ? RUST_WORKSPACE_FILES
        : RUST_WORKSPACE_FILES.filter((f) => f.crate === crateFilter),
    [crateFilter]
  );

  const activeFile: RustWorkspaceFile =
    RUST_WORKSPACE_FILES.find((f) => f.path === selectedPath) ?? RUST_WORKSPACE_FILES[0];

  const lines = useMemo(() => activeFile.content.split('\n'), [activeFile]);

  const handleCopyFile = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedFile(true);
      setTimeout(() => setCopiedFile(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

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
    <div className="flex flex-col h-full min-h-0">
      {/* Workspace Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-3.5 border-b border-slate-200 bg-slate-50/70">
        <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-900">MJ/ Cargo Workspace</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{RUST_WORKSPACE_FILES.length} files delivered</span>
          <span aria-hidden="true">·</span>
          <span>7 Rust crates · Zero external dependencies (offline Termux ready)</span>
        </div>

        <button
          type="button"
          onClick={handleDownloadScript}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Download setup-mj-termux.sh
        </button>
      </div>

      {/* File Tree + Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* File Manifest Sidebar */}
        <div className="lg:col-span-4 xl:col-span-3 flex flex-col min-h-0 bg-slate-50/40">
          <div className="p-3 border-b border-slate-200">
            <label htmlFor="crate-filter" className="sr-only">
              Filter by crate
            </label>
            <select
              id="crate-filter"
              value={crateFilter}
              onChange={(e) => setCrateFilter(e.target.value)}
              className="w-full h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              {crates.map((c) => (
                <option key={c} value={c}>
                  {c === 'all' ? 'All crates & docs' : c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {visibleFiles.map((file) => {
              const selected = file.path === activeFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left px-3.5 py-2.5 transition-colors flex items-start gap-2.5 ${
                    selected ? 'bg-blue-50/80 text-blue-900' : 'hover:bg-slate-100/70 text-slate-700'
                  }`}
                >
                  <FileCode2
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      selected ? 'text-blue-600' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-xs font-medium truncate">{file.path}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                      {file.purpose}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Code Viewer */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col min-h-0 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-slate-200">
            <div className="min-w-0">
              <div className="font-mono text-sm font-semibold text-slate-900 truncate">
                MJ/{activeFile.path}
              </div>
              <p className="text-xs text-slate-600 mt-0.5">{activeFile.purpose}</p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {lines.length} lines
              </span>
              <button
                type="button"
                onClick={handleCopyFile}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedFile ? (
                  <Check className="w-3.5 h-3.5 text-green-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedFile ? 'Copied' : 'Copy File'}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto bg-slate-950 text-slate-100 p-4 font-mono text-xs leading-6">
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, i) => (
                  <tr key={i}>
                    <td className="select-none pr-4 text-right text-slate-500 align-top w-10 tabular-nums">
                      {i + 1}
                    </td>
                    <td className="whitespace-pre text-slate-100">{line || ' '}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
