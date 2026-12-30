use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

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
  "ls-tree",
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
  "ls-tree",
  "version",
  "check-ignore",
];

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const ALLOWED_RELEASE_URL_PREFIX: &str = "https://github.com/a-chhiong/Spectre/releases";
const DEFAULT_LATEST_RELEASE_URL: &str = "https://github.com/a-chhiong/Spectre/releases/latest";
const GITHUB_LATEST_RELEASE_API: &str =
  "https://api.github.com/repos/a-chhiong/Spectre/releases/latest";

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
  pub current_version: String,
  pub latest_version: String,
  pub has_update: bool,
  pub release_url: String,
  pub release_name: String,
  pub release_notes: String,
  pub published_at: String,
}

const SCAN_IGNORED_NAMES: &[&str] = &[
  ".git",
  "node_modules",
  "target",
  "dist",
  "build",
  "out",
  ".next",
  ".nuxt",
  ".cache",
  ".venv",
  "venv",
  "__pycache__",
  ".gradle",
  ".idea",
  ".vs",
  "coverage",
  "bin",
  "obj",
  ".DS_Store",
  "Thumbs.db",
];

const SCAN_BINARY_EXTENSIONS: &[&str] = &[
  ".pdf", ".zip", ".tar", ".gz", ".7z", ".rar", ".vsix", ".wasm",
  ".woff", ".woff2", ".ttf", ".otf", ".eot",
  ".mp3", ".wav", ".mp4", ".mov", ".webm", ".avi",
  ".exe", ".dll", ".so", ".dylib", ".dmg", ".bin", ".lockb",
];

const MAX_SCAN_FILE_BYTES: u64 = 3 * 1024 * 1024;
const MAX_SCAN_IMAGE_BYTES: u64 = 1024 * 1024;
const MAX_SCAN_ENTRIES: usize = 2500;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScannedWorkspaceEntry {
  pub path: String,
  pub entry_type: String,
  pub content: String,
  pub updated_at: u64,
  pub disk_mtime_ms: Option<u64>,
  pub size_bytes: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScannedWorkspaceContent {
  pub path: String,
  pub content: String,
  pub updated_at: u64,
  pub disk_mtime_ms: Option<u64>,
}

fn system_time_to_ms(time: SystemTime) -> u64 {
  time
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0)
}

fn raster_image_mime(path: &str) -> Option<&'static str> {
  let lower = path.to_ascii_lowercase();
  if lower.ends_with(".png") {
    Some("image/png")
  } else if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
    Some("image/jpeg")
  } else if lower.ends_with(".gif") {
    Some("image/gif")
  } else if lower.ends_with(".webp") {
    Some("image/webp")
  } else if lower.ends_with(".bmp") {
    Some("image/bmp")
  } else if lower.ends_with(".ico") {
    Some("image/x-icon")
  } else {
    None
  }
}

fn is_ignored_scan_name(name: &str) -> bool {
  SCAN_IGNORED_NAMES.contains(&name) || name.starts_with("._")
}

fn is_binary_scan_path(path: &str) -> bool {
  let lower = path.to_ascii_lowercase();
  SCAN_BINARY_EXTENSIONS.iter().any(|ext| lower.ends_with(ext))
}

fn encode_base64(bytes: &[u8]) -> String {
  const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let mut out = String::with_capacity(((bytes.len() + 2) / 3) * 4);
  for chunk in bytes.chunks(3) {
    let b0 = chunk[0] as u32;
    let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
    let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
    let n = (b0 << 16) | (b1 << 8) | b2;
    out.push(TABLE[((n >> 18) & 0x3f) as usize] as char);
    out.push(TABLE[((n >> 12) & 0x3f) as usize] as char);
    if chunk.len() > 1 {
      out.push(TABLE[((n >> 6) & 0x3f) as usize] as char);
    } else {
      out.push('=');
    }
    if chunk.len() > 2 {
      out.push(TABLE[(n & 0x3f) as usize] as char);
    } else {
      out.push('=');
    }
  }
  out
}

