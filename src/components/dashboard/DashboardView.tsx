'use client';

import React from 'react';
import { useCodia } from '../../context/CodiaContext';
import { SectionCard } from '../ui/PageHeader';
import { CountUp } from '../ui/CountUp';
import {
  TrendingUp,
  TrendingDown,
  Users,
  AlertTriangle,
  Gift,
  Clock,
  ShoppingCart,
  ArrowRight,
  Package,
  Receipt,
  CheckCircle2,
  Heart,
  UserX
} from 'lucide-react';

const TIME_ZONE = 'America/Mexico_City';

const greetingFor = (date: Date) => {
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, hour: 'numeric', hourCycle: 'h23' }).format(date));
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
};

/** Solo la hora de un timestamp ("2026-09-30 08:15" o "01/10/2026, 02:25 a.m."); la fecha completa queda en el tooltip. */
const timeOf = (timestamp: string) => {
  const match = timestamp.match(/\d{1,2}:\d{2}(\s?[ap]\.\s?m\.)?\s*$/i);
  return match ? match[0].trim() : timestamp;
};

const statusStyles: Record<string, string> = {
  puntual: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  retardo: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  ausente: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
  justificado: 'bg-slate-500/10 text-slate-500'
};

const LinkButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button
    onClick={onClick}
    className="text-xs text-blue-600 dark:text-blue-400 font-medium hover:underline flex items-center gap-1 whitespace-nowrap"
  >
    <span>{label}</span>
    <ArrowRight className="w-3.5 h-3.5" />
  </button>
);

