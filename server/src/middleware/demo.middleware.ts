/**
 * Demo Mode Middleware
 * Intercepts database operations for demo accounts and stores changes in memory
 * Changes are session-based and don't persist to the database
 *
 * Demo data is fully in-memory and no longer pulls from the real database.
 * A fresh demo store is recreated for each session (when the user logs in/out).
 */

import type { PrismaClient, EmployeeStatus, JobType, JobStatus, ApplicantStatus, AttendanceStatus } from '@prisma/client';

export const DEMO_COMPANY_ID = 'demo-company-id';
export const DEMO_COMPANY_SLUG = 'demo-corp';
export const DEMO_COMPANY_NAME = 'Demo Corp';
export const DEMO_USER_ID = 'demo-user-id';
const demoCompanyIds = new Set<string>([DEMO_COMPANY_ID]);

type DemoStore = {
  employees: Map<string, any>;
  attendance: Map<string, any>;
  jobs: Map<string, any>;
  applicants: Map<string, any>;
  departments: Map<string, any>;
  company: any;
  lastUpdated: Date;
  initialized: boolean;
};

// In-memory storage for demo data (per company)
const demoDataStore = new Map<string, DemoStore>();

// Pre-seeded demo data (kept immutable and cloned into stores)
const DEMO_DEPARTMENTS = [
  { id: 'demo-dept-hr', name: 'Human Resources', description: 'People operations', companyId: DEMO_COMPANY_ID, createdAt: new Date(), updatedAt: new Date() },
  { id: 'demo-dept-eng', name: 'Engineering', description: 'Product development', companyId: DEMO_COMPANY_ID, createdAt: new Date(), updatedAt: new Date() },
  { id: 'demo-dept-sales', name: 'Sales', description: 'Revenue and partnerships', companyId: DEMO_COMPANY_ID, createdAt: new Date(), updatedAt: new Date() },
  { id: 'demo-dept-support', name: 'Customer Success', description: 'Support and onboarding', companyId: DEMO_COMPANY_ID, createdAt: new Date(), updatedAt: new Date() },
  { id: 'demo-dept-fin', name: 'Finance', description: 'Billing and payroll', companyId: DEMO_COMPANY_ID, createdAt: new Date(), updatedAt: new Date() },
];

const DEMO_PASSWORD_HASH = '$2a$10$NEHtEzEgTNkUoN8v.Xvr0eDkk/fIKCzSOOSjYkSrko4lDQw2Eka1S'; // "password"

const employeeSeeds = [
  ['Alex Johnson', 'alex@demo.corp', 'HR Manager', 'demo-dept-hr', '2023-06-01', '+1 555-0001'],
  ['Jamie Lee', 'jamie@demo.corp', 'Senior Engineer', 'demo-dept-eng', '2023-01-15', '+1 555-0002'],
  ['Taylor Smith', 'taylor@demo.corp', 'Account Executive', 'demo-dept-sales', '2022-11-20', '+1 555-0003'],
  ['Jordan Lee', 'jordan@demo.corp', 'Backend Engineer', 'demo-dept-eng', '2024-04-10', '+1 555-0004'],
  ['Morgan Patel', 'morgan@demo.corp', 'Customer Success Lead', 'demo-dept-support', '2023-08-18', '+1 555-0005'],
  ['Riley Chen', 'riley@demo.corp', 'Data Analyst', 'demo-dept-fin', '2024-06-02', '+1 555-0006'],
  ['Chris Martin', 'chris@demo.corp', 'QA Engineer', 'demo-dept-eng', '2024-09-14', '+1 555-0007'],
  ['Priya Desai', 'priya@demo.corp', 'HR Specialist', 'demo-dept-hr', '2024-03-12', '+1 555-0008'],
  ['Dylan Carter', 'dylan@demo.corp', 'Customer Success Manager', 'demo-dept-support', '2024-02-01', '+1 555-0009'],
  ['Casey Nguyen', 'casey@demo.corp', 'Sales Development Rep', 'demo-dept-sales', '2024-05-20', '+1 555-0010'],
  ['Alex Kim', 'alex.kim@demo.corp', 'Data Analyst', 'demo-dept-fin', '2024-07-08', '+1 555-0011'],
  ['Jamie Patel', 'jamie.patel@demo.corp', 'Frontend Engineer', 'demo-dept-eng', '2023-12-05', '+1 555-0012'],
  ['Sam Rivera', 'sam@demo.corp', 'Product Designer', 'demo-dept-eng', '2024-01-22', '+1 555-0013'],
  ['Pat Morgan', 'pat@demo.corp', 'Support Specialist', 'demo-dept-support', '2023-10-30', '+1 555-0014'],
  ['Lee Wong', 'lee@demo.corp', 'Sales Ops', 'demo-dept-sales', '2024-08-15', '+1 555-0015'],
  ['Dana Scott', 'dana@demo.corp', 'People Ops', 'demo-dept-hr', '2024-09-01', '+1 555-0016'],
  ['Evan Brooks', 'evan@demo.corp', 'Mobile Engineer', 'demo-dept-eng', '2023-11-11', '+1 555-0017'],
  ['Mia Flores', 'mia@demo.corp', 'Copywriter', 'demo-dept-sales', '2024-06-25', '+1 555-0018'],
  ['Omar Ali', 'omar@demo.corp', 'Support Engineer', 'demo-dept-support', '2024-04-18', '+1 555-0019'],
  ['Zara Reed', 'zara@demo.corp', 'Payroll Specialist', 'demo-dept-fin', '2023-09-14', '+1 555-0020'],
];

