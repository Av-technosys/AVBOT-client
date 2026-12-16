'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { canManageTenant, useConsoleUser } from '@/components/console-session';
import {
  getMessageSync,
  saveMessageSync,
  listSalesforceAccounts,
  type MessageSyncSettings,
  type SalesforceAccountSummary,
} from '@/lib/api';

export function TenantMessageSync({ tenantId }: { tenantId: string }) {
  const user = useConsoleUser();
  const editable = canManageTenant(user);
  const [settings, setSettings] = useState<MessageSyncSettings | null>(null);
  const [accounts, setAccounts] = useState<SalesforceAccountSummary[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.all([getMessageSync(tenantId), listSalesforceAccounts(tenantId)])
      .then(([sync, connections]) => {
        if (active) {
          setSettings(sync.data);
          setAccounts(connections.data.filter((account) => account.isActive !== false));
          setError('');
        }
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [tenantId, reload]);
  async function save() {
    if (!settings) return;
    setSaving(true);
    try {
      const result = await saveMessageSync(tenantId, settings);
      setSettings(result.data);
      setError('');
      toast.success('Message sync settings saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save message sync settings.');
    } finally {
      setSaving(false);
    }
  }
  const selectClass =
    'border-input bg-background h-9 w-full rounded-md border px-3 text-sm disabled:opacity-50';
  return (
    <Card>
      <CardHeader>
        <CardTitle>Message sync</CardTitle>
        <CardDescription>
          Enable message sync, then choose a platform and connected account for new messages and
          delivery updates.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <div role="alert" className="space-y-2">
            <p className="text-destructive text-sm">{error}</p>
            {!settings && (
              <Button variant="outline" onClick={() => setReload((n) => n + 1)}>
                Retry
              </Button>
            )}
          </div>
        )}
        {!settings && !error && (
          <p className="text-muted-foreground text-sm">Loading message sync settings...</p>
        )}
        {settings && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <Label htmlFor="sync-messages">
              <input
                id="sync-messages"
                type="checkbox"
                role="switch"
                checked={settings.enabled}
                disabled={!editable || saving}
                onChange={(event) => setSettings({ ...settings, enabled: event.target.checked })}
              />
              Enable message sync
            </Label>
            {settings.enabled && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="sync-provider">Platform</Label>
                  <select
                    id="sync-provider"
                    className={selectClass}
                    value={settings.provider ?? ''}
                    disabled={!editable || saving}
                    onChange={(event) =>
                      setSettings({
                        ...settings,
                        provider: event.target.value === 'salesforce' ? 'salesforce' : null,
                        salesforceAccountId: null,
                      })
                    }
                  >
                    <option value="">Select platform</option>
                    <option value="salesforce">Salesforce</option>
                  </select>
                </div>
                {settings.provider === 'salesforce' && (
                  <div className="space-y-2">
                    <Label htmlFor="sync-salesforce-account">Salesforce connection</Label>
                    <select
                      id="sync-salesforce-account"
                      className={selectClass}
                      value={settings.salesforceAccountId ?? ''}
                      disabled={!editable || saving || settings.provider !== 'salesforce'}
                      onChange={(event) =>
                        setSettings({
                          ...settings,
                          salesforceAccountId: event.target.value || null,
                        })
                      }
                    >
                      <option value="">Select connected account</option>
                      {accounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.username} — {account.salesforceApiUrl}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
            {settings.enabled && settings.provider === 'salesforce' && !accounts.length && (
              <p className="text-muted-foreground text-sm">
                Connect a Salesforce account before enabling message sync.
              </p>
            )}
            {editable && (
              <Button
                type="submit"
                disabled={
                  saving ||
                  (settings.enabled &&
                    (!settings.salesforceAccountId ||
                      settings.provider !== 'salesforce' ||
                      !accounts.some((account) => account.id === settings.salesforceAccountId)))
                }
              >
                {saving ? 'Saving...' : 'Save message sync'}
              </Button>
            )}
          </form>
        )}
      </CardContent>
    </Card>
  );
}
