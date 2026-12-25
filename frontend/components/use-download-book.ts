import { type Book, type Logo, writeBook } from "@/lib/workbook";

import { useShell } from "./shell";
import { notify } from "./store";
import { download } from "./ui";

const LOGO_HEIGHT = 38;

/** Sin logotipo en esta máquina, o si no carga, el archivo sale igual sin él. */
async function loadLogo(url: string): Promise<Logo | undefined> {
  try {
    const response = await fetch(url);
    if (!response.ok) return undefined;
    const content = await response.blob();
    const picture = await createImageBitmap(content);
    return { content, height: LOGO_HEIGHT, width: Math.round((picture.width / picture.height) * LOGO_HEIGHT) };
  } catch {
    return undefined;
  }
}

export function useDownloadBook() {
  const { brand } = useShell();
  return async (name: string, book: Book) => {
    try {
      download(name, await writeBook(book, brand ? await loadLogo(brand.light) : undefined));
    } catch {
      notify("No se pudo crear el Excel. Vuelve a intentarlo.");
    }
  };
}
