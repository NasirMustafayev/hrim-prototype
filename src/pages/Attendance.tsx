import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Clock, CheckCircle2, XCircle, AlertCircle, Loader2, RefreshCw, Copy, Check, ExternalLink, Download, UserPlus, LogOut, Pencil, Calendar, Search, Trash2, ChevronDown, Sun, History } from "lucide-react";
import { useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAttendance, useEmployees, useOrganizationSettings, useCurrentUser, useDeleteAttendanceRecord , useAttendanceRecordAudit } from "@/hooks/use-api-query";
import { attendanceApi } from "@/lib/api";
import { format } from "date-fns";
import { toast } from "sonner";
import ExcelJS from "exceljs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTranslation } from "react-i18next";
import { useCan } from "@/hooks/use-permissions";
import { createDisableNonWorkingDays, isWorkingDay } from "@/lib/utils";

const Attendance = () => {
  const { t } = useTranslation();
  const canExport = useCan("canExport");
  // Initialize selectedDate with today's date using local date components to avoid timezone issues
  const getTodayDate = () => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  };
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(getTodayDate());
  const [copied, setCopied] = useState(false);
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [exportStartDate, setExportStartDate] = useState<Date | undefined>(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [exportEndDate, setExportEndDate] = useState<Date | undefined>(new Date());
  const [isExporting, setIsExporting] = useState(false);
  const [isManualActionDialogOpen, setIsManualActionDialogOpen] = useState(false);
  const [manualActionType, setManualActionType] = useState<'check-in' | 'check-out' | null>(null);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
  const [manualActionDate, setManualActionDate] = useState<Date | undefined>(new Date());
  const [manualCheckInTime, setManualCheckInTime] = useState<string>('');
  const [manualCheckOutTime, setManualCheckOutTime] = useState<string>('');
  const [isProcessingManualAction, setIsProcessingManualAction] = useState(false);
  const [isOnLeaveDialogOpen, setIsOnLeaveDialogOpen] = useState(false);
  const [isOnVacationDialogOpen, setIsOnVacationDialogOpen] = useState(false);
  const [onLeaveEmployeeIds, setOnLeaveEmployeeIds] = useState<string[]>([]);
  const [onVacationEmployeeIds, setOnVacationEmployeeIds] = useState<string[]>([]);
  const [onLeaveStartDate, setOnLeaveStartDate] = useState<Date | undefined>(new Date());
  const [onLeaveEndDate, setOnLeaveEndDate] = useState<Date | undefined>(new Date());
  const [onVacationStartDate, setOnVacationStartDate] = useState<Date | undefined>(new Date());
  const [onVacationEndDate, setOnVacationEndDate] = useState<Date | undefined>(new Date());
  const [isProcessingOnLeave, setIsProcessingOnLeave] = useState(false);
  const [isProcessingOnVacation, setIsProcessingOnVacation] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [deleteRecordId, setDeleteRecordId] = useState<string | null>(null);
  // Attendance change history, shown per row.
  const [auditRecordId, setAuditRecordId] = useState<string | null>(null);
  const { data: auditData, isLoading: auditLoading } = useAttendanceRecordAudit(auditRecordId);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isEmployeeAttendanceDialogOpen, setIsEmployeeAttendanceDialogOpen] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [employeeAttendanceStartDate, setEmployeeAttendanceStartDate] = useState<Date | undefined>(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [employeeAttendanceEndDate, setEmployeeAttendanceEndDate] = useState<Date | undefined>(new Date());

  // Get current user to check if admin
  const { data: currentUser } = useCurrentUser();
  const isAdmin = currentUser?.role === 'ADMIN' || currentUser?.role === 'HR_MANAGER';
  const navigate = useNavigate();
  const deleteRecordMutation = useDeleteAttendanceRecord();

  const clockAppUrl = `${window.location.origin}/clock`;

  function handleCopyUrl() {
    navigator.clipboard.writeText(clockAppUrl).then(() => {
      setCopied(true);
      toast.success(t('attendance.clockAppUrlCopied'));
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {
      toast.error(t('attendance.failedToCopyUrl'));
    });
  }

  const dateStr = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd');
  const startOfMonth = format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), 'yyyy-MM-dd');
  const endOfMonth = format(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0), 'yyyy-MM-dd');

  const { data: attendanceRecords, isLoading: isLoadingAttendance, refetch, error } = useAttendance({ 
    startDate: startOfMonth,
    endDate: endOfMonth,
  }, {
    refetchInterval: 30000, // Auto-refresh every 30 seconds to show new check-ins/outs
    refetchOnWindowFocus: true, // Refresh when user returns to the tab
  });

  // Fetch all employees
  const { data: employeesData, isLoading: isLoadingEmployees } = useEmployees({ 
    page: 1, 
    limit: 1000 // Get all employees
  });

  // Fetch organization settings for company name and working days
  const { data: organizationSettings } = useOrganizationSettings();

  const employees = employeesData?.employees || [];
  
  // Get working days from organization settings (default to Mon-Fri if not set)
  const workingDays = organizationSettings?.workingDays || [1, 2, 3, 4, 5];

  // Helper function to get weekday number (1=Monday, 7=Sunday) using ISO 8601
  const getWeekday = (date: Date): number => {
    const day = date.getDay(); // 0=Sunday, 1=Monday, ..., 6=Saturday
    return day === 0 ? 7 : day; // Convert to ISO 8601: 1=Monday, 7=Sunday
  };

  // Create function to disable non-working days in calendars
  const disableNonWorkingDays = createDisableNonWorkingDays(workingDays);

  // Merge employees with attendance records for selected date
  const { filteredRecords, stats } = useMemo(() => {
    // Format selected date using local date components to avoid timezone issues
    let selectedDateStr = '';
    if (selectedDate) {
      const year = selectedDate.getFullYear();
      const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
      const day = String(selectedDate.getDate()).padStart(2, '0');
      selectedDateStr = `${year}-${month}-${day}`;
    }
    
    // Check if selected date is a working day
    const isSelectedDateWorkingDay = selectedDate ? workingDays.includes(getWeekday(selectedDate)) : false;
    
    // Get attendance records for the selected date
    const dateRecords: any[] = [];
    if (attendanceRecords && Array.isArray(attendanceRecords) && selectedDate) {
      dateRecords.push(...attendanceRecords.filter(record => {
        // Backend now returns dates as YYYY-MM-DD strings
        let recordDateStr = '';
        if (record.date) {
          if (typeof record.date === 'string') {
            // If it's already YYYY-MM-DD, use it directly
            // If it's ISO format, extract the date part
            recordDateStr = record.date.includes('T') ? record.date.split('T')[0] : record.date;
          } else {
            // Date object - parse in local timezone (shouldn't happen anymore, but keep for safety)
            const d = new Date(record.date);
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            recordDateStr = `${year}-${month}-${day}`;
          }
        }
        
        return recordDateStr === selectedDateStr;
      }));
    }

    // Create a map of employeeId -> attendance record
    const attendanceMap = new Map();
    dateRecords.forEach(record => {
      attendanceMap.set(record.employeeId, record);
    });

    // Create combined list: all employees with their attendance status
    const combinedRecords = employees.map(employee => {
      const attendanceRecord = attendanceMap.get(employee.id);
      
      if (attendanceRecord) {
        // Employee has attendance record
        return {
          id: attendanceRecord.id,
          employeeId: employee.id,
          employeeName: employee.name,
          employee: employee,
          date: attendanceRecord.date,
          checkIn: attendanceRecord.checkIn,
          checkOut: attendanceRecord.checkOut,
          status: attendanceRecord.status,
          hours: attendanceRecord.hours,
        };
      } else {
        // Employee has no attendance record
        // Only mark as absent if it's a working day
        if (isSelectedDateWorkingDay) {
        return {
          id: `absent-${employee.id}`,
          employeeId: employee.id,
          employeeName: employee.name,
          employee: employee,
          date: selectedDateStr,
          checkIn: null,
          checkOut: null,
          status: 'ABSENT' as const,
          hours: null,
        };
        } else {
          // Non-working day - don't show as absent, exclude from list or show as day off
          return null;
        }
      }
    }).filter(record => record !== null); // Filter out null records (non-working days with no attendance)

    // Filter by search query if provided
    let filteredBySearch = combinedRecords;
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filteredBySearch = combinedRecords.filter(record => {
        const name = record.employeeName?.toLowerCase() || '';
        const email = record.employee?.email?.toLowerCase() || '';
        const department = record.employee?.department?.name?.toLowerCase() || '';
        const position = record.employee?.position?.toLowerCase() || '';
        
        return name.includes(query) || 
               email.includes(query) || 
               department.includes(query) ||
               position.includes(query);
      });
    }

    // Calculate stats from filtered records
    const statsResult = {
      present: filteredBySearch.filter(r => r.status === 'PRESENT').length,
      working: filteredBySearch.filter(r => r.status === 'PRESENT' && !r.checkOut).length,
      onLeave: filteredBySearch.filter(r => r.status === 'ON_LEAVE').length,
      onVacation: filteredBySearch.filter(r => r.status === 'ON_VACATION').length,
      absent: filteredBySearch.filter(r => r.status === 'ABSENT').length,
    };

    return { filteredRecords: filteredBySearch, stats: statsResult };
  }, [attendanceRecords, employees, selectedDate, searchQuery, workingDays]);

  const isLoading = isLoadingAttendance || isLoadingEmployees;

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "PRESENT":
        return <CheckCircle2 className="h-4 w-4 text-secondary" />;
      case "LATE":
        return <Clock className="h-4 w-4 text-primary" />;
      case "ON_LEAVE":
        return <AlertCircle className="h-4 w-4 text-muted-foreground" />;
      case "ON_VACATION":
        return <Sun className="h-4 w-4 text-yellow-500" />;
      case "ABSENT":
        return <XCircle className="h-4 w-4 text-destructive" />;
      default:
        return null;
    }
  };

  const getStatusVariant = (status: string) => {
    switch (status) {
      case "PRESENT":
        return "default";
      case "LATE":
        return "secondary";
      case "ON_LEAVE":
        return "outline";
      case "ON_VACATION":
        return "secondary";
      case "ABSENT":
        return "destructive";
      default:
        return "outline";
    }
  };

  const formatTime = (dateStr: string | undefined) => {
    if (!dateStr) return "-";
    try {
      return format(new Date(dateStr), "HH:mm");
    } catch {
      return "-";
    }
  };

  const statusLabels: Record<string, string> = {
    PRESENT: t('attendance.present'),
    LATE: t('attendance.late'),
    ON_LEAVE: t('attendance.onLeave'),
    ON_VACATION: t('attendance.onVacation'),
    ABSENT: t('attendance.absent'),
  };

  const handleManualAction = async (type: 'check-in' | 'check-out', employeeIds: string[], date: Date, time?: string) => {
    if (employeeIds.length === 0) {
      toast.error(t('attendance.selectEmployee'));
      return;
    }

    setIsProcessingManualAction(true);
    try {
      const dateStr = format(date, 'yyyy-MM-dd');
      let successCount = 0;
      let errorCount = 0;

      for (const employeeId of employeeIds) {
        try {
          if (type === 'check-in') {
            // Combine date and time for check-in
            let checkInTime: string | undefined;
            if (time) {
              const [hours, minutes] = time.split(':');
              const checkInDateTime = new Date(date);
              checkInDateTime.setHours(parseInt(hours), parseInt(minutes), 0, 0);
              checkInTime = checkInDateTime.toISOString();
            }
            
            // If check-out time is also provided, create both check-in and check-out
            let checkOutTime: string | undefined;
            if (manualCheckOutTime) {
              const [hours, minutes] = manualCheckOutTime.split(':');
              const checkOutDateTime = new Date(date);
              checkOutDateTime.setHours(parseInt(hours), parseInt(minutes), 0, 0);
              checkOutTime = checkOutDateTime.toISOString();
            }
            
            await attendanceApi.checkIn({
              employeeId,
              date: dateStr,
              checkInTime,
            });
            
            // If check-out time was provided, also set check-out
            if (checkOutTime) {
              await attendanceApi.checkOut({
                employeeId,
                date: dateStr,
                checkOutTime,
              });
            }
            successCount++;
          } else {
            // Combine date and time for check-out
            let checkOutTime: string | undefined;
            if (time) {
              const [hours, minutes] = time.split(':');
              const checkOutDateTime = new Date(date);
              checkOutDateTime.setHours(parseInt(hours), parseInt(minutes), 0, 0);
              checkOutTime = checkOutDateTime.toISOString();
            }
            
            await attendanceApi.checkOut({
              employeeId,
              date: dateStr,
              checkOutTime,
            });
            successCount++;
          }
        } catch (error: any) {
          console.error(`Error processing employee ${employeeId}:`, error);
          errorCount++;
        }
      }

      if (successCount > 0) {
        if (type === 'check-in' && manualCheckOutTime) {
          toast.success(t('attendance.successfullyUpdated', { count: successCount }));
        } else {
          toast.success(type === 'check-in' 
            ? t('attendance.successfullyCheckedIn', { count: successCount })
            : t('attendance.successfullyCheckedOut', { count: successCount }));
        }
      }
      if (errorCount > 0) {
        toast.error(t('attendance.failedToProcess', { count: errorCount }));
      }
      
      setIsManualActionDialogOpen(false);
      setSelectedEmployeeIds([]);
      setManualActionDate(new Date());
      setManualCheckInTime('');
      setManualCheckOutTime('');
      refetch(); // Refresh attendance data
    } catch (error: any) {
      console.error('Manual action error:', error);
      toast.error(error.message || t('attendance.failedToCheckInOut', { type: type === 'check-in' ? 'check in' : 'check out' }));
    } finally {
      setIsProcessingManualAction(false);
    }
  };

  const openManualActionDialog = (type: 'check-in' | 'check-out', employeeId?: string, existingRecord?: any) => {
    setManualActionType(type);
    if (employeeId) {
      setSelectedEmployeeIds([employeeId]);
    } else {
      setSelectedEmployeeIds([]);
    }
    
    // If editing an existing record, use its date and times
    if (existingRecord) {
      const recordDate = existingRecord.date ? new Date(existingRecord.date) : (selectedDate || new Date());
      setManualActionDate(recordDate);
      
      if (existingRecord.checkIn) {
        const checkInDate = new Date(existingRecord.checkIn);
        const checkInTimeStr = `${String(checkInDate.getHours()).padStart(2, '0')}:${String(checkInDate.getMinutes()).padStart(2, '0')}`;
        setManualCheckInTime(checkInTimeStr);
      } else {
        const now = new Date();
        const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        setManualCheckInTime(timeStr);
      }
      
      if (existingRecord.checkOut) {
        const checkOutDate = new Date(existingRecord.checkOut);
        const checkOutTimeStr = `${String(checkOutDate.getHours()).padStart(2, '0')}:${String(checkOutDate.getMinutes()).padStart(2, '0')}`;
        setManualCheckOutTime(checkOutTimeStr);
      } else {
        const now = new Date();
        const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        setManualCheckOutTime(timeStr);
      }
    } else {
      setManualActionDate(selectedDate || new Date());
      // Set default time to current time
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      if (type === 'check-in') {
        setManualCheckInTime(timeStr);
      } else {
        setManualCheckOutTime(timeStr);
      }
    }
    setIsManualActionDialogOpen(true);
  };

  const toggleEmployeeSelection = (employeeId: string) => {
    setSelectedEmployeeIds(prev => {
      if (prev.includes(employeeId)) {
        return prev.filter(id => id !== employeeId);
      } else {
        return [...prev, employeeId];
      }
    });
  };

  const toggleOnLeaveEmployeeSelection = (employeeId: string) => {
    setOnLeaveEmployeeIds(prev => {
      if (prev.includes(employeeId)) {
        return prev.filter(id => id !== employeeId);
      } else {
        return [...prev, employeeId];
      }
    });
  };

  const handleSelectAllEmployees = () => {
    if (selectedEmployeeIds.length === employees.length) {
      setSelectedEmployeeIds([]);
    } else {
      setSelectedEmployeeIds(employees.map((emp: any) => emp.id));
    }
  };

  const handleSelectAllOnLeave = () => {
    if (onLeaveEmployeeIds.length === employees.length) {
      setOnLeaveEmployeeIds([]);
    } else {
      setOnLeaveEmployeeIds(employees.map((emp: any) => emp.id));
    }
  };

  const handleExport = async () => {
    if (!exportStartDate || !exportEndDate) {
      toast.error(t('attendance.pleaseSelectBothDates'));
      return;
    }

    if (exportStartDate > exportEndDate) {
      toast.error(t('attendance.startDateMustBeBefore'));
      return;
    }

    setIsExporting(true);

    try {
      // Fetch attendance records for the selected date range
      const startDateStr = format(exportStartDate, 'yyyy-MM-dd');
      const endDateStr = format(exportEndDate, 'yyyy-MM-dd');

      const records = await attendanceApi.getRecords({
        startDate: startDateStr,
        endDate: endDateStr,
      });

      // Fetch all employees to get their details
      const allEmployees = employeesData?.employees || [];

      // Create employee map for quick lookup
      const employeeMap = new Map(allEmployees.map((emp: any) => [emp.id, emp]));
      
      // Create attendance records map by employeeId and date for quick lookup
      const attendanceMap = new Map<string, Map<string, any>>();
      records.forEach((record: any) => {
        // Parse date carefully to avoid timezone issues
        let recordDate = '';
        if (record.date) {
          // If date is already a string in YYYY-MM-DD format, use it directly
          if (typeof record.date === 'string') {
            recordDate = record.date.split('T')[0]; // Get just the date part before T
          } else {
            // If it's a Date object, parse it in local timezone to avoid day shift
            const d = new Date(record.date);
            // Use local date components to avoid timezone conversion
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            recordDate = `${year}-${month}-${day}`;
          }
        }
        if (!attendanceMap.has(record.employeeId)) {
          attendanceMap.set(record.employeeId, new Map());
        }
        attendanceMap.get(record.employeeId)!.set(recordDate, record);
      });

      // Generate all dates in the range (as strings to avoid timezone issues)
      const datesInRange: string[] = [];
      const start = new Date(exportStartDate);
      start.setHours(0, 0, 0, 0); // Ensure midnight local time
      const end = new Date(exportEndDate);
      end.setHours(23, 59, 59, 999); // End of day
      
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        // Format as YYYY-MM-DD string to avoid timezone conversion issues
        const dateStr = format(d, 'yyyy-MM-dd');
        datesInRange.push(dateStr);
      }

      // Get company name
      const companyName = organizationSettings?.name || 'Company';

      // App colors (from CSS variables)
      // Primary: hsl(218 100% 25%) = #003366 (Oxford blue)
      // Secondary: hsl(218 60% 40%) = #4A7BC8
      const primaryColor = '003366';
      const primaryColorRgb = { r: 0, g: 51, b: 102 };
      const secondaryColorRgb = { r: 74, g: 123, b: 200 };
      const whiteColorRgb = { r: 255, g: 255, b: 255 };
      const mutedColorRgb = { r: 245, g: 247, b: 250 }; // hsl(210 20% 96%)

      // Create workbook
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Attendance Records');

      // Load and add logo
      try {
        const logoResponse = await fetch('/hrimlogo1.png');
        if (logoResponse.ok) {
          const logoBuffer = await logoResponse.arrayBuffer();
          // Convert ArrayBuffer to Uint8Array for ExcelJS
          const buffer = new Uint8Array(logoBuffer);
          const logoId = workbook.addImage({
            buffer: buffer as any,
            extension: 'png',
          });
          
          // Add logo to worksheet (row 1, column 1) with preserved aspect
          const logoSize = { width: 140, height: 40 }; // wide logo fits header row
          worksheet.addImage(logoId, {
            tl: { col: 0, row: 0 },
            ext: logoSize,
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
      // Merge cells for company name (B1 to I1)
      worksheet.mergeCells('B1:I1');

      // Add report title (row 2)
      const titleRow = worksheet.getRow(2);
      titleRow.height = 25;
      const titleCell = worksheet.getCell('B2');
      titleCell.value = `${t('attendance.attendanceReport')}: ${format(exportStartDate, 'd MMMM yyyy')} - ${format(exportEndDate, 'd MMMM yyyy')}`;
      titleCell.font = { 
        name: 'Inter', 
        size: 14, 
        color: { argb: 'FF666666' } 
      };
      titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
      // Merge cells for title
      worksheet.mergeCells('B2:I2');

      // Add empty row for spacing
      worksheet.getRow(3).height = 10;

      // Prepare headers
      const headers = [
        t('employees.employeeName'),
        t('common.email'),
        t('employees.department'),
        t('employees.position'),
        t('common.date'),
        t('attendance.checkIn'),
        t('attendance.checkOut'),
        t('attendance.hours'),
        t('common.status'),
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

      // Prepare data rows - include ALL employees for each date in range
      const dataRows: any[] = [];
      
      // Get working days from organization settings (default to Mon-Fri if not set)
      const workingDays = organizationSettings?.workingDays || [1, 2, 3, 4, 5];
      
      // Helper function to get weekday number (1=Monday, 7=Sunday) using ISO 8601
      const getWeekday = (date: Date): number => {
        const day = date.getDay(); // 0=Sunday, 1=Monday, ..., 6=Saturday
        return day === 0 ? 7 : day; // Convert to ISO 8601: 1=Monday, 7=Sunday
      };
      
      // For each date in the range, create a row for each employee
      datesInRange.forEach(dateStr => {
        // Parse the date string to check if it's a working day
        const dateObj = new Date(dateStr + 'T00:00:00');
        const isWorkingDay = workingDays.includes(getWeekday(dateObj));
        
        // Skip non-working days entirely - don't include them in the export
        if (!isWorkingDay) {
          return;
        }
        
        allEmployees.forEach((employee: any) => {
          const employeeRecords = attendanceMap.get(employee.id);
          const record = employeeRecords?.get(dateStr);
          
          if (record) {
            // Employee has attendance record for this date
            // Format times as HH:mm only (no date, no seconds)
            let checkInTime = 'N/A';
            if (record.checkIn) {
              const checkInDate = new Date(record.checkIn);
              checkInTime = format(checkInDate, 'HH:mm');
            }
            
            let checkOutTime = 'N/A';
            if (record.checkOut) {
              const checkOutDate = new Date(record.checkOut);
              checkOutTime = format(checkOutDate, 'HH:mm');
            }
            
            // Determine status - use record status, default to PRESENT if not set
            const recordStatus = record.status || 'PRESENT';
            const isOnLeave = recordStatus === 'ON_LEAVE';
            
            // Format date as dd/MM/yyyy for display
            const displayDate = dateStr.split('-').reverse().join('/'); // Convert yyyy-MM-dd to dd/MM/yyyy
            
            dataRows.push({
              row: [
                employee.name || 'Unknown',
                employee.email || '',
                employee.department?.name || '',
                employee.position || '',
                displayDate,
                checkInTime,
                checkOutTime,
                record.hours ? `${record.hours}h` : 'N/A',
                statusLabels[recordStatus] || recordStatus || 'N/A',
              ],
              status: recordStatus,
              isAbsent: false,
              isOnLeave: isOnLeave,
              employeeName: employee.name || 'Unknown', // For sorting
            });
          } else {
            // Employee is absent for this date (no record at all, and it's a working day)
            // Format date as dd/MM/yyyy for display
            const displayDate = dateStr.split('-').reverse().join('/'); // Convert yyyy-MM-dd to dd/MM/yyyy
            
            dataRows.push({
              row: [
                employee.name || 'Unknown',
                employee.email || '',
                employee.department?.name || '',
                employee.position || '',
                displayDate,
                'N/A',
                'N/A',
                'N/A',
                'Absent',
              ],
              status: 'ABSENT',
              isAbsent: true,
              isOnLeave: false,
              employeeName: employee.name || 'Unknown', // For sorting
            });
          }
        });
      });

      // If no employees, add a message row
      if (dataRows.length === 0) {
        dataRows.push({
          row: ['No employees found', '', '', '', '', '', '', '', ''],
          status: '',
          isAbsent: false,
          isOnLeave: false,
          employeeName: '',
        });
      }

      // Sort rows by employee name, then by date
      dataRows.sort((a, b) => {
        // First sort by employee name
        const nameCompare = (a.employeeName || '').localeCompare(b.employeeName || '');
        if (nameCompare !== 0) return nameCompare;
        
        // Then sort by date (5th column, index 4)
        const dateA = a.row[4] || '';
        const dateB = b.row[4] || '';
        return dateA.localeCompare(dateB);
      });

      // Add data rows with alternating colors, red for absent
      dataRows.forEach((dataRow, rowIndex) => {
        const excelRow = worksheet.getRow(5 + rowIndex);
        excelRow.height = 20;
        
        dataRow.row.forEach((cellValue: any, colIndex: number) => {
          const cell = excelRow.getCell(colIndex + 1);
          cell.value = cellValue;
          cell.font = { 
            name: 'Inter', 
            size: 10,
            color: { argb: dataRow.isAbsent ? 'FFFFFFFF' : 'FF333333' } // White text for red rows
          };
          cell.alignment = { 
            vertical: 'middle', 
            horizontal: colIndex === 0 ? 'left' : 'center',
            wrapText: true 
          };
          
          // Red background for absent rows, yellow/orange for on leave, alternating colors for others
          if (dataRow.isAbsent) {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFFF0000' }, // Red for absent
            };
          } else if (dataRow.isOnLeave) {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFFFFF99' }, // Light yellow for on leave
            };
            cell.font = {
              name: 'Inter',
              size: 10,
              color: { argb: 'FF333333' }, // Dark text for yellow background
            };
          } else {
            const isEvenRow = rowIndex % 2 === 0;
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: isEvenRow ? 'FFFFFFFF' : 'FFF5F7FA' }, // white or light gray
            };
          }
          
          // Override font color if not already set for on leave
          if (!dataRow.isOnLeave && dataRow.isAbsent) {
            cell.font = { 
              name: 'Inter', 
              size: 10,
              color: { argb: 'FFFFFFFF' } // White text for red rows
            };
          } else if (!dataRow.isOnLeave && !dataRow.isAbsent) {
            cell.font = { 
              name: 'Inter', 
              size: 10,
              color: { argb: 'FF333333' }
            };
          }
          
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
            left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
            bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
            right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
          };
        });
      });

      // Set column widths
      // Note: Column widths are in character units (1 unit ≈ 7 pixels)
      // Column A (logo column) width of 20 ≈ 140 pixels
      worksheet.columns = [
        { width: 20 }, // Employee Name (logo in this column)
        { width: 25 }, // Email
        { width: 15 }, // Department
        { width: 20 }, // Position
        { width: 12 }, // Date
        { width: 20 }, // Check In
        { width: 20 }, // Check Out
        { width: 12 }, // Hours Worked
        { width: 12 }, // Status
      ];

      // Generate Excel file
      const fileName = `attendance_${startDateStr}_to_${endDateStr}.xlsx`;
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      window.URL.revokeObjectURL(url);

      const totalRows = dataRows.length;
      const absentCount = dataRows.filter(r => r.isAbsent).length;
      toast.success(t('attendance.exportedSuccessfully', { rows: totalRows, absent: absentCount }));
      setIsExportDialogOpen(false);
    } catch (error: any) {
      console.error('Export error:', error);
      toast.error(error.message || t('attendance.failedToExport'));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <h2 className="text-3xl font-bold tracking-tight">
            {t('attendance.title')}
          </h2>
          <p className="text-muted-foreground">
            {t('attendance.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-muted/50 rounded-md border text-sm">
            <span className="text-muted-foreground text-xs hidden sm:inline">Clock App:</span>
            <span className="font-mono text-xs max-w-[200px] truncate">{clockAppUrl}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleCopyUrl}
              className="h-6 w-6 p-0"
              aria-label="Copy URL"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-secondary" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </Button>
            <Link to="/clock" target="_blank" rel="noopener noreferrer">
              <Button variant="ghost" size="sm" className="h-6 w-6 p-0" aria-label="Open clock app">
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </Link>
        </div>
        <Button
          variant="outline"
          size="icon"
          onClick={() => refetch()}
          disabled={isLoading}
          className="shrink-0"
          aria-label="Refresh attendance data"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
        </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-5">
        <Card className="bg-gradient-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('attendance.present')}</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-secondary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.present}</div>
            <p className="text-xs text-muted-foreground">{t('attendance.employeesToday')}</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('attendance.working')}</CardTitle>
            <Clock className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.working}</div>
            <p className="text-xs text-muted-foreground">{t('attendance.currentlyActive')}</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('attendance.onLeave')}</CardTitle>
            <AlertCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.onLeave}</div>
            <p className="text-xs text-muted-foreground">{t('attendance.approvedLeave')}</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('attendance.onVacation')}</CardTitle>
            <AlertCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.onVacation}</div>
            <p className="text-xs text-muted-foreground">{t('attendance.onVacationShort')}</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('attendance.absent')}</CardTitle>
            <XCircle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.absent}</div>
            <p className="text-xs text-muted-foreground">{t('attendance.notPresent')}</p>
          </CardContent>
        </Card>
      </div>

      {/* Action Buttons Section */}
      <Card className="bg-gradient-card border-2">
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-wrap">
            <Button
              variant="default"
              size="default"
              onClick={() => setIsEmployeeAttendanceDialogOpen(true)}
              className="gap-2 flex-1 sm:flex-initial shadow-md hover:shadow-lg transition-shadow"
            >
              <UserPlus className="h-4 w-4" />
              <span className="hidden sm:inline">{t('attendance.viewEmployeeAttendance')}</span>
              <span className="sm:hidden">{t('attendance.viewAttendanceShort')}</span>
            </Button>
            {isAdmin && (
              <>
                <Button
                  variant="default"
                  size="default"
                  onClick={() => openManualActionDialog('check-in')}
                  className="gap-2 flex-1 sm:flex-initial bg-blue-600 hover:bg-blue-700 text-white shadow-md hover:shadow-lg transition-shadow"
                >
                  <Clock className="h-4 w-4" />
                  <span className="hidden sm:inline">{t('attendance.manualCheckInOut')}</span>
                  <span className="sm:hidden">{t('attendance.manualCheckShort')}</span>
                </Button>
                <Button
                  variant="default"
                  size="default"
                  onClick={() => setIsOnLeaveDialogOpen(true)}
                  className="gap-2 flex-1 sm:flex-initial bg-orange-600 hover:bg-orange-700 text-white shadow-md hover:shadow-lg transition-shadow"
                >
                  <Calendar className="h-4 w-4" />
                  <span className="hidden sm:inline">{t('attendance.markOnLeave')}</span>
                  <span className="sm:hidden">{t('attendance.onLeaveShort')}</span>
                </Button>
                <Button
                  variant="default"
                  size="default"
                  onClick={() => setIsOnVacationDialogOpen(true)}
                  className="gap-2 flex-1 sm:flex-initial bg-yellow-600 hover:bg-yellow-700 text-white shadow-md hover:shadow-lg transition-shadow"
                >
                  <Sun className="h-4 w-4" />
                  <span className="hidden sm:inline">{t('attendance.markOnVacation')}</span>
                  <span className="sm:hidden">{t('attendance.onVacationShort')}</span>
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2 bg-gradient-card">
          <CardHeader>
            <CardTitle>
              {t('attendance.attendanceFor')} {selectedDate ? format(selectedDate, 'd MMMM yyyy') : t('attendance.today')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {/* Search Bar */}
            <div className="mb-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder={t('attendance.searchPlaceholder')}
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
                    <XCircle className="h-4 w-4" />
                  </Button>
                )}
              </div>
              {searchQuery && (
                <p className="text-xs text-muted-foreground mt-2">
                  Showing {filteredRecords.length} of {employees.length} employees
                </p>
              )}
            </div>
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : error ? (
              <div className="text-sm text-destructive text-center py-8">
                <AlertCircle className="h-5 w-5 mx-auto mb-2" />
                Error loading attendance data. Please try refreshing.
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => refetch()} 
                  className="mt-4"
                >
                  Retry
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredRecords.length === 0 ? (
                  <div className="text-sm text-muted-foreground text-center py-8">
                    <p>Loading employees...</p>
                  </div>
                ) : (
                  filteredRecords.map((record) => (
                    <div
                      key={record.id}
                      className="flex items-center justify-between p-3 border rounded-lg"
                    >
                      <div className="flex items-center gap-3">
                        {getStatusIcon(record.status)}
                        <div>
                          <h4 className="font-semibold">{record.employeeName}</h4>
                          <p className="text-sm text-muted-foreground">
                            {record.checkIn && <>In: {formatTime(record.checkIn)}</>}
                            {record.checkOut && <> • Out: {formatTime(record.checkOut)}</>}
                            {!record.checkIn && !record.checkOut && "No check-in/out"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right hidden sm:block">
                          <div className="text-sm font-medium">
                            {record.hours ? `${record.hours}h` : "-"}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            hours
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {isAdmin && (
                            <div className="flex items-center gap-1">
                              {!record.checkIn && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openManualActionDialog('check-in', record.employeeId)}
                                  className="h-7 px-2 text-xs"
                                  title="Manual Check In"
                                >
                                  <UserPlus className="h-3 w-3" />
                                </Button>
                              )}
                              {record.checkIn && !record.checkOut && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openManualActionDialog('check-out', record.employeeId)}
                                  className="h-7 px-2 text-xs"
                                  title="Manual Check Out"
                                >
                                  <LogOut className="h-3 w-3" />
                                </Button>
                              )}
                              {record.checkIn && record.checkOut && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openManualActionDialog('check-in', record.employeeId, record)}
                                  className="h-7 px-2 text-xs"
                                  title="Edit Attendance"
                                >
                                  <Pencil className="h-3 w-3" />
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setAuditRecordId(record.id)}
                                className="h-7 px-2 text-xs"
                                title={t('attendance.audit.title')}
                              >
                                <History className="h-3 w-3" />
                              </Button>
                              {(record.checkIn || record.checkOut || record.status === 'ON_LEAVE') && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setDeleteRecordId(record.id);
                                    setIsDeleteDialogOpen(true);
                                  }}
                                  className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                                  title="Delete Record & Mark as Absent"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              )}
                            </div>
                          )}
                        <Badge variant={getStatusVariant(record.status)}>
                          {statusLabels[record.status] || record.status}
                        </Badge>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="bg-gradient-card">
          <CardHeader>
            <CardTitle>Calendar</CardTitle>
          </CardHeader>
          <CardContent>
            <CalendarComponent
              mode="single"
              selected={selectedDate}
              onSelect={setSelectedDate}
              className="rounded-md border"
              disabled={disableNonWorkingDays}
            />
            <div className="mt-4 space-y-2">
              <Button className="w-full" variant="outline" onClick={() => navigate('/attendance/monthly-report')}>
                {t('attendance.viewMonthlyReport')}
              </Button>
              <Button
                className="w-full"
                onClick={() => setIsExportDialogOpen(true)}
                disabled={!canExport}
                title={canExport ? undefined : t('common.noExportPermission')}
              >
                <Download className="h-4 w-4 mr-2" />
                {t('attendance.exportData')}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
      {/* Attendance change history — answers "who changed my check-in time?" */}
      <Dialog open={!!auditRecordId} onOpenChange={(open) => !open && setAuditRecordId(null)}>
        <DialogContent className="sm:max-w-[640px]">
          <DialogHeader>
            <DialogTitle>{t('attendance.audit.title')}</DialogTitle>
            <DialogDescription>{t('attendance.audit.description')}</DialogDescription>
          </DialogHeader>

          <div className="max-h-[420px] overflow-y-auto space-y-3">
            {auditLoading && (
              <div className="flex items-center justify-center py-8 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                {t('common.loading')}
              </div>
            )}

            {!auditLoading && !auditData?.entries?.length && (
              <p className="text-sm text-muted-foreground py-6 text-center">
                {t('attendance.audit.empty')}
              </p>
            )}

            {!auditLoading && auditData?.entries?.map((entry) => {
              const changed = (field: 'checkIn' | 'checkOut' | 'status') =>
                (entry.before?.[field] ?? null) !== (entry.after?.[field] ?? null);
              const time = (v: string | null | undefined) =>
                v ? format(new Date(v), 'HH:mm:ss') : t('attendance.audit.none');

              return (
                <div key={entry.id} className="rounded-md border p-3 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium">
                        {t(`attendance.audit.action.${entry.action}`)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {entry.actorName}
                        {' · '}
                        {t(`attendance.audit.actor.${entry.actorType}`)}
                      </p>
                    </div>
                    <p className="text-xs text-muted-foreground whitespace-nowrap">
                      {format(new Date(entry.createdAt), 'dd MMM yyyy HH:mm')}
                    </p>
                  </div>

                  {/* Only show fields that actually changed. */}
                  <div className="space-y-1">
                    {(['checkIn', 'checkOut', 'status'] as const).filter(changed).map((field) => (
                      <div key={field} className="flex items-center gap-2 text-xs">
                        <span className="text-muted-foreground w-20 shrink-0">
                          {t(`attendance.audit.field.${field}`)}
                        </span>
                        <span className="line-through text-muted-foreground">
                          {field === 'status'
                            ? entry.before?.status ?? t('attendance.audit.none')
                            : time(entry.before?.[field])}
                        </span>
                        <span className="text-muted-foreground">→</span>
                        <span className="font-medium">
                          {field === 'status'
                            ? entry.after?.status ?? t('attendance.audit.none')
                            : time(entry.after?.[field])}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAuditRecordId(null)}>
              {t('common.close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* Export Dialog */}
      <Dialog open={isExportDialogOpen} onOpenChange={setIsExportDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{t('attendance.exportData')}</DialogTitle>
            <DialogDescription>
              {t('attendance.selectDateRange')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="start-date">{t('attendance.startDate')}</Label>
                <Input
                  id="start-date"
                  type="date"
                  value={exportStartDate ? format(exportStartDate, 'yyyy-MM-dd') : ''}
                  onChange={(e) => {
                    const date = e.target.value ? new Date(e.target.value) : undefined;
                    setExportStartDate(date);
                  }}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="end-date">{t('attendance.endDate')}</Label>
                <Input
                  id="end-date"
                  type="date"
                  value={exportEndDate ? format(exportEndDate, 'yyyy-MM-dd') : ''}
                  onChange={(e) => {
                    const date = e.target.value ? new Date(e.target.value) : undefined;
                    setExportEndDate(date);
                  }}
                  required
                />
              </div>
            </div>
            {exportStartDate && exportEndDate && (
              <div className="text-sm text-muted-foreground p-3 bg-muted/50 rounded-md">
                <p>{t('attendance.exportingRecordsFrom')} <strong>{format(exportStartDate, 'd MMMM yyyy')}</strong> {t('attendance.to')} <strong>{format(exportEndDate, 'd MMMM yyyy')}</strong></p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsExportDialogOpen(false)}
              disabled={isExporting}
            >
              {t('common.cancel')}
            </Button>
            <Button
              onClick={handleExport}
              disabled={isExporting || !exportStartDate || !exportEndDate}
            >
              {isExporting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {t('common.loading')}
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  {t('attendance.exportToExcel')}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mark On Vacation Dialog */}
      <Dialog open={isOnVacationDialogOpen} onOpenChange={setIsOnVacationDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{t('attendance.markOnVacation')}</DialogTitle>
            <DialogDescription>
              {t('attendance.markOnVacation')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>{t('attendance.selectEmployees')}</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-between"
                  >
                    {onVacationEmployeeIds.length === 0
                      ? t('attendance.selectEmployee')
                      : `${onVacationEmployeeIds.length} ${t('employees.title', { count: onVacationEmployeeIds.length })} ${t('common.selected', { defaultValue: 'selected' })}`}
                    <ChevronDown className="ml-2 h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[400px] p-0" align="start">
                  <div className="max-h-[300px] overflow-y-auto p-2">
                    {employees.length === 0 ? (
                      <p className="text-sm text-muted-foreground p-2">{t('attendance.noEmployeesAvailable')}</p>
                    ) : (
                      <div className="space-y-2">
                        {employees.map((emp: any) => (
                          <div key={emp.id} className="flex items-center space-x-2 p-1 hover:bg-muted/50 rounded">
                            <Checkbox
                              id={`onvacation-emp-${emp.id}`}
                              checked={onVacationEmployeeIds.includes(emp.id)}
                              onCheckedChange={() => {
                                setOnVacationEmployeeIds(prev => prev.includes(emp.id) ? prev.filter(id => id !== emp.id) : [...prev, emp.id]);
                              }}
                            />
                            <Label
                              htmlFor={`onvacation-emp-${emp.id}`}
                              className="text-sm font-normal cursor-pointer flex-1"
                            >
                              {emp.name} ({emp.email})
                            </Label>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="onvacation-start-date">{t('attendance.startDate')}</Label>
                <Input
                  id="onvacation-start-date"
                  type="date"
                  value={onVacationStartDate ? format(onVacationStartDate, 'yyyy-MM-dd') : ''}
                  onChange={(e) => {
                    const date = e.target.value ? new Date(e.target.value) : undefined;
                    setOnVacationStartDate(date);
                  }}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="onvacation-end-date">{t('attendance.endDate')}</Label>
                <Input
                  id="onvacation-end-date"
                  type="date"
                  value={onVacationEndDate ? format(onVacationEndDate, 'yyyy-MM-dd') : ''}
                  onChange={(e) => {
                    const date = e.target.value ? new Date(e.target.value) : undefined;
                    setOnVacationEndDate(date);
                  }}
                  required
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setIsOnVacationDialogOpen(false);
                setOnVacationEmployeeIds([]);
                setOnVacationStartDate(new Date());
                setOnVacationEndDate(new Date());
              }}
              disabled={isProcessingOnVacation}
            >
              {t('common.cancel')}
            </Button>
            <Button
              onClick={async () => {
                if (onVacationEmployeeIds.length === 0 || !onVacationStartDate || !onVacationEndDate) {
                  toast.error(t('attendance.pleaseSelectAtLeastOne'));
                  return;
                }

                if (onVacationStartDate > onVacationEndDate) {
                  toast.error(t('attendance.startDateMustBeBefore'));
                  return;
                }

                setIsProcessingOnVacation(true);
                try {
                  const startDateStr = format(onVacationStartDate, 'yyyy-MM-dd');
                  const endDateStr = format(onVacationEndDate, 'yyyy-MM-dd');

                  let successCount = 0;
                  let errorCount = 0;

                  for (const employeeId of onVacationEmployeeIds) {
                    try {
                      await attendanceApi.markOnVacation({
                        employeeId,
                        startDate: startDateStr,
                        endDate: endDateStr,
                      });
                      successCount++;
                    } catch (error: any) {
                      console.error(`Error marking employee ${employeeId} on vacation:`, error);
                      // Log detailed error information
                      const errorMessage = error?.message || 'Unknown error';
                      const errorStatus = error?.status;
                      const errorDetails = error?.errors;
                      console.error('Error details:', {
                        message: errorMessage,
                        status: errorStatus,
                        errors: errorDetails,
                        fullError: error,
                      });
                      errorCount++;
                    }
                  }

                  if (successCount > 0) {
                    toast.success(t('attendance.markedOnVacation', { count: successCount }));
                  }
                  if (errorCount > 0) {
                    toast.error(t('attendance.failedToMarkOnVacation', { count: errorCount }));
                  }

                  setIsOnVacationDialogOpen(false);
                  setOnVacationEmployeeIds([]);
                  setOnVacationStartDate(new Date());
                  setOnVacationEndDate(new Date());
                  refetch();
                } finally {
                  setIsProcessingOnVacation(false);
                }
              }}
              disabled={
                isProcessingOnVacation || 
                onVacationEmployeeIds.length === 0 || 
                !onVacationStartDate || 
                !onVacationEndDate ||
                (onVacationStartDate && onVacationEndDate && onVacationStartDate > onVacationEndDate)
              }
            >
              {isProcessingOnVacation ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Sun className="h-4 w-4 mr-2" />
                  {t('attendance.markOnVacation')}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Manual Check-In/Out Dialog */}
      <Dialog open={isManualActionDialogOpen} onOpenChange={setIsManualActionDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>
              {manualCheckInTime && manualCheckOutTime ? t('attendance.edit') : t('attendance.manual')} {manualActionType === 'check-in' ? t('attendance.checkIn') : t('attendance.checkOut')}
            </DialogTitle>
            <DialogDescription>
              {manualCheckInTime && manualCheckOutTime
                ? 'Edit employee attendance times for the selected date'
                : manualActionType === 'check-in' 
                  ? 'Manually check in an employee for the selected date'
                  : 'Manually check out an employee for the selected date'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>{t('attendance.selectEmployees')}</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-between"
                  >
                    {selectedEmployeeIds.length === 0
                      ? t('attendance.selectEmployeesPlaceholder')
                      : `${selectedEmployeeIds.length} ${t('attendance.employeesSelected')}`}
                    <ChevronDown className="ml-2 h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[400px] p-0" align="start">
                  <div className="p-3 border-b">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="select-all-manual"
                        checked={selectedEmployeeIds.length === employees.length && employees.length > 0}
                        onCheckedChange={handleSelectAllEmployees}
                      />
                      <Label
                        htmlFor="select-all-manual"
                        className="text-sm font-medium cursor-pointer"
                      >
                        {t('attendance.selectAll')}
                      </Label>
                    </div>
                  </div>
                  <div className="max-h-[300px] overflow-y-auto p-2">
                    {employees.length === 0 ? (
                      <p className="text-sm text-muted-foreground p-2">{t('attendance.noEmployeesAvailable')}</p>
                    ) : (
                      <div className="space-y-2">
                        {employees.map((emp: any) => (
                          <div key={emp.id} className="flex items-center space-x-2 p-1 hover:bg-muted/50 rounded">
                            <Checkbox
                              id={`manual-emp-${emp.id}`}
                              checked={selectedEmployeeIds.includes(emp.id)}
                              onCheckedChange={() => toggleEmployeeSelection(emp.id)}
                            />
                            <Label
                              htmlFor={`manual-emp-${emp.id}`}
                              className="text-sm font-normal cursor-pointer flex-1"
                            >
                              {emp.name} ({emp.email})
                            </Label>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-date">{t('common.date')}</Label>
              <Input
                id="manual-date"
                type="date"
                value={manualActionDate ? format(manualActionDate, 'yyyy-MM-dd') : ''}
                onChange={(e) => {
                  const date = e.target.value ? new Date(e.target.value) : undefined;
                  if (date && !isWorkingDay(date, workingDays)) {
                    toast.error(t('attendance.cannotSelectNonWorkingDay', { defaultValue: 'Cannot select a non-working day' }));
                    return;
                  }
                  setManualActionDate(date);
                }}
                required
              />
            </div>
            {manualActionType === 'check-in' && (
              <>
                <div className="space-y-2">
                  <Label>{t('attendance.checkInTime')}</Label>
                  <div className="flex items-center gap-2">
                    <Select
                      value={manualCheckInTime ? manualCheckInTime.split(':')[0] || '' : ''}
                      onValueChange={(hour) => {
                        const minutes = manualCheckInTime ? (manualCheckInTime.split(':')[1] || '00') : '00';
                        setManualCheckInTime(`${hour}:${minutes}`);
                      }}
                    >
                      <SelectTrigger className="w-[100px]">
                        <SelectValue placeholder="HH" />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map((hour) => (
                          <SelectItem key={hour} value={hour}>
                            {hour}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <span className="text-lg font-semibold">:</span>
                    <Select
                      value={manualCheckInTime ? manualCheckInTime.split(':')[1] || '' : ''}
                      onValueChange={(minute) => {
                        const hours = manualCheckInTime ? (manualCheckInTime.split(':')[0] || '00') : '00';
                        setManualCheckInTime(`${hours}:${minute}`);
                      }}
                    >
                      <SelectTrigger className="w-[100px]">
                        <SelectValue placeholder="mm" />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0')).map((minute) => (
                          <SelectItem key={minute} value={minute}>
                            {minute}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t('attendance.format24Hour')}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>{t('attendance.checkOutTime')}</Label>
                  <div className="flex items-center gap-2">
                    <Select
                      value={manualCheckOutTime ? manualCheckOutTime.split(':')[0] || '' : ''}
                      onValueChange={(hour) => {
                        const minutes = manualCheckOutTime ? (manualCheckOutTime.split(':')[1] || '00') : '00';
                        setManualCheckOutTime(`${hour}:${minutes}`);
                      }}
                    >
                      <SelectTrigger className="w-[100px]">
                        <SelectValue placeholder="HH" />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map((hour) => (
                          <SelectItem key={hour} value={hour}>
                            {hour}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <span className="text-lg font-semibold">:</span>
                    <Select
                      value={manualCheckOutTime ? manualCheckOutTime.split(':')[1] || '' : ''}
                      onValueChange={(minute) => {
                        const hours = manualCheckOutTime ? (manualCheckOutTime.split(':')[0] || '00') : '00';
                        setManualCheckOutTime(`${hours}:${minute}`);
                      }}
                    >
                      <SelectTrigger className="w-[100px]">
                        <SelectValue placeholder="mm" />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0')).map((minute) => (
                          <SelectItem key={minute} value={minute}>
                            {minute}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t('attendance.youCanSet')}
                  </p>
                </div>
              </>
            )}
            {manualActionType === 'check-out' && (
              <div className="space-y-2">
                <Label>{t('attendance.checkOutTimeRequired')}</Label>
                <div className="flex items-center gap-2">
                  <Select
                    value={manualCheckOutTime ? manualCheckOutTime.split(':')[0] || '' : ''}
                    onValueChange={(hour) => {
                      const minutes = manualCheckOutTime ? (manualCheckOutTime.split(':')[1] || '00') : '00';
                      setManualCheckOutTime(`${hour}:${minutes}`);
                    }}
                  >
                    <SelectTrigger className="w-[100px]">
                      <SelectValue placeholder="HH" />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map((hour) => (
                        <SelectItem key={hour} value={hour}>
                          {hour}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <span className="text-lg font-semibold">:</span>
                  <Select
                    value={manualCheckOutTime ? manualCheckOutTime.split(':')[1] || '' : ''}
                    onValueChange={(minute) => {
                      const hours = manualCheckOutTime ? (manualCheckOutTime.split(':')[0] || '00') : '00';
                      setManualCheckOutTime(`${hours}:${minute}`);
                    }}
                  >
                    <SelectTrigger className="w-[100px]">
                      <SelectValue placeholder="mm" />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0')).map((minute) => (
                        <SelectItem key={minute} value={minute}>
                          {minute}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <p className="text-xs text-muted-foreground">
                  24-hour format (00:00 - 23:59)
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setIsManualActionDialogOpen(false);
                setSelectedEmployeeIds([]);
                setManualActionDate(new Date());
                setManualCheckInTime('');
                setManualCheckOutTime('');
              }}
              disabled={isProcessingManualAction}
            >
              {t('common.cancel')}
            </Button>
            <Button
              onClick={() => {
                if (selectedEmployeeIds.length > 0 && manualActionDate && manualActionType) {
                  const time = manualActionType === 'check-in' ? manualCheckInTime : manualCheckOutTime;
                  handleManualAction(manualActionType, selectedEmployeeIds, manualActionDate, time);
                }
              }}
              disabled={
                isProcessingManualAction || 
                selectedEmployeeIds.length === 0 || 
                !manualActionDate ||
                (manualActionType === 'check-in' && !manualCheckInTime) ||
                (manualActionType === 'check-out' && !manualCheckOutTime)
              }
            >
              {isProcessingManualAction ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {t('common.loading')}
                </>
              ) : (
                <>
                  {manualActionType === 'check-in' ? (
                    <>
                      <UserPlus className="h-4 w-4 mr-2" />
                      {t('attendance.checkIn')}
                    </>
                  ) : (
                    <>
                      <LogOut className="h-4 w-4 mr-2" />
                      {t('attendance.checkOut')}
                    </>
                  )}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mark On Leave Dialog */}
      <Dialog open={isOnLeaveDialogOpen} onOpenChange={setIsOnLeaveDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{t('attendance.markOnLeave')}</DialogTitle>
            <DialogDescription>
              {t('attendance.markOnLeave')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>{t('attendance.selectEmployees')}</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-between"
                  >
                    {onLeaveEmployeeIds.length === 0
                      ? t('attendance.selectEmployee')
                      : `${onLeaveEmployeeIds.length} ${t('employees.title', { count: onLeaveEmployeeIds.length })} ${t('common.selected', { defaultValue: 'selected' })}`}
                    <ChevronDown className="ml-2 h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[400px] p-0" align="start">
                  <div className="p-3 border-b">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="select-all-onleave"
                        checked={onLeaveEmployeeIds.length === employees.length && employees.length > 0}
                        onCheckedChange={handleSelectAllOnLeave}
                      />
                      <Label
                        htmlFor="select-all-onleave"
                        className="text-sm font-medium cursor-pointer"
                      >
                        {t('attendance.selectAll')}
                      </Label>
                    </div>
                  </div>
                  <div className="max-h-[300px] overflow-y-auto p-2">
                    {employees.length === 0 ? (
                      <p className="text-sm text-muted-foreground p-2">{t('attendance.noEmployeesAvailable')}</p>
                    ) : (
                      <div className="space-y-2">
                        {employees.map((emp: any) => (
                          <div key={emp.id} className="flex items-center space-x-2 p-1 hover:bg-muted/50 rounded">
                            <Checkbox
                              id={`onleave-emp-${emp.id}`}
                              checked={onLeaveEmployeeIds.includes(emp.id)}
                              onCheckedChange={() => toggleOnLeaveEmployeeSelection(emp.id)}
                            />
                            <Label
                              htmlFor={`onleave-emp-${emp.id}`}
                              className="text-sm font-normal cursor-pointer flex-1"
                            >
                              {emp.name} ({emp.email})
                            </Label>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="onleave-start-date">{t('attendance.startDate')}</Label>
                <Input
                  id="onleave-start-date"
                  type="date"
                  value={onLeaveStartDate ? format(onLeaveStartDate, 'yyyy-MM-dd') : ''}
                  onChange={(e) => {
                    const date = e.target.value ? new Date(e.target.value) : undefined;
                    setOnLeaveStartDate(date);
                  }}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="onleave-end-date">{t('attendance.endDate')}</Label>
                <Input
                  id="onleave-end-date"
                  type="date"
                  value={onLeaveEndDate ? format(onLeaveEndDate, 'yyyy-MM-dd') : ''}
                  onChange={(e) => {
                    const date = e.target.value ? new Date(e.target.value) : undefined;
                    setOnLeaveEndDate(date);
                  }}
                  required
                />
              </div>
            </div>
            {onLeaveStartDate && onLeaveEndDate && onLeaveEmployeeIds.length > 0 && (
              <div className="text-sm text-muted-foreground p-3 bg-muted/50 rounded-md">
                <p>
                  {onLeaveEmployeeIds.length} {t('attendance.employeesSelected')} {t('attendance.willBeMarkedAsOnLeave')} {' '}
                  <strong>{format(onLeaveStartDate, 'd MMMM yyyy')}</strong> {t('attendance.from')} {' '}
                  <strong>{format(onLeaveEndDate, 'd MMMM yyyy')}</strong>
                </p>
                {onLeaveStartDate > onLeaveEndDate && (
                  <p className="text-destructive mt-2 text-xs">
                    ⚠️ {t('attendance.startDateMustBeBefore')}
                  </p>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setIsOnLeaveDialogOpen(false);
                setOnLeaveEmployeeIds([]);
                setOnLeaveStartDate(new Date());
                setOnLeaveEndDate(new Date());
              }}
              disabled={isProcessingOnLeave}
            >
              {t('common.cancel')}
            </Button>
            <Button
              onClick={async () => {
                if (onLeaveEmployeeIds.length === 0 || !onLeaveStartDate || !onLeaveEndDate) {
                  toast.error(t('attendance.pleaseSelectAtLeastOne'));
                  return;
                }

                if (onLeaveStartDate > onLeaveEndDate) {
                  toast.error(t('attendance.startDateMustBeBefore'));
                  return;
                }

                setIsProcessingOnLeave(true);
                try {
                  const startDateStr = format(onLeaveStartDate, 'yyyy-MM-dd');
                  const endDateStr = format(onLeaveEndDate, 'yyyy-MM-dd');
                  
                  let successCount = 0;
                  let errorCount = 0;
                  const employeeNames: string[] = [];

                  for (const employeeId of onLeaveEmployeeIds) {
                    try {
                      const result = await attendanceApi.markOnLeave({
                        employeeId,
                        startDate: startDateStr,
                        endDate: endDateStr,
                      });
                      successCount++;
                      employeeNames.push(result.employeeName);
                    } catch (error: any) {
                      console.error(`Error marking employee ${employeeId} on leave:`, error);
                      errorCount++;
                    }
                  }

                  if (successCount > 0) {
                    toast.success(t('attendance.markedOnLeave', { count: successCount }));
                  }
                  if (errorCount > 0) {
                    toast.error(t('attendance.failedToMarkOnLeave', { count: errorCount }));
                  }

                  setIsOnLeaveDialogOpen(false);
                  setOnLeaveEmployeeIds([]);
                  setOnLeaveStartDate(new Date());
                  setOnLeaveEndDate(new Date());
                  refetch(); // Refresh attendance data
                } catch (error: any) {
                  console.error('Mark on leave error:', error);
                  toast.error(error.message || t('attendance.failedToMarkOnLeaveGeneric'));
                } finally {
                  setIsProcessingOnLeave(false);
                }
              }}
              disabled={
                isProcessingOnLeave || 
                onLeaveEmployeeIds.length === 0 || 
                !onLeaveStartDate || 
                !onLeaveEndDate ||
                (onLeaveStartDate && onLeaveEndDate && onLeaveStartDate > onLeaveEndDate)
              }
            >
              {isProcessingOnLeave ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Calendar className="h-4 w-4 mr-2" />
                  {t('attendance.markOnLeave')}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Record Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Delete Attendance Record</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this attendance record and mark the employee as absent? 
              This will remove all check-in/check-out times and hours worked for this date.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setIsDeleteDialogOpen(false);
                setDeleteRecordId(null);
              }}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={async () => {
                if (!deleteRecordId) return;
                
                deleteRecordMutation.mutate(deleteRecordId, {
                  onSuccess: () => {
                    toast.success("Attendance record deleted and marked as absent");
                    setIsDeleteDialogOpen(false);
                    setDeleteRecordId(null);
                    refetch();
                  },
                  onError: (error: any) => {
                    toast.error(error.message || t('attendance.failedToDeleteRecord'));
                  },
                });
              }}
              disabled={deleteRecordMutation.isPending}
            >
              {deleteRecordMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {t('common.loading')}
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 mr-2" />
                  {t('attendance.deleteRecord')} & {t('attendance.markOnLeave')}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Employee Attendance View Dialog */}
      <Dialog open={isEmployeeAttendanceDialogOpen} onOpenChange={setIsEmployeeAttendanceDialogOpen}>
        <DialogContent className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('attendance.viewEmployeeAttendance')}</DialogTitle>
            <DialogDescription>
              {t('attendance.selectEmployeeRange')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="employee-select">{t('attendance.employee')}</Label>
                <Select value={selectedEmployeeId} onValueChange={setSelectedEmployeeId}>
                  <SelectTrigger id="employee-select">
                    <SelectValue placeholder={t('attendance.selectEmployee')} />
                  </SelectTrigger>
                  <SelectContent>
                    {employees.map((employee: any) => (
                      <SelectItem key={employee.id} value={employee.id}>
                        {employee.name} - {employee.position}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="start-date">{t('attendance.startDate')}</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        id="start-date"
                        variant="outline"
                        className="w-full justify-start text-left font-normal"
                      >
                        <Calendar className="mr-2 h-4 w-4" />
                        {employeeAttendanceStartDate ? (
                          format(employeeAttendanceStartDate, 'dd/MM/yyyy')
                        ) : (
                          <span>Pick a date</span>
                        )}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <CalendarComponent
                        mode="single"
                        selected={employeeAttendanceStartDate}
                        onSelect={setEmployeeAttendanceStartDate}
                        initialFocus
                        disabled={disableNonWorkingDays}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="end-date">{t('attendance.endDate')}</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        id="end-date"
                        variant="outline"
                        className="w-full justify-start text-left font-normal"
                      >
                        <Calendar className="mr-2 h-4 w-4" />
                        {employeeAttendanceEndDate ? (
                          format(employeeAttendanceEndDate, 'dd/MM/yyyy')
                        ) : (
                          <span>Pick a date</span>
                        )}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <CalendarComponent
                        mode="single"
                        selected={employeeAttendanceEndDate}
                        onSelect={setEmployeeAttendanceEndDate}
                        initialFocus
                        disabled={disableNonWorkingDays}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
            </div>

            {selectedEmployeeId && employeeAttendanceStartDate && employeeAttendanceEndDate && (
              <EmployeeAttendanceView
                employeeId={selectedEmployeeId}
                startDate={employeeAttendanceStartDate}
                endDate={employeeAttendanceEndDate}
                employees={employees}
                workingDays={workingDays}
              />
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setIsEmployeeAttendanceDialogOpen(false);
                setSelectedEmployeeId('');
              }}
            >
              {t('common.close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

interface EmployeeAttendanceViewProps {
  employeeId: string;
  startDate: Date;
  endDate: Date;
  employees: any[];
  workingDays: number[];
}

const EmployeeAttendanceView = ({ employeeId, startDate, endDate, employees, workingDays }: EmployeeAttendanceViewProps) => {
  const { t } = useTranslation();
  const startDateStr = format(startDate, 'yyyy-MM-dd');
  const endDateStr = format(endDate, 'yyyy-MM-dd');

  const { data: attendanceRecords, isLoading } = useAttendance({
    startDate: startDateStr,
    endDate: endDateStr,
    employeeId,
  });

  const employee = employees.find((emp: any) => emp.id === employeeId);

  // Helper function to get weekday number (1=Monday, 7=Sunday) using ISO 8601
  const getWeekday = (date: Date): number => {
    const day = date.getDay(); // 0=Sunday, 1=Monday, ..., 6=Saturday
    return day === 0 ? 7 : day; // Convert to ISO 8601: 1=Monday, 7=Sunday
  };

  if (!employee) {
    return (
      <div className="text-sm text-muted-foreground text-center py-4">
        {t('attendance.employeeNotFound')}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const records: any[] = Array.isArray(attendanceRecords) ? attendanceRecords : [];
  
  // Create a map of attendance records by date string (YYYY-MM-DD)
  const recordsMap = new Map<string, any>();
  records.forEach((record: any) => {
    const recordDate = typeof record.date === 'string' 
      ? record.date.split('T')[0] 
      : format(new Date(record.date), 'yyyy-MM-dd');
    recordsMap.set(recordDate, record);
  });

  // Generate all working days in the date range
  const workingDaysSet = new Set(workingDays);
  const allDays: Date[] = [];
  const currentDate = new Date(startDate);
  currentDate.setHours(0, 0, 0, 0);
  
  const endDateCopy = new Date(endDate);
  endDateCopy.setHours(23, 59, 59, 999);
  
  while (currentDate <= endDateCopy) {
    const dayOfWeek = getWeekday(currentDate);
    if (workingDaysSet.has(dayOfWeek)) {
      allDays.push(new Date(currentDate));
    }
    currentDate.setDate(currentDate.getDate() + 1);
  }

  // Sort days (most recent first)
  allDays.sort((a, b) => b.getTime() - a.getTime());

  const formatTime = (dateStr: string | undefined) => {
    if (!dateStr) return "-";
    try {
      return format(new Date(dateStr), "HH:mm");
    } catch {
      return "-";
    }
  };

  const statusLabels: Record<string, string> = {
    PRESENT: t('attendance.present'),
    LATE: t('attendance.late'),
    ON_LEAVE: t('attendance.onLeave'),
    ABSENT: t('attendance.absent'),
  };

  const getStatusBadge = (status: string) => {
    const variant = status === 'PRESENT' ? 'default' : status === 'ABSENT' ? 'destructive' : status === 'ON_LEAVE' ? 'outline' : 'secondary';
    return (
      <Badge variant={variant as any}>
        {statusLabels[status] || status}
      </Badge>
    );
  };

  return (
    <div className="space-y-4">
      <div className="border rounded-lg p-4">
        <h3 className="font-semibold mb-2">{employee.name}</h3>
        <p className="text-sm text-muted-foreground">
          {employee.position} • {employee.department?.name || t('dashboard.noDepartment')}
        </p>
      </div>

      {allDays.length === 0 ? (
        <div className="text-sm text-muted-foreground text-center py-8">
          {t('attendance.noWorkingDays')}
        </div>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left text-sm font-medium">{t('common.date')}</th>
                  <th className="px-4 py-3 text-left text-sm font-medium">{t('attendance.checkIn')}</th>
                  <th className="px-4 py-3 text-left text-sm font-medium">{t('attendance.checkOut')}</th>
                  <th className="px-4 py-3 text-left text-sm font-medium">{t('attendance.hours')}</th>
                  <th className="px-4 py-3 text-left text-sm font-medium">{t('common.status')}</th>
                </tr>
              </thead>
              <tbody>
                {allDays.map((day) => {
                  const dateStr = format(day, 'yyyy-MM-dd');
                  const record = recordsMap.get(dateStr);
                  const displayDate = format(day, 'dd/MM/yyyy');
                  
                  // Determine status: if record exists, use its status, otherwise ABSENT
                  const status = record?.status || 'ABSENT';
                  
                  return (
                    <tr key={dateStr} className="border-b hover:bg-muted/50">
                      <td className="px-4 py-3 text-sm">{displayDate}</td>
                      <td className="px-4 py-3 text-sm">{formatTime(record?.checkIn)}</td>
                      <td className="px-4 py-3 text-sm">{formatTime(record?.checkOut)}</td>
                      <td className="px-4 py-3 text-sm">{record?.hours ? `${record.hours}h` : '-'}</td>
                      <td className="px-4 py-3 text-sm">{getStatusBadge(status)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default Attendance;
