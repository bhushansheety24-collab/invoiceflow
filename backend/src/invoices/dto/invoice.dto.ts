import { Type, Transform } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';
import { InvoiceStatus, Prisma } from '@prisma/client';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const AMOUNT_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/;

export function IsPositiveMoney(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string): void {
    registerDecorator({
      name: 'isPositiveMoney',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown) {
          if (typeof value !== 'string' || !AMOUNT_PATTERN.test(value)) return false;
          const whole = value.split('.')[0];
          // DECIMAL(14,2) permits at most 12 integer digits.
          if (BigInt(whole) > 999_999_999_999n) return false;
          try {
            return new Prisma.Decimal(value).gt(0);
          } catch {
            return false;
          }
        },
        defaultMessage(args: ValidationArguments) {
          return `${args.property} must be greater than zero and fit DECIMAL(14,2) (max 999999999999.99).`;
        },
      },
    });
  };
}

export function IsIsoDate(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string): void {
    registerDecorator({
      name: 'isIsoDate',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown) {
          if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) return false;
          const parsed = new Date(`${value}T00:00:00.000Z`);
          return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
        },
        defaultMessage(args: ValidationArguments) {
          return `${args.property} must be a valid ISO date (YYYY-MM-DD).`;
        },
      },
    });
  };
}

export class CreateInvoiceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  vendorName!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  description!: string;

  @Matches(AMOUNT_PATTERN, {
    message: 'amount must be a decimal string with at most 2 fractional digits (e.g. "45000.00").',
  })
  @IsPositiveMoney()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  amount!: string;

  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter uppercase ISO code (e.g. INR).' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  currency!: string;

  @IsOptional()
  @IsIsoDate()
  issueDate?: string;

  @IsIsoDate()
  dueDate!: string;
}

export class UpdateInvoiceDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  vendorName?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  description?: string;

  @IsOptional()
  @Matches(AMOUNT_PATTERN, {
    message: 'amount must be a decimal string with at most 2 fractional digits (e.g. "45000.00").',
  })
  @IsPositiveMoney()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  amount?: string;

  @IsOptional()
  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter uppercase ISO code (e.g. INR).' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  currency?: string;

  @IsOptional()
  @IsIsoDate()
  issueDate?: string;

  @IsOptional()
  @IsIsoDate()
  dueDate?: string;
}

export class DecisionDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  comments?: string;
}

export class QueryInvoicesDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 10;

  @IsOptional()
  @IsEnum(InvoiceStatus)
  status?: InvoiceStatus;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  vendorName?: string;

  @IsOptional()
  @IsIn(['createdAt', 'updatedAt', 'dueDate', 'issueDate', 'amount', 'vendorName', 'status'])
  sortBy: string = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder: 'asc' | 'desc' = 'desc';
}

export class QueryApprovalsDto {
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,64}$/, { message: 'invoiceId has an invalid format.' })
  invoiceId?: string;
}
