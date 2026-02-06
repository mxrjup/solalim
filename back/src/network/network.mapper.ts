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
        };
    }

    static toEntity(requestDto: NetworkRequestDto): Omit<Network, "id" | "createdAt" | "updatedAt"> {
        return {
            name: requestDto.name,
            description: requestDto.description || "",
            location: requestDto.location || "",
        };
    }
}