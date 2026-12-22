import type { DeliveryState } from '../../../generated/prisma/client';

/** G12: who bought in which deliveries of a network. One page of deliveries (the newest first), like the list. */
export interface CrosstabDto {
  /** The deliveries of the page that the caller may read, in the order of the list. */
  deliveries: { id: number; name: string; state: DeliveryState }[];
  /** All the deliveries of the network for these states, and the size of a page. */
  total: number;
  pageSize: number;
  /** The buyers with a purchase in at least one of these deliveries, by last name then first name. */
  buyers: {
    userId: number;
    firstName: string;
    lastName: string;
    /** One amount (cents) per delivery, in the same order; `null` when they bought nothing there. */
    amounts: (number | null)[];
    totalCents: number;
  }[];
  totals: { amounts: number[]; totalCents: number };
}
