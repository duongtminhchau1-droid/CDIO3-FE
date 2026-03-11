'use client';
import { Edit, Trash2, Search, Plus, Download } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Input } from './ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Label } from './ui/label';

interface Employee {
  id: number;
  name: string;
  department: string;
  position: string;
  role: 'manager' | 'staff';
  salary: string;
  status: 'active' | 'inactive';
  email: string;

  // giữ thêm raw để filter/sửa
  departmentId?: number | null;
  positionId?: number | null;
  salaryBase?: number | null;
  phone?: string | null;
}

/** ==== Backend DTOs ==== */
interface EmployeeApi {
  id: number;
  email: string;
  password: string | null;
  role: string;
  fullName: string | null;
  phone: string | null;
  address: string | null;
  status: string | null;
  createdAt: string;

  departmentId: number | null;
  departmentName?: string | null;   // ✅ thêm
  positionId: number | null;
  positionTitle?: string | null;    // ✅ thêm
  salaryBase: number | null;
}

interface EmployeeCreateApi {
  email: string;
  password: string;
  role: string; // "ADMIN" | "EMPLOYEE"
  fullName: string;
  phone?: string | null;
  status?: string; // "Đang làm việc" | "Đã nghỉ việc"

  // ✅ thêm theo DB
  departmentId?: number | null;
  positionId?: number | null;
  salaryBase?: number | null;
}

interface EmployeeUpdateApi {
  email: string;
  role: string;
  fullName: string;
  phone?: string | null;
  status?: string;

  // ✅ thêm theo DB
  departmentId?: number | null;
  positionId?: number | null;
  salaryBase?: number | null;
}

/** ==== Config API ==== */
const API_BASE = 'https://cdio3-cs-production.up.railway.app';

/** Token lấy từ localStorage (đổi key nếu dự án bạn khác) */
function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token') || localStorage.getItem('accessToken');
}

