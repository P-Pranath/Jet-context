import { Brand } from './Brand';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAI } from '../lib/ai';
import { useAuth } from '../hooks/useAuth';
import { useAppStore } from '../lib/store';
import { cn } from '../lib/utils';
import api from '../lib/axios';
import { isAxiosError } from 'axios';
import { toast } from 'sonner';
import {
    KeyRound,
    LayoutDashboard,
    ChevronLeft,
    ChevronRight,
    LogOut,
    Trash2,
    AlertTriangle,
} from 'lucide-react';

export default function Sidebar() {
    const ai = useAI();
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
            const result = await api.delete('/api/account');
            const legacySuccess = result.data?.detail === 'Account and all associated data permanently deleted'
                && Number.isInteger(result.data.datasets_deleted);
            if (result.data?.deleted !== true && !legacySuccess) {
                toast.error('Account deletion could not be confirmed. Please contact support.');
                return;
            }
            const signedOut = await signOut();
            if (signedOut) navigate('/login', { replace: true, state: { accountDeleted: true, cleanupPending: result.data.cleanup_pending } });
        } catch (err) {
            toast.error((isAxiosError(err) && err.response?.data?.detail) || 'Failed to delete account');
        } finally {
            setDeleting(false);
            setShowDeleteConfirm(false);
        }
    };

    return (
        <>
            <aside
                className={cn(
                    'fixed left-0 top-0 h-dvh bg-bg-secondary border-r border-border flex flex-col transition-all duration-300 z-40',
                    sidebarOpen ? 'w-16 md:w-64' : 'w-16'
                )}
            >
                {/* Logo */}
                <div className="flex items-center gap-3 px-4 max-md:[&_span]:hidden h-16 border-b border-border">
                    <Brand compact={!sidebarOpen}/>
                </div>

                {/* Nav */}
                <nav className="flex-1 py-4 px-2 space-y-1">
                    {navItems.map((item) => {
                        const active = location.pathname.startsWith(item.path);
                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                aria-label={item.label}
                                className={cn(
                                    'flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group',
                                    active
                                        ? 'bg-accent/12 text-accent'
                                        : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                                )}
                            >
                                <item.icon className="w-5 h-5 shrink-0" />
                                {sidebarOpen && <span className="hidden md:inline text-sm font-medium">{item.label}</span>}
                            </Link>
                        );
                    })}
                    <button aria-label="AI settings" title="AI settings" onClick={ai.open}
                        className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-text-secondary hover:bg-bg-hover">
                        <KeyRound size={20} className={ai.connection ? 'text-accent shrink-0' : 'shrink-0'}/>
                        {sidebarOpen && <span className="hidden md:block text-left min-w-0 text-sm">
                            AI settings
                            <span className="block truncate text-xs text-text-muted">{ai.connection?.model ?? 'No provider connected'}</span>
                        </span>}
                    </button>
                </nav>

                {/* Footer */}
                <div className="border-t border-border p-3 space-y-2">
                    {sidebarOpen && user && (
                        <div className="hidden md:block px-2 py-1 text-xs text-text-muted truncate">
                            {user.email}
                        </div>
                    )}

                    {/* Delete Account */}
                    <button
                        aria-label="Delete account"
                        onClick={() => setShowDeleteConfirm(true)}
                        className="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-text-secondary hover:bg-error/10 hover:text-error transition-all duration-200 text-sm"
                    >
                        <Trash2 className="w-4 h-4 shrink-0" />
                        {sidebarOpen && <span className="hidden md:inline">Delete Account</span>}
                    </button>

                    {/* Sign Out */}
                    <button
                        aria-label="Sign out"
                        onClick={signOut}
                        className="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-text-secondary hover:bg-bg-hover hover:text-error transition-all duration-200 text-sm"
                    >
                        <LogOut className="w-4 h-4 shrink-0" />
                        {sidebarOpen && <span className="hidden md:inline">Sign Out</span>}
                    </button>
                </div>

                {/* Toggle */}
                <button
                    aria-label="Toggle sidebar"
                    aria-expanded={sidebarOpen}
                    onClick={toggleSidebar}
                    className="max-md:hidden absolute -right-3 top-20 w-6 h-6 rounded-full bg-bg-tertiary border border-border flex items-center justify-center text-text-muted hover:text-accent hover:border-accent/50 transition-all duration-200"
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
