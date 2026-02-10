import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Minio from 'minio';
import { MinIOConfig } from 'src/config/interface/MinIOConfig';

@Injectable()
export class MinioService implements OnModuleInit {

    private readonly minioClient: Minio.Client;
    private readonly minIOConfiguration: MinIOConfig;
    private readonly bucketName: string | undefined;

    constructor(private readonly configService: ConfigService, @Optional() bucketName?: string) {

        this.minIOConfiguration = this.configService.get<MinIOConfig>('minIO')!;
        this.bucketName = bucketName;

        this.minioClient = new Minio.Client({
            endPoint: this.minIOConfiguration.hostMinIO,
            port: this.minIOConfiguration.portS3,
            useSSL: this.minIOConfiguration.useSSL,
            accessKey: this.minIOConfiguration.rootUser,
            secretKey: this.minIOConfiguration.rootPassword,
        });
    }

    async onModuleInit() {
        if(this.bucketName) {
            const exists = await this.minioClient.bucketExists(this.bucketName);
            if (!exists) {
                await this.minioClient.makeBucket(this.bucketName, 'us-east-1');
                console.log(`Bucket ${this.bucketName} created successfully.`);
            } 
            try {
                const policy = this.getPubicReadPolicy(this.bucketName);
                await this.minioClient.setBucketPolicy(this.bucketName, policy);
                console.log(`Public read policy set for bucket ${this.bucketName}.`);
            } catch (error) {
                console.error(`Error setting bucket policy for ${this.bucketName}:`, error);
            }
        }
    }

    private getPubicReadPolicy(bucketName: string): string {
        const policy = {
            Version: "2012-10-17",
            Statement: [
                {
                    Effect: "Allow",
                    Principal: "*",
                    Action: ["s3:GetObject"],
                    Resource: [`arn:aws:s3:::${bucketName}/*`]
                }
            ]
        };
        return JSON.stringify(policy);
    }

    async uploadFile(file: Express.Multer.File): Promise<string> {
        const fileName = `${file.originalname}`;
        const bucketToCheck = await this.getValidBucketName(this.bucketName!);
        await this.minioClient.putObject(
            bucketToCheck,
            fileName,
            file.buffer,
            file.size,
            { 'Content-Type': file.mimetype }
        );
        return this.getFileUrl(fileName);
    }

    async deleteFile(fileName: string): Promise<void> {
        const bucketToCheck = await this.getValidBucketName(this.bucketName!);
        await this.minioClient.removeObject(bucketToCheck, fileName);
    }

    getFileUrl(fileName: string, bucketName?: string): string {
        const bucket = bucketName || this.bucketName!;
        
        const protocol = this.minIOConfiguration.useSSL ? 'https' : 'http';
        const host = this.minIOConfiguration.hostMinIO;
        const port = this.minIOConfiguration.portS3;
        
        const nodeEnv = this.configService.get<string>('nodeEnv');
        if (nodeEnv === 'production') {
            return `http://localhost/image/${bucket}/${fileName}`; 
        }
        else {
            return `${protocol}://${host}:${port}/${bucket}/${fileName}`;
        }
    }

    async getValidBucketName(bucketName: string): Promise<string> {
        if (!bucketName && !this.bucketName) throw new Error('Le nom du bucket doit être fourni.');
        const bucketToCheck = bucketName || this.bucketName!;
        
        const bucketExists = await this.minioClient.bucketExists(bucketToCheck);
        if (!bucketExists) throw new Error(`Bucket ${bucketToCheck} n'existe pas.`);

        return bucketToCheck;
    }

    async getListOfBuckets(): Promise<string[]> {
        const buckets = await this.minioClient.listBuckets();
        return buckets.map(bucket => bucket.name);
    }
}