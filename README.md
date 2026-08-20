# Duplicate Guard

Duplicate Guard is a local browser extension and Flask backend for detecting and managing duplicate files.

It monitors selected folders on your Windows computer, identifies duplicate files using file-content hashing, and provides a browser-based dashboard for reviewing duplicate groups, history, statistics, and monitored folders.

## Features

- SHA-256 duplicate detection
- Optional filename pre-check
- Multiple monitored folders
- Recursive subfolder monitoring
- New-file and duplicate notifications
- Duplicate group management
- History/activity tracking
- Dashboard statistics
- Configurable notification settings
- Browser extension popup and dashboard
- Local Flask backend
- Windows automatic startup support

## Architecture

```text
Browser
┌─────────────────────────────┐
│ Duplicate Guard Extension   │
│ Popup + Dashboard controls  │
└──────────────┬──────────────┘
               │ localhost
               ▼
┌─────────────────────────────┐
│ Flask Backend               │
│ File monitoring             │
│ SHA-256 hashing             │
│ SQLite database             │
│ Settings                    │
└─────────────────────────────┘
```

The backend runs locally at:

```text
http://127.0.0.1:5000
```

## Requirements

- Windows
- Python 3.x
- A Chromium-based browser such as Chrome, Edge, Brave, or Opera
- Dependencies listed in `server/requirements.txt`

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/techo6/Duplicate-Guard.git
cd Duplicate-Guard
```

### 2. Run setup

Double-click `setup.bat`, or run:

```bat
setup.bat
```

This creates the local Python virtual environment and installs the required dependencies.

### 3. Start the backend

```powershell
.venv\Scripts\python.exe server\app.py
```

The backend should be available at:

```text
http://127.0.0.1:5000
```

## Browser Extension Setup

The current repository contains the extension as an unpacked development extension.

### Chrome

Open:

```text
chrome://extensions
```

1. Enable **Developer mode**
2. Click **Load unpacked**
3. Select the project's `extension` folder
4. Enable/pin Duplicate Guard

### Microsoft Edge

Open:

```text
edge://extensions
```

Enable **Developer mode**, click **Load unpacked**, and select the `extension` folder.

### Brave

Open:

```text
brave://extensions
```

Enable **Developer mode**, click **Load unpacked**, and select the `extension` folder.

### Opera

Open:

```text
opera://extensions
```

Enable **Developer mode**, click **Load unpacked**, and select the `extension` folder.

## Monitored Folders

Use **Dashboard → Monitored Folders → Add Folder**.

Examples:

```text
C:\Users\YourName\Downloads
C:\Users\YourName\Documents
C:\Users\YourName\Desktop
D:\Projects
```

Monitoring is recursive. Adding a parent folder automatically covers its subfolders.

It is recommended to monitor useful personal-data folders rather than an entire system drive such as `C:\`.

## Supported File Types

### Documents

`.pdf` `.doc` `.docx` `.txt` `.rtf` `.odt`

### Presentations

`.ppt` `.pptx` `.odp`

### Spreadsheets

`.xls` `.xlsx` `.csv` `.ods`

### E-books

`.epub`

### Images

`.jpg` `.jpeg` `.png` `.gif` `.webp`

### Archives

`.zip` `.rar` `.7z`

## Duplicate Detection

Duplicate detection is based on file content. With SHA-256 verification enabled, identical contents produce the same hash even when filenames differ.

For example:

```text
Report.pdf
Report-copy.pdf
Old-Report.pdf
```

can be identified as duplicates when their contents are identical.

## Settings

The dashboard provides settings for:

- Duplicate notifications
- New-file notifications
- Filename pre-check
- SHA-256 verification
- Duplicate notification duration
- New-file notification duration

Settings are stored locally.

## Automatic Windows Startup

Windows Task Scheduler can launch the backend automatically at login:

```text
Windows login
     ↓
Task Scheduler
     ↓
Duplicate Guard backend
     ↓
127.0.0.1:5000
     ↓
Browser extension
```

After configuration, the backend does not need to be started manually every day.

## Project Structure

```text
Duplicate-Guard/
│
├── extension/
│   ├── background.js
│   ├── icon.png
│   ├── manifest.json
│   ├── popup.html
│   └── popup.js
│
├── server/
│   ├── app.py
│   ├── requirements.txt
│   └── templates/
│       └── dashboard.html
│
├── setup.bat
├── start_duplicate_guard.bat
├── .gitignore
└── README.md
```

Runtime files such as the local database and settings file are intentionally excluded from Git.

## Troubleshooting

### Dashboard does not open

Make sure the backend is running at:

```text
http://127.0.0.1:5000
```

Start it with:

```powershell
.venv\Scripts\python.exe server\app.py
```

### Extension changes are not visible

Open the browser extension management page and click **Reload** for Duplicate Guard.

### Backend already running

Do not start a second backend if port `5000` is already in use.

## Development

For development:

1. Modify backend or extension files.
2. Restart Flask after backend Python changes.
3. Reload the browser extension after extension code changes.
4. Refresh the dashboard after dashboard UI changes.

## License

No license has been selected for this repository yet.
