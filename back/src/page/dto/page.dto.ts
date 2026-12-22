import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { RICH_TEXT_MAX, richText } from '../../common/rich-text';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Path parameter of /page/:slug: lower case words joined by dashes, like « mentions-legales ». */
export class PageSlugDto {
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(80)
  slug: string;
}

/** Query of GET /page: optional search in titles and texts (V7). */
export class PageSearchDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;
}

/** Body of PUT /page/:slug. The text is rich text, cleaned before the length check. */
export class PageRequestDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @Transform(richText)
  @IsString()
  @MaxLength(RICH_TEXT_MAX)
  body: string;
}

export interface PageSummaryDto {
  slug: string;
  title: string;
}

export interface PageDto extends PageSummaryDto {
  body: string;
  updatedAt: Date;
}
