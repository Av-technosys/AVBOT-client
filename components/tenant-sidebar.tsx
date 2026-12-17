'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { canManageTenant, useConsoleUser } from '@/components/console-session';
import {
  ArrowLeftIcon,
  Building2Icon,
  ChevronRightIcon,
  FileTextIcon,
  ListIcon,
  ImagesIcon,
  LayoutDashboardIcon,
  RefreshCwIcon,
  MessageCircleIcon,
  PlugIcon,
  UsersIcon,
  WorkflowIcon,
} from 'lucide-react';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar';

const tenantNavGroups = [
  {
    title: 'Messaging',
    items: [
      { title: 'Chat inbox', path: 'chat', icon: MessageCircleIcon },
      { title: 'Media', path: 'media', icon: ImagesIcon },
      { title: 'Marketing Campaign Flow', path: 'campaigns', icon: WorkflowIcon },
    ],
  },
  {
    title: 'People',
    items: [
      { title: 'Contacts', path: 'contacts', icon: UsersIcon },
      { title: 'Users', path: 'users', icon: UsersIcon },
    ],
  },
  {
    title: 'Integrations',
    items: [
      { title: 'WhatsApp', path: 'whatsapp', icon: MessageCircleIcon },
      { title: 'Salesforce Account', path: 'salesforce-connect', icon: PlugIcon },
      { title: 'Message sync', path: 'message-sync', icon: RefreshCwIcon },
    ],
  },
];

const innerMenus = {
  contacts: {
    title: 'Contacts',
    items: [
      { title: 'Contacts', path: '', icon: UsersIcon },
      { title: 'Contact lists', path: '/list', icon: ListIcon },
    ],
  },
  whatsapp: {
    title: 'WhatsApp',
    items: [
      { title: 'WhatsApp Account', path: '', icon: PlugIcon },
      { title: 'WhatsApp Templates', path: '/templates', icon: FileTextIcon },
    ],
  },
};

type InnerSection = keyof typeof innerMenus;

