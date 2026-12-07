/*
 * Heartwood LLC Book Sorter — settings.
 * The app works with everything below left as-is. Both settings are optional
 * and only make two of the four sources more dependable. See README.md.
 */
window.HW_CONFIG = {
  // Optional. A free Google Books API key. Without one, Google Books shares a
  // small public allowance that is often used up for the day, and the app
  // carries on with the other sources.
  googleBooksApiKey: "AIzaSyDjAocH5pcP5XYUng3M96xEeQ50TY3hfao",

  // Optional. Address of your own Common Sense Media relay (see relay/ folder).
  // Common Sense Media does not let other websites read it directly, so the app
  // has to go through a relay. Example: "https://heartwood-csm.yourname.workers.dev"
  csmRelayUrl: "https://librarycataloguingtool.raymjeff0540.workers.dev",

  // When true, the app tries free public relays for Common Sense Media if no
  // relay of your own is set (or if yours fails). These are run by third
  // parties and are sometimes unavailable.
  usePublicRelays: true
};
