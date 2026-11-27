-- Pin the storage engine explicitly on every table. Prisma's generated
-- CREATE TABLE statements rely on the server default; MySQL 8 and MariaDB
-- both default to InnoDB, but making it explicit keeps fresh deployments
-- deterministic if a host changes that default.
ALTER TABLE `admins` ENGINE=InnoDB;
ALTER TABLE `trainer_applications` ENGINE=InnoDB;
ALTER TABLE `institute_applications` ENGINE=InnoDB;
ALTER TABLE `contact_messages` ENGINE=InnoDB;
ALTER TABLE `categories` ENGINE=InnoDB;
ALTER TABLE `locations` ENGINE=InnoDB;
ALTER TABLE `programs` ENGINE=InnoDB;
ALTER TABLE `program_images` ENGINE=InnoDB;
