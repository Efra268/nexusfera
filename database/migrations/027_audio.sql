-- Voice notes: allow audio media and store its auto-generated transcript (subtitles).
ALTER TABLE media DROP CONSTRAINT IF EXISTS media_kind_check;
ALTER TABLE media ADD CONSTRAINT media_kind_check CHECK (kind IN ('image', 'video', 'audio'));
ALTER TABLE media ADD COLUMN transcript text;
ALTER TABLE media ADD COLUMN transcript_lang text;
