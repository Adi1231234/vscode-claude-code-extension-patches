/* Lets the thread's other work run before going on: a chat's files can number
   millions, and while one chat is read the thread still answers the panels of the
   others (a dialog opened, a folder toggled). Awaited between slices of a long loop. */
globalThis.__ccCFBreathe = globalThis.__ccCFBreathe || function () {
    return new Promise(function (resolve) { setImmediate(resolve); });
};
