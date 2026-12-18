import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useAppStore } from '../lib/store';
import { cn } from '../lib/utils';
import api from '../lib/axios';
import { supabase } from '../lib/supabase';
import { toast } from 'sonner';
import {
    LayoutDashboard,
    ChevronLeft,
    ChevronRight,
    LogOut,
    Rocket,
    Trash2,
    AlertTriangle,
} from 'lucide-react';

export default function Sidebar() {
    const { user, signOut } = useAuth();
    const { sidebarOpen, toggleSidebar } = useAppStore();
    const location = useLocation();
    const navigate = useNavigate();
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const navItems = [
        { icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard' },
    ];

    const handleDeleteAccount = async () => {
        setDeleting(true);
        try {
            // 1. Delete all backend data
            await api.delete('/api/account');

            // 2. Delete the Supabase auth user (signs out automatically)
            await supabase.auth.signOut();

            toast.success('Account deleted successfully');
            navigate('/login');
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || 'Failed to delete account');
        } finally {
            setDeleting(false);
            setShowDeleteConfirm(false);
        }
    };

    return (
        <>
            <aside
                className={cn(
                    'fixed left-0 top-0 h-screen bg-bg-secondary border-r border-border flex flex-col transition-all duration-300 z-40',
                    sidebarOpen ? 'w-64' : 'w-16'
                )}
            >
                {/* Logo */}
                <div className="flex items-center gap-3 px-4 h-16 border-b border-border">
                    <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-accent/15 animate-glow-pulse">
                        <Rocket className="w-4 h-4 text-accent" />
                    </div>
                    {sidebarOpen && (
                        <span className="text-lg font-bold gradient-text tracking-tight">
                            JetContext
                        </span>
                    )}
                </div>

                {/* Nav */}
                <nav className="flex-1 py-4 px-2 space-y-1">
                    {navItems.map((item) => {
                        const active = location.pathname.startsWith(item.path);
                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                className={cn(
                                    'flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group',
                                    active
                                        ? 'bg-accent/12 text-accent glow-accent'
                                        : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                                )}
                            >
                                <item.icon className="w-5 h-5 shrink-0" />
                                {sidebarOpen && <span className="text-sm font-medium">{item.label}</span>}
                            </Link>
                        );
                    })}
                </nav>

                {/* Footer */}
                <div className="border-t border-border p-3 space-y-2">
                    {sidebarOpen && user && (
                        <div className="px-2 py-1 text-xs text-text-muted truncate">
                            {user.email}
                        </div>
                    )}

                    {/* Delete Account */}
                    <button
                        onClick={() => setShowDeleteConfirm(true)}
                        className="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-text-secondary hover:bg-error/10 hover:text-error transition-all duration-200 text-sm"
                    >
                        <Trash2 className="w-4 h-4 shrink-0" />
                        {sidebarOpen && <span>Delete Account</span>}
                    </button>

                    {/* Sign Out */}
                    <button
                        onClick={signOut}
                        className="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-text-secondary hover:bg-bg-hover hover:text-error transition-all duration-200 text-sm"
                    >
                        <LogOut className="w-4 h-4 shrink-0" />
                        {sidebarOpen && <span>Sign Out</span>}
                    </button>
                </div>

                {/* Toggle */}
                <button
                    onClick={toggleSidebar}
                    className="absolute -right-3 top-20 w-6 h-6 rounded-full bg-bg-tertiary border border-border flex items-center justify-center text-text-muted hover:text-accent hover:border-accent/50 transition-all duration-200"
                >
                    {sidebarOpen ? <ChevronLeft className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                </button>
            </aside>

            {/* Delete Account Confirmation Modal */}
            {showDeleteConfirm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm">
                    <div
                        className="bg-bg-secondary border border-border rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl"
                        style={{ animation: 'fadeIn 0.2s ease' }}
                    >
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 rounded-xl bg-error/15 flex items-center justify-center">
                                <AlertTriangle className="w-5 h-5 text-error" />
                            </div>
                            <div>
                                <h3 className="text-lg font-semibold text-text-primary">Delete Account</h3>
                                <p className="text-xs text-text-muted">This action cannot be undone</p>
                            </div>
                        </div>

                        <p className="text-sm text-text-secondary mb-6 leading-relaxed">
                            This will permanently delete your account and <strong className="text-text-primary">all associated data</strong>, including:
                        </p>

                        <ul className="text-sm text-text-secondary space-y-1.5 mb-6 pl-4">
                            <li className="flex items-center gap-2">
                                <span className="w-1 h-1 rounded-full bg-error/60" />
                                All uploaded datasets and files
                            </li>
                            <li className="flex items-center gap-2">
                                <span className="w-1 h-1 rounded-full bg-error/60" />
                                All query history and chat conversations
                            </li>
                            <li className="flex items-center gap-2">
                                <span className="w-1 h-1 rounded-full bg-error/60" />
                                All usage logs and analytics
                            </li>
                            <li className="flex items-center gap-2">
                                <span className="w-1 h-1 rounded-full bg-error/60" />
                                Your account profile
                            </li>
                        </ul>

                        <div className="flex gap-3">
                            <button
                                onClick={() => setShowDeleteConfirm(false)}
                                disabled={deleting}
                                className="flex-1 px-4 py-2.5 rounded-xl bg-bg-tertiary border border-border text-sm text-text-primary hover:bg-bg-hover transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleDeleteAccount}
                                disabled={deleting}
                                className={cn(
                                    'flex-1 px-4 py-2.5 rounded-xl text-sm font-medium transition-all',
                                    'bg-error/15 text-error border border-error/30 hover:bg-error/25',
                                    deleting && 'opacity-50 cursor-not-allowed'
                                )}
                            >
                                {deleting ? 'Deleting...' : 'Delete Everything'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
