'use client';

import React, { useState, useEffect } from 'react';
import { useCodia } from '../../context/CodiaContext';
import { useModuleState } from '../../context/ModuleStateContext';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Users,
  CircleDollarSign,
  Heart,
  Bot,
  BarChart3,
  Settings,
  Coffee,
  CupSoda,
  Flame,
  Sparkles,
  Store,
  Smartphone,
  ChevronDown,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  LucideIcon
} from 'lucide-react';
import { UserRole, Permission } from '../../types';

interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: string;
  badgeTone?: 'amber' | 'emerald' | 'blue';
  badgeTitle?: string;
  requiredPermission?: Permission;
  moduleKey?: string;
}

const badgeTones = {
  amber: 'bg-amber-500/20 text-amber-400',
  emerald: 'bg-emerald-500/20 text-emerald-400',
  blue: 'bg-sky-500/20 text-sky-400'
};

interface SidebarProps {
  onSelect?: () => void;
  isMobile?: boolean;
}

const tabModuleMap: Record<string, string> = {
  ventas: 'pos',
  inventario: 'inventory',
  empleados: 'employees',
  finanzas: 'finances',
  finances: 'finances',
  reportes: 'reports',
  cliente_consentido: 'loyalty',
  vista_cliente: 'customers',
  asistente: 'assistant',
  configuracion: 'settings'
};

