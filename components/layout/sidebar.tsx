"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BellIcon,
  HomeIcon,
  KanbanSquareIcon,
  LayoutGridIcon,
  LogOutIcon,
  MenuIcon,
  SearchIcon,
  SettingsIcon,
  UsersIcon,
} from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";
import { UserAvatar } from "@/components/ui/avatar";
import { useNotificationStream, useUnreadCount } from "@/modules/notifications/use-unread-count";
import type { Profile } from "@/types/domain";

const NAV = [
  { href: "/", label: "Home", icon: HomeIcon, exact: true },
  { href: "/boards", label: "All Boards", icon: LayoutGridIcon },
  { href: "/members", label: "Members", icon: UsersIcon },
  { href: "/search", label: "Search", icon: SearchIcon },
  { href: "/notifications", label: "Notifications", icon: BellIcon, badge: true },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
] as const;

function NavLinks({ unread, onNavigate }: { unread: number; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="grid gap-0.5" aria-label="Main">
      {NAV.map((item) => {
        const active =
          "exact" in item && item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-primary/10 text-primary" : "text-foreground/80 hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
            <span className="flex-1">{item.label}</span>
            {"badge" in item && item.badge && unread > 0 && (
              <span className="min-w-5 rounded-full bg-primary px-1.5 text-center text-[0.7rem] font-semibold leading-5 text-primary-foreground">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function Brand({ workspaceName }: { workspaceName: string }) {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-3 py-1">
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <KanbanSquareIcon className="size-4.5" />
      </span>
      <span className="truncate font-semibold">{workspaceName}</span>
    </Link>
  );
}

function UserFooter({ user }: { user: Profile }) {
  return (
    <div className="flex items-center gap-2.5 border-t px-3 pt-3">
      <UserAvatar person={user} className="size-8 text-xs" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{user.full_name}</p>
        <p className="truncate text-xs text-muted-foreground">{user.role === "workspace_admin" ? "Workspace admin" : user.email}</p>
      </div>
      <form action="/auth/signout" method="post">
        <button
          type="submit"
          title="Sign out"
          className="rounded-md p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          <LogOutIcon className="size-4" />
          <span className="sr-only">Sign out</span>
        </button>
      </form>
    </div>
  );
}

export function AppSidebar({ user, workspaceName, initialUnread }: { user: Profile; workspaceName: string; initialUnread: number }) {
  const { data: unread = 0 } = useUnreadCount(user.id, initialUnread);
  useNotificationStream(user.id);
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Desktop: persistent sidebar */}
      <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col gap-4 border-r bg-sidebar py-4 lg:flex">
        <Brand workspaceName={workspaceName} />
        <div className="flex-1 overflow-y-auto px-2">
          <NavLinks unread={unread} />
        </div>
        <UserFooter user={user} />
      </aside>

      {/* Mobile: top bar + slide-over */}
      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur lg:hidden">
        <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
          <DialogPrimitive.Trigger className="relative rounded-md p-2 hover:bg-muted" aria-label="Open menu">
            <MenuIcon className="size-5" />
            {unread > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-primary" />}
          </DialogPrimitive.Trigger>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40" />
            <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col gap-4 bg-sidebar py-4 shadow-xl outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-left">
              <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
              <Brand workspaceName={workspaceName} />
              <div className="flex-1 overflow-y-auto px-2">
                <NavLinks unread={unread} onNavigate={() => setOpen(false)} />
              </div>
              <UserFooter user={user} />
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
        <Brand workspaceName={workspaceName} />
      </header>
    </>
  );
}
