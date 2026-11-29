import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Camera, Copy, MonitorSmartphone } from "lucide-react";
import { useOrganizationSettings, useUpdateKiosk } from "@/hooks/use-api-query";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";

/**
 * Clock-app kiosk configuration.
 *
 * Two independent switches. Kiosk mode makes the shared-device behaviour
 * explicit: the app forgets each person after they clock, so the next one cannot
 * clock them out or read their attendance. Photo capture is separate because a
 * company may want a photo on personal phones too.
 */
export function KioskSettings() {
  const { t } = useTranslation();
  const { data: settings } = useOrganizationSettings();
  const updateKiosk = useUpdateKiosk();

  const [kioskMode, setKioskMode] = useState(false);
  const [photoRequired, setPhotoRequired] = useState(false);
  const [pin, setPin] = useState("");

  useEffect(() => {
    if (settings) {
      setKioskMode(Boolean(settings.kioskMode));
      setPhotoRequired(Boolean(settings.kioskPhotoRequired));
    }
  }, [settings]);

  const clockUrl = `${window.location.origin}/clock`;

  function save() {
    if (pin && !/^\d{4,8}$/.test(pin)) {
      toast.error(t("kiosk.pinFormat"));
      return;
    }
    updateKiosk.mutate(
      {
        kioskMode,
        kioskPhotoRequired: photoRequired,
        ...(pin ? { kioskPin: pin } : {}),
      },
      {
        onSuccess: () => {
          toast.success(t("kiosk.saved"));
          setPin("");
        },
        onError: (error: any) => toast.error(error?.message || t("kiosk.saveFailed")),
      }
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MonitorSmartphone className="h-4 w-4" />
          {t("kiosk.title")}
        </CardTitle>
        <CardDescription>{t("kiosk.description")}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="flex items-start justify-between gap-4 rounded-md border p-4">
          <div className="min-w-0 space-y-1">
            <Label htmlFor="kiosk-mode" className="text-sm font-medium">
              {t("kiosk.modeLabel")}
            </Label>
            <p className="text-sm text-muted-foreground">{t("kiosk.modeHint")}</p>
          </div>
          <Switch id="kiosk-mode" checked={kioskMode} onCheckedChange={setKioskMode} />
        </div>

        <div className="flex items-start justify-between gap-4 rounded-md border p-4">
          <div className="min-w-0 space-y-1">
            <Label htmlFor="kiosk-photo" className="flex items-center gap-2 text-sm font-medium">
              <Camera className="h-4 w-4" />
              {t("kiosk.photoLabel")}
            </Label>
            <p className="text-sm text-muted-foreground">{t("kiosk.photoHint")}</p>
            <p className="text-xs text-muted-foreground">{t("kiosk.photoRetention")}</p>
          </div>
          <Switch id="kiosk-photo" checked={photoRequired} onCheckedChange={setPhotoRequired} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="kiosk-pin">{t("kiosk.pinLabel")}</Label>
          <Input
            id="kiosk-pin"
            inputMode="numeric"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
            placeholder={t("kiosk.pinPlaceholder")}
          />
          <p className="text-xs text-muted-foreground">{t("kiosk.pinHint")}</p>
        </div>

        <div className="space-y-2">
          <Label>{t("kiosk.clockUrl")}</Label>
          <div className="flex items-center gap-2">
            <Input readOnly value={clockUrl} className="font-mono text-xs" />
            <Button
              variant="outline"
              size="icon"
              onClick={() => {
                void navigator.clipboard.writeText(clockUrl);
                toast.success(t("kiosk.urlCopied"));
              }}
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <Button onClick={save} disabled={updateKiosk.isPending}>
          {updateKiosk.isPending ? t("common.saving") : t("common.save")}
        </Button>
      </CardContent>
    </Card>
  );
}
