import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import { useAppStore } from '../lib/store';
import { cn } from '../lib/utils';
import { Toaster } from 'sonner';

export default function Layout() {
    const sidebarOpen = useAppStore((s) => s.sidebarOpen);

    return (
        <div className="flex h-dvh overflow-hidden bg-bg-primary">
            <Sidebar />
            <main
                className={cn(
                    'min-w-0 flex-1 overflow-auto transition-all duration-300',
                    sidebarOpen ? 'ml-16 md:ml-64' : 'ml-16'
                )}
            >
                <Outlet />
            </main>
            <Toaster
                theme="dark"
                position="top-right"
                mobileOffset={{ top: 68 }}
                closeButton
                toastOptions={{
                    style: {
                        background: 'var(--color-bg-card)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text-primary)',
                    },
                }}
            />
        </div>
    );
}
