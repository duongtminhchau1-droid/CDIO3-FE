'use client';
import { DollarSign, TrendingUp, Users, Download, Calculator } from "lucide-react";
import { useMemo, useState, useEffect } from "react";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "./ui/dialog";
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
    status: string;
}
interface SalaryItem {
    id: number;
    employeeId: string;
    name: string;
    department: string;
    position: string;
    month: string; // YYYY-MM

    // Lương cơ bản
    baseSalary: number;

    // Phụ cấp
    mealAllowance: number;
    transportAllowance: number;
    phoneAllowance: number;
    housingAllowance: number;

    // Làm thêm
    standardDays: number; // mặc định 22
    workDays: number; // số ngày công thực tế
    overtimeHours: number;
    overtimeRate: number; // 1.5, 2.0, 3.0

    // Thưởng
    kpiBonus: number;
    projectBonus: number;
    holidayBonus: number;

    // Các khoản trừ
    socialInsurance: number; // BHXH
    healthInsurance: number; // BHYT
    unemploymentInsurance: number; // BHTN
    personalIncomeTax: number; // Thuế TNCN
    advancePayment: number; // Tạm ứng
    penalties: number; // Phạt

    // Trừ lương do nghỉ/vi phạm (nếu có)
    salaryDeduction?: number; // ví dụ nghỉ không phép trừ lương theo ngày

    // Workflow
    status: SalaryStatus;
    calculatedDate?: string;
    approvedDate?: string;
    paidDate?: string;
}

