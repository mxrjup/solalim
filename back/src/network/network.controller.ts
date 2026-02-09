import { BadRequestException, Body, Controller, Delete, Get, InternalServerErrorException, NotFoundException, Param, ParseIntPipe, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { NetworkService } from './network.service';
import type { NetworkRequestDto } from './dto/NetworkRequestDto';
import type { NetworkResponseDto } from './dto/NetworkResponseDto';
import { NetworkMapper } from './network.mapper';
import { FileInterceptor } from '@nestjs/platform-express/multer/interceptors/file.interceptor';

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

        return networks.map(network => NetworkMapper.toResponseDto(network));
    }

    @Post()
    @UseInterceptors(FileInterceptor('file'))
    async createNetwork(@Body() createNetworkDto: NetworkRequestDto, @UploadedFile() file: Express.Multer.File) : Promise<NetworkResponseDto | {}> {
        if (!createNetworkDto.name) throw new BadRequestException('Network name is required');

        const { network } = NetworkMapper.toEntity(createNetworkDto);
        const createdNetwork = await this.networkService.createNetwork(network, file);

        if (!createdNetwork) throw new InternalServerErrorException('Network could not be created');

        return NetworkMapper.toResponseDto(createdNetwork);
    }

    @Put('/:id')
    @UseInterceptors(FileInterceptor('file'))
    async updateNetwork(@Param('id', ParseIntPipe) id: number, @Body() updateNetworkDto: NetworkRequestDto, @UploadedFile() file: Express.Multer.File) : Promise<NetworkResponseDto | {}> {
        if (!updateNetworkDto.name) throw new BadRequestException('Network name is required');
        if (!file) throw new BadRequestException('File is required for network update');

        const updatedNetwork = await this.networkService.updateNetwork({ where: { id }, data: NetworkMapper.toEntity(updateNetworkDto).network }, file);

        if (!updatedNetwork) throw new InternalServerErrorException('Network could not be updated');

        return NetworkMapper.toResponseDto(updatedNetwork);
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
