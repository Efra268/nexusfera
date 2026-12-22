-- Large videos arrive in parts of 4 MiB, because many hosts limit the size of a request.
ALTER TABLE media ADD COLUMN parts int NOT NULL DEFAULT 1, ADD COLUMN received int NOT NULL DEFAULT 1;
