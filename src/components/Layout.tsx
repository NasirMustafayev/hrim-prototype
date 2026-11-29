import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { LogOut, Moon, Sun, Copy, Check, Crown, Shield, Bell } from "lucide-react";
import { Outlet, useNavigate, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/auth/AuthProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { useTranslation } from "react-i18next";
import { useOrganizationSettings, useNotifications, useMarkNotificationRead, useMarkAllNotificationsRead } from "@/hooks/use-api-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { getCompanyAvatar } from "@/lib/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// Helper function to generate slug from company name
function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function Layout() {
  const { signOut, userName, user } = useAuth();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { t } = useTranslation();
  const { data: organizationSettings } = useOrganizationSettings();
  const { data: notifications = [], refetch: refetchNotifications } = useNotifications({ limit: 20 });
  const { mutate: markNotificationRead } = useMarkNotificationRead();
  const { mutate: markAllNotificationsRead } = useMarkAllNotificationsRead();
  const [copied, setCopied] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [showQuickstartModal, setShowQuickstartModal] = useState(false);
  const [planNoticeOpen, setPlanNoticeOpen] = useState(false);
  const [planNoticeText, setPlanNoticeText] = useState("");
  const planLabel = useMemo(() => {
    if (!organizationSettings?.planType) return null;
    return organizationSettings.planType === 'ADVANCED'
      ? t('common.planAdvanced', { defaultValue: 'Advanced plan' })
      : t('common.planFree', { defaultValue: 'Free plan' });
  }, [organizationSettings?.planType, t]);

  // Generate company slug from company name
  const companySlug = useMemo(() => {
    if (!organizationSettings?.name) return null;
    return slugify(organizationSettings.name);
  }, [organizationSettings?.name]);

  // Quickstart modal logic
  useEffect(() => {
    if (!organizationSettings) return;
    const isDemo = organizationSettings.name?.toLowerCase().includes('demo');
    const key = user?.id ? `quickstart_seen_${user.id}` : null;

    if (isDemo) {
      setShowQuickstartModal(true);
      return;
    }

    if (key && !localStorage.getItem(key)) {
      setShowQuickstartModal(true);
    }
  }, [organizationSettings, user]);

  const closeQuickstartModal = () => {
    const key = user?.id ? `quickstart_seen_${user.id}` : null;
    if (key) localStorage.setItem(key, '1');
    setShowQuickstartModal(false);
  };

  useEffect(() => {
    if (!organizationSettings?.planType || !organizationSettings.planExpiresAt) return;
    if (organizationSettings.planType !== "ADVANCED") return;
    const expires = new Date(organizationSettings.planExpiresAt);
    const now = new Date();
    const diffDays = Math.ceil((expires.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 7 && diffDays >= 0) {
      const key = `plan_notice_${organizationSettings.planExpiresAt}`;
      if (!localStorage.getItem(key)) {
        setPlanNoticeText(
          t('notifications.plan.expiryNotice', {
            defaultValue: `Your Advanced plan expires in ${diffDays} day(s).`,
            days: diffDays,
          })
        );
        setPlanNoticeOpen(true);
        localStorage.setItem(key, 'shown');
      }
    }
  }, [organizationSettings?.planType, organizationSettings?.planExpiresAt, t]);

  const unreadCount = useMemo(
    () => notifications.filter((n: any) => !n.read).length,
    [notifications]
  );

  useEffect(() => {
    if (notificationsOpen) {
      refetchNotifications();
    }
  }, [notificationsOpen, refetchNotifications]);

  function handleLogout() {
    signOut();
    navigate("/login", { replace: true });
  }

  function handleCopySlug(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    
    if (!companySlug) return;
    
    // Fallback for older browsers
    const fallbackCopy = () => {
      const textArea = document.createElement('textarea');
      textArea.value = companySlug;
      textArea.style.position = 'fixed';
      textArea.style.left = '-999999px';
      textArea.style.top = '-999999px';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      
      try {
        const successful = document.execCommand('copy');
        if (successful) {
          setCopied(true);
          toast.success(t('common.slugCopied', { defaultValue: 'Slug copied to clipboard!' }));
          setTimeout(() => setCopied(false), 2000);
        } else {
          throw new Error('Copy command failed');
        }
      } catch (err) {
        toast.error(t('common.failedToCopySlug', { defaultValue: 'Failed to copy slug' }));
      } finally {
        document.body.removeChild(textArea);
      }
    };
    
    // Try modern clipboard API first
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(companySlug).then(() => {
        setCopied(true);
        toast.success(t('common.slugCopied', { defaultValue: 'Slug copied to clipboard!' }));
        setTimeout(() => setCopied(false), 2000);
      }).catch(() => {
        // Fallback if clipboard API fails
        fallbackCopy();
      });
    } else {
      // Use fallback for browsers without clipboard API
      fallbackCopy();
    }
  }

  function handleNotificationClick(notification: any) {
    if (!notification.read) {
      markNotificationRead(notification.id, {
        onSuccess: () => refetchNotifications(),
      });
    }
  }

  function handleMarkAll() {
    markAllNotificationsRead(undefined, {
      onSuccess: () => refetchNotifications(),
    });
  }

  function getNotificationText(notification: any) {
    let data: Record<string, unknown> = {};
    if (notification.data) {
      if (typeof notification.data === 'string') {
        try {
          data = JSON.parse(notification.data);
        } catch {
          data = {};
        }
      } else {
        data = notification.data;
      }
    }
    const asText = (value: unknown) =>
      typeof value === 'string' && value.trim().length > 0 ? value.trim() : '';

    switch (notification.type) {
      case 'CHECK_IN': {
        const checkInName = asText(data.employeeName) || t('common.employee', { defaultValue: 'Employee' });
        return {
          title: t('notifications.types.checkIn', {
            defaultValue: 'Employee checked in',
            name: checkInName,
          }),
          description: t('notifications.descriptions.checkIn', {
            defaultValue: notification.description || '',
            date: asText(data.date),
          }),
        };
      }
      case 'CHECK_OUT': {
        const checkOutName = asText(data.employeeName) || t('common.employee', { defaultValue: 'Employee' });
        return {
          title: t('notifications.types.checkOut', {
            defaultValue: 'Employee checked out',
            name: checkOutName,
          }),
          description: t('notifications.descriptions.checkOut', {
            defaultValue: notification.description || '',
            date: asText(data.date),
          }),
        };
      }
      case 'NEW_APPLICANT': {
        const jobTitle =
          asText(data.jobTitle) ||
          asText(data.job) ||
          t('recruitment.job', { defaultValue: 'Job' });
        const applicantName =
          asText(data.applicantName) ||
          t('notifications.applicantFallback', { defaultValue: 'Applicant' });
        return {
          title: t('notifications.types.newApplicant', {
            defaultValue: 'New applicant',
            job: jobTitle,
          }),
          description: t('notifications.descriptions.newApplicant', {
            defaultValue: notification.description || '',
            name: applicantName,
          }),
        };
      }
      case 'NEW_EMPLOYEE': {
        const employeeName = asText(data.employeeName) || t('common.employee', { defaultValue: 'Employee' });
        return {
          title: t('notifications.types.newEmployee', {
            defaultValue: 'New employee',
            name: employeeName,
          }),
          description: t('notifications.descriptions.newEmployee', {
            defaultValue: notification.description || '',
          }),
        };
      }
      default:
        return {
          title: t('notifications.genericTitle', {
            defaultValue: notification.title || t('notifications.title', { defaultValue: 'Notification' }),
          }),
          description: t('notifications.genericDescription', {
            defaultValue: notification.description || '',
            message: notification.description || '',
          }),
        };
    }
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar />

        <div className="flex-1 flex flex-col">
          <header className="min-h-16 border-b bg-card flex flex-col sm:flex-row items-start sm:items-center justify-between px-4 sm:px-6 gap-2 sm:gap-4 py-2 sm:py-0">
            <div className="flex items-center gap-2 sm:gap-4 w-full sm:w-auto">
              <SidebarTrigger />
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-semibold whitespace-nowrap">
                  {t('common.welcome', { defaultValue: 'Welcome' })}, {userName || t('common.user', { defaultValue: 'User' })}
                </h1>
                {user?.role && (
                  <Badge variant="outline" className="flex items-center gap-1 text-[10px] uppercase tracking-wide">
                    <Shield className="h-3 w-3" />
                    {user.role}
                  </Badge>
                )}
                {user?.companyRole?.name && (
                  <Badge variant="outline" className="flex items-center gap-1 text-[10px] uppercase tracking-wide">
                    <Crown className="h-3 w-3" />
                    {user.companyRole.name}
                  </Badge>
                )}
              </div>
            </div>
            {organizationSettings?.name && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-1 sm:gap-2 text-xs sm:text-sm text-muted-foreground w-full sm:w-auto">
                <div className="flex items-center gap-2">
                  <img
                    src={getCompanyAvatar(organizationSettings)}
                    alt={organizationSettings.name}
                    className="w-6 h-6 rounded object-cover flex-shrink-0"
                  />
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-foreground">{organizationSettings.name}</span>
                    {planLabel && (
                      <Badge
                        variant="outline"
                        className={`text-[10px] uppercase tracking-wide flex items-center gap-1 ${
                          organizationSettings.planType === 'ADVANCED'
                            ? 'bg-blue-100 text-blue-800 border-blue-200'
                            : ''
                        }`}
                      >
                        {organizationSettings.planType === 'ADVANCED' && <Crown className="h-3 w-3" />}
                        {planLabel}
                      </Badge>
                    )}
                  </div>
                </div>
                {companySlug && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-muted-foreground/50 hidden sm:inline">•</span>
                    <span className="text-muted-foreground/70 text-[10px] sm:text-xs">
                      {t('common.uniqueIdentifier', { defaultValue: 'Unique ID' })}:
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySlug}
                      className="group flex items-center gap-1 px-2 py-0.5 bg-primary/10 text-primary font-mono text-[10px] sm:text-xs rounded border border-primary/20 font-semibold hover:bg-primary/20 transition-colors cursor-pointer active:bg-primary/30"
                      title={t('common.copySlug', { defaultValue: 'Click to copy slug' })}
                      aria-label={t('common.copySlug', { defaultValue: 'Click to copy slug' })}
                    >
                      <span>{companySlug}</span>
                      {copied ? (
                        <Check className="h-3 w-3 text-primary" />
                      ) : (
                        <Copy className="h-3 w-3 text-primary/70 group-hover:text-primary transition-colors" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
            <div className="ml-auto sm:ml-0 flex items-center gap-2 w-full sm:w-auto justify-end sm:justify-start">
              <LanguageSwitcher />
              <Popover open={notificationsOpen} onOpenChange={setNotificationsOpen}>
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="icon" className="relative h-8 w-8 sm:h-9 sm:w-9" aria-label={t('notifications.title', { defaultValue: 'Notifications' })}>
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground text-[10px] rounded-full px-1.5 py-0.5 leading-none">
                        {unreadCount}
                      </span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-80">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold">{t('notifications.title', { defaultValue: 'Notifications' })}</h3>
                    <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={handleMarkAll} disabled={!unreadCount}>
                      {t('notifications.markAllRead', { defaultValue: 'Mark all read' })}
                    </Button>
                  </div>
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {notifications.length === 0 && (
                      <p className="text-sm text-muted-foreground py-4 text-center">
                        {t('notifications.empty', { defaultValue: 'No notifications yet' })}
                      </p>
                    )}
                    {notifications.map((notification: any) => {
                      const text = getNotificationText(notification);
                      return (
                      <button
                        key={notification.id}
                        onClick={() => handleNotificationClick(notification)}
                        className={`w-full text-left rounded border px-3 py-2 transition hover:border-primary ${
                          notification.read ? 'bg-muted/40 text-muted-foreground' : 'bg-background'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{text.title}</span>
                          <span className="text-[10px] text-muted-foreground">
                            {new Intl.DateTimeFormat('en-GB', {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            }).format(new Date(notification.createdAt))}
                          </span>
                        </div>
                        {text.description && (
                          <p className="text-xs text-muted-foreground mt-0.5">{text.description}</p>
                        )}
                      </button>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
              <Button variant="ghost" size="icon" aria-label="Toggle theme" onClick={toggleTheme} className="h-8 w-8 sm:h-9 sm:w-9">
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
              <Button variant="outline" size="sm" className="gap-2 h-8 sm:h-9 text-xs sm:text-sm" onClick={handleLogout}>
                <LogOut className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span className="hidden sm:inline">{t('auth.signOut')}</span>
                <span className="sm:hidden">{t('auth.signOut', { defaultValue: 'Logout' })}</span>
              </Button>
            </div>
          </header>

          <main className="flex-1 p-6"><Outlet /></main>

          <Dialog open={showQuickstartModal} onOpenChange={(open) => (!open ? closeQuickstartModal() : setShowQuickstartModal(true))}>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>{t('quickstart.modalTitle', { defaultValue: 'New here? Start with Quickstart' })}</DialogTitle>
                <DialogDescription>
                  {t('quickstart.modalDesc', { defaultValue: 'We recommend reading the quickstart to understand the basics of the platform.' })}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="flex justify-between sm:justify-end gap-2">
                <Button variant="ghost" onClick={closeQuickstartModal}>
                  {t('common.close', { defaultValue: 'Close' })}
                </Button>
                <Button asChild onClick={closeQuickstartModal}>
                  <Link to="/quickstart">{t('quickstart.goToQuickstart', { defaultValue: 'Open Quickstart' })}</Link>
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={planNoticeOpen} onOpenChange={setPlanNoticeOpen}>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>{t('notifications.plan.expiryTitle', { defaultValue: 'Plan notice' })}</DialogTitle>
                <DialogDescription>{planNoticeText}</DialogDescription>
              </DialogHeader>
              <DialogFooter className="flex justify-between sm:justify-end gap-2">
                <Button variant="ghost" onClick={() => setPlanNoticeOpen(false)}>
                  {t('common.close', { defaultValue: 'Close' })}
                </Button>
                <Button asChild>
                  <Link to="/upgrade">{t('upgrade.title', { defaultValue: 'Upgrade' })}</Link>
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </SidebarProvider>
  );
}
