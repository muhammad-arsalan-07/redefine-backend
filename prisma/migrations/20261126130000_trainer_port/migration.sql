-- AlterTable
ALTER TABLE `trainer_applications`
    DROP INDEX `trainer_applications_email_key`,
    MODIFY COLUMN `full_name` VARCHAR(100) NULL,
    ADD COLUMN `registration_type` ENUM('individual', 'institute') NOT NULL DEFAULT 'individual' AFTER `id`,
    ADD COLUMN `city` VARCHAR(100) NOT NULL AFTER `phone`,
    ADD COLUMN `professional_title` VARCHAR(100) NULL AFTER `city`,
    ADD COLUMN `qualifications` VARCHAR(1000) NULL AFTER `years_of_experience`,
    ADD COLUMN `organization_name` VARCHAR(150) NULL AFTER `introduction`,
    ADD COLUMN `industry_focus` VARCHAR(100) NULL AFTER `organization_name`,
    ADD COLUMN `organization_size` VARCHAR(20) NULL AFTER `industry_focus`,
    ADD COLUMN `registration_number` VARCHAR(50) NULL AFTER `organization_size`,
    ADD COLUMN `profile_url` VARCHAR(300) NULL AFTER `registration_number`,
    ADD UNIQUE INDEX `trainer_applications_email_registration_type_key`(`email`, `registration_type`),
    ADD INDEX `trainer_applications_registration_status_created_at_idx`(`registration_type`, `status`, `created_at` DESC);

-- CreateTable
CREATE TABLE `trainer_application_skills` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `application_id` INTEGER NOT NULL,
    `skill` VARCHAR(50) NOT NULL,
    `position` INTEGER NOT NULL,

    INDEX `trainer_application_skills_application_position_idx`(`application_id`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE = InnoDB;

-- AddForeignKey
ALTER TABLE `trainer_application_skills` ADD CONSTRAINT `trainer_application_skills_application_id_fkey` FOREIGN KEY (`application_id`) REFERENCES `trainer_applications`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
