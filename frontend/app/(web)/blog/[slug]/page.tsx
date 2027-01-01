import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Drawing } from "@/components/site/drawing";
import { blocksOf, longDate } from "@/lib/site";
import { getArticle } from "@/lib/site-data";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await getArticle((await params).slug);
  return article ? { title: article.title, description: article.summary } : {};
}

export default async function ArticlePage({ params }: Props) {
  const article = await getArticle((await params).slug);
  if (!article) notFound();
  return (
    <article className="wrap article">
      <header>
        <Drawing name={article.drawing} large />
        <h1>{article.title}</h1>
        <p className="product-lead">{article.summary}</p>
        <time dateTime={article.published_on!}>{longDate(article.published_on!)}</time>
      </header>
      {blocksOf(article.body).map((b, i) => (b.kind === "title" ? <h2 key={i}>{b.text}</h2> : <p key={i}>{b.text}</p>))}
      <p className="article-end"><Link href="/blog">Ver todos los artículos</Link></p>
    </article>
  );
}
