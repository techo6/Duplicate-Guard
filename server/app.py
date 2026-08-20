import os
import time
import sqlite3
import hashlib
import subprocess
import sys
import logging

from send2trash import send2trash

from flask import Flask, jsonify, request, render_template

from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler


# ============================================================
# APPLICATION
# ============================================================

# ------------------------------------------------------------
# Runtime location
#
# Normal Python:
#   use the folder containing app.py
#
# PyInstaller executable:
#   use the folder containing DuplicateGuard.exe
#
# This keeps database/settings outside the temporary PyInstaller
# extraction directory and gives every installed copy its own data.
# ------------------------------------------------------------

if getattr(sys, "frozen", False):
    RUNTIME_DIR = os.path.dirname(
        os.path.abspath(sys.executable)
    )
else:
    RUNTIME_DIR = os.path.dirname(
        os.path.abspath(__file__)
    )

LOG_FILE = os.path.join(
    RUNTIME_DIR,
    "duplicate_guard.log"
)

logging.basicConfig(
    filename=LOG_FILE,
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s",
    encoding="utf-8"
)

logger = logging.getLogger("DuplicateGuard")

logger.info("Duplicate Guard starting")    

TEMPLATES_DIR = os.path.join(
    RUNTIME_DIR,
    "templates"
)

app = Flask(
    __name__,
    template_folder=TEMPLATES_DIR
)


# ============================================================
# PATHS
# ============================================================

BASE_DIR = RUNTIME_DIR

DATABASE = os.path.join(
    BASE_DIR,
    "files.db"
)


# ============================================================
# SETTINGS
# ============================================================

SETTINGS_FILE = os.path.join(
    BASE_DIR,
    "settings.json"
)

DEFAULT_SETTINGS = {
    "duplicateNotifications": True,
    "newFileNotifications": True,
    "filenamePrecheck": True,
    "shaVerification": True,
    "duplicateDuration": 10,
    "newFileDuration": 5
}


def sanitize_settings(settings):

    clean = dict(DEFAULT_SETTINGS)

    if isinstance(settings, dict):
        clean.update(settings)


    # --------------------------------------------------------
    # Boolean settings
    # --------------------------------------------------------

    clean["duplicateNotifications"] = bool(
        clean.get(
            "duplicateNotifications"
        )
    )

    clean["newFileNotifications"] = bool(
        clean.get(
            "newFileNotifications"
        )
    )

    clean["filenamePrecheck"] = bool(
        clean.get(
            "filenamePrecheck"
        )
    )

    clean["shaVerification"] = bool(
        clean.get(
            "shaVerification"
        )
    )


    # --------------------------------------------------------
    # Duration settings
    # --------------------------------------------------------

    for key, fallback in (

        ("duplicateDuration", 10),

        ("newFileDuration", 5)

    ):

        try:

            value = int(
                clean.get(
                    key,
                    fallback
                )
            )

        except (
            TypeError,
            ValueError
        ):

            value = fallback


        clean[key] = max(

            1,

            min(
                60,
                value
            )

        )


    return clean


def load_settings():

    settings = dict(
        DEFAULT_SETTINGS
    )


    try:

        if os.path.isfile(
            SETTINGS_FILE
        ):

            import json

            with open(
                SETTINGS_FILE,
                "r",
                encoding="utf-8"
            ) as file:

                saved = json.load(
                    file
                )


            if isinstance(
                saved,
                dict
            ):

                settings.update(
                    saved
                )


    except Exception as e:

        print(
            "[SETTINGS LOAD ERROR]",
            e
        )


    return sanitize_settings(
        settings
    )


def save_settings(
    settings
):

    import json


    clean = sanitize_settings(
        settings
    )


    old_file_exists = os.path.isfile(
        SETTINGS_FILE
    )


    try:

        with open(
            SETTINGS_FILE,
            "w",
            encoding="utf-8"
        ) as file:

            json.dump(

                clean,

                file,

                indent=4

            )


        return clean


    except Exception as e:

        if not old_file_exists:

            try:

                if os.path.exists(
                    SETTINGS_FILE
                ):

                    os.remove(
                        SETTINGS_FILE
                    )

            except Exception:
                pass


        raise e


