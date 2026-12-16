/** Short reference for display. Database ids are UUIDs; demo ids are already short. */
export const issueRef = (id: string) => (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id) ? id.slice(0, 8).toUpperCase() : id);
