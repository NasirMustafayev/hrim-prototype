import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MessageSquare, Send } from "lucide-react";
import { useApplicantNotes, useCreateApplicantNote } from "@/hooks/use-api-query";
import { useCan } from "@/hooks/use-permissions";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { format, parseISO } from "date-fns";

/**
 * Interview notes on one applicant.
 *
 * Append-only, with the author captured at write time. A hiring decision that is
 * later questioned needs to show who said what, and a note that can be quietly
 * edited afterwards is not much use for that.
 */
export function ApplicantNotes({ jobId, applicantId }: { jobId: string; applicantId: string }) {
  const { t } = useTranslation();
  const [body, setBody] = useState("");

  const canManage = useCan("manageRecruitment");
  const { data, isLoading } = useApplicantNotes(jobId, applicantId);
  const create = useCreateApplicantNote();

  const notes = data?.notes ?? [];

  function submit() {
    if (!body.trim()) return;
    create.mutate(
      { jobId, applicantId, body: body.trim() },
      {
        onSuccess: () => setBody(""),
        onError: (error: any) => toast.error(error?.message || t("applicantNotes.failed")),
      }
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4" />
          {t("applicantNotes.title")}
        </CardTitle>
        <CardDescription>{t("applicantNotes.description")}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {canManage && (
          <div className="space-y-2">
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={t("applicantNotes.placeholder")}
              rows={3}
            />
            <div className="flex justify-end">
              <Button size="sm" onClick={submit} disabled={!body.trim() || create.isPending}>
                <Send className="h-4 w-4 mr-2" />
                {create.isPending ? t("common.saving") : t("applicantNotes.add")}
              </Button>
            </div>
          </div>
        )}

        {isLoading ? (
          <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : notes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("applicantNotes.empty")}</p>
        ) : (
          <div className="space-y-3">
            {notes.map((note) => (
              <div key={note.id} className="rounded-md border p-3">
                <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{note.authorName}</span>
                  <span>{format(parseISO(note.createdAt), "d MMM yyyy, HH:mm")}</span>
                </div>
                <p className="whitespace-pre-wrap text-sm">{note.body}</p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