def load_settings_from_dict(settings):

    clean = dict(DEFAULT_SETTINGS)

    if isinstance(settings, dict):
        clean.update(settings)

    clean["duplicateNotifications"] = bool(
        clean.get("duplicateNotifications")
    )

    clean["newFileNotifications"] = bool(
        clean.get("newFileNotifications")
    )

    clean["filenamePrecheck"] = bool(
        clean.get("filenamePrecheck")
    )

    clean["shaVerification"] = bool(
        clean.get("shaVerification")
    )

    for key, fallback in (
        ("duplicateDuration", 10),
        ("newFileDuration", 5)
    ):

        try:
            value = int(clean.get(key, fallback))
        except (TypeError, ValueError):
            value = fallback

        clean[key] = max(
            1,
            min(
                60,
                value
            )
        )

    return clean


# ============================================================
# SUPPORTED FILE TYPES
# ============================================================

SUPPORTED_EXTENSIONS = {

    # Documents
    ".pdf",
    ".doc",
    ".docx",
    ".txt",
    ".rtf",
    ".odt",

    # Presentations
    ".ppt",
    ".pptx",
    ".odp",

    # Spreadsheets
    ".xls",
    ".xlsx",
    ".csv",
    ".ods",

    # E-books
    ".epub",

    # Images
    ".jpg",
    ".jpeg",
    ".png",
    ".gif",
    ".webp",

    # Archives
    ".zip",
    ".rar",
    ".7z"
}


# ============================================================
# DATABASE CONNECTION
# ============================================================

def get_connection():

    connection = sqlite3.connect(
        DATABASE
    )

    # Allow database rows to be accessed by
    # both index and column name.
    connection.row_factory = sqlite3.Row

    return connection


# ============================================================
# CREATE DATABASE
# ============================================================

def create_database():

    connection = get_connection()

    cursor = connection.cursor()


    cursor.execute("""
        CREATE TABLE IF NOT EXISTS files (

            id INTEGER PRIMARY KEY AUTOINCREMENT,

            file_hash TEXT NOT NULL,

            file_path TEXT UNIQUE NOT NULL,

            file_name TEXT NOT NULL,

            file_size INTEGER,

            modified_time REAL

        )
    """)


    cursor.execute("""
        CREATE TABLE IF NOT EXISTS activity (

            id INTEGER PRIMARY KEY AUTOINCREMENT,

            activity_type TEXT NOT NULL,

            file_path TEXT NOT NULL,

            existing_file TEXT,

            similar_file TEXT,

            created_at REAL NOT NULL

        )
    """)


    cursor.execute("""
        CREATE INDEX IF NOT EXISTS
        idx_file_hash
        ON files(file_hash)
    """)


    cursor.execute("""
        CREATE TABLE IF NOT EXISTS folders (

            id INTEGER PRIMARY KEY AUTOINCREMENT,

            folder_path TEXT UNIQUE NOT NULL,

            enabled INTEGER DEFAULT 1

        )
    """)


    connection.commit()

    connection.close()


# ============================================================
# CORS
# ============================================================

@app.after_request
def add_cors_headers(response):

    response.headers[
        "Access-Control-Allow-Origin"
    ] = "*"

    response.headers[
        "Access-Control-Allow-Headers"
    ] = "Content-Type"

    return response


# ============================================================
# FILE TYPE
# ============================================================

def is_supported_file(file_path):

    extension = os.path.splitext(
        file_path
    )[1].lower()

    return extension in SUPPORTED_EXTENSIONS


# ============================================================
# HASH
# ============================================================

def calculate_hash(file_path):

    sha256 = hashlib.sha256()

    try:

        with open(
            file_path,
            "rb"
        ) as file:

            while True:

                data = file.read(
                    1024 * 1024
                )

                if not data:
                    break

                sha256.update(
                    data
                )


        return sha256.hexdigest()


    except Exception as e:

        print(
            "[HASH ERROR]",
            file_path,
            e
        )

        return None


# ============================================================
# INDEX FILE
# ============================================================

