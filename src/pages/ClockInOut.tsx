import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Clock, CheckCircle2, Loader2, Download, Edit, LogIn, LogOut } from "lucide-react";
import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import { useVerifyClockEmployee, usePublicCheckIn, usePublicCheckOut, usePublicTodayAttendance, usePublicCompany } from "@/hooks/use-api-query";
import { CameraCapture } from "@/components/CameraCapture";
import { EmployeeSelfService } from "@/components/EmployeeSelfService";
import { useTranslation } from "react-i18next";
import { useNow } from "@/hooks/use-now";
import { formatHours } from "@/lib/duration";

const COMPANY_SLUG_STORAGE_KEY = "hrim_clock_company_slug";
const EMPLOYEE_EMAIL_STORAGE_KEY = "hrim_clock_employee_email";
const EMPLOYEE_NAME_STORAGE_KEY = "hrim_clock_employee_name";
// Device token from /public/employees/verify. Scoped to reading this one
// employee's own attendance — clocking in or out still asks for the password.
const CLOCK_TOKEN_STORAGE_KEY = "hrim_clock_token";

export default function ClockInOut() {
  const { t } = useTranslation();
  // Get stored company slug and employee from localStorage
  const [companySlug, setCompanySlug] = useState<string | null>(() => {
    return localStorage.getItem(COMPANY_SLUG_STORAGE_KEY);
  });
  
  const [companyName, setCompanyName] = useState<string | null>(() => {
    return localStorage.getItem("hrim_clock_company_name"); // Store name separately for display
  });
  
  const [employeeEmail, setEmployeeEmail] = useState<string | null>(() => {
    return localStorage.getItem(EMPLOYEE_EMAIL_STORAGE_KEY);
  });
  
  const [showSetupDialog, setShowSetupDialog] = useState(false);
  const [setupCompanyInput, setSetupCompanyInput] = useState("");
  const [setupEmailInput, setSetupEmailInput] = useState("");
  const [setupPasswordInput, setSetupPasswordInput] = useState("");
  const [isValidating, setIsValidating] = useState(false);
  const [setupStep, setSetupStep] = useState<"company" | "employee">("company");
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [checkInOutPassword, setCheckInOutPassword] = useState("");
  const [showClockOutConfirm, setShowClockOutConfirm] = useState(false);
  const [isClockOutAction, setIsClockOutAction] = useState(false);

  // The frame captured for this clock action, cleared after every attempt so a
  // shared kiosk never sends the previous person's photo with the next entry.
  const [photo, setPhoto] = useState<string | null>(null);
  
  // The employee's identity is established once at setup and kept on the device.
  // The app used to download the company's whole employee list on every load and
  // scan it for one email; that list is no longer exposed by the API.
  const [employeeName, setEmployeeName] = useState<string | null>(() => {
    return localStorage.getItem(EMPLOYEE_NAME_STORAGE_KEY);
  });
  const [clockToken, setClockToken] = useState<string | null>(() => {
    return localStorage.getItem(CLOCK_TOKEN_STORAGE_KEY);
  });

  /**
   * Forget who just used the device, keeping the company.
   *
   * On a personal phone the app remembers one employee forever, which is the
   * point. A kiosk in a lobby is the opposite: leaving the last person signed in
   * would let the next one clock them out, and would show their attendance to
   * whoever walks up next. The company stays so the tablet does not need
   * reconfiguring between people.
   */
  const resetKioskDevice = () => {
    localStorage.removeItem(EMPLOYEE_EMAIL_STORAGE_KEY);
    localStorage.removeItem(EMPLOYEE_NAME_STORAGE_KEY);
    localStorage.removeItem(CLOCK_TOKEN_STORAGE_KEY);
    setEmployeeEmail(null);
    setEmployeeName(null);
    setClockToken(null);
    setSetupEmailInput("");
    setSetupPasswordInput("");
    setSetupStep("employee");
  };

  const currentEmployee = useMemo(() => {
    if (!employeeEmail || !employeeName) return null;
    return { name: employeeName, email: employeeEmail };
  }, [employeeEmail, employeeName]);

  const verifyEmployeeMutation = useVerifyClockEmployee();
  const employeesLoading = verifyEmployeeMutation.isPending;

  // Get today's attendance record
  const { data: currentRecord } = usePublicTodayAttendance(clockToken || "");

  const checkInMutation = usePublicCheckIn();
  const checkOutMutation = usePublicCheckOut();

  // Kiosk configuration is served with the public company record, so a tablet
  // in a lobby picks up a policy change without being reconfigured.
  const { data: companyConfig } = usePublicCompany(companySlug ?? "", {
    enabled: Boolean(companySlug),
  });
  const photoRequired = Boolean(companyConfig?.kioskPhotoRequired);
  const kioskMode = Boolean(companyConfig?.kioskMode);
  const now = useNow();

  // Check if setup is needed on mount.
  // A device set up before clock tokens existed has a stored email but no token,
  // so it is treated as unconfigured and asked to confirm the password once.
  useEffect(() => {
    if (!companySlug || !employeeEmail || !clockToken) {
      setShowSetupDialog(true);
      if (companySlug) {
        setSetupStep("employee");
        setSetupCompanyInput(companySlug);
      }
      if (employeeEmail) {
        setSetupEmailInput(employeeEmail);
      }
    }
  }, [companyName, employeeEmail, companySlug, clockToken]);

  const [isInstalling, setIsInstalling] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  
  // Detect browser
  const isFirefox = useMemo(() => {
    return navigator.userAgent.toLowerCase().indexOf('firefox') > -1;
  }, []);

  useEffect(() => {
    // Check if app is already installed
    if (window.matchMedia('(display-mode: standalone)').matches || 
        (window.navigator as any).standalone === true) {
      setIsInstalled(true);
    }
  }, []);

  // Separate effect for install prompt
  useEffect(() => {
    // Check PWA installability
    console.log('[PWA] Checking installability...');
    console.log('[PWA] Standalone mode:', window.matchMedia('(display-mode: standalone)').matches);
    console.log('[PWA] Service Worker:', 'serviceWorker' in navigator);
    // Check if we're in a secure context (HTTPS or localhost or local network IP)
    const isSecureContext = window.location.protocol === 'https:' || 
                           window.location.hostname === 'localhost' || 
                           window.location.hostname === '127.0.0.1' ||
                           /^192\.168\.|^10\.|^172\.(1[6-9]|2[0-9]|3[01])\./.test(window.location.hostname);
    console.log('[PWA] HTTPS/Secure:', isSecureContext);
    console.log('[PWA] Protocol:', window.location.protocol);
    console.log('[PWA] Hostname:', window.location.hostname);
    
    // Listen for install prompt
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      console.log('[PWA] ✅ Install prompt event received!');
      toast.info("Install prompt ready! Auto-triggering in 2 seconds...");
      
      // Auto-prompt after a short delay when event is received
      setTimeout(() => {
        if (companySlug && employeeEmail && !isInstalled) {
          const hasAutoPrompted = sessionStorage.getItem('pwa-auto-prompted');
          if (!hasAutoPrompted) {
            console.log('[PWA] 🚀 Auto-prompting installation...');
            sessionStorage.setItem('pwa-auto-prompted', 'true');
            e.prompt();
            e.userChoice.then((choiceResult: any) => {
              console.log('[PWA] User choice:', choiceResult.outcome);
              if (choiceResult.outcome === 'accepted') {
                toast.success("App installed successfully! Desktop shortcut created.");
                setIsInstalled(true);
              } else {
                toast.info("Installation cancelled. You can install later using the button.");
              }
              setDeferredPrompt(null);
            }).catch((err: any) => {
              console.error('[PWA] Prompt error:', err);
              toast.error("Install prompt error. Please try the install button.");
            });
          }
        }
      }, 2000); // Wait 2 seconds after event received
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Log if event doesn't fire (for debugging)
    setTimeout(() => {
      if (!deferredPrompt && !window.matchMedia('(display-mode: standalone)').matches) {
        if (isFirefox) {
          console.log('[PWA] Firefox detected - use browser menu to install');
          console.log('[PWA] Firefox doesn\'t use beforeinstallprompt event');
        } else {
          console.warn('[PWA] ⚠️ Install prompt event not received. Possible reasons:');
          console.warn('[PWA]   1. App already installed/dismissed');
          console.warn('[PWA]   2. Not on HTTPS (except localhost)');
          console.warn('[PWA]   3. Service worker not registered');
          console.warn('[PWA]   4. Manifest not valid');
        }
      }
    }, 5000);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, [companySlug, employeeEmail, isInstalled, deferredPrompt]);

  // Auto-prompt when setup is complete (backup trigger)
  useEffect(() => {
    if (!deferredPrompt || isInstalled) return;
    if (!companySlug || !employeeEmail) return;
    
    const hasAutoPrompted = sessionStorage.getItem('pwa-auto-prompted');
    if (hasAutoPrompted) return;

    console.log('[PWA] Setup complete, will auto-prompt in 3 seconds...');
    
    // Auto-prompt after a delay
    const timeoutId = setTimeout(() => {
      if (deferredPrompt && !isInstalled) {
        console.log('[PWA] Triggering install prompt...');
        sessionStorage.setItem('pwa-auto-prompted', 'true');
        deferredPrompt.prompt().catch((err: any) => {
          console.error('[PWA] Prompt failed:', err);
          toast.error("Install prompt failed. Please try the install button.");
        });
        deferredPrompt.userChoice.then((choiceResult: any) => {
          console.log('[PWA] User choice:', choiceResult.outcome);
          if (choiceResult.outcome === 'accepted') {
            toast.success("App installed successfully! Desktop shortcut created.");
            setIsInstalled(true);
          } else {
            toast.info("You can install the app later using the install button.");
          }
          setDeferredPrompt(null);
        }).catch((err: any) => {
          console.error('[PWA] User choice error:', err);
        });
      }
    }, 3000); // Wait 3 seconds

    return () => clearTimeout(timeoutId);
  }, [deferredPrompt, companySlug, employeeEmail, isInstalled]);

  const handleCompanySubmit = async () => {
    if (!setupCompanyInput.trim()) {
      toast.error(t('clockApp.pleaseEnterCompanySlug'));
      return;
    }

    setIsValidating(true);
    
    try {
      // Validate company exists by fetching it using slug or ID
      const companyIdentifier = setupCompanyInput.trim();
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api'}/public/companies/${encodeURIComponent(companyIdentifier)}`,
        { method: 'GET' }
      );

      if (!response.ok) {
        if (response.status === 404) {
          toast.error(t('clockApp.companyNotFound', { defaultValue: 'Company not found. Please check the company slug/ID and try again.' }));
        } else {
          toast.error(t('clockApp.failedToValidateCompany'));
        }
        setIsValidating(false);
        return;
      }

      const company = await response.json();
      
      // Company found, proceed to next step
      // Store the slug (unique identifier) and name (for display)
      setCompanySlug(company.slug);
      setCompanyName(company.name);
      localStorage.setItem(COMPANY_SLUG_STORAGE_KEY, company.slug);
      localStorage.setItem("hrim_clock_company_name", company.name);
      setSetupStep("employee");
      setIsValidating(false);
      toast.success(t('clockApp.companyFound', { name: company.name }));
    } catch (error: any) {
      console.error("Company validation error:", error);
      toast.error(error.message || t('clockApp.failedToValidateCompany'));
      setIsValidating(false);
    }
  };

  const handleEmployeeSubmit = async () => {
    if (!setupEmailInput.trim()) {
      toast.error(t('clockApp.pleaseEnterEmployeeEmail'));
      return;
    }

    if (!setupPasswordInput.trim()) {
      toast.error(t('clockApp.pleaseEnterPassword'));
      return;
    }

    if (!companySlug) {
      toast.error(t('clockApp.companySlugRequired'));
      return;
    }

    setIsValidating(true);

    // Verify the credentials against the dedicated endpoint. This used to be done
    // by firing a real check-in and reading the error: a successful setup silently
    // clocked the employee in, and an "already checked in" error had to be treated
    // as success to work around it.
    try {
      const verified = await verifyEmployeeMutation.mutateAsync({
        companySlug,
        employeeEmail: setupEmailInput.trim(),
        password: setupPasswordInput.trim(),
      });

      const email = setupEmailInput.trim();
      setEmployeeEmail(email);
      setEmployeeName(verified.name);
      setClockToken(verified.clockToken);
      localStorage.setItem(EMPLOYEE_EMAIL_STORAGE_KEY, email);
      localStorage.setItem(EMPLOYEE_NAME_STORAGE_KEY, verified.name);
      localStorage.setItem(CLOCK_TOKEN_STORAGE_KEY, verified.clockToken);

      setShowSetupDialog(false);
      setIsValidating(false);
      setSetupPasswordInput(""); // Cleared — asked again on check-in/out
      toast.success(t('clockApp.setupComplete', { name: verified.name }));
    } catch (error: any) {
      setIsValidating(false);
      if (error?.status === 401) {
        toast.error(t('clockApp.invalidPassword'));
      } else {
        console.error("Employee verification error:", error);
        toast.error(error?.message || t('clockApp.failedToVerifyPasswordGeneric'));
      }
      return;
    }

    // Auto-trigger install prompt after successful setup
    setTimeout(() => {
      if (deferredPrompt && !isInstalled) {
        const hasAutoPrompted = sessionStorage.getItem('pwa-auto-prompted');
        if (!hasAutoPrompted) {
          console.log('[PWA] Triggering prompt from handleEmployeeSubmit...');
          sessionStorage.setItem('pwa-auto-prompted', 'true');
          deferredPrompt.prompt().catch((err: any) => {
            console.error('[PWA] Prompt error:', err);
            toast.error("Install prompt failed. Check console for details.");
          });
          deferredPrompt.userChoice.then((choiceResult: any) => {
            console.log('[PWA] User choice:', choiceResult.outcome);
            if (choiceResult.outcome === 'accepted') {
              toast.success("App installed successfully! Desktop shortcut created.");
              setIsInstalled(true);
            }
            setDeferredPrompt(null);
          }).catch((err: any) => {
            console.error('[PWA] User choice error:', err);
          });
        }
      } else {
        console.log('[PWA] Install prompt status:', { 
          deferredPrompt: !!deferredPrompt, 
          isInstalled,
          companySlug: !!companySlug,
          employeeEmail: !!employeeEmail
        });
      }
    }, 2000);
  };

  const handleChangeSettings = () => {
    setSetupStep("employee"); // Go directly to employee step
    setSetupCompanyInput(companyName || "");
    setSetupEmailInput(employeeEmail || "");
    setSetupPasswordInput(""); // Clear password when switching
    setShowSetupDialog(true);
  };

  const handleInstall = async () => {
    if (!deferredPrompt) {
      toast.error("Install prompt not available");
      return;
    }

    setIsInstalling(true);
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    
    if (outcome === 'accepted') {
      toast.success("App installed successfully!");
      setIsInstalled(true);
    } else {
      toast.info("Install cancelled");
    }
    
    setDeferredPrompt(null);
    setIsInstalling(false);
  };

  const handleCheckIn = async () => {
    if (!companySlug || !employeeEmail) {
      toast.error("Please set your company and employee email first");
      setShowSetupDialog(true);
      return;
    }

    if (!currentEmployee) {
      toast.error("Employee not found. Please update your employee email.");
      setShowSetupDialog(true);
      return;
    }

    // Always prompt for password - clear any previous password
    setCheckInOutPassword("");
    setIsClockOutAction(false);
    setShowPasswordPrompt(true);
  };

  const handleCheckInConfirm = async () => {
    if (!checkInOutPassword.trim()) {
      toast.error(t('clockApp.pleaseEnterPassword'));
      return;
    }

    if (!companySlug || !employeeEmail) {
      toast.error("Please set your company and employee email first");
      return;
    }

    if (photoRequired && !photo) {
      toast.error(t('clockApp.photoRequired'));
      return;
    }

    checkInMutation.mutate({ companySlug, employeeEmail, password: checkInOutPassword, photo }, {
      onSuccess: () => {
        toast.success("Checked in successfully!");
        setCheckInOutPassword(""); // Clear password
        setPhoto(null);
        setIsClockOutAction(false);
        setShowPasswordPrompt(false);
        if (kioskMode) resetKioskDevice();
        // Attendance will auto-refresh (refetchInterval is set)
      },
      onError: (error: any) => {
        toast.error(error.message || t('clockApp.failedToCheckIn'));
        setCheckInOutPassword(""); // Clear password on error
        // Keep password prompt open on auth error so user can try again
        if (!error.message?.includes("Invalid password") && !error.message?.includes("401")) {
          setShowPasswordPrompt(false);
        }
      },
    });
  };

  const handleCheckOut = async () => {
    if (!companySlug || !employeeEmail) {
      toast.error("Please set your company and employee email first");
      setShowSetupDialog(true);
      return;
    }

    if (!currentEmployee) {
      toast.error("Employee not found. Please update your employee email.");
      setShowSetupDialog(true);
      return;
    }

    // Show confirmation dialog first to prevent accidental clock out
    setShowClockOutConfirm(true);
  };

  const handleClockOutConfirm = () => {
    // After confirmation, show password prompt
    setShowClockOutConfirm(false);
    setCheckInOutPassword("");
    setIsClockOutAction(true);
    setShowPasswordPrompt(true);
  };

  const handleCheckOutConfirm = async () => {
    if (!checkInOutPassword.trim()) {
      toast.error(t('clockApp.pleaseEnterPassword'));
      return;
    }

    if (!companySlug || !employeeEmail) {
      toast.error("Please set your company and employee email first");
      return;
    }

    if (photoRequired && !photo) {
      toast.error(t('clockApp.photoRequired'));
      return;
    }

    checkOutMutation.mutate({ companySlug, employeeEmail, password: checkInOutPassword, photo }, {
      onSuccess: () => {
        toast.success("Checked out successfully!");
        setCheckInOutPassword(""); // Clear password
        setPhoto(null);
        setIsClockOutAction(false);
        setShowPasswordPrompt(false);
        if (kioskMode) resetKioskDevice();
        // Attendance will auto-refresh (refetchInterval is set)
      },
      onError: (error: any) => {
        toast.error(error.message || t('clockApp.failedToCheckOut'));
        setCheckInOutPassword(""); // Clear password on error
        // Keep password prompt open on auth error so user can try again
        if (!error.message?.includes("Invalid password") && !error.message?.includes("401")) {
          setShowPasswordPrompt(false);
        }
      },
    });
  };

  // Type assertion for attendance record
  const attendanceRecord = currentRecord as any;
  const canCheckIn = !attendanceRecord?.checkIn;
  const canCheckOut = attendanceRecord?.checkIn && !attendanceRecord?.checkOut;
  const isCheckedIn = !!attendanceRecord?.checkIn;
  const isCheckedOut = !!attendanceRecord?.checkOut;

  // Don't render main UI until setup is complete
  if (!companySlug || !employeeEmail) {
    return (
      <>
        <Dialog 
          open={showSetupDialog || (!companySlug || !employeeEmail)} 
          onOpenChange={(open) => {
            if (!open && (!companySlug || !employeeEmail)) {
              toast.error("Company name and employee email are required");
              return;
            }
            setShowSetupDialog(open);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {setupStep === "company" ? t('clockApp.enterCompanyName') : t('clockApp.enterEmail')}
              </DialogTitle>
              <DialogDescription>
                {setupStep === "company" 
                  ? t('clockApp.setupCompany')
                  : t('clockApp.selectEmployee')}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              {setupStep === "company" ? (
                <div className="space-y-2">
                  <Label htmlFor="company-name">{t('organization.companyName')}</Label>
                  <Input
                    id="company-name"
                    type="text"
                    placeholder="Your Company Name"
                    value={setupCompanyInput}
                    onChange={(e) => setSetupCompanyInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        handleCompanySubmit();
                      }
                    }}
                    disabled={isValidating}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t('clockApp.savedForFutureUse')}
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="employee-email">{t('common.email')}</Label>
                    <Input
                      id="employee-email"
                      type="email"
                      placeholder="employee@company.com"
                      value={setupEmailInput}
                      onChange={(e) => setSetupEmailInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleEmployeeSubmit();
                        }
                      }}
                      disabled={isValidating || employeesLoading}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t('clockApp.company')}: {companyName}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="employee-password">{t('common.password')}</Label>
                    <Input
                      id="employee-password"
                      type="password"
                      placeholder="Enter your password"
                      value={setupPasswordInput}
                      onChange={(e) => setSetupPasswordInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleEmployeeSubmit();
                        }
                      }}
                      disabled={isValidating || employeesLoading}
                      required
                    />
                    <p className="text-xs text-muted-foreground">
                      {t('clockApp.passwordRequired')}
                    </p>
                  </div>
                  
                </>
              )}
            </div>
            <DialogFooter>
              {setupStep === "employee" && (
                  <Button
                  variant="outline"
                  onClick={() => setSetupStep("company")}
                  disabled={isValidating}
                >
                  {t('clockApp.back')}
                </Button>
              )}
              <Button 
                onClick={setupStep === "company" ? handleCompanySubmit : handleEmployeeSubmit} 
                disabled={isValidating || (setupStep === "employee" && employeesLoading)}
              >
                {isValidating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    {setupStep === "company" ? t('clockApp.validating') : t('clockApp.saving')}
                  </>
                ) : (
                  setupStep === "company" ? t('clockApp.continue') : t('clockApp.save')
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <div className="min-h-screen bg-background flex flex-col p-4 sm:p-6">
          <Card className="m-auto w-full max-w-md bg-gradient-card">
            <CardHeader className="text-center">
              <div className="flex justify-center mb-4">
                <div className="rounded-full bg-primary/10 p-4">
                  <Clock className="h-12 w-12 text-primary" />
                </div>
              </div>
              <CardTitle className="text-2xl">{t('clockApp.title')}</CardTitle>
              <p className="text-muted-foreground mt-4">
                {t('clockApp.setupCompany')}
              </p>
            </CardHeader>
          </Card>
        </div>
      </>
    );
  }

  // Time worked so far while still clocked in, so the day's total is visible
  // before clocking out; stored hours only exist once the record is closed.
  const workedHours =
    attendanceRecord?.hours ??
    (attendanceRecord?.checkIn && !attendanceRecord?.checkOut
      ? (now.getTime() - new Date(attendanceRecord.checkIn).getTime()) / 3_600_000
      : null);
  const dayComplete = isCheckedIn && isCheckedOut;

  return (
    // One column, centred with auto margins. This was a flex row centred with
    // justify-center, which splits any overflow between both edges: once the
    // record panel sat beside the card, the part past the left edge could not
    // be scrolled back into view. Auto margins collapse to zero instead.
    <div className="min-h-screen bg-background flex flex-col p-4 sm:p-6">
      <div className="m-auto w-full max-w-md space-y-4">
        <Card className="bg-gradient-card">
          <CardHeader className="items-center pb-4 text-center">
            <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Clock className="h-4 w-4 text-primary" />
              {t('clockApp.title')}
            </div>
            <p className="pt-2 text-5xl font-semibold tracking-tight tabular-nums">
              {format(now, 'HH:mm')}
            </p>
            <p className="text-sm text-muted-foreground">
              {format(now, 'EEEE, d MMMM yyyy')}
            </p>

            {currentEmployee && companyName && (
              <div className="mt-4 flex w-full items-center gap-3 rounded-lg bg-muted/40 p-3 text-left">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                  {initials(currentEmployee.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{currentEmployee.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {companyName} · {currentEmployee.email}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleChangeSettings}
                  className="h-8 w-8 shrink-0"
                  aria-label={t('clockApp.changeEmployee')}
                  title={t('clockApp.changeEmployee')}
                >
                  <Edit className="h-4 w-4" />
                </Button>
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Install prompt - always show if prompt is available and not installed */}
            {!isInstalled && deferredPrompt && (
              <Button
                onClick={handleInstall}
                disabled={isInstalling}
                className="w-full gap-2"
                variant="default"
              >
                <Download className="h-4 w-4" />
                  {isInstalling ? t('clockApp.installing') : t('clockApp.installApp')}
              </Button>
            )}
          
            {/* Firefox installation instructions */}
            {!isInstalled && isFirefox && companyName && employeeEmail && (
              <div className="text-xs text-muted-foreground text-center p-3 bg-muted/50 rounded-lg border border-primary/20">
                <p className="font-medium mb-2 text-primary">Install HRim Clock App</p>
                <div className="space-y-1.5 text-left">
                  <p className="font-semibold text-xs">Firefox Installation Steps:</p>
                  <ol className="list-decimal list-inside space-y-1 text-[10px]">
                    <li>Click the <strong>menu button</strong> (☰) in the address bar</li>
                    <li>Select <strong>"Install"</strong> or look for the <strong>install icon</strong> in the address bar</li>
                    <li>Click <strong>"Install"</strong> in the prompt</li>
                    <li>The app will open in a new window with desktop shortcut created</li>
                  </ol>
                </div>
                <p className="mt-2 text-[10px] text-muted-foreground">
                  Alternative: Look for the install icon (📥) in Firefox's address bar
                </p>
              </div>
            )}
          
            {/* Show info if install prompt not available (non-Firefox) */}
            {!isInstalled && !deferredPrompt && !isFirefox && companyName && employeeEmail && (
              <div className="text-xs text-muted-foreground text-center p-3 bg-muted/50 rounded-lg">
                <p className="font-medium mb-1">Install Available</p>
                <p>Look for the install icon in your browser's address bar, or try:</p>
                <p className="mt-1 font-mono text-[10px]">
                  Chrome: Menu → Install HRim Clock<br />
                  Edge: Menu → Apps → Install this site<br />
                  Safari: Share → Add to Home Screen
                </p>
              </div>
            )}

            {attendanceRecord && (
              <div className="grid grid-cols-3 divide-x divide-border rounded-lg border bg-muted/30 py-3 text-center">
                <Stat
                  label={t('clockApp.in')}
                  value={attendanceRecord.checkIn ? format(new Date(attendanceRecord.checkIn), 'HH:mm') : '—'}
                />
                <Stat
                  label={t('clockApp.out')}
                  value={attendanceRecord.checkOut ? format(new Date(attendanceRecord.checkOut), 'HH:mm') : '—'}
                />
                <Stat label={t('clockApp.worked')} value={formatHours(workedHours, t) ?? '—'} highlight />
              </div>
            )}

            {/* One action at a time. Both buttons used to stay on screen, so a
                finished day showed two disabled ones, including a red "Already
                Checked Out" that read as an error. */}
            {dayComplete ? (
              <div className="flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/10 p-4">
                <CheckCircle2 className="h-6 w-6 shrink-0 text-primary" />
                <p className="text-sm font-medium">{t('clockApp.completedToday')}</p>
              </div>
            ) : canCheckOut ? (
              <Button
                onClick={handleCheckOut}
                disabled={checkOutMutation.isPending || !currentEmployee}
                className="w-full h-16 text-lg gap-2"
                variant="destructive"
                size="lg"
              >
                {checkOutMutation.isPending ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    {t('clockApp.checkingOut')}
                  </>
                ) : (
                  <>
                    <LogOut className="h-5 w-5" />
                    {t('clockApp.checkOut')}
                  </>
                )}
              </Button>
            ) : (
              <Button
                onClick={handleCheckIn}
                disabled={!canCheckIn || checkInMutation.isPending || !currentEmployee}
                className="w-full h-16 text-lg gap-2"
                size="lg"
              >
                {checkInMutation.isPending ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    {t('clockApp.checkingIn')}
                  </>
                ) : (
                  <>
                    <LogIn className="h-5 w-5" />
                    {t('clockApp.checkIn')}
                  </>
                )}
              </Button>
            )}

            {!dayComplete && (
              <p className="text-center text-xs text-muted-foreground">
                {isCheckedIn ? t('clockApp.clickCheckOut') : t('clockApp.clickCheckIn')}
              </p>
            )}
          </CardContent>
        </Card>

        {/* An employee's own history and payslips, under the card rather than
            beside it. Hidden on a shared kiosk, where the person at the screen
            is not necessarily the one signed in. */}
        {!kioskMode && <EmployeeSelfService clockToken={clockToken} />}
      </div>

      {/* Clock Out Confirmation Dialog */}
      <AlertDialog open={showClockOutConfirm} onOpenChange={setShowClockOutConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('clockApp.confirmClockOut')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('clockApp.confirmClockOutMessage')}
              <br />
              <span className="font-medium text-foreground mt-2 block">
                {t('clockApp.confirmIntentional')}
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={handleClockOutConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {t('common.yes')}, {t('clockApp.checkOut')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Password Prompt Dialog */}
      <Dialog open={showPasswordPrompt} onOpenChange={(open) => {
        setShowPasswordPrompt(open);
        if (!open) {
          // Reset clock out action flag when dialog closes
          setIsClockOutAction(false);
          setCheckInOutPassword("");
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enter Password</DialogTitle>
            <DialogDescription>
              {isClockOutAction 
                ? "Enter your password to confirm check-out"
                : "Enter your password to authenticate check-in"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="checkin-password">Password</Label>
              <Input
                id="checkin-password"
                type="password"
                placeholder="Enter your password"
                value={checkInOutPassword}
                onChange={(e) => setCheckInOutPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && checkInOutPassword.trim()) {
                    if (isClockOutAction) {
                      handleCheckOutConfirm();
                    } else {
                      handleCheckInConfirm();
                    }
                  }
                }}
                autoFocus
              />
            </div>

            {photoRequired && (
              <div className="space-y-2">
                <Label>{t('clockApp.photo')}</Label>
                <CameraCapture value={photo} onCapture={setPhoto} required />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowPasswordPrompt(false);
                setCheckInOutPassword("");
                setPhoto(null);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (isClockOutAction) {
                  handleCheckOutConfirm();
                } else {
                  handleCheckInConfirm();
                }
              }}
              disabled={
                !checkInOutPassword.trim() ||
                (photoRequired && !photo) ||
                checkInMutation.isPending ||
                checkOutMutation.isPending
              }
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Setup Dialog */}
      <Dialog 
        open={showSetupDialog} 
        onOpenChange={(open) => {
          if (!open && (!companySlug || !employeeEmail)) {
            toast.error(t('clockApp.companySlugRequired', { defaultValue: 'Company slug/ID and employee email are required' }));
            return;
          }
          setShowSetupDialog(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {setupStep === "company" ? t('clockApp.enterCompanyIdentifier', { defaultValue: 'Enter Company Slug or ID' }) : t('clockApp.enterEmployeeEmail', { defaultValue: 'Enter Employee Email' })}
            </DialogTitle>
            <DialogDescription>
              {setupStep === "company" 
                ? t('clockApp.enterCompanyIdentifierDescription', { defaultValue: 'Enter your company slug or company ID to set up the clock-in app.' })
                : t('clockApp.enterEmployeeEmailDescription', { name: companyName || t('clockApp.yourCompany', { defaultValue: 'your company' }) })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {setupStep === "company" ? (
              <div className="space-y-2">
                <Label htmlFor="company-name">{t('clockApp.companySlugOrId', { defaultValue: 'Company Slug or ID' })}</Label>
                <Input
                  id="company-name"
                  type="text"
                  placeholder={t('clockApp.companySlugOrIdPlaceholder', { defaultValue: 'company-slug or company-id' })}
                  value={setupCompanyInput}
                  onChange={(e) => setSetupCompanyInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleCompanySubmit();
                    }
                  }}
                  disabled={isValidating}
                />
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="employee-email">Employee Email</Label>
                  <Input
                    id="employee-email"
                    type="email"
                    placeholder="employee@company.com"
                    value={setupEmailInput}
                    onChange={(e) => setSetupEmailInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        handleEmployeeSubmit();
                      }
                    }}
                    disabled={isValidating || employeesLoading}
                  />
                  <p className="text-xs text-muted-foreground">
                    Company: {companyName}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="employee-password">Password</Label>
                  <Input
                    id="employee-password"
                    type="password"
                    placeholder="Enter your password"
                    value={setupPasswordInput}
                    onChange={(e) => setSetupPasswordInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        handleEmployeeSubmit();
                      }
                    }}
                    disabled={isValidating || employeesLoading}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    Password required for check-in/out authentication
                  </p>
                </div>
                
              </>
            )}
          </div>
          <DialogFooter>
            {setupStep === "employee" && (
              <Button
                variant="outline"
                onClick={() => setSetupStep("company")}
                disabled={isValidating}
              >
                Back
              </Button>
            )}
            <Button 
              onClick={setupStep === "company" ? handleCompanySubmit : handleEmployeeSubmit} 
              disabled={isValidating || (setupStep === "employee" && employeesLoading)}
            >
              {isValidating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Validating...
                </>
              ) : (
                setupStep === "company" ? "Continue" : "Save"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="px-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`mt-0.5 font-semibold tabular-nums ${highlight ? "text-primary" : ""}`}>{value}</p>
    </div>
  );
}

/** Up to two initials for the avatar: "Qa Tester" → "QT". */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}
