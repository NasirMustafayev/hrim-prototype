/**
 * React Query hooks for API calls
 * These hooks wrap the API functions with React Query for caching and state management
 */

import { useQuery, useMutation, useQueryClient, UseQueryOptions, UseMutationOptions } from '@tanstack/react-query';
import { authApi, employeesApi, recruitmentApi, attendanceApi, organizationApi, publicApi, rolesApi, adminApi, notificationsApi, onboardingApi, holidaysApi, kioskApi, leaveApi, payrollApi, documentsApi, upgradeApi, applicantNotesApi, clockPhotosApi, selfServiceApi } from '@/lib/api';
import type {
  Applicant,
  AttendanceRecord,
  LeaveType,
  Notification as ApiNotification,
  OnboardingAnswers,
  PublicCompany,
} from '@/lib/api';

// ==================== Auth Hooks ====================

export const useLogin = (options?: UseMutationOptions<any, Error, any>) => {
  return useMutation({
    mutationFn: authApi.login,
    ...options,
  });
};

export const useRegister = (options?: UseMutationOptions<any, Error, any>) => {
  return useMutation({
    mutationFn: authApi.register,
    ...options,
  });
};

export const useCurrentUser = (options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>) => {
  return useQuery({
    queryKey: ['auth', 'me'],
    queryFn: authApi.getCurrentUser,
    ...options,
  });
};

export const useUpdateProfile = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.updateProfile,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
};

export const useChangePassword = () => {
  return useMutation({
    mutationFn: authApi.changePassword,
  });
};

export const useDemoLogin = (options?: UseMutationOptions<any, Error, void>) => {
  return useMutation({
    mutationFn: authApi.demoLogin,
    ...options,
  });
};

// ==================== Employee Hooks ====================

export const useEmployees = (params?: { page?: number; limit?: number; search?: string; departmentId?: string; position?: string; sort?: string }) => {
  return useQuery({
    queryKey: ['employees', params],
    queryFn: () => employeesApi.getAll(params),
  });
};

export const useEmployee = (id: string) => {
  return useQuery({
    queryKey: ['employees', id],
    queryFn: () => employeesApi.getById(id),
    enabled: !!id,
  });
};

export const useCreateEmployee = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: employeesApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });
};

export const useUpdateEmployee = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof employeesApi.update>[1] }) =>
      employeesApi.update(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['employees', variables.id] });
    },
  });
};

export const useDeleteEmployee = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: employeesApi.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });
};

export const useEmployeeSalary = (id: string, month?: string, year?: string) => {
  return useQuery({
    queryKey: ['employees', id, 'salary', month, year],
    queryFn: () => employeesApi.calculateSalary(id, month, year),
    enabled: !!id,
  });
};

// ==================== Recruitment Hooks ====================

export const useJobs = (params?: { status?: string; search?: string }) => {
  return useQuery({
    queryKey: ['recruitment', 'jobs', params],
    queryFn: () => recruitmentApi.getJobs(params),
  });
};

export const useJob = (id: string) => {
  return useQuery({
    queryKey: ['recruitment', 'jobs', id],
    queryFn: () => recruitmentApi.getJob(id),
    enabled: !!id,
  });
};

export const useCreateJob = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: recruitmentApi.createJob,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recruitment', 'jobs'] });
    },
  });
};

export const useUpdateJob = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof recruitmentApi.updateJob>[1] }) =>
      recruitmentApi.updateJob(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['recruitment', 'jobs'] });
      queryClient.invalidateQueries({ queryKey: ['recruitment', 'jobs', variables.id] });
    },
  });
};

export const useDeleteJob = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: recruitmentApi.deleteJob,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recruitment', 'jobs'] });
    },
  });
};

export const useApplicants = (jobId: string) => {
  return useQuery({
    queryKey: ['recruitment', 'jobs', jobId, 'applicants'],
    queryFn: () => recruitmentApi.getApplicants(jobId),
    enabled: !!jobId,
  });
};

