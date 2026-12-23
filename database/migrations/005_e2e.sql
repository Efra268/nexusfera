-- End-to-end encryption for adult-to-adult direct chats. The server stores only the public key and the ciphertext.
ALTER TABLE profiles ADD COLUMN public_key text;
ALTER TABLE messages ADD COLUMN encrypted boolean NOT NULL DEFAULT false;
