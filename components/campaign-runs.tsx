'use client';
import { useCallback, useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { TenantMediaPicker } from '@/components/tenant-media-picker';
import type { TenantMedia } from '@/lib/media-api';
import { PlayIcon, XIcon, RefreshCwIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  listWhatsappAccounts,
  listSalesforceAccounts,
  listConnectionRecords,
  type WhatsappAccount,
  type SalesforceAccountSummary,
  type ConnectionRecord,
} from '@/lib/api';
import {
  createRun,
  listRuns,
  getRun,
  saveRun,
  runAction,
  audiencePage,
  enrollmentPage,
  getRunProgress,
  selectRunMedia,
  type Audience,
  type CampaignRun,
  type RuntimeConfig,
  type RunPreview,
  type QueuedPreparation,
  type Page,
  type Enrollment,
  type Binding,
} from '@/lib/marketing-api';
import {
  ContactPicker,
  contactSelectionCount,
  emptyContactSelection,
} from '@/components/contact-picker';
import {
  getContactLists,
  type ContactFilters,
  type ContactList,
  type ContactPickerPage,
} from '@/lib/contact-lists-api';
const selectClass = 'bg-background w-full rounded-md border px-3 py-2 text-sm';
function searchAudience(audience: Audience | null): Audience {
  if (!audience)
    return { selection: { mode: 'selected', ids: [] }, filters: { searchField: 'name' } };
  if (audience.selection.mode === 'list') return { selection: audience.selection };
  const filters = audience.filters ?? {};
  const previous = (['city', 'state', 'location', 'country'] as const).filter((key) =>
    filters[key]?.trim(),
  );
  const field = previous[0];
  // Older drafts can contain several simultaneous filters. Require a fresh selection
  // when converting them to one search so a broader audience is never preselected.
  const changesScope = Boolean(filters.source || previous.length + (filters.q ? 1 : 0) > 1);
  return {
    selection: changesScope ? { mode: 'selected', ids: [] } : audience.selection,
    filters: {
      q: filters.q || (field ? filters[field] : '') || '',
      searchField: filters.q
        ? filters.searchField || 'all'
        : field || filters.searchField || 'name',
      salesforceConnectId: filters.salesforceConnectId ?? '',
    },
  };
}
const date = (value: string | null) => (value ? new Date(value).toLocaleString('en-IN') : '—');
const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Could not process campaign run';

export function CampaignRuns({
  tenant,
  campaignId,
  disabled = false,
}: {
  tenant: string;
  campaignId: string;
  disabled?: boolean;
}) {
  const [runs, setRuns] = useState<CampaignRun[]>([]);
  const [open, setOpen] = useState<CampaignRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const reload = useCallback(async () => {
    const { data } = await listRuns(tenant, campaignId);
    setRuns(data);
  }, [tenant, campaignId]);
  useEffect(() => {
    if (!expanded) return;
    let active = true;
    listRuns(tenant, campaignId)
      .then(({ data }) => {
        if (active) setRuns(data);
      })
      .catch((error) => {
        if (active) toast.error(message(error));
      });
    return () => {
      active = false;
    };
  }, [expanded, tenant, campaignId]);
  async function start() {
    setBusy(true);
    try {
      const { data } = await createRun(tenant, campaignId);
      setOpen(data);
      setExpanded(true);
      await reload();
    } catch (error) {
      toast.error(message(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">Campaign runs</p>
          <p className="text-muted-foreground text-sm">
            Choose recipients, configure messages, and monitor delivery.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Hide history' : 'Run history'}
          </Button>
          <Button disabled={disabled || busy} onClick={start}>
            <PlayIcon />
            Run campaign
          </Button>
        </div>
      </div>
      {disabled && (
        <p className="text-muted-foreground mt-2 text-xs">
          Save the workflow before creating a run. Publish the campaign before starting delivery.
        </p>
      )}
      {expanded && (
        <div className="mt-4 space-y-2">
          {!runs.length && <p className="text-muted-foreground text-sm">No runs yet.</p>}
          {runs.map((r) => (
            <button
              key={r.id}
              className="hover:bg-muted flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-left text-sm"
              onClick={() => {
                getRun(tenant, campaignId, r.id)
                  .then(({ data }) => setOpen(data))
                  .catch((error) => toast.error(message(error)));
              }}
            >
              <span>
                {date(r.createdAt)} · {r.status}
              </span>
              <span>
                {r.completedContacts}/{r.totalContacts} complete · {r.failedContacts} failed ·{' '}
                {r.stoppedContacts} stopped
              </span>
            </button>
          ))}
        </div>
      )}
      {open && (
        <RunDialog
          key={open.id}
          tenant={tenant}
          campaignId={campaignId}
          initial={open}
          onClose={() => {
            setOpen(null);
            reload().catch((error) => toast.error(message(error)));
          }}
        />
      )}
    </div>
  );
}
function RunDialog({
  tenant,
  campaignId,
  initial,
  onClose,
}: {
  tenant: string;
  campaignId: string;
  initial: CampaignRun;
  onClose: () => void;
}) {
  const audienceGroup = useId();
  const [run, setRun] = useState(initial);
  const [step, setStep] = useState(
    initial.preparation?.mode === 'start' ? 3 : initial.preparation?.mode === 'preview' ? 2 : 0,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [audience, setAudience] = useState<Audience>(() => searchAudience(initial.audience));
  const [accountId, setAccountId] = useState(initial.whatsappConnectId ?? '');
  const [numberId, setNumberId] = useState(initial.whatsappConnectNumberId ?? '');
  const [accounts, setAccounts] = useState<WhatsappAccount[]>([]);
  const [salesforce, setSalesforce] = useState<SalesforceAccountSummary[]>([]);
  const [numbers, setNumbers] = useState<ConnectionRecord[]>([]);
  const [config, setConfig] = useState<RuntimeConfig>(initial.runtimeConfig);
  const [preview, setPreview] = useState<RunPreview | null>(initial.preparation?.preview ?? null);
  const [contacts, setContacts] = useState<ContactPickerPage | null>(null);
  const [contactError, setContactError] = useState('');
  const [lists, setLists] = useState<ContactList[] | null>(null);
  const [listError, setListError] = useState('');
  const listMode = audience.selection.mode === 'list';
  const listId = audience.selection.mode === 'list' ? audience.selection.listId : undefined;
  const selectedList = lists?.find((list) => list.id === listId);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Page<Enrollment> | null>(null);
  const [recipientPage, setRecipientPage] = useState(1);
  const account = accounts.find((a) => a.id === accountId);
  const draft = run.status === 'DRAFT';
  const preparation = run.preparation;
  const preparing = preparation?.status === 'PENDING' || preparation?.status === 'PROCESSING';
  const preparationFailed = preparation?.status === 'FAILED';
  const refresh = useCallback(async () => {
    const [{ data: entry }, { data: recipients }] = await Promise.all([
      getRunProgress(tenant, campaignId, initial.id),
      enrollmentPage(tenant, campaignId, initial.id, recipientPage, 'progress'),
    ]);
    setRun((current) => ({ ...current, ...entry }));
    setRows(recipients);
  }, [tenant, campaignId, initial.id, recipientPage]);
  useEffect(() => {
    Promise.all([listWhatsappAccounts(tenant), listSalesforceAccounts(tenant)])
      .then(([a, s]) => {
        setAccounts(a.data);
        setSalesforce(s.data);
      })
      .catch((e) => setError(message(e)));
  }, [tenant]);
  useEffect(() => {
    let active = true;
    if (!accountId) return;
    listConnectionRecords(tenant, `whatsapp-accounts/${accountId}/numbers`)
      .then(({ data }) => {
        if (active) setNumbers(data);
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
    };
  }, [tenant, accountId]);
  useEffect(() => {
    if (!draft || !listMode) return;
    const controller = new AbortController();
    getContactLists(tenant, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          setLists(data);
          setListError('');
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setListError(message(error));
      });
    return () => controller.abort();
  }, [tenant, draft, listMode]);
  useEffect(() => {
    if (!draft || listId === '') return;
    let active = true;
    audiencePage(tenant, campaignId, run.id, page, audience.filters, listId)
      .then(({ data }) => {
        if (active) {
          const lastPage = Math.max(1, Math.ceil(data.total / data.pageSize));
          if (page > lastPage) setPage(lastPage);
          else setContacts(data);
          setContactError('');
        }
      })
      .catch((error) => {
        if (active) setContactError(message(error));
      });
    return () => {
      active = false;
    };
  }, [tenant, campaignId, run.id, page, audience.filters, listId, draft]);
  useEffect(() => {
    if (!draft || !preparing) return;
    let active = true;
    let pending = false;
    const timer = setInterval(async () => {
      if (pending) return;
      pending = true;
      try {
        const { data } = await getRunProgress(tenant, campaignId, initial.id);
        if (!active) return;
        setRun((current) => ({ ...current, ...data }));
        if (data.preparation?.preview) setPreview(data.preparation.preview);
        if (data.status === 'RUNNING') toast.success('Campaign started');
      } catch (error) {
        if (active) setError(message(error));
      } finally {
        pending = false;
      }
    }, 1500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [tenant, campaignId, initial.id, draft, preparing]);
  useEffect(() => {
    if (draft) return;
    let active = true;
    const load = () =>
      refresh().catch((e) => {
        if (active) setError(message(e));
      });
    load();
    const timer = run.status === 'RUNNING' ? setInterval(load, 10000) : undefined;
    return () => {
      active = false;
      if (timer) clearInterval(timer);
    };
  }, [draft, refresh, run.status]);
  function changePage(value: number) {
    setContacts(null);
    setContactError('');
    setPage(value);
  }
  function changeList(value: string) {
    changePage(1);
    setPreview(null);
    setAudience({ selection: { mode: 'list', listId: value } });
  }
  function changeMode(mode: Audience['selection']['mode']) {
    if (mode === 'list') {
      changeList('');
      return;
    }
    if (listMode) changePage(1);
    setPreview(null);
    setAudience({
      filters: audience.filters ?? { searchField: 'name' },
      selection: mode === 'all' ? { mode: 'all', excludedIds: [] } : emptyContactSelection,
    });
  }
  function filter(filters: ContactFilters) {
    changePage(1);
    setPreview(null);
    setAudience({
      filters,
      selection:
        audience.selection.mode === 'all'
          ? { mode: 'all', excludedIds: [] }
          : emptyContactSelection,
    });
  }
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    const { data } = await saveRun(tenant, campaignId, run.id, {
      audience,
      runtimeConfig: config,
      ...(accountId && numberId
        ? { whatsappConnectId: accountId, whatsappConnectNumberId: numberId }
        : {}),
    });
    setRun(data);
    return data;
  }
  async function requestPreview() {
    setPreview(null);
    const { data } = await runAction<RunPreview | QueuedPreparation>(
      tenant,
      campaignId,
      run.id,
      'preview',
    );
    if ('preparation' in data) setRun((current) => ({ ...current, preparation: data.preparation }));
    else setPreview(data);
  }
  async function next() {
    await save();
    if (step === 1 || step === 2) await requestPreview();
    setStep((s) => Math.min(3, s + 1));
  }
  function binding(nodeId: string, key: string, value: Binding) {
    setConfig((c) => ({ ...c, [nodeId]: { ...c[nodeId], [key]: value } }));
  }
  async function selectMedia(nodeId: string, file: TenantMedia | null, format?: string) {
    if (!file) {
      setConfig((c) => ({
        ...c,
        [nodeId]: {
          ...c[nodeId],
          'header.media': { source: 'fixed', value: '' },
          'header.filename': { source: 'fixed', value: '' },
        },
      }));
      return;
    }
    await perform(async () => {
      const { data } = await selectRunMedia(tenant, campaignId, run.id, file.slug, format ?? '');
      setConfig((c) => ({
        ...c,
        [nodeId]: {
          ...c[nodeId],
          'header.media': { source: 'fixed', value: `id:${data.id}`, mediaSlug: file.slug },
          'header.filename': { source: 'fixed', value: data.filename },
        },
      }));
      toast.success('Media selected. Save to keep this selection.');
    });
  }
  async function stop(path = 'stop') {
    await perform(async () => {
      await runAction(tenant, campaignId, run.id, path);
      await refresh();
      toast.success('Remaining messages stopped');
    });
  }
  const selectedCount =
    audience.selection.mode === 'list'
      ? (contacts?.total ?? 0)
      : contactSelectionCount(audience.selection, contacts?.total ?? 0);
  const missingList = !!(listId && lists && !selectedList);
  const canUseAudience = listMode
    ? !!selectedList && !contactError && selectedCount > 0
    : selectedCount > 0;
  return (
    <div className="bg-background/80 fixed inset-0 z-50 flex items-center justify-center p-3 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="run-title"
        className="bg-background max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-2xl border shadow-xl"
      >
        <header className="bg-background sticky top-0 z-10 flex items-center justify-between border-b p-5">
          <div>
            <h2 id="run-title" className="text-lg font-semibold">
              {draft ? 'Set up campaign run' : 'Campaign run'}
            </h2>
            <p className="text-muted-foreground text-xs">
              {run.id} · {run.status}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            disabled={busy}
            aria-label="Close campaign run"
            onClick={onClose}
          >
            <XIcon />
          </Button>
        </header>
        <div className="space-y-5 p-5">
          {error && (
            <p role="alert" className="text-destructive rounded-lg border p-3 text-sm">
              {error}
            </p>
          )}
          {draft ? (
            <>
              <ol className="grid grid-cols-4 gap-2 text-xs">
                {['Audience', 'WhatsApp sender', 'Template fields/files', 'Review and start'].map(
                  (label, i) => (
                    <li
                      key={label}
                      className={`rounded-lg border p-3 ${step === i ? 'bg-primary text-primary-foreground' : ''}`}
                    >
                      {i + 1}. {label}
                    </li>
                  ),
                )}
              </ol>
              {preparing && preparation && (
                <p role="status" className="rounded-lg border p-3 text-sm">
                  Preparing audience · {preparation.processed.toLocaleString('en-IN')} processed ·{' '}
                  {preparation.eligible.toLocaleString('en-IN')} eligible
                </p>
              )}
              {preparationFailed && (
                <p role="alert" className="text-destructive rounded-lg border p-3 text-sm">
                  {preparation?.error ?? 'Could not prepare the audience.'}
                </p>
              )}
              <fieldset disabled={busy || preparing} className="space-y-4">
                {step === 0 && (
                  <>
                    <div className="flex flex-wrap gap-4 text-sm">
                      {(
                        [
                          ['selected', 'Specific contacts'],
                          ['all', 'All contacts'],
                          ['list', 'Contact list'],
                        ] as const
                      ).map(([mode, label]) => (
                        <label key={mode} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={audienceGroup}
                            checked={audience.selection.mode === mode}
                            onChange={() => changeMode(mode)}
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                    {listMode ? (
                      <>
                        <label className="block space-y-2 text-sm">
                          Contact list
                          <select
                            className={selectClass}
                            value={listId}
                            onChange={(e) => changeList(e.target.value)}
                          >
                            <option value="">Choose a contact list</option>
                            {listId && !selectedList && (
                              <option value={listId} disabled>
                                {missingList
                                  ? 'List no longer available'
                                  : 'Loading selected list…'}
                              </option>
                            )}
                            {lists?.map((list) => (
                              <option key={list.id} value={list.id}>
                                {list.name} · {list.memberCount} contacts
                              </option>
                            ))}
                          </select>
                        </label>
                        {listError && (
                          <p role="alert" className="text-destructive text-sm">
                            {listError}
                          </p>
                        )}
                        {missingList && (
                          <p role="alert" className="text-destructive text-sm">
                            Choose a different contact list.
                          </p>
                        )}
                        {lists?.length === 0 && (
                          <Link
                            prefetch={false}
                            className="text-primary text-sm underline"
                            href={`/tenant/${encodeURIComponent(tenant)}/contacts`}
                          >
                            Create a list in Contacts
                          </Link>
                        )}
                        {listId && (
                          <ContactPicker
                            results={contacts}
                            page={page}
                            onPageChange={changePage}
                            error={contactError}
                          />
                        )}
                      </>
                    ) : (
                      <ContactPicker
                        results={contacts}
                        page={page}
                        onPageChange={changePage}
                        search={{ filters: audience.filters ?? {}, onChange: filter, salesforce }}
                        selection={
                          audience.selection.mode === 'list' ? undefined : audience.selection
                        }
                        onSelectionChange={(selection) => {
                          setPreview(null);
                          setAudience((old) => ({ ...old, selection }));
                        }}
                        error={contactError}
                      />
                    )}
                    <p className="text-muted-foreground text-sm">
                      {audience.selection.mode === 'all' &&
                        'All matching contacts across pages are selected unless unchecked. '}
                      Consent, blocking, suppression, phone numbers, and template values are checked
                      before starting.
                    </p>
                  </>
                )}
                {step === 1 && (
                  <>
                    <label className="block space-y-2 text-sm">
                      WhatsApp account
                      <select
                        className={selectClass}
                        value={accountId}
                        onChange={(e) => {
                          setAccountId(e.target.value);
                          setNumberId('');
                          setConfig({});
                          setPreview(null);
                        }}
                      >
                        <option value="">Select account</option>
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.businessAccountId} · {a.apiVersion}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-2 text-sm">
                      Associated sender number
                      <select
                        className={selectClass}
                        value={numberId}
                        onChange={(e) => {
                          setNumberId(e.target.value);
                          setConfig({});
                        }}
                      >
                        <option value="">Select sender number</option>
                        {numbers.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.phoneNumber} · {n.numberId}
                          </option>
                        ))}
                      </select>
                    </label>
                    {account && (
                      <div className="bg-muted rounded-lg p-4 text-sm">
                        <p>API version: {account.apiVersion}</p>
                        <p>Access token: {account.hasAccessToken ? 'Saved' : 'Missing'}</p>
                        <p>Webhook App Secret: {account.hasWebhookSecret ? 'Saved' : 'Missing'}</p>
                      </div>
                    )}
                    <Link
                      prefetch={false}
                      className="text-primary text-sm underline"
                      href={`/tenant/${encodeURIComponent(tenant)}/whatsapp`}
                      target="_blank"
                    >
                      Configure account credentials or add a sender number
                    </Link>
                    <Button
                      variant="outline"
                      onClick={() =>
                        perform(async () => {
                          const { data } = await listWhatsappAccounts(tenant);
                          setAccounts(data);
                          if (accountId) {
                            const n = await listConnectionRecords(
                              tenant,
                              `whatsapp-accounts/${accountId}/numbers`,
                            );
                            setNumbers(n.data);
                          }
                        })
                      }
                    >
                      Refresh saved accounts
                    </Button>
                    <p className="text-muted-foreground text-xs">
                      All reachable templates must belong to this account. Changing sender clears
                      previous file and field selections.
                    </p>
                  </>
                )}
                {step === 2 && (
                  <div className="space-y-5">
                    {preview?.nodes.map((node) => (
                      <article key={node.id} className="space-y-4 rounded-xl border p-4">
                        <div>
                          <h3 className="font-medium">{node.label}</h3>
                          <p className="text-muted-foreground text-xs">
                            {node.template.name} · {node.template.language}
                          </p>
                        </div>
                        <div className="bg-muted rounded-lg p-3 text-sm whitespace-pre-wrap">
                          {node.template.components
                            .filter(
                              (c) =>
                                ['HEADER', 'BODY', 'FOOTER'].includes(String(c.type)) && c.text,
                            )
                            .map((c, i) => (
                              <p key={i}>{String(c.text)}</p>
                            ))}
                        </div>
                        {!node.fields.length && (
                          <p className="text-muted-foreground text-sm">
                            This template needs no runtime values.
                          </p>
                        )}
                        {node.fields.map((field) => {
                          const b = config[node.id]?.[field.key] ?? { source: 'fixed', value: '' };
                          if (field.kind === 'media')
                            return (
                              <div key={field.key} className="space-y-2">
                                <label
                                  className="text-sm font-medium"
                                  htmlFor={`${node.id}-${field.key}`}
                                >
                                  {field.format?.toLowerCase()} from media gallery
                                </label>
                                <TenantMediaPicker
                                  tenant={tenant}
                                  format={field.format}
                                  value={b.mediaSlug}
                                  id={`${node.id}-${field.key}`}
                                  hasSelection={!!b.value}
                                  disabled={busy}
                                  onSelect={(file) => {
                                    void selectMedia(node.id, file, field.format);
                                  }}
                                />
                              </div>
                            );
                          return (
                            <div key={field.key} className="space-y-2">
                              <label
                                className="text-sm font-medium"
                                htmlFor={`${node.id}-${field.key}`}
                              >
                                {field.label}
                              </label>
                              <div className="grid gap-2 sm:grid-cols-[160px_1fr]">
                                <select
                                  className={selectClass}
                                  aria-label={`${field.label} source`}
                                  value={b.source}
                                  onChange={(e) =>
                                    binding(node.id, field.key, {
                                      ...b,
                                      source: e.target.value as Binding['source'],
                                      value: '',
                                    })
                                  }
                                >
                                  <option value="fixed">Fixed value</option>
                                  <option value="contact">Contact field</option>
                                </select>
                                <Input
                                  id={`${node.id}-${field.key}`}
                                  placeholder={
                                    b.source === 'contact'
                                      ? 'name, email, customData.propertyName'
                                      : 'Enter value'
                                  }
                                  value={b.value}
                                  onChange={(e) =>
                                    binding(node.id, field.key, { ...b, value: e.target.value })
                                  }
                                />
                              </div>
                              {b.source === 'contact' && (
                                <>
                                  <Input
                                    aria-label={`${field.label} fallback`}
                                    placeholder="Fallback when contact field is empty (optional)"
                                    value={b.fallback ?? ''}
                                    onChange={(e) =>
                                      binding(node.id, field.key, {
                                        ...b,
                                        fallback: e.target.value,
                                      })
                                    }
                                  />
                                  <p className="text-muted-foreground text-xs">
                                    Fields: name, phone, whatsappPhoneNumber, email, location, city,
                                    state, country, source, customData.key
                                  </p>
                                </>
                              )}
                            </div>
                          );
                        })}
                      </article>
                    ))}
                  </div>
                )}
                {step === 3 && preview && (
                  <>
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        ['Targeted', preview.total],
                        ['Eligible', preview.eligible],
                        ['Excluded', preview.excluded],
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-xl border p-4">
                          <p className="text-muted-foreground text-xs">{label}</p>
                          <p className="text-2xl font-semibold">{value}</p>
                        </div>
                      ))}
                    </div>
                    {listMode && selectedList && (
                      <p className="text-sm">Contact list: {selectedList.name}</p>
                    )}
                    <p className="text-sm">
                      Sender: {numbers.find((n) => n.id === numberId)?.phoneNumber} ·{' '}
                      {account?.apiVersion}. Previous recipients can join this new run. Recipient
                      eligibility is checked again when starting and sending.
                    </p>
                    {!!preview.exclusions.length && (
                      <details>
                        <summary className="cursor-pointer text-sm">
                          Excluded recipients ({preview.excluded}; first 100 shown)
                        </summary>
                        <ul className="mt-2 space-y-1 text-xs">
                          {preview.exclusions.map((x) => (
                            <li key={x.contactId}>
                              {x.name || x.contactId}: {x.reason}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    {preview.samples.map((sample) => (
                      <details key={sample.contactId} className="rounded-lg border p-3">
                        <summary className="cursor-pointer text-sm">
                          Preview for {sample.name || 'contact'} · {sample.phone}
                        </summary>
                        {sample.messages.map((m, i) => (
                          <MessagePreview
                            key={i}
                            payload={m}
                            source={
                              preview.nodes.find(
                                (n) => n.template.name === (m.template as { name: string }).name,
                              )?.template.components ?? []
                            }
                          />
                        ))}
                      </details>
                    ))}
                  </>
                )}
                <div className="flex flex-wrap justify-between gap-2 border-t pt-4">
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      disabled={step === 0}
                      onClick={() => setStep((s) => s - 1)}
                    >
                      Back
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() =>
                        perform(async () => {
                          await save();
                          toast.success('Draft saved');
                        })
                      }
                    >
                      Save draft
                    </Button>
                  </div>
                  {step >= 2 && (preparationFailed || !preview) ? (
                    <Button
                      onClick={() =>
                        perform(async () => {
                          await save();
                          if (preparation?.mode === 'start' || !preview) setStep(2);
                          await requestPreview();
                        })
                      }
                    >
                      Preview again
                    </Button>
                  ) : step < 3 ? (
                    <Button
                      disabled={
                        (step === 0 && !canUseAudience) || (step === 1 && (!accountId || !numberId))
                      }
                      onClick={() => perform(next)}
                    >
                      Continue
                    </Button>
                  ) : (
                    <Button
                      disabled={!preview?.eligible}
                      onClick={() =>
                        perform(async () => {
                          await save();
                          const { data } = await runAction<CampaignRun | QueuedPreparation>(
                            tenant,
                            campaignId,
                            run.id,
                            'start',
                          );
                          if (!('id' in data)) {
                            setRun((current) => ({ ...current, preparation: data.preparation }));
                          } else {
                            setRun(data);
                            toast.success('Campaign started');
                          }
                        })
                      }
                    >
                      Start campaign · {preview?.eligible ?? 0} recipients
                    </Button>
                  )}
                </div>
              </fieldset>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  if (window.confirm('Cancel this draft run?')) stop();
                }}
              >
                Cancel draft run
              </Button>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
                {[
                  ['Recipients', run.totalContacts],
                  ['Completed', run.completedContacts],
                  ['Failed', run.failedContacts],
                  ['Skipped', run.skippedContacts],
                  ['Stopped', run.stoppedContacts],
                  ['Needs review', run.reviewRequired ?? 0],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border p-3">
                    <p className="text-muted-foreground text-xs">{label}</p>
                    <p className="text-xl font-semibold">{value}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={busy} onClick={() => perform(refresh)}>
                  <RefreshCwIcon />
                  Refresh
                </Button>
                {run.status === 'RUNNING' && (
                  <Button
                    variant="destructive"
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          'Permanently stop all remaining messages in this run? A request already being sent may finish.',
                        )
                      )
                        stop();
                    }}
                  >
                    Stop whole run
                  </Button>
                )}
                <p className="text-muted-foreground self-center text-xs">
                  Active runs refresh every 10 seconds.
                </p>
              </div>
              <div className="space-y-3">
                {rows?.rows.map((e) => (
                  <article key={e.id} className="space-y-3 rounded-xl border p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">
                          {e.contact.name || e.contact.phone}{' '}
                          <span className="text-muted-foreground text-xs">{e.recipientPhone}</span>
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {e.status} · Current:{' '}
                          {run.snapshot?.nodes.find((n) => n.id === e.currentNodeId)?.label || '—'}{' '}
                          · Next:{' '}
                          {run.snapshot?.nodes.find((n) => n.id === e.nextNodeId)?.label ||
                            e.nextAction ||
                            '—'}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          Next action: {date(e.nextActionAt)}
                        </p>
                      </div>
                      {['ACTIVE', 'WAITING'].includes(e.status) && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Stop remaining messages for ${e.contact.name || e.contact.phone}?`,
                              )
                            )
                              stop(`enrollments/${e.id}/stop`);
                          }}
                        >
                          Stop recipient
                        </Button>
                      )}
                    </div>
                    {(e.lastError || e.stopReason) && (
                      <p className="text-destructive text-xs">{e.lastError || e.stopReason}</p>
                    )}
                    <details>
                      <summary className="cursor-pointer text-xs">
                        Message and execution history ({e.executions.length})
                      </summary>
                      <div className="mt-2 space-y-2">
                        {e.executions.map((x) => (
                          <div key={x.id} className="bg-muted space-y-1 rounded-lg p-3 text-xs">
                            <p>
                              {run.snapshot?.nodes.find((n) => n.id === x.campaignNodeId)?.label} ·{' '}
                              {x.status} · {x.message?.status || 'Pending'}
                              {x.branchKey ? ` · ${x.branchKey}` : ''}
                            </p>
                            <p>
                              Sent: {date(x.message?.sentAt ?? null)} · Delivered:{' '}
                              {date(x.message?.deliveredAt ?? null)} · Read:{' '}
                              {date(x.message?.readAt ?? null)}
                            </p>
                            {x.message?.failedAt && <p>Failed: {date(x.message.failedAt)}</p>}
                            {(x.message?.errorMessage || x.errorMessage) && (
                              <p className="text-destructive">
                                {x.message?.errorCode ? `Code ${x.message.errorCode}: ` : ''}
                                {x.message?.errorMessage || x.errorMessage}
                              </p>
                            )}
                            {x.status === 'REVIEW' && run.status === 'RUNNING' && (
                              <div className="flex gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={busy}
                                  onClick={() =>
                                    perform(async () => {
                                      await runAction(
                                        tenant,
                                        campaignId,
                                        run.id,
                                        `executions/${x.id}/resolve`,
                                        { resolution: 'mark-failed' },
                                      );
                                      await refresh();
                                    })
                                  }
                                >
                                  Mark failed
                                </Button>
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  disabled={busy}
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        'WhatsApp may already have sent this message. Retrying can send a duplicate. Retry anyway?',
                                      )
                                    )
                                      perform(async () => {
                                        await runAction(
                                          tenant,
                                          campaignId,
                                          run.id,
                                          `executions/${x.id}/resolve`,
                                          { resolution: 'retry' },
                                        );
                                        await refresh();
                                      });
                                  }}
                                >
                                  Retry · may duplicate
                                </Button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </details>
                  </article>
                ))}
              </div>
              <Pagination
                page={recipientPage}
                total={rows?.total ?? 0}
                onChange={setRecipientPage}
              />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
function Pagination({
  page,
  total,
  onChange,
}: {
  page: number;
  total: number;
  onChange: (page: number) => void;
}) {
  return (
    <div className="flex items-center justify-between text-xs">
      <span>
        {total} contacts · Page {page} of {Math.max(1, Math.ceil(total / 25))}
      </span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page * 25 >= total}
          onClick={() => onChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
function MessagePreview({
  payload,
  source,
}: {
  payload: Record<string, unknown>;
  source: Record<string, unknown>[];
}) {
  const template = payload.template as {
    name: string;
    components?: {
      type: string;
      parameters?: {
        text?: string;
        parameter_name?: string;
        type: string;
        image?: { link?: string };
        video?: { link?: string };
        document?: { link?: string; filename?: string };
      }[];
    }[];
  };
  function text(component: Record<string, unknown>) {
    const values =
      template.components?.find((c) => c.type === String(component.type).toLowerCase())
        ?.parameters ?? [];
    return String(component.text ?? '').replace(
      /\{\{([^{}]+)\}\}/g,
      (_, key: string) =>
        values.find((p, i) => (p.parameter_name ?? String(i + 1)) === key.trim())?.text ??
        `{{${key}}}`,
    );
  }
  return (
    <div className="mt-3 max-w-md rounded-2xl border bg-emerald-50 p-4 text-sm text-slate-900 dark:bg-emerald-950 dark:text-slate-100">
      <p className="mb-3 text-xs opacity-60">{template.name}</p>
      {source.map((c, i) => {
        if (['BODY', 'HEADER', 'FOOTER'].includes(String(c.type)) && c.text)
          return (
            <p
              key={i}
              className={`mb-2 whitespace-pre-wrap ${c.type === 'HEADER' ? 'font-semibold' : c.type === 'FOOTER' ? 'text-xs opacity-60' : ''}`}
            >
              {text(c)}
            </p>
          );
        if (c.type === 'HEADER' && c.format)
          return (
            <p key={i} className="mb-3 rounded-lg border p-3 text-xs">
              {String(c.format)} attachment ·{' '}
              {template.components?.find((x) => x.type === 'header')?.parameters?.[0]?.document
                ?.filename || 'Selected media'}
            </p>
          );
        if (c.type === 'BUTTONS' && Array.isArray(c.buttons))
          return (
            <div key={i} className="mt-3 space-y-2 border-t pt-3">
              {c.buttons.map((b: { text?: string; type?: string }, j: number) => (
                <p
                  key={j}
                  className="rounded-lg border p-2 text-center text-sky-700 dark:text-sky-300"
                >
                  {b.text || b.type}
                </p>
              ))}
            </div>
          );
        return null;
      })}
    </div>
  );
}
