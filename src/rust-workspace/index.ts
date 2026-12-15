import { CORE_RUST_FILES, RustWorkspaceFile } from './coreCrates';
import { generatePublicReadme, GITHUB_PUBLIC_FILES } from './githubKit';
import { RUNTIME_RUST_FILES } from './runtimeCrates';

export type { RustWorkspaceFile };
export { generatePublicReadme, GITHUB_PUBLIC_FILES };

export const RUST_WORKSPACE_FILES: RustWorkspaceFile[] = [
  ...CORE_RUST_FILES,
  ...RUNTIME_RUST_FILES,
  ...GITHUB_PUBLIC_FILES,
];

export function buildTermuxBootstrapScript(repoSlug = 'YOUR_USERNAME/mj-lang'): string {
  const lines: string[] = [
    '#!/data/data/com.termux/files/usr/bin/bash',
    '# MJ v0.2.0 Complete Rust Workspace + Public GitHub Repository Bootstrap Script',
    '# Compatible with Android Termux, Linux, and macOS.',
    'set -euo pipefail',
    '',
    'ROOT_DIR="mj-lang"',
    'echo "Creating MJ v0.2.0 Rust & GitHub workspace in ./${ROOT_DIR}..."',
    'mkdir -p "${ROOT_DIR}"',
    'cd "${ROOT_DIR}"',
    '',
  ];

  for (const file of RUST_WORKSPACE_FILES) {
    const dir = file.path.includes('/')
      ? file.path.slice(0, file.path.lastIndexOf('/'))
      : '';
    if (dir) {
      lines.push(`mkdir -p "${dir}"`);
    }
    const content =
      file.path === 'README.md'
        ? generatePublicReadme(repoSlug)
        : file.path === 'Cargo.toml'
          ? file.content.replace('YOUR_USERNAME/mj-lang', repoSlug)
          : file.content;
    lines.push(`cat <<'__MJ_EOF__' > "${file.path}"`);
    lines.push(content.replace(/\n$/, ''));
    lines.push('__MJ_EOF__');
    lines.push('');
  }

  lines.push('echo "MJ v0.2.0 workspace created in ./mj-lang"');
  lines.push('echo "Next steps:"');
  lines.push('echo "  cd mj-lang && cargo test --workspace"');
  lines.push('echo "  git init -b main && git add . && git commit -m \\"Initial release: MJ v0.2.0\\""');
  return lines.join('\n');
}
