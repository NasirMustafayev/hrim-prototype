/**
 * API service functions organized by domain
 * These functions handle all communication with the backend
 */

import { apiClient } from '../api-client';

// ==================== Auth ====================

export interface LoginCredentials {
  email: string;
  password: string;
  turnstileToken?: string;
}

export interface RegisterData {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  companyName: string;
  industry?: string;
  address?: string;
  turnstileToken?: string;
}

export interface AuthResponse {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    companyId: string;
    role?: string;
    companyRoleId?: string | null;
    companyRole?: CompanyRole | null;
  };
}

export type RolePermissions = {
  manageEmployees: boolean;
  manageAttendance: boolean;
  manageRecruitment: boolean;
  manageOrganization: boolean;
  manageSettings: boolean;
  canEditSalary: boolean;
  canExport: boolean;
  fields?: {
    employees?: {
      salary?: boolean;
      phone?: boolean;
      status?: boolean;
      department?: boolean;
    };
    attendance?: {
      checkInOut?: boolean;
      editRecords?: boolean;
    };
  };
};

export interface CompanyRole {
  id: string;
  name: string;
  description?: string | null;
  companyId: string;
  permissions: RolePermissions;
}

/** A company's permission override for one of the four built-in roles. */
export interface SystemRolePermission {
  role: 'ADMIN' | 'HR_MANAGER' | 'MANAGER' | 'USER';
  permissions: RolePermissions | Record<string, never>;
}

export interface CompanyUser {
  id: string;
  name: string;
  email: string;
  role?: string;
  companyRoleId?: string | null;
  companyRole?: CompanyRole | null;
}

// ==================== Admin (Owner) ====================

export interface AdminCompany {
  id: string;
  name: string;
  planType: 'FREE' | 'ADVANCED';
  employeeLimit: number | null;
  jobOpeningLimit: number | null;
  planExpiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: { users: number; employees: number; jobs: number };
}

export const adminApi = {
  login: async (password: string): Promise<{ token: string }> => {
    return apiClient.post<{ token: string }>('/admin/login', { password }, undefined, true);
  },
  getStats: async (token: string): Promise<any> => {
    return apiClient.get<any>('/admin/stats', {
      headers: { Authorization: `Bearer ${token}` },
    }, true);
  },
  getCompanies: async (token: string, search?: string): Promise<AdminCompany[]> => {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    return apiClient.get<AdminCompany[]>(`/admin/companies${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    }, true);
  },
  getCompany: async (token: string, id: string): Promise<any> => {
    return apiClient.get<any>(`/admin/companies/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    }, true);
  },
  updateCompanyPlan: async (token: string, id: string, data: { planType: 'FREE' | 'ADVANCED'; employeeLimit?: number | null; jobOpeningLimit?: number | null; subscriptionDuration?: 'MONTH' | 'YEAR' }) => {
    return apiClient.patch(`/admin/companies/${id}/plan`, data, {
      headers: { Authorization: `Bearer ${token}` },
    }, true);
  },
  deleteCompany: async (token: string, id: string): Promise<void> => {
    return apiClient.delete(`/admin/companies/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    }, true);
  },
  updateUser: async (token: string, id: string, data: { name?: string; email?: string; role?: string }) => {
    return apiClient.patch(`/admin/users/${id}`, data, {
      headers: { Authorization: `Bearer ${token}` },
    }, true);
  },
  deleteUser: async (token: string, id: string) => {
    return apiClient.delete(`/admin/users/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    }, true);
  },
};

