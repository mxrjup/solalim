export interface NetworkResponseDto {
  id: number;
  name: string;
  description: string | null;
  location: string | null;
  createdAt: Date;
  updatedAt: Date;
  imageUrl: string;
}
