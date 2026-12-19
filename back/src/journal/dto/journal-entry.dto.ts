/** One line of GET /journal (P24). The author is resolved here; null = account deleted (ADR 0005, section 8). */
export interface JournalEntryDto {
  id: number;
  createdAt: string;
  action: string;
  author: { id: number; firstName: string; lastName: string } | null;
  targetType: string | null;
  targetId: number | null;
  details: unknown;
}