export const useApplicant = (jobId: string, applicantId: string) => {
  return useQuery({
    queryKey: ['recruitment', 'jobs', jobId, 'applicants', applicantId],
    queryFn: () => recruitmentApi.getApplicant(jobId, applicantId),
    enabled: !!jobId && !!applicantId,
  });
};

export const useUpdateApplicantStatus = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      jobId,
      applicantId,
      status,
      interviewAt,
      rating,
    }: {
      jobId: string;
      applicantId: string;
      status: Applicant['status'];
      interviewAt?: string | null;
      rating?: number | null;
    }) =>
      recruitmentApi.updateApplicantStatus(jobId, applicantId, status, { interviewAt, rating }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['recruitment', 'jobs', variables.jobId, 'applicants'] });
      queryClient.invalidateQueries({ queryKey: ['recruitment', 'jobs', variables.jobId, 'applicants', variables.applicantId] });
    },
  });
};

// ==================== Attendance Hooks ====================

export const useAttendance = (
  params?: { startDate?: string; endDate?: string; employeeId?: string },
  options?: Omit<UseQueryOptions<AttendanceRecord[], Error>, 'queryKey' | 'queryFn'>
) => {
  return useQuery({
    queryKey: ['attendance', params],
    queryFn: () => attendanceApi.getRecords(params),
    ...options,
  });
};

export const useAttendanceRecordAudit = (recordId: string | null) => {
  return useQuery({
    queryKey: ['attendance', 'audit', recordId],
    queryFn: () => attendanceApi.getRecordAudit(recordId!),
    enabled: !!recordId,
  });
};

export const useCheckIn = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params?: { employeeId?: string; date?: string; checkInTime?: string }) => 
      attendanceApi.checkIn(params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
  });
};

export const useCheckOut = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params?: { employeeId?: string; date?: string; checkOutTime?: string }) => 
      attendanceApi.checkOut(params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
  });
};

export const useDeleteAttendanceRecord = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (recordId: string) => attendanceApi.deleteRecord(recordId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
  });
};

// ==================== Organization Hooks ====================

export const useDepartments = () => {
  return useQuery({
    queryKey: ['organization', 'departments'],
    queryFn: organizationApi.getDepartments,
  });
};

export const useCreateDepartment = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: organizationApi.createDepartment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organization', 'departments'] });
    },
  });
};

export const useUpdateDepartment = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof organizationApi.updateDepartment>[1] }) =>
      organizationApi.updateDepartment(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organization', 'departments'] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });
};

export const useDeleteDepartment = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: organizationApi.deleteDepartment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organization', 'departments'] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });
};

export const useOrganizationSettings = () => {
  return useQuery({
    queryKey: ['organization', 'settings'],
    queryFn: organizationApi.getSettings,
  });
};

export const useUpdateOrganizationSettings = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: organizationApi.updateSettings,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organization', 'settings'] });
    },
  });
};

export const useUploadLogo = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: organizationApi.uploadLogo,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organization', 'settings'] });
    },
  });
};

export const useDeleteLogo = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: organizationApi.deleteLogo,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organization', 'settings'] });
    },
  });
};

// ==================== Notifications ====================

export const useNotifications = (
  options?: { limit?: number; unread?: boolean } & Omit<
    UseQueryOptions<ApiNotification[], Error>,
    'queryKey' | 'queryFn'
  >
) => {
  const { limit, unread, ...queryOptions } = options || {};
  return useQuery({
    queryKey: ['notifications', { limit, unread }],
    queryFn: () => notificationsApi.list(limit, unread),
    refetchInterval: 60000,
    ...queryOptions,
  });
};

export const useMarkNotificationRead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
};

export const useMarkAllNotificationsRead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
};

// ==================== Roles & Permissions (Advanced) ====================

export const useRoles = (options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>) => {
  return useQuery({
    queryKey: ['roles'],
    queryFn: rolesApi.getRoles,
    ...options,
  });
};

export const useCreateRole = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: rolesApi.createRole,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['roles'] });
    },
  });
};

