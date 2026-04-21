const API_BASE = '/api';

const api = {
    async request(endpoint, options = {}) {
        const url = `${API_BASE}${endpoint}`;

        const config = {
            ...options,
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            }
        };

        try {
            const response = await fetch(url, config);

            // 401: session expired → redirect login
            if (response.status === 401) {
                console.warn('[API] 401 Unauthorized - redirecting to login');
                window.location.href = '/login.html';
                return null;
            }

            const contentType = response.headers.get('content-type') || '';

            // Server return HTML = middleware redirect (misal isGuest)
            if (!contentType.includes('application/json')) {
                console.warn(`[API] Non-JSON response on ${endpoint} (HTTP ${response.status})`);
                if (response.ok) return { success: true, redirected: true };
                return { success: false, message: `Server error (HTTP ${response.status})` };
            }

            const data = await response.json();

            // Error lain: return data, jangan throw
            if (!response.ok) {
                console.warn(`[API] ${response.status} on ${endpoint}:`, data.message);
                return data;
            }

            return data;

        } catch (error) {
            console.error('[API] Network error:', error);
            throw error;
        }
    },

    get(endpoint) {
        return this.request(endpoint, { method: 'GET' });
    },

    getWithParams(endpoint, params = {}) {
        const query = new URLSearchParams(
            Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
        ).toString();
        const url = query ? `${endpoint}?${query}` : endpoint;
        return this.request(url, { method: 'GET' });
    },

    post(endpoint, body) {
        return this.request(endpoint, {
            method: 'POST',
            body: JSON.stringify(body)
        });
    },

    put(endpoint, body) {
        return this.request(endpoint, {
            method: 'PUT',
            body: JSON.stringify(body)
        });
    },

    patch(endpoint, body) {
        return this.request(endpoint, {
            method: 'PATCH',
            body: JSON.stringify(body)
        });
    },

    delete(endpoint) {
        return this.request(endpoint, { method: 'DELETE' });
    }
};