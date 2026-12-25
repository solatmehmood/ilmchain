import type { MetadataRoute } from "next";
import { blockIndexing } from "@/lib/config/indexing";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", ...(blockIndexing ? { disallow: "/" } : { allow: "/" }) } };
}
