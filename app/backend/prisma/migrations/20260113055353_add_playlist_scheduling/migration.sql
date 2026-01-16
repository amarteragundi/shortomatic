-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Playlist" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "seriesId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "customPromptOverride" TEXT,
    "artStyleOverride" TEXT,
    "musicOverride" TEXT,
    "languageOverride" TEXT,
    "renderProfileOverride" TEXT,
    "postingFrequency" TEXT,
    "postingDays" TEXT,
    "postingTime" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastGeneratedAt" DATETIME,
    "nextPostingDate" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Playlist_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "Series" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Playlist" ("artStyleOverride", "createdAt", "customPromptOverride", "id", "languageOverride", "musicOverride", "name", "renderProfileOverride", "seriesId", "updatedAt") SELECT "artStyleOverride", "createdAt", "customPromptOverride", "id", "languageOverride", "musicOverride", "name", "renderProfileOverride", "seriesId", "updatedAt" FROM "Playlist";
DROP TABLE "Playlist";
ALTER TABLE "new_Playlist" RENAME TO "Playlist";
CREATE INDEX "Playlist_seriesId_idx" ON "Playlist"("seriesId");
CREATE INDEX "Playlist_isActive_idx" ON "Playlist"("isActive");
CREATE INDEX "Playlist_nextPostingDate_idx" ON "Playlist"("nextPostingDate");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
