import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma.service';
import { Network, Prisma } from 'generated/prisma/client';
import { MinioService } from 'src/minio/minio.service';

@Injectable()
export class NetworkService {

    constructor(private readonly prisma: PrismaService, @Inject('MinioService') private readonly minioService: MinioService) {}

    private async network(
        networkWhereUniqueInput: Prisma.NetworkWhereUniqueInput,
    ): Promise<Network | null> {
        return this.prisma.network.findUnique({
            where: networkWhereUniqueInput,
        });
    }

    private async networks(params: {
        skip?: number;
        take?: number;
        cursor?: Prisma.NetworkWhereUniqueInput;
        where?: Prisma.NetworkWhereInput;
        orderBy?: Prisma.NetworkOrderByWithRelationInput;
    }): Promise<Network[]> {
        const { skip, take, cursor, where, orderBy } = params;
        return this.prisma.network.findMany({
            skip,
            take,
            cursor,
            where,
            orderBy,
        });
    }

    async getNetwork(id: number): Promise<Network | null> {
        return this.network({ id });
    }

    async getNetworks(page: number): Promise<Network[]> {
        const nbByPage : number = 10;
        return this.networks({ skip: (page - 1) * nbByPage, take: nbByPage });
    }

    async createNetwork(network : Omit<Network, "id" | "createdAt" | "updatedAt" | "imageUrl">, file: Express.Multer.File): Promise<Network> {
        let createdNetwork: Network | null = null;
        let originalname: string = `${Date.now()}_${network.name}`
        try {

            if(!file) throw new BadRequestException('File is required for network creation');

            file.originalname = originalname;
            const url =await this.minioService.uploadFile(file);

            const prismaInput: Prisma.NetworkCreateInput = {
                name: network.name,
                description: network.description,
                location: network.location,
                imageUrl: url,
            };

            createdNetwork = await this.prisma.network.create({
                data: prismaInput,
            });

            return createdNetwork;
        } catch (error) {
            if(file) await this.minioService.deleteFile(file.originalname);
            throw error;
        }

    }

    async updateNetwork(params: {
        where: Prisma.NetworkWhereUniqueInput;
        data: Prisma.NetworkUpdateInput;
    }, file?: Express.Multer.File): Promise<Network> {
        const { where, data } = params;
        let network: Network | null = null;
        try {

            network = await this.prisma.network.update({
                        where,
                        data,
                    });

            if(file) {

                if (network?.imageUrl) {
                    const fileName = network.imageUrl.split('/').pop();
                    if(fileName) {
                        await this.minioService.deleteFile(fileName);
                    }
                }

                file.originalname = `${Date.now()}_${network?.name}`;
                const url = await this.minioService.uploadFile(file);

                data.imageUrl = url;

                network = await this.prisma.network.update({ // Update the network with the new image URL
                    data,
                    where,
                });
            }
        } catch (error) {
            if(file) {
                await this.minioService.deleteFile(file.originalname);
            }
            throw error;
        }

        return network;
    }

    async deleteNetwork(params: { where: Prisma.NetworkWhereUniqueInput }): Promise<Network> {
        const { where } = params;

        try {
            const network = await this.prisma.network.delete({
                where,
            });

            if (network?.imageUrl) {

                const fileName = network.imageUrl.split('/').pop(); 
                if(fileName) await this.minioService.deleteFile(fileName);
            }

            return network

        } catch (error) {
            console.debug('Error deleting network:', error);
            throw error;
        }
    }
}