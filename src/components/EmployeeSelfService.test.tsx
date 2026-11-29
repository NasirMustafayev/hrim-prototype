import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EmployeeSelfService } from "./EmployeeSelfService";

const history = vi.fn();
const payslips = vi.fn();

vi.mock("@/hooks/use-api-query", () => ({
  useSelfAttendanceHistory: () => history(),
  useSelfPayslips: () => payslips(),
}));

beforeEach(() => {
  history.mockReset();
  payslips.mockReset();
  payslips.mockReturnValue({ data: { payslips: [] } });
});

describe("EmployeeSelfService", () => {
  it("renders nothing without a device token", () => {
    history.mockReturnValue({ data: undefined, isLoading: false });
    const { container } = render(<EmployeeSelfService clockToken={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("lists the attendance returned by the API, with hours as minutes and a status badge", () => {
    history.mockReturnValue({
      isLoading: false,
      data: {
        records: [
          {
            id: "r1",
            date: "2026-09-11",
            checkIn: "2026-09-11T09:03:00.000Z",
            checkOut: "2026-09-11T10:37:00.000Z",
            status: "PRESENT",
            hours: 1.5667,
          },
        ],
      },
    });
    render(<EmployeeSelfService clockToken="token" />);

    expect(screen.getByText("Fri 11 Sep")).toBeInTheDocument();
    expect(screen.getByText(/09:03 – 10:37 · 1h 34m/)).toBeInTheDocument();
    expect(screen.getByText("Present")).toBeInTheDocument();
  });

  it("shows an empty state when nothing was recorded", () => {
    history.mockReturnValue({ isLoading: false, data: { records: [] } });
    render(<EmployeeSelfService clockToken="token" />);
    expect(screen.getByText("Nothing recorded in the last 30 days.")).toBeInTheDocument();
  });

  it("opens a payslip to show the deductions and days worked", async () => {
    history.mockReturnValue({ isLoading: false, data: { records: [] } });
    payslips.mockReturnValue({
      data: {
        payslips: [
          {
            id: "p1",
            payrollRun: { year: 2026, month: 8, currency: "AZN" },
            workedDays: 21,
            expectedDays: 22,
            grossPay: "1000.00",
            incomeTax: "0.00",
            socialInsurance: "105.00",
            unemploymentInsurance: "5.00",
            medicalInsurance: "20.00",
            netPay: "870.00",
          },
        ],
      },
    });
    render(<EmployeeSelfService clockToken="token" />);

    await userEvent.click(screen.getByRole("tab", { name: /Payslips/ }));
    await userEvent.click(screen.getByRole("button", { name: /870\.00 AZN/ }));

    expect(screen.getByText("21 of 22 working days")).toBeInTheDocument();
    expect(screen.getByText("−105.00")).toBeInTheDocument();
  });
});
