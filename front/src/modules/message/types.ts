/** ADR 0008, section 5. `networkId` null: a message to everybody. `text` is plain text, never HTML. */
export interface MessageDto {
  id: number
  networkId: number | null
  title: string
  text: string
  /** null: the account was deleted. */
  authorId: number | null
  createdAt: string
  updatedAt: string
}

export type MessageContent = Pick<MessageDto, 'title' | 'text'>