const DEMO_EMPLOYEES = employeeSeeds.map(([name, email, position, departmentId, hireDate, phone], idx) => ({
  id: `demo-emp-${idx + 1}`,
  name,
  email,
  password: DEMO_PASSWORD_HASH,
  phone,
  position,
  departmentId,
  status: 'ACTIVE',
  hireDate: new Date(`${hireDate}T00:00:00Z`),
  avatar: null,
  salary: null,
  companyId: DEMO_COMPANY_ID,
  createdAt: new Date(),
  updatedAt: new Date(),
}));

const DEMO_JOBS = [
  {
    id: 'demo-job-1',
    title: 'Frontend Engineer',
    department: 'Engineering',
    location: 'Remote',
    type: 'FULL_TIME',
    status: 'OPEN',
    description: 'Build delightful user experiences.',
    requirements: ['React', 'TypeScript', 'UI/UX empathy'],
    companyId: DEMO_COMPANY_ID,
    postedDate: new Date('2024-10-01T00:00:00Z'),
    createdAt: new Date('2024-10-01T00:00:00Z'),
    updatedAt: new Date('2024-12-01T00:00:00Z'),
  },
  {
    id: 'demo-job-2',
    title: 'HR Specialist',
    department: 'Human Resources',
    location: 'Hybrid',
    type: 'FULL_TIME',
    status: 'OPEN',
    description: 'Support people operations and onboarding.',
    requirements: ['People ops', 'Communication', 'ATS familiarity'],
    companyId: DEMO_COMPANY_ID,
    postedDate: new Date('2024-11-15T00:00:00Z'),
    createdAt: new Date('2024-11-15T00:00:00Z'),
    updatedAt: new Date('2024-12-05T00:00:00Z'),
  },
  {
    id: 'demo-job-3',
    title: 'Customer Success Manager',
    department: 'Customer Success',
    location: 'Remote',
    type: 'FULL_TIME',
    status: 'OPEN',
    description: 'Guide customers to value and lead onboarding.',
    requirements: ['Onboarding', 'SaaS', 'Communication'],
    companyId: DEMO_COMPANY_ID,
    postedDate: new Date('2024-12-20T00:00:00Z'),
    createdAt: new Date('2024-12-20T00:00:00Z'),
    updatedAt: new Date('2025-01-05T00:00:00Z'),
  },
  {
    id: 'demo-job-4',
    title: 'Sales Development Rep',
    department: 'Sales',
    location: 'On-site',
    type: 'FULL_TIME',
    status: 'OPEN',
    description: 'Prospect and qualify leads for the sales team.',
    requirements: ['Outbound', 'CRM', 'Presentation'],
    companyId: DEMO_COMPANY_ID,
    postedDate: new Date('2025-01-10T00:00:00Z'),
    createdAt: new Date('2025-01-10T00:00:00Z'),
    updatedAt: new Date('2025-01-12T00:00:00Z'),
  },
  {
    id: 'demo-job-5',
    title: 'Data Analyst',
    department: 'Finance',
    location: 'Remote',
    type: 'CONTRACT',
    status: 'OPEN',
    description: 'Analyze product and revenue metrics to guide decisions.',
    requirements: ['SQL', 'BI tools', 'Storytelling with data'],
    companyId: DEMO_COMPANY_ID,
    postedDate: new Date('2025-01-14T00:00:00Z'),
    createdAt: new Date('2025-01-14T00:00:00Z'),
    updatedAt: new Date('2025-01-16T00:00:00Z'),
  },
];

