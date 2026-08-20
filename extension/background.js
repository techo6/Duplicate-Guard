console.log("Duplicate Guard started.");


// ======================================================
// SERVER
// ======================================================

const SERVER =
    "http://127.0.0.1:5000";


// ======================================================
// SERVER CONNECTION STATE
// ======================================================

let serverOfflineUntil = 0;

const SERVER_RETRY_DELAY =
    10000; // 10 seconds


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
// GET SETTINGS
// ======================================================

async function getSettings() {

    let settings = {
        ...DEFAULT_SETTINGS
    };


    // --------------------------------------------------
    // 1. Read local extension settings first
    // --------------------------------------------------

    try {

        const localResult =
            await chrome.storage.local.get(
                ["duplicateGuardSettings"]
            );


        settings = {

            ...settings,

            ...(localResult.duplicateGuardSettings || {})

        };

    }

    catch (error) {

        console.warn(
            "Could not read local settings."
        );

    }


    // --------------------------------------------------
    // 2. Get latest settings from Flask
    // --------------------------------------------------

    const serverResponse =
    await serverRequest(
        "/settings"
    );


if (
    serverResponse &&
    typeof serverResponse === "object"
) {

    // Flask currently returns the settings directly:
    //
    // {
    //     duplicateNotifications: true,
    //     newFileNotifications: true,
    //     filenamePrecheck: true,
    //     shaVerification: true,
    //     duplicateDuration: 20,
    //     newFileDuration: 4
    // }
    //
    // Also support a wrapped response just in case.

    const serverSettings =

        serverResponse.settings &&
        typeof serverResponse.settings === "object"

            ? serverResponse.settings

            : serverResponse;


    settings = {

        ...settings,

        ...serverSettings

    };


    try {

        await chrome.storage.local.set({

            duplicateGuardSettings:
                settings

        });

    }

    catch (error) {

        console.warn(
            "Could not synchronize local settings."
        );

    }

}


    return settings;

}


// ======================================================
// SAFE SERVER REQUEST
// ======================================================

async function serverRequest(
    endpoint,
    options = {}
) {

    if (
        Date.now() <
        serverOfflineUntil
    ) {

        return null;

    }


    const controller =
        new AbortController();


    const timeout =
        setTimeout(

            () => {

                controller.abort();

            },

            2000

        );


    try {

        const response =
            await fetch(

                SERVER + endpoint,

                {

                    ...options,

                    signal:
                        controller.signal

                }

            );


        clearTimeout(
            timeout
        );


        if (!response.ok) {

            console.warn(
                "Duplicate Guard server returned:",
                response.status
            );


            serverOfflineUntil =
                Date.now() +
                SERVER_RETRY_DELAY;


            return null;

        }


        serverOfflineUntil =
            0;


        return await response.json();

    }

    catch (error) {

        clearTimeout(
            timeout
        );


        serverOfflineUntil =
            Date.now() +
            SERVER_RETRY_DELAY;


        console.log(
            "Duplicate Guard server is offline."
        );


        return null;

    }

}


// ======================================================
// SAFE DURATION
// ======================================================

function clampDuration(
    value,
    fallback
) {

    const number =
        Number(value);


    if (
        !Number.isFinite(number)
    ) {

        return fallback;

    }


    return Math.min(

        60,

        Math.max(

            1,

            Math.round(
                number
            )

        )

    );

}


// ======================================================
// NOTIFICATION DATA
// ======================================================

const notificationData = {};


// ======================================================
// NOTIFICATION TIMERS
// ======================================================

const notificationTimers = {};


// ======================================================
// NOTIFICATION CLEANUP
// ======================================================

function clearNotificationState(
    notificationId,
    clearChromeNotification = true
) {

    // --------------------------------------------------
    // Clear timer
    // --------------------------------------------------

    if (
        notificationTimers[
            notificationId
        ]
    ) {

        clearTimeout(
            notificationTimers[
                notificationId
            ]
        );


        delete notificationTimers[
            notificationId
        ];

    }


    // --------------------------------------------------
    // Clear Chrome notification
    // --------------------------------------------------

    if (
        clearChromeNotification
    ) {

        try {

            chrome.notifications.clear(
                notificationId
            );

        }

        catch (error) {

            console.warn(
                "Could not clear notification:",
                notificationId
            );

        }

    }


    // --------------------------------------------------
    // Remove notification data
    // --------------------------------------------------

    delete notificationData[
        notificationId
    ];

}


// ======================================================
// SCHEDULE NOTIFICATION CLEANUP
// ======================================================

