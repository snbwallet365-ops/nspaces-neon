/**
 * Library: the agency's files, with real search, filters and collections.
 *
 * Files are plain records so they can live in Neon, KV or the device without a
 * second implementation. Search covers filename, tags and content notes.
 */

export type FileSource = "upload" | "generated" | "drive" | "email" | "browser";

export type LibraryFile = {
  id: string;
  name: string;
  type: string;
  sizeBytes: number;
  source: FileSource;
  collection: string | null;
  tags: string[];
  /** Short extracted text or note, used by search. */
  content?: string;
  createdAt: string;
  caseId?: string;
};

export const COLLECTIONS = [
  "Visa Forms & Guides",
  "AEWV & Candidate Records",
  "Architecture & Audits",
  "Personal / Non-Visa",
  "Uncategorized",
];

export type LibraryFilter = {
  query?: string;
  type?: string | "All types";
  source?: FileSource | "All sources";
  collection?: string | "All collections" | "Recent" | "Uncategorized";
};

const matchesQuery = (f: LibraryFile, q: string) => {
  if (!q) return true;
  const hay = `${f.name} ${f.tags.join(" ")} ${f.content ?? ""} ${f.collection ?? ""}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).every((term) => hay.includes(term));
};

export function filterFiles(files: LibraryFile[], filter: LibraryFilter): LibraryFile[] {
  const { query = "", type = "All types", source = "All sources", collection = "All collections" } = filter;
  return files
    .filter((f) => matchesQuery(f, query.trim()))
    .filter((f) => type === "All types" || f.type === type)
    .filter((f) => source === "All sources" || f.source === source)
    .filter((f) => {
      if (collection === "All collections") return true;
      if (collection === "Recent") return Date.now() - new Date(f.createdAt).getTime() < 7 * 86_400_000;
      if (collection === "Uncategorized") return !f.collection || f.collection === "Uncategorized";
      return f.collection === collection;
    })
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export const counts = (files: LibraryFile[]) => ({
  all: files.length,
  recent: filterFiles(files, { collection: "Recent" }).length,
  uncategorized: filterFiles(files, { collection: "Uncategorized" }).length,
  byCollection: Object.fromEntries(COLLECTIONS.map((c) => [c, files.filter((f) => (f.collection ?? "Uncategorized") === c).length])),
});

export const types = (files: LibraryFile[]) => Array.from(new Set(files.map((f) => f.type))).sort();

/** Bulk tagging for a selection, used by the collection controls. */
export function assignCollection(files: LibraryFile[], ids: string[], collection: string): LibraryFile[] {
  const set = new Set(ids);
  return files.map((f) => (set.has(f.id) ? { ...f, collection } : f));
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
