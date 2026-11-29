import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Sun, Moon } from "lucide-react";
import { useTheme } from "@/theme/ThemeProvider";
import { useAuth } from "@/auth/AuthProvider";
import { useRegister } from "@/hooks/use-api-query";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { TurnstileWidget } from "@/components/TurnstileWidget";

const Register = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { signIn, isAuthenticated } = useAuth();
  const { theme, toggleTheme } = useTheme();

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated) {
      navigate("/dashboard", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [industry, setIndustry] = useState("");
  const [address, setAddress] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const hasTurnstile = !!import.meta.env.VITE_TURNSTILE_SITE_KEY && import.meta.env.MODE === "production";

  const registerMutation = useRegister({
    onSuccess: (data) => {
      signIn(data.token, data.user);
      toast.success(t('auth.registrationSuccessful'));
      navigate("/dashboard", { replace: true });
    },
    onError: (error: any) => {
      if (error.errors) {
        // Handle validation errors
        const errorMessages = Object.values(error.errors).flat();
        setError(errorMessages.join(", ") || error.message);
      } else {
        setError(error.message || t('auth.registrationFailed'));
      }
      toast.error(error.message || t('auth.registrationFailed'));
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !email.trim() || !password) {
      setError(t('common.fillRequiredFields', { defaultValue: 'Please fill all required fields.' }));
      return;
    }
    if (password !== confirm) {
      setError(t('auth.passwordsDoNotMatch', { defaultValue: 'Passwords do not match.' }));
      return;
    }
    if (!companyName.trim()) {
      setError(t('auth.companyNameRequired', { defaultValue: 'Please provide your company name.' }));
      return;
    }
    if (password.length < 6) {
      setError(t('auth.passwordMinLength', { defaultValue: 'Password must be at least 6 characters.' }));
      return;
    }

    registerMutation.mutate({
      name,
      email,
      password,
      confirmPassword: confirm,
      companyName,
      industry: industry || undefined,
      address: address || undefined,
      turnstileToken: turnstileToken || undefined,
    });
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
          <CardTitle>{t('auth.signUp')}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">{t('common.name')}</Label>
              <Input
                id="name"
                placeholder="Jane Doe"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">{t('common.email')}</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">{t('common.password')}</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm">{t('settings.confirmPassword')}</Label>
              <Input
                id="confirm"
                type="password"
                placeholder="••••••••"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
              />
            </div>

            <div className="pt-2">
              <h3 className="text-sm font-medium mb-2">{t('organization.companyInfo')}</h3>
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="company-name">{t('organization.companyName')}</Label>
                  <Input
                    id="company-name"
                    placeholder={t('register.companyNamePlaceholder')}
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="industry">{t('organization.industry')}</Label>
                  <Input
                    id="industry"
                    placeholder={t('register.industryPlaceholder')}
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="address">{t('organization.address')}</Label>
                  <Input
                    id="address"
                    placeholder={t('register.addressPlaceholder')}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>
              </div>
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            {hasTurnstile && <TurnstileWidget onVerify={setTurnstileToken} action="register" />}
            <Button type="submit" className="w-full" disabled={registerMutation.isPending || (hasTurnstile && !turnstileToken)}>
              {registerMutation.isPending ? t('auth.registering') : t('auth.register')}
            </Button>
            <p className="text-xs text-muted-foreground text-center">
              {t('register.alreadyHaveAccount')} <Link to="/login" className="underline">{t('register.signIn')}</Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default Register;


