// The language of the app in the main process (the window tells it, Settings ▸ Language): texts the main process makes for the window
// (Undo / Redo labels, publish steps and warnings, errors, file dialogs) are written L(cs, en). Czech until the window says otherwise.
let lang = "cs";
export const setUiLang = (l) => { lang = l === "en" ? "en" : "cs"; };
export const uiLang = () => lang;
export const L = (cs, en) => (lang === "en" ? en : cs);
