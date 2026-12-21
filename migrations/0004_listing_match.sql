-- AlterTable
ALTER TABLE "ListingLead" ADD COLUMN "matchDetail" TEXT;
ALTER TABLE "ListingLead" ADD COLUMN "matchScore" INTEGER;

-- CreateTable
CREATE TABLE "SearchPreference" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "maxRent" INTEGER NOT NULL,
    "desiredRooms" REAL NOT NULL,
    "maxDistanceMinutes" INTEGER NOT NULL,
    "alertThreshold" INTEGER NOT NULL DEFAULT 80,
    "alertEmail" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SearchPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
