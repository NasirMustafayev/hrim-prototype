import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// Sample data
const firstNames = [
  'James', 'Mary', 'John', 'Patricia', 'Robert', 'Jennifer', 'Michael', 'Linda',
  'William', 'Elizabeth', 'David', 'Barbara', 'Richard', 'Susan', 'Joseph', 'Jessica',
  'Thomas', 'Sarah', 'Charles', 'Karen', 'Christopher', 'Nancy', 'Daniel', 'Lisa',
  'Matthew', 'Betty', 'Anthony', 'Margaret', 'Mark', 'Sandra', 'Donald', 'Ashley'
];

const lastNames = [
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis',
  'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Wilson', 'Anderson', 'Thomas', 'Taylor',
  'Moore', 'Jackson', 'Martin', 'Lee', 'Thompson', 'White', 'Harris', 'Sanchez',
  'Clark', 'Ramirez', 'Lewis', 'Robinson', 'Walker', 'Young', 'Allen', 'King'
];

const positions = [
  'Software Engineer', 'Product Manager', 'UX Designer', 'Data Analyst', 'Marketing Manager',
  'Sales Representative', 'HR Specialist', 'Accountant', 'Operations Manager', 'Customer Support',
  'DevOps Engineer', 'QA Tester', 'Business Analyst', 'Content Writer', 'Graphic Designer',
  'Project Manager', 'Financial Analyst', 'Recruiter', 'Administrative Assistant', 'IT Support'
];

const departments = [
  'Engineering', 'Product', 'Design', 'Marketing', 'Sales',
  'Human Resources', 'Finance', 'Operations', 'Customer Success', 'Support'
];

const jobTitles = [
  'Senior Software Engineer', 'Frontend Developer', 'Backend Developer', 'Full Stack Engineer',
  'Product Manager', 'UX Designer', 'UI Designer', 'Data Scientist', 'Marketing Specialist',
  'Sales Manager', 'HR Manager', 'Finance Manager', 'Operations Coordinator'
];

const locations = [
  'Remote', 'New York, NY', 'San Francisco, CA', 'London, UK', 'Berlin, Germany',
  'Toronto, Canada', 'Sydney, Australia', 'Amsterdam, Netherlands'
];

const jobTypes = ['FULL_TIME', 'PART_TIME', 'CONTRACT'] as const;

const applicantNames = [
  'Alex Morgan', 'Taylor Swift', 'Jordan Peterson', 'Sam Wilson', 'Casey Johnson',
  'Riley Brown', 'Morgan Davis', 'Avery Martinez', 'Cameron Lee', 'Quinn Taylor',
  'Blake Anderson', 'Sage Thompson', 'River Garcia', 'Phoenix Rodriguez', 'Skylar White'
];

const applicantEmails = [
  'alex.morgan@email.com', 'taylor.swift@email.com', 'jordan.peterson@email.com',
  'sam.wilson@email.com', 'casey.johnson@email.com', 'riley.brown@email.com',
  'morgan.davis@email.com', 'avery.martinez@email.com', 'cameron.lee@email.com',
  'quinn.taylor@email.com', 'blake.anderson@email.com', 'sage.thompson@email.com',
  'river.garcia@email.com', 'phoenix.rodriguez@email.com', 'skylar.white@email.com'
];

function randomItem<T>(array: T[]): T {
  return array[Math.floor(Math.random() * array.length)];
}

function randomDate(start: Date, end: Date): Date {
  return new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
}

function randomDateInRange(daysAgo: number, daysForward: number = 0): Date {
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - daysAgo);
  const end = new Date(today);
  end.setDate(end.getDate() + daysForward);
  return randomDate(start, end);
}