export const useUpdateRole = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof rolesApi.updateRole>[1] }) =>
      rolesApi.updateRole(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      queryClient.invalidateQueries({ queryKey: ['company-users'] });
    },
  });
};

export const useDeleteRole = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: rolesApi.deleteRole,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      queryClient.invalidateQueries({ queryKey: ['company-users'] });
    },
  });
};

export const useCompanyUsers = (options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>) => {
  return useQuery({
    queryKey: ['company-users'],
    queryFn: rolesApi.listUsers,
    ...options,
  });
};

export const useUpdateUserRole = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, data }: { userId: string; data: Parameters<typeof rolesApi.updateUserRole>[1] }) =>
      rolesApi.updateUserRole(userId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company-users'] });
    },
  });
};

export const useCreateUser = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: rolesApi.createUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company-users'] });
    },
  });
};

export const useSystemRoles = (options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>) => {
  return useQuery({
    queryKey: ['roles', 'system'],
    queryFn: rolesApi.getSystemRoles,
    ...options,
  });
};

export const useUpdateSystemRole = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ role, data }: { role: string; data: Parameters<typeof rolesApi.updateSystemRole>[1] }) =>
      rolesApi.updateSystemRole(role, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['roles', 'system'] });
    },
  });
};

// ==================== Admin (Owner) Hooks ====================

export const useAdminStats = (token: string | null, options?: UseQueryOptions<any, Error>) => {
  return useQuery({
    queryKey: ['admin', 'stats', token],
    queryFn: () => adminApi.getStats(token || ''),
    enabled: Boolean(token),
    ...options,
  });
};

export const useAdminCompanies = (token: string | null, search?: string, options?: UseQueryOptions<any, Error>) => {
  return useQuery({
    queryKey: ['admin', 'companies', token, search],
    queryFn: () => adminApi.getCompanies(token || '', search),
    enabled: Boolean(token),
    ...options,
  });
};

export const useAdminCompany = (token: string | null, id: string | null, options?: UseQueryOptions<any, Error>) => {
  return useQuery({
    queryKey: ['admin', 'company', id, token],
    queryFn: () => adminApi.getCompany(token || '', id || ''),
    enabled: Boolean(token) && Boolean(id),
    ...options,
  });
};

export const useAdminUpdateCompanyPlan = (token: string | null) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof adminApi.updateCompanyPlan>[2] }) =>
      adminApi.updateCompanyPlan(token || '', id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'companies'] });
    },
  });
};

export const useAdminDeleteCompany = (token: string | null) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminApi.deleteCompany(token || '', id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'companies'] });
    },
  });
};

export const useAdminUpdateUser = (token: string | null) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof adminApi.updateUser>[2] }) =>
      adminApi.updateUser(token || '', id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'company'] });
    },
  });
};

export const useAdminDeleteUser = (token: string | null) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminApi.deleteUser(token || '', id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'company'] });
    },
  });
};

// ==================== Public (Careers) Hooks ====================

export const usePublicCompany = (
  companySlug: string,
  options?: Omit<UseQueryOptions<PublicCompany, Error>, 'queryKey' | 'queryFn'>
) => {
  return useQuery({
    queryKey: ['public', 'companies', companySlug],
    queryFn: () => publicApi.getCompany(companySlug),
    enabled: !!companySlug,
    ...options,
  });
};

export const usePublicCompanyJobs = (companySlug: string) => {
  return useQuery({
    queryKey: ['public', 'companies', companySlug, 'jobs'],
    queryFn: () => publicApi.getCompanyJobs(companySlug),
    enabled: !!companySlug,
  });
};

export const usePublicJob = (jobId: string) => {
  return useQuery({
    queryKey: ['public', 'jobs', jobId],
    queryFn: () => publicApi.getPublicJob(jobId),
    enabled: !!jobId,
    retry: 1,
  });
};

export const useApplyToJob = () => {
  return useMutation({
    mutationFn: ({ jobId, data, resumeFile }: { jobId: string; data: any; resumeFile?: File }) => 
      publicApi.applyToJob(jobId, data, resumeFile),
  });
};

