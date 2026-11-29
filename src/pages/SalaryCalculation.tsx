import { useState, useMemo } from "react";
import { useEmployees, useEmployeeSalary, useOrganizationSettings } from "@/hooks/use-api-query";
import { employeesApi } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Search, Download } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import ExcelJS from "exceljs";
import { useTranslation } from "react-i18next";
import { formatCurrency, getCurrencySymbol } from "@/lib/currency";

const SalaryCalculation = () => {
  const { t } = useTranslation();
  const [selectedMonth, setSelectedMonth] = useState<Date>(new Date());
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isExporting, setIsExporting] = useState(false);
  const currencySymbol = getCurrencySymbol();

  // Get current month/year
  const currentYear = selectedMonth.getFullYear();
  const currentMonth = String(selectedMonth.getMonth() + 1).padStart(2, "0");
  const monthYear = `${currentYear}-${currentMonth}`;

  // Fetch all employees
  const { data: employeesData, isLoading: isLoadingEmployees } = useEmployees({
    page: 1,
    limit: 1000,
  });

  const employees = employeesData?.employees || [];
  
  // Filter employees with salary set
  const employeesWithSalary = useMemo(() => {
    return employees.filter((emp: any) => emp.salary && emp.salary > 0);
  }, [employees]);

  // Filter by search query
  const filteredEmployees = useMemo(() => {
    if (!searchQuery.trim()) return employeesWithSalary;
    const query = searchQuery.toLowerCase();
    return employeesWithSalary.filter((emp: any) =>
      emp.name.toLowerCase().includes(query) ||
      emp.email.toLowerCase().includes(query) ||
      emp.position.toLowerCase().includes(query)
    );
  }, [employeesWithSalary, searchQuery]);

  // Month names for display
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  // Fetch organization settings for company name
  const { data: organizationSettings } = useOrganizationSettings();

  const handleExport = async () => {
    if (filteredEmployees.length === 0) {
      toast.error(t('common.noData'));
      return;
    }

    setIsExporting(true);
    try {
      // Get company name
      const companyName = organizationSettings?.name || 'Company';
      const monthName = format(selectedMonth, 'MMMM yyyy');

      // App colors (from CSS variables)
      const primaryColor = '003366';
      const primaryColorRgb = { r: 0, g: 51, b: 102 };

      // Create workbook
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Salary Calculation');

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

      // Set row 1 height to accommodate logo
      worksheet.getRow(1).height = 50;
      
      // Add company name header (row 1, column B - next to logo)
      const companyNameCell = worksheet.getCell('B1');
      companyNameCell.value = companyName;
      companyNameCell.font = { 
        name: 'Inter', 
        size: 24, 
        bold: true, 
        color: { argb: `FF${primaryColor}` } 
      };
      companyNameCell.alignment = { vertical: 'middle', horizontal: 'left' };
      companyNameCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFFFFF' },
      };
      // Merge cells for company name (B1 to M1)
      worksheet.mergeCells('B1:M1');

      // Add report title (row 2)
      const titleRow = worksheet.getRow(2);
      titleRow.height = 25;
      const titleCell = worksheet.getCell('B2');
      titleCell.value = `Salary Calculation Report - ${monthName}`;
      titleCell.font = { 
        name: 'Inter', 
        size: 14, 
        color: { argb: 'FF666666' } 
      };
      titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
      // Merge cells for title
      worksheet.mergeCells('B2:M2');

      // Add empty row for spacing
      worksheet.getRow(3).height = 10;

      // Prepare headers
      const headers = [
        t('common.name'),
        t('employees.position'),
        t('salaryCalculation.monthlySalary'),
        t('salaryCalculation.expectedHours'),
        t('salaryCalculation.actualHours'),
        t('salaryCalculation.missingHours'),
        t('salaryCalculation.absentDays'),
        t('salaryCalculation.onLeaveDays'),
        t('salaryCalculation.onVacationDays'),
        t('salaryCalculation.overtimeHours'),
        t('salaryCalculation.hourlyRate'),
        t('salaryCalculation.deduction'),
        t('salaryCalculation.finalSalary'),
      ];

      // Add header row (row 4)
      const headerRow = worksheet.getRow(4);
      headerRow.height = 25;
      headers.forEach((header, index) => {
        const cell = worksheet.getCell(4, index + 1);
        cell.value = header;
        cell.font = { 
          name: 'Inter', 
          size: 11, 
          bold: true, 
          color: { argb: 'FFFFFFFF' } 
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: `FF${primaryColor}` },
        };
        cell.alignment = { 
          vertical: 'middle', 
          horizontal: 'center',
          wrapText: true 
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF000000' } },
          left: { style: 'thin', color: { argb: 'FF000000' } },
          bottom: { style: 'thin', color: { argb: 'FF000000' } },
          right: { style: 'thin', color: { argb: 'FF000000' } },
        };
      });

      // Fetch salary data for each employee
      const dataRows: any[] = [];
      for (const employee of filteredEmployees) {
        try {
          const salaryData = await employeesApi.calculateSalary(
            employee.id,
            currentMonth,
            String(currentYear)
          );

          if (salaryData.finalSalary !== undefined) {
            dataRows.push({
              employeeName: employee.name,
              position: employee.position,
              monthlySalary: salaryData.monthlySalary,
              expectedHours: salaryData.expectedHours,
              actualHours: salaryData.actualHours,
              missingHours: salaryData.missingHours,
              absentDays: salaryData.absentDays,
              onLeaveDays: salaryData.onLeaveDays,
              onVacationDays: salaryData.onVacationDays,
              overtimeHours: salaryData.overtimeHours,
              hourlyRate: salaryData.hourlyRate,
              deduction: salaryData.deduction,
              finalSalary: salaryData.finalSalary,
            });
          }
        } catch (error) {
          console.error(`Error fetching salary for ${employee.name}:`, error);
          // Add row with employee name and error indicator
          dataRows.push({
            employeeName: employee.name,
            position: employee.position,
            monthlySalary: employee.salary || 0,
            expectedHours: 'Error',
            actualHours: 'Error',
            missingHours: 'Error',
            absentDays: 'Error',
            onLeaveDays: 'Error',
            onVacationDays: 'Error',
            overtimeHours: 'Error',
            hourlyRate: 'Error',
            deduction: 'Error',
            finalSalary: 'Error',
          });
        }
      }

      // Sort rows by employee name
      dataRows.sort((a, b) => {
        return (a.employeeName || '').localeCompare(b.employeeName || '');
      });

      // Add data rows with alternating colors
      dataRows.forEach((rowData, rowIndex) => {
        const excelRow = worksheet.getRow(5 + rowIndex);
        excelRow.height = 20;
        
        const rowValues = [
          rowData.employeeName,
          rowData.position,
          typeof rowData.monthlySalary === 'number' ? rowData.monthlySalary : rowData.monthlySalary,
          typeof rowData.expectedHours === 'number' ? rowData.expectedHours : rowData.expectedHours,
          typeof rowData.actualHours === 'number' ? rowData.actualHours : rowData.actualHours,
          typeof rowData.missingHours === 'number' ? rowData.missingHours : rowData.missingHours,
          typeof rowData.absentDays === 'number' ? rowData.absentDays : rowData.absentDays,
          typeof rowData.onLeaveDays === 'number' ? rowData.onLeaveDays : rowData.onLeaveDays,
          typeof rowData.onVacationDays === 'number' ? rowData.onVacationDays : rowData.onVacationDays,
          typeof rowData.overtimeHours === 'number' ? rowData.overtimeHours : rowData.overtimeHours,
          typeof rowData.hourlyRate === 'number' ? rowData.hourlyRate : rowData.hourlyRate,
          typeof rowData.deduction === 'number' ? rowData.deduction : rowData.deduction,
          typeof rowData.finalSalary === 'number' ? rowData.finalSalary : rowData.finalSalary,
        ];

        rowValues.forEach((value, colIndex) => {
          const cell = excelRow.getCell(colIndex + 1);
          cell.value = value;
          
          // Format currency columns (3, 11, 12, 13)
          if ([3, 11, 12, 13].includes(colIndex + 1) && typeof value === 'number') {
            cell.numFmt = `"${currencySymbol}"#,##0.00`;
          }
          
          // Format decimal columns (4, 5, 6, 10)
          if ([4, 5, 6, 10].includes(colIndex + 1) && typeof value === 'number') {
            cell.numFmt = '#,##0.00';
          }
          
          cell.font = { 
            name: 'Inter', 
            size: 10,
            color: { argb: 'FF333333' }
          };
          cell.alignment = { 
            vertical: 'middle', 
            horizontal: colIndex === 0 ? 'left' : 'center',
            wrapText: true 
          };
          
          // Alternate row colors
          const isEvenRow = rowIndex % 2 === 0;
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: isEvenRow ? 'FFFFFFFF' : 'FFF5F7FA' },
          };
          
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
            left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
            bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
            right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
          };
        });
      });

      // Set column widths
      worksheet.columns = [
        { width: 20 }, // Employee Name (logo in this column)
        { width: 20 }, // Position
        { width: 18 }, // Monthly Salary
        { width: 15 }, // Expected Hours
        { width: 15 }, // Actual Hours
        { width: 15 }, // Missing Hours
        { width: 12 }, // Absent Days
        { width: 12 }, // On Leave Days
        { width: 12 }, // On Vacation Days
        { width: 15 }, // Overtime Hours
        { width: 15 }, // Hourly Rate
        { width: 15 }, // Deduction
        { width: 15 }, // Final Salary
      ];

      // Generate Excel file
      const fileName = `Salary_Calculation_${monthNames[selectedMonth.getMonth()]}_${currentYear}.xlsx`;
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      window.URL.revokeObjectURL(url);

      toast.success(t('salaryCalculation.exportSuccess'));
    } catch (error) {
      console.error("Export error:", error);
      toast.error(t('salaryCalculation.exportFailed'));
    } finally {
      setIsExporting(false);
    }
  };

  if (isLoadingEmployees) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">{t('salaryCalculation.title')}</h2>
          <p className="text-muted-foreground">
            {t('salaryCalculation.title')}
          </p>
        </div>
      </div>

      <Card className="bg-gradient-card">
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <div className="grid gap-2">
                <Label htmlFor="month">{t('salaryCalculation.selectMonth')}</Label>
                <Input
                  id="month"
                  type="month"
                  value={monthYear}
                  onChange={(e) => {
                    const [year, month] = e.target.value.split("-");
                    setSelectedMonth(new Date(parseInt(year), parseInt(month) - 1, 1));
                  }}
                />
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder={t('salaryCalculation.searchEmployees')}
                  className="pl-10"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <Button
                onClick={handleExport}
                disabled={isExporting || filteredEmployees.length === 0}
                className="gap-2"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t('salaryCalculation.exporting')}
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    {t('salaryCalculation.exportExcel')}
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {filteredEmployees.length === 0 ? (
              <div className="text-sm text-muted-foreground text-center py-8">
                {searchQuery
                  ? t('common.noData')
                  : t('salaryCalculation.noSalarySet', { defaultValue: 'No employees with salary set. Please set employee salaries in the Employees page.' })}
              </div>
            ) : (
              filteredEmployees.map((employee: any) => (
                <EmployeeSalaryCard
                  key={employee.id}
                  employee={employee}
                  month={currentMonth}
                  year={String(currentYear)}
                />
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

interface EmployeeSalaryCardProps {
  employee: any;
  month: string;
  year: string;
}

const EmployeeSalaryCard = ({ employee, month, year }: EmployeeSalaryCardProps) => {
  const { t } = useTranslation();
  const { data: salaryData, isLoading, error } = useEmployeeSalary(
    employee.id,
    month,
    year
  );

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-4">
          <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            <span className="text-sm text-muted-foreground">
              {t('salaryCalculation.calculatingSalary', { defaultValue: 'Calculating salary for' })} {employee.name}...
            </span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error || !salaryData) {
    return (
      <Card>
        <CardContent className="py-4">
          <div className="text-sm text-destructive">
            {t('common.error')} {employee.name}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{employee.name}</CardTitle>
        <p className="text-sm text-muted-foreground">{employee.position}</p>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
          <div>
            <p className="text-xs text-muted-foreground">{t('salaryCalculation.monthlySalary')}</p>
            <p className="text-lg font-semibold">
              {formatCurrency(salaryData.monthlySalary)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t('salaryCalculation.expectedHours')}</p>
            <p className="text-lg font-semibold">{salaryData.expectedHours}h</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t('salaryCalculation.actualHours')}</p>
            <p className="text-lg font-semibold">{salaryData.actualHours}h</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t('salaryCalculation.missingHours')}</p>
            <p className="text-lg font-semibold text-destructive">
              {salaryData.missingHours}h
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t('salaryCalculation.absentDays')}</p>
            <p className="text-lg font-semibold">{salaryData.absentDays}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t('salaryCalculation.onLeaveDays')}</p>
            <p className="text-lg font-semibold">{salaryData.onLeaveDays}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t('salaryCalculation.onVacationDays')}</p>
            <p className="text-lg font-semibold">{salaryData.onVacationDays}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t('salaryCalculation.deduction')}</p>
            <p className="text-lg font-semibold text-destructive">
              {formatCurrency(salaryData.deduction)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t('salaryCalculation.finalSalary')}</p>
            <p className="text-lg font-semibold text-primary">
              {formatCurrency(salaryData.finalSalary)}
            </p>
          </div>
        </div>
        <div className="mt-4 pt-4 border-t">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <span className="text-muted-foreground">{t('salaryCalculation.overtimeHours')}: </span>
              <span className="text-primary font-semibold">{salaryData.overtimeHours}h</span>
            </div>
            <div>
              <span className="text-muted-foreground">{t('salaryCalculation.hourlyRate')}: </span>
              <span>
                {formatCurrency(salaryData.hourlyRate)}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">{t('salaryCalculation.workingDays')}: </span>
              <span>{salaryData.expectedWorkingDays}</span>
            </div>
            <div>
              <span className="text-muted-foreground">{t('salaryCalculation.absentDays')}: </span>
              <span>{salaryData.absentDays}</span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default SalaryCalculation;