const DEMO_APPLICANTS = [
  {
    id: 'demo-app-1',
    jobId: 'demo-job-1',
    name: 'Sam Rivera',
    email: 'sam@example.com',
    phone: '+1 555-0101',
    resume: null,
    coverLetter: 'Excited about building polished UIs.',
    status: 'INTERVIEWED',
    appliedDate: new Date('2024-12-10T00:00:00Z'),
    createdAt: new Date('2024-12-10T00:00:00Z'),
    updatedAt: new Date('2024-12-12T00:00:00Z'),
  },
  {
    id: 'demo-app-2',
    jobId: 'demo-job-2',
    name: 'Priya Desai',
    email: 'priya@example.com',
    phone: '+1 555-0102',
    resume: null,
    coverLetter: 'Experienced HR generalist with payroll knowledge.',
    status: 'REVIEWED',
    appliedDate: new Date('2024-12-18T00:00:00Z'),
    createdAt: new Date('2024-12-18T00:00:00Z'),
    updatedAt: new Date('2024-12-19T00:00:00Z'),
  },
  {
    id: 'demo-app-3',
    jobId: 'demo-job-3',
    name: 'Dylan Carter',
    email: 'dylan@example.com',
    phone: '+1 555-0103',
    resume: null,
    coverLetter: 'Customer-focused with SaaS onboarding experience.',
    status: 'PENDING',
    appliedDate: new Date('2025-01-05T00:00:00Z'),
    createdAt: new Date('2025-01-05T00:00:00Z'),
    updatedAt: new Date('2025-01-05T00:00:00Z'),
  },
  {
    id: 'demo-app-4',
    jobId: 'demo-job-4',
    name: 'Casey Nguyen',
    email: 'casey@example.com',
    phone: '+1 555-0104',
    resume: null,
    coverLetter: 'Hungry SDR with CRM chops and outbound drive.',
    status: 'PENDING',
    appliedDate: new Date('2025-01-08T00:00:00Z'),
    createdAt: new Date('2025-01-08T00:00:00Z'),
    updatedAt: new Date('2025-01-08T00:00:00Z'),
  },
  {
    id: 'demo-app-5',
    jobId: 'demo-job-5',
    name: 'Alex Kim',
    email: 'alex@example.com',
    phone: '+1 555-0105',
    resume: null,
    coverLetter: 'Data-driven analyst with SaaS experience.',
    status: 'REVIEWED',
    appliedDate: new Date('2025-01-15T00:00:00Z'),
    createdAt: new Date('2025-01-15T00:00:00Z'),
    updatedAt: new Date('2025-01-15T00:00:00Z'),
  },
  {
    id: 'demo-app-6',
    jobId: 'demo-job-1',
    name: 'Jamie Patel',
    email: 'jamie.patel@example.com',
    phone: '+1 555-0106',
    resume: null,
    coverLetter: 'Front-end engineer passionate about UX.',
    status: 'INTERVIEWED',
    appliedDate: new Date('2025-01-12T00:00:00Z'),
    createdAt: new Date('2025-01-12T00:00:00Z'),
    updatedAt: new Date('2025-01-13T00:00:00Z'),
  },
];

