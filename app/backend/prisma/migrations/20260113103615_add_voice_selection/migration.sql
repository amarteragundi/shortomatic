-- AlterTable
ALTER TABLE "Playlist" ADD COLUMN "voiceOverride" TEXT;

-- AlterTable
ALTER TABLE "Series" ADD COLUMN "defaultVoiceGender" TEXT;
ALTER TABLE "Series" ADD COLUMN "defaultVoiceStyle" TEXT;
