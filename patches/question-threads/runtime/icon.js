/* The questions glyph: a speech bubble with a question mark, on the 20x20 box
   and 1.2px line of the header's other icons, in currentColor so it takes the
   button's colour and hover. The header button and the view's head both draw
   it from here. */
window.__ccQTIcon = window.__ccQTIcon || function () {
    return [
        "<svg width='20' height='20' viewBox='0 0 20 20' fill='none' aria-hidden='true' style='display:block'>",
        "<path d='M5 4H15A1.5 1.5 0 0 1 16.5 5.5V11.5A1.5 1.5 0 0 1 15 13H9.2L6.3 15.6V13H5A1.5 1.5 0 0 1 3.5 11.5V5.5A1.5 1.5 0 0 1 5 4Z'",
        " stroke='currentColor' stroke-width='1.2' stroke-linejoin='round'/>",
        "<path d='M8.6 7.5A1.45 1.45 0 1 1 10.7 8.8C10.2 9.1 10 9.4 10 9.9' stroke='currentColor' stroke-width='1.2' stroke-linecap='round'/>",
        "<circle cx='10' cy='11.35' r='0.7' fill='currentColor'/>",
        "</svg>"
    ].join("");
};
