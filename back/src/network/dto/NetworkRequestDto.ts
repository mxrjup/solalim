export interface NetworkRequestDto {
    name: string;
    description: string;
    location: string;
    file: Express.Multer.File;
}