'use client';
/**
 * Clean exports for the personal study space — all built in the browser from data already on screen,
 * so nothing extra is sent to the server. Weekly schedule as CSV and iCalendar (.ics), an APA-7 style
 * bibliography as plain text, and a note/summary as Markdown. Used by views/study.tsx and views/tools.tsx.
 */
export type XClass = { subject: string; title: string; weekday: number; start_min: number; end_min: number; location: string; modality: string; teacher: string; start_date: string | null; end_date: string | null };
export type XExam = { title: string; subject?: string; at: string; location?: string };

/** Trigger a download of a text file from the browser. */
export function download(name: string, text: string, mime = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click();
  a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const csvCell = (s: string) => /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;

/** Weekly schedule as a spreadsheet-friendly CSV. `dayName(0..6)` maps 0=Mon…6=Sun to a localized name. */
export function scheduleCsv(classes: XClass[], headers: string[], dayName: (wd: number) => string): string {
  const rows = [...classes].sort((a, b) => a.weekday - b.weekday || a.start_min - b.start_min).map((c) => [
    dayName(c.weekday), hhmm(c.start_min), hhmm(c.end_min), c.title || c.subject, c.subject,
    c.modality, c.teacher, c.location, c.start_date ?? '', c.end_date ?? '',
  ].map((x) => csvCell(String(x))).join(','));
  return '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
}

// ── iCalendar ──────────────────────────────────────────────────────────────────
const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const pad = (n: number) => String(n).padStart(2, '0');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
const dtFloating = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const dtUtc = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
/** First date on/after `from` whose weekday (0=Mon…6=Sun) matches. */
function firstOn(from: Date, weekday: number): Date {
  const d = new Date(from); d.setHours(0, 0, 0, 0);
  const cur = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() + ((weekday - cur + 7) % 7));
  return d;
}
const atMin = (d: Date, min: number) => { const x = new Date(d); x.setHours(Math.floor(min / 60), min % 60, 0, 0); return x; };

/** Weekly schedule + exams as an .ics calendar. Classes recur weekly (within their cycle dates) using
 *  floating local times; exams are single timed events (their stored instant). */
export function scheduleIcs(classes: XClass[], exams: XExam[], stamp = new Date()): string {
  const now = dtUtc(stamp);
  let uid = 0;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NEXUSFERA//Study//EN', 'CALSCALE:GREGORIAN'];
  for (const c of classes) {
    const anchor = c.start_date ? new Date(c.start_date + 'T00:00:00') : stamp;
    const first = firstOn(anchor, c.weekday);
    const start = atMin(first, c.start_min), end = atMin(first, c.end_min);
    let rule = `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[c.weekday]}`;
    if (c.end_date) rule += `;UNTIL=${c.end_date.replace(/-/g, '')}T235900`;
    lines.push('BEGIN:VEVENT', `UID:nx-class-${uid++}-${+stamp}@nexusfera`, `DTSTAMP:${now}`,
      `DTSTART:${dtFloating(start)}`, `DTEND:${dtFloating(end)}`, rule,
      `SUMMARY:${esc(c.title || c.subject)}`,
      ...(c.location ? [`LOCATION:${esc(c.location)}`] : []),
      ...(c.teacher ? [`DESCRIPTION:${esc(c.teacher)}`] : []), 'END:VEVENT');
  }
  for (const e of exams) {
    const start = new Date(e.at), end = new Date(start.getTime() + 60 * 60_000);
    lines.push('BEGIN:VEVENT', `UID:nx-exam-${uid++}-${+stamp}@nexusfera`, `DTSTAMP:${now}`,
      `DTSTART:${dtUtc(start)}`, `DTEND:${dtUtc(end)}`, `SUMMARY:${esc(e.title)}`,
      ...(e.location ? [`LOCATION:${esc(e.location)}`] : []), 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/** A reference list as plain text (one entry per paragraph), ready to paste. */
export const bibliographyText = (refs: string[]) => refs.map((r) => r.trim()).filter(Boolean).join('\n\n') + '\n';

/** A note or summary as Markdown. */
export const noteMarkdown = (title: string, body: string) => `# ${title.trim() || 'Nexusfera'}\n\n${body.trim()}\n`;
