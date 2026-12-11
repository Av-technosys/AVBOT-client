'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { PlusIcon } from 'lucide-react';
import { ContactListsDialog, ContactListsManager } from '@/components/contact-lists-dialog';
import { TenantBreadcrumb } from '@/components/tenant-breadcrumb';
import { TenantContacts } from '@/components/tenant-contacts';
import { Button } from '@/components/ui/button';

export default function ContactListsPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  return <TenantContactLists key={tenantId} tenant={tenantId} />;
}

function TenantContactLists({ tenant }: { tenant: string }) {
  const [creating, setCreating] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div className="flex flex-col gap-5">
      <TenantBreadcrumb tenantId={tenant} currentPage="Contact lists" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Contact lists</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Manage this tenant’s contact lists or create a new list.
          </p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <PlusIcon /> New list
        </Button>
      </div>
      <ContactListsManager
        tenant={tenant}
        refreshKey={refreshKey}
        renderMembers={(contactList, onBack, onChanged) => (
          <TenantContacts
            tenant={tenant}
            contactList={contactList}
            onBack={onBack}
            onChanged={onChanged}
          />
        )}
      />
      {creating && (
        <ContactListsDialog
          tenant={tenant}
          mode="create"
          onClose={() => {
            setCreating(false);
            setRefreshKey((value) => value + 1);
          }}
        />
      )}
    </div>
  );
}
