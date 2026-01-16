-- CreateTable
CREATE TABLE "Series" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'en',
    "tone" TEXT NOT NULL,
    "defaultVideoFormat" TEXT NOT NULL DEFAULT '9:16',
    "defaultArtStyle" TEXT NOT NULL,
    "defaultCaptionStyle" TEXT NOT NULL,
    "defaultMusicCategory" TEXT,
    "scriptPromptTemplate" TEXT NOT NULL DEFAULT '',
    "hookRules" TEXT,
    "ctaRules" TEXT,
    "postingSchedule" TEXT,
    "defaultYoutubeChannel" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Playlist" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "seriesId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "customPromptOverride" TEXT,
    "artStyleOverride" TEXT,
    "musicOverride" TEXT,
    "languageOverride" TEXT,
    "renderProfileOverride" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Playlist_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "Series" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Episode" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "seriesId" TEXT NOT NULL,
    "playlistId" TEXT,
    "state" TEXT NOT NULL DEFAULT 'Draft',
    "title" TEXT,
    "description" TEXT,
    "hashtags" TEXT,
    "script" TEXT,
    "hook" TEXT,
    "body" TEXT,
    "cta" TEXT,
    "imagePath" TEXT,
    "audioPath" TEXT,
    "videoPath" TEXT,
    "captionData" TEXT,
    "youtubeVideoId" TEXT,
    "youtubeScheduledAt" DATETIME,
    "youtubePublishedAt" DATETIME,
    "sourceType" TEXT NOT NULL DEFAULT 'prompt',
    "sourceDocumentId" TEXT,
    "sourceChunkIndex" INTEGER,
    "errorMessage" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "generatedAt" DATETIME,
    "renderedAt" DATETIME,
    "scheduledAt" DATETIME,
    "publishedAt" DATETIME,
    CONSTRAINT "Episode_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "Series" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Episode_playlistId_fkey" FOREIGN KEY ("playlistId") REFERENCES "Playlist" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Episode_sourceDocumentId_fkey" FOREIGN KEY ("sourceDocumentId") REFERENCES "Document" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "seriesId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "chunkingStrategy" TEXT NOT NULL DEFAULT 'page',
    "totalChunks" INTEGER NOT NULL DEFAULT 0,
    "processedChunks" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Document_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "Series" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "YoutubeChannel" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "channelId" TEXT NOT NULL,
    "channelName" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT NOT NULL,
    "tokenExpiresAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Job" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "episodeId" TEXT NOT NULL,
    "jobType" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'pending',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "completedAt" DATETIME
);

-- CreateTable
CREATE TABLE "Config" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "Series_name_idx" ON "Series"("name");

-- CreateIndex
CREATE INDEX "Playlist_seriesId_idx" ON "Playlist"("seriesId");

-- CreateIndex
CREATE INDEX "Episode_seriesId_idx" ON "Episode"("seriesId");

-- CreateIndex
CREATE INDEX "Episode_playlistId_idx" ON "Episode"("playlistId");

-- CreateIndex
CREATE INDEX "Episode_state_idx" ON "Episode"("state");

-- CreateIndex
CREATE INDEX "Episode_sourceDocumentId_idx" ON "Episode"("sourceDocumentId");

-- CreateIndex
CREATE INDEX "Document_seriesId_idx" ON "Document"("seriesId");

-- CreateIndex
CREATE UNIQUE INDEX "YoutubeChannel_channelId_key" ON "YoutubeChannel"("channelId");

-- CreateIndex
CREATE INDEX "Job_episodeId_idx" ON "Job"("episodeId");

-- CreateIndex
CREATE INDEX "Job_state_idx" ON "Job"("state");
