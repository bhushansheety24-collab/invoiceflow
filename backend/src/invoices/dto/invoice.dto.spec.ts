import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateInvoiceDto, QueryApprovalsDto, QueryInvoicesDto } from './invoice.dto';

const valid = {
  vendorName: 'ABC Technologies',
  description: 'Software development services',
  amount: '45000.00',
  currency: 'INR',
  dueDate: '2026-12-15',
};

function validateCreate(overrides: Record<string, unknown> = {}) {
  return validateSync(plainToInstance(CreateInvoiceDto, { ...valid, ...overrides }));
}

describe('invoice DTO validation', () => {
  it('accepts a valid create payload', () => {
    expect(validateCreate()).toHaveLength(0);
  });

  it.each(['0', '0.00', '01.00', '12.345', '1000000000000.00'])('rejects invalid amount %s', (amount) => {
    expect(validateCreate({ amount }).length).toBeGreaterThan(0);
  });

  it('accepts the largest DECIMAL(14,2) amount', () => {
    expect(validateCreate({ amount: '999999999999.99' })).toHaveLength(0);
  });

  it('rejects impossible calendar dates', () => {
    expect(validateCreate({ dueDate: '2026-02-30' }).length).toBeGreaterThan(0);
  });

  it('caps list pagination', () => {
    const errors = validateSync(plainToInstance(QueryInvoicesDto, { page: '10001' }));
    expect(errors.length).toBeGreaterThan(0);
  });

  it('validates the approvals invoiceId filter', () => {
    expect(validateSync(plainToInstance(QueryApprovalsDto, { invoiceId: '../../etc' })).length).toBeGreaterThan(0);
    expect(validateSync(plainToInstance(QueryApprovalsDto, { invoiceId: 'clh1234567890abcdef' }))).toHaveLength(0);
  });
});
