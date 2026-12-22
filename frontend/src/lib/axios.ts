import axios from 'axios';
import { apiUrl, supabase } from './supabase';

const api = axios.create({
    baseURL: apiUrl,
    headers: { 'Content-Type': 'application/json' },
});

// Automatically inject the Supabase JWT into every request
api.interceptors.request.use(async (config) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) {
        config.headers.Authorization = `Bearer ${session.access_token}`;
    }
    return config;
});

api.interceptors.response.use(
    (res) => {
        if (res.headers['content-type']?.includes('text/html')) {
            throw new Error('Expected API data. Check VITE_API_URL.');
        }
        return res;
    },
    async (error) => {
        if (error.response?.status === 401) {
            await supabase.auth.signOut({ scope: 'local' });
        }
        return Promise.reject(error);
    }
);

export default api;
