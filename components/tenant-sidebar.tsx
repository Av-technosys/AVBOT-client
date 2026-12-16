'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { usePathname } from 'next/navigation';
import { canManageTenant, useConsoleUser } from '@/components/console-session';
import {
  ArrowLeftIcon,
  Building2Icon,
  ChevronDownIcon,
  ImagesIcon,
  LayoutDashboardIcon,
  RefreshCwIcon,
  MessageCircleIcon,
  PlugIcon,
  UsersIcon,
  WorkflowIcon,
  type LucideIcon,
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
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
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

function TenantSubmenu({
  title,
  icon: Icon,
  active,
  items,
}: {
  title: string;
  icon: LucideIcon;
  active: boolean;
  items: { title: string; href: string; active: boolean; description: string }[];
}) {
  const [expanded, setExpanded] = useState(active);
  const submenuId = useId();
  const { state, isMobile, setOpen, setOpenMobile } = useSidebar();

  function toggle() {
    if (!isMobile && state === 'collapsed') {
      setOpen(true);
      setExpanded(true);
    } else {
      setExpanded((value) => !value);
    }
  }

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        type="button"
        tooltip={title}
        isActive={active && (!expanded || (!isMobile && state === 'collapsed'))}
        className="text-sidebar-foreground/70 mt-1.5 h-8 gap-2 text-xs font-medium tracking-wider uppercase"
        aria-expanded={expanded}
        aria-controls={submenuId}
        onClick={toggle}
      >
        <Icon />
        <span>{title}</span>
        <ChevronDownIcon
          className={`ml-0.5 size-3! transition-transform group-data-[collapsible=icon]:hidden ${expanded ? '' : '-rotate-90'}`}
        />
      </SidebarMenuButton>
      <SidebarMenuSub id={submenuId} hidden={!expanded} className={expanded ? '' : 'hidden'}>
        {items.map((item) => (
          <SidebarMenuSubItem key={item.href}>
            <SidebarMenuSubButton
              render={
                <Link prefetch={false} href={item.href} onNavigate={() => setOpenMobile(false)} />
              }
              isActive={item.active}
              aria-current={item.active ? 'page' : undefined}
              title={item.description}
            >
              <span>{item.title}</span>
            </SidebarMenuSubButton>
          </SidebarMenuSubItem>
        ))}
      </SidebarMenuSub>
    </SidebarMenuItem>
  );
}

export function TenantSidebar({ tenantId }: { tenantId: string }) {
  const pathname = usePathname();
  const user = useConsoleUser();
  const { setOpenMobile } = useSidebar();
  const tenantPath = `/tenant/${encodeURIComponent(tenantId)}`;
  const dashboardActive = pathname === tenantPath || pathname === `${tenantPath}/edit`;

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              render={
                <Link prefetch={false} href={tenantPath} onNavigate={() => setOpenMobile(false)} />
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
          <SidebarMenuItem>
            <SidebarMenuButton
              render={
                <Link prefetch={false} href={tenantPath} onNavigate={() => setOpenMobile(false)} />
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
      <SidebarContent>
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
                  if (item.path === 'contacts' || item.path === 'whatsapp') {
                    const childPath =
                      item.path === 'contacts' ? `${href}/list` : `${href}/templates`;
                    const active = pathname === href || pathname.startsWith(`${href}/`);
                    const childActive =
                      pathname === childPath || pathname.startsWith(`${childPath}/`);
                    return (
                      <TenantSubmenu
                        key={`${href}:${pathname}`}
                        title={item.title}
                        icon={item.icon}
                        active={active}
                        items={[
                          {
                            title: item.path === 'contacts' ? 'Contacts' : 'WhatsApp Account',
                            href,
                            active: active && !childActive,
                            description:
                              item.path === 'contacts'
                                ? 'Tenant contacts'
                                : 'Accounts and WhatsApp numbers',
                          },
                          {
                            title:
                              item.path === 'contacts' ? 'Contact lists' : 'WhatsApp Templates',
                            href: childPath,
                            active: childActive,
                            description:
                              item.path === 'contacts'
                                ? 'Manage and create contact lists'
                                : 'WhatsApp message templates',
                          },
                        ]}
                      />
                    );
                  }
                  const active = pathname === href || pathname.startsWith(`${href}/`);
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
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
