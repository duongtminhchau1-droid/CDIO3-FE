"use client";

import { DollarSign, TrendingUp, Users, Download, Calculator } from "lucide-react";
import { useMemo, useState, useEffect } from "react";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { Label } from "./ui/label";
import { Input } from "./ui/input";

type SalaryStatus = "pending" | "calculated" | "approved" | "paid";

interface SalaryDashboardResponse {
  totalNet: number;
  avgNet: number;
  pending: number;
  count: number;
}

interface SalaryListResponse {
  id: number;
  employeeId: number;
  month: number;
  year: number;
  salaryBase: number;
  bonus: number;
  deductions: number;
  totalSalary: number;
  status: string; // BE: "Chưa tính" | "Chờ duyệt" | "Chờ thanh toán" | "Đã thanh toán"
}

// UI mẫu cần các field này
interface SalaryItem {
  id: number;
  employeeId: string; // NV001
  name: string;
  department: string;
  position: string;
  month: string; // YYYY-MM

  baseSalary: number;

  mealAllowance: number;
  transportAllowance: number;
  phoneAllowance: number;
  housingAllowance: number;

  standardDays: number;
  workDays: number;
  overtimeHours: number;
  overtimeRate: number;

  kpiBonus: number;
  projectBonus: number;
  holidayBonus: number;

  socialInsurance: number;
  healthInsurance: number;
  unemploymentInsurance: number;
  personalIncomeTax: number;
  advancePayment: number;
  penalties: number;

  salaryDeduction?: number;

  status: SalaryStatus;
  calculatedDate?: string;
  approvedDate?: string;
  paidDate?: string;

  // thêm để hiển thị đúng cột tổng thu nhập/net như mẫu
  totalIncome?: number;
  netIncome?: number;
  bonusTotal?: number;
}