export const authApi = {
  login: async (credentials: LoginCredentials): Promise<AuthResponse> => {
    return apiClient.post<AuthResponse>('/auth/login', credentials);
  },

  register: async (data: RegisterData): Promise<AuthResponse> => {
    return apiClient.post<AuthResponse>('/auth/register', data);
  },

  logout: async (): Promise<void> => {
    return apiClient.post('/auth/logout');
  },

  getCurrentUser: async (): Promise<AuthResponse['user']> => {
    return apiClient.get<AuthResponse['user']>('/auth/me');
  },

  updateProfile: async (data: { name?: string; email?: string }): Promise<AuthResponse['user']> => {
    return apiClient.patch<AuthResponse['user']>('/auth/me', data);
  },

  changePassword: async (data: { currentPassword: string; newPassword: string; confirmPassword: string }): Promise<void> => {
    return apiClient.post('/auth/change-password', data);
  },

  demoLogin: async (): Promise<AuthResponse> => {
    return apiClient.post<AuthResponse>('/auth/demo-login');
  },

  /** Always resolves, whether or not the address has an account. */
  forgotPassword: async (email: string): Promise<{ message: string }> => {
    return apiClient.post('/auth/forgot-password', { email });
  },

  resetPassword: async (token: string, newPassword: string): Promise<{ message: string }> => {
    return apiClient.post('/auth/reset-password', { token, newPassword });
  },
};

// ==================== Employees ====================

export interface Employee {
  id: string;
  name: string;
  email: string;
  position: string;
  departmentId: string;
  department?: {
    id: string;
    name: string;
  };
  status: 'ACTIVE' | 'INACTIVE' | 'ON_LEAVE';
  hireDate: string;
  phone?: string;
  avatar?: string;
  salary?: number | string;
}

/** Mirrors employeeSchema in server/src/routes/employees.routes.ts. */
export interface EmployeeCreateData {
  name: string;
  email: string;
  /** Clock-app password. Required on create, optional on update.  */
  password?: string;
  position: string;
  departmentId: string;
  phone?: string;
  hireDate: string;
  avatar?: string;
  /** Sent as a string; the server parses it. */
  salary?: string;
}

export interface EmployeesResponse {
  employees: Employee[];
  total: number;
  page: number;
  limit: number;
}

export const employeesApi = {
  getAll: async (params?: { page?: number; limit?: number; search?: string; departmentId?: string; position?: string; sort?: string }): Promise<EmployeesResponse> => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.search) queryParams.append('search', params.search);
    if (params?.departmentId) queryParams.append('departmentId', params.departmentId);
    if (params?.position) queryParams.append('position', params.position);
    if (params?.sort) queryParams.append('sort', params.sort);
    
    const query = queryParams.toString();
    return apiClient.get<EmployeesResponse>(`/employees${query ? `?${query}` : ''}`);
  },

  getById: async (id: string): Promise<Employee> => {
    return apiClient.get<Employee>(`/employees/${id}`);
  },

  create: async (data: EmployeeCreateData): Promise<Employee> => {
    return apiClient.post<Employee>('/employees', data);
  },

  update: async (id: string, data: Partial<EmployeeCreateData>): Promise<Employee> => {
    return apiClient.put<Employee>(`/employees/${id}`, data);
  },

  delete: async (id: string): Promise<void> => {
    return apiClient.delete(`/employees/${id}`);
  },

  calculateSalary: async (id: string, month?: string, year?: string): Promise<SalaryCalculation> => {
    const queryParams = new URLSearchParams();
    if (month) queryParams.append('month', month);
    if (year) queryParams.append('year', year);
    
    const query = queryParams.toString();
    return apiClient.get<SalaryCalculation>(`/employees/${id}/salary${query ? `?${query}` : ''}`);
  },
};

export interface SalaryCalculation {
  employeeId: string;
  employeeName: string;
  month: number;
  year: number;
  monthlySalary: number;
  expectedWorkingDays: number;
  expectedHours: number;
  actualHours: number;
  missingHours: number;
  absentDays: number;
  onLeaveDays: number;
  onVacationDays: number;
  overtimeHours: number;
  hourlyRate: number;
  deduction: number;
  finalSalary: number;
}

// ==================== Recruitment ====================

export interface Job {
  id: string;
  title: string;
  department: string;
  location: string;
  type: 'FULL_TIME' | 'PART_TIME' | 'CONTRACT';
  status: 'OPEN' | 'CLOSED' | 'DRAFT';
  description: string;
  requirements: string[];
  postedDate: string;
  applicantCount?: number;
}