export function Salary() {
    const todayISO = () => new Date().toISOString().slice(0, 10);

    const formatCurrency = (amount: number) =>
        new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(amount);

    const calcOvertimePay = (item: SalaryItem) => {
        const hourly = item.baseSalary / item.standardDays / 8;
        return Math.round(hourly * item.overtimeHours * item.overtimeRate);
    };

    const calcAllowances = (item: SalaryItem) =>
        item.mealAllowance + item.transportAllowance + item.phoneAllowance + item.housingAllowance;

    const calcBonuses = (item: SalaryItem) =>
        item.kpiBonus + item.projectBonus + item.holidayBonus;

    const calcTotalIncome = (item: SalaryItem) => {
        const overtimePay = calcOvertimePay(item);
        const allowances = calcAllowances(item);
        const bonuses = calcBonuses(item);
        const salaryDeduction = item.salaryDeduction ?? 0;

        // Thu nhập = Lương cơ bản - trừ lương (nghỉ/vi phạm) + phụ cấp + OT + thưởng
        return Math.round(item.baseSalary - salaryDeduction + allowances + overtimePay + bonuses);
    };

    const calcTotalDeduction = (item: SalaryItem) =>
        Math.round(
            item.socialInsurance +
            item.healthInsurance +
            item.unemploymentInsurance +
            item.personalIncomeTax +
            item.advancePayment +
            item.penalties
        );

    const calcNet = (item: SalaryItem) => Math.round(calcTotalIncome(item) - calcTotalDeduction(item));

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
const API_BASE = "https://localhost:7258/api/admin/salary";

const [selectedMonth, setSelectedMonth] = useState("2026-01");
const [filterStatus, setFilterStatus] = useState<"all" | SalaryStatus>("all");

const [dashboard, setDashboard] = useState<SalaryDashboardResponse | null>(null);
const [salaryData, setSalaryData] = useState<SalaryListResponse[]>([]);
const [salaryView, setSalaryView] = useState<SalaryItem[]>([]);
const [loading, setLoading] = useState(false);

const [showCalculateDialog, setShowCalculateDialog] = useState(false);
const [showDetailDialog, setShowDetailDialog] = useState(false);
const [showApproveDialog, setShowApproveDialog] = useState(false);

const [selectedEmployee, setSelectedEmployee] = useState<SalaryItem | null>(null);

// convert YYYY-MM -> month/year
const getMonthYear = () => {
    const [year, month] = selectedMonth.split("-");
    return { month: Number(month), year: Number(year) };
};

// map status FE -> BE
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

// map status BE -> FE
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
const toSalaryItem = (x: SalaryListResponse): SalaryItem => {
    // NOTE: BE hiện chưa trả name/department/position => tạm hiển thị theo format NVxxx
    // Nếu sau này BE trả thêm, chỉ cần thay các field dưới đây.
    const code = `NV${String(x.employeeId).padStart(3, "0")}`;

    // Tạo mock department/position để UI không bị lệch cột
    // (Bạn có thể thay bằng mapping thật nếu có Employee API)
    const department = "—";
    const position = "—";

    // UI cũ dùng month dạng YYYY-MM
    const monthStr = `${x.year}-${String(x.month).padStart(2, "0")}`;

    // UI cũ tính totalIncome/net theo SalaryItem
    // Nhưng BE đã có totalSalary => ta gán baseSalary=salaryBase,
    // bonus vào kpiBonus để “Tổng thưởng” không bị 0
    // Các khoản còn lại = 0 để công thức không NaN
    return {
        id: x.id,
        employeeId: code,
        name: code,
        department,
        position,
        month: monthStr,

        baseSalary: Number(x.salaryBase ?? 0),

        mealAllowance: 0,
        transportAllowance: 0,
        phoneAllowance: 0,
        housingAllowance: 0,

        standardDays: 22,
        workDays: 22,
        overtimeHours: 0,
        overtimeRate: 1.5,

        kpiBonus: Number(x.bonus ?? 0),
        projectBonus: 0,
        holidayBonus: 0,

        socialInsurance: 0,
        healthInsurance: 0,
        unemploymentInsurance: 0,
        personalIncomeTax: 0,
        advancePayment: 0,
        penalties: 0,

        status: mapStatusFromBE(x.status),
        calculatedDate: undefined,
        approvedDate: undefined,
        paidDate: undefined,
    };
};
// helper: fetch kèm token
const fetchWithAuth = (url: string, options: RequestInit = {}) => {
    const token = localStorage.getItem("token");
    return fetch(url, {
        ...options,
        headers: {
            ...(options.headers ?? {}),
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
        },
    });
};

// LOAD DATA
const fetchData = async () => {
    try {
        setLoading(true);

        const { month, year } = getMonthYear();

        // Dashboard
        const dashRes = await fetchWithAuth(`${API_BASE}/dashboard?month=${month}&year=${year}`);
        if (!dashRes.ok) {
            console.error("Dashboard error:", dashRes.status, await dashRes.text());
            setDashboard(null);
            setSalaryData([]);
            return;
        }
        const dashData: SalaryDashboardResponse = await dashRes.json();
        setDashboard(dashData);

        // List
        const statusParam =
            filterStatus === "all"
                ? ""
                : `&status=${encodeURIComponent(mapStatusToBE(filterStatus))}`;

        const listRes = await fetchWithAuth(`${API_BASE}?month=${month}&year=${year}${statusParam}`);
        if (!listRes.ok) {
            console.error("List error:", listRes.status, await listRes.text());
            setSalaryData([]);
            return;
        }
        const listData: SalaryListResponse[] = await listRes.json();
        setSalaryData(listData);
        setSalaryView(listData.map(toSalaryItem));
    } catch (err) {
        console.error("fetchData error:", err);
    } finally {
        setLoading(false);
    }
};

useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
}, [selectedMonth, filterStatus]);

// monthData đúng kiểu number month/year
const { month, year } = getMonthYear();

const monthData = useMemo(
    () => salaryView.filter((x) => x.month === selectedMonth),
    [salaryView, selectedMonth]
);
// filterStatus là FE enum => phải map từ BE

const filteredData = useMemo(() => {
    if (filterStatus === "all") return monthData;
    return monthData.filter((x) => x.status === filterStatus);
}, [monthData, filterStatus]);


