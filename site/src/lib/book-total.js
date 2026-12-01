/* HOW MANY BOOKS A PLACE FILE (public/p/<id>.json) ACCOUNTS FOR. `volumesTotal` is written only where the build capped the file, and then
   it is the number held; otherwise the file's list is the whole shelf. Never count a list a page has shortened: the place page prints 25,
   and counting those said «25 record volumes» for Vukovar, whose file holds 40 (1 Dec 2026). */
export const bookTotal = (det) => det.volumesTotal || (det.volumes || []).length;
