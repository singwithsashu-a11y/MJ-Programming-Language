import { CORE_RUST_FILES, RustWorkspaceFile } from './coreCrates';
import { RUNTIME_RUST_FILES } from './runtimeCrates';

export type { RustWorkspaceFile };

export const RUST_WORKSPACE_FILES: RustWorkspaceFile[] = [
  ...CORE_RUST_FILES,
  ...RUNTIME_RUST_FILES,
];

export function buildTermuxBootstrapScript(): string {
  const lines: string[] = [
    '#!/data/data/com.termux/files/usr/bin/bash',
    '# MJ v0.1.0 Complete Rust Workspace Bootstrap Script',
    '# Compatible with Android Termux, Linux, and macOS.',
    'set -euo pipefail',
    '',
    'ROOT_DIR="MJ"',
    'echo "Creating MJ v0.1.0 Rust workspace in ./${ROOT_DIR}..."',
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
    lines.push(`cat <<'__MJ_EOF__' > "${file.path}"`);
    lines.push(file.content.replace(/\n$/, ''));
    lines.push('__MJ_EOF__');
    lines.push('');
  }

  lines.push('echo "Workspace created successfully."');
  lines.push('echo "Run: cd MJ && cargo test && cargo run -p mj_cli -- run examples/hello_sum.mj"');
  return lines.join('\n');
}