// stats: SalaryListResponse dùng totalSalary/bonus (không dùng calcNet/calcBonuses của SalaryItem nữa)
const stats = useMemo(() => {
    const list = monthData;

    const totalNet = list.reduce((sum, x) => sum + (x.totalSalary ?? 0), 0);
    const avgNet = list.length ? totalNet / list.length : 0;
    const totalBonus = list.reduce((sum, x) => sum + (x.bonus ?? 0), 0);

    const needProcessCount = list.filter((x) => mapStatusFromBE(x.status) !== "paid").length;

    return {
        totalNet,
        avgNet,
        totalBonus,
        needProcessCount,
        employeeCount: list.length,
    };
}, [monthData]);

// ACTIONS (POST) - bỏ credentials include, dùng Bearer token
const handleCalculateSalary = async () => {
    try {
        const { month, year } = getMonthYear();
        const res = await fetchWithAuth(`${API_BASE}/calculate?month=${month}&year=${year}`, {
            method: "POST",
        });

        if (!res.ok) {
            console.error("Calculate error:", res.status, await res.text());
            return;
        }

        await fetchData();
    } catch (e) {
        console.error(e);
    }
};

const handleApprove = async (id: number) => {
    try {
        const res = await fetchWithAuth(`${API_BASE}/${id}/approve`, { method: "POST" });
        if (!res.ok) {
            console.error("Approve error:", res.status, await res.text());
            return;
        }
        await fetchData();
    } catch (e) {
        console.error(e);
    }
};

const handlePay = async (id: number) => {
    try {
        const res = await fetchWithAuth(`${API_BASE}/${id}/pay`, { method: "POST" });
        if (!res.ok) {
            console.error("Pay error:", res.status, await res.text());
            return;
        }
        await fetchData();
    } catch (e) {
        console.error(e);
    }
};
    const handleConfirmCalculate = () => {
        // Chỉ chuyển những nhân viên status pending của tháng đang chọn sang calculated
        const pendingInMonth = monthData.filter((x) => x.status === "pending");
        setSalaryData((prev) =>
            prev.map((x) => {
                if (x.month !== selectedMonth) return x;
                if (x.status !== "pending") return x;
                return { ...x, status: "calculated", calculatedDate: todayISO() };
            })
        );

        const totalNetAfter = monthData.reduce((sum, x) => sum + calcNet(x), 0);

        alert(
            `✅ Đã tính lương thành công!\n\n` +
            `Tháng: ${selectedMonth}\n` +
            `Số lượng: ${pendingInMonth.length} nhân viên\n` +
            `Tổng chi (Net): ${formatCurrency(totalNetAfter)}`
        );

        setShowCalculateDialog(false);
    };

    const handleApproveSalary = (employee: SalaryItem) => {
        setSelectedEmployee(employee);
        setShowApproveDialog(true);
    };

    const handleConfirmApprove = () => {
        if (!selectedEmployee) return;

        setSalaryData((prev) =>
            prev.map((x) => {
                if (x.id !== selectedEmployee.id) return x;
                if (x.status !== "calculated") return x;
                return { ...x, status: "approved", approvedDate: todayISO() };
            })
        );

        alert(
            `✅ Đã duyệt lương cho ${selectedEmployee.name}!\n\n` +
            `Số tiền (Net): ${formatCurrency(calcNet(selectedEmployee))}\n` +
            `Trạng thái: Chờ thanh toán`
        );

        setShowApproveDialog(false);
    };

    const handlePaySalary = (employee: SalaryItem) => {
        if (
            !confirm(
                `Xác nhận thanh toán lương cho ${employee.name}?\n\nSố tiền (Net): ${formatCurrency(
                    calcNet(employee)
                )}`
            )
        )
            return;

        setSalaryData((prev) =>
            prev.map((x) => {
                if (x.id !== employee.id) return x;
                if (x.status !== "approved") return x;
                return { ...x, status: "paid", paidDate: todayISO() };
            })
        );

        alert(
            `✅ Đã thanh toán lương cho ${employee.name}!\n\n` +
            `Số tiền (Net): ${formatCurrency(calcNet(employee))}\n` +
            `Trạng thái: Đã thanh toán`
        );
    };

    const handleSendPayslip = (employee: SalaryItem) => {
        alert(
            `📧 Đang gửi phiếu lương qua email...\n\n` +
            `Nhân viên: ${employee.name}\n` +
            `Email: ${employee.employeeId}@company.com\n` +
            `Tháng: ${employee.month}`
        );
    };
