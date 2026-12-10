const paths = {
  brand: [
    "M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z",
    "m3 12 9 4.5 9-4.5",
    "m3 16.5 9 4.5 9-4.5",
  ],
  home: ["m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z", "M9 21v-8h6v8"],
  calendar: ["M4 6h16v15H4z", "M8 3v6m8-6v6M4 11h16m-12 5h3"],
  routes: ["M5 4v9a4 4 0 0 0 4 4h6a4 4 0 0 0 4-4V9", "M15 12l4-4 4 4M2 4h6"],
  machines: ["M4 8h16v10H4zM7 18v3m10-3v3M8 8V4h8v4", "M8 13h3m4 0h1"],
  stations: ["M3 5h18v14H3zM9 5v14m6-14v14M6 9h.01M12 9h.01M18 9h.01"],
  operator: ["M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z"],
  users: ["M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4", "M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm4-4a4 4 0 0 1 0 8"],
  shield: ["M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z", "m9 12 2 2 4-4"],
  settings: ["M4 6h16M4 12h16M4 18h16", "M8 4v4m8 2v4m-5 2v4"],
  collapse: ["M3 4h18v16H3zM9 4v16m8-12-4 4 4 4"],
  expand: ["M3 4h18v16H3zM9 4v16m4-12 4 4-4 4"],
  menu: ["M4 6h16M4 12h16M4 18h16"],
  close: ["m6 6 12 12M18 6 6 18"],
  search: ["M16.5 16.5 21 21", "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z"],
  image: ["M3 4h18v16H3z", "m3 17 5-5 4 4 4-4 5 5M16 8h.01"],
  eye: ["M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z", "M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"],
  edit: ["M12 6H5v13h13v-7", "m9 14 1-4 8-8 4 4-8 8-5 1Z"],
  save: ["M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6"],
  key: ["M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 11l8 8m-4-4 2-2m0 4 2-2"],
  screen: ["M3 4h18v13H3zM8 21h8m-4-4v4"],
  fullscreen: ["M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"],
  previous: ["m15 6-6 6 6 6"],
  next: ["m9 6 6 6-6 6"],
  up: ["m6 14 6-6 6 6"],
  down: ["m6 10 6 6 6-6"],
  check: ["m5 12 4 4L19 6"],
  play: ["m8 5 12 7-12 7Z"],
  pause: ["M8 5v14M16 5v14"],
  record: ["M8 4h8v4H8zM8 6H5v14h14V6h-3M8 13h8m-8 4h5"],
  upload: ["M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4"],
  refresh: ["M20 10a8 8 0 0 0-14-4L4 8m0-4v4h4m-4 6a8 8 0 0 0 14 4l2-2m-4 0h4v4"],
  trash: ["M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"],
  download: ["M12 3v13m-5-5 5 5 5-5M4 16v4h16v-4"],
  connection: ["M3 8a14 14 0 0 1 18 0M6 12a9 9 0 0 1 12 0m-9 4a4.5 4.5 0 0 1 6 0M12 20h.01"],
  plus: ["M12 5v14M5 12h14"],
  orders: ["M5 4h14v16H5zM8 9h8m-8 4h8m-8 4h5"],
  progress: ["M3 13h4l3-7 4 12 3-5h4"],
  partial: ["M4 20h16M7 16v-4m5 4V8m5 8V4"],
  arrow: ["M4 12h15m-6-6 6 6-6 6"],
} as const;

export type PlantIconName = keyof typeof paths;

export function PlantIcon({ name }: { name: PlantIconName }) {
  return (
    <svg
      className="plant-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name].map((path) => <path key={path} d={path} />)}
    </svg>
  );
}
