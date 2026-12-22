import { Link } from 'react-router-dom';

export function Brand({ compact = false }: { compact?: boolean }) {
    return (
        <Link to="/" aria-label="JetContext home" className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight">
            <svg aria-hidden="true" className="shrink-0" width="34" height="34" viewBox="0 0 36 36" fill="none">
                <rect width="36" height="36" rx="10" fill="var(--color-accent)" />
                <path d="M8 23L13 14M14 26L23 10M22 22L27 13" stroke="#101221" strokeWidth="4" strokeLinecap="round" />
            </svg>
            {!compact && <span>JetContext</span>}
        </Link>
    );
}

// A contour plot, drawn from the same function at different depths.
export function Contours() {
    return (
        <svg aria-hidden="true" viewBox="0 0 600 380" preserveAspectRatio="none" className="w-full h-full">
            <defs>
                <linearGradient id="terrain" x1="0" y1="0" x2="1" y2="0">
                    <stop stopColor="#7965ee"/><stop offset=".44" stopColor="#cba9ff"/>
                    <stop offset=".8" stopColor="#93f1dc"/><stop offset="1" stopColor="#cafc85"/>
                </linearGradient>
            </defs>
            {Array.from({ length: 55 }, (_, i) => {
                const t = i / 54;
                const points = Array.from({ length: 121 }, (_, j) => {
                    const x = j / 120;
                    const ridge = (center: number, width: number) => Math.exp(-(((x - center) / width) ** 2));
                    const y = 180 + t * 168 - (162 - 86 * t) * ridge(.68 - t * .29, .13 + .05 * t)
                        - (46 + t * 62) * ridge(.12 + t * .1, .16) - 64 * ridge(1.07 - t * .18, .19)
                        + 13 * Math.sin(12 * x + t * 4);
                    return j * 5 + ',' + y.toFixed(1);
                });
                return <polyline key={i} points={points.join(' ')} stroke="url(#terrain)" strokeWidth="1.2" opacity={1 - t * .78} fill="none" />;
            })}
        </svg>
    );
}
