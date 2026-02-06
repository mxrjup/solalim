import { Module } from '@nestjs/common';
import { NetworkController } from './network.controller';
import { NetworkService } from './network.service';
import { PrismaService } from 'src/prisma.service';

@Module({
    imports: [],
    controllers: [NetworkController],
    providers: [NetworkService, PrismaService]
})
export class NetworkModule {}