def index_file(file_path):

    if not os.path.isfile(file_path):
        return


    if not is_supported_file(file_path):
        return


    time.sleep(1)


    file_hash = calculate_hash(
        file_path
    )


    if file_hash is None:
        return


    try:

        file_name = os.path.basename(
            file_path
        )

        file_size = os.path.getsize(
            file_path
        )

        modified_time = os.path.getmtime(
            file_path
        )


        connection = get_connection()

        cursor = connection.cursor()


        cursor.execute("""
            INSERT OR REPLACE INTO files
            (
                file_hash,
                file_path,
                file_name,
                file_size,
                modified_time
            )

            VALUES (?, ?, ?, ?, ?)
        """, (

            file_hash,

            os.path.abspath(
                file_path
            ),

            file_name,

            file_size,

            modified_time

        ))


        connection.commit()

        connection.close()


        print(
            "[INDEXED]",
            file_path
        )


    except Exception as e:

        print(
            "[INDEX ERROR]",
            file_path,
            e
        )


# ============================================================
# REMOVE FILE
# ============================================================

def remove_file(file_path):

    try:

        connection = get_connection()

        cursor = connection.cursor()


        cursor.execute("""
            DELETE FROM files
            WHERE file_path = ?
        """, (

            os.path.abspath(
                file_path
            ),

        ))


        connection.commit()

        connection.close()


        print(
            "[REMOVED]",
            file_path
        )


    except Exception as e:

        print(
            "[REMOVE ERROR]",
            e
        )


# ============================================================
# GET MONITORED FOLDERS
# ============================================================

def get_folders():

    connection = get_connection()

    cursor = connection.cursor()


    cursor.execute("""
        SELECT
            id,
            folder_path,
            enabled
        FROM folders
        ORDER BY id
    """)


    rows = cursor.fetchall()

    connection.close()


    folders = []


    for row in rows:

        folders.append({

            "id":
                row[0],

            "path":
                row[1],

            "enabled":
                bool(row[2])

        })


    return folders


# ============================================================
# ADD FOLDER
# ============================================================

@app.route(
    "/folders/add",
    methods=["POST"]
)
def add_folder():

    data = request.get_json(
        silent=True
    ) or {}


    folder_path = data.get(
        "path"
    )


    if not folder_path:

        return jsonify({
            "error":
                "Folder path is required"
        }), 400


    folder_path = os.path.abspath(
        folder_path
    )


    if not os.path.isdir(
        folder_path
    ):

        return jsonify({
            "error":
                "Folder does not exist"
        }), 400


    connection = get_connection()

    cursor = connection.cursor()


    try:

        cursor.execute("""
            INSERT INTO folders
            (
                folder_path,
                enabled
            )

            VALUES (?, 1)
        """, (

            folder_path,

        ))


        connection.commit()


    except sqlite3.IntegrityError:

        connection.close()


        return jsonify({
            "error":
                "Folder is already being monitored"
        }), 409


    connection.close()


    index_folder(
        folder_path
    )


    return jsonify({

        "success":
            True,

        "folder":
            folder_path

    })


# ============================================================
# LIST FOLDERS
# ============================================================

@app.route("/folders")
def list_folders():

    return jsonify({

        "folders":
            get_folders()

    })


# ============================================================
# REMOVE FOLDER
# ============================================================

@app.route(
    "/folders/remove",
    methods=["POST"]
)
def remove_folder():

    data = request.get_json(
        silent=True
    ) or {}


    folder_id = data.get(
        "id"
    )


    if folder_id is None:

        return jsonify({
            "error":
                "Folder ID is required"
        }), 400


    connection = get_connection()

    cursor = connection.cursor()


    cursor.execute("""
        SELECT folder_path
        FROM folders
        WHERE id = ?
    """, (

        folder_id,

    ))


    row = cursor.fetchone()


    if row is None:

        connection.close()

        return jsonify({
            "error":
                "Folder not found"
        }), 404


    folder_path = row[0]


    cursor.execute("""
        DELETE FROM folders
        WHERE id = ?
    """, (

        folder_id,

    ))


    connection.commit()

    connection.close()


    return jsonify({

        "success":
            True,

        "folder":
            folder_path

    })


# ============================================================
# FIND FILES
# ============================================================

def find_files(folder):

    result = []


    if not os.path.exists(
        folder
    ):

        return result


    for root, directories, files in os.walk(
        folder
    ):

        for file in files:

            path = os.path.join(
                root,
                file
            )


            if is_supported_file(
                path
            ):

                result.append(
                    path
                )


    return result


# ============================================================
# INDEX FOLDER
# ============================================================

