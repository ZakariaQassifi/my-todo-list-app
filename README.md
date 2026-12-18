# My To-Do List

A clean, modern, offline-first task manager built for **Android** (with **Tauri v2 + Rust**) and the **Web**.

## Privacy & Philosophy

**100% local, offline-first, open-source, zero tracking or external servers.**

- On Android (Tauri v2), all tasks, subtasks, categories, notes, and settings are stored directly in your device's private app storage (`todolist_data.json`) using atomic Rust file writes.
- In a regular web browser (such as GitHub Pages preview), the app falls back smoothly to `localStorage`.
- No accounts, no cloud sync, no analytics, and no telemetry.

## Download & Install (Android)

1. Open the **[Releases](../../releases)** tab in this repository.
2. Download the latest `.apk` file under **Assets** (for modern ARM64 Android devices).
3. Tap the downloaded `.apk` on your Android phone.
4. When prompted by Android, allow **"Install from unknown sources"** (or enable *"Install unknown apps"* for your browser/file manager) to complete installation.

## Features

- **Custom Curved Bottom Navigation Bar**: Smooth wave-cutout navigation with quick tabs (**Tasks**, **Categories**, **+ Add Task** FAB, **Completed**, **Settings**).
- **Quick-Add & Task Details Bottom Sheets**: Create and edit tasks with subtasks, due dates & times, priority indicators, recurring schedules (`Daily`, `Weekly`, `Monthly`), color-coded category tags, and markdown notes with live preview.
- **Smart Views & Horizontal Category Chips**: Filter by `All Tasks`, `Work`, `Personal`, `Shopping`, `Study`, `Dev`, custom tags, `Today`, `Upcoming`, `Overdue`, `Starred`, and `Completed`.
- **Dark & Light Themes**: Automatic system detection or manual Light / Dark override.
- **Backup & Portability**: Export and import tasks safely as JSON files.
- **Local Due Reminders**: Optional on-device notifications when tasks are due soon.

## Tech Stack

- **Mobile Shell & Backend**: [Tauri v2](https://v2.tauri.app/) + **Rust** (`serde`, `serde_json`, atomic local JSON persistence)
- **Frontend**: Vanilla **HTML5**, **CSS3**, and **JavaScript** (zero bundler overhead)
- **CI/CD**: GitHub Actions automated Android APK builds & tag releases