function getRandomDateString(daysAgo: number, daysForward: number = 0): string {
  const date = randomDateInRange(daysAgo, daysForward);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function createDemoData() {
  console.log('🚀 Starting demo data creation...');

  try {
    // Create demo company
    const companySlug = 'demo-company';
    let company = await prisma.company.findUnique({
      where: { slug: companySlug },
    });

    if (!company) {
      // Create demo user account first
      const hashedPassword = await bcrypt.hash('demo123456', 10);
      
      company = await prisma.company.create({
        data: {
          name: 'Demo Company',
          slug: companySlug,
          industry: 'Technology',
          address: '123 Demo Street, San Francisco, CA 94102',
          phone: '+1 (555) 123-4567',
          email: 'demo@hrim.com',
          workingDays: [1, 2, 3, 4, 5], // Mon-Fri
          shiftStartTime: '09:00:00',
          shiftEndTime: '17:00:00',
        },
      });

      const demoUser = await prisma.user.create({
        data: {
          name: 'Demo Admin',
          email: 'demo@hrim.com',
          password: hashedPassword,
          companyId: company.id,
          role: 'ADMIN',
        },
      });

      console.log('✅ Created demo company and admin user');
      console.log('   Email: demo@hrim.com');
      console.log('   Password: demo123456');
    } else {
      console.log('⚠️  Demo company already exists, adding more data...');
    }

    // Create departments
    console.log('📁 Creating departments...');
    const departmentMap = new Map<string, string>();
    
    for (const deptName of departments) {
      let department = await prisma.department.findFirst({
        where: {
          companyId: company.id,
          name: deptName,
        },
      });

      if (!department) {
        department = await prisma.department.create({
          data: {
            name: deptName,
            companyId: company.id,
            description: `${deptName} department`,
          },
        });
      }
      departmentMap.set(deptName, department.id);
    }
    console.log(`✅ Created ${departmentMap.size} departments`);

    // Create employees
    console.log('👥 Creating employees...');
    const existingEmployees = await prisma.employee.findMany({
      where: { companyId: company.id },
    });

    const employeesToCreate = 25 - existingEmployees.length;
    const employeeIds: string[] = [...existingEmployees.map(e => e.id)];

    for (let i = 0; i < employeesToCreate; i++) {
      const firstName = randomItem(firstNames);
      const lastName = randomItem(lastNames);
      const name = `${firstName} ${lastName}`;
      const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@demo.com`;
      const position = randomItem(positions);
      const deptName = randomItem(departments);
      const departmentId = departmentMap.get(deptName)!;
      const hireDate = randomDateInRange(730, 0); // Last 2 years
      const status = Math.random() > 0.1 ? 'ACTIVE' : (Math.random() > 0.5 ? 'INACTIVE' : 'ON_LEAVE');
      const hashedPassword = await bcrypt.hash('employee123', 10);

      const employee = await prisma.employee.create({
        data: {
          name,
          email,
          password: hashedPassword,
          phone: `+1 (555) ${Math.floor(Math.random() * 9000) + 1000}-${Math.floor(Math.random() * 9000) + 1000}`,
          position,
          departmentId,
          companyId: company.id,
          status,
          hireDate,
        },
      });

      employeeIds.push(employee.id);
      console.log(`   Created: ${name} - ${position} (${deptName})`);
    }
    console.log(`✅ Total employees: ${employeeIds.length}`);

    // Create attendance records
    console.log('📅 Creating attendance records...');
    const today = new Date();
    const attendanceCount = await prisma.attendanceRecord.count({
      where: {
        employee: { companyId: company.id },
      },
    });

    if (attendanceCount < 500) {
      // Create attendance for last 90 days
      for (let dayOffset = 0; dayOffset < 90; dayOffset++) {
        const date = new Date(today);
        date.setUTCDate(date.getUTCDate() - dayOffset);
        const year = date.getUTCFullYear();
        const month = date.getUTCMonth();
        const day = date.getUTCDate();
        const attendanceDate = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));

        // Skip weekends for some employees (simulate working days)
        const weekday = date.getDay();
        if (weekday === 0 || weekday === 6) {
          // Weekend - only create attendance for about 30% of employees (some work weekends)
          const weekendEmployees = employeeIds.filter(() => Math.random() < 0.3);
          
          for (const employeeId of weekendEmployees) {
            const existing = await prisma.attendanceRecord.findUnique({
              where: {
                employeeId_date: {
                  employeeId,
                  date: attendanceDate,
                },
              },
            });

            if (!existing) {
              const status = Math.random() > 0.7 ? 'ON_LEAVE' : (Math.random() > 0.1 ? 'PRESENT' : 'ABSENT');
              if (status === 'PRESENT') {
                const checkInHour = 8 + Math.floor(Math.random() * 3); // 8-10 AM
                const checkInMinute = Math.floor(Math.random() * 60);
                const checkOutHour = 16 + Math.floor(Math.random() * 3); // 4-6 PM
                const checkOutMinute = Math.floor(Math.random() * 60);

                const checkIn = new Date(attendanceDate);
                checkIn.setUTCHours(checkInHour, checkInMinute, 0, 0);
                const checkOut = new Date(attendanceDate);
                checkOut.setUTCHours(checkOutHour, checkOutMinute, 0, 0);
                const hours = (checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60);

                await prisma.attendanceRecord.create({
                  data: {
                    employeeId,
                    date: attendanceDate,
                    checkIn,
                    checkOut,
                    status: 'PRESENT',
                    hours: Math.round(hours * 100) / 100,
                  },
                });
              } else if (status === 'ON_LEAVE') {
                await prisma.attendanceRecord.create({
                  data: {
                    employeeId,
                    date: attendanceDate,
                    status: 'ON_LEAVE',
                  },
                });
              }
            }
          }
        } else {
          // Weekday - create attendance for most employees
          for (const employeeId of employeeIds) {
            const existing = await prisma.attendanceRecord.findUnique({
              where: {
                employeeId_date: {
                  employeeId,
                  date: attendanceDate,
                },
              },
            });

            if (!existing) {
              const status = Math.random() > 0.85 ? 'ON_LEAVE' : (Math.random() > 0.15 ? 'PRESENT' : 'ABSENT');
              
              if (status === 'PRESENT') {
                const checkInHour = 8 + Math.floor(Math.random() * 3); // 8-10 AM
                const checkInMinute = Math.floor(Math.random() * 60);
                const checkOutHour = 16 + Math.floor(Math.random() * 3); // 4-6 PM
                const checkOutMinute = Math.floor(Math.random() * 60);

                const checkIn = new Date(attendanceDate);
                checkIn.setUTCHours(checkInHour, checkInMinute, 0, 0);
                const checkOut = new Date(attendanceDate);
                checkOut.setUTCHours(checkOutHour, checkOutMinute, 0, 0);
                const hours = (checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60);

                await prisma.attendanceRecord.create({
                  data: {
                    employeeId,
                    date: attendanceDate,
                    checkIn,
                    checkOut,
                    status: 'PRESENT',
                    hours: Math.round(hours * 100) / 100,
                  },
                });
              } else if (status === 'ON_LEAVE') {
                await prisma.attendanceRecord.create({
                  data: {
                    employeeId,
                    date: attendanceDate,
                    status: 'ON_LEAVE',
                  },
                });
              }
              // ABSENT - no record created (will show as absent in UI)
            }
          }
        }

        if (dayOffset % 10 === 0) {
          console.log(`   Processed ${dayOffset}/90 days...`);
        }
      }
    }

    const totalAttendance = await prisma.attendanceRecord.count({
      where: {
        employee: { companyId: company.id },
      },
    });
    console.log(`✅ Created attendance records: ${totalAttendance}`);

    // Create jobs
    console.log('💼 Creating jobs...');
    const existingJobs = await prisma.job.findMany({
      where: { companyId: company.id },
    });

    const jobsToCreate = 15 - existingJobs.length;
    const jobIds: string[] = [...existingJobs.map(j => j.id)];

    for (let i = 0; i < jobsToCreate; i++) {
      const title = randomItem(jobTitles);
      const departmentName = randomItem(departments);
      const departmentId = departmentMap.get(departmentName)!;
      const location = randomItem(locations);
      const type = randomItem(jobTypes);
      const status = Math.random() > 0.3 ? 'OPEN' : (Math.random() > 0.5 ? 'CLOSED' : 'DRAFT');
      const postedDate = randomDateInRange(180, 0); // Last 6 months

      const job = await prisma.job.create({
        data: {
          title,
          department: departmentName,
          location,
          type,
          status,
          description: `We are looking for a talented ${title} to join our ${departmentName} team. This is an exciting opportunity to work on cutting-edge projects and make a real impact.`,
          requirements: [
            'Bachelor\'s degree in related field',
            '3+ years of experience',
            'Strong communication skills',
            'Team player mentality',
          ],
          companyId: company.id,
          postedDate,
        },
      });

      jobIds.push(job.id);
      console.log(`   Created: ${title} (${status})`);
    }
    console.log(`✅ Total jobs: ${jobIds.length}`);

    // Create applicants
    console.log('📝 Creating applicants...');
    const existingApplicants = await prisma.applicant.count({
      where: {
        job: { companyId: company.id },
      },
    });

    if (existingApplicants < 50) {
      for (let i = 0; i < 50; i++) {
        const jobId = randomItem(jobIds);
        const nameIndex = Math.floor(Math.random() * applicantNames.length);
        const name = applicantNames[nameIndex];
        const email = applicantEmails[nameIndex] || `applicant${i}@email.com`;
        const phone = `+1 (555) ${Math.floor(Math.random() * 9000) + 1000}-${Math.floor(Math.random() * 9000) + 1000}`;
        const statuses: Array<'PENDING' | 'REVIEWED' | 'INTERVIEWED' | 'REJECTED' | 'HIRED'> = 
          ['PENDING', 'REVIEWED', 'INTERVIEWED', 'REJECTED', 'HIRED'];
        const status = randomItem(statuses);
        const appliedDate = randomDateInRange(90, 0); // Last 3 months

        const existing = await prisma.applicant.findFirst({
          where: {
            jobId,
            email,
          },
        });

        if (!existing) {
          await prisma.applicant.create({
            data: {
              jobId,
              name,
              email,
              phone,
              status,
              coverLetter: `Dear Hiring Manager,\n\nI am writing to express my interest in the position. I believe my skills and experience make me a strong candidate.\n\nBest regards,\n${name}`,
              appliedDate,
            },
          });
        }
      }
    }

    const totalApplicants = await prisma.applicant.count({
      where: {
        job: { companyId: company.id },
      },
    });
    console.log(`✅ Created applicants: ${totalApplicants}`);

    console.log('\n🎉 Demo data creation completed!');
    console.log('\n📊 Summary:');
    console.log(`   Company: ${company.name}`);
    console.log(`   Employees: ${employeeIds.length}`);
    console.log(`   Departments: ${departmentMap.size}`);
    console.log(`   Attendance Records: ${totalAttendance}`);
    console.log(`   Jobs: ${jobIds.length}`);
    console.log(`   Applicants: ${totalApplicants}`);
    console.log('\n🔑 Login Credentials:');
    console.log('   Email: demo@hrim.com');
    console.log('   Password: demo123456');
    console.log('\n   Employee Clock App:');
    console.log('   Company Slug: demo-company');
    console.log('   Employee Password: employee123');

  } catch (error) {
    console.error('❌ Error creating demo data:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
createDemoData()
  .then(() => {
    console.log('✅ Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Script failed:', error);
    process.exit(1);
  });