def index_folder(folder):

    files = find_files(
        folder
    )


    print()
    print(
        "Indexing:",
        folder
    )
    print()


    for file_path in files:

        index_file(
            file_path
        )


    print()

    print(
        "Indexed:",
        len(files),
        "files"
    )

    print()


    return len(files)


# ============================================================
# FIND DUPLICATES
# ============================================================

def find_duplicates(
    file_hash,
    current_file
):

    connection = get_connection()

    cursor = connection.cursor()


    cursor.execute("""
        SELECT
            file_path,
            file_name
        FROM files
        WHERE file_hash = ?
        AND file_path != ?
    """, (

        file_hash,

        os.path.abspath(
            current_file
        )

    ))


    rows = cursor.fetchall()

    connection.close()


    duplicates = []


    for row in rows:

        path = row[0]

        name = row[1]


        if os.path.exists(
            path
        ):

            duplicates.append({

                "path":
                    path,

                "name":
                    name

            })


    return duplicates


# ============================================================
# WATCHDOG HANDLER
# ============================================================

class FileChangeHandler(
    FileSystemEventHandler
):


    def on_created(
        self,
        event
    ):

        if event.is_directory:
            return


        print(
            "[CREATED]",
            event.src_path
        )


        index_file(
            event.src_path
        )


    def on_modified(
        self,
        event
    ):

        if event.is_directory:
            return


        index_file(
            event.src_path
        )


    def on_deleted(
        self,
        event
    ):

        if event.is_directory:
            return


        remove_file(
            event.src_path
        )


    def on_moved(
        self,
        event
    ):

        if event.is_directory:
            return


        print(
            "[MOVED]",
            event.src_path,
            "→",
            event.dest_path
        )


        remove_file(
            event.src_path
        )


        index_file(
            event.dest_path
        )


# ============================================================
# WATCHER
# ============================================================

def start_watchers():

    observers = []


    folders = get_folders()


    for folder in folders:

        if not folder["enabled"]:
            continue


        if not os.path.isdir(
            folder["path"]
        ):

            print(
                "[MISSING]",
                folder["path"]
            )

            continue


        observer = Observer()


        observer.schedule(

            FileChangeHandler(),

            folder["path"],

            recursive=True

        )


        observer.start()


        observers.append(
            observer
        )


        print(
            "[WATCHING]",
            folder["path"]
        )


    return observers


# ============================================================
# EARLY FILENAME CHECK
# ============================================================

@app.route("/check-name")
def check_name():

    filename = request.args.get(
        "filename",
        ""
    ).strip()


    if not filename:

        return jsonify({

            "duplicate":
                False,

            "message":
                "No filename supplied."

        })


    filename_only = os.path.basename(
        filename
    ).lower()


    connection = get_connection()

    cursor = connection.cursor()


    cursor.execute("""

        SELECT
            file_path,
            file_name

        FROM files

        WHERE LOWER(file_name) = ?

        LIMIT 1

    """, (
        filename_only,
    ))


    row = cursor.fetchone()


    connection.close()


    if row:

        return jsonify({

            "duplicate":
                True,

            "existing_file":
                row[0],

            "existing_name":
                row[1],

            "match_type":
                "filename"

        })


    return jsonify({

        "duplicate":
            False,

        "match_type":
            "filename"

    })


# ============================================================
# CHECK FILE
# ============================================================

@app.route("/check")
def check_file():

    file_path = request.args.get(
        "file"
    )


    if not file_path:

        return jsonify({
            "error":
                "No file path provided"
        }), 400


    if not os.path.exists(
        file_path
    ):

        return jsonify({
            "error":
                "File does not exist"
        }), 404


    if not is_supported_file(
        file_path
    ):

        return jsonify({

            "supported":
                False,

            "duplicate":
                False,

            "message":
                "File type is not supported."

        })


    file_hash = calculate_hash(
        file_path
    )


    if file_hash is None:

        return jsonify({
            "error":
                "Could not calculate hash"
        }), 500


    duplicates = find_duplicates(

        file_hash,

        file_path

    )


    index_file(
        file_path
    )


    return jsonify({

        "supported":
            True,

        "duplicate":
            len(duplicates) > 0,

        "file_name":
            os.path.basename(
                file_path
            ),

        "file_path":
            os.path.abspath(
                file_path
            ),

        "file_type":
            os.path.splitext(
                file_path
            )[1].lower(),

        "hash":
            file_hash,

        "duplicates":
            duplicates,

        "existing_file":
            duplicates[0]["path"]
            if duplicates
            else None,

        "existing_name":
            duplicates[0]["name"]
            if duplicates
            else None

    })


