-- CreateTable
CREATE TABLE "ListingLead" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "source" TEXT,
    "sourceUrl" TEXT,
    "address" TEXT NOT NULL,
    "city" TEXT,
    "monthlyRent" INTEGER,
    "roomCount" REAL,
    "sqm" INTEGER,
    "furnished" BOOLEAN,
    "contactName" TEXT,
    "contactPhone" TEXT,
    "details" TEXT,
    "description" TEXT,
    "state" TEXT NOT NULL DEFAULT 'new',
    "candidateId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ListingLead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ListingLead_userId_state_idx" ON "ListingLead"("userId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "ListingLead_userId_dedupeKey_key" ON "ListingLead"("userId", "dedupeKey");