export interface Applicant {
  id: string;
  jobId: string;
  name: string;
  email: string;
  phone?: string;
  resume?: string;
  coverLetter?: string;
  status: 'PENDING' | 'REVIEWED' | 'INTERVIEWED' | 'REJECTED' | 'HIRED';
  appliedDate: string;
}

export const recruitmentApi = {
  // Jobs
  getJobs: async (params?: { status?: string; search?: string }): Promise<Job[]> => {
    const queryParams = new URLSearchParams();
    if (params?.status) queryParams.append('status', params.status);
    if (params?.search) queryParams.append('search', params.search);
    
    const query = queryParams.toString();
    return apiClient.get<Job[]>(`/recruitment/jobs${query ? `?${query}` : ''}`);
  },

  getJob: async (id: string): Promise<Job> => {
    return apiClient.get<Job>(`/recruitment/jobs/${id}`);
  },

  createJob: async (data: Omit<Job, 'id' | 'postedDate'>): Promise<Job> => {
    return apiClient.post<Job>('/recruitment/jobs', data);
  },

  updateJob: async (id: string, data: Partial<Job>): Promise<Job> => {
    return apiClient.patch<Job>(`/recruitment/jobs/${id}`, data);
  },

  deleteJob: async (id: string): Promise<void> => {
    return apiClient.delete(`/recruitment/jobs/${id}`);
  },

  // Applicants
  getApplicants: async (jobId: string): Promise<Applicant[]> => {
    return apiClient.get<Applicant[]>(`/recruitment/jobs/${jobId}/applicants`);
  },

  getApplicant: async (jobId: string, applicantId: string): Promise<Applicant> => {
    return apiClient.get<Applicant>(`/recruitment/jobs/${jobId}/applicants/${applicantId}`);
  },

  updateApplicantStatus: async (
    jobId: string,
    applicantId: string,
    status: Applicant['status'],
    /** Sent with an INTERVIEWED move, or to record a reviewer score. */
    extra?: { interviewAt?: string | null; rating?: number | null }
  ): Promise<Applicant> => {
    return apiClient.patch<Applicant>(`/recruitment/jobs/${jobId}/applicants/${applicantId}`, {
      status,
      ...(extra ?? {}),
    });
  },
};

// ==================== Attendance ====================

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'ON_LEAVE' | 'ON_VACATION';
  hours?: number;
}

/** One entry in an attendance record's change history. */
export interface AttendanceAuditEntry {
  id: string;
  attendanceId: string | null;
  employeeId: string;
  employeeName: string;
  date: string;
  action: 'CHECK_IN' | 'CHECK_OUT' | 'MARK_ON_LEAVE' | 'MARK_ON_VACATION' | 'CLEAR';
  actorType: 'EMPLOYEE' | 'USER' | 'SYSTEM';
  actorId: string | null;
  actorName: string;
  before: { checkIn: string | null; checkOut: string | null; status: string | null; hours: number | null } | null;
  after: { checkIn: string | null; checkOut: string | null; status: string | null; hours: number | null } | null;
  createdAt: string;
}

export const attendanceApi = {
  // Change history for one attendance record — who edited it, and what changed.
  getRecordAudit: async (recordId: string): Promise<{ entries: AttendanceAuditEntry[] }> => {
    return apiClient.get<{ entries: AttendanceAuditEntry[] }>(`/attendance/${recordId}/audit`);
  },
  getRecords: async (params?: { 
    startDate?: string; 
    endDate?: string; 
    employeeId?: string;
  }): Promise<AttendanceRecord[]> => {
    const queryParams = new URLSearchParams();
    if (params?.startDate) queryParams.append('startDate', params.startDate);
    if (params?.endDate) queryParams.append('endDate', params.endDate);
    if (params?.employeeId) queryParams.append('employeeId', params.employeeId);
    
    const query = queryParams.toString();
    return apiClient.get<AttendanceRecord[]>(`/attendance${query ? `?${query}` : ''}`);
  },

  checkIn: async (params?: { 
    employeeId?: string; 
    date?: string; 
    checkInTime?: string;
  }): Promise<AttendanceRecord> => {
    return apiClient.post<AttendanceRecord>(`/attendance/check-in`, params || {});
  },

  checkOut: async (params?: { 
    employeeId?: string; 
    date?: string; 
    checkOutTime?: string;
  }): Promise<AttendanceRecord> => {
    return apiClient.post<AttendanceRecord>(`/attendance/check-out`, params || {});
  },

  markOnLeave: async (params: {
    employeeId: string;
    startDate: string;
    endDate: string;
  }): Promise<{ message: string; employeeName: string; datesMarked: number; startDate: string; endDate: string }> => {
    return apiClient.post(`/attendance/on-leave`, params);
  },

  markOnVacation: async (params: {
    employeeId: string;
    startDate: string;
    endDate: string;
  }): Promise<{ message: string; employeeName: string; datesMarked: number; startDate: string; endDate: string }> => {
    return apiClient.post(`/attendance/on-vacation`, params);
  },

  deleteRecord: async (recordId: string): Promise<AttendanceRecord> => {
    return apiClient.delete<AttendanceRecord>(`/attendance/${recordId}`);
  },
};

