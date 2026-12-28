/* The owner's working pages (letters drafted, the work list with quoted messages, the commit log) are written for one reader.
   They are routed only when RA_OWNER_PAGES=1, so `RA_OWNER_PAGES=1 npm run dev` shows them to the owner and the public build
   does not contain them. The public page that replaces them is src/pages/progress.astro (counts and dates, no letters, no messages). */
export function ownerPages() {
  return {
    name: 'owner-pages',
    hooks: {
      'astro:config:setup': ({ injectRoute }) => {
        if (process.env.RA_OWNER_PAGES !== '1') return;
        for (const name of ['errands', 'worklist', 'changelog']) {
          injectRoute({ pattern: '/' + name, entrypoint: './src/owner-pages/' + name + '.astro' });
        }
      },
    },
  };
}
