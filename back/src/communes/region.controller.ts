import { Controller, Get } from '@nestjs/common';
import { toRegionDto } from '../auth/auth.mapping';
import type { RegionDto } from '../auth/auth.types';
import { Public } from '../auth/public.decorator';
import { PrismaService } from '../prisma/prisma.service';

/** The 18 regions (fixed rows of the migration), for the account forms. Public data. */
@Controller('region')
export class RegionController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async list(): Promise<RegionDto[]> {
    return (
      await this.prisma.region.findMany({ orderBy: { name: 'asc' } })
    ).map(toRegionDto);
  }
}
