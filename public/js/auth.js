/**
 * Auth Helper - /public/js/auth.js
 *
 * - Token disimpan di httpOnly Cookie oleh server
 * - localStorage hanya untuk cache user info (non-sensitive)
 * - Semua request pakai credentials: 'include' untuk kirim cookie otomatis
 */

const Auth = {

    // Mengambil data user yang tersimpan di localStorage
    // Dibungkus try-catch untuk menghindari error jika data tidak valid / bukan format JSON
    getUser: () => {
        try {
            return JSON.parse(localStorage.getItem('wms_user'));
        } catch {
            return null; // Kembalikan null jika data rusak atau tidak ada
        }
    },

    // Menyimpan data user ke localStorage dalam format JSON
    // Dipanggil setelah login berhasil atau sesi divalidasi ulang
    saveUser: (user) => {
        localStorage.setItem('wms_user', JSON.stringify(user));
    },

    // Menghapus semua data user dari localStorage saat logout atau sesi berakhir
    clearUser: () => {
        localStorage.removeItem('wms_user');
        // Bersihkan token lama jika ada (migrasi dari sistem lama)
        localStorage.removeItem('token');
        localStorage.removeItem('user');
    },

    // Mengecek apakah user yang sedang login memiliki salah satu role yang dicari
    // Menerima banyak argumen role sekaligus menggunakan rest parameter (...)
    hasRole: (...roles) => {
        const user = Auth.getUser();
        if (!user) return false; // Jika tidak ada data user, langsung tolak
        return roles.includes(user.role_code); // Cek apakah role user ada di daftar yang diminta
    },

    // Memvalidasi apakah sesi user masih aktif dengan menghubungi server
    // Menggunakan cookie httpOnly yang dikirim otomatis oleh browser (credentials: 'include')
    isLoggedIn: async () => {
        try {
            // Kirim request ke endpoint /api/auth/me untuk cek validitas token di cookie
            const response = await fetch('/api/auth/me', {
                method: 'GET',
                credentials: 'include',          // Sertakan cookie secara otomatis
                headers: { 'Content-Type': 'application/json' }
            });

            // Jika server menolak (401/403/dll), anggap sesi tidak valid
            if (!response.ok) {
                Auth.clearUser();
                return false;
            }

            const result = await response.json();

            // Jika server konfirmasi sesi valid, perbarui cache data user di localStorage
            if (result.success && result.data) {
                Auth.saveUser(result.data);
                return true;
            }

            // Jika response tidak sesuai format yang diharapkan, hapus data user
            Auth.clearUser();
            return false;
        } catch {
            // Jika terjadi error jaringan atau server tidak merespons, anggap tidak login
            Auth.clearUser();
            return false;
        }
    },

    // Melakukan proses logout: memberitahu server, lalu bersihkan data lokal
    logout: async () => {
        try {
            // Kirim request ke server agar cookie/token di sisi server dihapus/diinvalidasi
            await fetch('/api/auth/logout', {
                method: 'POST',
                credentials: 'include',          // Sertakan cookie agar server tahu sesi mana yang diakhiri
                headers: { 'Content-Type': 'application/json' }
            });
        } catch (e) {
            // Jika server tidak bisa dihubungi, tetap lanjutkan proses logout di sisi client
            console.error('[Auth] Logout error:', e);
        } finally {
            // Blok finally selalu dijalankan — pastikan data lokal selalu dibersihkan
            // dan user selalu diarahkan ke halaman login, apapun yang terjadi
            Auth.clearUser();
            window.location.href = '/login.html';
        }
    },

    // Menampilkan informasi user yang sedang login ke elemen-elemen HTML di halaman
    // Dipanggil setelah halaman selesai dimuat untuk mengisi sidebar/navbar
    renderUserInfo: () => {
        const user = Auth.getUser();
        if (!user) return; // Jika tidak ada data user, tidak perlu render apapun

        // Ambil elemen HTML berdasarkan ID masing-masing
        const avatarEl = document.getElementById('user-avatar');    // Elemen inisial/avatar
        const nameEl   = document.getElementById('user-full-name'); // Elemen nama lengkap
        const roleEl   = document.getElementById('user-role');      // Elemen nama role

        // Isi avatar dengan huruf pertama nama (huruf kapital), fallback ke 'U' jika nama kosong
        if (avatarEl) avatarEl.textContent = (user.full_name || user.user_name || 'U').charAt(0).toUpperCase();

        // Isi nama lengkap, fallback ke username, lalu 'User' jika keduanya kosong
        if (nameEl)   nameEl.textContent   = user.full_name || user.user_name || 'User';

        // Isi nama role, fallback ke kode role, lalu 'User' jika keduanya kosong
        if (roleEl)   roleEl.textContent   = user.role_name || user.role_code || 'User';
    }
};

// Daftarkan Auth ke objek window agar bisa diakses secara global
window.Auth = Auth;