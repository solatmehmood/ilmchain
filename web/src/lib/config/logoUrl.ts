/** A school logo is a picture uploaded here, never a link to another site (it would load for every user). */
export const isOwnLogo = (url: string, supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "") =>
  url.startsWith("data:image/") || (!!supabaseUrl && url.startsWith(`${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/logos/`));
