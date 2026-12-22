import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

/** Body of POST /delivery/:id/invoice-mail (inventory G16). The fields `{{prenom}}`, `{{nom}}`, `{{commande}}`, `{{achats}}` and `{{total}}` are filled for each buyer. */
export class InvoiceMailRequestDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  @Matches(/^[^\r\n]*$/, { message: 'subject must be on one line' })
  subject: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  body: string;

  /** Buyers to write to; all the buyers with a purchase when missing. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsInt({ each: true })
  @Min(1, { each: true })
  userIds?: number[];
}

/** What the screen shows before sending: the default text and who would receive it. */
export interface InvoiceMailPreviewDto {
  subject: string;
  body: string;
  recipients: {
    userId: number;
    firstName: string;
    lastName: string;
    amountCents: number;
  }[];
}