// ==================== Organization ====================

export interface Department {
  id: string;
  name: string;
  description?: string;
  /** null clears the head of department; undefined leaves it unchanged. */
  managerId?: string | null;
  managerName?: string;
  employeeCount?: number;
}

export interface OrganizationSettings {
  name: string; // Backend returns 'name' not 'companyName'
  logo?: string | null; // Base64 data URL or image URL
  industry?: string;
  address?: string;
  phone?: string;
  email?: string;
  workingDays?: number[]; // Array of weekday numbers (1=Monday, 7=Sunday)
  shiftStartTime?: string; // Time in HH:mm:ss format
  shiftEndTime?: string; // Time in HH:mm:ss format
  /**
   * The plan in force right now. The server downgrades this to FREE once
   * planExpiresAt has passed; purchasedPlanType is what was actually bought.
   */
  planType?: 'FREE' | 'ADVANCED';
  purchasedPlanType?: 'FREE' | 'ADVANCED';
  planExpired?: boolean;
  employeeLimit?: number | null;
  jobOpeningLimit?: number | null;
  planExpiresAt?: string | null;

  /** Onboarding answers. */
  size?: CompanySize | null;
  usagePurposes?: UsagePurpose[];
  onboardedAt?: string | null;
  onboardingComplete?: boolean;

  /** Clock-app kiosk configuration. */
  kioskMode?: boolean;
  kioskPhotoRequired?: boolean;

  /** Payroll jurisdiction. */
  taxCountry?: string;
  taxSettings?: Record<string, unknown> | null;
}

export const organizationApi = {
  getDepartments: async (): Promise<Department[]> => {
    return apiClient.get<Department[]>('/organization/departments');
  },

  createDepartment: async (data: Omit<Department, 'id'>): Promise<Department> => {
    return apiClient.post<Department>('/organization/departments', data);
  },

  updateDepartment: async (id: string, data: Partial<Department>): Promise<Department> => {
    return apiClient.patch<Department>(`/organization/departments/${id}`, data);
  },

  deleteDepartment: async (id: string): Promise<void> => {
    return apiClient.delete(`/organization/departments/${id}`);
  },

  getSettings: async (): Promise<OrganizationSettings> => {
    return apiClient.get<OrganizationSettings>('/organization/settings');
  },

  updateSettings: async (data: Partial<OrganizationSettings & { companyName?: string; logo?: string | null }>): Promise<OrganizationSettings> => {
    // Backend expects companyName but returns name
    const requestData: any = { ...data };
    if (requestData.name) {
      requestData.companyName = requestData.name;
      delete requestData.name;
    }
    // Logo can be passed directly
    if (requestData.logo !== undefined) {
      requestData.logo = requestData.logo || null;
    }
    return apiClient.put<OrganizationSettings>('/organization/settings', requestData);
  },

  uploadLogo: async (file: File): Promise<OrganizationSettings> => {
    const formData = new FormData();
    formData.append('logo', file);
    return apiClient.postFormData<OrganizationSettings>('/organization/settings/logo', formData);
  },

  deleteLogo: async (): Promise<OrganizationSettings> => {
    return apiClient.delete<OrganizationSettings>('/organization/settings/logo');
  },
};