export const Sidebar: React.FC<SidebarProps> = ({ onSelect, isMobile }) => {
  const {
    config,
    activeTab,
    setActiveTab,
    setSubTab,
    ingredients,
    clients,
    currentUser,
    switchRole,
    hasPermission,
    demoUsers
  } = useCodia();

  const { isModuleActive } = useModuleState();
  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const [collapsedPref, setCollapsedPref] = useState(false);
  const collapsed = !isMobile && collapsedPref;

  useEffect(() => {
    try {
      setCollapsedPref(localStorage.getItem('codia-sidebar-collapsed') === '1');
    } catch {
      /* sin almacenamiento disponible */
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsedPref((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('codia-sidebar-collapsed', next ? '1' : '0');
      } catch {
        /* sin almacenamiento disponible */
      }
      return next;
    });
    setShowRoleMenu(false);
  };

  // Redirigir a inicio si el módulo de la pestaña actual se desactiva
  useEffect(() => {
    const requiredMod = tabModuleMap[activeTab];
    if (requiredMod && !isModuleActive(requiredMod)) {
      setActiveTab('inicio');
    }
  }, [activeTab, isModuleActive, setActiveTab]);

  const lowStockCount = ingredients.filter((i) => i.currentStock <= i.minStock).length;
  const rewardsAvailableCount = clients.filter((c) => c.rewardsAvailable > 0).length;

  const rawGroups: { label: string; items: NavItem[] }[] = [
    {
      label: 'Operación diaria',
      items: [
        { id: 'inicio', label: 'Inicio', icon: LayoutDashboard, requiredPermission: 'sales.view_own' },
        { id: 'ventas', label: 'Ventas (POS)', icon: ShoppingCart, requiredPermission: 'sales.create', moduleKey: 'pos' },
        {
          id: 'inventario',
          label: 'Inventario y recetas',
          icon: Package,
          badge: lowStockCount > 0 ? String(lowStockCount) : undefined,
          badgeTone: 'amber',
          badgeTitle: `${lowStockCount} insumos con stock bajo`,
          requiredPermission: 'inventory.view',
          moduleKey: 'inventory'
        }
      ]
    },
    {
      label: 'Equipo y finanzas',
      items: [
        { id: 'empleados', label: 'Empleados y pre-nómina', icon: Users, requiredPermission: 'employees.view', moduleKey: 'employees' },
        { id: 'finanzas', label: 'Finanzas y OCR', icon: CircleDollarSign, requiredPermission: 'reports.financial', moduleKey: 'finances' },
        { id: 'reportes', label: 'Reportes', icon: BarChart3, requiredPermission: 'reports.operational', moduleKey: 'reports' }
      ]
    },
    {
      label: 'Clientes',
      items: [
        {
          id: 'cliente_consentido',
          label: 'Cliente Consentido',
          icon: Heart,
          badge: rewardsAvailableCount > 0 ? String(rewardsAvailableCount) : undefined,
          badgeTone: 'emerald',
          badgeTitle: `${rewardsAvailableCount} recompensas listas para canje`,
          requiredPermission: 'customers.view',
          moduleKey: 'loyalty'
        },
        { id: 'vista_cliente', label: 'Vista del cliente', icon: Smartphone, moduleKey: 'customers' }
      ]
    },
    {
      label: 'Herramientas',
      items: [
        {
          id: 'asistente',
          label: 'Asistente CODIA',
          icon: Bot,
          badge: 'IA',
          badgeTone: 'blue',
          badgeTitle: 'Asistente con respuestas automáticas',
          requiredPermission: 'reports.operational',
          moduleKey: 'assistant'
        },
        { id: 'configuracion', label: 'Configuración', icon: Settings, requiredPermission: 'settings.manage', moduleKey: 'settings' }
      ]
    }
  ];

  // Filtrar módulos visibles según los permisos del usuario activo y el estado activo del módulo
  const groups = rawGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          (!item.requiredPermission || hasPermission(item.requiredPermission)) &&
          (!item.moduleKey || isModuleActive(item.moduleKey))
      )
    }))
    .filter((group) => group.items.length > 0);

  const handleSelectTab = (tabId: string) => {
    setActiveTab(tabId);
    setSubTab('');
    if (onSelect) onSelect();
  };

  const handleRoleChange = (role: UserRole) => {
    switchRole(role);
    setShowRoleMenu(false);
  };

  const roleLabelMap: Record<UserRole, string> = {
    superadmin: 'Superadministrador CODIA',
    administrador: 'Administradora',
    encargado: 'Encargado de Sucursal',
    empleado: 'Empleado / Cajero',
    cliente: 'Cliente'
  };

  return (
    <aside
      className={
        isMobile
          ? 'w-full bg-slate-900 text-slate-300 flex flex-col h-full overflow-y-auto'
          : `hidden md:flex ${collapsed ? 'w-[4.75rem]' : 'w-[17rem]'} transition-[width] duration-300 ease-out bg-slate-900 text-slate-300 flex flex-col shrink-0 h-screen border-r border-slate-800`
      }
    >
      {/* Marca */}
      <div className={`h-16 border-b border-slate-800 flex items-center gap-3 shrink-0 ${collapsed ? 'justify-center px-0' : 'px-5'}`}>
        <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-600 to-amber-400 flex items-center justify-center text-white shadow-sm">
          {config.appearance?.brandLogo === 'cup' && <CupSoda className="w-5 h-5" />}
          {config.appearance?.brandLogo === 'flame' && <Flame className="w-5 h-5" />}
          {config.appearance?.brandLogo === 'sparkles' && <Sparkles className="w-5 h-5" />}
          {config.appearance?.brandLogo === 'store' && <Store className="w-5 h-5" />}
          {(!config.appearance?.brandLogo || config.appearance?.brandLogo === 'coffee') && <Coffee className="w-5 h-5" />}
        </div>
        {!collapsed && (
          <div className="leading-tight min-w-0">
            <div className="font-bold text-slate-100 text-sm tracking-wide flex items-center gap-1.5 truncate">
              <span className="truncate">{config.appearance?.brandName || 'CODIA'}</span>
              <span className="text-[10px] bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded font-mono shrink-0">BETA</span>
            </div>
            <div className="text-[11px] text-slate-500 truncate">{config.branchName}</div>
          </div>
        )}
      </div>

      {/* Navegación — icon-box style */}
      <nav className={`stagger flex-1 overflow-y-auto overflow-x-hidden py-4 space-y-1 ${collapsed ? 'px-2.5' : 'px-3'}`} aria-label="Módulos">
        {groups.flatMap((group) => group.items).map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              title={collapsed ? item.label : undefined}
              className={`group relative w-full flex items-center ${collapsed ? 'justify-center' : 'justify-between'} gap-3 px-2.5 py-2 rounded-xl text-sm transition-all duration-200 ${
                isActive
                  ? 'bg-amber-500/15 text-amber-200'
                  : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-100 hover:translate-x-0.5'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-all ${
                    isActive
                      ? 'bg-amber-500 shadow-lg shadow-amber-500/30'
                      : 'bg-slate-800 group-hover:bg-slate-700'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                </span>
                {!collapsed && (
                  <span className={`truncate text-sm ${isActive ? 'font-semibold' : 'font-normal'}`}>
                    {item.label}
                  </span>
                )}
              </span>
              {item.badge && (
                <span
                  title={item.badgeTitle}
                  className={`text-[10px] min-w-5 text-center px-1.5 py-0.5 rounded-full font-bold shrink-0 ${
                    collapsed ? 'absolute -top-0.5 right-0 min-w-4 px-1 py-0 leading-4 ring-2 ring-slate-900 ' : ''
                  }${isActive ? 'bg-amber-500/20 text-amber-300' : badgeTones[item.badgeTone ?? 'blue']}`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Selector de rol de demo y usuario activo */}
      <div className="p-3 border-t border-slate-800 shrink-0 relative">
        {!isMobile && (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expandir menú' : 'Contraer menú'}
            title={collapsed ? 'Expandir menú' : 'Contraer menú'}
            className={`w-full flex items-center gap-3 p-2 mb-1 rounded-xl text-slate-400 hover:bg-slate-800 hover:text-slate-100 text-sm ${collapsed ? 'justify-center' : ''}`}
          >
            {collapsed ? <PanelLeftOpen className="w-5 h-5" /> : <PanelLeftClose className="w-5 h-5" />}
            {!collapsed && <span>Contraer menú</span>}
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowRoleMenu((v) => !v)}
          className={`w-full flex items-center ${collapsed ? 'justify-center' : 'justify-between'} p-2 rounded-xl hover:bg-slate-800 transition-colors text-left`}
          title="Cambiar rol para pruebas de la demo"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={currentUser.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80'}
                alt={currentUser.name}
                className="w-8 h-8 rounded-full object-cover"
              />
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full ring-2 ring-slate-900" />
            </div>
            {!collapsed && (
              <div className="min-w-0 leading-tight">
                <div className="text-xs font-semibold text-slate-100 truncate">{currentUser.name}</div>
                <div className="text-[10px] text-amber-400 font-medium truncate flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 inline" />
                  <span>{roleLabelMap[currentUser.role]}</span>
                </div>
              </div>
            )}
          </div>
          {!collapsed && (
            <ChevronDown className={`w-4 h-4 text-slate-600 shrink-0 transition-transform ${showRoleMenu ? 'rotate-180' : ''}`} />
          )}
        </button>

        {showRoleMenu && (
          <div className={`absolute bottom-full left-2 mb-2 bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-50 ${collapsed ? 'w-64' : 'right-2'}`}>
            <div className="text-[10px] font-bold text-slate-400 uppercase px-2 py-1 tracking-wider">
              Simular Rol en Demo
            </div>
            <div className="space-y-1 mt-1">
              {demoUsers.map((user) => {
                const isSelected = currentUser.role === user.role;
                return (
                  <button
                    key={user.id}
                    onClick={() => handleRoleChange(user.role)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                      isSelected ? 'bg-blue-50 text-blue-700 font-bold' : 'hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <div>
                      <div className="font-medium">{user.name}</div>
                      <div className="text-[10px] text-slate-400">{roleLabelMap[user.role]}</div>
                    </div>
                    {isSelected && <span className="text-[10px] bg-blue-600 text-white px-1.5 py-0.5 rounded font-mono">Activo</span>}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 pt-2 border-t border-slate-100 text-[10px] text-slate-400 leading-tight px-1">
              El rol <span className="font-semibold text-slate-600">Súper Administrador</span> operará en la consola interna separada de CODIA.
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
