import { describe, expect, it } from 'vitest';
import { bibliographyText, noteMarkdown, scheduleCsv, scheduleIcs, type XClass, type XExam } from '../apps/web/lib/export';

// Clean client-side exports: weekly schedule (CSV + iCalendar), APA bibliography, note Markdown.
const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const dayName = (wd: number) => DAYS[wd];
const klass = (x: Partial<XClass>): XClass => ({ subject: 'math', title: '', weekday: 0, start_min: 480, end_min: 540, location: '', modality: 'presential', teacher: '', start_date: null, end_date: null, ...x });

describe('schedule CSV export', () => {
  it('starts with a BOM, keeps a header, and sorts by day then start time', () => {
    const csv = scheduleCsv([
      klass({ title: 'Álgebra', weekday: 2, start_min: 600 }),
      klass({ title: 'Cálculo', weekday: 0, start_min: 540 }),
      klass({ title: 'Lógica', weekday: 0, start_min: 480 }),
    ], ['Día', 'Inicio', 'Fin', 'Clase'], dayName);
    const rows = csv.split('\r\n');
    expect(rows[0].startsWith('\uFEFF')).toBe(true);
    expect(rows.slice(1).map((r) => r.split(',')[3])).toEqual(['Lógica', 'Cálculo', 'Álgebra']);
    expect(rows[1].startsWith('\uFEFFDía') === false).toBe(true);
  });
  it('quotes cells that contain a comma or quote', () => {
    const csv = scheduleCsv([klass({ title: 'A, B', teacher: 'Dr. "X"' })], ['Día', 'Inicio', 'Fin', 'Clase', 'Materia', 'Modalidad', 'Docente'], dayName);
    expect(csv).toContain('"A, B"');
    expect(csv).toContain('"Dr. ""X"""');
  });
});

describe('schedule iCalendar (.ics) export', () => {
  const classes = [klass({ title: 'Física', weekday: 2, start_min: 540, end_min: 600, start_date: '2026-03-02', end_date: '2026-06-30' })];
  const exams: XExam[] = [{ title: 'Parcial', at: '2026-04-10T15:00:00.000Z' }];
  const ics = scheduleIcs(classes, exams, new Date('2026-03-01T00:00:00Z'));

  it('wraps everything in one VCALENDAR with a weekly class and a single exam event', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe(2);
  });
  it('recurs the class weekly on its weekday within the cycle, and times the exam in UTC', () => {
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=WE'); // weekday 2 = Wednesday
    expect(ics).toContain('UNTIL=20260630T235900');
    expect(ics).toContain('SUMMARY:Física');
    expect(ics).toContain('DTSTART:20260410T150000Z'); // exam, UTC
    expect(ics).toContain('SUMMARY:Parcial');
  });
  it('escapes commas and semicolons in text', () => {
    const e = scheduleIcs([], [{ title: 'Final: tema 1, 2; 3', at: '2026-05-01T12:00:00Z' }]);
    expect(e).toContain('SUMMARY:Final: tema 1\\, 2\\; 3');
  });
});

describe('bibliography and note export', () => {
  it('joins references with a blank line and drops empties', () => {
    expect(bibliographyText(['Ruiz, C. (2020). El saber. Planeta.', '', '  García, M. (2021). Memoria.  '])).toBe(
      'Ruiz, C. (2020). El saber. Planeta.\n\nGarcía, M. (2021). Memoria.\n',
    );
  });
  it('writes a note as Markdown with a heading', () => {
    expect(noteMarkdown('Resumen', 'Cuerpo de la nota.')).toBe('# Resumen\n\nCuerpo de la nota.\n');
    expect(noteMarkdown('', 'x')).toBe('# Nexusfera\n\nx\n');
  });
});