export const useVerifyClockEmployee = () => {
  return useMutation({
    mutationFn: ({ companySlug, employeeEmail, password }: { companySlug: string; employeeEmail: string; password: string }) =>
      publicApi.verifyClockEmployee(companySlug, employeeEmail, password),
  });
};

export const usePublicCheckIn = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ companySlug, employeeEmail, password, photo }: { companySlug: string; employeeEmail: string; password: string; photo?: string | null }) =>
      publicApi.publicCheckIn(companySlug, employeeEmail, password, photo),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['public', 'attendance', 'today'] });
      // The employee's own history shows today too; without this it kept the
      // pre-check-out row until the page was reloaded.
      queryClient.invalidateQueries({ queryKey: ['self'] });
    },
  });
};

export const usePublicCheckOut = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ companySlug, employeeEmail, password, photo }: { companySlug: string; employeeEmail: string; password: string; photo?: string | null }) =>
      publicApi.publicCheckOut(companySlug, employeeEmail, password, photo),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['public', 'attendance', 'today'] });
      // The employee's own history shows today too; without this it kept the
      // pre-check-out row until the page was reloaded.
      queryClient.invalidateQueries({ queryKey: ['self'] });
    },
  });
};

export const usePublicTodayAttendance = (
  clockToken: string,
  options?: Omit<UseQueryOptions<AttendanceRecord | null, Error>, 'queryKey' | 'queryFn'>
) => {
  return useQuery({
    // Keyed by token: a device switched to another employee must not show the
    // previous person's day from cache while the refetch is in flight.
    queryKey: ['public', 'attendance', 'today', clockToken],
    queryFn: () => publicApi.getTodayAttendance(clockToken),
    enabled: !!clockToken,
    refetchInterval: 30000, // Refetch every 30 seconds
    ...options,
  });
};


// ==================== Password reset ====================

export const useForgotPassword = () =>
  useMutation({ mutationFn: (email: string) => authApi.forgotPassword(email) });

export const useResetPassword = () =>
  useMutation({
    mutationFn: ({ token, newPassword }: { token: string; newPassword: string }) =>
      authApi.resetPassword(token, newPassword),
  });

// ==================== Onboarding ====================

export const useSubmitOnboarding = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: OnboardingAnswers) => onboardingApi.submit(data),
    onSuccess: () => {
      // The sidebar and the onboarding gate both read organisation settings.
      queryClient.invalidateQueries({ queryKey: ['organization', 'settings'] });
    },
  });
};

// ==================== Holidays ====================

export const useHolidays = (year: number) =>
  useQuery({
    queryKey: ['organization', 'holidays', year],
    queryFn: () => holidaysApi.list(year),
  });

export const useCreateHoliday = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: holidaysApi.create,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['organization', 'holidays'] }),
  });
};

export const useDeleteHoliday = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: holidaysApi.remove,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['organization', 'holidays'] }),
  });
};

export const useSeedHolidays = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (year: number) => holidaysApi.seed(year),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['organization', 'holidays'] }),
  });
};

// ==================== Kiosk ====================

export const useUpdateKiosk = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: kioskApi.update,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['organization', 'settings'] }),
  });
};

// ==================== Leave ====================

export const useLeaveRequests = (params?: { status?: string; employeeId?: string; year?: number }) =>
  useQuery({
    queryKey: ['leave', params ?? {}],
    queryFn: () => leaveApi.list(params),
  });

export const useLeaveBalance = (employeeId: string | undefined, year: number) =>
  useQuery({
    queryKey: ['leave', 'balance', employeeId, year],
    queryFn: () => leaveApi.balance(employeeId!, year),
    enabled: Boolean(employeeId),
  });

export const useCreateLeaveRequest = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: leaveApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leave'] });
      // Approving writes attendance rows, so the grid is stale too.
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
  });
};

export const useReviewLeaveRequest = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; status: 'APPROVED' | 'REJECTED' | 'CANCELLED'; reviewNote?: string }) =>
      leaveApi.review(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leave'] });
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
  });
};

