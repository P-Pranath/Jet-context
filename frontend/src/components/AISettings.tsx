import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { KeyRound, X } from 'lucide-react';
import { AIContext, loadModels, providers, type Connection, type ProviderName } from '../lib/ai';

interface Props {
    owner: string;
    connection: Connection | null;
    close: () => void;
    save: (connection: Connection | null) => void;
}

function SettingsDialog({ owner, connection, close, save }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const pending = useRef<AbortController | null>(null);
    const [provider, setProvider] = useState<ProviderName>(connection?.provider ?? 'openai');
    const [key, setKey] = useState(connection?.key ?? '');
    const [models, setModels] = useState<string[]>([]);
    const [model, setModel] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const element = dialog.current!;
        element.showModal();
        return () => {
            pending.current?.abort();
            element.close();
        };
    }, []);

    function clearSelection() {
        setModels([]);
        setModel('');
        setError('');
    }

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy) return;
        if (model && models.includes(model)) {
            save({ owner, provider, key: key.trim(), model });
            return;
        }
        setError('');
        setBusy(true);
        const controller = new AbortController();
        pending.current = controller;
        try {
            const available = await loadModels(provider, key.trim(), owner, controller.signal);
            setModels(available);
            if (connection?.provider === provider && available.includes(connection.model)) setModel(connection.model);
        } catch (err) {
            if (!controller.signal.aborted) {
                setError(err instanceof Error && !(err instanceof TypeError) ? err.message : 'Cannot reach the model service. Check your connection.');
            }
        } finally {
            setBusy(false);
        }
    }

    const input = 'w-full mt-2 px-3 py-3 rounded-xl bg-bg-tertiary border border-border-hover text-text-primary';
    return (
        <dialog ref={dialog} aria-labelledby="ai-title" onCancel={close}
            className="m-auto w-[min(92vw,460px)] rounded-2xl border border-border bg-bg-secondary text-text-primary p-5 sm:p-7 backdrop:bg-black/75">
            <div className="flex items-center justify-between mb-4">
                <KeyRound className="text-accent" size={24}/>
                <button aria-label="Close AI settings" onClick={close} className="p-2 rounded-lg hover:bg-bg-hover"><X size={18}/></button>
            </div>
            <h2 id="ai-title" className="text-2xl font-semibold tracking-tight">{connection ? 'AI settings' : 'Connect your AI provider'}</h2>
            <p className="text-sm text-text-secondary mt-2 leading-relaxed">
                {connection ? 'Current model: ' + providers[connection.provider] + ' / ' + connection.model + '. ' : ''}
                Chat uses your own API key. Your provider may charge for each question.
            </p>
            <form className="mt-5 space-y-4 text-sm" onSubmit={submit} autoComplete="off">
                <label className="block">Provider
                    <select className={input} disabled={busy} value={provider} onChange={event => {
                        setProvider(event.target.value as ProviderName);
                        setKey('');
                        clearSelection();
                    }}>
                        {Object.entries(providers).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                    </select>
                </label>
                <label className="block">Provider API key
                    <input type="password" aria-label="Provider API key" className={input} autoComplete="off" spellCheck={false}
                        data-1p-ignore="true" data-lpignore="true" placeholder="Paste your API key" required disabled={busy} maxLength={512} minLength={12}
                        value={key} onChange={event => { setKey(event.target.value); clearSelection(); }}/>
                </label>
                {models.length > 0 && <label className="block">Chat model
                    <select required className={input} value={model} onChange={event => setModel(event.target.value)}>
                        <option value="">Select a text chat model</option>
                        {models.map(id => <option key={id} value={id}>{id}</option>)}
                    </select>
                </label>}
                <p className="text-xs leading-relaxed text-text-secondary">Your key stays in this tab until refresh, sign-out or disconnect. JetContext’s API forwards it to {providers[provider]} for model lookup and chat. Questions and selected CSV data go to the provider when you chat.</p>
                {error && <p role="alert" className="text-error">{error}</p>}
                <button type="submit" className="auth-action btn-jet" disabled={busy || !key.trim() || (!!models.length && !model)}>
                    {busy ? 'Loading models…' : models.length ? 'Use this model' : 'Load models'}
                </button>
            </form>
            <button className="mt-4 w-full text-sm text-text-secondary hover:text-white" onClick={() => connection ? save(null) : close()}>
                {connection ? 'Disconnect and forget key' : 'Explore CSVs without chat'}
            </button>
        </dialog>
    );
}

export default function AISettings({ owner, children }: { owner: string; children: ReactNode }) {
    const [connection, setConnection] = useState<Connection | null>(null);
    const [visible, setVisible] = useState(true);
    return (
        <AIContext.Provider value={{ connection, open: () => setVisible(true) }}>
            {children}
            {visible && <SettingsDialog owner={owner} connection={connection} close={() => setVisible(false)}
                save={next => { setConnection(next); setVisible(false); }}/>}
        </AIContext.Provider>
    );
}
