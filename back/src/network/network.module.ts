import { Module } from '@nestjs/common';
import { NetworkController } from './network.controller';
import { NetworkService } from './network.service';
import { PrismaService } from 'src/prisma.service';
import { MinioService } from 'src/minio/minio.service';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
    imports: [ConfigModule],
    controllers: [NetworkController],
    providers: [
        NetworkService, 
        PrismaService, 
        {
            provide: 'MinioService',
            useFactory: (configService: ConfigService) => {
                return new MinioService(configService, 'network');
            },
            inject: [ConfigService],
        }
    ],
})
export class NetworkModule {}
