import { formatAst, Program } from './ast';
import { CompiledModule, compileToBytecode, disassembleModule } from './bytecode';
import { interpret, InterpretResult } from './interpreter';
import { lex } from './lexer';
import { parse } from './parser';
import { analyze, SemanticResult } from './semantic';
import { MjDiagnostic, Token } from './tokens';
import { runBytecodeVm, VmResult } from './vm';

export type ExecutionMode = 'interpreter' | 'vm';

export interface PipelineRunResult {
  mode: ExecutionMode;
  tokens: Token[];
  ast: Program | null;
  astText: string;
  semantic: SemanticResult | null;
  bytecode: CompiledModule | null;
  disassembly: string;
  interpreterResult: InterpretResult | null;
  vmResult: VmResult | null;
  stdout: string[];
  diagnostics: MjDiagnostic[];
  ok: boolean;
  elapsedMs: number;
}

export function runPipeline(source: string, mode: ExecutionMode): PipelineRunResult {
  const totalStart = performance.now();
  const diagnostics: MjDiagnostic[] = [];

  // 1. Lexer
  const lexRes = lex(source);
  diagnostics.push(...lexRes.errors);
  if (lexRes.errors.length > 0) {
    return {
      mode,
      tokens: lexRes.tokens,
      ast: null,
      astText: '',
      semantic: null,
      bytecode: null,
      disassembly: '',
      interpreterResult: null,
      vmResult: null,
      stdout: [],
      diagnostics,
      ok: false,
      elapsedMs: performance.now() - totalStart,
    };
  }

  // 2. Parser
  const parseRes = parse(lexRes.tokens);
  diagnostics.push(...parseRes.errors);
  const astText = formatAst(parseRes.program);
  if (parseRes.errors.length > 0) {
    return {
      mode,
      tokens: lexRes.tokens,
      ast: parseRes.program,
      astText,
      semantic: null,
      bytecode: null,
      disassembly: '',
      interpreterResult: null,
      vmResult: null,
      stdout: [],
      diagnostics,
      ok: false,
      elapsedMs: performance.now() - totalStart,
    };
  }

  // 3. Semantic Analysis
  const semantic = analyze(parseRes.program);
  diagnostics.push(...semantic.diagnostics);
  const hasSemanticError = semantic.diagnostics.some((d) => d.severity === 'error');

  // Always compile bytecode for inspection unless parse failed
  const bytecode = compileToBytecode(parseRes.program);
  const disassembly = disassembleModule(bytecode);

  if (hasSemanticError) {
    return {
      mode,
      tokens: lexRes.tokens,
      ast: parseRes.program,
      astText,
      semantic,
      bytecode,
      disassembly,
      interpreterResult: null,
      vmResult: null,
      stdout: [],
      diagnostics,
      ok: false,
      elapsedMs: performance.now() - totalStart,
    };
  }

  if (mode === 'interpreter') {
    const interpreterResult = interpret(parseRes.program);
    if (interpreterResult.error) diagnostics.push(interpreterResult.error);
    return {
      mode,
      tokens: lexRes.tokens,
      ast: parseRes.program,
      astText,
      semantic,
      bytecode,
      disassembly,
      interpreterResult,
      vmResult: null,
      stdout: interpreterResult.stdout,
      diagnostics,
      ok: interpreterResult.error === null,
      elapsedMs: performance.now() - totalStart,
    };
  } else {
    diagnostics.push(...bytecode.errors);
    if (bytecode.errors.length > 0) {
      return {
        mode,
        tokens: lexRes.tokens,
        ast: parseRes.program,
        astText,
        semantic,
        bytecode,
        disassembly,
        interpreterResult: null,
        vmResult: null,
        stdout: [],
        diagnostics,
        ok: false,
        elapsedMs: performance.now() - totalStart,
      };
    }
    const vmResult = runBytecodeVm(bytecode);
    if (vmResult.error) diagnostics.push(vmResult.error);
    return {
      mode,
      tokens: lexRes.tokens,
      ast: parseRes.program,
      astText,
      semantic,
      bytecode,
      disassembly,
      interpreterResult: null,
      vmResult,
      stdout: vmResult.stdout,
      diagnostics,
      ok: vmResult.error === null,
      elapsedMs: performance.now() - totalStart,
    };
  }
}

export * from './tokens';
export * from './lexer';
export * from './ast';
export * from './parser';
export * from './semantic';
export * from './values';
export * from './interpreter';
export * from './bytecode';
export * from './vm';
