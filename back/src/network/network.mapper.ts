import { NetworkRequestDto } from "./dto/NetworkRequestDto";
import { NetworkResponseDto } from "./dto/NetworkResponseDto";
import { Network } from "generated/prisma/client";

export class NetworkMapper {
    static toResponseDto(network: Network): NetworkResponseDto {
        return {
            id: network.id,
            name: network.name,
            description: network.description || "",
            location: network.location || "",
            createdAt: network.createdAt,
            updatedAt: network.updatedAt,
            imageUrl: network.imageUrl,
        };
    }

    static toEntity(requestDto: NetworkRequestDto): {network: Omit<Network, "id" | "createdAt" | "updatedAt" | "imageUrl">, file: Express.Multer.File} {
        return {
            network: {
                name: requestDto.name,
                description: requestDto.description || "",
                location: requestDto.location || "",
            },
            file: requestDto.file
        };
    }
}