-- Let the Data API reach the documents and folders tables.
--
-- This project doesn't grant new public tables to the API roles automatically,
-- so without these grants every request fails with "permission denied for table".
-- The grants only let the API reach the tables; Row-Level Security still decides
-- which rows each user can see and change.
--
-- authenticated: signed-in users, through the frontend
-- service_role:  server code using the secret key, such as the onboarding function
-- anon gets nothing: signed-out visitors have no reason to touch these tables.

grant select, insert, update, delete on table public.documents to authenticated, service_role;
grant select, insert, update, delete on table public.folders to authenticated, service_role;
