CREATE TABLE IF NOT EXISTS requests (
 id TEXT PRIMARY KEY, created INTEGER NOT NULL, starts TEXT NOT NULL,
 city TEXT NOT NULL, details TEXT NOT NULL, amount INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'checkout', session TEXT UNIQUE, checked INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS pending_requests ON requests(state,checked);
CREATE VIEW IF NOT EXISTS dispatch AS
SELECT id,state,starts,city,json_extract(details,'$.street') AS street,
json_extract(details,'$.postal') AS postal,json_extract(details,'$.name') AS name,
json_extract(details,'$.phone') AS phone,json_extract(details,'$.email') AS email,
json_extract(details,'$.counts') AS rooms,amount/100.0 AS total_cad
FROM requests WHERE state IN ('authorized','paid') ORDER BY starts;
