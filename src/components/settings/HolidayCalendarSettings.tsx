import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { CalendarDays, Plus, RefreshCw, Trash2 } from "lucide-react";
import {
  useCreateHoliday,
  useDeleteHoliday,
  useHolidays,
  useSeedHolidays,
} from "@/hooks/use-api-query";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { format, parseISO } from "date-fns";

/**
 * The company's non-working days.
 *
 * Absence and payroll used to derive expected working days from the weekly
 * pattern alone, which counts every public holiday as a day the employee failed
 * to show up — sixteen phantom absences a year in Azerbaijan, five of them
 * Novruz. The fixed-date calendar is seeded automatically; the two religious
 * holidays move with the lunar calendar and are added here each year.
 */
export function HolidayCalendarSettings() {
  const { t } = useTranslation();
  const [year, setYear] = useState(new Date().getFullYear());
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [recurring, setRecurring] = useState(false);

  const { data, isLoading } = useHolidays(year);
  const createHoliday = useCreateHoliday();
  const deleteHoliday = useDeleteHoliday();
  const seedHolidays = useSeedHolidays();

  const holidays = data?.holidays ?? [];
  const stored = data?.stored ?? [];

  function handleAdd() {
    if (!date || name.trim().length < 2) return;
    createHoliday.mutate(
      { date, name: name.trim(), recurring },
      {
        onSuccess: () => {
          toast.success(t("holidays.added"));
          setDate("");
          setName("");
          setRecurring(false);
        },
        onError: (error: any) => toast.error(error?.message || t("holidays.addFailed")),
      }
    );
  }

  function handleSeed() {
    seedHolidays.mutate(year, {
      onSuccess: (result) => toast.success(t("holidays.seeded", { count: result.added })),
      onError: (error: any) => toast.error(error?.message || t("holidays.seedFailed")),
    });
  }

  /** Match a resolved date back to the row that produced it, so it can be removed. */
  function storedIdFor(isoDate: string): string | undefined {
    const [, month, day] = isoDate.split("-");
    return stored.find((s) => {
      const sd = s.date.slice(0, 10);
      if (s.recurring) return sd.slice(5) === `${month}-${day}`;
      return sd === isoDate;
    })?.id;
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4" />
              {t("holidays.title")}
            </CardTitle>
            <CardDescription>{t("holidays.description")}</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="w-24"
              min={2000}
              max={2100}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={handleSeed}
              disabled={seedHolidays.isPending}
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              {t("holidays.seed")}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
          <div className="space-y-2">
            <Label htmlFor="holiday-date">{t("holidays.date")}</Label>
            <Input
              id="holiday-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="holiday-name">{t("holidays.name")}</Label>
            <Input
              id="holiday-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("holidays.namePlaceholder")}
            />
          </div>
          <Button onClick={handleAdd} disabled={!date || name.trim().length < 2}>
            <Plus className="h-4 w-4 mr-2" />
            {t("common.add")}
          </Button>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={recurring}
            onCheckedChange={(v) => setRecurring(Boolean(v))}
          />
          <span>{t("holidays.recurring")}</span>
        </label>
        <p className="-mt-3 text-xs text-muted-foreground">{t("holidays.recurringHint")}</p>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : holidays.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("holidays.empty")}</p>
        ) : (
          <div className="grid gap-1.5 sm:grid-cols-2">
            {holidays.map((holiday) => {
              const id = storedIdFor(holiday.date);
              return (
                <div
                  key={holiday.date}
                  className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{holiday.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {format(parseISO(holiday.date), "d MMMM yyyy")}
                    </div>
                  </div>
                  {id && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        deleteHoliday.mutate(id, {
                          onSuccess: () => toast.success(t("holidays.removed")),
                        })
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <Badge variant="outline">{t("holidays.count", { count: holidays.length })}</Badge>
      </CardContent>
    </Card>
  );
}
