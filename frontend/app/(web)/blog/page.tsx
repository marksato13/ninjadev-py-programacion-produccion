import type { Metadata } from "next";
import Link from "next/link";

import { Drawing } from "@/components/site/drawing";
import { GuideHead } from "@/components/site/pieces";
import { longDate } from "@/lib/site";
import { getArticles } from "@/lib/site-data";

export const metadata: Metadata = { title: "Blog", description: "Guías cortas para pedir, instalar y revisar señales." };

export default async function BlogPage() {
  const articles = await getArticles();
  return (
    <>
      <GuideHead title="Blog">Guías cortas para pedir, instalar y revisar señales.</GuideHead>
      <div className="wrap notes blog">
        {articles.length ? (
          <ul>
            {articles.map((a) => (
              <li key={a.id}><Link href={`/blog/${a.slug}`}><Drawing name={a.drawing} /><div><h2>{a.title}</h2><p>{a.summary}</p><small>{longDate(a.published_on!)}</small></div></Link></li>
            ))}
          </ul>
        ) : <p className="empty">Todavía no hay artículos publicados.</p>}
      </div>
    </>
  );
}