function scheduleNotificationCleanup(
    notificationId,
    duration
) {

    // --------------------------------------------------
    // If an old timer exists, remove it first.
    // --------------------------------------------------

    if (
        notificationTimers[
            notificationId
        ]
    ) {

        clearTimeout(
            notificationTimers[
                notificationId
            ]
        );

    }


    notificationTimers[
        notificationId
    ] = setTimeout(

        () => {

            clearNotificationState(
                notificationId,
                true
            );

        },

        duration * 1000

    );

}


// ======================================================
// PER-DOWNLOAD TEMPORARY STATE
// ======================================================

const earlyDuplicates = {};


// ======================================================
// SUPPORTED FILE EXTENSIONS
// ======================================================

const supportedExtensions = [

    ".pdf",

    ".doc",
    ".docx",

    ".ppt",
    ".pptx",

    ".xls",
    ".xlsx",

    ".txt",
    ".csv",
    ".rtf",

    ".odt",
    ".ods",
    ".odp",

    ".epub",

    ".jpg",
    ".jpeg",
    ".png",
    ".gif",
    ".webp",

    ".zip",
    ".rar",
    ".7z"

];


// ======================================================
// CHECK SUPPORTED FILE
// ======================================================

function isSupportedFile(
    filePath
) {

    if (!filePath) {

        return false;

    }


    const lowerPath =
        filePath.toLowerCase();


    return supportedExtensions.some(

        extension =>
            lowerPath.endsWith(
                extension
            )

    );

}


// ======================================================
// GET FILE NAME
// ======================================================

function getFileName(
    filePath
) {

    if (!filePath) {

        return "";

    }


    return filePath
        .split("\\")
        .pop();

}


// ======================================================
// SAVE DOWNLOAD HISTORY
// ======================================================

async function saveActivity(
    activity
) {

    // --------------------------------------------------
    // SAVE LOCALLY
    // --------------------------------------------------

    try {

        const result =
            await chrome.storage.local.get(
                ["downloadHistory"]
            );


        let history =
            result.downloadHistory || [];


        history.unshift(
            activity
        );


        history =
            history.slice(
                0,
                10
            );


        await chrome.storage.local.set({

            downloadHistory:
                history

        });

    }

    catch (error) {

        console.warn(
            "Could not save local download history."
        );

    }


    // --------------------------------------------------
    // SYNC WITH DASHBOARD
    // --------------------------------------------------

    await serverRequest(

        "/activity",

        {

            method:
                "POST",

            headers: {

                "Content-Type":
                    "application/json"

            },

            body:
                JSON.stringify({

                    type:
                        activity.type,

                    file:
                        activity.file,

                    existingFile:
                        activity.existingFile ||
                        null,

                    similarFile:
                        activity.similarFile ||
                        null,

                    time:
                        activity.time ||
                        Date.now()

                })

        }

    );

}


// ======================================================
// EARLY FILENAME CHECK
// ======================================================

async function checkDownloadFilename(
    download
) {

    if (
        !download ||
        !download.filename
    ) {

        return;

    }


    const filePath =
        download.filename;


    if (
        !isSupportedFile(
            filePath
        )
    ) {

        return;

    }


    const settings =
        await getSettings();


    if (
        !settings.filenamePrecheck
    ) {

        console.log(
            "Filename pre-check disabled."
        );

        return;

    }


    const fileName =
        getFileName(
            filePath
        );


    const result =
        await serverRequest(

            "/check-name?filename=" +
            encodeURIComponent(
                fileName
            )

        );


    if (!result) {

        return;

    }


    console.log(
        "Early filename check:",
        result
    );


    if (
        result.duplicate
    ) {

        // ------------------------------------------------
        // Store state using THIS download ID.
        // ------------------------------------------------

        earlyDuplicates[
            download.id
        ] = {

            newFile:
                filePath,

            existingFile:
                result.existing_file ||
                (
                    result.duplicates &&
                    result.duplicates.length > 0
                        ? result.duplicates[0].path
                        : null
                ),

            detectedAt:
                Date.now()

        };


        console.log(
            "Possible duplicate:",
            result.existing_file
        );

    }

}


// ======================================================
// DOWNLOAD STARTED
// ======================================================

chrome.downloads.onCreated.addListener(

    async (
        download
    ) => {

        console.log(
            "Download started:",
            download.filename
        );


        try {

            await checkDownloadFilename(
                download
            );

        }

        catch (error) {

            console.warn(
                "Filename check failed."
            );

        }

    }

);


// ======================================================
// DOWNLOAD COMPLETED
// ======================================================