fn walk_workspace_dir(
  dir: &Path,
  rel_prefix: &str,
  out: &mut Vec<ScannedWorkspaceEntry>,
  include_content: bool,
) -> Result<(), String> {
  if out.len() >= MAX_SCAN_ENTRIES {
    return Ok(());
  }
  let read_dir = match fs::read_dir(dir) {
    Ok(rd) => rd,
    Err(_) => return Ok(()),
  };

  let now_ms = system_time_to_ms(SystemTime::now());
  for entry in read_dir.flatten() {
    if out.len() >= MAX_SCAN_ENTRIES {
      break;
    }
    let name_os = entry.file_name();
    let Some(name) = name_os.to_str() else {
      continue;
    };
    if name.is_empty() || is_ignored_scan_name(name) {
      continue;
    }
    let Ok(ft) = entry.file_type() else {
      continue;
    };
    if ft.is_symlink() {
      continue;
    }

    let rel_path = if rel_prefix.is_empty() {
      name.to_string()
    } else {
      format!("{rel_prefix}/{name}")
    };
    let full_path = entry.path();

    if ft.is_dir() {
      out.push(ScannedWorkspaceEntry {
        path: rel_path.clone(),
        entry_type: "dir".into(),
        content: String::new(),
        updated_at: now_ms,
        disk_mtime_ms: None,
        size_bytes: 0,
      });
      walk_workspace_dir(&full_path, &rel_path, out, include_content)?;
    } else if ft.is_file() {
      let image_mime = raster_image_mime(&rel_path);
      if image_mime.is_none() && is_binary_scan_path(&rel_path) {
        continue;
      }
      let Ok(meta) = entry.metadata() else {
        continue;
      };
      let len = meta.len();
      if image_mime.is_some() && len > MAX_SCAN_IMAGE_BYTES {
        continue;
      }
      if len > MAX_SCAN_FILE_BYTES {
        continue;
      }
      let mtime_ms = meta.modified().map(system_time_to_ms).unwrap_or(now_ms);
      let content = if !include_content {
        String::new()
      } else if let Some(mime) = image_mime {
        let Ok(bytes) = fs::read(&full_path) else {
          continue;
        };
        format!("data:{mime};base64,{}", encode_base64(&bytes))
      } else {
        match fs::read_to_string(&full_path) {
          Ok(text) => text,
          Err(_) => continue,
        }
      };
      out.push(ScannedWorkspaceEntry {
        path: rel_path,
        entry_type: "file".into(),
        content,
        updated_at: mtime_ms,
        disk_mtime_ms: Some(mtime_ms),
        size_bytes: len,
      });
    }
  }
  Ok(())
}

fn scan_workspace_folder_sync(
  root_path: String,
  include_content: bool,
) -> Result<Vec<ScannedWorkspaceEntry>, String> {
  let root = Path::new(&root_path);
  if !root.is_dir() {
    return Err("FOLDER_NOT_FOUND".into());
  }
  let mut entries = Vec::new();
  walk_workspace_dir(root, "", &mut entries, include_content)?;
  Ok(entries)
}

fn normalize_scan_rel_path(raw: &str) -> Option<(String, PathBuf)> {
  if raw.is_empty() || raw.contains('\0') || raw.starts_with('/') || raw.starts_with('\\') {
    return None;
  }
  let normalized = raw.replace('\\', "/");
  if normalized.len() >= 2 && normalized.as_bytes()[1] == b':' {
    return None;
  }
  let mut rel = PathBuf::new();
  let mut parts = Vec::new();
  for part in normalized.split('/') {
    if part.is_empty() || part == "." || part == ".." || part == ".git" {
      return None;
    }
    parts.push(part);
    rel.push(part);
  }
  if parts.is_empty() {
    return None;
  }
  Some((parts.join("/"), rel))
}

