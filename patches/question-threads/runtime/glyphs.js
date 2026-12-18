/* The view's small glyphs, on a 16x16 box and the 1.2px line of the app's
   icons, in currentColor so each takes its button's colour and hover.
   __ccQTGlyph(name) answers the svg as text; an unknown name answers "".
   Drawn for a left-to-right view; the ones that point a way (FLIP: the
   send arrow, the side bar at the start) are mirrored in an RTL one
   (question-threads-buttons.css). */
window.__ccQTGlyph = window.__ccQTGlyph || (function () {
    var LINE = " stroke='currentColor' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'";
    var PATHS = {
        plus: "<path d='M8 3.5v9M3.5 8h9'" + LINE + "/>",
        close: "<path d='M4.5 4.5l7 7M11.5 4.5l-7 7'" + LINE + "/>",
        check: "<path d='M3.5 8.5l3 3 6-7'" + LINE + "/>",
        reopen: "<path d='M3.5 8a4.5 4.5 0 1 0 1.4-3.3M3.5 3v2.5H6'" + LINE + "/>",
        send: "<path d='M2.8 7.6 13.2 3l-4.4 10.2-1.6-4.1zM7.2 9.1l6-6.1'" + LINE + "/>",
        next: "<path d='M8 3.5v9M4.5 9 8 12.5 11.5 9'" + LINE + "/>",
        nudge: "<path d='M3.5 3h9a1 1 0 0 1 1 1v6.2a1 1 0 0 1-1 1H7.4L4.5 13.5v-2.3h-1a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z'" + LINE + "/>" +
            "<path d='M6.6 5.7a1.5 1.5 0 1 1 2.1 1.4c-.4.2-.7.5-.7 1'" + LINE + "/><circle cx='8' cy='9.5' r='.7' fill='currentColor'/>",
        clock: "<circle cx='8' cy='8' r='5.3'" + LINE + "/><path d='M8 5.2V8l1.9 1.3'" + LINE + "/>",
        sidebar: "<rect x='2.5' y='3' width='11' height='10' rx='1.5'" + LINE + "/>" +
            "<path d='M6.5 3v10'" + LINE + "/><rect x='2.5' y='3' width='4' height='10' rx='1' fill='currentColor' opacity='.35'/>",
        sidebarOff: "<rect x='2.5' y='3' width='11' height='10' rx='1.5'" + LINE + "/><path d='M6.5 3v10'" + LINE + "/>"
    };
    var FLIP = { send: true, sidebar: true, sidebarOff: true };

    return function (name) {
        return PATHS[name]
            ? "<svg" + (FLIP[name] ? " class='cc-qt-flip'" : "") +
                " width='16' height='16' viewBox='0 0 16 16' fill='none' aria-hidden='true' style='display:block'>" + PATHS[name] + "</svg>"
            : "";
    };
})();
