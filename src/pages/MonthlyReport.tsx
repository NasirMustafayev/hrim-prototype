import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Calendar, Download, FileText, Search, X } from "lucide-react";
import { useState, useMemo } from "react";
import { useAttendance, useEmployees } from "@/hooks/use-api-query";
import { format, startOfMonth, endOfMonth } from "date-fns";
import ExcelJS from "exceljs";
import { toast } from "sonner";
import { useOrganizationSettings } from "@/hooks/use-api-query";
import { useTranslation } from "react-i18next";
import { useCan } from "@/hooks/use-permissions";

interface EmployeeReport {
  employeeId: string;
  name: string;
  department: string;
  position: string;
  totalHours: number;
  absentDays: number;
  presentDays: number;
  onLeaveDays: number;
  onVacationDays: number;
}

const MonthlyReport = () => {
  const { t } = useTranslation();
  const canExport = useCan("canExport");
  const [selectedMonth, setSelectedMonth] = useState<Date>(new Date());
  const [isExporting, setIsExporting] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Get current month start and end dates
  const monthStart = useMemo(() => startOfMonth(selectedMonth), [selectedMonth]);
  const monthEnd = useMemo(() => endOfMonth(selectedMonth), [selectedMonth]);
  const startDateStr = format(monthStart, 'yyyy-MM-dd');
  const endDateStr = format(monthEnd, 'yyyy-MM-dd');

  // Fetch attendance records for the selected month
  const { data: attendanceRecords, isLoading: isLoadingAttendance } = useAttendance({
    startDate: startDateStr,
    endDate: endDateStr,
  });

  // Fetch all employees
  const { data: employeesData, isLoading: isLoadingEmployees } = useEmployees({
    page: 1,
    limit: 1000,
  });

  // Fetch organization settings
  const { data: organizationSettings } = useOrganizationSettings();

  const employees = employeesData?.employees || [];
  const isLoading = isLoadingAttendance || isLoadingEmployees;
  
  // Get working days from organization settings (default to Mon-Fri if not set)
  const workingDays = organizationSettings?.workingDays || [1, 2, 3, 4, 5];

  // Calculate report data
  const reportData = useMemo(() => {
    if (!attendanceRecords || !employees) return [];

    // Create a map of employeeId -> records
    const recordsByEmployee = new Map<string, any[]>();
    attendanceRecords.forEach((record: any) => {
      if (!recordsByEmployee.has(record.employeeId)) {
        recordsByEmployee.set(record.employeeId, []);
      }
      recordsByEmployee.get(record.employeeId)!.push(record);
    });

    // Helper function to get weekday number (1=Monday, 7=Sunday) using ISO 8601
    const getWeekday = (date: Date): number => {
      const day = date.getDay(); // 0=Sunday, 1=Monday, ..., 6=Saturday
      return day === 0 ? 7 : day; // Convert to ISO 8601: 1=Monday, 7=Sunday
    };

    // Calculate stats for each employee
    const reports: EmployeeReport[] = employees.map((employee: any) => {
      const records = recordsByEmployee.get(employee.id) || [];
      
      let totalHours = 0;
      let absentDays = 0;
      let presentDays = 0;
      let onLeaveDays = 0;
      let onVacationDays = 0;

      // Get all days in the month
      const daysInMonth: string[] = [];
      for (let d = new Date(monthStart); d <= monthEnd; d.setDate(d.getDate() + 1)) {
        daysInMonth.push(format(d, 'yyyy-MM-dd'));
      }

      // Create a map of records by date for this employee
      const employeeRecordsByDate = new Map<string, any>();
      records.forEach(record => {
        employeeRecordsByDate.set(record.date, record);
      });

      // Iterate through all days in the month, but only count working days
      daysInMonth.forEach(dateStr => {
        const date = new Date(dateStr + 'T00:00:00');
        const weekday = getWeekday(date);
        
        // Only count if it's a working day
        if (workingDays.includes(weekday)) {
          const record = employeeRecordsByDate.get(dateStr);
          if (record) {
            if (record.status === 'ABSENT') {
              absentDays++;
            } else if (record.status === 'ON_LEAVE') {
              onLeaveDays++;
            } else if (record.status === 'ON_VACATION') {
              onVacationDays++;
            } else if (record.status === 'PRESENT') {
              presentDays++;
              if (record.hours) {
                totalHours += record.hours;
              }
            }
          } else {
            // No record for a working day = absent
            absentDays++;
          }
        }
        // Skip non-working days (they don't count as absent)
      });

      return {
        employeeId: employee.id,
        name: employee.name,
        department: employee.department?.name || 'N/A',
        position: employee.position || 'N/A',
        totalHours: Math.round(totalHours * 100) / 100,
        absentDays,
        presentDays,
        onLeaveDays,
        onVacationDays,
      };
    });

    // Sort by name
    return reports.sort((a, b) => a.name.localeCompare(b.name));
  }, [attendanceRecords, employees, monthStart, monthEnd, workingDays]);

  // Filter report data by search query
  const filteredReportData = useMemo(() => {
    if (!reportData || reportData.length === 0) {
      return [];
    }

    if (!searchQuery.trim()) {
      return reportData;
    }

    const query = searchQuery.toLowerCase().trim();
    return reportData.filter(report => {
      const name = report.name?.toLowerCase() || '';
      const department = report.department?.toLowerCase() || '';
      const position = report.position?.toLowerCase() || '';
      
      return name.includes(query) || 
             department.includes(query) ||
             position.includes(query);
    });
  }, [reportData, searchQuery]);

  const handleExport = async () => {
    if (!reportData.length) {
      toast.error("No data to export");
      return;
    }

    setIsExporting(true);
    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Monthly Report');

      // Get company name
      const companyName = organizationSettings?.name || 'Company';
      const monthName = format(selectedMonth, 'MMMM yyyy'); // Keep month name for title

      // Load and add logo
      try {
        const logoResponse = await fetch('/hrimlogo1.png');
        if (logoResponse.ok) {
          const logoBuffer = await logoResponse.arrayBuffer();
          const buffer = new Uint8Array(logoBuffer);
          const logoId = workbook.addImage({
            buffer: buffer as any,
            extension: 'png',
          });
          
          worksheet.addImage(logoId, {
            tl: { col: 0, row: 0 },
            ext: { width: 140, height: 40 },
          });
        }
      } catch (logoError) {
        console.warn('Could not load logo:', logoError);
      }

      // Set row 1 height
      worksheet.getRow(1).height = 50;

      // Add company name and report title
      const companyNameCell = worksheet.getCell('B1');
      companyNameCell.value = companyName;
      companyNameCell.font = { name: 'Inter', size: 16, bold: true, color: { argb: 'FF003366' } };
      companyNameCell.alignment = { vertical: 'middle', horizontal: 'left' };
      worksheet.mergeCells('B1:E1');

      const reportTitleCell = worksheet.getCell('B2');
      reportTitleCell.value = `${t('monthlyReport.title')} - ${monthName}`;
      reportTitleCell.font = { name: 'Inter', size: 14, bold: true };
      reportTitleCell.alignment = { vertical: 'middle', horizontal: 'left' };
      worksheet.mergeCells('B2:E2');
      worksheet.getRow(2).height = 30;

      // Set column widths
      worksheet.getColumn(1).width = 25; // Name
      worksheet.getColumn(2).width = 20; // Department
      worksheet.getColumn(3).width = 20; // Position
      worksheet.getColumn(4).width = 15; // Total Hours
      worksheet.getColumn(5).width = 15; // Absent Days
      worksheet.getColumn(6).width = 15; // Present Days
      worksheet.getColumn(7).width = 15; // On Leave Days
      worksheet.getColumn(8).width = 15; // On Vacation Days

      // Add headers
      const headerRow = worksheet.getRow(4);
      headerRow.height = 25;
      const headers = [
        t('monthlyReport.name'),
        t('monthlyReport.department'),
        t('monthlyReport.position'),
        t('monthlyReport.totalHours'),
        t('monthlyReport.absentDays'),
        t('monthlyReport.presentDays'),
        t('monthlyReport.onLeaveDays'),
        t('monthlyReport.onVacationDays')
      ];
      headers.forEach((header, index) => {
        const cell = headerRow.getCell(index + 1);
        cell.value = header;
        cell.font = { name: 'Inter', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF003366' },
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF000000' } },
          left: { style: 'thin', color: { argb: 'FF000000' } },
          bottom: { style: 'thin', color: { argb: 'FF000000' } },
          right: { style: 'thin', color: { argb: 'FF000000' } },
        };
      });

      // Add data rows
      reportData.forEach((report, rowIndex) => {
        const row = worksheet.getRow(5 + rowIndex);
        row.height = 20;

        const rowData = [
          report.name,
          report.department,
          report.position,
          report.totalHours,
          report.absentDays,
          report.presentDays,
          report.onLeaveDays,
          report.onVacationDays,
        ];

        rowData.forEach((value, colIndex) => {
          const cell = row.getCell(colIndex + 1);
          cell.value = value;
          cell.font = { name: 'Inter', size: 10 };
          cell.alignment = { 
            vertical: 'middle', 
            horizontal: colIndex === 0 ? 'left' : 'center',
          };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
            left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
            bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
            right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
          };

          // Alternate row colors
          if (rowIndex % 2 === 0) {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFFFFFFF' },
            };
          } else {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFF5F7FA' },
            };
          }
        });
      });

      // Add totals row
      const totalsRow = worksheet.getRow(5 + reportData.length);
      totalsRow.height = 25;
      const totalHours = reportData.reduce((sum, r) => sum + r.totalHours, 0);
      const totalAbsent = reportData.reduce((sum, r) => sum + r.absentDays, 0);
      const totalPresent = reportData.reduce((sum, r) => sum + r.presentDays, 0);
      const totalOnLeave = reportData.reduce((sum, r) => sum + r.onLeaveDays, 0);
      const totalOnVacation = reportData.reduce((sum, r) => sum + r.onVacationDays, 0);

      const totals = [t('monthlyReport.total'), '', '', totalHours, totalAbsent, totalPresent, totalOnLeave, totalOnVacation];
      totals.forEach((value, colIndex) => {
        const cell = totalsRow.getCell(colIndex + 1);
        cell.value = value;
        cell.font = { name: 'Inter', size: 11, bold: true };
        cell.alignment = { 
          vertical: 'middle', 
          horizontal: colIndex === 0 ? 'left' : 'center',
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE5E7EB' },
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF000000' } },
          left: { style: 'thin', color: { argb: 'FF000000' } },
          bottom: { style: 'thin', color: { argb: 'FF000000' } },
          right: { style: 'thin', color: { argb: 'FF000000' } },
        };
      });

      // Generate file
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Monthly_Report_${format(selectedMonth, 'yyyy_MM')}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      toast.success(t('monthlyReport.exportedSuccessfully', { month: monthName }));
    } catch (error: any) {
      console.error('Export error:', error);
      toast.error(t('monthlyReport.failedToExport'));
    } finally {
      setIsExporting(false);
    }
  };

  const totalHours = reportData.reduce((sum, r) => sum + r.totalHours, 0);
  const totalAbsent = reportData.reduce((sum, r) => sum + r.absentDays, 0);
  const totalPresent = reportData.reduce((sum, r) => sum + r.presentDays, 0);
  const totalOnLeave = reportData.reduce((sum, r) => sum + r.onLeaveDays, 0);
  const totalOnVacation = reportData.reduce((sum, r) => sum + r.onVacationDays, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t('monthlyReport.title')}</h1>
        <p className="text-muted-foreground mt-1">
          {t('monthlyReport.title')}
        </p>
      </div>

      {/* Month Selector */}
      <Card>
        <CardHeader>
          <CardTitle>{t('monthlyReport.selectMonth')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            <div className="grid gap-2">
              <Label htmlFor="month">{t('monthlyReport.selectMonth')}</Label>
              <Input
                id="month"
                type="month"
                value={format(selectedMonth, 'yyyy-MM')}
                onChange={(e) => {
                  const [year, month] = e.target.value.split("-");
                  setSelectedMonth(new Date(parseInt(year), parseInt(month) - 1, 1));
                }}
                className="w-[200px]"
              />
            </div>
            <div className="text-sm text-muted-foreground pt-6">
              {t('monthlyReport.showingDataFor')} {format(selectedMonth, 'MMMM yyyy')}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('monthlyReport.totalEmployees')}</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{reportData.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('monthlyReport.totalHours')}</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalHours.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">{t('monthlyReport.hoursWorked')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('monthlyReport.totalAbsentDays')}</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalAbsent}</div>
            <p className="text-xs text-muted-foreground">{t('monthlyReport.daysAbsent')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('monthlyReport.totalPresentDays')}</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalPresent}</div>
            <p className="text-xs text-muted-foreground">{t('monthlyReport.daysPresent')}</p>
          </CardContent>
        </Card>
      </div>

      {/* Report Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{t('monthlyReport.employeeReport')} {format(selectedMonth, 'MMMM yyyy')}</CardTitle>
            {/* canExport was stored and shown in the role editor but never read,
                so the download was available to anyone who could open the page. */}
            <Button
              onClick={handleExport}
              disabled={isExporting || reportData.length === 0 || !canExport}
              title={canExport ? undefined : t("common.noExportPermission")}
              className="gap-2"
            >
              {isExporting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t('common.loading')}
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  {t('monthlyReport.exportExcel')}
                </>
              )}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {/* Search Bar */}
          <div className="mb-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="text"
                placeholder={t('monthlyReport.searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
              {searchQuery && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="absolute right-1 top-1/2 transform -translate-y-1/2 h-7 w-7 p-0"
                  onClick={() => setSearchQuery('')}
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
            {searchQuery && (
              <p className="text-xs text-muted-foreground mt-2">
                {t('monthlyReport.showing')} {filteredReportData.length} {t('monthlyReport.of')} {reportData.length} {t('monthlyReport.employees')}
              </p>
            )}
          </div>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('monthlyReport.name')}</TableHead>
                    <TableHead>{t('monthlyReport.department')}</TableHead>
                    <TableHead>{t('monthlyReport.position')}</TableHead>
                    <TableHead className="text-right">{t('monthlyReport.totalHours')}</TableHead>
                    <TableHead className="text-right">{t('monthlyReport.absentDays')}</TableHead>
                    <TableHead className="text-right">{t('monthlyReport.presentDays')}</TableHead>
                    <TableHead className="text-right">{t('monthlyReport.onLeaveDays')}</TableHead>
                    <TableHead className="text-right">{t('monthlyReport.onVacationDays')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredReportData.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                        {reportData.length === 0 
                          ? "No data available for this month"
                          : "No employees match your search"}
                      </TableCell>
                    </TableRow>
                  ) : (
                    <>
                      {filteredReportData.map((report) => (
                        <TableRow key={report.employeeId}>
                          <TableCell className="font-medium">{report.name}</TableCell>
                          <TableCell>{report.department}</TableCell>
                          <TableCell>{report.position}</TableCell>
                          <TableCell className="text-right">{report.totalHours.toFixed(2)}</TableCell>
                          <TableCell className="text-right">{report.absentDays}</TableCell>
                          <TableCell className="text-right">{report.presentDays}</TableCell>
                          <TableCell className="text-right">{report.onLeaveDays}</TableCell>
                          <TableCell className="text-right">{report.onVacationDays}</TableCell>
                        </TableRow>
                      ))}
                      {/* Totals Row */}
                      <TableRow className="bg-muted/50 font-semibold">
                        <TableCell colSpan={3} className="font-bold">Total</TableCell>
                        <TableCell className="text-right font-bold">
                          {filteredReportData.reduce((sum, r) => sum + r.totalHours, 0).toFixed(2)}
                        </TableCell>
                        <TableCell className="text-right font-bold">
                          {filteredReportData.reduce((sum, r) => sum + r.absentDays, 0)}
                        </TableCell>
                        <TableCell className="text-right font-bold">
                          {filteredReportData.reduce((sum, r) => sum + r.presentDays, 0)}
                        </TableCell>
                        <TableCell className="text-right font-bold">
                          {filteredReportData.reduce((sum, r) => sum + r.onLeaveDays, 0)}
                        </TableCell>
                        <TableCell className="text-right font-bold">
                          {filteredReportData.reduce((sum, r) => sum + r.onVacationDays, 0)}
                        </TableCell>
                      </TableRow>
                    </>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default MonthlyReport;
