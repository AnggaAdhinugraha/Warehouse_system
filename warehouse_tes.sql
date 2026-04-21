-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Apr 12, 2026 at 03:28 AM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `warehouse_tes`
--

--
-- Dumping data for table `inventory`
--

INSERT INTO `inventory` (`inventory_id`, `item_id`, `on_hand_qty`, `on_ordered_qty`, `created_at`, `last_updated_at`) VALUES
(1, 5, 30.00, 0.00, '2026-04-11 09:59:38', '2026-04-12 08:02:08'),
(7, 10, 20.00, 0.00, '2026-04-11 16:31:15', '2026-04-12 07:56:53'),
(9, 12, 30.00, 0.00, '2026-04-11 18:14:23', '2026-04-11 19:06:06'),
(11, 13, 25.00, 0.00, '2026-04-12 07:42:42', '2026-04-12 08:09:32');

--
-- Dumping data for table `items`
--

INSERT INTO `items` (`item_id`, `item_name`, `description`, `status`, `std_qty`, `min_stock`, `max_stock`, `unit_cost`, `unit_retail`, `supplier_id`, `created_at`, `created_id`, `updated_at`, `updated_id`) VALUES
(5, 'Smartwatch', 'Huawei', 'A', 12.00, 20.00, 40.00, 400000.00, 500000.00, 1, '2026-04-11 09:43:58', 3, '2026-04-11 16:14:07', 3),
(10, 'Helm', 'KYT', 'A', 2.00, 10.00, 30.00, 250000.00, 300000.00, 1, '2026-04-11 16:31:15', 3, '2026-04-11 19:05:13', 4),
(12, 'Saringan', 'Yuju', 'A', 1.00, 12.00, 30.00, 300000.00, 350000.00, 5, '2026-04-11 18:14:23', 3, '2026-04-11 18:19:20', 3),
(13, 'Ikan', 'Sarden', 'A', 5.00, 20.00, 30.00, 10000.00, 12000.00, 6, '2026-04-12 07:42:42', 3, NULL, NULL);

--
-- Dumping data for table `menus`
--

INSERT INTO `menus` (`menu_id`, `menu_sequence`, `menu_name`, `menu_icon`, `menu_link`, `is_submenu`, `is_active`) VALUES
(1, '1', 'Dashboard', 'fa fa-home', '/dashboard', 0, 1),
(2, '2', 'Master Data', 'fa fa-folder', '#', 1, 1),
(3, '3', 'Orders', 'fa fa-shopping-cart', '/orders', 0, 1),
(4, '4', 'Inventory', 'fa fa-box', '/inventory', 0, 1),
(5, '5', 'Reports', 'fa fa-chart-bar', '/reports', 0, 1),
(6, '9', 'Admin', 'fa fa-cog', '#', 1, 1),
(7, '02', 'Master Data', 'fas fa-database', '#', 0, 1);

--
-- Dumping data for table `orders`
--

INSERT INTO `orders` (`order_id`, `order_number`, `warehouse_id`, `supplier_id`, `delivery_start_date`, `delivery_end_date`, `order_status_id`, `created_id`, `approval_id`, `created_at`, `last_updated_at`, `last_updated_id`, `verified_id`, `verified_at`) VALUES
(12, '2604110003', 1, 1, '2026-04-13', '2026-04-14', 4, 4, 4, '2026-04-11 11:24:07', '2026-04-11 11:39:59', 4, 4, '2026-04-11 11:39:59'),
(14, '2604110005', 3, 1, '2026-04-25', '2026-04-27', 4, 3, 4, '2026-04-11 17:01:35', '2026-04-11 17:02:27', 3, 3, '2026-04-11 17:02:27'),
(15, '2604110006', 3, 5, '2026-04-13', '2026-04-15', 4, 3, 4, '2026-04-11 18:37:07', '2026-04-11 18:38:22', 3, 3, '2026-04-11 18:38:22');

--
-- Dumping data for table `order_details`
--