// ==================== Roles & Permissions (Advanced) ====================

export const rolesApi = {
  getRoles: async (): Promise<CompanyRole[]> => {
    return apiClient.get<CompanyRole[]>('/roles');
  },
  createRole: async (data: { name: string; description?: string; permissions: RolePermissions }): Promise<CompanyRole> => {
    return apiClient.post<CompanyRole>('/roles', data);
  },
  updateRole: async (id: string, data: Partial<{ name: string; description?: string; permissions: RolePermissions }>): Promise<CompanyRole> => {
    return apiClient.patch<CompanyRole>(`/roles/${id}`, data);
  },
  deleteRole: async (id: string): Promise<void> => {
    return apiClient.delete(`/roles/${id}`);
  },
  listUsers: async (): Promise<CompanyUser[]> => {
    return apiClient.get<CompanyUser[]>('/auth/users');
  },
  updateUserRole: async (userId: string, data: { role?: string; companyRoleId?: string | null }): Promise<CompanyUser> => {
    return apiClient.patch<CompanyUser>(`/auth/users/${userId}/role`, data);
  },
  createUser: async (data: { name: string; email: string; password: string; role?: string; companyRoleId?: string | null }): Promise<CompanyUser> => {
    return apiClient.post<CompanyUser>('/auth/users', data);
  },
  // Permission overrides for the built-in roles. useSystemRoles/useUpdateSystemRole
  // referenced these two methods, which did not exist — the calls were unreachable
  // because no component uses those hooks yet.
  getSystemRoles: async (): Promise<SystemRolePermission[]> => {
    return apiClient.get<SystemRolePermission[]>('/roles/system');
  },
  updateSystemRole: async (role: string, data: { permissions: RolePermissions }): Promise<SystemRolePermission> => {
    return apiClient.patch<SystemRolePermission>(`/roles/system/${role}`, data);
  },
};

// ==================== Public (Careers) ====================

export interface PublicCompany {
  id: string;
  name: string;
  slug: string;
  logo?: string | null;
  industry?: string;
  address?: string;
  email?: string;
  phone?: string;
  /** Clock-app kiosk configuration, served unauthenticated. */
  kioskMode?: boolean;
  kioskPhotoRequired?: boolean;
  kioskPinSet?: boolean;
}

export interface PublicJob {
  id: string;
  title: string;
  department: string;
  location: string;
  type: 'FULL_TIME' | 'PART_TIME' | 'CONTRACT';
  status: 'OPEN' | 'CLOSED' | 'DRAFT';
  description: string;
  requirements: string[];
  postedDate: string;
  applicantCount?: number;
  company?: PublicCompany;
}

export interface ApplicationData {
  name: string;
  email: string;
  phone?: string;
  coverLetter?: string;
  resume?: string;
  turnstileToken?: string;
}

