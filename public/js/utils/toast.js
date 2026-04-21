const toast = {
    show(message, type = 'info') {
        const el = document.createElement('div');
        el.className = `toast toast-${type}`;

        const colors = {
            success: '#10b981',
            error:   '#ef4444',
            warning: '#f59e0b',
            info:    '#3b82f6',
        };

        el.textContent = message;
        el.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 12px 24px;
            background: ${colors[type] || colors.info};
            color: white;
            border-radius: 8px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            z-index: 9999;
            animation: toastIn 0.3s ease;
            font-size: 14px;
            max-width: 320px;
        `;

        document.body.appendChild(el);

        setTimeout(() => {
            el.style.animation = 'toastOut 0.3s ease';
            setTimeout(() => el.remove(), 300);
        }, 3000);
    },

    success(message) { this.show(message, 'success'); },
    error(message)   { this.show(message, 'error'); },
    warning(message) { this.show(message, 'warning'); },
    info(message)    { this.show(message, 'info'); },
};

// CSS animations
const toastStyle = document.createElement('style');
toastStyle.textContent = `
    @keyframes toastIn {
        from { transform: translateX(100%); opacity: 0; }
        to   { transform: translateX(0);    opacity: 1; }
    }
    @keyframes toastOut {
        from { transform: translateX(0);    opacity: 1; }
        to   { transform: translateX(100%); opacity: 0; }
    }
`;
document.head.appendChild(toastStyle);