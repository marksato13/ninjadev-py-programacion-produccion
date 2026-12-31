const PATHS = {
  quote: "M10.500 2.500h7v7l-8 8-7-7zM14 6v.01M6.500 10.500l3 3M9 8l3 3",
  box: "M3 6l7-3 7 3v8l-7 3-7-3zM3 6l7 3 7-3M10 9v8",
  cart: "M2 4h2.500l2 9h8.500l2-6.500H5M7.500 17v-.01M14 17v-.01",
  truck: "M2 5h10v9H2zM12 8h3.500L18 11v3h-6M5.500 16.500v-.01M14.500 16.500v-.01",
  quality: "M5 3h10v14H5zM8 3v-1h4v1M7.500 10.500l2 2 3.500-4",
  send: "M3 10h11M10 6l4 4-4 4M17 4v12",
  install: "M10 2l7 4-7 4-7-4zM10 10v8M6 18h8",
  wrench: "M12 3a4 4 0 0 0-3.500 5.800L3 14.300 5.700 17l5.500-5.500A4 4 0 0 0 17 8l-2.600 1.200-2-2z",
  gauge: "M3 14a7 7 0 1 1 14 0M10 14l3.500-4.500M3 17h14",
  client: "M3 17V4.500h8V17M11 8.500h6V17M2 17h16M5.500 7.500h3M5.500 10.500h3M5.500 13.500h3M14 11.500v.01M14 14v.01",
  request: "M3 4h14v9H9l-4 4v-4H3zM6.5 7.500h7M6.500 10h4",
  globe: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14M3 10h14M10 3c-5 4.500-5 9.500 0 14M10 3c5 4.500 5 9.500 0 14",
  home: "M3 9.5 10 3l7 6.5V17H3zM8 17v-5h4v5",
  order: "M5 3h7l3 3v11H5zM12 3v3h3M7.5 10h5M7.5 13h5",
  mail: "M3 5h14v10.500H3zM3 5.500l7 5.500 7-5.500",
  week: "M3 5h14v12H3zM3 8.5h14M7 3v3M13 3v3M7.7 8.5V17M12.3 8.5V17",
  shift: "M3 7h11M11 4l3 3-3 3M17 13H6M9 10l-3 3 3 3",
  people: "M7 9.5a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6M2 16.5c0-3 2.2-4.7 5-4.7s5 1.7 5 4.7M13 4.3a2.6 2.6 0 0 1 0 5M14.5 12c2.1.5 3.5 2 3.5 4.5",
  sheet: "M5 7V3h10v4M5 14H3V7h14v7h-2M5 11.5h10V17H5z",
  progress: "M3 3v14h14M6.5 13v-3M10 13V7M13.5 13V5",
  settings: "M3 5.5h6M13 5.5h4M11 3.5v4M3 14.5h3M10 14.5h7M8 12.5v4",
  search: "M8.7 14.4a5.7 5.7 0 1 0 0-11.4 5.7 5.7 0 0 0 0 11.4M13 13l4 4",
  bell: "M5 14V9a5 5 0 0 1 10 0v5l1.5 1.5h-13zM8.5 17.5h3",
  menu: "M3 5h14M3 10h14M3 15h14",
  close: "M5 5l10 10M15 5 5 15",
  left: "M12 4l-6 6 6 6",
  right: "M8 4l6 6-6 6",
  eye: "M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10M10 12.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6",
  "eye-off": "M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10M4 17 16 3",
  user: "M10 9.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400M3.500 17c0-3.200 2.700-5 6.500-5s6.500 1.800 6.500 5",
  lock: "M4.500 9h11v8h-11zM7 9V6.500a3 3 0 0 1 6 0V9",
  check: "M4 10.500l4 4 8-9",
  filter: "M3 5h14M5.500 10h9M8 15h4",
  plus: "M10 4v12M4 10h12",
  minus: "M4 10h12",
  trash: "M4 6h12M8 6V4h4v2M5.5 6l.8 11h7.4l.8-11",
} as const;

export type IconName = keyof typeof PATHS;

/** Siempre acompaña a un texto o a un botón con nombre: por sí solo no se anuncia. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
