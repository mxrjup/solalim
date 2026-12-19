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
  /** Automatic validation of the candidacies (P04, inventory G3). Set by PUT /network/:id/validation. */
  autoValidate: boolean;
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

/** One point of the public map: light, no image and no description. */
export interface NetworkMapPointDto {
  id: number;
  name: string;
  commune: CommuneDto | null;
  latitude: number;
  longitude: number;
}

/** One choice of GET /network/options. */
export interface NetworkOptionDto {
  id: number;
  name: string;
  commune: CommuneDto | null;
}