export const publicApi = {
  getCompany: async (companySlug: string): Promise<PublicCompany> => {
    return apiClient.get<PublicCompany>(`/public/companies/${encodeURIComponent(companySlug)}`, undefined, true);
  },

  getCompanyJobs: async (companySlug: string): Promise<PublicJob[]> => {
    return apiClient.get<PublicJob[]>(`/public/companies/${encodeURIComponent(companySlug)}/jobs`, undefined, true);
  },

  getPublicJob: async (jobId: string): Promise<PublicJob> => {
    return apiClient.get<PublicJob>(`/public/jobs/${jobId}`, undefined, true);
  },

  applyToJob: async (jobId: string, data: ApplicationData, resumeFile?: File): Promise<{ id: string; message: string }> => {
    if (resumeFile) {
      // Use FormData for file upload
      const formData = new FormData();
      formData.append('name', data.name);
      formData.append('email', data.email);
      if (data.phone) formData.append('phone', data.phone);
      if (data.coverLetter) formData.append('coverLetter', data.coverLetter);
      formData.append('resume', resumeFile);
      if (data.turnstileToken) formData.append('turnstileToken', data.turnstileToken);
      return apiClient.postFormData<{ id: string; message: string }>(`/public/jobs/${jobId}/apply`, formData, true);
    } else {
      // Use JSON for URL-based resume (legacy support)
      const jsonData: any = { ...data };
      if (data.resume) {
        jsonData.resumeUrl = data.resume;
        delete jsonData.resume;
      }
      return apiClient.post<{ id: string; message: string }>(`/public/jobs/${jobId}/apply`, jsonData, undefined, true);
    }
  },

  // Public attendance
  // Verifies one employee's clock credentials and returns a device token. The
  // server no longer exposes a company-wide employee list to anonymous callers.
  verifyClockEmployee: async (
    companySlug: string,
    employeeEmail: string,
    password: string
  ): Promise<{ id: string; name: string; position: string; clockToken: string }> => {
    return apiClient.post(`/public/employees/verify`, { companySlug, employeeEmail, password }, undefined, true);
  },

  /** `photo` is a JPEG data URL from the kiosk camera; required by some companies. */
  publicCheckIn: async (companySlug: string, employeeEmail: string, password: string, photo?: string | null): Promise<AttendanceRecord> => {
    return apiClient.post<AttendanceRecord>(`/public/attendance/check-in`, { companySlug, employeeEmail, password, ...(photo ? { photo } : {}) }, undefined, true);
  },

  publicCheckOut: async (companySlug: string, employeeEmail: string, password: string, photo?: string | null): Promise<AttendanceRecord> => {
    return apiClient.post<AttendanceRecord>(`/public/attendance/check-out`, { companySlug, employeeEmail, password, ...(photo ? { photo } : {}) }, undefined, true);
  },

  // Identified by the clock token, so the employee's email is no longer placed
  // in a URL (and with it, browser history and server access logs).
  getTodayAttendance: async (clockToken: string): Promise<AttendanceRecord | null> => {
    return apiClient.get<AttendanceRecord | null>(
      `/public/attendance/today`,
      { headers: { Authorization: `Bearer ${clockToken}` } },
      true
    );
  },
};

// ==================== Notifications ====================

export interface Notification {
  id: string;
  companyId: string;
  userId?: string | null;
  type: 'CHECK_IN' | 'CHECK_OUT' | 'NEW_APPLICANT' | 'NEW_EMPLOYEE';
  title: string;
  description?: string | null;
  data?: Record<string, unknown>;
  read: boolean;
  createdAt: string;
}

export const notificationsApi = {
  list: async (limit?: number, unread?: boolean): Promise<Notification[]> => {
    const params = new URLSearchParams();
    if (limit) params.append('limit', String(limit));
    if (unread) params.append('unread', 'true');
    const query = params.toString();
    return apiClient.get<Notification[]>(`/notifications${query ? `?${query}` : ''}`);
  },
  markRead: async (id: string) => {
    return apiClient.post(`/notifications/${id}/read`, {});
  },
  markAllRead: async () => {
    return apiClient.post(`/notifications/read-all`, {});
  },
};


// ==================== Onboarding, holidays & kiosk ====================

export type CompanySize =
  | 'SIZE_1_10'
  | 'SIZE_11_50'
  | 'SIZE_51_200'
  | 'SIZE_201_500'
  | 'SIZE_500_PLUS';

export type UsagePurpose =
  | 'ATTENDANCE'
  | 'RECRUITMENT'
  | 'PAYROLL'
  | 'LEAVE'
  | 'ORG_DIRECTORY';

export interface OnboardingAnswers {
  industry: string;
  size: CompanySize;
  usagePurposes: UsagePurpose[];
  workingDays?: number[];
  shiftStartTime?: string;
  shiftEndTime?: string;
  taxCountry?: string;
}

export interface Holiday {
  id: string;
  date: string;
  name: string;
  recurring: boolean;
}

export const onboardingApi = {
  submit: async (data: OnboardingAnswers) => {
    return apiClient.post('/organization/onboarding', data);
  },
};

