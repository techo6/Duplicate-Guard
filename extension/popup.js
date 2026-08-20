// ======================================================
// DUPLICATE GUARD POPUP
// ======================================================

const SERVER =
    "http://127.0.0.1:5000";


// ======================================================
// LOAD DASHBOARD DATA
// ======================================================

async function loadData() {

    try {

        const statusResponse =
            await fetch(

                SERVER +
                "/status?time=" +
                Date.now()

            );


        if (!statusResponse.ok) {

            throw new Error(
                "Status API error"
            );

        }


        const data =
            await statusResponse.json();


        const duplicateResponse =
            await fetch(

                SERVER +
                "/duplicates?time=" +
                Date.now()

            );


        if (!duplicateResponse.ok) {

            throw new Error(
                "Duplicate API error"
            );

        }


        const duplicateData =
            await duplicateResponse.json();


        setServerStatus(
            true
        );


        document
            .getElementById(
                "fileCount"
            )
            .textContent =
            data.indexed_files;


        document
            .getElementById(
                "duplicateCount"
            )
            .textContent =
            duplicateData.duplicate_groups;


        document
            .getElementById(
                "wastedSpace"
            )
            .textContent =
            formatBytes(
                duplicateData.total_wasted_space
            );


        displayExtensions(
            data.supported_extensions
        );

    }

    catch (error) {

        console.error(
            "Duplicate Guard:",
            error
        );


        setServerStatus(
            false
        );


        document
            .getElementById(
                "fileCount"
            )
            .textContent =
            "-";


        document
            .getElementById(
                "duplicateCount"
            )
            .textContent =
            "-";


        document
            .getElementById(
                "wastedSpace"
            )
            .textContent =
            "-";

    }

}


// ======================================================
// SERVER STATUS
// ======================================================

function setServerStatus(
    online
) {

    const status =
        document.getElementById(
            "status"
        );


    const text =
        document.getElementById(
            "statusText"
        );


    if (online) {

        status.classList.remove(
            "offline"
        );


        text.textContent =
            "Protection Active";

    }

    else {

        status.classList.add(
            "offline"
        );


        text.textContent =
            "Duplicate Guard Offline";

    }

}


// ======================================================
// LOAD LAST DUPLICATE
// ======================================================

function loadLastDuplicate() {

    chrome.storage.local.get(

        ["lastDuplicate"],

        (result) => {

            if (
                chrome.runtime.lastError
            ) {

                console.error(
                    chrome.runtime.lastError
                );

                return;

            }


            const duplicate =
                result.lastDuplicate;


            if (!duplicate) {

                return;

            }


            const container =
                document.getElementById(
                    "recentDuplicate"
                );


            const name =
                document.getElementById(
                    "recentName"
                );


            const path =
                document.getElementById(
                    "recentPath"
                );


            const openButton =
                document.getElementById(
                    "openExisting"
                );


            const revealButton =
                document.getElementById(
                    "revealExisting"
                );


            const keepButton =
                document.getElementById(
                    "keepDownload"
                );


            if (
                container &&
                name &&
                path
            ) {

                container.style.display =
                    "block";


                name.textContent =
                    getFileName(
                        duplicate.newFile
                    );


                path.textContent =
                    duplicate.existingFile ||
                    "Existing file unavailable.";

            }


            // ------------------------------------------
            // OPEN EXISTING
            // ------------------------------------------

            if (
                openButton
            ) {

                openButton.onclick =
                    () => {

                        openExistingFile(

                            duplicate.existingFile

                        );

                    };

            }


            // ------------------------------------------
            // SHOW FOLDER
            // ------------------------------------------

            if (
                revealButton
            ) {

                revealButton.onclick =
                    () => {

                        revealExistingFile(

                            duplicate.existingFile

                        );

                    };

            }


            // ------------------------------------------
            // KEEP DOWNLOAD
            // ------------------------------------------

            if (
                keepButton
            ) {

                keepButton.onclick =
                    () => {

                        keepDownload(
                            duplicate.newFile
                        );

                    };

            }

        }

    );

}


// ======================================================
// OPEN EXISTING FILE
// ======================================================

