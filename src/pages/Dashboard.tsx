import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Briefcase, TrendingUp, Clock, Loader2, Calendar, UserPlus, FileText, Mail, Shield, LayoutDashboard, GripVertical, Lock, Unlock, Plus, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { useEmployees, useJobs, useDepartments, useAttendance } from "@/hooks/use-api-query";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { format, subDays, subMonths, startOfMonth, endOfMonth, eachDayOfInterval, eachMonthOfInterval, parseISO } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "react-i18next";

type DashboardWidgetConfig = {
  id: string;
  span: number;
  height?: number;
  /** 1-based grid placement, used by the default layout and the editor. */
  colStart?: number;
  rowStart?: number;
};

const COLORS = ['hsl(var(--primary))', 'hsl(var(--secondary))', '#8884d8', '#82ca9d', '#ffc658', '#ff7300'];
const STORAGE_KEY = 'dashboard.widgets.v1';
const LOCK_KEY = 'dashboard.locked.v1';
const WIDGET_LABELS: Record<string, string> = {
  stats: 'Overview stats',
  dailyAttendance: 'Daily attendance',
  monthlyAttendance: 'Monthly attendance',
  employeeGrowth: 'Employee growth',
  recruitmentTrends: 'Recruitment trends',
  applicationTrends: 'Applications trend',
  departments: 'Departments',
  jobStatus: 'Job status',
  recentEmployees: 'Recent employees',
  clock: 'Digital clock',
  analogClock: 'Analog clock',
  calendar: 'Calendar',
  quickTips: 'Quick tips',
};
const DEFAULT_WIDGETS: DashboardWidgetConfig[] = [
  // Row 1
  { id: 'calendar', span: 6, height: 160, colStart: 1, rowStart: 1 },
  { id: 'analogClock', span: 3, height: 120, colStart: 7, rowStart: 1 },
  { id: 'quickTips', span: 3, height: 110, colStart: 10, rowStart: 1 },
  // Row 2
  { id: 'stats', span: 4, height: 0, colStart: 1, rowStart: 2 },
  { id: 'dailyAttendance', span: 8, height: 160, colStart: 5, rowStart: 2 },
  // Remaining widgets
  { id: 'monthlyAttendance', span: 6, height: 160 },
  { id: 'employeeGrowth', span: 6, height: 160 },
  { id: 'recruitmentTrends', span: 6, height: 150 },
  { id: 'applicationTrends', span: 6, height: 150 },
  { id: 'departments', span: 6, height: 150 },
  { id: 'jobStatus', span: 6, height: 170 },
  { id: 'recentEmployees', span: 6, height: 140 },
];

const LiveClock = () => {
  const [now, setNow] = useState<Date>(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="flex items-center justify-between">
      <div>
        <div className="text-2xl font-semibold">{format(now, 'HH:mm:ss')}</div>
        <div className="text-sm text-muted-foreground">{format(now, 'EEEE, dd MMM yyyy')}</div>
      </div>
    </div>
  );
};

