'use client';

import { useParams } from 'next/navigation';
import { TenantBreadcrumb } from '@/components/tenant-breadcrumb';
import { TenantMessageSync } from '@/components/tenant-message-sync';

export default function TenantMessageSyncPage() {
  const { tenantId } = useParams<{ tenantId: string }>();

  return (
    <div className="flex flex-col gap-4">
      <TenantBreadcrumb tenantId={tenantId} currentPage="Message sync" />
      <h1 className="text-2xl font-semibold">Message sync</h1>
      <TenantMessageSync key={tenantId} tenantId={tenantId} />
    </div>
  );
}
