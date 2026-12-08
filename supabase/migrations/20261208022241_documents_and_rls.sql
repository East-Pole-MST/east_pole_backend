CREATE TABLE public.documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES auth.users(id)
        ON DELETE CASCADE,

    title TEXT NOT NULL
        CHECK (
            char_length(trim(title)) BETWEEN 1 AND 200
        ),

    content TEXT NOT NULL DEFAULT ''
        CHECK (char_length(content) <= 100000),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX documents_user_id_idx
ON public.documents(user_id);

ALTER TABLE public.documents
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.documents FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.documents TO authenticated;


CREATE POLICY "Users can read own documents"
ON public.documents
FOR SELECT TO authenticated
USING (auth.uid() = user_id);


CREATE POLICY "Users can create own documents"
ON public.documents
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);


CREATE POLICY "Users can update own documents"
ON public.documents
FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);


CREATE POLICY "Users can delete own documents"
ON public.documents
FOR DELETE TO authenticated
USING (auth.uid() = user_id);


CREATE FUNCTION public.update_document_timestamp()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


CREATE TRIGGER documents_updated_at
BEFORE UPDATE ON public.documents
FOR EACH ROW
EXECUTE FUNCTION public.update_document_timestamp();