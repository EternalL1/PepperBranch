const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The sample projects have readable ids (thesis-group-3); real ones are UUIDs. Safe to use in the browser. */
export const isSample = (id: string) => !UUID.test(id);