chrome.downloads.onChanged.addListener(

    async (
        change
    ) => {

        if (
            !change.state ||
            change.state.current !==
                "complete"
        ) {

            return;

        }


        const downloads =
            await chrome.downloads.search({

                id:
                    change.id

            });


        if (
            downloads.length === 0
        ) {

            return;

        }


        const download =
            downloads[0];


        const filePath =
            download.filename;


        console.log(
            "Download completed:",
            filePath
        );


        if (
            !isSupportedFile(
                filePath
            )
        ) {

            console.log(
                "Unsupported file:",
                filePath
            );

            return;

        }


        const settings =
            await getSettings();


        // --------------------------------------------------
        // Get ONLY this download's temporary state.
        // --------------------------------------------------

        const earlyDuplicate =
            earlyDuplicates[
                download.id
            ];


        const filenameMatch =
            Boolean(
                earlyDuplicate
            );


        // ==================================================
        // FINAL CHECK
        // ==================================================

        try {

            let result;


            // ------------------------------------------------
            // SHA-256 ENABLED
            // ------------------------------------------------

            if (
                settings.shaVerification
            ) {

                result =
                    await serverRequest(

                        "/check?file=" +
                        encodeURIComponent(
                            filePath
                        )

                    );


                if (!result) {

                    console.log(
                        "Server unavailable. Download remains untouched."
                    );


                    delete earlyDuplicates[
                        download.id
                    ];


                    return;

                }

            }


            // ------------------------------------------------
            // SHA-256 DISABLED
            // ------------------------------------------------

            else {

                result = {

                    duplicate:
                        Boolean(
                            filenameMatch
                        ),

                    existing_file:
                        filenameMatch
                            ? earlyDuplicate.existingFile
                            : null

                };

            }


            console.log(
                "Final duplicate check:",
                result
            );


            // ==================================================
            // CONFIRMED DUPLICATE
            // ==================================================

            if (
                result.duplicate
            ) {

                const existingFile =
                    result.existing_file ||
                    (
                        result.duplicates &&
                        result.duplicates.length > 0
                            ? result.duplicates[0].path
                            : null
                    );


                await chrome.storage.local.set({

                    lastDuplicate: {

                        existingFile:
                            existingFile,

                        newFile:
                            filePath,

                        detectedAt:
                            Date.now()

                    }

                });


                await saveActivity({

                    type:
                        "duplicate",

                    file:
                        filePath,

                    existingFile:
                        existingFile,

                    time:
                        Date.now()

                });


                // ------------------------------------------------
                // DUPLICATE NOTIFICATION
                // ------------------------------------------------

                if (
                    settings.duplicateNotifications
                ) {

                    const notificationId =
                        "duplicate_" +
                        Date.now();


                    notificationData[
                        notificationId
                    ] = {

                        existingFile:
                            existingFile,

                        newFile:
                            filePath

                    };


                    chrome.notifications.create(

                        notificationId,

                        {

                            type:
                                "basic",

                            iconUrl:
                                "icon.png",

                            title:
                                "⚠️ Duplicate File Found",

                            message:
                                "Already exists:\n" +
                                existingFile,

                            buttons: [

                                {

                                    title:
                                        "📂 Open Existing"

                                },

                                {

                                    title:
                                        "📁 Show Folder"

                                },

                                {

                                    title:
                                        "⬇️ Keep This Download"

                                }

                            ],

                            priority:
                                2

                        }

                    );


                    const duration =
                        clampDuration(

                            settings.duplicateDuration,

                            10

                        );


                    scheduleNotificationCleanup(

                        notificationId,

                        duration

                    );

                }


                delete earlyDuplicates[
                    download.id
                ];

            }


            // ==================================================
            // NOT A CONTENT DUPLICATE
            // ==================================================

            else {

                // ----------------------------------------------
                // SIMILAR FILENAME
                // ----------------------------------------------

                if (
                    filenameMatch
                ) {

                    await saveActivity({

                        type:
                            "new",

                        file:
                            filePath,

                        similarFile:
                            earlyDuplicate.existingFile,

                        time:
                            Date.now()

                    });


                    if (
                        settings.newFileNotifications
                    ) {

                        const notificationId =
                            "similar_" +
                            Date.now();


                        notificationData[
                            notificationId
                        ] = {

                            newFile:
                                filePath,

                            similarFile:
                                earlyDuplicate.existingFile

                        };


                        chrome.notifications.create(

                            notificationId,

                            {

                                type:
                                    "basic",

                                iconUrl:
                                    "icon.png",

                                title:
                                    "ℹ️ Similar Filename",

                                message:
                                    "A file with this name already exists,\n" +
                                    "but the contents are different.\n\n" +
                                    "Existing:\n" +
                                    earlyDuplicate.existingFile

                            }

                        );


                        const duration =
                            clampDuration(

                                settings.newFileDuration,

                                5

                            );


                        scheduleNotificationCleanup(

                            notificationId,

                            duration

                        );

                    }

                }


                // ----------------------------------------------
                // COMPLETELY NEW FILE
                // ----------------------------------------------

                else {

                    await saveActivity({

                        type:
                            "new",

                        file:
                            filePath,

                        time:
                            Date.now()

                    });


                    if (
                        settings.newFileNotifications
                    ) {

                        const notificationId =
                            "new_file_" +
                            Date.now();


                        notificationData[
                            notificationId
                        ] = {

                            newFile:
                                filePath

                        };


                        chrome.notifications.create(

                            notificationId,

                            {

                                type:
                                    "basic",

                                iconUrl:
                                    "icon.png",

                                title:
                                    "✅ New File",

                                message:
                                    "This file was not previously found."

                            }

                        );


                        const duration =
                            clampDuration(

                                settings.newFileDuration,

                                5

                            );


                        scheduleNotificationCleanup(

                            notificationId,

                            duration

                        );

                    }

                }


                delete earlyDuplicates[
                    download.id
                ];

            }

        }

        catch (error) {

            console.warn(
                "Duplicate Guard could not process the download."
            );


            delete earlyDuplicates[
                download.id
            ];

        }

    }

);


