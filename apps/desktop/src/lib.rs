use std::collections::HashMap;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Instant;

use serde::Serialize;

const ALLOWED_SUBCOMMANDS: &[&str] = &[
  "status",
  "diff",
  "add",
  "restore",
  "reset",
  "commit",
  "branch",
  "switch",
  "checkout",
  "merge",
  "rebase",
  "cherry-pick",
  "revert",
  "stash",
  "tag",
  "log",
  "show",
  "blame",
  "reflog",
  "rev-parse",
  "remote",
  "fetch",
  "pull",
  "push",
  "init",
  "clone",
  "rm",
  "apply",
  "config",
  "ls-files",
  "version",
  "check-ignore",
];

const FORBIDDEN_FLAGS: &[&str] = &[
  "--exec-path",
  "--git-dir",
  "--work-tree",
  "--upload-pack",
  "--receive-pack",
  "--config-env",
  "--ext-diff",
  "--pager",
  "--super-prefix",
];

const READ_ONLY_SUBCOMMANDS: &[&str] = &[
  "status",
  "diff",
  "log",
  "show",
  "blame",
  "reflog",
  "rev-parse",
  "remote",
  "ls-files",
  "version",
  "check-ignore",
];

#[derive(Debug, Serialize)]
pub struct GitExecResponse {
  pub stdout: String,
  pub stderr: String,
  pub exit_code: i32,
  pub duration_ms: u64,
}

fn repo_locks() -> &'static Mutex<HashMap<PathBuf, Arc<Mutex<()>>>> {
  static LOCKS: OnceLock<Mutex<HashMap<PathBuf, Arc<Mutex<()>>>>> = OnceLock::new();
  LOCKS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn lock_for_repo(canon: &Path) -> Arc<Mutex<()>> {
  let mut map = repo_locks().lock().unwrap_or_else(|e| e.into_inner());
  map
    .entry(canon.to_path_buf())
    .or_insert_with(|| Arc::new(Mutex::new(())))
    .clone()
}

fn validate_git_args(args: &[String]) -> Result<bool, String> {
  if args.is_empty() {
    return Err("Git arguments cannot be empty.".into());
  }
  for arg in args {
    if arg.contains('\0') {
      return Err("Git arguments must not contain null bytes.".into());
    }
  }

  let mut subcmd_idx = 0;
  while subcmd_idx < args.len() && args[subcmd_idx] == "--no-pager" {
    subcmd_idx += 1;
  }
  let subcmd = args
    .get(subcmd_idx)
    .map(|s| s.as_str())
    .ok_or_else(|| "Missing git subcommand.".to_string())?;

  if !ALLOWED_SUBCOMMANDS.contains(&subcmd) {
    return Err(format!("Disallowed git subcommand: {subcmd}"));
  }

  for (idx, token) in args.iter().enumerate() {
    if token == "--" {
      break;
    }
    if FORBIDDEN_FLAGS.contains(&token.as_str()) {
      return Err(format!("Disallowed git flag: {token}"));
    }
    if let Some((flag, _)) = token.split_once('=') {
      if FORBIDDEN_FLAGS.contains(&flag) {
        return Err(format!("Disallowed git flag: {flag}"));
      }
    }
    if idx < subcmd_idx && (token == "-c" || token.starts_with("-c")) {
      return Err("Disallowed git config override flag (-c).".into());
    }
  }

  let is_read = READ_ONLY_SUBCOMMANDS.contains(&subcmd);
  Ok(is_read)
}

fn execute_git(
  cwd: &str,
  args: &[String],
  stdin: Option<&str>,
  optional_locks: bool,
) -> Result<GitExecResponse, String> {
  let is_read = validate_git_args(args)?;
  let dir = Path::new(cwd);
  if !dir.is_dir() {
    return Err(format!("Repository directory does not exist: {cwd}"));
  }
  let canon = dir.canonicalize().map_err(|e| format!("Invalid cwd: {e}"))?;

  let _guard = if !is_read {
    Some(lock_for_repo(&canon))
  } else {
    None
  };
  let _locked = _guard
    .as_ref()
    .map(|m| m.lock().unwrap_or_else(|e| e.into_inner()));

  let started = Instant::now();
  let mut cmd = Command::new("git");
  cmd
    .current_dir(&canon)
    .args(args)
    .env("GIT_TERMINAL_PROMPT", "0")
    .env("GIT_PAGER", "cat")
    .env("LC_ALL", "C")
    .stdout(Stdio::piped())
    .stderr(Stdio::piped());

  if optional_locks {
    cmd.env("GIT_OPTIONAL_LOCKS", "0");
  }
  if stdin.is_some() {
    cmd.stdin(Stdio::piped());
  } else {
    cmd.stdin(Stdio::null());
  }

  let mut child = cmd
    .spawn()
    .map_err(|e| format!("Failed to spawn git binary: {e}"))?;

  if let Some(input) = stdin {
    if let Some(mut child_stdin) = child.stdin.take() {
      child_stdin
        .write_all(input.as_bytes())
        .map_err(|e| format!("Failed to write stdin to git: {e}"))?;
    }
  }

  let output = child
    .wait_with_output()
    .map_err(|e| format!("Failed waiting for git process: {e}"))?;

  Ok(GitExecResponse {
    stdout: String::from_utf8_lossy(&output.stdout).into_owned(),
    stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
    exit_code: output.status.code().unwrap_or(-1),
    duration_ms: started.elapsed().as_millis() as u64,
  })
}

