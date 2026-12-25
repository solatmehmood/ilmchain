/** Test deployments are kept out of search engines. Production indexing is not decided. */
export const blockIndexing = /staging|localhost/.test(process.env.NEXT_PUBLIC_APP_URL ?? "");
