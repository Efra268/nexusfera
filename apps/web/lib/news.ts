/** The newest update, read on the server so the full changelog is only downloaded by the page that shows it. */
export type Latest = { at: string; title: [string, string, string] };
/** Whether there is something newer than what this device last saw. Older versions stored only a day: '2026-12-26' reached the Pomodoro entry. */
export const isUnseen = (seen: string | null, latest: string) => (seen === '2026-12-26' ? '2026-12-26T02:26:16Z' : seen ?? '') < latest;
