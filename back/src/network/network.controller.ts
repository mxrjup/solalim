import { BadRequestException, Body, Controller, Delete, Get, InternalServerErrorException, NotFoundException, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { NetworkService } from './network.service';
import type { NetworkRequestDto } from './dto/NetworkRequestDto';
import type { NetworkResponseDto } from './dto/NetworkResponseDto';
import { NetworkMapper } from './network.mapper';

@Controller('network')
export class NetworkController {
    constructor(private readonly networkService: NetworkService) {}

    @Get('/:id')
    async getNetwork(@Param('id', ParseIntPipe) id: number) : Promise<NetworkResponseDto> {
        const network = await this.networkService.getNetwork(id);
        if (!network) throw new NotFoundException('Network not found');
        return NetworkMapper.toResponseDto(network);
    }

    @Get('/page/:page')
    async getNetworks(@Param('page', ParseIntPipe) page: number) : Promise<(NetworkResponseDto[] | {})> {
        if (page < 1) throw new BadRequestException('Page number must be greater than 0');
        const networks = await this.networkService.getNetworks(page);
        if (networks.length === 0) throw new NotFoundException('No networks found for this page');
        return networks.map(NetworkMapper.toResponseDto);
    }

    @Post()
    async createNetwork(@Body() createNetworkDto: NetworkRequestDto) : Promise<NetworkResponseDto | {}> {
        if (!createNetworkDto.name) throw new BadRequestException('Network name is required');
        const network = await this.networkService.createNetwork(NetworkMapper.toEntity(createNetworkDto));
        if (!network) throw new InternalServerErrorException('Network could not be created');
        return NetworkMapper.toResponseDto(network);
    }

    @Put('/:id')
    async updateNetwork(@Param('id', ParseIntPipe) id: number, @Body() updateNetworkDto: NetworkRequestDto) : Promise<NetworkResponseDto | {}> {
        const network = await this.networkService.updateNetwork({ where: { id }, data: NetworkMapper.toEntity(updateNetworkDto) });
        if (!network) throw new InternalServerErrorException('Network could not be updated');
        return NetworkMapper.toResponseDto(network);
    }

    @Delete('/:id')
    async deleteNetwork(@Param('id', ParseIntPipe) id: number) {
        try {
            const deleted = await this.networkService.deleteNetwork({ where: { id } });
            if (!deleted) throw new NotFoundException('Network not found');
            return { message: 'Network deleted successfully' };
        } catch (error) {
            if (error.code === 'P2025') throw new NotFoundException('Network not found');
            throw new InternalServerErrorException('Network could not be deleted');
        }
    }
}