// ======================================================
// NOTIFICATION BUTTON CLICKS
// ======================================================

chrome.notifications.onButtonClicked.addListener(

    async (
        notificationId,
        buttonIndex
    ) => {

        const data =
            notificationData[
                notificationId
            ];


        if (!data) {

            return;

        }


        // ==================================================
        // OPEN EXISTING
        // ==================================================

        if (
            buttonIndex === 0
        ) {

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
                                        data.existingFile

                                })

                        }

                    );


                if (!response.ok) {

                    throw new Error(
                        "Could not open existing file."
                    );

                }


                clearNotificationState(
                    notificationId,
                    true
                );

            }

            catch (error) {

                console.warn(
                    "Could not open existing file."
                );

            }

        }


        // ==================================================
        // SHOW FOLDER
        // ==================================================

        else if (
            buttonIndex === 1
        ) {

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
                                        data.existingFile

                                })

                            }

                        );


                if (!response.ok) {

                    throw new Error(
                        "Could not show existing file location."
                    );

                }


                clearNotificationState(
                    notificationId,
                    true
                );

            }

            catch (error) {

                console.warn(
                    "Could not show existing file location."
                );

            }

        }


        // ==================================================
        // KEEP THIS DOWNLOAD
        // ==================================================

        else if (
            buttonIndex === 2
        ) {

            console.log(
                "Keeping downloaded file:",
                data.newFile
            );


            clearNotificationState(
                notificationId,
                true
            );

        }

    }

);


// ======================================================
// NOTIFICATION CLOSED
// ======================================================

chrome.notifications.onClosed.addListener(

    (
        notificationId
    ) => {

        // Chrome already closed it.
        // Only clean our local state and timer.

        clearNotificationState(
            notificationId,
            false
        );

    }

);


// ======================================================
// CLEAR ALL NOTIFICATION STATE
// ======================================================

function clearAllNotificationState() {

    // --------------------------------------------------
    // Clear notification data
    // --------------------------------------------------

    for (
        const notificationId
        of Object.keys(
            notificationData
        )
    ) {

        delete notificationData[
            notificationId
        ];

    }


    // --------------------------------------------------
    // Clear all timers
    // --------------------------------------------------

    for (
        const notificationId
        of Object.keys(
            notificationTimers
        )
    ) {

        clearTimeout(
            notificationTimers[
                notificationId
            ]
        );


        delete notificationTimers[
            notificationId
        ];

    }

}


// ======================================================
// STARTUP CLEANUP
// ======================================================

chrome.runtime.onStartup.addListener(

    async () => {

        clearAllNotificationState();


        for (
            const downloadId
            of Object.keys(
                earlyDuplicates
            )
        ) {

            delete earlyDuplicates[
                downloadId
            ];

        }


        await chrome.storage.local.remove(
            ["earlyDuplicate"]
        );

    }

);


// ======================================================
// EXTENSION INSTALLED / UPDATED
// ======================================================

chrome.runtime.onInstalled.addListener(

    async () => {

        clearAllNotificationState();


        for (
            const downloadId
            of Object.keys(
                earlyDuplicates
            )
        ) {

            delete earlyDuplicates[
                downloadId
            ];

        }


        await chrome.storage.local.remove(
            ["earlyDuplicate"]
        );


        try {

            const result =
                await chrome.storage.local.get(
                    ["duplicateGuardSettings"]
                );


            if (
                !result.duplicateGuardSettings
            ) {

                await chrome.storage.local.set({

                    duplicateGuardSettings:
                        DEFAULT_SETTINGS

                });

            }

        }

        catch (error) {

            console.warn(
                "Could not initialize settings."
            );

        }

    }

);