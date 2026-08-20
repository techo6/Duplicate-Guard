import os
import time
import sqlite3

from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler


# ==================================================
# CONFIGURATION
# ==================================================

DATABASE = "files.db"

WATCH_FOLDER = os.path.join(
    os.path.expanduser("~"),
    "Downloads"
)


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


# ==================================================
# DATABASE
# ==================================================

def get_connection():

    return sqlite3.connect(DATABASE)


# ==================================================
# HASH
# ==================================================

import hashlib


def calculate_hash(file_path):

    sha256 = hashlib.sha256()

    try:

        with open(file_path, "rb") as file:

            while True:

                data = file.read(1024 * 1024)

                if not data:
                    break

                sha256.update(data)

        return sha256.hexdigest()

    except Exception:

        return None


# ==================================================
# CHECK FILE TYPE
# ==================================================

def is_supported_file(file_path):

    extension = os.path.splitext(
        file_path
    )[1].lower()

    return extension in SUPPORTED_EXTENSIONS


# ==================================================
# ADD / UPDATE FILE
# ==================================================

def add_file(file_path):

    if not os.path.isfile(file_path):
        return

    if not is_supported_file(file_path):
        return


    # Wait until download/copy finishes
    time.sleep(1)


    file_hash = calculate_hash(file_path)

    if file_hash is None:
        return


    try:

        file_name = os.path.basename(file_path)

        file_size = os.path.getsize(file_path)

        modified_time = os.path.getmtime(file_path)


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

            os.path.abspath(file_path),

            file_name,

            file_size,

            modified_time

        ))


        connection.commit()

        connection.close()


        print(
            "[ADDED]",
            file_path
        )


    except Exception as e:

        print(
            "[ERROR]",
            file_path,
            e
        )


# ==================================================
# REMOVE FILE
# ==================================================

def remove_file(file_path):

    try:

        connection = get_connection()

        cursor = connection.cursor()


        cursor.execute("""
            DELETE FROM files
            WHERE file_path = ?
        """, (
            os.path.abspath(file_path),
        ))


        connection.commit()

        connection.close()


        print(
            "[REMOVED]",
            file_path
        )


    except Exception as e:

        print(
            "[ERROR]",
            e
        )


# ==================================================
# EVENT HANDLER
# ==================================================

class FileChangeHandler(
    FileSystemEventHandler
):


    def on_created(self, event):

        if event.is_directory:
            return

        add_file(event.src_path)


    def on_modified(self, event):

        if event.is_directory:
            return

        add_file(event.src_path)


    def on_deleted(self, event):

        if event.is_directory:
            return

        remove_file(event.src_path)


    def on_moved(self, event):

        if event.is_directory:
            return


        # Remove old path
        remove_file(event.src_path)


        # Add new path
        add_file(event.dest_path)


# ==================================================
# START WATCHER
# ==================================================

if __name__ == "__main__":

    print()
    print("====================================")
    print("       PDF Duplicate Guard")
    print("       File Watcher")
    print("====================================")
    print()

    print(
        "Watching:",
        WATCH_FOLDER
    )

    print()

    event_handler = FileChangeHandler()

    observer = Observer()

    observer.schedule(
        event_handler,
        WATCH_FOLDER,
        recursive=True
    )

    observer.start()


    try:

        while True:

            time.sleep(1)

    except KeyboardInterrupt:

        print()
        print("Stopping watcher...")

        observer.stop()


    observer.join()