/** fetch wrapper */
async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: HeadersInit = {
    accept: '*/*',
    ...(options.headers || {}),
  };

  if (options.body && !(headers as any)['Content-Type']) {
    (headers as any)['Content-Type'] = 'application/json';
  }

  if (token) {
    (headers as any)['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (res.status === 204) {
    return null as unknown as T;
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;

  if (!res.ok) {
    const msg =
      (data && (data.message || data.error)) ||
      `Request failed: ${res.status} ${res.statusText}`;
    throw new Error(msg);
  }

  return data as T;
}

/** ==== Department mapping (theo danh sách bạn gửi) ==== */
const DEPARTMENT_MAP: Record<number, string> = {
  1: 'IT',
  2: 'HR',
  3: 'Marketing',
  4: 'Sales',
  5: 'Finance',
};

function getDepartmentName(deptId: number | null | undefined): string {
  if (!deptId) return '—';
  return DEPARTMENT_MAP[deptId] || `#${deptId}`;
}

/** ==== Format salary ==== */
function formatVnd(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  try {
    return `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
  } catch {
    return `${amount} đ`;
  }
}

/** ==== Parse helpers from dialog inputs ==== */
function parseDepartmentId(input: string): number | null {
  const raw = (input || '').trim();
  if (!raw) return null;

  // nếu user nhập số
  const asNumber = Number(raw);
  if (!Number.isNaN(asNumber) && Number.isFinite(asNumber)) {
    return asNumber;
  }

  // match theo tên phòng ban (IT/HR/Marketing/Sales/Finance)
  const upper = raw.toUpperCase();
  const found = Object.entries(DEPARTMENT_MAP).find(([, name]) => name.toUpperCase() === upper);
  if (found) return Number(found[0]);

  return null;
}

function parsePositionId(input: string): number | null {
  const raw = (input || '').trim();
  if (!raw) return null;
  const asNumber = Number(raw);
  if (!Number.isNaN(asNumber) && Number.isFinite(asNumber)) return asNumber;
  // chưa có bảng position name -> id, nên chỉ nhận số
  return null;
}

function parseSalaryBase(input: string): number | null {
  const raw = (input || '').trim();
  if (!raw) return null;

  // bỏ hết ký tự không phải số/dấu chấm/dấu phẩy
  const cleaned = raw.replace(/[^\d.,-]/g, '').replace(/,/g, '');
  const val = Number(cleaned);
  if (Number.isNaN(val) || !Number.isFinite(val)) return null;
  return val;
}

/** ==== Mapping backend -> UI ==== */
function mapApiToUi(emp: EmployeeApi): Employee {
  const roleUi: 'manager' | 'staff' =
    (emp.role || '').toUpperCase() === 'ADMIN' ? 'manager' : 'staff';

  const statusUi: 'active' | 'inactive' =
    (emp.status || '').trim() === 'Đang làm việc' ? 'active' : 'inactive';

  const departmentName =
    (emp.departmentName && emp.departmentName.trim())
      ? emp.departmentName
      : getDepartmentName(emp.departmentId);

  const positionName =
    (emp.positionTitle && emp.positionTitle.trim())
      ? emp.positionTitle
      : (emp.positionId ? `#${emp.positionId}` : '—');

  const salaryText = formatVnd(emp.salaryBase);

  return {
    id: emp.id,
    name: emp.fullName ?? 'Chưa cập nhật',
    department: departmentName,
    position: positionName,
    role: roleUi,
    salary: salaryText,
    status: statusUi,
    email: emp.email,

    departmentId: emp.departmentId ?? null,
    positionId: emp.positionId ?? null,
    salaryBase: emp.salaryBase ?? null,
    phone: emp.phone ?? null,
  };
}

function mapUiRoleToApi(role: 'manager' | 'staff'): string {
  return role === 'manager' ? 'ADMIN' : 'EMPLOYEE';
}

function mapUiStatusToApi(status: 'active' | 'inactive'): string {
  return status === 'active' ? 'Đang làm việc' : 'Đã nghỉ việc';
}

export function EmployeeTable() {
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const itemsPerPage = 5;

  /** Data từ API */
  const [allEmployees, setAllEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingAction, setLoadingAction] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Form states Add/Edit */
  const [editForm, setEditForm] = useState<Employee | null>(null);

  const [addForm, setAddForm] = useState<{
    name: string;
    department: string; // nhập IT/HR/...
    position: string;   // nhập số id
    role: 'manager' | 'staff';
    salary: string;     // nhập số
    status: 'active' | 'inactive';
    email: string;
    password: string;
    phone: string;
  }>({
    name: '',
    department: '',
    position: '',
    role: 'staff',
    salary: '',
    status: 'active',
    email: '',
    password: '123456',
    phone: '',
  });

  const fetchEmployees = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<EmployeeApi[]>(`${API_BASE}/api/admin/employees`, { method: 'GET' });
      const mapped = (data || []).map(mapApiToUi);
      setAllEmployees(mapped);
    } catch (e: any) {
      setError(e?.message || 'Không tải được danh sách nhân viên');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  // Filter employees
  const filteredEmployees = useMemo(() => {
    return allEmployees.filter((emp) => {
      const matchesSearch =
        emp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        emp.department.toLowerCase().includes(searchQuery.toLowerCase()) ||
        emp.position.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesDepartment =
        departmentFilter === 'all' || emp.department === departmentFilter;

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && emp.status === 'active') ||
        (statusFilter === 'inactive' && emp.status === 'inactive');

      const matchesRole = roleFilter === 'all' || emp.role === roleFilter;

      return matchesSearch && matchesDepartment && matchesStatus && matchesRole;
    });
  }, [allEmployees, searchQuery, departmentFilter, statusFilter, roleFilter]);

  // Pagination
  const totalPages = Math.ceil(filteredEmployees.length / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentEmployees = filteredEmployees.slice(startIndex, endIndex);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(1);
  }, [totalPages, currentPage]);

  const handleEdit = async (employee: Employee) => {
    setSelectedEmployee(employee);
    setShowEditDialog(true);

    try {
      setLoadingAction(true);
      const detail = await apiFetch<EmployeeApi>(`${API_BASE}/api/admin/employees/${employee.id}`, { method: 'GET' });
      const mapped = mapApiToUi(detail);
      setEditForm(mapped);
    } catch {
      setEditForm({ ...employee });
    } finally {
      setLoadingAction(false);
    }
  };

  const handleDelete = async (employee: Employee) => {
    if (confirm(`Bạn có chắc chắn muốn xóa nhân viên ${employee.name}?`)) {
      try {
        setLoadingAction(true);
        await apiFetch<void>(`${API_BASE}/api/admin/employees/${employee.id}`, { method: 'DELETE' });
        alert(`Đã xóa nhân viên ${employee.name}`);
        await fetchEmployees();
      } catch (e: any) {
        alert(e?.message || 'Xóa nhân viên thất bại');
      } finally {
        setLoadingAction(false);
      }
    }
  };

  const handleExportExcel = () => {
    alert('Đang xuất file Excel với ' + filteredEmployees.length + ' nhân viên...');
    // export excel client-side nếu bạn cần mình viết tiếp
  };

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  /** PUT */
  const handleSubmitEdit = async () => {
    if (!editForm) return;

    if (!editForm.name?.trim()) {
      alert('Vui lòng nhập tên');
      return;
    }
    if (!editForm.email?.trim()) {
      alert('Vui lòng nhập email');
      return;
    }

    // department/position/salary lấy từ UI hiện tại (department là text IT/HR..., position là "#id" hoặc "id")
    const deptId =
      editForm.departmentId ??
      parseDepartmentId(editForm.department) ??
      null;

    const posId =
      editForm.positionId ??
      parsePositionId(editForm.position.replace('#', '')) ??
      null;

    // salary đang hiển thị "xx đ" nên không parse được từ editForm.salary nếu user chưa sửa.
    // mình parse nếu user đã nhập số, còn nếu không thì dùng salaryBase cũ.
    const salaryBase =
      parseSalaryBase(editForm.salary) ??
      editForm.salaryBase ??
      null;

    const payload: EmployeeUpdateApi = {
      email: editForm.email,
      role: mapUiRoleToApi(editForm.role),
      fullName: editForm.name,
      phone: editForm.phone ?? null,
      status: mapUiStatusToApi(editForm.status),

      departmentId: deptId,
      positionId: posId,
      salaryBase: salaryBase,
    };

    try {
      setLoadingAction(true);
      await apiFetch<void>(`${API_BASE}/api/admin/employees/${editForm.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      setShowEditDialog(false);
      setSelectedEmployee(null);
      setEditForm(null);
      await fetchEmployees();
      alert('Cập nhật thành công');
    } catch (e: any) {
      alert(e?.message || 'Cập nhật thất bại');
    } finally {
      setLoadingAction(false);
    }
  };

  /** POST */
  const handleSubmitAdd = async () => {
    if (!addForm.name.trim()) {
      alert('Vui lòng nhập tên');
      return;
    }
    if (!addForm.email.trim()) {
      alert('Vui lòng nhập email');
      return;
    }
    if (!addForm.password.trim()) {
      alert('Vui lòng nhập mật khẩu');
      return;
    }

    const deptId = parseDepartmentId(addForm.department);
    const posId = parsePositionId(addForm.position);
    const salaryBase = parseSalaryBase(addForm.salary);

    const payload: EmployeeCreateApi = {
      email: addForm.email,
      password: addForm.password,
      role: mapUiRoleToApi(addForm.role),
      fullName: addForm.name,
      phone: addForm.phone || null,
      status: mapUiStatusToApi(addForm.status),

      departmentId: deptId,
      positionId: posId,
      salaryBase: salaryBase,
    };

    try {
      setLoadingAction(true);
      await apiFetch<EmployeeApi>(`${API_BASE}/api/admin/employees`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setShowAddDialog(false);
      setAddForm({
        name: '',
        department: '',
        position: '',
        role: 'staff',
        salary: '',
        status: 'active',
        email: '',
        password: '123456',
        phone: '',
      });

      await fetchEmployees();
      alert('Thêm nhân viên thành công');
    } catch (e: any) {
      alert(e?.message || 'Thêm nhân viên thất bại');
    } finally {
      setLoadingAction(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Quản lý nhân viên</h1>
          <p className="text-gray-500 mt-1">Quản lý thông tin và hồ sơ nhân viên</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="gap-2" onClick={handleExportExcel}>
            <Download className="size-4" />
            Xuất Excel
          </Button>
          <Button
            className="gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700"
            onClick={() => setShowAddDialog(true)}
          >
            <Plus className="size-4" />
            Thêm nhân viên
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl p-6 text-white shadow-lg">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-blue-100 text-sm">Tổng nhân viên</p>
              <p className="text-3xl font-bold mt-2">{allEmployees.length}</p>
              <p className="text-sm text-blue-100 mt-1">—</p>
            </div>
            <div className="size-12 bg-white/20 rounded-lg flex items-center justify-center backdrop-blur-sm">
              👥
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-xl p-6 text-white shadow-lg">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-green-100 text-sm">Đang làm việc</p>
              <p className="text-3xl font-bold mt-2">
                {allEmployees.filter((e) => e.status === 'active').length}
              </p>
              <p className="text-sm text-green-100 mt-1">—</p>
            </div>
            <div className="size-12 bg-white/20 rounded-lg flex items-center justify-center backdrop-blur-sm">
              ✅
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-xl p-6 text-white shadow-lg">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-orange-100 text-sm">Đã nghỉ việc</p>
              <p className="text-3xl font-bold mt-2">
                {allEmployees.filter((e) => e.status === 'inactive').length}
              </p>
              <p className="text-sm text-orange-100 mt-1">—</p>
            </div>
            <div className="size-12 bg-white/20 rounded-lg flex items-center justify-center backdrop-blur-sm">
              📅
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-purple-500 to-purple-600 rounded-xl p-6 text-white shadow-lg">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-purple-100 text-sm">Phòng ban</p>
              <p className="text-3xl font-bold mt-2">{Object.keys(DEPARTMENT_MAP).length}</p>
              <p className="text-sm text-purple-100 mt-1">Đang hoạt động</p>
            </div>
            <div className="size-12 bg-white/20 rounded-lg flex items-center justify-center backdrop-blur-sm">
              🏢
            </div>
          </div>
        </div>
      </div>

      {/* Search and Filter */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-gray-400" />
            <Input
              placeholder="Tìm kiếm theo tên, phòng ban, chức vụ..."
              className="pl-10"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {/* UI giữ nguyên, chỉ update list để có Finance */}
          <select
            className="px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
          >
            <option value="all">Tất cả phòng ban</option>
            <option value="IT">IT</option>
            <option value="HR">HR</option>
            <option value="Marketing">Marketing</option>
            <option value="Sales">Sales</option>
            <option value="Finance">Finance</option>
            <option value="Accounting">Accounting</option>
          </select>

          <select
            className="px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang làm việc</option>
            <option value="inactive">Đã nghỉ việc</option>
          </select>

          <select
            className="px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
          >
            <option value="all">Tất cả vai trò</option>
            <option value="manager">Quản lý</option>
            <option value="staff">Nhân viên</option>
          </select>
        </div>
      </div>

      {/* Loading / Error */}
      {loading ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 text-gray-600">
          Đang tải dữ liệu...
        </div>
      ) : error ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 text-red-600">
          {error}
        </div>
      ) : null}

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">ID</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Tên</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Phòng ban</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Chức vụ</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Vai trò</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Lương</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Trạng thái</th>
                <th className="px-6 py-4 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">Hành động</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200">
              {currentEmployees.map((employee) => (
                <tr key={employee.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{employee.id}</td>

                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <div className="size-10 shrink-0 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center text-white font-semibold shadow-md">
                        {employee.name.charAt(0)}
                      </div>
                      <div className="flex flex-col">
                        <div className="font-medium text-gray-900">{employee.name}</div>
                        <div className="text-sm text-gray-500">{employee.email}</div>
                      </div>
                    </div>
                  </td>

                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{employee.department}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{employee.position}</td>

                  <td className="px-6 py-4 whitespace-nowrap">
                    <Badge
                      variant={employee.role === 'manager' ? 'default' : 'secondary'}
                      className={
                        employee.role === 'manager'
                          ? 'bg-purple-100 text-purple-700 hover:bg-purple-100'
                          : 'bg-blue-100 text-blue-700 hover:bg-blue-100'
                      }
                    >
                      {employee.role === 'manager' ? 'Quản lý' : 'Nhân viên'}
                    </Badge>
                  </td>

                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{employee.salary}</td>

                  <td className="px-6 py-4 whitespace-nowrap">
                    <Badge
                      variant={employee.status === 'active' ? 'default' : 'secondary'}
                      className={employee.status === 'active' ? 'bg-green-100 text-green-700 hover:bg-green-100' : ''}
                    >
                      {employee.status === 'active' ? 'Đang làm việc' : 'Đã nghỉ việc'}
                    </Badge>
                  </td>

                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                        onClick={() => handleEdit(employee)}
                        disabled={loadingAction}
                      >
                        <Edit className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                        onClick={() => handleDelete(employee)}
                        disabled={loadingAction}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}

              {currentEmployees.length === 0 ? (
                <tr>
                  <td className="px-6 py-6 text-sm text-gray-500" colSpan={8}>
                    Không có dữ liệu phù hợp.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between bg-white rounded-xl shadow-sm border border-gray-200 px-6 py-4">
        <p className="text-sm text-gray-600">
          Hiển thị{' '}
          <span className="font-medium">
            {filteredEmployees.length === 0 ? 0 : startIndex + 1}-{Math.min(endIndex, filteredEmployees.length)}
          </span>{' '}
          trong tổng số <span className="font-medium">{filteredEmployees.length}</span> nhân viên
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={currentPage === 1} onClick={() => handlePageChange(currentPage - 1)}>
            Trước
          </Button>

          {Array.from({ length: totalPages }, (_, index) => (
            <Button
              key={index}
              variant="outline"
              size="sm"
              className={currentPage === index + 1 ? 'bg-blue-600 text-white hover:bg-blue-700 hover:text-white' : ''}
              onClick={() => handlePageChange(index + 1)}
            >
              {index + 1}
            </Button>
          ))}

          <Button variant="outline" size="sm" disabled={currentPage === totalPages} onClick={() => handlePageChange(currentPage + 1)}>
            Sau
          </Button>
        </div>
      </div>

      {/* Edit Dialog */}
      <Dialog
        open={showEditDialog}
        onOpenChange={(open) => {
          setShowEditDialog(open);
          if (!open) {
            setSelectedEmployee(null);
            setEditForm(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Sửa thông tin nhân viên</DialogTitle>
            <DialogDescription>Cập nhật thông tin nhân viên {selectedEmployee?.name}.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="name" className="text-right">Tên</Label>
              <Input
                id="name"
                className="col-span-3"
                value={editForm?.name || ''}
                onChange={(e) => setEditForm((prev) => (prev ? { ...prev, name: e.target.value } : prev))}
              />
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="department" className="text-right">Phòng ban</Label>
              <Input
                id="department"
                className="col-span-3"
                value={editForm?.department || ''}
                onChange={(e) => setEditForm((prev) => (prev ? { ...prev, department: e.target.value } : prev))}
              />
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="position" className="text-right">Chức vụ</Label>
              <Input
                id="position"
                className="col-span-3"
                value={editForm?.position || ''}
                onChange={(e) => setEditForm((prev) => (prev ? { ...prev, position: e.target.value } : prev))}
              />
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="role" className="text-right">Vai trò</Label>
              <select
                id="role"
                className="col-span-3 px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={editForm?.role || 'staff'}
                onChange={(e) => setEditForm((prev) => (prev ? { ...prev, role: e.target.value as 'manager' | 'staff' } : prev))}
              >
                <option value="staff">Nhân viên</option>
                <option value="manager">Quản lý</option>
              </select>
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="salary" className="text-right">Lương</Label>
              <Input
                id="salary"
                className="col-span-3"
                value={editForm?.salary || ''}
                onChange={(e) => setEditForm((prev) => (prev ? { ...prev, salary: e.target.value } : prev))}
              />
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="status" className="text-right">Trạng thái</Label>
              <select
                id="status"
                className="col-span-3 px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={editForm?.status || 'active'}
                onChange={(e) => setEditForm((prev) => (prev ? { ...prev, status: e.target.value as 'active' | 'inactive' } : prev))}
              >
                <option value="active">Đang làm việc</option>
                <option value="inactive">Đã nghỉ việc</option>
              </select>
            </div>

            {/* Email */}
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="email" className="text-right">Email</Label>
              <Input
                id="email"
                className="col-span-3"
                value={editForm?.email || ''}
                onChange={(e) => setEditForm((prev) => (prev ? { ...prev, email: e.target.value } : prev))}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowEditDialog(false)} disabled={loadingAction}>
              Hủy
            </Button>
            <Button variant="default" size="sm" onClick={handleSubmitEdit} disabled={loadingAction}>
              {loadingAction ? 'Đang lưu...' : 'Lưu'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Dialog */}
      <Dialog
        open={showAddDialog}
        onOpenChange={(open) => {
          setShowAddDialog(open);
          if (!open) {
            setAddForm({
              name: '',
              department: '',
              position: '',
              role: 'staff',
              salary: '',
              status: 'active',
              email: '',
              password: '123456',
              phone: '',
            });
          }
        }}
      >
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Thêm nhân viên mới</DialogTitle>
            <DialogDescription>Nhập thông tin nhân viên mới.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="add_name" className="text-right">Tên</Label>
              <Input
                id="add_name"
                className="col-span-3"
                value={addForm.name}
                onChange={(e) => setAddForm((p) => ({ ...p, name: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="add_department" className="text-right">Phòng ban</Label>
              <Input
                id="add_department"
                className="col-span-3"
                placeholder="VD: IT / HR / Marketing / Sales / Finance (hoặc nhập id)"
                value={addForm.department}
                onChange={(e) => setAddForm((p) => ({ ...p, department: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="add_position" className="text-right">Chức vụ</Label>
              <Input
                id="add_position"
                className="col-span-3"
                placeholder="Nhập position_id (VD: 1,2,3...)"
                value={addForm.position}
                onChange={(e) => setAddForm((p) => ({ ...p, position: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="add_role" className="text-right">Vai trò</Label>
              <select
                id="add_role"
                className="col-span-3 px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={addForm.role}
                onChange={(e) => setAddForm((p) => ({ ...p, role: e.target.value as 'manager' | 'staff' }))}
              >
                <option value="staff">Nhân viên</option>
                <option value="manager">Quản lý</option>
              </select>
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="add_salary" className="text-right">Lương</Label>
              <Input
                id="add_salary"
                className="col-span-3"
                placeholder="VD: 20000000"
                value={addForm.salary}
                onChange={(e) => setAddForm((p) => ({ ...p, salary: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="add_status" className="text-right">Trạng thái</Label>
              <select
                id="add_status"
                className="col-span-3 px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={addForm.status}
                onChange={(e) => setAddForm((p) => ({ ...p, status: e.target.value as 'active' | 'inactive' }))}
              >
                <option value="active">Đang làm việc</option>
                <option value="inactive">Đã nghỉ việc</option>
              </select>
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="add_email" className="text-right">Email</Label>
              <Input
                id="add_email"
                className="col-span-3"
                value={addForm.email}
                onChange={(e) => setAddForm((p) => ({ ...p, email: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="add_password" className="text-right">Mật khẩu</Label>
              <Input
                id="add_password"
                className="col-span-3"
                type="password"
                value={addForm.password}
                onChange={(e) => setAddForm((p) => ({ ...p, password: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="add_phone" className="text-right">SĐT</Label>
              <Input
                id="add_phone"
                className="col-span-3"
                value={addForm.phone}
                onChange={(e) => setAddForm((p) => ({ ...p, phone: e.target.value }))}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowAddDialog(false)} disabled={loadingAction}>
              Hủy
            </Button>
            <Button variant="default" size="sm" onClick={handleSubmitAdd} disabled={loadingAction}>
              {loadingAction ? 'Đang thêm...' : 'Thêm'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}