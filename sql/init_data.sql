-- =============================================================
-- init_data.sql — Seed data awal untuk WMS 
-- =============================================================

-- ---- Roles ----
INSERT INTO roles (role_code, role_name, is_active) VALUES
    ('ADMIN', 'Administrator', 1),
    ('MGR',   'Manager',       1),   -- is_active = 1, bukan 2
    ('STAFF', 'Staff',         1)    -- is_active = 1, bukan 3
ON DUPLICATE KEY UPDATE 
    role_name = VALUES(role_name),
    is_active = VALUES(is_active);

-- ---- Users ----
-- Generate hash yang benar:
-- node -e "require('bcrypt').hash('admin123',10).then(console.log)"
-- node -e "require('bcrypt').hash('manager123',10).then(console.log)"
-- node -e "require('bcrypt').hash('staff123',10).then(console.log)"
-- Lalu ganti hash di bawah ini dengan hasil output

INSERT INTO users (user_name, full_name, password, role_id, is_active, must_change_password)
VALUES 
    (
        'admin',
        'System Administrator',
        '$2b$10$GANTI_DENGAN_HASH_DARI_admin123',    -- ganti hash
        (SELECT role_id FROM roles WHERE role_code = 'ADMIN'),
        1, 0
    ),
    (
        'manager',
        'Warehouse Manager',
        '$2b$10$GANTI_DENGAN_HASH_DARI_manager123',  -- ganti hash
        (SELECT role_id FROM roles WHERE role_code = 'MGR'),
        1, 0
    ),
    (
        'staff',
        'Warehouse Staff',
        '$2b$10$GANTI_DENGAN_HASH_DARI_staff123',    -- ganti hash
        (SELECT role_id FROM roles WHERE role_code = 'STAFF'),
        1, 0
    )                                                -- hapus semicolon di sini
ON DUPLICATE KEY UPDATE 
    full_name         = VALUES(full_name),
    role_id           = VALUES(role_id),
    is_active         = VALUES(is_active);

-- ---- Order Statuses ----
INSERT IGNORE INTO order_statuses (status_code, status_name) VALUES
    ('10', 'Open'),
    ('20', 'InTransit'),
    ('30', 'Receiving Started'),
    ('40', 'Receiving Verified'),
    ('50', 'Cancelled');

-- ---- Menus ----
-- menu_link diseragamkan tanpa .html agar cocok dengan hasil normalize() di frontend
INSERT INTO menus (menu_sequence, menu_name, menu_icon, menu_link, is_submenu, is_active) VALUES
    ('1', 'Dashboard',   '🏠', '/index',           0, 1),
    ('2', 'Master Data', '📁', '#',                 1, 1),
    ('3', 'Orders',      '🛒', '/pages/orders',     0, 1),
    ('4', 'Inventory',   '📦', '/pages/inventory',  0, 1),
    ('5', 'Reports',     '📊', '/pages/reports',    0, 1),
    ('9', 'Admin',       '⚙️', '#',                 1, 1)
ON DUPLICATE KEY UPDATE 
    menu_name = VALUES(menu_name),
    menu_icon = VALUES(menu_icon),
    menu_link = VALUES(menu_link);

-- ---- Submenus ----
-- submenu_link diseragamkan dengan prefix /pages/ tanpa .html
INSERT INTO submenus (menu_id, submenu_sequence, submenu_name, submenu_link, is_active)
SELECT m.menu_id, '1', 'Items',      '/pages/items',      1 FROM menus m WHERE m.menu_name = 'Master Data'
ON DUPLICATE KEY UPDATE submenu_name = VALUES(submenu_name);

INSERT INTO submenus (menu_id, submenu_sequence, submenu_name, submenu_link, is_active)
SELECT m.menu_id, '2', 'Suppliers',  '/pages/suppliers',  1 FROM menus m WHERE m.menu_name = 'Master Data'
ON DUPLICATE KEY UPDATE submenu_name = VALUES(submenu_name);

INSERT INTO submenus (menu_id, submenu_sequence, submenu_name, submenu_link, is_active)
SELECT m.menu_id, '3', 'Warehouses', '/pages/warehouses', 1 FROM menus m WHERE m.menu_name = 'Master Data'
ON DUPLICATE KEY UPDATE submenu_name = VALUES(submenu_name);

INSERT INTO submenus (menu_id, submenu_sequence, submenu_name, submenu_link, is_active)
SELECT m.menu_id, '4', 'Stores',     '/pages/stores',     1 FROM menus m WHERE m.menu_name = 'Master Data'
ON DUPLICATE KEY UPDATE submenu_name = VALUES(submenu_name);

INSERT INTO submenus (menu_id, submenu_sequence, submenu_name, submenu_link, is_active)
SELECT m.menu_id, '1', 'Users',      '/pages/users',      1 FROM menus m WHERE m.menu_name = 'Admin'
ON DUPLICATE KEY UPDATE submenu_name = VALUES(submenu_name);

-- =============================================================
-- ROLE ASSIGNMENTS
-- =============================================================

-- ---- ADMIN: akses semua menu & submenu ----
INSERT IGNORE INTO role_menus (role_id, menu_id)
SELECT r.role_id, m.menu_id 
FROM roles r, menus m 
WHERE r.role_code = 'ADMIN';

INSERT IGNORE INTO role_submenus (role_id, submenu_id)
SELECT r.role_id, s.submenu_id 
FROM roles r, submenus s 
WHERE r.role_code = 'ADMIN';

-- ---- MGR: Dashboard, Orders, Inventory, Reports, Master Data ----
INSERT IGNORE INTO role_menus (role_id, menu_id)
SELECT r.role_id, m.menu_id 
FROM roles r
JOIN menus m ON m.menu_name IN ('Dashboard', 'Orders', 'Inventory', 'Reports', 'Master Data')
WHERE r.role_code = 'MGR';

-- MGR juga dapat akses submenu Master Data (Items, Suppliers, Warehouses, Stores)
INSERT IGNORE INTO role_submenus (role_id, submenu_id)
SELECT r.role_id, s.submenu_id 
FROM roles r
JOIN submenus s ON s.submenu_name IN ('Items', 'Suppliers', 'Warehouses', 'Stores')
WHERE r.role_code = 'MGR';

-- ---- STAFF: Dashboard, Orders, Inventory saja ----
INSERT IGNORE INTO role_menus (role_id, menu_id)
SELECT r.role_id, m.menu_id 
FROM roles r
JOIN menus m ON m.menu_name IN ('Dashboard', 'Orders', 'Inventory')
WHERE r.role_code = 'STAFF';

-- STAFF tidak dapat submenu (sesuai akses minimal)
-- Jika STAFF perlu lihat Items di Inventory, tambahkan di sini:
-- INSERT IGNORE INTO role_submenus (role_id, submenu_id)
-- SELECT r.role_id, s.submenu_id 
-- FROM roles r
-- JOIN submenus s ON s.submenu_name IN ('Items')
-- WHERE r.role_code = 'STAFF';