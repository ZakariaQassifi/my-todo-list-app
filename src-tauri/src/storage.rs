use serde::{Deserialize, Deserializer, Serialize};
use std::collections::HashSet;
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const DATA_FILE_NAME: &str = "todolist_data.json";
const MAX_TAG_LEN: usize = 24;

#[derive(Default)]
pub struct StorageLock(pub Mutex<()>);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Subtask {
    #[serde(default, deserialize_with = "deserialize_string_or_number")]
    pub id: String,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub done: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    #[serde(default, deserialize_with = "deserialize_u64_flexible")]
    pub id: u64,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub date: String,
    #[serde(default, alias = "deadline")]
    pub due_date: String,
    #[serde(default = "default_priority")]
    pub priority: String,
    #[serde(default)]
    pub done: bool,
    #[serde(default)]
    pub starred: bool,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub note: String,
    #[serde(default)]
    pub subtasks: Vec<Subtask>,
    #[serde(default = "default_recurrence")]
    pub recurrence: String,
    #[serde(default)]
    pub notified: bool,
    #[serde(default)]
    pub recurrence_spawned: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    pub theme: Option<String>,
    pub reminders_enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppData {
    pub version: u32,
    pub tasks: Vec<Task>,
    pub custom_tags: Vec<String>,
    pub settings: AppSettings,
}

impl Default for AppData {
    fn default() -> Self {
        Self {
            version: 1,
            tasks: Vec::new(),
            custom_tags: Vec::new(),
            settings: AppSettings::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupPayload {
    pub app: String,
    pub version: u32,
    pub exported_at: String,
    pub custom_tags: Vec<String>,
    pub tasks: Vec<Task>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportResult {
    pub data: AppData,
    pub imported_count: usize,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawImportTask {
    #[serde(default, deserialize_with = "deserialize_u64_flexible")]
    id: u64,
    #[serde(default)]
    text: String,
    #[serde(default)]
    date: String,
    #[serde(default, alias = "deadline")]
    due_date: String,
    #[serde(default = "default_priority")]
    priority: String,
    #[serde(default)]
    done: bool,
    #[serde(default)]
    starred: bool,
    #[serde(default)]
    tags: Vec<String>,
    #[serde(default)]
    category: Option<String>,
    #[serde(default)]
    note: String,
    #[serde(default)]
    subtasks: Vec<Subtask>,
    #[serde(default = "default_recurrence")]
    recurrence: String,
    #[serde(default)]
    notified: bool,
    #[serde(default)]
    recurrence_spawned: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawBackupObject {
    #[serde(default)]
    tasks: Option<Vec<RawImportTask>>,
    #[serde(default)]
    custom_tags: Vec<String>,
}

fn default_priority() -> String {
    "low".to_string()
}

fn default_recurrence() -> String {
    "none".to_string()
}

fn deserialize_string_or_number<'de, D>(deserializer: D) -> Result<String, D::Error>
where
    D: Deserializer<'de>,
{
    let val = Option::<serde_json::Value>::deserialize(deserializer)?;
    Ok(match val {
        Some(serde_json::Value::String(s)) => s,
        Some(serde_json::Value::Number(n)) => n.to_string(),
        _ => String::new(),
    })
}

fn deserialize_u64_flexible<'de, D>(deserializer: D) -> Result<u64, D::Error>
where
    D: Deserializer<'de>,
{
    let val = Option::<serde_json::Value>::deserialize(deserializer)?;
    Ok(match val {
        Some(serde_json::Value::Number(n)) => n
            .as_u64()
            .or_else(|| n.as_f64().filter(|f| *f > 0.0).map(|f| f as u64))
            .unwrap_or(0),
        Some(serde_json::Value::String(s)) => s.trim().parse::<u64>().unwrap_or(0),
        _ => 0,
    })
}

fn normalize_tag(raw: &str) -> String {
    let collapsed: String = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    collapsed.chars().take(MAX_TAG_LEN).collect()
}

fn normalize_tags(raw_tags: Vec<String>, legacy_category: Option<String>) -> Vec<String> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();

    for candidate in raw_tags.into_iter().chain(legacy_category) {
        let cleaned = normalize_tag(&candidate);
        if cleaned.is_empty() {
            continue;
        }
        let key = cleaned.to_lowercase();
        if seen.insert(key) {
            out.push(cleaned);
        }
    }

    out
}

fn normalize_priority(raw: &str) -> String {
    match raw.trim() {
        "high" => "high".to_string(),
        "medium" => "medium".to_string(),
        _ => "low".to_string(),
    }
}

fn normalize_recurrence(raw: &str) -> String {
    match raw.trim() {
        "daily" => "daily".to_string(),
        "weekly" => "weekly".to_string(),
        "monthly" => "monthly".to_string(),
        _ => "none".to_string(),
    }
}

fn current_utc_parts() -> (i64, u32, u32, u32, u32, u32) {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);

    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400) as u32;
    let hour = rem / 3_600;
    let minute = (rem % 3_600) / 60;
    let second = rem % 60;

    // Howard Hinnant's civil-from-days algorithm (UTC)
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = y + if m <= 2 { 1 } else { 0 };

    (year, m as u32, d as u32, hour, minute, second)
}

fn format_created_date() -> String {
    let (y, m, d, _, _, _) = current_utc_parts();
    format!("{d:02}/{m:02}/{y:04}")
}

fn format_iso_timestamp() -> String {
    let (y, m, d, hh, mm, ss) = current_utc_parts();
    format!("{y:04}-{m:02}-{d:02}T{hh:02}:{mm:02}:{ss:02}Z")
}

fn normalize_subtasks(raw: Vec<Subtask>) -> Vec<Subtask> {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);

    raw.into_iter()
        .enumerate()
        .filter_map(|(idx, sub)| {
            let text = sub.text.trim().to_string();
            if text.is_empty() {
                return None;
            }
            let id = if sub.id.trim().is_empty() {
                format!("{stamp}-{idx}")
            } else {
                sub.id.trim().to_string()
            };
            Some(Subtask {
                id,
                text,
                done: sub.done,
            })
        })
        .collect()
}

fn normalize_task(task: Task, fallback_id: u64) -> Option<Task> {
    let text = task.text.trim().to_string();
    if text.is_empty() {
        return None;
    }

    let id = if task.id > 0 { task.id } else { fallback_id };
    let date = if task.date.trim().is_empty() {
        format_created_date()
    } else {
        task.date.trim().to_string()
    };

    Some(Task {
        id,
        text,
        date,
        due_date: task.due_date.trim().to_string(),
        priority: normalize_priority(&task.priority),
        done: task.done,
        starred: task.starred,
        tags: normalize_tags(task.tags, None),
        note: task.note,
        subtasks: normalize_subtasks(task.subtasks),
        recurrence: normalize_recurrence(&task.recurrence),
        notified: task.notified,
        recurrence_spawned: task.recurrence_spawned,
    })
}

pub fn normalize_app_data(data: AppData) -> AppData {
    let tasks = data
        .tasks
        .into_iter()
        .enumerate()
        .filter_map(|(idx, t)| normalize_task(t, (idx + 1) as u64))
        .collect();

    let custom_tags = normalize_tags(data.custom_tags, None);

    let theme = match data.settings.theme.as_deref() {
        Some("light") => Some("light".to_string()),
        Some("dark") => Some("dark".to_string()),
        _ => None,
    };

    AppData {
        version: if data.version == 0 { 1 } else { data.version },
        tasks,
        custom_tags,
        settings: AppSettings {
            theme,
            reminders_enabled: data.settings.reminders_enabled,
        },
    }
}

fn data_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
    Ok(dir.join(DATA_FILE_NAME))
}

pub fn read_app_data(app: &AppHandle) -> Result<AppData, String> {
    let path = data_file_path(app)?;
    if !path.exists() {
        return Ok(AppData::default());
    }

    let raw = fs::read_to_string(&path)
        .map_err(|e| format!("Failed to read local storage file: {e}"))?;

    if raw.trim().is_empty() {
        return Ok(AppData::default());
    }

    let parsed: AppData = serde_json::from_str(&raw)
        .map_err(|e| format!("Local storage file is corrupted or invalid JSON: {e}"))?;

    Ok(normalize_app_data(parsed))
}

pub fn write_app_data_atomic(app: &AppHandle, data: &AppData) -> Result<(), String> {
    let target_path = data_file_path(app)?;
    let dir = target_path
        .parent()
        .ok_or_else(|| "Invalid app data directory path".to_string())?;

    fs::create_dir_all(dir)
        .map_err(|e| format!("Failed to create app data directory: {e}"))?;

    let tmp_path = dir.join(format!("{DATA_FILE_NAME}.tmp"));
    let json = serde_json::to_string_pretty(data)
        .map_err(|e| format!("Failed to serialize app data: {e}"))?;

    {
        let mut file = fs::File::create(&tmp_path)
            .map_err(|e| format!("Failed to create temporary storage file: {e}"))?;
        file.write_all(json.as_bytes())
            .map_err(|e| format!("Failed to write temporary storage file: {e}"))?;
        file.sync_all()
            .map_err(|e| format!("Failed to sync storage file to disk: {e}"))?;
    }

    fs::rename(&tmp_path, &target_path)
        .map_err(|e| format!("Failed to finalize atomic storage write: {e}"))?;

    Ok(())
}

pub fn build_backup_json(data: &AppData) -> Result<String, String> {
    let normalized = normalize_app_data(data.clone());
    let payload = BackupPayload {
        app: "My To Do List".to_string(),
        version: 2,
        exported_at: format_iso_timestamp(),
        custom_tags: normalized.custom_tags,
        tasks: normalized.tasks,
    };

    serde_json::to_string_pretty(&payload)
        .map_err(|e| format!("Failed to serialize backup JSON: {e}"))
}

pub fn merge_imported_backup(mut current: AppData, json_str: &str) -> Result<ImportResult, String> {
    let value: serde_json::Value = serde_json::from_str(json_str)
        .map_err(|_| "Invalid JSON file. Please select a valid task backup.".to_string())?;

    let (raw_tasks, raw_custom_tags) = if value.is_array() {
        let tasks: Vec<RawImportTask> = serde_json::from_value(value)
            .map_err(|_| "Invalid tasks array in JSON backup.".to_string())?;
        (tasks, Vec::new())
    } else if value.is_object() {
        let obj: RawBackupObject = serde_json::from_value(value)
            .map_err(|_| "JSON must contain a tasks array or a My To Do List backup object.".to_string())?;
        let tasks = obj.tasks.ok_or_else(|| {
            "JSON must contain a tasks array or a My To Do List backup object.".to_string()
        })?;
        (tasks, obj.custom_tags)
    } else {
        return Err("JSON must contain a tasks array or a My To Do List backup object.".to_string());
    };

    let mut next_id = current.tasks.iter().map(|t| t.id).max().unwrap_or(0) + 1;
    let mut used_ids: HashSet<u64> = current.tasks.iter().map(|t| t.id).collect();
    let mut imported_tasks = Vec::new();

    for raw in raw_tasks {
        let candidate = Task {
            id: raw.id,
            text: raw.text,
            date: raw.date,
            due_date: raw.due_date,
            priority: raw.priority,
            done: raw.done,
            starred: raw.starred,
            tags: normalize_tags(raw.tags, raw.category),
            note: raw.note,
            subtasks: raw.subtasks,
            recurrence: raw.recurrence,
            notified: raw.notified,
            recurrence_spawned: raw.recurrence_spawned,
        };

        if let Some(mut normalized) = normalize_task(candidate, next_id) {
            if used_ids.contains(&normalized.id) {
                normalized.id = next_id;
                next_id += 1;
            } else {
                next_id = next_id.max(normalized.id + 1);
            }
            used_ids.insert(normalized.id);
            imported_tasks.push(normalized);
        }
    }

    if imported_tasks.is_empty() {
        return Err("No valid tasks found in the selected backup file.".to_string());
    }

    let imported_count = imported_tasks.len();
    current.tasks.extend(imported_tasks);

    let mut combined_tags = current.custom_tags;
    combined_tags.extend(raw_custom_tags);
    current.custom_tags = normalize_tags(combined_tags, None);

    Ok(ImportResult {
        data: normalize_app_data(current),
        imported_count,
    })
}
