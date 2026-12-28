-- Asistencia académica: who the report is for, and the text of the teacher's files that guides it
-- (a snapshot, so the report keeps following them even if the uploaded material is deleted).
ALTER TABLE academic_reports ADD COLUMN stage text NOT NULL DEFAULT 'university';
ALTER TABLE academic_reports ADD COLUMN reference text NOT NULL DEFAULT '';