export const holidaysApi = {
  list: async (year: number): Promise<{ year: number; holidays: Array<{ date: string; name: string }>; stored: Holiday[] }> => {
    return apiClient.get(`/organization/holidays?year=${year}`);
  },
  create: async (data: { date: string; name: string; recurring: boolean }): Promise<Holiday> => {
    return apiClient.post('/organization/holidays', data);
  },
  remove: async (id: string) => {
    return apiClient.delete(`/organization/holidays/${id}`);
  },
  seed: async (year: number): Promise<{ year: number; added: number }> => {
    return apiClient.post('/organization/holidays/seed', { year });
  },
};

export const kioskApi = {
  update: async (data: { kioskMode: boolean; kioskPhotoRequired: boolean; kioskPin?: string | null }) => {
    return apiClient.put('/organization/kiosk', data);
  },
};

// ==================== Leave ====================

export type LeaveType = 'ANNUAL' | 'SICK' | 'UNPAID' | 'PARENTAL' | 'OTHER';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employee?: { id: string; name: string; position: string; email?: string };
  type: LeaveType;
  startDate: string;
  endDate: string;
  days: number;
  reason?: string | null;
  status: LeaveStatus;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  createdAt: string;
}

export interface LeaveBalance {
  type: LeaveType;
  entitledDays: number;
  carriedOverDays: number;
  approvedDays: number;
  pendingDays: number;
  remainingDays: number;
}

export const leaveApi = {
  list: async (params?: { status?: string; employeeId?: string; year?: number }): Promise<{ requests: LeaveRequest[] }> => {
    const q = new URLSearchParams();
    if (params?.status) q.append('status', params.status);
    if (params?.employeeId) q.append('employeeId', params.employeeId);
    if (params?.year) q.append('year', String(params.year));
    const query = q.toString();
    return apiClient.get(`/leave${query ? `?${query}` : ''}`);
  },
  balance: async (employeeId: string, year: number): Promise<{ employee: { id: string; name: string }; year: number; balances: LeaveBalance[] }> => {
    return apiClient.get(`/leave/balance/${employeeId}?year=${year}`);
  },
  create: async (data: { employeeId: string; type: LeaveType; startDate: string; endDate: string; reason?: string }): Promise<LeaveRequest> => {
    return apiClient.post('/leave', data);
  },
  review: async (id: string, data: { status: 'APPROVED' | 'REJECTED' | 'CANCELLED'; reviewNote?: string }): Promise<LeaveRequest> => {
    return apiClient.patch(`/leave/${id}`, data);
  },
  setBalance: async (employeeId: string, data: { year: number; type: LeaveType; entitledDays: number; carriedOverDays?: number }) => {
    return apiClient.put(`/leave/balance/${employeeId}`, data);
  },
};

// ==================== Payroll ====================

export interface PayslipRow {
  employeeId: string;
  employeeName: string;
  position: string;
  baseSalary: number;
  expectedDays: number;
  workedDays: number;
  absentDays: number;
  leaveDays: number;
  vacationDays: number;
  holidayDays: number;
  grossPay: number;
  incomeTax: number;
  socialInsurance: number;
  unemploymentInsurance: number;
  medicalInsurance: number;
  totalDeductions: number;
  netPay: number;
  employerSocialInsurance: number;
  employerUnemploymentInsurance: number;
  employerMedicalInsurance: number;
  employerCost: number;
  breakdown?: Record<string, unknown>;
}

export interface PayrollPreview {
  year: number;
  month: number;
  expectedDays: number;
  holidayDays: number;
  currency: string;
  taxTable: { id: string; label: string };
  rows: PayslipRow[];
}

export interface PayrollRun {
  id: string;
  year: number;
  month: number;
  status: 'DRAFT' | 'FINALISED';
  currency: string;
  createdByName?: string | null;
  finalisedAt?: string | null;
  createdAt: string;
  payslips?: PayslipRow[];
  _count?: { payslips: number };
}

