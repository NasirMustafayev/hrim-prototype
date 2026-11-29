import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";

/**
 * Live camera preview with a single-frame capture, used by the clock app.
 *
 * The capture is emitted as a JPEG data URL because the clock endpoints take it
 * inline with the check-in rather than as a separate multipart upload — one
 * request, so a photo cannot end up orphaned from the attendance row it belongs
 * to. 640×480 at quality 0.7 lands around 50 KB, comfortably inside the server's
 * 512 KB cap.
 */

const WIDTH = 640;
const HEIGHT = 480;
const QUALITY = 0.7;

type CameraState = "idle" | "starting" | "live" | "denied" | "unavailable";

interface CameraCaptureProps {
  /** Emits the JPEG data URL, or null when the frame is cleared. */
  onCapture: (dataUrl: string | null) => void;
  /** The current capture, so the parent owns the value. */
  value: string | null;
  /** Shown when the company requires a photo and none has been taken. */
  required?: boolean;
}

export function CameraCapture({ onCapture, value, required }: CameraCaptureProps) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<CameraState>("idle");

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setState("unavailable");
      return;
    }

    setState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: WIDTH, height: HEIGHT },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setState("live");
    } catch (error: any) {
      // NotAllowedError is a refused permission; anything else is a device that
      // cannot serve us — a different message, because the fix is different.
      setState(error?.name === "NotAllowedError" ? "denied" : "unavailable");
    }
  }, []);

  // Release the camera as soon as this unmounts. A kiosk that keeps the light
  // on after the dialog closes looks, correctly, like it is still recording.
  useEffect(() => stop, [stop]);

  // Once a frame is captured the preview is frozen, so the stream is not needed.
  useEffect(() => {
    if (value) stop();
  }, [value, stop]);

  function capture() {
    const video = videoRef.current;
    if (!video || state !== "live") return;

    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Mirror horizontally so the saved photo matches what the person just saw;
    // an un-mirrored capture of a mirrored preview is disconcerting.
    ctx.translate(WIDTH, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, WIDTH, HEIGHT);

    onCapture(canvas.toDataURL("image/jpeg", QUALITY));
  }

  function retake() {
    onCapture(null);
    void start();
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border bg-muted">
        {value ? (
          <img src={value} alt="" className="h-full w-full object-cover" />
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-full w-full object-cover -scale-x-100"
            />
            {state !== "live" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-muted p-6 text-center">
                {state === "denied" || state === "unavailable" ? (
                  <>
                    <CameraOff className="h-8 w-8 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">
                      {state === "denied"
                        ? t("clockApp.cameraDenied")
                        : t("clockApp.cameraUnavailable")}
                    </p>
                    <Button type="button" variant="outline" size="sm" onClick={start}>
                      <RefreshCw className="h-4 w-4 mr-2" />
                      {t("clockApp.tryCameraAgain")}
                    </Button>
                  </>
                ) : (
                  <>
                    <Camera className="h-8 w-8 text-muted-foreground" />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={start}
                      disabled={state === "starting"}
                    >
                      {state === "starting"
                        ? t("clockApp.startingCamera")
                        : t("clockApp.enableCamera")}
                    </Button>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex items-center gap-2">
        {value ? (
          <Button type="button" variant="outline" size="sm" onClick={retake} className="flex-1">
            <RefreshCw className="h-4 w-4 mr-2" />
            {t("clockApp.retakePhoto")}
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            onClick={capture}
            disabled={state !== "live"}
            className="flex-1"
          >
            <Camera className="h-4 w-4 mr-2" />
            {t("clockApp.takePhoto")}
          </Button>
        )}
      </div>

      {required && !value && (
        <p className="text-xs text-muted-foreground">{t("clockApp.photoRequiredHint")}</p>
      )}
    </div>
  );
}
