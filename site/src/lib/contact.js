/* The one published way to write to the person who runs the atlas, built in one place: the footer link and the «Who runs this» section on
   /start/ both open the same note. The address lives in data/site.json and nowhere else; empty means no link at all. */
import site from "../data/site.json";

export const contactEmail = (site.contact && site.contact.email) || "";
export const noteHref = contactEmail ? `mailto:${contactEmail}?subject=${encodeURIComponent("Record Atlas: a note")}` : "";
export const noteTitle = "Opens your own mail app. Nothing is sent from this page.";
export const noteAsk = "Like my work? Have a suggestion? Drop me a note.";
