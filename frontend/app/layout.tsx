import type { Metadata } from 'next';
import './globals.css';
import { AppShell } from '@/components/layout/app-shell';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'InvoiceFlow — Invoices & Approvals',
  description: 'Your invoices. Your approvals. One simple workspace.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
