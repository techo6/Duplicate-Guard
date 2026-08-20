console.log("Duplicate Guard started.");


// ======================================================
// SERVER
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


async function getSettings() {

    try {

        const result =
            await chrome.storage.local.get(
                ["duplicateGuardSettings"]
            );


        return {

            ...DEFAULT_SETTINGS,

            ...(result.duplicateGuardSettings || {})

        };

    }

    catch (error) {

        console.warn(
            "Could not load settings. Using defaults."
        );


        return {
            ...DEFAULT_SETTINGS
        };

    }

}


// ======================================================
// SAFE SERVER REQUEST
// ======================================================

async function serverRequest(
    endpoint,
    options = {}
) {

    try {

        const response =
            await fetch(
                SERVER + endpoint,
                options
            );


        if (!response.ok) {

            console.warn(
                "Duplicate Guard server returned:",
                response.status
            );

            return null;

        }


        return await response.json();

    }

    catch (error) {

        console.warn(
            "Duplicate Guard server is unavailable."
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
            Math.round(number)
        )
    );

}


// ======================================================
// NOTIFICATION DATA
// ======================================================

const notificationData = {};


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

// ======================================================
// SAVE DOWNLOAD HISTORY
// ======================================================

async function saveActivity(
    activity
) {

    // ----------------------------------------------
    // SAVE LOCALLY
    // ----------------------------------------------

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


    // ----------------------------------------------
    // SEND TO DASHBOARD SERVER
    // ----------------------------------------------

    try {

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

    catch (error) {

        // Never allow activity syncing
        // to interfere with downloads.

        console.warn(
            "Could not sync activity with dashboard."
        );

    }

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

        await chrome.storage.local.set({

            earlyDuplicate: {

                downloadId:
                    download.id,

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

            }

        });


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


        await checkDownloadFilename(
            download
        );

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


        const earlyData =
            await chrome.storage.local.get(
                ["earlyDuplicate"]
            );


        const earlyDuplicate =
            earlyData.earlyDuplicate;


        const filenameMatch =
            earlyDuplicate &&
            earlyDuplicate.downloadId ===
                download.id;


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


                // Server offline
                if (!result) {

                    console.warn(
                        "Duplicate check skipped because server is offline."
                    );


                    await chrome.storage.local.remove(
                        ["earlyDuplicate"]
                    );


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


                // ----------------------------------------------
                // SAVE LAST DUPLICATE
                // ----------------------------------------------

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


                // ----------------------------------------------
                // SAVE HISTORY
                // ----------------------------------------------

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


                // ----------------------------------------------
                // DUPLICATE NOTIFICATION
                // ----------------------------------------------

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


                    setTimeout(

                        () => {

                            chrome.notifications.clear(
                                notificationId
                            );


                            delete notificationData[
                                notificationId
                            ];

                        },

                        duration * 1000

                    );

                }


                await chrome.storage.local.remove(
                    ["earlyDuplicate"]
                );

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


                        setTimeout(

                            () => {

                                chrome.notifications.clear(
                                    notificationId
                                );

                            },

                            duration * 1000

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


                        setTimeout(

                            () => {

                                chrome.notifications.clear(
                                    notificationId
                                );

                            },

                            duration * 1000

                        );

                    }

                }


                await chrome.storage.local.remove(
                    ["earlyDuplicate"]
                );

            }

        }

        catch (error) {

            console.warn(
                "Duplicate Guard could not process the download."
            );


            await chrome.storage.local.remove(
                ["earlyDuplicate"]
            );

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


                chrome.notifications.clear(
                    notificationId
                );


                delete notificationData[
                    notificationId
                ];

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


                chrome.notifications.clear(
                    notificationId
                );


                delete notificationData[
                    notificationId
                ];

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


            chrome.notifications.clear(
                notificationId
            );


            delete notificationData[
                notificationId
            ];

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

        delete notificationData[
            notificationId
        ];

    }

);


// ======================================================
// STARTUP CLEANUP
// ======================================================

chrome.runtime.onStartup.addListener(

    async () => {

        await chrome.storage.local.remove(
            ["earlyDuplicate"]
        );

    }

);