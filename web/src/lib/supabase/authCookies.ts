/** The sign-in cookie is set by the server only and hidden from page scripts, so an injected script cannot copy it. */
export const AUTH_COOKIES = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" } as const;