const handleExportReport = () => {
    const totalNet = filteredData.reduce((sum, x) => sum + (x.totalSalary ?? 0), 0);
    const avgNet = filteredData.length ? totalNet / filteredData.length : 0;

    alert(
        `Đang xuất báo cáo lương tháng ${selectedMonth}...\n\n` +
        `Tổng: ${filteredData.length} nhân viên\n` +
        `Tổng chi (Net): ${formatCurrency(totalNet)}\n` +
        `Lương TB (Net): ${formatCurrency(avgNet)}`
    );
};
    return (
        <div className="space-y-5 text-[13px]">
            {/* Header */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900">Quản lý lương thưởng</h1>
                    <p className="text-gray-500 mt-1">Theo dõi và quản lý lương thưởng nhân viên</p>
                </div>

                <div className="flex gap-2">
                    <Button variant="outline" onClick={handleExportReport}>
                        <Download className="size-4 mr-2" />
                        Xuất báo cáo
                    </Button>

                    <Button
                        className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700"
                        onClick={handleCalculateSalary}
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
                        <div className="size-12 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm">
                            💰
                        </div>
                    </div>
                </Card>

                <Card className="p-6 bg-gradient-to-br from-orange-500 to-orange-600 text-white border-0 shadow-lg">
                    <div className="flex items-start justify-between">
                        <div>
                            <p className="text-orange-100 text-sm">Cần xử lý</p>
                            <p className="text-2xl font-bold mt-2">{stats.needProcessCount}</p>
                            <p className="text-sm text-orange-100 mt-1">Chưa "Đã thanh toán"</p>
                        </div>
                        <div className="size-12 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm">
                            <Users className="size-6" />
                        </div>
                    </div>
                </Card>
            </div>

            {/* Filters - Moved above table */}
            <Card className="p-4">
                <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
                    <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                        <div className="flex items-center gap-2">
                            <Label className="text-sm text-gray-600 min-w-[60px]">Tháng:</Label>
                            <Input
                                className="w-[140px]"
                                value={selectedMonth}
                                onChange={(e) => setSelectedMonth(e.target.value)}
                                placeholder="YYYY-MM"
                            />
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

            {/* Salary Table */}
            <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr className="bg-gray-50 border-b border-gray-200">
                                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">
                                    ID
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">
                                    Nhân viên
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">
                                    Phòng ban
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">
                                    Lương cơ bản
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">
                                    Thưởng
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">
                                    Tổng thu nhập
                                </th>
                               
                                <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600 uppercase">
                                    Trạng thái
                                </th>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-gray-600 uppercase">
                                    Hành động
                                </th>
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-gray-200">
                        {filteredData.map((item) => {
                            const feStatus = mapStatusFromBE(item.status);
                            
    return (
        <tr key={item.id}>
            <td className="px-4 py-2">{item.id}</td>

            <td className="px-4 py-2">
                NV{item.employeeId}
            </td>

            <td className="px-4 py-2">
                {item.month}/{item.year}
            </td>

            <td className="px-4 py-2">
                {formatCurrency(item.salaryBase)}
            </td>

            <td className="px-4 py-2 text-green-600">
                +{formatCurrency(item.bonus)}
            </td>

            <td className="px-4 py-2 font-bold">
                {formatCurrency(item.totalSalary)}
            </td>

            <td className="px-4 py-2">
                {getStatusBadge(feStatus)}
            </td>

            <td className="px-4 py-2 flex gap-2">
                {feStatus === "calculated" && (
                    <Button size="sm" onClick={() => handleApprove(item.id)}>
                        Duyệt
                    </Button>
                )}

                {feStatus === "approved" && (
                    <Button size="sm" onClick={() => handlePay(item.id)}>
                        Thanh toán
                    </Button>
                )}
            </td>
        </tr>
    );   
                            })}

                            {filteredData.length === 0 && (
                                <tr>
                                    <td className="px-6 py-10 text-center text-sm text-gray-500" colSpan={9}>
                                        Không có dữ liệu cho bộ lọc hiện tại.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* Calculate Salary Dialog */}
            <Dialog open={showCalculateDialog} onOpenChange={setShowCalculateDialog}>
                <DialogContent className="sm:max-w-[520px]">
                    <DialogHeader>
                        <DialogTitle>Tính lương tháng mới</DialogTitle>
                        <DialogDescription>
                            Bạn có chắc chắn muốn tính lương cho tháng <b>{selectedMonth}</b> không?
                            <br />
                            Hệ thống sẽ chuyển trạng thái từ <b>⏳ Chưa tính</b> → <b>🧮 Chờ duyệt</b>.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="flex justify-end gap-3">
                        <Button variant="outline" onClick={() => setShowCalculateDialog(false)}>
                            Hủy bỏ
                        </Button>
                        <Button
                            className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700"
                            onClick={handleConfirmCalculate}
                        >
                            Tính lương
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Detail Dialog */}
            <Dialog open={showDetailDialog} onOpenChange={setShowDetailDialog}>
                <DialogContent className="sm:max-w-[720px] max-h-[85vh] overflow-y-auto">
                    <DialogHeader className="border-b pb-4">
                        <DialogTitle className="text-xl font-bold">Chi tiết lương</DialogTitle>
                        <DialogDescription>Tổng quan thu nhập & khấu trừ nhân viên</DialogDescription>
                    </DialogHeader>

                    {selectedEmployee && (
                        <div className="space-y-5">
                            {/* Employee info */}
                            <div className="rounded-lg border p-4">
                                <div className="flex items-center justify-between gap-3">
                                    <div>
                                        <div className="text-sm font-semibold text-gray-900">
                                            {selectedEmployee.name} ({selectedEmployee.employeeId})
                                        </div>
                                        <div className="text-xs text-gray-500">
                                            {selectedEmployee.position} • {selectedEmployee.department} • Tháng{" "}
                                            {selectedEmployee.month}
                                        </div>
                                    </div>
                                    {getStatusBadge(selectedEmployee.status)}
                                </div>

                                <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                                    <div>
                                        <div className="text-xs text-gray-500">Ngày công</div>
                                        <div className="font-medium">
                                            {selectedEmployee.workDays}/{selectedEmployee.standardDays} ngày
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-xs text-gray-500">OT</div>
                                        <div className="font-medium">
                                            {selectedEmployee.overtimeHours}h × {selectedEmployee.overtimeRate}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-xs text-gray-500">Thực nhận</div>
                                        <div className="text-lg font-bold text-emerald-700">
                                            {formatCurrency(calcNet(selectedEmployee))}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Income */}
                            <div className="rounded-xl border bg-gray-50 p-5">
                                <div className="text-sm font-semibold text-gray-900 mb-3">✅ Thu nhập</div>
                                <div className="space-y-2 text-sm">
                                    <Row label="Lương cơ bản" value={formatCurrency(selectedEmployee.baseSalary)} />
                                    {(selectedEmployee.salaryDeduction ?? 0) > 0 && (
                                        <Row
                                            label="Trừ lương (nghỉ/vi phạm)"
                                            value={`-${formatCurrency(selectedEmployee.salaryDeduction ?? 0)}`}
                                            valueClass="text-red-600 font-medium"
                                        />
                                    )}
                                    <Row
                                        label="Phụ cấp (ăn + xăng + phone + nhà)"
                                        value={formatCurrency(calcAllowances(selectedEmployee))}
                                    />
                                    <Row
                                        label="Lương làm thêm (OT)"
                                        value={formatCurrency(calcOvertimePay(selectedEmployee))}
                                    />
                                    <Row
                                        label="Thưởng (KPI + dự án + lễ tết)"
                                        value={formatCurrency(calcBonuses(selectedEmployee))}
                                    />
                                    <div className="pt-2 border-t">
                                        <Row
                                            label="TỔNG THU NHẬP"
                                            value={formatCurrency(calcTotalIncome(selectedEmployee))}
                                            valueClass="font-bold"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Deduction */}
                            <div className="rounded-lg border p-4">
                                <div className="text-sm font-semibold text-gray-900 mb-3">❌ Khấu trừ</div>
                                <div className="space-y-2 text-sm">
                                    <Row
                                        label="BHXH"
                                        value={`-${formatCurrency(selectedEmployee.socialInsurance)}`}
                                        valueClass="text-red-600 font-medium"
                                    />
                                    <Row
                                        label="BHYT"
                                        value={`-${formatCurrency(selectedEmployee.healthInsurance)}`}
                                        valueClass="text-red-600 font-medium"
                                    />
                                    <Row
                                        label="BHTN"
                                        value={`-${formatCurrency(selectedEmployee.unemploymentInsurance)}`}
                                        valueClass="text-red-600 font-medium"
                                    />
                                    <Row
                                        label="Thuế TNCN"
                                        value={`-${formatCurrency(selectedEmployee.personalIncomeTax)}`}
                                        valueClass="text-red-600 font-medium"
                                    />
                                    <Row
                                        label="Tạm ứng"
                                        value={`-${formatCurrency(selectedEmployee.advancePayment)}`}
                                        valueClass="text-red-600 font-medium"
                                    />
                                    <Row
                                        label="Phạt"
                                        value={`-${formatCurrency(selectedEmployee.penalties)}`}
                                        valueClass="text-red-600 font-medium"
                                    />
                                    <div className="pt-2 border-t">
                                        <Row
                                            label="TỔNG KHẤU TRỪ"
                                            value={`-${formatCurrency(calcTotalDeduction(selectedEmployee))}`}
                                            valueClass="font-bold text-red-700"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Dates */}
                            <div className="rounded-lg border p-4">
                                <div className="text-sm font-semibold text-gray-900 mb-3">🗓️ Mốc thời gian</div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                                    <div>
                                        <div className="text-xs text-gray-500">Ngày tính</div>
                                        <div className="font-medium">{selectedEmployee.calculatedDate ?? "-"}</div>
                                    </div>
                                    <div>
                                        <div className="text-xs text-gray-500">Ngày duyệt</div>
                                        <div className="font-medium">{selectedEmployee.approvedDate ?? "-"}</div>
                                    </div>
                                    <div>
                                        <div className="text-xs text-gray-500">Ngày thanh toán</div>
                                        <div className="font-medium">{selectedEmployee.paidDate ?? "-"}</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="flex justify-end gap-3">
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
                        <DialogDescription>
                            Xác nhận duyệt lương (🧮 Chờ duyệt → ✅ Chờ thanh toán)
                        </DialogDescription>
                    </DialogHeader>

                    {selectedEmployee && (
                        <div className="space-y-3 rounded-lg border p-4 text-sm">
                            <div className="font-semibold text-gray-900">
                                {selectedEmployee.name} ({selectedEmployee.employeeId})
                            </div>
                            <Row label="Phòng ban" value={selectedEmployee.department} />
                            <Row label="Tháng" value={selectedEmployee.month} />
                            <Row label="Thực nhận (Net)" value={formatCurrency(calcNet(selectedEmployee))} />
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

function Row({
    label,
    value,
    valueClass,
}: {
    label: string;
    value: string;
    valueClass?: string;
}) {
    return (
        <div className="flex items-center justify-between gap-3">
            <div className="text-gray-600">{label}</div>
            <div className={valueClass ?? "font-medium text-gray-900"}>{value}</div>
        </div>
    );
}