const Sparkline = ({ values, color }: { values: number[]; color: string }) => {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const w = 100;
  const h = 36;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - ((v - min) / range) * (h - 6) - 3;
      return `${x},${y}`;
    })
    .join(' ');
  const fillPts = `0,${h} ${pts} ${w},${h}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-20 h-9" preserveAspectRatio="none">
      <polygon points={fillPts} fill={color} fillOpacity="0.12" style={{ animation: 'codia-fade 1s ease 0.6s backwards' }} />
      <polyline
        points={pts}
        pathLength={1}
        className="draw-line"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const DashboardView = () => {
  const {
    sales,
    expenses,
    attendance,
    employees,
    ingredients,
    clients,
    setActiveTab,
    hasPermission,
    showToast
  } = useCodia();
  const goTo = (tab: string, sub?: string) => {
    if (tab === 'finanzas' && !hasPermission('reports.financial')) {
      showToast('Acceso restringido: Se requiere permiso de Administrador para ver Finanzas y OCR.');
      return;
    }
    setActiveTab(tab, sub);
  };

  // Métricas
  const ticketSales = sales.filter((s) => !s.isShiftSummary);
  const totalSalesToday = ticketSales.reduce((acc, s) => acc + s.total, 0);
  const totalExpensesToday = expenses.reduce((acc, e) => acc + e.total, 0);

  const presentCount = attendance.filter((a) => a.status === 'puntual' || a.status === 'retardo').length;
  const lateCount = attendance.filter((a) => a.status === 'retardo').length;
  const absentCount = attendance.filter((a) => a.status === 'ausente').length;

  const lowStockItems = ingredients.filter((i) => i.currentStock <= i.minStock);
  const clientsWithRewards = clients.filter((c) => c.rewardsAvailable > 0);
  const rewardsAvailableCount = clientsWithRewards.length;

  // Asistencia: primero quien requiere atención; el resto se despliega bajo demanda.
  const staff = employees.map((emp) => ({ emp, att: attendance.find((a) => a.employeeId === emp.id) }));
  const staffNeedingAttention = staff.filter(({ att }) => !att || att.status !== 'puntual');
  const staffOnTime = staff.filter(({ att }) => att?.status === 'puntual');

  const now = new Date();
  const rawDate = new Intl.DateTimeFormat('es-MX', { timeZone: TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const todayLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);

  const mockWeekly = {
    sales: [980, 1240, 1100, 1480, 1320, 1560, Math.max(totalSalesToday, 600)],
    expenses: [280, 420, 310, 490, 380, 440, Math.max(totalExpensesToday, 100)],
    staff: [4, 5, 4, 5, 5, 4, Math.max(presentCount, 1)],
    rewards: [1, 2, 1, 3, 2, 3, Math.max(rewardsAvailableCount, 0)]
  };

  const kpis = [
    {
      label: 'Ventas del día',
      value: <CountUp value={totalSalesToday} prefix="$" />,
      unit: 'MXN',
      caption: `${ticketSales.length} ventas registradas`,
      icon: TrendingUp,
      tone: 'text-emerald-500 bg-emerald-500/10',
      accent: 'bg-emerald-500',
      sparkColor: '#10b981',
      sparkData: mockWeekly.sales
    },
    {
      label: 'Gastos / egresos',
      value: <CountUp value={totalExpensesToday} prefix="$" />,
      unit: 'MXN',
      caption: `${expenses.length} comprobantes`,
      icon: TrendingDown,
      tone: 'text-rose-500 bg-rose-500/10',
      accent: 'bg-rose-500',
      sparkColor: '#f43f5e',
      sparkData: mockWeekly.expenses
    },
    {
      label: 'Personal presente',
      value: <><CountUp value={presentCount} /> / {employees.length}</>,
      unit: '',
      caption: `${lateCount} retardo · ${absentCount} falta`,
      icon: Users,
      tone: 'text-blue-500 bg-blue-500/10',
      accent: 'bg-blue-500',
      sparkColor: '#3b82f6',
      sparkData: mockWeekly.staff
    },
    {
      label: 'Recompensas listas',
      value: <CountUp value={rewardsAvailableCount} />,
      unit: '',
      caption: 'Clientes listos para canje en Wallet',
      icon: Gift,
      tone: 'text-purple-500 bg-purple-500/10',
      accent: 'bg-purple-500',
      sparkColor: '#a855f7',
      sparkData: mockWeekly.rewards
    }
  ];

  const attentionCount = lowStockItems.length + lateCount + absentCount + rewardsAvailableCount;

  return (
    <div className="space-y-10 animate-in fade-in duration-300">
      {/* Bienvenida */}
      <div className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 p-7 shadow-sm">
        {/* Glow decorativo */}
        <div className="absolute top-0 right-0 w-64 h-32 bg-amber-500/10 blur-3xl rounded-full pointer-events-none" />
        <div className="absolute bottom-0 left-12 w-40 h-20 bg-blue-500/8 blur-2xl rounded-full pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div>
            <div className="text-xs font-semibold text-amber-400 uppercase tracking-widest mb-2">Resumen operativo del día</div>
            <h1 className="text-2xl font-bold tracking-tight text-white" suppressHydrationWarning>
              ¡{greetingFor(now)}, Laura! 👋
            </h1>
            <p className="text-sm text-slate-400 mt-1.5" suppressHydrationWarning>
              {todayLabel} · Visión general de la cafetería en tiempo real.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => goTo('ventas')}
              className="bg-amber-500 hover:bg-amber-400 text-slate-900 text-xs font-bold px-4 py-2.5 rounded-xl transition-colors flex items-center gap-2 shadow-lg shadow-amber-500/20"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Punto de venta</span>
            </button>
            <button
              onClick={() => goTo('finanzas', 'gastos')}
              className="bg-white/10 hover:bg-white/15 text-white text-xs font-semibold px-4 py-2.5 rounded-xl border border-white/10 transition-colors flex items-center gap-2"
            >
              <Receipt className="w-4 h-4 text-amber-400" />
              <span>Registrar egreso</span>
            </button>
            <button
              onClick={() => goTo('finanzas', 'ocr')}
              className="bg-white/10 hover:bg-white/15 text-white text-xs font-semibold px-4 py-2.5 rounded-xl border border-white/10 transition-colors flex items-center gap-2"
            >
              <Receipt className="w-4 h-4 text-blue-400" />
              <span>Escanear comprobante</span>
            </button>
          </div>
        </div>
      </div>

      {/* Indicadores principales */}
      <div className="stagger grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {kpis.map(({ label, value, unit, caption, icon: Icon, tone, accent, sparkColor, sparkData }) => (
          <div key={label} className="lift relative bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className={`h-0.5 ${accent} grow-x`} />
            <div className="p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
                <span className={`p-2 rounded-lg ${tone}`}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-4 text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-none">
                {value} {unit && <span className="text-sm font-normal text-slate-400">{unit}</span>}
              </div>
              <div className="mt-3 flex items-end justify-between gap-2">
                <div className="text-xs text-slate-500 leading-tight">{caption}</div>
                <Sparkline values={sparkData} color={sparkColor} />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Atención + Cliente Consentido */}
      <div className="stagger grid grid-cols-1 lg:grid-cols-3 gap-6">
        <SectionCard
          className="lg:col-span-2"
          title="Requiere tu atención"
          subtitle={attentionCount > 0 ? `${attentionCount} pendientes para hoy` : 'Sin pendientes por ahora'}
          icon={<AlertTriangle className="w-4 h-4 text-amber-500" />}
        >
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {/* Stock bajo */}
            <div className="pb-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Package className="w-4 h-4 text-amber-500" />
                  Alertas de stock bajo ({lowStockItems.length})
                </h3>
                <LinkButton label="Ver inventario" onClick={() => goTo('inventario', 'insumos')} />
              </div>
              {lowStockItems.length > 0 ? (
                <ul className="space-y-2">
                  {lowStockItems.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-4 px-4 py-3 rounded-xl bg-amber-500/5 border border-amber-500/15">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{item.name}</div>
                        <div className="text-xs text-slate-500 capitalize">Categoría: {item.category}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-semibold text-amber-600 dark:text-amber-400">
                          {item.currentStock} {item.unit}
                        </div>
                        <div className="text-[11px] text-slate-500">Mínimo: {item.minStock} {item.unit}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Todo el inventario está en niveles óptimos.
                </p>
              )}
            </div>

            {/* Personal */}
            <div className="py-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <UserX className="w-4 h-4 text-rose-500 shrink-0" />
                <div className="text-sm text-slate-700 dark:text-slate-300">
                  <span className="font-medium">{lateCount} retardo</span> y <span className="font-medium">{absentCount} falta</span> en el turno de hoy
                </div>
              </div>
              <LinkButton label="Ver checador" onClick={() => goTo('empleados', 'asistencia')} />
            </div>

            {/* Recompensas */}
            <div className="pt-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <Gift className="w-4 h-4 text-purple-500 shrink-0" />
                <div className="text-sm text-slate-700 dark:text-slate-300 truncate">
                  <span className="font-medium">{rewardsAvailableCount} clientes</span> con recompensa por canjear
                  {clientsWithRewards.length > 0 && (
                    <span className="text-slate-500"> · {clientsWithRewards.map((c) => c.name).join(', ')}</span>
                  )}
                </div>
              </div>
              <LinkButton label="Ver clientes" onClick={() => goTo('cliente_consentido', 'wallet')} />
            </div>
          </div>
        </SectionCard>

        <section className="bg-purple-50 border border-purple-200 p-6 rounded-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-purple-600 text-xs font-semibold uppercase tracking-wide">
              <Heart className="w-4 h-4" />
              <span>Cliente Consentido</span>
            </div>
            <h2 className="text-lg font-semibold text-purple-900 mt-3">Fidelización de clientes</h2>
            <p className="text-sm text-purple-700 mt-2 leading-relaxed">
              {clients.length} clientes registrados en la wallet simulada.
            </p>
          </div>
          <div className="space-y-2 mt-6">
            <button
              onClick={() => goTo('cliente_consentido', 'wallet')}
              className="w-full bg-purple-600 text-white hover:bg-purple-700 text-xs font-semibold py-2.5 rounded-lg transition-colors"
            >
              Abrir Wallet y tarjetas
            </button>
            <button
              onClick={() => goTo('cliente_consentido', 'promociones')}
              className="w-full bg-white text-purple-700 border border-purple-300 hover:bg-purple-100 text-xs font-semibold py-2 rounded-lg transition-colors"
            >
              Ver promociones
            </button>
          </div>
        </section>
      </div>

      {/* Actividad del día */}
      <div className="stagger grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Ventas recientes — feed compacto */}
        <SectionCard
          className="lg:col-span-2"
          title="Ventas recientes"
          icon={<ShoppingCart className="w-4 h-4 text-blue-500" />}
          action={<LinkButton label="Ir a POS" onClick={() => setActiveTab('ventas')} />}
        >
          <div className="stagger space-y-2">
            {ticketSales.slice(0, 5).map((sale) => (
              <div key={sale.id} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                  <ShoppingCart className="w-4 h-4 text-blue-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                    {sale.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ')}
                  </div>
                  <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                    <span className="font-mono text-blue-500 dark:text-blue-400">{sale.folio}</span>
                    <span>·</span>
                    <span title={sale.timestamp}>{timeOf(sale.timestamp)}</span>
                    <span>·</span>
                    <span className="capitalize">{sale.paymentMethod}</span>
                  </div>
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white shrink-0">${sale.total}</div>
              </div>
            ))}
            {ticketSales.length === 0 && (
              <p className="text-sm text-slate-500 py-4 text-center">Sin ventas registradas hoy.</p>
            )}
          </div>
        </SectionCard>

        {/* Asistencia — visual compacta con avatares */}
        <SectionCard
          title="Personal hoy"
          subtitle={`${presentCount} presentes · ${absentCount + lateCount} atención`}
          icon={<Clock className="w-4 h-4 text-indigo-500" />}
          action={<LinkButton label="Ver checador" onClick={() => goTo('empleados', 'asistencia')} />}
        >
          <ul className="space-y-2.5">
            {[...staffNeedingAttention, ...staffOnTime].slice(0, 6).map(({ emp, att }) => (
              <li key={emp.id} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={emp.avatar} alt={emp.name} className="w-7 h-7 rounded-full object-cover shrink-0" />
                  <span className="text-sm text-slate-700 dark:text-slate-200 truncate">{emp.name}</span>
                </div>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize shrink-0 ${
                    att ? statusStyles[att.status] : 'bg-slate-500/10 text-slate-500'
                  }`}
                >
                  {att ? att.status : 'sin reg.'}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
    </div>
  );
};
