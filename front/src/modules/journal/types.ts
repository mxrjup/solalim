/** One line of GET /journal (ADR 0005, section 8). `author` null: the account was deleted. */
export interface JournalEntryDto {
  id: number
  createdAt: string
  action: string
  author: { id: number; firstName: string; lastName: string } | null
  targetType: string | null
  targetId: number | null
  details: unknown
}