INSERT INTO `order_details` (`order_detail_id`, `order_id`, `item_id`, `qty_ordered`, `qty_received`, `qty_cancelled`, `reason_cancelled`, `created_id`, `created_at`, `updated_at`, `received_id`, `last_receive_dttm`) VALUES
(1775881447083782, 12, 5, 12.00, 12.00, NULL, NULL, 4, '2026-04-11 11:24:07', '2026-04-11 11:39:52', 4, '2026-04-11 11:39:52'),
(1775901695137513, 14, 10, 10.00, 10.00, NULL, NULL, 3, '2026-04-11 17:01:35', '2026-04-11 17:02:26', 3, '2026-04-11 17:02:26'),
(1775907427710677, 15, 10, 50.00, 50.00, NULL, NULL, 3, '2026-04-11 18:37:07', '2026-04-11 18:38:21', 3, '2026-04-11 18:38:21');

--
-- Dumping data for table `order_statuses`
--

INSERT INTO `order_statuses` (`order_status_id`, `status_code`, `status_name`) VALUES
(1, '10', 'Open'),
(2, '20', 'InTransit'),
(3, '30', 'Receiving Started'),
(4, '40', 'Receiving Verified'),
(5, '50', 'Cancelled');

--
-- Dumping data for table `roles`
--

INSERT INTO `roles` (`role_id`, `role_code`, `role_name`, `is_active`, `created_at`, `updated_at`) VALUES
(3, 'ADMIN', 'Administrator', 1, '2026-04-09 11:49:53', NULL),
(4, 'MGR', 'Manager', 1, '2026-04-09 11:49:53', NULL),
(5, 'STAFF', 'Staff', 1, '2026-04-09 11:49:53', NULL);

--
-- Dumping data for table `role_menus`
--

INSERT INTO `role_menus` (`role_menu_id`, `role_id`, `menu_id`) VALUES
(1, 3, 1),
(8, 4, 1),
(15, 5, 1),
(2, 3, 2),
(9, 4, 2),
(3, 3, 3),
(10, 4, 3),
(16, 5, 3),
(4, 3, 4),
(11, 4, 4),
(17, 5, 4),
(5, 3, 5),
(12, 4, 5),
(6, 3, 6),
(18, 3, 7),
(19, 4, 7);

--
-- Dumping data for table `role_submenus`
--

INSERT INTO `role_submenus` (`role_submenu_id`, `role_id`, `submenu_id`) VALUES
(1, 3, 1),
(2, 3, 2),
(3, 3, 3),
(4, 3, 4),
(5, 3, 5),
(8, 4, 1),
(9, 4, 2),
(10, 4, 3),
(11, 4, 4);

--
-- Dumping data for table `stores`
--

INSERT INTO `stores` (`store_id`, `store_code`, `store_name`, `email`, `phone_number`, `city`, `regency`, `address`, `status`, `created_at`, `created_id`, `updated_at`, `updated_id`) VALUES
(2, '511', 'Toko Helm', 'helm@gmail.com', '0215341652', 'Bekasi', 'Jatirasa', 'jln kenangan', 'A', '2026-04-11 13:21:14', 4, '2026-04-11 13:36:43', 4),
(3, '616', 'Toko Laptop', 'laptop@gmail.com', '021686433', 'Semarang', 'Batu', 'jln rame', 'A', '2026-04-11 13:22:04', 4, '2026-04-11 13:36:32', 4),
(4, '736', 'Toko Baju', 'baju@gmail.com', '0217672112', 'Jakarta', 'Makasar', 'jln lurus', 'A', '2026-04-11 13:22:45', 4, '2026-04-11 13:36:24', 4),
(5, '36252', 'Toko Ban', 'ban@gmail.com', '021536251', 'Bekasi', 'Jatiasih', 'jalan kali', 'A', '2026-04-12 07:45:20', 3, NULL, NULL),
(7, '16622', 'skaks', 'uruiewr', 'fsdfhsdf', 'dkjshfs', 'ruer', 'hgrue', 'A', '2026-04-12 07:55:53', 3, NULL, NULL);

--
-- Dumping data for table `submenus`
--

