import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { coded } from '../common/coded-error';
import { PrismaService } from '../prisma/prisma.service';
import type { PageDto, PageRequestDto, PageSummaryDto } from './dto/page.dto';

const select = {
  slug: true,
  title: true,
  body: true,
  updatedAt: true,
} as const;

/** Content pages and home text (P29 : V1, V7, A9). Everyone reads, only a national admin writes. */
@Injectable()
export class PageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionService,
  ) {}

  /** All pages, or those whose title or text contains `q` (case ignored). */
  list(q?: string): Promise<PageSummaryDto[]> {
    // shortcut: the search also matches HTML tag names in the body; use PostgreSQL full-text search if users complain.
    const where = q
      ? {
          OR: [
            { title: { contains: q, mode: 'insensitive' as const } },
            { body: { contains: q, mode: 'insensitive' as const } },
          ],
        }
      : {};
    return this.prisma.contentPage.findMany({
      where,
      select: { slug: true, title: true },
      orderBy: { title: 'asc' },
    });
  }

  async get(slug: string): Promise<PageDto> {
    const page = await this.prisma.contentPage.findUnique({
      where: { slug },
      select,
    });
    if (!page) throw new NotFoundException('Page not found');
    return page;
  }

  /** Creates the page or replaces its title and text. */
  async save(
    user: AuthUser,
    slug: string,
    dto: PageRequestDto,
  ): Promise<PageDto> {
    this.permissions.assertNational(user);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const page = await tx.contentPage.upsert({
          where: { slug },
          create: { slug, title: dto.title, body: dto.body },
          update: { title: dto.title, body: dto.body },
          select: { ...select, id: true },
        });
        await this.log(tx, 'PAGE_SAVED', user, page.id);
        return {
          slug: page.slug,
          title: page.title,
          body: page.body,
          updatedAt: page.updatedAt,
        };
      });
    } catch (error) {
      // Two first saves of the same slug at once: the second one hits the unique index.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw coded(
          409,
          'The page was created meanwhile',
          'Conflict',
          'PAGE_CONFLICT',
        );
      throw error;
    }
  }

  async delete(user: AuthUser, slug: string): Promise<void> {
    this.permissions.assertNational(user);
    try {
      await this.prisma.$transaction(async (tx) => {
        const { id } = await tx.contentPage.delete({
          where: { slug },
          select: { id: true },
        });
        await this.log(tx, 'PAGE_DELETED', user, id);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        throw new NotFoundException('Page not found');
      throw error;
    }
  }

  private log(
    tx: Prisma.TransactionClient,
    action: string,
    user: AuthUser,
    targetId: number,
  ) {
    return tx.journalEntry.create({
      data: { action, authorId: user.id, targetType: 'ContentPage', targetId },
    });
  }
}