const today = new Date();
function buildAttendanceRecords() {
  const records: any[] = [];
  const todayUTC = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const trackedEmployees = DEMO_EMPLOYEES.slice(0, 10); // log for first 10 employees

  trackedEmployees.forEach((emp, empIdx) => {
    for (let i = 0; i < 30; i++) {
      const dateUTC = new Date(todayUTC - i * 24 * 60 * 60 * 1000);
      const isWeekend = dateUTC.getUTCDay() === 0 || dateUTC.getUTCDay() === 6;
      if (isWeekend) continue; // skip weekends to keep it realistic

      const checkInHour = 9 + (empIdx % 3) * 0.25; // slight stagger
      const checkOutHour = 17 + (empIdx % 2) * 0.25;
      const checkIn = new Date(Date.UTC(dateUTC.getUTCFullYear(), dateUTC.getUTCMonth(), dateUTC.getUTCDate(), Math.floor(checkInHour), Math.round((checkInHour % 1) * 60), 0));
      const checkOut = new Date(Date.UTC(dateUTC.getUTCFullYear(), dateUTC.getUTCMonth(), dateUTC.getUTCDate(), Math.floor(checkOutHour), Math.round((checkOutHour % 1) * 60), 0));
      const hours = Math.round(((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60)) * 100) / 100;

      records.push({
        id: `demo-att-${emp.id}-${i}`,
        employeeId: emp.id,
        date: new Date(Date.UTC(dateUTC.getUTCFullYear(), dateUTC.getUTCMonth(), dateUTC.getUTCDate())),
        checkIn,
        checkOut,
        status: 'PRESENT',
        hours,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }
  });

  return records;
}

const DEMO_ATTENDANCE = buildAttendanceRecords();

/**
 * Check if a company is in demo mode
 */
export function isDemoCompany(_prisma: PrismaClient | null, companyId: string | null | undefined): boolean {
  if (!companyId) return false;
  return demoCompanyIds.has(companyId);
}

/**
 * Get or create demo data store for a company
 */
function getDemoStore(companyId: string) {
  if (!demoDataStore.has(companyId)) {
    demoDataStore.set(companyId, {
      employees: new Map(),
      attendance: new Map(),
      jobs: new Map(),
      applicants: new Map(),
      departments: new Map(),
      company: null,
      lastUpdated: new Date(),
      initialized: false,
    });
  }
  return demoDataStore.get(companyId)!;
}

function resetDemoStore(companyId: string) {
  const store = getDemoStore(companyId);
  store.employees.clear();
  store.attendance.clear();
  store.jobs.clear();
  store.applicants.clear();
  store.departments.clear();

  DEMO_DEPARTMENTS.forEach((dept) => store.departments.set(dept.id, { ...dept }));
  DEMO_EMPLOYEES.forEach((emp) => store.employees.set(emp.id, { ...emp }));
  DEMO_JOBS.forEach((job) => store.jobs.set(job.id, { ...job }));
  DEMO_APPLICANTS.forEach((app) => store.applicants.set(app.id, { ...app }));
  DEMO_ATTENDANCE.forEach((rec) => {
    const key = `${rec.employeeId}_${rec.date.toISOString().split('T')[0]}`;
    store.attendance.set(key, { ...rec });
  });

  store.company = {
    id: DEMO_COMPANY_ID,
    name: DEMO_COMPANY_NAME,
    slug: DEMO_COMPANY_SLUG,
    logo: null,
    industry: 'Demo',
    address: '123 Demo Street',
    phone: '+1 555-0000',
    email: 'hello@demo.corp',
    planType: 'ADVANCED',
    employeeLimit: null,
    jobOpeningLimit: null,
    workingDays: [1, 2, 3, 4, 5],
    shiftStartTime: '09:00:00',
    shiftEndTime: '17:00:00',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  store.lastUpdated = new Date();
}

/**
 * Initialize demo store with data from database (read-only snapshot)
 */
export async function initializeDemoStore(_prisma: PrismaClient | null, companyId: string) {
  const store = getDemoStore(companyId);

  if (store.initialized) return;

  store.initialized = true;
  resetDemoStore(companyId);
}

/**
 * Demo mode query interceptor - returns data from memory instead of DB
 */
const MODEL_KEY: Record<'employee' | 'attendance' | 'job' | 'applicant' | 'department', keyof DemoStore> = {
  employee: 'employees',
  attendance: 'attendance',
  job: 'jobs',
  applicant: 'applicants',
  department: 'departments',
};

export async function demoQuery<T>(
  _prisma: PrismaClient | null,
  companyId: string,
  model: 'employee' | 'attendance' | 'job' | 'applicant' | 'department',
  operation: 'findMany' | 'findUnique' | 'findFirst' | 'count',
  args: any
): Promise<T> {
  const store = getDemoStore(companyId);
  await initializeDemoStore(null, companyId);

  const modelStore = store[MODEL_KEY[model]] as Map<string, any>;

  const decorateJob = (job: any) => {
    if (!job) return job;
    const applicantsForJob = Array.from(store.applicants.values()).filter((a) => a.jobId === job.id);
    return {
      ...job,
      _count: { applicants: applicantsForJob.length },
      company: store.company,
    };
  };

  switch (operation) {
    case 'findMany': {
      const allItems = Array.from(modelStore.values());
      if (args?.where) {
        return allItems.filter((item: any) => {
          return Object.entries(args.where).every(([key, value]) => {
            if (key === 'companyId') return true;
            if (typeof value === 'object' && value !== null) {
              return true;
            }
            return item[key] === value;
          });
        }) as T;
      }
      const result = model === 'job' ? allItems.map(decorateJob) : allItems;
      return result as T;
    }

    case 'findUnique':
    case 'findFirst': {
      if (args?.where?.id) {
        const item = modelStore.get(args.where.id);
        return (model === 'job' ? decorateJob(item) : item) as T;
      }
      const items = Array.from(modelStore.values());
      if (args?.where) {
        const found = items.find((item: any) => {
          return Object.entries(args.where).every(([key, value]) => {
            if (key === 'id') return item.id === value;
            if (typeof value === 'object' && value !== null) return true;
            return item[key] === value;
          });
        });
        return (model === 'job' ? decorateJob(found) : found) as T;
      }
      const first = items[0] || null;
      return (model === 'job' ? decorateJob(first) : first) as T;
    }

    case 'count': {
      const countItems = Array.from(modelStore.values());
      if (args?.where) {
        const filtered = countItems.filter((item: any) => {
          return Object.entries(args.where).every(([key, value]) => {
            if (typeof value === 'object' && value !== null) return true;
            return item[key] === value;
          });
        });
        return filtered.length as T;
      }
      return countItems.length as T;
    }

    default:
      return [] as T;
  }
}

/**
 * Demo mode mutation interceptor - stores in memory instead of DB
 */
export async function demoMutation<T>(
  companyId: string,
  model: 'employee' | 'attendance' | 'job' | 'applicant' | 'department',
  operation: 'create' | 'update' | 'delete' | 'upsert',
  args: any
): Promise<T> {
  const store = getDemoStore(companyId);
  const modelStore = store[MODEL_KEY[model]] as Map<string, any>;

  switch (operation) {
    case 'create': {
      const newItem = {
        ...args.data,
        id: args.data.id || `demo_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      modelStore.set(newItem.id, newItem);
      store.lastUpdated = new Date();
      return newItem as T;
    }

    case 'update': {
      if (args?.where?.id) {
        const existing = modelStore.get(args.where.id);
        if (existing) {
          const updated = {
            ...existing,
            ...args.data,
            id: existing.id,
            updatedAt: new Date(),
          };
          modelStore.set(args.where.id, updated);
          store.lastUpdated = new Date();
          return updated as T;
        }
      }
      throw new Error('Item not found for update');
    }

    case 'delete': {
      if (args?.where?.id) {
        const deleted = modelStore.get(args.where.id);
        modelStore.delete(args.where.id);
        store.lastUpdated = new Date();
        return deleted as T;
      }
      throw new Error('Item not found for delete');
    }

    case 'upsert': {
      if (args?.where?.id && modelStore.has(args.where.id)) {
        return demoMutation(companyId, model, 'update', {
          where: args.where,
          data: args.update,
        }) as Promise<T>;
      }
      return demoMutation(companyId, model, 'create', {
        data: { ...args.create, id: args.where?.id },
      }) as Promise<T>;
    }

    default:
      throw new Error(`Unsupported operation: ${operation}`);
  }
}

/**
 * Clear demo store for a company (reset to original state)
 */
export function clearDemoStore(companyId: string) {
  demoDataStore.delete(companyId);
}

export function resetDemoCompany() {
  resetDemoStore(DEMO_COMPANY_ID);
}

export function getDemoCompanyStore() {
  const store = getDemoStore(DEMO_COMPANY_ID);
  if (!store.initialized) {
    resetDemoStore(DEMO_COMPANY_ID);
    store.initialized = true;
  }
  return store;
}

export function registerDemoCompanyId(id: string) {
  if (id) {
    demoCompanyIds.add(id);
  }
}

export async function seedDemoData(prisma: PrismaClient) {
  // Company
  const existingCompany = await prisma.company.findFirst({
    where: { slug: DEMO_COMPANY_SLUG },
  });

  const company = await prisma.company.upsert({
    where: { slug: DEMO_COMPANY_SLUG },
    create: {
      id: DEMO_COMPANY_ID,
      name: DEMO_COMPANY_NAME,
      slug: DEMO_COMPANY_SLUG,
      industry: 'Demo',
      address: '123 Demo Street',
      phone: '+1 555-0000',
      email: 'hello@demo.corp',
      planType: 'ADVANCED',
      employeeLimit: null,
      jobOpeningLimit: null,
      workingDays: [1, 2, 3, 4, 5],
      shiftStartTime: '09:00:00',
      shiftEndTime: '17:00:00',
    },
    update: {
      name: DEMO_COMPANY_NAME,
      planType: 'ADVANCED',
      employeeLimit: null,
      jobOpeningLimit: null,
    },
  });

  registerDemoCompanyId(company.id);

  // Departments
  for (const dept of DEMO_DEPARTMENTS) {
    await prisma.department.upsert({
      where: { id: dept.id },
      create: { ...dept, companyId: company.id },
      update: { ...dept, companyId: company.id },
    });
  }

  // Employees
  for (const emp of DEMO_EMPLOYEES) {
    await prisma.employee.upsert({
      where: { id: emp.id },
      create: { ...emp, companyId: company.id, status: emp.status as EmployeeStatus },
      update: { ...emp, companyId: company.id, status: emp.status as EmployeeStatus },
    });
  }

  // Jobs
  for (const job of DEMO_JOBS) {
    await prisma.job.upsert({
      where: { id: job.id },
      create: { ...job, companyId: company.id, type: job.type as JobType, status: job.status as JobStatus },
      update: { ...job, companyId: company.id, type: job.type as JobType, status: job.status as JobStatus },
    });
  }

  // Applicants
  for (const app of DEMO_APPLICANTS) {
    await prisma.applicant.upsert({
      where: { id: app.id },
      create: { ...app, status: app.status as ApplicantStatus },
      update: { ...app, status: app.status as ApplicantStatus },
    });
  }

  // Attendance.
  //
  // Rebuilt rather than upserted. A record's id encodes how many days back it
  // sits from today (demo-att-<employee>-<n>) while the table's unique key is
  // (employeeId, date), so the id -> date mapping shifts every day. Upserting on
  // id then tried to move an existing row onto a date another row already held,
  // failing with P2002 partway through the loop: the demo was left half seeded
  // and demo-login silently fell back to the in-memory demo.
  //
  // Clearing first also bounds the data. Each run previously added a new day and
  // removed nothing, so the demo company had accumulated ten months of stale
  // attendance.
  await prisma.attendanceRecord.deleteMany({
    where: { employee: { companyId: company.id } },
  });
  await prisma.attendanceRecord.createMany({
    data: DEMO_ATTENDANCE.map((att) => ({ ...att, status: att.status as AttendanceStatus })),
  });

  // Demo admin user
  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@demo.corp' },
    create: {
      id: DEMO_USER_ID,
      email: 'demo@demo.corp',
      password: '$2a$10$NEHtEzEgTNkUoN8v.Xvr0eDkk/fIKCzSOOSjYkSrko4lDQw2Eka1S',
      name: 'Demo Admin',
      role: 'ADMIN',
      companyId: company.id,
    },
    update: {
      name: 'Demo Admin',
      companyId: company.id,
      role: 'ADMIN',
    },
  });

  return { company, demoUser };
}

/**
 * Get demo store stats (for debugging)
 */
export function getDemoStoreStats() {
  const stats: any = {};
  demoDataStore.forEach((store, companyId) => {
    stats[companyId] = {
      employees: store.employees.size,
      attendance: store.attendance.size,
      jobs: store.jobs.size,
      applicants: store.applicants.size,
      departments: store.departments.size,
      lastUpdated: store.lastUpdated,
    };
  });
  return stats;
}
