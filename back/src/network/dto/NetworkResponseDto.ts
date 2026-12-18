export interface CommuneDto {
  code: string;
  name: string;
  department: string;
  region: { code: string; name: string };
}

export interface NetworkResponseDto {
  id: number;
  name: string;
  description: string | null;
  shortDescription: string | null;
  location: string | null;
  communeId: number | null;
  commune: CommuneDto | null;
  latitude: number | null;
  longitude: number | null;
  visible: boolean;
  active: boolean;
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
