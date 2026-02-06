import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma.service';
import { Network, Prisma } from 'generated/prisma/client';

@Injectable()
export class NetworkService {
  constructor(private readonly prisma: PrismaService) {}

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
        console.debug(`Fetching network with id: ${id}`);
        return this.network({ id });
    }

    async getNetworks(page: number): Promise<Network[]> {
        const nbByPage : number = 10;
        return this.networks({ skip: (page - 1) * nbByPage, take: nbByPage });
    }

    async createNetwork(data: Prisma.NetworkCreateInput): Promise<Network> {
        return this.prisma.network.create({
            data,
        });
    }

    async updateNetwork(params: {
        where: Prisma.NetworkWhereUniqueInput;
        data: Prisma.NetworkUpdateInput;
    }): Promise<Network> {
        const { where, data } = params;
        return this.prisma.network.update({
            data,
            where,
        });
    }

    async deleteNetwork(params: { where: Prisma.NetworkWhereUniqueInput }): Promise<Network> {
        const { where } = params;
        return this.prisma.network.delete({
            where,
        });
    }
}