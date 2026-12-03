const paths: Record<string, string> = {
  jobs: "M4 4h16v16H4z M4 9h16 M9 9v11",
  inbox: "M4 4h16v16H4z M4 13h4l2 3h4l2-3h4",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14 M16 16l5 5",
  plus: "M12 5v14 M5 12h14",
  connect: "M8 5v5 M16 5v5 M6 10h12v3a6 6 0 0 1-12 0z M12 19v3",
  arrow: "M5 12h14 M13 6l6 6-6 6",
  chevron: "M9 5l7 7-7 7",
  file: "M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8 M8 17h6",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2",
  check: "M5 12l4 4L19 6",
  settings: "M4 7h16 M4 17h16 M8 4v6 M16 14v6",
  menu: "M4 6h16 M4 12h16 M4 18h16",
  close: "M6 6l12 12 M18 6L6 18",
};
export function Icon({ name }: { name: string }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name] ?? paths.file} />
    </svg>
  );
}
