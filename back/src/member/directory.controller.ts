import { Controller, Get, Param, Query } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { PositiveIntPipe } from '../common/positive-int.pipe';
import { Parity } from '../config/parity.guard';
import { DirectoryService } from './directory.service';
import type { DirectoryDto } from './dto/directory.dto';
import { DirectoryQueryDto } from './dto/directory.dto';

/** Hidden until the parity release (P00). */
@Parity()
@Controller('network/:id/directory')
export class DirectoryController {
  constructor(private readonly directory: DirectoryService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Query() query: DirectoryQueryDto,
  ): Promise<DirectoryDto> {
    return this.directory.list(user, id, query);
  }
}
