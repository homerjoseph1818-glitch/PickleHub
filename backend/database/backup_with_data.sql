-- MySQL dump 10.13  Distrib 8.0.45, for Win64 (x86_64)
--
-- Host: localhost    Database: picklehub
-- ------------------------------------------------------
-- Server version	8.0.45

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `activity_logs`
--

DROP TABLE IF EXISTS `activity_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `activity_logs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `admin_id` int DEFAULT NULL,
  `user_role` varchar(20) DEFAULT NULL,
  `action` varchar(100) NOT NULL,
  `module` varchar(40) NOT NULL DEFAULT 'Unclassified',
  `action_type` varchar(20) NOT NULL DEFAULT 'update',
  `description` text,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `ip_address` varchar(64) DEFAULT NULL,
  `previous_value` text,
  `new_value` text,
  PRIMARY KEY (`id`),
  KEY `idx_logs_created` (`created_at`),
  KEY `idx_logs_user` (`admin_id`,`created_at`),
  KEY `idx_logs_module` (`module`),
  CONSTRAINT `activity_logs_ibfk_1` FOREIGN KEY (`admin_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=60 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `activity_logs`
--

LOCK TABLES `activity_logs` WRITE;
/*!40000 ALTER TABLE `activity_logs` DISABLE KEYS */;
INSERT INTO `activity_logs` VALUES (1,1,'super_admin','Court deleted','Court Management','delete','Deleted court \"Court 6\" (ID 9)','2026-11-24 07:37:29','::1','{\"name\":\"Court 6\",\"hourly_rate\":600}',NULL),(2,1,'super_admin','Court added','Court Management','create','Added court \"Court 6\" (ID 10)','2026-11-24 07:38:17','::1',NULL,'{\"name\":\"Court 6\",\"category\":\"Indoor\",\"hourly_rate\":600,\"peak_hourly_rate\":700,\"status\":\"maintenance\"}'),(3,1,'super_admin','Rental added','Pricing and Promo Management','create','Added rental item \"Wrist Band\" (ID 3)','2026-11-24 07:39:02','::1',NULL,NULL),(4,1,'super_admin','Payment method updated','System Settings','update','Updated payment method \"GCash\" (gcash)','2026-11-24 07:39:44','::1','{\"label\":\"GCash\",\"is_active\":true}','{\"label\":\"GCash\",\"is_active\":true}'),(5,1,'super_admin','Payment method updated','System Settings','update','Updated payment method \"GCash\" (gcash)','2026-11-24 07:39:48','::1','{\"label\":\"GCash\",\"is_active\":true}','{\"label\":\"GCash\",\"is_active\":true}'),(6,1,'super_admin','User logged out','Authentication','logout','Logged out','2026-11-24 07:40:12','::1',NULL,NULL),(7,11,'customer','Account created','Authentication','create','New customer account: Homer','2026-11-24 07:40:41','::1',NULL,NULL),(8,12,'customer','Account created','Authentication','create','New customer account: jeff','2026-11-24 07:41:08','::1',NULL,NULL),(9,12,'customer','User logged in','Authentication','login','jeff logged in','2026-11-24 07:41:19','::1',NULL,NULL),(10,11,'customer','User logged in','Authentication','login','Homer logged in','2026-11-24 07:41:30','::1',NULL,NULL),(11,11,'customer','Booking created','Booking Management','create','Booked PH-20261124-8R4VU on 2026-11-24 (Court 1 (Matte Court): 4:00 PM-6:00 PM, Court 2 (Hard Court): 4:00 PM-6:00 PM)','2026-11-24 07:43:46','::1',NULL,'{\"reference_no\":\"PH-20261124-8R4VU\",\"total\":3200,\"payment_method\":\"gcash\"}'),(12,1,'super_admin','Booking approved','Booking Management','approve','PH-20261124-8R4VU approved','2026-11-24 07:44:48','::1','{\"status\":\"pending\"}','{\"status\":\"approved\"}'),(13,1,'super_admin','Payment receipt reviewed','Booking Management','update','PH-20261124-8R4VU: payment verified','2026-11-24 07:44:48','::1','{\"payment_status\":\"pending\"}','{\"payment_status\":\"verified\"}'),(14,11,'customer','Booking created','Booking Management','create','Booked PH-20261124-MWSNW on 2026-11-29 (Court 2 (Hard Court): 12:00 PM-5:00 PM, Court 3 (MatteCourt): 12:00 PM-5:00 PM)','2026-11-24 07:46:45','::1',NULL,'{\"reference_no\":\"PH-20261124-MWSNW\",\"total\":6930,\"payment_method\":\"maya\"}'),(15,1,'super_admin','Booking approved','Booking Management','approve','PH-20261124-MWSNW approved','2026-11-24 07:47:08','::1','{\"status\":\"pending\"}','{\"status\":\"approved\"}'),(16,1,'super_admin','Payment receipt reviewed','Booking Management','update','PH-20261124-MWSNW: payment verified','2026-11-24 07:47:08','::1','{\"payment_status\":\"pending\"}','{\"payment_status\":\"verified\"}'),(17,1,'super_admin','Payment method created','System Settings','update','Added payment method \"MariBank\" (maribank)','2026-11-24 07:50:07','::1',NULL,'{\"id\":5,\"code\":\"maribank\",\"label\":\"MariBank\",\"requires_receipt\":true}'),(18,12,'customer','Booking created','Booking Management','create','Booked PH-20261124-YR509 on 2026-11-24 (Court 2 (Hard Court): 6:00 PM-8:00 PM)','2026-11-24 07:51:20','::1',NULL,'{\"reference_no\":\"PH-20261124-YR509\",\"total\":1500,\"payment_method\":\"maribank\"}'),(19,1,'super_admin','Booking approved','Booking Management','approve','PH-20261124-YR509 approved','2026-11-24 07:51:35','::1','{\"status\":\"pending\"}','{\"status\":\"approved\"}'),(20,11,'customer','Reschedule requested','System Settings','update','Customer requested reschedule for PH-20261124-MWSNW to 2026-11-30 (Court 2 (Hard Court) 12:00-17:00, Court 3 (MatteCourt) 12:00-17:00)','2026-11-24 08:00:07','::1',NULL,NULL),(21,1,'super_admin','Reschedule approved','System Settings','update','Approved reschedule for PH-20261124-MWSNW -> 2026-11-30 (Court 2 (Hard Court) 12:00-17:00, Court 3 (MatteCourt) 12:00-17:00)','2026-11-24 08:00:35','::1','{\"court_id\":2,\"date\":\"2026-11-29\",\"time\":\"12:00-17:00\"}','{\"court_id\":2,\"date\":\"2026-11-30\",\"slots\":[{\"court_id\":2,\"start\":\"12:00\",\"end\":\"17:00\",\"court_name\":\"Court 2 (Hard Court)\"},{\"court_id\":3,\"start\":\"12:00\",\"end\":\"17:00\",\"court_name\":\"Court 3 (MatteCourt)\"}]}'),(22,1,'super_admin','Slot blocked','Schedule Management','create','Blocked \"Court 1 (Matte Court)\" 2027-01-01 (all day)','2026-11-24 08:05:55','::1',NULL,NULL),(23,1,'super_admin','Slot unblocked','Schedule Management','delete','Removed blocked slot ID 11','2026-11-24 08:06:24','::1',NULL,NULL),(24,11,'customer','Booking created','Booking Management','create','Booked PH-20261124-6DHJ1 on 2026-11-26 (Court 1 (Matte Court): 2:00 PM-4:00 PM, Court 2 (Hard Court): 2:00 PM-6:00 PM, Court 3 (MatteCourt): 2:00 PM-6:00 PM)','2026-11-24 08:17:59','::1',NULL,'{\"reference_no\":\"PH-20261124-6DHJ1\",\"total\":7790,\"payment_method\":\"gcash\"}'),(25,11,'customer','Booking created','Booking Management','create','Booked PH-20261124-BMGO8 on 2026-12-05 (Court 3 (MatteCourt): 9:00 AM-2:00 PM)','2026-11-24 08:18:31','::1',NULL,'{\"reference_no\":\"PH-20261124-BMGO8\",\"total\":3550,\"payment_method\":\"maribank\"}'),(26,1,'super_admin','Booking approved','Booking Management','approve','PH-20261124-BMGO8 approved','2026-11-24 08:18:45','::1','{\"status\":\"pending\"}','{\"status\":\"approved\"}'),(27,1,'super_admin','Payment receipt reviewed','Booking Management','update','PH-20261124-BMGO8: payment verified','2026-11-24 08:18:45','::1','{\"payment_status\":\"pending\"}','{\"payment_status\":\"verified\"}'),(28,1,'super_admin','Booking approved','Booking Management','approve','PH-20261124-6DHJ1 approved','2026-11-24 08:18:50','::1','{\"status\":\"pending\"}','{\"status\":\"approved\"}'),(29,1,'super_admin','Payment receipt reviewed','Booking Management','update','PH-20261124-6DHJ1: payment verified','2026-11-24 08:18:50','::1','{\"payment_status\":\"pending\"}','{\"payment_status\":\"verified\"}'),(30,1,'super_admin','Payment method updated','System Settings','update','Updated payment method \"Maya\" (maya)','2026-11-24 08:19:33','::1','{\"label\":\"Maya\",\"is_active\":true}','{\"label\":\"Maya\",\"is_active\":true}'),(31,1,'super_admin','Admin schedule adjustment','System Settings','update','Directly moved PH-20261124-8R4VU from Court 1 (Matte Court) (2026-11-24 16:00-18:00) to Court 1 (Matte Court) (2026-11-25 16:00-18:00): Req of Customer','2026-11-24 08:58:52','::1','{\"court_id\":1,\"date\":\"2026-11-24\",\"time\":\"16:00-18:00\"}','{\"court_id\":1,\"date\":\"2026-11-25\",\"time\":\"16:00-18:00\"}'),(32,11,'customer','Booking created','Booking Management','create','Booked PH-20261124-N6AO3 on 2026-11-24 (Court 1 (Matte Court): 6:00 PM-8:00 PM)','2026-11-24 09:01:06','::1',NULL,'{\"reference_no\":\"PH-20261124-N6AO3\",\"total\":1600,\"payment_method\":\"maribank\"}'),(33,1,'super_admin','Booking approved','Booking Management','approve','PH-20261124-N6AO3 approved','2026-11-24 09:01:18','::1','{\"status\":\"pending\"}','{\"status\":\"approved\"}'),(34,1,'super_admin','Payment receipt reviewed','Booking Management','update','PH-20261124-N6AO3: payment verified','2026-11-24 09:01:18','::1','{\"payment_status\":\"pending\"}','{\"payment_status\":\"verified\"}'),(35,1,'super_admin','Payment method updated','System Settings','update','Updated payment method \"Cash\" (cash)','2026-11-24 09:03:52','::1','{\"label\":\"Cash\",\"is_active\":false}','{\"label\":\"Cash\",\"is_active\":true}'),(36,1,'super_admin','Payment method updated','System Settings','update','Updated payment method \"Cash\" (cash)','2026-11-24 09:03:59','::1','{\"label\":\"Cash\",\"is_active\":true}','{\"label\":\"Cash\",\"is_active\":false}'),(37,13,'admin','Admin registration submitted','Admin Management','create','Phin requested admin access','2026-11-24 09:07:54','::1',NULL,NULL),(38,13,'admin','Failed login attempt','Authentication','login','Failed login for \"tempestblack481@gmail.com\": account pending approval','2026-11-24 09:08:07','::1',NULL,NULL),(39,1,'super_admin','Admin approved','Admin Management','approve','approved admin account \"Phin\" (ID 13)','2026-11-24 09:08:20','::1','{\"status\":\"pending\"}','{\"status\":\"active\"}'),(40,13,'admin','User logged in','Authentication','login','Phin logged in','2026-11-24 09:08:32','::1',NULL,NULL),(41,13,'admin','Booking & policy rules updated','System Settings','update','Updated booking/reschedule rules (deadline: 24h before play, max reschedules:1)','2026-11-24 09:11:56','::1','{\"reschedule_deadline_hours\":12}','{\"reschedule_deadline_hours\":24}'),(42,13,'admin','Rental deleted','Pricing and Promo Management','delete','Deleted rental item \"Wrist Band\" (ID 3)','2026-11-24 09:13:57','::1',NULL,NULL),(43,13,'admin','Promo deleted','Pricing and Promo Management','delete','Deleted promo \"OPENING PROMOO!!!\" (ID 1)','2026-11-24 09:14:12','::1',NULL,NULL),(44,13,'admin','Promo deleted','Pricing and Promo Management','delete','Deleted promo \"25 Promo\" (ID 2)','2026-11-24 09:14:14','::1',NULL,NULL),(45,13,'admin','Promo added','Pricing and Promo Management','create','Added promo \"OPENING!!!\" (ID 3)','2026-11-24 09:15:38','::1',NULL,NULL),(46,1,'super_admin','Booking & policy rules updated','System Settings','update','Updated booking/reschedule rules (customer reschedule: disabled, deadline: 24h before play, max reschedules:1)','2026-11-24 10:07:12','::1','{\"reschedule_enabled\":true}','{\"reschedule_enabled\":false}'),(47,1,'super_admin','Booking & policy rules updated','System Settings','update','Updated booking/reschedule rules (customer reschedule: enabled, deadline: 24h before play, max reschedules:1)','2026-11-24 10:15:20','::1','{\"reschedule_enabled\":false}','{\"reschedule_enabled\":true}'),(48,1,'super_admin','User logged in','Authentication','login','Default Admin | Homer logged in','2026-11-27 10:22:13','::1',NULL,NULL),(49,1,'super_admin','Equipment released','System Settings','update','Released 1 × Paddle for booking PH-20261124-8R4VU','2026-11-27 10:22:58','::1',NULL,NULL),(50,1,'super_admin','Equipment return verified','System Settings','update','Verified return for PH-20261124-8R4VU: Paddle (1 good)','2026-11-27 10:23:00','::1',NULL,NULL),(51,1,'super_admin','Booking completed','Booking Management','update','PH-20261124-8R4VU completed','2026-11-27 10:23:05','::1','{\"status\":\"approved\"}','{\"status\":\"completed\"}'),(52,1,'super_admin','Booking completed','Booking Management','update','PH-20261124-YR509 completed','2026-11-27 10:23:13','::1','{\"status\":\"approved\"}','{\"status\":\"completed\"}'),(53,1,'super_admin','Equipment released','System Settings','update','Released 4 × Paddle for booking PH-20261124-6DHJ1','2026-11-27 10:23:29','::1',NULL,NULL),(54,1,'super_admin','Equipment return verified','System Settings','update','Verified return for PH-20261124-6DHJ1: Paddle (4 good)','2026-11-27 10:23:31','::1',NULL,NULL),(55,1,'super_admin','Equipment released','System Settings','update','Released 4 × Ball for booking PH-20261124-6DHJ1','2026-11-27 10:23:33','::1',NULL,NULL),(56,1,'super_admin','Equipment return verified','System Settings','update','Verified return for PH-20261124-6DHJ1: Ball (4 good)','2026-11-27 10:23:35','::1',NULL,NULL),(57,1,'super_admin','Booking completed','Booking Management','update','PH-20261124-6DHJ1 completed','2026-11-27 10:23:38','::1','{\"status\":\"approved\"}','{\"status\":\"completed\"}'),(58,1,'super_admin','Booking completed','Booking Management','update','PH-20261124-N6AO3 completed','2026-11-27 10:24:02','::1','{\"status\":\"approved\"}','{\"status\":\"completed\"}'),(59,12,'customer','User logged in','Authentication','login','jeff logged in','2026-11-27 10:26:10','::1',NULL,NULL);
/*!40000 ALTER TABLE `activity_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `blocked_slots`
--

DROP TABLE IF EXISTS `blocked_slots`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `blocked_slots` (
  `id` int NOT NULL AUTO_INCREMENT,
  `court_id` int NOT NULL,
  `block_date` date NOT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `reason` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `court_id` (`court_id`),
  CONSTRAINT `blocked_slots_ibfk_1` FOREIGN KEY (`court_id`) REFERENCES `courts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `blocked_slots`
--

LOCK TABLES `blocked_slots` WRITE;
/*!40000 ALTER TABLE `blocked_slots` DISABLE KEYS */;
INSERT INTO `blocked_slots` VALUES (1,1,'2026-12-24','14:00:00','23:59:00','Christmas'),(2,1,'2026-12-25','14:00:00','23:59:00','Christmas'),(3,2,'2026-12-24','14:00:00','23:59:00','Christmas'),(4,2,'2026-12-25','14:00:00','23:59:00','Christmas'),(5,3,'2026-12-24','14:00:00','23:59:00','Christmas'),(6,3,'2026-12-25','14:00:00','23:59:00','Christmas'),(7,4,'2026-12-24','14:00:00','23:59:00','Christmas'),(8,4,'2026-12-25','14:00:00','23:59:00','Christmas'),(9,5,'2026-12-24','14:00:00','23:59:00','Christmas'),(10,5,'2026-12-25','14:00:00','23:59:00','Christmas');
/*!40000 ALTER TABLE `blocked_slots` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `booking_rentals`
--

DROP TABLE IF EXISTS `booking_rentals`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `booking_rentals` (
  `id` int NOT NULL AUTO_INCREMENT,
  `booking_id` int NOT NULL,
  `rental_item_id` int NOT NULL,
  `item_name` varchar(100) NOT NULL,
  `quantity` int NOT NULL,
  `unit_price` decimal(10,2) NOT NULL,
  `pricing_type` enum('per_booking','per_hour') NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `borrow_status` enum('not_issued','borrowed','returned','partial','damaged','missing') NOT NULL DEFAULT 'not_issued',
  `released_at` datetime DEFAULT NULL,
  `released_by` int DEFAULT NULL,
  `returned_quantity` int NOT NULL DEFAULT '0',
  `return_condition` enum('good','damaged','missing') DEFAULT NULL,
  `returned_at` datetime DEFAULT NULL,
  `verified_by` int DEFAULT NULL,
  `return_note` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `booking_id` (`booking_id`),
  KEY `rental_item_id` (`rental_item_id`),
  CONSTRAINT `booking_rentals_ibfk_1` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `booking_rentals_ibfk_2` FOREIGN KEY (`rental_item_id`) REFERENCES `rental_items` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `booking_rentals`
--

LOCK TABLES `booking_rentals` WRITE;
/*!40000 ALTER TABLE `booking_rentals` DISABLE KEYS */;
INSERT INTO `booking_rentals` VALUES (1,1,1,'Paddle',1,100.00,'per_booking',100.00,'returned','2026-11-27 18:22:58',1,1,'good','2026-11-27 18:23:00',1,'1 good'),(2,2,1,'Paddle',4,100.00,'per_booking',400.00,'not_issued',NULL,NULL,0,NULL,NULL,NULL,NULL),(3,2,2,'Ball',4,50.00,'per_booking',200.00,'not_issued',NULL,NULL,0,NULL,NULL,NULL,NULL),(4,4,1,'Paddle',4,100.00,'per_booking',400.00,'returned','2026-11-27 18:23:29',1,4,'good','2026-11-27 18:23:31',1,'4 good'),(5,4,2,'Ball',4,50.00,'per_booking',200.00,'returned','2026-11-27 18:23:33',1,4,'good','2026-11-27 18:23:35',1,'4 good'),(6,5,1,'Paddle',2,100.00,'per_booking',200.00,'not_issued',NULL,NULL,0,NULL,NULL,NULL,NULL),(7,5,2,'Ball',2,50.00,'per_booking',100.00,'not_issued',NULL,NULL,0,NULL,NULL,NULL,NULL);
/*!40000 ALTER TABLE `booking_rentals` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `booking_reschedules`
--

DROP TABLE IF EXISTS `booking_reschedules`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `booking_reschedules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `booking_id` int NOT NULL,
  `initiated_by` enum('customer','admin') NOT NULL DEFAULT 'customer',
  `old_court_id` int NOT NULL,
  `old_booking_date` date NOT NULL,
  `old_start_time` time NOT NULL,
  `old_end_time` time NOT NULL,
  `old_slots_json` json DEFAULT NULL,
  `new_court_id` int NOT NULL,
  `new_booking_date` date NOT NULL,
  `new_start_time` time NOT NULL,
  `new_end_time` time NOT NULL,
  `new_slots_json` json DEFAULT NULL,
  `reason` varchar(255) NOT NULL,
  `status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `admin_note` varchar(255) DEFAULT NULL,
  `reviewed_by` int DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `booking_id` (`booking_id`),
  CONSTRAINT `booking_reschedules_ibfk_1` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `booking_reschedules`
--

LOCK TABLES `booking_reschedules` WRITE;
/*!40000 ALTER TABLE `booking_reschedules` DISABLE KEYS */;
INSERT INTO `booking_reschedules` VALUES (1,2,'customer',2,'2026-11-29','12:00:00','17:00:00','[{\"end\": \"17:00\", \"start\": \"12:00\", \"court_id\": 2, \"court_name\": \"Court 2 (Hard Court)\"}, {\"end\": \"17:00\", \"start\": \"12:00\", \"court_id\": 3, \"court_name\": \"Court 3 (MatteCourt)\"}]',2,'2026-11-30','12:00:00','17:00:00','[{\"end\": \"17:00\", \"start\": \"12:00\", \"court_id\": 2, \"court_name\": \"Court 2 (Hard Court)\"}, {\"end\": \"17:00\", \"start\": \"12:00\", \"court_id\": 3, \"court_name\": \"Court 3 (MatteCourt)\"}]','Work','approved',NULL,1,'2026-11-24 16:00:35','2026-11-24 16:00:07'),(2,1,'admin',1,'2026-11-24','16:00:00','18:00:00',NULL,1,'2026-11-25','16:00:00','18:00:00',NULL,'Req of Customer','approved','Directly adjusted by admin: Req of Customer',1,'2026-11-24 16:58:52','2026-11-24 16:58:52');
/*!40000 ALTER TABLE `booking_reschedules` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `booking_slots`
--

DROP TABLE IF EXISTS `booking_slots`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `booking_slots` (
  `id` int NOT NULL AUTO_INCREMENT,
  `booking_id` int NOT NULL,
  `court_id` int NOT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `rate_amount` decimal(10,2) NOT NULL DEFAULT '0.00',
  PRIMARY KEY (`id`),
  KEY `idx_booking_slots_booking` (`booking_id`),
  KEY `idx_booking_slots_court_time` (`court_id`,`start_time`,`end_time`),
  CONSTRAINT `fk_booking_slots_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_booking_slots_court` FOREIGN KEY (`court_id`) REFERENCES `courts` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=25 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `booking_slots`
--

LOCK TABLES `booking_slots` WRITE;
/*!40000 ALTER TABLE `booking_slots` DISABLE KEYS */;
INSERT INTO `booking_slots` VALUES (3,1,1,'16:00:00','18:00:00',1600.00),(4,1,2,'16:00:00','18:00:00',1500.00),(10,3,2,'18:00:00','20:00:00',1500.00),(11,2,2,'12:00:00','17:00:00',0.00),(12,2,3,'12:00:00','17:00:00',0.00),(16,4,1,'14:00:00','16:00:00',1600.00),(17,4,2,'14:00:00','18:00:00',3000.00),(18,4,3,'14:00:00','18:00:00',3000.00),(20,5,3,'09:00:00','14:00:00',3250.00),(22,6,1,'18:00:00','20:00:00',1600.00);
/*!40000 ALTER TABLE `booking_slots` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `bookings`
--

DROP TABLE IF EXISTS `bookings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bookings` (
  `id` int NOT NULL AUTO_INCREMENT,
  `reference_no` varchar(30) NOT NULL,
  `user_id` int NOT NULL,
  `court_id` int NOT NULL,
  `promo_id` int DEFAULT NULL,
  `booking_date` date NOT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `total_amount` decimal(10,2) NOT NULL,
  `discount_amount` decimal(10,2) NOT NULL DEFAULT '0.00',
  `payment_method` varchar(50) NOT NULL DEFAULT 'gcash',
  `payment_receipt` varchar(255) DEFAULT NULL,
  `payment_status` enum('unpaid','pending','verified','rejected') NOT NULL DEFAULT 'pending',
  `status` enum('locked','pending','approved','completed','rejected','cancelled') NOT NULL DEFAULT 'pending',
  `reschedule_count` int NOT NULL DEFAULT '0',
  `policy_accepted_at` datetime DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `admin_adjusted_at` datetime DEFAULT NULL,
  `cancelled_at` datetime DEFAULT NULL,
  `cancelled_by` enum('customer','admin') DEFAULT NULL,
  `locked_until` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `admin_note` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `reference_no` (`reference_no`),
  KEY `user_id` (`user_id`),
  KEY `promo_id` (`promo_id`),
  KEY `idx_court_date_status` (`court_id`,`booking_date`,`status`,`locked_until`),
  CONSTRAINT `bookings_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `bookings_ibfk_2` FOREIGN KEY (`court_id`) REFERENCES `courts` (`id`),
  CONSTRAINT `bookings_ibfk_3` FOREIGN KEY (`promo_id`) REFERENCES `promos` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bookings`
--

LOCK TABLES `bookings` WRITE;
/*!40000 ALTER TABLE `bookings` DISABLE KEYS */;
INSERT INTO `bookings` VALUES (1,'PH-20261124-8R4VU',11,1,NULL,'2026-11-25','16:00:00','18:00:00',3200.00,0.00,'gcash','1795506226610-359856.jpg','verified','completed',0,'2026-11-24 15:43:46','2026-11-24 15:44:48','2026-11-24 16:58:52',NULL,NULL,NULL,'2026-11-24 07:43:46',NULL),(2,'PH-20261124-MWSNW',11,2,NULL,'2026-11-30','12:00:00','17:00:00',6930.00,770.00,'maya','1795506405807-844290.jpg','verified','approved',1,'2026-11-24 15:46:45','2026-11-24 15:47:08',NULL,NULL,NULL,NULL,'2026-11-24 07:46:45',NULL),(3,'PH-20261124-YR509',12,2,NULL,'2026-11-24','18:00:00','20:00:00',1500.00,0.00,'maribank','1795506680328-355455.jpg','verified','completed',0,'2026-11-24 15:51:20','2026-11-24 15:51:35',NULL,NULL,NULL,NULL,'2026-11-24 07:51:20',NULL),(4,'PH-20261124-6DHJ1',11,1,NULL,'2026-11-26','14:00:00','18:00:00',7790.00,410.00,'gcash','1795508279059-857380.jpg','verified','completed',0,'2026-11-24 16:17:59','2026-11-24 16:18:50',NULL,NULL,NULL,NULL,'2026-11-24 08:17:59',NULL),(5,'PH-20261124-BMGO8',11,3,NULL,'2026-12-05','09:00:00','14:00:00',3550.00,0.00,'maribank','1795508311534-134152.jpg','verified','approved',0,'2026-11-24 16:18:31','2026-11-24 16:18:45',NULL,NULL,NULL,NULL,'2026-11-24 08:18:31',NULL),(6,'PH-20261124-N6AO3',11,1,NULL,'2026-11-24','18:00:00','20:00:00',1600.00,0.00,'maribank','1795510866208-153711.jpg','verified','completed',0,'2026-11-24 17:01:06','2026-11-24 17:01:18',NULL,NULL,NULL,NULL,'2026-11-24 09:01:06',NULL);
/*!40000 ALTER TABLE `bookings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `courts`
--

DROP TABLE IF EXISTS `courts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `courts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `description` text,
  `category` varchar(50) DEFAULT NULL,
  `amenities` varchar(255) DEFAULT NULL,
  `image` varchar(255) DEFAULT NULL,
  `hourly_rate` decimal(10,2) NOT NULL,
  `peak_hourly_rate` decimal(10,2) DEFAULT NULL,
  `peak_start_time` time DEFAULT NULL,
  `peak_end_time` time DEFAULT NULL,
  `peak_days` varchar(20) NOT NULL DEFAULT '0,1,2,3,4,5,6',
  `status` enum('available','unavailable','maintenance') NOT NULL DEFAULT 'available',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `courts`
--

LOCK TABLES `courts` WRITE;
/*!40000 ALTER TABLE `courts` DISABLE KEYS */;
INSERT INTO `courts` VALUES (1,'Court 1 (Matte Court)','A smooth, non-glare surface designed for comfortable play, providing reliable grip and controlled movement.','Indoor','Water Station, Pickle Camera, Air-conditioned Restroom & Shower','1795069750930-583673.webp',700.00,800.00,'14:00:00','20:00:00','0,1,2,3,4,5,6','available','2026-11-19 06:29:10'),(2,'Court 2 (Hard Court)','Hard Court\r\nA durable, firm playing surface that offers consistent ball bounce and a fast-paced playing experience.','Indoor','Water Station, Pickle Camera, Air-conditioned Restroom & Shower','1795069792410-174217.jpeg',650.00,750.00,'14:00:00','20:00:00','0,1,2,3,4,5,6','available','2026-11-19 06:29:52'),(3,'Court 3 (MatteCourt)','A smooth, non-glare surface designed for comfortable play, providing reliable grip and controlled','Outdoor','Water Station, Pickle Camera, Air-conditioned Restroom & Shower','1795069829315-499216.jpg',650.00,750.00,'14:00:00','20:00:00','0,1,2,3,4,5,6','available','2026-11-19 06:30:29'),(4,'Court 4 (Pink MatteCourt)','A smooth, non-glare surface designed for comfortable play, providing reliable grip and controlled movement.','Indoor','Water Station, Pickle Camera, Air-conditioned Restroom & Shower','1795070584670-897869.jpg',800.00,900.00,'14:00:00','20:00:00','0,1,2,3,4,5,6','available','2026-11-19 06:43:04'),(5,'Court 5 (Hard Court','A durable, firm playing surface that offers consistent ball bounce and a fast-paced playing experience.','Outdoor','Water Station, Pickle Camera, Air-conditioned Restroom & Shower','1795070671086-299909.png',700.00,800.00,'14:00:00','20:00:00','0,1,2,3,4,5,6','available','2026-11-19 06:44:31'),(10,'Court 6','fsdfsfds','Indoor','Water Station, Pickle Camera, Air-conditioned Restroom & Shower','1795505897664-859289.jpeg',600.00,700.00,'14:00:00','22:00:00','0,1,2,3,4,5,6','maintenance','2026-11-24 07:38:17');
/*!40000 ALTER TABLE `courts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payment_methods`
--

DROP TABLE IF EXISTS `payment_methods`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_methods` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(40) NOT NULL,
  `label` varchar(80) NOT NULL,
  `account_name` varchar(120) DEFAULT NULL,
  `account_number` varchar(120) DEFAULT NULL,
  `instructions` text,
  `qr_image` varchar(255) DEFAULT NULL,
  `requires_receipt` tinyint(1) NOT NULL DEFAULT '1',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `sort_order` int NOT NULL DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payment_methods`
--

LOCK TABLES `payment_methods` WRITE;
/*!40000 ALTER TABLE `payment_methods` DISABLE KEYS */;
INSERT INTO `payment_methods` VALUES (1,'gcash','GCash','Homer Joseph Bautista','09560638423',NULL,'1795495025764-970327.jpg',1,1,1,'2026-11-24 03:52:16'),(2,'maya','Maya','Homer Joseph Bautista','09560638423',NULL,'1795495064422-956594.jpg',1,1,2,'2026-11-24 03:52:16'),(3,'cash','Cash',NULL,NULL,NULL,NULL,0,0,3,'2026-11-24 03:52:16'),(5,'maribank','MariBank','Homer Joseph Bautista','09560638423',NULL,'1795506607385-413152.jpg',1,1,4,'2026-11-24 07:50:07');
/*!40000 ALTER TABLE `payment_methods` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promos`
--

DROP TABLE IF EXISTS `promos`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promos` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `code` varchar(30) DEFAULT NULL,
  `description` text,
  `discount_type` enum('percentage','fixed') NOT NULL,
  `discount_value` decimal(10,2) NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `is_active` tinyint NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promos`
--

LOCK TABLES `promos` WRITE;
/*!40000 ALTER TABLE `promos` DISABLE KEYS */;
INSERT INTO `promos` VALUES (3,'OPENING!!!','OPENING','Use this promo to get 10% discount!!!','fixed',200.00,'2026-11-24','2026-12-12',1);
/*!40000 ALTER TABLE `promos` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `rental_items`
--

DROP TABLE IF EXISTS `rental_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `rental_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `price` decimal(10,2) NOT NULL,
  `pricing_type` enum('per_booking','per_hour') NOT NULL DEFAULT 'per_booking',
  `stock` int NOT NULL DEFAULT '0',
  `is_active` tinyint NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `rental_items`
--

LOCK TABLES `rental_items` WRITE;
/*!40000 ALTER TABLE `rental_items` DISABLE KEYS */;
INSERT INTO `rental_items` VALUES (1,'Paddle',100.00,'per_booking',49,1,'2026-11-19 06:55:23'),(2,'Ball',50.00,'per_booking',94,1,'2026-11-19 06:55:52');
/*!40000 ALTER TABLE `rental_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `schedules`
--

DROP TABLE IF EXISTS `schedules`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `schedules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `court_id` int NOT NULL,
  `day_of_week` tinyint NOT NULL,
  `opening_time` time NOT NULL,
  `closing_time` time NOT NULL,
  `is_open` tinyint NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  KEY `court_id` (`court_id`),
  CONSTRAINT `schedules_ibfk_1` FOREIGN KEY (`court_id`) REFERENCES `courts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=211 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `schedules`
--

LOCK TABLES `schedules` WRITE;
/*!40000 ALTER TABLE `schedules` DISABLE KEYS */;
INSERT INTO `schedules` VALUES (176,1,1,'00:00:00','23:59:00',1),(177,1,2,'00:00:00','23:59:00',1),(178,1,3,'00:00:00','23:59:00',1),(179,1,4,'00:00:00','23:59:00',1),(180,1,5,'00:00:00','23:59:00',1),(181,1,6,'00:00:00','23:59:00',1),(182,1,0,'00:00:00','23:59:00',1),(183,2,1,'00:00:00','23:59:00',1),(184,2,2,'00:00:00','23:59:00',1),(185,2,3,'00:00:00','23:59:00',1),(186,2,4,'00:00:00','23:59:00',1),(187,2,5,'00:00:00','23:59:00',1),(188,2,6,'00:00:00','23:59:00',1),(189,2,0,'00:00:00','23:59:00',1),(190,3,1,'00:00:00','23:59:00',1),(191,3,2,'00:00:00','23:59:00',1),(192,3,3,'00:00:00','23:59:00',1),(193,3,4,'00:00:00','23:59:00',1),(194,3,5,'00:00:00','23:59:00',1),(195,3,6,'00:00:00','23:59:00',1),(196,3,0,'00:00:00','23:59:00',1),(197,4,1,'00:00:00','23:59:00',1),(198,4,2,'00:00:00','23:59:00',1),(199,4,3,'00:00:00','23:59:00',1),(200,4,4,'00:00:00','23:59:00',1),(201,4,5,'00:00:00','23:59:00',1),(202,4,6,'00:00:00','23:59:00',1),(203,4,0,'00:00:00','23:59:00',1),(204,5,1,'00:00:00','23:59:00',1),(205,5,2,'00:00:00','23:59:00',1),(206,5,3,'00:00:00','23:59:00',1),(207,5,4,'00:00:00','23:59:00',1),(208,5,5,'00:00:00','23:59:00',1),(209,5,6,'00:00:00','23:59:00',1),(210,5,0,'00:00:00','23:59:00',1);
/*!40000 ALTER TABLE `schedules` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `settings`
--

DROP TABLE IF EXISTS `settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `settings` (
  `setting_key` varchar(50) NOT NULL,
  `setting_value` text,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `settings`
--

LOCK TABLES `settings` WRITE;
/*!40000 ALTER TABLE `settings` DISABLE KEYS */;
INSERT INTO `settings` VALUES ('cash_enabled','0'),('gcash_name','Homer Joseph Bautista'),('gcash_number','09560638423'),('gcash_qr','1795071717858-306301.jpg'),('max_hours_per_booking','10'),('max_hours_per_day','10'),('max_reschedules_per_booking','1'),('reschedule_after_approval_hours','12'),('reschedule_deadline_hours','24'),('reschedule_enabled','1'),('venue_address','Blk 88 lot 4 Purok 4, kawal street, Dagat-Dagatan Ave, Maypajo, Caloocan, Metro Manila'),('venue_lat','14.640703'),('venue_lng','120.966158'),('venue_name','PickleHub'),('venue_note','');
/*!40000 ALTER TABLE `settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `full_name` varchar(100) NOT NULL,
  `email` varchar(100) NOT NULL,
  `contact_number` varchar(20) DEFAULT NULL,
  `password` varchar(255) NOT NULL,
  `role` enum('customer','admin') NOT NULL DEFAULT 'customer',
  `is_default_admin` tinyint(1) NOT NULL DEFAULT '0',
  `status` enum('active','inactive','pending','rejected') NOT NULL DEFAULT 'active',
  `profile_picture` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `reset_otp` varchar(10) DEFAULT NULL,
  `reset_otp_expires` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'Default Admin | Homer','homerjoseph1818@gmail.com','09123789087','$2b$10$NmDMLtjAVLybFkpA0WUUfOgB8mZDGS7/5mDSZul0Mb2qTbhqpjK7.','admin',1,'active','1795000472035-62795.jpg','2026-11-13 10:17:17',NULL,NULL),(11,'Homer','homerbautista010@gmail.com','09560638423','$2b$10$bIhOWjGYzC3SNOjfzjT58.IA0XGT7PMS7.SKK/ezOtF1hrabcglwG','customer',0,'active',NULL,'2026-11-24 07:40:41',NULL,NULL),(12,'jeff','jeff@gmail.com','09111111111','$2b$10$DUzxhrstGHwpgJujCoTB2e7owMNg4QRbqo.v88SGDABw3Wv08ut3G','customer',0,'active',NULL,'2026-11-24 07:41:08',NULL,NULL),(13,'Phin','tempestblack481@gmail.com','09111111111','$2b$10$IW3hZ59WaETvUCVcotX9s.y/Db3dlVyUf6mIPUPmqMRbD0HLx/7B.','admin',0,'active',NULL,'2026-11-24 09:07:54',NULL,NULL);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-03 14:36:36