# ============================================================
# OPEN FILE
# ============================================================

@app.route(
    "/open",
    methods=["POST"]
)
def open_file():

    data = request.get_json(
        silent=True
    ) or {}


    file_path = data.get(
        "file",
        ""
    ).strip()


    if not file_path:

        return jsonify({

            "success":
                False,

            "error":
                "No file path provided"

        }), 400


    file_path = os.path.abspath(
        os.path.expandvars(
            os.path.expanduser(
                file_path
            )
        )
    )


    if not os.path.isfile(
        file_path
    ):

        return jsonify({

            "success":
                False,

            "error":
                "File does not exist",

            "path":
                file_path

        }), 404


    try:

        os.startfile(
            file_path
        )


        return jsonify({

            "success":
                True,

            "path":
                file_path

        })


    except Exception as e:

        return jsonify({

            "success":
                False,

            "error":
                str(e)

        }), 500


# ============================================================
# REVEAL FILE IN WINDOWS EXPLORER
# ============================================================

@app.route(
    "/reveal",
    methods=["POST"]
)
def reveal_file():

    data = request.get_json(
        silent=True
    ) or {}


    file_path = data.get(
        "file",
        ""
    ).strip()


    if not file_path:

        return jsonify({

            "success": False,

            "error":
                "No file path provided"

        }), 400


    # --------------------------------------------------------
    # Resolve the complete Windows path
    # --------------------------------------------------------

    file_path = os.path.abspath(
        os.path.expandvars(
            os.path.expanduser(
                file_path
            )
        )
    )


    # --------------------------------------------------------
    # Make sure the file actually exists
    # --------------------------------------------------------

    if not os.path.isfile(
        file_path
    ):

        return jsonify({

            "success": False,

            "error":
                "File does not exist",

            "path":
                file_path

        }), 404


    try:

        # ----------------------------------------------------
        # Windows Explorer
        #
        # /select, must be its own argument.
        # This tells Explorer to:
        #
        # 1. Open the containing folder
        # 2. Select/highlight the exact file
        # ----------------------------------------------------

        subprocess.Popen(

            [

                "explorer.exe",

                "/select,",

                file_path

            ],

            shell=False

        )


        return jsonify({

            "success":
                True,

            "path":
                file_path

        })


    except Exception as e:

        return jsonify({

            "success":
                False,

            "error":
                str(e),

            "path":
                file_path

        }), 500
# ============================================================
# DELETE FILE
# ============================================================

@app.route(
    "/delete",
    methods=["POST"]
)
def delete_file():

    data = request.get_json(
        silent=True
    ) or {}


    file_path = data.get(
        "file",
        ""
    ).strip()


    if not file_path:

        return jsonify({
            "error":
                "No file path provided"
        }), 400


    if not os.path.exists(
        file_path
    ):

        return jsonify({
            "error":
                "File does not exist"
        }), 404


    try:

        send2trash(
            file_path
        )


        remove_file(
            file_path
        )


        return jsonify({

            "success":
                True,

            "message":
                "File moved to Recycle Bin",

            "path":
                file_path

        })


    except Exception as e:

        return jsonify({

            "success":
                False,

            "error":
                str(e)

        }), 500


# ============================================================
# DATABASE STATUS
# ============================================================

@app.route("/status")
def status():

    connection = get_connection()

    cursor = connection.cursor()


    cursor.execute("""
        SELECT COUNT(*)
        FROM files
    """)

    file_count = cursor.fetchone()[0]


    cursor.execute("""
        SELECT COALESCE(
            SUM(file_size),
            0
        )
        FROM files
    """)

    total_storage = cursor.fetchone()[0]


    connection.close()


    return jsonify({

        "application":
            "Duplicate Guard",

        "database":
            DATABASE,

        "indexed_files":
            file_count,

        "total_storage":
            total_storage,

        "folders":
            get_folders(),

        "supported_extensions":
            sorted(
                SUPPORTED_EXTENSIONS
            )

    })