function TenantNavigation({
  tenantId,
  tenantPath,
  pathname,
}: {
  tenantId: string;
  tenantPath: string;
  pathname: string;
}) {
  const dashboardActive = pathname === tenantPath || pathname === `${tenantPath}/edit`;
  const user = useConsoleUser();
  const { state, isMobile, setOpen, setOpenMobile } = useSidebar();
  const routeSection =
    (Object.keys(innerMenus) as InnerSection[]).find((section) => {
      const href = `${tenantPath}/${section}`;
      return pathname === href || pathname.startsWith(`${href}/`);
    }) ?? null;
  const [menu, setMenu] = useState<{
    pathname: string;
    section: InnerSection | null;
    lastSection: InnerSection;
  }>({
    pathname,
    section: routeSection,
    lastSection: routeSection ?? 'contacts',
  });
  const section = menu.pathname === pathname ? menu.section : routeSection;
  const innerSection = section ?? menu.lastSection;
  const inner = innerMenus[innerSection];
  const pendingFocus = useRef<'back' | 'parent' | null>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const parentButtons = useRef<Record<InnerSection, HTMLButtonElement | null>>({
    contacts: null,
    whatsapp: null,
  });

  useEffect(() => {
    if (pendingFocus.current === 'back') backButton.current?.focus({ preventScroll: true });
    if (pendingFocus.current === 'parent')
      parentButtons.current[innerSection]?.focus({ preventScroll: true });
    pendingFocus.current = null;
  }, [section, innerSection]);

  function openSection(next: InnerSection) {
    if (!isMobile && state === 'collapsed') setOpen(true);
    pendingFocus.current = 'back';
    setMenu({ pathname, section: next, lastSection: next });
  }

  function back() {
    pendingFocus.current = 'parent';
    setMenu({ pathname, section: null, lastSection: innerSection });
  }

  return (
    <SidebarContent className="overflow-clip">
      <div className="grid min-h-0 flex-1 overflow-clip">
        <nav
          aria-label="Tenant menu"
          aria-hidden={section !== null}
          inert={section !== null}
          className={`col-start-1 row-start-1 min-h-0 overflow-y-auto transition-transform duration-200 ease-out motion-reduce:transition-none ${section ? 'pointer-events-none -translate-x-full' : 'translate-x-0'}`}
        >
          <SidebarHeader>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={
                    <Link
                      prefetch={false}
                      href={tenantPath}
                      onNavigate={() => setOpenMobile(false)}
                    />
                  }
                  size="lg"
                  tooltip="Tenant details"
                >
                  <div className="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-8 items-center justify-center rounded-md">
                    <Building2Icon />
                  </div>
                  <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">Tenant details</span>
                    <span className="text-sidebar-foreground/70 truncate text-xs">{tenantId}</span>
                  </div>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={
                    <Link
                      prefetch={false}
                      href={user.isAdmin ? '/admin' : '/tenant'}
                      onNavigate={() => setOpenMobile(false)}
                    />
                  }
                  tooltip="Back to tenants"
                >
                  <ArrowLeftIcon />
                  <span>Back to tenants</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem className="mt-3">
                <SidebarMenuButton
                  render={
                    <Link
                      prefetch={false}
                      href={tenantPath}
                      onNavigate={() => setOpenMobile(false)}
                    />
                  }
                  tooltip="Dashboard"
                  isActive={dashboardActive}
                  aria-current={dashboardActive ? 'page' : undefined}
                >
                  <LayoutDashboardIcon />
                  <span>Dashboard</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarHeader>
          {tenantNavGroups.map((group) => (
            <SidebarGroup key={group.title}>
              <SidebarGroupLabel>{group.title}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map((item) => {
                    if (
                      (item.path === 'users' || item.path === 'salesforce-connect') &&
                      !canManageTenant(user)
                    )
                      return null;
                    const href = `${tenantPath}/${item.path}`;
                    const active = pathname === href || pathname.startsWith(`${href}/`);
                    if (item.path === 'contacts' || item.path === 'whatsapp') {
                      const next = item.path;
                      return (
                        <SidebarMenuItem key={item.path}>
                          <SidebarMenuButton
                            ref={(element) => {
                              parentButtons.current[next] = element;
                            }}
                            tooltip={item.title}
                            isActive={active}
                            onClick={() => openSection(next)}
                          >
                            <item.icon />
                            <span>{item.title}</span>
                            <ChevronRightIcon className="ml-auto group-data-[collapsible=icon]:hidden" />
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    }
                    return (
                      <SidebarMenuItem key={item.path}>
                        <SidebarMenuButton
                          render={
                            <Link
                              prefetch={false}
                              href={href}
                              onNavigate={() => setOpenMobile(false)}
                            />
                          }
                          tooltip={item.title}
                          isActive={active}
                          aria-current={active ? 'page' : undefined}
                        >
                          <item.icon />
                          <span>{item.title}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
        <nav
          aria-label={`${inner.title} menu`}
          aria-hidden={section === null}
          inert={section === null}
          className={`col-start-1 row-start-1 min-h-0 overflow-y-auto transition-transform duration-200 ease-out motion-reduce:transition-none ${section ? 'translate-x-0' : 'pointer-events-none translate-x-full'}`}
        >
          <SidebarGroup>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton ref={backButton} tooltip="Back to main menu" onClick={back}>
                  <ArrowLeftIcon />
                  <span>Back to main menu</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
            <SidebarGroupLabel className="mt-3">{inner.title}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {inner.items.map((item) => {
                  const href = `${tenantPath}/${innerSection}${item.path}`;
                  const childPath = `${tenantPath}/${innerSection}${inner.items[1].path}`;
                  const childActive =
                    pathname === childPath || pathname.startsWith(`${childPath}/`);
                  const active = item.path
                    ? childActive
                    : routeSection === innerSection && !childActive;
                  return (
                    <SidebarMenuItem key={href}>
                      <SidebarMenuButton
                        render={
                          <Link
                            prefetch={false}
                            href={href}
                            onNavigate={() => setOpenMobile(false)}
                          />
                        }
                        tooltip={item.title}
                        isActive={active}
                        aria-current={active ? 'page' : undefined}
                      >
                        <item.icon />
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </nav>
      </div>
    </SidebarContent>
  );
}

export function TenantSidebar({ tenantId }: { tenantId: string }) {
  const pathname = usePathname();
  const tenantPath = `/tenant/${encodeURIComponent(tenantId)}`;

  return (
    <Sidebar collapsible="icon">
      <TenantNavigation
        key={tenantId}
        tenantId={tenantId}
        tenantPath={tenantPath}
        pathname={pathname}
      />
      <SidebarRail />
    </Sidebar>
  );
}
