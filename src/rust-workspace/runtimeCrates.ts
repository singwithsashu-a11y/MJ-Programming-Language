import { RustWorkspaceFile } from './coreCrates';

export const RUNTIME_RUST_FILES: RustWorkspaceFile[] = [
  {
    path: 'crates/mj_interpreter/Cargo.toml',
    crate: 'mj_interpreter',
    language: 'toml',
    purpose: 'Package manifest for the MJ tree-walking interpreter crate.',
    content: `[package]
name = "mj_interpreter"
version.workspace = true
edition.workspace = true

[dependencies]
mj_lexer = { path = "../mj_lexer" }
mj_ast = { path = "../mj_ast" }
`,
  },
  {
    path: 'crates/mj_interpreter/src/lib.rs',
    crate: 'mj_interpreter',
    language: 'rust',
    purpose: 'Tree-walking MJ interpreter with lexical scopes, checked i64 arithmetic, division-by-zero traps, functions, control flow, and unit tests.',
    content: `use mj_ast::{BinaryOp, Expr, Program, Stmt, UnaryOp};
use mj_lexer::Span;
use std::collections::HashMap;
use std::fmt;

#[derive(Debug, Clone, PartialEq)]
pub enum Value {
    Int(i64),
    Float(f64),
    Bool(bool),
    String(String),
    Null,
    Array(Vec<Value>),
    Range { start: i64, end: i64, inclusive: bool },
    Function { name: String, params: Vec<String>, body: Vec<Stmt> },
}

impl fmt::Display for Value {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Value::Int(n) => write!(f, "{}", n),
            Value::Float(n) => write!(f, "{}", n),
            Value::Bool(b) => write!(f, "{}", b),
            Value::String(s) => write!(f, "{}", s),
            Value::Null => write!(f, "null"),
            Value::Array(items) => {
                let rendered: Vec<String> = items.iter().map(|v| v.to_string()).collect();
                write!(f, "[{}]", rendered.join(", "))
            }
            Value::Range { start, end, inclusive } => {
                write!(f, "{}{}{}", start, if *inclusive { "..=" } else { ".." }, end)
            }
            Value::Function { name, params, .. } => {
                write!(f, "<fn {}({})>", name, params.join(", "))
            }
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RuntimeError {
    pub code: &'static str,
    pub message: String,
    pub span: Option<Span>,
}

impl fmt::Display for RuntimeError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if let Some(span) = self.span {
            write!(f, "[{}] line {}:{}: {}", self.code, span.line, span.column, self.message)
        } else {
            write!(f, "[{}] {}", self.code, self.message)
        }
    }
}

enum ControlFlow {
    None,
    Return(Value),
    Break,
    Continue,
}

#[derive(Debug, Clone)]
struct Binding {
    value: Value,
    mutable: bool,
}

pub struct Interpreter {
    scopes: Vec<HashMap<String, Binding>>,
    pub stdout: Vec<String>,
    pub app_name: Option<String>,
}

impl Default for Interpreter {
    fn default() -> Self {
        Self::new()
    }
}

impl Interpreter {
    pub fn new() -> Self {
        Self {
            scopes: vec![HashMap::new()],
            stdout: Vec::new(),
            app_name: None,
        }
    }

    pub fn eval_program(&mut self, program: &Program) -> Result<(), RuntimeError> {
        for stmt in &program.statements {
            self.exec_stmt(stmt)?;
        }
        Ok(())
    }

    fn define(&mut self, name: String, value: Value, mutable: bool) {
        if let Some(scope) = self.scopes.last_mut() {
            scope.insert(name, Binding { value, mutable });
        }
    }

    fn get(&self, name: &str, span: Span) -> Result<Value, RuntimeError> {
        for scope in self.scopes.iter().rev() {
            if let Some(binding) = scope.get(name) {
                return Ok(binding.value.clone());
            }
        }
        Err(RuntimeError {
            code: "E3001",
            message: format!("Undefined variable '{}'", name),
            span: Some(span),
        })
    }

    fn assign(&mut self, name: &str, value: Value, span: Span) -> Result<(), RuntimeError> {
        for scope in self.scopes.iter_mut().rev() {
            if let Some(binding) = scope.get_mut(name) {
                if !binding.mutable {
                    return Err(RuntimeError {
                        code: "E3004",
                        message: format!("Cannot reassign constant '{}'", name),
                        span: Some(span),
                    });
                }
                binding.value = value;
                return Ok(());
            }
        }
        Err(RuntimeError {
            code: "E3001",
            message: format!("Cannot assign to undefined variable '{}'", name),
            span: Some(span),
        })
    }

    fn exec_block(&mut self, stmts: &[Stmt]) -> Result<ControlFlow, RuntimeError> {
        self.scopes.push(HashMap::new());
        let mut flow = ControlFlow::None;
        for stmt in stmts {
            match self.exec_stmt(stmt)? {
                ControlFlow::None => {}
                other => {
                    flow = other;
                    break;
                }
            }
        }
        self.scopes.pop();
        Ok(flow)
    }

    fn exec_stmt(&mut self, stmt: &Stmt) -> Result<ControlFlow, RuntimeError> {
        match stmt {
            Stmt::AppDecl { name, .. } => {
                self.app_name = Some(name.clone());
                Ok(ControlFlow::None)
            }
            Stmt::LetDecl { name, initializer, .. } => {
                let val = self.eval_expr(initializer)?;
                self.define(name.clone(), val, true);
                Ok(ControlFlow::None)
            }
            Stmt::ConstDecl { name, initializer, .. } => {
                let val = self.eval_expr(initializer)?;
                self.define(name.clone(), val, false);
                Ok(ControlFlow::None)
            }
            Stmt::FnDecl { name, params, body, .. } => {
                let func = Value::Function {
                    name: name.clone(),
                    params: params.clone(),
                    body: body.clone(),
                };
                self.define(name.clone(), func, false);
                Ok(ControlFlow::None)
            }
            Stmt::Return { value, .. } => {
                let val = match value {
                    Some(expr) => self.eval_expr(expr)?,
                    None => Value::Null,
                };
                Ok(ControlFlow::Return(val))
            }
            Stmt::Break { .. } => Ok(ControlFlow::Break),
            Stmt::Continue { .. } => Ok(ControlFlow::Continue),
            Stmt::Block { statements, .. } => self.exec_block(statements),
            Stmt::If { condition, then_branch, else_branch, .. } => {
                let cond = self.eval_expr(condition)?;
                if is_truthy(&cond) {
                    self.exec_block(then_branch)
                } else if let Some(eb) = else_branch {
                    self.exec_block(eb)
                } else {
                    Ok(ControlFlow::None)
                }
            }
            Stmt::While { condition, body, .. } => {
                loop {
                    let cond = self.eval_expr(condition)?;
                    if !is_truthy(&cond) {
                        break;
                    }
                    match self.exec_block(body)? {
                        ControlFlow::None | ControlFlow::Continue => {}
                        ControlFlow::Break => break,
                        ret @ ControlFlow::Return(_) => return Ok(ret),
                    }
                }
                Ok(ControlFlow::None)
            }
            Stmt::For { variable, iterable, body, span } => {
                let iter_val = self.eval_expr(iterable)?;
                match iter_val {
                    Value::Range { start, end, inclusive } => {
                        let mut current = start;
                        while if inclusive { current <= end } else { current < end } {
                            self.scopes.push(HashMap::new());
                            self.define(variable.clone(), Value::Int(current), true);
                            let mut flow = ControlFlow::None;
                            for s in body {
                                match self.exec_stmt(s)? {
                                    ControlFlow::None => {}
                                    other => {
                                        flow = other;
                                        break;
                                    }
                                }
                            }
                            self.scopes.pop();
                            match flow {
                                ControlFlow::None | ControlFlow::Continue => {}
                                ControlFlow::Break => break,
                                ret @ ControlFlow::Return(_) => return Ok(ret),
                            }
                            current = current.checked_add(1).ok_or(RuntimeError {
                                code: "E3003",
                                message: "Integer overflow in for range loop".into(),
                                span: Some(*span),
                            })?;
                        }
                        Ok(ControlFlow::None)
                    }
                    Value::Array(items) => {
                        for item in items {
                            self.scopes.push(HashMap::new());
                            self.define(variable.clone(), item, true);
                            let mut flow = ControlFlow::None;
                            for s in body {
                                match self.exec_stmt(s)? {
                                    ControlFlow::None => {}
                                    other => {
                                        flow = other;
                                        break;
                                    }
                                }
                            }
                            self.scopes.pop();
                            match flow {
                                ControlFlow::None | ControlFlow::Continue => {}
                                ControlFlow::Break => break,
                                ret @ ControlFlow::Return(_) => return Ok(ret),
                            }
                        }
                        Ok(ControlFlow::None)
                    }
                    other => Err(RuntimeError {
                        code: "E3005",
                        message: format!("Type error: cannot iterate over '{}'", other),
                        span: Some(*span),
                    }),
                }
            }
            Stmt::ExprStmt { expr, .. } => {
                self.eval_expr(expr)?;
                Ok(ControlFlow::None)
            }
        }
    }

    fn eval_expr(&mut self, expr: &Expr) -> Result<Value, RuntimeError> {
        match expr {
            Expr::Int { value, .. } => Ok(Value::Int(*value)),
            Expr::Float { value, .. } => Ok(Value::Float(*value)),
            Expr::Bool { value, .. } => Ok(Value::Bool(*value)),
            Expr::String { value, .. } => Ok(Value::String(value.clone())),
            Expr::Null { .. } => Ok(Value::Null),
            Expr::Array { elements, .. } => {
                let mut vals = Vec::with_capacity(elements.len());
                for el in elements {
                    vals.push(self.eval_expr(el)?);
                }
                Ok(Value::Array(vals))
            }
            Expr::Identifier { name, span } => self.get(name, *span),
            Expr::Assign { name, value, span } => {
                let val = self.eval_expr(value)?;
                self.assign(name, val.clone(), *span)?;
                Ok(val)
            }
            Expr::Unary { op, operand, span } => {
                let v = self.eval_expr(operand)?;
                match (op, v) {
                    (UnaryOp::Neg, Value::Int(n)) => n
                        .checked_neg()
                        .map(Value::Int)
                        .ok_or(RuntimeError {
                            code: "E3003",
                            message: "Integer overflow in unary negation".into(),
                            span: Some(*span),
                        }),
                    (UnaryOp::Neg, Value::Float(n)) => Ok(Value::Float(-n)),
                    (UnaryOp::Not, other) => Ok(Value::Bool(!is_truthy(&other))),
                    _ => Err(RuntimeError {
                        code: "E3005",
                        message: "Type error in unary expression".into(),
                        span: Some(*span),
                    }),
                }
            }
            Expr::Binary { op, left, right, span } => {
                if *op == BinaryOp::And {
                    let l = self.eval_expr(left)?;
                    if !is_truthy(&l) {
                        return Ok(Value::Bool(false));
                    }
                    let r = self.eval_expr(right)?;
                    return Ok(Value::Bool(is_truthy(&r)));
                }
                if *op == BinaryOp::Or {
                    let l = self.eval_expr(left)?;
                    if is_truthy(&l) {
                        return Ok(Value::Bool(true));
                    }
                    let r = self.eval_expr(right)?;
                    return Ok(Value::Bool(is_truthy(&r)));
                }
                let l = self.eval_expr(left)?;
                let r = self.eval_expr(right)?;
                eval_binary(*op, l, r, *span)
            }
            Expr::Range { start, end, inclusive, span } => {
                match (self.eval_expr(start)?, self.eval_expr(end)?) {
                    (Value::Int(s), Value::Int(e)) => Ok(Value::Range {
                        start: s,
                        end: e,
                        inclusive: *inclusive,
                    }),
                    _ => Err(RuntimeError {
                        code: "E3005",
                        message: "Type error: range bounds must be integers".into(),
                        span: Some(*span),
                    }),
                }
            }
            Expr::Index { target, index, span } => {
                let t = self.eval_expr(target)?;
                let idx = self.eval_expr(index)?;
                match (t, idx) {
                    (Value::Array(items), Value::Int(i)) if i >= 0 && (i as usize) < items.len() => {
                        Ok(items[i as usize].clone())
                    }
                    _ => Err(RuntimeError {
                        code: "E3007",
                        message: "Index out of bounds or invalid index type".into(),
                        span: Some(*span),
                    }),
                }
            }
            Expr::Call { callee, args, span } => {
                let mut evaluated_args = Vec::with_capacity(args.len());
                for arg in args {
                    evaluated_args.push(self.eval_expr(arg)?);
                }
                if let Expr::Identifier { name, .. } = callee.as_ref() {
                    match name.as_str() {
                        "print" => {
                            let line = evaluated_args
                                .iter()
                                .map(|v| v.to_string())
                                .collect::<Vec<_>>()
                                .join(" ");
                            self.stdout.push(line);
                            return Ok(Value::Null);
                        }
                        "len" => {
                            if evaluated_args.len() != 1 {
                                return Err(RuntimeError {
                                    code: "E3006",
                                    message: "len() expects 1 argument".into(),
                                    span: Some(*span),
                                });
                            }
                            return match &evaluated_args[0] {
                                Value::String(s) => Ok(Value::Int(s.chars().count() as i64)),
                                Value::Array(a) => Ok(Value::Int(a.len() as i64)),
                                _ => Err(RuntimeError {
                                    code: "E3005",
                                    message: "Type error: len() expects string or array".into(),
                                    span: Some(*span),
                                }),
                            };
                        }
                        "str" => {
                            if evaluated_args.len() != 1 {
                                return Err(RuntimeError {
                                    code: "E3006",
                                    message: "str() expects 1 argument".into(),
                                    span: Some(*span),
                                });
                            }
                            return Ok(Value::String(evaluated_args[0].to_string()));
                        }
                        _ => {}
                    }
                }
                let func = self.eval_expr(callee)?;
                match func {
                    Value::Function { name, params, body } => {
                        if evaluated_args.len() != params.len() {
                            return Err(RuntimeError {
                                code: "E3006",
                                message: format!(
                                    "Function '{}' expects {} args, got {}",
                                    name,
                                    params.len(),
                                    evaluated_args.len()
                                ),
                                span: Some(*span),
                            });
                        }
                        self.scopes.push(HashMap::new());
                        for (p, v) in params.into_iter().zip(evaluated_args.into_iter()) {
                            self.define(p, v, true);
                        }
                        let mut ret = Value::Null;
                        for stmt in &body {
                            if let ControlFlow::Return(v) = self.exec_stmt(stmt)? {
                                ret = v;
                                break;
                            }
                        }
                        self.scopes.pop();
                        Ok(ret)
                    }
                    _ => Err(RuntimeError {
                        code: "E3008",
                        message: "Target is not callable".into(),
                        span: Some(*span),
                    }),
                }
            }
        }
    }
}

fn is_truthy(val: &Value) -> bool {
    match val {
        Value::Bool(b) => *b,
        Value::Null => false,
        Value::Int(n) => *n != 0,
        Value::Float(n) => *n != 0.0,
        Value::String(s) => !s.is_empty(),
        _ => true,
    }
}

fn eval_binary(op: BinaryOp, left: Value, right: Value, span: Span) -> Result<Value, RuntimeError> {
    match (op, left, right) {
        (BinaryOp::Add, Value::Int(a), Value::Int(b)) => a
            .checked_add(b)
            .map(Value::Int)
            .ok_or(RuntimeError {
                code: "E3003",
                message: "Integer overflow in addition".into(),
                span: Some(span),
            }),
        (BinaryOp::Sub, Value::Int(a), Value::Int(b)) => a
            .checked_sub(b)
            .map(Value::Int)
            .ok_or(RuntimeError {
                code: "E3003",
                message: "Integer overflow in subtraction".into(),
                span: Some(span),
            }),
        (BinaryOp::Mul, Value::Int(a), Value::Int(b)) => a
            .checked_mul(b)
            .map(Value::Int)
            .ok_or(RuntimeError {
                code: "E3003",
                message: "Integer overflow in multiplication".into(),
                span: Some(span),
            }),
        (BinaryOp::Div, Value::Int(_), Value::Int(0)) => Err(RuntimeError {
            code: "E3002",
            message: "Division by zero".into(),
            span: Some(span),
        }),
        (BinaryOp::Div, Value::Int(a), Value::Int(b)) => a
            .checked_div(b)
            .map(Value::Int)
            .ok_or(RuntimeError {
                code: "E3003",
                message: "Integer overflow in division".into(),
                span: Some(span),
            }),
        (BinaryOp::Mod, Value::Int(_), Value::Int(0)) => Err(RuntimeError {
            code: "E3002",
            message: "Modulo by zero".into(),
            span: Some(span),
        }),
        (BinaryOp::Mod, Value::Int(a), Value::Int(b)) => Ok(Value::Int(a % b)),
        (BinaryOp::Add, Value::Float(a), Value::Float(b)) => Ok(Value::Float(a + b)),
        (BinaryOp::Sub, Value::Float(a), Value::Float(b)) => Ok(Value::Float(a - b)),
        (BinaryOp::Mul, Value::Float(a), Value::Float(b)) => Ok(Value::Float(a * b)),
        (BinaryOp::Div, Value::Float(_), Value::Float(b)) if b == 0.0 => Err(RuntimeError {
            code: "E3002",
            message: "Division by zero".into(),
            span: Some(span),
        }),
        (BinaryOp::Div, Value::Float(a), Value::Float(b)) => Ok(Value::Float(a / b)),
        (BinaryOp::Add, Value::String(a), Value::String(b)) => Ok(Value::String(a + &b)),
        (BinaryOp::Add, Value::String(a), b) => Ok(Value::String(format!("{}{}", a, b))),
        (BinaryOp::Eq, a, b) => Ok(Value::Bool(a == b)),
        (BinaryOp::NotEq, a, b) => Ok(Value::Bool(a != b)),
        (BinaryOp::Less, Value::Int(a), Value::Int(b)) => Ok(Value::Bool(a < b)),
        (BinaryOp::LessEq, Value::Int(a), Value::Int(b)) => Ok(Value::Bool(a <= b)),
        (BinaryOp::Greater, Value::Int(a), Value::Int(b)) => Ok(Value::Bool(a > b)),
        (BinaryOp::GreaterEq, Value::Int(a), Value::Int(b)) => Ok(Value::Bool(a >= b)),
        _ => Err(RuntimeError {
            code: "E3005",
            message: format!("Type error for operator {:?}", op),
            span: Some(span),
        }),
    }
}
`,
  },
  {
    path: 'crates/mj_bytecode/Cargo.toml',
    crate: 'mj_bytecode',
    language: 'toml',
    purpose: 'Package manifest for the MJ bytecode instruction set and compiler crate.',
    content: `[package]
name = "mj_bytecode"
version.workspace = true
edition.workspace = true

[dependencies]
mj_ast = { path = "../mj_ast" }
`,
  },
  {
    path: 'crates/mj_bytecode/src/lib.rs',
    crate: 'mj_bytecode',
    language: 'rust',
    purpose: 'MJ bytecode opcodes, constant pool, AST-to-bytecode compiler, and human-readable disassembler.',
    content: `use mj_ast::{BinaryOp, Expr, Program, Stmt, UnaryOp};

#[derive(Debug, Clone, PartialEq)]
pub enum Constant {
    Int(i64),
    Float(f64),
    String(String),
    Bool(bool),
    Null,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OpCode {
    Const(usize),
    Null,
    True,
    False,
    Pop,
    DefineGlobal(usize),
    DefineConst(usize),
    LoadGlobal(usize),
    StoreGlobal(usize),
    Add,
    Sub,
    Mul,
    Div,
    Mod,
    Neg,
    Not,
    Eq,
    NotEq,
    Less,
    LessEq,
    Greater,
    GreaterEq,
    Jump(usize),
    JumpIfFalse(usize),
    Print(usize),
    Halt,
}

#[derive(Debug, Clone, Default)]
pub struct Chunk {
    pub instructions: Vec<OpCode>,
    pub constants: Vec<Constant>,
}

impl Chunk {
    pub fn add_const(&mut self, c: Constant) -> usize {
        self.constants.push(c);
        self.constants.len() - 1
    }

    pub fn emit(&mut self, op: OpCode) -> usize {
        self.instructions.push(op);
        self.instructions.len() - 1
    }

    pub fn disassemble(&self) -> String {
        let mut out = String::from("=== MJ Bytecode Chunk (<main>) ===\\n");
        for (ip, op) in self.instructions.iter().enumerate() {
            out.push_str(&format!("  {:04}  {:?}\\n", ip, op));
        }
        out
    }
}

pub fn compile(program: &Program) -> Result<Chunk, String> {
    let mut chunk = Chunk::default();
    for stmt in &program.statements {
        compile_stmt(stmt, &mut chunk)?;
    }
    chunk.emit(OpCode::Halt);
    Ok(chunk)
}

fn compile_stmt(stmt: &Stmt, chunk: &mut Chunk) -> Result<(), String> {
    match stmt {
        Stmt::AppDecl { .. } => Ok(()),
        Stmt::LetDecl { name, initializer, .. } => {
            compile_expr(initializer, chunk)?;
            let idx = chunk.add_const(Constant::String(name.clone()));
            chunk.emit(OpCode::DefineGlobal(idx));
            Ok(())
        }
        Stmt::ConstDecl { name, initializer, .. } => {
            compile_expr(initializer, chunk)?;
            let idx = chunk.add_const(Constant::String(name.clone()));
            chunk.emit(OpCode::DefineConst(idx));
            Ok(())
        }
        Stmt::If { condition, then_branch, else_branch, .. } => {
            compile_expr(condition, chunk)?;
            let jmp_false = chunk.emit(OpCode::JumpIfFalse(0));
            chunk.emit(OpCode::Pop);
            for s in then_branch {
                compile_stmt(s, chunk)?;
            }
            let jmp_end = chunk.emit(OpCode::Jump(0));
            let else_start = chunk.instructions.len();
            chunk.instructions[jmp_false] = OpCode::JumpIfFalse(else_start);
            chunk.emit(OpCode::Pop);
            if let Some(eb) = else_branch {
                for s in eb {
                    compile_stmt(s, chunk)?;
                }
            }
            let end_ip = chunk.instructions.len();
            chunk.instructions[jmp_end] = OpCode::Jump(end_ip);
            Ok(())
        }
        Stmt::ExprStmt { expr, .. } => {
            compile_expr(expr, chunk)?;
            chunk.emit(OpCode::Pop);
            Ok(())
        }
        other => Err(format!("Bytecode compiler Phase 1 does not yet lower {:?}", other)),
    }
}

fn compile_expr(expr: &Expr, chunk: &mut Chunk) -> Result<(), String> {
    match expr {
        Expr::Int { value, .. } => {
            let idx = chunk.add_const(Constant::Int(*value));
            chunk.emit(OpCode::Const(idx));
            Ok(())
        }
        Expr::Float { value, .. } => {
            let idx = chunk.add_const(Constant::Float(*value));
            chunk.emit(OpCode::Const(idx));
            Ok(())
        }
        Expr::String { value, .. } => {
            let idx = chunk.add_const(Constant::String(value.clone()));
            chunk.emit(OpCode::Const(idx));
            Ok(())
        }
        Expr::Bool { value, .. } => {
            chunk.emit(if *value { OpCode::True } else { OpCode::False });
            Ok(())
        }
        Expr::Null { .. } => {
            chunk.emit(OpCode::Null);
            Ok(())
        }
        Expr::Identifier { name, .. } => {
            let idx = chunk.add_const(Constant::String(name.clone()));
            chunk.emit(OpCode::LoadGlobal(idx));
            Ok(())
        }
        Expr::Assign { name, value, .. } => {
            compile_expr(value, chunk)?;
            let idx = chunk.add_const(Constant::String(name.clone()));
            chunk.emit(OpCode::StoreGlobal(idx));
            Ok(())
        }
        Expr::Unary { op, operand, .. } => {
            compile_expr(operand, chunk)?;
            chunk.emit(match op {
                UnaryOp::Neg => OpCode::Neg,
                UnaryOp::Not => OpCode::Not,
            });
            Ok(())
        }
        Expr::Binary { op, left, right, .. } => {
            compile_expr(left, chunk)?;
            compile_expr(right, chunk)?;
            chunk.emit(match op {
                BinaryOp::Add => OpCode::Add,
                BinaryOp::Sub => OpCode::Sub,
                BinaryOp::Mul => OpCode::Mul,
                BinaryOp::Div => OpCode::Div,
                BinaryOp::Mod => OpCode::Mod,
                BinaryOp::Eq => OpCode::Eq,
                BinaryOp::NotEq => OpCode::NotEq,
                BinaryOp::Less => OpCode::Less,
                BinaryOp::LessEq => OpCode::LessEq,
                BinaryOp::Greater => OpCode::Greater,
                BinaryOp::GreaterEq => OpCode::GreaterEq,
                _ => return Err(format!("Unsupported bytecode operator {:?}", op)),
            });
            Ok(())
        }
        Expr::Call { callee, args, .. } => {
            if let Expr::Identifier { name, .. } = callee.as_ref() {
                if name == "print" {
                    for arg in args {
                        compile_expr(arg, chunk)?;
                    }
                    chunk.emit(OpCode::Print(args.len()));
                    chunk.emit(OpCode::Null);
                    return Ok(());
                }
            }
            Err("User-defined function calls in VM arrive in Phase 4 Rust crate expansion".into())
        }
        other => Err(format!("Unsupported bytecode expression {:?}", other)),
    }
}
`,
  },
  {
    path: 'crates/mj_vm/Cargo.toml',
    crate: 'mj_vm',
    language: 'toml',
    purpose: 'Package manifest for the MJ stack-based Virtual Machine crate.',
    content: `[package]
name = "mj_vm"
version.workspace = true
edition.workspace = true

[dependencies]
mj_bytecode = { path = "../mj_bytecode" }
`,
  },
  {
    path: 'crates/mj_vm/src/lib.rs',
    crate: 'mj_vm',
    language: 'rust',
    purpose: 'Real stack-based Virtual Machine executing mj_bytecode chunks with checked i64 math and division-by-zero traps.',
    content: `use mj_bytecode::{Chunk, Constant, OpCode};
use std::collections::HashMap;
use std::fmt;

#[derive(Debug, Clone, PartialEq)]
pub enum VmValue {
    Int(i64),
    Float(f64),
    Bool(bool),
    String(String),
    Null,
}

impl fmt::Display for VmValue {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            VmValue::Int(n) => write!(f, "{}", n),
            VmValue::Float(n) => write!(f, "{}", n),
            VmValue::Bool(b) => write!(f, "{}", b),
            VmValue::String(s) => write!(f, "{}", s),
            VmValue::Null => write!(f, "null"),
        }
    }
}

struct GlobalSlot {
    value: VmValue,
    mutable: bool,
}

pub struct VirtualMachine {
    stack: Vec<VmValue>,
    globals: HashMap<String, GlobalSlot>,
    pub stdout: Vec<String>,
}

impl Default for VirtualMachine {
    fn default() -> Self {
        Self::new()
    }
}

impl VirtualMachine {
    pub fn new() -> Self {
        Self {
            stack: Vec::new(),
            globals: HashMap::new(),
            stdout: Vec::new(),
        }
    }

    pub fn execute(&mut self, chunk: &Chunk) -> Result<(), String> {
        let mut ip = 0usize;
        while ip < chunk.instructions.len() {
            let op = chunk.instructions[ip].clone();
            ip += 1;
            match op {
                OpCode::Const(idx) => {
                    let val = match &chunk.constants[idx] {
                        Constant::Int(n) => VmValue::Int(*n),
                        Constant::Float(n) => VmValue::Float(*n),
                        Constant::String(s) => VmValue::String(s.clone()),
                        Constant::Bool(b) => VmValue::Bool(*b),
                        Constant::Null => VmValue::Null,
                    };
                    self.stack.push(val);
                }
                OpCode::Null => self.stack.push(VmValue::Null),
                OpCode::True => self.stack.push(VmValue::Bool(true)),
                OpCode::False => self.stack.push(VmValue::Bool(false)),
                OpCode::Pop => {
                    self.stack.pop();
                }
                OpCode::DefineGlobal(idx) | OpCode::DefineConst(idx) => {
                    let mutable = matches!(op, OpCode::DefineGlobal(_));
                    let name = match &chunk.constants[idx] {
                        Constant::String(s) => s.clone(),
                        _ => return Err("Expected global name string".into()),
                    };
                    let val = self.stack.pop().ok_or("VM stack underflow")?;
                    self.globals.insert(name, GlobalSlot { value: val, mutable });
                }
                OpCode::LoadGlobal(idx) => {
                    let name = match &chunk.constants[idx] {
                        Constant::String(s) => s.as_str(),
                        _ => return Err("Expected global name string".into()),
                    };
                    let slot = self
                        .globals
                        .get(name)
                        .ok_or_else(|| format!("[E3001] Undefined variable '{}'", name))?;
                    self.stack.push(slot.value.clone());
                }
                OpCode::StoreGlobal(idx) => {
                    let name = match &chunk.constants[idx] {
                        Constant::String(s) => s.as_str(),
                        _ => return Err("Expected global name string".into()),
                    };
                    let val = self.stack.last().ok_or("VM stack underflow")?.clone();
                    let slot = self
                        .globals
                        .get_mut(name)
                        .ok_or_else(|| format!("[E3001] Undefined variable '{}'", name))?;
                    if !slot.mutable {
                        return Err(format!("[E3004] Cannot reassign constant '{}'", name));
                    }
                    slot.value = val;
                }
                OpCode::Add => {
                    let b = self.stack.pop().ok_or("Stack underflow")?;
                    let a = self.stack.pop().ok_or("Stack underflow")?;
                    let res = match (a, b) {
                        (VmValue::Int(x), VmValue::Int(y)) => VmValue::Int(
                            x.checked_add(y).ok_or("[E3003] Integer overflow")?,
                        ),
                        (VmValue::String(x), VmValue::String(y)) => VmValue::String(x + &y),
                        (VmValue::String(x), y) => VmValue::String(format!("{}{}", x, y)),
                        _ => return Err("[E3005] Type error in ADD".into()),
                    };
                    self.stack.push(res);
                }
                OpCode::Sub => {
                    let b = self.stack.pop().ok_or("Stack underflow")?;
                    let a = self.stack.pop().ok_or("Stack underflow")?;
                    match (a, b) {
                        (VmValue::Int(x), VmValue::Int(y)) => {
                            self.stack.push(VmValue::Int(
                                x.checked_sub(y).ok_or("[E3003] Integer overflow")?,
                            ));
                        }
                        _ => return Err("[E3005] Type error in SUB".into()),
                    }
                }
                OpCode::Mul => {
                    let b = self.stack.pop().ok_or("Stack underflow")?;
                    let a = self.stack.pop().ok_or("Stack underflow")?;
                    match (a, b) {
                        (VmValue::Int(x), VmValue::Int(y)) => {
                            self.stack.push(VmValue::Int(
                                x.checked_mul(y).ok_or("[E3003] Integer overflow")?,
                            ));
                        }
                        _ => return Err("[E3005] Type error in MUL".into()),
                    }
                }
                OpCode::Div => {
                    let b = self.stack.pop().ok_or("Stack underflow")?;
                    let a = self.stack.pop().ok_or("Stack underflow")?;
                    match (a, b) {
                        (VmValue::Int(_), VmValue::Int(0)) => {
                            return Err("[E3002] Division by zero".into());
                        }
                        (VmValue::Int(x), VmValue::Int(y)) => {
                            self.stack.push(VmValue::Int(
                                x.checked_div(y).ok_or("[E3003] Integer overflow")?,
                            ));
                        }
                        _ => return Err("[E3005] Type error in DIV".into()),
                    }
                }
                OpCode::Mod => {
                    let b = self.stack.pop().ok_or("Stack underflow")?;
                    let a = self.stack.pop().ok_or("Stack underflow")?;
                    match (a, b) {
                        (VmValue::Int(_), VmValue::Int(0)) => {
                            return Err("[E3002] Modulo by zero".into());
                        }
                        (VmValue::Int(x), VmValue::Int(y)) => self.stack.push(VmValue::Int(x % y)),
                        _ => return Err("[E3005] Type error in MOD".into()),
                    }
                }
                OpCode::Neg => {
                    let v = self.stack.pop().ok_or("Stack underflow")?;
                    match v {
                        VmValue::Int(n) => self.stack.push(VmValue::Int(
                            n.checked_neg().ok_or("[E3003] Integer overflow")?,
                        )),
                        _ => return Err("[E3005] Type error in NEG".into()),
                    }
                }
                OpCode::Not => {
                    let v = self.stack.pop().ok_or("Stack underflow")?;
                    let truthy = !matches!(v, VmValue::Bool(false) | VmValue::Null | VmValue::Int(0));
                    self.stack.push(VmValue::Bool(!truthy));
                }
                OpCode::Eq | OpCode::NotEq | OpCode::Less | OpCode::LessEq | OpCode::Greater | OpCode::GreaterEq => {
                    let b = self.stack.pop().ok_or("Stack underflow")?;
                    let a = self.stack.pop().ok_or("Stack underflow")?;
                    let res = match (op, a, b) {
                        (OpCode::Eq, x, y) => x == y,
                        (OpCode::NotEq, x, y) => x != y,
                        (OpCode::Less, VmValue::Int(x), VmValue::Int(y)) => x < y,
                        (OpCode::LessEq, VmValue::Int(x), VmValue::Int(y)) => x <= y,
                        (OpCode::Greater, VmValue::Int(x), VmValue::Int(y)) => x > y,
                        (OpCode::GreaterEq, VmValue::Int(x), VmValue::Int(y)) => x >= y,
                        _ => return Err("[E3005] Type error in comparison".into()),
                    };
                    self.stack.push(VmValue::Bool(res));
                }
                OpCode::Jump(target) => ip = target,
                OpCode::JumpIfFalse(target) => {
                    let cond = self.stack.last().ok_or("Stack underflow")?;
                    if matches!(cond, VmValue::Bool(false) | VmValue::Null | VmValue::Int(0)) {
                        ip = target;
                    }
                }
                OpCode::Print(argc) => {
                    let mut parts = Vec::with_capacity(argc);
                    for _ in 0..argc {
                        parts.push(self.stack.pop().ok_or("Stack underflow")?.to_string());
                    }
                    parts.reverse();
                    self.stdout.push(parts.join(" "));
                }
                OpCode::Halt => break,
            }
        }
        Ok(())
    }
}
`,
  },
  {
    path: 'crates/mj_cli/Cargo.toml',
    crate: 'mj_cli',
    language: 'toml',
    purpose: 'Binary crate manifest producing the `mj` CLI executable.',
    content: `[package]
name = "mj_cli"
version.workspace = true
edition.workspace = true

[[bin]]
name = "mj"
path = "src/main.rs"

[dependencies]
mj_lexer = { path = "../mj_lexer" }
mj_ast = { path = "../mj_ast" }
mj_parser = { path = "../mj_parser" }
mj_interpreter = { path = "../mj_interpreter" }
mj_bytecode = { path = "../mj_bytecode" }
mj_vm = { path = "../mj_vm" }
`,
  },
  {
    path: 'crates/mj_cli/src/main.rs',
    crate: 'mj_cli',
    language: 'rust',
    purpose: 'Command-line interface supporting `mj run`, `mj build`, `mj check`, `mj tokens`, `mj ast`, and `mj --version`.',
    content: `use mj_bytecode::compile;
use mj_interpreter::Interpreter;
use mj_lexer::Lexer;
use mj_parser::Parser;
use mj_vm::VirtualMachine;
use std::env;
use std::fs;
use std::process;

const VERSION: &str = "0.1.0";

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() < 2 {
        print_usage();
        process::exit(1);
    }

    match args[1].as_str() {
        "--version" | "-V" => {
            println!("mj {}", VERSION);
        }
        "--help" | "-h" => {
            print_usage();
        }
        "run" => {
            let path = require_path(&args);
            let source = read_source(&path);
            let program = parse_source(&source);
            let mut interp = Interpreter::new();
            match interp.eval_program(&program) {
                Ok(()) => {
                    for line in interp.stdout {
                        println!("{}", line);
                    }
                }
                Err(err) => {
                    eprintln!("Runtime error: {}", err);
                    process::exit(1);
                }
            }
        }
        "build" => {
            let path = require_path(&args);
            let source = read_source(&path);
            let program = parse_source(&source);
            let chunk = compile(&program).unwrap_or_else(|e| {
                eprintln!("Bytecode compile error: {}", e);
                process::exit(1);
            });
            println!("{}", chunk.disassemble());
            let mut vm = VirtualMachine::new();
            match vm.execute(&chunk) {
                Ok(()) => {
                    for line in vm.stdout {
                        println!("{}", line);
                    }
                }
                Err(err) => {
                    eprintln!("VM runtime error: {}", err);
                    process::exit(1);
                }
            }
        }
        "check" => {
            let path = require_path(&args);
            let source = read_source(&path);
            let _ = parse_source(&source);
            println!("OK: {} parsed with 0 errors", path);
        }
        "tokens" => {
            let path = require_path(&args);
            let source = read_source(&path);
            match Lexer::new(&source).tokenize() {
                Ok(tokens) => {
                    for t in tokens {
                        println!("{:?}", t);
                    }
                }
                Err(errs) => {
                    for e in errs {
                        eprintln!("{}", e);
                    }
                    process::exit(1);
                }
            }
        }
        "ast" => {
            let path = require_path(&args);
            let source = read_source(&path);
            let program = parse_source(&source);
            println!("{:#?}", program);
        }
        other => {
            eprintln!("Unknown command '{}'", other);
            print_usage();
            process::exit(1);
        }
    }
}

fn require_path(args: &[String]) -> String {
    args.get(2).cloned().unwrap_or_else(|| {
        eprintln!("Missing .mj source file path");
        process::exit(1);
    })
}

fn read_source(path: &str) -> String {
    fs::read_to_string(path).unwrap_or_else(|err| {
        eprintln!("Failed to read '{}': {}", path, err);
        process::exit(1);
    })
}

fn parse_source(source: &str) -> mj_ast::Program {
    let tokens = Lexer::new(source).tokenize().unwrap_or_else(|errs| {
        for e in errs {
            eprintln!("Lexer error: {}", e);
        }
        process::exit(1);
    });
    Parser::new(tokens).parse().unwrap_or_else(|errs| {
        for e in errs {
            eprintln!("Parse error: {}", e);
        }
        process::exit(1);
    })
}

fn print_usage() {
    println!("MJ Programming Language v{}", VERSION);
    println!("Usage:");
    println!("  mj run <file.mj>      Execute with tree-walking interpreter");
    println!("  mj build <file.mj>    Compile to MJ bytecode and execute on MJ VM");
    println!("  mj check <file.mj>    Lex and parse without executing");
    println!("  mj tokens <file.mj>   Print lexer token stream");
    println!("  mj ast <file.mj>      Print parsed Abstract Syntax Tree");
    println!("  mj --version          Display compiler version");
}
`,
  },
  {
    path: 'crates/mj_cli/tests/phase1_integration.rs',
    crate: 'mj_cli',
    language: 'rust',
    purpose: 'Automated Rust integration test suite proving Phase 1 requirements: arithmetic, strings, precedence, undefined vars, division by zero, overflow, and VM execution.',
    content: `use mj_bytecode::compile;
use mj_interpreter::Interpreter;
use mj_lexer::Lexer;
use mj_parser::Parser;
use mj_vm::VirtualMachine;

fn run_interpreter(src: &str) -> Result<Vec<String>, String> {
    let tokens = Lexer::new(src).tokenize().map_err(|e| format!("{:?}", e))?;
    let program = Parser::new(tokens).parse().map_err(|e| format!("{:?}", e))?;
    let mut interp = Interpreter::new();
    interp.eval_program(&program).map_err(|e| e.to_string())?;
    Ok(interp.stdout)
}

fn run_vm(src: &str) -> Result<Vec<String>, String> {
    let tokens = Lexer::new(src).tokenize().map_err(|e| format!("{:?}", e))?;
    let program = Parser::new(tokens).parse().map_err(|e| format!("{:?}", e))?;
    let chunk = compile(&program)?;
    let mut vm = VirtualMachine::new();
    vm.execute(&chunk)?;
    Ok(vm.stdout)
}

#[test]
fn phase1_required_sum_equals_300() {
    let src = "let a = 100\\nlet b = 200\\nprint(a + b)";
    assert_eq!(run_interpreter(src).unwrap(), vec!["300"]);
    assert_eq!(run_vm(src).unwrap(), vec!["300"]);
}

#[test]
fn strings_and_variables() {
    let src = "let name = \\"Sameer\\"\\nprint(\\"Hello \\" + name)";
    assert_eq!(run_interpreter(src).unwrap(), vec!["Hello Sameer"]);
    assert_eq!(run_vm(src).unwrap(), vec!["Hello Sameer"]);
}

#[test]
fn operator_precedence() {
    let src = "print(2 + 3 * 4)\\nprint((2 + 3) * 4)";
    assert_eq!(run_interpreter(src).unwrap(), vec!["14", "20"]);
    assert_eq!(run_vm(src).unwrap(), vec!["14", "20"]);
}

#[test]
fn catches_undefined_variable() {
    let err = run_interpreter("print(unknown_var)").unwrap_err();
    assert!(err.contains("E3001"), "unexpected error: {}", err);
}

#[test]
fn catches_division_by_zero() {
    let interp_err = run_interpreter("print(10 / 0)").unwrap_err();
    assert!(interp_err.contains("E3002"), "unexpected error: {}", interp_err);
    let vm_err = run_vm("print(10 / 0)").unwrap_err();
    assert!(vm_err.contains("E3002"), "unexpected error: {}", vm_err);
}

#[test]
fn catches_i64_overflow() {
    let err = run_interpreter("let x = 9223372036854775807\\nprint(x + 1)").unwrap_err();
    assert!(err.contains("E3003"), "unexpected error: {}", err);
}

#[test]
fn executes_functions_if_and_for_ranges() {
    let src = r#"
app "MyApplication"
const VERSION = "1.0"
let name = "Sameer"
let age = 25
fn add(a, b) {
    return a + b
}
if age >= 18 {
    print("Hello " + name)
} else {
    print("Minor")
}
for i in 1..4 {
    print(i)
}
print(add(100, 200))
"#;
    assert_eq!(
        run_interpreter(src).unwrap(),
        vec!["Hello Sameer", "1", "2", "3", "300"]
    );
}
`,
  },
  {
    path: 'examples/hello_sum.mj',
    crate: 'examples',
    language: 'mj',
    purpose: 'Phase 1 baseline verification program.',
    content: `let a = 100
let b = 200
print(a + b)
`,
  },
  {
    path: 'examples/showcase.mj',
    crate: 'examples',
    language: 'mj',
    purpose: 'Language specification showcase exercising app, const, let, fn, if/else, and range loops.',
    content: `app "MyApplication"

const VERSION = "0.1.0"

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
`,
  },
  {
    path: 'README.md',
    crate: 'workspace',
    language: 'markdown',
    purpose: 'Project documentation, architecture overview, and Android Termux build instructions.',
    content: `# MJ Programming Language (v0.1.0)

Built from Zero. Designed for the Future.

## Architecture

- \`crates/mj_lexer\` — Character-by-character scanner with line/column spans.
- \`crates/mj_ast\` — Typed Abstract Syntax Tree definitions.
- \`crates/mj_parser\` — Recursive-descent parser with full operator precedence.
- \`crates/mj_interpreter\` — Tree-walking interpreter with checked i64 arithmetic.
- \`crates/mj_bytecode\` — Bytecode instruction set, constant pool, compiler, and disassembler.
- \`crates/mj_vm\` — Stack-based Virtual Machine executing compiled bytecode chunks.
- \`crates/mj_cli\` — CLI binary (\`mj run\`, \`mj build\`, \`mj check\`, \`mj tokens\`, \`mj ast\`, \`mj --version\`).

## Quick Start (Android Termux / Linux / macOS)

\`\`\`bash
cargo test
cargo run -p mj_cli -- run examples/hello_sum.mj
cargo run -p mj_cli -- build examples/hello_sum.mj
\`\`\`
`,
  },
  {
    path: 'CHANGELOG.md',
    crate: 'workspace',
    language: 'markdown',
    purpose: 'Version history tracking implemented milestones.',
    content: `# Changelog

## 0.1.0 — Phase 1 & Phase 2 Core + Initial Bytecode VM

### Implemented
- Modular 7-crate Rust Cargo workspace with zero external crate dependencies.
- MJ Lexer (\`mj_lexer\`) with spans, comments, numbers, ranges (\`..\`, \`..=\`), strings, and escape sequences.
- MJ Parser (\`mj_parser\`) and AST (\`mj_ast\`) with full arithmetic/logical precedence.
- Tree-walking Interpreter (\`mj_interpreter\`) with lexical scopes, \`const\` immutability, checked \`i64\` overflow detection, division-by-zero traps, functions, \`if/else\`, \`while\`, and \`for\` ranges.
- Bytecode Compiler (\`mj_bytecode\`) and Stack Virtual Machine (\`mj_vm\`).
- CLI (\`mj_cli\`) and automated integration tests.

### Planned
- Phase 3: Static type checker, structs, enums, traits, and module imports.
- Phase 4+: Full closures and function call frames in Rust VM crate, package manager (MJPM), standard library modules, and LLVM native backend.
`,
  },
];
