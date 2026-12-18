export interface NetworkResponseDto {
  id: number;
  name: string;
  description: string | null;
  location: string | null;
  createdAt: Date;
  updatedAt: Date;
  imageUrl: string;
}

/** One page of networks, with the total number of networks to build the pagination. */
export interface NetworkPageDto {
  items: NetworkResponseDto[];
  total: number;
  pageSize: number;
}
