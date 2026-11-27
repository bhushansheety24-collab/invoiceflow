import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateSettingsDto } from './dto/settings.dto';

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get() {
    const settings = await this.prisma.workspaceSettings.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        companyName: '',
        contactEmail: null,
        address: null,
        taxId: null,
        defaultCurrency: 'INR',
        timezone: 'UTC',
      },
      update: {},
    });
    return this.serialize(settings);
  }

  async update(dto: UpdateSettingsDto) {
    await this.get();
    const settings = await this.prisma.workspaceSettings.update({
      where: { id: 'default' },
      data: {
        ...(dto.companyName !== undefined ? { companyName: dto.companyName } : {}),
        ...(dto.contactEmail !== undefined ? { contactEmail: dto.contactEmail } : {}),
        ...(dto.address !== undefined ? { address: dto.address } : {}),
        ...(dto.taxId !== undefined ? { taxId: dto.taxId } : {}),
        ...(dto.defaultCurrency !== undefined ? { defaultCurrency: dto.defaultCurrency } : {}),
        ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
      },
    });
    return this.serialize(settings);
  }

  private serialize(settings: {
    companyName: string;
    contactEmail: string | null;
    address: string | null;
    taxId: string | null;
    defaultCurrency: string;
    timezone: string;
    updatedAt: Date;
  }) {
    return {
      companyName: settings.companyName,
      contactEmail: settings.contactEmail,
      address: settings.address,
      taxId: settings.taxId,
      defaultCurrency: settings.defaultCurrency,
      timezone: settings.timezone,
      updatedAt: settings.updatedAt.toISOString(),
    };
  }
}
