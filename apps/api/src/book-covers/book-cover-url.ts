export function getBookCoverUrl(book: {
  readonly coverKey: string | null;
  readonly coverUrl: string | null;
}): string | null {
  return book.coverKey ? `/api/v1/covers/${book.coverKey}` : book.coverUrl;
}
