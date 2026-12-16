export interface Document {
  id: string;
  owner_id: string;
  title: string;
  content: string;
  template?: string | null;
  folder_id?: string | null;
  starred_at?: string | null;
  background_image?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Bookmark {
  id: string;
  document_id: string;
  owner_id: string;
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
