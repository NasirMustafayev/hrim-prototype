import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Sun, Moon, AlertCircle } from "lucide-react";
import { useTheme } from "@/theme/ThemeProvider";
import { useResetPassword } from "@/hooks/use-api-query";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

const MIN_LENGTH = 6;

const ResetPassword = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { theme, toggleTheme } = useTheme();
  const { t } = useTranslation();

  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const mutation = useResetPassword();

  const mismatch = confirm.length > 0 && password !== confirm;
  const tooShort = password.length > 0 && password.length < MIN_LENGTH;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token || mismatch || tooShort || password.length < MIN_LENGTH) return;

    mutation.mutate(
      { token, newPassword: password },
      {
        onSuccess: () => {
          // The reset revoked every existing session, so there is nothing to
          // resume — send them to sign in with the new password.
          toast.success(t("auth.resetPasswordSuccess"));
          navigate("/login", { replace: true });
        },
        onError: (error: any) => {
          toast.error(error?.message || t("auth.resetPasswordFailed"));
        },
      }
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-6 gap-6">
      <div className="fixed top-4 right-4 flex items-center gap-2">
        <LanguageSwitcher />
        <button
          aria-label="Toggle theme"
          onClick={toggleTheme}
          className="inline-flex items-center justify-center h-9 w-9 rounded-md border bg-card text-foreground hover:bg-muted transition"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <img src="/hrimlogo1.svg" alt="HRim" className="app-logo h-10" />

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t("auth.resetPasswordTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          {!token ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-md border border-destructive/30 bg-destructive/5 p-4">
                <AlertCircle className="h-5 w-5 mt-0.5 text-destructive shrink-0" />
                <p className="text-sm text-muted-foreground">{t("auth.resetPasswordNoToken")}</p>
              </div>
              <Button asChild variant="outline" className="w-full">
                <Link to="/forgot-password">{t("auth.requestNewLink")}</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="password">{t("auth.newPassword")}</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                {tooShort && (
                  <p className="text-xs text-destructive">
                    {t("auth.passwordTooShort", { count: MIN_LENGTH })}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm">{t("auth.confirmPassword")}</Label>
                <Input
                  id="confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                />
                {mismatch && (
                  <p className="text-xs text-destructive">{t("auth.passwordsDoNotMatch")}</p>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {t("auth.resetPasswordSignsOutOthers")}
              </p>
              <Button
                type="submit"
                className="w-full"
                disabled={mutation.isPending || mismatch || password.length < MIN_LENGTH}
              >
                {mutation.isPending ? t("common.saving") : t("auth.setNewPassword")}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ResetPassword;
