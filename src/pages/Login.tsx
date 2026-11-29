import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Sun, Moon } from "lucide-react";
import { useTheme } from "@/theme/ThemeProvider";
import { useAuth } from "@/auth/AuthProvider";
import { useLogin } from "@/hooks/use-api-query";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { loginErrors } from "@/lib/validation";

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn, isAuthenticated } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const hasTurnstile = !!import.meta.env.VITE_TURNSTILE_SITE_KEY && import.meta.env.MODE === "production";

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated) {
      const redirectTo = (location.state as any)?.from?.pathname || "/dashboard";
      navigate(redirectTo, { replace: true });
    }
  }, [isAuthenticated, navigate, location]);
  
  const loginMutation = useLogin({
    onSuccess: (data) => {
      signIn(data.token, data.user);
      toast.success(t('auth.loginSuccessful'));
      const redirectTo = (location.state as any)?.from?.pathname || "/dashboard";
      navigate(redirectTo, { replace: true });
    },
    onError: (error: any) => {
      toast.error(error.message || t('auth.loginFailed'));
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const found = loginErrors({ email, password });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    loginMutation.mutate({ email, password, turnstileToken: turnstileToken || undefined });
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
      <Link to="/" aria-label="Go to landing">
        <img
          src="/hrimlogo1.svg"
          alt="HRim"
          className={`h-16 sm:h-20 app-logo ${theme === "dark" ? "app-logo-white" : "app-logo-oxford-blue"}`}
        />
      </Link>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{t('auth.signIn')}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="email">{t('auth.email')}</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? "email-error" : undefined}
              />
              {errors.email && (
                <p id="email-error" role="alert" className="text-sm text-destructive">{t(errors.email)}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">{t('auth.password')}</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={!!errors.password}
                aria-describedby={errors.password ? "password-error" : undefined}
              />
              {errors.password && (
                <p id="password-error" role="alert" className="text-sm text-destructive">{t(errors.password)}</p>
              )}
            </div>
            <Button type="submit" className="w-full" disabled={loginMutation.isPending || (hasTurnstile && !turnstileToken)}>
              {loginMutation.isPending ? t('auth.signingIn') : t('auth.signIn')}
            </Button>
            {hasTurnstile && <TurnstileWidget onVerify={setTurnstileToken} action="login" />}
            <div className="flex items-center justify-center">
              <Link to="/register">
                <Button type="button" variant="ghost" className="text-sm">{t('auth.signUp')}</Button>
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default Login;


