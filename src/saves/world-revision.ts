/**
 * A cheap change counter for the saved world. The autosave checks it every two seconds and only packs, hashes and
 * writes the board when something actually changed, instead of cloning the whole world on a timer.
 *
 * Every store that lands in a snapshot bumps it: the board (nodes, edges, viewport, background), the backpack and the
 * backpack window position.
 */
let revision = 0;
export const bumpWorldRevision = () => {
  revision += 1;
};
export const getWorldRevision = () => revision;
