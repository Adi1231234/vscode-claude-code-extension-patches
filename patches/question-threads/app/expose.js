/* QUESTIONSMD */
/* The app's own markdown, for the Questions view (runtime/app-markdown.js):
   its markdown component, React's Component class (for a boundary that falls
   back to the text as written), react-dom's client and its JSX factory. A
   getter, read when a message is drawn: the bundle assigns these as it boots. */
globalThis.__ccAppMarkdown = function () {
    return { markdown: __MARKDOWN__, component: __COMPONENT__, roots: __ROOTS__, jsx: __JSX__ };
};
