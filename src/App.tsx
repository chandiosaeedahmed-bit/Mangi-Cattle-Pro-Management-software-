/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, Component } from 'react';
import { 
  LayoutDashboard, 
  Beef, 
  Stethoscope, 
  Utensils, 
  Baby, 
  Milk, 
  DollarSign, 
  Users, 
  Skull, 
  UserRound, 
  FileText, 
  Settings, 
  Plus, 
  Search,
  Download,
  LogOut,
  ChevronRight,
  TrendingUp,
  AlertCircle,
  Calendar,
  QrCode
} from 'lucide-react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  BarChart, 
  Bar,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { format } from 'date-fns';
import { QRCodeSVG } from 'qrcode.react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { cn } from './lib/utils';
import { 
  auth, 
  db, 
  googleProvider, 
  signInWithPopup, 
  collection, 
  onSnapshot, 
  query, 
  where, 
  addDoc, 
  updateDoc, 
  doc, 
  Timestamp 
} from './firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { getDoc, setDoc } from 'firebase/firestore';

// --- Error Boundary ---
interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorInfo: string | null;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false, errorInfo: null };
  declare props: ErrorBoundaryProps;

  static getDerivedStateFromError(error: any) {
    return { hasError: true, errorInfo: error.message };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-rose-50 flex items-center justify-center p-8">
          <div className="max-w-md w-full bg-white p-8 rounded-2xl shadow-xl border border-rose-100">
            <h2 className="text-xl font-bold text-rose-600 mb-4">Something went wrong</h2>
            <p className="text-sm text-zinc-600 mb-6">The application encountered an error. Please try refreshing the page.</p>
            <pre className="text-[10px] bg-zinc-50 p-4 rounded-lg overflow-auto max-h-40 text-zinc-500 mb-6">
              {this.state.errorInfo}
            </pre>
            <button 
              onClick={() => window.location.reload()}
              className="w-full py-3 bg-zinc-900 text-white font-semibold rounded-lg hover:bg-zinc-800 transition-colors"
            >
              Refresh Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// --- Types ---
type View = 'dashboard' | 'inventory' | 'health' | 'feeding' | 'breeding' | 'milk' | 'finance' | 'partners' | 'slaughter' | 'employees' | 'reports' | 'settings';

interface Cattle {
  id: number;
  tag_id: string;
  name: string;
  age: number;
  breed: string;
  gender: string;
  weight: number;
  health_status: string;
  vaccination_status: string;
  feeding_schedule: string;
  status: string;
}

interface User {
  username: string;
  role: string;
}

// --- Components ---

const SidebarItem = ({ icon: Icon, label, active, onClick }: { icon: any, label: string, active: boolean, onClick: () => void }) => (
  <button
    onClick={onClick}
    className={cn(
      "w-full flex items-center gap-3 px-4 py-3 text-sm font-medium transition-colors rounded-lg",
      active 
        ? "bg-zinc-900 text-white" 
        : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
    )}
  >
    <Icon size={18} />
    {label}
  </button>
);

const Card = ({ children, className, title, subtitle, action }: { children: React.ReactNode, className?: string, title?: string, subtitle?: string, action?: React.ReactNode }) => (
  <div className={cn("bg-white border border-zinc-200 rounded-xl overflow-hidden", className)}>
    {(title || subtitle || action) && (
      <div className="px-6 py-4 border-bottom border-zinc-100 flex items-center justify-between">
        <div>
          {title && <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>}
          {subtitle && <p className="text-xs text-zinc-500 mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
    )}
    <div className="p-6">{children}</div>
  </div>
);

interface StatCardProps {
  label: string;
  value: string | number;
  trend?: string;
  icon: any;
  color: string;
  key?: any;
}

const StatCard = ({ label, value, trend, icon: Icon, color }: StatCardProps) => (
  <Card className="flex-1">
    <div className="flex items-start justify-between">
      <div>
        <p className="text-xs font-medium text-zinc-500 uppercase tracking-wider">{label}</p>
        <h4 className="text-2xl font-bold text-zinc-900 mt-1">{value}</h4>
        {trend && (
          <p className={cn("text-xs mt-2 flex items-center gap-1", trend.startsWith('+') ? "text-emerald-600" : "text-rose-600")}>
            <TrendingUp size={12} className={trend.startsWith('-') ? "rotate-180" : ""} />
            {trend} from last month
          </p>
        )}
      </div>
      <div className={cn("p-2 rounded-lg", color)}>
        <Icon size={20} className="text-white" />
      </div>
    </div>
  </Card>
);

// --- Main App ---

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}

function MainApp() {
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<View>('dashboard');
  const [cattle, setCattle] = useState<Cattle[]>([]);
  const [loading, setLoading] = useState(true);
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        // Check if user document exists in Firestore
        const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (userDoc.exists()) {
          setUser({
            username: userDoc.data().username,
            role: userDoc.data().role
          });
        } else {
          // Create default user doc for first-time login
          const newUser = {
            uid: firebaseUser.uid,
            username: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
            role: firebaseUser.email === 'chandiosaeedahmed@gmail.com' ? 'Admin' : 'User'
          };
          await setDoc(doc(db, 'users', firebaseUser.uid), newUser);
          setUser({
            username: newUser.username,
            role: newUser.role
          });
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Real-time Cattle Listener
  useEffect(() => {
    if (user) {
      const q = query(collection(db, 'cattle'), where('status', '==', 'active'));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const cattleData = snapshot.docs.map(doc => ({
          id: doc.id as any,
          ...doc.data()
        })) as Cattle[];
        setCattle(cattleData);
      }, (err) => {
        console.error("Firestore Error: ", err);
      });
      return () => unsubscribe();
    }
  }, [user]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      // For this environment, we use Google Login as the primary method
      await signInWithPopup(auth, googleProvider);
      setError('');
    } catch (e: any) {
      setError(e.message || 'Login failed');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setUser(null);
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-zinc-900"></div>
      </div>
    );
  }
  if (!user) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-4 font-sans">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-zinc-900 text-white mb-4">
              <Beef size={32} />
            </div>
            <h1 className="text-2xl font-bold text-zinc-900">CattlePro Management</h1>
            <p className="text-zinc-500 mt-2">Professional Farm Management System</p>
          </div>
          
          <Card className="p-8">
            <div className="space-y-6">
              <div className="p-4 bg-zinc-50 rounded-xl border border-zinc-100 text-center">
                <p className="text-sm text-zinc-600 mb-4">Sign in with your Google account to access the management system.</p>
                <button
                  onClick={handleLogin}
                  className="w-full flex items-center justify-center gap-3 py-3 bg-white border border-zinc-200 text-zinc-900 font-semibold rounded-lg hover:bg-zinc-50 transition-colors shadow-sm"
                >
                  <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" className="w-5 h-5" />
                  Sign in with Google
                </button>
              </div>
              
              {error && (
                <div className="p-3 rounded-lg bg-rose-50 text-rose-600 text-xs flex items-center gap-2">
                  <AlertCircle size={14} />
                  {error}
                </div>
              )}
            </div>
            <div className="mt-6 pt-6 border-t border-zinc-100 text-center">
              <p className="text-xs text-zinc-400">Secure Offline-First Database Enabled</p>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 flex font-sans">
      {/* Sidebar */}
      <aside className="w-64 border-r border-zinc-200 bg-white flex flex-col">
        <div className="p-6">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-8 h-8 rounded-lg bg-zinc-900 flex items-center justify-center text-white">
              <Beef size={18} />
            </div>
            <span className="font-bold text-zinc-900 tracking-tight">CattlePro</span>
          </div>
          
          <nav className="space-y-1">
            <SidebarItem icon={LayoutDashboard} label="Dashboard" active={view === 'dashboard'} onClick={() => setView('dashboard')} />
            <SidebarItem icon={Beef} label="Cattle Inventory" active={view === 'inventory'} onClick={() => setView('inventory')} />
            <SidebarItem icon={Stethoscope} label="Health & Medical" active={view === 'health'} onClick={() => setView('health')} />
            <SidebarItem icon={Utensils} label="Feeding & Nutrition" active={view === 'feeding'} onClick={() => setView('feeding')} />
            <SidebarItem icon={Baby} label="Breeding" active={view === 'breeding'} onClick={() => setView('breeding')} />
            <SidebarItem icon={Milk} label="Milk Production" active={view === 'milk'} onClick={() => setView('milk')} />
            <SidebarItem icon={DollarSign} label="Finance" active={view === 'finance'} onClick={() => setView('finance')} />
            <SidebarItem icon={Users} label="Partners" active={view === 'partners'} onClick={() => setView('partners')} />
            <SidebarItem icon={Skull} label="Slaughter" active={view === 'slaughter'} onClick={() => setView('slaughter')} />
            <SidebarItem icon={UserRound} label="Employees" active={view === 'employees'} onClick={() => setView('employees')} />
            <SidebarItem icon={FileText} label="Reports" active={view === 'reports'} onClick={() => setView('reports')} />
            <SidebarItem icon={Settings} label="Settings" active={view === 'settings'} onClick={() => setView('settings')} />
          </nav>
        </div>
        
        <div className="mt-auto p-6 border-t border-zinc-100">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-600">
              <UserRound size={20} />
            </div>
            <div className="overflow-hidden">
              <p className="text-sm font-semibold text-zinc-900 truncate">{user.username}</p>
              <p className="text-xs text-zinc-500">{user.role}</p>
            </div>
          </div>
          <button 
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-rose-600 bg-rose-50 rounded-lg hover:bg-rose-100 transition-colors"
          >
            <LogOut size={14} />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        <header className="h-16 bg-white border-b border-zinc-200 px-8 flex items-center justify-between sticky top-0 z-10">
          <h2 className="text-lg font-bold text-zinc-900 capitalize">{view.replace('-', ' ')}</h2>
          <div className="flex items-center gap-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
              <input 
                type="text" 
                placeholder="Search..." 
                className="pl-10 pr-4 py-2 bg-zinc-100 border-transparent rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-zinc-900/10 transition-all w-64"
              />
            </div>
            <button className="p-2 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-colors">
              <Settings size={20} />
            </button>
          </div>
        </header>

        <div className="p-8">
          {view === 'dashboard' && <Dashboard cattle={cattle} />}
          {view === 'inventory' && <Inventory cattle={cattle} />}
          {view === 'health' && <Health cattle={cattle} />}
          {view === 'feeding' && <Feeding cattle={cattle} />}
          {view === 'breeding' && <Breeding cattle={cattle} />}
          {view === 'milk' && <MilkProduction cattle={cattle} />}
          {view === 'finance' && <Finance />}
          {view === 'partners' && <Partners />}
          {view === 'slaughter' && <Slaughter cattle={cattle} />}
          {view === 'employees' && <Employees />}
          {view === 'reports' && <Reports cattle={cattle} />}
          {view === 'settings' && <SettingsView />}
          {/* Other views will be implemented similarly */}
        </div>
      </main>
    </div>
  );
}