export const payrollApi = {
  preview: async (year: number, month: number): Promise<PayrollPreview> => {
    return apiClient.post('/payroll/preview', { year, month });
  },
  listRuns: async (): Promise<{ runs: PayrollRun[] }> => {
    return apiClient.get('/payroll/runs');
  },
  getRun: async (id: string): Promise<PayrollRun> => {
    return apiClient.get(`/payroll/runs/${id}`);
  },
  createRun: async (year: number, month: number): Promise<PayrollRun> => {
    return apiClient.post('/payroll/runs', { year, month });
  },
  finalise: async (id: string): Promise<PayrollRun> => {
    return apiClient.post(`/payroll/runs/${id}/finalise`, {});
  },
  discard: async (id: string) => {
    return apiClient.delete(`/payroll/runs/${id}`);
  },
  employeePayslips: async (employeeId: string) => {
    return apiClient.get(`/payroll/employees/${employeeId}/payslips`);
  },
};

// ==================== Employee documents ====================

export interface EmployeeDocument {
  id: string;
  name: string;
  category: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedByName?: string | null;
  createdAt: string;
}

export const documentsApi = {
  list: async (employeeId: string): Promise<{ documents: EmployeeDocument[] }> => {
    return apiClient.get(`/documents/employees/${employeeId}`);
  },
  upload: async (employeeId: string, file: File, name: string, category: string): Promise<EmployeeDocument> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('name', name);
    formData.append('category', category);
    return apiClient.postFormData(`/documents/employees/${employeeId}`, formData);
  },
  remove: async (id: string) => {
    return apiClient.delete(`/documents/${id}`);
  },
};

// ==================== Upgrade requests ====================

export const upgradeApi = {
  request: async (data: { contactEmail: string; contactPhone?: string; message?: string }) => {
    return apiClient.post('/upgrade', data);
  },
  current: async () => {
    return apiClient.get('/upgrade');
  },
};

// ==================== Applicant notes ====================

export interface ApplicantNote {
  id: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export const applicantNotesApi = {
  list: async (jobId: string, applicantId: string): Promise<{ notes: ApplicantNote[] }> => {
    return apiClient.get(`/recruitment/jobs/${jobId}/applicants/${applicantId}/notes`);
  },
  create: async (jobId: string, applicantId: string, body: string): Promise<ApplicantNote> => {
    return apiClient.post(`/recruitment/jobs/${jobId}/applicants/${applicantId}/notes`, { body });
  },
};

// ==================== Clock-in photos ====================

export interface ClockPhoto {
  id: string;
  kind: 'CHECK_IN' | 'CHECK_OUT';
  capturedAt: string;
  url: string;
}

export const clockPhotosApi = {
  forRecord: async (attendanceId: string): Promise<{ photos: ClockPhoto[] }> => {
    return apiClient.get(`/attendance/${attendanceId}/photos`);
  },
};

// ==================== Employee self-service (clock app) ====================

export interface SelfAttendanceRecord {
  id: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  status: string;
  hours: number | null;
}

export interface SelfPayslip {
  id: string;
  baseSalary: string | number;
  expectedDays: number;
  workedDays: number;
  absentDays: number;
  grossPay: string | number;
  incomeTax: string | number;
  socialInsurance: string | number;
  unemploymentInsurance: string | number;
  medicalInsurance: string | number;
  totalDeductions: string | number;
  netPay: string | number;
  payrollRun: { year: number; month: number; currency: string };
}

/**
 * Reads authorised by the clock device token rather than a company session.
 * The token names one employee, so these can only ever return that person's own
 * data — there is no id in the request to point somewhere else.
 */
export const selfServiceApi = {
  attendanceHistory: async (
    clockToken: string,
    days = 30
  ): Promise<{ employee: { id: string; name: string; position: string }; records: SelfAttendanceRecord[] }> => {
    return apiClient.get(
      `/public/attendance/history?days=${days}`,
      { headers: { Authorization: `Bearer ${clockToken}` } },
      true
    );
  },

  payslips: async (clockToken: string): Promise<{ payslips: SelfPayslip[] }> => {
    return apiClient.get(
      `/public/payslips`,
      { headers: { Authorization: `Bearer ${clockToken}` } },
      true
    );
  },
};
