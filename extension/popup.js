// ======================================================
// DUPLICATE GUARD POPUP
// ======================================================

const SERVER =
    "http://127.0.0.1:5000";


// ======================================================
// SETTINGS
// ======================================================

const DEFAULT_SETTINGS = {

    duplicateNotifications: true,

    newFileNotifications: true,

    filenamePrecheck: true,

    shaVerification: true,

    duplicateDuration: 10,

    newFileDuration: 5

};


// ======================================================
// LOAD SETTINGS
// ======================================================

function loadSettings() {

    chrome.storage.local.get(
        ["duplicateGuardSettings"],
        (result) => {

            const settings = {

                ...DEFAULT_SETTINGS,

                ...(result.duplicateGuardSettings || {})

            };


            document
                .getElementById(
                    "duplicateNotifications"
                )
                .checked =
                settings.duplicateNotifications;


            document
                .getElementById(
                    "newFileNotifications"
                )
                .checked =
                settings.newFileNotifications;


            document
                .getElementById(
                    "filenamePrecheck"
                )
                .checked =
                settings.filenamePrecheck;


            document
                .getElementById(
                    "shaVerification"
                )
                .checked =
                settings.shaVerification;


            document
                .getElementById(
                    "duplicateDuration"
                )
                .value =
                settings.duplicateDuration;


            document
                .getElementById(
                    "newFileDuration"
                )
                .value =
                settings.newFileDuration;

        }
    );

}


// ======================================================
// SAVE SETTINGS
// ======================================================

function saveSettings() {

    const settings = {

        duplicateNotifications:

            document
                .getElementById(
                    "duplicateNotifications"
                )
                .checked,


        newFileNotifications:

            document
                .getElementById(
                    "newFileNotifications"
                )
                .checked,


        filenamePrecheck:

            document
                .getElementById(
                    "filenamePrecheck"
                )
                .checked,


        shaVerification:

            document
                .getElementById(
                    "shaVerification"
                )
                .checked,


        duplicateDuration:

            clampDuration(
                document
                    .getElementById(
                        "duplicateDuration"
                    )
                    .value
            ),


        newFileDuration:

            clampDuration(
                document
                    .getElementById(
                        "newFileDuration"
                    )
                    .value
            )

    };


    chrome.storage.local.set(

        {

            duplicateGuardSettings:
                settings

        },

        () => {

            document
                .getElementById(
                    "duplicateDuration"
                )
                .value =
                settings.duplicateDuration;


            document
                .getElementById(
                    "newFileDuration"
                )
                .value =
                settings.newFileDuration;


            showSettingsMessage(
                "✓ Settings saved"
            );

        }

    );

}


// ======================================================
// RESET SETTINGS
// ======================================================

function resetSettings() {

    chrome.storage.local.set(

        {

            duplicateGuardSettings:
                {
                    ...DEFAULT_SETTINGS
                }

        },

        () => {

            loadSettings();


            showSettingsMessage(
                "✓ Settings reset"
            );

        }

    );

}


// ======================================================
// LIMIT DURATION
// ======================================================

function clampDuration(value) {

    let number =
        Number(value);


    if (
        !Number.isFinite(number)
    ) {

        number = 5;

    }


    number =
        Math.round(number);


    return Math.min(
        60,
        Math.max(
            1,
            number
        )
    );

}


// ======================================================
// SETTINGS MESSAGE
// ======================================================

function showSettingsMessage(
    message
) {

    const element =
        document.getElementById(
            "settingsMessage"
        );


    element.textContent =
        message;


    setTimeout(
        () => {

            element.textContent =
                "";

        },
        2000
    );

}


// ======================================================
// TOGGLE SETTINGS
// ======================================================

