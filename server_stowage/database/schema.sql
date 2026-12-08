
/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
DROP TABLE IF EXISTS `containers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `containers` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `stowage_plan_id` bigint unsigned NOT NULL,
  `container_no` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `size_ft` tinyint unsigned NOT NULL,
  `container_type` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DC',
  `seal_no` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `weight_ton` decimal(10,3) DEFAULT NULL,
  `loading_port` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `destination_port` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `remarks` text COLLATE utf8mb4_unicode_ci,
  `source` enum('MANUAL','IMPORT','LEGACY') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'MANUAL',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_plan_container_no` (`stowage_plan_id`,`container_no`),
  KEY `idx_container_plan` (`stowage_plan_id`),
  CONSTRAINT `chk_size` CHECK ((`size_ft` in (20,21,40)))
) ENGINE=InnoDB AUTO_INCREMENT=559 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `migrations` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `migration` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `batch` int NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

-- Tandai migrasi yang sudah diwakili oleh schema ini agar `artisan migrate`
-- tidak mencoba membuat ulang tabel domain pada volume MySQL yang baru.
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES
  (1, '2026_11_27_010000_allow_21ft_in_containers_check', 1),
  (2, '2026_12_01_094732_add_application_code_to_stowage_plans_table', 2),
  (3, '2026_11_26_000000_create_stowage_domain_tables', 3),
  (4, '2026_12_02_000000_scope_containers_to_stowage_plans', 4);

DROP TABLE IF EXISTS `ships`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ships` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ship_name_code` (`name`,`code`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `stowage_plans`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stowage_plans` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `voyage_id` bigint unsigned NOT NULL,
  `application_code` varchar(3) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'LPC',
  `plan_name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Main Plan',
  `version_no` int unsigned NOT NULL DEFAULT '1',
  `status` enum('DRAFT','PUBLISHED','ARCHIVED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_stowage_plans_voyage_id` (`voyage_id`),
  UNIQUE KEY `uq_plan_version` (`application_code`,`voyage_id`,`plan_name`,`version_no`),
  CONSTRAINT `fk_plan_voyage` FOREIGN KEY (`voyage_id`) REFERENCES `voyages` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
ALTER TABLE `containers`
  ADD CONSTRAINT `fk_container_plan` FOREIGN KEY (`stowage_plan_id`) REFERENCES `stowage_plans` (`id`) ON DELETE CASCADE;
DROP TABLE IF EXISTS `stowage_positions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stowage_positions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `stowage_plan_id` bigint unsigned NOT NULL,
  `container_id` bigint unsigned NOT NULL,
  `bay` smallint unsigned NOT NULL,
  `slot` tinyint unsigned NOT NULL,
  `cell_no` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `row_no` tinyint unsigned NOT NULL,
  `tier` tinyint unsigned NOT NULL,
  `dir40` enum('forward','backward') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mov` tinyint unsigned NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_plan_cell` (`stowage_plan_id`,`bay`,`slot`),
  UNIQUE KEY `uq_plan_container` (`stowage_plan_id`,`container_id`),
  KEY `fk_pos_container` (`container_id`),
  KEY `idx_bay_tier` (`stowage_plan_id`,`bay`,`tier`),
  CONSTRAINT `fk_pos_container` FOREIGN KEY (`container_id`) REFERENCES `containers` (`id`),
  CONSTRAINT `fk_pos_plan` FOREIGN KEY (`stowage_plan_id`) REFERENCES `stowage_plans` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=14958 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `stowage_snapshots`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stowage_snapshots` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `stowage_plan_id` bigint unsigned NOT NULL,
  `snapshot_no` int unsigned NOT NULL,
  `payload` json NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_snapshot` (`stowage_plan_id`,`snapshot_no`),
  CONSTRAINT `fk_snapshot_plan` FOREIGN KEY (`stowage_plan_id`) REFERENCES `stowage_plans` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=385 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `voyages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `voyages` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `ship_id` bigint unsigned NOT NULL,
  `voyage_no` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `stowage_date` date DEFAULT NULL,
  `loading_port` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `destination_port` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('DRAFT','ACTIVE','CLOSED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ship_voyage` (`ship_id`,`voyage_no`),
  CONSTRAINT `fk_voyage_ship` FOREIGN KEY (`ship_id`) REFERENCES `ships` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