export const useSetLeaveBalance = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ employeeId, ...data }: { employeeId: string; year: number; type: LeaveType; entitledDays: number; carriedOverDays?: number }) =>
      leaveApi.setBalance(employeeId, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['leave', 'balance'] }),
  });
};

// ==================== Payroll ====================

export const usePayrollPreview = (year: number, month: number, enabled = true) =>
  useQuery({
    queryKey: ['payroll', 'preview', year, month],
    queryFn: () => payrollApi.preview(year, month),
    enabled,
  });

export const usePayrollRuns = () =>
  useQuery({ queryKey: ['payroll', 'runs'], queryFn: payrollApi.listRuns });

export const usePayrollRun = (id: string | undefined) =>
  useQuery({
    queryKey: ['payroll', 'runs', id],
    queryFn: () => payrollApi.getRun(id!),
    enabled: Boolean(id),
  });

export const useCreatePayrollRun = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ year, month }: { year: number; month: number }) =>
      payrollApi.createRun(year, month),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['payroll'] }),
  });
};

export const useFinalisePayrollRun = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => payrollApi.finalise(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['payroll'] }),
  });
};

export const useDiscardPayrollRun = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => payrollApi.discard(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['payroll'] }),
  });
};

// ==================== Employee documents ====================

export const useEmployeeDocuments = (employeeId: string | undefined) =>
  useQuery({
    queryKey: ['documents', employeeId],
    queryFn: () => documentsApi.list(employeeId!),
    enabled: Boolean(employeeId),
  });

export const useUploadDocument = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ employeeId, file, name, category }: { employeeId: string; file: File; name: string; category: string }) =>
      documentsApi.upload(employeeId, file, name, category),
    onSuccess: (_d, vars) =>
      queryClient.invalidateQueries({ queryKey: ['documents', vars.employeeId] }),
  });
};

export const useDeleteDocument = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => documentsApi.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['documents'] }),
  });
};

// ==================== Upgrade ====================

export const useUpgradeRequest = () =>
  useQuery({ queryKey: ['upgrade'], queryFn: upgradeApi.current });

export const useRequestUpgrade = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: upgradeApi.request,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['upgrade'] }),
  });
};

// ==================== Applicant notes ====================

export const useApplicantNotes = (jobId: string | undefined, applicantId: string | undefined) =>
  useQuery({
    queryKey: ['applicant-notes', jobId, applicantId],
    queryFn: () => applicantNotesApi.list(jobId!, applicantId!),
    enabled: Boolean(jobId && applicantId),
  });

export const useCreateApplicantNote = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ jobId, applicantId, body }: { jobId: string; applicantId: string; body: string }) =>
      applicantNotesApi.create(jobId, applicantId, body),
    onSuccess: (_d, vars) =>
      queryClient.invalidateQueries({ queryKey: ['applicant-notes', vars.jobId, vars.applicantId] }),
  });
};

// ==================== Clock-in photos ====================

export const useClockPhotos = (attendanceId: string | undefined, enabled = true) =>
  useQuery({
    queryKey: ['clock-photos', attendanceId],
    queryFn: () => clockPhotosApi.forRecord(attendanceId!),
    enabled: Boolean(attendanceId) && enabled,
  });

// ==================== Employee self-service ====================

export const useSelfAttendanceHistory = (clockToken: string | null, days = 30) =>
  useQuery({
    // Keyed by token so a shared device never serves one employee the cached
    // history of whoever was signed in before them.
    queryKey: ['self', 'attendance', clockToken, days],
    queryFn: () => selfServiceApi.attendanceHistory(clockToken!, days),
    enabled: Boolean(clockToken),
  });

export const useSelfPayslips = (clockToken: string | null) =>
  useQuery({
    queryKey: ['self', 'payslips', clockToken],
    queryFn: () => selfServiceApi.payslips(clockToken!),
    enabled: Boolean(clockToken),
  });
