import { PATHS } from "./icon-paths.ts";

export type IconName = keyof typeof PATHS;

/** Siempre acompaña a un texto o a un botón con nombre: por sí solo no se anuncia. */
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg className="icon" viewBox="0 0 256 256" width={size} height={size} fill="currentColor" aria-hidden="true" dangerouslySetInnerHTML={{ __html: PATHS[name] }} />;
}