fn read_workspace_files_sync(
  root_path: String,
  paths: Vec<String>,
) -> Result<Vec<ScannedWorkspaceContent>, String> {
  if paths.len() > 250 {
    return Err("Too many files in one read batch.".into());
  }
  let root = Path::new(&root_path);
  if !root.is_dir() {
    return Err("FOLDER_NOT_FOUND".into());
  }
  let now_ms = system_time_to_ms(SystemTime::now());
  let mut out = Vec::new();
  for raw in paths {
    let Some((rel_str, rel_path)) = normalize_scan_rel_path(&raw) else {
      continue;
    };
    let full_path = root.join(&rel_path);
    let Ok(meta) = fs::symlink_metadata(&full_path) else {
      continue;
    };
    let ft = meta.file_type();
    if !ft.is_file() || ft.is_symlink() {
      continue;
    }
    let len = meta.len();
    let image_mime = raster_image_mime(&rel_str);
    if image_mime.is_none() && is_binary_scan_path(&rel_str) {
      continue;
    }
    if image_mime.is_some() && len > MAX_SCAN_IMAGE_BYTES {
      continue;
    }
    if len > MAX_SCAN_FILE_BYTES {
      continue;
    }
    let mtime_ms = meta.modified().map(system_time_to_ms).unwrap_or(now_ms);
    let content = if let Some(mime) = image_mime {
      let Ok(bytes) = fs::read(&full_path) else {
        continue;
      };
      format!("data:{mime};base64,{}", encode_base64(&bytes))
    } else {
      match fs::read_to_string(&full_path) {
        Ok(text) => text,
        Err(_) => continue,
      }
    };
    out.push(ScannedWorkspaceContent {
      path: rel_str,
      content,
      updated_at: mtime_ms,
      disk_mtime_ms: Some(mtime_ms),
    });
  }
  Ok(out)
}

/// Scans a local workspace folder in a single native Rust pass, skipping heavy/ignored directories.
/// Runs off the main thread so large folders never freeze the window.
#[tauri::command]
async fn scan_workspace_folder(
  root_path: String,
) -> Result<Vec<ScannedWorkspaceEntry>, String> {
  tauri::async_runtime::spawn_blocking(move || scan_workspace_folder_sync(root_path, true))
    .await
    .map_err(|e| format!("Workspace scan task failed: {e}"))?
}

/// Scans metadata only so large workspaces can hydrate file contents in small,
/// event-loop-friendly IPC batches instead of one giant JSON payload.
#[tauri::command]
async fn scan_workspace_folder_meta(
  root_path: String,
) -> Result<Vec<ScannedWorkspaceEntry>, String> {
  tauri::async_runtime::spawn_blocking(move || scan_workspace_folder_sync(root_path, false))
    .await
    .map_err(|e| format!("Workspace metadata scan task failed: {e}"))?
}

/// Reads a bounded batch of workspace file contents for progressive hydration.
#[tauri::command]
async fn read_workspace_files(
  root_path: String,
  paths: Vec<String>,
) -> Result<Vec<ScannedWorkspaceContent>, String> {
  tauri::async_runtime::spawn_blocking(move || read_workspace_files_sync(root_path, paths))
    .await
    .map_err(|e| format!("Workspace read task failed: {e}"))?
}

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
  #[cfg(target_os = "windows")]
  cmd.creation_flags(CREATE_NO_WINDOW);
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
async fn move_to_trash(path: String) -> Result<(), String> {
  tauri::async_runtime::spawn_blocking(move || trash::delete(&path).map_err(|e| e.to_string()))
    .await
    .map_err(|e| format!("Trash task failed: {e}"))?
}