INSERT INTO `submenus` (`submenu_id`, `menu_id`, `submenu_sequence`, `submenu_name`, `submenu_icon`, `submenu_link`, `is_active`) VALUES
(1, 2, '1', 'Items', NULL, '/items', 1),
(2, 2, '2', 'Suppliers', NULL, '/suppliers', 1),
(3, 2, '3', 'Warehouses', NULL, '/warehouses', 1),
(4, 2, '4', 'Stores', NULL, '/stores', 1),
(5, 6, '1', 'Users', NULL, '/users', 1),
(6, 7, '01', 'Suppliers', 'fas fa-truck', '/pages/suppliers.html', 1),
(7, 7, '02', 'Stores', 'fas fa-store', '/pages/stores.html', 1),
(8, 7, '03', 'Warehouses', 'fas fa-warehouse', '/pages/warehouses.html', 1),
(9, 7, '04', 'Users', 'fas fa-users', '/pages/users.html', 1);

--
-- Dumping data for table `suppliers`
--

INSERT INTO `suppliers` (`supplier_id`, `supplier_code`, `supplier_name`, `email`, `phone_number`, `city`, `regency`, `address`, `is_active`, `created_at`, `created_id`, `updated_at`, `updated_id`) VALUES
(1, '1322', 'Akmal', 'akmal@gmail.com', '0838784622', 'Bogor', 'Indonesia', 'jln provinsi', 1, '2026-04-09 14:51:26', 3, '2026-04-11 18:39:18', 3),
(2, '6567', 'Angga', 'anggaadhinugraha06@gmail.com', '0737623718', 'Bekasi', 'Indonesia', 'Bagasasi', 1, '2026-04-09 14:52:43', 3, '2026-04-09 16:24:35', 3),
(5, '37261', 'Amar', 'amar@gmail.com', '0815251612', 'Bandung', 'cimahi', 'jln pasteur', 1, '2026-04-11 17:57:48', 3, NULL, NULL),
(6, '1413', 'Zaenal', 'zaenal@gmail.com', '08382261563', 'Purwokerto', 'Bobot sari', 'jln s.parman', 1, '2026-04-11 18:40:32', 3, NULL, NULL);

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`user_id`, `user_name`, `full_name`, `password`, `role_id`, `is_active`, `must_change_password`, `is_login`, `created_at`, `updated_at`) VALUES
(3, 'admin', 'Rahman', '$2b$10$QLyBV8C/8r3iwC48IWvb4exV3qsk5n4OdvJ1a/i/EazZMao52M8fq', 3, 1, 0, 0, '2026-04-09 11:49:53', '2026-04-12 08:27:25'),
(4, 'manager', 'Angga Adhinugraha', '$2b$10$zOvAeCirTkh3TFvwxDLJO.l.5iFK/4KHaGVBfmDgGJM7snFp.4s.C', 4, 1, 0, 0, '2026-04-09 11:49:53', '2026-04-12 08:15:24'),
(8, 'staff', 'Rayhan', '$2b$10$R0iCnhUpTpd02PkiRvcB.uA4Lcod7HmSeoZHvUEAJdk0UcoeL2606', 5, 1, 0, 0, '2026-04-11 19:07:04', '2026-04-12 08:27:52');

--
-- Dumping data for table `warehouses`
--

INSERT INTO `warehouses` (`warehouse_id`, `warehouse_code`, `warehouse_name`, `email`, `phone_number`, `city`, `regency`, `address`, `status`, `created_at`, `created_id`, `updated_at`, `updated_id`) VALUES
(1, '1626', 'Gudang 1', 'gudang@gmail.com', '081265261', 'Bekasi', 'Indonesia', 'jalan jalan', 'A', '2026-04-09 14:49:09', 3, '2026-04-09 16:24:48', 3),
(2, '6734', 'Gudang 2', 'gudang2@gmail.com', '083526531', 'Semarang', 'Indonesia', 'jalan raya', 'A', '2026-04-09 14:50:04', 3, '2026-04-09 16:33:05', 3),
(3, '1561', 'Gudang Helm', 'kyt@gmail.com', '0213753751', 'Sukaragam', 'Bekasi', 'jln rusak', 'A', '2026-04-11 13:48:27', 4, NULL, NULL),
(4, '4627', 'Gudang tepung', 'tepung@gmail.com', '0812651862', 'Tangerang', 'waw', 'jln cor', 'A', '2026-04-11 18:49:37', 4, NULL, NULL),
(6, '2656', 'dchdg', 'dshakd', '687q36', 'herjw', 'fuehfuie', 'dagdh', 'A', '2026-04-12 07:51:12', 3, NULL, NULL);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