/// Moves a file or folder to the system Trash / Recycle Bin instead of permanent deletion.
#[tauri::command]
fn move_to_trash(path: String) -> Result<(), String> {
  trash::delete(&path).map_err(|e| e.to_string())
}

/// Executes an allow-listed non-interactive `git` command scoped to `cwd`.
#[tauri::command]
fn git_exec(
  cwd: String,
  args: Vec<String>,
  stdin: Option<String>,
  optional_locks: bool,
) -> Result<GitExecResponse, String> {
  execute_git(&cwd, &args, stdin.as_deref(), optional_locks)
}

/// Opens a native OS terminal in the validated repository directory without shell interpolation.
#[tauri::command]
fn open_native_terminal(cwd: String) -> Result<(), String> {
  let dir = Path::new(&cwd);
  if !dir.is_dir() {
    return Err("Directory does not exist.".into());
  }
  let canon = dir.canonicalize().map_err(|e| format!("Invalid cwd: {e}"))?;

  #[cfg(target_os = "windows")]
  {
    let wt = Command::new("wt").arg("-d").arg(&canon).spawn();
    if wt.is_err() {
      Command::new("cmd")
        .arg("/C")
        .arg("start")
        .arg("")
        .arg("/D")
        .arg(&canon)
        .arg("powershell.exe")
        .spawn()
        .map_err(|e| format!("Failed to open terminal: {e}"))?;
    }
    return Ok(());
  }

  #[cfg(target_os = "macos")]
  {
    Command::new("open")
      .arg("-a")
      .arg("Terminal")
      .arg(&canon)
      .spawn()
      .map_err(|e| format!("Failed to open Terminal: {e}"))?;
    return Ok(());
  }

  #[cfg(all(unix, not(target_os = "macos")))]
  {
    let candidates = [
      ("x-terminal-emulator", vec![]),
      ("gnome-terminal", vec!["--working-directory"]),
      ("konsole", vec!["--workdir"]),
      ("xterm", vec![]),
    ];
    for (bin, extra) in candidates {
      let mut cmd = Command::new(bin);
      if extra.is_empty() {
        cmd.current_dir(&canon);
      } else {
        cmd.arg(extra[0]).arg(&canon);
      }
      if cmd.spawn().is_ok() {
        return Ok(());
      }
    }
    return Err("No supported terminal emulator found.".into());
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_dialog::init())
    .invoke_handler(tauri::generate_handler![
      move_to_trash,
      git_exec,
      open_native_terminal
    ])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn validates_allowed_subcommands() {
    assert!(validate_git_args(&["status".into()]).unwrap());
    assert!(!validate_git_args(&["commit".into(), "-m".into(), "hi".into()]).unwrap());
    assert!(validate_git_args(&["--no-pager".into(), "log".into(), "-n".into(), "1".into()]).unwrap());
  }

  #[test]
  fn rejects_disallowed_subcommand_and_flags() {
    assert!(validate_git_args(&["alias".into()]).is_err());
    assert!(validate_git_args(&["switch".into(), "-c".into(), "feat/new".into()]).is_ok());
    assert!(validate_git_args(&["-c".into(), "core.editor=evil".into(), "status".into()]).is_err());
    assert!(validate_git_args(&["status".into(), "--exec-path=/tmp".into()]).is_err());
    assert!(validate_git_args(&["log\0--all".into()]).is_err());
    assert!(validate_git_args(&["clone".into(), "--upload-pack=evil".into(), "url".into()]).is_err());
  }

  #[test]
  fn executes_git_version_in_valid_directory() {
    let cwd = std::env::temp_dir();
    let res = execute_git(
      cwd.to_str().unwrap(),
      &["version".into()],
      None,
      true,
    )
    .expect("git version should succeed");
    assert_eq!(res.exit_code, 0);
    assert!(res.stdout.contains("git version"));
  }
}
