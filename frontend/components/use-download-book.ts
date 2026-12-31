import { type Book, type Logo, writeBook } from "@/lib/workbook";

import { LOGO_MARK } from "./logo";
import { notify } from "./store";
import { download } from "./ui";

const LOGO_HEIGHT = 38;

/** El Excel solo admite imágenes de puntos: el escudo se pinta al triple para que imprima bien. Si no se puede, el archivo sale sin él. */
async function loadLogo(): Promise<Logo | undefined> {
  try {
    const side = LOGO_HEIGHT * 3;
    const picture = new Image(side, side);
    picture.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${side}" height="${side}">${LOGO_MARK}</svg>`)}`;
    await picture.decode();
    const canvas = new OffscreenCanvas(side, side);
    canvas.getContext("2d")!.drawImage(picture, 0, 0, side, side);
    return { content: await canvas.convertToBlob({ type: "image/png" }), height: LOGO_HEIGHT, width: LOGO_HEIGHT };
  } catch {
    return undefined;
  }
}

export function useDownloadBook() {
  return async (name: string, book: Book) => {
    try {
      download(name, await writeBook(book, await loadLogo()));
    } catch {
      notify("No se pudo crear el Excel. Vuelve a intentarlo.");
    }
  };
}
