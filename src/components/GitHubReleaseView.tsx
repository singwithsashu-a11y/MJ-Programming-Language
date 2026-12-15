import React, { useMemo, useState } from 'react';
import { Copy, Check, Download, FileText } from 'lucide-react';
import {
  buildTermuxBootstrapScript,
  generatePublicReadme,
  GITHUB_PUBLIC_FILES,
} from '../rust-workspace';

interface GitHubReleaseViewProps {
  repoSlug: string;
  onRepoSlugChange: (slug: string) => void;
}

export const GitHubReleaseView: React.FC<GitHubReleaseViewProps> = ({
  repoSlug,
  onRepoSlugChange,
}) => {
  const [selectedPath, setSelectedPath] = useState<string>('README.md');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const normalizedSlug = repoSlug.trim() || 'YOUR_USERNAME/mj-lang';
  const repoName = normalizedSlug.split('/').pop() || 'mj-lang';

  const activeFile = useMemo(() => {
    const found =
      GITHUB_PUBLIC_FILES.find((f) => f.path === selectedPath) ?? GITHUB_PUBLIC_FILES[0];
    if (found.path === 'README.md') {
      return { ...found, content: generatePublicReadme(normalizedSlug) };
    }
    return {
      ...found,
      content: found.content.replaceAll('YOUR_USERNAME/mj-lang', normalizedSlug),
    };
  }, [selectedPath, normalizedSlug]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const downloadFile = (filename: string, content: string, mime = 'text/plain') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const gitPublishCommands = `# 1. Unpack the complete MJ v0.2.0 Rust + GitHub workspace
bash setup-mj-termux.sh
cd mj-lang

# 2. Verify all Rust crates compile and tests pass before pushing
cargo test --workspace

# 3. Initialize Git and create initial public release commit
git init -b main
git add .
git commit -m "Initial public release: MJ v0.2.0"

# 4a. Publish directly with GitHub CLI (recommended)
gh repo create ${normalizedSlug} --public --source=. --remote=origin --push

# 4b. Or push to an existing empty GitHub repository
git remote add origin https://github.com/${normalizedSlug}.git
git push -u origin main

# 5. Tag and publish v0.2.0 release
git tag -a v0.2.0 -m "MJ Programming Language v0.2.0"
git push origin v0.2.0`;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-8">
      {/* Header + Repo Slug Personalizer */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Public GitHub Release Kit (MJ v0.2.0)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Complete open-source repository package: README.md, MIT License, GitHub Actions CI, Contributing Guide, Code of Conduct, and Issue/PR templates.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3 shrink-0">
          <div>
            <label htmlFor="github-repo-slug" className="block text-xs font-medium text-slate-600 mb-1">
              GitHub Repository (owner/repo)
            </label>
            <input
              id="github-repo-slug"
              type="text"
              value={repoSlug}
              onChange={(e) => onRepoSlugChange(e.target.value)}
              placeholder="username/mj-lang"
              className="h-9 w-56 rounded-md border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() =>
              downloadFile('README.md', generatePublicReadme(normalizedSlug), 'text/markdown')
            }
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download README.md
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFile(
                'setup-mj-termux.sh',
                buildTermuxBootstrapScript(normalizedSlug),
                'text/x-shellscript'
              )
            }
            className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export Full Repo Script
          </button>
        </div>
      </div>

      {/* GitHub Repository Files Explorer */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            01. Public Repository Documentation &amp; CI Files ({GITHUB_PUBLIC_FILES.length} files)
          </h2>
          <span className="text-xs font-mono text-slate-500">
            https://github.com/{normalizedSlug}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 border border-slate-200 rounded-md overflow-hidden bg-white">
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/50 divide-y divide-slate-100">
            {GITHUB_PUBLIC_FILES.map((file) => {
              const selected = file.path === selectedPath;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left px-3.5 py-2.5 transition-colors flex items-start gap-2.5 ${
                    selected ? 'bg-blue-50/80 text-blue-900' : 'hover:bg-slate-100/70 text-slate-700'
                  }`}
                >
                  <FileText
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

          <div className="lg:col-span-8 flex flex-col min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-white">
              <div className="min-w-0">
                <div className="font-mono text-xs font-semibold text-slate-900 truncate">
                  {repoName}/{activeFile.path}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{activeFile.purpose}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(activeFile.path, activeFile.content)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
                >
                  {copiedKey === activeFile.path ? (
                    <Check className="w-3.5 h-3.5 text-green-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === activeFile.path ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      activeFile.path.split('/').pop() || 'file.txt',
                      activeFile.content
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save
                </button>
              </div>
            </div>
            <pre className="p-4 bg-slate-950 text-slate-100 font-mono text-xs leading-6 overflow-auto max-h-[460px] whitespace-pre-wrap break-words">
              {activeFile.content}
            </pre>
          </div>
        </div>
      </section>

      {/* Publish Commands */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              02. Publish to Public GitHub (Termux, Linux, macOS, or Windows)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Unpacks all 7 Rust crates + README.md + LICENSE + GitHub Actions CI, runs cargo test, pushes main, and tags v0.2.0.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleCopy('publish-cmd', gitPublishCommands)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {copiedKey === 'publish-cmd' ? (
              <Check className="w-3.5 h-3.5 text-green-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedKey === 'publish-cmd' ? 'Copied' : 'Copy Commands'}
          </button>
        </div>

        <pre className="rounded-md bg-slate-950 text-slate-100 p-4 font-mono text-xs leading-6 overflow-x-auto">
          {gitPublishCommands}
        </pre>
      </section>
    </div>
  );
};
