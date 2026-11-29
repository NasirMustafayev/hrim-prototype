import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState, useEffect } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { useCurrentUser, useUpdateProfile, useChangePassword } from "@/hooks/use-api-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCan } from "@/hooks/use-permissions";
import { HolidayCalendarSettings } from "@/components/settings/HolidayCalendarSettings";
import { KioskSettings } from "@/components/settings/KioskSettings";

const Settings = () => {
  const { t } = useTranslation();
  const { user: authUser, signIn } = useAuth();
  const { data: currentUser, isLoading: userLoading } = useCurrentUser();
  const updateProfileMutation = useUpdateProfile();
  const changePasswordMutation = useChangePassword();
  // Both panels write company-wide configuration.
  const canManageSettings = useCan("manageSettings");

  // Use currentUser from API if available, otherwise fall back to authUser
  const user = currentUser || authUser;

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Load user data into form
  useEffect(() => {
    if (user) {
      setName(user.name || "");
      setEmail(user.email || "");
    }
  }, [user]);

  function handleUpdateProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      toast.error(t('settings.fillRequiredFields'));
      return;
    }

    updateProfileMutation.mutate(
      { name: name.trim(), email: email.trim() },
      {
        onSuccess: (updatedUser) => {
          toast.success(t('settings.profileUpdated', { defaultValue: 'Profile updated successfully!' }));
          // Update local storage and AuthProvider state with new user data
          if (updatedUser) {
            const token = localStorage.getItem("hrim_auth_token");
            if (token) {
              localStorage.setItem("hrim_user", JSON.stringify(updatedUser));
              // Update AuthProvider state by re-signing in with updated user data
              signIn(token, updatedUser);
            }
          }
        },
        onError: (error: any) => {
          toast.error(error.message || t('settings.failedToUpdateProfile'));
        },
      }
    );
  }

  function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      toast.error(t('settings.fillPasswordFields'));
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error(t('settings.passwordsDoNotMatch'));
      return;
    }
    if (newPassword.length < 6) {
      toast.error(t('settings.passwordMinLength'));
      return;
    }

    changePasswordMutation.mutate(
      {
        currentPassword,
        newPassword,
        confirmPassword,
      },
      {
        onSuccess: () => {
          toast.success(t('settings.passwordChanged'));
          setCurrentPassword("");
          setNewPassword("");
          setConfirmPassword("");
        },
        onError: (error: any) => {
          toast.error(error.message || t('settings.failedToChangePassword'));
        },
      }
    );
  }

  if (userLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">{t('settings.title')}</h2>
        <p className="text-muted-foreground">{t('settings.manageAccount')}</p>
      </div>

      <Card className="bg-gradient-card">
        <CardHeader>
          <CardTitle>{t('settings.accountSettings')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <form onSubmit={handleUpdateProfile} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="acc-name">{t('common.name')}</Label>
                <Input
                  id="acc-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="acc-email">{t('common.email')}</Label>
                <Input
                  id="acc-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>
            <Button
              type="submit"
              disabled={updateProfileMutation.isPending}
            >
              {updateProfileMutation.isPending ? t('settings.saving') : t('settings.saveAccount')}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="bg-gradient-card">
        <CardHeader>
          <CardTitle>{t('settings.changePassword')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="acc-password">{t('settings.currentPassword')}</Label>
              <Input
                id="acc-password"
                type="password"
                placeholder={t('settings.enterCurrentPassword')}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="acc-password-new">{t('settings.newPassword')}</Label>
                <Input
                  id="acc-password-new"
                  type="password"
                  placeholder={t('settings.enterNewPassword')}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={6}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="acc-password-confirm">{t('settings.confirmPassword')}</Label>
                <Input
                  id="acc-password-confirm"
                  type="password"
                  placeholder={t('settings.confirmNewPassword')}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                />
              </div>
            </div>
            <Button
              type="submit"
              disabled={changePasswordMutation.isPending}
            >
              {changePasswordMutation.isPending ? t('settings.changing') : t('settings.changePassword')}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="bg-gradient-card">
        <CardHeader>
          <CardTitle>{t('settings.accountInformation')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="grid gap-2 md:grid-cols-2">
            <div>
              <div className="text-sm text-muted-foreground">{t('settings.userId')}</div>
              <div className="text-sm font-medium font-mono text-xs">{user?.id || "N/A"}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">{t('settings.companyId')}</div>
              <div className="text-sm font-medium font-mono text-xs">{user?.companyId || "N/A"}</div>
            </div>
            {user?.role && (
              <div>
                <div className="text-sm text-muted-foreground">{t('settings.role')}</div>
                <div className="text-sm font-medium">{user.role}</div>
              </div>
            )}
            {user?.companyRole?.name && (
              <div>
                <div className="text-sm text-muted-foreground">{t('settings.customRole', { defaultValue: 'Custom role' })}</div>
                <div className="text-sm font-medium">{user.companyRole.name}</div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {canManageSettings && <HolidayCalendarSettings />}
      {canManageSettings && <KioskSettings />}
    </div>
  );
};

export default Settings;
