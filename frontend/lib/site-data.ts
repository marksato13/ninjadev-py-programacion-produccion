import { cache } from "react";

import type { ApiArticle, ApiCatalog, ApiProduct } from "./api.ts";
import { apiUrl } from "./session.ts";

/** Lee la web pública desde el servidor. `null` si no existe; si la API falla, lo cuenta `app/error.tsx`. */
async function read<T>(path: string): Promise<T | null> {
  const response = await fetch(`${apiUrl(process.env)}/public${path}`, { cache: "no-store" });
  if (response.status === 404 || response.status === 422) return null;
  if (!response.ok) throw new Error(`La API respondió ${response.status} en ${path}`);
  return (await response.json()) as T;
}

/* `cache` evita pedir dos veces lo mismo para el título y para la página. */
export const getCatalog = cache(async () => (await read<ApiCatalog>("/products"))!);
export const getArticles = cache(async () => (await read<ApiArticle[]>("/articles"))!);
export const getProduct = cache((slug: string) => read<ApiProduct>(`/products/${encodeURIComponent(slug)}`));
export const getArticle = cache((slug: string) => read<ApiArticle>(`/articles/${encodeURIComponent(slug)}`));