function toggleSettings() {

    const panel =
        document.getElementById(
            "settingsPanel"
        );


    if (
        panel.style.display ===
        "none"
    ) {

        panel.style.display =
            "block";


        loadSettings();

    }

    else {

        panel.style.display =
            "none";

    }

}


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


            const keepButton =
                document.getElementById(
                    "keepDownload"
                );


            const revealButton =
                document.getElementById(
                    "revealExisting"
                );


            name.textContent =
                getFileName(
                    duplicate.newFile
                );


            path.textContent =
                duplicate.existingFile ||
                "Existing file path unavailable.";


            container.style.display =
                "block";


            openButton.onclick =
                () => {

                    openExistingFile(
                        duplicate.existingFile
                    );

                };


            revealButton.onclick =
                () => {

                    revealExistingFile(
                        duplicate.existingFile
                    );

                };


            keepButton.onclick =
                () => {

                    keepButton.textContent =
                        "✓ Download Kept";


                    keepButton.disabled =
                        true;

                };

        }

    );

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
                await response.json()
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
// LOAD DOWNLOAD HISTORY
// ======================================================

function loadHistory() {

    chrome.storage.local.get(

        ["downloadHistory"],

        (result) => {

            if (
                chrome.runtime.lastError
            ) {

                console.error(
                    chrome.runtime.lastError
                );

                return;

            }


            const history =
                result.downloadHistory || [];


            const container =
                document.getElementById(
                    "historyList"
                );


            container.innerHTML =
                "";


            if (
                history.length === 0
            ) {

                container.innerHTML = `

                    <div
                        style="
                            color:#999;
                            font-size:10px;
                            padding:8px 0;
                        "
                    >

                        No download activity yet.

                    </div>

                `;

                return;

            }


            history.forEach(
                (activity) => {

                    const item =
                        document.createElement(
                            "div"
                        );


                    item.className =
                        "history-item";


                    const type =
                        activity.type;


                    let typeText =
                        "🟢 NEW FILE";


                    let typeClass =
                        "new";


                    if (
                        type ===
                        "duplicate"
                    ) {

                        typeText =
                            "⚠️ DUPLICATE";

                        typeClass =
                            "duplicate";

                    }

                    else if (
                        type ===
                        "similar"
                    ) {

                        typeText =
                            "ℹ️ SIMILAR NAME";

                        typeClass =
                            "similar";

                    }


                    const existingFile =
                        activity.existingFile ||
                        activity.similarFile;


                    let existingHtml =
                        "";


                    if (
                        existingFile
                    ) {

                        existingHtml = `

                            <div
                                class="history-existing"
                            >

                                Existing:
                                ${escapeHtml(
                                    existingFile
                                )}

                            </div>

                        `;

                    }


                    let openButtonHtml =
                        "";


                    if (
                        existingFile
                    ) {

                        openButtonHtml = `

                            <button
                                class="history-open"
                                data-path="${escapeAttribute(
                                    existingFile
                                )}"
                            >

                                📂 Open Existing

                            </button>

                        `;

                    }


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


            container
                .querySelectorAll(
                    ".history-open"
                )
                .forEach(
                    (button) => {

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
                await response.json()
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
        (extension) => {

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
            Math.log(bytes) /
            Math.log(1024)
        );


    return (
        bytes /
        Math.pow(
            1024,
            index
        )
    ).toFixed(2)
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
                hour: "2-digit",
                minute: "2-digit"
            }
        );

    }


    return date.toLocaleDateString(
        [],
        {
            day: "2-digit",
            month: "short"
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
// SETTINGS BUTTON
// ======================================================

document
    .getElementById(
        "settingsButton"
    )
    .addEventListener(
        "click",
        () => {

            toggleSettings();

        }
    );


// ======================================================
// SAVE SETTINGS BUTTON
// ======================================================

document
    .getElementById(
        "saveSettings"
    )
    .addEventListener(
        "click",
        () => {

            saveSettings();

        }
    );


// ======================================================
// RESET SETTINGS BUTTON
// ======================================================

document
    .getElementById(
        "resetSettings"
    )
    .addEventListener(
        "click",
        () => {

            resetSettings();

        }
    );


// ======================================================
// INITIALIZE
// ======================================================

loadData();

loadLastDuplicate();

loadHistory();

loadSettings();