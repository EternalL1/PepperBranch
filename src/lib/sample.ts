const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The practice project has a readable id (practice-thesis); real ones are UUIDs. Safe to use in the browser. */
export const isSample = (id: string) => !UUID.test(id);