# ============================================================
# SETTINGS API
# ============================================================

@app.route(
    "/settings",
    methods=["GET"]
)
def get_settings():

    return jsonify(
        load_settings()
    )


@app.route(
    "/settings",
    methods=["POST"]
)
def update_settings():

    data = request.get_json(
        silent=True
    ) or {}

    if not isinstance(data, dict):

        return jsonify({
            "error":
                "Settings must be a JSON object."
        }), 400

    try:

        settings = load_settings_from_dict(
            data
        )

        import json

        with open(
            SETTINGS_FILE,
            "w",
            encoding="utf-8"
        ) as file:

            json.dump(
                settings,
                file,
                indent=4
            )

        return jsonify({
            "success":
                True,
            "settings":
                settings
        })

    except Exception as e:

        print(
            "[SETTINGS SAVE ERROR]",
            e
        )

        return jsonify({
            "success":
                False,
            "error":
                "Could not save settings."
        }), 500


# ============================================================
# HOME
# ============================================================

@app.route("/")
def home():

    return "Duplicate Guard is running!"


# ============================================================
# DASHBOARD
# ============================================================

@app.route("/dashboard")
def dashboard():

    return render_template(
        "dashboard.html"
    )


# ============================================================
# SMART DUPLICATE RECOMMENDATION
# ============================================================

def calculate_keep_score(
    file_path,
    file_name,
    modified_time
):

    score = 0

    reasons = []


    lower_name = file_name.lower()


    bad_patterns = [

        " (1)",
        " (2)",
        " (3)",
        " (4)",
        " (5)",
        " copy",
        "copy of ",
        "_copy",
        "-copy"

    ]


    has_copy_name = any(

        pattern in lower_name

        for pattern in bad_patterns

    )


    if has_copy_name:

        score -= 30

        reasons.append(
            "Filename looks like a duplicate copy"
        )

    else:

        score += 20

        reasons.append(
            "Normal filename"
        )


    downloads_folder = os.path.abspath(

        os.path.join(

            os.path.expanduser("~"),

            "Downloads"

        )

    ).lower()


    absolute_path = os.path.abspath(
        file_path
    ).lower()


    if absolute_path.startswith(
        downloads_folder
    ):

        score -= 20

        reasons.append(
            "Located in Downloads"
        )

    else:

        score += 20

        reasons.append(
            "Stored outside Downloads"
        )


    try:

        age_days = (

            time.time() -
            modified_time

        ) / 86400


        if age_days <= 1:

            score += 20

            reasons.append(
                "Modified recently"
            )

        elif age_days <= 7:

            score += 10

            reasons.append(
                "Modified within the last week"
            )

    except Exception:

        pass


    return score, reasons


# ============================================================
# FIND ALL DUPLICATE GROUPS
# ============================================================

def get_duplicate_groups():

    connection = get_connection()

    cursor = connection.cursor()


    cursor.execute("""
        SELECT
            file_hash,
            COUNT(*) AS file_count
        FROM files
        GROUP BY file_hash
        HAVING COUNT(*) > 1
        ORDER BY file_count DESC
    """)


    groups = cursor.fetchall()


    duplicate_groups = []


    for group_row in groups:

        file_hash = group_row[0]


        cursor.execute("""
            SELECT
                file_path,
                file_name,
                file_size,
                modified_time
            FROM files
            WHERE file_hash = ?
            ORDER BY file_path
        """, (
            file_hash,
        ))


        rows = cursor.fetchall()


        file_list = []


        for row in rows:

            path = row[0]

            name = row[1]

            size = row[2]

            modified = row[3]


            if not os.path.exists(
                path
            ):

                continue


            score, reasons = calculate_keep_score(

                    path,

                    name,

                    modified

                )


            file_list.append({

                "path":
                    path,

                "name":
                    name,

                "size":
                    size,

                "modified_time":
                    modified,

                "keep_score":
                    score,

                "recommendation_reasons":
                    reasons

            })


        if len(file_list) < 2:

            continue


        recommended_index = max(

            range(
                len(file_list)
            ),

            key=lambda index:
                file_list[index][
                    "keep_score"
                ]

        )


        total_size = sum(

            file["size"]

            for file in file_list

        )


        recommended_size = file_list[
                recommended_index
            ]["size"]


        wasted_space = (

            total_size -
            recommended_size

        )


        for index, file in enumerate(
            file_list
        ):

            file[
                "recommended"
            ] = (

                index ==
                recommended_index

            )


        duplicate_groups.append({

            "hash":
                file_hash,

            "count":
                len(file_list),

            "files":
                file_list,

            "recommended_index":
                recommended_index,

            "recommended_file":
                file_list[
                    recommended_index
                ]["path"],

            "wasted_space":
                wasted_space

        })


    connection.close()


    return duplicate_groups


