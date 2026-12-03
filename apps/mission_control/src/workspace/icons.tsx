// 16px line icons (1.5 stroke, currentColor). Hand-drawn paths: no icon dependency.
import type { ReactElement } from "react";

const PATHS: Record<string, ReactElement> = {
  inbox: <><path d="M2.5 9.5h3l1 2h3l1-2h3" /><path d="M2.5 9.5 4 3.5h8l1.5 6v3h-11z" /></>,
  jobs: <><rect x="2.5" y="2.5" width="11" height="11" rx="2" /><path d="M5.5 6h5M5.5 8.5h5M5.5 11h3" /></>,
  plug: <><path d="M6 2.5v3M10 2.5v3" /><path d="M4 5.5h8v2.5a4 4 0 0 1-8 0z" /><path d="M8 12v1.5" /></>,
  gear: <><circle cx="8" cy="8" r="2" /><path d="M8 1.8v1.7M8 12.5v1.7M1.8 8h1.7M12.5 8h1.7M3.6 3.6l1.2 1.2M11.2 11.2l1.2 1.2M3.6 12.4l1.2-1.2M11.2 4.8l1.2-1.2" /></>,
  help: <><circle cx="8" cy="8" r="5.8" /><path d="M6.4 6.3a1.7 1.7 0 0 1 3.2.7c0 1.2-1.6 1.4-1.6 2.5" /><path d="M8 11.4v.1" /></>,
  flask: <><path d="M6.5 2.5h3M7 2.5v4L3.8 12a1 1 0 0 0 .9 1.5h6.6a1 1 0 0 0 .9-1.5L9 6.5v-4" /><path d="M5.2 10h5.6" /></>,
  plus: <path d="M8 3.5v9M3.5 8h9" />,
  search: <><circle cx="7" cy="7" r="4" /><path d="m10 10 3.5 3.5" /></>,
  more: <><circle cx="3.8" cy="8" r=".9" fill="currentColor" /><circle cx="8" cy="8" r=".9" fill="currentColor" /><circle cx="12.2" cy="8" r=".9" fill="currentColor" /></>,
  up: <path d="m4.5 9.5 3.5-3.5 3.5 3.5" />,
  down: <path d="m4.5 6.5 3.5 3.5 3.5-3.5" />,
  chevron: <path d="m5.5 6.5 2.5 2.5 2.5-2.5" />,
  right: <path d="m6.5 4.5 3.5 3.5-3.5 3.5" />,
  menu: <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />,
  close: <path d="m4 4 8 8M12 4l-8 8" />,
  back: <path d="M9.5 4.5 6 8l3.5 3.5" />,
  doc: <><path d="M4 2.5h5l3 3v8H4z" /><path d="M9 2.5v3h3" /></>,
  check: <path d="m4 8.5 2.5 2.5L12 5.5" />,
};

export function Icon({ name, size = 16 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg className="w-icon" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name] ?? null}
    </svg>
  );
}