const AnalogClock = () => {
  const [now, setNow] = useState<Date>(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const seconds = now.getSeconds();
  const minutes = now.getMinutes() + seconds / 60;
  const hours = (now.getHours() % 12) + minutes / 60;

  const secondDeg = seconds * 6;
  const minuteDeg = minutes * 6;
  const hourDeg = hours * 30;

  const ticks = Array.from({ length: 12 }).map((_, idx) => {
    const angle = idx * 30;
    const rad = (Math.PI / 180) * (angle - 90);
    const radius = 80;
    const x = 100 + radius * Math.cos(rad);
    const y = 100 + radius * Math.sin(rad);
    return { angle, x, y, label: idx === 0 ? 12 : idx };
  });

  return (
    <div className="flex justify-center">
      <div className="relative h-52 w-52 rounded-full border border-border bg-card shadow-sm">
        <div className="absolute inset-4 rounded-full border border-muted" />
        {ticks.map((tick) => (
          <div
            key={tick.angle}
            className="absolute text-xs font-semibold text-foreground"
            style={{
              left: tick.x,
              top: tick.y,
              transform: 'translate(-50%, -50%)',
            }}
          >
            {tick.label}
          </div>
        ))}
        <div
          className="absolute left-1/2 top-1/2 h-14 w-[3px] bg-primary origin-bottom"
          style={{ transform: `translate(-50%, -100%) rotate(${hourDeg}deg)` }}
        />
        <div
          className="absolute left-1/2 top-1/2 h-20 w-[2px] bg-secondary origin-bottom"
          style={{ transform: `translate(-50%, -100%) rotate(${minuteDeg}deg)` }}
        />
        <div
          className="absolute left-1/2 top-1/2 h-22 w-[1px] bg-destructive origin-bottom"
          style={{ transform: `translate(-50%, -100%) rotate(${secondDeg}deg)` }}
        />
        <div className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground" />
      </div>
    </div>
  );
};

const MiniCalendar = () => {
  const today = new Date();
  const start = startOfMonth(today);
  const end = endOfMonth(today);
  const days = eachDayOfInterval({ start, end });
  const startWeekday = start.getDay() === 0 ? 7 : start.getDay();

  return (
    <div className="text-sm">
      <div className="flex items-center justify-between mb-2">
        <span className="font-semibold">{format(today, 'MMMM yyyy')}</span>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-muted-foreground text-xs mb-1">
        {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d) => <div key={d}>{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {Array.from({ length: startWeekday - 1 }).map((_, idx) => (
          <div key={`empty-${idx}`} />
        ))}
        {days.map((day) => {
          const isToday = format(day, 'yyyy-MM-dd') === format(today, 'yyyy-MM-dd');
          return (
            <div
              key={day.toISOString()}
              className={`py-2 rounded-md text-xs ${isToday ? 'bg-primary text-primary-foreground font-semibold' : 'bg-muted/50 text-foreground'}`}
            >
              {format(day, 'd')}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const quickTipsList = [
  { key: 'quickstart.tipData', icon: Shield },
  { key: 'quickstart.tipRoles', icon: Shield },
  { key: 'quickstart.tipSupport', icon: Mail },
  { key: 'dashboard.dragHint', icon: GripVertical },
  { key: 'dashboard.quickStats', icon: LayoutDashboard },
  { key: 'quickstart.tipClock', icon: Clock },
  { key: 'quickstart.tipCareers', icon: Briefcase },
  { key: 'quickstart.tipNotifications', icon: Mail },
];

const QuickTips = () => {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setIndex((prev) => (prev + 1) % quickTipsList.length);
    }, 10000);
    return () => clearInterval(id);
  }, []);

  const tip = quickTipsList[index];
  const tipText = t(tip.key, { defaultValue: t('dashboard.quickTipFallback', { defaultValue: 'Explore the dashboard to learn more.' }) });
  const Icon = tip.icon;

  return (
    <div className="rounded-lg border bg-card/60 p-4 text-base text-foreground min-h-[80px] flex items-center gap-3 shadow-sm">
      <div className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center">
        <Icon className="h-4 w-4" />
      </div>
      <div>{tipText}</div>
    </div>
  );
};

const Dashboard = () => {
  const { t } = useTranslation();
  const hydrateWidgets = () => {
    if (typeof window === "undefined") return DEFAULT_WIDGETS;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return DEFAULT_WIDGETS;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return DEFAULT_WIDGETS;

      const defaultsById = Object.fromEntries(DEFAULT_WIDGETS.map((w) => [w.id, w]));

      // If user intentionally saved an empty layout, respect it
      if (parsed.length === 0) return [];

      // Keep saved order; clamp span/height; drop unknowns. Do not auto-append defaults.
      const ordered = parsed
        .map((w: any) => {
          if (!w?.id || !defaultsById[w.id]) return null;
          const def = defaultsById[w.id];
          const span = typeof w.span === "number" ? Math.min(12, Math.max(2, w.span)) : def.span;
          const height = typeof w.height === "number" ? w.height : def.height;
          const colStart = typeof w.colStart === "number" ? Math.max(1, Math.min(12, w.colStart)) : undefined;
          const rowStart = typeof w.rowStart === "number" ? Math.max(1, w.rowStart) : undefined;
          return { ...def, span, height, colStart, rowStart };
        })
        .filter(Boolean) as DashboardWidgetConfig[];

      return ordered;
    } catch {
      return DEFAULT_WIDGETS;
    }
  };

  const hydrateLocked = () => {
    if (typeof window === "undefined") return true;
    try {
      const raw = localStorage.getItem(LOCK_KEY);
      if (!raw) return true;
      const parsed = JSON.parse(raw);
      return parsed === false ? false : true;
    } catch {
      return true;
    }
  };

  const [widgets, setWidgets] = useState<DashboardWidgetConfig[]>(hydrateWidgets);
  const [locked, setLocked] = useState<boolean>(hydrateLocked);
  const hydrated = useRef(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [addSelection, setAddSelection] = useState<string | undefined>(undefined);
  const { data: employeesData, isLoading: employeesLoading } = useEmployees({ page: 1, limit: 1000 });
  const { data: jobsData, isLoading: jobsLoading } = useJobs({});
  const { data: departmentsData } = useDepartments();
  const chartHeight = 150;
  
  // Get attendance for last 30 days and last 12 months
  const today = new Date();
  const last30Days = subDays(today, 30);
  const last12Months = subMonths(today, 12);
  
  const { data: attendanceData30Days, isLoading: attendanceLoading30Days } = useAttendance({
    startDate: format(last30Days, 'yyyy-MM-dd'),
    endDate: format(today, 'yyyy-MM-dd'),
  });
  
  const { data: attendanceData12Months, isLoading: attendanceLoading12Months } = useAttendance({
    startDate: format(last12Months, 'yyyy-MM-dd'),
    endDate: format(today, 'yyyy-MM-dd'),
  });

  const employees = employeesData?.employees || [];
  const jobs = jobsData || [];
  const departments = departmentsData || [];
  const attendanceRecords30Days = attendanceData30Days || [];
  const attendanceRecords12Months = attendanceData12Months || [];

  // Calculate stats
  const stats = useMemo(() => {
    const totalEmployees = employees.length;
    const activeEmployees = employees.filter(e => e.status === 'ACTIVE').length;
    const allJobs = jobs.length;
    const activeRecruitments = jobs.filter(j => j.status === 'OPEN').length;
    const totalApplicants = jobs.reduce((sum, job) => sum + (job.applicantCount || 0), 0);
    
    // Calculate employees by department
    const deptCounts = employees.reduce((acc, emp) => {
      const deptName = emp.department?.name || 'No Department';
      acc[deptName] = (acc[deptName] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const departmentData = departments.map(dept => ({
      name: dept.name,
      count: deptCounts[dept.name] || 0,
    }));

    return {
      totalEmployees,
      activeEmployees,
      activeRecruitments,
      allJobs,
      totalApplicants,
      departmentData,
    };
  }, [employees, jobs, departments]);

  // Daily attendance frequency (last 30 days)
  const dailyAttendanceData = useMemo(() => {
    const days = eachDayOfInterval({ start: last30Days, end: today });
    const attendanceMap = new Map<string, { present: number; absent: number; onLeave: number; onVacation: number }>();
    
    // Initialize all days
    days.forEach(day => {
      const dateStr = format(day, 'yyyy-MM-dd');
      attendanceMap.set(dateStr, { present: 0, absent: 0, onLeave: 0, onVacation: 0 });
    });
    
    // Count attendance by date
    attendanceRecords30Days.forEach((record: any) => {
      const dateStr = typeof record.date === 'string' ? record.date.split('T')[0] : format(new Date(record.date), 'yyyy-MM-dd');
      const existing = attendanceMap.get(dateStr) || { present: 0, absent: 0, onLeave: 0, onVacation: 0 };
      
      if (record.status === 'PRESENT' || record.status === 'LATE') {
        existing.present++;
      } else if (record.status === 'ABSENT') {
        existing.absent++;
      } else if (record.status === 'ON_LEAVE') {
        existing.onLeave++;
      } else if (record.status === 'ON_VACATION') {
        existing.onVacation++;
      }
      
      attendanceMap.set(dateStr, existing);
    });
    
    return Array.from(attendanceMap.entries())
      .map(([date, counts]) => ({
        date: format(parseISO(date), 'dd/MM'),
        present: counts.present,
        absent: counts.absent,
        onLeave: counts.onLeave,
        onVacation: counts.onVacation,
        total: counts.present + counts.absent + counts.onLeave + counts.onVacation,
      }))
      .slice(-30); // Last 30 days
  }, [attendanceRecords30Days, last30Days]);

  // Monthly attendance frequency (last 12 months)
  const monthlyAttendanceData = useMemo(() => {
    const months = eachMonthOfInterval({ start: last12Months, end: today });
    const attendanceMap = new Map<string, { present: number; absent: number; onLeave: number; onVacation: number }>();
    
    // Initialize all months
    months.forEach(month => {
      const monthStr = format(month, 'yyyy-MM');
      attendanceMap.set(monthStr, { present: 0, absent: 0, onLeave: 0, onVacation: 0 });
    });
    
    // Count attendance by month
    attendanceRecords12Months.forEach((record: any) => {
      let dateStr = '';
      if (typeof record.date === 'string') {
        dateStr = record.date.split('T')[0].substring(0, 7); // yyyy-MM
      } else {
        dateStr = format(new Date(record.date), 'yyyy-MM');
      }
      
      const existing = attendanceMap.get(dateStr) || { present: 0, absent: 0, onLeave: 0, onVacation: 0 };
      
      if (record.status === 'PRESENT' || record.status === 'LATE') {
        existing.present++;
      } else if (record.status === 'ABSENT') {
        existing.absent++;
      } else if (record.status === 'ON_LEAVE') {
        existing.onLeave++;
      } else if (record.status === 'ON_VACATION') {
        existing.onVacation++;
      }
      
      attendanceMap.set(dateStr, existing);
    });
    
    return Array.from(attendanceMap.entries())
      .map(([month, counts]) => ({
        month: format(parseISO(`${month}-01`), 'MMM yyyy'),
        present: counts.present,
        absent: counts.absent,
        onLeave: counts.onLeave,
        onVacation: counts.onVacation,
      }));
  }, [attendanceRecords12Months, last12Months]);

  // Employee growth over time
  const employeeGrowthData = useMemo(() => {
    const months = eachMonthOfInterval({ start: subMonths(today, 12), end: today });
    const growthMap = new Map<string, number>();
    
    months.forEach(month => {
      const monthStr = format(month, 'yyyy-MM');
      growthMap.set(monthStr, 0);
    });
    
    employees.forEach((emp: any) => {
      if (emp.hireDate) {
        const hireDate = typeof emp.hireDate === 'string' ? parseISO(emp.hireDate) : new Date(emp.hireDate);
        const monthStr = format(hireDate, 'yyyy-MM');
        const existing = growthMap.get(monthStr) || 0;
        growthMap.set(monthStr, existing + 1);
      }
    });
    
    let cumulative = 0;
    return Array.from(growthMap.entries())
      .map(([month, count]) => {
        cumulative += count;
        return {
          month: format(parseISO(`${month}-01`), 'MMM yyyy'),
          new: count,
          total: cumulative,
        };
      });
  }, [employees, today]);

  // Recruitment trends (jobs created over time)
  const recruitmentTrendsData = useMemo(() => {
    const months = eachMonthOfInterval({ start: subMonths(today, 12), end: today });
    const jobsMap = new Map<string, number>();
    
    months.forEach(month => {
      const monthStr = format(month, 'yyyy-MM');
      jobsMap.set(monthStr, 0);
    });
    
    jobs.forEach((job: any) => {
      if (job.postedDate) {
        const postedDate = typeof job.postedDate === 'string' ? parseISO(job.postedDate) : new Date(job.postedDate);
        const monthStr = format(postedDate, 'yyyy-MM');
        const existing = jobsMap.get(monthStr) || 0;
        jobsMap.set(monthStr, existing + 1);
      }
    });
    
    return Array.from(jobsMap.entries())
      .map(([month, count]) => ({
        month: format(parseISO(`${month}-01`), 'MMM yyyy'),
        jobs: count,
      }));
  }, [jobs, today]);

  // Application trends (applicants over time)
  const applicationTrendsData = useMemo(() => {
    // We need to fetch all applicants for all jobs
    // For now, we'll use the applicantCount from jobs, but ideally we'd fetch all applicants
    const months = eachMonthOfInterval({ start: subMonths(today, 12), end: today });
    const applicationsMap = new Map<string, number>();
    
    months.forEach(month => {
      const monthStr = format(month, 'yyyy-MM');
      applicationsMap.set(monthStr, 0);
    });
    
    // Note: This is approximate since we only have applicantCount per job, not per month
    // In a real scenario, you'd fetch all applicants with their appliedDate
    jobs.forEach((job: any) => {
      if (job.postedDate && job.applicantCount) {
        const postedDate = typeof job.postedDate === 'string' ? parseISO(job.postedDate) : new Date(job.postedDate);
        const monthStr = format(postedDate, 'yyyy-MM');
        const existing = applicationsMap.get(monthStr) || 0;
        applicationsMap.set(monthStr, existing + (job.applicantCount || 0));
      }
    });
    
    return Array.from(applicationsMap.entries())
      .map(([month, count]) => ({
        month: format(parseISO(`${month}-01`), 'MMM yyyy'),
        applications: count,
      }));
  }, [jobs, today]);

  // Job status distribution
  const jobStatusData = useMemo(() => {
    const statusCounts = jobs.reduce((acc, job: any) => {
      acc[job.status] = (acc[job.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return Object.entries(statusCounts).map(([name, value]) => ({
      name: name.charAt(0) + name.slice(1).toLowerCase(),
      value,
    }));
  }, [jobs]);

  // Applicant status distribution (if we had all applicants)
  const applicantStatusData = useMemo(() => {
    // This would need to fetch all applicants
    // For now, return empty or placeholder
    return [
      { name: 'Pending', value: 0 },
      { name: 'Reviewed', value: 0 },
      { name: 'Interviewed', value: 0 },
      { name: 'Hired', value: 0 },
      { name: 'Rejected', value: 0 },
    ];
  }, []);

  const spanOptions = [
    { value: 2, label: t('common.compact', { defaultValue: 'Compact' }) },
    { value: 3, label: t('dashboard.narrow', { defaultValue: 'Narrow' }) },
    { value: 4, label: t('dashboard.narrow', { defaultValue: 'Narrow' }) },
    { value: 6, label: t('common.standard', { defaultValue: 'Standard' }) },
    { value: 8, label: t('dashboard.wider', { defaultValue: 'Wide' }) },
    { value: 12, label: t('dashboard.full', { defaultValue: 'Full' }) },
  ];

  const handleDragStart = (id: string) => {
    if (locked) return;
    setWidgets((prev) =>
      prev.map((w) => (w.id === id ? { ...w, colStart: undefined, rowStart: undefined } : w))
    );
    setDraggingId(id);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!locked) {
      e.preventDefault();
    }
  };

  const handleDrop = (id: string) => {
    if (locked || !draggingId || draggingId === id) return;
    setWidgets((prev) => {
      const next = [...prev];
      const from = next.findIndex((w) => w.id === draggingId);
      const to = next.findIndex((w) => w.id === id);
      if (from === -1 || to === -1) return prev;
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setDraggingId(null);
  };

  const handleSizeChange = (id: string, span: number) => {
    const isChart = ['dailyAttendance','monthlyAttendance','employeeGrowth','recruitmentTrends','applicationTrends','departments','jobStatus'].includes(id);
    const isStatOrList = ['stats','recentEmployees'].includes(id);
    const minSpan = isChart ? 6 : 2;
    const maxSpan = isStatOrList ? 6 : 12;
    const clamped = Math.min(maxSpan, Math.max(minSpan, span));
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, span: clamped } : w)));
  };

  const handleHeightChange = (id: string, height: number) => {
    const clamped = Math.min(420, Math.max(120, height));
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, height: clamped } : w)));
  };

  const handleRemoveWidget = (id: string) => {
    if (locked) return;
    setWidgets((prev) => prev.filter((w) => w.id !== id));
  };

  const handleResetLayout = () => {
    setWidgets(DEFAULT_WIDGETS);
    setLocked(true);
    setAddSelection(undefined);
  };

  const handleAddWidget = () => {
    if (!addSelection) return;
    const toAdd = DEFAULT_WIDGETS.find((w) => w.id === addSelection);
    if (!toAdd) return;
    setWidgets((prev) => [...prev, toAdd]);
    setAddSelection(undefined);
  };

  const availableWidgets = DEFAULT_WIDGETS.filter(
    (def) => !widgets.find((w) => w.id === def.id)
  );

  useEffect(() => {
    hydrated.current = true;
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(widgets));
    } catch {
      // ignore storage errors
    }
  }, [widgets]);

  useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem(LOCK_KEY, JSON.stringify(locked));
    } catch {
      // ignore storage errors
    }
  }, [locked]);

  const statsCards = [
    {
      title: t('dashboard.totalEmployees'),
      value: stats.totalEmployees.toString(),
      change: "",
      icon: Users,
      trend: "up" as const,
    },
    {
      title: t('dashboard.activeRecruitments'),
      value: stats.activeRecruitments.toString(),
      change: "",
      icon: Briefcase,
      trend: "up" as const,
    },
    {
      title: t('dashboard.totalApplicants'),
      value: stats.totalApplicants.toString(),
      change: "",
      icon: TrendingUp,
      trend: "up" as const,
    },
    {
      title: t('dashboard.activeEmployees'),
      value: stats.activeEmployees.toString(),
      change: "",
      icon: Clock,
      trend: "up" as const,
    },
  ];

  const isLoading = employeesLoading || jobsLoading || attendanceLoading30Days || attendanceLoading12Months;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  const renderWidgetContent = (widget: DashboardWidgetConfig) => {
    const height = widget.height && widget.height > 0 ? widget.height : chartHeight;

    switch (widget.id) {
      case 'stats':
        return (
          <>
            <CardHeader className="pb-1">
              <CardTitle className="text-xs font-semibold leading-none">{t('dashboard.quickStats', { defaultValue: 'Quick stats' })}</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="grid gap-2 grid-cols-2">
                {statsCards.map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <Card key={stat.title} className="bg-gradient-card h-full">
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-0.5">
                        <CardTitle className="text-[10px] font-semibold leading-none">
                          {stat.title}
                        </CardTitle>
                        <Icon className="h-3 w-3 text-muted-foreground" />
                      </CardHeader>
                      <CardContent className="pt-0">
                        <div className="text-base font-semibold leading-tight">{stat.value}</div>
                        {stat.change && (
                          <p
                            className={`text-[9px] ${
                              stat.trend === "up" ? "text-secondary" : "text-destructive"
                            }`}
                          >
                            {stat.change} {t('dashboard.fromLastMonth', { defaultValue: 'from last month' })}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </CardContent>
          </>
        );
      case 'dailyAttendance':
        return (
          <>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Calendar className="h-5 w-5" />
                {t('dashboard.dailyAttendance')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {dailyAttendanceData.length > 0 ? (
                <ResponsiveContainer width="100%" height={height}>
                  <AreaChart data={dailyAttendanceData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Area type="monotone" dataKey="present" stackId="1" stroke="hsl(var(--primary))" fill="hsl(var(--primary))" fillOpacity={0.6} name={t('dashboard.present')} />
                    <Area type="monotone" dataKey="absent" stackId="1" stroke="#ef4444" fill="#ef4444" fillOpacity={0.6} name={t('dashboard.absent')} />
                    <Area type="monotone" dataKey="onLeave" stackId="1" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.6} name={t('dashboard.onLeave')} />
                    <Area type="monotone" dataKey="onVacation" stackId="1" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.6} name={t('dashboard.onVacation')} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-[240px] text-muted-foreground">
                  {t('common.noData')}
                </div>
              )}
            </CardContent>
          </>
        );
      case 'monthlyAttendance':
        return (
          <>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-5 w-5" />
                {t('dashboard.monthlyAttendance')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {monthlyAttendanceData.length > 0 ? (
                <ResponsiveContainer width="100%" height={height}>
                  <BarChart data={monthlyAttendanceData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="present" fill="hsl(var(--primary))" name={t('dashboard.present')} />
                    <Bar dataKey="absent" fill="#ef4444" name={t('dashboard.absent')} />
                    <Bar dataKey="onLeave" fill="#f59e0b" name={t('dashboard.onLeave')} />
                    <Bar dataKey="onVacation" fill="#8b5cf6" name={t('dashboard.onVacation')} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-[240px] text-muted-foreground">
                  {t('common.noData')}
                </div>
              )}
            </CardContent>
          </>
        );
      case 'employeeGrowth':
        return (
          <>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <UserPlus className="h-5 w-5" />
                {t('dashboard.employeeGrowth')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {employeeGrowthData.length > 0 ? (
                <ResponsiveContainer width="100%" height={height}>
                  <LineChart data={employeeGrowthData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="month" />
                    <YAxis yAxisId="left" />
                    <YAxis yAxisId="right" orientation="right" />
                    <Tooltip />
                    <Legend />
                    <Line 
                      yAxisId="left"
                      type="monotone" 
                      dataKey="new" 
                      stroke="#8884d8" 
                      strokeWidth={2}
                      name={t('employees.newHire')}
                    />
                    <Line 
                      yAxisId="right"
                      type="monotone" 
                      dataKey="total" 
                      stroke="hsl(var(--primary))" 
                      strokeWidth={2}
                      name={t('dashboard.totalEmployees')}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-[300px] text-muted-foreground">
                  {t('common.noData')}
                </div>
              )}
            </CardContent>
          </>
        );
      case 'recruitmentTrends':
        return (
          <>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Briefcase className="h-5 w-5" />
                {t('dashboard.recruitmentTrends')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {recruitmentTrendsData.length > 0 ? (
                <ResponsiveContainer width="100%" height={height}>
                  <AreaChart data={recruitmentTrendsData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Area type="monotone" dataKey="jobs" stroke="hsl(var(--primary))" fill="hsl(var(--primary))" fillOpacity={0.6} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-[240px] text-muted-foreground">
                  {t('common.noData')}
                </div>
              )}
            </CardContent>
          </>
        );
      case 'applicationTrends':
        return (
          <>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="h-5 w-5" />
                {t('dashboard.applicationTrends', { defaultValue: t('dashboard.recruitmentTrends') })}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {applicationTrendsData.length > 0 ? (
                <ResponsiveContainer width="100%" height={height}>
                  <LineChart data={applicationTrendsData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Line type="monotone" dataKey="applications" stroke="#82ca9d" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-[240px] text-muted-foreground">
                  {t('common.noData')}
                </div>
              )}
            </CardContent>
          </>
        );
      case 'departments':
        return (
          <>
            <CardHeader>
              <CardTitle className="text-base">{t('dashboard.employeesByDepartment')}</CardTitle>
            </CardHeader>
            <CardContent>
              {stats.departmentData.length > 0 ? (
                <ResponsiveContainer width="100%" height={height}>
                  <BarChart data={stats.departmentData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="count" fill="hsl(var(--secondary))" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-[240px] text-muted-foreground">
                  {t('common.noData')}
                </div>
              )}
            </CardContent>
          </>
        );
      case 'jobStatus':
        return (
          <>
            <CardHeader>
              <CardTitle className="text-base">{t('dashboard.jobStatusDistribution')}</CardTitle>
            </CardHeader>
            <CardContent>
              {jobStatusData.length > 0 ? (
                <ResponsiveContainer width="100%" height={height}>
                  <PieChart>
                    <Pie
                      data={jobStatusData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      outerRadius={height / 3}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {jobStatusData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-[300px] text-muted-foreground">
                  {t('common.noData')}
                </div>
              )}
            </CardContent>
          </>
        );
      case 'recentEmployees':
        return (
          <>
            <CardHeader>
              <CardTitle className="text-base">{t('employees.title')}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {employees.slice(0, 5).map((employee) => (
                  <div
                    key={employee.id}
                    className="flex items-center justify-between border-b pb-3 last:border-0"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-sm leading-tight truncate">{employee.name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {employee.position} • {employee.department?.name || t('dashboard.noDepartment')}
                      </p>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {employee.status === 'ACTIVE' ? t('employees.active') : employee.status}
                    </span>
                  </div>
                ))}
                {employees.length === 0 && (
                  <div className="text-sm text-muted-foreground text-center py-8">
                    {t('employees.noEmployees')}
                  </div>
                )}
              </div>
            </CardContent>
          </>
        );
      case 'clock':
        return (
          <>
            <CardHeader>
              <CardTitle className="text-base">{t('dashboard.clock', { defaultValue: 'Clock' })}</CardTitle>
            </CardHeader>
            <CardContent>
              <LiveClock />
            </CardContent>
          </>
        );
      case 'analogClock':
        return (
          <>
            <CardHeader>
              <CardTitle className="text-base">{t('dashboard.analogClock', { defaultValue: 'Analog Clock' })}</CardTitle>
            </CardHeader>
            <CardContent>
              <AnalogClock />
            </CardContent>
          </>
        );
      case 'calendar':
        return (
          <>
            <CardHeader>
              <CardTitle className="text-base">{t('dashboard.calendar', { defaultValue: 'Calendar' })}</CardTitle>
            </CardHeader>
            <CardContent>
              <MiniCalendar />
            </CardContent>
          </>
        );
      case 'quickTips':
        return (
          <>
            <CardHeader>
              <CardTitle className="text-base">{t('dashboard.quickTips', { defaultValue: 'Quick tips' })}</CardTitle>
            </CardHeader>
            <CardContent>
              <QuickTips />
            </CardContent>
          </>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">{t('dashboard.title')}</h2>
          <p className="text-muted-foreground">
            {t('dashboard.overview')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 items-center justify-end">
          <Button
            variant={locked ? "outline" : "secondary"}
            className="gap-2"
            onClick={() => setLocked((v) => !v)}
          >
            {locked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
            {locked ? t('dashboard.lockLayout', { defaultValue: 'Locked layout' }) : t('dashboard.unlockLayout', { defaultValue: 'Unlocked - drag to arrange' })}
          </Button>
          <div className="flex items-center gap-2">
            <select
              className="rounded-md border bg-background px-2 py-1 text-xs"
              value={addSelection || ''}
              onChange={(e) => setAddSelection(e.target.value || undefined)}
              disabled={locked || availableWidgets.length === 0}
            >
              <option value="">{t('dashboard.addWidget', { defaultValue: 'Add widget' })}</option>
              {availableWidgets.map((w) => (
                <option key={w.id} value={w.id}>
                  {t(`dashboard.widgets.${w.id}`, { defaultValue: WIDGET_LABELS[w.id] || w.id })}
                </option>
              ))}
            </select>
            <Button
              variant="outline"
              size="sm"
              className="gap-1"
              disabled={locked || !addSelection}
              onClick={handleAddWidget}
            >
              <Plus className="h-4 w-4" />
              {t('dashboard.add', { defaultValue: 'Add' })}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1"
              onClick={handleResetLayout}
            >
              <RotateCcw className="h-4 w-4" />
              {t('dashboard.reset', { defaultValue: 'Reset' })}
            </Button>
          </div>
          <Button asChild variant="outline" className="gap-2">
            <a href="mailto:nasir.mustafayev@gmail.com?subject=HRim%20Issue%20Report">
              <Mail className="h-4 w-4" />
              {t('common.reportProblem', { defaultValue: 'Report a problem' })}
            </a>
          </Button>
        </div>
      </div>

      {!locked && (
        <p className="text-xs text-muted-foreground">
          {t('dashboard.dragHint', { defaultValue: 'Drag cards to rearrange, resize width/height while unlocked.' })}
        </p>
      )}

      <div
        className="grid grid-cols-12 gap-2 grid-flow-row-dense"
        style={{ gridAutoRows: 'minmax(80px, auto)' }}
      >
        <AnimatePresence initial={false}>
          {widgets.map((widget) => (
            <motion.div
              key={widget.id}
              layout
              layoutId={widget.id}
              className={`group relative ${!locked ? "cursor-grab" : ""}`}
              style={{
                gridColumn:
                  widget.span >= 12
                    ? '1 / -1'
                    : widget.colStart
                      ? `${widget.colStart} / span ${widget.span}`
                      : `span ${widget.span} / span ${widget.span}`,
                gridRow: widget.rowStart ? `${widget.rowStart}` : undefined,
              }}
              draggable={!locked}
              onDragStart={() => handleDragStart(widget.id)}
              onDragOver={handleDragOver}
              onDrop={() => handleDrop(widget.id)}
              onDragEnd={() => setDraggingId(null)}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
            >
              <Card className={`bg-gradient-card h-full transition-shadow ${draggingId === widget.id ? "ring-2 ring-primary" : ""}`}>
                {!locked && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 pb-1 text-xs text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-4 w-4" />
                      {t('dashboard.dragToReorder', { defaultValue: 'Drag handle' })}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        className="rounded-md border bg-background px-2 py-1 text-xs"
                        value={widget.span}
                        onChange={(e) => handleSizeChange(widget.id, Number(e.target.value))}
                      >
                        {spanOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                      {widget.height !== undefined && widget.height > 0 && (
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] uppercase tracking-wide">{t('common.height', { defaultValue: 'Height' })}</span>
                          <input
                            type="range"
                            min={120}
                            max={420}
                            step={10}
                            value={widget.height}
                            onChange={(e) => handleHeightChange(widget.id, Number(e.target.value))}
                          className="h-1 w-20"
                          />
                        </div>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-destructive"
                        onClick={() => handleRemoveWidget(widget.id)}
                      >
                        <X className="h-4 w-4" />
                        {t('dashboard.remove', { defaultValue: 'Remove' })}
                      </Button>
                    </div>
                  </div>
                )}
                {renderWidgetContent(widget)}
              </Card>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default Dashboard;
