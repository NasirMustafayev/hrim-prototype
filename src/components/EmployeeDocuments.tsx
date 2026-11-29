import { useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Download, FileText, Trash2, Upload } from "lucide-react";
import {
  useDeleteDocument,
  useEmployeeDocuments,
  useUploadDocument,
} from "@/hooks/use-api-query";
import { useCan } from "@/hooks/use-permissions";
import { apiClient } from "@/lib/api-client";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { format, parseISO } from "date-fns";

const CATEGORIES = ["CONTRACT", "ID", "CERTIFICATE", "MEDICAL", "OTHER"] as const;
const MAX_BYTES = 10 * 1024 * 1024;

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Contracts, ID scans and certificates held against one employee.
 *
 * Downloads go through the API with the auth header rather than a plain link:
 * the files are personal records, and the route resolves them through the
 * company so an id from another tenant returns nothing.
 */
export function EmployeeDocuments({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("CONTRACT");

  const canManage = useCan("manageEmployees");
  const { data, isLoading } = useEmployeeDocuments(employeeId);
  const upload = useUploadDocument();
  const remove = useDeleteDocument();

  const documents = data?.documents ?? [];

  function handleFile(selected: File | null) {
    if (selected && selected.size > MAX_BYTES) {
      toast.error(t("documents.tooLarge"));
      return;
    }
    setFile(selected);
    // Offer the filename as the label, so the common case needs no typing.
    if (selected && !name) setName(selected.name.replace(/\.[^.]+$/, ""));
  }

  function handleUpload() {
    if (!file || !name.trim()) return;
    upload.mutate(
      { employeeId, file, name: name.trim(), category },
      {
        onSuccess: () => {
          toast.success(t("documents.uploaded"));
          setFile(null);
          setName("");
          if (fileInput.current) fileInput.current.value = "";
        },
        onError: (error: any) => toast.error(error?.message || t("documents.uploadFailed")),
      }
    );
  }

  async function download(id: string, filename: string) {
    try {
      const blob = await apiClient.getBlob(`/documents/${id}/download`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error: any) {
      toast.error(error?.message || t("documents.downloadFailed"));
    }
  }

  if (!canManage) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-4 w-4" />
          {t("documents.title")}
        </CardTitle>
        <CardDescription>{t("documents.description")}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
          <div className="space-y-2">
            <Label htmlFor="doc-name">{t("documents.name")}</Label>
            <Input
              id="doc-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("documents.namePlaceholder")}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("documents.category")}</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {t(`documents.categories.${c}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={handleUpload} disabled={!file || !name.trim() || upload.isPending}>
            <Upload className="h-4 w-4 mr-2" />
            {upload.isPending ? t("common.saving") : t("documents.upload")}
          </Button>
        </div>

        <div className="space-y-2">
          <Input
            ref={fileInput}
            type="file"
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.txt"
            onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
          />
          <p className="text-xs text-muted-foreground">{t("documents.fileHint")}</p>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("documents.empty")}</p>
        ) : (
          <div className="space-y-2">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-3 rounded-md border p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{doc.name}</span>
                    <Badge variant="outline" className="shrink-0">
                      {t(`documents.categories.${doc.category}`)}
                    </Badge>
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {doc.originalName} · {formatSize(doc.size)} ·{" "}
                    {format(parseISO(doc.createdAt), "d MMM yyyy")}
                    {doc.uploadedByName ? ` · ${doc.uploadedByName}` : ""}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => download(doc.id, doc.originalName)}
                  >
                    <Download className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      remove.mutate(doc.id, {
                        onSuccess: () => toast.success(t("documents.removed")),
                      })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
