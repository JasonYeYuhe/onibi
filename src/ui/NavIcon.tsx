import type { Route } from '../app/router';

const PATHS: Record<Route, string> = {
  landing: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  lantern: 'M9 3h6M8 5h8l2 4v6l-2 4H8l-2-4V9zM9 21h6',
  kindle: 'M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z',
  pass: 'M4 12h14M13 6l6 6-6 6',
  catch: 'M20 12H6M11 6l-6 6 6 6',
  board: 'M4 5h16v11H9l-5 4z',
  about: 'M12 8v.01M12 11v6M3 12a9 9 0 1018 0 9 9 0 10-18 0',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6',
};

export function NavIcon({ route }: { route: Route }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[route]} />
    </svg>
  );
}