# ============================================================
# DUPLICATE GROUPS API
# ============================================================

@app.route("/duplicates")
def duplicates():

    groups = get_duplicate_groups()


    total_wasted = sum(

        group["wasted_space"]

        for group in groups

    )


    return jsonify({

        "duplicate_groups":
            len(groups),

        "total_wasted_space":
            total_wasted,

        "groups":
            groups

    })


# ======================================================
# ACTIVITY - SAVE
# ======================================================

@app.route(
    "/activity",
    methods=["POST"]
)
def add_activity():

    data = request.get_json(
            silent=True
        ) or {}


    activity_type = (
        data.get("type") or ""
    ).strip()


    file_path = (
        data.get("file") or ""
    ).strip()


    existing_file = data.get(
            "existingFile"
        )


    similar_file = data.get(
            "similarFile"
        )


    if not activity_type or not file_path:

        return jsonify({

            "error":
                "Activity type and file are required."

        }), 400


    connection = get_connection()


    cursor = connection.cursor()


    cursor.execute("""
        INSERT INTO activity (
            activity_type,
            file_path,
            existing_file,
            similar_file,
            created_at
        )
        VALUES (?, ?, ?, ?, ?)
    """, (

        activity_type,

        file_path,

        existing_file,

        similar_file,

        time.time()

    ))


    connection.commit()


    activity_id = cursor.lastrowid


    connection.close()


    return jsonify({

        "success":
            True,

        "id":
            activity_id

    })


# ======================================================
# ACTIVITY - GET RECENT
# ======================================================

@app.route(
    "/activity",
    methods=["GET"]
)
def get_activity():

    try:

        limit = int(
                request.args.get(
                    "limit",
                    10
                )
            )

    except ValueError:

        limit = 10


    limit = max(
            1,
            min(
                limit,
                50
            )
        )


    connection = get_connection()


    cursor = connection.cursor()


    cursor.execute("""
        SELECT
            id,
            activity_type,
            file_path,
            existing_file,
            similar_file,
            created_at
        FROM activity
        ORDER BY created_at DESC
        LIMIT ?
    """, (
        limit,
    ))


    rows = cursor.fetchall()


    connection.close()


    activities = []


    for row in rows:

        activities.append({

            "id":
                row["id"],

            "type":
                row["activity_type"],

            "file":
                row["file_path"],

            "existingFile":
                row["existing_file"],

            "similarFile":
                row["similar_file"],

            "time":
                row["created_at"]

        })


    return jsonify({

        "activities":
            activities

    })


# ============================================================
# MAIN
# ============================================================

if __name__ == "__main__":

    print()

    print(
        "============================================"
    )

    print(
        "             DUPLICATE GUARD"
    )

    print(
        "============================================"
    )

    print()

    logger.info("Backend initialization started")


    create_database()


    downloads = os.path.abspath(

        os.path.join(

            os.path.expanduser("~"),

            "Downloads"

        )

    )


    connection = get_connection()


    cursor = connection.cursor()


    cursor.execute("""
        INSERT OR IGNORE INTO folders
        (
            folder_path,
            enabled
        )

        VALUES (?, 1)
    """, (

        downloads,

    ))


    connection.commit()

    connection.close()


    folders = get_folders()


    for folder in folders:

        if folder["enabled"]:

            if os.path.isdir(
                folder["path"]
            ):

                index_folder(
                    folder["path"]
                )


    observers = start_watchers()


    try:

        logger.info(
            "Starting Flask server on http://127.0.0.1:5000"
        )

        app.run(

            host="127.0.0.1",

            port=5000,

            debug=False,

            use_reloader=False

        )


    finally:

        for observer in observers:

            observer.stop()


        for observer in observers:

            observer.join()