export function Salary() {
  const API_ORIGIN = (process.env.NEXT_PUBLIC_API_BASE ?? "").replace(/\/$/, "");
  const SALARY_API_BASE = `${API_ORIGIN}/api/admin/salary`;

  const todayISO = () => new Date().toISOString().slice(0, 10);

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(Number(amount ?? 0));

  const [selectedMonth, setSelectedMonth] = useState("2026-01");
  const [filterStatus, setFilterStatus] = useState<"all" | SalaryStatus>("all");

  const [dashboard, setDashboard] = useState<SalaryDashboardResponse | null>(null);
  const [salaryRaw, setSalaryRaw] = useState<SalaryListResponse[]>([]);
  const [salaryView, setSalaryView] = useState<SalaryItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [showCalculateDialog, setShowCalculateDialog] = useState(false);
  const [showDetailDialog, setShowDetailDialog] = useState(false);
  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<SalaryItem | null>(null);

  const getMonthYear = () => {
    const [year, month] = selectedMonth.split("-");
    return { month: Number(month), year: Number(year) };
  };

  // FE -> BE
  const mapStatusToBE = (status: SalaryStatus) => {
    switch (status) {
      case "pending":
        return "Chưa tính";
      case "calculated":
        return "Chờ duyệt";
      case "approved":
        return "Chờ thanh toán";
      case "paid":
        return "Đã thanh toán";
      default:
        return "";
    }
  };

  // BE -> FE
  const mapStatusFromBE = (status: string): SalaryStatus => {
    switch (status) {
      case "Chưa tính":
        return "pending";
      case "Chờ duyệt":
        return "calculated";
      case "Chờ thanh toán":
        return "approved";
      case "Đã thanh toán":
        return "paid";
      default:
        return "pending";
    }
  };

  const getStatusBadge = (status: SalaryStatus) => {
    switch (status) {
      case "pending":
        return <Badge className="bg-gray-100 text-gray-700">⏳ Chưa tính</Badge>;
      case "calculated":
        return <Badge className="bg-blue-100 text-blue-700">🧮 Chờ duyệt</Badge>;
      case "approved":
        return <Badge className="bg-orange-100 text-orange-700">✅ Chờ thanh toán</Badge>;
      case "paid":
        return <Badge className="bg-green-100 text-green-700">💰 Đã thanh toán</Badge>;
      default:
        return <Badge>-</Badge>;
    }
  };

  // ===== Auth fetch helper =====
  const fetchWithAuth = async (url: string, options: RequestInit = {}) => {
    const token = localStorage.getItem("token");
    return fetch(url, {
      ...options,
      headers: {
        ...(options.headers ?? {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "Content-Type": "application/json",
      },
    });
  };

  // ===== Convert BE Salary -> UI SalaryItem (để UI không lệch) =====
  const toSalaryItem = (x: SalaryListResponse): SalaryItem => {
    const code = `NV${String(x.employeeId).padStart(3, "0")}`;
    const monthStr = `${x.year}-${String(x.month).padStart(2, "0")}`;

    // Nếu BE chưa trả name/department/position thì tạm hiển thị dạng mẫu tối thiểu
    const name = code;
    const department = "—";
    const position = "—";

    // UI mẫu có tổng thu nhập & thực nhận (net).
    // BE có totalSalary (coi như net) + bonus + salaryBase. Ta dựng totalIncome hợp lý:
    const base = Number(x.salaryBase ?? 0);
    const bonus = Number(x.bonus ?? 0);
    const deductions = Number(x.deductions ?? 0);
    const net = Number(x.totalSalary ?? 0);

    // Nếu net BE đã là thực nhận, totalIncome có thể tính ngược:
    // totalIncome ≈ net + deductions
    const totalIncome = net + deductions;

    return {
      id: x.id,
      employeeId: code,
      name,
      department,
      position,
      month: monthStr,

      baseSalary: base,

      mealAllowance: 0,
      transportAllowance: 0,
      phoneAllowance: 0,
      housingAllowance: 0,

      standardDays: 22,
      workDays: 22,
      overtimeHours: 0,
      overtimeRate: 1.5,

      kpiBonus: bonus,
      projectBonus: 0,
      holidayBonus: 0,

      socialInsurance: 0,
      healthInsurance: 0,
      unemploymentInsurance: 0,
      personalIncomeTax: 0,
      advancePayment: 0,
      penalties: 0,

      salaryDeduction: 0,

      status: mapStatusFromBE(x.status),

      // để UI cột hiển thị đúng kiểu mẫu
      totalIncome,
      netIncome: net,
      bonusTotal: bonus,
    };
  };

  // ===== Load Data =====
  const fetchData = async () => {
    try {
      setLoading(true);

      const { month, year } = getMonthYear();

      // Dashboard
      const dashRes = await fetchWithAuth(`${SALARY_API_BASE}/dashboard?month=${month}&year=${year}`);
      if (!dashRes.ok) {
        console.error("Dashboard error:", dashRes.status, await dashRes.text());
        setDashboard(null);
        setSalaryRaw([]);
        setSalaryView([]);
        return;
      }
      const dashData: SalaryDashboardResponse = await dashRes.json();
      setDashboard(dashData);

      // List
      const statusParam =
        filterStatus === "all" ? "" : `&status=${encodeURIComponent(mapStatusToBE(filterStatus))}`;

      const listRes = await fetchWithAuth(`${SALARY_API_BASE}?month=${month}&year=${year}${statusParam}`);
      if (!listRes.ok) {
        console.error("List error:", listRes.status, await listRes.text());
        setSalaryRaw([]);
        setSalaryView([]);
        return;
      }

      const listData: SalaryListResponse[] = await listRes.json();
      setSalaryRaw(listData);
      setSalaryView(listData.map(toSalaryItem));
    } catch (err) {
      console.error("fetchData error:", err);
      setSalaryRaw([]);
      setSalaryView([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMonth, filterStatus]);

  // ===== Filter =====
  const monthData = useMemo(() => salaryView.filter((x) => x.month === selectedMonth), [salaryView, selectedMonth]);

  const filteredData = useMemo(() => {
    if (filterStatus === "all") return monthData;
    return monthData.filter((x) => x.status === filterStatus);
  }, [monthData, filterStatus]);

  // ===== Stats (theo UI mẫu) =====
  const stats = useMemo(() => {
    const list = monthData;
    const totalNet = list.reduce((sum, x) => sum + Number(x.netIncome ?? 0), 0);
    const avgNet = list.length ? totalNet / list.length : 0;
    const totalBonus = list.reduce((sum, x) => sum + Number(x.bonusTotal ?? 0), 0);
    const needProcessCount = list.filter((x) => x.status !== "paid").length;

    return { totalNet, avgNet, totalBonus, needProcessCount, employeeCount: list.length };
  }, [monthData]);

  // ===== Actions =====
  const handleExportReport = () => {
    alert(
      `Đang xuất báo cáo lương tháng ${selectedMonth}...\n\n` +
        `Tổng: ${filteredData.length} nhân viên\n` +
        `Tổng chi (Net): ${formatCurrency(stats.totalNet)}\n` +
        `Lương TB (Net): ${formatCurrency(stats.avgNet)}`
    );
  };

  const handleCalculateSalary = async () => {
    try {
      const { month, year } = getMonthYear();
      const res = await fetchWithAuth(`${SALARY_API_BASE}/calculate?month=${month}&year=${year}`, { method: "POST" });
      if (!res.ok) return console.error("Calculate error:", res.status, await res.text());
      await fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleApprove = async (id: number) => {
    try {
      const res = await fetchWithAuth(`${SALARY_API_BASE}/${id}/approve`, { method: "POST" });
      if (!res.ok) return console.error("Approve error:", res.status, await res.text());
      await fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  const handlePay = async (id: number) => {
    try {
      const res = await fetchWithAuth(`${SALARY_API_BASE}/${id}/pay`, { method: "POST" });
      if (!res.ok) return console.error("Pay error:", res.status, await res.text());
      await fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleViewDetail = (employee: SalaryItem) => {
    setSelectedEmployee(employee);
    setShowDetailDialog(true);
  };

  const handleSendPayslip = (employee: SalaryItem) => {
    alert(
      `📧 Đang gửi phiếu lương...\n\n` +
        `Nhân viên: ${employee.name}\n` +
        `Mã: ${employee.employeeId}\n` +
        `Tháng: ${employee.month}`
    );
  };

  // (Dialog duyệt lương – giữ để UI giống mẫu)
  const handleApproveSalary = (employee: SalaryItem) => {
    setSelectedEmployee(employee);
    setShowApproveDialog(true);
  };

  const handleConfirmApprove = async () => {
    if (!selectedEmployee) return;
    // gọi API approve thật
    await handleApprove(selectedEmployee.id);
    setShowApproveDialog(false);
  };

  return (
    <div className="space-y-5 text-[13px]">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Quản lý lương thưởng</h1>
          <p className="text-gray-500 mt-1">Theo dõi và quản lý lương thưởng nhân viên</p>
          {API_ORIGIN ? (
            <div className="text-xs text-gray-400 mt-1">API: {API_ORIGIN}</div>
          ) : (
            <div className="text-xs text-red-500 mt-1">Thiếu NEXT_PUBLIC_API_BASE trong .env.local</div>
          )}
        </div>

        <div className="flex gap-2">
          <Button variant="outline" onClick={handleExportReport} disabled={loading}>
            <Download className="size-4 mr-2" />
            Xuất báo cáo
          </Button>

          <Button
            className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700"
            onClick={handleCalculateSalary}
            disabled={loading}
          >
            <Calculator className="size-4 mr-2" />
            Tính lương tháng mới
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="p-6 bg-gradient-to-br from-emerald-500 to-emerald-600 text-white border-0 shadow-lg">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-emerald-100 text-sm">Tổng chi (Net) tháng này</p>
              <p className="text-2xl font-bold mt-2">{formatCurrency(stats.totalNet)}</p>
              <p className="text-sm text-emerald-100 mt-1">{stats.employeeCount} nhân viên</p>
            </div>
            <div className="size-12 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm">
              <DollarSign className="size-6" />
            </div>
          </div>
        </Card>

        <Card className="p-6 bg-gradient-to-br from-blue-500 to-blue-600 text-white border-0 shadow-lg">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-blue-100 text-sm">Lương trung bình (Net)</p>
              <p className="text-2xl font-bold mt-2">{formatCurrency(stats.avgNet)}</p>
              <p className="text-sm text-blue-100 mt-1">Theo tháng {selectedMonth}</p>
            </div>
            <div className="size-12 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm">
              <TrendingUp className="size-6" />
            </div>
          </div>
        </Card>

        <Card className="p-6 bg-gradient-to-br from-purple-500 to-purple-600 text-white border-0 shadow-lg">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-purple-100 text-sm">Tổng thưởng</p>
              <p className="text-2xl font-bold mt-2">{formatCurrency(stats.totalBonus)}</p>
              <p className="text-sm text-purple-100 mt-1">KPI + Dự án + Lễ tết</p>
            </div>
            <div className="size-12 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm">💰</div>
          </div>
        </Card>

        <Card className="p-6 bg-gradient-to-br from-orange-500 to-orange-600 text-white border-0 shadow-lg">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-orange-100 text-sm">Cần xử lý</p>
              <p className="text-2xl font-bold mt-2">{stats.needProcessCount}</p>
              <p className="text-sm text-orange-100 mt-1">Chưa “Đã thanh toán”</p>
            </div>
            <div className="size-12 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm">
              <Users className="size-6" />
            </div>
          </div>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
            <div className="flex items-center gap-2">
              <Label className="text-sm text-gray-600 min-w-[60px]">Tháng:</Label>
              <Input className="w-[140px]" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} />
            </div>

            <div className="flex items-center gap-2">
              <Label className="text-sm text-gray-600 min-w-[70px]">Trạng thái:</Label>
              <select
                className="h-10 rounded-md border border-gray-200 px-3 text-sm min-w-[180px]"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as any)}
              >
                <option value="all">Tất cả</option>
                <option value="pending">⏳ Chưa tính</option>
                <option value="calculated">🧮 Chờ duyệt</option>
                <option value="approved">✅ Chờ thanh toán</option>
                <option value="paid">💰 Đã thanh toán</option>
              </select>
            </div>
          </div>

          <div className="text-sm text-gray-600">
            Hiển thị: <span className="font-semibold text-gray-900">{filteredData.length}</span> / {monthData.length} nhân viên
          </div>
        </div>
      </Card>

      {/* Table (giống mẫu) */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">ID</th>
                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">Nhân viên</th>
                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">Phòng ban</th>
                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">Lương cơ bản</th>
                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">Thưởng</th>
                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">Tổng thu nhập</th>
                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">Thực nhận (Net)</th>
                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">Trạng thái</th>
                <th className="px-4 py-2 text-right text-xs font-semibold text-gray-600 uppercase">Hành động</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200">
              {filteredData.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 align-middle">{item.id}</td>

                  <td className="px-4 py-3 align-middle">
                    <div className="font-semibold text-gray-900">{item.name}</div>
                    <div className="text-xs text-gray-500">
                      {item.employeeId} • {item.position}
                    </div>
                  </td>

                  <td className="px-4 py-3 align-middle">{item.department}</td>

                  <td className="px-4 py-3 align-middle">{formatCurrency(item.baseSalary)}</td>

                  <td className="px-4 py-3 align-middle text-green-600 font-medium">
                    +{formatCurrency(item.bonusTotal ?? 0)}
                  </td>

                  <td className="px-4 py-3 align-middle font-semibold">
                    {formatCurrency(item.totalIncome ?? 0)}
                  </td>

                  <td className="px-4 py-3 align-middle font-semibold text-emerald-700">
                    {formatCurrency(item.netIncome ?? 0)}
                  </td>

                  <td className="px-4 py-3 align-middle">{getStatusBadge(item.status)}</td>

                  <td className="px-4 py-3 align-middle">
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => handleViewDetail(item)}>
                        Chi tiết
                      </Button>

                      <Button variant="outline" size="sm" onClick={() => handleSendPayslip(item)}>
                        Gửi phiếu lương
                      </Button>

                      {item.status === "calculated" && (
                        <Button size="sm" onClick={() => handleApproveSalary(item)}>
                          Duyệt
                        </Button>
                      )}

                      {item.status === "approved" && (
                        <Button size="sm" onClick={() => handlePay(item.id)}>
                          Thanh toán
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}

              {!loading && filteredData.length === 0 && (
                <tr>
                  <td className="px-6 py-10 text-center text-sm text-gray-500" colSpan={9}>
                    Không có dữ liệu cho bộ lọc hiện tại.
                  </td>
                </tr>
              )}

              {loading && (
                <tr>
                  <td className="px-6 py-10 text-center text-sm text-gray-500" colSpan={9}>
                    Đang tải dữ liệu...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Detail Dialog */}
      <Dialog open={showDetailDialog} onOpenChange={setShowDetailDialog}>
        <DialogContent className="sm:max-w-[720px] max-h-[85vh] overflow-y-auto">
          <DialogHeader className="border-b pb-4">
            <DialogTitle className="text-xl font-bold">Chi tiết lương</DialogTitle>
            <DialogDescription>Tổng quan thu nhập & khấu trừ nhân viên</DialogDescription>
          </DialogHeader>

          {selectedEmployee && (
            <div className="space-y-4 text-sm">
              <div className="rounded-lg border p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-gray-900">
                      {selectedEmployee.name} ({selectedEmployee.employeeId})
                    </div>
                    <div className="text-xs text-gray-500">
                      {selectedEmployee.position} • {selectedEmployee.department} • Tháng {selectedEmployee.month}
                    </div>
                  </div>
                  {getStatusBadge(selectedEmployee.status)}
                </div>

                <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Row label="Lương cơ bản" value={formatCurrency(selectedEmployee.baseSalary)} />
                  <Row label="Tổng thu nhập" value={formatCurrency(selectedEmployee.totalIncome ?? 0)} />
                  <Row label="Thực nhận (Net)" value={formatCurrency(selectedEmployee.netIncome ?? 0)} valueClass="font-bold text-emerald-700" />
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <Button variant="outline" onClick={() => setShowDetailDialog(false)}>
              Đóng
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Approve Dialog */}
      <Dialog open={showApproveDialog} onOpenChange={setShowApproveDialog}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Duyệt lương</DialogTitle>
            <DialogDescription>Xác nhận duyệt lương (🧮 Chờ duyệt → ✅ Chờ thanh toán)</DialogDescription>
          </DialogHeader>

          {selectedEmployee && (
            <div className="space-y-3 rounded-lg border p-4 text-sm">
              <div className="font-semibold text-gray-900">
                {selectedEmployee.name} ({selectedEmployee.employeeId})
              </div>
              <Row label="Phòng ban" value={selectedEmployee.department} />
              <Row label="Tháng" value={selectedEmployee.month} />
              <Row label="Thực nhận (Net)" value={formatCurrency(selectedEmployee.netIncome ?? 0)} valueClass="font-bold text-emerald-700" />
            </div>
          )}

          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setShowApproveDialog(false)}>
              Hủy bỏ
            </Button>
            <Button
              className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700"
              onClick={handleConfirmApprove}
            >
              Duyệt lương
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ label, value, valueClass }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="text-gray-600">{label}</div>
      <div className={valueClass ?? "font-medium text-gray-900"}>{value}</div>
    </div>
  );
}