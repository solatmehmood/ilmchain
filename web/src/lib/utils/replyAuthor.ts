/** Author of an issue reply. Replies saved before the author was recorded have none. */
export const replyAuthor = (name?: string, role?: string) => ({ by: name || "School reply", role: role || "" });