// --- View Components ---

function Dashboard({ cattle }: { cattle: Cattle[] }) {
  const stats = [
    { label: 'Total Cattle', value: cattle.length, trend: '+12%', icon: Beef, color: 'bg-zinc-900' },
    { label: 'Milk Yield', value: '450L', trend: '+5%', icon: Milk, color: 'bg-blue-600' },
    { label: 'Monthly Profit', value: '$12,450', trend: '+18%', icon: DollarSign, color: 'bg-emerald-600' },
    { label: 'Health Alerts', value: '3', trend: '-2', icon: AlertCircle, color: 'bg-rose-600' },
  ];

  const chartData = [
    { name: 'Mon', yield: 400, expense: 240 },
    { name: 'Tue', yield: 300, expense: 139 },
    { name: 'Wed', yield: 200, expense: 980 },
    { name: 'Thu', yield: 278, expense: 390 },
    { name: 'Fri', yield: 189, expense: 480 },
    { name: 'Sat', yield: 239, expense: 380 },
    { name: 'Sun', yield: 349, expense: 430 },
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat, i) => (
          <StatCard 
            key={i} 
            label={stat.label} 
            value={stat.value} 
            trend={stat.trend} 
            icon={stat.icon} 
            color={stat.color} 
          />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Production vs Expenses" subtitle="Daily tracking for the current week">
          <div className="h-[300px] mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#888'}} />
                <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#888'}} />
                <Tooltip 
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                />
                <Line type="monotone" dataKey="yield" stroke="#18181b" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="expense" stroke="#e11d48" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Cattle Distribution" subtitle="By breed and health status">
          <div className="h-[300px] mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#888'}} />
                <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#888'}} />
                <Tooltip 
                  cursor={{fill: '#f4f4f5'}}
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                />
                <Bar dataKey="yield" fill="#18181b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card title="Recent Activities" subtitle="Latest updates from the farm">
        <div className="space-y-4 mt-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="flex items-center justify-between p-4 bg-zinc-50 rounded-xl border border-zinc-100">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-white border border-zinc-200 flex items-center justify-center text-zinc-900">
                  <Calendar size={18} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-zinc-900">New Cattle Added</p>
                  <p className="text-xs text-zinc-500">Tag ID: #C-1024 • Holstein Breed</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-zinc-900">2 hours ago</p>
                <p className="text-[10px] text-zinc-400 uppercase tracking-wider mt-0.5">Inventory</p>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Inventory({ cattle }: { cattle: Cattle[] }) {
  const [showAdd, setShowAdd] = useState(false);
  const [showQR, setShowQR] = useState<Cattle | null>(null);
  const [formData, setFormData] = useState({
    tag_id: '', name: '', age: '', breed: '', gender: 'Male', weight: '', health_status: 'Healthy', vaccination_status: 'Up to date', feeding_schedule: 'Standard'
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'cattle'), {
        ...formData,
        age: Number(formData.age),
        weight: Number(formData.weight),
        status: 'active',
        createdAt: Timestamp.now()
      });
      setShowAdd(false);
      setFormData({
        tag_id: '', name: '', age: '', breed: '', gender: 'Male', weight: '', health_status: 'Healthy', vaccination_status: 'Up to date', feeding_schedule: 'Standard'
      });
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xl font-bold text-zinc-900">Cattle List</h3>
          <p className="text-sm text-zinc-500">Manage your livestock inventory</p>
        </div>
        <button 
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-2 px-4 py-2 bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors text-sm font-semibold"
        >
          <Plus size={18} />
          Add Cattle
        </button>
      </div>

      <Card className="p-0">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-zinc-50 border-b border-zinc-100">
              <th className="px-6 py-4 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Tag ID</th>
              <th className="px-6 py-4 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Name</th>
              <th className="px-6 py-4 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Breed</th>
              <th className="px-6 py-4 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Gender</th>
              <th className="px-6 py-4 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Weight</th>
              <th className="px-6 py-4 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Status</th>
              <th className="px-6 py-4 text-xs font-semibold text-zinc-500 uppercase tracking-wider text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {cattle.map(c => (
              <tr key={c.id} className="hover:bg-zinc-50 transition-colors group">
                <td className="px-6 py-4">
                  <span className="font-mono text-xs font-bold text-zinc-900 bg-zinc-100 px-2 py-1 rounded">#{c.tag_id}</span>
                </td>
                <td className="px-6 py-4 text-sm font-medium text-zinc-900">{c.name}</td>
                <td className="px-6 py-4 text-sm text-zinc-500">{c.breed}</td>
                <td className="px-6 py-4 text-sm text-zinc-500">{c.gender}</td>
                <td className="px-6 py-4 text-sm text-zinc-900 font-semibold">{c.weight} kg</td>
                <td className="px-6 py-4">
                  <span className={cn(
                    "px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
                    c.health_status === 'Healthy' ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"
                  )}>
                    {c.health_status}
                  </span>
                </td>
                <td className="px-6 py-4 text-right">
                  <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button 
                      onClick={() => setShowQR(c)}
                      className="p-1.5 text-zinc-400 hover:text-zinc-900 rounded-md hover:bg-zinc-200"
                    >
                      <QrCode size={14} />
                    </button>
                    <button className="p-1.5 text-zinc-400 hover:text-zinc-900 rounded-md hover:bg-zinc-200"><ChevronRight size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {showAdd && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden">
            <div className="px-8 py-6 border-b border-zinc-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-zinc-900">Add New Cattle</h3>
              <button onClick={() => setShowAdd(false)} className="text-zinc-400 hover:text-zinc-900">✕</button>
            </div>
            <form onSubmit={handleSubmit} className="p-8 grid grid-cols-2 gap-6">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Tag ID</label>
                <input required className="w-full px-4 py-2 border border-zinc-200 rounded-lg" value={formData.tag_id} onChange={e => setFormData({...formData, tag_id: e.target.value})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Name</label>
                <input required className="w-full px-4 py-2 border border-zinc-200 rounded-lg" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Breed</label>
                <input required className="w-full px-4 py-2 border border-zinc-200 rounded-lg" value={formData.breed} onChange={e => setFormData({...formData, breed: e.target.value})} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Gender</label>
                <select className="w-full px-4 py-2 border border-zinc-200 rounded-lg" value={formData.gender} onChange={e => setFormData({...formData, gender: e.target.value})}>
                  <option>Male</option>
                  <option>Female</option>
                </select>
              </div>
              <div className="col-span-2 pt-4 flex justify-end gap-3">
                <button type="button" onClick={() => setShowAdd(false)} className="px-6 py-2 text-sm font-semibold text-zinc-500 hover:text-zinc-900">Cancel</button>
                <button type="submit" className="px-6 py-2 text-sm font-semibold bg-zinc-900 text-white rounded-lg hover:bg-zinc-800">Save Cattle</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showQR && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden">
            <div className="px-8 py-6 border-b border-zinc-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-zinc-900">Cattle QR Code</h3>
              <button onClick={() => setShowQR(null)} className="text-zinc-400 hover:text-zinc-900">✕</button>
            </div>
            <div className="p-8 flex flex-col items-center">
              <div className="p-4 bg-white border border-zinc-100 rounded-2xl shadow-sm mb-6">
                <QRCodeSVG value={JSON.stringify({ id: showQR.id, tag: showQR.tag_id, name: showQR.name })} size={200} />
              </div>
              <p className="text-sm font-bold text-zinc-900">{showQR.name}</p>
              <p className="text-xs text-zinc-500">Tag ID: #{showQR.tag_id}</p>
              <button 
                onClick={() => window.print()}
                className="w-full mt-8 py-3 bg-zinc-900 text-white font-semibold rounded-lg hover:bg-zinc-800 transition-colors"
              >
                Print Label
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Health({ cattle }: { cattle: Cattle[] }) {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xl font-bold text-zinc-900">Health Records</h3>
          <p className="text-sm text-zinc-500">Track medical history and vaccinations</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors text-sm font-semibold">
          <Plus size={18} />
          New Record
        </button>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card title="Upcoming Vaccinations" subtitle="Next 7 days">
          <div className="space-y-4 mt-2">
            {[1, 2].map(i => (
              <div key={i} className="flex items-center gap-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
                <AlertCircle className="text-blue-600" size={16} />
                <div>
                  <p className="text-xs font-bold text-blue-900">FMD Vaccine</p>
                  <p className="text-[10px] text-blue-700">Tag: #C-452 • Tomorrow</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Sick Animals" subtitle="Currently under treatment">
          <div className="space-y-4 mt-2">
            <div className="flex items-center gap-3 p-3 bg-rose-50 rounded-lg border border-rose-100">
              <AlertCircle className="text-rose-600" size={16} />
              <div>
                <p className="text-xs font-bold text-rose-900">Bovine Flu</p>
                <p className="text-[10px] text-rose-700">Tag: #C-102 • Day 3 of 5</p>
              </div>
            </div>
          </div>
        </Card>
        <Card title="Health Summary" subtitle="Overall herd status">
          <div className="h-[120px] flex items-center justify-center">
             <p className="text-2xl font-bold text-emerald-600">98% Healthy</p>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Finance() {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xl font-bold text-zinc-900">Financial Management</h3>
          <p className="text-sm text-zinc-500">Track investments, sales, and expenses</p>
        </div>
        <div className="flex gap-2">
          <button className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors text-sm font-semibold">Add Income</button>
          <button className="px-4 py-2 bg-rose-600 text-white rounded-lg hover:bg-rose-700 transition-colors text-sm font-semibold">Add Expense</button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard label="Total Investment" value="$150,000" icon={TrendingUp} color="bg-zinc-900" />
        <StatCard label="Total Revenue" value="$45,200" trend="+12%" icon={TrendingUp} color="bg-emerald-600" />
        <StatCard label="Net Profit" value="$28,400" trend="+8%" icon={TrendingUp} color="bg-blue-600" />
      </div>

      <Card title="Recent Transactions">
        <div className="space-y-2 mt-4">
          {[
            { type: 'Sale', desc: 'Milk Sale - Batch #44', amount: '+ $1,200', date: 'Mar 18, 2026', color: 'text-emerald-600' },
            { type: 'Expense', desc: 'Feed Purchase - 500kg', amount: '- $850', date: 'Mar 17, 2026', color: 'text-rose-600' },
            { type: 'Salary', desc: 'Employee Salary - John Doe', amount: '- $1,500', date: 'Mar 15, 2026', color: 'text-rose-600' },
          ].map((t, i) => (
            <div key={i} className="flex items-center justify-between p-4 bg-zinc-50 rounded-xl border border-zinc-100">
              <div className="flex items-center gap-4">
                <div className={cn("w-2 h-2 rounded-full", t.type === 'Sale' ? "bg-emerald-500" : "bg-rose-500")} />
                <div>
                  <p className="text-sm font-semibold text-zinc-900">{t.desc}</p>
                  <p className="text-xs text-zinc-500">{t.type} • {t.date}</p>
                </div>
              </div>
              <p className={cn("text-sm font-bold", t.color)}>{t.amount}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Partners() {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xl font-bold text-zinc-900">Partner Management</h3>
          <p className="text-sm text-zinc-500">Investment tracking and profit sharing</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors text-sm font-semibold">
          <Plus size={18} />
          Add Partner
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card title="Partner Shares" subtitle="Current distribution of ownership">
          <div className="h-[250px] mt-4 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={[
                    { name: 'Admin', value: 60 },
                    { name: 'Partner A', value: 25 },
                    { name: 'Partner B', value: 15 },
                  ]}
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  <Cell fill="#18181b" />
                  <Cell fill="#3b82f6" />
                  <Cell fill="#10b981" />
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
        
        <Card title="Investment Summary">
          <div className="space-y-4 mt-2">
            {[
              { name: 'Admin', inv: '$90,000', share: '60%' },
              { name: 'Partner A', inv: '$37,500', share: '25%' },
              { name: 'Partner B', inv: '$22,500', share: '15%' },
            ].map((p, i) => (
              <div key={i} className="flex items-center justify-between p-4 bg-zinc-50 rounded-xl border border-zinc-100">
                <div>
                  <p className="text-sm font-semibold text-zinc-900">{p.name}</p>
                  <p className="text-xs text-zinc-500">Investment: {p.inv}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-zinc-900">{p.share}</p>
                  <p className="text-[10px] text-zinc-400 uppercase tracking-wider">Share</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Feeding({ cattle }: { cattle: Cattle[] }) {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xl font-bold text-zinc-900">Feeding & Nutrition</h3>
          <p className="text-sm text-zinc-500">Manage daily feed and stock</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors text-sm font-semibold">
          <Plus size={18} />
          Log Feeding
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard label="Feed Stock" value="1,250 kg" icon={Utensils} color="bg-zinc-900" />
        <StatCard label="Daily Consumption" value="120 kg" icon={TrendingUp} color="bg-blue-600" />
        <StatCard label="Stock Alerts" value="Low" icon={AlertCircle} color="bg-rose-600" />
      </div>
      <Card title="Feeding Schedule">
        <div className="space-y-4 mt-4">
          {cattle.slice(0, 3).map(c => (
            <div key={c.id} className="flex items-center justify-between p-4 bg-zinc-50 rounded-xl border border-zinc-100">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-white border border-zinc-200 flex items-center justify-center text-zinc-900 font-bold text-xs">
                  {c.tag_id}
                </div>
                <div>
                  <p className="text-sm font-semibold text-zinc-900">{c.name}</p>
                  <p className="text-xs text-zinc-500">Schedule: {c.feeding_schedule}</p>
                </div>
              </div>
              <button className="text-xs font-semibold text-zinc-900 bg-white px-3 py-1.5 rounded-lg border border-zinc-200">View Details</button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Breeding({ cattle }: { cattle: Cattle[] }) {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xl font-bold text-zinc-900">Breeding & Reproduction</h3>
          <p className="text-sm text-zinc-500">Track insemination and births</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors text-sm font-semibold">
          <Plus size={18} />
          New Record
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard label="Pregnant" value="8" icon={Baby} color="bg-zinc-900" />
        <StatCard label="Expected Births" value="3" icon={Calendar} color="bg-blue-600" />
        <StatCard label="Success Rate" value="92%" icon={TrendingUp} color="bg-emerald-600" />
      </div>
    </div>
  );
}

function MilkProduction({ cattle }: { cattle: Cattle[] }) {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xl font-bold text-zinc-900">Milk Production</h3>
          <p className="text-sm text-zinc-500">Daily yield tracking and analytics</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors text-sm font-semibold">
          <Plus size={18} />
          Log Yield
        </button>
      </div>
      <Card title="Production Trends">
        <div className="h-[300px] mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={[
              { name: 'Mon', yield: 400 },
              { name: 'Tue', yield: 420 },
              { name: 'Wed', yield: 380 },
              { name: 'Thu', yield: 450 },
              { name: 'Fri', yield: 430 },
            ]}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} />
              <YAxis axisLine={false} tickLine={false} />
              <Tooltip />
              <Line type="monotone" dataKey="yield" stroke="#18181b" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}

function Slaughter({ cattle }: { cattle: Cattle[] }) {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xl font-bold text-zinc-900">Slaughter Management</h3>
          <p className="text-sm text-zinc-500">Track history of slaughtered animals</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-rose-600 text-white rounded-lg hover:bg-rose-700 transition-colors text-sm font-semibold">
          <Skull size={18} />
          Mark for Slaughter
        </button>
      </div>
      <Card title="Slaughter History">
        <div className="text-center py-12">
          <Skull size={48} className="mx-auto text-zinc-200 mb-4" />
          <p className="text-sm text-zinc-500">No slaughter records found</p>
        </div>
      </Card>
    </div>
  );
}

function Employees() {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xl font-bold text-zinc-900">Employee Management</h3>
          <p className="text-sm text-zinc-500">Salaries, advances, and staff records</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors text-sm font-semibold">
          <Plus size={18} />
          Add Employee
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <StatCard label="Total Staff" value="12" icon={Users} color="bg-zinc-900" />
        <StatCard label="Monthly Payroll" value="$18,500" icon={DollarSign} color="bg-blue-600" />
      </div>
    </div>
  );
}

function SettingsView() {
  const handleBackup = async () => {
    const res = await fetch('/api/backup');
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cattle_pro_backup_${format(new Date(), 'yyyy-MM-dd')}.json`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xl font-bold text-zinc-900">Settings</h3>
          <p className="text-sm text-zinc-500">System configuration and maintenance</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card title="Backup & Restore" subtitle="Protect your farm data">
          <div className="space-y-4 mt-4">
            <div className="p-4 bg-zinc-50 rounded-xl border border-zinc-100">
              <p className="text-sm font-semibold text-zinc-900">Database Backup</p>
              <p className="text-xs text-zinc-500 mb-4">Download a full copy of your farm data in JSON format.</p>
              <button 
                onClick={handleBackup}
                className="w-full py-2.5 bg-zinc-900 text-white text-xs font-bold rounded-lg hover:bg-zinc-800 transition-colors"
              >
                Download Backup
              </button>
            </div>
            <div className="p-4 bg-zinc-50 rounded-xl border border-zinc-100">
              <p className="text-sm font-semibold text-zinc-900">Restore Data</p>
              <p className="text-xs text-zinc-500 mb-4">Upload a previously saved backup file.</p>
              <button className="w-full py-2.5 bg-white border border-zinc-200 text-zinc-900 text-xs font-bold rounded-lg hover:bg-zinc-50 transition-colors">
                Upload & Restore
              </button>
            </div>
          </div>
        </Card>

        <Card title="User Management" subtitle="Manage access roles">
          <div className="space-y-4 mt-4">
             <div className="flex items-center justify-between p-4 bg-zinc-50 rounded-xl border border-zinc-100">
                <div className="flex items-center gap-3">
                   <div className="w-8 h-8 rounded-full bg-zinc-900 text-white flex items-center justify-center text-[10px] font-bold">AD</div>
                   <div>
                      <p className="text-sm font-semibold text-zinc-900">Admin</p>
                      <p className="text-xs text-zinc-500">Full Access</p>
                   </div>
                </div>
                <span className="px-2 py-1 bg-zinc-200 text-zinc-600 text-[10px] font-bold rounded uppercase">Active</span>
             </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Reports({ cattle }: { cattle: Cattle[] }) {
  const generatePDF = () => {
    const doc = new jsPDF();
    doc.text("CattlePro Management - Inventory Report", 14, 15);
    const tableData = cattle.map(c => [c.tag_id, c.name, c.breed, c.gender, `${c.weight}kg`, c.health_status]);
    (doc as any).autoTable({
      head: [['Tag ID', 'Name', 'Breed', 'Gender', 'Weight', 'Health']],
      body: tableData,
      startY: 20,
    });
    doc.save(`inventory_report_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
  };

  const generateExcel = () => {
    const ws = XLSX.utils.json_to_sheet(cattle);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Inventory");
    XLSX.writeFile(wb, `inventory_report_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xl font-bold text-zinc-900">Reports & Analytics</h3>
          <p className="text-sm text-zinc-500">Export data and view summaries</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <Card title="Inventory Report" subtitle="Complete list of all active cattle">
          <div className="mt-6 flex gap-3">
            <button onClick={generatePDF} className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors text-xs font-semibold">
              <Download size={14} /> PDF
            </button>
            <button onClick={generateExcel} className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-zinc-100 text-zinc-900 rounded-lg hover:bg-zinc-200 transition-colors text-xs font-semibold">
              <Download size={14} /> Excel
            </button>
          </div>
        </Card>
        
        <Card title="Financial Report" subtitle="Profit & loss, expenses, and sales">
          <div className="mt-6 flex gap-3">
            <button className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors text-xs font-semibold">
              <Download size={14} /> PDF
            </button>
            <button className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-zinc-100 text-zinc-900 rounded-lg hover:bg-zinc-200 transition-colors text-xs font-semibold">
              <Download size={14} /> Excel
            </button>
          </div>
        </Card>

        <Card title="Milk Production" subtitle="Daily yield and historical charts">
          <div className="mt-6 flex gap-3">
            <button className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors text-xs font-semibold">
              <Download size={14} /> PDF
            </button>
            <button className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-zinc-100 text-zinc-900 rounded-lg hover:bg-zinc-200 transition-colors text-xs font-semibold">
              <Download size={14} /> Excel
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
