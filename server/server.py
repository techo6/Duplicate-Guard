from flask import Flask, jsonify, request
import os
import hashlib
import sqlite3

app = Flask(__name__)


# ==================================================
# CONFIGURATION
# ==================================================

DATABASE = "files.db"

DOWNLOADS_FOLDER = os.path.join(
    os.path.expanduser("~"),
    "Downloads"
)

# File types we currently support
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
        CREATE INDEX IF NOT EXISTS
        idx_file_hash
        ON files(file_hash)
    """)

    connection.commit()

    connection.close()


# ==================================================
# CORS
# ==================================================

@app.after_request
def add_cors_headers(response):

    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"

    return response


# ==================================================
# FILE TYPE CHECK
# ==================================================

def is_supported_file(file_path):

    extension = os.path.splitext(file_path)[1].lower()

    return extension in SUPPORTED_EXTENSIONS


# ==================================================
# HASH CALCULATION
# ==================================================

def calculate_hash(file_path):

    sha256 = hashlib.sha256()

    with open(file_path, "rb") as file:

        while True:

            data = file.read(1024 * 1024)

            if not data:
                break

            sha256.update(data)

    return sha256.hexdigest()


# ==================================================
# INDEX ONE FILE
# ==================================================

def index_file(file_path):

    if not os.path.isfile(file_path):
        return None

    if not is_supported_file(file_path):
        return None

    try:

        file_hash = calculate_hash(file_path)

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

        return file_hash

    except Exception as e:

        print("Could not index:", file_path)
        print(e)

        return None


# ==================================================
# FIND FILES
# ==================================================

def find_files(folder):

    found_files = []

    if not os.path.exists(folder):
        return found_files

    for root, directories, files in os.walk(folder):

        for file in files:

            file_path = os.path.join(root, file)

            if is_supported_file(file_path):

                found_files.append(file_path)

    return found_files


# ==================================================
# INDEX FOLDER
# ==================================================

def index_folder(folder):

    files = find_files(folder)

    count = 0

    for file_path in files:

        result = index_file(file_path)

        if result:
            count += 1

    return count


# ==================================================
# FIND DUPLICATES
# ==================================================

def find_duplicates(file_hash, current_file):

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
        os.path.abspath(current_file)
    ))

    results = cursor.fetchall()

    connection.close()

    duplicates = []

    for path, name in results:

        # Make sure old database entries still exist
        if os.path.exists(path):

            duplicates.append({
                "path": path,
                "name": name
            })

    return duplicates


# ==================================================
# CHECK FILE
# ==================================================

@app.route("/check")
def check_file():

    file_path = request.args.get("file")

    if not file_path:

        return jsonify({
            "error": "No file path provided"
        }), 400


    if not os.path.exists(file_path):

        return jsonify({
            "error": "File does not exist"
        }), 404


    if not is_supported_file(file_path):

        return jsonify({
            "supported": False,
            "duplicate": False,
            "message": "File type is not currently supported."
        })


    try:

        file_hash = calculate_hash(file_path)

        duplicates = find_duplicates(
            file_hash,
            file_path
        )


        # Add current file to database
        index_file(file_path)


        return jsonify({

            "supported": True,

            "duplicate": len(duplicates) > 0,

            "file_name":
                os.path.basename(file_path),

            "file_path":
                os.path.abspath(file_path),

            "file_type":
                os.path.splitext(file_path)[1].lower(),

            "hash":
                file_hash,

            "duplicates":
                duplicates

        })


    except Exception as e:

        return jsonify({
            "error": str(e)
        }), 500


# ==================================================
# OPEN FILE
# ==================================================

@app.route("/open", methods=["POST"])
def open_file():

    data = request.get_json()

    file_path = data.get("file")


    if not file_path:

        return jsonify({
            "error": "No file path provided"
        }), 400


    if not os.path.exists(file_path):

        return jsonify({
            "error": "File does not exist"
        }), 404


    try:

        os.startfile(file_path)

        return jsonify({
            "success": True
        })

    except Exception as e:

        return jsonify({
            "error": str(e)
        }), 500


# ==================================================
# DELETE FILE
# ==================================================

@app.route("/delete", methods=["POST"])
def delete_file():

    data = request.get_json()

    file_path = data.get("file")


    if not file_path:

        return jsonify({
            "error": "No file path provided"
        }), 400


    if not os.path.exists(file_path):

        return jsonify({
            "error": "File does not exist"
        }), 404


    try:

        os.remove(file_path)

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

        return jsonify({
            "success": True
        })


    except Exception as e:

        return jsonify({
            "error": str(e)
        }), 500


# ==================================================
# INDEX DOWNLOADS
# ==================================================

@app.route("/index")
def index_downloads():

    count = index_folder(
        DOWNLOADS_FOLDER
    )

    return jsonify({

        "success": True,

        "folder":
            DOWNLOADS_FOLDER,

        "files_indexed":
            count

    })


# ==================================================
# DATABASE STATUS
# ==================================================

@app.route("/status")
def status():

    connection = get_connection()

    cursor = connection.cursor()

    cursor.execute("""
        SELECT COUNT(*)
        FROM files
    """)

    count = cursor.fetchone()[0]

    connection.close()

    return jsonify({

        "database": DATABASE,

        "indexed_files": count,

        "supported_extensions":
            sorted(SUPPORTED_EXTENSIONS)

    })


# ==================================================
# HOME
# ==================================================

@app.route("/")
def home():

    return "PDF Duplicate Guard is running!"


# ==================================================
# START
# ==================================================

if __name__ == "__main__":

    create_database()

    print()
    print("========================================")
    print("     PDF Duplicate Guard")
    print("========================================")
    print()
    print("Database:", DATABASE)
    print("Downloads:", DOWNLOADS_FOLDER)
    print()
    print("Supported file types:")

    for extension in sorted(SUPPORTED_EXTENSIONS):

        print(" ", extension)

    print()

    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )