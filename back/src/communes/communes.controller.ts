import { Controller, Get, Query } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';
import { Public } from '../auth/public.decorator';
import { PrismaService } from '../prisma/prisma.service';
import type { CommuneDto } from '../network/dto/NetworkResponseDto';

export const SEARCH_LIMIT = 20;

export class CommuneSearchDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 100)
  q: string;
}

/** Commune search for the network form. Public data (official list of communes). */
@Controller('communes')
export class CommunesController {
  constructor(private readonly prisma: PrismaService) {}

  /** By start of name (case ignored) or of INSEE code. shortcut: accents count ("beziers" misses Béziers); add unaccent if users ask. */
  @Public()
  @Get()
  search(@Query() { q }: CommuneSearchDto): Promise<CommuneDto[]> {
    return this.prisma.commune.findMany({
      where: {
        OR: [
          { name: { startsWith: q, mode: 'insensitive' } },
          { code: { startsWith: q.toUpperCase() } },
        ],
      },
      select: {
        code: true,
        name: true,
        department: true,
        region: { select: { code: true, name: true } },
      },
      orderBy: [{ name: 'asc' }, { code: 'asc' }],
      take: SEARCH_LIMIT,
    });
  }
}