/// Executes an allow-listed non-interactive `git` command scoped to `cwd`.
/// Runs on a blocking worker thread so git I/O never locks the Tauri event loop.
#[tauri::command]
async fn git_exec(
  cwd: String,
  args: Vec<String>,
  stdin: Option<String>,
  optional_locks: bool,
) -> Result<GitExecResponse, String> {
  tauri::async_runtime::spawn_blocking(move || {
    execute_git(&cwd, &args, stdin.as_deref(), optional_locks)
  })
  .await
  .map_err(|e| format!("Git task failed: {e}"))?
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

fn parse_semver(raw: &str) -> Option<(u64, u64, u64, bool)> {
  let trimmed = raw.trim();
  let without_v = trimmed
    .strip_prefix('v')
    .or_else(|| trimmed.strip_prefix('V'))
    .unwrap_or(trimmed);
  let no_build = without_v.split('+').next().unwrap_or(without_v);
  let (core, is_prerelease) = match no_build.split_once('-') {
    Some((c, pre)) => (c, !pre.is_empty()),
    None => (no_build, false),
  };
  let mut parts = core.split('.');
  let major = parts.next()?.parse::<u64>().ok()?;
  let minor = parts.next()?.parse::<u64>().ok()?;
  let patch = parts.next()?.parse::<u64>().ok()?;
  if parts.next().is_some() {
    return None;
  }
  Some((major, minor, patch, is_prerelease))
}

fn is_newer_version(current: &str, latest: &str) -> bool {
  let (Some(cur), Some(lat)) = (parse_semver(current), parse_semver(latest)) else {
    return false;
  };
  let cur_core = (cur.0, cur.1, cur.2);
  let lat_core = (lat.0, lat.1, lat.2);
  if lat_core != cur_core {
    return lat_core > cur_core;
  }
  // Stable release is newer than a prerelease of the same core version.
  cur.3 && !lat.3
}

fn validate_release_url(url: &str) -> Result<String, String> {
  let trimmed = url.trim();
  if !trimmed.starts_with(ALLOWED_RELEASE_URL_PREFIX) {
    return Err("Release URL must point to Spectre GitHub Releases.".into());
  }
  if trimmed.chars().any(|c| {
    c.is_whitespace()
      || c.is_control()
      || matches!(c, '&' | '|' | ';' | '`' | '$' | '"' | '\'' | '<' | '>')
  }) {
    return Err("Release URL contains disallowed characters.".into());
  }
  Ok(trimmed.to_string())
}

fn parse_github_release_json(current: &str, body: &str) -> Result<UpdateCheckResult, String> {
  let parsed: serde_json::Value =
    serde_json::from_str(body).map_err(|e| format!("Invalid GitHub release payload: {e}"))?;
  let raw_tag = parsed
    .get("tag_name")
    .and_then(|v| v.as_str())
    .unwrap_or("")
    .trim();
  if raw_tag.is_empty() {
    return Err("GitHub release payload missing tag_name.".into());
  }
  let latest_version = raw_tag
    .strip_prefix('v')
    .or_else(|| raw_tag.strip_prefix('V'))
    .unwrap_or(raw_tag)
    .to_string();
  let current_clean = current
    .trim()
    .strip_prefix('v')
    .or_else(|| current.trim().strip_prefix('V'))
    .unwrap_or(current.trim())
    .to_string();
  let raw_url = parsed
    .get("html_url")
    .and_then(|v| v.as_str())
    .unwrap_or(DEFAULT_LATEST_RELEASE_URL);
  let release_url =
    validate_release_url(raw_url).unwrap_or_else(|_| DEFAULT_LATEST_RELEASE_URL.to_string());
  let release_name = parsed
    .get("name")
    .and_then(|v| v.as_str())
    .unwrap_or(&format!("Spectre v{latest_version}"))
    .trim()
    .to_string();
  let raw_notes = parsed
    .get("body")
    .and_then(|v| v.as_str())
    .unwrap_or("")
    .trim();
  let release_notes: String = raw_notes.chars().take(400).collect();
  let published_at = parsed
    .get("published_at")
    .and_then(|v| v.as_str())
    .unwrap_or("")
    .trim()
    .to_string();

  Ok(UpdateCheckResult {
    has_update: is_newer_version(&current_clean, &latest_version),
    current_version: current_clean,
    latest_version,
    release_url,
    release_name,
    release_notes,
    published_at,
  })
}

fn check_for_update_sync() -> Result<UpdateCheckResult, String> {
  let current = env!("CARGO_PKG_VERSION");
  let user_agent = format!("Spectre-Desktop/{current}");
  let mut cmd = Command::new("curl");
  #[cfg(target_os = "windows")]
  cmd.creation_flags(CREATE_NO_WINDOW);
  let output = cmd
    .args([
      "-fsSL",
      "--max-time",
      "8",
      "-H",
      "Accept: application/vnd.github+json",
      "-H",
      &format!("User-Agent: {user_agent}"),
      GITHUB_LATEST_RELEASE_API,
    ])
    .stdin(Stdio::null())
    .stdout(Stdio::piped())
    .stderr(Stdio::piped())
    .output()
    .map_err(|e| format!("Failed to invoke curl for update check: {e}"))?;

  if !output.status.success() {
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    return Err(if stderr.is_empty() {
      "Could not reach GitHub Releases.".into()
    } else {
      stderr
    });
  }
  let stdout = String::from_utf8_lossy(&output.stdout);
  parse_github_release_json(current, &stdout)
}

/// Checks GitHub Releases for a newer Spectre desktop version without blocking the UI thread.
#[tauri::command]
async fn check_for_update() -> Result<UpdateCheckResult, String> {
  tauri::async_runtime::spawn_blocking(check_for_update_sync)
    .await
    .map_err(|e| format!("Update check task failed: {e}"))?
}

const ACCOUNT_KEYRING_SERVICE: &str = "com.spectre.git-accounts";

#[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
fn account_keyring_entry(account_id: &str) -> Result<keyring::Entry, String> {
  if account_id.trim().is_empty() {
    return Err("Account id is required.".into());
  }
  keyring::Entry::new(ACCOUNT_KEYRING_SERVICE, account_id.trim())
    .map_err(|e| format!("OS keychain unavailable: {e}"))
}

/// Stores a Git account access token in the OS keychain (never on disk in app data).
#[tauri::command]
fn git_account_token_set(account_id: String, token: String) -> Result<(), String> {
  if token.trim().is_empty() {
    return Err("Token cannot be empty.".into());
  }
  #[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
  {
    let entry = account_keyring_entry(&account_id)?;
    return entry
      .set_password(token.trim())
      .map_err(|e| format!("Failed to store token in OS keychain: {e}"));
  }
  #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
  {
    let _ = (account_id, token);
    Err("OS keychain storage is not supported on this platform.".into())
  }
}

/// Reads a Git account access token from the OS keychain.
#[tauri::command]
fn git_account_token_get(account_id: String) -> Result<Option<String>, String> {
  #[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
  {
    let entry = account_keyring_entry(&account_id)?;
    return match entry.get_password() {
      Ok(token) => Ok(Some(token)),
      Err(keyring::Error::NoEntry) => Ok(None),
      Err(e) => Err(format!("Failed to read token from OS keychain: {e}")),
    };
  }
  #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
  {
    let _ = account_id;
    Err("OS keychain storage is not supported on this platform.".into())
  }
}

/// Removes a Git account access token from the OS keychain.
#[tauri::command]
fn git_account_token_delete(account_id: String) -> Result<(), String> {
  #[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
  {
    let entry = account_keyring_entry(&account_id)?;
    return match entry.delete_credential() {
      Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
      Err(e) => Err(format!("Failed to remove token from OS keychain: {e}")),
    };
  }
  #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
  {
    let _ = account_id;
    Err("OS keychain storage is not supported on this platform.".into())
  }
}

/// Opens an allow-listed Spectre GitHub Releases URL in the default browser.
#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
  let safe_url = validate_release_url(&url)?;

  #[cfg(target_os = "windows")]
  {
    let mut cmd = Command::new("rundll32.exe");
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
      .arg("url.dll,FileProtocolHandler")
      .arg(&safe_url)
      .spawn()
      .map_err(|e| format!("Failed to open browser: {e}"))?;
    return Ok(());
  }

  #[cfg(target_os = "macos")]
  {
    Command::new("open")
      .arg(&safe_url)
      .spawn()
      .map_err(|e| format!("Failed to open browser: {e}"))?;
    return Ok(());
  }

  #[cfg(all(unix, not(target_os = "macos")))]
  {
    Command::new("xdg-open")
      .arg(&safe_url)
      .spawn()
      .map_err(|e| format!("Failed to open browser: {e}"))?;
    return Ok(());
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
      git_account_token_set,
      git_account_token_get,
      git_account_token_delete,
      open_native_terminal,
      check_for_update,
      open_external_url,
      scan_workspace_folder,
      scan_workspace_folder_meta,
      read_workspace_files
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

  #[test]
  fn semver_comparison_handles_v_prefix_and_prerelease() {
    assert!(is_newer_version("0.3.0", "0.3.1"));
    assert!(is_newer_version("v0.3.0", "v0.4.0"));
    assert!(is_newer_version("0.3.1-rc.1", "0.3.1"));
    assert!(!is_newer_version("0.3.1", "0.3.1"));
    assert!(!is_newer_version("0.3.1", "0.3.0"));
    assert!(!is_newer_version("0.3.1", "0.3.1-rc.1"));
    assert!(!is_newer_version("invalid", "0.3.1"));
  }

  #[test]
  fn validates_release_urls_strictly() {
    assert!(validate_release_url("https://github.com/a-chhiong/Spectre/releases/tag/v0.3.1").is_ok());
    assert!(validate_release_url("https://github.com/a-chhiong/Spectre/releases/latest").is_ok());
    assert!(validate_release_url("https://evil.example.com/releases/v0.3.1").is_err());
    assert!(validate_release_url("https://github.com/a-chhiong/Spectre/releases/tag/v0.3.1&calc").is_err());
    assert!(validate_release_url("https://github.com/a-chhiong/Spectre/releases/tag/v0.3.1\n").is_ok());
    assert!(validate_release_url("https://github.com/a-chhiong/Spectre/releases/tag/v0 3").is_err());
  }

  #[test]
  fn parses_github_release_payload() {
    let payload = r#"{
      "tag_name": "v0.3.2",
      "html_url": "https://github.com/a-chhiong/Spectre/releases/tag/v0.3.2",
      "name": "Spectre v0.3.2",
      "body": "Bug fixes and improvements.",
      "published_at": "2026-12-27T00:00:00Z"
    }"#;
    let res = parse_github_release_json("0.3.1", payload).expect("payload should parse");
    assert_eq!(res.current_version, "0.3.1");
    assert_eq!(res.latest_version, "0.3.2");
    assert!(res.has_update);
    assert_eq!(res.release_url, "https://github.com/a-chhiong/Spectre/releases/tag/v0.3.2");
    assert_eq!(res.release_name, "Spectre v0.3.2");

    let evil_url_payload = r#"{
      "tag_name": "v0.3.2",
      "html_url": "https://evil.example.com/phish"
    }"#;
    let fallback = parse_github_release_json("0.3.1", evil_url_payload).expect("should fallback url");
    assert_eq!(fallback.release_url, DEFAULT_LATEST_RELEASE_URL);
  }

  #[test]
  fn scans_workspace_folder_skipping_ignored_dirs() {
    let base = std::env::temp_dir().join(format!(
      "spectre-scan-test-{}",
      system_time_to_ms(SystemTime::now())
    ));
    let _ = fs::remove_dir_all(&base);
    fs::create_dir_all(base.join("target")).unwrap();
    fs::create_dir_all(base.join("node_modules/pkg")).unwrap();
    fs::create_dir_all(base.join(".git")).unwrap();
    fs::write(base.join("notes.md"), "# hello\n").unwrap();
    fs::write(base.join("target/huge.txt"), "skip").unwrap();
    fs::write(base.join("node_modules/pkg/a.js"), "skip").unwrap();
    fs::write(base.join(".git/HEAD"), "ref: refs/heads/main\n").unwrap();

    let entries =
      scan_workspace_folder_sync(base.to_str().unwrap().to_string(), true).unwrap();
    let _ = fs::remove_dir_all(&base);
    assert_eq!(entries.len(), 1);
    assert_eq!(entries[0].path, "notes.md");
    assert_eq!(entries[0].entry_type, "file");
    assert_eq!(entries[0].content, "# hello\n");
  }

  #[test]
  fn scans_metadata_then_reads_file_contents_in_batches() {
    let base = std::env::temp_dir().join(format!(
      "spectre-scan-batch-test-{}",
      system_time_to_ms(SystemTime::now())
    ));
    let _ = fs::remove_dir_all(&base);
    fs::create_dir_all(base.join("src")).unwrap();
    fs::write(base.join("src/a.txt"), "alpha\n").unwrap();
    fs::write(base.join("b.txt"), "beta\n").unwrap();

    let meta =
      scan_workspace_folder_sync(base.to_str().unwrap().to_string(), false).unwrap();
    let file_meta: Vec<_> = meta.iter().filter(|e| e.entry_type == "file").collect();
    assert_eq!(file_meta.len(), 2);
    assert!(file_meta.iter().all(|e| e.content.is_empty()));

    let paths = vec!["src/a.txt".into(), "b.txt".into(), "../secret.txt".into()];
    let contents = read_workspace_files_sync(
      base.to_str().unwrap().to_string(),
      paths,
    )
    .unwrap();
    let _ = fs::remove_dir_all(&base);
    assert_eq!(contents.len(), 2);
    let map: HashMap<_, _> = contents
      .into_iter()
      .map(|entry| (entry.path, entry.content))
      .collect();
    assert_eq!(map.get("src/a.txt").map(String::as_str), Some("alpha\n"));
    assert_eq!(map.get("b.txt").map(String::as_str), Some("beta\n"));
  }
}
