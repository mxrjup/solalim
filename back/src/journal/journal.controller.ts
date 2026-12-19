import { Controller, Get } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Parity } from '../config/parity.guard';
import type { JournalEntryDto } from './dto/journal-entry.dto';
import { JournalReadService } from './journal-read.service';

/** Hidden until the parity release (P00). Read only: the log is written by each service. */
@Parity()
@Controller('journal')
export class JournalController {
  constructor(private readonly journal: JournalReadService) {}

  @Get()
  latest(@CurrentUser() caller: AuthUser): Promise<JournalEntryDto[]> {
    return this.journal.latest(caller);
  }
}