async function openExistingFile(
    filePath
) {

    if (!filePath) {

        alert(
            "Existing file path is unavailable."
        );

        return;

    }


    try {

        const response =
            await fetch(

                SERVER +
                "/open",

                {

                    method:
                        "POST",

                    headers: {

                        "Content-Type":
                            "application/json"

                    },

                    body:
                        JSON.stringify({

                            file:
                                filePath

                        })

                }

            );


        if (!response.ok) {

            const result =
                await response
                    .json()
                    .catch(
                        () => ({})
                    );


            throw new Error(

                result.error ||
                "Could not open file."

            );

        }

    }

    catch (error) {

        console.error(
            error
        );


        alert(
            error.message
        );

    }

}


// ======================================================
// REVEAL EXISTING FILE
// ======================================================

async function revealExistingFile(
    filePath
) {

    if (!filePath) {

        alert(
            "Existing file path is unavailable."
        );

        return;

    }


    try {

        const response =
            await fetch(

                SERVER +
                "/reveal",

                {

                    method:
                        "POST",

                    headers: {

                        "Content-Type":
                            "application/json"

                    },

                    body:
                        JSON.stringify({

                            file:
                                filePath

                        })

                }

            );


        if (!response.ok) {

            const result =
                await response
                    .json()
                    .catch(
                        () => ({})
                    );


            throw new Error(

                result.error ||
                "Could not reveal file."

            );

        }

    }

    catch (error) {

        console.error(
            error
        );


        alert(
            error.message
        );

    }

}


// ======================================================
// KEEP DOWNLOAD
// ======================================================

async function keepDownload(
    filePath
) {

    if (!filePath) {

        return;

    }


    try {

        const response =
            await fetch(

                SERVER +
                "/keep",

                {

                    method:
                        "POST",

                    headers: {

                        "Content-Type":
                            "application/json"

                    },

                    body:
                        JSON.stringify({

                            file:
                                filePath

                        })

                }

            );


        if (!response.ok) {

            const result =
                await response
                    .json()
                    .catch(
                        () => ({})
                    );


            throw new Error(

                result.error ||
                "Could not keep download."

            );

        }


        const container =
            document.getElementById(
                "recentDuplicate"
            );


        if (container) {

            container.style.display =
                "none";

        }

    }

    catch (error) {

        console.error(
            error
        );


        alert(
            error.message
        );

    }

}


// ======================================================
// DISPLAY EXTENSIONS
// ======================================================

function displayExtensions(
    extensions
) {

    const container =
        document.getElementById(
            "extensions"
        );


    container.innerHTML =
        "";


    if (
        !extensions ||
        extensions.length === 0
    ) {

        container.textContent =
            "None";

        return;

    }


    extensions.forEach(

        (
            extension
        ) => {

            const span =
                document.createElement(
                    "span"
                );


            span.className =
                "extension";


            span.textContent =
                extension;


            container.appendChild(
                span
            );

        }

    );

}


// ======================================================
// FORMAT FILE SIZE
// ======================================================

function formatBytes(
    bytes
) {

    if (
        bytes === null ||
        bytes === undefined ||
        bytes <= 0
    ) {

        return "0 B";

    }


    const units = [

        "B",
        "KB",
        "MB",
        "GB",
        "TB"

    ];


    const index =
        Math.floor(

            Math.log(
                bytes
            ) /
            Math.log(
                1024
            )

        );


    return (

        bytes /
        Math.pow(
            1024,
            index
        )

    )
        .toFixed(2)
        + " "
        + units[index];

}


// ======================================================
// GET FILE NAME
// ======================================================

function getFileName(
    filePath
) {

    if (!filePath) {

        return "Unknown file";

    }


    return filePath
        .split("\\")
        .pop();

}


// ======================================================
// LOAD HISTORY
// ======================================================

