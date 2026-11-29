import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Sun, Moon, MailCheck } from "lucide-react";
import { useTheme } from "@/theme/ThemeProvider";
import { useForgotPassword } from "@/hooks/use-api-query";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

const ForgotPassword = () => {
  const { theme, toggleTheme } = useTheme();
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  // The API answers the same way for a known and an unknown address, so the
  // page must too — showing "no such account" here would undo that.
  const mutation = useForgotPassword();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    mutation.mutate(email.trim(), { onSuccess: () => setSent(true) });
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
          <CardTitle>{t("auth.forgotPasswordTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          {sent ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-md border bg-muted/40 p-4">
                <MailCheck className="h-5 w-5 mt-0.5 text-muted-foreground shrink-0" />
                <p className="text-sm text-muted-foreground">
                  {t("auth.forgotPasswordSent")}
                </p>
              </div>
              <Button asChild variant="outline" className="w-full">
                <Link to="/login">{t("auth.backToLogin")}</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {t("auth.forgotPasswordDescription")}
              </p>
              <div className="space-y-2">
                <Label htmlFor="email">{t("auth.email")}</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={mutation.isPending}>
                {mutation.isPending ? t("common.sending") : t("auth.sendResetLink")}
              </Button>
              <Button asChild variant="ghost" className="w-full">
                <Link to="/login">{t("auth.backToLogin")}</Link>
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ForgotPassword;
