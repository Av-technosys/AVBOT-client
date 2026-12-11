'use client';

import { useParams } from 'next/navigation';
import { TenantContacts } from '@/components/tenant-contacts';

export default function ContactsPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  return <TenantContacts tenant={tenantId} />;
}