function loadHistory() {

    chrome.storage.local.get(

        ["downloadHistory"],

        (result) => {

            const container =
                document.getElementById(
                    "historyList"
                );


            if (!container) {

                return;

            }


            const history =
                result.downloadHistory ||
                [];


            container.innerHTML =
                "";


            if (
                history.length === 0
            ) {

                container.innerHTML = `

                    <div
                        style="
                            color:#888;
                            font-size:11px;
                            text-align:center;
                            padding:12px;
                        "
                    >

                        No recent activity.

                    </div>

                `;


                return;

            }


            history.forEach(

                (
                    activity
                ) => {

                    const item =
                        document.createElement(
                            "div"
                        );


                    item.className =
                        "history-item";


                    let typeText =
                        "New File";


                    let typeClass =
                        "new";


                    let icon =
                        "🟢";


                    if (
                        activity.type ===
                        "duplicate"
                    ) {

                        typeText =
                            "Duplicate";

                        typeClass =
                            "duplicate";

                        icon =
                            "⚠️";

                    }


                    else if (
                        activity.type ===
                        "similar"
                    ) {

                        typeText =
                            "Similar";

                        typeClass =
                            "similar";

                        icon =
                            "ℹ️";

                    }


                    const existingHtml =

                        activity.existingFile

                            ? `

                                <div
                                    class="history-existing"
                                >

                                    Existing:
                                    ${escapeHtml(
                                        activity
                                            .existingFile
                                    )}

                                </div>

                            `

                            : "";


                    const openButtonHtml =

                        activity.existingFile

                            ? `

                                <button
                                    class="history-open"
                                    data-path="${escapeAttribute(
                                        activity
                                            .existingFile
                                    )}"
                                >

                                    📂 Open Existing

                                </button>

                            `

                            : "";


                    item.innerHTML = `

                        <div
                            class="history-top"
                        >

                            <div
                                class="
                                    history-type
                                    ${typeClass}
                                "
                            >

                                ${icon}
                                ${typeText}

                            </div>


                            <div
                                class="history-time"
                            >

                                ${formatTime(
                                    activity.time
                                )}

                            </div>

                        </div>


                        <div
                            class="history-file"
                        >

                            ${escapeHtml(
                                getFileName(
                                    activity.file
                                )
                            )}

                        </div>


                        ${existingHtml}


                        ${openButtonHtml}

                    `;


                    container.appendChild(
                        item
                    );

                }

            );


            // ------------------------------------------
            // HISTORY OPEN BUTTONS
            // ------------------------------------------

            container
                .querySelectorAll(
                    ".history-open"
                )
                .forEach(

                    (
                        button
                    ) => {

                        button.addEventListener(

                            "click",

                            () => {

                                openExistingFile(

                                    button
                                        .dataset
                                        .path

                                );

                            }

                        );

                    }

                );

        }

    );

}


// ======================================================
// FORMAT TIME
// ======================================================

function formatTime(
    timestamp
) {

    if (!timestamp) {

        return "";

    }


    const date =
        new Date(
            timestamp
        );


    const now =
        new Date();


    const sameDay =
        date.toDateString() ===
        now.toDateString();


    if (sameDay) {

        return date.toLocaleTimeString(

            [],

            {

                hour:
                    "2-digit",

                minute:
                    "2-digit"

            }

        );

    }


    return date.toLocaleDateString(

        [],

        {

            day:
                "2-digit",

            month:
                "short"

        }

    );

}


// ======================================================
// ESCAPE HTML
// ======================================================

function escapeHtml(
    text
) {

    const div =
        document.createElement(
            "div"
        );


    div.textContent =
        text || "";


    return div.innerHTML;

}


// ======================================================
// ESCAPE ATTRIBUTE
// ======================================================

function escapeAttribute(
    text
) {

    return String(
        text || ""
    )

        .replace(
            /&/g,
            "&amp;"
        )

        .replace(
            /"/g,
            "&quot;"
        )

        .replace(
            /</g,
            "&lt;"
        )

        .replace(
            />/g,
            "&gt;"
        );

}


// ======================================================
// CLEAR HISTORY
// ======================================================

document
    .getElementById(
        "clearHistory"
    )
    .addEventListener(

        "click",

        () => {

            const confirmed =
                confirm(
                    "Clear all download history?"
                );


            if (!confirmed) {

                return;

            }


            chrome.storage.local.remove(

                ["downloadHistory"],

                () => {

                    loadHistory();

                }

            );

        }

    );


// ======================================================
// OPEN DASHBOARD
// ======================================================

document
    .getElementById(
        "dashboardButton"
    )
    .addEventListener(

        "click",

        () => {

            chrome.tabs.create({

                url:
                    SERVER +
                    "/dashboard"

            });

        }

    );


// ======================================================
// REFRESH
// ======================================================

document
    .getElementById(
        "refreshButton"
    )
    .addEventListener(

        "click",

        () => {

            loadData();

            loadLastDuplicate();

            loadHistory();

        }

    );


// ======================================================
// INITIALIZE
// ======================================================

loadData();

loadLastDuplicate();

loadHistory();