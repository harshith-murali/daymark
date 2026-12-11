-- AlterTable
ALTER TABLE "PlatformProfile" ADD COLUMN     "sourceRepo" VARCHAR(140),
ADD COLUMN     "lastSyncAttemptAt" TIMESTAMP(3),
ADD COLUMN     "lastSyncError" VARCHAR(300);
