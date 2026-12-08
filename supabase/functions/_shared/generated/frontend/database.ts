export interface Document {
  id: string;
  owner_id: string;
  title: string;
  content: string;
  // The template this document was made from (for example 'onboarding'), or null for
  // documents the user wrote.
  template?: string | null;
  // The folder the document sits in, or null for the top level.
  folder_id?: string | null;
  // When the user starred the document, or null. Starred documents also show as
  // shortcuts in the sidebar's Starred group.
  starred_at?: string | null;
  // The document's background: "stock:<id>" (an example photo in the frontend),
  // "upload:<path>" (an image in the owner's folder of the attachments bucket) or null.
  background_image?: string | null;
  created_at: string;
  updated_at: string;
}

// A named spot inside a document (public.bookmarks).
export interface Bookmark {
  id: string;
  document_id: string;
  owner_id: string;
  // Character offset into the document's text, plus the text after and before it, so
  // the spot is found again after edits.
  anchor_offset: number;
  anchor_text: string;
  anchor_prefix: string;
  label: string;
  created_at: string;
  updated_at: string;
}

export interface User {
  id: string;
  email: string;
  display_name: string | null;
  created_at: string;
}
