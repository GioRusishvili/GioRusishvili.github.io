const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-11" → "November 2026" */
export function formatMonth(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1] ?? ''} ${y}`.trim();
}

const LINK_LABELS: Record<string, string> = {
  github: 'Code on GitHub',
  demo: 'Live demo',
  video: 'Watch video',
  devpost: 'Devpost',
  paper: 'Read paper',
  slides: 'Slides',
  pitch: 'Pitch deck',
  server: 'Server code',
};

export function linkLabel(key: string) {
  return LINK_LABELS[key.toLowerCase()] ?? key.charAt(0).toUpperCase() + key.slice(1);
}
